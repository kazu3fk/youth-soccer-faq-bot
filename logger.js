// チャットログ送信前の個人情報マスキング
export function maskPersonalInfo(text) {
  let s = String(text || "");
  // メールアドレス（英数字記号@ドメイン）
  s = s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[メールアドレス]");
  // 電話番号（ハイフン・括弧あり、全角数字・全角ハイフン含む）
  s = s.replace(
    /(?<![0-9０-９])(?:0|０)[0-9０-９]{1,4}[-－ー−‐‑–—(（][0-9０-９]{1,4}[-－ー−‐‑–—)）][0-9０-９]{3,4}(?![0-9０-９])/g,
    "[電話番号]"
  );
  // 電話番号（ハイフンなし10〜11桁、全角数字含む）
  s = s.replace(/(?<![0-9０-９])(?:0|０)[0-9０-９]{9,10}(?![0-9０-９])/g, "[電話番号]");
  // 郵便番号（〒123-4567 または 123-4567 形式、全角数字・全角ハイフン含む）
  s = s.replace(
    /(?:〒\s*)?(?<![0-9０-９])[0-9０-９]{3}[-－ー−‐‑–—][0-9０-９]{4}(?![0-9０-９])/g,
    "[郵便番号]"
  );
  // 13〜16桁のカード番号等らしき連番
  s = s.replace(/(?<![0-9０-９])[0-9０-９]{4}[-\s－ー−]?[0-9０-９]{4}[-\s－ー−]?[0-9０-９]{4}[-\s－ー−]?[0-9０-９]{1,4}(?![0-9０-９])/g, "[番号]");
  return s;
}

export const maskPii = maskPersonalInfo;

export function detectHasContact(answer, mode) {
  if (
    mode === "crisis" ||
    mode === "greeting" ||
    mode === "banter" ||
    mode === "offtopic"
  ) {
    return false;
  }
  if (/相談窓口|公的な相談|専門の相談機関/.test(answer || "")) {
    return false;
  }
  if (mode === "fallback") {
    return true;
  }
  return /お問い合わせ|フォーム|お申し込みください|ご相談ください/.test(answer || "");
}

// 匿名セッションIDのサニタイズ（英数字・ハイフン・アンダースコアのみ最大32文字）
export function sanitizeSessionId(raw) {
  const s = String(raw || "").trim();
  if (!s || s.length > 32) return "";
  return /^[a-zA-Z0-9_-]+$/.test(s) ? s : "";
}

// 匿名セッションIDの枝番をインクリメントする（例: a1b2c3d4-1 -> a1b2c3d4-2）
export function incrementSessionBranch(sessionId) {
  const safe = sanitizeSessionId(sessionId);
  if (!safe) return "";
  const m = safe.match(/^([a-zA-Z0-9_]+)-(\d+)$/);
  if (!m) return safe;
  const nextBranch = Math.min(9999, Number(m[2]) + 1);
  return `${m[1]}-${nextBranch}`;
}

export function sendChatLog(env, ctx, entry) {
  const gasUrl = env && env.LOG_GAS_URL;
  const secret = env && env.LOG_SECRET;
  if (!gasUrl || !secret) return;

  const mode = entry.mode || "unknown";
  const topFaq = entry.topFaq || "";
  const sessionId = sanitizeSessionId(entry.sessionId);
  const contextUsed = Boolean(entry.contextUsed);
  const payload = {
    action: "chat",
    secret,
    mode,
    type: mode,
    source: entry.source || "自由入力",
    question: maskPersonalInfo(entry.question || ""),
    hitCount: typeof entry.hitCount === "number" ? entry.hitCount : 0,
    topScore: typeof entry.topScore === "number" ? entry.topScore : 0,
    topCategory: entry.topCategory || "",
    topFaq,
    matchedFaq: topFaq,
    hasContact: Boolean(entry.hasContact),
    answer: mode === "crisis" ? "" : maskPersonalInfo(entry.answer || ""),
    sessionId,
    contextUsed,
  };

  const task = (async () => {
    try {
      const res = await fetch(gasUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
        redirect: "follow",
      });
      const text = await res.text();
      if (!res.ok) {
        console.error("Chat log POST failed:", res.status, text.slice(0, 200));
        return;
      }
      try {
        const json = JSON.parse(text);
        if (!json.ok) {
          console.error("Chat log GAS error:", json.error || text.slice(0, 200));
        }
      } catch (_) {
        console.error("Chat log non-JSON response:", text.slice(0, 200));
      }
    } catch (err) {
      console.error("Chat log fetch error:", err && err.message ? err.message : String(err));
    }
  })();

  if (ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil(task);
  }
}
