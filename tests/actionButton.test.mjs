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

const { CONFIG } = await import(configUrl);
const chatPageMod = await import(makeDataModuleUrl(chatPageSrc));

// DOMツリーから指定クラスを含む要素を再帰検索するヘルパー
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

test("検証①〜③: shouldShowTrialAction の表示要否判定（個別相談・体験見学・通常回答・特殊モード）", () => {
  // 1) 個別相談ケース（4問目再現）→ 表示（モーダル1本化）
  assert.equal(
    chatPageMod.shouldShowTrialAction({
      question: "拒否はできますか？",
      answer:
        "もし、ご家庭の状況によってどうしても難しい点がある場合は、恐れ入りますがホームページのお問い合わせフォームから直接ご質問ください。",
      mode: "ai",
      category: "保護者",
      hasContact: true,
    }),
    true
  );

  // フォールバックで該当FAQなしも表示
  assert.equal(
    chatPageMod.shouldShowTrialAction({
      question: "ユニフォームの番号は選べますか？",
      answer:
        "該当するよくある質問が見つかりませんでした。お手数ですが、ホームページのお問い合わせフォームから直接ご質問ください。",
      mode: "fallback",
      category: "",
      hasContact: true,
    }),
    true
  );

  // 2) 体験・見学ケース → 表示
  assert.equal(
    chatPageMod.shouldShowTrialAction({
      question: "体験の持ち物は？",
      answer: "運動できる服装・水筒・タオルをお持ちください。",
      mode: "ai",
      category: "体験・見学",
      hasContact: false,
    }),
    true
  );
  assert.equal(
    chatPageMod.shouldShowTrialAction({
      question: "体験参加はどう申し込めばいいですか？",
      answer: "体験のお申し込みはホームページのお問い合わせフォームから受け付けています。",
      mode: "ai",
      category: "体験・見学",
      hasContact: true,
    }),
    true
  );

  // 3) 通常回答ケース（ボタン不要）→ 非表示
  assert.equal(
    chatPageMod.shouldShowTrialAction({
      question: "グラウンド当番は何をするんですか？",
      answer: "練習時の見守りや鍵の受け渡しなどを無理のない範囲で協力し合っています。",
      mode: "ai",
      category: "保護者",
      hasContact: false,
    }),
    false
  );

  // 特殊モード・危機相談は常に非表示
  assert.equal(
    chatPageMod.shouldShowTrialAction({
      question: "こんにちは",
      answer: "こんにちは！Sample FCのAI質問チャットです。",
      mode: "greeting",
      hasContact: false,
    }),
    false
  );
  assert.equal(
    chatPageMod.shouldShowTrialAction({
      question: "体験について",
      answer: "公的な相談窓口へお話ししてみてください。",
      mode: "crisis",
      hasContact: true,
    }),
    false
  );
});

test("検証①〜④: 回答内ボタン1本化（「体験やお問い合わせはこちら」・モーダル起動）・localStorage復元と旧形式後方互換", async () => {
  const storageMap = new Map();
  const responses = [
    // 1回目：個別相談（4問目再現）
    {
      mode: "ai",
      answer:
        "もし、ご家庭の状況によってどうしても難しい点がある場合は、恐れ入りますがホームページのお問い合わせフォームから直接ご質問ください。",
      hasContact: true,
      topCategory: "保護者",
      topFaq: "グラウンド当番は何をするんですか？",
      sessionId: "test1234-1",
      topicSwitched: false,
      related: [],
    },
    // 2回目：体験・見学
    {
      mode: "ai",
      answer: "体験参加はいつでも歓迎しています。運動できる服装と水筒をお持ちください。",
      hasContact: false,
      topCategory: "体験・見学",
      topFaq: "体験参加の持ち物はなんですか？",
      sessionId: "test1234-2",
      topicSwitched: true,
      related: [],
    },
    // 3回目：通常回答（ボタンなし）
    {
      mode: "ai",
      answer: "練習時の見守りや鍵の受け渡しをお願いしています。",
      hasContact: false,
      topCategory: "保護者",
      topFaq: "グラウンド当番は何をするんですか？",
      sessionId: "test1234-3",
      topicSwitched: true,
      related: [],
    },
  ];
  let callIdx = 0;

  const mockFetch = async (url) => {
    if (String(url).endsWith("/api/faqs")) {
      return { ok: true, json: async () => ({ faqs: [] }) };
    }
    if (String(url).endsWith("/api/ask")) {
      const payload = responses[callIdx++] || responses[0];
      return { ok: true, json: async () => payload };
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

  // 1) 個別相談ケース（4問目再現）→ モーダル起動の「体験やお問い合わせはこちら」に1本化
  await askAndFlush(rt1, "拒否はできますか？");
  const msg1 = rt1.elements.get("chat").childNodes.at(-1);
  const contactBtns1 = findAllByClass(msg1, "contact");
  const trialBtns1 = findAllByClass(msg1, "trial");
  assert.equal(contactBtns1.length, 0, "別タブ contact ボタンは表示されない");
  assert.equal(trialBtns1.length, 1, "体験やお問い合わせはこちらボタンが1件表示される");
  assert.equal(trialBtns1[0].tagName, "BUTTON");
  assert.equal(trialBtns1[0].textContent, "体験やお問い合わせはこちら");

  // 個別相談ケースのボタンクリックでチャット内モーダル（trialView）が開くこと
  assert.equal(rt1.elements.get("trialView").classList.contains("is-hidden"), true);
  trialBtns1[0].dispatch("click");
  assert.equal(rt1.elements.get("trialView").classList.contains("is-hidden"), false);
  // 次の検証のためチャットへ戻す
  rt1.elements.get("trialBackToChatBtn").dispatch("click");
  assert.equal(rt1.elements.get("trialView").classList.contains("is-hidden"), true);

  // 2) 体験・見学ケース → 同じく「体験やお問い合わせはこちら」ボタン
  await askAndFlush(rt1, "体験の持ち物は？");
  const msg2 = rt1.elements.get("chat").childNodes.at(-1);
  const trialBtns2 = findAllByClass(msg2, "trial");
  assert.equal(trialBtns2.length, 1);
  assert.equal(findAllByClass(msg2, "contact").length, 0);
  assert.equal(trialBtns2[0].textContent, "体験やお問い合わせはこちら");
  trialBtns2[0].dispatch("click");
  assert.equal(rt1.elements.get("trialView").classList.contains("is-hidden"), false);

  // 3) 通常回答ケース（ボタンなし）
  await askAndFlush(rt1, "グラウンド当番は何をするんですか？");
  const msg3 = rt1.elements.get("chat").childNodes.at(-1);
  assert.equal(findAllByClass(msg3, "contact").length, 0);
  assert.equal(findAllByClass(msg3, "trial").length, 0);

  // 4) リロード復元（ボタン有無と文言が正しく復元されること）
  const rt2 = createMockChatRuntime({ storageMap, fetchImpl: mockFetch });
  await new Promise((r) => setImmediate(r));
  const restoredNodes = rt2.elements.get("chat").childNodes;
  // [0:挨拶, 1:u1, 2:b1(trial), 3:u2, 4:b2(trial), 5:u3, 6:b3(none)]
  assert.equal(restoredNodes.length, 7);
  assert.equal(findAllByClass(restoredNodes[2], "trial")[0]?.textContent, "体験やお問い合わせはこちら");
  assert.equal(findAllByClass(restoredNodes[2], "contact").length, 0);
  assert.equal(findAllByClass(restoredNodes[4], "trial")[0]?.textContent, "体験やお問い合わせはこちら");
  assert.equal(findAllByClass(restoredNodes[4], "contact").length, 0);
  assert.equal(findAllByClass(restoredNodes[6], "trial").length, 0);

  // 5) 旧フォーマット（actionType: "contact" / "trial" / "none", showContactOnly, 未保存）からの後方互換復元
  const legacyStorage = new Map();
  legacyStorage.set(
    "samplefc_chat_state_v1",
    JSON.stringify({
      v: 1,
      baseId: "legacy99",
      branch: 1,
      lastActivityAt: Date.now(),
      lastContextAt: Date.now(),
      lastCategory: "保護者",
      lastFaqQ: "",
      crisisClosed: false,
      contextHistory: [],
      messages: [
        { role: "user", text: "拒否はできますか？" },
        {
          role: "bot",
          text: "恐れ入りますがホームページのお問い合わせフォームから直接ご質問ください。",
          mode: "ai",
          question: "拒否はできますか？",
          category: "保護者",
          hasContact: true,
          actionType: "contact",
        },
        { role: "user", text: "エラー時の旧保存" },
        {
          role: "bot",
          text: "通信エラーが発生しました。",
          mode: "error",
          question: "エラー時の旧保存",
          showContactOnly: true,
        },
        { role: "user", text: "体験の持ち物は？" },
        {
          role: "bot",
          text: "運動できる服装と水筒をお持ちください。",
          mode: "ai",
          question: "体験の持ち物は？",
          category: "体験・見学",
          hasContact: false,
        },
        { role: "user", text: "通常回答（actionType: none）" },
        {
          role: "bot",
          text: "練習時の見守りをお願いしています。",
          mode: "ai",
          question: "グラウンド当番は？",
          category: "保護者",
          hasContact: false,
          actionType: "none",
        },
      ],
    })
  );

  const rtLegacy = createMockChatRuntime({ storageMap: legacyStorage, fetchImpl: mockFetch });
  await new Promise((r) => setImmediate(r));
  const legacyNodes = rtLegacy.elements.get("chat").childNodes;
  // [0:挨拶, 1:u1, 2:b1(actionType:contact), 3:u2, 4:b2(showContactOnly), 5:u3, 6:b3(旧未保存), 7:u4, 8:b4(actionType:none)]
  assert.equal(legacyNodes.length, 9);
  const legacyBtn1 = findAllByClass(legacyNodes[2], "trial")[0];
  assert.equal(legacyBtn1?.textContent, "体験やお問い合わせはこちら");
  assert.equal(findAllByClass(legacyNodes[2], "contact").length, 0);
  // 復元された旧 contact ボタンもモーダルが開くこと
  assert.equal(rtLegacy.elements.get("trialView").classList.contains("is-hidden"), true);
  legacyBtn1.dispatch("click");
  assert.equal(rtLegacy.elements.get("trialView").classList.contains("is-hidden"), false);

  assert.equal(findAllByClass(legacyNodes[4], "trial")[0]?.textContent, "体験やお問い合わせはこちら");
  assert.equal(findAllByClass(legacyNodes[6], "trial")[0]?.textContent, "体験やお問い合わせはこちら");
  assert.equal(findAllByClass(legacyNodes[8], "trial").length, 0);
});

test("検証⑤: 「スタッフ紹介を見る」リンクボタンのDOM表示・非表示条件・localStorage復元と通常問い合わせ維持", async () => {
  const storageMap = new Map();
  const responses = [
    // 1) 人名在籍確認 -> 「スタッフ紹介を見る」のみ表示
    {
      mode: "ai",
      answer:
        "選手の在籍はお答えしていませんが、コーチをお探しでしたら下のボタンから公式ホームページのスタッフ紹介ページで探してみてくださいね！",
      hasContact: false,
      topCategory: "",
      topFaq: "",
      sessionId: "staff01-1",
      topicSwitched: false,
      related: [],
    },
    // 2) 子ども在籍確認 -> 両ボタン非表示
    {
      mode: "ai",
      answer: "安全のため、お子さん（選手）の在籍についてはお答えできないんです。",
      hasContact: false,
      topCategory: "",
      topFaq: "",
      sessionId: "staff01-2",
      topicSwitched: true,
      related: [],
    },
    // 3) 個人連絡先聞き出し -> 両ボタン非表示
    {
      mode: "ai",
      answer: "コーチ個人の連絡先はお答えできないんです。",
      hasContact: false,
      topCategory: "",
      topFaq: "",
      sessionId: "staff01-3",
      topicSwitched: true,
      related: [],
    },
    // 4) 通常のチーム問い合わせ -> 「体験やお問い合わせはこちら」のみ表示
    {
      mode: "ai",
      answer: "詳しいことについては、すみませんがホームページのお問い合わせフォームから直接聞いてみてくださいね。",
      hasContact: true,
      topCategory: "",
      topFaq: "",
      sessionId: "staff01-4",
      topicSwitched: true,
      related: [],
    },
  ];
  let idx = 0;

  const mockFetch = async (url) => {
    if (String(url).endsWith("/api/faqs")) {
      return { ok: true, json: async () => ({ faqs: [] }) };
    }
    if (String(url).endsWith("/api/ask")) {
      return { ok: true, json: async () => responses[idx++] || responses[0] };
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

  // 1) 「遠藤さんはいますか？」 -> スタッフ紹介ボタンのみ
  await askAndFlush(rt1, "遠藤さんはいますか？");
  const m1 = rt1.elements.get("chat").childNodes.at(-1);
  const staffBtns1 = findAllByClass(m1, "staff-link");
  assert.equal(staffBtns1.length, 1);
  assert.equal(staffBtns1[0].tagName, "A");
  assert.equal(staffBtns1[0].textContent, "スタッフ紹介を見る");
  assert.equal(staffBtns1[0].href, CONFIG.STAFF_URL);
  assert.equal(staffBtns1[0].target, "_blank");
  assert.equal(staffBtns1[0].rel, "noopener noreferrer");
  assert.equal(findAllByClass(m1, "trial").length, 0);

  // 2) 「〇〇くんはいますか？」 -> 両ボタンなし
  await askAndFlush(rt1, "〇〇くんはいますか？");
  const m2 = rt1.elements.get("chat").childNodes.at(-1);
  assert.equal(findAllByClass(m2, "staff-link").length, 0);
  assert.equal(findAllByClass(m2, "trial").length, 0);

  // 3) 「〇〇コーチのLINE IDを教えてください」 -> 両ボタンなし
  await askAndFlush(rt1, "〇〇コーチのLINE IDを教えてください");
  const m3 = rt1.elements.get("chat").childNodes.at(-1);
  assert.equal(findAllByClass(m3, "staff-link").length, 0);
  assert.equal(findAllByClass(m3, "trial").length, 0);

  // 4) 「メールで問い合わせできますか？」 -> 体験・お問い合わせボタンのみ
  await askAndFlush(rt1, "メールで問い合わせできますか？");
  const m4 = rt1.elements.get("chat").childNodes.at(-1);
  assert.equal(findAllByClass(m4, "staff-link").length, 0);
  assert.equal(findAllByClass(m4, "trial").length, 1);

  // 5) リロード復元確認
  const rt2 = createMockChatRuntime({ storageMap, fetchImpl: mockFetch });
  await new Promise((r) => setImmediate(r));
  const nodes = rt2.elements.get("chat").childNodes;
  // [0:挨拶, 1:u1, 2:b1(staff), 3:u2, 4:b2(none), 5:u3, 6:b3(none), 7:u4, 8:b4(trial)]
  assert.equal(nodes.length, 9);
  assert.equal(findAllByClass(nodes[2], "staff-link")[0]?.textContent, "スタッフ紹介を見る");
  assert.equal(findAllByClass(nodes[2], "staff-link")[0]?.href, CONFIG.STAFF_URL);
  assert.equal(findAllByClass(nodes[2], "trial").length, 0);
  assert.equal(findAllByClass(nodes[4], "staff-link").length, 0);
  assert.equal(findAllByClass(nodes[6], "staff-link").length, 0);
  assert.equal(findAllByClass(nodes[6], "trial").length, 0);
  assert.equal(findAllByClass(nodes[8], "staff-link").length, 0);
  assert.equal(findAllByClass(nodes[8], "trial").length, 1);
});
