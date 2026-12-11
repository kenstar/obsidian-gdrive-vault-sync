import { describe, expect, it } from "vitest";
import { detectLocale, getLocale, I18N_DICTIONARIES, setLocale, t } from "../src/i18n";

describe("i18n", () => {
  it("detects Japanese and defaults other locales to English", () => {
    expect(detectLocale("ja")).toBe("ja");
    expect(detectLocale("ja-JP")).toBe("ja");
    expect(detectLocale("JA")).toBe("ja");
    expect(detectLocale("en")).toBe("en");
    expect(detectLocale("en-US")).toBe("en");
    expect(detectLocale("fr")).toBe("en");
    expect(detectLocale(undefined)).toBe("en");
  });

  it("switches active locale and interpolates template parameters", () => {
    setLocale("en-US");
    expect(getLocale()).toBe("en");
    expect(t("cmd.syncNow")).toBe("Sync with Google Drive now");
    expect(t("notice.syncCompleted", { summary: "ok" })).toBe("Sync completed: ok");

    setLocale("ja-JP");
    expect(getLocale()).toBe("ja");
    expect(t("cmd.syncNow")).toBe("Google Drive と今すぐ同期");
    expect(t("notice.syncCompleted", { summary: "ok" })).toBe("同期完了: ok");

    // Reset back to default English
    setLocale("en");
  });

  it("has matching translation keys between en and ja dictionaries with non-empty values", () => {
    const enKeys = Object.keys(I18N_DICTIONARIES.en).sort();
    const jaKeys = Object.keys(I18N_DICTIONARIES.ja).sort();
    expect(jaKeys).toEqual(enKeys);

    for (const key of enKeys) {
      expect(I18N_DICTIONARIES.en[key as keyof typeof I18N_DICTIONARIES.en].length).toBeGreaterThan(0);
      expect(I18N_DICTIONARIES.ja[key as keyof typeof I18N_DICTIONARIES.ja].length).toBeGreaterThan(0);
    }
  });

  it("keeps English section headings free of the word 'settings'", () => {
    const headingKeys = Object.keys(I18N_DICTIONARIES.en).filter((k) =>
      k.startsWith("settings.heading.")
    );
    expect(headingKeys.length).toBeGreaterThan(0);
    for (const key of headingKeys) {
      const value = I18N_DICTIONARIES.en[key as keyof typeof I18N_DICTIONARIES.en];
      expect(value.toLowerCase()).not.toContain("settings");
    }
  });
});
