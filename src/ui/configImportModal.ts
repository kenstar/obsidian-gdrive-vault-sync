import { App, Modal, Notice } from "obsidian";
import { t } from "../i18n";
import type GDriveVaultSyncPlugin from "../main";
import {
  exportDeviceSetupPayload,
  parseDeviceSetupPayload,
  parseGcpClientJson,
} from "../utils/configTransfer";

export class GcpJsonImportModal extends Modal {
  private readonly plugin: GDriveVaultSyncPlugin;
  private readonly onImported: () => void;

  constructor(app: App, plugin: GDriveVaultSyncPlugin, onImported: () => void) {
    super(app);
    this.plugin = plugin;
    this.onImported = onImported;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("gdrive-sync-auth-modal");
    this.setTitle(t("gcpImportModal.title"));

    contentEl.createEl("p", { text: t("gcpImportModal.desc") });

    const fileInput = contentEl.createEl("input", {
      type: "file",
      attr: { accept: ".json,application/json" },
    });
    fileInput.addClass("gdrive-sync-hidden-input");

    const fileRow = contentEl.createDiv({ cls: "gdrive-sync-auth-actions" });
    const pickBtn = fileRow.createEl("button", {
      cls: "mod-cta",
      text: t("gcpImportModal.chooseFile"),
    });
    pickBtn.addEventListener("click", () => {
      fileInput.click();
    });

    const textarea = contentEl.createEl("textarea", {
      cls: "gdrive-sync-transfer-textarea",
      attr: {
        placeholder: '{"installed":{"client_id":"...","client_secret":"..."}}',
      },
    });

    const errorEl = contentEl.createDiv({ cls: "gdrive-sync-status-line gdrive-sync-status-error" });

    const applyRawJson = (raw: string) => {
      errorEl.setText("");
      try {
        const creds = parseGcpClientJson(raw);
        const prev = this.plugin.localStateStore.getCredentials();
        if (prev.clientId && prev.clientId !== creds.clientId) {
          this.plugin.localStateStore.setTokens(null);
        }
        this.plugin.localStateStore.setCredentials(creds);
        new Notice(t("gcpImportModal.success"));
        this.onImported();
        this.close();
      } catch (err) {
        errorEl.setText(err instanceof Error ? err.message : String(err));
      }
    };

    fileInput.addEventListener("change", async () => {
      const file = fileInput.files?.[0];
      if (!file) {
        return;
      }
      try {
        const text = await file.text();
        textarea.value = text;
        applyRawJson(text);
      } catch (err) {
        errorEl.setText(err instanceof Error ? err.message : String(err));
      }
    });

    const actions = contentEl.createDiv({ cls: "gdrive-sync-auth-actions" });
    const importBtn = actions.createEl("button", {
      cls: "mod-cta",
      text: t("gcpImportModal.savePasted"),
    });
    importBtn.addEventListener("click", () => {
      applyRawJson(textarea.value);
    });

    const cancelBtn = actions.createEl("button", { text: t("gcpImportModal.cancel") });
    cancelBtn.addEventListener("click", () => this.close());
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

export class DeviceTransferModal extends Modal {
  private readonly plugin: GDriveVaultSyncPlugin;
  private readonly onImported: () => void;

  constructor(app: App, plugin: GDriveVaultSyncPlugin, onImported: () => void) {
    super(app);
    this.plugin = plugin;
    this.onImported = onImported;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("gdrive-sync-auth-modal");
    this.setTitle(t("transferModal.title"));

    // --- Export section ---
    contentEl.createDiv({
      cls: "gdrive-sync-section-title",
      text: t("transferModal.exportHeading"),
    });
    const callout = contentEl.createDiv({ cls: "gdrive-sync-callout" });
    callout.createEl("p", { text: t("transferModal.exportNote") });

    const creds = this.plugin.localStateStore.getCredentials();
    let exportedText = "";
    let exportError = "";
    try {
      exportedText = exportDeviceSetupPayload(creds, this.plugin.settings);
    } catch (err) {
      exportError = err instanceof Error ? err.message : String(err);
    }

    const exportArea = contentEl.createEl("textarea", {
      cls: "gdrive-sync-transfer-textarea",
      attr: { readonly: "true" },
    });
    exportArea.value = exportedText || exportError;

    const exportActions = contentEl.createDiv({ cls: "gdrive-sync-auth-actions" });
    const copyBtn = exportActions.createEl("button", {
      cls: "mod-cta",
      text: t("transferModal.copyBtn"),
    });
    copyBtn.disabled = !exportedText;
    copyBtn.addEventListener("click", async () => {
      if (!exportedText) return;
      try {
        await navigator.clipboard.writeText(exportedText);
        new Notice(t("transferModal.copied"));
      } catch {
        exportArea.select();
        new Notice(t("transferModal.copyFailed"));
      }
    });

    // --- Import section ---
    contentEl.createDiv({
      cls: "gdrive-sync-section-title",
      text: t("transferModal.importHeading"),
    });
    contentEl.createEl("p", { text: t("transferModal.importDesc") });

    const importArea = contentEl.createEl("textarea", {
      cls: "gdrive-sync-transfer-textarea",
      attr: {
        placeholder: '{"type":"gdrive-vault-sync-setup","version":1,...}',
      },
    });
    const errorEl = contentEl.createDiv({ cls: "gdrive-sync-status-line gdrive-sync-status-error" });

    const importActions = contentEl.createDiv({ cls: "gdrive-sync-auth-actions" });
    const importBtn = importActions.createEl("button", {
      cls: "mod-cta",
      text: t("transferModal.importBtn"),
    });
    importBtn.addEventListener("click", async () => {
      errorEl.setText("");
      try {
        const parsed = parseDeviceSetupPayload(importArea.value);
        const prev = this.plugin.localStateStore.getCredentials();
        if (prev.clientId && prev.clientId !== parsed.credentials.clientId) {
          this.plugin.localStateStore.setTokens(null);
        }
        this.plugin.localStateStore.setCredentials(parsed.credentials);

        if (parsed.remoteFolderPath !== undefined) {
          this.plugin.settings.remoteFolderPath = parsed.remoteFolderPath;
        }
        if (parsed.syncOnStartup !== undefined) {
          this.plugin.settings.syncOnStartup = parsed.syncOnStartup;
        }
        if (parsed.syncIntervalMinutes !== undefined) {
          this.plugin.settings.syncIntervalMinutes = parsed.syncIntervalMinutes;
        }
        if (parsed.configSync !== undefined) {
          this.plugin.settings.configSync = parsed.configSync;
        }
        if (parsed.excludePatterns !== undefined) {
          this.plugin.settings.excludePatterns = parsed.excludePatterns;
        }

        await this.plugin.saveSettings();
        this.plugin.rescheduleTimer();
        new Notice(t("transferModal.importSuccess"));
        this.onImported();
        this.close();
      } catch (err) {
        errorEl.setText(err instanceof Error ? err.message : String(err));
      }
    });

    const closeBtn = importActions.createEl("button", { text: t("transferModal.close") });
    closeBtn.addEventListener("click", () => this.close());
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
