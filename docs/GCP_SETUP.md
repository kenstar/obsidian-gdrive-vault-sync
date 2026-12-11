# Google Cloud Project & 端末セットアップ手順

このプラグインは **BYOK（Bring Your Own Key）方式** を採用しており、あなた自身の Google Cloud Project（**無料・クレジットカード登録不要・所要時間約 5 分**）を使って Google Drive と直接通信します。開発者の中継サーバーを経由しないため、第三者に認証情報やデータが渡ることはありません。

---

## 1. Google Cloud Project の設定（初回のみ）

迷わないよう、各設定画面への直リンクを用意しています（プラグイン設定画面の **「セットアップガイド」** ボタンからも開けます）。

### Step 1: プロジェクトの作成
1. 直リンクを開く: https://console.cloud.google.com/projectcreate
2. 任意のプロジェクト名（例: `obsidian-drive-sync`）を入力して **「作成」** をクリックします。

### Step 2: Google Drive API の有効化
1. 直リンクを開く: https://console.cloud.google.com/apis/library/drive.googleapis.com
2. 上部で Step 1 のプロジェクトが選択されていることを確認し、**「有効にする」** をクリックします。

### Step 3: OAuth 同意画面の設定（⚠️ 7日間期限切れの防止）
1. 直リンクを開く: https://console.cloud.google.com/apis/credentials/consent
2. ユーザーの種類で **「外部（External）」** を選択して作成します。
3. アプリ名（例: `Obsidian GDrive Sync`）、サポートメール、連絡先メールアドレスを入力して保存します。
4. スコープ設定では `https://www.googleapis.com/auth/drive.file` を追加するか、そのまま次へ進みます。
5. **重要**: 「対象（Audience）」画面にある **「アプリを公開」** ボタンを押して、公開ステータスを **「本番環境（In production）」** に変更してください。
   * ※ **「テスト」のままにすると、リフレッシュトークンが 7 日間で自動失効** し、毎週再ログインが必要になります。
   * ※ 個人利用であれば Google の審査提出は不要です。初回ログイン時に「Google で確認されていません」という警告が出た場合は、**「詳細」→「<アプリ名>（安全ではないページ）に移動」** を押して許可すれば無期限に継続利用できます。

### Step 4: OAuth 2.0 クライアント ID の作成 & JSON ダウンロード
1. 直リンクを開く: https://console.cloud.google.com/apis/credentials
2. **「+ 認証情報を作成」→「OAuth クライアント ID」** をクリックします。
3. アプリケーションの種類は **必ず「テレビと入力制限付きデバイス（TVs and Limited-Input devices）」** を選択します。
4. 名前を入力して **「作成」** をクリックします。
5. 完了ダイアログに表示される **「JSON をダウンロード」**（`client_secret_*.json`）をクリックして保存します。

---

## 2. プラグインの導入（BRAT 自動更新 / 手動コピー）

### 方法 A: BRAT で導入・自動更新する（おすすめ）
PC・Android・iOS への手動コピーを毎回行う必要がなくなります。
1. Obsidian の **「設定」→「コミュニティプラグイン」→「閲覧」** から **BRAT** をインストールして有効化します。
2. BRAT の設定で **「Add Beta plugin」** を押し、このプラグインの GitHub リポジトリ URL を登録します。
3. 以後は GitHub Release が更新されるたびに BRAT から自動でアップデートできます。

### 方法 B: 手動コピーで導入する
ビルドで生成された以下 **3 ファイル** を `<Vault>/.obsidian/plugins/gdrive-vault-sync/` へコピーします。
- `main.js`
- `manifest.json`
- `styles.css`

#### Android で `.obsidian` フォルダが見えない場合
Android では `.` で始まるフォルダが隠しフォルダ扱いになります。
1. Android 版 Obsidian の「設定 → コミュニティプラグイン」でコミュニティプラグインを有効化しておきます。
2. ファイルアプリ（**Files by Google** 等）の設定から **「隠しファイルを表示」を ON** にします。
3. `内部ストレージ` 内の Vault フォルダを開くと `.obsidian` が表示されるので、`.obsidian/plugins/gdrive-vault-sync/` を作成して 3 ファイルを配置します。

---

## 3. 1台目（PC等）への設定読み込みとログイン

1. Obsidian の **「設定 → GDrive Vault Sync」** を開きます。
2. **「GCP JSON を読み込む」** ボタンを押し、Step 4 でダウンロードした `client_secret_*.json` を選択（または中身を貼り付け）します。
   * Client ID と Client Secret が自動で設定されます。
3. **「Google でログイン」** を押し、表示された確認コードをコピーして **「Google 認証ページを開く」** から承認します。
4. 「Google Drive 同期先フォルダ」（例: `ObsidianSync/MyVault`）を確認し、初回同期を実行します。

---

## 4. 2台目（Android / iOS）への設定移行

2台目の端末で Client ID や同期先フォルダを手入力する必要はありません。

1. **1台目の端末**: 「設定 → GDrive Vault Sync」で **「他端末へ設定を移行」** を押し、**「設定 JSON をコピー」** をクリックします（メッセージアプリやローカルメモ等、自分だけの安全な経路でスマホへ送ります ※トークンは含まれません）。
2. **2台目の端末**: 「設定 → GDrive Vault Sync」で **「他端末へ設定を移行」** を開き、受け取った JSON を貼り付けて **「設定をインポート」** を押します。
3. **「Google でログイン」** を押して確認コードを入力すれば同期準備完了です！

### Android での同期操作のヒント
モバイル版 Obsidian の **「設定 → モバイル → クイックアクションを設定」** に `GDrive Vault Sync: Google Drive と今すぐ同期` を割り当てると、画面を下に引っ張るだけでいつでも同期できます。
