import { App, TFile } from "obsidian";
import { PLUGIN_ID } from "../constants";
import { LocalFileStat } from "../types";
import { localToSyncPath, normalizePathNFC, splitPath, syncToLocalPath } from "../utils/path";

export interface IVaultStorage {
  listFiles(): Promise<LocalFileStat[]>;
  readBinary(syncPath: string): Promise<ArrayBuffer>;
  writeBinary(syncPath: string, data: ArrayBuffer): Promise<{ mtime: number; size: number }>;
  trashFile(syncPath: string): Promise<void>;
}

/**
 * Low-level Vault storage using Obsidian's DataAdapter so both normal notes
 * and hidden files under `.obsidian/` are handled uniformly across Desktop/Android/iOS.
 */
export class ObsidianVaultStorage implements IVaultStorage {
  private readonly app: App;

  constructor(app: App) {
    this.app = app;
  }

  private get configDir(): string {
    return normalizePathNFC(this.app.vault.configDir || ".obsidian");
  }

  private shouldPruneFolder(localFolderPath: string): boolean {
    const norm = normalizePathNFC(localFolderPath).toLowerCase();
    const selfPluginDir = `${this.configDir.toLowerCase()}/plugins/${PLUGIN_ID}`;
    return norm === ".trash" || norm === ".git" || norm === selfPluginDir;
  }

  async listFiles(): Promise<LocalFileStat[]> {
    const adapter = this.app.vault.adapter;
    const files: LocalFileStat[] = [];
    const queue: string[] = [""];

    while (queue.length > 0) {
      const currentDir = queue.shift()!;
      const listed = await adapter.list(currentDir);

      for (const folder of listed.folders) {
        if (!this.shouldPruneFolder(folder)) {
          queue.push(folder);
        }
      }

      for (const filePath of listed.files) {
        const stat = await adapter.stat(filePath);
        files.push({
          syncPath: localToSyncPath(filePath, this.configDir),
          localPath: filePath,
          mtime: stat?.mtime ?? 0,
          size: stat?.size ?? 0,
        });
      }
    }

    return files;
  }

  private async ensureParentDirs(localFilePath: string): Promise<void> {
    const { dir } = splitPath(localFilePath);
    if (!dir) {
      return;
    }

    const parts = dir.split("/").filter(Boolean);
    let current = "";
    for (const part of parts) {
      current = current ? `${current}/${part}` : part;
      const exists = await this.app.vault.adapter.exists(current);
      if (!exists) {
        await this.app.vault.adapter.mkdir(current);
      }
    }
  }

  async readBinary(syncPath: string): Promise<ArrayBuffer> {
    const localPath = syncToLocalPath(syncPath, this.configDir);
    return this.app.vault.adapter.readBinary(localPath);
  }

  async writeBinary(syncPath: string, data: ArrayBuffer): Promise<{ mtime: number; size: number }> {
    const localPath = syncToLocalPath(syncPath, this.configDir);
    await this.ensureParentDirs(localPath);
    await this.app.vault.adapter.writeBinary(localPath, data);
    const stat = await this.app.vault.adapter.stat(localPath);
    return {
      mtime: stat?.mtime ?? Date.now(),
      size: stat?.size ?? data.byteLength,
    };
  }

  async trashFile(syncPath: string): Promise<void> {
    const localPath = syncToLocalPath(syncPath, this.configDir);
    const abstractFile = this.app.vault.getAbstractFileByPath(localPath);
    if (abstractFile instanceof TFile) {
      await this.app.fileManager.trashFile(abstractFile);
      return;
    }

    // Hidden files (e.g. `.obsidian/...`) are not indexed as TFile, so back them up to `.trash/` before removing.
    const adapter = this.app.vault.adapter;
    if (!(await adapter.exists(localPath))) {
      return;
    }

    const data = await adapter.readBinary(localPath);
    let trashTarget = `.trash/${localPath}`;
    if (await adapter.exists(trashTarget)) {
      trashTarget = `.trash/${Date.now()}_${localPath}`;
    }
    await this.ensureParentDirs(trashTarget);
    await adapter.writeBinary(trashTarget, data);
    await adapter.remove(localPath);
  }
}
