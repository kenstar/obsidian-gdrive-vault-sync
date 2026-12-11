import { IAuthProvider } from "../auth/authProvider";
import {
  DOWNLOAD_CHUNK_SIZE_BYTES,
  GOOGLE_DRIVE_API_BASE,
  GOOGLE_DRIVE_UPLOAD_BASE,
  MULTIPART_THRESHOLD_BYTES,
  UPLOAD_CHUNK_SIZE_BYTES,
} from "../constants";
import {
  HttpRequestOptions,
  HttpResponse,
  IHttpClient,
  RemoteFileEntry,
  RemoteFileMap,
} from "../types";
import { escapeDriveQuery, normalizePathNFC, splitPath } from "../utils/path";

const FOLDER_MIME_TYPE = "application/vnd.google-apps.folder";
const GOOGLE_APP_MIME_PREFIX = "application/vnd.google-apps.";
const FILE_FIELDS = "id, name, mimeType, md5Checksum, modifiedTime, size, parents";
const LIST_FIELDS = `nextPageToken, files(${FILE_FIELDS})`;

export interface IDriveClient {
  ensureFolderPath(folderPath: string): Promise<string>;
  listFilesRecursive(rootFolderId: string): Promise<RemoteFileMap>;
  downloadFile(fileId: string, expectedSize?: number): Promise<ArrayBuffer>;
  uploadNewFile(rootFolderId: string, syncPath: string, content: ArrayBuffer): Promise<RemoteFileEntry>;
  updateFile(fileId: string, content: ArrayBuffer): Promise<RemoteFileEntry>;
  trashFile(fileId: string): Promise<void>;
}

interface DriveFileJson {
  id?: string;
  name?: string;
  mimeType?: string;
  md5Checksum?: string;
  modifiedTime?: string;
  size?: string | number;
  parents?: string[];
  error?: { message?: string; code?: number };
}

interface DriveListJson {
  nextPageToken?: string;
  files?: DriveFileJson[];
  error?: { message?: string; code?: number };
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

function getHeaderCaseInsensitive(headers: Record<string, string>, name: string): string | undefined {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) {
      return v;
    }
  }
  return undefined;
}

function buildMultipartRelatedBody(
  boundary: string,
  metadata: Record<string, unknown>,
  content: ArrayBuffer
): ArrayBuffer {
  const encoder = new TextEncoder();
  const preamble =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/octet-stream\r\n\r\n`;
  const epilogue = `\r\n--${boundary}--`;

  const preambleBytes = encoder.encode(preamble);
  const contentBytes = new Uint8Array(content);
  const epilogueBytes = encoder.encode(epilogue);

  const combined = new Uint8Array(preambleBytes.length + contentBytes.length + epilogueBytes.length);
  combined.set(preambleBytes, 0);
  combined.set(contentBytes, preambleBytes.length);
  combined.set(epilogueBytes, preambleBytes.length + contentBytes.length);

  return combined.buffer;
}

function toRemoteFileEntry(raw: DriveFileJson, path: string, fallbackParentId: string): RemoteFileEntry {
  return {
    id: raw.id ?? "",
    path,
    name: raw.name ?? splitPath(path).name,
    md5Checksum: raw.md5Checksum ?? "",
    modifiedTime: raw.modifiedTime ?? new Date().toISOString(),
    size: typeof raw.size === "string" ? Number(raw.size) : (raw.size ?? 0),
    parentId: raw.parents?.[0] ?? fallbackParentId,
  };
}

export class GoogleDriveClient implements IDriveClient {
  private readonly http: IHttpClient;
  private readonly auth: IAuthProvider;
  private readonly folderCache = new Map<string, string>();
  private readonly folderLocks = new Map<string, Promise<string>>();

  constructor(http: IHttpClient, auth: IAuthProvider) {
    this.http = http;
    this.auth = auth;
  }

  private async authorizedRequest(options: HttpRequestOptions): Promise<HttpResponse> {
    let token = await this.auth.getValidAccessToken();
    let refreshedAfter401 = false;

    for (let attempt = 0; attempt <= 3; attempt++) {
      let res: HttpResponse;
      try {
        res = await this.http.request({
          ...options,
          headers: {
            ...(options.headers ?? {}),
            Authorization: `Bearer ${token}`,
          },
        });
      } catch (err) {
        if (attempt < 3) {
          const delayMs = 1000 * Math.pow(2, attempt);
          await waitMs(delayMs);
          continue;
        }
        throw err;
      }

      if (res.status === 401 && !refreshedAfter401) {
        refreshedAfter401 = true;
        token = await this.auth.forceRefreshAccessToken();
        continue;
      }

      if (isRetryableStatus(res.status) && attempt < 3) {
        const delayMs = 1000 * Math.pow(2, attempt);
        await waitMs(delayMs);
        continue;
      }

      return res;
    }

    throw new Error("Google Drive API リクエストのリトライ上限に達しました。");
  }

  private extractDriveError(res: HttpResponse, fallback: string): string {
    const json = res.json as DriveFileJson | null;
    const msg = json?.error?.message;
    return msg ? `${fallback} (${res.status}: ${msg})` : `${fallback} (HTTP ${res.status})`;
  }

  async ensureFolderPath(folderPath: string): Promise<string> {
    const normalized = normalizePathNFC(folderPath);
    if (!normalized) {
      return "root";
    }

    const segments = normalized.split("/").filter(Boolean);
    let parentId = "root";
    for (const segment of segments) {
      parentId = await this.ensureChildFolder(parentId, segment);
    }
    return parentId;
  }

  private async ensureChildFolder(parentId: string, name: string): Promise<string> {
    const cacheKey = `${parentId}/${normalizePathNFC(name)}`;
    const cached = this.folderCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const existingLock = this.folderLocks.get(cacheKey);
    if (existingLock) {
      return existingLock;
    }

    const promise = (async () => {
      const foundId = await this.findChildFolder(parentId, name);
      if (foundId) {
        this.folderCache.set(cacheKey, foundId);
        return foundId;
      }
      const createdId = await this.createChildFolder(parentId, name);
      this.folderCache.set(cacheKey, createdId);
      return createdId;
    })().finally(() => {
      this.folderLocks.delete(cacheKey);
    });

    this.folderLocks.set(cacheKey, promise);
    return promise;
  }

  private async findChildFolder(parentId: string, name: string): Promise<string | null> {
    const query = [
      `'${escapeDriveQuery(parentId)}' in parents`,
      `name = '${escapeDriveQuery(name)}'`,
      `mimeType = '${FOLDER_MIME_TYPE}'`,
      `trashed = false`,
    ].join(" and ");

    const url =
      `${GOOGLE_DRIVE_API_BASE}/files` +
      `?q=${encodeURIComponent(query)}` +
      `&fields=${encodeURIComponent("files(id, name)")}` +
      `&pageSize=10&spaces=drive`;

    const res = await this.authorizedRequest({ url, method: "GET" });
    if (res.status < 200 || res.status >= 300) {
      throw new Error(this.extractDriveError(res, `フォルダ検索に失敗しました (${name})`));
    }

    const data = (res.json ?? {}) as DriveListJson;
    const first = data.files?.[0];
    return first?.id ?? null;
  }

  private async createChildFolder(parentId: string, name: string): Promise<string> {
    const url = `${GOOGLE_DRIVE_API_BASE}/files?fields=id,name`;
    const res = await this.authorizedRequest({
      url,
      method: "POST",
      contentType: "application/json",
      body: JSON.stringify({
        name,
        mimeType: FOLDER_MIME_TYPE,
        parents: [parentId],
      }),
    });

    if (res.status < 200 || res.status >= 300) {
      throw new Error(this.extractDriveError(res, `フォルダ作成に失敗しました (${name})`));
    }

    const data = (res.json ?? {}) as DriveFileJson;
    if (!data.id) {
      throw new Error(`作成したフォルダ ID が取得できませんでした (${name})`);
    }
    return data.id;
  }

  async listFilesRecursive(rootFolderId: string): Promise<RemoteFileMap> {
    const result: RemoteFileMap = new Map();
    const queue: Array<{ folderId: string; prefix: string }> = [{ folderId: rootFolderId, prefix: "" }];

    while (queue.length > 0) {
      const current = queue.shift()!;
      let pageToken: string | undefined;

      do {
        const query = `'${escapeDriveQuery(current.folderId)}' in parents and trashed = false`;
        let url =
          `${GOOGLE_DRIVE_API_BASE}/files` +
          `?q=${encodeURIComponent(query)}` +
          `&fields=${encodeURIComponent(LIST_FIELDS)}` +
          `&pageSize=1000&spaces=drive`;
        if (pageToken) {
          url += `&pageToken=${encodeURIComponent(pageToken)}`;
        }

        const res = await this.authorizedRequest({ url, method: "GET" });
        if (res.status < 200 || res.status >= 300) {
          throw new Error(this.extractDriveError(res, "リモートファイル一覧の取得に失敗しました"));
        }

        const data = (res.json ?? {}) as DriveListJson;
        for (const item of data.files ?? []) {
          if (!item.id || !item.name) {
            continue;
          }
          const relativePath = normalizePathNFC(current.prefix ? `${current.prefix}/${item.name}` : item.name);

          if (item.mimeType === FOLDER_MIME_TYPE) {
            this.folderCache.set(`${current.folderId}/${normalizePathNFC(item.name)}`, item.id);
            queue.push({ folderId: item.id, prefix: relativePath });
            continue;
          }

          if (item.mimeType?.startsWith(GOOGLE_APP_MIME_PREFIX)) {
            continue;
          }

          const entry = toRemoteFileEntry(item, relativePath, current.folderId);
          const existing = result.get(relativePath);
          if (!existing || Date.parse(entry.modifiedTime) > Date.parse(existing.modifiedTime)) {
            result.set(relativePath, entry);
          }
        }

        pageToken = data.nextPageToken;
      } while (pageToken);
    }

    return result;
  }

  async downloadFile(fileId: string, expectedSize?: number): Promise<ArrayBuffer> {
    const url = `${GOOGLE_DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?alt=media`;

    if (!expectedSize || expectedSize <= DOWNLOAD_CHUNK_SIZE_BYTES) {
      const res = await this.authorizedRequest({
        url,
        method: "GET",
        responseType: "binary",
      });
      if (res.status < 200 || res.status >= 300) {
        throw new Error(this.extractDriveError(res, `ファイルのダウンロードに失敗しました (${fileId})`));
      }
      return res.arrayBuffer;
    }

    const result = new Uint8Array(expectedSize);
    let offset = 0;

    while (offset < expectedSize) {
      const end = Math.min(offset + DOWNLOAD_CHUNK_SIZE_BYTES, expectedSize) - 1;
      const res = await this.authorizedRequest({
        url,
        method: "GET",
        headers: {
          Range: `bytes=${offset}-${end}`,
        },
        responseType: "binary",
      });

      if (res.status === 200) {
        // Server or proxy ignored Range and returned the full payload.
        return res.arrayBuffer;
      }

      if (res.status !== 206) {
        throw new Error(
          this.extractDriveError(
            res,
            `ファイルのチャンクダウンロードに失敗しました (${fileId} [${offset}-${end}/${expectedSize}])`
          )
        );
      }

      const chunk = new Uint8Array(res.arrayBuffer);
      if (chunk.length === 0) {
        throw new Error(`ダウンロードチャンクが空でした (${fileId} [${offset}-${end}/${expectedSize}])`);
      }

      const copyLen = Math.min(chunk.length, expectedSize - offset);
      result.set(chunk.subarray(0, copyLen), offset);
      offset += copyLen;
    }

    return offset === result.length ? result.buffer : result.buffer.slice(0, offset);
  }

  async uploadNewFile(
    rootFolderId: string,
    syncPath: string,
    content: ArrayBuffer
  ): Promise<RemoteFileEntry> {
    const normPath = normalizePathNFC(syncPath);
    const { dir, name } = splitPath(normPath);

    let parentId = rootFolderId;
    if (dir) {
      for (const segment of dir.split("/").filter(Boolean)) {
        parentId = await this.ensureChildFolder(parentId, segment);
      }
    }

    const metadata = { name, parents: [parentId] };

    if (content.byteLength <= MULTIPART_THRESHOLD_BYTES) {
      const boundary = `gdrive_sync_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      const body = buildMultipartRelatedBody(boundary, metadata, content);
      const url = `${GOOGLE_DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=${encodeURIComponent(FILE_FIELDS)}`;

      const res = await this.authorizedRequest({
        url,
        method: "POST",
        contentType: `multipart/related; boundary=${boundary}`,
        body,
      });

      if (res.status < 200 || res.status >= 300) {
        throw new Error(this.extractDriveError(res, `新規アップロードに失敗しました (${normPath})`));
      }
      return toRemoteFileEntry((res.json ?? {}) as DriveFileJson, normPath, parentId);
    }

    const startUrl = `${GOOGLE_DRIVE_UPLOAD_BASE}/files?uploadType=resumable&fields=${encodeURIComponent(FILE_FIELDS)}`;
    const uploaded = await this.resumableUpload(startUrl, "POST", metadata, content, normPath);
    return toRemoteFileEntry(uploaded, normPath, parentId);
  }

  async updateFile(fileId: string, content: ArrayBuffer): Promise<RemoteFileEntry> {
    if (content.byteLength <= MULTIPART_THRESHOLD_BYTES) {
      const url =
        `${GOOGLE_DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(fileId)}` +
        `?uploadType=media&fields=${encodeURIComponent(FILE_FIELDS)}`;

      const res = await this.authorizedRequest({
        url,
        method: "PATCH",
        contentType: "application/octet-stream",
        body: content,
      });

      if (res.status < 200 || res.status >= 300) {
        throw new Error(this.extractDriveError(res, `ファイル更新アップロードに失敗しました (${fileId})`));
      }
      return toRemoteFileEntry((res.json ?? {}) as DriveFileJson, "", "");
    }

    const startUrl =
      `${GOOGLE_DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(fileId)}` +
      `?uploadType=resumable&fields=${encodeURIComponent(FILE_FIELDS)}`;
    const uploaded = await this.resumableUpload(startUrl, "PATCH", undefined, content, fileId);
    return toRemoteFileEntry(uploaded, "", "");
  }

  private async resumableUpload(
    startUrl: string,
    method: "POST" | "PATCH",
    metadata: Record<string, unknown> | undefined,
    content: ArrayBuffer,
    label: string
  ): Promise<DriveFileJson> {
    const initRes = await this.authorizedRequest({
      url: startUrl,
      method,
      contentType: "application/json; charset=UTF-8",
      headers: {
        "X-Upload-Content-Length": String(content.byteLength),
        "X-Upload-Content-Type": "application/octet-stream",
      },
      body: metadata ? JSON.stringify(metadata) : "{}",
    });

    if (initRes.status < 200 || initRes.status >= 300) {
      throw new Error(this.extractDriveError(initRes, `再開可能アップロードの開始に失敗しました (${label})`));
    }

    const uploadLocation = getHeaderCaseInsensitive(initRes.headers, "location");
    if (!uploadLocation) {
      throw new Error(`再開可能アップロード URL が返されませんでした (${label})`);
    }

    const total = content.byteLength;
    if (total === 0) {
      const putRes = await this.authorizedRequest({
        url: uploadLocation,
        method: "PUT",
        contentType: "application/octet-stream",
        body: content,
      });
      if (putRes.status < 200 || putRes.status >= 300) {
        throw new Error(this.extractDriveError(putRes, `ファイルの送信に失敗しました (${label})`));
      }
      return (putRes.json ?? {}) as DriveFileJson;
    }

    let offset = 0;
    while (offset < total) {
      const end = Math.min(offset + UPLOAD_CHUNK_SIZE_BYTES, total) - 1;
      const chunk = content.slice(offset, end + 1);

      const putRes = await this.authorizedRequest({
        url: uploadLocation,
        method: "PUT",
        contentType: "application/octet-stream",
        headers: {
          "Content-Range": `bytes ${offset}-${end}/${total}`,
        },
        body: chunk,
      });

      if (putRes.status === 308) {
        const rangeHeader = getHeaderCaseInsensitive(putRes.headers, "range");
        const match = rangeHeader ? /bytes=\d+-(\d+)/i.exec(rangeHeader) : null;
        if (match) {
          const ackEnd = Number(match[1]);
          offset = ackEnd + 1;
        } else {
          offset = end + 1;
        }
        continue;
      }

      if (putRes.status >= 200 && putRes.status < 300) {
        return (putRes.json ?? {}) as DriveFileJson;
      }

      throw new Error(
        this.extractDriveError(
          putRes,
          `大容量ファイルの送信に失敗しました (${label} [${offset}-${end}/${total}])`
        )
      );
    }

    throw new Error(`大容量ファイルのアップロードが未完了のまま終了しました (${label})`);
  }

  async trashFile(fileId: string): Promise<void> {
    const url = `${GOOGLE_DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?fields=id,trashed`;
    const res = await this.authorizedRequest({
      url,
      method: "PATCH",
      contentType: "application/json",
      body: JSON.stringify({ trashed: true }),
    });

    if (res.status < 200 || res.status >= 300) {
      throw new Error(this.extractDriveError(res, `Google Drive のゴミ箱移動に失敗しました (${fileId})`));
    }
  }
}
