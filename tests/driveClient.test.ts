import { describe, expect, it } from "vitest";
import { IAuthProvider } from "../src/auth/authProvider";
import { DOWNLOAD_CHUNK_SIZE_BYTES, UPLOAD_CHUNK_SIZE_BYTES } from "../src/constants";
import { GoogleDriveClient } from "../src/drive/driveClient";
import { HttpRequestOptions, HttpResponse, IHttpClient } from "../src/types";

class StubAuthProvider implements IAuthProvider {
  isAuthenticated(): boolean {
    return true;
  }
  async getValidAccessToken(): Promise<string> {
    return "test-access-token";
  }
  async forceRefreshAccessToken(): Promise<string> {
    return "refreshed-access-token";
  }
  async logout(): Promise<void> {}
}

function makePatternBuffer(size: number): Uint8Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(size);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < size; i++) {
    bytes[i] = (i * 17 + (i >> 8)) & 0xff;
  }
  return bytes;
}

function expectBytesEqual(actual: Uint8Array, expected: Uint8Array): void {
  expect(actual.length).toBe(expected.length);
  for (let i = 0; i < expected.length; i++) {
    if (actual[i] !== expected[i]) {
      throw new Error(`Byte mismatch at index ${i}: expected ${expected[i]}, got ${actual[i]}`);
    }
  }
}

function jsonResp(status: number, body: unknown, headers: Record<string, string> = {}): HttpResponse {
  const text = JSON.stringify(body);
  const bytes = new TextEncoder().encode(text);
  return {
    status,
    headers,
    text,
    json: body,
    arrayBuffer: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  };
}

describe("GoogleDriveClient large file chunking", () => {
  it("uploads files > 2MB in 2MB resumable chunks using Content-Range and 308 responses", async () => {
    const totalSize = 5 * 1024 * 1024; // 5MB -> 2MB + 2MB + 1MB (3 chunks)
    const sourceBytes = makePatternBuffer(totalSize);
    const uploadedChunks: Array<{ rangeHeader: string; bytes: Uint8Array }> = [];
    let initCalled = false;

    const http: IHttpClient = {
      async request(options: HttpRequestOptions): Promise<HttpResponse> {
        if (options.url.includes("uploadType=resumable") && options.method === "POST") {
          initCalled = true;
          return jsonResp(200, {}, { Location: "https://upload.example/session-1" });
        }

        if (options.url === "https://upload.example/session-1" && options.method === "PUT") {
          const rangeHeader = options.headers?.["Content-Range"] ?? "";
          const chunkBytes = new Uint8Array(options.body as ArrayBuffer);
          uploadedChunks.push({ rangeHeader, bytes: chunkBytes });

          if (uploadedChunks.length < 3) {
            const ackEnd = uploadedChunks.length * UPLOAD_CHUNK_SIZE_BYTES - 1;
            return {
              status: 308,
              headers: { Range: `bytes=0-${ackEnd}` },
              text: "",
              json: null,
              arrayBuffer: new ArrayBuffer(0),
            };
          }

          return jsonResp(200, {
            id: "file-5mb",
            name: "video.bin",
            md5Checksum: "abc",
            modifiedTime: "2026-12-06T00:00:00Z",
            size: String(totalSize),
            parents: ["root-id"],
          });
        }

        throw new Error(`Unexpected request: ${options.method} ${options.url}`);
      },
    };

    const client = new GoogleDriveClient(http, new StubAuthProvider());
    const entry = await client.uploadNewFile("root-id", "video.bin", sourceBytes.buffer);

    expect(initCalled).toBe(true);
    expect(uploadedChunks.length).toBe(3);
    expect(uploadedChunks[0].rangeHeader).toBe(`bytes 0-${2 * 1024 * 1024 - 1}/${totalSize}`);
    expect(uploadedChunks[1].rangeHeader).toBe(
      `bytes ${2 * 1024 * 1024}-${4 * 1024 * 1024 - 1}/${totalSize}`
    );
    expect(uploadedChunks[2].rangeHeader).toBe(`bytes ${4 * 1024 * 1024}-${totalSize - 1}/${totalSize}`);

    const reassembled = new Uint8Array(totalSize);
    let pos = 0;
    for (const c of uploadedChunks) {
      reassembled.set(c.bytes, pos);
      pos += c.bytes.length;
    }
    expectBytesEqual(reassembled, sourceBytes);
    expect(entry.id).toBe("file-5mb");
  });

  it("downloads files > 2MB in 2MB Range chunks with binary responseType", async () => {
    const totalSize = 5 * 1024 * 1024;
    const sourceBytes = makePatternBuffer(totalSize);
    const rangeHeaders: string[] = [];
    const responseTypes: Array<string | undefined> = [];

    const http: IHttpClient = {
      async request(options: HttpRequestOptions): Promise<HttpResponse> {
        responseTypes.push(options.responseType);
        const range = options.headers?.Range ?? "";
        rangeHeaders.push(range);

        const match = /bytes=(\d+)-(\d+)/.exec(range);
        if (!match) {
          throw new Error(`Expected Range header, got: ${range}`);
        }
        const start = Number(match[1]);
        const end = Number(match[2]);
        const sliceBuffer = sourceBytes.buffer.slice(start, end + 1);

        return {
          status: 206,
          headers: { "Content-Range": `bytes ${start}-${end}/${totalSize}` },
          text: "",
          json: null,
          arrayBuffer: sliceBuffer,
        };
      },
    };

    const client = new GoogleDriveClient(http, new StubAuthProvider());
    const downloaded = await client.downloadFile("file-5mb", totalSize);

    expect(rangeHeaders.length).toBe(3);
    expect(rangeHeaders[0]).toBe(`bytes=0-${DOWNLOAD_CHUNK_SIZE_BYTES - 1}`);
    expect(rangeHeaders[1]).toBe(
      `bytes=${DOWNLOAD_CHUNK_SIZE_BYTES}-${2 * DOWNLOAD_CHUNK_SIZE_BYTES - 1}`
    );
    expect(rangeHeaders[2]).toBe(`bytes=${2 * DOWNLOAD_CHUNK_SIZE_BYTES}-${totalSize - 1}`);
    expect(responseTypes.every((t) => t === "binary")).toBe(true);
    expectBytesEqual(new Uint8Array(downloaded), sourceBytes);
  });

  it("handles 200 full-body response gracefully during Range download", async () => {
    const totalSize = 3 * 1024 * 1024;
    const sourceBytes = makePatternBuffer(totalSize);
    let calls = 0;

    const http: IHttpClient = {
      async request(): Promise<HttpResponse> {
        calls += 1;
        return {
          status: 200,
          headers: {},
          text: "",
          json: null,
          arrayBuffer: sourceBytes.buffer,
        };
      },
    };

    const client = new GoogleDriveClient(http, new StubAuthProvider());
    const downloaded = await client.downloadFile("file-3mb", totalSize);

    expect(calls).toBe(1);
    expectBytesEqual(new Uint8Array(downloaded), sourceBytes);
  });

  it("uses single multipart upload and single binary GET for files <= 2MB", async () => {
    const smallSize = 1024 * 1024; // 1MB
    const sourceBytes = makePatternBuffer(smallSize);
    const urls: string[] = [];

    const http: IHttpClient = {
      async request(options: HttpRequestOptions): Promise<HttpResponse> {
        urls.push(options.url);
        if (options.method === "POST") {
          return jsonResp(200, {
            id: "small-1",
            name: "small.bin",
            md5Checksum: "xyz",
            modifiedTime: "2026-12-06T00:00:00Z",
            size: String(smallSize),
            parents: ["root-id"],
          });
        }
        return {
          status: 200,
          headers: {},
          text: "",
          json: null,
          arrayBuffer: sourceBytes.buffer,
        };
      },
    };

    const client = new GoogleDriveClient(http, new StubAuthProvider());
    await client.uploadNewFile("root-id", "small.bin", sourceBytes.buffer);
    const downloaded = await client.downloadFile("small-1", smallSize);

    expect(urls[0]).toContain("uploadType=multipart");
    expect(urls[1]).toContain("alt=media");
    expectBytesEqual(new Uint8Array(downloaded), sourceBytes);
  });
});
