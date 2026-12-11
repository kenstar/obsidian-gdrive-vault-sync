import { App, Modal, Notice } from "obsidian";
import { GoogleDeviceAuthProvider } from "../auth/authProvider";
import { t } from "../i18n";
import { AuthCredentials, DeviceCodeResponse } from "../types";

export class DeviceAuthModal extends Modal {
  private readonly authProvider: GoogleDeviceAuthProvider;
  private readonly credentials: AuthCredentials;
  private readonly onSuccess: () => void;
  private abortController: AbortController | null = null;
  private wakeCurrentWait: (() => void) | null = null;
  private visibilityListener: (() => void) | null = null;
  private focusListener: (() => void) | null = null;

  constructor(
    app: App,
    authProvider: GoogleDeviceAuthProvider,
    credentials: AuthCredentials,
    onSuccess: () => void
  ) {
    super(app);
    this.authProvider = authProvider;
    this.credentials = credentials;
    this.onSuccess = onSuccess;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("gdrive-sync-auth-modal");
    this.setTitle(t("authModal.title"));

    const statusEl = contentEl.createDiv({
      cls: "gdrive-sync-status-line",
      text: t("authModal.requestingCode"),
    });

    const bodyEl = contentEl.createDiv({ cls: "gdrive-sync-auth-modal" });
    this.abortController = new AbortController();

    void this.startFlow(bodyEl, statusEl);
  }

  private waitWithWakeup(ms: number, signal?: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(new Error("Authentication canceled."));
        return;
      }

      const cleanup = () => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", onAbort);
        if (this.wakeCurrentWait === wake) {
          this.wakeCurrentWait = null;
        }
      };

      const wake = () => {
        cleanup();
        resolve();
      };

      const onAbort = () => {
        cleanup();
        reject(new Error("Authentication canceled."));
      };

      const timer = setTimeout(wake, ms);
      this.wakeCurrentWait = wake;
      signal?.addEventListener("abort", onAbort, { once: true });
    });
  }

  private triggerImmediateCheck(): void {
    this.wakeCurrentWait?.();
  }

  private async startFlow(bodyEl: HTMLElement, statusEl: HTMLElement): Promise<void> {
    const signal = this.abortController?.signal;

    let deviceData: DeviceCodeResponse;
    try {
      deviceData = await this.authProvider.requestDeviceCode(this.credentials);
    } catch (err) {
      statusEl.addClass("gdrive-sync-status-error");
      statusEl.setText(err instanceof Error ? err.message : String(err));
      return;
    }

    if (signal?.aborted) {
      return;
    }

    statusEl.setText(t("authModal.enterCodePrompt"));

    bodyEl.createEl("p", {
      text: t("authModal.step1"),
    });

    const codeBox = bodyEl.createDiv({ cls: "gdrive-sync-code-box" });
    codeBox.createSpan({ cls: "gdrive-sync-user-code", text: deviceData.userCode });

    const copyBtn = codeBox.createEl("button", { text: t("authModal.copy") });
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(deviceData.userCode);
        new Notice(t("authModal.copied"));
      } catch {
        new Notice(t("authModal.copyFailed"));
      }
    });

    bodyEl.createEl("p", {
      text: t("authModal.step2", { url: deviceData.verificationUrl }),
    });

    const actions = bodyEl.createDiv({ cls: "gdrive-sync-auth-actions" });
    const openBtn = actions.createEl("button", {
      cls: "mod-cta",
      text: t("authModal.openPage"),
    });
    openBtn.addEventListener("click", () => {
      window.open(deviceData.verificationUrl, "_blank", "noopener");
    });

    const checkNowBtn = actions.createEl("button", {
      text: t("authModal.checkNow"),
    });
    checkNowBtn.addEventListener("click", () => {
      this.triggerImmediateCheck();
    });

    const cancelBtn = actions.createEl("button", { text: t("authModal.cancel") });
    cancelBtn.addEventListener("click", () => {
      this.close();
    });

    const waitEl = bodyEl.createDiv({
      cls: "gdrive-sync-status-line",
      text: t("authModal.waiting"),
    });

    this.visibilityListener = () => {
      if (document.visibilityState === "visible") {
        this.triggerImmediateCheck();
      }
    };
    this.focusListener = () => {
      this.triggerImmediateCheck();
    };
    document.addEventListener("visibilitychange", this.visibilityListener);
    window.addEventListener("focus", this.focusListener);

    try {
      await this.authProvider.pollForToken(
        this.credentials,
        deviceData.deviceCode,
        deviceData.interval,
        deviceData.expiresIn,
        {
          signal,
          onStatus: (msg) => {
            if (!signal?.aborted) {
              waitEl.removeClass("gdrive-sync-status-error");
              waitEl.setText(msg);
            }
          },
          wait: (ms, sig) => this.waitWithWakeup(ms, sig),
        }
      );
      if (!signal?.aborted) {
        new Notice(t("authModal.success"));
        this.onSuccess();
        this.close();
      }
    } catch (err) {
      if (!signal?.aborted) {
        waitEl.addClass("gdrive-sync-status-error");
        waitEl.setText(err instanceof Error ? err.message : String(err));
      }
    }
  }

  onClose(): void {
    if (this.visibilityListener) {
      document.removeEventListener("visibilitychange", this.visibilityListener);
      this.visibilityListener = null;
    }
    if (this.focusListener) {
      window.removeEventListener("focus", this.focusListener);
      this.focusListener = null;
    }
    this.wakeCurrentWait = null;
    this.abortController?.abort();
    this.abortController = null;
    this.contentEl.empty();
  }
}
