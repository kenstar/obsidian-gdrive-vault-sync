import { PluginSettings, SyncSnapshot } from "./types";

export const PLUGIN_ID = "gdrive-vault-sync";
export const PLUGIN_NAME = "GDrive Vault Sync";

export const GOOGLE_DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
export const GOOGLE_DEVICE_CODE_URL = "https://oauth2.googleapis.com/device/code";
export const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
export const GOOGLE_REVOKE_URL = "https://oauth2.googleapis.com/revoke";
export const GOOGLE_DRIVE_API_BASE = "https://www.googleapis.com/drive/v3";
export const GOOGLE_DRIVE_UPLOAD_BASE = "https://www.googleapis.com/upload/drive/v3";

export const MULTIPART_THRESHOLD_BYTES = 2 * 1024 * 1024;
export const UPLOAD_CHUNK_SIZE_BYTES = 2 * 1024 * 1024;
export const DOWNLOAD_CHUNK_SIZE_BYTES = 2 * 1024 * 1024;
export const REMOTE_CONFIG_DIR = ".obsidian";
export const SNAPSHOT_VERSION = 1;
export const MAX_SYNC_LOGS = 20;
export const TOKEN_REFRESH_SKEW_MS = 60 * 1000;

export const DEFAULT_SETTINGS: PluginSettings = {
  remoteFolderPath: "ObsidianSync/Vault",
  syncOnStartup: true,
  syncIntervalMinutes: 0,
  configSync: {
    syncCoreSettings: true,
    syncAppearance: true,
    syncCommunityPlugins: true,
    syncWorkspace: false,
  },
  excludePatterns: [],
};

export function createEmptySnapshot(): SyncSnapshot {
  return {
    version: SNAPSHOT_VERSION,
    lastSyncAt: 0,
    rootFolderId: "",
    files: {},
  };
}
