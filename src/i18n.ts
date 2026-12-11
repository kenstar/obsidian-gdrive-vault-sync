export type Locale = "en" | "ja";

const EN_MESSAGES = {
  // Main & commands
  "ribbon.syncNow": "Sync with Google Drive",
  "status.idle": "GDrive: Idle",
  "status.syncing": "GDrive: Syncing...",
  "status.error": "GDrive: Error",
  "cmd.syncNow": "Sync with Google Drive now",
  "cmd.openSyncLogs": "Open sync log",
  "notice.loginRequired": "Please sign in to your Google account in settings.",
  "notice.alreadyRunning": "Sync is already running.",
  "notice.syncStarted": "Sync started...",
  "notice.syncCompleted": "Sync completed: {summary}",
  "notice.configUpdated": "Vault configuration under .obsidian was updated. Restart Obsidian to apply changes.",
  "notice.syncError": "Sync error: {message}",
  "summary.format": "↑{uploaded} ↓{downloaded} 🗑{trashed} Conflicts {conflicts} Errors {errors}",

  // Settings tab (note: no heading above first section; no "settings" word in headings; Sentence case)
  "settings.setupGuide.name": "Setup guide",
  "settings.setupGuide.desc": "Open step-by-step instructions and direct links for Google Cloud setup.",
  "settings.setupGuide.btn": "Open guide",
  "settings.gcpJson.name": "Import GCP JSON",
  "settings.gcpJson.desc": "Load your Client ID and Client Secret from the JSON downloaded from Google Cloud.",
  "settings.gcpJson.btn": "Import JSON",
  "settings.transfer.name": "Transfer between devices",
  "settings.transfer.desc": "Copy or import your credentials (excluding tokens) and sync options across PC, Android, and iPad.",
  "settings.transfer.btn": "Open transfer",
  "settings.clientId.name": "Google Client ID",
  "settings.clientId.desc": "OAuth client ID for TVs and limited-input devices (stored locally on this device only).",
  "settings.clientSecret.name": "Google Client Secret",
  "settings.clientSecret.desc": "OAuth client secret (stored locally outside your vault).",
  "settings.authStatus.name": "Connection status",
  "settings.authStatus.connected": "Signed in (refresh token available).",
  "settings.authStatus.disconnected": "Not signed in.",
  "settings.authStatus.signOut": "Sign out",
  "settings.authStatus.signIn": "Sign in with Google",
  "settings.authStatus.signedOutNotice": "Signed out from Google account.",
  "settings.authStatus.missingCreds": "Enter both Client ID and Client Secret first.",

  "settings.heading.sync": "Sync folder and schedule",
  "settings.remoteFolder.name": "Google Drive folder",
  "settings.remoteFolder.desc": "Folder path in My Drive (e.g. ObsidianSync/MyVault). Use the same path on all devices.",
  "settings.syncOnStartup.name": "Sync on startup",
  "settings.syncOnStartup.desc": "Run sync automatically once Obsidian finishes loading.",
  "settings.interval.name": "Scheduled sync",
  "settings.interval.desc": "Run sync automatically at a fixed interval.",
  "settings.interval.0": "Off (manual only)",
  "settings.interval.5": "Every 5 minutes",
  "settings.interval.15": "Every 15 minutes",
  "settings.interval.30": "Every 30 minutes",
  "settings.interval.60": "Every 60 minutes",

  "settings.heading.vaultConfig": "Vault configuration",
  "settings.vaultConfig.note": "This plugin's own data, credentials, .trash, and .git are always excluded for safety.",
  "settings.coreConfig.name": "Core preferences and plugins",
  "settings.coreConfig.desc": "Sync app.json, hotkeys.json, core-plugins.json, bookmarks.json, and related files.",
  "settings.appearance.name": "Appearance, themes, and CSS snippets",
  "settings.appearance.desc": "Sync appearance.json, themes/, and snippets/.",
  "settings.communityPlugins.name": "Other community plugins",
  "settings.communityPlugins.desc": "Sync community-plugins.json and other plugin folders (gdrive-vault-sync is always excluded).",
  "settings.workspace.name": "Workspace layout",
  "settings.workspace.desc": "Sync workspace.json and workspace-mobile.json (usually keep off when sharing across desktop and mobile).",

  "settings.heading.exclusions": "Exclusions",
  "settings.excludePatterns.name": "Excluded paths and patterns",
  "settings.excludePatterns.desc": "One pattern per line (e.g. Private/, *.tmp, drafts/*.md).",

  "settings.heading.maintenance": "Maintenance",
  "settings.syncNow.name": "Manual sync",
  "settings.syncNow.desc": "Run a two-way sync right now.",
  "settings.syncNow.btn": "Sync now",
  "settings.logs.name": "Sync log",
  "settings.logs.desc": "View the last 20 sync runs.",
  "settings.logs.btn": "View log",
  "settings.reset.name": "Reset local sync state",
  "settings.reset.desc": "Clear the local diff cache so the next sync reconciles all files against Drive without deleting any files.",
  "settings.reset.btn": "Reset state",
  "settings.reset.notice": "Local sync state has been reset.",

  // Device auth modal
  "authModal.title": "Google account sign-in",
  "authModal.requestingCode": "Requesting verification code...",
  "authModal.enterCodePrompt": "Copy the code below and authorize access in your browser.",
  "authModal.step1": "1. Enter this one-time verification code:",
  "authModal.copy": "Copy",
  "authModal.copied": "Verification code copied.",
  "authModal.copyFailed": "Could not copy automatically. Please select and copy the code manually.",
  "authModal.step2": "2. Open {url} in your browser and approve access.",
  "authModal.openPage": "Open Google sign-in page",
  "authModal.checkNow": "I approved it (check now)",
  "authModal.cancel": "Cancel",
  "authModal.waiting": "Waiting for browser approval...",
  "authModal.success": "Google account sign-in completed.",

  // Setup guide modal
  "guideModal.title": "Google Cloud setup guide",
  "guideModal.freeTitle": "Free and private (no developer server)",
  "guideModal.freeBody": "Personal Google Drive API usage is free and does not require a billing account. Only your own Google Cloud project is used, with minimal drive.file permissions.",
  "guideModal.step1.title": "1. Create a Google Cloud project",
  "guideModal.step1.desc": "Enter a project name (e.g. obsidian-drive-sync) and click Create.",
  "guideModal.step1.btn": "Open project creation",
  "guideModal.step2.title": "2. Enable Google Drive API",
  "guideModal.step2.desc": "Verify your new project is selected at the top, then click Enable.",
  "guideModal.step2.btn": "Open Drive API page",
  "guideModal.step3.title": "3. Configure OAuth consent and publish to production",
  "guideModal.step3.desc": "Choose External, save your app info, then click Publish app under Audience to set the status to In production (otherwise tokens expire every 7 days).",
  "guideModal.step3.btn": "Open OAuth consent",
  "guideModal.step4.title": "4. Create OAuth client and download JSON",
  "guideModal.step4.desc": "Click Create credentials -> OAuth client ID -> select TVs and Limited-Input devices. Download the JSON file and import it via Import GCP JSON.",
  "guideModal.step4.btn": "Open credentials page",
  "guideModal.warningTitle": "About the unverified app warning",
  "guideModal.warningBody": "For personal use, Google verification is not required. When you see 'Google hasn't verified this app', click Advanced -> Go to <App Name> (unsafe).",
  "guideModal.close": "Close",

  // Config import / transfer modals
  "gcpImportModal.title": "Import GCP client JSON",
  "gcpImportModal.desc": "Choose the JSON file downloaded from Google Cloud Console (client_secret_*.json) or paste its contents below.",
  "gcpImportModal.chooseFile": "Choose JSON file...",
  "gcpImportModal.savePasted": "Save pasted JSON",
  "gcpImportModal.cancel": "Cancel",
  "gcpImportModal.success": "Client ID and Client Secret imported.",

  "transferModal.title": "Transfer between devices",
  "transferModal.exportHeading": "Export from this device",
  "transferModal.exportNote": "Exports your Client ID, Client Secret, and sync options as one JSON line (tokens are excluded). Keep it private and only share between your own devices.",
  "transferModal.copyBtn": "Copy JSON",
  "transferModal.copied": "Configuration JSON copied to clipboard.",
  "transferModal.copyFailed": "Could not copy automatically. Please copy the text manually.",
  "transferModal.importHeading": "Import from another device",
  "transferModal.importDesc": "Paste the configuration JSON exported from another device and click Import.",
  "transferModal.importBtn": "Import",
  "transferModal.close": "Close",
  "transferModal.importSuccess": "Configuration imported. Please sign in with Google.",

  // Sync log modal
  "logModal.title": "Sync log",
  "logModal.empty": "No sync history yet.",
  "logModal.summary": "↑{uploaded} ↓{downloaded} Remote trash:{trashedRemote} Local trash:{trashedLocal} Conflicts:{conflicts} Skipped:{skipped} Errors:{errors}",
  "logModal.noChanges": "No changes.",
  "logModal.action.upload": "↑ Upload",
  "logModal.action.download": "↓ Download",
  "logModal.action.trash_remote": "🗑 Remote trash",
  "logModal.action.trash_local": "🗑 Local trash",
  "logModal.action.conflict": "⚠ Conflict (kept both)",
  "logModal.action.skip": "· Skipped",
  "logModal.action.error": "✖ Error",
} as const;

export type TranslationKey = keyof typeof EN_MESSAGES;

const JA_MESSAGES: Record<TranslationKey, string> = {
  "ribbon.syncNow": "Google Drive と同期",
  "status.idle": "GDrive: 待機中",
  "status.syncing": "GDrive: 同期中...",
  "status.error": "GDrive: エラー",
  "cmd.syncNow": "Google Drive と今すぐ同期",
  "cmd.openSyncLogs": "同期履歴ログを表示",
  "notice.loginRequired": "設定画面から Google アカウントにログインしてください。",
  "notice.alreadyRunning": "同期はすでに実行中です。",
  "notice.syncStarted": "同期を開始しました...",
  "notice.syncCompleted": "同期完了: {summary}",
  "notice.configUpdated": ".obsidian の設定が更新されました。変更を反映するには Obsidian を再起動してください。",
  "notice.syncError": "同期エラー: {message}",
  "summary.format": "↑{uploaded} ↓{downloaded} 🗑{trashed} 競合{conflicts} エラー{errors}",

  "settings.setupGuide.name": "セットアップガイド",
  "settings.setupGuide.desc": "Google Cloud の設定手順と各ページへの直リンクを開きます。",
  "settings.setupGuide.btn": "ガイドを開く",
  "settings.gcpJson.name": "GCP JSON を読み込む",
  "settings.gcpJson.desc": "Google Cloud からダウンロードした JSON から Client ID / Secret を一括設定します。",
  "settings.gcpJson.btn": "JSON を読み込む",
  "settings.transfer.name": "他端末へ設定を移行",
  "settings.transfer.desc": "PC・スマホ・iPad 間で認証情報（トークン除く）と同期設定をコピー／インポートします。",
  "settings.transfer.btn": "移行画面を開く",
  "settings.clientId.name": "Google Client ID",
  "settings.clientId.desc": "Google Cloud Console で作成した「テレビと入力制限付きデバイス」クライアント ID（端末ローカル保存・非同期）。",
  "settings.clientSecret.name": "Google Client Secret",
  "settings.clientSecret.desc": "上記クライアントのシークレット（端末ローカル保存・Vault 外に保持）。",
  "settings.authStatus.name": "接続ステータス",
  "settings.authStatus.connected": "ログイン済み（有効なリフレッシュトークンあり）。",
  "settings.authStatus.disconnected": "未ログイン。",
  "settings.authStatus.signOut": "ログアウト",
  "settings.authStatus.signIn": "Google でログイン",
  "settings.authStatus.signedOutNotice": "Google アカウントからログアウトしました。",
  "settings.authStatus.missingCreds": "先に Client ID と Client Secret を入力してください。",

  "settings.heading.sync": "同期先フォルダ・実行タイミング",
  "settings.remoteFolder.name": "Google Drive 同期先フォルダ",
  "settings.remoteFolder.desc": "マイドライブ内のフォルダパス（例: ObsidianSync/MyVault）。全端末で同じ値を指定してください。",
  "settings.syncOnStartup.name": "起動時に自動同期",
  "settings.syncOnStartup.desc": "Obsidian の起動完了後、自動的に 1 回同期を実行します。",
  "settings.interval.name": "定期タイマー同期",
  "settings.interval.desc": "指定した間隔ごとに自動同期を実行します（「OFF」にすると手動＋起動時のみ動作）。",
  "settings.interval.0": "OFF（手動のみ）",
  "settings.interval.5": "5分ごと",
  "settings.interval.15": "15分ごと",
  "settings.interval.30": "30分ごと",
  "settings.interval.60": "60分ごと",

  "settings.heading.vaultConfig": ".obsidian 共用設定の同期",
  "settings.vaultConfig.note": "本プラグイン自身の設定と認証情報、および .trash / .git は安全のため常に同期対象から除外されます。",
  "settings.coreConfig.name": "基本設定・コアプラグイン",
  "settings.coreConfig.desc": "app.json, hotkeys.json, core-plugins.json, bookmarks.json 等を同期します。",
  "settings.appearance.name": "外観・テーマ・CSS スニペット",
  "settings.appearance.desc": "appearance.json, themes/, snippets/ を同期します。",
  "settings.communityPlugins.name": "他コミュニティプラグイン",
  "settings.communityPlugins.desc": "community-plugins.json と他のプラグインフォルダを同期します（gdrive-vault-sync 自身は常に除外）。",
  "settings.workspace.name": "ワークスペース（タブ・ペイン配置）",
  "settings.workspace.desc": "workspace.json / workspace-mobile.json を同期します（PC とスマホで画面幅が異なるため通常は OFF 推奨）。",

  "settings.heading.exclusions": "除外ルール",
  "settings.excludePatterns.name": "除外パス / パターン（1行1件）",
  "settings.excludePatterns.desc": "例: Private/ , *.tmp , drafts/*.md",

  "settings.heading.maintenance": "メンテナンス・操作",
  "settings.syncNow.name": "今すぐ同期",
  "settings.syncNow.desc": "手動同期を即時実行します。",
  "settings.syncNow.btn": "今すぐ同期",
  "settings.logs.name": "同期ログを表示",
  "settings.logs.desc": "直近の同期結果（最大 20 件）を確認します。",
  "settings.logs.btn": "ログを開く",
  "settings.reset.name": "ローカル同期状態をリセット",
  "settings.reset.desc": "次回同期時に前回の差分キャッシュを使わず、Drive と全件照合を行います（ファイル自体は消えません）。",
  "settings.reset.btn": "状態をリセット",
  "settings.reset.notice": "ローカル同期状態をリセットしました。",

  "authModal.title": "Google アカウント認証",
  "authModal.requestingCode": "認証コードを取得しています...",
  "authModal.enterCodePrompt": "下のコードをコピーし、認証ページを開いて承認してください。",
  "authModal.step1": "1. 次の確認コードを入力してください（このコードは一度限り有効です）:",
  "authModal.copy": "コピー",
  "authModal.copied": "確認コードをコピーしました。",
  "authModal.copyFailed": "自動コピーに失敗しました。コードを手動で選択してコピーしてください。",
  "authModal.step2": "2. ブラウザで {url} を開き、Google アカウントでアクセスを許可してください。",
  "authModal.openPage": "Google 認証ページを開く",
  "authModal.checkNow": "承認が完了しました（今すぐ確認）",
  "authModal.cancel": "キャンセル",
  "authModal.waiting": "ブラウザでの承認を待機中...",
  "authModal.success": "Google アカウントの認証が完了しました。",

  "guideModal.title": "Google Cloud セットアップガイド",
  "guideModal.freeTitle": "無料で完結・開発者サーバー不使用",
  "guideModal.freeBody": "Google Drive API の個人利用は無料でクレジットカード登録も不要です。あなた自身のプロジェクトだけを使うため、第三者サーバーにデータが送信されることはありません（最小権限 drive.file のみ使用）。",
  "guideModal.step1.title": "1. Google Cloud プロジェクトを作成",
  "guideModal.step1.desc": "任意のプロジェクト名（例: obsidian-drive-sync）を入力して「作成」をクリックします。",
  "guideModal.step1.btn": "プロジェクト作成ページを開く",
  "guideModal.step2.title": "2. Google Drive API を有効化",
  "guideModal.step2.desc": "作成したプロジェクトが選択されていることを確認し、「有効にする」をクリックします。",
  "guideModal.step2.btn": "Drive API ページを開く",
  "guideModal.step3.title": "3. OAuth 同意画面を設定し「本番環境」へ公開",
  "guideModal.step3.desc": "「外部」を選択してアプリ情報を登録後、対象（Audience）画面で「アプリを公開」を押して「本番環境（In production）」にしてください（テストのままだと7日ごとに再ログインが必要になります）。",
  "guideModal.step3.btn": "OAuth 同意画面を開く",
  "guideModal.step4.title": "4. OAuth クライアントを作成して JSON をダウンロード",
  "guideModal.step4.desc": "「+ 認証情報を作成」→「OAuth クライアント ID」→ 種類は必ず「テレビと入力制限付きデバイス」を選択します。作成後に「JSON をダウンロード」し、「GCP JSON を読み込む」から取り込めます。",
  "guideModal.step4.btn": "認証情報ページを開く",
  "guideModal.warningTitle": "初回ログイン時の警告画面について",
  "guideModal.warningBody": "個人利用では Google の審査提出は不要です。ログイン時に「Google で確認されていません」と表示された場合は、左下の「詳細」→「<アプリ名>（安全ではないページ）に移動」を押して許可してください。",
  "guideModal.close": "閉じる",

  "gcpImportModal.title": "GCP クライアント JSON の読み込み",
  "gcpImportModal.desc": "Google Cloud Console からダウンロードした JSON ファイル（client_secret_*.json）を選択するか、中身を下に貼り付けてください。",
  "gcpImportModal.chooseFile": "JSON ファイルを選択...",
  "gcpImportModal.savePasted": "貼り付けた JSON を保存",
  "gcpImportModal.cancel": "キャンセル",
  "gcpImportModal.success": "Client ID と Client Secret を読み込みました。",

  "transferModal.title": "他端末への設定移行（コピー / インポート）",
  "transferModal.exportHeading": "この端末の設定を書き出す（PC → スマホ等）",
  "transferModal.exportNote": "Client ID / Client Secret と同期先フォルダ等の設定を1行のJSONにまとめます（ログイン済みトークンは含まれません）。秘密情報を含むため、他人に共有せずご自身の端末間でのみ使用してください。",
  "transferModal.copyBtn": "設定 JSON をコピー",
  "transferModal.copied": "設定 JSON をクリップボードにコピーしました。",
  "transferModal.copyFailed": "自動コピーに失敗しました。上のテキストを手動でコピーしてください。",
  "transferModal.importHeading": "別端末の設定を取り込む",
  "transferModal.importDesc": "別端末でコピーした設定 JSON を下に貼り付けて「設定をインポート」を押してください。",
  "transferModal.importBtn": "設定をインポート",
  "transferModal.close": "閉じる",
  "transferModal.importSuccess": "設定をインポートしました。「Google でログイン」から認証を行ってください。",

  "logModal.title": "同期履歴ログ",
  "logModal.empty": "同期履歴はまだありません。",
  "logModal.summary": "↑{uploaded}  ↓{downloaded}  Drive削除:{trashedRemote}  ローカル削除:{trashedLocal}  競合:{conflicts}  一致:{skipped}  エラー:{errors}",
  "logModal.noChanges": "変更なし",
  "logModal.action.upload": "↑ アップロード",
  "logModal.action.download": "↓ ダウンロード",
  "logModal.action.trash_remote": "🗑 Driveゴミ箱",
  "logModal.action.trash_local": "🗑 ローカルゴミ箱",
  "logModal.action.conflict": "⚠ 競合(両方保持)",
  "logModal.action.skip": "・ スキップ",
  "logModal.action.error": "✖ エラー",
};

let currentLocale: Locale = "en";

export function detectLocale(localeTag: string | undefined | null): Locale {
  if (!localeTag) {
    return "en";
  }
  return localeTag.toLowerCase().startsWith("ja") ? "ja" : "en";
}

export function setLocale(localeTag: string | undefined | null): Locale {
  currentLocale = detectLocale(localeTag);
  return currentLocale;
}

export function getLocale(): Locale {
  return currentLocale;
}

export function t(key: TranslationKey, params?: Record<string, string | number>): string {
  const dict = currentLocale === "ja" ? JA_MESSAGES : EN_MESSAGES;
  let template: string = dict[key] ?? EN_MESSAGES[key];
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      template = template.replace(new RegExp(`\\{${k}\\}`, "g"), String(v));
    }
  }
  return template;
}

export const I18N_DICTIONARIES = {
  en: EN_MESSAGES,
  ja: JA_MESSAGES,
} as const;
