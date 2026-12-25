/**
 * Sample FC チャットログ & 体験・見学申込 専用バックエンド GAS
 * - chat_logs シート：通常チャット・FAQタップの記録（Cloudflare側で事前マスキング済）
 * - trial_requests シート：体験・見学・お問い合わせ申込の記録
 * - purgeExpiredRows()：登録から60日経過した行を両シートから自動削除（毎日トリガー推奨）
 *
 * 【事前設定】
 * プロジェクトの設定 → スクリプトプロパティ に以下を登録すること：
 *   キー：LOG_SECRET   ／ 値：Cloudflare Workers の LOG_SECRET と同じ文字列
 *   キー：NOTIFY_TO    ／ 値：運営側通知先メールアドレス（未設定時は CONFIG.DEFAULT_NOTIFY_TO）
 */

var CONFIG = {
  DEFAULT_NOTIFY_TO: "admin@example.com",
  SENDER_NAME: "Sample FC 事務局",
  SITE_URL: "https://example.com/",
  CONTACT_PAGE_URL: "https://example.com/contact/",
  CHAT_LOG_SHEET: "chat_logs",
  TRIAL_SHEET: "trial_requests",
  RETENTION_DAYS: 60,
  TIMEZONE: "Asia/Tokyo"
};

function getNotifyTo_() {
  var prop = PropertiesService.getScriptProperties().getProperty("NOTIFY_TO");
  return prop && String(prop).trim() ? String(prop).trim() : CONFIG.DEFAULT_NOTIFY_TO;
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonOut_({ ok: false, error: "empty body" });
    }

    var data = JSON.parse(e.postData.contents);
    var expectedSecret = PropertiesService.getScriptProperties().getProperty("LOG_SECRET");

    if (expectedSecret && String(data.secret || "") !== String(expectedSecret)) {
      return jsonOut_({ ok: false, error: "unauthorized" });
    }

    if (data.action === "trial") {
      return handleTrialRequest_(data);
    }

    return handleChatLog_(data);
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

/**
 * 通常の質問ログ・FAQタップログ記録（chat_logs）
 */
function handleChatLog_(data) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(CONFIG.CHAT_LOG_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.CHAT_LOG_SHEET);
    sheet.appendRow([
      "記録日時",
      "種別",
      "質問",
      "回答",
      "一致FAQ",
      "連絡先案内あり",
      "備考/JSON"
    ]);
    sheet.setFrozenRows(1);
  }

  var now = new Date();
  var timestamp = Utilities.formatDate(now, CONFIG.TIMEZONE, "yyyy/MM/dd HH:mm:ss");

  var type = String(data.type || data.mode || data.source || data.action || "ask");
  var question = String(data.question || data.query || data.q || "");
  var answer = String(data.answer || data.reply || data.a || "");
  var matched = String(data.matchedFaq || data.matched || data.faqTitle || data.category || "");
  var hasContact = data.hasContact === true ? "TRUE" : (data.hasContact === false ? "FALSE" : "");

  // 既存 logger.js の独自項目があれば欠損しないよう補足欄に格納（secret は除外）
  var extra = {};
  var knownKeys = {
    secret: 1, action: 1, type: 1, mode: 1, source: 1,
    question: 1, query: 1, q: 1, answer: 1, reply: 1, a: 1,
    matchedFaq: 1, matched: 1, faqTitle: 1, category: 1, hasContact: 1
  };
  Object.keys(data).forEach(function (k) {
    if (!knownKeys[k]) extra[k] = data[k];
  });
  var extraStr = Object.keys(extra).length > 0 ? JSON.stringify(extra) : "";

  sheet.appendRow([
    timestamp,
    type,
    question,
    answer,
    matched,
    hasContact,
    extraStr
  ]);

  return jsonOut_({ ok: true, sheet: CONFIG.CHAT_LOG_SHEET, timestamp: timestamp });
}

/**
 * 体験・見学・お問い合わせ申込処理（trial_requests）
 * - Workers AI・マスキングを通さない別ルート
 * - スプレッドシート保存 → 運営側通知メール → 申込者本人への控えメール
 */
function handleTrialRequest_(data) {
  var inquiryType = String(data.inquiryType || "").trim();
  var childName = String(data.childName || "").trim();
  var grade = String(data.grade || "").trim();
  var school = String(data.school || "").trim();
  var email = String(data.email || "").trim();
  var phone = String(data.phone || "").trim();
  var message = String(data.message || "").trim();
  var referral = String(data.referralSource || data.referral || "").trim();
  var referralDetail = String(data.referralDetail || "").trim();
  var nonSalesConfirmed = data.nonSalesConfirmed === true;

  if (!nonSalesConfirmed) {
    return jsonOut_({ ok: false, error: "営業・勧誘目的ではないことの確認が必要です。" });
  }
  if (!inquiryType || !childName || !grade || !school || !email || !referral) {
    return jsonOut_({ ok: false, error: "必須項目が不足しています。" });
  }

  var now = new Date();
  var timestamp = Utilities.formatDate(now, CONFIG.TIMEZONE, "yyyy/MM/dd HH:mm:ss");
  var mailTimestamp = Utilities.formatDate(now, CONFIG.TIMEZONE, "yyyy-MM-dd HH:mm:ss") + " JST";

  // 1. trial_requests シートへ保存
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(CONFIG.TRIAL_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.TRIAL_SHEET);
    sheet.appendRow([
      "受付日時",
      "お問い合わせ内容",
      "お子様の名前",
      "学年",
      "在籍小学校・幼稚園・保育園など",
      "メールアドレス",
      "電話番号",
      "体験の希望日・お問い合わせ",
      "HPを知ったきっかけ",
      "関係者名・その他詳細",
      "メール送信結果"
    ]);
    sheet.setFrozenRows(1);
  }

  // 2. MailApp 残枠チェック（運営宛＋本人控え＝2宛先必要）
  var remainingQuota = MailApp.getRemainingDailyQuota();
  var mailStatus = "送信済";

  var mailFields = {
    inquiryType: inquiryType,
    childName: childName,
    grade: grade,
    school: school,
    email: email,
    phone: phone,
    message: message,
    referral: referral,
    referralDetail: referralDetail,
    mailTimestamp: mailTimestamp
  };

  if (remainingQuota < 2) {
    mailStatus = "残枠不足のため未送信(残:" + remainingQuota + ")";
  } else {
    var notifyTo = getNotifyTo_();
    // 運営側通知メール
    var adminMail = buildAdminTrialMail_(mailFields);
    MailApp.sendEmail({
      to: notifyTo,
      replyTo: email,
      subject: adminMail.subject,
      body: adminMail.body,
      name: CONFIG.SENDER_NAME
    });

    // 申込者本人への控えメール（申込内容セクションを運営宛と同形式に統一）
    var userMail = buildUserTrialMail_(mailFields);
    MailApp.sendEmail({
      to: email,
      replyTo: notifyTo,
      subject: userMail.subject,
      body: userMail.body,
      name: CONFIG.SENDER_NAME
    });
  }

  sheet.appendRow([
    timestamp,
    inquiryType,
    childName,
    grade,
    school,
    email,
    phone,
    message,
    referral,
    referralDetail,
    mailStatus
  ]);

  if (remainingQuota < 2) {
    return jsonOut_({
      ok: false,
      error: "本日のメール送信上限に達しているため受付メールを送信できませんでした。お手数ですがホームページのお問い合わせページよりご連絡ください。"
    });
  }

  return jsonOut_({ ok: true, timestamp: timestamp });
}

/**
 * 登録から60日経過した行を chat_logs / trial_requests の両方から自動削除
 * ※GASのトリガー画面から「時間主導型 → 日付ベースのタイマー（毎日 午前3時〜4時など）」で設定
 */
function purgeExpiredRows() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - CONFIG.RETENTION_DAYS);

  [CONFIG.CHAT_LOG_SHEET, CONFIG.TRIAL_SHEET].forEach(function (sheetName) {
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) return;

    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) return;

    var values = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    // 行ズレを防ぐため下から削除
    for (var i = values.length - 1; i >= 0; i--) {
      var cell = values[i][0];
      if (!cell) continue;

      var rowDate = cell instanceof Date ? cell : new Date(String(cell));
      if (!isNaN(rowDate.getTime()) && rowDate < cutoff) {
        sheet.deleteRow(i + 2);
      }
    }
  });
}

/**
 * 申込内容セクション（運営宛・本人控え共通）を構築する
 * 形式：■項目名 + 改行 + 回答 + 空行 + -----
 */
function buildTrialDetailSections_(fields) {
  var items = [
    ["名前（※お子様の名前）", fields.childName],
    ["学年", fields.grade],
    ["在籍小学校、幼稚園、保育園など", fields.school],
    ["メールアドレス", fields.email],
    ["電話番号（任意）", fields.phone || "（未入力）"],
    ["お問い合わせ内容", fields.inquiryType],
    ["体験の希望日、その他お問い合わせなど", fields.message || "（未入力）"],
    ["Sample FCのホームページはどこで知りましたか", fields.referral],
    ["当クラブ関係者から教えてもらった場合（紹介者名／その他の内容）", fields.referralDetail || "（未入力）"]
  ];

  return items.map(function (pair) {
    return "■" + pair[0] + "\n" + pair[1] + "\n\n-----";
  }).join("\n");
}

/**
 * 運営宛通知メールの件名・本文を構築する（Jimdo公式フォーム準拠）
 */
function buildAdminTrialMail_(fields) {
  var subject = "新しいメッセージ " + CONFIG.CONTACT_PAGE_URL;
  var body = [
    "あなたのホームページ「" + CONFIG.SITE_URL + "（AI質問チャット）」に新しいメッセージが届きました。",
    "----------------------------------------",
    buildTrialDetailSections_(fields),
    "この訪問者はプライバシーポリシーに同意しました。",
    "メッセージ送信日時：" + fields.mailTimestamp
  ].join("\n");

  return { subject: subject, body: body };
}

/**
 * 申込者本人宛の控えメールの件名・本文を構築する
 */
function buildUserTrialMail_(fields) {
  var subject = "【Sample FC】" + fields.inquiryType + "のお申し込みを受け付けました（控え）";
  var body = [
    fields.childName + " 様（保護者様）",
    "",
    "この度は Sample FC へお問い合わせいただき、ありがとうございます。",
    "以下の内容でお申し込みを受け付けました。",
    "",
    "担当の者より、原則メールにてご連絡させていただきます。",
    "今しばらくお待ちください。",
    "",
    "----------------------------------------",
    buildTrialDetailSections_(fields),
    "受付日時：" + fields.mailTimestamp,
    "",
    "※本メールは送信専用システムより自動送信されています。",
    "※お心当たりがない場合は、お手数ですが本メールまでご連絡ください。",
    "",
    "----------------------------------------",
    "Sample FC 事務局",
    CONFIG.SITE_URL,
    "----------------------------------------"
  ].join("\n");

  return { subject: subject, body: body };
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}