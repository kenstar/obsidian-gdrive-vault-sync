import { PLUGIN_ID, REMOTE_CONFIG_DIR } from "../constants";
import { PluginSettings } from "../types";

export type ObsidianConfigCategory = "core" | "appearance" | "plugins" | "workspace";

const HARD_EXCLUDED_FILENAMES = new Set([".ds_store", "thumbs.db", "desktop.ini"]);

/**
 * Normalizes slashes, trims leading/trailing slashes, collapses duplicate slashes,
 * and converts Unicode to NFC (prevents iOS NFD vs Windows/Android NFC duplicates).
 */
export function normalizePathNFC(p: string): string {
  const replaced = p.replace(/\\/g, "/").replace(/\/+/g, "/").replace(/^\/+|\/+$/g, "");
  return replaced.normalize("NFC");
}

/**
 * Maps a local vault path (using vault.configDir) to the canonical remote sync path (.obsidian/...).
 */
export function localToSyncPath(localPath: string, configDir: string): string {
  const normLocal = normalizePathNFC(localPath);
  const normConfig = normalizePathNFC(configDir);
  if (!normConfig || normConfig === REMOTE_CONFIG_DIR) {
    return normLocal;
  }
  if (normLocal === normConfig) {
    return REMOTE_CONFIG_DIR;
  }
  if (normLocal.startsWith(`${normConfig}/`)) {
    return `${REMOTE_CONFIG_DIR}/${normLocal.slice(normConfig.length + 1)}`;
  }
  return normLocal;
}

/**
 * Maps a canonical remote sync path (.obsidian/...) to the local vault path (using vault.configDir).
 */
export function syncToLocalPath(syncPath: string, configDir: string): string {
  const normSync = normalizePathNFC(syncPath);
  const normConfig = normalizePathNFC(configDir);
  if (!normConfig || normConfig === REMOTE_CONFIG_DIR) {
    return normSync;
  }
  if (normSync === REMOTE_CONFIG_DIR) {
    return normConfig;
  }
  if (normSync.startsWith(`${REMOTE_CONFIG_DIR}/`)) {
    return `${normConfig}/${normSync.slice(REMOTE_CONFIG_DIR.length + 1)}`;
  }
  return normSync;
}

/**
 * Paths that must never be synced regardless of user configuration.
 */
export function isHardExcluded(syncPath: string): boolean {
  const norm = normalizePathNFC(syncPath);
  if (!norm) {
    return true;
  }

  const lower = norm.toLowerCase();
  const selfPluginPrefix = `${REMOTE_CONFIG_DIR}/plugins/${PLUGIN_ID}`;
  if (lower === selfPluginPrefix || lower.startsWith(`${selfPluginPrefix}/`)) {
    return true;
  }
  if (lower === ".trash" || lower.startsWith(".trash/")) {
    return true;
  }
  if (lower === ".git" || lower.startsWith(".git/")) {
    return true;
  }

  const { name } = splitPath(lower);
  if (HARD_EXCLUDED_FILENAMES.has(name)) {
    return true;
  }

  return false;
}

/**
 * Classifies paths under .obsidian/ into toggleable sync categories.
 */
export function classifyObsidianConfigPath(syncPath: string): ObsidianConfigCategory | null {
  const norm = normalizePathNFC(syncPath);
  if (!norm.startsWith(`${REMOTE_CONFIG_DIR}/`)) {
    return null;
  }

  const rel = norm.slice(REMOTE_CONFIG_DIR.length + 1).toLowerCase();
  if (rel === "workspace.json" || rel === "workspace-mobile.json") {
    return "workspace";
  }
  if (
    rel === "appearance.json" ||
    rel === "themes" ||
    rel.startsWith("themes/") ||
    rel === "snippets" ||
    rel.startsWith("snippets/")
  ) {
    return "appearance";
  }
  if (
    rel === "community-plugins.json" ||
    rel === "plugins" ||
    rel.startsWith("plugins/")
  ) {
    return "plugins";
  }
  return "core";
}

function globToRegExp(pattern: string): RegExp {
  let regex = "^";
  let i = 0;
  while (i < pattern.length) {
    const ch = pattern[i];
    if (ch === "*") {
      if (pattern[i + 1] === "*") {
        if (pattern[i + 2] === "/") {
          regex += "(?:.*/)?";
          i += 3;
          continue;
        }
        regex += ".*";
        i += 2;
        continue;
      }
      regex += "[^/]*";
      i += 1;
    } else if (ch === "?") {
      regex += "[^/]";
      i += 1;
    } else {
      regex += ch.replace(/[.+^${}()|[\]\\]/g, "\\$&");
      i += 1;
    }
  }
  regex += "$";
  return new RegExp(regex, "i");
}

/**
 * Matches a normalized sync path against user-provided exclude patterns.
 * Supports folder prefixes (e.g. "Private/" or "Private"), exact names, and * / ** globs.
 */
export function matchesExcludePattern(syncPath: string, patterns: string[]): boolean {
  const norm = normalizePathNFC(syncPath);
  const { name } = splitPath(norm);

  for (const raw of patterns) {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    const clean = normalizePathNFC(trimmed);
    if (!clean) {
      continue;
    }

    if (trimmed.endsWith("/") && (norm === clean || norm.startsWith(`${clean}/`))) {
      return true;
    }

    if (!clean.includes("*") && !clean.includes("?")) {
      if (norm === clean || norm.startsWith(`${clean}/`) || (!clean.includes("/") && name === clean)) {
        return true;
      }
      continue;
    }

    const re = globToRegExp(clean);
    if (re.test(norm) || (!clean.includes("/") && re.test(name))) {
      return true;
    }
  }
  return false;
}

/**
 * Determines whether a given canonical sync path should participate in sync.
 */
export function shouldSyncPath(syncPath: string, settings: PluginSettings): boolean {
  const norm = normalizePathNFC(syncPath);
  if (isHardExcluded(norm)) {
    return false;
  }

  const category = classifyObsidianConfigPath(norm);
  if (category !== null) {
    switch (category) {
      case "core":
        if (!settings.configSync.syncCoreSettings) return false;
        break;
      case "appearance":
        if (!settings.configSync.syncAppearance) return false;
        break;
      case "plugins":
        if (!settings.configSync.syncCommunityPlugins) return false;
        break;
      case "workspace":
        if (!settings.configSync.syncWorkspace) return false;
        break;
    }
  }

  if (matchesExcludePattern(norm, settings.excludePatterns)) {
    return false;
  }

  return true;
}

/**
 * Generates a conflict backup filename preserving folder and extension.
 * Example: "folder/note.md" -> "folder/note (conflict 2026-12-06_095800).md"
 */
export function makeConflictPath(syncPath: string, date: Date = new Date()): string {
  const norm = normalizePathNFC(syncPath);
  const { dir, name } = splitPath(norm);
  const stamp = formatTimestamp(date);

  const dotIdx = name.lastIndexOf(".");
  let conflictName: string;
  if (dotIdx > 0) {
    const stem = name.slice(0, dotIdx);
    const ext = name.slice(dotIdx);
    conflictName = `${stem} (conflict ${stamp})${ext}`;
  } else {
    conflictName = `${name} (conflict ${stamp})`;
  }

  return dir ? `${dir}/${conflictName}` : conflictName;
}

function formatTimestamp(date: Date): string {
  const yyyy = String(date.getFullYear());
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  const ss = String(date.getSeconds()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}_${hh}${min}${ss}`;
}

export function splitPath(syncPath: string): { dir: string; name: string } {
  const norm = normalizePathNFC(syncPath);
  const idx = norm.lastIndexOf("/");
  if (idx === -1) {
    return { dir: "", name: norm };
  }
  return {
    dir: norm.slice(0, idx),
    name: norm.slice(idx + 1),
  };
}

/**
 * Escapes backslashes and single quotes for Google Drive API search queries.
 */
export function escapeDriveQuery(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}
