// Sample FC AI質問チャット FAQ管理者UI（/admin）
// スマホ片手操作を前提としたカード型モバイルUI（Workers AI不使用）

export function renderAdminHtml() {
  return `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="robots" content="noindex, nofollow" />
  <title>Sample FC FAQ管理</title>
  <style>
    :root {
      --primary: #14532D;
      --primary-hover: #166534;
      --primary-soft: #DCFCE7;
      --accent: #F59E0B;
      --accent-hover: #D97706;
      --accent-text: #1F2937;
      --bg: #F3F4F6;
      --card: #FFFFFF;
      --text: #1F2937;
      --muted: #6B7280;
      --border: #E5E7EB;
      --danger: #DC2626;
      --danger-soft: #FEE2E2;
      --warn-soft: #FEF3C7;
      --warn-text: #92400E;
      --radius: 14px;
      --shadow: 0 1px 3px rgba(15, 23, 42, 0.08), 0 1px 2px rgba(15, 23, 42, 0.04);
    }

    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }

    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic", "Noto Sans JP", sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.55;
      min-height: 100dvh;
    }

    button, input, textarea, select {
      font: inherit;
      color: inherit;
    }

    .hidden { display: none !important; }

    /* ヘッダー */
    .topbar {
      position: sticky;
      top: 0;
      z-index: 30;
      background: var(--primary);
      color: #FFFFFF;
      padding: 12px 16px;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.12);
    }
    .topbar-inner {
      max-width: 780px;
      margin: 0 auto;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .brand {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .brand-title {
      font-size: 16px;
      font-weight: 700;
      letter-spacing: 0.02em;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .brand-sub {
      font-size: 11px;
      opacity: 0.85;
    }
    .topbar-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }
    .icon-btn {
      min-height: 40px;
      padding: 0 12px;
      border-radius: 10px;
      border: 1px solid rgba(255, 255, 255, 0.28);
      background: rgba(255, 255, 255, 0.12);
      color: #FFFFFF;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .icon-btn:active { opacity: 0.85; }

    /* メインコンテナ */
    .container {
      max-width: 780px;
      margin: 0 auto;
      padding: 16px 14px 48px;
    }

    /* カード */
    .card {
      background: var(--card);
      border-radius: var(--radius);
      box-shadow: var(--shadow);
      border: 1px solid var(--border);
      padding: 16px;
    }

    /* ログイン画面 */
    .login-wrap {
      max-width: 440px;
      margin: 24px auto 0;
    }
    .login-title {
      margin: 0 0 6px;
      font-size: 20px;
      font-weight: 700;
      color: var(--primary);
    }
    .login-desc {
      margin: 0 0 18px;
      font-size: 13px;
      color: var(--muted);
    }

    /* フォーム部品 */
    .field {
      margin-bottom: 14px;
    }
    .field label {
      display: block;
      font-size: 13px;
      font-weight: 700;
      margin-bottom: 6px;
      color: var(--text);
    }
    .field-hint {
      font-size: 12px;
      color: var(--muted);
      margin-top: 4px;
    }
    .field-private-note {
      display: inline-block;
      margin-top: 4px;
      padding: 3px 8px;
      border-radius: 6px;
      background: var(--warn-soft);
      color: var(--warn-text);
      font-size: 11px;
      font-weight: 600;
    }
    .input, .textarea, .select {
      width: 100%;
      min-height: 46px;
      padding: 10px 12px;
      border: 1px solid #D1D5DB;
      border-radius: 10px;
      background: #FFFFFF;
      font-size: 16px; /* iOS Safari 自動ズーム防止 */
      transition: border-color 0.15s, box-shadow 0.15s;
    }
    .input:focus, .textarea:focus, .select:focus {
      outline: none;
      border-color: var(--primary);
      box-shadow: 0 0 0 3px rgba(20, 83, 45, 0.15);
    }
    .textarea {
      min-height: 120px;
      resize: vertical;
      line-height: 1.6;
    }
    .checkbox-row {
      display: flex;
      align-items: center;
      gap: 10px;
      min-height: 44px;
      cursor: pointer;
      font-size: 14px;
      user-select: none;
    }
    .checkbox-row input[type="checkbox"] {
      width: 20px;
      height: 20px;
      accent-color: var(--primary);
    }

    /* ボタン */
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      min-height: 46px;
      padding: 10px 16px;
      border-radius: 12px;
      border: none;
      font-size: 15px;
      font-weight: 700;
      cursor: pointer;
      transition: background 0.15s, opacity 0.15s;
    }
    .btn:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
    .btn-block { width: 100%; }
    .btn-primary {
      background: var(--primary);
      color: #FFFFFF;
    }
    .btn-primary:hover:not(:disabled) { background: var(--primary-hover); }
    .btn-accent {
      background: var(--accent);
      color: var(--accent-text);
    }
    .btn-accent:hover:not(:disabled) { background: var(--accent-hover); color: #FFFFFF; }
    .btn-outline {
      background: #FFFFFF;
      color: var(--text);
      border: 1px solid #D1D5DB;
    }
    .btn-outline:hover:not(:disabled) { background: #F9FAFB; }
    .btn-danger-outline {
      background: #FFFFFF;
      color: var(--danger);
      border: 1px solid #FCA5A5;
    }
    .btn-danger-outline:hover:not(:disabled) { background: var(--danger-soft); }
    .btn-sm {
      min-height: 44px;
      padding: 8px 12px;
      font-size: 13px;
      border-radius: 10px;
    }
    .link-btn {
      display: block;
      width: 100%;
      margin-top: 14px;
      padding: 12px 8px;
      min-height: 44px;
      background: none;
      border: none;
      color: var(--primary);
      font-size: 13px;
      font-weight: 600;
      text-decoration: underline;
      cursor: pointer;
      text-align: center;
    }

    /* アラート */
    .alert {
      padding: 12px 14px;
      border-radius: 10px;
      font-size: 13px;
      margin-bottom: 14px;
    }
    .alert-error {
      background: var(--danger-soft);
      color: #991B1B;
      border: 1px solid #FECACA;
    }
    .alert-info {
      background: var(--primary-soft);
      color: var(--primary);
      border: 1px solid #BBF7D0;
    }

    /* タブバー */
    .tabs {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
      background: #E5E7EB;
      padding: 5px;
      border-radius: 14px;
      margin-bottom: 14px;
    }
    .tab-btn {
      min-height: 44px;
      border: none;
      border-radius: 10px;
      background: transparent;
      color: #374151;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
      padding: 6px 4px;
    }
    .tab-btn.active {
      background: var(--primary);
      color: #FFFFFF;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.15);
    }

    /* ツールバー・検索・ピル */
    .toolbar {
      display: flex;
      flex-direction: column;
      gap: 10px;
      margin-bottom: 14px;
    }
    .toolbar-row {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
    }
    .toolbar-row .input {
      flex: 1;
      min-width: 180px;
    }
    .pills {
      display: flex;
      gap: 8px;
      overflow-x: auto;
      padding-bottom: 4px;
      -webkit-overflow-scrolling: touch;
    }
    .pill {
      flex: 0 0 auto;
      min-height: 38px;
      padding: 6px 14px;
      border-radius: 999px;
      border: 1px solid #D1D5DB;
      background: #FFFFFF;
      color: var(--text);
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .pill.active {
      background: var(--primary);
      border-color: var(--primary);
      color: #FFFFFF;
    }

    /* リストカード */
    .list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .item-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      box-shadow: var(--shadow);
      padding: 14px 16px;
    }
    .item-card.clickable {
      cursor: pointer;
    }
    .item-card.clickable:active {
      background: #F9FAFB;
    }
    .item-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
      margin-bottom: 8px;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      background: var(--primary-soft);
      color: var(--primary);
    }
    .badge-warn {
      background: var(--warn-soft);
      color: var(--warn-text);
    }
    .badge-danger {
      background: var(--danger-soft);
      color: #991B1B;
    }
    .badge-gray {
      background: #F3F4F6;
      color: #4B5563;
    }
    .item-title {
      font-size: 15px;
      font-weight: 700;
      margin: 0 0 6px;
      word-break: break-word;
    }
    .item-body {
      font-size: 13px;
      color: #374151;
      margin: 0;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .item-body.clamp {
      display: -webkit-box;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .item-meta {
      margin-top: 10px;
      font-size: 12px;
      color: var(--muted);
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }

    /* 類義語チップ */
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 6px;
    }
    .chip {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 999px;
      background: #F3F4F6;
      border: 1px solid #E5E7EB;
      font-size: 12px;
      color: #374151;
    }

    /* ログカード詳細 */
    .log-actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin-top: 12px;
    }
    .log-answer-box {
      margin-top: 10px;
      padding: 10px 12px;
      border-radius: 10px;
      background: #F9FAFB;
      border: 1px solid var(--border);
      font-size: 13px;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .toggle-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 10px 14px;
    }
    .toggle-label {
      font-size: 13px;
      font-weight: 700;
    }
    .toggle-sub {
      font-size: 11px;
      color: var(--muted);
    }

    /* モーダル */
    .modal-backdrop {
      position: fixed;
      inset: 0;
      z-index: 50;
      background: rgba(15, 23, 42, 0.55);
      display: flex;
      align-items: flex-end;
      justify-content: center;
      padding: 0;
    }
    @media (min-width: 640px) {
      .modal-backdrop {
        align-items: center;
        padding: 16px;
      }
    }
    .modal {
      width: 100%;
      max-width: 640px;
      max-height: 92dvh;
      overflow-y: auto;
      background: #FFFFFF;
      border-radius: 18px 18px 0 0;
      padding: 18px 16px 28px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.25);
    }
    @media (min-width: 640px) {
      .modal {
        border-radius: 18px;
        padding: 22px 22px 24px;
      }
    }
    .modal-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 14px;
      padding-bottom: 10px;
      border-bottom: 1px solid var(--border);
    }
    .modal-title {
      margin: 0;
      font-size: 17px;
      font-weight: 700;
      color: var(--primary);
    }
    .modal-close {
      min-width: 44px;
      min-height: 44px;
      border-radius: 10px;
      border: 1px solid var(--border);
      background: #FFFFFF;
      font-size: 20px;
      cursor: pointer;
    }
    .modal-footer {
      display: flex;
      flex-direction: column;
      gap: 10px;
      margin-top: 18px;
    }

    /* トースト */
    .toast {
      position: fixed;
      left: 50%;
      bottom: 20px;
      transform: translateX(-50%);
      z-index: 80;
      max-width: calc(100vw - 28px);
      padding: 12px 18px;
      border-radius: 12px;
      background: #111827;
      color: #FFFFFF;
      font-size: 13px;
      font-weight: 600;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
    }
    .toast.error { background: #991B1B; }

    .empty-state {
      text-align: center;
      padding: 36px 16px;
      color: var(--muted);
      font-size: 14px;
      background: var(--card);
      border: 1px dashed #D1D5DB;
      border-radius: var(--radius);
    }
    .sync-note {
      font-size: 12px;
      color: var(--muted);
      margin-top: 6px;
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-inner">
      <div class="brand">
        <span class="brand-title">Sample FC FAQ管理</span>
        <span class="brand-sub" id="headerSub">管理者専用コンソール</span>
      </div>
      <div class="topbar-actions hidden" id="headerActions">
        <button type="button" class="icon-btn" id="btnReload">再読込</button>
        <button type="button" class="icon-btn" id="btnLogout">ログアウト</button>
      </div>
    </div>
  </header>

  <main class="container">
    <!-- ログイン画面 -->
    <section id="viewLogin" class="login-wrap hidden">
      <div class="card">
        <h1 class="login-title">管理者ログイン</h1>
        <p class="login-desc" id="loginDesc">パスフレーズと認証アプリ（6桁コード）でログインしてください。</p>

        <div id="loginAlert" class="alert alert-error hidden"></div>
        <div id="loginInfo" class="alert alert-info hidden"></div>

        <!-- 通常ログインフォーム -->
        <form id="formLogin" autocomplete="off">
          <div class="field">
            <label for="inputPassphrase">管理者パスフレーズ</label>
            <input id="inputPassphrase" class="input" type="password" autocomplete="current-password" required />
          </div>
          <div class="field" id="totpField">
            <label for="inputTotp">6桁の認証コード（Authenticator）</label>
            <input id="inputTotp" class="input" type="text" inputmode="numeric" pattern="[0-9\\s\\-]*" maxlength="8" placeholder="例: 123456" autocomplete="one-time-code" />
          </div>
          <label class="checkbox-row">
            <input id="inputRemember" type="checkbox" />
            <span>ログイン状態を保持する（7日間）</span>
          </label>
          <button type="submit" class="btn btn-primary btn-block" id="btnLoginSubmit">ログイン</button>
        </form>

        <!-- 代替認証（メールOTP）ステップ1：コード送信 -->
        <form id="formOtpRequest" class="hidden" autocomplete="off">
          <div class="field">
            <label for="inputOtpPassphrase">管理者パスフレーズ</label>
            <input id="inputOtpPassphrase" class="input" type="password" required />
          </div>
          <div class="field">
            <label for="inputOtpEmail">登録済みメールアドレス</label>
            <input id="inputOtpEmail" class="input" type="email" placeholder="admin@example.com" required />
          </div>
          <button type="submit" class="btn btn-primary btn-block" id="btnOtpSend">6桁の認証コードを送信</button>
        </form>

        <!-- 代替認証（メールOTP）ステップ2：コード検証 -->
        <form id="formOtpVerify" class="hidden" autocomplete="off">
          <div class="field">
            <label for="inputOtpCode">メールで届いた6桁コード（有効期限5分）</label>
            <input id="inputOtpCode" class="input" type="text" inputmode="numeric" pattern="[0-9\\s\\-]*" maxlength="8" placeholder="例: 123456" autocomplete="one-time-code" required />
          </div>
          <label class="checkbox-row">
            <input id="inputOtpRemember" type="checkbox" />
            <span>ログイン状態を保持する（7日間）</span>
          </label>
          <button type="submit" class="btn btn-primary btn-block" id="btnOtpVerifySubmit">認証してログイン</button>
          <button type="button" class="btn btn-outline btn-block" id="btnOtpBackToReq" style="margin-top: 8px;">メールアドレス入力に戻る</button>
        </form>

        <button type="button" class="link-btn hidden" id="btnSwitchToEmailOtp">認証アプリが無い方はこちら（メール認証）</button>
        <button type="button" class="link-btn hidden" id="btnSwitchToTotp">認証アプリ（TOTP）でログインする</button>
      </div>
    </section>

    <!-- 管理画面メイン -->
    <section id="viewAdmin" class="hidden">
      <nav class="tabs" role="tablist">
        <button type="button" class="tab-btn active" data-tab="faqs" role="tab">FAQ一覧</button>
        <button type="button" class="tab-btn" data-tab="synonyms" role="tab">類義語</button>
        <button type="button" class="tab-btn" data-tab="logs" role="tab">直近の質問</button>
      </nav>

      <!-- タブ1：FAQ一覧 -->
      <section id="panelFaqs">
        <div class="toolbar">
          <div class="toolbar-row">
            <input id="faqSearch" class="input" type="search" placeholder="質問・回答・キーワードで検索..." />
            <button type="button" class="btn btn-accent" id="btnNewFaq">＋ 新規FAQを追加</button>
          </div>
          <div class="pills" id="categoryPills"></div>
        </div>
        <div id="faqList" class="list"></div>
      </section>

      <!-- タブ2：類義語 -->
      <section id="panelSynonyms" class="hidden">
        <div class="toolbar">
          <div class="toolbar-row">
            <input id="synSearch" class="input" type="search" placeholder="グループ名・類義語で検索..." />
            <button type="button" class="btn btn-accent" id="btnNewSynonym">＋ グループを追加</button>
          </div>
        </div>
        <div id="synList" class="list"></div>
      </section>

      <!-- タブ3：直近の質問 -->
      <section id="panelLogs" class="hidden">
        <div class="toolbar">
          <div class="toggle-row">
            <div>
              <div class="toggle-label">要チェックのみ表示</div>
              <div class="toggle-sub">ヒット0件・低スコア・連絡先案内あり等を自動抽出（AI不使用）</div>
            </div>
            <input id="chkNeedsReview" type="checkbox" style="width:22px;height:22px;accent-color:var(--primary);" />
          </div>
          <div class="toolbar-row">
            <button type="button" class="btn btn-primary btn-block" id="btnCopyLogs">表示中のログをAI分析用にコピー</button>
          </div>
        </div>
        <div id="logList" class="list"></div>
      </section>
    </section>
  </main>

  <!-- FAQ編集モーダル -->
  <div id="modalFaq" class="modal-backdrop hidden" role="dialog" aria-modal="true">
    <div class="modal">
      <div class="modal-head">
        <h2 class="modal-title" id="modalFaqTitle">FAQを編集</h2>
        <button type="button" class="modal-close" data-close="modalFaq" aria-label="閉じる">×</button>
      </div>
      <form id="formFaq">
        <div class="field">
          <label for="faqCategorySelect">カテゴリ（必須）</label>
          <select id="faqCategorySelect" class="select"></select>
          <input id="faqCategoryCustom" class="input hidden" type="text" placeholder="新しいカテゴリ名を入力" style="margin-top:8px;" />
        </div>
        <div class="field">
          <label for="faqQuestion">想定質問（必須）</label>
          <input id="faqQuestion" class="input" type="text" required />
        </div>
        <div class="field">
          <label for="faqAnswer">回答（必須）</label>
          <textarea id="faqAnswer" class="textarea" required></textarea>
        </div>
        <div class="field">
          <label for="faqKeywords">検索キーワード（カンマ区切り）</label>
          <input id="faqKeywords" class="input" type="text" placeholder="例: 体験, 見学, 無料, 申込" />
        </div>
        <div class="field">
          <label for="faqNote">確認メモ</label>
          <textarea id="faqNote" class="textarea" style="min-height:76px;" placeholder="担当者向けの確認事項や更新背景など"></textarea>
          <span class="field-private-note">※内部管理用メモです。公開用シート・チャット画面には一切公開されません。</span>
        </div>
        <div class="sync-note">保存すると「Bot用データ」を更新し、「SampleFC_FAQ公開用」（A〜D列のみ）へ同時同期します。</div>
        <div class="modal-footer">
          <button type="submit" class="btn btn-primary btn-block" id="btnSaveFaq">保存して2シート同期</button>
          <button type="button" class="btn btn-danger-outline btn-block hidden" id="btnDeleteFaq">履歴へ退避して削除</button>
        </div>
      </form>
    </div>
  </div>

  <!-- 類義語編集モーダル -->
  <div id="modalSyn" class="modal-backdrop hidden" role="dialog" aria-modal="true">
    <div class="modal">
      <div class="modal-head">
        <h2 class="modal-title" id="modalSynTitle">類義語グループを編集</h2>
        <button type="button" class="modal-close" data-close="modalSyn" aria-label="閉じる">×</button>
      </div>
      <form id="formSyn">
        <div class="field">
          <label for="synGroupName">グループ名（メモ・必須）</label>
          <input id="synGroupName" class="input" type="text" placeholder="例: 費用・会費" required />
        </div>
        <div class="field">
          <label for="synWords">類義語リスト（カンマ区切り・必須）</label>
          <textarea id="synWords" class="textarea" placeholder="例: 月謝,月会費,会費,料金,費用,金額" required></textarea>
        </div>
        <div class="sync-note">保存すると「Bot用データ」と「SampleFC_FAQ公開用」の synonyms シートを同時同期します。</div>
        <div class="modal-footer">
          <button type="submit" class="btn btn-primary btn-block" id="btnSaveSyn">保存して2シート同期</button>
          <button type="button" class="btn btn-danger-outline btn-block hidden" id="btnDeleteSyn">履歴へ退避して削除</button>
        </div>
      </form>
    </div>
  </div>

  <div id="toast" class="toast hidden" role="status" aria-live="polite"></div>

  <script>
    (() => {
      const state = {
        auth: { totpEnabled: true, emailOtpEnabled: false, authenticated: false, user: null },
        loginMode: "totp", // "totp" | "otp_req" | "otp_verify"
        otpEmail: "",
        activeTab: "faqs",
        faqs: [],
        synonyms: [],
        chatLogs: [],
        selectedCategory: "すべて",
        faqSearch: "",
        synSearch: "",
        onlyNeedsReview: false,
        editingFaq: null,
        editingSyn: null,
      };

      const $ = (id) => document.getElementById(id);

      function escapeHtml(str) {
        return String(str ?? "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&#39;");
      }

      let toastTimer = null;
      function showToast(msg, isError = false) {
        const el = $("toast");
        el.textContent = msg;
        el.className = "toast" + (isError ? " error" : "");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => el.classList.add("hidden"), 3600);
      }

      async function apiFetch(path, options = {}) {
        const method = options.method || "GET";
        const headers = {
          "X-Admin-Requested-With": "fetch",
          ...(options.headers || {}),
        };
        if (options.body !== undefined && !headers["Content-Type"]) {
          headers["Content-Type"] = "application/json";
        }
        const res = await fetch(path, {
          method,
          headers,
          credentials: "same-origin",
          body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        });
        let data = {};
        try {
          data = await res.json();
        } catch (_) {}
        if (res.status === 401 && path !== "/api/admin/auth/login" && !path.startsWith("/api/admin/auth/otp")) {
          state.auth.authenticated = false;
          renderAppView();
        }
        return { ok: res.ok, status: res.status, data };
      }

      function setLoginAlert(msg) {
        const el = $("loginAlert");
        if (!msg) {
          el.classList.add("hidden");
          el.textContent = "";
        } else {
          el.textContent = msg;
          el.classList.remove("hidden");
        }
      }

      function setLoginInfo(msg) {
        const el = $("loginInfo");
        if (!msg) {
          el.classList.add("hidden");
          el.textContent = "";
        } else {
          el.textContent = msg;
          el.classList.remove("hidden");
        }
      }

      function renderLoginMode() {
        setLoginAlert("");
        $("formLogin").classList.toggle("hidden", state.loginMode !== "totp");
        $("formOtpRequest").classList.toggle("hidden", state.loginMode !== "otp_req");
        $("formOtpVerify").classList.toggle("hidden", state.loginMode !== "otp_verify");

        $("totpField").classList.toggle("hidden", !state.auth.totpEnabled);
        $("inputTotp").required = state.auth.totpEnabled;

        if (state.loginMode === "totp") {
          $("loginDesc").textContent = state.auth.totpEnabled
            ? "パスフレーズと認証アプリ（6桁コード）でログインしてください。"
            : "管理者パスフレーズでログインしてください（TOTP未設定モード）。";
          $("btnSwitchToEmailOtp").classList.toggle("hidden", !state.auth.emailOtpEnabled);
          $("btnSwitchToTotp").classList.add("hidden");
        } else if (state.loginMode === "otp_req") {
          $("loginDesc").textContent = "認証アプリが無い場合は、パスフレーズと登録済みメールアドレスで6桁コードを受信できます。";
          $("btnSwitchToEmailOtp").classList.add("hidden");
          $("btnSwitchToTotp").classList.remove("hidden");
        } else {
          $("loginDesc").textContent = "メールで届いた6桁の認証コードを入力してください（有効期限5分）。";
          $("btnSwitchToEmailOtp").classList.add("hidden");
          $("btnSwitchToTotp").classList.remove("hidden");
        }
      }

      function renderAppView() {
        const authed = state.auth.authenticated;
        $("viewLogin").classList.toggle("hidden", authed);
        $("viewAdmin").classList.toggle("hidden", !authed);
        $("headerActions").classList.toggle("hidden", !authed);
        if (!authed) {
          $("headerSub").textContent = "管理者専用コンソール";
          renderLoginMode();
        }
      }

      function switchTab(tab) {
        state.activeTab = tab;
        document.querySelectorAll(".tab-btn").forEach((btn) => {
          btn.classList.toggle("active", btn.dataset.tab === tab);
        });
        $("panelFaqs").classList.toggle("hidden", tab !== "faqs");
        $("panelSynonyms").classList.toggle("hidden", tab !== "synonyms");
        $("panelLogs").classList.toggle("hidden", tab !== "logs");
      }

      function getCategories() {
        const set = new Set();
        for (const f of state.faqs) {
          if (f.category) set.add(f.category);
        }
        return Array.from(set);
      }

      function renderCategoryPills() {
        const cats = ["すべて", ...getCategories()];
        if (!cats.includes(state.selectedCategory)) {
          state.selectedCategory = "すべて";
        }
        $("categoryPills").innerHTML = cats
          .map(
            (cat) =>
              '<button type="button" class="pill ' +
              (state.selectedCategory === cat ? "active" : "") +
              '" data-cat="' +
              escapeHtml(cat) +
              '">' +
              escapeHtml(cat) +
              "</button>"
          )
          .join("");
      }

      function renderFaqs() {
        renderCategoryPills();
        const q = state.faqSearch.trim().toLowerCase();
        const filtered = state.faqs.filter((item) => {
          if (state.selectedCategory !== "すべて" && item.category !== state.selectedCategory) {
            return false;
          }
          if (!q) return true;
          return (
            (item.category || "").toLowerCase().includes(q) ||
            (item.question || "").toLowerCase().includes(q) ||
            (item.answer || "").toLowerCase().includes(q) ||
            (item.keywords || "").toLowerCase().includes(q) ||
            (item.note || "").toLowerCase().includes(q)
          );
        });

        if (filtered.length === 0) {
          $("faqList").innerHTML = '<div class="empty-state">該当するFAQがありません。</div>';
          return;
        }

        $("faqList").innerHTML = filtered
          .map((item) => {
            const kwCount = (item.keywords || "")
              .split(/[,、]+/)
              .map((s) => s.trim())
              .filter(Boolean).length;
            const noteBadge = item.note
              ? '<span class="badge badge-warn">確認メモあり</span>'
              : "";
            return (
              '<article class="item-card clickable" data-faq-row="' +
              item.rowNumber +
              '">' +
              '<div class="item-head">' +
              '<span class="badge">' +
              escapeHtml(item.category || "未分類") +
              "</span>" +
              noteBadge +
              "</div>" +
              '<h3 class="item-title">' +
              escapeHtml(item.question) +
              "</h3>" +
              '<p class="item-body clamp">' +
              escapeHtml(item.answer) +
              "</p>" +
              '<div class="item-meta">' +
              "<span>行 " +
              item.rowNumber +
              "</span>" +
              "<span>キーワード " +
              kwCount +
              "件</span>" +
              "<span>タップして編集 ›</span>" +
              "</div>" +
              "</article>"
            );
          })
          .join("");
      }

      function renderSynonyms() {
        const q = state.synSearch.trim().toLowerCase();
        const filtered = state.synonyms.filter((item) => {
          if (!q) return true;
          return (
            (item.groupName || "").toLowerCase().includes(q) ||
            (item.words || "").toLowerCase().includes(q)
          );
        });

        if (filtered.length === 0) {
          $("synList").innerHTML = '<div class="empty-state">該当する類義語グループがありません。</div>';
          return;
        }

        $("synList").innerHTML = filtered
          .map((item) => {
            const chips = (item.words || "")
              .split(/[,、]+/)
              .map((w) => w.trim())
              .filter(Boolean)
              .map((w) => '<span class="chip">' + escapeHtml(w) + "</span>")
              .join("");
            return (
              '<article class="item-card clickable" data-syn-row="' +
              item.rowNumber +
              '">' +
              '<div class="item-head">' +
              '<h3 class="item-title" style="margin:0;">' +
              escapeHtml(item.groupName) +
              "</h3>" +
              '<span class="badge badge-gray">行 ' +
              item.rowNumber +
              "</span>" +
              "</div>" +
              '<div class="chips">' +
              chips +
              "</div>" +
              "</article>"
            );
          })
          .join("");
      }

      // ルールベースの要チェック判定（AI不使用）
      function isNeedsReviewLog(log) {
        const mode = String(log.mode || "").toLowerCase();
        if (mode === "greeting" || mode === "banter" || mode === "offtopic" || mode === "crisis") {
          return false;
        }
        if (mode === "fallback" || mode === "quota_fallback") return true;
        if (log.hasContact === true) return true;
        if (typeof log.hitCount === "number" && log.hitCount === 0) return true;
        if (typeof log.topScore === "number" && log.topScore > 0 && log.topScore < 15) return true;
        return false;
      }

      function getFilteredLogs() {
        return state.onlyNeedsReview
          ? state.chatLogs.filter(isNeedsReviewLog)
          : state.chatLogs;
      }

      function renderLogs() {
        const logs = getFilteredLogs();
        if (logs.length === 0) {
          $("logList").innerHTML =
            '<div class="empty-state">' +
            (state.onlyNeedsReview
              ? "要チェック対象の質問ログはありません。"
              : "表示できるチャットログがありません。") +
            "</div>";
          return;
        }

        $("logList").innerHTML = logs
          .map((log, idx) => {
            const review = isNeedsReviewLog(log);
            const scoreText =
              log.topScore !== null && log.topScore !== undefined
                ? "スコア: " + log.topScore
                : "スコア: -";
            const hitText =
              log.hitCount !== null && log.hitCount !== undefined
                ? "一致: " + log.hitCount + "件"
                : "";
            const contactBadge = log.hasContact
              ? '<span class="badge badge-warn">連絡先案内あり</span>'
              : "";
            const reviewBadge = review
              ? '<span class="badge badge-danger">要チェック</span>'
              : "";
            return (
              '<article class="item-card">' +
              '<div class="item-head">' +
              '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">' +
              '<span class="badge badge-gray">' +
              escapeHtml(log.mode || "unknown") +
              "</span>" +
              reviewBadge +
              contactBadge +
              "</div>" +
              '<span style="font-size:12px;color:var(--muted);">' +
              escapeHtml(log.timestamp || "") +
              "</span>" +
              "</div>" +
              '<h3 class="item-title">' +
              escapeHtml(log.question || "（質問なし）") +
              "</h3>" +
              '<div class="item-meta">' +
              "<span>" +
              escapeHtml(scoreText) +
              "</span>" +
              (hitText ? "<span>" + escapeHtml(hitText) + "</span>" : "") +
              (log.matchedFaq
                ? "<span>一致FAQ: " + escapeHtml(log.matchedFaq) + "</span>"
                : "<span>一致FAQ: なし</span>") +
              "</div>" +
              '<div class="log-actions">' +
              '<button type="button" class="btn btn-outline btn-sm" data-toggle-ans="' +
              idx +
              '">AI回答を表示</button>' +
              '<button type="button" class="btn btn-accent btn-sm" data-create-faq="' +
              idx +
              '">この質問からFAQを作成</button>' +
              "</div>" +
              '<div class="log-answer-box hidden" id="logAns_' +
              idx +
              '">' +
              escapeHtml(log.answer || "（回答記録なし）") +
              "</div>" +
              "</article>"
            );
          })
          .join("");
      }

      async function loadAllData() {
        $("headerSub").textContent = "データ読み込み中...";
        const res = await apiFetch("/api/admin/data");
        if (!res.ok) {
          $("headerSub").textContent = "読み込み失敗";
          showToast(res.data.error || "データの取得に失敗しました。", true);
          return;
        }
        state.faqs = res.data.faqs || [];
        state.synonyms = res.data.synonyms || [];
        state.chatLogs = res.data.chatLogs || [];
        $("headerSub").textContent =
          "FAQ " +
          state.faqs.length +
          "件 / 類義語 " +
          state.synonyms.length +
          "件 / ログ " +
          state.chatLogs.length +
          "件";
        renderFaqs();
        renderSynonyms();
        renderLogs();
      }

      function openFaqModal(faq = null, prefillQuestion = "") {
        state.editingFaq = faq;
        const isEdit = Boolean(faq);
        $("modalFaqTitle").textContent = isEdit ? "FAQを編集（行 " + faq.rowNumber + "）" : "新規FAQを追加";

        const cats = getCategories();
        const select = $("faqCategorySelect");
        select.innerHTML =
          cats.map((c) => '<option value="' + escapeHtml(c) + '">' + escapeHtml(c) + "</option>").join("") +
          '<option value="__NEW__">＋ 新しいカテゴリを入力...</option>';

        const customInput = $("faqCategoryCustom");
        if (isEdit && faq.category && cats.includes(faq.category)) {
          select.value = faq.category;
          customInput.classList.add("hidden");
          customInput.value = "";
        } else if (isEdit && faq.category) {
          select.value = "__NEW__";
          customInput.classList.remove("hidden");
          customInput.value = faq.category;
        } else if (cats.length > 0) {
          select.value = cats[0];
          customInput.classList.add("hidden");
          customInput.value = "";
        } else {
          select.value = "__NEW__";
          customInput.classList.remove("hidden");
          customInput.value = "";
        }

        $("faqQuestion").value = isEdit ? faq.question || "" : prefillQuestion;
        $("faqAnswer").value = isEdit ? faq.answer || "" : "";
        $("faqKeywords").value = isEdit ? faq.keywords || "" : "";
        $("faqNote").value = isEdit ? faq.note || "" : "";
        $("btnDeleteFaq").classList.toggle("hidden", !isEdit);
        $("modalFaq").classList.remove("hidden");
      }

      function openSynModal(syn = null) {
        state.editingSyn = syn;
        const isEdit = Boolean(syn);
        $("modalSynTitle").textContent = isEdit
          ? "類義語グループを編集（行 " + syn.rowNumber + "）"
          : "新規類義語グループを追加";
        $("synGroupName").value = isEdit ? syn.groupName || "" : "";
        $("synWords").value = isEdit ? syn.words || "" : "";
        $("btnDeleteSyn").classList.toggle("hidden", !isEdit);
        $("modalSyn").classList.remove("hidden");
      }

      function closeModal(id) {
        $(id).classList.add("hidden");
      }

      // イベント登録
      document.querySelectorAll("[data-close]").forEach((btn) => {
        btn.addEventListener("click", () => closeModal(btn.dataset.close));
      });
      document.querySelectorAll(".modal-backdrop").forEach((bg) => {
        bg.addEventListener("click", (e) => {
          if (e.target === bg) bg.classList.add("hidden");
        });
      });

      $("faqCategorySelect").addEventListener("change", () => {
        const isNew = $("faqCategorySelect").value === "__NEW__";
        $("faqCategoryCustom").classList.toggle("hidden", !isNew);
        if (isNew) $("faqCategoryCustom").focus();
      });

      $("btnSwitchToEmailOtp").addEventListener("click", () => {
        setLoginInfo("");
        state.loginMode = "otp_req";
        renderLoginMode();
      });
      $("btnSwitchToTotp").addEventListener("click", () => {
        setLoginInfo("");
        state.loginMode = "totp";
        renderLoginMode();
      });
      $("btnOtpBackToReq").addEventListener("click", () => {
        state.loginMode = "otp_req";
        renderLoginMode();
      });

      // 通常ログイン送信
      $("formLogin").addEventListener("submit", async (e) => {
        e.preventDefault();
        setLoginAlert("");
        setLoginInfo("");
        const btn = $("btnLoginSubmit");
        btn.disabled = true;
        btn.textContent = "認証中...";
        try {
          const res = await apiFetch("/api/admin/auth/login", {
            method: "POST",
            body: {
              passphrase: $("inputPassphrase").value,
              totpCode: $("inputTotp").value,
              remember: $("inputRemember").checked,
            },
          });
          if (!res.ok) {
            setLoginAlert(res.data.error || "ログインに失敗しました。");
            return;
          }
          $("inputPassphrase").value = "";
          $("inputTotp").value = "";
          state.auth.authenticated = true;
          state.auth.user = res.data.user || "admin";
          renderAppView();
          showToast("ログインしました");
          await loadAllData();
        } finally {
          btn.disabled = false;
          btn.textContent = "ログイン";
        }
      });

      // メールOTP送信リクエスト
      $("formOtpRequest").addEventListener("submit", async (e) => {
        e.preventDefault();
        setLoginAlert("");
        setLoginInfo("");
        const btn = $("btnOtpSend");
        btn.disabled = true;
        btn.textContent = "送信中...";
        try {
          const email = $("inputOtpEmail").value.trim();
          const res = await apiFetch("/api/admin/auth/otp/request", {
            method: "POST",
            body: {
              passphrase: $("inputOtpPassphrase").value,
              email,
            },
          });
          if (!res.ok) {
            setLoginAlert(res.data.error || "認証コードの送信に失敗しました。");
            return;
          }
          state.otpEmail = email;
          $("inputOtpPassphrase").value = "";
          state.loginMode = "otp_verify";
          renderLoginMode();
          setLoginInfo(res.data.message || "認証コードを送信しました。");
        } finally {
          btn.disabled = false;
          btn.textContent = "6桁の認証コードを送信";
        }
      });

      // メールOTP検証
      $("formOtpVerify").addEventListener("submit", async (e) => {
        e.preventDefault();
        setLoginAlert("");
        const btn = $("btnOtpVerifySubmit");
        btn.disabled = true;
        btn.textContent = "認証中...";
        try {
          const res = await apiFetch("/api/admin/auth/otp/verify", {
            method: "POST",
            body: {
              email: state.otpEmail,
              otp: $("inputOtpCode").value,
              remember: $("inputOtpRemember").checked,
            },
          });
          if (!res.ok) {
            setLoginAlert(res.data.error || "認証に失敗しました。");
            return;
          }
          $("inputOtpCode").value = "";
          state.auth.authenticated = true;
          state.auth.user = res.data.user || state.otpEmail;
          renderAppView();
          showToast("メール認証でログインしました");
          await loadAllData();
        } finally {
          btn.disabled = false;
          btn.textContent = "認証してログイン";
        }
      });

      // ログアウト・再読込
      $("btnLogout").addEventListener("click", async () => {
        await apiFetch("/api/admin/auth/logout", { method: "POST" });
        state.auth.authenticated = false;
        state.loginMode = "totp";
        renderAppView();
        showToast("ログアウトしました");
      });
      $("btnReload").addEventListener("click", () => loadAllData());

      // タブ切替
      document.querySelectorAll(".tab-btn").forEach((btn) => {
        btn.addEventListener("click", () => switchTab(btn.dataset.tab));
      });

      // FAQ検索・フィルタ・カードクリック
      $("faqSearch").addEventListener("input", (e) => {
        state.faqSearch = e.target.value;
        renderFaqs();
      });
      $("categoryPills").addEventListener("click", (e) => {
        const pill = e.target.closest(".pill");
        if (!pill) return;
        state.selectedCategory = pill.dataset.cat;
        renderFaqs();
      });
      $("btnNewFaq").addEventListener("click", () => openFaqModal(null));
      $("faqList").addEventListener("click", (e) => {
        const card = e.target.closest("[data-faq-row]");
        if (!card) return;
        const rowNum = Number(card.dataset.faqRow);
        const target = state.faqs.find((f) => f.rowNumber === rowNum);
        if (target) openFaqModal(target);
      });

      // FAQ保存
      $("formFaq").addEventListener("submit", async (e) => {
        e.preventDefault();
        const selectedCat = $("faqCategorySelect").value;
        const category =
          selectedCat === "__NEW__" ? $("faqCategoryCustom").value.trim() : selectedCat.trim();
        const question = $("faqQuestion").value.trim();
        const answer = $("faqAnswer").value.trim();
        const keywords = $("faqKeywords").value.trim();
        const note = $("faqNote").value.trim();

        if (!category || !question || !answer) {
          showToast("カテゴリ・想定質問・回答は必須です。", true);
          return;
        }

        const btn = $("btnSaveFaq");
        btn.disabled = true;
        btn.textContent = "保存・同期中...";
        try {
          const payload = {
            category,
            question,
            answer,
            keywords,
            note,
          };
          if (state.editingFaq) {
            payload.rowNumber = state.editingFaq.rowNumber;
            payload.expectedBefore = {
              category: state.editingFaq.category || "",
              question: state.editingFaq.question || "",
              answer: state.editingFaq.answer || "",
              keywords: state.editingFaq.keywords || "",
              note: state.editingFaq.note || "",
            };
          }
          const res = await apiFetch("/api/admin/faqs", { method: "POST", body: payload });
          if (!res.ok) {
            showToast(res.data.error || "保存に失敗しました。", true);
            if (res.status === 409) await loadAllData();
            return;
          }
          closeModal("modalFaq");
          showToast(res.data.message || "保存・同期しました");
          await loadAllData();
        } finally {
          btn.disabled = false;
          btn.textContent = "保存して2シート同期";
        }
      });

      // FAQ削除
      $("btnDeleteFaq").addEventListener("click", async () => {
        if (!state.editingFaq) return;
        const ok = window.confirm(
          "このFAQを履歴シート（faq_edit_history）へ退避してから削除し、公開用シートも同期します。よろしいですか？"
        );
        if (!ok) return;

        const btn = $("btnDeleteFaq");
        btn.disabled = true;
        btn.textContent = "削除・同期中...";
        try {
          const res = await apiFetch("/api/admin/faqs/delete", {
            method: "POST",
            body: {
              rowNumber: state.editingFaq.rowNumber,
              expectedBefore: {
                category: state.editingFaq.category || "",
                question: state.editingFaq.question || "",
                answer: state.editingFaq.answer || "",
                keywords: state.editingFaq.keywords || "",
                note: state.editingFaq.note || "",
              },
            },
          });
          if (!res.ok) {
            showToast(res.data.error || "削除に失敗しました。", true);
            if (res.status === 409) await loadAllData();
            return;
          }
          closeModal("modalFaq");
          showToast(res.data.message || "削除・同期しました");
          await loadAllData();
        } finally {
          btn.disabled = false;
          btn.textContent = "履歴へ退避して削除";
        }
      });

      // 類義語検索・カードクリック
      $("synSearch").addEventListener("input", (e) => {
        state.synSearch = e.target.value;
        renderSynonyms();
      });
      $("btnNewSynonym").addEventListener("click", () => openSynModal(null));
      $("synList").addEventListener("click", (e) => {
        const card = e.target.closest("[data-syn-row]");
        if (!card) return;
        const rowNum = Number(card.dataset.synRow);
        const target = state.synonyms.find((s) => s.rowNumber === rowNum);
        if (target) openSynModal(target);
      });

      // 類義語保存
      $("formSyn").addEventListener("submit", async (e) => {
        e.preventDefault();
        const groupName = $("synGroupName").value.trim();
        const words = $("synWords").value.trim();
        if (!groupName || !words) {
          showToast("グループ名と類義語リストは必須です。", true);
          return;
        }
        const btn = $("btnSaveSyn");
        btn.disabled = true;
        btn.textContent = "保存・同期中...";
        try {
          const payload = { groupName, words };
          if (state.editingSyn) {
            payload.rowNumber = state.editingSyn.rowNumber;
            payload.expectedBefore = {
              groupName: state.editingSyn.groupName || "",
              words: state.editingSyn.words || "",
            };
          }
          const res = await apiFetch("/api/admin/synonyms", { method: "POST", body: payload });
          if (!res.ok) {
            showToast(res.data.error || "保存に失敗しました。", true);
            if (res.status === 409) await loadAllData();
            return;
          }
          closeModal("modalSyn");
          showToast(res.data.message || "保存・同期しました");
          await loadAllData();
        } finally {
          btn.disabled = false;
          btn.textContent = "保存して2シート同期";
        }
      });

      // 類義語削除
      $("btnDeleteSyn").addEventListener("click", async () => {
        if (!state.editingSyn) return;
        const ok = window.confirm(
          "この類義語グループを履歴シートへ退避してから削除し、公開用シートも同期します。よろしいですか？"
        );
        if (!ok) return;

        const btn = $("btnDeleteSyn");
        btn.disabled = true;
        btn.textContent = "削除・同期中...";
        try {
          const res = await apiFetch("/api/admin/synonyms/delete", {
            method: "POST",
            body: {
              rowNumber: state.editingSyn.rowNumber,
              expectedBefore: {
                groupName: state.editingSyn.groupName || "",
                words: state.editingSyn.words || "",
              },
            },
          });
          if (!res.ok) {
            showToast(res.data.error || "削除に失敗しました。", true);
            if (res.status === 409) await loadAllData();
            return;
          }
          closeModal("modalSyn");
          showToast(res.data.message || "削除・同期しました");
          await loadAllData();
        } finally {
          btn.disabled = false;
          btn.textContent = "履歴へ退避して削除";
        }
      });

      // 直近ログ操作
      $("chkNeedsReview").addEventListener("change", (e) => {
        state.onlyNeedsReview = e.target.checked;
        renderLogs();
      });

      $("logList").addEventListener("click", (e) => {
        const ansBtn = e.target.closest("[data-toggle-ans]");
        if (ansBtn) {
          const box = $("logAns_" + ansBtn.dataset.toggleAns);
          if (box) {
            const hidden = box.classList.toggle("hidden");
            ansBtn.textContent = hidden ? "AI回答を表示" : "AI回答を閉じる";
          }
          return;
        }
        const createBtn = e.target.closest("[data-create-faq]");
        if (createBtn) {
          const logs = getFilteredLogs();
          const log = logs[Number(createBtn.dataset.createFaq)];
          if (log) {
            switchTab("faqs");
            openFaqModal(null, log.question || "");
          }
        }
      });

      // AI分析用に整形コピー
      $("btnCopyLogs").addEventListener("click", async () => {
        const logs = getFilteredLogs();
        if (logs.length === 0) {
          showToast("コピー対象のログがありません。", true);
          return;
        }
        const header =
          "# Sample FC チャットログ抜粋（" +
          (state.onlyNeedsReview ? "要チェックのみ" : "直近全件") +
          " / " +
          logs.length +
          "件）\\n" +
          "以下の質問ログをもとに、不足しているFAQ案や類義語追加案を提案してください。\\n\\n";
        const body = logs
          .map((l, i) => {
            const parts = [
              "## " + (i + 1) + ". " + (l.timestamp || "-") + " [" + (l.mode || "-") + "]",
              "- 質問: " + (l.question || ""),
              "- 一致FAQ: " + (l.matchedFaq || "なし") + "（ヒット:" + (l.hitCount ?? "-") + " / スコア:" + (l.topScore ?? "-") + "）",
              "- 連絡先案内あり: " + (l.hasContact ? "はい" : "いいえ"),
            ];
            if (l.answer) {
              parts.push("- 回答抜粋: " + String(l.answer).replace(/\\s+/g, " ").slice(0, 140));
            }
            return parts.join("\\n");
          })
          .join("\\n\\n");
        const text = header + body;

        try {
          await navigator.clipboard.writeText(text);
          showToast(logs.length + "件のログをコピーしました");
        } catch (_) {
          const ta = document.createElement("textarea");
          ta.value = text;
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          document.body.removeChild(ta);
          showToast(logs.length + "件のログをコピーしました");
        }
      });

      // 初期化
      async function init() {
        const res = await apiFetch("/api/admin/auth/status");
        if (res.ok && res.data) {
          state.auth.totpEnabled = Boolean(res.data.totpEnabled);
          state.auth.emailOtpEnabled = Boolean(res.data.emailOtpEnabled);
          state.auth.authenticated = Boolean(res.data.authenticated);
          state.auth.user = res.data.user || null;
        }
        renderAppView();
        if (state.auth.authenticated) {
          await loadAllData();
        }
      }

      init();
    })();
  </script>
</body>
</html>`;
}
