// 管理者API（/api/admin/*）ルーティング・独立裏方GAS連携・キャッシュ即時リフレッシュ
import {
  SESSION_COOKIE_NAME,
  OTP_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  SESSION_REMEMBER_TTL_SECONDS,
  OTP_TTL_SECONDS,
  timingSafeEqual,
  verifyTotp,
  createSessionToken,
  verifySessionToken,
  normalizeEmail,
  parseAllowedEmails,
  isAllowedAdminEmail,
  generateNumericOtp,
  createOtpChallengeToken,
  verifyOtpChallengeToken,
  parseCookies,
  buildCookie,
  isHttpsRequest,
  getClientIp,
  checkRateLimit,
  recordAuthFailure,
  clearAuthFailures,
  verifySameOriginAndCsrf,
} from "./adminAuth.js";
import { invalidateFaqCache, loadFaqData } from "./faq.js";

// 管理画面・管理API共通のセキュリティヘッダ（外部オリジンCORSは付与しない）
export function getAdminSecurityHeaders(extra = {}) {
  return {
    "Cache-Control": "no-store, no-cache, must-revalidate",
    Pragma: "no-cache",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    ...extra,
  };
}

function adminJson(obj, status = 200, extraHeaders = {}) {
  const headers = new Headers(
    getAdminSecurityHeaders({
      "Content-Type": "application/json; charset=UTF-8",
    })
  );
  for (const [k, v] of Object.entries(extraHeaders)) {
    if (k.toLowerCase() === "set-cookie" && Array.isArray(v)) {
      for (const c of v) headers.append("Set-Cookie", c);
    } else if (v !== undefined && v !== null) {
      headers.set(k, String(v));
    }
  }
  return new Response(JSON.stringify(obj), { status, headers });
}

function getAuthConfig(env) {
  const passphrase = String(env?.ADMIN_PASSPHRASE || "");
  const sessionSecret = String(env?.ADMIN_SESSION_SECRET || "");
  const totpSecret = String(env?.ADMIN_TOTP_SECRET || "").trim();
  const allowedEmails = parseAllowedEmails(env?.ADMIN_ALLOWED_EMAILS || "");
  const adminGasUrl = String(env?.ADMIN_GAS_URL || "").trim();
  const adminGasSecret = String(env?.ADMIN_GAS_SECRET || "");

  return {
    passphrase,
    sessionSecret,
    totpSecret,
    totpEnabled: totpSecret.length > 0,
    allowedEmailsRaw: String(env?.ADMIN_ALLOWED_EMAILS || ""),
    emailOtpEnabled: allowedEmails.length > 0 && adminGasUrl.length > 0 && adminGasSecret.length > 0,
    adminGasUrl,
    adminGasSecret,
    authConfigured: passphrase.length > 0 && sessionSecret.length > 0,
    gasConfigured: adminGasUrl.length > 0 && adminGasSecret.length > 0,
  };
}

// 独立裏方GASへ共有シークレット付きでPOST送信
async function callAdminGas(cfg, action, payload = {}) {
  if (!cfg.gasConfigured) {
    return {
      ok: false,
      status: 500,
      error: "管理用GASの接続設定（ADMIN_GAS_URL / ADMIN_GAS_SECRET）が未完了です。",
    };
  }

  let res;
  try {
    res = await fetch(cfg.adminGasUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: cfg.adminGasSecret,
        action,
        ...payload,
      }),
      redirect: "follow",
    });
  } catch (err) {
    console.error("Admin GAS fetch error:", err?.message || String(err));
    return {
      ok: false,
      status: 502,
      error: "スプレッドシート連携サービスに接続できませんでした。時間をおいて再度お試しください。",
    };
  }

  const text = await res.text();
  if (!res.ok) {
    console.error("Admin GAS HTTP error:", res.status, text.slice(0, 200));
    return {
      ok: false,
      status: 502,
      error: "スプレッドシート連携サービスでエラーが発生しました。",
    };
  }

  let json = null;
  try {
    json = JSON.parse(text);
  } catch (_) {
    console.error("Admin GAS non-JSON response:", text.slice(0, 200));
    return {
      ok: false,
      status: 502,
      error: "スプレッドシート連携サービスからの応答形式が不正です。",
    };
  }

  if (!json || json.ok !== true) {
    const status = json?.conflict || json?.code === 409 ? 409 : json?.code === 400 ? 400 : 500;
    return {
      ok: false,
      status,
      conflict: Boolean(json?.conflict || json?.code === 409),
      error: json?.error || "スプレッドシートの処理に失敗しました。",
    };
  }

  return { ok: true, status: 200, data: json };
}

// FAQ/類義語更新成功後のキャッシュ即時クリア＆強制リフレッシュ
async function refreshFaqCacheAfterWrite(ctx) {
  invalidateFaqCache();
  const refreshTask = loadFaqData({ forceRefresh: true }).catch((err) => {
    console.error("FAQ cache refresh after write failed:", err?.message || String(err));
  });
  if (ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil(refreshTask);
  } else {
    await refreshTask;
  }
}

async function getAuthenticatedSession(request, cfg) {
  if (!cfg.sessionSecret) return null;
  const cookies = parseCookies(request.headers.get("Cookie"));
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) return null;
  return await verifySessionToken(token, cfg.sessionSecret);
}

async function readJsonBody(request) {
  try {
    return await request.json();
  } catch (_) {
    return null;
  }
}

export async function handleAdminApi(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  const cfg = getAuthConfig(env);
  const secureCookie = isHttpsRequest(request);

  // 管理APIは同一オリジン専用のため、CORSプリフライト(OPTIONS)は許可しない
  if (method === "OPTIONS") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: getAdminSecurityHeaders(),
    });
  }

  // 状態変更系リクエストは同一オリジン + CSRFヘッダを必須検証
  if (method !== "GET" && method !== "HEAD") {
    const csrf = verifySameOriginAndCsrf(request);
    if (!csrf.ok) {
      return adminJson({ ok: false, error: csrf.error }, 403);
    }
  }

  // 1) 認証状態確認
  if (method === "GET" && path === "/api/admin/auth/status") {
    const session = await getAuthenticatedSession(request, cfg);
    return adminJson({
      ok: true,
      configured: cfg.authConfigured && cfg.gasConfigured,
      totpEnabled: cfg.totpEnabled,
      emailOtpEnabled: cfg.emailOtpEnabled,
      authenticated: Boolean(session),
      user: session ? session.sub : null,
      authMethod: session ? session.authMethod : null,
    });
  }

  // 2) 通常ログイン（パスフレーズ ＋ TOTP ※ADMIN_TOTP_SECRET未設定時のみパスフレーズ単体可）
  if (method === "POST" && path === "/api/admin/auth/login") {
    if (!cfg.authConfigured) {
      return adminJson(
        { ok: false, error: "管理者認証シークレットが未設定です。管理者へお問い合わせください。" },
        500
      );
    }

    const rateKey = `login:${getClientIp(request)}`;
    const rate = checkRateLimit(rateKey);
    if (!rate.allowed) {
      return adminJson(
        {
          ok: false,
          error: `認証失敗が続いたため一時的にロックされています。約${Math.ceil(rate.retryAfterSec / 60)}分後に再度お試しください。`,
        },
        429,
        { "Retry-After": String(rate.retryAfterSec) }
      );
    }

    const body = await readJsonBody(request);
    if (!body) {
      return adminJson({ ok: false, error: "リクエスト形式が不正です。" }, 400);
    }

    const passphrase = String(body.passphrase || "");
    const totpCode = String(body.totpCode || "");
    const remember = Boolean(body.remember);

    const passOk = timingSafeEqual(passphrase, cfg.passphrase);
    let totpOk = true;
    if (cfg.totpEnabled) {
      try {
        totpOk = await verifyTotp(cfg.totpSecret, totpCode);
      } catch (err) {
        console.error("TOTP verification error:", err?.message || String(err));
        return adminJson(
          { ok: false, error: "TOTP設定に不備があります。環境変数を確認してください。" },
          500
        );
      }
    }

    if (!passOk || !totpOk) {
      const fail = recordAuthFailure(rateKey);
      if (fail.locked) {
        return adminJson(
          {
            ok: false,
            error: `認証失敗が上限に達したため一時ロックしました。約${Math.ceil(fail.retryAfterSec / 60)}分後に再度お試しください。`,
          },
          429,
          { "Retry-After": String(fail.retryAfterSec) }
        );
      }
      return adminJson(
        {
          ok: false,
          error: cfg.totpEnabled
            ? "パスフレーズまたは6桁の認証コードが正しくありません。"
            : "パスフレーズが正しくありません。",
        },
        401
      );
    }

    clearAuthFailures(rateKey);
    const ttl = remember ? SESSION_REMEMBER_TTL_SECONDS : SESSION_TTL_SECONDS;
    const token = await createSessionToken(
      { sub: "admin", authMethod: cfg.totpEnabled ? "totp" : "passphrase" },
      cfg.sessionSecret,
      ttl
    );

    const sessionCookie = buildCookie(SESSION_COOKIE_NAME, token, {
      path: "/",
      maxAge: ttl,
      httpOnly: true,
      secure: secureCookie,
      sameSite: "Strict",
    });

    return adminJson(
      { ok: true, authenticated: true, user: "admin" },
      200,
      { "Set-Cookie": sessionCookie }
    );
  }

  // 3) 代替認証：メールOTP送信リクエスト
  if (method === "POST" && path === "/api/admin/auth/otp/request") {
    if (!cfg.authConfigured || !cfg.gasConfigured) {
      return adminJson({ ok: false, error: "代替認証の設定が未完了です。" }, 500);
    }

    const rateKey = `otp_req:${getClientIp(request)}`;
    const rate = checkRateLimit(rateKey);
    if (!rate.allowed) {
      return adminJson(
        {
          ok: false,
          error: `試行回数が上限に達しました。約${Math.ceil(rate.retryAfterSec / 60)}分後に再度お試しください。`,
        },
        429,
        { "Retry-After": String(rate.retryAfterSec) }
      );
    }

    const body = await readJsonBody(request);
    if (!body) {
      return adminJson({ ok: false, error: "リクエスト形式が不正です。" }, 400);
    }

    const passphrase = String(body.passphrase || "");
    const email = normalizeEmail(body.email || "");
    if (!passphrase || !email || !email.includes("@")) {
      return adminJson(
        { ok: false, error: "パスフレーズとメールアドレスを入力してください。" },
        400
      );
    }

    // パスフレーズが一致しない場合は失敗カウント＆401
    if (!timingSafeEqual(passphrase, cfg.passphrase)) {
      const fail = recordAuthFailure(rateKey);
      if (fail.locked) {
        return adminJson(
          {
            ok: false,
            error: `認証失敗が上限に達したため一時ロックしました。約${Math.ceil(fail.retryAfterSec / 60)}分後に再度お試しください。`,
          },
          429,
          { "Retry-After": String(fail.retryAfterSec) }
        );
      }
      return adminJson({ ok: false, error: "パスフレーズが正しくありません。" }, 401);
    }

    // 未登録アドレスであっても同一レスポンスを返し、ホワイトリスト有無を推測させない
    const neutralMessage =
      "登録済みのメールアドレスであれば、6桁の認証コードを送信しました（有効期限5分）。メールが届かない場合は入力内容をご確認ください。";

    if (!isAllowedAdminEmail(email, cfg.allowedEmailsRaw)) {
      return adminJson({ ok: true, message: neutralMessage }, 200);
    }

    const otp = generateNumericOtp(6);
    const gasResult = await callAdminGas(cfg, "send_otp_email", {
      email,
      otp,
      expiresMinutes: Math.floor(OTP_TTL_SECONDS / 60),
    });

    if (!gasResult.ok) {
      // GAS側ホワイトリスト不一致等の場合もメール登録有無を推測させないためログのみ記録
      console.error("OTP email send failed:", gasResult.error);
      return adminJson({ ok: true, message: neutralMessage }, 200);
    }

    const challengeToken = await createOtpChallengeToken({
      email,
      otp,
      sessionSecret: cfg.sessionSecret,
      ttlSeconds: OTP_TTL_SECONDS,
    });

    const otpCookie = buildCookie(OTP_COOKIE_NAME, challengeToken, {
      path: "/api/admin/auth",
      maxAge: OTP_TTL_SECONDS,
      httpOnly: true,
      secure: secureCookie,
      sameSite: "Strict",
    });

    return adminJson(
      { ok: true, message: neutralMessage },
      200,
      { "Set-Cookie": otpCookie }
    );
  }

  // 4) 代替認証：メールOTP検証
  if (method === "POST" && path === "/api/admin/auth/otp/verify") {
    if (!cfg.authConfigured) {
      return adminJson({ ok: false, error: "管理者認証シークレットが未設定です。" }, 500);
    }

    const rateKey = `otp_ver:${getClientIp(request)}`;
    const rate = checkRateLimit(rateKey);
    if (!rate.allowed) {
      return adminJson(
        {
          ok: false,
          error: `認証失敗が続いたため一時的にロックされています。約${Math.ceil(rate.retryAfterSec / 60)}分後に再度お試しください。`,
        },
        429,
        { "Retry-After": String(rate.retryAfterSec) }
      );
    }

    const body = await readJsonBody(request);
    if (!body) {
      return adminJson({ ok: false, error: "リクエスト形式が不正です。" }, 400);
    }

    const email = normalizeEmail(body.email || "");
    const otp = String(body.otp || "");
    const remember = Boolean(body.remember);

    const cookies = parseCookies(request.headers.get("Cookie"));
    const challengeToken = cookies[OTP_COOKIE_NAME];

    const verified = await verifyOtpChallengeToken({
      token: challengeToken,
      email,
      otp,
      sessionSecret: cfg.sessionSecret,
      consumeNonce: true,
    });

    if (!verified.ok) {
      const fail = recordAuthFailure(rateKey);
      if (fail.locked) {
        return adminJson(
          {
            ok: false,
            error: `認証失敗が上限に達したため一時ロックしました。約${Math.ceil(fail.retryAfterSec / 60)}分後に再度お試しください。`,
          },
          429,
          { "Retry-After": String(fail.retryAfterSec) }
        );
      }
      const msg =
        verified.reason === "expired"
          ? "認証コードの有効期限が切れています。再度コードを送信してください。"
          : "認証コードまたはメールアドレスが正しくありません。";
      return adminJson({ ok: false, error: msg }, 401);
    }

    clearAuthFailures(rateKey);
    const ttl = remember ? SESSION_REMEMBER_TTL_SECONDS : SESSION_TTL_SECONDS;
    const sessionToken = await createSessionToken(
      { sub: verified.email, authMethod: "email_otp" },
      cfg.sessionSecret,
      ttl
    );

    const sessionCookie = buildCookie(SESSION_COOKIE_NAME, sessionToken, {
      path: "/",
      maxAge: ttl,
      httpOnly: true,
      secure: secureCookie,
      sameSite: "Strict",
    });
    // 使い捨てのためOTP一時Cookieを即時失効
    const clearOtpCookie = buildCookie(OTP_COOKIE_NAME, "", {
      path: "/api/admin/auth",
      maxAge: 0,
      httpOnly: true,
      secure: secureCookie,
      sameSite: "Strict",
    });

    return adminJson(
      { ok: true, authenticated: true, user: verified.email },
      200,
      { "Set-Cookie": [sessionCookie, clearOtpCookie] }
    );
  }

  // 5) ログアウト
  if (method === "POST" && path === "/api/admin/auth/logout") {
    const clearSessionCookie = buildCookie(SESSION_COOKIE_NAME, "", {
      path: "/",
      maxAge: 0,
      httpOnly: true,
      secure: secureCookie,
      sameSite: "Strict",
    });
    const clearOtpCookie = buildCookie(OTP_COOKIE_NAME, "", {
      path: "/api/admin/auth",
      maxAge: 0,
      httpOnly: true,
      secure: secureCookie,
      sameSite: "Strict",
    });
    return adminJson(
      { ok: true },
      200,
      { "Set-Cookie": [clearSessionCookie, clearOtpCookie] }
    );
  }

  // === 以下、要ログインAPI ===
  const session = await getAuthenticatedSession(request, cfg);
  if (!session) {
    return adminJson(
      { ok: false, error: "ログインが必要です。再度ログインしてください。" },
      401
    );
  }

  const operator = session.sub || "admin";

  // 6) 管理データ一括取得（FAQ・類義語・直近chat_logs 50件）
  if (method === "GET" && path === "/api/admin/data") {
    const res = await callAdminGas(cfg, "get_all", { logLimit: 50 });
    if (!res.ok) {
      return adminJson({ ok: false, error: res.error }, res.status);
    }
    return adminJson({
      ok: true,
      faqs: res.data.faqs || [],
      synonyms: res.data.synonyms || [],
      chatLogs: res.data.chatLogs || [],
      fetchedAt: res.data.fetchedAt || new Date().toISOString(),
    });
  }

  // 7) FAQ新規作成・更新（2シート同期＋キャッシュ即時クリア）
  if (method === "POST" && path === "/api/admin/faqs") {
    const body = await readJsonBody(request);
    if (!body) {
      return adminJson({ ok: false, error: "リクエスト形式が不正です。" }, 400);
    }
    const category = String(body.category || "").trim();
    const question = String(body.question || "").trim();
    const answer = String(body.answer || "").trim();
    const keywords = String(body.keywords || "").trim();
    const note = String(body.note || "").trim();

    if (!category || !question || !answer) {
      return adminJson(
        { ok: false, error: "カテゴリ・想定質問・回答は必須です。" },
        400
      );
    }

    const res = await callAdminGas(cfg, "save_faq", {
      rowNumber: body.rowNumber ? Number(body.rowNumber) : null,
      expectedBefore: body.expectedBefore || null,
      item: { category, question, answer, keywords, note },
      operator,
    });
    if (!res.ok) {
      return adminJson({ ok: false, conflict: Boolean(res.conflict), error: res.error }, res.status);
    }

    await refreshFaqCacheAfterWrite(ctx);
    return adminJson({
      ok: true,
      rowNumber: res.data.rowNumber,
      message: "FAQを保存し、公開用シートへ同期しました。",
    });
  }

  // 8) FAQ削除（履歴退避＋2シート同期＋キャッシュ即時クリア）
  if (method === "POST" && path === "/api/admin/faqs/delete") {
    const body = await readJsonBody(request);
    if (!body || !body.rowNumber || !body.expectedBefore) {
      return adminJson({ ok: false, error: "削除対象の情報（行番号・変更前データ）が不足しています。" }, 400);
    }

    const res = await callAdminGas(cfg, "delete_faq", {
      rowNumber: Number(body.rowNumber),
      expectedBefore: body.expectedBefore,
      operator,
    });
    if (!res.ok) {
      return adminJson({ ok: false, conflict: Boolean(res.conflict), error: res.error }, res.status);
    }

    await refreshFaqCacheAfterWrite(ctx);
    return adminJson({
      ok: true,
      message: "変更前データを履歴へ退避し、FAQを削除・同期しました。",
    });
  }

  // 9) 類義語新規作成・更新（2シート同期＋キャッシュ即時クリア）
  if (method === "POST" && path === "/api/admin/synonyms") {
    const body = await readJsonBody(request);
    if (!body) {
      return adminJson({ ok: false, error: "リクエスト形式が不正です。" }, 400);
    }
    const groupName = String(body.groupName || "").trim();
    const words = String(body.words || "").trim();

    if (!groupName || !words) {
      return adminJson(
        { ok: false, error: "グループ名と類義語リストは必須です。" },
        400
      );
    }

    const res = await callAdminGas(cfg, "save_synonym", {
      rowNumber: body.rowNumber ? Number(body.rowNumber) : null,
      expectedBefore: body.expectedBefore || null,
      item: { groupName, words },
      operator,
    });
    if (!res.ok) {
      return adminJson({ ok: false, conflict: Boolean(res.conflict), error: res.error }, res.status);
    }

    await refreshFaqCacheAfterWrite(ctx);
    return adminJson({
      ok: true,
      rowNumber: res.data.rowNumber,
      message: "類義語グループを保存し、公開用シートへ同期しました。",
    });
  }

  // 10) 類義語削除（履歴退避＋2シート同期＋キャッシュ即時クリア）
  if (method === "POST" && path === "/api/admin/synonyms/delete") {
    const body = await readJsonBody(request);
    if (!body || !body.rowNumber || !body.expectedBefore) {
      return adminJson({ ok: false, error: "削除対象の情報（行番号・変更前データ）が不足しています。" }, 400);
    }

    const res = await callAdminGas(cfg, "delete_synonym", {
      rowNumber: Number(body.rowNumber),
      expectedBefore: body.expectedBefore,
      operator,
    });
    if (!res.ok) {
      return adminJson({ ok: false, conflict: Boolean(res.conflict), error: res.error }, res.status);
    }

    await refreshFaqCacheAfterWrite(ctx);
    return adminJson({
      ok: true,
      message: "変更前データを履歴へ退避し、類義語グループを削除・同期しました。",
    });
  }

  return adminJson({ ok: false, error: "Not Found" }, 404);
}
