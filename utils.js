const ALLOWED_ORIGINS = [
  "https://example.com",
  "https://youth-soccer-faq-bot.example.workers.dev",
];

const LOCAL_ORIGIN_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export function isAllowedOrigin(origin) {
  if (typeof origin !== "string" || !origin) return false;
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  return LOCAL_ORIGIN_RE.test(origin);
}

export function getCorsHeaders(requestOrOrigin) {
  const origin =
    typeof requestOrOrigin === "string"
      ? requestOrOrigin
      : requestOrOrigin && requestOrOrigin.headers
        ? requestOrOrigin.headers.get("Origin") || ""
        : "";

  const headers = {
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  };

  if (isAllowedOrigin(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }

  return headers;
}

export function jsonResponse(obj, status = 200, requestOrOrigin = null) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      "content-type": "application/json; charset=UTF-8",
      ...getCorsHeaders(requestOrOrigin),
    },
  });
}

export function getJstDateInfo() {
  const jstNow = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const year = jstNow.getUTCFullYear();
  const month = jstNow.getUTCMonth() + 1;
  const day = jstNow.getUTCDate();
  const fiscalYear = month >= 4 ? year : year - 1;
  return { year, month, day, fiscalYear };
}

export function normalizeText(str) {
  return (str || "")
    .toLowerCase()
    .replace(/[！-～]/g, (s) => String.fromCharCode(s.charCodeAt(0) - 0xfee0))
    .replace(/\s+/g, " ")
    .trim();
}
