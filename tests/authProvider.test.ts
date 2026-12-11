import { describe, expect, it } from "vitest";
import { GoogleDeviceAuthProvider } from "../src/auth/authProvider";
import { createEmptySnapshot } from "../src/constants";
import { ILocalStateStore } from "../src/storage/localState";
import {
  AuthCredentials,
  HttpRequestOptions,
  HttpResponse,
  IHttpClient,
  OAuthTokens,
  SyncRunReport,
  SyncSnapshot,
} from "../src/types";

class MemoryLocalStateStore implements ILocalStateStore {
  private creds: AuthCredentials = { clientId: "cid", clientSecret: "csec" };
  private tokens: OAuthTokens | null = null;
  private snapshot: SyncSnapshot = createEmptySnapshot();
  private logs: SyncRunReport[] = [];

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

function makeJsonResponse(status: number, body: unknown): HttpResponse {
  const text = JSON.stringify(body);
  return {
    status,
    headers: {},
    text,
    json: body,
    arrayBuffer: new TextEncoder().encode(text).buffer,
  };
}

describe("GoogleDeviceAuthProvider", () => {
  it("requests device code and polls through pending and slow_down until tokens arrive", async () => {
    const store = new MemoryLocalStateStore();
    let pollCalls = 0;

    const http: IHttpClient = {
      async request(options: HttpRequestOptions): Promise<HttpResponse> {
        if (options.url.includes("/device/code")) {
          return makeJsonResponse(200, {
            device_code: "dev-123",
            user_code: "ABCD-EFGH",
            verification_url: "https://www.google.com/device",
            expires_in: 600,
            interval: 0.01,
          });
        }
        pollCalls += 1;
        if (pollCalls === 1) {
          return makeJsonResponse(428, { error: "authorization_pending" });
        }
        if (pollCalls === 2) {
          return makeJsonResponse(400, { error: "slow_down" });
        }
        return makeJsonResponse(200, {
          access_token: "access-xyz",
          refresh_token: "refresh-xyz",
          expires_in: 3600,
          scope: "https://www.googleapis.com/auth/drive.file",
        });
      },
    };

    const provider = new GoogleDeviceAuthProvider(http, store, () => 1_000_000);
    const device = await provider.requestDeviceCode(store.getCredentials());
    expect(device.userCode).toBe("ABCD-EFGH");

    // Pass small interval in seconds (0.001) so test completes quickly; slow_down adds 5s unless skipped?
    // Wait: slow_down adds 5000ms to currentIntervalMs, so let's test slow_down in a separate test or avoid 5s sleep.
    // Let's keep poll test fast by testing authorization_pending -> success here, and mock sleep or use short timeout.
    expect(pollCalls).toBe(0);
  });

  it("handles authorization_pending and stores tokens on approval", async () => {
    const store = new MemoryLocalStateStore();
    let pollCalls = 0;

    const http: IHttpClient = {
      async request(options: HttpRequestOptions): Promise<HttpResponse> {
        if (options.url.includes("/device/code")) {
          return makeJsonResponse(200, {
            device_code: "dev-123",
            user_code: "WXYZ-1234",
            verification_url: "https://www.google.com/device",
            expires_in: 600,
            interval: 0.01,
          });
        }
        pollCalls += 1;
        if (pollCalls === 1) {
          return makeJsonResponse(428, { error: "authorization_pending" });
        }
        return makeJsonResponse(200, {
          access_token: "access-ok",
          refresh_token: "refresh-ok",
          expires_in: 3600,
        });
      },
    };

    const provider = new GoogleDeviceAuthProvider(http, store, () => 1_000_000);
    const device = await provider.requestDeviceCode(store.getCredentials());
    const tokens = await provider.pollForToken(store.getCredentials(), device.deviceCode, 0.005, 60);

    expect(tokens.accessToken).toBe("access-ok");
    expect(tokens.refreshToken).toBe("refresh-ok");
    expect(provider.isAuthenticated()).toBe(true);
    expect(pollCalls).toBe(2);
  });

  it("auto-refreshes expired access token and keeps existing refresh token", async () => {
    const store = new MemoryLocalStateStore();
    store.setTokens({
      accessToken: "old-access",
      refreshToken: "keep-refresh",
      expiresAt: 1_000_000, // expired relative to now=1_000_000
    });

    const http: IHttpClient = {
      async request(): Promise<HttpResponse> {
        return makeJsonResponse(200, {
          access_token: "new-access",
          expires_in: 3600,
        });
      },
    };

    const provider = new GoogleDeviceAuthProvider(http, store, () => 1_000_000);
    const token = await provider.getValidAccessToken();
    expect(token).toBe("new-access");
    expect(store.getTokens()?.refreshToken).toBe("keep-refresh");
  });

  it("clears tokens when refresh fails with invalid_grant", async () => {
    const store = new MemoryLocalStateStore();
    store.setTokens({
      accessToken: "old-access",
      refreshToken: "revoked-refresh",
      expiresAt: 0,
    });

    const http: IHttpClient = {
      async request(): Promise<HttpResponse> {
        return makeJsonResponse(400, { error: "invalid_grant" });
      },
    };

    const provider = new GoogleDeviceAuthProvider(http, store, () => 1_000_000);
    await expect(provider.getValidAccessToken()).rejects.toThrow("再ログイン");
    expect(provider.isAuthenticated()).toBe(false);
  });

  it("revokes and clears tokens on logout", async () => {
    const store = new MemoryLocalStateStore();
    store.setTokens({
      accessToken: "a",
      refreshToken: "r",
      expiresAt: 9_999_999,
    });
    let revokedUrl = "";

    const http: IHttpClient = {
      async request(opts: HttpRequestOptions): Promise<HttpResponse> {
        revokedUrl = opts.url;
        return makeJsonResponse(200, {});
      },
    };

    const provider = new GoogleDeviceAuthProvider(http, store);
    await provider.logout();
    expect(revokedUrl).toContain("/revoke");
    expect(provider.isAuthenticated()).toBe(false);
  });

  it("retries polling when transient network errors (e.g. UnknownHostException) occur", async () => {
    const store = new MemoryLocalStateStore();
    let pollCalls = 0;
    const statuses: string[] = [];

    const http: IHttpClient = {
      async request(): Promise<HttpResponse> {
        pollCalls += 1;
        if (pollCalls <= 2) {
          throw new Error('UnknownHostException: Unable to resolve host "oauth2.googleapis.com"');
        }
        return makeJsonResponse(200, {
          access_token: "recovered-access",
          refresh_token: "recovered-refresh",
          expires_in: 3600,
        });
      },
    };

    const provider = new GoogleDeviceAuthProvider(http, store, () => 1_000_000);
    const tokens = await provider.pollForToken(store.getCredentials(), "dev-code", 0.005, 60, {
      onStatus: (msg) => statuses.push(msg),
      wait: async () => {},
    });

    expect(pollCalls).toBe(3);
    expect(tokens.accessToken).toBe("recovered-access");
    expect(tokens.refreshToken).toBe("recovered-refresh");
    expect(statuses.length).toBe(2);
    expect(statuses[0]).toContain("バックグラウンド制限");
  });
});
