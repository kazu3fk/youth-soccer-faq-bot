import { CONFIG } from "../config.js";
import { STYLES } from "./styles.js";
import { SCHEDULE_CLIENT_SCRIPT } from "./scheduleClient.js";
import { renderTrialViewHtml, TRIAL_WIZARD_CLIENT_SCRIPT } from "./trialWizard.js";

export const TRIAL_INTENT_RE =
  /体験(?!談)|見学|参加したい|参加希望|申し込|申込|もうしこ|入会|入部|キッズサークル|練習試合|問い合わせ|問い合せ|連絡したい|応募/;

export const MATCH_LINKS_EXCLUDE_RE =
  /強い雨|強い風|風が強い|雨が強い|日差しが強い|相撲|ベイスターズ|プロ野球|野球|バスケ|ラグビー|アメフト/;

export const MATCH_LINKS_CORE_RE =
  /戦績|成績|試合結果|勝敗|勝率|大会結果|県大会|中央大会|地区リーグ|地区選手権|公式戦|優勝|準優勝|強豪|実力|レベル/;

export const MATCH_LINKS_STRENGTH_RE =
  /強いですか|弱いですか|強いチーム|弱いチーム|どっちが強い|どちらが強い|どれくらい強い|(?:sample\s*fc|チーム|サッカー|試合).*(?:強い|弱い)|(?:強い|弱い).*(?:sample\s*fc|チーム|サッカー|試合)/i;

// コーチ・監督・スタッフ・選手・個人名に対する個人連絡先やプライベート情報の聞き出し判定
export const PERSONAL_CONTACT_DIRECT_RE =
  /line\s*id|ライン\s*id|ラインの?id|lineを教|ラインを教|携帯番号|スマホ番号|自宅の?住所|プライベート|年収|家族構成/i;
export const PERSONAL_CONTACT_TARGET_RE =
  /コーチ|監督|スタッフ|指導者|代表|選手|くん|ちゃん|君|[ぁ-んァ-ヶ一-龥]{1,6}さん/;
export const PERSONAL_CONTACT_FIELD_RE = /電話|携帯|メール|line|ライン|住所|連絡先/i;

export function isPersonalContactRequest(question = "") {
  const q = String(question || "");
  if (PERSONAL_CONTACT_DIRECT_RE.test(q)) {
    return true;
  }
  return PERSONAL_CONTACT_TARGET_RE.test(q) && PERSONAL_CONTACT_FIELD_RE.test(q);
}

export const STAFF_LINK_COACH_RE = /コーチ|監督|スタッフ|指導者|指導体制|代表者|どんな先生/;
export const STAFF_LINK_CHILD_RE = /くん|ちゃん|君|選手|子ども|子供|小学生|児童|生徒/;
export const STAFF_LINK_INCIDENT_RE = /苦情|迷惑|当た|破損|割れ/;
export const STAFF_LINK_PERSON_NAME_RE = /[ぁ-んァ-ヶ一-龥]{1,6}さん/;
export const STAFF_LINK_ENROLLMENT_RE =
  /いますか|いませんか|いる[？?]|いるか|所属|在籍|おられますか|いらっしゃいますか|っています|っていま/;
export const STAFF_LINK_ANSWER_RE = /スタッフ紹介|スタッフページ|「スタッフ」ページ/;

// 「スタッフ紹介を見る」リンクボタンの表示要否を判定する
export function shouldShowStaffLink(question = "", answer = "", mode = "ai") {
  if (mode === "crisis" || mode === "greeting" || mode === "banter" || mode === "offtopic") {
    return false;
  }
  const q = String(question || "");
  const a = String(answer || "");
  if (isPersonalContactRequest(q)) {
    return false;
  }
  if (STAFF_LINK_INCIDENT_RE.test(q)) {
    return false;
  }
  const hasCoachWord = STAFF_LINK_COACH_RE.test(q);
  if (STAFF_LINK_CHILD_RE.test(q) && !hasCoachWord) {
    return false;
  }
  if (STAFF_LINK_ANSWER_RE.test(a)) {
    return true;
  }
  if (hasCoachWord) {
    return true;
  }
  if (STAFF_LINK_PERSON_NAME_RE.test(q) && STAFF_LINK_ENROLLMENT_RE.test(q)) {
    return true;
  }
  return false;
}

// 試合結果一覧・各サッカー協会（4種）リンクの表示要否を判定する（気象・他競技での「強い」誤爆を防止）
export function shouldShowMatchLinks(question = "", answer = "", mode = "ai") {
  if (mode === "crisis" || mode === "greeting" || mode === "banter" || mode === "offtopic") {
    return false;
  }
  const q = String(question || "");
  if (MATCH_LINKS_EXCLUDE_RE.test(q) && !/戦績|成績|試合結果|大会結果|県大会|中央大会|地区リーグ|地区選手権|公式戦/.test(q)) {
    return false;
  }
  const combined = q + " " + String(answer || "");
  return MATCH_LINKS_CORE_RE.test(combined) || MATCH_LINKS_STRENGTH_RE.test(combined);
}

export const TRIAL_CATEGORY_NAMES = ["体験・入会", "体験・見学", "入会・相談"];

export const AI_NOTICE_STORAGE_KEY = "samplefc_ai_notice_ack_v1";
export const AI_NOTICE_VERSION = "v1";
export const AI_NOTICE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30日間
export const FOOTER_LINKS_STORAGE_KEY = "samplefc_footer_links_open_v1";

// 初回利用案内モーダルをスキップしてよいか判定する（30日以内かつ同一バージョンのみスキップ）
export function shouldSkipAiNotice(savedRaw, nowMs = Date.now()) {
  if (!savedRaw || typeof savedRaw !== "string") return false;
  try {
    const parsed = JSON.parse(savedRaw);
    if (!parsed || typeof parsed !== "object") return false;
    if (parsed.version !== AI_NOTICE_VERSION) return false;
    const ackAt = Number(parsed.acknowledgedAt);
    if (!Number.isFinite(ackAt) || ackAt <= 0) return false;
    const now = typeof nowMs === "number" && Number.isFinite(nowMs) ? nowMs : Date.now();
    const elapsed = now - ackAt;
    return elapsed >= 0 && elapsed < AI_NOTICE_TTL_MS;
  } catch (_) {
    return false;
  }
}

export const INITIAL_GUIDE_TEXT =
  "上のカテゴリから選ぶか、下の入力欄から気軽に質問してみてください。";

export const INITIAL_DISCLAIMER_TEXT =
  "※AIがお答えするため、たまに間違えてしまうこともあります。大切なことはお問い合わせからもご確認ください。";

// JSTの時（0〜23）を取得する
export function getJstHour(date = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Tokyo",
      hour: "numeric",
      hourCycle: "h23",
    }).formatToParts(date);
    const hourPart = parts.find((p) => p.type === "hour");
    if (hourPart) {
      const h = Number(hourPart.value);
      if (Number.isFinite(h)) return ((h % 24) + 24) % 24;
    }
  } catch (e) {}
  return new Date(date.getTime() + 9 * 60 * 60 * 1000).getUTCHours();
}

// JSTの時（0〜23）に応じた初期挨拶の1行目を返す
export function getGreetingByJstHour(hour) {
  const h = ((Number(hour) % 24) + 24) % 24;
  if (h >= 5 && h <= 10) {
    return "おはようございます！ Sample FCのAI質問チャットです。";
  }
  if (h >= 11 && h <= 17) {
    return "こんにちは！ Sample FCのAI質問チャットです。";
  }
  if (h >= 18 && h <= 23) {
    return "こんばんは！ Sample FCのAI質問チャットです。";
  }
  return "こんばんは。こんな夜更けまでお疲れさまです。Sample FCのAI質問チャットです。";
}

// 会話内容やFAQカテゴリから回答内アクションボタン（「体験やお問い合わせはこちら」）の表示要否を判定する
export function shouldShowTrialAction({
  question = "",
  answer = "",
  mode = "ai",
  category = "",
  groupLabel = "",
  hasContact = false,
  aiQuotaExceeded = false,
  crisisClosed = false,
} = {}) {
  if (
    crisisClosed ||
    mode === "crisis" ||
    mode === "greeting" ||
    mode === "banter" ||
    mode === "offtopic"
  ) {
    return false;
  }
  if (/相談窓口|公的な相談|専門の相談機関/.test(answer || "")) {
    return false;
  }
  if (isPersonalContactRequest(question)) {
    return false;
  }
  if (aiQuotaExceeded === true) {
    return true;
  }
  if (hasContact === true || mode === "fallback") {
    return true;
  }
  if (
    TRIAL_CATEGORY_NAMES.includes(groupLabel) ||
    TRIAL_CATEGORY_NAMES.includes(category)
  ) {
    return true;
  }
  const combined = (question || "") + " " + (answer || "");
  return TRIAL_INTENT_RE.test(combined);
}

export function renderChatBodyHtml() {
  return `  <header>
    <h1 id="headerTitle">Sample FC AI質問チャット</h1>
    <div class="header-links">
      <button type="button" class="header-reset" id="headerResetBtn" aria-label="会話をリセット">↻ リセット</button>
      <button type="button" class="header-contact" id="headerContactLink">お問い合わせ</button>
      <a class="header-home" href="${CONFIG.HOME_URL}" target="_blank" rel="noopener noreferrer">HPへ戻る</a>
    </div>
  </header>

  <div id="chatView" class="view-pane">
    <div class="notice">
      ※お名前・電話番号・メールアドレスなどの個人情報は入力しないでください。
    </div>
    <div class="categories-wrap">
      <div class="categories-row" id="mainCategories"></div>
      <div class="categories-extra" id="extraCategories"></div>
    </div>
    <div id="chat"></div>
    <form class="input-area" id="askForm">
      <input id="qInput" type="text" placeholder="質問を入力してください（例：雨の日は練習ありますか？）" maxlength="300" autocomplete="off" />
      <button id="sendBtn" type="submit">送信</button>
    </form>
    <div class="footer-links-wrap" id="footerLinksWrap">
      <button type="button" class="footer-links-toggle" id="footerLinksToggle" aria-expanded="false" aria-controls="footerLinksPanel">安心の仕組み・プライバシー ▸</button>
      <div class="footer-links-panel is-hidden" id="footerLinksPanel">
        <a class="footer-link-item" href="${CONFIG.PRIVACY_POLICY_URL}" target="_blank" rel="noopener noreferrer">プライバシーポリシー</a>
        <a class="footer-link-item" href="${CONFIG.SECURITY_GUIDE_URL}" target="_blank" rel="noopener noreferrer">AIチャットの安心の仕組み（PDF）</a>
      </div>
    </div>
  </div>

  <div id="scheduleView" class="view-pane is-hidden">
    <div class="schedule-bar">
      <button type="button" id="backToChatBtn" class="back-chat-btn">← チャットに戻る</button>
      <a class="schedule-ext-link" href="${CONFIG.SCHEDULE_URL}" target="_blank" rel="noopener noreferrer">公式ページで開く ↗</a>
    </div>
    <div class="schedule-scroll" id="scheduleScroll">
      <div id="samplefc-schedule-app" class="fc-mode-card">
        <div class="fc-msg">スケジュールを読み込み中...</div>
      </div>
    </div>
  </div>
${renderTrialViewHtml()}
  <div id="aiNoticeModal" class="ai-notice-overlay is-hidden" role="dialog" aria-modal="true" aria-labelledby="aiNoticeTitle">
    <div class="ai-notice-card">
      <h2 class="ai-notice-title" id="aiNoticeTitle">生成AI利用のご案内</h2>
      <ul class="ai-notice-list">
        <li>このチャットは生成AI（Google Gemma 4 等）を利用してお答えしています。</li>
        <li>回答が誤ることもあるため、大切なことは公式ホームページやお問い合わせからもご確認ください。</li>
        <li>チャット欄にはお名前・電話番号・メールアドレスなどの個人情報は入力しないでください。</li>
      </ul>
      <div class="ai-notice-links">
        <a class="ai-notice-link" href="${CONFIG.PRIVACY_POLICY_URL}" target="_blank" rel="noopener noreferrer">プライバシーポリシーを見る</a>
        <a class="ai-notice-link" href="${CONFIG.SECURITY_GUIDE_URL}" target="_blank" rel="noopener noreferrer">AIチャットの安心の仕組みを見る（PDF）</a>
      </div>
      <button type="button" class="ai-notice-start-btn" id="aiNoticeStartBtn">内容を確認してチャットをはじめる</button>
    </div>
  </div>`;
}

export function renderChatClientScript() {
  return `  function mountSampleFcChat(root, apiBase, options) {
  const opts = options && typeof options === "object" ? options : {};
  const initialMode = opts.initialMode === "trial" ? "trial" : "chat";
  const onRequestCloseModal = typeof opts.onRequestCloseModal === "function" ? opts.onRequestCloseModal : null;
  const API_BASE = String(apiBase || "").replace(/\\/+$/, "");
  const SCHEDULE_URL = ${JSON.stringify(CONFIG.SCHEDULE_URL)};
  const SCHEDULE_GAS_URL = ${JSON.stringify(CONFIG.SCHEDULE_GAS_URL)};
  const MATCH_RESULTS_URL = ${JSON.stringify(CONFIG.MATCH_RESULTS_URL)};
  const STAFF_URL = ${JSON.stringify(CONFIG.STAFF_URL)};
  const CITY_FA_URL = ${JSON.stringify(CONFIG.CITY_FA_URL)};
  const PREF_FA_URL = ${JSON.stringify(CONFIG.PREF_FA_URL)};
  const WE_LEAGUE_STANDINGS_URL = ${JSON.stringify(CONFIG.WE_LEAGUE_STANDINGS_URL)};
  const PRIVACY_POLICY_URL = ${JSON.stringify(CONFIG.PRIVACY_POLICY_URL)};
  const SECURITY_GUIDE_URL = ${JSON.stringify(CONFIG.SECURITY_GUIDE_URL)};
  const AI_NOTICE_STORAGE_KEY = ${JSON.stringify(AI_NOTICE_STORAGE_KEY)};
  const AI_NOTICE_VERSION = ${JSON.stringify(AI_NOTICE_VERSION)};
  const AI_NOTICE_TTL_MS = ${AI_NOTICE_TTL_MS};
  const FOOTER_LINKS_STORAGE_KEY = ${JSON.stringify(FOOTER_LINKS_STORAGE_KEY)};

  const chatViewEl = root.getElementById("chatView");
  const scheduleViewEl = root.getElementById("scheduleView");
  const backToChatBtn = root.getElementById("backToChatBtn");
  const scheduleScrollEl = root.getElementById("scheduleScroll");
  const scheduleRootEl = root.getElementById("samplefc-schedule-app");

  const chatEl = root.getElementById("chat");
  const mainCatEl = root.getElementById("mainCategories");
  const extraCatEl = root.getElementById("extraCategories");
  const headerTitleEl = root.getElementById("headerTitle") || (root.querySelector ? root.querySelector("header h1") : null);
  const headerResetBtn = root.getElementById("headerResetBtn");
  const headerContactLink = root.getElementById("headerContactLink");
  const formEl = root.getElementById("askForm");
  const inputEl = root.getElementById("qInput");
  const sendBtn = root.getElementById("sendBtn");
  const aiNoticeModalEl = root.getElementById("aiNoticeModal");
  const aiNoticeStartBtn = root.getElementById("aiNoticeStartBtn");
  const footerLinksToggleEl = root.getElementById("footerLinksToggle");
  const footerLinksPanelEl = root.getElementById("footerLinksPanel");

  const STORAGE_KEY = "samplefc_chat_state_v1";
  const DISPLAY_TTL_MS = 24 * 60 * 60 * 1000; // 画面復元有効期限：24時間
  const CONTEXT_TTL_MS = 2 * 60 * 60 * 1000;  // 文脈自動リセット：2時間
  const MAX_SAVED_MESSAGES = 40;
  const MAX_CONTEXT_MESSAGES = 4; // 直前2往復
  const MAX_CONTEXT_TEXT_LEN = 250;
  const RESET_CONFIRM_MS = 3500;

  const PRIMARY_GROUPS = [
    { label: "体験・入会", match: ["体験・見学", "入会・相談"] },
    { label: "活動・場所", match: ["活動日・時間", "スケジュール", "練習場所"] },
  ];

  const SECONDARY_GROUPS = [
    { label: "会費・持ち物", match: ["会費・費用", "用具"] },
    { label: "保護者・チーム", match: ["保護者", "チーム概要", "レディース"] },
    { label: "キッズ", match: ["キッズサークル", "キッズ"] },
  ];

  let allFaqs = [];
  let isSending = false;
  let crisisClosed = false;
  let savedChatScrollTop = 0;
  let scrollRafId = null;
  let isResetArmed = false;
  let resetConfirmTimer = null;

  // 個人特定不可なランダム匿名ベースID（小文字英数字8文字）を生成
  function generateBaseId() {
    const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
    let out = "";
    try {
      if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
        const bytes = new Uint8Array(8);
        crypto.getRandomValues(bytes);
        for (let i = 0; i < bytes.length; i++) {
          out += chars[bytes[i] % chars.length];
        }
        return out;
      }
    } catch (_) {}
    for (let i = 0; i < 8; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  }

  function createFreshState(nowMs) {
    const ts = typeof nowMs === "number" ? nowMs : Date.now();
    return {
      v: 1,
      baseId: generateBaseId(),
      branch: 1,
      lastActivityAt: ts,
      lastContextAt: 0,
      lastCategory: "",
      lastFaqQ: "",
      crisisClosed: false,
      messages: [],
      contextHistory: [],
    };
  }

  // プライベートブラウズ等でlocalStorageが例外を投げる環境では安全にインメモリへフォールバック
  function storageRead() {
    try {
      if (typeof localStorage === "undefined") return null;
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function storageWrite(stateObj) {
    try {
      if (typeof localStorage === "undefined") return false;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stateObj));
      return true;
    } catch (_) {
      return false;
    }
  }

  function storageClear() {
    try {
      if (typeof localStorage === "undefined") return;
      localStorage.removeItem(STORAGE_KEY);
    } catch (_) {}
  }

  function loadPersistedState(nowMs) {
    const now = typeof nowMs === "number" ? nowMs : Date.now();
    const saved = storageRead();
    if (!saved || saved.v !== 1 || typeof saved.baseId !== "string" || !/^[a-z0-9]{6,16}$/.test(saved.baseId)) {
      return createFreshState(now);
    }
    const lastActivityAt = Number(saved.lastActivityAt) || 0;
    if (!lastActivityAt || now - lastActivityAt > DISPLAY_TTL_MS) {
      storageClear();
      return createFreshState(now);
    }
    const branch = Math.max(1, Math.min(9999, Number(saved.branch) || 1));
    const messages = Array.isArray(saved.messages) ? saved.messages.slice(-MAX_SAVED_MESSAGES) : [];
    const contextHistory = Array.isArray(saved.contextHistory)
      ? saved.contextHistory
          .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.text === "string" && m.text.trim())
          .map((m) => ({ role: m.role, text: m.text.trim().slice(0, MAX_CONTEXT_TEXT_LEN) }))
          .slice(-MAX_CONTEXT_MESSAGES)
      : [];
    return {
      v: 1,
      baseId: saved.baseId,
      branch,
      lastActivityAt,
      lastContextAt: Number(saved.lastContextAt) || 0,
      lastCategory: typeof saved.lastCategory === "string" ? saved.lastCategory : "",
      lastFaqQ: typeof saved.lastFaqQ === "string" ? saved.lastFaqQ : "",
      crisisClosed: Boolean(saved.crisisClosed),
      messages,
      contextHistory,
    };
  }

  let chatState = loadPersistedState();

  function getCurrentSessionId() {
    return chatState.baseId + "-" + chatState.branch;
  }

  function savePersistedState() {
    chatState.messages = chatState.messages.slice(-MAX_SAVED_MESSAGES);
    chatState.contextHistory = chatState.contextHistory.slice(-MAX_CONTEXT_MESSAGES);
    storageWrite(chatState);
  }

  function syncBranchFromSessionId(serverSessionId) {
    if (typeof serverSessionId !== "string") return;
    const m = serverSessionId.match(/^([a-z0-9]+)-(\d+)$/i);
    if (m && m[1] === chatState.baseId) {
      const b = Number(m[2]);
      if (Number.isFinite(b) && b >= 1 && b <= 9999) {
        chatState.branch = b;
      }
    }
  }

  // 文脈のみリセットし、セッションIDの話題枝番をインクリメント（画面上の会話履歴は維持）
  function resetTopicContext(nowMs) {
    const now = typeof nowMs === "number" ? nowMs : Date.now();
    const hasTopic =
      chatState.contextHistory.length > 0 ||
      Boolean(chatState.lastCategory) ||
      Boolean(chatState.lastFaqQ) ||
      chatState.lastContextAt > 0;
    chatState.contextHistory = [];
    chatState.lastCategory = "";
    chatState.lastFaqQ = "";
    chatState.lastContextAt = 0;
    if (hasTopic) {
      chatState.branch = Math.min(9999, (Number(chatState.branch) || 1) + 1);
    }
    chatState.lastActivityAt = now;
    savePersistedState();
  }

  function pushSavedMessage(entry) {
    chatState.messages.push(entry);
    chatState.lastActivityAt = Date.now();
    savePersistedState();
  }

  function updateContextAfterTurn({ userText, botText, mode, topCategory, topFaq, topicSwitched, serverSessionId }) {
    const now = Date.now();
    if (serverSessionId) {
      syncBranchFromSessionId(serverSessionId);
    } else if (topicSwitched) {
      chatState.branch = Math.min(9999, (Number(chatState.branch) || 1) + 1);
    }

    if (mode === "ai" || mode === "faq") {
      const baseHistory = topicSwitched ? [] : chatState.contextHistory.slice();
      const u = String(userText || "").trim().slice(0, MAX_CONTEXT_TEXT_LEN);
      const a = String(botText || "").trim().slice(0, MAX_CONTEXT_TEXT_LEN);
      if (u) baseHistory.push({ role: "user", text: u });
      if (a) baseHistory.push({ role: "assistant", text: a });
      chatState.contextHistory = baseHistory.slice(-MAX_CONTEXT_MESSAGES);
      chatState.lastContextAt = now;
      if (topicSwitched) {
        chatState.lastCategory = topCategory || "";
        chatState.lastFaqQ = topFaq || "";
      } else {
        if (topCategory) chatState.lastCategory = topCategory;
        if (topFaq) chatState.lastFaqQ = topFaq;
      }
    }
    chatState.lastActivityAt = now;
    savePersistedState();
  }

  function disarmResetButton() {
    isResetArmed = false;
    if (resetConfirmTimer) {
      clearTimeout(resetConfirmTimer);
      resetConfirmTimer = null;
    }
    if (headerResetBtn) {
      headerResetBtn.textContent = "↻ リセット";
      headerResetBtn.classList.remove("is-confirm");
      headerResetBtn.setAttribute("aria-label", "会話をリセット");
    }
  }

  function renderInitialGreeting() {
    const greetingLine = getGreetingByJstHour(getJstHour(new Date()));
    const disclaimerEl = document.createElement("div");
    disclaimerEl.className = "ai-disclaimer";
    disclaimerEl.textContent = INITIAL_DISCLAIMER_TEXT;
    addMessage(
      greetingLine + "\\n" + INITIAL_GUIDE_TEXT,
      "bot",
      disclaimerEl,
      false
    );
  }

  function setExternalInquiryHeaderMode(isExternal) {
    if (headerTitleEl) {
      headerTitleEl.textContent = isExternal ? "Sample FC お問い合わせ" : "Sample FC AI質問チャット";
    }
    if (headerResetBtn) {
      if (isExternal) {
        disarmResetButton();
        headerResetBtn.classList.add("is-hidden");
      } else {
        headerResetBtn.classList.remove("is-hidden");
      }
    }
    if (headerContactLink) {
      if (isExternal || crisisClosed) {
        headerContactLink.classList.add("is-hidden");
      } else {
        headerContactLink.classList.remove("is-hidden");
      }
    }
  }

  function performFullReset() {
    disarmResetButton();
    storageClear();
    chatState = createFreshState(Date.now());
    crisisClosed = false;
    if (headerContactLink) {
      headerContactLink.classList.remove("is-hidden");
    }
    savePersistedState();
    if (typeof closeTrialView === "function") {
      try {
        if (trialViewEl && !trialViewEl.classList.contains("is-hidden")) {
          closeTrialView({ skipExternalModalClose: true });
        }
      } catch (_) {}
    }
    if (scheduleViewEl && !scheduleViewEl.classList.contains("is-hidden")) {
      scheduleViewEl.classList.add("is-hidden");
      if (chatViewEl) chatViewEl.classList.remove("is-hidden");
    }
    chatEl.innerHTML = "";
    renderInitialGreeting();
    scrollBottom();
  }
${SCHEDULE_CLIENT_SCRIPT}
${TRIAL_WIZARD_CLIENT_SCRIPT}
  if (headerContactLink) {
    headerContactLink.addEventListener("click", function (e) {
      e.preventDefault();
      disarmResetButton();
      openTrialView({ source: "chat" });
    });
  }
  if (headerResetBtn) {
    headerResetBtn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (isSending) return;
      // 会話が0件（初期状態）のときは確認なしで即リセット
      if (chatState.messages.length === 0) {
        performFullReset();
        return;
      }
      // 誤タップ対策：1回目タップで確認状態、3.5秒以内の2回目タップで実行
      if (!isResetArmed) {
        isResetArmed = true;
        headerResetBtn.textContent = "もう一度押す";
        headerResetBtn.classList.add("is-confirm");
        headerResetBtn.setAttribute("aria-label", "もう一度押して会話をリセット");
        resetConfirmTimer = setTimeout(disarmResetButton, RESET_CONFIRM_MS);
        return;
      }
      performFullReset();
    });
  }
  root.addEventListener("click", function (e) {
    if (isResetArmed && headerResetBtn && !headerResetBtn.contains(e.target)) {
      disarmResetButton();
    }
  });
  function lockContactInSession() {
    crisisClosed = true;
    chatState.crisisClosed = true;
    savePersistedState();
    if (headerContactLink) {
      headerContactLink.classList.add("is-hidden");
    }
    root.querySelectorAll(".action-btn.trial").forEach((el) => {
      el.classList.add("is-hidden");
    });
  }

  function scrollBottom() {
    if (scrollRafId) return;
    scrollRafId = requestAnimationFrame(() => {
      scrollRafId = null;
      chatEl.scrollTop = chatEl.scrollHeight;
    });
  }

  function addMessage(text, role, extraNode, shouldScroll = true) {
    const div = document.createElement("div");
    div.className = "msg " + role;
    div.textContent = text;
    if (extraNode) div.appendChild(extraNode);
    chatEl.appendChild(div);
    if (shouldScroll) scrollBottom();
    return div;
  }

  function replaceMessage(targetEl, text, role, extraNode, shouldScroll = true) {
    if (!targetEl) {
      return addMessage(text, role, extraNode, shouldScroll);
    }
    targetEl.className = "msg " + role;
    targetEl.textContent = text;
    if (extraNode) targetEl.appendChild(extraNode);
    if (shouldScroll) scrollBottom();
    return targetEl;
  }

  function reportFaqTap(item, hasContact) {
    try {
      fetch(API_BASE + "/api/log-faq", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          question: item.q,
          answer: item.a,
          category: item.category || "",
          hasContact: Boolean(hasContact),
          sessionId: getCurrentSessionId(),
        }),
        keepalive: true,
      }).catch(() => {});
    } catch (e) {}
  }

  function createActionButtons({
    showSchedule = false,
    showMatchLinks = false,
    showWeLeagueLink = false,
    showStaffLink = false,
    showTrial = false,
  }) {
    const allowTrial = showTrial && !crisisClosed;
    if (!showSchedule && !showMatchLinks && !showWeLeagueLink && !showStaffLink && !allowTrial) return null;

    const section = document.createElement("div");
    section.className = "action-section";

    if (showMatchLinks) {
      const note = document.createElement("div");
      note.className = "match-links-note";
      note.textContent =
        "※チームの試合結果ページは順次掲載中のため、最新の試合結果がすべて反映されていない場合があります。公式大会の結果は各サッカー協会のページもあわせてご確認ください。";
      section.appendChild(note);
    }

    const wrap = document.createElement("div");
    wrap.className = "action-links";

    if (showSchedule) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "action-btn schedule";
      btn.textContent = "スケジュールを見る";
      btn.addEventListener("click", openScheduleView);
      wrap.appendChild(btn);
    }

    if (showMatchLinks) {
      const matchBtn = document.createElement("a");
      matchBtn.className = "action-btn match-results";
      matchBtn.href = MATCH_RESULTS_URL;
      matchBtn.target = "_blank";
      matchBtn.rel = "noopener noreferrer";
      matchBtn.textContent = "試合結果一覧を見る";
      wrap.appendChild(matchBtn);

      const yfaBtn = document.createElement("a");
      yfaBtn.className = "action-btn fa-link";
      yfaBtn.href = CITY_FA_URL;
      yfaBtn.target = "_blank";
      yfaBtn.rel = "noopener noreferrer";
      yfaBtn.textContent = "市サッカー協会（4種）";
      wrap.appendChild(yfaBtn);

      const kfaBtn = document.createElement("a");
      kfaBtn.className = "action-btn fa-link";
      kfaBtn.href = PREF_FA_URL;
      kfaBtn.target = "_blank";
      kfaBtn.rel = "noopener noreferrer";
      kfaBtn.textContent = "県サッカー協会（4種）";
      wrap.appendChild(kfaBtn);
    }

    if (showWeLeagueLink) {
      const weBtn = document.createElement("a");
      weBtn.className = "action-btn fa-link";
      weBtn.href = WE_LEAGUE_STANDINGS_URL;
      weBtn.target = "_blank";
      weBtn.rel = "noopener noreferrer";
      weBtn.textContent = "WEリーグ 順位表";
      wrap.appendChild(weBtn);
    }

    if (showStaffLink) {
      const staffBtn = document.createElement("a");
      staffBtn.className = "action-btn staff-link";
      staffBtn.href = STAFF_URL;
      staffBtn.target = "_blank";
      staffBtn.rel = "noopener noreferrer";
      staffBtn.textContent = "スタッフ紹介を見る";
      wrap.appendChild(staffBtn);
    }

    if (allowTrial) {
      const trialBtn = document.createElement("button");
      trialBtn.type = "button";
      trialBtn.className = "action-btn trial";
      trialBtn.textContent = "体験やお問い合わせはこちら";
      trialBtn.addEventListener("click", function () {
        openTrialView({ source: "chat" });
      });
      wrap.appendChild(trialBtn);
    }

    if (wrap.childNodes.length > 0) {
      section.appendChild(wrap);
      return section;
    }
    return null;
  }

  function shouldShowSchedule(question, answer, mode) {
    if (mode === "crisis" || mode === "greeting" || mode === "banter" || mode === "offtopic") {
      return false;
    }
    const cleaned = ((question || "") + " " + (answer || ""))
      .replace(/グラウンド当番|グランド当番|グラウンド整備/g, "");
    return /スケジュール|活動日|練習場所|練習日|活動場所|日程|予定表|今週末|今日の予定|今日の練習|いつやって|いつ活動|いつ練習|どこで練習|どこで活動|何時から/.test(cleaned);
  }

  const MATCH_LINKS_EXCLUDE_RE = new RegExp(${JSON.stringify(MATCH_LINKS_EXCLUDE_RE.source)});
  const MATCH_LINKS_CORE_RE = new RegExp(${JSON.stringify(MATCH_LINKS_CORE_RE.source)});
  const MATCH_LINKS_STRENGTH_RE = new RegExp(${JSON.stringify(MATCH_LINKS_STRENGTH_RE.source)}, "i");

  function shouldShowMatchLinks(question, answer, mode) {
    if (mode === "crisis" || mode === "greeting" || mode === "banter" || mode === "offtopic") {
      return false;
    }
    const q = String(question || "");
    if (MATCH_LINKS_EXCLUDE_RE.test(q) && !/戦績|成績|試合結果|大会結果|県大会|中央大会|地区リーグ|地区選手権|公式戦/.test(q)) {
      return false;
    }
    const combined = q + " " + String(answer || "");
    return MATCH_LINKS_CORE_RE.test(combined) || MATCH_LINKS_STRENGTH_RE.test(combined);
  }

  const TRIAL_INTENT_RE = new RegExp(${JSON.stringify(TRIAL_INTENT_RE.source)});
  const TRIAL_CATEGORY_NAMES = ${JSON.stringify(TRIAL_CATEGORY_NAMES)};
  const PERSONAL_CONTACT_DIRECT_RE = new RegExp(${JSON.stringify(PERSONAL_CONTACT_DIRECT_RE.source)}, "i");
  const PERSONAL_CONTACT_TARGET_RE = new RegExp(${JSON.stringify(PERSONAL_CONTACT_TARGET_RE.source)});
  const PERSONAL_CONTACT_FIELD_RE = new RegExp(${JSON.stringify(PERSONAL_CONTACT_FIELD_RE.source)}, "i");
  const STAFF_LINK_COACH_RE = new RegExp(${JSON.stringify(STAFF_LINK_COACH_RE.source)});
  const STAFF_LINK_CHILD_RE = new RegExp(${JSON.stringify(STAFF_LINK_CHILD_RE.source)});
  const STAFF_LINK_INCIDENT_RE = new RegExp(${JSON.stringify(STAFF_LINK_INCIDENT_RE.source)});
  const STAFF_LINK_PERSON_NAME_RE = new RegExp(${JSON.stringify(STAFF_LINK_PERSON_NAME_RE.source)});
  const STAFF_LINK_ENROLLMENT_RE = new RegExp(${JSON.stringify(STAFF_LINK_ENROLLMENT_RE.source)});
  const STAFF_LINK_ANSWER_RE = new RegExp(${JSON.stringify(STAFF_LINK_ANSWER_RE.source)});

  function isPersonalContactRequest(question) {
    const q = String(question || "");
    if (PERSONAL_CONTACT_DIRECT_RE.test(q)) {
      return true;
    }
    return PERSONAL_CONTACT_TARGET_RE.test(q) && PERSONAL_CONTACT_FIELD_RE.test(q);
  }

  function shouldShowStaffLink(question, answer, mode) {
    if (mode === "crisis" || mode === "greeting" || mode === "banter" || mode === "offtopic") {
      return false;
    }
    const q = String(question || "");
    const a = String(answer || "");
    if (isPersonalContactRequest(q)) {
      return false;
    }
    if (STAFF_LINK_INCIDENT_RE.test(q)) {
      return false;
    }
    const hasCoachWord = STAFF_LINK_COACH_RE.test(q);
    if (STAFF_LINK_CHILD_RE.test(q) && !hasCoachWord) {
      return false;
    }
    if (STAFF_LINK_ANSWER_RE.test(a)) {
      return true;
    }
    if (hasCoachWord) {
      return true;
    }
    if (STAFF_LINK_PERSON_NAME_RE.test(q) && STAFF_LINK_ENROLLMENT_RE.test(q)) {
      return true;
    }
    return false;
  }

  function shouldShowTrial({
    question = "",
    answer = "",
    mode = "ai",
    category = "",
    groupLabel = "",
    hasContact = false,
    aiQuotaExceeded = false,
  }) {
    if (
      crisisClosed ||
      mode === "crisis" ||
      mode === "greeting" ||
      mode === "banter" ||
      mode === "offtopic"
    ) {
      return false;
    }
    if (/相談窓口|公的な相談|専門の相談機関/.test(answer || "")) {
      return false;
    }
    if (isPersonalContactRequest(question)) {
      return false;
    }
    if (aiQuotaExceeded === true) {
      return true;
    }
    if (hasContact === true || mode === "fallback") {
      return true;
    }
    if (
      TRIAL_CATEGORY_NAMES.includes(groupLabel) ||
      TRIAL_CATEGORY_NAMES.includes(category)
    ) {
      return true;
    }
    const combined = (question || "") + " " + (answer || "");
    return TRIAL_INTENT_RE.test(combined);
  }

  function shouldShowContact(answer, forceContact = false, mode = "ai") {
    if (
      crisisClosed ||
      mode === "crisis" ||
      mode === "greeting" ||
      mode === "banter" ||
      mode === "offtopic"
    ) {
      return false;
    }
    if (/相談窓口|公的な相談|専門の相談機関/.test(answer || "")) {
      return false;
    }
    if (forceContact) return true;
    return /お問い合わせ|フォーム|お申し込みください|ご相談ください/.test(answer || "");
  }

  const INITIAL_GUIDE_TEXT = ${JSON.stringify(INITIAL_GUIDE_TEXT)};
  const INITIAL_DISCLAIMER_TEXT = ${JSON.stringify(INITIAL_DISCLAIMER_TEXT)};

  function getJstHour(date) {
    const target = date && typeof date.getTime === "function" ? date : new Date();
    try {
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Tokyo",
        hour: "numeric",
        hourCycle: "h23",
      }).formatToParts(target);
      const hourPart = parts.find((p) => p.type === "hour");
      if (hourPart) {
        const h = Number(hourPart.value);
        if (Number.isFinite(h)) return ((h % 24) + 24) % 24;
      }
    } catch (e) {}
    return new Date(target.getTime() + 9 * 60 * 60 * 1000).getUTCHours();
  }

  function getGreetingByJstHour(hour) {
    const h = ((Number(hour) % 24) + 24) % 24;
    if (h >= 5 && h <= 10) {
      return "おはようございます！ Sample FCのAI質問チャットです。";
    }
    if (h >= 11 && h <= 17) {
      return "こんにちは！ Sample FCのAI質問チャットです。";
    }
    if (h >= 18 && h <= 23) {
      return "こんばんは！ Sample FCのAI質問チャットです。";
    }
    return "こんばんは。こんな夜更けまでお疲れさまです。Sample FCのAI質問チャットです。";
  }

  function restoreSavedMessages() {
    if (chatState.crisisClosed) {
      lockContactInSession();
    }
    if (!chatState.messages || chatState.messages.length === 0) return;

    chatState.messages.forEach((entry) => {
      if (!entry || typeof entry.text !== "string") return;
      if (entry.role === "user") {
        addMessage(entry.text, "user", null, false);
        return;
      }
      const mode = entry.mode || "ai";
      const isQuotaExceeded = entry.aiQuotaExceeded === true;
      // 旧フォーマット（actionType: "contact" / "trial" / "none" や showContactOnly）も後方互換で復元
      const showTrial =
        entry.actionType === "trial" || entry.actionType === "contact"
          ? true
          : entry.actionType === "none"
            ? false
            : entry.showContactOnly === true || entry.showTrial === true
              ? true
              : shouldShowTrial({
                  question: entry.question || "",
                  answer: entry.text,
                  mode,
                  category: entry.category || "",
                  groupLabel: entry.groupLabel || "",
                  hasContact: entry.hasContact === true,
                  aiQuotaExceeded: isQuotaExceeded,
                });
      const actions = isQuotaExceeded
        ? createActionButtons({
            showSchedule: true,
            showTrial: true,
          })
        : createActionButtons({
            showSchedule: shouldShowSchedule(entry.question || "", entry.text, mode),
            showMatchLinks: shouldShowMatchLinks(entry.question || "", entry.text, mode),
            showWeLeagueLink: entry.showWeLeagueLink === true,
            showStaffLink:
              entry.showStaffLink === true || shouldShowStaffLink(entry.question || "", entry.text, mode),
            showTrial,
          });
      addMessage(entry.text, "bot", actions, false);
    });
    scrollBottom();
  }

  // 初回利用案内モーダルの確認状態を読み書き（localStorage利用不可・破損時も安全にフォールバック）
  function readAiNoticeAckRaw() {
    try {
      if (typeof localStorage === "undefined") return null;
      return localStorage.getItem(AI_NOTICE_STORAGE_KEY);
    } catch (_) {
      return null;
    }
  }

  function writeAiNoticeAck(nowMs) {
    try {
      if (typeof localStorage === "undefined") return false;
      const ts = typeof nowMs === "number" ? nowMs : Date.now();
      localStorage.setItem(
        AI_NOTICE_STORAGE_KEY,
        JSON.stringify({ version: AI_NOTICE_VERSION, acknowledgedAt: ts })
      );
      return true;
    } catch (_) {
      return false;
    }
  }

  function shouldSkipAiNoticeClient(savedRaw, nowMs) {
    if (!savedRaw || typeof savedRaw !== "string") return false;
    try {
      const parsed = JSON.parse(savedRaw);
      if (!parsed || typeof parsed !== "object") return false;
      if (parsed.version !== AI_NOTICE_VERSION) return false;
      const ackAt = Number(parsed.acknowledgedAt);
      if (!Number.isFinite(ackAt) || ackAt <= 0) return false;
      const now = typeof nowMs === "number" && Number.isFinite(nowMs) ? nowMs : Date.now();
      const elapsed = now - ackAt;
      return elapsed >= 0 && elapsed < AI_NOTICE_TTL_MS;
    } catch (_) {
      return false;
    }
  }

  function syncAiNoticeModalVisibility() {
    if (!aiNoticeModalEl) return;
    if (shouldSkipAiNoticeClient(readAiNoticeAckRaw(), Date.now())) {
      aiNoticeModalEl.classList.add("is-hidden");
    } else {
      aiNoticeModalEl.classList.remove("is-hidden");
    }
  }

  function initAiNoticeModal(skipShow) {
    if (!aiNoticeModalEl) return;
    if (skipShow) {
      aiNoticeModalEl.classList.add("is-hidden");
    } else {
      syncAiNoticeModalVisibility();
    }
    if (aiNoticeStartBtn) {
      aiNoticeStartBtn.addEventListener("click", function () {
        writeAiNoticeAck(Date.now());
        aiNoticeModalEl.classList.add("is-hidden");
      });
    }
  }

  // 常設リンクの開閉状態を読み書き
  function readFooterLinksOpen() {
    try {
      if (typeof localStorage === "undefined") return false;
      return localStorage.getItem(FOOTER_LINKS_STORAGE_KEY) === "1";
    } catch (_) {
      return false;
    }
  }

  function writeFooterLinksOpen(isOpen) {
    try {
      if (typeof localStorage === "undefined") return false;
      localStorage.setItem(FOOTER_LINKS_STORAGE_KEY, isOpen ? "1" : "0");
      return true;
    } catch (_) {
      return false;
    }
  }

  function applyFooterLinksState(isOpen) {
    if (!footerLinksToggleEl || !footerLinksPanelEl) return;
    if (isOpen) {
      footerLinksPanelEl.classList.remove("is-hidden");
      footerLinksToggleEl.setAttribute("aria-expanded", "true");
      footerLinksToggleEl.textContent = "安心の仕組み・プライバシー ▾";
    } else {
      footerLinksPanelEl.classList.add("is-hidden");
      footerLinksToggleEl.setAttribute("aria-expanded", "false");
      footerLinksToggleEl.textContent = "安心の仕組み・プライバシー ▸";
    }
  }

  function initFooterLinks() {
    if (!footerLinksToggleEl || !footerLinksPanelEl) return;
    let isOpen = readFooterLinksOpen();
    applyFooterLinksState(isOpen);
    footerLinksToggleEl.addEventListener("click", function () {
      isOpen = !isOpen;
      applyFooterLinksState(isOpen);
      writeFooterLinksOpen(isOpen);
    });
  }

  async function init() {
    initAiNoticeModal(initialMode === "trial");
    initFooterLinks();
    renderInitialGreeting();
    restoreSavedMessages();
    savePersistedState();
    if (initialMode === "trial") {
      openTrialView({ source: "external" });
    }

    try {
      const res = await fetch(API_BASE + "/api/faqs");
      const data = await res.json();
      allFaqs = data.faqs || [];

      const usedCategories = new Set();

      PRIMARY_GROUPS.forEach((group) => {
        const items = allFaqs.filter((f) => group.match.includes(f.category));
        if (items.length === 0) return;
        group.match.forEach((c) => usedCategories.add(c));

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "cat-btn";
        btn.textContent = group.label;
        btn.onclick = () => showFaqList(group.label, items);
        mainCatEl.appendChild(btn);
      });

      const extraButtons = [];

      SECONDARY_GROUPS.forEach((group) => {
        const items = allFaqs.filter((f) => group.match.includes(f.category));
        if (items.length === 0) return;
        group.match.forEach((c) => usedCategories.add(c));
        extraButtons.push({ label: group.label, items, isSub: false });
      });

      const otherCats = Array.from(
        new Set(allFaqs.map((f) => f.category).filter((c) => !usedCategories.has(c)))
      );
      otherCats.forEach((cat) => {
        const items = allFaqs.filter((f) => f.category === cat);
        if (items.length > 0) {
          extraButtons.push({ label: cat, items, isSub: true });
        }
      });

      if (extraButtons.length > 0) {
        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.className = "cat-btn toggle";
        toggleBtn.textContent = "その他 ▾";
        toggleBtn.onclick = () => {
          const isOpen = extraCatEl.classList.toggle("open");
          toggleBtn.textContent = isOpen ? "閉じる ▴" : "その他 ▾";
        };
        mainCatEl.appendChild(toggleBtn);

        extraButtons.forEach((entry) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = entry.isSub ? "cat-btn sub" : "cat-btn";
          btn.textContent = entry.label;
          btn.onclick = () => {
            extraCatEl.classList.remove("open");
            toggleBtn.textContent = "その他 ▾";
            showFaqList(entry.label, entry.items);
          };
          extraCatEl.appendChild(btn);
        });
      }
    } catch (e) {
      addMessage(
        "FAQ一覧の読み込みに失敗しました。直接お問い合わせフォームをご利用ください。",
        "bot",
        createActionButtons({ showTrial: true })
      );
    }
  }

  function showFaqList(title, items) {
    // 上部カテゴリボタンのタップで文脈をリセットし枝番をインクリメント
    resetTopicContext();
    addMessage("「" + title + "」のよくある質問", "user", null, false);
    const list = document.createElement("div");
    list.className = "faq-list";
    items.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "faq-item-btn";
      btn.textContent = "Q. " + item.q;
      btn.onclick = () => {
        addMessage(item.q, "user", null, false);
        pushSavedMessage({ role: "user", text: item.q });
        const hasContact = shouldShowContact(item.a, false, "faq");
        const showTrial = shouldShowTrial({
          question: item.q,
          answer: item.a,
          mode: "faq",
          category: item.category || "",
          groupLabel: title,
          hasContact,
        });
        const showStaffLink = shouldShowStaffLink(item.q, item.a, "faq");
        const actions = createActionButtons({
          showSchedule: shouldShowSchedule(item.q, item.a, "faq"),
          showMatchLinks: shouldShowMatchLinks(item.q, item.a, "faq"),
          showStaffLink,
          showTrial,
        });
        addMessage(item.a, "bot", actions, true);
        pushSavedMessage({
          role: "bot",
          text: item.a,
          mode: "faq",
          question: item.q,
          category: item.category || "",
          groupLabel: title,
          hasContact: hasContact || showTrial,
          showStaffLink,
        });
        updateContextAfterTurn({
          userText: item.q,
          botText: item.a,
          mode: "faq",
          topCategory: item.category || "",
          topFaq: item.q,
          topicSwitched: false,
        });
        reportFaqTap(item, hasContact || showTrial);
      };
      list.appendChild(btn);
    });
    addMessage("気になる質問をタップしてください：", "bot", list, true);
  }

  formEl.addEventListener("submit", async (e) => {
    e.preventDefault();
    const q = inputEl.value.trim();
    if (!q || isSending) return;

    disarmResetButton();

    // 前回のメッセージ送信から2時間以上経過していたら文脈をリセットし枝番アップ
    const now = Date.now();
    if (chatState.lastContextAt > 0 && now - chatState.lastContextAt >= CONTEXT_TTL_MS) {
      resetTopicContext(now);
    }

    const reqSessionId = getCurrentSessionId();
    const reqHistory = chatState.contextHistory.slice(-MAX_CONTEXT_MESSAGES);
    const reqLastContext =
      chatState.lastCategory || chatState.lastFaqQ
        ? { category: chatState.lastCategory, faqQ: chatState.lastFaqQ }
        : null;

    isSending = true;
    sendBtn.disabled = true;
    inputEl.value = "";
    addMessage(q, "user", null, false);
    pushSavedMessage({ role: "user", text: q });
    const loadingMsg = addMessage("回答を作成しています...", "bot", null, true);

    try {
      const res = await fetch(API_BASE + "/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          question: q,
          sessionId: reqSessionId,
          history: reqHistory,
          lastContext: reqLastContext,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        const errText = data.error || "エラーが発生しました。";
        replaceMessage(
          loadingMsg,
          errText,
          "bot",
          createActionButtons({ showTrial: true }),
          true
        );
        pushSavedMessage({
          role: "bot",
          text: errText,
          mode: "error",
          question: q,
          showTrial: true,
        });
      } else {
        if (data.closeContact || data.mode === "crisis") {
          lockContactInSession();
        }

        const extra = document.createElement("div");
        const isQuotaExceeded = data.aiQuotaExceeded === true;
        const isFallback = data.mode === "fallback" || isQuotaExceeded;
        if (isFallback && data.related && data.related.length > 0) {
          const list = document.createElement("div");
          list.className = "faq-list";
          data.related.forEach((item) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "faq-item-btn";
            btn.textContent = "Q. " + item.q;
            btn.onclick = () => {
              const hasContact = shouldShowContact(item.a, false, "faq");
              const showTrial = shouldShowTrial({
                question: item.q,
                answer: item.a,
                mode: "faq",
                category: item.category || "",
                hasContact,
              });
              const showStaffLink = shouldShowStaffLink(item.q, item.a, "faq");
              const actions = createActionButtons({
                showSchedule: shouldShowSchedule(item.q, item.a, "faq"),
                showMatchLinks: shouldShowMatchLinks(item.q, item.a, "faq"),
                showStaffLink,
                showTrial,
              });
              addMessage(item.a, "bot", actions, true);
              pushSavedMessage({
                role: "bot",
                text: item.a,
                mode: "faq",
                question: item.q,
                category: item.category || "",
                hasContact: hasContact || showTrial,
                showStaffLink,
              });
              reportFaqTap(item, hasContact || showTrial);
            };
            list.appendChild(btn);
          });
          extra.appendChild(list);
        }

        const hasContactFlag =
          data.hasContact === true ||
          shouldShowContact(data.answer, isFallback, data.mode);
        const showTrial = shouldShowTrial({
          question: q,
          answer: data.answer,
          mode: data.mode,
          category: data.topCategory || "",
          hasContact: hasContactFlag,
          aiQuotaExceeded: isQuotaExceeded,
        });
        const showWeLeagueLink = data.showWeLeagueLink === true;
        const showStaffLink = shouldShowStaffLink(q, data.answer, data.mode);
        const actions = isQuotaExceeded
          ? createActionButtons({
              showSchedule: true,
              showTrial: true,
            })
          : createActionButtons({
              showSchedule: shouldShowSchedule(q, data.answer, data.mode),
              showMatchLinks: shouldShowMatchLinks(q, data.answer, data.mode),
              showWeLeagueLink,
              showStaffLink,
              showTrial,
            });
        if (actions) extra.appendChild(actions);

        const displayAnswer = isQuotaExceeded
          ? data.answer ||
            "本日のAI自由質問の上限に達しました。下のカテゴリFAQ、スケジュール確認、体験・見学のお申し込みは引き続きご利用いただけます。"
          : data.answer;

        replaceMessage(
          loadingMsg,
          displayAnswer,
          "bot",
          extra.childNodes.length > 0 ? extra : null,
          true
        );

        pushSavedMessage({
          role: "bot",
          text: displayAnswer,
          mode: data.mode || "ai",
          question: q,
          category: data.topCategory || "",
          hasContact: hasContactFlag,
          aiQuotaExceeded: isQuotaExceeded,
          showWeLeagueLink,
          showStaffLink,
        });

        updateContextAfterTurn({
          userText: q,
          botText: displayAnswer,
          mode: data.mode || "ai",
          topCategory: data.topCategory || "",
          topFaq: data.topFaq || "",
          topicSwitched: data.topicSwitched === true,
          serverSessionId: data.sessionId || "",
        });
      }
    } catch (err) {
      const errText = "通信エラーが発生しました。お手数ですがお問い合わせフォームよりご連絡ください。";
      replaceMessage(
        loadingMsg,
        errText,
        "bot",
        createActionButtons({ showTrial: true }),
        true
      );
      pushSavedMessage({
        role: "bot",
        text: errText,
        mode: "error",
        question: q,
        showTrial: true,
      });
    } finally {
      setTimeout(() => {
        isSending = false;
        sendBtn.disabled = false;
      }, 1500);
    }
  });

  function openChatMode() {
    if (trialViewEl && !trialViewEl.classList.contains("is-hidden")) {
      closeTrialView({ skipExternalModalClose: true });
    } else {
      trialEntrySource = "chat";
      setExternalInquiryHeaderMode(false);
      if (chatViewEl) {
        chatViewEl.classList.remove("is-hidden");
      }
    }
    syncAiNoticeModalVisibility();
  }

  function openTrialDirectMode() {
    openTrialView({ source: "external" });
  }

  init();

  return {
    openChat: openChatMode,
    openTrialDirect: openTrialDirectMode,
  };
  }`;
}

export function renderHtml() {
  return `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Sample FC AI質問チャット</title>
<style>${STYLES}</style>
</head>
<body>
${renderChatBodyHtml()}

<script>
${renderChatClientScript()}
  mountSampleFcChat(document, "");
<\/script>
</body>
</html>`;
}
