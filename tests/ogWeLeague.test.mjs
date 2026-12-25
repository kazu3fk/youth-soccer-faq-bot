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
const utilsUrl = makeDataModuleUrl(fs.readFileSync(path.resolve(rootDir, "utils.js"), "utf8"));
const faqUrl = makeDataModuleUrl(
  fs
    .readFileSync(path.resolve(rootDir, "faq.js"), "utf8")
    .replaceAll('"./config.js"', JSON.stringify(configUrl))
    .replaceAll('"./utils.js"', JSON.stringify(utilsUrl))
);
const aiUrl = makeDataModuleUrl(
  fs
    .readFileSync(path.resolve(rootDir, "ai.js"), "utf8")
    .replaceAll('"./config.js"', JSON.stringify(configUrl))
    .replaceAll('"./utils.js"', JSON.stringify(utilsUrl))
);
const loggerUrl = makeDataModuleUrl(fs.readFileSync(path.resolve(rootDir, "logger.js"), "utf8"));
const stylesUrl = makeDataModuleUrl(fs.readFileSync(path.resolve(rootDir, "ui/styles.js"), "utf8"));
const scheduleClientUrl = makeDataModuleUrl(
  fs.readFileSync(path.resolve(rootDir, "ui/scheduleClient.js"), "utf8")
);
const trialWizardUrl = makeDataModuleUrl(
  fs.readFileSync(path.resolve(rootDir, "ui/trialWizard.js"), "utf8")
);
const chatPageUrl = makeDataModuleUrl(
  fs
    .readFileSync(path.resolve(rootDir, "ui/chatPage.js"), "utf8")
    .replaceAll('"../config.js"', JSON.stringify(configUrl))
    .replaceAll('"./styles.js"', JSON.stringify(stylesUrl))
    .replaceAll('"./scheduleClient.js"', JSON.stringify(scheduleClientUrl))
    .replaceAll('"./trialWizard.js"', JSON.stringify(trialWizardUrl))
);
const widgetUrl = makeDataModuleUrl(
  fs
    .readFileSync(path.resolve(rootDir, "ui/widget.js"), "utf8")
    .replaceAll('"./styles.js"', JSON.stringify(stylesUrl))
    .replaceAll('"./chatPage.js"', JSON.stringify(chatPageUrl))
);
const adminAuthUrl = makeDataModuleUrl(
  fs.readFileSync(path.resolve(rootDir, "adminAuth.js"), "utf8")
);
const adminApiUrl = makeDataModuleUrl(
  fs
    .readFileSync(path.resolve(rootDir, "adminApi.js"), "utf8")
    .replaceAll('"./adminAuth.js"', JSON.stringify(adminAuthUrl))
    .replaceAll('"./faq.js"', JSON.stringify(faqUrl))
);
const adminPageUrl = makeDataModuleUrl(
  fs.readFileSync(path.resolve(rootDir, "ui/adminPage.js"), "utf8")
);
const workerUrl = makeDataModuleUrl(
  fs
    .readFileSync(path.resolve(rootDir, "worker.js"), "utf8")
    .replaceAll('"./utils.js"', JSON.stringify(utilsUrl))
    .replaceAll('"./logger.js"', JSON.stringify(loggerUrl))
    .replaceAll('"./faq.js"', JSON.stringify(faqUrl))
    .replaceAll('"./ai.js"', JSON.stringify(aiUrl))
    .replaceAll('"./ui/chatPage.js"', JSON.stringify(chatPageUrl))
    .replaceAll('"./ui/widget.js"', JSON.stringify(widgetUrl))
    .replaceAll('"./adminApi.js"', JSON.stringify(adminApiUrl))
    .replaceAll('"./ui/adminPage.js"', JSON.stringify(adminPageUrl))
);

const { CONFIG } = await import(configUrl);
const { handleSpecialIntent } = await import(aiUrl);
const chatPageMod = await import(chatPageUrl);
const { default: worker } = await import(workerUrl);

function findAllByClass(node, className, acc = []) {
  if (!node) return acc;
  if (typeof node.className === "string" && node.className.split(/\s+/).includes(className)) {
    acc.push(node);
  }
  for (const child of node.childNodes || []) {
    findAllByClass(child, className, acc);
  }
  return acc;
}

function createMockChatRuntime({ storageMap = new Map(), fetchImpl }) {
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
      this.href = "";
      this.target = "";
      this.rel = "";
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
      this._innerHTML = String(v ?? "");
      if (v === "") {
        this.childNodes = [];
        this.children = [];
        this._textContent = "";
      }
    }
    get innerHTML() {
      return this._innerHTML || "";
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
    querySelectorAll() {
      return [];
    }
    querySelector() {
      return null;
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
    "trialWizardBody",
  ];
  const elements = new Map(ids.map((id) => [id, new MockElement("div", id)]));
  elements.get("scheduleView").classList.add("is-hidden");
  elements.get("trialView").classList.add("is-hidden");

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
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k),
  };

  const timers = [];
  const sandbox = {
    document: mockDocument,
    window: {},
    localStorage: mockLocalStorage,
    Date,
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
    fetch: fetchImpl,
    requestAnimationFrame: (cb) => cb(),
    setTimeout: (fn, ms) => {
      const id = timers.length + 1;
      timers.push({ id, fn, ms, cleared: false });
      return id;
    },
    clearTimeout: (id) => {
      const t = timers.find((x) => x.id === id);
      if (t) t.cleared = true;
    },
    console,
  };
  sandbox.window = sandbox;
  sandbox.__root = mockRoot;

  vm.runInNewContext(`${chatPageMod.renderChatClientScript()}\nmountSampleFcChat(__root, "");`, sandbox);

  return { elements, storageMap, timers };
}

test("検証①〜③: パターンA・WEリーグ直接・パターンB・パターンCのルール判定と表記ゆれ吸収", () => {
  // パターンA：Jリーグ・地元Jクラブ結果
  const patternACases = [
    "Jリーグの結果はわかるでしょう？",
    "Ｊリーグの順位を教えて",
    "j1の結果は？",
    "Ｊ２のスコア教えて",
    "なでしこリーグどうなった？",
    "マリノス勝った？",
    "横浜ＦＣの試合結果",
    "フロンターレ負けた？",
    "ベルマーレの順位は？",
    "レッズの試合どうなった？",
  ];
  for (const q of patternACases) {
    const res = handleSpecialIntent(q);
    assert.ok(res, `パターンAでヒットすること: ${q}`);
    assert.equal(res.mode, "banter");
    assert.equal(res.showWeLeagueLink, true);
    assert.match(res.answer, /Jリーグなどの試合結果/);
    assert.match(res.answer, /佐藤みらい選手/);
  }

  // WEリーグ／ウィーリーグ直接質問（専用文言）
  const weLeagueCases = ["WEリーグの順位を教えて", "ｗｅリーグの結果は？", "ウィーリーグってどうなってる？"];
  for (const q of weLeagueCases) {
    const res = handleSpecialIntent(q);
    assert.ok(res, `WEリーグ直接質問でヒットすること: ${q}`);
    assert.equal(res.mode, "banter");
    assert.equal(res.showWeLeagueLink, true);
    assert.doesNotMatch(res.answer, /Jリーグなどの試合結果/);
    assert.match(res.answer, /WEリーグの最新順位/);
    assert.match(res.answer, /佐藤みらい選手/);
  }

  // パターンB：プロ輩出系
  const patternBCases = [
    "このチームからプロ選手は出ていますか？",
    "プロサッカー選手はいますか？",
    "Ｊリーガーは出ていますか？",
    "卒団生でプロになった人はいますか？",
    "OGにプロはいますか？",
  ];
  for (const q of patternBCases) {
    const res = handleSpecialIntent(q);
    assert.ok(res, `パターンBでヒットすること: ${q}`);
    assert.equal(res.mode, "banter");
    assert.equal(res.showWeLeagueLink, true);
    assert.match(res.answer, /Sample FCのOGである佐藤みらい選手がWEリーグで活躍しています/);
  }

  // パターンC：佐藤みらい選手の名指し
  const patternCCases = [
    "佐藤みらい選手ってここの出身？",
    "佐藤 みらいについて教えて",
    "みらい選手は元気ですか？",
    "ミライって卒団生？",
  ];
  for (const q of patternCCases) {
    const res = handleSpecialIntent(q);
    assert.ok(res, `パターンCでヒットすること: ${q}`);
    assert.equal(res.mode, "banter");
    assert.equal(res.showWeLeagueLink, true);
    assert.match(res.answer, /佐藤みらい選手はSample FCのOG/);
  }
});

test("検証④: 誤爆防止（NG例はいずれも通常FAQ・AIルートへ通す）", () => {
  const ngCases = [
    "女の子でも入れますか？",
    "女子選手はいますか？",
    "マリノスのスクールと掛け持ちできますか？",
    "横浜FCのスクールと併用できますか？",
    "プロのコーチが教えてくれますか？",
    "プロコーチの指導はありますか？",
    "卒団後はどの中学やジュニアユースに進みますか？",
    "Sample FCの試合結果を教えてください",
  ];
  for (const q of ngCases) {
    const res = handleSpecialIntent(q);
    assert.equal(res, null, `誤爆してはならない質問: ${q}`);
  }
});

test("検証①〜③(統合): /api/ask で Workers AI を呼ばず（ニューロン消費ゼロ）に即レスすること", async () => {
  let aiCalls = 0;
  const mockEnv = {
    AI: {
      async run() {
        aiCalls++;
        return { response: "AI応答" };
      },
    },
  };
  const mockCtx = { waitUntil() {} };

  const questions = [
    "Jリーグの結果はわかるでしょう？",
    "WEリーグの順位を教えて",
    "このチームからプロ選手は出ていますか？",
    "佐藤みらい選手ってここの出身？",
  ];

  for (const q of questions) {
    const req = new Request("https://youth-soccer-faq-bot.example.workers.dev/api/ask", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ question: q, sessionId: "ogtest01-1" }),
    });
    const res = await worker.fetch(req, mockEnv, mockCtx);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.mode, "banter");
    assert.equal(json.showWeLeagueLink, true);
    assert.match(json.answer, /佐藤みらい選手/);
  }
  assert.equal(aiCalls, 0, "Workers AI は一度も呼ばれないこと");
});

test("検証①〜⑤(DOM・復元): 「WEリーグ 順位表」ボタンのみ表示（4種リンク・注記非表示）と localStorage 復元・後方互換", async () => {
  const storageMap = new Map();
  const mockEnv = {
    AI: {
      async run() {
        throw new Error("AI should not be called");
      },
    },
  };
  const mockCtx = { waitUntil() {} };

  const mockFetch = async (url, init) => {
    if (String(url).endsWith("/api/faqs")) {
      return { ok: true, json: async () => ({ faqs: [] }) };
    }
    if (String(url).endsWith("/api/ask")) {
      const req = new Request("https://youth-soccer-faq-bot.example.workers.dev/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: init.body,
      });
      const res = await worker.fetch(req, mockEnv, mockCtx);
      const data = await res.json();
      return { ok: res.ok, json: async () => data };
    }
    return { ok: true, json: async () => ({ ok: true }) };
  };

  const rt1 = createMockChatRuntime({ storageMap, fetchImpl: mockFetch });
  await new Promise((r) => setImmediate(r));

  async function askAndFlush(rt, text) {
    rt.elements.get("qInput").value = text;
    rt.elements.get("askForm").dispatch("submit");
    await new Promise((r) => setImmediate(r));
    rt.timers.forEach((t) => {
      if (!t.cleared && t.ms === 1500) {
        t.cleared = true;
        t.fn();
      }
    });
  }

  // パターンA（Jリーグ結果）
  await askAndFlush(rt1, "Jリーグの結果はわかるでしょう？");
  const msgA = rt1.elements.get("chat").childNodes.at(-1);
  const faLinksA = findAllByClass(msgA, "fa-link");
  assert.equal(faLinksA.length, 1, "WEリーグ 順位表ボタンのみ1件表示される");
  assert.equal(faLinksA[0].tagName, "A");
  assert.equal(faLinksA[0].textContent, "WEリーグ 順位表");
  assert.equal(faLinksA[0].href, CONFIG.WE_LEAGUE_STANDINGS_URL);
  assert.equal(faLinksA[0].target, "_blank");
  assert.equal(faLinksA[0].rel, "noopener noreferrer");
  assert.equal(findAllByClass(msgA, "match-results").length, 0, "4種試合結果リンクは出ない");
  assert.equal(findAllByClass(msgA, "match-links-note").length, 0, "4種注記ボックスは出ない");
  assert.equal(findAllByClass(msgA, "trial").length, 0, "体験・お問い合わせボタンは出ない");
  assert.equal(findAllByClass(msgA, "schedule").length, 0, "スケジュールボタンは出ない");

  // パターンC（名指し）
  await askAndFlush(rt1, "佐藤みらい選手ってここの出身？");
  const msgC = rt1.elements.get("chat").childNodes.at(-1);
  const faLinksC = findAllByClass(msgC, "fa-link");
  assert.equal(faLinksC.length, 1);
  assert.equal(faLinksC[0].textContent, "WEリーグ 順位表");
  assert.equal(findAllByClass(msgC, "match-results").length, 0);

  // リロード復元（WEリーグ 順位表ボタンが正しく復元されること）
  const rt2 = createMockChatRuntime({ storageMap, fetchImpl: mockFetch });
  await new Promise((r) => setImmediate(r));
  const restoredNodes = rt2.elements.get("chat").childNodes;
  // [0:挨拶, 1:u1, 2:b1(A), 3:u2, 4:b2(C)]
  assert.equal(restoredNodes.length, 5);
  assert.equal(findAllByClass(restoredNodes[2], "fa-link")[0]?.textContent, "WEリーグ 順位表");
  assert.equal(findAllByClass(restoredNodes[2], "fa-link")[0]?.href, CONFIG.WE_LEAGUE_STANDINGS_URL);
  assert.equal(findAllByClass(restoredNodes[2], "match-results").length, 0);
  assert.equal(findAllByClass(restoredNodes[4], "fa-link")[0]?.textContent, "WEリーグ 順位表");

  // 旧フォーマット（showWeLeagueLink 未保存）の後方互換復元
  const legacyStorage = new Map();
  legacyStorage.set(
    "samplefc_chat_state_v1",
    JSON.stringify({
      v: 1,
      baseId: "oldog123",
      branch: 1,
      lastActivityAt: Date.now(),
      lastContextAt: 0,
      lastCategory: "",
      lastFaqQ: "",
      crisisClosed: false,
      contextHistory: [],
      messages: [
        { role: "user", text: "こんにちは" },
        { role: "bot", text: "こんにちは！Sample FCのAI質問チャットです。", mode: "greeting", question: "こんにちは" },
      ],
    })
  );
  const rtLegacy = createMockChatRuntime({ storageMap: legacyStorage, fetchImpl: mockFetch });
  await new Promise((r) => setImmediate(r));
  const legacyNodes = rtLegacy.elements.get("chat").childNodes;
  assert.equal(legacyNodes.length, 3);
  assert.equal(findAllByClass(legacyNodes[2], "fa-link").length, 0);
});
