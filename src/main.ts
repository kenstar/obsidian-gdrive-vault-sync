import { moment, Notice, Platform, Plugin } from "obsidian";
import { GoogleDeviceAuthProvider } from "./auth/authProvider";
import { DEFAULT_SETTINGS, PLUGIN_NAME } from "./constants";
import { GoogleDriveClient } from "./drive/driveClient";
import { setLocale, t } from "./i18n";
import { ILocalStateStore, ObsidianLocalStateStore } from "./storage/localState";
import { SyncEngine } from "./sync/syncEngine";
import { ObsidianVaultStorage } from "./sync/vaultAdapter";
import { PluginSettings } from "./types";
import { GDriveSyncSettingTab } from "./ui/settingsTab";
import { SyncLogModal } from "./ui/syncLogModal";
import { ObsidianHttpClient } from "./utils/http";

export default class GDriveVaultSyncPlugin extends Plugin {
  settings!: PluginSettings;
  localStateStore!: ILocalStateStore;
  authProvider!: GoogleDeviceAuthProvider;
  private driveClient!: GoogleDriveClient;
  private syncEngine!: SyncEngine;
  private statusBarEl: HTMLElement | null = null;
  private timerId: number | null = null;

  async onload(): Promise<void> {
    setLocale(moment.locale());
    await this.loadSettings();

    const httpClient = new ObsidianHttpClient();
    this.localStateStore = new ObsidianLocalStateStore(this.app);
    this.authProvider = new GoogleDeviceAuthProvider(httpClient, this.localStateStore);
    this.driveClient = new GoogleDriveClient(httpClient, this.authProvider);
    const vaultStorage = new ObsidianVaultStorage(this.app);

    this.syncEngine = new SyncEngine({
      vaultStorage,
      driveClient: this.driveClient,
      localStateStore: this.localStateStore,
      getSettings: () => this.settings,
    });

    this.addRibbonIcon("refresh-cw", t("ribbon.syncNow"), async () => {
      await this.runSync("manual");
    });

    if (!Platform.isMobile) {
      this.statusBarEl = this.addStatusBarItem();
      this.setStatusBarText(t("status.idle"));
    }

    this.addCommand({
      id: "sync-now",
      name: t("cmd.syncNow"),
      callback: async () => {
        await this.runSync("manual");
      },
    });

    this.addCommand({
      id: "open-sync-logs",
      name: t("cmd.openSyncLogs"),
      callback: () => {
        new SyncLogModal(this.app, this.localStateStore.getLogs()).open();
      },
    });

    this.addSettingTab(new GDriveSyncSettingTab(this.app, this));

    this.app.workspace.onLayoutReady(() => {
      if (this.settings.syncOnStartup && this.authProvider.isAuthenticated()) {
        void this.runSync("startup");
      }
      this.rescheduleTimer();
    });
  }

  onunload(): void {
    this.clearSyncTimer();
  }

  private clearSyncTimer(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  rescheduleTimer(): void {
    this.clearSyncTimer();
    const minutes = this.settings.syncIntervalMinutes;
    if (!minutes || minutes <= 0) {
      return;
    }

    const intervalMs = minutes * 60 * 1000;
    this.timerId = this.registerInterval(
      window.setInterval(() => {
        if (this.authProvider.isAuthenticated() && !this.syncEngine.isRunning()) {
          void this.runSync("interval");
        }
      }, intervalMs)
    );
  }

  private setStatusBarText(text: string): void {
    if (this.statusBarEl) {
      this.statusBarEl.setText(text);
    }
  }

  async runSync(trigger: "manual" | "startup" | "interval"): Promise<void> {
    if (!this.authProvider.isAuthenticated()) {
      if (trigger === "manual") {
        new Notice(`${PLUGIN_NAME}: ${t("notice.loginRequired")}`);
      }
      return;
    }

    if (this.syncEngine.isRunning()) {
      if (trigger === "manual") {
        new Notice(`${PLUGIN_NAME}: ${t("notice.alreadyRunning")}`);
      }
      return;
    }

    this.setStatusBarText(t("status.syncing"));
    if (trigger === "manual") {
      new Notice(`${PLUGIN_NAME}: ${t("notice.syncStarted")}`);
    }

    try {
      const report = await this.syncEngine.sync(trigger);
      const summary = t("summary.format", {
        uploaded: report.uploaded,
        downloaded: report.downloaded,
        trashed: report.trashedRemote + report.trashedLocal,
        conflicts: report.conflicts,
        errors: report.errors,
      });

      this.setStatusBarText(`GDrive: ${summary}`);

      if (trigger === "manual" || report.errors > 0 || report.conflicts > 0 || report.uploaded + report.downloaded > 0) {
        new Notice(`${PLUGIN_NAME}: ${t("notice.syncCompleted", { summary })}`);
      }

      if (report.configUpdated) {
        new Notice(`${PLUGIN_NAME}: ${t("notice.configUpdated")}`, 8000);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.setStatusBarText(t("status.error"));
      new Notice(`${PLUGIN_NAME}: ${t("notice.syncError", { message })}`, 8000);
    }
  }

  async loadSettings(): Promise<void> {
    const raw = (await this.loadData()) as Partial<PluginSettings> | null;
    const defaultFolder = `ObsidianSync/${this.app.vault.getName() || "Vault"}`;
    this.settings = {
      ...DEFAULT_SETTINGS,
      remoteFolderPath: defaultFolder,
      ...(raw ?? {}),
      configSync: {
        ...DEFAULT_SETTINGS.configSync,
        ...(raw?.configSync ?? {}),
      },
      excludePatterns: Array.isArray(raw?.excludePatterns) ? raw.excludePatterns : [],
    };
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }
}
