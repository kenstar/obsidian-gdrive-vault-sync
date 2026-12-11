import {
  AuthCredentials,
  ObsidianConfigSyncSettings,
  PluginSettings,
  SyncIntervalMinutes,
} from "../types";

export interface DeviceSetupPayload {
  type: "gdrive-vault-sync-setup";
  version: 1;
  clientId: string;
  clientSecret: string;
  remoteFolderPath: string;
  syncOnStartup?: boolean;
  syncIntervalMinutes?: SyncIntervalMinutes;
  configSync?: ObsidianConfigSyncSettings;
  excludePatterns?: string[];
}

const VALID_INTERVALS = new Set<number>([0, 5, 15, 30, 60]);

function sanitizeInterval(value: unknown): SyncIntervalMinutes | undefined {
  if (typeof value === "number" && VALID_INTERVALS.has(value)) {
    return value as SyncIntervalMinutes;
  }
  return undefined;
}

function sanitizeConfigSync(raw: unknown): ObsidianConfigSyncSettings | undefined {
  if (!raw || typeof raw !== "object") {
    return undefined;
  }
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.syncCoreSettings !== "boolean" ||
    typeof obj.syncAppearance !== "boolean" ||
    typeof obj.syncCommunityPlugins !== "boolean" ||
    typeof obj.syncWorkspace !== "boolean"
  ) {
    return undefined;
  }
  return {
    syncCoreSettings: obj.syncCoreSettings,
    syncAppearance: obj.syncAppearance,
    syncCommunityPlugins: obj.syncCommunityPlugins,
    syncWorkspace: obj.syncWorkspace,
  };
}

function extractClientPair(obj: Record<string, unknown>): AuthCredentials | null {
  const idRaw = obj.client_id ?? obj.clientId;
  const secretRaw = obj.client_secret ?? obj.clientSecret;
  if (typeof idRaw === "string" && typeof secretRaw === "string") {
    const clientId = idRaw.trim();
    const clientSecret = secretRaw.trim();
    if (clientId && clientSecret) {
      return { clientId, clientSecret };
    }
  }
  return null;
}

/**
 * Parses Google Cloud Console downloaded OAuth client JSON (`installed`, `web`, or flat object).
 */
export function parseGcpClientJson(raw: string): AuthCredentials {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.trim());
  } catch {
    throw new Error("JSON の形式が正しくありません。Google Cloud からダウンロードした JSON を確認してください。");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("有効な OAuth クライアント JSON オブジェクトではありません。");
  }

  const root = parsed as Record<string, unknown>;
  const candidates: Array<Record<string, unknown>> = [];

  if (root.installed && typeof root.installed === "object") {
    candidates.push(root.installed as Record<string, unknown>);
  }
  if (root.web && typeof root.web === "object") {
    candidates.push(root.web as Record<string, unknown>);
  }
  candidates.push(root);

  for (const candidate of candidates) {
    const pair = extractClientPair(candidate);
    if (pair) {
      return pair;
    }
  }

  throw new Error("JSON 内に client_id と client_secret が見つかりませんでした。");
}

/**
 * Exports non-token setup settings (Client ID/Secret + sync preferences) as a single-line JSON string
 * for easy transfer to a second device (Android / iOS / Windows).
 */
export function exportDeviceSetupPayload(creds: AuthCredentials, settings: PluginSettings): string {
  const clientId = creds.clientId.trim();
  const clientSecret = creds.clientSecret.trim();
  if (!clientId || !clientSecret) {
    throw new Error("Client ID と Client Secret を先に設定してください。");
  }

  const payload: DeviceSetupPayload = {
    type: "gdrive-vault-sync-setup",
    version: 1,
    clientId,
    clientSecret,
    remoteFolderPath: settings.remoteFolderPath,
    syncOnStartup: settings.syncOnStartup,
    syncIntervalMinutes: settings.syncIntervalMinutes,
    configSync: { ...settings.configSync },
    excludePatterns: [...settings.excludePatterns],
  };

  return JSON.stringify(payload);
}

/**
 * Parses a device transfer JSON string (or falls back to GCP client JSON if pasted by mistake).
 */
export function parseDeviceSetupPayload(
  raw: string
): Partial<PluginSettings> & { credentials: AuthCredentials } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.trim());
  } catch {
    throw new Error("インポート用 JSON の形式が正しくありません。");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("有効な JSON オブジェクトではありません。");
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.type !== "gdrive-vault-sync-setup") {
    const credentials = parseGcpClientJson(raw);
    return { credentials };
  }

  const clientId = typeof obj.clientId === "string" ? obj.clientId.trim() : "";
  const clientSecret = typeof obj.clientSecret === "string" ? obj.clientSecret.trim() : "";
  if (!clientId || !clientSecret) {
    throw new Error("設定 JSON に clientId または clientSecret が含まれていません。");
  }

  const result: Partial<PluginSettings> & { credentials: AuthCredentials } = {
    credentials: { clientId, clientSecret },
  };

  if (typeof obj.remoteFolderPath === "string" && obj.remoteFolderPath.trim()) {
    result.remoteFolderPath = obj.remoteFolderPath.trim();
  }
  if (typeof obj.syncOnStartup === "boolean") {
    result.syncOnStartup = obj.syncOnStartup;
  }
  const interval = sanitizeInterval(obj.syncIntervalMinutes);
  if (interval !== undefined) {
    result.syncIntervalMinutes = interval;
  }
  const configSync = sanitizeConfigSync(obj.configSync);
  if (configSync) {
    result.configSync = configSync;
  }
  if (Array.isArray(obj.excludePatterns)) {
    result.excludePatterns = obj.excludePatterns
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return result;
}
