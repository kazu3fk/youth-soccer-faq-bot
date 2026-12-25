export const STYLES = `
  * { box-sizing: border-box; }
  html, body {
    height: 100%;
    overflow: hidden;
  }
  body, .samplefc-widget-app {
    position: relative;
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Hiragino Kaku Gothic ProN", "Yu Gothic", sans-serif;
    background: #f4f7f5;
    color: #1f2937;
    display: flex;
    flex-direction: column;
    height: 100%;
    overflow: hidden;
  }
  .samplefc-widget-app .header-home {
    display: none !important;
  }
  header {
    background: #065f46;
    color: #fff;
    padding: 10px 12px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    flex-shrink: 0;
  }
  header h1 {
    margin: 0;
    font-size: clamp(12.5px, 3.4vw, 15px);
    font-weight: 700;
    white-space: nowrap;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .header-links {
    display: flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
  }
  .header-links a,
  .header-links button {
    color: #fff;
    text-decoration: none;
    font-size: 11.5px;
    font-family: inherit;
    line-height: 1.2;
    border: 1px solid rgba(255,255,255,0.65);
    padding: 5px 8px;
    border-radius: 6px;
    white-space: nowrap;
    cursor: pointer;
    touch-action: manipulation;
  }
  .header-links .header-reset {
    background: transparent;
    color: rgba(255,255,255,0.9);
    border-color: rgba(255,255,255,0.45);
    font-weight: 500;
  }
  .header-links .header-reset:hover {
    background: rgba(255,255,255,0.14);
    border-color: rgba(255,255,255,0.75);
  }
  .header-links .header-reset.is-confirm {
    background: rgba(255,255,255,0.2);
    color: #fff;
    border-color: #fde68a;
    font-weight: 700;
  }
  .header-links .header-contact {
    background: #fbbf24;
    color: #064e3b;
    border-color: #fde68a;
    font-weight: 700;
  }
  .header-links .header-contact:hover {
    background: #f59e0b;
  }
  @media (max-width: 400px) {
    header {
      padding: 9px 9px;
      gap: 4px;
    }
    header h1 {
      font-size: 12.5px;
    }
    .header-links {
      gap: 4px;
    }
    .header-links a,
    .header-links button {
      font-size: 11px;
      padding: 4px 6px;
    }
  }
  .is-hidden {
    display: none !important;
  }

  /* ビューコンテナ（チャット／スケジュール切替用） */
  .view-pane {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  .notice {
    background: #fffbeb;
    color: #78350f;
    font-size: 12px;
    padding: 7px 14px;
    border-bottom: 1px solid #fde68a;
    flex-shrink: 0;
  }
  .categories-wrap {
    background: #fff;
    padding: 8px 12px;
    border-bottom: 1px solid #d1dfd8;
    flex-shrink: 0;
  }
  .categories-row {
    display: flex;
    flex-wrap: nowrap;
    overflow-x: auto;
    overscroll-behavior: contain;
    gap: 6px;
    scrollbar-width: none;
  }
  .categories-row::-webkit-scrollbar {
    display: none;
  }
  .categories-extra {
    display: none;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 8px;
    padding-top: 8px;
    border-top: 1px dashed #d1dfd8;
  }
  .categories-extra.open {
    display: flex;
  }
  .cat-btn {
    border: 1px solid #a7f3d0;
    background: #ecfdf5;
    color: #065f46;
    border-radius: 16px;
    padding: 5px 11px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
    flex-shrink: 0;
    touch-action: manipulation;
  }
  .cat-btn:hover { background: #d1fae5; }
  .cat-btn.sub {
    border-color: #cbd5e1;
    background: #f8fafc;
    color: #334155;
    font-weight: 500;
  }
  .cat-btn.sub:hover { background: #e2e8f0; }
  .cat-btn.toggle {
    border-color: #94a3b8;
    background: #fff;
    color: #475569;
    font-weight: 600;
  }
  #chat {
    flex: 1;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .msg {
    max-width: 88%;
    padding: 10px 13px;
    border-radius: 12px;
    font-size: 14px;
    line-height: 1.6;
    white-space: pre-wrap;
    word-break: break-word;
  }
  .bot {
    align-self: flex-start;
    background: #fff;
    border: 1px solid #dce5e0;
  }
  .ai-disclaimer {
    margin-top: 7px;
    font-size: 11.5px;
    line-height: 1.45;
    color: #666;
    white-space: normal;
  }
  .user {
    align-self: flex-end;
    background: #059669;
    color: #fff;
  }
  .faq-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 8px;
  }
  .faq-item-btn {
    text-align: left;
    background: #f1f5f3;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    padding: 8px 10px;
    font-size: 13px;
    color: #0f172a;
    cursor: pointer;
    touch-action: manipulation;
  }
  .faq-item-btn:hover { background: #e2ece7; }
  .action-section {
    margin-top: 10px;
  }
  .match-links-note {
    font-size: 11.5px;
    line-height: 1.5;
    color: #4b5563;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 7px 9px;
    margin-bottom: 8px;
    white-space: normal;
  }
  .action-links {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
  }
  .action-btn {
    display: inline-block;
    color: #fff !important;
    text-decoration: none;
    padding: 7px 12px;
    border-radius: 6px;
    font-size: 12.5px;
    font-weight: 600;
    border: none;
    cursor: pointer;
    font-family: inherit;
    line-height: 1.4;
    touch-action: manipulation;
  }
  .action-btn.schedule {
    background: #065f46;
  }
  .action-btn.schedule:hover {
    background: #047857;
  }
  .action-btn.match-results {
    background: #065f46;
  }
  .action-btn.match-results:hover {
    background: #047857;
  }
  .action-btn.staff-link {
    background: #065f46;
  }
  .action-btn.staff-link:hover {
    background: #047857;
  }
  .action-btn.fa-link {
    background: #ecfdf5;
    color: #065f46 !important;
    border: 1px solid #10b981;
  }
  .action-btn.fa-link:hover {
    background: #d1fae5;
  }
  .input-area {
    background: #fff;
    border-top: 1px solid #d1dfd8;
    padding: 10px 12px;
    display: flex;
    gap: 8px;
    flex-shrink: 0;
    touch-action: manipulation;
  }
  #qInput {
    flex: 1;
    padding: 10px 12px;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    font-size: 15px;
    touch-action: manipulation;
  }
  #qInput:focus {
    outline: 2px solid #a7f3d0;
    border-color: #059669;
  }
  #sendBtn {
    background: #065f46;
    color: #fff;
    border: none;
    border-radius: 8px;
    padding: 0 16px;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
    touch-action: manipulation;
  }
  #sendBtn:disabled {
    background: #94a3b8;
    cursor: not-allowed;
  }

  /* ===== スケジュールビュー ===== */
  .schedule-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 12px;
    background: #ecfdf5;
    border-bottom: 1px solid #a7f3d0;
    flex-shrink: 0;
  }
  .back-chat-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    background: #065f46;
    color: #fff;
    border: none;
    border-radius: 999px;
    padding: 6px 13px;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    font-family: inherit;
    touch-action: manipulation;
  }
  .back-chat-btn:hover {
    background: #047857;
  }
  .schedule-ext-link {
    font-size: 12px;
    font-weight: 600;
    color: #065f46;
    text-decoration: underline;
    white-space: nowrap;
    touch-action: manipulation;
  }
  .schedule-scroll {
    flex: 1;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 10px;
    background: #f4f7f5;
  }

  #samplefc-schedule-app {
    color: #222;
    background: #fff;
    border-radius: 12px;
    padding: 12px;
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.06);
  }
  .fc-header {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 6px;
    border-bottom: 3px solid #1b7f46;
    padding-bottom: 10px;
    margin-bottom: 12px;
  }
  .fc-title { margin: 0; color: #1b7f46; line-height: 1.3; }
  .fc-title-month { display: block; font-size: 13px; font-weight: bold; color: #145c32; margin-bottom: 2px; }
  .fc-title-main { display: block; font-size: 17px; font-weight: bold; color: #1b7f46; }
  .fc-updated { font-size: 11px; color: #666; }
  .fc-month-tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
  .fc-month-btn {
    border: 2px solid #1b7f46;
    background: #fff;
    color: #1b7f46;
    border-radius: 999px;
    padding: 5px 13px;
    font-size: 13px;
    font-weight: bold;
    cursor: pointer;
    touch-action: manipulation;
  }
  .fc-month-btn.active { background: #1b7f46; color: #fff; }
  .fc-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; }
  .fc-pdf-btn {
    display: inline-block;
    text-decoration: none;
    font-size: 12px;
    font-weight: bold;
    padding: 7px 12px;
    border-radius: 8px;
    touch-action: manipulation;
  }
  .fc-pdf-btn.primary { background: #1b7f46; color: #fff; }
  .fc-pdf-btn:hover { opacity: 0.85; }
  .fc-view-switch { display: flex; gap: 6px; margin-bottom: 10px; }
  .fc-view-btn {
    flex: 1;
    border: 2px solid #1b7f46;
    background: #fff;
    color: #1b7f46;
    border-radius: 8px;
    padding: 6px 8px;
    font-size: 12px;
    font-weight: bold;
    cursor: pointer;
    touch-action: manipulation;
  }
  .fc-view-btn.active { background: #1b7f46; color: #fff; }
  .fc-swipe-hint {
    display: none;
    font-size: 11px;
    color: #145c32;
    background: #e8f5ee;
    border-radius: 6px;
    padding: 5px 8px;
    margin-bottom: 8px;
    text-align: center;
    font-weight: bold;
  }
  .fc-filters { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 12px; align-items: center; }
  .fc-filter-label { font-size: 11px; font-weight: bold; color: #555; margin-right: 2px; }
  .fc-filter-btn {
    border: 1px solid #ccc;
    background: #f7f7f7;
    color: #333;
    border-radius: 999px;
    padding: 4px 11px;
    font-size: 12px;
    font-weight: bold;
    cursor: pointer;
    touch-action: manipulation;
  }
  .fc-filter-btn.active {
    background: #f6c90e;
    border-color: #d9ae00;
    color: #1a1a1a;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.12);
  }
  .fc-table-wrap { overflow-x: auto; overscroll-behavior: contain; }
  .fc-table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 12px; background: #fff; }
  .fc-table th, .fc-table td {
    border: 1px solid #d5e2da;
    padding: 6px 5px;
    text-align: center;
    vertical-align: middle;
    word-break: break-word;
    line-height: 1.4;
  }
  .fc-table thead tr.fc-th-top th { background: #1b7f46; color: #fff; font-weight: bold; font-size: 12px; }
  .fc-table thead tr.fc-th-sub th { background: #e8f5ee; color: #145c32; font-weight: bold; font-size: 11px; padding: 4px; }
  .fc-table tbody tr:nth-child(even) { background: #fafdfb; }
  .fc-date-cell { font-weight: bold; white-space: nowrap; background: #f4f9f6; }
  .fc-table th.fc-sticky-col, .fc-table td.fc-sticky-col {
    position: sticky;
    left: 0;
    z-index: 2;
    box-shadow: 2px 0 4px rgba(0, 0, 0, 0.06);
  }
  .fc-sat { color: #1565c0; }
  .fc-sun { color: #c62828; }
  .fc-empty { color: #bbb; font-size: 12px; }

  #samplefc-schedule-app.fc-mode-card .fc-table-wrap { display: none; }
  #samplefc-schedule-app.fc-mode-card .fc-cards { display: block; }
  #samplefc-schedule-app.fc-mode-table .fc-table-wrap { display: block; }
  #samplefc-schedule-app.fc-mode-table .fc-cards { display: none; }
  #samplefc-schedule-app.fc-mode-table .fc-swipe-hint { display: block; }

  .fc-card {
    border: 1px solid #d5e2da;
    border-left: 5px solid #1b7f46;
    border-radius: 10px;
    background: #fff;
    padding: 10px 11px;
    margin-bottom: 9px;
    box-shadow: 0 1px 5px rgba(0, 0, 0, 0.04);
  }
  .fc-card-date {
    font-size: 14px;
    font-weight: bold;
    margin-bottom: 7px;
    padding-bottom: 5px;
    border-bottom: 1px dashed #d5e2da;
  }
  .fc-card-item { display: flex; gap: 7px; margin-bottom: 6px; font-size: 13px; line-height: 1.45; }
  .fc-card-item:last-child { margin-bottom: 0; }
  .fc-badge {
    flex: 0 0 auto;
    min-width: 72px;
    text-align: center;
    font-size: 11px;
    font-weight: bold;
    padding: 3px 6px;
    border-radius: 6px;
    background: #e8f5ee;
    color: #145c32;
    align-self: flex-start;
  }
  .fc-card-text { flex: 1; white-space: pre-wrap; word-break: break-word; }
  .fc-more-wrap { margin-top: 8px; text-align: center; }
  .fc-more-btn {
    width: 100%;
    border: 2px solid #1b7f46;
    background: #fff;
    color: #1b7f46;
    border-radius: 10px;
    padding: 9px 12px;
    font-size: 13px;
    font-weight: bold;
    cursor: pointer;
    touch-action: manipulation;
  }
  .fc-more-btn:active { background: #e8f5ee; }
  .fc-empty-box {
    background: #fff;
    border: 1px solid #d5e2da;
    border-radius: 10px;
    padding: 18px 12px;
    text-align: center;
    font-size: 13px;
    color: #333;
    line-height: 1.7;
  }
  .fc-empty-sub { display: block; margin-top: 6px; font-size: 12px; color: #666; }
  .fc-msg { text-align: center; padding: 24px 12px; color: #555; font-size: 13px; line-height: 1.7; }
  .fc-err-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
    margin-top: 12px;
  }
  .fc-retry-btn {
    border: 1px solid #1b7f46;
    background: #fff;
    color: #1b7f46;
    border-radius: 8px;
    padding: 7px 14px;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    touch-action: manipulation;
  }

  /* ===== 体験・見学・お問い合わせ インライン導線ボタン ===== */
  .action-btn.trial {
    background: #fef3c7;
    color: #78350f !important;
    border: 1px solid #f59e0b;
    border-radius: 999px;
    padding: 6px 12px;
    font-size: 12px;
    font-weight: 700;
  }
  .action-btn.trial:hover {
    background: #fde68a;
  }

  /* ===== 体験・見学・お問い合わせウィザード ===== */
  .trial-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 12px;
    background: #ecfdf5;
    border-bottom: 1px solid #a7f3d0;
    flex-shrink: 0;
  }
  .trial-step-badge {
    font-size: 12px;
    font-weight: 700;
    color: #065f46;
    background: #d1fae5;
    border: 1px solid #6ee7b7;
    border-radius: 999px;
    padding: 4px 10px;
    white-space: nowrap;
  }
  .trial-progress-track {
    height: 4px;
    background: #d1dfd8;
    flex-shrink: 0;
  }
  .trial-progress-fill {
    height: 100%;
    width: 18%;
    background: #065f46;
  }
  .trial-scroll {
    flex: 1;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 12px;
    background: #f4f7f5;
  }
  .trial-card {
    background: #fff;
    border: 1px solid #d5e2da;
    border-radius: 12px;
    padding: 14px;
    color: #1f2937;
  }
  .trial-heading {
    margin: 0 0 10px 0;
    font-size: 16px;
    font-weight: 700;
    color: #065f46;
    padding-bottom: 8px;
    border-bottom: 2px solid #065f46;
  }
  .trial-lead {
    background: #fffbeb;
    border: 1px solid #fde68a;
    color: #78350f;
    border-radius: 8px;
    padding: 9px 11px;
    font-size: 12.5px;
    line-height: 1.6;
    margin-bottom: 12px;
  }
  .trial-error {
    background: #fef2f2;
    border: 1px solid #fca5a5;
    color: #991b1b;
    border-radius: 8px;
    padding: 9px 11px;
    font-size: 12.5px;
    font-weight: 600;
    line-height: 1.5;
    margin-bottom: 12px;
  }
  .trial-check-box {
    display: flex;
    align-items: flex-start;
    gap: 9px;
    padding: 10px 11px;
    border: 2px solid #d97706;
    background: #fffbeb;
    border-radius: 8px;
    font-size: 13px;
    font-weight: 600;
    line-height: 1.5;
    color: #111827;
    cursor: pointer;
    margin-bottom: 14px;
    touch-action: manipulation;
  }
  .trial-check-box.is-checked {
    border-color: #059669;
    background: #ecfdf5;
  }
  .trial-check-box input[type="checkbox"] {
    width: 18px;
    height: 18px;
    margin: 2px 0 0 0;
    flex-shrink: 0;
    accent-color: #065f46;
    cursor: pointer;
  }
  .trial-field-block {
    margin-bottom: 14px;
  }
  .trial-field-block.is-locked {
    opacity: 0.55;
  }
  .trial-label {
    display: block;
    font-size: 13px;
    font-weight: 700;
    color: #111827;
    margin-bottom: 6px;
    line-height: 1.45;
  }
  .trial-sub-note {
    font-size: 11.5px;
    font-weight: 500;
    color: #4b5563;
  }
  .trial-req {
    display: inline-block;
    font-style: normal;
    font-size: 10.5px;
    font-weight: 700;
    color: #fff;
    background: #065f46;
    border-radius: 4px;
    padding: 1px 5px;
    margin-left: 4px;
    vertical-align: middle;
  }
  .trial-opt {
    display: inline-block;
    font-style: normal;
    font-size: 10.5px;
    font-weight: 700;
    color: #374151;
    background: #e5e7eb;
    border-radius: 4px;
    padding: 1px 5px;
    margin-left: 4px;
    vertical-align: middle;
  }
  .trial-lock-hint {
    font-size: 12px;
    color: #92400e;
    margin-bottom: 8px;
  }
  .trial-hint {
    font-size: 11.5px;
    color: #4b5563;
    margin-top: 5px;
    line-height: 1.45;
  }
  .trial-choice-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .trial-choice-grid.cols-3 {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .trial-choice-grid.cols-1 {
    grid-template-columns: 1fr;
  }
  .trial-choice-btn {
    border: 1.5px solid #a7f3d0;
    background: #f0fdf4;
    color: #064e3b;
    border-radius: 8px;
    padding: 9px 8px;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    font-family: inherit;
    text-align: center;
    line-height: 1.35;
    touch-action: manipulation;
  }
  .trial-choice-btn:hover:not(:disabled) {
    background: #d1fae5;
  }
  .trial-choice-btn.is-selected {
    background: #065f46;
    border-color: #065f46;
    color: #fff;
  }
  .trial-choice-btn:disabled {
    cursor: not-allowed;
    background: #f3f4f6;
    border-color: #d1d5db;
    color: #6b7280;
  }
  .trial-input,
  .trial-textarea {
    width: 100%;
    padding: 10px 11px;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    font-size: 15px;
    font-family: inherit;
    color: #111827;
    background: #fff;
    touch-action: manipulation;
  }
  .trial-input:focus,
  .trial-textarea:focus {
    outline: 2px solid #a7f3d0;
    border-color: #059669;
  }
  .trial-textarea {
    resize: vertical;
    min-height: 110px;
    line-height: 1.55;
  }
  .trial-nav {
    display: flex;
    gap: 8px;
    margin-top: 16px;
  }
  .trial-btn {
    flex: 1;
    border-radius: 8px;
    padding: 11px 12px;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
    font-family: inherit;
    touch-action: manipulation;
  }
  .trial-btn.primary {
    background: #065f46;
    color: #fff;
    border: none;
  }
  .trial-btn.primary:hover:not(:disabled) {
    background: #047857;
  }
  .trial-btn.submit {
    background: #fbbf24;
    color: #111827;
    border: 1px solid #d97706;
  }
  .trial-btn.submit:hover:not(:disabled) {
    background: #f59e0b;
  }
  .trial-btn.secondary {
    background: #fff;
    color: #1f2937;
    border: 1px solid #cbd5e1;
  }
  .trial-btn.secondary:hover:not(:disabled) {
    background: #f1f5f9;
  }
  .trial-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  .trial-btn.full {
    width: 100%;
  }
  .trial-confirm-list {
    margin: 0 0 12px 0;
    padding: 0;
    border-top: 1px solid #e5e7eb;
  }
  .trial-confirm-row {
    padding: 8px 2px;
    border-bottom: 1px solid #e5e7eb;
  }
  .trial-confirm-row dt {
    font-size: 11.5px;
    font-weight: 700;
    color: #065f46;
    margin: 0 0 3px 0;
  }
  .trial-confirm-row dd {
    font-size: 13.5px;
    color: #111827;
    margin: 0;
    white-space: pre-wrap;
    word-break: break-word;
    line-height: 1.5;
  }
  .trial-hp {
    position: absolute;
    left: -9999px;
    width: 1px;
    height: 1px;
    overflow: hidden;
    opacity: 0;
    pointer-events: none;
  }
  .trial-privacy-note {
    margin: 12px 0 0 0;
    text-align: center;
    font-size: 12px;
    line-height: 1.5;
    color: #4b5563;
  }
  .trial-privacy-note a {
    color: #065f46;
    font-weight: 600;
    text-decoration: underline;
    touch-action: manipulation;
  }
  .trial-privacy-note a:hover {
    color: #047857;
  }
  .trial-done-box {
    text-align: center;
    padding: 12px 4px;
  }
  .trial-done-icon {
    width: 48px;
    height: 48px;
    margin: 0 auto 10px auto;
    border-radius: 999px;
    background: #065f46;
    color: #fbbf24;
    font-size: 26px;
    font-weight: 700;
    line-height: 48px;
  }
  .trial-done-title {
    margin: 0 0 10px 0;
    font-size: 17px;
    color: #065f46;
  }
  .trial-done-text {
    margin: 0 0 18px 0;
    font-size: 13.5px;
    line-height: 1.7;
    color: #1f2937;
  }

  /* ===== 折りたためる常設リンク（入力欄下） ===== */
  .footer-links-wrap {
    background: #f8faf8;
    border-top: 1px solid #e2ebe5;
    padding: 4px 12px 6px;
    flex-shrink: 0;
  }
  .footer-links-toggle {
    appearance: none;
    background: transparent;
    border: none;
    padding: 3px 2px;
    font-family: inherit;
    font-size: 11.5px;
    font-weight: 600;
    color: #4b6358;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    touch-action: manipulation;
  }
  .footer-links-toggle:hover {
    color: #065f46;
  }
  .footer-links-panel {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 14px;
    padding: 4px 2px 2px;
  }
  .footer-link-item {
    font-size: 11.5px;
    font-weight: 600;
    color: #2f6f55;
    text-decoration: underline;
    text-underline-offset: 2px;
    touch-action: manipulation;
  }
  .footer-link-item:hover {
    color: #065f46;
  }

  /* ===== 初回利用案内モーダル（クリーム・セージグリーン・ハニーイエロー基調） ===== */
  .ai-notice-overlay {
    position: absolute;
    inset: 0;
    z-index: 120;
    background: rgba(24, 42, 34, 0.56);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    overscroll-behavior: contain;
  }
  .ai-notice-card {
    width: 100%;
    max-width: 400px;
    max-height: 92%;
    overflow-y: auto;
    overscroll-behavior: contain;
    background: #fffdf7;
    border: 2px solid #c6dfd0;
    border-radius: 22px;
    padding: 20px 18px 18px;
    box-shadow: 0 16px 36px rgba(24, 42, 34, 0.24);
    color: #273730;
  }
  .ai-notice-title {
    margin: 0 0 12px 0;
    font-size: 17px;
    font-weight: 800;
    color: #1f513d;
    text-align: center;
    background: #e8f3ec;
    border: 1px solid #c6dfd0;
    border-radius: 14px;
    padding: 9px 12px;
    line-height: 1.35;
  }
  .ai-notice-list {
    margin: 0 0 14px 0;
    padding: 12px 14px 12px 28px;
    background: #fef9ec;
    border: 1px solid #f4df9e;
    border-radius: 16px;
    font-size: 13.5px;
    line-height: 1.65;
    color: #374151;
  }
  .ai-notice-list li {
    margin-bottom: 7px;
  }
  .ai-notice-list li:last-child {
    margin-bottom: 0;
  }
  .ai-notice-links {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-bottom: 16px;
  }
  .ai-notice-link {
    display: block;
    text-align: center;
    background: #eef6f1;
    border: 1.5px solid #9ec5b0;
    border-radius: 14px;
    padding: 9px 12px;
    font-size: 13px;
    font-weight: 700;
    color: #1f513d;
    text-decoration: none;
    touch-action: manipulation;
  }
  .ai-notice-link:hover {
    background: #dfeee5;
  }
  .ai-notice-start-btn {
    width: 100%;
    min-height: 48px;
    border: 1.5px solid #d99b16;
    border-radius: 16px;
    background: #fbbf24;
    color: #1f3329;
    font-family: inherit;
    font-size: 14.5px;
    font-weight: 800;
    padding: 12px 16px;
    cursor: pointer;
    box-shadow: 0 4px 12px rgba(217, 155, 22, 0.25);
    touch-action: manipulation;
  }
  .ai-notice-start-btn:hover {
    background: #f59e0b;
  }
  @media (max-width: 400px) {
    .ai-notice-overlay {
      padding: 12px;
    }
    .ai-notice-card {
      padding: 16px 14px 14px;
      border-radius: 18px;
    }
    .ai-notice-title {
      font-size: 15.5px;
    }
    .ai-notice-list {
      font-size: 13px;
    }
    .ai-notice-start-btn {
      font-size: 14px;
    }
  }
`;
