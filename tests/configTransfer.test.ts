import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../src/constants";
import { PluginSettings } from "../src/types";
import {
  exportDeviceSetupPayload,
  parseDeviceSetupPayload,
  parseGcpClientJson,
} from "../src/utils/configTransfer";

describe("configTransfer", () => {
  it("parses Google Cloud installed OAuth JSON format", () => {
    const raw = JSON.stringify({
      installed: {
        client_id: " 12345.apps.googleusercontent.com ",
        project_id: "my-proj",
        client_secret: " GOCSPX-secret ",
      },
    });

    expect(parseGcpClientJson(raw)).toEqual({
      clientId: "12345.apps.googleusercontent.com",
      clientSecret: "GOCSPX-secret",
    });
  });

  it("parses web and flat OAuth JSON formats", () => {
    const webJson = JSON.stringify({
      web: { client_id: "web-id", client_secret: "web-sec" },
    });
    expect(parseGcpClientJson(webJson)).toEqual({
      clientId: "web-id",
      clientSecret: "web-sec",
    });

    const flatJson = JSON.stringify({
      clientId: "flat-id",
      clientSecret: "flat-sec",
    });
    expect(parseGcpClientJson(flatJson)).toEqual({
      clientId: "flat-id",
      clientSecret: "flat-sec",
    });
  });

  it("throws descriptive errors for invalid or incomplete GCP JSON", () => {
    expect(() => parseGcpClientJson("{not json")).toThrow("JSON の形式");
    expect(() => parseGcpClientJson("[]")).toThrow("オブジェクト");
    expect(() => parseGcpClientJson(JSON.stringify({ installed: { client_id: "only-id" } }))).toThrow(
      "client_id と client_secret"
    );
  });

  it("exports and imports device transfer payload without tokens and sanitizes fields", () => {
    const settings: PluginSettings = {
      ...DEFAULT_SETTINGS,
      remoteFolderPath: "ObsidianSync/MainVault",
      syncOnStartup: false,
      syncIntervalMinutes: 15,
      configSync: {
        syncCoreSettings: true,
        syncAppearance: false,
        syncCommunityPlugins: true,
        syncWorkspace: false,
      },
      excludePatterns: ["Private/", "*.tmp"],
    };

    const exported = exportDeviceSetupPayload(
      { clientId: " cid ", clientSecret: " csec " },
      settings
    );
    expect(exported).not.toContain("refreshToken");
    expect(exported).not.toContain("accessToken");

    const parsed = parseDeviceSetupPayload(exported);
    expect(parsed.credentials).toEqual({ clientId: "cid", clientSecret: "csec" });
    expect(parsed.remoteFolderPath).toBe("ObsidianSync/MainVault");
    expect(parsed.syncOnStartup).toBe(false);
    expect(parsed.syncIntervalMinutes).toBe(15);
    expect(parsed.configSync).toEqual(settings.configSync);
    expect(parsed.excludePatterns).toEqual(["Private/", "*.tmp"]);
  });

  it("ignores invalid syncIntervalMinutes and falls back to GCP JSON if pasted", () => {
    const malformedInterval = JSON.stringify({
      type: "gdrive-vault-sync-setup",
      version: 1,
      clientId: "cid",
      clientSecret: "csec",
      syncIntervalMinutes: 999,
      excludePatterns: [" ok ", 123, ""],
    });
    const parsed = parseDeviceSetupPayload(malformedInterval);
    expect(parsed.syncIntervalMinutes).toBeUndefined();
    expect(parsed.excludePatterns).toEqual(["ok"]);

    const gcpRaw = JSON.stringify({
      installed: { client_id: "gcp-id", client_secret: "gcp-sec" },
    });
    const fallbackParsed = parseDeviceSetupPayload(gcpRaw);
    expect(fallbackParsed.credentials).toEqual({
      clientId: "gcp-id",
      clientSecret: "gcp-sec",
    });
    expect(fallbackParsed.remoteFolderPath).toBeUndefined();
  });

  it("throws when exporting with missing credentials", () => {
    expect(() =>
      exportDeviceSetupPayload({ clientId: "", clientSecret: "sec" }, DEFAULT_SETTINGS)
    ).toThrow("Client ID と Client Secret");
  });
});
