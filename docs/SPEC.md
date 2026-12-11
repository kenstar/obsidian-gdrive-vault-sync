# GDrive Vault Sync 仕様書

## 1. 概要
`GDrive Vault Sync` は、Windows / Android / iOS で動作する Obsidian 向けの Google Drive 双方向同期プラグインです。
最小権限スコープ (`https://www.googleapis.com/auth/drive.file`) と自己管理型の OAuth 2.0 クライアント（BYOK: Bring Your Own Key）を採用し、外部中継サーバーを介さずにユーザー自身の Google Cloud Project と Google Drive のみと通信します。

---

## 2. アーキテクチャ

将来的な認証方式の拡張（例: 公開配布用クライアントや OAuth PKCE 中継対応）とテスト容易性のため、責務を以下の 4 層に分離しています。

```text
+-------------------------------------------------------------------+
|                        Obsidian Plugin Layer                      |
|   src/main.ts / src/ui/{settingsTab,deviceAuthModal,syncLogModal} |
+----------------------------------+--------------------------------+
                                   |
          +------------------------+------------------------+
          v                                                 v
+------------------------+                        +-----------------------+
|   Auth Layer           |                        |  Sync Engine          |
|   IAuthProvider        |                        |  src/sync/syncEngine  |
|   GoogleDeviceAuth     |                        |  3-way merge & log    |
+-----------+------------+                        +-----+-----------+-----+
            |                                           |           |
            v                                           v           v
+------------------------+                 +----------------+  +---------------+
|   Local State Store    |                 |  Drive Client  |  | Vault Storage |
|   ILocalStateStore     |                 |  IDriveClient  |  | IVaultStorage |
|   (Vault外ローカル保存) |                 |  drive.file    |  | vault.adapter |
+------------------------+                 +-------+--------+  +---------------+
                                                   |
                                                   v
                                           +---------------+
                                           | IHttpClient   |
                                           | requestUrl    |
                                           +---------------+
```

---

## 3. セキュリティ設計

1. **最小権限スコープ (`drive.file`)**
   - プラグインが作成・開いたファイルおよびフォルダのみにアクセス権を限定します。
   - ユーザーの Google Drive 内にある他の既存ファイル・写真等には一切アクセスできません。
2. **認証情報・同期スナップショットの Vault 外分離**
   - `clientId` / `clientSecret` / `accessToken` / `refreshToken` / `SyncSnapshot` / 同期ログは、`app.saveLocalStorage`（利用不可時は `window.localStorage`）へ保存します。
   - Vault 内の `data.json` には同期設定（対象フォルダ名・タイマー・除外ルール等）のみを保存し、認証秘密情報が誤って同期・共有されることを防ぎます。
3. **強制除外リスト（ハードコード）**
   - 以下は設定にかかわらず常に同期対象外とします。
     - `.obsidian/plugins/gdrive-vault-sync/**`（本プラグイン自身）
     - `.trash/**`（ローカルゴミ箱）
     - `.git/**`
     - `.DS_Store`, `Thumbs.db`, `desktop.ini`
4. **Google 公開形式ファイルの除外**
   - Google Docs / Sheets / Slides 等のネイティブ形式（`application/vnd.google-apps.*` でフォルダ以外）は同期対象からスキップします。

---

## 4. 3-way 同期判定マトリクス

前回の同期完了状態（Base Snapshot `B`）、現在のローカル状態（Local `L`）、現在のリモート状態（Remote `R`）の MD5 ハッシュを比較して判定します。

| Local (`L`) | Remote (`R`) | Base (`B`) | 条件 | 実行アクション |
| :---: | :---: | :---: | :--- | :--- |
| あり | あり | あり/なし | `L.md5 === R.md5` | **Skip**（スナップショットを最新化） |
| あり | あり | あり | `L.md5 === B.md5 && R.md5 !== B.md5` | **Download**（リモート更新をローカルへ反映） |
| あり | あり | あり | `L.md5 !== B.md5 && R.md5 === B.md5` | **Upload**（ローカル更新をリモートへ反映） |
| あり | あり | あり/なし | 上記以外（双方変更、または基準なし不一致） | **Conflict（両方残す）**: ローカル内容を `<stem> (conflict YYYY-MM-DD_HHmmss)<ext>` に保存＋リモートへ新規アップロードし、元パスへリモート版をダウンロード |
| あり | なし | なし | 新規ローカル作成 | **Upload**（新規ファイル作成） |
| あり | なし | あり | `L.md5 === B.md5` | **Trash Local**（リモート削除を反映しローカルを `.trash` へ移動） |
| あり | なし | あり | `L.md5 !== B.md5` | **Upload（削除vs編集競合）**: データ保護優先でローカル編集版を新規アップロード |
| なし | あり | なし | 新規リモート取得 | **Download**（新規ダウンロード） |
| なし | あり | あり | `R.md5 === B.md5` | **Trash Remote**（ローカル削除を反映し Drive ゴミ箱へ移動） |
| なし | あり | あり | `R.md5 !== B.md5` | **Download（削除vs編集競合）**: データ保護優先でリモート編集版をダウンロード |
| なし | なし | あり | 双方削除済み | スナップショットからエントリを削除 |

### ローカル高速化
- ローカルファイルの `mtime` と `size` が前回スナップショットと一致する場合は、ファイル読み込みと MD5 再計算を省略し、スナップショットの MD5 を再利用します。

---

## 5. `.obsidian` 共用設定の同期仕様

ローカルでは `app.vault.configDir`（通常 `.obsidian`、カスタム設定名にも対応）を使用しつつ、リモート（Google Drive）上の標準パスは `.obsidian/...` に統一してマッピングします。

| カテゴリ | 対象パス（正規化後） | 初期値 |
| :--- | :--- | :---: |
| 基本設定・コアプラグイン | `.obsidian/app.json`, `hotkeys.json`, `core-plugins.json`, `bookmarks.json`, `daily-notes.json`, `templates.json`, `types.json` 等（下記3カテゴリ以外の `.obsidian/**`） | **ON** |
| 外観・テーマ・CSSスニペット | `.obsidian/appearance.json`, `.obsidian/themes/**`, `.obsidian/snippets/**` | **ON** |
| 他コミュニティプラグイン | `.obsidian/community-plugins.json`, `.obsidian/plugins/**`（本プラグイン自身は強制除外） | **ON** |
| 画面レイアウト（ワークスペース） | `.obsidian/workspace.json`, `.obsidian/workspace-mobile.json` | **OFF** |

- `.obsidian/` 配下のファイルがダウンロードまたはローカルゴミ箱移動された場合、同期完了時に「設定が更新されました。反映するには Obsidian を再起動してください」という通知を表示します。

---

## 6. クロスプラットフォーム互換性 (Windows / Android / iOS)

1. **`isDesktopOnly: false`**: Node.js 固有モジュール（`fs`, `path`, `crypto`, `http`, `Buffer` 等）を一切使用せず、Obsidian の `Vault` / `DataAdapter` / `requestUrl` と Web 標準 API（`Uint8Array`, `TextEncoder`, `TextDecoder`）および Pure TypeScript MD5 で実装しています。
2. **Unicode パス正規化 (NFC)**: iOS/macOS の NFD 表現と Windows/Android の NFC 表現の差異による重複・誤競合を防ぐため、すべての同期パスを `String.prototype.normalize('NFC')` に統一します。
3. **OAuth 2.0 Device Authorization Grant**: ローカル HTTP サーバーやカスタム URI スキームに依存せず、3 OS すべてでブラウザの `https://www.google.com/device` にコードを入力するだけで認証できます。
4. **削除保護**:
   - リモート削除は Drive API の `{ trashed: true }` により Google Drive のゴミ箱へ移動します。
   - ローカル削除は通常ファイルなら `app.vault.trash(file, false)`、隠しファイル（`.obsidian/**`）なら `.trash/` へ退避した上で元ファイルを削除します。
