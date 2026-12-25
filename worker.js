import { getCorsHeaders, jsonResponse } from "./utils.js";
import {
  detectHasContact,
  sendChatLog,
  sanitizeSessionId,
  incrementSessionBranch,
} from "./logger.js";
import { loadFaqData, searchFaqsWithContext } from "./faq.js";
import {
  isOffTopicQuestion,
  handleSpecialIntent,
  askGemma,
  isAiQuotaError,
  sanitizeHistory,
} from "./ai.js";
import { renderHtml } from "./ui/chatPage.js";
import { renderWidgetScript } from "./ui/widget.js";
import { handleAdminApi, getAdminSecurityHeaders } from "./adminApi.js";
import { renderAdminHtml } from "./ui/adminPage.js";

const EMAIL_SIMPLE_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TRIAL_MIN_ELAPSED_MS = 3000;
const TRIAL_MAX_MESSAGE_LEN = 2000;
const TRIAL_MAX_FIELD_LEN = 200;

// 直前ヒット文脈（カテゴリ・FAQ質問）のサニタイズ
export function sanitizeLastContext(raw) {
  if (!raw || typeof raw !== "object") return null;
  const category = typeof raw.category === "string" ? raw.category.trim().slice(0, 100) : "";
  const faqQ = typeof raw.faqQ === "string" ? raw.faqQ.trim().slice(0, 150) : "";
  if (!category && !faqQ) return null;
  return { category, faqQ };
}

// 体験・見学・お問い合わせフォームの入力・スパム検証
export function validateTrialPayload(body) {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "リクエスト形式が不正です。" };
  }

  // 1) ハニーポット検証
  const hpVal = (String(body.website || "") + String(body.hp || "")).trim();
  if (hpVal.length > 0) {
    return { ok: false, error: "送信を完了できませんでした。" };
  }

  // 2) 送信所要時間検証（3000ms 未満は Bot 判定）
  const elapsed = Number(body.clientElapsedMs);
  if (!Number.isFinite(elapsed) || elapsed < TRIAL_MIN_ELAPSED_MS) {
    return {
      ok: false,
      error: "送信が早すぎます。内容をご確認のうえ再度お試しください。",
    };
  }

  // 3) 営業・勧誘否定チェック検証
  if (body.nonSalesConfirmed !== true) {
    return {
      ok: false,
      error: "営業・セールス・勧誘目的ではないことの確認チェックが必要です。",
    };
  }

  // 4) 必須項目・形式・文字数検証
  const inquiryType = String(body.inquiryType || "").trim();
  const childName = String(body.childName || "").trim();
  const grade = String(body.grade || "").trim();
  const school = String(body.school || "").trim();
  const email = String(body.email || "").trim();
  const phone = String(body.phone || "").trim();
  const message = String(body.message || "").trim();
  const referralSource = String(body.referralSource || "").trim();
  const referralDetail = String(body.referralDetail || "").trim();

  if (!inquiryType || !childName || !grade || !school || !email || !referralSource) {
    return { ok: false, error: "必須項目をすべてご入力ください。" };
  }

  if (!EMAIL_SIMPLE_RE.test(email)) {
    return { ok: false, error: "メールアドレスの形式が正しくありません。" };
  }

  if (message.length > TRIAL_MAX_MESSAGE_LEN) {
    return {
      ok: false,
      error: "お問い合わせ内容は2000文字以内でご入力ください。",
    };
  }

  if (
    inquiryType.length > TRIAL_MAX_FIELD_LEN ||
    childName.length > TRIAL_MAX_FIELD_LEN ||
    grade.length > TRIAL_MAX_FIELD_LEN ||
    school.length > TRIAL_MAX_FIELD_LEN ||
    email.length > TRIAL_MAX_FIELD_LEN ||
    phone.length > TRIAL_MAX_FIELD_LEN ||
    referralSource.length > TRIAL_MAX_FIELD_LEN ||
    referralDetail.length > TRIAL_MAX_FIELD_LEN
  ) {
    return { ok: false, error: "入力文字数が上限を超えています。" };
  }

  return {
    ok: true,
    data: {
      inquiryType,
      childName,
      grade,
      school,
      email,
      phone,
      message,
      referralSource,
      referralDetail,
      nonSalesConfirmed: true,
      clientElapsedMs: Math.round(elapsed),
    },
  };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // 管理者UI（/admin）および管理者API（/api/admin/*）
    if (request.method === "GET" && (url.pathname === "/admin" || url.pathname === "/admin/")) {
      return new Response(renderAdminHtml(), {
        headers: getAdminSecurityHeaders({
          "content-type": "text/html; charset=UTF-8",
        }),
      });
    }

    if (url.pathname.startsWith("/api/admin/")) {
      return handleAdminApi(request, env, ctx);
    }

    if (request.method === "OPTIONS" && url.pathname.startsWith("/api/")) {
      return new Response(null, {
        status: 204,
        headers: getCorsHeaders(request),
      });
    }

    if (request.method === "GET" && url.pathname === "/") {
      return new Response(renderHtml(), {
        headers: { "content-type": "text/html; charset=UTF-8" },
      });
    }

    if (request.method === "GET" && url.pathname === "/widget.js") {
      return new Response(renderWidgetScript(url.origin), {
        headers: {
          "content-type": "application/javascript; charset=UTF-8",
          "cache-control": "no-cache",
        },
      });
    }

    if (request.method === "GET" && url.pathname === "/api/faqs") {
      try {
        const data = await loadFaqData();
        return jsonResponse({ faqs: data.faqs }, 200, request);
      } catch (e) {
        return jsonResponse({ error: "FAQデータの読み込みに失敗しました。" }, 500, request);
      }
    }

    // 体験・見学・お問い合わせ申込（AI・マスキングを通さず GAS へ直接転送）
    if (request.method === "POST" && url.pathname === "/api/trial") {
      try {
        const body = await request.json();
        const validated = validateTrialPayload(body);
        if (!validated.ok) {
          return jsonResponse({ ok: false, error: validated.error }, 400, request);
        }

        const gasUrl = env && env.LOG_GAS_URL;
        const secret = env && env.LOG_SECRET;
        if (!gasUrl || !secret) {
          return jsonResponse(
            { ok: false, error: "現在申込受付の設定が未完了です。時間をおいてお試しください。" },
            500,
            request
          );
        }

        const gasPayload = {
          action: "trial",
          secret,
          ...validated.data,
        };

        const gasRes = await fetch(gasUrl, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(gasPayload),
          redirect: "follow",
        });

        const text = await gasRes.text();
        if (!gasRes.ok) {
          console.error("Trial GAS POST failed:", gasRes.status, text.slice(0, 200));
          return jsonResponse(
            { ok: false, error: "送信処理でエラーが発生しました。時間をおいて再度お試しください。" },
            502,
            request
          );
        }

        let gasJson = null;
        try {
          gasJson = JSON.parse(text);
        } catch (_) {
          console.error("Trial GAS non-JSON response:", text.slice(0, 200));
          return jsonResponse(
            { ok: false, error: "送信結果の確認に失敗しました。時間をおいて再度お試しください。" },
            502,
            request
          );
        }

        if (gasJson && gasJson.ok === true) {
          return jsonResponse({ ok: true }, 200, request);
        }

        return jsonResponse(
          {
            ok: false,
            error: (gasJson && gasJson.error) || "送信に失敗しました。内容をご確認のうえ再度お試しください。",
          },
          400,
          request
        );
      } catch (e) {
        return jsonResponse(
          { ok: false, error: "送信中にエラーが発生しました。時間をおいて再度お試しください。" },
          400,
          request
        );
      }
    }

    // カテゴリボタン等からのFAQタップログ記録
    if (request.method === "POST" && url.pathname === "/api/log-faq") {
      try {
        const body = await request.json();
        const question = String(body.question || "").trim();
        const answer = String(body.answer || "").trim();
        const category = String(body.category || "").trim();
        if (!question) {
          return jsonResponse({ ok: false }, 400, request);
        }

        const hasContact =
          typeof body.hasContact === "boolean"
            ? body.hasContact
            : detectHasContact(answer, "faq");
        const sessionId = sanitizeSessionId(body.sessionId);

        sendChatLog(env, ctx, {
          mode: "faq",
          source: "FAQタップ",
          question,
          hitCount: 1,
          topScore: 100,
          topCategory: category,
          topFaq: question,
          hasContact,
          answer,
          sessionId,
          contextUsed: false,
        });

        return jsonResponse({ ok: true }, 200, request);
      } catch (e) {
        return jsonResponse({ ok: false }, 400, request);
      }
    }

    if (request.method === "POST" && url.pathname === "/api/ask") {
      try {
        const body = await request.json();
        const question = (body.question || "").trim();
        if (!question) {
          return jsonResponse({ error: "質問を入力してください。" }, 400, request);
        }
        if (question.length > 300) {
          return jsonResponse({ error: "質問は300文字以内で入力してください。" }, 400, request);
        }

        const rawSessionId = sanitizeSessionId(body.sessionId);
        const history = sanitizeHistory(body.history);
        const lastContext = sanitizeLastContext(body.lastContext);

        const special = handleSpecialIntent(question);
        if (special) {
          sendChatLog(env, ctx, {
            mode: special.mode,
            source: "自由入力",
            question,
            hitCount: 0,
            topScore: 0,
            topCategory: "",
            topFaq: "",
            hasContact: false,
            answer: special.answer,
            sessionId: rawSessionId,
            contextUsed: false,
          });
          return jsonResponse(
            {
              ...special,
              sessionId: rawSessionId,
              topicSwitched: false,
              contextUsed: false,
            },
            200,
            request
          );
        }

        const isOffTopic = isOffTopicQuestion(question);
        const data = await loadFaqData();
        const searchResult = isOffTopic
          ? { scoredFaqs: [], contextUsed: false, topicSwitched: false, standaloneTopScore: 0 }
          : searchFaqsWithContext(question, data.faqs, data.synonyms, {
              history,
              lastContext,
              limit: 8,
            });
        const scoredFaqs = searchResult.scoredFaqs;
        const contextUsed = searchResult.contextUsed;
        const topicSwitched = searchResult.topicSwitched;
        const effectiveSessionId =
          topicSwitched && rawSessionId ? incrementSessionBranch(rawSessionId) : rawSessionId;
        const effectiveHistory = topicSwitched || isOffTopic ? [] : history;
        const topFaqs = scoredFaqs.map((item) => item.faq);
        const topItem = scoredFaqs[0] || null;
        const topCategory = topItem ? topItem.faq.category : "";
        const topFaq = topItem ? topItem.faq.q : "";

        if (env.AI) {
          try {
            const aiAnswer = await askGemma(
              env.AI,
              question,
              topFaqs,
              isOffTopic,
              effectiveHistory
            );
            if (aiAnswer) {
              const isCrisisReply = /相談窓口|公的な相談|専門の相談機関/.test(aiAnswer);
              const replyMode = isCrisisReply
                ? "crisis"
                : isOffTopic
                  ? "offtopic"
                  : "ai";

              const hasContact = detectHasContact(aiAnswer, replyMode);
              sendChatLog(env, ctx, {
                mode: replyMode,
                source: "自由入力",
                question,
                hitCount: scoredFaqs.length,
                topScore: topItem ? topItem.score : 0,
                topCategory,
                topFaq,
                hasContact,
                answer: aiAnswer,
                sessionId: effectiveSessionId,
                contextUsed,
              });

              return jsonResponse(
                {
                  mode: replyMode,
                  closeContact: isCrisisReply,
                  hasContact,
                  answer: aiAnswer,
                  sessionId: effectiveSessionId,
                  topicSwitched,
                  contextUsed,
                  topCategory: isCrisisReply || isOffTopic ? "" : topCategory,
                  topFaq: isCrisisReply || isOffTopic ? "" : topFaq,
                  related:
                    isCrisisReply || isOffTopic
                      ? []
                      : topFaqs.slice(0, 3).map((f) => ({ q: f.q, a: f.a, category: f.category })),
                },
                200,
                request
              );
            }
          } catch (aiErr) {
            if (isAiQuotaError(aiErr)) {
              const quotaAnswer =
                "本日のAI自由質問の上限に達しました。下のカテゴリFAQ、スケジュール確認、体験・見学のお申し込みは引き続きご利用いただけます。";

              sendChatLog(env, ctx, {
                mode: "quota_fallback",
                source: "自由入力",
                question,
                hitCount: scoredFaqs.length,
                topScore: topItem ? topItem.score : 0,
                topCategory,
                topFaq,
                hasContact: true,
                answer: quotaAnswer,
                sessionId: effectiveSessionId,
                contextUsed,
              });

              return jsonResponse(
                {
                  mode: "quota_fallback",
                  aiQuotaExceeded: true,
                  closeContact: false,
                  hasContact: true,
                  answer: quotaAnswer,
                  sessionId: effectiveSessionId,
                  topicSwitched,
                  contextUsed,
                  topCategory,
                  topFaq,
                  related: topFaqs.slice(0, 3).map((f) => ({ q: f.q, a: f.a, category: f.category })),
                },
                200,
                request
              );
            }
            // その他のAIエラーは通常フォールバックへ進む
          }
        }

        if (isOffTopic) {
          const offTopicFallback =
            "こちらはSample FC（少年サッカーチーム）の案内チャットのため、その話題にはお答えできないんです。サッカーやチームのことで気になることがあれば、いつでも聞いてくださいね。";

          sendChatLog(env, ctx, {
            mode: "offtopic",
            source: "自由入力",
            question,
            hitCount: 0,
            topScore: 0,
            topCategory: "",
            topFaq: "",
            hasContact: false,
            answer: offTopicFallback,
            sessionId: effectiveSessionId,
            contextUsed: false,
          });

          return jsonResponse(
            {
              mode: "offtopic",
              closeContact: false,
              answer: offTopicFallback,
              sessionId: effectiveSessionId,
              topicSwitched: false,
              contextUsed: false,
              related: [],
            },
            200,
            request
          );
        }

        const fallbackAnswer =
          topFaqs.length > 0
            ? "現在AI応答が混み合っているため、関連するよくある質問を表示しています。"
            : "該当するよくある質問が見つかりませんでした。すみませんが、ホームページのお問い合わせフォームから直接聞いてみてくださいね。";

        sendChatLog(env, ctx, {
          mode: "fallback",
          source: "自由入力",
          question,
          hitCount: scoredFaqs.length,
          topScore: topItem ? topItem.score : 0,
          topCategory,
          topFaq,
          hasContact: true,
          answer: fallbackAnswer,
          sessionId: effectiveSessionId,
          contextUsed,
        });

        return jsonResponse(
          {
            mode: "fallback",
            closeContact: false,
            hasContact: true,
            answer: fallbackAnswer,
            sessionId: effectiveSessionId,
            topicSwitched,
            contextUsed,
            topCategory,
            topFaq,
            related: topFaqs.slice(0, 3).map((f) => ({ q: f.q, a: f.a, category: f.category })),
          },
          200,
          request
        );
      } catch (e) {
        return jsonResponse(
          { error: "処理中にエラーが発生しました。時間をおいてお試しください。" },
          500,
          request
        );
      }
    }

    return new Response("Not Found", { status: 404 });
  },
};
