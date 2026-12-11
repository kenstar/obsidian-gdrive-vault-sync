import { App, Modal } from "obsidian";
import { t } from "../i18n";
import { SyncActionType, SyncRunReport } from "../types";

function getActionLabel(action: SyncActionType): string {
  return t(`logModal.action.${action}`);
}

export class SyncLogModal extends Modal {
  private readonly logs: SyncRunReport[];

  constructor(app: App, logs: SyncRunReport[]) {
    super(app);
    this.logs = logs;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    this.setTitle(t("logModal.title"));

    if (this.logs.length === 0) {
      contentEl.createEl("p", { text: t("logModal.empty") });
      return;
    }

    const listEl = contentEl.createDiv({ cls: "gdrive-sync-log-list" });
    for (const run of this.logs) {
      const card = listEl.createDiv({ cls: "gdrive-sync-log-run" });
      const dateStr = new Date(run.startedAt).toLocaleString();
      const durationMs = Math.max(0, run.finishedAt - run.startedAt);
      card.createDiv({
        cls: "gdrive-sync-log-header",
        text: `${dateStr} (${run.trigger}) - ${(durationMs / 1000).toFixed(1)}s`,
      });

      card.createDiv({
        cls: "gdrive-sync-log-summary",
        text: t("logModal.summary", {
          uploaded: run.uploaded,
          downloaded: run.downloaded,
          trashedRemote: run.trashedRemote,
          trashedLocal: run.trashedLocal,
          conflicts: run.conflicts,
          skipped: run.skipped,
          errors: run.errors,
        }),
      });

      if (run.items.length === 0) {
        card.createDiv({ cls: "gdrive-sync-status-line", text: t("logModal.noChanges") });
        continue;
      }

      const ul = card.createEl("ul", { cls: "gdrive-sync-log-items" });
      for (const item of run.items) {
        const label = getActionLabel(item.action);
        const text = item.error
          ? `[${label}] ${item.path} — ${item.error}`
          : item.detail
            ? `[${label}] ${item.path} (${item.detail})`
            : `[${label}] ${item.path}`;
        const li = ul.createEl("li", { text });
        if (item.action === "error") {
          li.addClass("gdrive-sync-log-item-error");
        }
      }
    }
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
