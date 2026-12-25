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
const { STYLES } = await import(stylesUrl);
const chatPageMod = await import(makeDataModuleUrl(chatPageSrc));

// ウィザード画面のステップ遷移を検証する簡易DOMランタイム
function createTrialWizardRuntime() {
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
      this._innerHTML = "";
      this.value = "";
      this.checked = false;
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
      return this._innerHTML;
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

  // trialWizardBody の innerHTML 内の要素を疑似的にクエリ可能にする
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

      // id="..." を持つ要素を抽出して簡易オブジェクトを生成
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

      // data-inquiry-type / data-grade / data-referral ボタンを抽出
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
  ];
  const elements = new Map(ids.map((id) => [id, new MockElement("div", id)]));
  const trialBody = new TrialBodyElement();
  elements.set("trialWizardBody", trialBody);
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

  const storageMap = new Map();
  const mockLocalStorage = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k),
  };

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
    fetch: async (url) => {
      if (String(url).endsWith("/api/faqs")) {
        return { ok: true, json: async () => ({ faqs: [] }) };
      }
      return { ok: true, json: async () => ({ ok: true }) };
    },
    requestAnimationFrame: (cb) => cb(),
    setTimeout: () => 1,
    clearTimeout: () => {},
    console,
  };
  sandbox.window = sandbox;
  sandbox.__root = mockRoot;

  vm.runInNewContext(`${chatPageMod.renderChatClientScript()}\nmountSampleFcChat(__root, "");`, sandbox);

  return { elements, trialBody };
}

test("体験申込モーダル Step 6（確認画面）にプライバシーポリシー案内が送信ボタン直上へ表示されること", () => {
  assert.equal(CONFIG.PRIVACY_POLICY_URL, "https://example.com/privacy/");
  assert.match(STYLES, /\.trial-privacy-note\s*\{/);
  assert.match(STYLES, /\.trial-privacy-note a\s*\{/);

  const { elements, trialBody } = createTrialWizardRuntime();

  // ヘッダー「お問い合わせ」クリックで Step 1 を開く
  elements.get("headerContactLink").dispatch("click");
  assert.equal(elements.get("trialView").classList.contains("is-hidden"), false);
  assert.doesNotMatch(trialBody.innerHTML, /trial-privacy-note/, "Step 1 には表示されない");

  // Step 1: 営業否定チェック → 体験入部ボタン押下で Step 2 へ
  const chk = trialBody.querySelector("#trialNonSalesChk");
  chk.checked = true;
  chk.dispatch("change");
  const inquiryBtns = trialBody.querySelectorAll("[data-inquiry-type]");
  const trialBtn = inquiryBtns.find((b) => b.getAttribute("data-inquiry-type") === "体験入部");
  trialBtn.dispatch("click");
  assert.doesNotMatch(trialBody.innerHTML, /trial-privacy-note/, "Step 2 には表示されない");

  // Step 2: 名前・学年・学校を入力して Step 3 へ
  trialBody.querySelector("#trialChildName").value = "みなみ 太郎";
  trialBody.querySelector("#trialSchool").value = "南小学校";
  const gradeBtn = trialBody
    .querySelectorAll("[data-grade]")
    .find((b) => b.getAttribute("data-grade") === "3年生");
  gradeBtn.dispatch("click");
  trialBody.querySelector("#trialStep2Next").dispatch("click");
  assert.doesNotMatch(trialBody.innerHTML, /trial-privacy-note/, "Step 3 には表示されない");

  // Step 3: メールアドレスを入力して Step 4 へ
  trialBody.querySelector("#trialEmail").value = "parent@example.com";
  trialBody.querySelector("#trialStep3Next").dispatch("click");
  assert.doesNotMatch(trialBody.innerHTML, /trial-privacy-note/, "Step 4 には表示されない");

  // Step 4: 任意なのでそのまま Step 5 へ
  trialBody.querySelector("#trialStep4Next").dispatch("click");
  assert.doesNotMatch(trialBody.innerHTML, /trial-privacy-note/, "Step 5 には表示されない");

  // Step 5: 認知経路を選択して Step 6（確認画面）へ
  const refBtn = trialBody
    .querySelectorAll("[data-referral]")
    .find((b) => b.getAttribute("data-referral") === "GoogleやYahoo!などの検索サイトから");
  refBtn.dispatch("click");
  trialBody.querySelector("#trialStep5Next").dispatch("click");

  // Step 6（確認画面）の検証
  const step6Html = trialBody.innerHTML;
  assert.match(step6Html, /入力内容の確認/);
  assert.doesNotMatch(step6Html, /type="checkbox"/, "Step 6 にチェックボックスは設けない");

  const expectedNote =
    '<p class="trial-privacy-note">' +
    '<a href="https://example.com/privacy/" target="_blank" rel="noopener noreferrer">プライバシーポリシー</a>が適用されます。' +
    "</p>";
  assert.ok(step6Html.includes(expectedNote), "Jimdo踏襲のプライバシーポリシー案内と別タブリンクが含まれる");

  const noteIndex = step6Html.indexOf(expectedNote);
  const navIndex = step6Html.indexOf('<div class="trial-nav">');
  const submitIndex = step6Html.indexOf('id="trialSubmitBtn"');
  assert.ok(noteIndex !== -1 && navIndex !== -1 && submitIndex !== -1);
  assert.ok(noteIndex < navIndex && navIndex < submitIndex, "送信ボタン（.trial-nav）のすぐ上に配置される");
});

// 鍵付き専用GAS（gas-log-trial/code.js）をモックGAS環境でロードするヘルパー
function loadTrialGasSandbox({ remainingQuota = 100, secret = "test-secret" } = {}) {
  const sentEmails = [];
  const appendedRows = [];
  const gasSource = fs.readFileSync(path.resolve(rootDir, "gas-log-trial/code.js"), "utf8");

  const mockSheet = {
    appendRow: (row) => appendedRows.push(row),
    setFrozenRows: () => {},
  };

  const sandbox = {
    Date,
    Object,
    String,
    Number,
    Boolean,
    JSON,
    Array,
    RegExp,
    isNaN,
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (k === "LOG_SECRET" ? secret : null),
      }),
    },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({
        getSheetByName: () => mockSheet,
        insertSheet: () => mockSheet,
      }),
    },
    MailApp: {
      getRemainingDailyQuota: () => remainingQuota,
      sendEmail: (opts) => sentEmails.push(opts),
    },
    Utilities: {
      formatDate: (_date, _tz, fmt) => {
        if (fmt === "yyyy/MM/dd HH:mm:ss") return "2026/12/21 22:30:00";
        if (fmt === "yyyy-MM-dd HH:mm:ss") return "2026-12-21 22:30:00";
        return "2026-12-21 22:30:00";
      },
    },
    ContentService: {
      MimeType: { JSON: "application/json" },
      createTextOutput: (text) => ({
        _text: text,
        setMimeType() {
          return this;
        },
        getContent() {
          return this._text;
        },
      }),
    },
  };

  vm.runInNewContext(gasSource, sandbox);
  return { sandbox, sentEmails, appendedRows };
}

test("鍵付き専用GAS: 運営宛・本人控えメールのJimdo準拠フォーマット・Reply-To・未入力表記・個人情報分離を検証", () => {
  const { sandbox, sentEmails, appendedRows } = loadTrialGasSandbox();

  const res = sandbox.doPost({
    postData: {
      contents: JSON.stringify({
        action: "trial",
        secret: "test-secret",
        nonSalesConfirmed: true,
        inquiryType: "体験入部",
        childName: "みなみ 太郎",
        grade: "3年生",
        school: "南小学校",
        email: "parent@example.com",
        phone: "",
        message: "来週土曜日の体験を希望します。",
        referralSource: "当クラブ関係者から教えてもらった",
        referralDetail: "",
        // 仮にチャット履歴が渡されてもメールへ一切含めないこと
        history: [{ role: "user", text: "秘密のチャット内容" }],
      }),
    },
  });

  const body = JSON.parse(res.getContent());
  assert.equal(body.ok, true);
  assert.equal(sentEmails.length, 2, "運営宛と本人控えの2通を送信する");
  assert.equal(appendedRows.length, 1, "trial_requests シートに1行記録する");
  assert.equal(appendedRows[0][0], "2026/12/21 22:30:00", "シートの受付日時形式は従来通り");
  assert.equal(appendedRows[0][10], "送信済");

  // 1) 運営宛メールの検証
  const adminMail = sentEmails[0];
  assert.equal(adminMail.to, "admin@example.com");
  assert.equal(adminMail.replyTo, "parent@example.com", "運営宛Reply-Toに申込者メールが設定される");
  assert.equal(adminMail.subject, "新しいメッセージ https://example.com/contact/");

  const expectedAdminBody = [
    "あなたのホームページ「https://example.com/（AI質問チャット）」に新しいメッセージが届きました。",
    "----------------------------------------",
    "■名前（※お子様の名前）",
    "みなみ 太郎",
    "",
    "-----",
    "■学年",
    "3年生",
    "",
    "-----",
    "■在籍小学校、幼稚園、保育園など",
    "南小学校",
    "",
    "-----",
    "■メールアドレス",
    "parent@example.com",
    "",
    "-----",
    "■電話番号（任意）",
    "（未入力）",
    "",
    "-----",
    "■お問い合わせ内容",
    "体験入部",
    "",
    "-----",
    "■体験の希望日、その他お問い合わせなど",
    "来週土曜日の体験を希望します。",
    "",
    "-----",
    "■Sample FCのホームページはどこで知りましたか",
    "当クラブ関係者から教えてもらった",
    "",
    "-----",
    "■当クラブ関係者から教えてもらった場合（紹介者名／その他の内容）",
    "（未入力）",
    "",
    "-----",
    "この訪問者はプライバシーポリシーに同意しました。",
    "メッセージ送信日時：2026-12-21 22:30:00 JST",
  ].join("\n");
  assert.equal(adminMail.body, expectedAdminBody);
  assert.ok(!adminMail.body.includes("秘密のチャット内容"), "チャット履歴はメールに含まれない");

  // 2) 本人控えメールの検証
  const userMail = sentEmails[1];
  assert.equal(userMail.to, "parent@example.com");
  assert.equal(userMail.replyTo, "admin@example.com");
  assert.equal(userMail.subject, "【Sample FC】体験入部のお申し込みを受け付けました（控え）");
  assert.ok(userMail.body.startsWith("みなみ 太郎 様（保護者様）\n"));
  assert.ok(
    userMail.body.includes(
      [
        "■名前（※お子様の名前）",
        "みなみ 太郎",
        "",
        "-----",
        "■学年",
        "3年生",
      ].join("\n")
    ),
    "本人控えの申込内容セクションが運営宛と同じ■項目名＋-----形式になっている"
  );
  assert.ok(userMail.body.includes("受付日時：2026-12-21 22:30:00 JST"));
  assert.ok(userMail.body.includes("Sample FC 事務局\nhttps://example.com/"));
  assert.ok(!userMail.body.includes("秘密のチャット内容"), "チャット履歴は控えメールにも含まれない");
});

test("鍵付き専用GAS: MailApp残枠不足時は送信を抑止しシートへ未送信記録してエラー返却する", () => {
  const { sandbox, sentEmails, appendedRows } = loadTrialGasSandbox({ remainingQuota: 1 });

  const res = sandbox.doPost({
    postData: {
      contents: JSON.stringify({
        action: "trial",
        secret: "test-secret",
        nonSalesConfirmed: true,
        inquiryType: "練習見学",
        childName: "みなみ 花子",
        grade: "1年生",
        school: "南小学校",
        email: "hanako@example.com",
        referralSource: "Instagramのプロフィールから",
      }),
    },
  });

  const body = JSON.parse(res.getContent());
  assert.equal(body.ok, false);
  assert.equal(sentEmails.length, 0);
  assert.equal(appendedRows.length, 1);
  assert.equal(appendedRows[0][10], "残枠不足のため未送信(残:1)");
});

