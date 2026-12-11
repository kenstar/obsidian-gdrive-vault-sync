# Obsidian 公式コミュニティプラグイン登録・公開手順

このプラグインは Obsidian 公式審査（`ObsidianReviewBot` および公式レビュアー確認）向けのコード・メタデータ整備が完了しています。以下の手順で GitHub リポジトリ公開から公式コミュニティプラグイン一覧への登録（Pull Request）まで進めてください。

---

## 1. 公開前の最終確認（1分）

1. [manifest.json](file:///c:/Users/kensa/Documents/vscode/obsidianPlugin/gdrive-vault-sync/manifest.json) を開き、必要に応じて以下を編集します。
   - `"author"`: あなたの公開用ハンドルネーム（例: `"ks"` のままでも可）
   - `"authorUrl"`: 任意であなたの GitHub プロフィール URL（例: `"https://github.com/<あなたのユーザー名>"`）を追加可能
   - ※ `"id"`, `"version"`, `"description"`, `"isDesktopOnly": false` は公式チェック準拠済みです。
2. あなた自身の Google Cloud Console で OAuth 同意画面を **「本番環境（In production）」** に切り替え済みか確認してください（ご自身の端末で 7 日ごとの再ログインを防ぐため）。

---

## 2. GitHub に公開リポジトリを作成して Push

1. GitHub にログインし、新しい **Public（公開）** リポジトリを作成します。
   - 例: リポジトリ名 `obsidian-gdrive-vault-sync`（または `gdrive-vault-sync`）
   - README / LICENSE / .gitignore はローカルにすでにあるため、GitHub 作成画面では **何も追加せず空のまま** 作成します。
2. ローカルのフォルダで Git を初期化して Push します（PowerShell / ターミナルで実行）：

```powershell
cd c:\Users\kensa\Documents\vscode\obsidianPlugin\gdrive-vault-sync
git init
git branch -M main
git add .
git commit -m "Initial release preparation"
git remote add origin https://github.com/<あなたのユーザー名>/<リポジトリ名>.git
git push -u origin main
```

※ `.gitignore` により `node_modules/`、`main.js`、`data.json` 等は除外され、ソースコード・設定・ドキュメントのみが安全に Push されます。

---

## 3. 初回リリース（タグ Push → 自動ビルド＆アセット添付）

Obsidian 公式仕様では、**先頭に `v` を付けないバージョン番号タグ**（`manifest.json` の `version` と完全一致）で GitHub Release を作成する必要があります。

```powershell
git tag 0.1.0
git push origin 0.1.0
```

1. Push すると [release.yml](file:///c:/Users/kensa/Documents/vscode/obsidianPlugin/gdrive-vault-sync/.github/workflows/release.yml)（GitHub Actions）が自動起動し、テスト → ビルド → GitHub Release 作成まで自動実行されます。
2. GitHub リポジトリの **「Actions」** タブが緑のチェックになったら、**「Releases」** を開き、タグ `0.1.0` に以下の **3 ファイルが個別添付** されていることを確認してください：
   - `main.js`
   - `manifest.json`
   - `styles.css`

> **次回のアップデート方法**: コード修正後、`npm version patch`（`0.1.1` へ自動更新）を実行して `git push && git push --tags` するだけで新リリースが自動作成されます。

---

## 4. BRAT を使った全端末での動作確認（推奨）

公式 PR を出す前に、実機（Windows / Android / iPad）でリリース版が正常に動くことを最終確認します。

1. Obsidian の「設定 → コミュニティプラグイン → 閲覧」から **BRAT** をインストールして有効化。
2. BRAT 設定の **「Add Beta plugin」** に `https://github.com/<あなたのユーザー名>/<リポジトリ名>` を登録。
3. 手動コピーした古い `gdrive-vault-sync` がある場合は一度削除してから BRAT 経由で導入し、同期・設定画面表示が正常に動くことを確認します。

---

## 5. 公式コミュニティプラグイン一覧へ申請（Pull Request）

1. GitHub で公式リポジトリ [obsidianmd/obsidian-releases](https://github.com/obsidianmd/obsidian-releases) を開き、右上の **「Fork」** をクリックして自分のアカウントにフォークします。
2. フォークしたリポジトリ内の **`community-plugins.json`** を編集します（末尾または適切な位置に追加してください。他エントリの既存形式に合わせ、末尾のカンマミスに注意してください）。

```json
  {
    "id": "gdrive-vault-sync",
    "name": "GDrive Vault Sync",
    "author": "ks",
    "description": "Sync your vault with Google Drive across desktop and mobile using your own Google Cloud OAuth credentials and minimal drive.file permissions.",
    "repo": "<あなたのユーザー名>/<リポジトリ名>"
  }
```

   - ※ `"id"`, `"name"`, `"author"`, `"description"` は `manifest.json` と **1文字も違わず完全一致** させてください。
3. フォークしたリポジトリから `obsidianmd/obsidian-releases` の `master` ブランチへ向けて **Pull Request** を作成します。
4. PR 本文に表示されるチェックリストをすべて確認して `[x]` を入れます：
   - 実機テストした OS（Windows / Android / iOS）
   - GitHub Release に `main.js`, `manifest.json`, `styles.css` があること
   - タグ名が `0.1.0`（`v` なし）であること
   - `README.md` があること、Developer Policies 準拠・継続メンテナンス同意

---

## 6. 審査（ObsidianReviewBot & 手動レビュー）の対応

1. PR 提出から数分以内に **`ObsidianReviewBot`** が自動チェック結果をコメントしてくれます。
   - もし `Optional` / `Required` の指摘が出た場合は修正して新しいパッチバージョン（例: `0.1.1`）をリリースし、PR にコメントすれば再チェックされます。
2. 自動チェックを通過すると、公式チームの順番待ちキューに入り、レビュー承認・マージされた時点で世界中の Obsidian「コミュニティプラグイン → 閲覧」に表示されるようになります！
