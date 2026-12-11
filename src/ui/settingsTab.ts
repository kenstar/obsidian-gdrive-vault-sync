import { App, Notice, PluginSettingTab, Setting } from "obsidian";
import { t } from "../i18n";
import type GDriveVaultSyncPlugin from "../main";
import { SyncIntervalMinutes } from "../types";
import { DeviceTransferModal, GcpJsonImportModal } from "./configImportModal";
import { DeviceAuthModal } from "./deviceAuthModal";
import { SetupGuideModal } from "./setupGuideModal";
import { SyncLogModal } from "./syncLogModal";

export class GDriveSyncSettingTab extends PluginSettingTab {
  private readonly plugin: GDriveVaultSyncPlugin;

  constructor(app: App, plugin: GDriveVaultSyncPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    // --- Authentication (no top-level heading per Obsidian UI guidelines) ---
    new Setting(containerEl)
      .setName(t("settings.setupGuide.name"))
      .setDesc(t("settings.setupGuide.desc"))
      .addButton((btn) => {
        btn.setButtonText(t("settings.setupGuide.btn")).onClick(() => {
          new SetupGuideModal(this.app).open();
        });
      });

    new Setting(containerEl)
      .setName(t("settings.gcpJson.name"))
      .setDesc(t("settings.gcpJson.desc"))
      .addButton((btn) => {
        btn.setButtonText(t("settings.gcpJson.btn")).onClick(() => {
          new GcpJsonImportModal(this.app, this.plugin, () => this.display()).open();
        });
      });

    new Setting(containerEl)
      .setName(t("settings.transfer.name"))
      .setDesc(t("settings.transfer.desc"))
      .addButton((btn) => {
        btn.setButtonText(t("settings.transfer.btn")).onClick(() => {
          new DeviceTransferModal(this.app, this.plugin, () => this.display()).open();
        });
      });

    const creds = this.plugin.localStateStore.getCredentials();
    const isAuthed = this.plugin.authProvider.isAuthenticated();

    new Setting(containerEl)
      .setName(t("settings.clientId.name"))
      .setDesc(t("settings.clientId.desc"))
      .addText((text) => {
        text
          .setPlaceholder("xxxxx.apps.googleusercontent.com")
          .setValue(creds.clientId)
          .onChange((val) => {
            const current = this.plugin.localStateStore.getCredentials();
            this.plugin.localStateStore.setCredentials({
              ...current,
              clientId: val,
            });
          });
      });

    new Setting(containerEl)
      .setName(t("settings.clientSecret.name"))
      .setDesc(t("settings.clientSecret.desc"))
      .addText((text) => {
        text.inputEl.type = "password";
        text
          .setPlaceholder("GOCSPX-...")
          .setValue(creds.clientSecret)
          .onChange((val) => {
            const current = this.plugin.localStateStore.getCredentials();
            this.plugin.localStateStore.setCredentials({
              ...current,
              clientSecret: val,
            });
          });
      });

    new Setting(containerEl)
      .setName(t("settings.authStatus.name"))
      .setDesc(isAuthed ? t("settings.authStatus.connected") : t("settings.authStatus.disconnected"))
      .addButton((btn) => {
        if (isAuthed) {
          btn
            .setButtonText(t("settings.authStatus.signOut"))
            .setWarning()
            .onClick(async () => {
              await this.plugin.authProvider.logout();
              new Notice(t("settings.authStatus.signedOutNotice"));
              this.display();
            });
        } else {
          btn
            .setButtonText(t("settings.authStatus.signIn"))
            .setCta()
            .onClick(() => {
              const latestCreds = this.plugin.localStateStore.getCredentials();
              if (!latestCreds.clientId.trim() || !latestCreds.clientSecret.trim()) {
                new Notice(t("settings.authStatus.missingCreds"));
                return;
              }
              new DeviceAuthModal(this.app, this.plugin.authProvider, latestCreds, () => {
                this.display();
              }).open();
            });
        }
      });

    // --- Remote folder & schedule ---
    new Setting(containerEl).setName(t("settings.heading.sync")).setHeading();

    new Setting(containerEl)
      .setName(t("settings.remoteFolder.name"))
      .setDesc(t("settings.remoteFolder.desc"))
      .addText((text) => {
        text
          .setPlaceholder("ObsidianSync/Vault")
          .setValue(this.plugin.settings.remoteFolderPath)
          .onChange(async (val) => {
            this.plugin.settings.remoteFolderPath = val.trim() || `ObsidianSync/${this.app.vault.getName()}`;
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName(t("settings.syncOnStartup.name"))
      .setDesc(t("settings.syncOnStartup.desc"))
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.syncOnStartup).onChange(async (val) => {
          this.plugin.settings.syncOnStartup = val;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName(t("settings.interval.name"))
      .setDesc(t("settings.interval.desc"))
      .addDropdown((dropdown) => {
        dropdown
          .addOption("0", t("settings.interval.0"))
          .addOption("5", t("settings.interval.5"))
          .addOption("15", t("settings.interval.15"))
          .addOption("30", t("settings.interval.30"))
          .addOption("60", t("settings.interval.60"))
          .setValue(String(this.plugin.settings.syncIntervalMinutes))
          .onChange(async (val) => {
            this.plugin.settings.syncIntervalMinutes = Number(val) as SyncIntervalMinutes;
            await this.plugin.saveSettings();
            this.plugin.rescheduleTimer();
          });
      });

    // --- .obsidian config sync ---
    new Setting(containerEl).setName(t("settings.heading.vaultConfig")).setHeading();
    containerEl.createEl("p", {
      cls: "setting-item-description",
      text: t("settings.vaultConfig.note"),
    });

    new Setting(containerEl)
      .setName(t("settings.coreConfig.name"))
      .setDesc(t("settings.coreConfig.desc"))
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.configSync.syncCoreSettings).onChange(async (val) => {
          this.plugin.settings.configSync.syncCoreSettings = val;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName(t("settings.appearance.name"))
      .setDesc(t("settings.appearance.desc"))
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.configSync.syncAppearance).onChange(async (val) => {
          this.plugin.settings.configSync.syncAppearance = val;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName(t("settings.communityPlugins.name"))
      .setDesc(t("settings.communityPlugins.desc"))
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.configSync.syncCommunityPlugins).onChange(async (val) => {
          this.plugin.settings.configSync.syncCommunityPlugins = val;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName(t("settings.workspace.name"))
      .setDesc(t("settings.workspace.desc"))
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.configSync.syncWorkspace).onChange(async (val) => {
          this.plugin.settings.configSync.syncWorkspace = val;
          await this.plugin.saveSettings();
        });
      });

    // --- Exclusions ---
    new Setting(containerEl).setName(t("settings.heading.exclusions")).setHeading();

    new Setting(containerEl)
      .setName(t("settings.excludePatterns.name"))
      .setDesc(t("settings.excludePatterns.desc"))
      .addTextArea((area) => {
        area.inputEl.addClass("gdrive-sync-textarea");
        area
          .setPlaceholder("Private/\n*.tmp")
          .setValue(this.plugin.settings.excludePatterns.join("\n"))
          .onChange(async (val) => {
            this.plugin.settings.excludePatterns = val
              .split(/\r?\n/)
              .map((line) => line.trim())
              .filter(Boolean);
            await this.plugin.saveSettings();
          });
      });

    // --- Maintenance ---
    new Setting(containerEl).setName(t("settings.heading.maintenance")).setHeading();

    new Setting(containerEl)
      .setName(t("settings.syncNow.name"))
      .setDesc(t("settings.syncNow.desc"))
      .addButton((btn) => {
        btn
          .setButtonText(t("settings.syncNow.btn"))
          .setCta()
          .onClick(async () => {
            await this.plugin.runSync("manual");
          });
      });

    new Setting(containerEl)
      .setName(t("settings.logs.name"))
      .setDesc(t("settings.logs.desc"))
      .addButton((btn) => {
        btn.setButtonText(t("settings.logs.btn")).onClick(() => {
          const logs = this.plugin.localStateStore.getLogs();
          new SyncLogModal(this.app, logs).open();
        });
      });

    new Setting(containerEl)
      .setName(t("settings.reset.name"))
      .setDesc(t("settings.reset.desc"))
      .addButton((btn) => {
        btn
          .setButtonText(t("settings.reset.btn"))
          .setWarning()
          .onClick(() => {
            this.plugin.localStateStore.resetSnapshot();
            new Notice(t("settings.reset.notice"));
          });
      });
  }
}
