# GDrive Vault Sync

Sync your Obsidian vault with Google Drive across **Windows, Android, and iOS** (`isDesktopOnly: false`) using your own Google Cloud OAuth credentials (BYOK) and minimal `drive.file` permissions.

Windows / Android / iOS で動作する、セキュアな自己ホスト型（BYOK）Google Drive 双方向同期 Obsidian プラグインです。

## Key Features

- **Minimal Permission (`drive.file`)**: Only accesses files and folders created by this plugin. It cannot read or modify any other files in your Google Drive.
- **BYOK (Bring Your Own Key) — No Third-Party Server**: Uses your own free Google Cloud Project (`TVs and Limited-Input devices` OAuth Device Flow). Credentials and tokens are stored in Obsidian's device-local storage (`app.saveLocalStorage`) outside your vault.
- **Easy Onboarding & Multi-Device Transfer**:
  - Built-in **Setup guide** with direct Google Cloud Console links.
  - **Import GCP JSON** (`client_secret_*.json`) to configure credentials without manual typos.
  - **Transfer between devices** (Export / Import) to copy settings across desktop and mobile in seconds.
- **Safe Conflict & Trash Handling**:
  - Conflicts keep both versions (`<name> (conflict YYYY-MM-DD_HHmmss).<ext>`) to prevent data loss.
  - Deletions move remote files to Google Drive Trash and local notes via Obsidian's trash preferences (`fileManager.trashFile`).
- **Selective `.obsidian` Sync**: Toggle sync for Core preferences, Appearance/Themes/Snippets, Other community plugins, and Workspace layout independently (this plugin itself is always excluded).
- **Large File & Cross-Platform Support**: 2 MB chunked resumable upload and Range download, streaming O(1)-memory MD5, and Unicode NFC path normalization (Windows / Android / iOS).
- **Bilingual UI**: Automatically switches between English and Japanese based on Obsidian's language setting.

## Network & Privacy Disclosure

- **External Endpoints**: This plugin communicates **only** with official Google APIs:
  - `https://oauth2.googleapis.com` (OAuth 2.0 Device Flow & token refresh/revocation)
  - `https://www.googleapis.com` (Google Drive API v3)
- **No Developer Server or Telemetry**: There is no intermediary relay server, analytics, or telemetry. Your OAuth credentials, tokens, and vault data never leave your devices and your own Google Drive.
- **Local Secret Storage**: `clientId`, `clientSecret`, `accessToken`, `refreshToken`, and the local sync snapshot are stored outside the vault via `app.saveLocalStorage` so they are never synced to Google Drive.

## Hotkeys & Mobile Quick Actions

- Following Obsidian plugin guidelines, no default hotkey is assigned automatically.
- To bind a shortcut (such as `Ctrl + Shift + S` on Windows), open **Settings → Hotkeys**, search for **Sync with Google Drive now** (日本語環境: `Google Drive と今すぐ同期`), and set your preferred shortcut.
- On Android / iOS, you can assign **Sync with Google Drive now** under **Settings → Mobile → Quick action** or **Manage toolbar options**.

## Installation

### From Obsidian Community Plugins (once listed)
1. Open **Settings → Community plugins → Browse**.
2. Search for **GDrive Vault Sync** and click **Install**, then **Enable**.

### Via BRAT (Beta Testing)
1. Install the **BRAT** community plugin in Obsidian.
2. Open BRAT settings → **Add Beta plugin** and enter this repository URL.

### Initial Google Cloud Setup
Follow the built-in **Setup guide** button in plugin settings or see [docs/GCP_SETUP.md](docs/GCP_SETUP.md).

---

## 主な特徴（日本語）

- **最小権限スコープ (`drive.file`)**: プラグイン自身が作成したファイルのみにアクセスし、Google Drive 上の他ファイルには一切触れません。
- **自己ホスト型 OAuth (BYOK)**: 自前の無料 GCP プロジェクトのみで完結し、外部サーバーを経由しません。秘密情報は Vault 外に分離保存します。
- **導入・端末移行サポート**: 設定画面内の直リンク付きガイド、`client_secret_*.json` の読み込み、PC・スマホ間の1行JSON設定移行に対応しています。
- **競合・削除保護**: 競合時は両方保持（`conflict` 別名保存）、削除時はゴミ箱移動でデータ消失を防ぎます。
- **詳細ドキュメント**:
  - [Google Cloud Project & 端末セットアップ手順 (docs/GCP_SETUP.md)](docs/GCP_SETUP.md)
  - [コミュニティプラグイン公開・登録手順 (docs/COMMUNITY_RELEASE.md)](docs/COMMUNITY_RELEASE.md)
  - [仕様書 (docs/SPEC.md)](docs/SPEC.md)

## Development

```bash
npm install
npm test
npm run build
```
