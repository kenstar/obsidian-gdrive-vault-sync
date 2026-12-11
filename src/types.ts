export type SyncIntervalMinutes = 0 | 5 | 15 | 30 | 60;

export interface ObsidianConfigSyncSettings {
  syncCoreSettings: boolean;
  syncAppearance: boolean;
  syncCommunityPlugins: boolean;
  syncWorkspace: boolean;
}

export interface PluginSettings {
  remoteFolderPath: string;
  syncOnStartup: boolean;
  syncIntervalMinutes: SyncIntervalMinutes;
  configSync: ObsidianConfigSyncSettings;
  excludePatterns: string[];
}

export interface AuthCredentials {
  clientId: string;
  clientSecret: string;
}

export interface OAuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  scope?: string;
}

export interface DeviceCodeResponse {
  deviceCode: string;
  userCode: string;
  verificationUrl: string;
  expiresIn: number;
  interval: number;
}

export interface SyncSnapshotEntry {
  path: string;
  md5: string;
  driveFileId: string;
  localMtime: number;
  localSize: number;
  remoteModifiedTime: string;
}

export interface SyncSnapshot {
  version: number;
  lastSyncAt: number;
  rootFolderId: string;
  files: Record<string, SyncSnapshotEntry>;
}

export type SyncActionType =
  | "upload"
  | "download"
  | "trash_remote"
  | "trash_local"
  | "conflict"
  | "skip"
  | "error";

export interface SyncLogItem {
  path: string;
  action: SyncActionType;
  detail?: string;
  error?: string;
}

export interface SyncRunReport {
  startedAt: number;
  finishedAt: number;
  trigger: "manual" | "startup" | "interval";
  uploaded: number;
  downloaded: number;
  trashedRemote: number;
  trashedLocal: number;
  conflicts: number;
  skipped: number;
  errors: number;
  configUpdated: boolean;
  items: SyncLogItem[];
}

export interface HttpRequestOptions {
  url: string;
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  headers?: Record<string, string>;
  body?: string | ArrayBuffer;
  contentType?: string;
  responseType?: "json" | "binary";
}

export interface HttpResponse {
  status: number;
  headers: Record<string, string>;
  text: string;
  json: unknown;
  arrayBuffer: ArrayBuffer;
}

export interface IHttpClient {
  request(options: HttpRequestOptions): Promise<HttpResponse>;
}

export interface RemoteFileEntry {
  id: string;
  path: string;
  name: string;
  md5Checksum: string;
  modifiedTime: string;
  size: number;
  parentId: string;
}

export type RemoteFileMap = Map<string, RemoteFileEntry>;

export interface LocalFileStat {
  syncPath: string;
  localPath: string;
  mtime: number;
  size: number;
}
