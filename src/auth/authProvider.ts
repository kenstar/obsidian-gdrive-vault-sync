import {
  GOOGLE_DEVICE_CODE_URL,
  GOOGLE_DRIVE_SCOPE,
  GOOGLE_REVOKE_URL,
  GOOGLE_TOKEN_URL,
  TOKEN_REFRESH_SKEW_MS,
} from "../constants";
import { ILocalStateStore } from "../storage/localState";
import { AuthCredentials, DeviceCodeResponse, IHttpClient, OAuthTokens } from "../types";

export interface PollOptions {
  signal?: AbortSignal;
  onStatus?: (message: string) => void;
  wait?: (ms: number, signal?: AbortSignal) => Promise<void>;
}

export interface IAuthProvider {
  isAuthenticated(): boolean;
  getValidAccessToken(): Promise<string>;
  forceRefreshAccessToken(): Promise<string>;
  logout(): Promise<void>;
}

interface RawDeviceCodeJson {
  device_code?: string;
  user_code?: string;
  verification_url?: string;
  verification_uri?: string;
  expires_in?: number;
  interval?: number;
  error?: string;
  error_description?: string;
}

interface RawTokenJson {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
  error?: string;
  error_description?: string;
}

function encodeForm(params: Record<string, string>): string {
  return Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error("認証がキャンセルされました。"));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);

    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error("認証がキャンセルされました。"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * OAuth 2.0 Device Authorization Grant provider for Google Drive (`drive.file`).
 * Works identically on Windows, Android, and iOS without a local HTTP callback server.
 */
export class GoogleDeviceAuthProvider implements IAuthProvider {
  private readonly http: IHttpClient;
  private readonly localState: ILocalStateStore;
  private readonly now: () => number;
  private refreshPromise: Promise<string> | null = null;

  constructor(http: IHttpClient, localState: ILocalStateStore, now: () => number = () => Date.now()) {
    this.http = http;
    this.localState = localState;
    this.now = now;
  }

  isAuthenticated(): boolean {
    const tokens = this.localState.getTokens();
    return Boolean(tokens && tokens.refreshToken);
  }

  async requestDeviceCode(creds: AuthCredentials): Promise<DeviceCodeResponse> {
    const clientId = creds.clientId.trim();
    if (!clientId) {
      throw new Error("Client ID が設定されていません。");
    }

    const res = await this.http.request({
      url: GOOGLE_DEVICE_CODE_URL,
      method: "POST",
      contentType: "application/x-www-form-urlencoded",
      body: encodeForm({
        client_id: clientId,
        scope: GOOGLE_DRIVE_SCOPE,
      }),
    });

    const data = (res.json ?? {}) as RawDeviceCodeJson;
    if (res.status < 200 || res.status >= 300 || !data.device_code || !data.user_code) {
      const msg = data.error_description || data.error || `HTTP ${res.status}`;
      throw new Error(`デバイスコードの取得に失敗しました: ${msg}`);
    }

    return {
      deviceCode: data.device_code,
      userCode: data.user_code,
      verificationUrl: data.verification_url ?? data.verification_uri ?? "https://www.google.com/device",
      expiresIn: data.expires_in ?? 1800,
      interval: data.interval ?? 5,
    };
  }

  async pollForToken(
    creds: AuthCredentials,
    deviceCode: string,
    intervalSec: number,
    expiresInSec: number,
    signalOrOptions?: AbortSignal | PollOptions
  ): Promise<OAuthTokens> {
    const clientId = creds.clientId.trim();
    const clientSecret = creds.clientSecret.trim();
    if (!clientId || !clientSecret) {
      throw new Error("Client ID と Client Secret を入力してください。");
    }

    const options: PollOptions =
      signalOrOptions && "aborted" in signalOrOptions
        ? { signal: signalOrOptions }
        : (signalOrOptions ?? {});
    const { signal, onStatus } = options;
    const waitFn = options.wait ?? sleep;

    let currentIntervalMs = Math.max(1, intervalSec) * 1000;
    const deadline = this.now() + expiresInSec * 1000;

    while (this.now() < deadline) {
      if (signal?.aborted) {
        throw new Error("認証がキャンセルされました。");
      }

      await waitFn(currentIntervalMs, signal);

      if (signal?.aborted) {
        throw new Error("認証がキャンセルされました。");
      }

      let res;
      try {
        res = await this.http.request({
          url: GOOGLE_TOKEN_URL,
          method: "POST",
          contentType: "application/x-www-form-urlencoded",
          body: encodeForm({
            client_id: clientId,
            client_secret: clientSecret,
            device_code: deviceCode,
            grant_type: "urn:ietf:params:oauth:grant-type:device_code",
          }),
        });
      } catch {
        // Android/iOS OS suspends DNS/network when Obsidian is backgrounded during browser login.
        onStatus?.("一時的に通信できません（バックグラウンド制限等）。アプリに戻ると自動で再確認します...");
        continue;
      }

      const data = (res.json ?? {}) as RawTokenJson;

      if (res.status >= 200 && res.status < 300 && data.access_token && data.refresh_token) {
        const tokens: OAuthTokens = {
          accessToken: data.access_token,
          refreshToken: data.refresh_token,
          expiresAt: this.now() + (data.expires_in ?? 3600) * 1000,
          scope: data.scope,
        };
        this.localState.setTokens(tokens);
        return tokens;
      }

      if (res.status >= 500) {
        onStatus?.("Google サーバーの一時的な応答待機中...");
        continue;
      }

      const err = data.error ?? "";
      if (err === "authorization_pending") {
        onStatus?.("ブラウザでの承認を待機中...");
        continue;
      }
      if (err === "slow_down") {
        currentIntervalMs += 5000;
        onStatus?.("ブラウザでの承認を待機中...");
        continue;
      }
      if (err === "access_denied") {
        throw new Error("Google アカウントのアクセス許可が拒否されました。");
      }
      if (err === "expired_token") {
        throw new Error("認証コードの有効期限が切れました。もう一度お試しください。");
      }

      const detail = data.error_description || err || `HTTP ${res.status}`;
      throw new Error(`トークン取得エラー: ${detail}`);
    }

    throw new Error("認証がタイムアウトしました。もう一度お試しください。");
  }

  async getValidAccessToken(): Promise<string> {
    const tokens = this.localState.getTokens();
    if (!tokens) {
      throw new Error("Google アカウントにログインしていません。");
    }

    if (this.now() < tokens.expiresAt - TOKEN_REFRESH_SKEW_MS) {
      return tokens.accessToken;
    }

    return this.forceRefreshAccessToken();
  }

  async forceRefreshAccessToken(): Promise<string> {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = this.performRefresh().finally(() => {
      this.refreshPromise = null;
    });
    return this.refreshPromise;
  }

  private async performRefresh(): Promise<string> {
    const tokens = this.localState.getTokens();
    const creds = this.localState.getCredentials();

    if (!tokens || !tokens.refreshToken) {
      throw new Error("リフレッシュトークンがありません。再ログインしてください。");
    }
    if (!creds.clientId || !creds.clientSecret) {
      throw new Error("Client ID または Client Secret が設定されていません。");
    }

    const res = await this.http.request({
      url: GOOGLE_TOKEN_URL,
      method: "POST",
      contentType: "application/x-www-form-urlencoded",
      body: encodeForm({
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        refresh_token: tokens.refreshToken,
        grant_type: "refresh_token",
      }),
    });

    const data = (res.json ?? {}) as RawTokenJson;
    if (res.status >= 200 && res.status < 300 && data.access_token) {
      const updated: OAuthTokens = {
        accessToken: data.access_token,
        refreshToken: data.refresh_token || tokens.refreshToken,
        expiresAt: this.now() + (data.expires_in ?? 3600) * 1000,
        scope: data.scope ?? tokens.scope,
      };
      this.localState.setTokens(updated);
      return updated.accessToken;
    }

    if (data.error === "invalid_grant") {
      this.localState.setTokens(null);
      throw new Error("認証の有効期限が切れたか取り消されました。設定画面から再ログインしてください。");
    }

    const detail = data.error_description || data.error || `HTTP ${res.status}`;
    throw new Error(`トークン更新に失敗しました: ${detail}`);
  }

  async logout(): Promise<void> {
    const tokens = this.localState.getTokens();
    const tokenToRevoke = tokens?.refreshToken || tokens?.accessToken;
    this.localState.setTokens(null);

    if (!tokenToRevoke) {
      return;
    }

    try {
      await this.http.request({
        url: GOOGLE_REVOKE_URL,
        method: "POST",
        contentType: "application/x-www-form-urlencoded",
        body: encodeForm({ token: tokenToRevoke }),
      });
    } catch {
      // Ignore network errors during logout; local tokens are already cleared.
    }
  }
}
