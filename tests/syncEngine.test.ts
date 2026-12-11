import { describe, expect, it } from "vitest";
import { createEmptySnapshot, DEFAULT_SETTINGS } from "../src/constants";
import { IDriveClient } from "../src/drive/driveClient";
import { ILocalStateStore } from "../src/storage/localState";
import { SyncEngine } from "../src/sync/syncEngine";
import { IVaultStorage } from "../src/sync/vaultAdapter";
import {
  AuthCredentials,
  LocalFileStat,
  OAuthTokens,
  PluginSettings,
  RemoteFileEntry,
  RemoteFileMap,
  SyncRunReport,
  SyncSnapshot,
} from "../src/types";
import { computeMd5Hex } from "../src/utils/hash";
import { normalizePathNFC, splitPath } from "../src/utils/path";

const enc = new TextEncoder();
const dec = new TextDecoder();

function toBuf(text: string): ArrayBuffer {
  const bytes = enc.encode(text);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

function fromBuf(buf: ArrayBuffer): string {
  return dec.decode(new Uint8Array(buf));
}

class InMemoryVaultStorage implements IVaultStorage {
  readonly files = new Map<string, { data: ArrayBuffer; mtime: number }>();
  readonly trashed = new Map<string, ArrayBuffer>();
  private tick = 1000;

  setText(path: string, text: string): void {
    const norm = normalizePathNFC(path);
    this.tick += 10;
    this.files.set(norm, { data: toBuf(text), mtime: this.tick });
  }

  getText(path: string): string | undefined {
    const entry = this.files.get(normalizePathNFC(path));
    return entry ? fromBuf(entry.data) : undefined;
  }

  async listFiles(): Promise<LocalFileStat[]> {
    const list: LocalFileStat[] = [];
    for (const [path, entry] of this.files.entries()) {
      list.push({
        syncPath: path,
        localPath: path,
        mtime: entry.mtime,
        size: entry.data.byteLength,
      });
    }
    return list;
  }

  async readBinary(syncPath: string): Promise<ArrayBuffer> {
    const entry = this.files.get(normalizePathNFC(syncPath));
    if (!entry) throw new Error(`Missing local file: ${syncPath}`);
    return entry.data;
  }

  async writeBinary(syncPath: string, data: ArrayBuffer): Promise<{ mtime: number; size: number }> {
    const norm = normalizePathNFC(syncPath);
    this.tick += 10;
    this.files.set(norm, { data, mtime: this.tick });
    return { mtime: this.tick, size: data.byteLength };
  }

  async trashFile(syncPath: string): Promise<void> {
    const norm = normalizePathNFC(syncPath);
    const entry = this.files.get(norm);
    if (entry) {
      this.trashed.set(norm, entry.data);
      this.files.delete(norm);
    }
  }
}

class InMemoryDriveClient implements IDriveClient {
  readonly files = new Map<string, { entry: RemoteFileEntry; data: ArrayBuffer }>();
  readonly trashedIds = new Set<string>();
  private seq = 1;

  setRemoteText(path: string, text: string): RemoteFileEntry {
    const norm = normalizePathNFC(path);
    const data = toBuf(text);
    const existing = this.findByPath(norm);
    const id = existing?.entry.id ?? `drive-${this.seq++}`;
    const entry: RemoteFileEntry = {
      id,
      path: norm,
      name: splitPath(norm).name,
      md5Checksum: computeMd5Hex(data),
      modifiedTime: new Date(1_700_000_000_000 + this.seq * 1000).toISOString(),
      size: data.byteLength,
      parentId: "root-folder",
    };
    this.files.set(id, { entry, data });
    return entry;
  }

  getRemoteTextByPath(path: string): string | undefined {
    const found = this.findByPath(normalizePathNFC(path));
    return found ? fromBuf(found.data) : undefined;
  }

  private findByPath(path: string): { entry: RemoteFileEntry; data: ArrayBuffer } | undefined {
    for (const item of this.files.values()) {
      if (item.entry.path === path && !this.trashedIds.has(item.entry.id)) {
        return item;
      }
    }
    return undefined;
  }

  async ensureFolderPath(): Promise<string> {
    return "root-folder";
  }

  async listFilesRecursive(): Promise<RemoteFileMap> {
    const map: RemoteFileMap = new Map();
    for (const item of this.files.values()) {
      if (!this.trashedIds.has(item.entry.id)) {
        map.set(item.entry.path, item.entry);
      }
    }
    return map;
  }

  async downloadFile(fileId: string): Promise<ArrayBuffer> {
    const item = this.files.get(fileId);
    if (!item) throw new Error(`Missing remote file: ${fileId}`);
    return item.data;
  }

  async uploadNewFile(_rootId: string, syncPath: string, content: ArrayBuffer): Promise<RemoteFileEntry> {
    const norm = normalizePathNFC(syncPath);
    const id = `drive-${this.seq++}`;
    const entry: RemoteFileEntry = {
      id,
      path: norm,
      name: splitPath(norm).name,
      md5Checksum: computeMd5Hex(content),
      modifiedTime: new Date(1_700_000_000_000 + this.seq * 1000).toISOString(),
      size: content.byteLength,
      parentId: "root-folder",
    };
    this.files.set(id, { entry, data: content });
    return entry;
  }

  async updateFile(fileId: string, content: ArrayBuffer): Promise<RemoteFileEntry> {
    const existing = this.files.get(fileId);
    if (!existing) throw new Error(`Missing remote file: ${fileId}`);
    const updated: RemoteFileEntry = {
      ...existing.entry,
      md5Checksum: computeMd5Hex(content),
      modifiedTime: new Date(1_700_000_000_000 + ++this.seq * 1000).toISOString(),
      size: content.byteLength,
    };
    this.files.set(fileId, { entry: updated, data: content });
    return updated;
  }

  async trashFile(fileId: string): Promise<void> {
    this.trashedIds.add(fileId);
  }
}

class InMemoryStateStore implements ILocalStateStore {
  snapshot: SyncSnapshot = createEmptySnapshot();
  logs: SyncRunReport[] = [];
  creds: AuthCredentials = { clientId: "cid", clientSecret: "csec" };
  tokens: OAuthTokens | null = null;

  getCredentials(): AuthCredentials {
    return this.creds;
  }
  setCredentials(creds: AuthCredentials): void {
    this.creds = creds;
  }
  getTokens(): OAuthTokens | null {
    return this.tokens;
  }
  setTokens(tokens: OAuthTokens | null): void {
    this.tokens = tokens;
  }
  getSnapshot(): SyncSnapshot {
    return this.snapshot;
  }
  setSnapshot(snapshot: SyncSnapshot): void {
    this.snapshot = snapshot;
  }
  resetSnapshot(): void {
    this.snapshot = createEmptySnapshot();
  }
  getLogs(): SyncRunReport[] {
    return this.logs;
  }
  appendLog(report: SyncRunReport): void {
    this.logs.unshift(report);
  }
  clearLogs(): void {
    this.logs = [];
  }
}

function createHarness(settingsOverrides?: Partial<PluginSettings>) {
  const vault = new InMemoryVaultStorage();
  const drive = new InMemoryDriveClient();
  const state = new InMemoryStateStore();
  const settings: PluginSettings = {
    ...DEFAULT_SETTINGS,
    configSync: { ...DEFAULT_SETTINGS.configSync, ...(settingsOverrides?.configSync ?? {}) },
    ...settingsOverrides,
  };
  const fixedDate = new Date(2026, 11, 6, 10, 15, 30);
  const engine = new SyncEngine({
    vaultStorage: vault,
    driveClient: drive,
    localStateStore: state,
    getSettings: () => settings,
    now: () => fixedDate,
  });

  return { vault, drive, state, settings, engine };
}

describe("SyncEngine 3-way reconciliation", () => {
  it("uploads new local files and downloads new remote files", async () => {
    const { vault, drive, engine } = createHarness();
    vault.setText("notes/local.md", "hello local");
    drive.setRemoteText("notes/remote.md", "hello remote");

    const report = await engine.sync("manual");

    expect(report.uploaded).toBe(1);
    expect(report.downloaded).toBe(1);
    expect(report.errors).toBe(0);
    expect(drive.getRemoteTextByPath("notes/local.md")).toBe("hello local");
    expect(vault.getText("notes/remote.md")).toBe("hello remote");
  });

  it("propagates one-sided updates cleanly", async () => {
    const { vault, drive, engine } = createHarness();
    vault.setText("a.md", "v1");
    vault.setText("b.md", "v1");
    await engine.sync("manual");

    vault.setText("a.md", "v2-local");
    drive.setRemoteText("b.md", "v2-remote");

    const report = await engine.sync("manual");
    expect(report.uploaded).toBe(1);
    expect(report.downloaded).toBe(1);
    expect(drive.getRemoteTextByPath("a.md")).toBe("v2-local");
    expect(vault.getText("b.md")).toBe("v2-remote");
  });

  it("preserves both versions on conflict without data loss", async () => {
    const { vault, drive, engine } = createHarness();
    vault.setText("folder/note.md", "base");
    await engine.sync("manual");

    vault.setText("folder/note.md", "local-edit");
    drive.setRemoteText("folder/note.md", "remote-edit");

    const report = await engine.sync("manual");
    expect(report.conflicts).toBe(1);
    expect(vault.getText("folder/note.md")).toBe("remote-edit");
    expect(vault.getText("folder/note (conflict 2026-12-06_101530).md")).toBe("local-edit");
    expect(drive.getRemoteTextByPath("folder/note (conflict 2026-12-06_101530).md")).toBe("local-edit");
  });

  it("moves files to trash when deleted on one side without edit on the other", async () => {
    const { vault, drive, engine } = createHarness();
    vault.setText("del-local.md", "content1");
    vault.setText("del-remote.md", "content2");
    await engine.sync("manual");

    // Delete locally -> should trash on Drive
    vault.files.delete("del-local.md");
    // Delete remotely -> should trash locally
    const remoteEntry = Array.from(drive.files.values()).find((f) => f.entry.path === "del-remote.md")!;
    drive.trashedIds.add(remoteEntry.entry.id);

    const report = await engine.sync("manual");
    expect(report.trashedRemote).toBe(1);
    expect(report.trashedLocal).toBe(1);
    expect(drive.getRemoteTextByPath("del-local.md")).toBeUndefined();
    expect(vault.getText("del-remote.md")).toBeUndefined();
    expect(vault.trashed.has("del-remote.md")).toBe(true);
  });

  it("preserves edited side in delete-vs-edit conflicts", async () => {
    const { vault, drive, engine } = createHarness();
    vault.setText("keep-local.md", "base");
    vault.setText("keep-remote.md", "base");
    await engine.sync("manual");

    // Local edited, Remote deleted
    vault.setText("keep-local.md", "edited-locally");
    const r1 = Array.from(drive.files.values()).find((f) => f.entry.path === "keep-local.md")!;
    drive.trashedIds.add(r1.entry.id);

    // Local deleted, Remote edited
    vault.files.delete("keep-remote.md");
    drive.setRemoteText("keep-remote.md", "edited-remotely");

    const report = await engine.sync("manual");
    expect(report.uploaded).toBe(1);
    expect(report.downloaded).toBe(1);
    expect(drive.getRemoteTextByPath("keep-local.md")).toBe("edited-locally");
    expect(vault.getText("keep-remote.md")).toBe("edited-remotely");
  });

  it("handles .obsidian category toggles, hard-excludes self plugin, and sets configUpdated", async () => {
    const { vault, drive, engine } = createHarness({
      configSync: {
        syncCoreSettings: true,
        syncAppearance: true,
        syncCommunityPlugins: true,
        syncWorkspace: false,
      },
    });

    vault.setText(".obsidian/plugins/gdrive-vault-sync/main.js", "secret-self");
    vault.setText(".obsidian/workspace.json", "ws-local");
    drive.setRemoteText(".obsidian/app.json", '{"vimMode":true}');
    drive.setRemoteText(".obsidian/plugins/dataview/main.js", "dv");

    const report = await engine.sync("manual");
    expect(report.configUpdated).toBe(true);
    expect(drive.getRemoteTextByPath(".obsidian/plugins/gdrive-vault-sync/main.js")).toBeUndefined();
    expect(drive.getRemoteTextByPath(".obsidian/workspace.json")).toBeUndefined();
    expect(vault.getText(".obsidian/app.json")).toBe('{"vimMode":true}');
    expect(vault.getText(".obsidian/plugins/dataview/main.js")).toBe("dv");
  });

  it("treats NFD (iOS) and NFC (Windows) paths as the exact same file", async () => {
    const { vault, drive, engine } = createHarness();
    const nfdPath = "メモ/がっこう.md".normalize("NFD");
    const nfcPath = "メモ/がっこう.md".normalize("NFC");

    vault.setText(nfdPath, "same content");
    drive.setRemoteText(nfcPath, "same content");

    const report = await engine.sync("manual");
    expect(report.skipped).toBe(1);
    expect(report.conflicts).toBe(0);
    expect(report.uploaded).toBe(0);
    expect(report.downloaded).toBe(0);
  });
});
