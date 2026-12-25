import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// package.json が "type": "commonjs" のため、ESModule である adminAuth.js を
// package.json 変更なしで直接ロードして検証する
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const adminAuthSrc = fs.readFileSync(path.resolve(__dirname, "../adminAuth.js"), "utf8");
const adminAuthModuleUrl = `data:text/javascript;base64,${Buffer.from(adminAuthSrc, "utf8").toString("base64")}`;

const {
  SESSION_TTL_SECONDS,
  SESSION_REMEMBER_TTL_SECONDS,
  OTP_TTL_SECONDS,
  RATE_LIMIT_MAX_FAILURES,
  RATE_LIMIT_LOCK_MS,
  timingSafeEqual,
  base32Decode,
  generateTotp,
  verifyTotp,
  createSessionToken,
  verifySessionToken,
  isAllowedAdminEmail,
  generateNumericOtp,
  createOtpChallengeToken,
  verifyOtpChallengeToken,
  checkRateLimit,
  recordAuthFailure,
  clearAuthFailures,
  verifySameOriginAndCsrf,
  resetAuthStateForTests,
} = await import(adminAuthModuleUrl);

// RFC 6238 Appendix B (SHA-1) の公式テストシークレット: ASCII "12345678901234567890"
const RFC6238_SHA1_SECRET_BYTES = new TextEncoder().encode("12345678901234567890");
const RFC6238_SHA1_SECRET_BASE32 = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

test("timingSafeEqual: 一致・不一致・長さ違い・マルチバイトを正しく判定する", () => {
  assert.equal(timingSafeEqual("secret123", "secret123"), true);
  assert.equal(timingSafeEqual("secret123", "secret124"), false);
  assert.equal(timingSafeEqual("short", "longer-string"), false);
  assert.equal(timingSafeEqual("", ""), true);
  assert.equal(timingSafeEqual("サッカー", "サッカー"), true);
  assert.equal(timingSafeEqual("サッカー", "フットサル"), false);
});

test("base32Decode: RFC 4648 デコードおよび空白・ハイフン・小文字の正規化", () => {
  const decoded = base32Decode("gezd-gnbv gy3t-qojq gezd-gnbv gy3t-qojq====");
  assert.deepEqual(decoded, RFC6238_SHA1_SECRET_BYTES);
  assert.throws(() => base32Decode("INVALID!CHAR"), /Invalid Base32/);
  assert.throws(() => base32Decode("   "), /Empty Base32/);
});

test("TOTP: RFC 6238 Appendix B (HMAC-SHA1) の公式テストベクタに完全一致する", async () => {
  const vectors = [
    { sec: 59, expected8: "94287082", expected6: "287082" },
    { sec: 1111111109, expected8: "07081804", expected6: "081804" },
    { sec: 1111111111, expected8: "14050471", expected6: "050471" },
    { sec: 1234567890, expected8: "89005924", expected6: "005924" },
    { sec: 2000000000, expected8: "69279037", expected6: "279037" },
    { sec: 20000000000, expected8: "65353130", expected6: "353130" },
  ];

  for (const v of vectors) {
    const code8 = await generateTotp(RFC6238_SHA1_SECRET_BYTES, v.sec * 1000, { digits: 8 });
    assert.equal(code8, v.expected8, `8-digit mismatch at T=${v.sec}`);

    const code6 = await generateTotp(RFC6238_SHA1_SECRET_BASE32, v.sec * 1000, { digits: 6 });
    assert.equal(code6, v.expected6, `6-digit mismatch at T=${v.sec}`);
  }
});

test("verifyTotp: ±1ステップ許容と±2ステップ拒否を確認する", async () => {
  const baseMs = 1700000010 * 1000; // 任意基準時刻
  const prevCode = await generateTotp(RFC6238_SHA1_SECRET_BASE32, baseMs - 30_000);
  const currCode = await generateTotp(RFC6238_SHA1_SECRET_BASE32, baseMs);
  const nextCode = await generateTotp(RFC6238_SHA1_SECRET_BASE32, baseMs + 30_000);
  const oldCode = await generateTotp(RFC6238_SHA1_SECRET_BASE32, baseMs - 60_000);
  const futureCode = await generateTotp(RFC6238_SHA1_SECRET_BASE32, baseMs + 60_000);

  assert.equal(await verifyTotp(RFC6238_SHA1_SECRET_BASE32, prevCode, baseMs), true);
  assert.equal(await verifyTotp(RFC6238_SHA1_SECRET_BASE32, currCode, baseMs), true);
  assert.equal(await verifyTotp(RFC6238_SHA1_SECRET_BASE32, nextCode, baseMs), true);
  assert.equal(await verifyTotp(RFC6238_SHA1_SECRET_BASE32, oldCode, baseMs), false);
  assert.equal(await verifyTotp(RFC6238_SHA1_SECRET_BASE32, futureCode, baseMs), false);
  assert.equal(await verifyTotp(RFC6238_SHA1_SECRET_BASE32, "12345", baseMs), false);
  assert.equal(await verifyTotp(RFC6238_SHA1_SECRET_BASE32, "abcdef", baseMs), false);
});

test("セッション署名検証: 発行・改ざん検知・期限切れ検証（12時間 / 7日間）", async () => {
  const secret = "test-session-secret-very-long-random-value";
  const nowMs = 1700000000 * 1000;

  assert.equal(SESSION_TTL_SECONDS, 12 * 60 * 60);
  assert.equal(SESSION_REMEMBER_TTL_SECONDS, 7 * 24 * 60 * 60);

  const token = await createSessionToken(
    { sub: "admin", authMethod: "totp" },
    secret,
    SESSION_TTL_SECONDS,
    nowMs
  );

  // 有効期限内は成功
  const verified = await verifySessionToken(token, secret, nowMs + 60_000);
  assert.ok(verified);
  assert.equal(verified.sub, "admin");
  assert.equal(verified.authMethod, "totp");

  // 期限切れは失敗
  const expired = await verifySessionToken(
    token,
    secret,
    nowMs + SESSION_TTL_SECONDS * 1000 + 1000
  );
  assert.equal(expired, null);

  // 別シークレットは失敗
  assert.equal(await verifySessionToken(token, "wrong-secret", nowMs), null);

  // ペイロード改ざんは失敗
  const [payloadPart, sigPart] = token.split(".");
  const tamperedPayload = payloadPart.slice(0, -1) + (payloadPart.endsWith("A") ? "B" : "A");
  assert.equal(await verifySessionToken(`${tamperedPayload}.${sigPart}`, secret, nowMs), null);

  // 署名改ざんは失敗
  const tamperedSig = sigPart.slice(0, -1) + (sigPart.endsWith("A") ? "B" : "A");
  assert.equal(await verifySessionToken(`${payloadPart}.${tamperedSig}`, secret, nowMs), null);
});

test("メールOTPチャレンジ: 正常検証・使い捨て・有効期限5分・改ざん検知", async () => {
  resetAuthStateForTests();
  const secret = "test-session-secret-for-otp";
  const nowMs = 1700000000 * 1000;
  const email = "Admin.User@Example.com";
  const otp = generateNumericOtp(6);
  assert.match(otp, /^\d{6}$/);

  const token = await createOtpChallengeToken({
    email,
    otp,
    sessionSecret: secret,
    ttlSeconds: OTP_TTL_SECONDS,
    nowMs,
  });

  // 誤ったコードは拒否
  const wrongOtp = await verifyOtpChallengeToken({
    token,
    email,
    otp: otp === "000000" ? "111111" : "000000",
    sessionSecret: secret,
    nowMs: nowMs + 10_000,
  });
  assert.equal(wrongOtp.ok, false);

  // 誤ったメールアドレスは拒否
  const wrongEmail = await verifyOtpChallengeToken({
    token,
    email: "other@example.com",
    otp,
    sessionSecret: secret,
    nowMs: nowMs + 10_000,
  });
  assert.equal(wrongEmail.ok, false);

  // 改ざんトークンは拒否
  const [p, s] = token.split(".");
  const tampered = await verifyOtpChallengeToken({
    token: `${p}.${s.slice(0, -1)}${s.endsWith("A") ? "B" : "A"}`,
    email,
    otp,
    sessionSecret: secret,
    nowMs: nowMs + 10_000,
  });
  assert.equal(tampered.ok, false);
  assert.equal(tampered.reason, "invalid_signature");

  // 期限切れ（5分後）は拒否
  const expired = await verifyOtpChallengeToken({
    token,
    email,
    otp,
    sessionSecret: secret,
    nowMs: nowMs + OTP_TTL_SECONDS * 1000 + 1000,
  });
  assert.equal(expired.ok, false);
  assert.equal(expired.reason, "expired");

  // 1回目の正常検証は成功（大小文字違いも正規化で一致）
  const firstOk = await verifyOtpChallengeToken({
    token,
    email: "admin.user@example.com",
    otp,
    sessionSecret: secret,
    nowMs: nowMs + 30_000,
  });
  assert.equal(firstOk.ok, true);
  assert.equal(firstOk.email, "admin.user@example.com");

  // 2回目の同一トークン再利用は拒否（使い捨て）
  const replay = await verifyOtpChallengeToken({
    token,
    email: "admin.user@example.com",
    otp,
    sessionSecret: secret,
    nowMs: nowMs + 31_000,
  });
  assert.equal(replay.ok, false);
  assert.equal(replay.reason, "already_used");
});

test("メールホワイトリスト判定・レート制限・CSRF検証", () => {
  resetAuthStateForTests();

  // ホワイトリスト
  const rawList = "Coach1@example.com, coach2@example.com; admin@example.org";
  assert.equal(isAllowedAdminEmail("coach1@example.com", rawList), true);
  assert.equal(isAllowedAdminEmail("  COACH2@EXAMPLE.COM ", rawList), true);
  assert.equal(isAllowedAdminEmail("unknown@example.com", rawList), false);

  // レート制限（5回連続失敗で15分ロック）
  const key = "login:203.0.113.10";
  const t0 = 1700000000 * 1000;
  for (let i = 1; i < RATE_LIMIT_MAX_FAILURES; i++) {
    const res = recordAuthFailure(key, t0 + i * 1000);
    assert.equal(res.locked, false);
    assert.equal(checkRateLimit(key, t0 + i * 1000).allowed, true);
  }
  const lockedRes = recordAuthFailure(key, t0 + 10_000);
  assert.equal(lockedRes.locked, true);
  assert.equal(checkRateLimit(key, t0 + 11_000).allowed, false);
  // ロック期限経過後は解除
  assert.equal(checkRateLimit(key, t0 + 10_000 + RATE_LIMIT_LOCK_MS + 1000).allowed, true);

  recordAuthFailure(key, t0);
  clearAuthFailures(key);
  assert.equal(checkRateLimit(key, t0).remaining, RATE_LIMIT_MAX_FAILURES);

  // CSRF / 同一オリジン検証
  const validReq = new Request("https://youth-soccer-faq-bot.example.workers.dev/api/admin/faqs", {
    method: "POST",
    headers: {
      Origin: "https://youth-soccer-faq-bot.example.workers.dev",
      "X-Admin-Requested-With": "fetch",
    },
  });
  assert.equal(verifySameOriginAndCsrf(validReq).ok, true);

  const crossOriginReq = new Request("https://youth-soccer-faq-bot.example.workers.dev/api/admin/faqs", {
    method: "POST",
    headers: {
      Origin: "https://evil.example.com",
      "X-Admin-Requested-With": "fetch",
    },
  });
  assert.equal(verifySameOriginAndCsrf(crossOriginReq).ok, false);

  const missingHeaderReq = new Request("https://youth-soccer-faq-bot.example.workers.dev/api/admin/faqs", {
    method: "POST",
    headers: {
      Origin: "https://youth-soccer-faq-bot.example.workers.dev",
    },
  });
  assert.equal(verifySameOriginAndCsrf(missingHeaderReq).ok, false);
});
