import { REMOTE_CONFIG_DIR, SNAPSHOT_VERSION } from "../constants";
import { IDriveClient } from "../drive/driveClient";
import { ILocalStateStore } from "../storage/localState";
import {
  LocalFileStat,
  PluginSettings,
  RemoteFileEntry,
  SyncLogItem,
  SyncRunReport,
  SyncSnapshot,
  SyncSnapshotEntry,
} from "../types";
import { computeMd5Hex } from "../utils/hash";
import { makeConflictPath, normalizePathNFC, shouldSyncPath } from "../utils/path";
import { IVaultStorage } from "./vaultAdapter";

export interface SyncEngineDeps {
  vaultStorage: IVaultStorage;
  driveClient: IDriveClient;
  localStateStore: ILocalStateStore;
  getSettings: () => PluginSettings;
  now?: () => Date;
}

interface LocalHashedFile extends LocalFileStat {
  md5: string;
}

function isConfigPath(syncPath: string): boolean {
  return normalizePathNFC(syncPath).startsWith(`${REMOTE_CONFIG_DIR}/`);
}

/**
 * 3-way bidirectional sync engine comparing Local (L), Remote (R), and Base Snapshot (B).
 */
export class SyncEngine {
  private readonly vault: IVaultStorage;
  private readonly drive: IDriveClient;
  private readonly stateStore: ILocalStateStore;
  private readonly getSettings: () => PluginSettings;
  private readonly now: () => Date;
  private running = false;

  constructor(deps: SyncEngineDeps) {
    this.vault = deps.vaultStorage;
    this.drive = deps.driveClient;
    this.stateStore = deps.localStateStore;
    this.getSettings = deps.getSettings;
    this.now = deps.now ?? (() => new Date());
  }

  isRunning(): boolean {
    return this.running;
  }

  async sync(trigger: "manual" | "startup" | "interval"): Promise<SyncRunReport> {
    if (this.running) {
      throw new Error("同期処理がすでに実行中です。");
    }

    this.running = true;
    const startedAt = this.now().getTime();
    const settings = this.getSettings();

    const report: SyncRunReport = {
      startedAt,
      finishedAt: startedAt,
      trigger,
      uploaded: 0,
      downloaded: 0,
      trashedRemote: 0,
      trashedLocal: 0,
      conflicts: 0,
      skipped: 0,
      errors: 0,
      configUpdated: false,
      items: [],
    };

    try {
      const prevSnapshot = this.stateStore.getSnapshot();
      const rootFolderId = await this.drive.ensureFolderPath(settings.remoteFolderPath);

      // If remote folder changed, clear base snapshot so we don't misinterpret files as deleted.
      const baseFiles: Record<string, SyncSnapshotEntry> =
        prevSnapshot.rootFolderId && prevSnapshot.rootFolderId !== rootFolderId
          ? {}
          : { ...prevSnapshot.files };

      const localMap = await this.collectLocalFiles(settings, baseFiles);
      const remoteAll = await this.drive.listFilesRecursive(rootFolderId);
      const remoteMap = new Map<string, RemoteFileEntry>();
      for (const [path, entry] of remoteAll.entries()) {
        if (shouldSyncPath(path, settings)) {
          remoteMap.set(path, entry);
        }
      }

      const allPaths = new Set<string>([
        ...localMap.keys(),
        ...remoteMap.keys(),
        ...Object.keys(baseFiles),
      ]);

      const nextFiles: Record<string, SyncSnapshotEntry> = { ...baseFiles };

      for (const path of Array.from(allPaths).sort()) {
        const local = localMap.get(path);
        const remote = remoteMap.get(path);
        const base = baseFiles[path];

        try {
          const item = await this.reconcilePath(
            path,
            rootFolderId,
            local,
            remote,
            base,
            nextFiles,
            report
          );
          if (item && item.action !== "skip") {
            report.items.push(item);
          }
        } catch (err) {
          report.errors += 1;
          const message = err instanceof Error ? err.message : String(err);
          report.items.push({
            path,
            action: "error",
            error: message,
          });
        }
      }

      const nextSnapshot: SyncSnapshot = {
        version: SNAPSHOT_VERSION,
        lastSyncAt: this.now().getTime(),
        rootFolderId,
        files: nextFiles,
      };
      this.stateStore.setSnapshot(nextSnapshot);

      report.finishedAt = this.now().getTime();
      this.stateStore.appendLog(report);
      return report;
    } catch (err) {
      report.errors += 1;
      report.finishedAt = this.now().getTime();
      report.items.push({
        path: "(sync)",
        action: "error",
        error: err instanceof Error ? err.message : String(err),
      });
      this.stateStore.appendLog(report);
      throw err;
    } finally {
      this.running = false;
    }
  }

  private async collectLocalFiles(
    settings: PluginSettings,
    baseFiles: Record<string, SyncSnapshotEntry>
  ): Promise<Map<string, LocalHashedFile>> {
    const rawFiles = await this.vault.listFiles();
    const map = new Map<string, LocalHashedFile>();

    for (const stat of rawFiles) {
      const path = normalizePathNFC(stat.syncPath);
      if (!shouldSyncPath(path, settings)) {
        continue;
      }

      const base = baseFiles[path];
      let md5: string;
      if (base && base.localMtime === stat.mtime && base.localSize === stat.size && base.md5) {
        md5 = base.md5;
      } else {
        const content = await this.vault.readBinary(path);
        md5 = computeMd5Hex(content);
      }

      map.set(path, {
        ...stat,
        syncPath: path,
        md5,
      });
    }

    return map;
  }

  private async reconcilePath(
    path: string,
    rootFolderId: string,
    local: LocalHashedFile | undefined,
    remote: RemoteFileEntry | undefined,
    base: SyncSnapshotEntry | undefined,
    nextFiles: Record<string, SyncSnapshotEntry>,
    report: SyncRunReport
  ): Promise<SyncLogItem | null> {
    // Case 1: Present on both Local and Remote
    if (local && remote) {
      if (local.md5 === remote.md5Checksum) {
        report.skipped += 1;
        nextFiles[path] = {
          path,
          md5: local.md5,
          driveFileId: remote.id,
          localMtime: local.mtime,
          localSize: local.size,
          remoteModifiedTime: remote.modifiedTime,
        };
        return { path, action: "skip" };
      }

      if (base && local.md5 === base.md5 && remote.md5Checksum !== base.md5) {
        await this.downloadAndRecord(path, remote, nextFiles);
        report.downloaded += 1;
        if (isConfigPath(path)) report.configUpdated = true;
        return { path, action: "download", detail: "リモート更新を取得" };
      }

      if (base && local.md5 !== base.md5 && remote.md5Checksum === base.md5) {
        const content = await this.vault.readBinary(path);
        const updated = await this.drive.updateFile(remote.id, content);
        nextFiles[path] = {
          path,
          md5: local.md5,
          driveFileId: updated.id || remote.id,
          localMtime: local.mtime,
          localSize: local.size,
          remoteModifiedTime: updated.modifiedTime,
        };
        report.uploaded += 1;
        return { path, action: "upload", detail: "ローカル更新を反映" };
      }

      // Conflict: both sides modified or both created independently with different contents
      const conflictPath = makeConflictPath(path, this.now());
      const localContent = await this.vault.readBinary(path);
      const conflictStat = await this.vault.writeBinary(conflictPath, localContent);
      const uploadedConflict = await this.drive.uploadNewFile(rootFolderId, conflictPath, localContent);

      nextFiles[conflictPath] = {
        path: conflictPath,
        md5: local.md5,
        driveFileId: uploadedConflict.id,
        localMtime: conflictStat.mtime,
        localSize: conflictStat.size,
        remoteModifiedTime: uploadedConflict.modifiedTime,
      };

      await this.downloadAndRecord(path, remote, nextFiles);
      report.conflicts += 1;
      if (isConfigPath(path)) report.configUpdated = true;
      return {
        path,
        action: "conflict",
        detail: `ローカル版を ${conflictPath} に退避し、リモート版を取得`,
      };
    }

    // Case 2: Local only
    if (local && !remote) {
      if (!base) {
        const content = await this.vault.readBinary(path);
        const created = await this.drive.uploadNewFile(rootFolderId, path, content);
        nextFiles[path] = {
          path,
          md5: local.md5,
          driveFileId: created.id,
          localMtime: local.mtime,
          localSize: local.size,
          remoteModifiedTime: created.modifiedTime,
        };
        report.uploaded += 1;
        return { path, action: "upload", detail: "新規アップロード" };
      }

      if (local.md5 === base.md5) {
        await this.vault.trashFile(path);
        delete nextFiles[path];
        report.trashedLocal += 1;
        if (isConfigPath(path)) report.configUpdated = true;
        return { path, action: "trash_local", detail: "リモート削除を反映しゴミ箱へ移動" };
      }

      // Delete vs Edit conflict: preserve local edits by re-uploading
      const content = await this.vault.readBinary(path);
      const recreated = await this.drive.uploadNewFile(rootFolderId, path, content);
      nextFiles[path] = {
        path,
        md5: local.md5,
        driveFileId: recreated.id,
        localMtime: local.mtime,
        localSize: local.size,
        remoteModifiedTime: recreated.modifiedTime,
      };
      report.uploaded += 1;
      return {
        path,
        action: "upload",
        detail: "削除と編集が競合したためローカル編集版を保護して再アップロード",
      };
    }

    // Case 3: Remote only
    if (!local && remote) {
      if (!base) {
        await this.downloadAndRecord(path, remote, nextFiles);
        report.downloaded += 1;
        if (isConfigPath(path)) report.configUpdated = true;
        return { path, action: "download", detail: "新規ダウンロード" };
      }

      if (remote.md5Checksum === base.md5) {
        await this.drive.trashFile(remote.id);
        delete nextFiles[path];
        report.trashedRemote += 1;
        return { path, action: "trash_remote", detail: "ローカル削除を反映しDriveゴミ箱へ移動" };
      }

      // Delete vs Edit conflict: preserve remote edits by downloading
      await this.downloadAndRecord(path, remote, nextFiles);
      report.downloaded += 1;
      if (isConfigPath(path)) report.configUpdated = true;
      return {
        path,
        action: "download",
        detail: "削除と編集が競合したためリモート編集版を保護して取得",
      };
    }

    // Case 4: Deleted on both sides
    delete nextFiles[path];
    return null;
  }

  private async downloadAndRecord(
    path: string,
    remote: RemoteFileEntry,
    nextFiles: Record<string, SyncSnapshotEntry>
  ): Promise<void> {
    const content = await this.drive.downloadFile(remote.id, remote.size);
    const stat = await this.vault.writeBinary(path, content);
    const md5 = remote.md5Checksum || computeMd5Hex(content);
    nextFiles[path] = {
      path,
      md5,
      driveFileId: remote.id,
      localMtime: stat.mtime,
      localSize: stat.size,
      remoteModifiedTime: remote.modifiedTime,
    };
  }
}
