import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

function makeDataModuleUrl(source) {
  return `data:text/javascript;base64,${Buffer.from(source, "utf8").toString("base64")}`;
}

const configUrl = makeDataModuleUrl(fs.readFileSync(path.resolve(rootDir, "config.js"), "utf8"));
const stylesUrl = makeDataModuleUrl(fs.readFileSync(path.resolve(rootDir, "ui/styles.js"), "utf8"));
const scheduleClientUrl = makeDataModuleUrl(
  fs.readFileSync(path.resolve(rootDir, "ui/scheduleClient.js"), "utf8")
);
const trialWizardUrl = makeDataModuleUrl(
  fs.readFileSync(path.resolve(rootDir, "ui/trialWizard.js"), "utf8")
);
const chatPageSrc = fs
  .readFileSync(path.resolve(rootDir, "ui/chatPage.js"), "utf8")
  .replaceAll('"../config.js"', JSON.stringify(configUrl))
  .replaceAll('"./styles.js"', JSON.stringify(stylesUrl))
  .replaceAll('"./scheduleClient.js"', JSON.stringify(scheduleClientUrl))
  .replaceAll('"./trialWizard.js"', JSON.stringify(trialWizardUrl));
const chatPageUrl = makeDataModuleUrl(chatPageSrc);
const widgetSrc = fs
  .readFileSync(path.resolve(rootDir, "ui/widget.js"), "utf8")
  .replaceAll('"./styles.js"', JSON.stringify(stylesUrl))
  .replaceAll('"./chatPage.js"', JSON.stringify(chatPageUrl));
const widgetUrl = makeDataModuleUrl(widgetSrc);

const chatPageMod = await import(chatPageUrl);
const widgetMod = await import(widgetUrl);

// widget.js を Shadow DOM ごと実行できる軽量モックブラウザ環境
function createWidgetRuntime({
  storageMap = new Map(),
  pendingBeforeLoad = false,
  deferBodyReady = false,
  nowRef = { value: 1700000000000 },
} = {}) {
  class MockClassList {
    constructor(initial = []) {
      this._set = new Set(initial);
    }
    add(...cls) {
      cls.forEach((c) => this._set.add(c));
    }
    remove(...cls) {
      cls.forEach((c) => this._set.delete(c));
    }
    contains(c) {
      return this._set.has(c);
    }
    toggle(c) {
      if (this._set.has(c)) {
        this._set.delete(c);
        return false;
      }
      this._set.add(c);
      return true;
    }
  }

  class MockElement {
    constructor(tag, id = "", classes = []) {
      this.tagName = tag.toUpperCase();
      this.id = id;
      this.className = classes.join(" ");
      this.classList = new MockClassList(classes);
      this.childNodes = [];
      this.children = [];
      this.listeners = {};
      this.attributes = {};
      this._textContent = "";
      this._innerHTML = "";
      this.value = "";
      this.checked = false;
      this.disabled = false;
      this.scrollTop = 0;
      this.scrollHeight = 100;
      this.style = { overflow: "" };
      this.onclick = null;
      this.parentNode = null;
      this.shadowRoot = null;
    }
    get firstChild() {
      return this.childNodes[0] || null;
    }
    get textContent() {
      return this._textContent;
    }
    set textContent(v) {
      this._textContent = String(v ?? "");
      this.childNodes = [];
      this.children = [];
    }
    set innerHTML(v) {
      this._innerHTML = String(v ?? "");
      if (v === "") {
        this.childNodes = [];
        this.children = [];
        this._textContent = "";
      }
    }
    get innerHTML() {
      return this._innerHTML;
    }
    appendChild(child) {
      if (child.parentNode && Array.isArray(child.parentNode.childNodes)) {
        const idx = child.parentNode.childNodes.indexOf(child);
        if (idx !== -1) child.parentNode.childNodes.splice(idx, 1);
      }
      child.parentNode = this;
      this.childNodes.push(child);
      this.children.push(child);
      return child;
    }
    setAttribute(k, v) {
      this.attributes[k] = String(v);
    }
    getAttribute(k) {
      return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null;
    }
    addEventListener(type, fn) {
      if (!this.listeners[type]) this.listeners[type] = [];
      this.listeners[type].push(fn);
    }
    querySelectorAll() {
      return [];
    }
    querySelector() {
      return null;
    }
    closest(selector) {
      if (selector === "[data-samplefc-open-inquiry]" && this.getAttribute("data-samplefc-open-inquiry") !== null) {
        return this;
      }
      return null;
    }
    contains(target) {
      return target === this;
    }
    dispatch(type, event = {}) {
      const ev = {
        preventDefault() {},
        stopPropagation() {},
        target: this,
        ...event,
      };
      if (type === "click" && typeof this.onclick === "function") {
        this.onclick(ev);
      }
      for (const fn of this.listeners[type] || []) {
        fn(ev);
      }
    }
  }

  class TrialBodyElement extends MockElement {
    constructor() {
      super("div", "trialWizardBody");
      this._subElements = new Map();
      this._attrGroups = new Map();
    }
    set innerHTML(html) {
      this._innerHTML = String(html ?? "");
      this._subElements.clear();
      this._attrGroups.clear();

      const idRe = /<(input|textarea|button|span)\b([^>]*)\bid="([^"]+)"([^>]*)>/g;
      let m;
      while ((m = idRe.exec(this._innerHTML)) !== null) {
        const tag = m[1];
        const attrs = m[2] + " " + m[4];
        const id = m[3];
        const el = new MockElement(tag, id);
        const valM = attrs.match(/\bvalue="([^"]*)"/);
        if (valM) el.value = valM[1];
        if (/\bchecked\b/.test(attrs)) el.checked = true;
        this._subElements.set("#" + id, el);
      }

      for (const attr of ["data-inquiry-type", "data-grade", "data-referral"]) {
        const re = new RegExp(`<button\\b[^>]*\\b${attr}="([^"]+)"[^>]*>`, "g");
        const list = [];
        let bm;
        while ((bm = re.exec(this._innerHTML)) !== null) {
          const btn = new MockElement("button");
          btn.setAttribute(attr, bm[1]);
          list.push(btn);
        }
        this._attrGroups.set(`[${attr}]`, list);
      }
    }
    get innerHTML() {
      return this._innerHTML;
    }
    querySelector(sel) {
      return this._subElements.get(sel) || null;
    }
    querySelectorAll(sel) {
      return this._attrGroups.get(sel) || [];
    }
  }

  // Shadow DOM 内の要素群
  const shadowIds = [
    "samplefc-chat-fab",
    "samplefc-chat-modal",
    "samplefc-chat-close",
    "headerTitle",
    "headerResetBtn",
    "headerContactLink",
    "chatView",
    "scheduleView",
    "backToChatBtn",
    "scheduleScroll",
    "samplefc-schedule-app",
    "chat",
    "mainCategories",
    "extraCategories",
    "askForm",
    "qInput",
    "sendBtn",
    "trialView",
    "trialBackToChatBtn",
    "trialStepBadge",
    "trialProgressFill",
    "trialScroll",
    "aiNoticeModal",
    "aiNoticeStartBtn",
    "footerLinksToggle",
    "footerLinksPanel",
  ];
  const shadowElements = new Map(shadowIds.map((id) => [id, new MockElement("div", id)]));
  const trialBody = new TrialBodyElement();
  shadowElements.set("trialWizardBody", trialBody);
  shadowElements.get("headerTitle").textContent = "Sample FC AI質問チャット";
  shadowElements.get("scheduleView").classList.add("is-hidden");
  shadowElements.get("trialView").classList.add("is-hidden");
  shadowElements.get("aiNoticeModal").classList.add("is-hidden");
  shadowElements.get("footerLinksPanel").classList.add("is-hidden");
  shadowElements.get("footerLinksToggle").setAttribute("aria-expanded", "false");

  const shadowListeners = {};
  const shadowRoot = {
    appendChild() {},
    getElementById: (id) => shadowElements.get(id) || null,
    querySelector: (sel) => (sel === "header h1" ? shadowElements.get("headerTitle") : null),
    querySelectorAll: () => [],
    addEventListener(type, fn) {
      if (!shadowListeners[type]) shadowListeners[type] = [];
      shadowListeners[type].push(fn);
    },
  };

  const docListeners = {};
  const winListeners = {};
  const bodyEl = new MockElement("body", "");
  const docElement = new MockElement("html", "");
  let hostEl = null;

  const mockDocument = {
    documentElement: docElement,
    body: deferBodyReady ? null : bodyEl,
    createElement(tag) {
      const el = new MockElement(tag);
      el.attachShadow = () => {
        el.shadowRoot = shadowRoot;
        return shadowRoot;
      };
      return el;
    },
    getElementById(id) {
      if (id === "samplefc-chat-host") return hostEl;
      return null;
    },
    addEventListener(type, fn) {
      if (!docListeners[type]) docListeners[type] = [];
      docListeners[type].push(fn);
    },
  };

  const origAppend = bodyEl.appendChild.bind(bodyEl);
  bodyEl.appendChild = (child) => {
    if (child.id === "samplefc-chat-host") hostEl = child;
    return origAppend(child);
  };

  const mockLocalStorage = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k),
  };

  class MockDate extends Date {
    constructor(...args) {
      if (args.length === 0) super(nowRef.value);
      else super(...args);
    }
    static now() {
      return nowRef.value;
    }
  }

  const sandbox = {
    document: mockDocument,
    location: { hostname: "example.com", search: "" },
    localStorage: mockLocalStorage,
    Date: MockDate,
    Intl,
    Math,
    JSON,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    Set,
    Map,
    Error,
    Uint8Array,
    crypto: globalThis.crypto,
    fetch: async (url) => {
      if (String(url).endsWith("/api/faqs")) {
        return { ok: true, json: async () => ({ faqs: [] }) };
      }
      if (String(url).endsWith("/api/trial")) {
        return { ok: true, json: async () => ({ ok: true }) };
      }
      return { ok: true, json: async () => ({ ok: true }) };
    },
    requestAnimationFrame: (cb) => cb(),
    setTimeout: () => 1,
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    addEventListener(type, fn) {
      if (!winListeners[type]) winListeners[type] = [];
      winListeners[type].push(fn);
    },
    dispatchEvent(ev) {
      for (const fn of winListeners[ev.type] || []) {
        fn(ev);
      }
      return true;
    },
    console,
  };
  sandbox.window = sandbox;
  if (pendingBeforeLoad) {
    sandbox.__samplefcPendingOpenInquiry = true;
  }

  const script = widgetMod.renderWidgetScript("https://example.workers.dev");
  vm.runInNewContext(script, sandbox);

  function dispatchDocumentEvent(type, ev = {}) {
    for (const fn of docListeners[type] || []) {
      fn({ preventDefault() {}, stopPropagation() {}, ...ev });
    }
  }

  function makeBodyReady() {
    mockDocument.body = bodyEl;
    dispatchDocumentEvent("DOMContentLoaded");
  }

  return {
    sandbox,
    shadowElements,
    trialBody,
    bodyEl,
    MockElement,
    dispatchDocumentEvent,
    makeBodyReady,
    storageMap,
    nowRef,
  };
}

test("HTML出力・文言検証: 戻りボタン文言が「前の画面に戻る」へ変更されiframeを含まないこと", () => {
  const html = chatPageMod.renderHtml();
  assert.match(html, /id="trialBackToChatBtn"[^>]*>← 前の画面に戻る<\/button>/);
  assert.doesNotMatch(html, /id="trialBackToChatBtn"[^>]*>← チャットに戻る<\/button>/);
  assert.match(html, /id="headerTitle">Sample FC AI質問チャット<\/h1>/);
  assert.doesNotMatch(html, /<iframe\b/i, "iframeを使用しないこと");

  const widgetJs = widgetMod.renderWidgetScript("https://example.workers.dev");
  assert.match(widgetJs, /samplefcOpenInquiryForm/);
  assert.match(widgetJs, /samplefc:open-inquiry/);
  assert.match(widgetJs, /data-samplefc-open-inquiry/);
  assert.match(widgetJs, /← 前の画面に戻る/);
  assert.match(widgetJs, />前の画面に戻る<\/button>/);
  assert.doesNotMatch(widgetJs, /<iframe\b/i, "widget.js内にもiframeを含まないこと");
});

test("外部ボタン直接起動: 初回AI利用案内をスキップしてステップ1/5を表示し、ヘッダーを最小調整すること", () => {
  const rt = createWidgetRuntime();
  const { sandbox, shadowElements, trialBody, bodyEl, storageMap } = rt;

  // グローバル関数から直接起動
  sandbox.samplefcOpenInquiryForm();

  // モーダルが開き、FABは非表示、bodyスクロールロック
  assert.equal(shadowElements.get("samplefc-chat-modal").classList.contains("is-open"), true);
  assert.equal(shadowElements.get("samplefc-chat-fab").classList.contains("is-modal-open"), true);
  assert.equal(bodyEl.style.overflow, "hidden");
  assert.equal(
    shadowElements.get("samplefc-chat-modal").getAttribute("aria-label"),
    "Sample FC お問い合わせフォーム"
  );

  // 初回AI利用案内モーダルはスキップされ、localStorageにも同意記録を誤保存しない
  assert.equal(shadowElements.get("aiNoticeModal").classList.contains("is-hidden"), true);
  assert.equal(storageMap.has(chatPageMod.AI_NOTICE_STORAGE_KEY), false);

  // ステップ1/5が直接表示される
  assert.equal(shadowElements.get("trialView").classList.contains("is-hidden"), false);
  assert.equal(shadowElements.get("chatView").classList.contains("is-hidden"), true);
  assert.match(trialBody.innerHTML, /ステップ 1 \/ 5：ご用件/);

  // 外部起動中のヘッダー最小調整（タイトル変更＋リセット・お問い合わせ非表示）
  assert.equal(shadowElements.get("headerTitle").textContent, "Sample FC お問い合わせ");
  assert.equal(shadowElements.get("headerResetBtn").classList.contains("is-hidden"), true);
  assert.equal(shadowElements.get("headerContactLink").classList.contains("is-hidden"), true);

  // 「← 前の画面に戻る」押下でモーダルが閉じ、元のページへ戻る
  shadowElements.get("trialBackToChatBtn").dispatch("click");
  assert.equal(shadowElements.get("samplefc-chat-modal").classList.contains("is-open"), false);
  assert.equal(shadowElements.get("samplefc-chat-fab").classList.contains("is-modal-open"), false);
  assert.equal(bodyEl.style.overflow, "");
  assert.equal(shadowElements.get("headerTitle").textContent, "Sample FC AI質問チャット");
  assert.equal(shadowElements.get("headerResetBtn").classList.contains("is-hidden"), false);
  assert.equal(shadowElements.get("headerContactLink").classList.contains("is-hidden"), false);
});

test("起動元別分岐: チャット経由の「← 前の画面に戻る」はチャット画面へ戻り、外部経由はモーダルを閉じる", () => {
  const rt = createWidgetRuntime();
  const { shadowElements, trialBody } = rt;

  // 1) 右下「質問チャット」ボタンから通常起動
  shadowElements.get("samplefc-chat-fab").dispatch("click");
  assert.equal(shadowElements.get("samplefc-chat-modal").classList.contains("is-open"), true);
  assert.equal(shadowElements.get("chatView").classList.contains("is-hidden"), false);
  assert.equal(shadowElements.get("trialView").classList.contains("is-hidden"), true);
  assert.equal(
    shadowElements.get("aiNoticeModal").classList.contains("is-hidden"),
    false,
    "通常の質問チャット起動では初回AI利用案内が表示される"
  );
  assert.equal(shadowElements.get("headerTitle").textContent, "Sample FC AI質問チャット");
  assert.equal(shadowElements.get("headerResetBtn").classList.contains("is-hidden"), false);
  assert.equal(shadowElements.get("headerContactLink").classList.contains("is-hidden"), false);

  // AI利用案内を確認して閉じる
  shadowElements.get("aiNoticeStartBtn").dispatch("click");
  assert.equal(shadowElements.get("aiNoticeModal").classList.contains("is-hidden"), true);

  // 2) チャット内ヘッダー「お問い合わせ」からフォームを開く
  shadowElements.get("headerContactLink").dispatch("click");
  assert.equal(shadowElements.get("trialView").classList.contains("is-hidden"), false);
  assert.equal(shadowElements.get("chatView").classList.contains("is-hidden"), true);
  assert.match(trialBody.innerHTML, /ステップ 1 \/ 5：ご用件/);
  // チャット経由なのでヘッダーは従来どおり維持
  assert.equal(shadowElements.get("headerTitle").textContent, "Sample FC AI質問チャット");
  assert.equal(shadowElements.get("headerResetBtn").classList.contains("is-hidden"), false);
  assert.equal(shadowElements.get("headerContactLink").classList.contains("is-hidden"), false);

  // 3) 「← 前の画面に戻る」押下でモーダルは閉じずチャット画面へ戻る
  shadowElements.get("trialBackToChatBtn").dispatch("click");
  assert.equal(shadowElements.get("samplefc-chat-modal").classList.contains("is-open"), true);
  assert.equal(shadowElements.get("trialView").classList.contains("is-hidden"), true);
  assert.equal(shadowElements.get("chatView").classList.contains("is-hidden"), false);
});

test("完了画面（ステップ7）の「前の画面に戻る」ボタンも起動元に応じて分岐すること", async () => {
  const rt = createWidgetRuntime();
  const { sandbox, shadowElements, trialBody, nowRef } = rt;

  // 外部ボタン（カスタムイベント）から起動
  sandbox.dispatchEvent({ type: "samplefc:open-inquiry" });
  assert.equal(shadowElements.get("samplefc-chat-modal").classList.contains("is-open"), true);

  // Step 1 → 6 まで入力して送信
  const chk = trialBody.querySelector("#trialNonSalesChk");
  chk.checked = true;
  chk.dispatch("change");
  trialBody
    .querySelectorAll("[data-inquiry-type]")
    .find((b) => b.getAttribute("data-inquiry-type") === "体験入部")
    .dispatch("click");

  trialBody.querySelector("#trialChildName").value = "みなみ 太郎";
  trialBody.querySelector("#trialSchool").value = "南小学校";
  trialBody
    .querySelectorAll("[data-grade]")
    .find((b) => b.getAttribute("data-grade") === "3年生")
    .dispatch("click");
  trialBody.querySelector("#trialStep2Next").dispatch("click");

  trialBody.querySelector("#trialEmail").value = "parent@example.com";
  trialBody.querySelector("#trialStep3Next").dispatch("click");
  trialBody.querySelector("#trialStep4Next").dispatch("click");

  trialBody
    .querySelectorAll("[data-referral]")
    .find((b) => b.getAttribute("data-referral") === "GoogleやYahoo!などの検索サイトから")
    .dispatch("click");
  trialBody.querySelector("#trialStep5Next").dispatch("click");

  nowRef.value += 5000;
  trialBody.querySelector("#trialSubmitBtn").dispatch("click");
  await new Promise((r) => setImmediate(r));

  // 完了画面のボタン文言が「前の画面に戻る」であり、押下でモーダルが閉じること
  assert.match(trialBody.innerHTML, /お申し込みを受け付けました/);
  assert.match(trialBody.innerHTML, /id="trialDoneBackBtn"[^>]*>前の画面に戻る<\/button>/);
  trialBody.querySelector("#trialDoneBackBtn").dispatch("click");
  assert.equal(shadowElements.get("samplefc-chat-modal").classList.contains("is-open"), false);
  assert.equal(shadowElements.get("headerTitle").textContent, "Sample FC AI質問チャット");
});

test("外部起動中に「× 閉じる」・背景クリック・Escで閉じた後、右下「質問チャット」でヘッダー・チャット画面・初回AI案内が正しく復帰すること", () => {
  const closeTriggers = [
    {
      name: "右上「× 閉じる」ボタン",
      close: (rt) => rt.shadowElements.get("samplefc-chat-close").dispatch("click"),
    },
    {
      name: "背景クリック",
      close: (rt) => {
        const modal = rt.shadowElements.get("samplefc-chat-modal");
        modal.dispatch("click", { target: modal });
      },
    },
    {
      name: "Escapeキー",
      close: (rt) => rt.dispatchDocumentEvent("keydown", { key: "Escape" }),
    },
  ];

  for (const scenario of closeTriggers) {
    const rt = createWidgetRuntime();
    const { shadowElements, MockElement, dispatchDocumentEvent } = rt;

    // 1) data-samplefc-open-inquiry ボタン経由で外部起動（初回・未同意）
    const extBtn = new MockElement("button");
    extBtn.setAttribute("data-samplefc-open-inquiry", "1");
    dispatchDocumentEvent("click", { target: extBtn });

    assert.equal(shadowElements.get("samplefc-chat-modal").classList.contains("is-open"), true, scenario.name);
    assert.equal(shadowElements.get("trialView").classList.contains("is-hidden"), false, scenario.name);
    assert.equal(shadowElements.get("aiNoticeModal").classList.contains("is-hidden"), true, scenario.name);
    assert.equal(shadowElements.get("headerTitle").textContent, "Sample FC お問い合わせ", scenario.name);
    assert.equal(shadowElements.get("headerResetBtn").classList.contains("is-hidden"), true, scenario.name);
    assert.equal(shadowElements.get("headerContactLink").classList.contains("is-hidden"), true, scenario.name);

    // 2) 「← 前の画面に戻る」ではなく、× 閉じる / 背景クリック / Esc で閉じる
    scenario.close(rt);
    assert.equal(shadowElements.get("samplefc-chat-modal").classList.contains("is-open"), false, scenario.name);

    // 3) 同じページで右下「質問チャット」ボタンを押す
    shadowElements.get("samplefc-chat-fab").dispatch("click");

    // チャット画面・ヘッダー表示・初回AI利用案内がすべて正しく復帰する
    assert.equal(shadowElements.get("samplefc-chat-modal").classList.contains("is-open"), true, scenario.name);
    assert.equal(shadowElements.get("chatView").classList.contains("is-hidden"), false, scenario.name);
    assert.equal(shadowElements.get("trialView").classList.contains("is-hidden"), true, scenario.name);
    assert.equal(
      shadowElements.get("aiNoticeModal").classList.contains("is-hidden"),
      false,
      `${scenario.name}: 未同意なら初回AI利用案内が表示される`
    );
    assert.equal(shadowElements.get("headerTitle").textContent, "Sample FC AI質問チャット", scenario.name);
    assert.equal(shadowElements.get("headerResetBtn").classList.contains("is-hidden"), false, scenario.name);
    assert.equal(shadowElements.get("headerContactLink").classList.contains("is-hidden"), false, scenario.name);
    assert.equal(
      shadowElements.get("samplefc-chat-modal").getAttribute("aria-label"),
      "Sample FC AI質問チャット",
      scenario.name
    );
  }
});

test("タイミング差対策: widget.js 読み込み前のクリック（pendingフラグ）および DOMContentLoaded 前呼び出しでもエラーなく起動すること", () => {
  // 1) widget.js 読み込み前に window.__samplefcPendingOpenInquiry = true がセットされていた場合
  const rt1 = createWidgetRuntime({ pendingBeforeLoad: true });
  assert.equal(rt1.shadowElements.get("samplefc-chat-modal").classList.contains("is-open"), true);
  assert.equal(rt1.shadowElements.get("trialView").classList.contains("is-hidden"), false);
  assert.equal(rt1.shadowElements.get("aiNoticeModal").classList.contains("is-hidden"), true);
  assert.equal(rt1.sandbox.__samplefcPendingOpenInquiry, false);
  assert.match(rt1.trialBody.innerHTML, /ステップ 1 \/ 5：ご用件/);

  // 2) document.body 未準備（DOMContentLoaded前）に samplefcOpenInquiryForm() が呼ばれた場合
  const rt2 = createWidgetRuntime({ deferBodyReady: true });
  assert.doesNotThrow(() => {
    rt2.sandbox.samplefcOpenInquiryForm();
  });
  assert.equal(rt2.shadowElements.get("samplefc-chat-modal").classList.contains("is-open"), false);

  // DOMContentLoaded 発火後に自動でフォームモーダルが開く
  rt2.makeBodyReady();
  assert.equal(rt2.shadowElements.get("samplefc-chat-modal").classList.contains("is-open"), true);
  assert.equal(rt2.shadowElements.get("trialView").classList.contains("is-hidden"), false);
  assert.equal(rt2.shadowElements.get("aiNoticeModal").classList.contains("is-hidden"), true);
  assert.match(rt2.trialBody.innerHTML, /ステップ 1 \/ 5：ご用件/);
});
