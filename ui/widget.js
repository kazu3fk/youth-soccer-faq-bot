import { STYLES } from "./styles.js";
import { renderChatBodyHtml, renderChatClientScript } from "./chatPage.js";

const DEFAULT_API_BASE = "https://youth-soccer-faq-bot.example.workers.dev";

const WIDGET_STYLES = `
  :host {
    all: initial;
    font-family: -apple-system, BlinkMacSystemFont, "Hiragino Kaku Gothic ProN", "Yu Gothic", sans-serif;
  }
  #samplefc-chat-fab {
    position: fixed;
    right: 18px;
    bottom: 18px;
    z-index: 2147483000;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background: #065f46;
    color: #fff;
    border: 2px solid #a7f3d0;
    border-radius: 9999px;
    padding: 12px 18px;
    font-family: -apple-system, BlinkMacSystemFont, "Hiragino Kaku Gothic ProN", "Yu Gothic", sans-serif;
    font-size: 14px;
    font-weight: 700;
    line-height: 1;
    cursor: pointer;
    overflow: hidden;
    box-shadow: 0 6px 20px rgba(6, 95, 70, 0.38);
    touch-action: manipulation;
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
  }
  #samplefc-chat-fab.is-ready {
    opacity: 1;
    visibility: visible;
    pointer-events: auto;
    animation: samplefcFabGlow 3.6s ease-in-out infinite;
  }
  #samplefc-chat-fab.is-ready::after {
    content: "";
    position: absolute;
    top: 0;
    left: -120%;
    width: 55%;
    height: 100%;
    background: linear-gradient(
      90deg,
      rgba(255, 255, 255, 0) 0%,
      rgba(255, 255, 255, 0.45) 50%,
      rgba(255, 255, 255, 0) 100%
    );
    transform: skewX(-20deg);
    animation: samplefcFabSheen 3.6s ease-in-out infinite;
    pointer-events: none;
  }
  #samplefc-chat-fab.is-modal-open {
    display: none !important;
    animation: none !important;
  }
  #samplefc-chat-fab.is-modal-open::after {
    animation: none !important;
  }
  #samplefc-chat-fab:hover {
    background: #047857;
  }
  #samplefc-chat-fab svg {
    width: 19px;
    height: 19px;
    flex-shrink: 0;
    display: block;
  }
  @keyframes samplefcFabGlow {
    0%, 72%, 100% {
      box-shadow: 0 6px 20px rgba(6, 95, 70, 0.38), 0 0 0 0 rgba(16, 185, 129, 0);
    }
    86% {
      box-shadow: 0 6px 22px rgba(6, 95, 70, 0.45), 0 0 0 8px rgba(16, 185, 129, 0.32);
    }
  }
  @keyframes samplefcFabSheen {
    0%, 66% { left: -120%; }
    90%, 100% { left: 160%; }
  }
  @media (prefers-reduced-motion: reduce) {
    #samplefc-chat-fab.is-ready,
    #samplefc-chat-fab.is-ready::after {
      animation: none;
    }
  }

  #samplefc-chat-modal {
    position: fixed;
    inset: 0;
    z-index: 2147483001;
    background: rgba(0, 0, 0, 0.62);
    display: none;
    align-items: center;
    justify-content: center;
    padding: 14px;
    box-sizing: border-box;
    overscroll-behavior: contain;
  }
  #samplefc-chat-modal.is-open {
    display: flex;
  }
  #samplefc-chat-shell {
    width: 100%;
    max-width: 480px;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 8px;
  }
  #samplefc-chat-close {
    appearance: none;
    background: rgba(15, 23, 42, 0.85);
    color: #fff;
    border: 1px solid rgba(255, 255, 255, 0.35);
    border-radius: 9999px;
    padding: 6px 14px;
    font-family: -apple-system, BlinkMacSystemFont, "Hiragino Kaku Gothic ProN", "Yu Gothic", sans-serif;
    font-size: 13px;
    font-weight: 700;
    line-height: 1.3;
    cursor: pointer;
    touch-action: manipulation;
  }
  #samplefc-chat-close:hover {
    background: rgba(15, 23, 42, 0.96);
  }
  #samplefc-chat-dialog {
    width: 100%;
    height: min(82vh, 720px);
    background: #f4f7f5;
    border-radius: 14px;
    overflow: clip;
    box-shadow: 0 18px 48px rgba(0, 0, 0, 0.35);
    display: flex;
    flex-direction: column;
  }
  @media (max-width: 600px) {
    #samplefc-chat-fab {
      right: 14px;
      bottom: 14px;
      padding: 11px 16px;
      font-size: 13.5px;
    }
    #samplefc-chat-modal {
      padding: 10px;
    }
    #samplefc-chat-dialog {
      border-radius: 12px;
      height: 82vh;
    }
  }
`;

export function renderWidgetScript(apiBase = DEFAULT_API_BASE) {
  const normalizedBase = String(apiBase || DEFAULT_API_BASE).replace(/\/+$/, "");
  const combinedCss = WIDGET_STYLES + "\n" + STYLES;
  const widgetMarkup = `<button type="button" id="samplefc-chat-fab" aria-label="Sample FC AI質問チャットを開く">
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>
  </svg>
  <span>質問チャット</span>
</button>
<div id="samplefc-chat-modal" role="dialog" aria-modal="true" aria-label="Sample FC AI質問チャット">
  <div id="samplefc-chat-shell">
    <button type="button" id="samplefc-chat-close" aria-label="チャットを閉じる">× 閉じる</button>
    <div id="samplefc-chat-dialog">
      <div class="samplefc-widget-app">
${renderChatBodyHtml()}
      </div>
    </div>
  </div>
</div>`;

  return `(function () {
  "use strict";

  if (window.__samplefcChatInitialized) return;
  if (
    location.hostname.indexOf("cms.") === 0 ||
    location.search.indexOf("cmsEdit") !== -1
  ) {
    return;
  }
  window.__samplefcChatInitialized = true;

  const API_BASE = ${JSON.stringify(normalizedBase)};
  const WIDGET_CSS = ${JSON.stringify(combinedCss)};
  const WIDGET_HTML = ${JSON.stringify(widgetMarkup)};

  let openInquiryHandler = null;
  let pendingOpenInquiry = Boolean(window.__samplefcPendingOpenInquiry);
  if (pendingOpenInquiry) {
    window.__samplefcPendingOpenInquiry = false;
  }

  function requestOpenInquiry() {
    if (typeof openInquiryHandler === "function") {
      openInquiryHandler();
    } else {
      pendingOpenInquiry = true;
    }
  }

  // 外部ボタン（Jimdoお問い合わせページ等）からのフォーム直接起動口
  window.samplefcOpenInquiryForm = requestOpenInquiry;
  window.addEventListener("samplefc:open-inquiry", requestOpenInquiry);
  document.addEventListener("click", function (e) {
    const target = e && e.target;
    if (!target || typeof target.closest !== "function") return;
    const trigger = target.closest("[data-samplefc-open-inquiry]");
    if (!trigger) return;
    if (typeof e.preventDefault === "function") e.preventDefault();
    requestOpenInquiry();
  });

${renderChatClientScript()}

  function isSplashActive() {
    return (
      document.documentElement.classList.contains("samplefc-splash-pending") ||
      !!document.getElementById("samplefc-splash")
    );
  }

  function boot() {
    if (!document.body) return;
    if (document.getElementById("samplefc-chat-host")) return;

    const host = document.createElement("div");
    host.id = "samplefc-chat-host";
    document.body.appendChild(host);

    const shadow = host.attachShadow({ mode: "open" });
    const styleEl = document.createElement("style");
    styleEl.textContent = WIDGET_CSS;
    shadow.appendChild(styleEl);

    const container = document.createElement("div");
    container.innerHTML = WIDGET_HTML;
    while (container.firstChild) {
      shadow.appendChild(container.firstChild);
    }

    const fabEl = shadow.getElementById("samplefc-chat-fab");
    const modalEl = shadow.getElementById("samplefc-chat-modal");
    const closeBtn = shadow.getElementById("samplefc-chat-close");

    let isOpen = false;
    let chatMounted = false;
    let chatController = null;
    let savedBodyOverflow = "";

    function showFab() {
      if (fabEl) {
        fabEl.classList.add("is-ready");
      }
    }

    if (!isSplashActive()) {
      showFab();
    } else {
      let revealed = false;
      const reveal = function () {
        if (revealed) return;
        revealed = true;
        clearInterval(pollTimer);
        clearTimeout(failsafeTimer);
        showFab();
      };
      const pollTimer = setInterval(function () {
        if (!isSplashActive()) {
          reveal();
        }
      }, 150);
      const failsafeTimer = setTimeout(reveal, 6500);
    }

    function openModal(mode) {
      const targetMode = mode === "inquiry" ? "inquiry" : "chat";
      if (!isOpen) {
        isOpen = true;
        savedBodyOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        fabEl.classList.add("is-modal-open");
        modalEl.classList.add("is-open");
      }
      modalEl.setAttribute(
        "aria-label",
        targetMode === "inquiry" ? "Sample FC お問い合わせフォーム" : "Sample FC AI質問チャット"
      );

      if (!chatMounted) {
        chatMounted = true;
        chatController = mountSampleFcChat(shadow, API_BASE, {
          initialMode: targetMode === "inquiry" ? "trial" : "chat",
          onRequestCloseModal: closeModal,
        });
      } else if (chatController) {
        if (targetMode === "inquiry") {
          chatController.openTrialDirect();
        } else {
          chatController.openChat();
        }
      }
    }

    function openChatModal() {
      openModal("chat");
    }

    function openInquiryModal() {
      openModal("inquiry");
    }

    openInquiryHandler = openInquiryModal;

    function closeModal() {
      if (!isOpen) return;
      isOpen = false;
      modalEl.classList.remove("is-open");
      fabEl.classList.remove("is-modal-open");
      document.body.style.overflow = savedBodyOverflow;
    }

    fabEl.addEventListener("click", openChatModal);
    closeBtn.addEventListener("click", closeModal);
    modalEl.addEventListener("click", function (e) {
      if (e.target === modalEl) {
        closeModal();
      }
    });
    document.addEventListener("keydown", function (e) {
      if (isOpen && e.key === "Escape") {
        closeModal();
      }
    });

    if (pendingOpenInquiry || window.__samplefcPendingOpenInquiry) {
      pendingOpenInquiry = false;
      window.__samplefcPendingOpenInquiry = false;
      openInquiryModal();
    }
  }

  if (document.body) {
    boot();
  } else {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  }
})();
`;
}
