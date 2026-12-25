/**
 * Sample FC AI質問チャット FAQ管理専用 独立裏方GAS
 *
 * 【必須スクリプトプロパティ】
 * - ADMIN_GAS_SECRET      : Cloudflare Workers と共有するシークレットトークン
 * - SOURCE_SPREADSHEET_ID : 「Bot用データ」スプレッドシートID（原本・読み書き）
 * - PUBLIC_SPREADSHEET_ID : 「SampleFC_FAQ公開用」スプレッドシートID（同時同期先・書き込み）
 * - LOG_SPREADSHEET_ID    : 「SampleFC_チャットログ・体験申込管理（管理者限定）」スプレッドシートID（chat_logsのみ読み取り専用）
 * - ALLOWED_OTP_EMAILS    : 代替認証メール送信先の許可メールアドレス一覧（カンマ区切り）
 *
 * 【セキュリティ方針】
 * - スプレッドシートID・シークレット・許可メールアドレスはコードへハードコードしない。
 * - ログブック内では「chat_logs」シートのみを参照し、体験申込シート（trial_requests等）には一切アクセスしない。
 * - 公開用FAQシートには A〜D列（4列）のみ同期し、E列（確認メモ）は一切同期しない（残存列もクリアする）。
 */

var SHEET_NAMES = {
  FAQ: "FAQ",
  SYNONYMS: "synonyms",
  HISTORY: "faq_edit_history",
  CHAT_LOGS: "chat_logs",
};

var HISTORY_HEADERS = [
  "操作日時（JST）",
  "操作種別",
  "対象種別",
  "対象行番号",
  "変更前JSON",
  "変更後JSON",
  "操作者",
];

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonOut({ ok: false, code: 400, error: "リクエストボディが空です。" });
    }

    var body = JSON.parse(e.postData.contents);
    var props = PropertiesService.getScriptProperties();
    var expectedSecret = props.getProperty("ADMIN_GAS_SECRET") || "";

    if (!expectedSecret || !timingSafeEqualStr_(String(body.secret || ""), expectedSecret)) {
      return jsonOut({ ok: false, code: 403, error: "認証に失敗しました。" });
    }

    var action = String(body.action || "");
    switch (action) {
      case "get_all":
        return jsonOut(handleGetAll_(props, body));
      case "save_faq":
        return jsonOut(withScriptLock_(function () {
          return handleSaveFaq_(props, body);
        }));
      case "delete_faq":
        return jsonOut(withScriptLock_(function () {
          return handleDeleteFaq_(props, body);
        }));
      case "save_synonym":
        return jsonOut(withScriptLock_(function () {
          return handleSaveSynonym_(props, body);
        }));
      case "delete_synonym":
        return jsonOut(withScriptLock_(function () {
          return handleDeleteSynonym_(props, body);
        }));
      case "send_otp_email":
        return jsonOut(handleSendOtpEmail_(props, body));
      default:
        return jsonOut({ ok: false, code: 400, error: "不明なアクションです: " + action });
    }
  } catch (err) {
    return jsonOut({
      ok: false,
      code: 500,
      error: "GAS処理中にエラーが発生しました: " + (err && err.message ? err.message : String(err)),
    });
  }
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

// 定数時間文字列比較
function timingSafeEqualStr_(a, b) {
  var sa = String(a || "");
  var sb = String(b || "");
  var maxLen = Math.max(sa.length, sb.length);
  var diff = sa.length ^ sb.length;
  for (var i = 0; i < maxLen; i++) {
    var ca = i < sa.length ? sa.charCodeAt(i) : 0;
    var cb = i < sb.length ? sb.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

// 排他制御ラッパー
function withScriptLock_(fn) {
  var lock = LockService.getScriptLock();
  var acquired = lock.tryLock(15000);
  if (!acquired) {
    return {
      ok: false,
      code: 409,
      conflict: true,
      error: "他の更新処理が実行中です。数秒後に再度お試しください。",
    };
  }
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function getRequiredProp_(props, key) {
  var val = String(props.getProperty(key) || "").trim();
  if (!val) {
    throw new Error("スクリプトプロパティが未設定です: " + key);
  }
  return val;
}

function nowJstString_() {
  return Utilities.formatDate(new Date(), "Asia/Tokyo", "yyyy/MM/dd HH:mm:ss");
}

function cellStr_(val) {
  if (val === null || val === undefined) return "";
  return String(val).trim();
}

// === データ取得（FAQ・類義語・直近chat_logs 50件） ===
function handleGetAll_(props, body) {
  var sourceSs = SpreadsheetApp.openById(getRequiredProp_(props, "SOURCE_SPREADSHEET_ID"));
  var faqSheet = sourceSs.getSheetByName(SHEET_NAMES.FAQ);
  var synSheet = sourceSs.getSheetByName(SHEET_NAMES.SYNONYMS);

  if (!faqSheet) throw new Error("原本ブックに FAQ シートが見つかりません。");
  if (!synSheet) throw new Error("原本ブックに synonyms シートが見つかりません。");

  var faqs = readFaqs_(faqSheet);
  var synonyms = readSynonyms_(synSheet);

  var logLimit = Math.min(Math.max(Number(body.logLimit) || 50, 1), 50);
  var chatLogs = readRecentChatLogs_(props, logLimit);

  return {
    ok: true,
    faqs: faqs,
    synonyms: synonyms,
    chatLogs: chatLogs,
    fetchedAt: nowJstString_(),
  };
}

function readFaqs_(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  var values = sheet.getRange(2, 1, lastRow - 1, 5).getValues();
  var list = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var category = cellStr_(row[0]);
    var question = cellStr_(row[1]);
    var answer = cellStr_(row[2]);
    var keywords = cellStr_(row[3]);
    var note = cellStr_(row[4]);
    if (!category && !question && !answer && !keywords && !note) continue;
    list.push({
      rowNumber: i + 2,
      category: category,
      question: question,
      answer: answer,
      keywords: keywords,
      note: note,
    });
  }
  return list;
}

function readSynonyms_(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  var values = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
  var list = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var groupName = cellStr_(row[0]);
    var words = cellStr_(row[1]);
    if (!groupName && !words) continue;
    list.push({
      rowNumber: i + 2,
      groupName: groupName,
      words: words,
    });
  }
  return list;
}

// ログブックからは「chat_logs」シートのみ読み取り専用で参照する（体験申込シート等へは一切触れない）
function readRecentChatLogs_(props, limit) {
  var logBookId = String(props.getProperty("LOG_SPREADSHEET_ID") || "").trim();
  if (!logBookId) return [];

  var logSs = SpreadsheetApp.openById(logBookId);
  var logSheet = logSs.getSheetByName(SHEET_NAMES.CHAT_LOGS);
  if (!logSheet) return [];

  var lastRow = logSheet.getLastRow();
  if (lastRow < 2) return [];

  var startRow = Math.max(2, lastRow - limit + 1);
  var numRows = lastRow - startRow + 1;
  var values = logSheet.getRange(startRow, 1, numRows, 7).getValues();

  var result = [];
  // 末尾から新しい順（降順）に格納
  for (var i = values.length - 1; i >= 0; i--) {
    var row = values[i];
    var rawTime = row[0];
    var timestamp =
      rawTime instanceof Date
        ? Utilities.formatDate(rawTime, "Asia/Tokyo", "yyyy/MM/dd HH:mm:ss")
        : cellStr_(rawTime);
    var mode = cellStr_(row[1]);
    var question = cellStr_(row[2]);
    var answer = cellStr_(row[3]);
    var matchedFaq = cellStr_(row[4]);
    var rawContact = row[5];
    var hasContact =
      rawContact === true || String(rawContact || "").trim().toUpperCase() === "TRUE";
    var rawMeta = cellStr_(row[6]);

    var hitCount = null;
    var topScore = null;
    var topCategory = "";
    if (rawMeta) {
      try {
        var parsed = JSON.parse(rawMeta);
        if (parsed && typeof parsed === "object") {
          if (typeof parsed.hitCount === "number") hitCount = parsed.hitCount;
          if (typeof parsed.topScore === "number") topScore = parsed.topScore;
          if (parsed.topCategory) topCategory = String(parsed.topCategory);
        }
      } catch (_) {
        // 旧形式やプレーンテキスト備考の場合はそのまま無視して安全に継続
      }
    }

    result.push({
      rowNumber: startRow + i,
      timestamp: timestamp,
      mode: mode,
      question: question,
      answer: answer,
      matchedFaq: matchedFaq,
      hasContact: hasContact,
      hitCount: hitCount,
      topScore: topScore,
      topCategory: topCategory,
    });
  }
  return result;
}

// === 履歴シート（faq_edit_history）自動作成＆先行追記 ===
function appendEditHistory_(sourceSs, opType, targetType, rowNumber, beforeObj, afterObj, operator) {
  var sheet = sourceSs.getSheetByName(SHEET_NAMES.HISTORY);
  if (!sheet) {
    sheet = sourceSs.insertSheet(SHEET_NAMES.HISTORY);
    sheet.getRange(1, 1, 1, HISTORY_HEADERS.length).setValues([HISTORY_HEADERS]);
    sheet.setFrozenRows(1);
  } else if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HISTORY_HEADERS.length).setValues([HISTORY_HEADERS]);
  }

  var row = [
    nowJstString_(),
    opType,
    targetType,
    rowNumber || "",
    beforeObj ? JSON.stringify(beforeObj) : "",
    afterObj ? JSON.stringify(afterObj) : "",
    String(operator || "admin"),
  ];
  sheet.appendRow(row);
  SpreadsheetApp.flush();
}

// === 公開用スプレッドシート同時同期 ===
// FAQ：A〜D列（4列）のみ同期し、E列（確認メモ）等は一切同期しない（残存列もクリア）
function syncPublicFaqSheet_(sourceSs, publicSs) {
  var srcSheet = sourceSs.getSheetByName(SHEET_NAMES.FAQ);
  var pubSheet = publicSs.getSheetByName(SHEET_NAMES.FAQ);
  if (!srcSheet || !pubSheet) {
    throw new Error("同期対象の FAQ シートが見つかりません。");
  }

  var lastRow = srcSheet.getLastRow();
  var outRows = [];
  if (lastRow >= 1) {
    var srcValues = srcSheet.getRange(1, 1, lastRow, 4).getValues();
    for (var i = 0; i < srcValues.length; i++) {
      outRows.push([
        srcValues[i][0],
        srcValues[i][1],
        srcValues[i][2],
        srcValues[i][3],
      ]);
    }
  }

  // 既存E列（確認メモ）等を含めシート全体をクリアしてから A〜D列のみ書き込む
  pubSheet.clearContents();
  if (outRows.length > 0) {
    pubSheet.getRange(1, 1, outRows.length, 4).setValues(outRows);
  }
  SpreadsheetApp.flush();
}

function syncPublicSynonymsSheet_(sourceSs, publicSs) {
  var srcSheet = sourceSs.getSheetByName(SHEET_NAMES.SYNONYMS);
  var pubSheet = publicSs.getSheetByName(SHEET_NAMES.SYNONYMS);
  if (!srcSheet || !pubSheet) {
    throw new Error("同期対象の synonyms シートが見つかりません。");
  }

  var lastRow = srcSheet.getLastRow();
  var outRows = [];
  if (lastRow >= 1) {
    var srcValues = srcSheet.getRange(1, 1, lastRow, 2).getValues();
    for (var i = 0; i < srcValues.length; i++) {
      outRows.push([srcValues[i][0], srcValues[i][1]]);
    }
  }

  pubSheet.clearContents();
  if (outRows.length > 0) {
    pubSheet.getRange(1, 1, outRows.length, 2).setValues(outRows);
  }
  SpreadsheetApp.flush();
}

// === FAQ 保存（新規・更新） ===
function handleSaveFaq_(props, body) {
  var item = body.item || {};
  var afterObj = {
    category: cellStr_(item.category),
    question: cellStr_(item.question),
    answer: cellStr_(item.answer),
    keywords: cellStr_(item.keywords),
    note: cellStr_(item.note),
  };
  if (!afterObj.category || !afterObj.question || !afterObj.answer) {
    return { ok: false, code: 400, error: "カテゴリ・想定質問・回答は必須です。" };
  }

  var sourceSs = SpreadsheetApp.openById(getRequiredProp_(props, "SOURCE_SPREADSHEET_ID"));
  var publicSs = SpreadsheetApp.openById(getRequiredProp_(props, "PUBLIC_SPREADSHEET_ID"));
  var faqSheet = sourceSs.getSheetByName(SHEET_NAMES.FAQ);
  if (!faqSheet) throw new Error("原本ブックに FAQ シートが見つかりません。");

  var operator = String(body.operator || "admin");
  var rowNumber = body.rowNumber ? Number(body.rowNumber) : null;

  if (rowNumber) {
    // 編集（楽観ロック確認）
    var lastRow = faqSheet.getLastRow();
    if (rowNumber < 2 || rowNumber > lastRow) {
      return {
        ok: false,
        code: 409,
        conflict: true,
        error: "対象行が見つかりません。他の操作で行が変更された可能性があります。再読み込みしてください。",
      };
    }
    var cur = faqSheet.getRange(rowNumber, 1, 1, 5).getValues()[0];
    var currentObj = {
      category: cellStr_(cur[0]),
      question: cellStr_(cur[1]),
      answer: cellStr_(cur[2]),
      keywords: cellStr_(cur[3]),
      note: cellStr_(cur[4]),
    };
    if (!faqEquals_(currentObj, body.expectedBefore)) {
      return {
        ok: false,
        code: 409,
        conflict: true,
        error: "他の端末またはスプレッドシート上で先に更新されています。最新データを再読み込みしてから再度編集してください。",
      };
    }

    // 先に履歴へ退避（失敗時は本体を更新しない）
    appendEditHistory_(sourceSs, "UPDATE", "FAQ", rowNumber, currentObj, afterObj, operator);

    faqSheet
      .getRange(rowNumber, 1, 1, 5)
      .setValues([[afterObj.category, afterObj.question, afterObj.answer, afterObj.keywords, afterObj.note]]);
    SpreadsheetApp.flush();

    syncPublicFaqSheet_(sourceSs, publicSs);
    return { ok: true, rowNumber: rowNumber };
  }

  // 新規作成
  var newRowNumber = Math.max(2, faqSheet.getLastRow() + 1);
  appendEditHistory_(sourceSs, "CREATE", "FAQ", newRowNumber, null, afterObj, operator);

  faqSheet
    .getRange(newRowNumber, 1, 1, 5)
    .setValues([[afterObj.category, afterObj.question, afterObj.answer, afterObj.keywords, afterObj.note]]);
  SpreadsheetApp.flush();

  syncPublicFaqSheet_(sourceSs, publicSs);
  return { ok: true, rowNumber: newRowNumber };
}

// === FAQ 削除 ===
function handleDeleteFaq_(props, body) {
  var rowNumber = Number(body.rowNumber);
  if (!rowNumber || rowNumber < 2) {
    return { ok: false, code: 400, error: "不正な行番号です。" };
  }

  var sourceSs = SpreadsheetApp.openById(getRequiredProp_(props, "SOURCE_SPREADSHEET_ID"));
  var publicSs = SpreadsheetApp.openById(getRequiredProp_(props, "PUBLIC_SPREADSHEET_ID"));
  var faqSheet = sourceSs.getSheetByName(SHEET_NAMES.FAQ);
  if (!faqSheet) throw new Error("原本ブックに FAQ シートが見つかりません。");

  if (rowNumber > faqSheet.getLastRow()) {
    return {
      ok: false,
      code: 409,
      conflict: true,
      error: "対象行が見つかりません。既に削除または変更されています。",
    };
  }

  var cur = faqSheet.getRange(rowNumber, 1, 1, 5).getValues()[0];
  var currentObj = {
    category: cellStr_(cur[0]),
    question: cellStr_(cur[1]),
    answer: cellStr_(cur[2]),
    keywords: cellStr_(cur[3]),
    note: cellStr_(cur[4]),
  };
  if (!faqEquals_(currentObj, body.expectedBefore)) {
    return {
      ok: false,
      code: 409,
      conflict: true,
      error: "他の端末またはスプレッドシート上で先に変更されています。再読み込みしてから再度操作してください。",
    };
  }

  var operator = String(body.operator || "admin");
  // 先に履歴へ退避（失敗時は削除しない）
  appendEditHistory_(sourceSs, "DELETE", "FAQ", rowNumber, currentObj, null, operator);

  faqSheet.deleteRow(rowNumber);
  SpreadsheetApp.flush();

  syncPublicFaqSheet_(sourceSs, publicSs);
  return { ok: true };
}

function faqEquals_(a, b) {
  if (!a || !b) return false;
  return (
    cellStr_(a.category) === cellStr_(b.category) &&
    cellStr_(a.question) === cellStr_(b.question) &&
    cellStr_(a.answer) === cellStr_(b.answer) &&
    cellStr_(a.keywords) === cellStr_(b.keywords) &&
    cellStr_(a.note) === cellStr_(b.note)
  );
}

// === 類義語 保存（新規・更新） ===
function handleSaveSynonym_(props, body) {
  var item = body.item || {};
  var afterObj = {
    groupName: cellStr_(item.groupName),
    words: cellStr_(item.words),
  };
  if (!afterObj.groupName || !afterObj.words) {
    return { ok: false, code: 400, error: "グループ名と類義語リストは必須です。" };
  }

  var sourceSs = SpreadsheetApp.openById(getRequiredProp_(props, "SOURCE_SPREADSHEET_ID"));
  var publicSs = SpreadsheetApp.openById(getRequiredProp_(props, "PUBLIC_SPREADSHEET_ID"));
  var synSheet = sourceSs.getSheetByName(SHEET_NAMES.SYNONYMS);
  if (!synSheet) throw new Error("原本ブックに synonyms シートが見つかりません。");

  var operator = String(body.operator || "admin");
  var rowNumber = body.rowNumber ? Number(body.rowNumber) : null;

  if (rowNumber) {
    if (rowNumber < 2 || rowNumber > synSheet.getLastRow()) {
      return {
        ok: false,
        code: 409,
        conflict: true,
        error: "対象行が見つかりません。最新データを再読み込みしてください。",
      };
    }
    var cur = synSheet.getRange(rowNumber, 1, 1, 2).getValues()[0];
    var currentObj = {
      groupName: cellStr_(cur[0]),
      words: cellStr_(cur[1]),
    };
    if (!synEquals_(currentObj, body.expectedBefore)) {
      return {
        ok: false,
        code: 409,
        conflict: true,
        error: "他の端末またはスプレッドシート上で先に更新されています。再読み込みしてから再度編集してください。",
      };
    }

    appendEditHistory_(sourceSs, "UPDATE", "SYNONYM", rowNumber, currentObj, afterObj, operator);
    synSheet.getRange(rowNumber, 1, 1, 2).setValues([[afterObj.groupName, afterObj.words]]);
    SpreadsheetApp.flush();

    syncPublicSynonymsSheet_(sourceSs, publicSs);
    return { ok: true, rowNumber: rowNumber };
  }

  var newRowNumber = Math.max(2, synSheet.getLastRow() + 1);
  appendEditHistory_(sourceSs, "CREATE", "SYNONYM", newRowNumber, null, afterObj, operator);
  synSheet.getRange(newRowNumber, 1, 1, 2).setValues([[afterObj.groupName, afterObj.words]]);
  SpreadsheetApp.flush();

  syncPublicSynonymsSheet_(sourceSs, publicSs);
  return { ok: true, rowNumber: newRowNumber };
}

// === 類義語 削除 ===
function handleDeleteSynonym_(props, body) {
  var rowNumber = Number(body.rowNumber);
  if (!rowNumber || rowNumber < 2) {
    return { ok: false, code: 400, error: "不正な行番号です。" };
  }

  var sourceSs = SpreadsheetApp.openById(getRequiredProp_(props, "SOURCE_SPREADSHEET_ID"));
  var publicSs = SpreadsheetApp.openById(getRequiredProp_(props, "PUBLIC_SPREADSHEET_ID"));
  var synSheet = sourceSs.getSheetByName(SHEET_NAMES.SYNONYMS);
  if (!synSheet) throw new Error("原本ブックに synonyms シートが見つかりません。");

  if (rowNumber > synSheet.getLastRow()) {
    return {
      ok: false,
      code: 409,
      conflict: true,
      error: "対象行が見つかりません。既に削除または変更されています。",
    };
  }

  var cur = synSheet.getRange(rowNumber, 1, 1, 2).getValues()[0];
  var currentObj = {
    groupName: cellStr_(cur[0]),
    words: cellStr_(cur[1]),
  };
  if (!synEquals_(currentObj, body.expectedBefore)) {
    return {
      ok: false,
      code: 409,
      conflict: true,
      error: "他の端末またはスプレッドシート上で先に変更されています。再読み込みしてから再度操作してください。",
    };
  }

  var operator = String(body.operator || "admin");
  appendEditHistory_(sourceSs, "DELETE", "SYNONYM", rowNumber, currentObj, null, operator);

  synSheet.deleteRow(rowNumber);
  SpreadsheetApp.flush();

  syncPublicSynonymsSheet_(sourceSs, publicSs);
  return { ok: true };
}

function synEquals_(a, b) {
  if (!a || !b) return false;
  return (
    cellStr_(a.groupName) === cellStr_(b.groupName) &&
    cellStr_(a.words) === cellStr_(b.words)
  );
}

// === 代替認証：ワンタイム認証コードメール送信（ホワイトリスト二重チェック） ===
function handleSendOtpEmail_(props, body) {
  var email = String(body.email || "").trim().toLowerCase();
  var otp = String(body.otp || "").trim();
  var expiresMinutes = Number(body.expiresMinutes) || 5;

  if (!email || !/^\d{6}$/.test(otp)) {
    return { ok: false, code: 400, error: "送信パラメータが不正です。" };
  }

  var rawAllowed = String(props.getProperty("ALLOWED_OTP_EMAILS") || "");
  var allowedList = rawAllowed
    .split(/[\s,;]+/)
    .map(function (s) {
      return String(s || "").trim().toLowerCase();
    })
    .filter(function (s) {
      return s.indexOf("@") !== -1;
    });

  var matched = false;
  for (var i = 0; i < allowedList.length; i++) {
    if (timingSafeEqualStr_(email, allowedList[i])) {
      matched = true;
    }
  }
  if (!matched) {
    return { ok: false, code: 403, error: "送信先メールアドレスが許可リストにありません。" };
  }

  var subject = "【Sample FC FAQ管理】ログイン用 認証コード（6桁）";
  var textBody = [
    "Sample FC AI質問チャット FAQ管理画面のログイン用認証コードです。",
    "",
    "認証コード: " + otp,
    "有効期限: " + expiresMinutes + "分（1回限り有効）",
    "",
    "※このメールに心当たりがない場合は破棄してください。",
  ].join("\n");

  MailApp.sendEmail({
    to: email,
    subject: subject,
    body: textBody,
  });

  return { ok: true };
}
