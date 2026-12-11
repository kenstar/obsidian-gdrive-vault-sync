import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../src/constants";
import { PluginSettings } from "../src/types";
import {
  classifyObsidianConfigPath,
  escapeDriveQuery,
  isHardExcluded,
  localToSyncPath,
  makeConflictPath,
  matchesExcludePattern,
  normalizePathNFC,
  shouldSyncPath,
  syncToLocalPath,
} from "../src/utils/path";

function cloneSettings(overrides?: Partial<PluginSettings>): PluginSettings {
  return {
    ...DEFAULT_SETTINGS,
    configSync: { ...DEFAULT_SETTINGS.configSync, ...(overrides?.configSync ?? {}) },
    ...overrides,
  };
}

describe("path utilities", () => {
  it("normalizes slashes and Unicode NFD to NFC", () => {
    const nfd = "フォルダ/がっこう\\テスト.md".normalize("NFD");
    const expected = "フォルダ/がっこう/テスト.md".normalize("NFC");
    expect(normalizePathNFC(`//${nfd}//`)).toBe(expected);
  });

  it("maps custom configDir to and from .obsidian", () => {
    expect(localToSyncPath(".obsidian-mobile/app.json", ".obsidian-mobile")).toBe(
      ".obsidian/app.json"
    );
    expect(syncToLocalPath(".obsidian/app.json", ".obsidian-mobile")).toBe(
      ".obsidian-mobile/app.json"
    );
    expect(localToSyncPath("notes/daily.md", ".obsidian-mobile")).toBe("notes/daily.md");
  });

  it("enforces hard exclusions for self plugin, .trash, .git, and OS junk", () => {
    expect(isHardExcluded(".obsidian/plugins/gdrive-vault-sync/main.js")).toBe(true);
    expect(isHardExcluded(".obsidian/plugins/gdrive-vault-sync/data.json")).toBe(true);
    expect(isHardExcluded(".obsidian/plugins/other-plugin/main.js")).toBe(false);
    expect(isHardExcluded(".trash/deleted.md")).toBe(true);
    expect(isHardExcluded(".git/HEAD")).toBe(true);
    expect(isHardExcluded("folder/.DS_Store")).toBe(true);
    expect(isHardExcluded("Thumbs.db")).toBe(true);
  });

  it("classifies .obsidian categories accurately", () => {
    expect(classifyObsidianConfigPath("notes/hello.md")).toBeNull();
    expect(classifyObsidianConfigPath(".obsidian/app.json")).toBe("core");
    expect(classifyObsidianConfigPath(".obsidian/hotkeys.json")).toBe("core");
    expect(classifyObsidianConfigPath(".obsidian/appearance.json")).toBe("appearance");
    expect(classifyObsidianConfigPath(".obsidian/themes/Minimal/theme.css")).toBe("appearance");
    expect(classifyObsidianConfigPath(".obsidian/snippets/custom.css")).toBe("appearance");
    expect(classifyObsidianConfigPath(".obsidian/community-plugins.json")).toBe("plugins");
    expect(classifyObsidianConfigPath(".obsidian/plugins/dataview/main.js")).toBe("plugins");
    expect(classifyObsidianConfigPath(".obsidian/workspace.json")).toBe("workspace");
    expect(classifyObsidianConfigPath(".obsidian/workspace-mobile.json")).toBe("workspace");
  });

  it("respects config category toggles and user exclude patterns", () => {
    const settings = cloneSettings({
      configSync: {
        syncCoreSettings: true,
        syncAppearance: false,
        syncCommunityPlugins: true,
        syncWorkspace: false,
      },
      excludePatterns: ["Private/", "*.tmp", "drafts/*.md"],
    });

    expect(shouldSyncPath(".obsidian/app.json", settings)).toBe(true);
    expect(shouldSyncPath(".obsidian/appearance.json", settings)).toBe(false);
    expect(shouldSyncPath(".obsidian/snippets/test.css", settings)).toBe(false);
    expect(shouldSyncPath(".obsidian/plugins/dataview/main.js", settings)).toBe(true);
    expect(shouldSyncPath(".obsidian/plugins/gdrive-vault-sync/main.js", settings)).toBe(false);
    expect(shouldSyncPath(".obsidian/workspace.json", settings)).toBe(false);
    expect(shouldSyncPath("Private/secret.md", settings)).toBe(false);
    expect(shouldSyncPath("notes/temp.tmp", settings)).toBe(false);
    expect(shouldSyncPath("drafts/post.md", settings)).toBe(false);
    expect(shouldSyncPath("notes/post.md", settings)).toBe(true);
    expect(matchesExcludePattern("Private/a/b.md", ["Private/"])).toBe(true);
  });

  it("generates deterministic conflict paths", () => {
    const date = new Date(2026, 11, 6, 9, 58, 5);
    expect(makeConflictPath("folder/note.md", date)).toBe(
      "folder/note (conflict 2026-12-06_095805).md"
    );
    expect(makeConflictPath("README", date)).toBe("README (conflict 2026-12-06_095805)");
  });

  it("escapes single quotes and backslashes for Drive queries", () => {
    expect(escapeDriveQuery("John's \\Notes")).toBe("John\\'s \\\\Notes");
  });
});
