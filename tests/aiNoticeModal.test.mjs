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

const { CONFIG } = await import(configUrl);
const chatPageMod = await import(chatPageUrl);
const widgetMod = await import(widgetUrl);

function createMockBrowserEnv({
  storageMap = new Map(),
  throwOnStorage = false,
  nowRef = { value: 1700000000000 },
} = {}) {
  class MockClassList {
    constructor() {
      this._set = new Set();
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
    constructor(tag, id = "") {
      this.tagName = tag.toUpperCase();
      this.id = id;
      this.className = "";
      this.classList = new MockClassList();
      this.childNodes = [];
      this.children = [];
      this.listeners = {};
      this.attributes = {};
      this._textContent = "";
      this.value = "";
      this.disabled = false;
      this.scrollTop = 0;
      this.scrollHeight = 100;
      this.style = {};
      this.onclick = null;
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
      if (v === "") {
        this.childNodes = [];
        this.children = [];
        this._textContent = "";
      }
    }
    appendChild(child) {
      this.childNodes.push(child);
      this.children.push(child);
      return child;
    }
    setAttribute(k, v) {
      this.attributes[k] = String(v);
    }
    getAttribute(k) {
      return this.attributes[k] || null;
    }
    addEventListener(type, fn) {
      if (!this.listeners[type]) this.listeners[type] = [];
      this.listeners[type].push(fn);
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
    contains(target) {
      return target === this;
    }
  }

  const ids = [
    "chatView",
    "scheduleView",
    "backToChatBtn",
    "scheduleScroll",
    "samplefc-schedule-app",
    "chat",
    "mainCategories",
    "extraCategories",
    "headerResetBtn",
    "headerContactLink",
    "askForm",
    "qInput",
    "sendBtn",
    "trialView",
    "trialBackToChatBtn",
    "trialStepBadge",
    "trialProgressFill",
    "trialScroll",
    "trialContent",
    "aiNoticeModal",
    "aiNoticeStartBtn",
    "footerLinksToggle",
    "footerLinksPanel",
  ];
  const elements = new Map(ids.map((id) => [id, new MockElement("div", id)]));
  elements.get("scheduleView").classList.add("is-hidden");
  elements.get("trialView").classList.add("is-hidden");
  elements.get("aiNoticeModal").classList.add("is-hidden");
  elements.get("footerLinksPanel").classList.add("is-hidden");
  elements.get("footerLinksToggle").setAttribute("aria-expanded", "false");

  const mockRoot = {
    getElementById: (id) => elements.get(id) || null,
    querySelectorAll: () => [],
    addEventListener: () => {},
  };

  const mockDocument = {
    createElement: (tag) => new MockElement(tag),
    getElementById: (id) => elements.get(id) || null,
  };

  const mockLocalStorage = {
    getItem(k) {
      if (throwOnStorage) throw new Error("SecurityError: storage blocked");
      return storageMap.has(k) ? storageMap.get(k) : null;
    },
    setItem(k, v) {
      if (throwOnStorage) throw new Error("QuotaExceededError");
      storageMap.set(k, String(v));
    },
    removeItem(k) {
      if (throwOnStorage) throw new Error("SecurityError");
      storageMap.delete(k);
    },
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
    window: {},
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
    fetch: async () => ({ ok: true, json: async () => ({ faqs: [] }) }),
    requestAnimationFrame: (cb) => cb(),
    setTimeout: () => 1,
    clearTimeout: () => {},
    console,
  };
  sandbox.window = sandbox;

  const script = `${chatPageMod.renderChatClientScript()}\nmountSampleFcChat(__root, "");`;
  sandbox.__root = mockRoot;
  vm.runInNewContext(script, sandbox);

  return { elements, storageMap, nowRef };
}

test("初回利用案内モーダル: 初回表示・1タップ終了・30日以内スキップ・30日超過再表示・バージョン不一致再表示", async () => {
  const storageMap = new Map();
  const nowRef = { value: 1700000000000 };
  const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

  // 1) 初回起動時はモーダルが表示される
  const env1 = createMockBrowserEnv({ storageMap, nowRef });
  await new Promise((r) => setImmediate(r));
  assert.equal(
    env1.elements.get("aiNoticeModal").classList.contains("is-hidden"),
    false,
    "初回起動時はモーダルが表示される"
  );

  // 2) 1タップでモーダルが閉じ、localStorage にタイムスタンプとバージョンが保存される
  env1.elements.get("aiNoticeStartBtn").dispatch("click");
  assert.equal(
    env1.elements.get("aiNoticeModal").classList.contains("is-hidden"),
    true,
    "1タップでモーダルが閉じる"
  );
  const saved = JSON.parse(storageMap.get(chatPageMod.AI_NOTICE_STORAGE_KEY));
  assert.equal(saved.version, chatPageMod.AI_NOTICE_VERSION);
  assert.equal(saved.acknowledgedAt, nowRef.value);

  // 3) 30日未満（29日23時間59分後）の再マウントでは自動スキップされる
  nowRef.value += THIRTY_DAYS_MS - 60 * 1000;
  const env2 = createMockBrowserEnv({ storageMap, nowRef });
  await new Promise((r) => setImmediate(r));
  assert.equal(
    env2.elements.get("aiNoticeModal").classList.contains("is-hidden"),
    true,
    "30日以内はモーダルを自動スキップする"
  );

  // 4) 30日超過（ちょうど30日経過後）の再マウントでは再表示される
  nowRef.value += 60 * 1000;
  const env3 = createMockBrowserEnv({ storageMap, nowRef });
  await new Promise((r) => setImmediate(r));
  assert.equal(
    env3.elements.get("aiNoticeModal").classList.contains("is-hidden"),
    false,
    "30日超過後はモーダルを再表示する"
  );

  // 5) 同意バージョン不一致時も再表示される
  storageMap.set(
    chatPageMod.AI_NOTICE_STORAGE_KEY,
    JSON.stringify({ version: "v0", acknowledgedAt: nowRef.value })
  );
  const env4 = createMockBrowserEnv({ storageMap, nowRef });
  await new Promise((r) => setImmediate(r));
  assert.equal(
    env4.elements.get("aiNoticeModal").classList.contains("is-hidden"),
    false,
    "バージョン不一致時はモーダルを再表示する"
  );
});

test("初回利用案内モーダル: localStorage 破損・例外フォールバック（shouldSkipAiNotice 含む）", async () => {
  const now = 1700000000000;
  assert.equal(chatPageMod.shouldSkipAiNotice(null, now), false);
  assert.equal(chatPageMod.shouldSkipAiNotice("{broken-json", now), false);
  assert.equal(chatPageMod.shouldSkipAiNotice(JSON.stringify({ version: "v1", acknowledgedAt: "NaN" }), now), false);
  assert.equal(
    chatPageMod.shouldSkipAiNotice(
      JSON.stringify({ version: "v1", acknowledgedAt: now + 1000 }),
      now
    ),
    false,
    "未来時刻の不正値はスキップしない"
  );

  // 破損JSONが保存されていても例外で停止せずモーダルを表示
  const brokenMap = new Map([[chatPageMod.AI_NOTICE_STORAGE_KEY, "{invalid-json"]]);
  const envBroken = createMockBrowserEnv({ storageMap: brokenMap, nowRef: { value: now } });
  await new Promise((r) => setImmediate(r));
  assert.equal(envBroken.elements.get("aiNoticeModal").classList.contains("is-hidden"), false);

  // localStorage が例外を投げる環境でも停止せず、表示・1タップ終了できる
  const envThrow = createMockBrowserEnv({ throwOnStorage: true, nowRef: { value: now } });
  await new Promise((r) => setImmediate(r));
  assert.equal(envThrow.elements.get("aiNoticeModal").classList.contains("is-hidden"), false);
  envThrow.elements.get("aiNoticeStartBtn").dispatch("click");
  assert.equal(envThrow.elements.get("aiNoticeModal").classList.contains("is-hidden"), true);
});

test("常設リンク開閉トグル: 初期折りたたみ・展開・localStorage復元・再折りたたみ・例外フォールバック", async () => {
  const storageMap = new Map();

  // 1) 初期状態は折りたたみ
  const env1 = createMockBrowserEnv({ storageMap });
  await new Promise((r) => setImmediate(r));
  const toggle1 = env1.elements.get("footerLinksToggle");
  const panel1 = env1.elements.get("footerLinksPanel");
  assert.equal(panel1.classList.contains("is-hidden"), true);
  assert.equal(toggle1.getAttribute("aria-expanded"), "false");
  assert.equal(toggle1.textContent, "安心の仕組み・プライバシー ▸");

  // 2) タップで展開し localStorage に保存
  toggle1.dispatch("click");
  assert.equal(panel1.classList.contains("is-hidden"), false);
  assert.equal(toggle1.getAttribute("aria-expanded"), "true");
  assert.equal(toggle1.textContent, "安心の仕組み・プライバシー ▾");
  assert.equal(storageMap.get(chatPageMod.FOOTER_LINKS_STORAGE_KEY), "1");

  // 3) 再マウント時に展開状態が復元される
  const env2 = createMockBrowserEnv({ storageMap });
  await new Promise((r) => setImmediate(r));
  const toggle2 = env2.elements.get("footerLinksToggle");
  const panel2 = env2.elements.get("footerLinksPanel");
  assert.equal(panel2.classList.contains("is-hidden"), false);
  assert.equal(toggle2.getAttribute("aria-expanded"), "true");
  assert.equal(toggle2.textContent, "安心の仕組み・プライバシー ▾");

  // 4) 再タップで折りたたまれ localStorage が更新される
  toggle2.dispatch("click");
  assert.equal(panel2.classList.contains("is-hidden"), true);
  assert.equal(toggle2.getAttribute("aria-expanded"), "false");
  assert.equal(toggle2.textContent, "安心の仕組み・プライバシー ▸");
  assert.equal(storageMap.get(chatPageMod.FOOTER_LINKS_STORAGE_KEY), "0");

  // 5) localStorage 例外環境でも開閉トグルが動作する
  const envThrow = createMockBrowserEnv({ throwOnStorage: true });
  await new Promise((r) => setImmediate(r));
  const toggleT = envThrow.elements.get("footerLinksToggle");
  const panelT = envThrow.elements.get("footerLinksPanel");
  assert.equal(panelT.classList.contains("is-hidden"), true);
  toggleT.dispatch("click");
  assert.equal(panelT.classList.contains("is-hidden"), false);
  toggleT.dispatch("click");
  assert.equal(panelT.classList.contains("is-hidden"), true);
});

test("HTML・Widget出力検証: モーダル文面・チェックボックス非設置・リンクURLとtarget/rel属性", () => {
  assert.ok(CONFIG.PRIVACY_POLICY_URL.startsWith("https://"));
  assert.ok(CONFIG.SECURITY_GUIDE_URL.startsWith("https://drive.google.com/file/d/"));

  const html = chatPageMod.renderHtml();
  const modalMatch = html.match(/<div id="aiNoticeModal"[\s\S]*?<\/div>\s*<\/div>/);
  assert.ok(modalMatch, "初回利用案内モーダルがHTMLに含まれる");
  const modalHtml = modalMatch[0];

  assert.match(modalHtml, /生成AI利用のご案内/);
  assert.match(modalHtml, /Google Gemma 4/);
  assert.match(modalHtml, /内容を確認してチャットをはじめる/);
  assert.doesNotMatch(modalHtml, /type="checkbox"/, "モーダル内にチェックボックスを置かない");

  // モーダル内リンク（プライバシーポリシー・安心の仕組みPDF）
  assert.ok(
    modalHtml.includes(
      `href="${CONFIG.PRIVACY_POLICY_URL}" target="_blank" rel="noopener noreferrer">プライバシーポリシーを見る</a>`
    )
  );
  assert.ok(
    modalHtml.includes(
      `href="${CONFIG.SECURITY_GUIDE_URL}" target="_blank" rel="noopener noreferrer">AIチャットの安心の仕組みを見る（PDF）</a>`
    )
  );

  // 常設リンク（入力欄下）
  assert.ok(html.includes('id="footerLinksToggle"'));
  assert.ok(
    html.includes(
      `href="${CONFIG.PRIVACY_POLICY_URL}" target="_blank" rel="noopener noreferrer">プライバシーポリシー</a>`
    )
  );
  assert.ok(
    html.includes(
      `href="${CONFIG.SECURITY_GUIDE_URL}" target="_blank" rel="noopener noreferrer">AIチャットの安心の仕組み（PDF）</a>`
    )
  );

  // Widget JS にもモーダル・常設リンク・定数が含まれること
  const widgetJs = widgetMod.renderWidgetScript("https://example.workers.dev");
  assert.match(widgetJs, /aiNoticeModal/);
  assert.match(widgetJs, /footerLinksToggle/);
  assert.match(widgetJs, /samplefc_ai_notice_ack_v1/);
  assert.match(widgetJs, /samplefc_footer_links_open_v1/);
});
