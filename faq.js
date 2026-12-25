import { CONFIG } from "./config.js";
import { normalizeText } from "./utils.js";

let memoryCache = {
  updatedAt: 0,
  faqs: [],
  synonyms: [],
};

export function invalidateFaqCache() {
  memoryCache = {
    updatedAt: 0,
    faqs: [],
    synonyms: [],
  };
}

export async function loadFaqData(options = {}) {
  const now = Date.now();
  const forceRefresh = Boolean(options && options.forceRefresh);
  if (
    !forceRefresh &&
    memoryCache.faqs.length > 0 &&
    now - memoryCache.updatedAt < CONFIG.CACHE_TTL_MS
  ) {
    return memoryCache;
  }

  const faqUrl = forceRefresh ? `${CONFIG.FAQ_CSV_URL}&_cb=${now}` : CONFIG.FAQ_CSV_URL;
  const synUrl = forceRefresh ? `${CONFIG.SYNONYMS_CSV_URL}&_cb=${now}` : CONFIG.SYNONYMS_CSV_URL;
  const fetchOpts = forceRefresh
    ? { cf: { cacheTtl: 0, cacheEverything: false } }
    : { cf: { cacheTtl: 3600, cacheEverything: true } };

  const [faqRes, synRes] = await Promise.all([
    fetch(faqUrl, fetchOpts),
    fetch(synUrl, fetchOpts),
  ]);

  if (!faqRes.ok) throw new Error("FAQ CSV fetch failed");

  const faqRows = parseCsv(await faqRes.text());
  const faqs = [];
  for (let i = 1; i < faqRows.length; i++) {
    const row = faqRows[i];
    const category = (row[0] || "").trim();
    const q = (row[1] || "").trim();
    const a = (row[2] || "").trim();
    const keywords = (row[3] || "").trim();
    if (q && a) {
      faqs.push({ category: category || "その他", q, a, keywords });
    }
  }

  const synonyms = [];
  if (synRes.ok) {
    const synRows = parseCsv(await synRes.text());
    for (let i = 0; i < synRows.length; i++) {
      const words = synRows[i]
        .join(",")
        .split(/[,、\s]+/)
        .map((w) => normalizeText(w))
        .filter((w) => w.length >= 2);
      if (words.length >= 2) {
        synonyms.push(Array.from(new Set(words)));
      }
    }
  }

  memoryCache = { updatedAt: now, faqs, synonyms };
  return memoryCache;
}

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (c === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (c === '"') {
        inQuotes = false;
      } else {
        cell += c;
      }
    } else {
      if (c === '"') {
        inQuotes = true;
      } else if (c === ",") {
        row.push(cell);
        cell = "";
      } else if (c === "\r" && next === "\n") {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = "";
        i++;
      } else if (c === "\n") {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = "";
      } else {
        cell += c;
      }
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export function searchFaqsWithScore(query, faqs, synonymGroups, limit = 8) {
  const normQuery = normalizeText(query);
  if (!normQuery) return [];

  const baseTokens = normQuery
    .split(/[\s、。？！?!・/／()（）「」]+/)
    .filter((t) => t.length >= 2);

  const matchedGroups = synonymGroups.filter((group) =>
    group.some((w) => normQuery.includes(w))
  );

  const bigrams = [];
  const compact = normQuery.replace(/[\s、。？！?!]/g, "");
  for (let i = 0; i < compact.length - 1; i++) {
    bigrams.push(compact.slice(i, i + 2));
  }

  return faqs
    .map((faq) => {
      const qNorm = normalizeText(faq.q);
      const aNorm = normalizeText(faq.a);
      const kNorm = normalizeText(faq.keywords);
      const cNorm = normalizeText(faq.category);
      let score = 0;

      const kwList = Array.from(
        new Set(
          (faq.keywords || "")
            .split(/[,、\s/／・]+/)
            .map((w) => normalizeText(w))
            .filter((w) => w.length >= 2)
        )
      );
      for (const kw of kwList) {
        if (normQuery.includes(kw)) {
          score += 18;
        }
      }

      for (const t of baseTokens) {
        if (kNorm.includes(t)) score += 10;
        if (qNorm.includes(t)) score += 8;
        if (cNorm.includes(t)) score += 5;
        if (aNorm.includes(t)) score += 3;
      }

      for (const group of matchedGroups) {
        let groupScore = 0;
        for (const w of group) {
          if (kNorm.includes(w)) groupScore = Math.max(groupScore, 12);
          else if (qNorm.includes(w)) groupScore = Math.max(groupScore, 10);
          else if (cNorm.includes(w)) groupScore = Math.max(groupScore, 6);
          else if (aNorm.includes(w)) groupScore = Math.max(groupScore, 4);
        }
        score += groupScore;
      }

      for (const bg of bigrams) {
        if (qNorm.includes(bg)) score += 1.5;
        if (kNorm.includes(bg)) score += 1.5;
        if (aNorm.includes(bg)) score += 0.5;
      }

      return { faq, score };
    })
    .filter((item) => item.score >= 3)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

// 単体質問のみで十分なヒットとみなすスコア閾値（管理画面の要チェック基準 topScore < 15 と整合）
export const STANDALONE_SUFFICIENT_SCORE = 15;

// 直前文脈を考慮した2段階FAQ検索（話題転換時の誤爆防止付き）
export function searchFaqsWithContext(query, faqs, synonymGroups, options = {}) {
  const limit = typeof options.limit === "number" ? options.limit : 8;
  const sufficientScore =
    typeof options.sufficientScore === "number"
      ? options.sufficientScore
      : STANDALONE_SUFFICIENT_SCORE;
  const history = Array.isArray(options.history) ? options.history : [];
  const lastContext = options.lastContext && typeof options.lastContext === "object"
    ? options.lastContext
    : null;

  // 1段階目：今回の質問単体で通常検索
  const standaloneScored = searchFaqsWithScore(query, faqs, synonymGroups, limit);
  const standaloneTop = standaloneScored[0] || null;
  const standaloneTopScore = standaloneTop ? standaloneTop.score : 0;
  const standaloneTopCategory = standaloneTop ? String(standaloneTop.faq.category || "").trim() : "";
  const lastCategory = lastContext ? String(lastContext.category || "").trim() : "";

  // 単体で十分なスコアが出た場合は過去文脈に引きずられず今回の結果を優先
  if (standaloneTopScore >= sufficientScore) {
    const topicSwitched = Boolean(
      lastCategory && standaloneTopCategory && lastCategory !== standaloneTopCategory
    );
    return {
      scoredFaqs: standaloneScored,
      contextUsed: false,
      topicSwitched,
      standaloneTopScore,
    };
  }

  // 2段階目：ヒットなしまたは低スコアの場合のみ、直前ユーザー質問・直前FAQを補助参照して再検索
  const contextParts = [];
  for (const item of history) {
    if (item && item.role === "user" && typeof item.text === "string" && item.text.trim()) {
      contextParts.push(item.text.trim());
    }
  }
  const lastFaqQ = lastContext ? String(lastContext.faqQ || "").trim() : "";
  if (lastFaqQ && !contextParts.includes(lastFaqQ)) {
    contextParts.push(lastFaqQ);
  }

  if (contextParts.length === 0) {
    return {
      scoredFaqs: standaloneScored,
      contextUsed: false,
      topicSwitched: false,
      standaloneTopScore,
    };
  }

  const combinedQuery = contextParts.join(" ") + " " + String(query || "").trim();
  const contextScored = searchFaqsWithScore(combinedQuery, faqs, synonymGroups, limit);

  // 単体結果と文脈補助結果を重複排除してマージ（高いスコアを採用）
  const mergedMap = new Map();
  for (const item of standaloneScored) {
    mergedMap.set(item.faq.q, item);
  }
  for (const item of contextScored) {
    const existing = mergedMap.get(item.faq.q);
    if (!existing || item.score > existing.score) {
      mergedMap.set(item.faq.q, item);
    }
  }

  const merged = Array.from(mergedMap.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return {
    scoredFaqs: merged,
    contextUsed: contextScored.length > 0,
    topicSwitched: false,
    standaloneTopScore,
  };
}
