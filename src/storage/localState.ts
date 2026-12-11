import { App } from "obsidian";
import { createEmptySnapshot, MAX_SYNC_LOGS, PLUGIN_ID } from "../constants";
import { AuthCredentials, OAuthTokens, SyncRunReport, SyncSnapshot } from "../types";

export interface ILocalStateStore {
  getCredentials(): AuthCredentials;
  setCredentials(creds: AuthCredentials): void;
  getTokens(): OAuthTokens | null;
  setTokens(tokens: OAuthTokens | null): void;
  getSnapshot(): SyncSnapshot;
  setSnapshot(snapshot: SyncSnapshot): void;
  resetSnapshot(): void;
  getLogs(): SyncRunReport[];
  appendLog(report: SyncRunReport): void;
  clearLogs(): void;
}

/**
 * Stores secrets (OAuth credentials, tokens) and per-device sync state outside the Vault
 * using Obsidian's vault-scoped storage helpers (`app.loadLocalStorage` / `app.saveLocalStorage`).
 */
export class ObsidianLocalStateStore implements ILocalStateStore {
  private readonly app: App;
  private readonly keyPrefix: string;

  constructor(app: App) {
    this.app = app;
    const vaultName = app.vault?.getName?.() ?? "default";
    this.keyPrefix = `${PLUGIN_ID}:${vaultName}:`;
  }

  private readRaw<T>(suffix: string): T | null {
    const key = `${this.keyPrefix}${suffix}`;
    try {
      const val = this.app.loadLocalStorage(key);
      if (val === null || val === undefined) {
        return null;
      }
      if (typeof val === "string") {
        return JSON.parse(val) as T;
      }
      return val as T;
    } catch {
      return null;
    }
  }

  private writeRaw(suffix: string, value: unknown): void {
    const key = `${this.keyPrefix}${suffix}`;
    this.app.saveLocalStorage(key, value === null ? null : JSON.stringify(value));
  }

  getCredentials(): AuthCredentials {
    const data = this.readRaw<Partial<AuthCredentials>>("credentials");
    return {
      clientId: data?.clientId ?? "",
      clientSecret: data?.clientSecret ?? "",
    };
  }

  setCredentials(creds: AuthCredentials): void {
    this.writeRaw("credentials", {
      clientId: creds.clientId.trim(),
      clientSecret: creds.clientSecret.trim(),
    });
  }

  getTokens(): OAuthTokens | null {
    const data = this.readRaw<Partial<OAuthTokens>>("tokens");
    if (!data || !data.accessToken || !data.refreshToken) {
      return null;
    }
    return {
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      expiresAt: typeof data.expiresAt === "number" ? data.expiresAt : 0,
      scope: data.scope,
    };
  }

  setTokens(tokens: OAuthTokens | null): void {
    this.writeRaw("tokens", tokens);
  }

  getSnapshot(): SyncSnapshot {
    const data = this.readRaw<Partial<SyncSnapshot>>("snapshot");
    if (!data || typeof data !== "object" || !data.files) {
      return createEmptySnapshot();
    }
    return {
      version: typeof data.version === "number" ? data.version : 1,
      lastSyncAt: typeof data.lastSyncAt === "number" ? data.lastSyncAt : 0,
      rootFolderId: typeof data.rootFolderId === "string" ? data.rootFolderId : "",
      files: data.files,
    };
  }

  setSnapshot(snapshot: SyncSnapshot): void {
    this.writeRaw("snapshot", snapshot);
  }

  resetSnapshot(): void {
    this.writeRaw("snapshot", createEmptySnapshot());
  }

  getLogs(): SyncRunReport[] {
    const data = this.readRaw<SyncRunReport[]>("logs");
    return Array.isArray(data) ? data : [];
  }

  appendLog(report: SyncRunReport): void {
    const existing = this.getLogs();
    const next = [report, ...existing].slice(0, MAX_SYNC_LOGS);
    this.writeRaw("logs", next);
  }

  clearLogs(): void {
    this.writeRaw("logs", []);
  }
}
