import { App, Modal } from "obsidian";
import { t, TranslationKey } from "../i18n";

interface GuideStep {
  titleKey: TranslationKey;
  descKey: TranslationKey;
  url: string;
  buttonKey: TranslationKey;
}

const GUIDE_STEPS: GuideStep[] = [
  {
    titleKey: "guideModal.step1.title",
    descKey: "guideModal.step1.desc",
    url: "https://console.cloud.google.com/projectcreate",
    buttonKey: "guideModal.step1.btn",
  },
  {
    titleKey: "guideModal.step2.title",
    descKey: "guideModal.step2.desc",
    url: "https://console.cloud.google.com/apis/library/drive.googleapis.com",
    buttonKey: "guideModal.step2.btn",
  },
  {
    titleKey: "guideModal.step3.title",
    descKey: "guideModal.step3.desc",
    url: "https://console.cloud.google.com/apis/credentials/consent",
    buttonKey: "guideModal.step3.btn",
  },
  {
    titleKey: "guideModal.step4.title",
    descKey: "guideModal.step4.desc",
    url: "https://console.cloud.google.com/apis/credentials",
    buttonKey: "guideModal.step4.btn",
  },
];

export class SetupGuideModal extends Modal {
  constructor(app: App) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("gdrive-sync-guide-modal");
    this.setTitle(t("guideModal.title"));

    const callout = contentEl.createDiv({ cls: "gdrive-sync-callout" });
    callout.createEl("strong", { text: t("guideModal.freeTitle") });
    callout.createEl("p", { text: t("guideModal.freeBody") });

    for (const step of GUIDE_STEPS) {
      const card = contentEl.createDiv({ cls: "gdrive-sync-guide-step" });
      card.createDiv({ cls: "gdrive-sync-section-title", text: t(step.titleKey) });
      card.createEl("p", { text: t(step.descKey) });
      const btn = card.createEl("button", { text: t(step.buttonKey) });
      btn.addEventListener("click", () => {
        window.open(step.url, "_blank", "noopener");
      });
    }

    const noteBox = contentEl.createDiv({ cls: "gdrive-sync-callout" });
    noteBox.createEl("strong", { text: t("guideModal.warningTitle") });
    noteBox.createEl("p", { text: t("guideModal.warningBody") });

    const footer = contentEl.createDiv({ cls: "gdrive-sync-auth-actions" });
    const closeBtn = footer.createEl("button", { cls: "mod-cta", text: t("guideModal.close") });
    closeBtn.addEventListener("click", () => this.close());
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
