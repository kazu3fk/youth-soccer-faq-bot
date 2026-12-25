// 管理者認証・TOTP・署名付きセッションCookie・メールOTP・レート制限・CSRF検証モジュール
// Web Crypto API のみを使用し、Cloudflare Workers / Node.js の双方で動作する

export const SESSION_COOKIE_NAME = "samplefc_admin_session";
export const OTP_COOKIE_NAME = "samplefc_admin_otp";

// セッション有効期限（短くしたい場合はここを変更）
export const SESSION_TTL_SECONDS = 12 * 60 * 60; // 通常：12時間
export const SESSION_REMEMBER_TTL_SECONDS = 7 * 24 * 60 * 60; // ログイン状態保持ON：7日間

// メールOTPおよびTOTP設定
export const OTP_TTL_SECONDS = 5 * 60; // 5分
export const TOTP_PERIOD_SECONDS = 30;
export const TOTP_DIGITS = 6;
export const TOTP_WINDOW = 1; // ±1ステップ（前後30秒）許容

// 連続失敗レート制限（インメモリ・ベストエフォート）
export const RATE_LIMIT_MAX_FAILURES = 5;
export const RATE_LIMIT_LOCK_MS = 15 * 60 * 1000; // 15分ロック

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const encoder = new TextEncoder();
const decoder = new TextDecoder();

// Workers KV を使わない無料構成のため、同一 Isolate 内のインメモリで管理する（ベストエフォート）
const rateLimitStore = new Map(); // key -> { failures, lockedUntil, updatedAt }
const usedOtpNonces = new Map(); // nonce -> expMs

// テスト用リセットフック
export function resetAuthStateForTests() {
  rateLimitStore.clear();
  usedOtpNonces.clear();
}

// 定数時間文字列比較（タイミング攻撃対策）
export function timingSafeEqual(a, b) {
  const bytesA = encoder.encode(String(a ?? ""));
  const bytesB = encoder.encode(String(b ?? ""));
  const maxLen = Math.max(bytesA.length, bytesB.length);
  let diff = bytesA.length ^ bytesB.length;
  for (let i = 0; i < maxLen; i++) {
    const ba = i < bytesA.length ? bytesA[i] : 0;
    const bb = i < bytesB.length ? bytesB[i] : 0;
    diff |= ba ^ bb;
  }
  return diff === 0;
}

// Base64URL エンコード / デコード
export function bytesToBase64Url(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function base64UrlToBytes(str) {
  const normalized = String(str || "").replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + "=".repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function utf8ToBase64Url(str) {
  return bytesToBase64Url(encoder.encode(str));
}

function base64UrlToUtf8(str) {
  return decoder.decode(base64UrlToBytes(str));
}

function bytesToHex(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

// RFC 4648 Base32 デコード（空白・ハイフン・パディング・大小文字を許容）
export function base32Decode(input) {
  const cleaned = String(input || "")
    .toUpperCase()
    .replace(/[\s\-=]+/g, "");
  if (!cleaned) {
    throw new Error("Empty Base32 secret");
  }

  let bits = 0;
  let value = 0;
  const out = [];

  for (let i = 0; i < cleaned.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) {
      throw new Error(`Invalid Base32 character: ${cleaned[i]}`);
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return new Uint8Array(out);
}

async function hmacSign(algorithmHash, keyBytes, dataBytes) {
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: { name: algorithmHash } },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, dataBytes);
  return new Uint8Array(sig);
}

export async function hmacSha256Base64Url(secret, message) {
  const sig = await hmacSign("SHA-256", encoder.encode(String(secret)), encoder.encode(String(message)));
  return bytesToBase64Url(sig);
}

export async function hmacSha256Hex(secret, message) {
  const sig = await hmacSign("SHA-256", encoder.encode(String(secret)), encoder.encode(String(message)));
  return bytesToHex(sig);
}

export async function sha256Hex(message) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(String(message)));
  return bytesToHex(new Uint8Array(digest));
}

// RFC 6238 TOTP 生成（デフォルト：HMAC-SHA1 / 6桁 / 30秒）
export async function generateTotp(secretOrBytes, timestampMs = Date.now(), options = {}) {
  const period = options.period || TOTP_PERIOD_SECONDS;
  const digits = options.digits || TOTP_DIGITS;
  const hash = options.hash || "SHA-1";

  const keyBytes =
    secretOrBytes instanceof Uint8Array ? secretOrBytes : base32Decode(secretOrBytes);

  const counter = Math.floor(Math.floor(timestampMs / 1000) / period);
  const counterBytes = new Uint8Array(8);
  const view = new DataView(counterBytes.buffer);
  // 64bit ビッグエンディアン（上位32bit / 下位32bit）
  view.setUint32(0, Math.floor(counter / 0x100000000), false);
  view.setUint32(4, counter >>> 0, false);

  const hmac = await hmacSign(hash, keyBytes, counterBytes);
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const mod = 10 ** digits;
  return String(binary % mod).padStart(digits, "0");
}

// RFC 6238 TOTP 検証（±window ステップ許容）
export async function verifyTotp(
  secretOrBytes,
  code,
  timestampMs = Date.now(),
  window = TOTP_WINDOW,
  options = {}
) {
  const digits = options.digits || TOTP_DIGITS;
  const period = options.period || TOTP_PERIOD_SECONDS;
  const normalizedCode = String(code || "").replace(/[\s\-]+/g, "");
  if (!new RegExp(`^\\d{${digits}}$`).test(normalizedCode)) {
    return false;
  }

  let matched = false;
  for (let step = -window; step <= window; step++) {
    const candidate = await generateTotp(
      secretOrBytes,
      timestampMs + step * period * 1000,
      options
    );
    if (timingSafeEqual(candidate, normalizedCode)) {
      matched = true;
    }
  }
  return matched;
}

// 署名付きセッショントークン発行・検証
export async function createSessionToken(payload, sessionSecret, ttlSeconds, nowMs = Date.now()) {
  if (!sessionSecret) {
    throw new Error("ADMIN_SESSION_SECRET is required");
  }
  const iat = Math.floor(nowMs / 1000);
  const exp = iat + ttlSeconds;
  const nonceBytes = new Uint8Array(12);
  crypto.getRandomValues(nonceBytes);

  const body = {
    sub: payload.sub || "admin",
    authMethod: payload.authMethod || "passphrase",
    iat,
    exp,
    jti: bytesToBase64Url(nonceBytes),
  };

  const encodedPayload = utf8ToBase64Url(JSON.stringify(body));
  const sig = await hmacSha256Base64Url(sessionSecret, `sess.${encodedPayload}`);
  return `${encodedPayload}.${sig}`;
}

export async function verifySessionToken(token, sessionSecret, nowMs = Date.now()) {
  if (!token || !sessionSecret || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encodedPayload, sig] = parts;
  if (!encodedPayload || !sig) return null;

  const expectedSig = await hmacSha256Base64Url(sessionSecret, `sess.${encodedPayload}`);
  if (!timingSafeEqual(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(base64UrlToUtf8(encodedPayload));
    const nowSec = Math.floor(nowMs / 1000);
    if (!parsed || typeof parsed.exp !== "number" || parsed.exp <= nowSec) {
      return null;
    }
    return parsed;
  } catch (_) {
    return null;
  }
}

// メールアドレス正規化・ホワイトリスト判定
export function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

export function parseAllowedEmails(rawList) {
  return String(rawList || "")
    .split(/[\s,;]+/)
    .map((e) => normalizeEmail(e))
    .filter((e) => e.includes("@"));
}

export function isAllowedAdminEmail(email, rawAllowedList) {
  const target = normalizeEmail(email);
  if (!target) return false;
  const allowed = parseAllowedEmails(rawAllowedList);
  let matched = false;
  for (const item of allowed) {
    if (timingSafeEqual(target, item)) {
      matched = true;
    }
  }
  return matched;
}

// 偏りのない6桁数字OTP生成
export function generateNumericOtp(digits = 6) {
  const mod = 10 ** digits;
  const limit = Math.floor(0x100000000 / mod) * mod;
  const buf = new Uint32Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) {
      return String(buf[0] % mod).padStart(digits, "0");
    }
  }
}

// 期限切れのインメモリ使用済みOTP nonceを掃除
function pruneUsedNonces(nowMs) {
  if (usedOtpNonces.size === 0) return;
  for (const [nonce, expMs] of usedOtpNonces.entries()) {
    if (expMs <= nowMs) {
      usedOtpNonces.delete(nonce);
    }
  }
}

// メールOTPチャレンジ署名付きトークン生成（ステートレス）
export async function createOtpChallengeToken({
  email,
  otp,
  sessionSecret,
  ttlSeconds = OTP_TTL_SECONDS,
  nowMs = Date.now(),
}) {
  if (!sessionSecret) {
    throw new Error("ADMIN_SESSION_SECRET is required");
  }
  const normEmail = normalizeEmail(email);
  const nonceBytes = new Uint8Array(16);
  crypto.getRandomValues(nonceBytes);
  const nonce = bytesToBase64Url(nonceBytes);
  const iat = Math.floor(nowMs / 1000);
  const exp = iat + ttlSeconds;

  const emailHash = await sha256Hex(normEmail);
  const otpHash = await hmacSha256Hex(sessionSecret, `otp:${nonce}:${normEmail}:${otp}`);

  const body = { emailHash, otpHash, nonce, iat, exp };
  const encodedPayload = utf8ToBase64Url(JSON.stringify(body));
  const sig = await hmacSha256Base64Url(sessionSecret, `otp.${encodedPayload}`);
  return `${encodedPayload}.${sig}`;
}

// メールOTPチャレンジ検証（有効期限・改ざん・使い捨てチェック）
export async function verifyOtpChallengeToken({
  token,
  email,
  otp,
  sessionSecret,
  nowMs = Date.now(),
  consumeNonce = true,
}) {
  if (!token || !sessionSecret || typeof token !== "string") {
    return { ok: false, reason: "missing_token" };
  }
  const normalizedOtp = String(otp || "").replace(/[\s\-]+/g, "");
  if (!/^\d{6}$/.test(normalizedOtp)) {
    return { ok: false, reason: "invalid_format" };
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    return { ok: false, reason: "malformed_token" };
  }
  const [encodedPayload, sig] = parts;
  const expectedSig = await hmacSha256Base64Url(sessionSecret, `otp.${encodedPayload}`);
  if (!timingSafeEqual(sig, expectedSig)) {
    return { ok: false, reason: "invalid_signature" };
  }

  let parsed = null;
  try {
    parsed = JSON.parse(base64UrlToUtf8(encodedPayload));
  } catch (_) {
    return { ok: false, reason: "malformed_payload" };
  }

  const nowSec = Math.floor(nowMs / 1000);
  if (!parsed || typeof parsed.exp !== "number" || parsed.exp <= nowSec) {
    return { ok: false, reason: "expired" };
  }

  pruneUsedNonces(nowMs);
  if (!parsed.nonce || usedOtpNonces.has(parsed.nonce)) {
    return { ok: false, reason: "already_used" };
  }

  const normEmail = normalizeEmail(email);
  const emailHash = await sha256Hex(normEmail);
  const otpHash = await hmacSha256Hex(
    sessionSecret,
    `otp:${parsed.nonce}:${normEmail}:${normalizedOtp}`
  );

  const emailMatched = timingSafeEqual(emailHash, parsed.emailHash || "");
  const otpMatched = timingSafeEqual(otpHash, parsed.otpHash || "");
  if (!emailMatched || !otpMatched) {
    return { ok: false, reason: "mismatch" };
  }

  if (consumeNonce) {
    usedOtpNonces.set(parsed.nonce, parsed.exp * 1000);
  }
  return { ok: true, email: normEmail };
}

// Cookie パース・組み立て
export function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  const parts = String(cookieHeader).split(";");
  for (const part of parts) {
    const eqIdx = part.indexOf("=");
    if (eqIdx <= 0) continue;
    const name = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (name) {
      cookies[name] = val;
    }
  }
  return cookies;
}

export function buildCookie(name, value, options = {}) {
  const segments = [`${name}=${value}`];
  segments.push(`Path=${options.path || "/"}`);
  if (typeof options.maxAge === "number") {
    segments.push(`Max-Age=${Math.max(0, Math.floor(options.maxAge))}`);
  }
  if (options.httpOnly !== false) {
    segments.push("HttpOnly");
  }
  if (options.secure !== false) {
    segments.push("Secure");
  }
  segments.push(`SameSite=${options.sameSite || "Strict"}`);
  return segments.join("; ");
}

export function isHttpsRequest(request) {
  try {
    return new URL(request.url).protocol === "https:";
  } catch (_) {
    return true;
  }
}

// クライアントIP取得
export function getClientIp(request) {
  const cfIp = request.headers.get("CF-Connecting-IP");
  if (cfIp) return cfIp.trim();
  const xff = request.headers.get("X-Forwarded-For");
  if (xff) return xff.split(",")[0].trim();
  return "unknown";
}

// 連続失敗レート制限（インメモリ・ベストエフォート）
export function checkRateLimit(key, nowMs = Date.now()) {
  const entry = rateLimitStore.get(key);
  if (!entry) {
    return { allowed: true, retryAfterSec: 0, remaining: RATE_LIMIT_MAX_FAILURES };
  }
  if (entry.lockedUntil && entry.lockedUntil > nowMs) {
    const retryAfterSec = Math.ceil((entry.lockedUntil - nowMs) / 1000);
    return { allowed: false, retryAfterSec, remaining: 0 };
  }
  if (entry.lockedUntil && entry.lockedUntil <= nowMs) {
    rateLimitStore.delete(key);
    return { allowed: true, retryAfterSec: 0, remaining: RATE_LIMIT_MAX_FAILURES };
  }
  return {
    allowed: true,
    retryAfterSec: 0,
    remaining: Math.max(0, RATE_LIMIT_MAX_FAILURES - entry.failures),
  };
}

export function recordAuthFailure(key, nowMs = Date.now()) {
  const prev = rateLimitStore.get(key);
  const failures = prev && (!prev.lockedUntil || prev.lockedUntil <= nowMs) ? prev.failures + 1 : 1;
  const locked = failures >= RATE_LIMIT_MAX_FAILURES;
  const lockedUntil = locked ? nowMs + RATE_LIMIT_LOCK_MS : 0;

  rateLimitStore.set(key, {
    failures,
    lockedUntil,
    updatedAt: nowMs,
  });

  // メモリ肥大防止の簡易クリーンアップ
  if (rateLimitStore.size > 500) {
    for (const [k, v] of rateLimitStore.entries()) {
      if (nowMs - v.updatedAt > RATE_LIMIT_LOCK_MS * 2) {
        rateLimitStore.delete(k);
      }
    }
  }

  return {
    locked,
    failures,
    retryAfterSec: locked ? Math.ceil(RATE_LIMIT_LOCK_MS / 1000) : 0,
  };
}

export function clearAuthFailures(key) {
  rateLimitStore.delete(key);
}

// 同一オリジン + カスタムヘッダによるCSRF検証
export function verifySameOriginAndCsrf(request) {
  const reqOrigin = new URL(request.url).origin;
  const originHeader = request.headers.get("Origin");
  const refererHeader = request.headers.get("Referer");

  let sourceOrigin = "";
  if (originHeader) {
    try {
      sourceOrigin = new URL(originHeader).origin;
    } catch (_) {
      return { ok: false, error: "不正なリクエスト元です。" };
    }
  } else if (refererHeader) {
    try {
      sourceOrigin = new URL(refererHeader).origin;
    } catch (_) {
      return { ok: false, error: "不正なリクエスト元です。" };
    }
  } else {
    return { ok: false, error: "同一オリジン確認ヘッダが不足しています。" };
  }

  if (sourceOrigin !== reqOrigin) {
    return { ok: false, error: "外部オリジンからの操作は許可されていません。" };
  }

  const csrfHeader = request.headers.get("X-Admin-Requested-With");
  if (csrfHeader !== "fetch") {
    return { ok: false, error: "CSRF検証ヘッダが不足しています。" };
  }

  return { ok: true };
}
