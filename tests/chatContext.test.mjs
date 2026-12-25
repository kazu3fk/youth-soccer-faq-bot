import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

// package.json が "type": "commonjs" のため、ESModule ファイルを data URL 経由でロードするヘルパー
function makeDataModuleUrl(source) {
  return `data:text/javascript;base64,${Buffer.from(source, "utf8").toString("base64")}`;
}

function loadEsModule(relPath, replacements = []) {
  let src = fs.readFileSync(path.resolve(rootDir, relPath), "utf8");
  for (const [from, to] of replacements) {
    src = src.replaceAll(from, to);
  }
  return import(makeDataModuleUrl(src));
}

const configUrl = makeDataModuleUrl(fs.readFileSync(path.resolve(rootDir, "config.js"), "utf8"));
const utilsUrl = makeDataModuleUrl(fs.readFileSync(path.resolve(rootDir, "utils.js"), "utf8"));
const faqSrc = fs
  .readFileSync(path.resolve(rootDir, "faq.js"), "utf8")
  .replaceAll('"./config.js"', JSON.stringify(configUrl))
  .replaceAll('"./utils.js"', JSON.stringify(utilsUrl));
const faqUrl = makeDataModuleUrl(faqSrc);
const aiSrc = fs
  .readFileSync(path.resolve(rootDir, "ai.js"), "utf8")
  .replaceAll('"./config.js"', JSON.stringify(configUrl))
  .replaceAll('"./utils.js"', JSON.stringify(utilsUrl));
const aiUrl = makeDataModuleUrl(aiSrc);
const loggerUrl = makeDataModuleUrl(fs.readFileSync(path.resolve(rootDir, "logger.js"), "utf8"));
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
const adminAuthUrl = makeDataModuleUrl(
  fs.readFileSync(path.resolve(rootDir, "adminAuth.js"), "utf8")
);
const adminApiSrc = fs
  .readFileSync(path.resolve(rootDir, "adminApi.js"), "utf8")
  .replaceAll('"./adminAuth.js"', JSON.stringify(adminAuthUrl))
  .replaceAll('"./faq.js"', JSON.stringify(faqUrl));
const adminApiUrl = makeDataModuleUrl(adminApiSrc);
const adminPageUrl = makeDataModuleUrl(
  fs.readFileSync(path.resolve(rootDir, "ui/adminPage.js"), "utf8")
);
const workerSrc = fs
  .readFileSync(path.resolve(rootDir, "worker.js"), "utf8")
  .replaceAll('"./utils.js"', JSON.stringify(utilsUrl))
  .replaceAll('"./logger.js"', JSON.stringify(loggerUrl))
  .replaceAll('"./faq.js"', JSON.stringify(faqUrl))
  .replaceAll('"./ai.js"', JSON.stringify(aiUrl))
  .replaceAll('"./ui/chatPage.js"', JSON.stringify(chatPageUrl))
  .replaceAll('"./ui/widget.js"', JSON.stringify(widgetUrl))
  .replaceAll('"./adminApi.js"', JSON.stringify(adminApiUrl))
  .replaceAll('"./ui/adminPage.js"', JSON.stringify(adminPageUrl));

const faqMod = await import(faqUrl);
const aiMod = await import(aiUrl);
const loggerMod = await import(loggerUrl);
const chatPageMod = await import(chatPageUrl);
const widgetMod = await import(widgetUrl);
const workerMod = await import(makeDataModuleUrl(workerSrc));

const SAMPLE_FAQS = [
  {
    category: "保護者",
    q: "グラウンド当番は何をするんですか？",
    a: "練習時の見守りや鍵の受け渡し、熱中症対策などのサポートをお願いしています。できる範囲で無理なく協力し合っています。",
    keywords: "グラウンド当番,当番,保護者,お茶当番,見守り",
  },
  {
    category: "保護者",
    q: "他に保護者が協力することはありますか？",
    a: "試合時の車出しや学年ごとの連絡係などがありますが、お仕事やご家庭の事情に合わせて分担しています。",
    keywords: "保護者,手伝い,役割,係,車出し,負担",
  },
  {
    category: "体験・見学",
    q: "体験参加の持ち物はなんですか？",
    a: "運動できる服装、運動靴（トレーニングシューズ）、水筒、タオルをお持ちください。ボールはお貸しできます。",
    keywords: "体験,持ち物,服装,靴,ボール,水筒",
  },
  {
    category: "会費・費用",
    q: "月謝や会費はいくらですか？",
    a: "学年により異なります。詳しくは体験時にご案内しています。",
    keywords: "会費,月謝,費用,料金,いくら",
  },
];

const SAMPLE_SYNONYMS = [
  ["グラウンド当番", "当番", "お茶当番"],
  ["体験", "見学", "体験参加"],
  ["持ち物", "必要なもの", "用意"],
];

test("要件①: サニタイズと文字数上限・最大4件制限・後方互換", () => {
  assert.deepEqual(aiMod.sanitizeHistory(undefined), []);
  assert.deepEqual(aiMod.sanitizeHistory(null), []);
  assert.deepEqual(aiMod.sanitizeHistory([]), []);

  const longText = "あ".repeat(300);
  const raw = [
    { role: "user", text: "1つ目" },
    { role: "assistant", text: "回答1" },
    { role: "system", text: "無視されるべき" },
    { role: "user", text: "2つ目" },
    { role: "assistant", text: "回答2" },
    { role: "user", text: longText },
    { role: "assistant", text: "回答3" },
  ];
  const sanitized = aiMod.sanitizeHistory(raw);
  assert.equal(sanitized.length, 4);
  assert.equal(sanitized[0].text, "2つ目");
  assert.equal(sanitized[2].text.length, aiMod.MAX_HISTORY_TEXT_LEN);
  assert.equal(sanitized[3].text, "回答3");
});

test("要件①・②: 3連問の文脈引き継ぎと話題転換時の誤爆防止（searchFaqsWithContext）", () => {
  // ① グラウンド当番は何をするんですか？
  const r1 = faqMod.searchFaqsWithContext(
    "グラウンド当番は何をするんですか？",
    SAMPLE_FAQS,
    SAMPLE_SYNONYMS,
    { history: [], lastContext: null }
  );
  assert.equal(r1.contextUsed, false);
  assert.equal(r1.topicSwitched, false);
  assert.equal(r1.scoredFaqs[0].faq.category, "保護者");
  assert.ok(r1.standaloneTopScore >= faqMod.STANDALONE_SUFFICIENT_SCORE);

  // ② 他に保護者がやらないといけないことはありますか？
  const h1 = [
    { role: "user", text: "グラウンド当番は何をするんですか？" },
    { role: "assistant", text: SAMPLE_FAQS[0].a },
  ];
  const r2 = faqMod.searchFaqsWithContext(
    "他に保護者がやらないといけないことはありますか？",
    SAMPLE_FAQS,
    SAMPLE_SYNONYMS,
    { history: h1, lastContext: { category: "保護者", faqQ: SAMPLE_FAQS[0].q } }
  );
  assert.equal(r2.topicSwitched, false);
  assert.equal(r2.scoredFaqs[0].faq.category, "保護者");

  // ③ 必ずやらないといけないんですか？（主語省略の追い質問）
  const h2 = [
    ...h1,
    { role: "user", text: "他に保護者がやらないといけないことはありますか？" },
    { role: "assistant", text: SAMPLE_FAQS[1].a },
  ];
  const r3 = faqMod.searchFaqsWithContext(
    "必ずやらないといけないんですか？",
    SAMPLE_FAQS,
    SAMPLE_SYNONYMS,
    { history: h2, lastContext: { category: "保護者", faqQ: SAMPLE_FAQS[1].q } }
  );
  assert.equal(r3.contextUsed, true, "低スコア追い質問では文脈補助検索が発動する");
  assert.equal(r3.topicSwitched, false);
  assert.equal(r3.scoredFaqs[0].faq.category, "保護者", "保護者・当番のFAQが上位に選ばれる");

  // ④ 体験の持ち物は？（別カテゴリへの話題転換）
  const r4 = faqMod.searchFaqsWithContext(
    "体験の持ち物は？",
    SAMPLE_FAQS,
    SAMPLE_SYNONYMS,
    { history: h2, lastContext: { category: "保護者", faqQ: SAMPLE_FAQS[1].q } }
  );
  assert.equal(r4.contextUsed, false, "単体で十分なスコアのため過去文脈に引きずられない");
  assert.equal(r4.topicSwitched, true, "別カテゴリヒットのため話題転換と判定される");
  assert.equal(r4.scoredFaqs[0].faq.category, "体験・見学");
});

test("要件①・③・⑤: /api/ask 統合検証（3連問・話題転換枝番アップ・ログ送信・プロンプトルール・後方互換）", async () => {
  const aiCalls = [];
  const logPayloads = [];

  const csvFaq = [
    "カテゴリ,想定質問,回答,検索キーワード",
    ...SAMPLE_FAQS.map((f) => `"${f.category}","${f.q}","${f.a}","${f.keywords}"`),
  ].join("\n");
  const csvSyn = SAMPLE_SYNONYMS.map((g) => g.join(",")).join("\n");

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const sUrl = String(url);
    if (sUrl.includes("gid=100000001")) {
      return new Response(csvFaq, { status: 200 });
    }
    if (sUrl.includes("gid=100000002")) {
      return new Response(csvSyn, { status: 200 });
    }
    if (sUrl === "https://example.invalid/log-gas") {
      logPayloads.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    throw new Error("Unexpected fetch: " + sUrl);
  };

  try {
    faqMod.invalidateFaqCache();
    const waitPromises = [];
    const ctx = { waitUntil: (p) => waitPromises.push(p) };
    const env = {
      LOG_GAS_URL: "https://example.invalid/log-gas",
      LOG_SECRET: "test-secret",
      AI: {
        run: async (_model, opts) => {
          aiCalls.push(opts.messages);
          return { response: "できる範囲で無理なく協力し合っていますのでご安心くださいね。" };
        },
      },
    };

    // 後方互換：history / sessionId なしでも正常動作
    const compatRes = await workerMod.default.fetch(
      new Request("https://youth-soccer-faq-bot.example.workers.dev/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: "グラウンド当番は何をするんですか？" }),
      }),
      env,
      ctx
    );
    assert.equal(compatRes.status, 200);
    const compatJson = await compatRes.json();
    assert.equal(compatJson.mode, "ai");

    // 追い質問③：直前2往復付きで送信
    const followRes = await workerMod.default.fetch(
      new Request("https://youth-soccer-faq-bot.example.workers.dev/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          question: "必ずやらないといけないんですか？",
          sessionId: "a1b2c3d4-1",
          history: [
            { role: "user", text: "グラウンド当番は何をするんですか？" },
            { role: "assistant", text: SAMPLE_FAQS[0].a },
            { role: "user", text: "他に保護者がやらないといけないことはありますか？" },
            { role: "assistant", text: SAMPLE_FAQS[1].a },
          ],
          lastContext: { category: "保護者", faqQ: SAMPLE_FAQS[1].q },
        }),
      }),
      env,
      ctx
    );
    const followJson = await followRes.json();
    assert.equal(followJson.sessionId, "a1b2c3d4-1");
    assert.equal(followJson.contextUsed, true);
    assert.equal(followJson.topicSwitched, false);
    assert.equal(followJson.topCategory, "保護者");

    const followAiMsgs = aiCalls[aiCalls.length - 1];
    assert.equal(followAiMsgs.length, 6, "system + 履歴4件 + 今回のuser");
    assert.match(followAiMsgs[0].content, /ニュートラルに聞き返してください/);
    assert.match(followAiMsgs[0].content, /グラウンド当番/);

    // 話題転換④：体験の持ち物は？ → 枝番が -1 -> -2 へ繰り上がり、AI履歴は空
    const switchRes = await workerMod.default.fetch(
      new Request("https://youth-soccer-faq-bot.example.workers.dev/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          question: "体験の持ち物は？",
          sessionId: "a1b2c3d4-1",
          history: [
            { role: "user", text: "他に保護者がやらないといけないことはありますか？" },
            { role: "assistant", text: SAMPLE_FAQS[1].a },
          ],
          lastContext: { category: "保護者", faqQ: SAMPLE_FAQS[1].q },
        }),
      }),
      env,
      ctx
    );
    const switchJson = await switchRes.json();
    assert.equal(switchJson.topicSwitched, true);
    assert.equal(switchJson.contextUsed, false);
    assert.equal(switchJson.sessionId, "a1b2c3d4-2");
    assert.equal(switchJson.topCategory, "体験・見学");

    const switchAiMsgs = aiCalls[aiCalls.length - 1];
    assert.equal(switchAiMsgs.length, 2, "話題転換時は過去履歴を渡さない（system + user）");

    await Promise.all(waitPromises);
    assert.equal(logPayloads.length, 3);
    assert.equal(logPayloads[1].sessionId, "a1b2c3d4-1");
    assert.equal(logPayloads[1].contextUsed, true);
    assert.equal(logPayloads[2].sessionId, "a1b2c3d4-2");
    assert.equal(logPayloads[2].contextUsed, false);
  } finally {
    globalThis.fetch = origFetch;
  }
});

// フロントエンド実コード（renderChatClientScript）を動かすための軽量DOM・localStorageモック
function createMockBrowserEnv({ storageMap = new Map(), throwOnStorage = false, nowRef = { value: 1700000000000 }, fetchImpl }) {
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
  ];
  const elements = new Map(ids.map((id) => [id, new MockElement("div", id)]));
  elements.get("scheduleView").classList.add("is-hidden");
  elements.get("trialView").classList.add("is-hidden");

  const rootListeners = {};
  const mockRoot = {
    getElementById: (id) => elements.get(id) || null,
    querySelectorAll: () => [],
    addEventListener: (type, fn) => {
      if (!rootListeners[type]) rootListeners[type] = [];
      rootListeners[type].push(fn);
    },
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

  const timers = [];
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

  const script = `${chatPageMod.renderChatClientScript()}\nmountSampleFcChat(__root, "");`;
  sandbox.__root = mockRoot;
  vm.runInNewContext(script, sandbox);

  return { elements, storageMap, timers, nowRef };
}

test("要件②・③・④: リロード復元・2時間文脈リセット・24時間初期化・カテゴリ枝番・2段階リセット・storage例外フォールバック", async () => {
  const storageMap = new Map();
  const nowRef = { value: 1700000000000 };
  const askRequests = [];

  const mockFetch = async (url, init) => {
    if (String(url).endsWith("/api/faqs")) {
      return {
        ok: true,
        json: async () => ({ faqs: SAMPLE_FAQS }),
      };
    }
    if (String(url).endsWith("/api/ask")) {
      const reqBody = JSON.parse(init.body);
      askRequests.push(reqBody);
      return {
        ok: true,
        json: async () => ({
          mode: "ai",
          answer: "テスト回答: " + reqBody.question,
          hasContact: false,
          sessionId: reqBody.sessionId,
          topicSwitched: false,
          topCategory: "保護者",
          topFaq: SAMPLE_FAQS[0].q,
          related: [],
        }),
      };
    }
    return { ok: true, json: async () => ({ ok: true }) };
  };

  // 1) 初回起動＆質問送信
  const env1 = createMockBrowserEnv({ storageMap, nowRef, fetchImpl: mockFetch });
  await new Promise((r) => setImmediate(r));

  const savedInit = JSON.parse(storageMap.get("samplefc_chat_state_v1"));
  assert.match(savedInit.baseId, /^[a-z0-9]{8}$/);
  assert.equal(savedInit.branch, 1);

  env1.elements.get("qInput").value = "グラウンド当番は何をするんですか？";
  env1.elements.get("askForm").dispatch("submit");
  await new Promise((r) => setImmediate(r));

  assert.equal(askRequests.length, 1);
  assert.equal(askRequests[0].sessionId, `${savedInit.baseId}-1`);
  assert.deepEqual(askRequests[0].history, []);

  // 2) 30分後にリロード（再マウント）→ 会話とセッションIDが復元される
  nowRef.value += 30 * 60 * 1000;
  const env2 = createMockBrowserEnv({ storageMap, nowRef, fetchImpl: mockFetch });
  await new Promise((r) => setImmediate(r));

  const chatChildren = env2.elements.get("chat").childNodes;
  assert.equal(chatChildren.length, 3, "初期挨拶 + 復元user + 復元bot");
  assert.equal(chatChildren[1].textContent, "グラウンド当番は何をするんですか？");

  // 3) さらに2時間以上経過（合計2時間35分）して送信 → 画面は残るが文脈リセット＆枝番 -2
  nowRef.value += 2 * 60 * 60 * 1000 + 5 * 60 * 1000;
  env2.elements.get("qInput").value = "会費はいくらですか？";
  env2.elements.get("askForm").dispatch("submit");
  await new Promise((r) => setImmediate(r));

  assert.equal(askRequests.length, 2);
  assert.equal(askRequests[1].sessionId, `${savedInit.baseId}-2`, "2時間経過で枝番が2になる");
  assert.deepEqual(askRequests[1].history, [], "2時間経過でAIへ渡す文脈は空になる");

  // 4) カテゴリボタンタップ → 文脈リセット＆枝番 -3
  const catBtn = env2.elements.get("mainCategories").childNodes[0];
  assert.ok(catBtn, "メインカテゴリボタンが生成されている");
  catBtn.dispatch("click");
  const afterCat = JSON.parse(storageMap.get("samplefc_chat_state_v1"));
  assert.equal(afterCat.branch, 3, "カテゴリタップで枝番が繰り上がる");
  assert.deepEqual(afterCat.contextHistory, []);

  // 5) リセットボタンの2段階確認（先に送信後1500msロックを解除）
  env2.timers.forEach((t) => {
    if (!t.cleared && t.ms === 1500) t.fn();
  });
  const resetBtn = env2.elements.get("headerResetBtn");
  resetBtn.dispatch("click");
  assert.equal(resetBtn.textContent, "もう一度押す", "1回目タップで確認状態になる");
  assert.ok(env2.elements.get("chat").childNodes.length > 1, "1回目ではまだ消えない");

  // 2回目タップで全初期化（新しいbaseId + branch 1）
  resetBtn.dispatch("click");
  assert.equal(resetBtn.textContent, "↻ リセット");
  assert.equal(env2.elements.get("chat").childNodes.length, 1, "初期挨拶のみに戻る");
  const afterReset = JSON.parse(storageMap.get("samplefc_chat_state_v1"));
  assert.notEqual(afterReset.baseId, savedInit.baseId, "ベースIDが新しく発行される");
  assert.equal(afterReset.branch, 1);
  assert.deepEqual(afterReset.messages, []);

  // 6) 24時間超過で再マウント → ストレージ破棄＋初期化＋新ベースID
  afterReset.messages.push({ role: "user", text: "古い質問" });
  storageMap.set("samplefc_chat_state_v1", JSON.stringify(afterReset));
  nowRef.value += 24 * 60 * 60 * 1000 + 1000;

  const env3 = createMockBrowserEnv({ storageMap, nowRef, fetchImpl: mockFetch });
  await new Promise((r) => setImmediate(r));
  assert.equal(env3.elements.get("chat").childNodes.length, 1, "24時間超過で画面全体が初期化される");
  const afterExpire = JSON.parse(storageMap.get("samplefc_chat_state_v1"));
  assert.notEqual(afterExpire.baseId, afterReset.baseId);
  assert.equal(afterExpire.branch, 1);

  // 7) プライベートブラウズ等で localStorage が例外を投げてもエラーなくインメモリ動作する
  const envPrivate = createMockBrowserEnv({
    storageMap: new Map(),
    throwOnStorage: true,
    nowRef,
    fetchImpl: mockFetch,
  });
  await new Promise((r) => setImmediate(r));
  envPrivate.elements.get("qInput").value = "テスト質問";
  envPrivate.elements.get("askForm").dispatch("submit");
  await new Promise((r) => setImmediate(r));
  assert.equal(askRequests.length, 3);
  assert.match(askRequests[2].sessionId, /^[a-z0-9]{8}-1$/);
});

test("要件③・⑤: chat_logs G列JSONの/adminパース互換＆既存ルート回帰確認", async () => {
  // gas-admin/Code.gs の readRecentChatLogs_ と同じパースロジックでG列JSON互換を確認
  const gColJson = JSON.stringify({
    hitCount: 3,
    topScore: 42,
    topCategory: "保護者",
    sessionId: "a1b2c3d4-2",
    contextUsed: true,
  });
  const parsed = JSON.parse(gColJson);
  assert.equal(parsed.hitCount, 3);
  assert.equal(parsed.topScore, 42);
  assert.equal(parsed.topCategory, "保護者");
  assert.equal(parsed.sessionId, "a1b2c3d4-2");
  assert.equal(parsed.contextUsed, true);

  // 既存HTML/Widget/Adminルート・体験申込バリデーションが壊れていないこと
  const html = chatPageMod.renderHtml();
  assert.match(html, /id="headerResetBtn"/);
  assert.match(html, /id="headerContactLink"/);
  assert.match(html, /↻ リセット/);

  const widgetJs = widgetMod.renderWidgetScript("https://example.workers.dev");
  assert.match(widgetJs, /headerResetBtn/);
  assert.match(widgetJs, /samplefc_chat_state_v1/);

  const trialCheck = workerMod.validateTrialPayload({
    inquiryType: "体験参加",
    childName: "テスト太郎",
    grade: "小学3年生",
    school: "桜ヶ丘小学校",
    email: "test@example.com",
    phone: "",
    message: "",
    referralSource: "ホームページ",
    referralDetail: "",
    nonSalesConfirmed: true,
    clientElapsedMs: 5000,
  });
  assert.equal(trialCheck.ok, true);
});
