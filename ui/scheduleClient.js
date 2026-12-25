export const SCHEDULE_CLIENT_SCRIPT = `
  const MAX_INITIAL_CARDS = 4;
  const SCHEDULE_CATEGORIES = [
    { key: "kids", label: "キッズ・U6", isPair: false },
    { key: "sl",   label: "SL",         isPair: true, leftLabel: "園児・1年", rightLabel: "2年" },
    { key: "ll",   label: "LL",         isPair: true, leftLabel: "3年",       rightLabel: "4年" },
    { key: "l",    label: "L",          isPair: true, leftLabel: "5年",       rightLabel: "6年" }
  ];

  let scheduleLoaded = false;
  let scheduleLoading = false;
  let allMonths = [];
  let activeMonthIdx = 0;
  let selectedCats = [];
  let scheduleViewMode = "card";
  let isCardsExpanded = false;

  function escHtml(str) {
    return String(str || "")
      .split("&").join("&amp;")
      .split("<").join("&lt;")
      .split(">").join("&gt;")
      .split('"').join("&quot;");
  }

  function formatMultiline(str) {
    const s = String(str || "").trim();
    if (!s) return '<span class="fc-empty">-</span>';
    return escHtml(s)
      .split("\\r\\n").join("<br>")
      .split("\\n").join("<br>")
      .split("\\r").join("<br>");
  }

  function normalizePair(val) {
    if (val && typeof val === "object") return val;
    const txt = String(val || "").trim();
    return { merged: true, common: txt, left: txt, right: "" };
  }

  function getWeekClass(week) {
    if (week === "土") return "fc-sat";
    if (week === "日" || week === "祝") return "fc-sun";
    return "";
  }

  function isCatVisible(key) {
    return selectedCats.length === 0 || selectedCats.indexOf(key) >= 0;
  }

  function extractNumbers(str) {
    const s = String(str || "");
    const nums = [];
    let cur = "";
    for (let i = 0; i < s.length; i++) {
      const code = s.charCodeAt(i);
      if (code >= 48 && code <= 57) {
        cur += s.charAt(i);
      } else if (code >= 65296 && code <= 65305) {
        cur += String.fromCharCode(code - 65248);
      } else if (cur) {
        nums.push(parseInt(cur, 10));
        cur = "";
      }
    }
    if (cur) nums.push(parseInt(cur, 10));
    return nums;
  }

  function getMonthTitleText(data) {
    let monthTitle = String((data && data.monthKey) || "").trim();
    if (!monthTitle && data && data.title) {
      monthTitle = String(data.title).split("Sample FC月間スケジュール").join("").trim();
    }
    return monthTitle;
  }

  function getMonthYear(data, monthTitle) {
    if (data && typeof data.sortKey === "number" && data.sortKey >= 200001) {
      return { year: Math.floor(data.sortKey / 100), month: data.sortKey % 100 };
    }
    const nums = extractNumbers(monthTitle);
    if (nums.length >= 2) return { year: nums[0], month: nums[1] };
    return null;
  }

  function getMonthSortKey(data) {
    if (data && typeof data.sortKey === "number" && data.sortKey > 0) return data.sortKey;
    const ym = getMonthYear(data, getMonthTitleText(data));
    return ym ? (ym.year * 100 + ym.month) : 0;
  }

  function getTodayYmd() {
    const now = new Date();
    return now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
  }

  function isPastDay(dayObj, ym, todayYmd) {
    if (!ym) return false;
    const nums = extractNumbers(dayObj && dayObj.date);
    if (!nums.length) return false;
    const dayNum = nums[0];
    if (dayNum < 1 || dayNum > 31) return false;
    const itemYmd = ym.year * 10000 + ym.month * 100 + dayNum;
    return itemYmd < todayYmd;
  }

  function findInitialMonthIdx(months) {
    if (!months || !months.length) return 0;
    const todayYmd = getTodayYmd();
    for (let i = 0; i < months.length; i++) {
      const m = months[i];
      const ym = getMonthYear(m, getMonthTitleText(m));
      const days = m.days || [];
      for (let j = 0; j < days.length; j++) {
        if (!isPastDay(days[j], ym, todayYmd)) return i;
      }
    }
    return months.length - 1;
  }

  function renderScheduleError(message) {
    scheduleRootEl.className = "fc-mode-card";
    scheduleRootEl.innerHTML =
      '<div class="fc-msg">' +
        escHtml(message || "スケジュールの読み込みに失敗しました。") +
        '<div class="fc-err-actions">' +
          '<button type="button" class="fc-retry-btn" id="fcRetryBtn">再読み込み</button>' +
          '<a class="fc-pdf-btn primary" href="' + escHtml(SCHEDULE_URL) + '" target="_blank" rel="noopener noreferrer">公式スケジュールを見る</a>' +
        '</div>' +
      '</div>';
    const retryBtn = root.getElementById("fcRetryBtn");
    if (retryBtn) {
      retryBtn.addEventListener("click", function () {
        loadScheduleData(true);
      });
    }
  }

  function renderSchedule() {
    scheduleRootEl.className = (scheduleViewMode === "table") ? "fc-mode-table" : "fc-mode-card";

    if (!allMonths.length) {
      scheduleRootEl.innerHTML = '<div class="fc-msg">現在公開されているスケジュールはありません。</div>';
      return;
    }

    const data = allMonths[activeMonthIdx] || allMonths[0];
    const monthTitle = getMonthTitleText(data);
    const html = [];

    html.push('<div class="fc-header">');
    html.push('<h3 class="fc-title">');
    if (monthTitle) {
      html.push('<span class="fc-title-month">' + escHtml(monthTitle) + '</span>');
    }
    html.push('<span class="fc-title-main">Sample FC月間スケジュール</span>');
    html.push('</h3>');
    if (data.updated) {
      html.push('<div class="fc-updated">最終更新: ' + escHtml(data.updated) + '</div>');
    }
    html.push('</div>');

    if (allMonths.length > 1) {
      html.push('<div class="fc-month-tabs">');
      allMonths.forEach(function (m, idx) {
        const cls = (idx === activeMonthIdx) ? "fc-month-btn active" : "fc-month-btn";
        html.push('<button type="button" class="' + cls + '" data-month-idx="' + idx + '">' + escHtml(m.monthKey) + '</button>');
      });
      html.push('</div>');
    }

    if (data.pdfViewUrl) {
      html.push('<div class="fc-actions">');
      html.push('<a class="fc-pdf-btn primary" href="' + escHtml(data.pdfViewUrl) + '" target="_blank" rel="noopener noreferrer">📄 印刷用PDFを開く</a>');
      html.push('</div>');
    }

    html.push('<div class="fc-view-switch">');
    html.push('<button type="button" class="fc-view-btn' + (scheduleViewMode === "card" ? " active" : "") + '" data-view="card">📱 カード表示</button>');
    html.push('<button type="button" class="fc-view-btn' + (scheduleViewMode === "table" ? " active" : "") + '" data-view="table">📋 表形式で見る</button>');
    html.push('</div>');

    html.push('<div class="fc-filters">');
    html.push('<span class="fc-filter-label">表示切替（複数可）：</span>');
    html.push('<button type="button" class="fc-filter-btn' + (selectedCats.length === 0 ? " active" : "") + '" data-cat="all">すべて</button>');
    SCHEDULE_CATEGORIES.forEach(function (c) {
      const act = (selectedCats.indexOf(c.key) >= 0) ? " active" : "";
      html.push('<button type="button" class="fc-filter-btn' + act + '" data-cat="' + c.key + '">' + escHtml(c.label) + '</button>');
    });
    html.push('</div>');

    const visibleCats = SCHEDULE_CATEGORIES.filter(function (c) { return isCatVisible(c.key); });
    const hasPairVisible = visibleCats.some(function (c) { return c.isPair; });

    let minTableWidth = 74;
    visibleCats.forEach(function (c) {
      minTableWidth += c.isPair ? 160 : 130;
    });

    if (visibleCats.length >= 2) {
      html.push('<div class="fc-swipe-hint">← 左右にスライドすると全体が見られます →</div>');
    }

    html.push('<div class="fc-table-wrap"><table class="fc-table" style="min-width:' + minTableWidth + 'px;"><thead>');
    html.push('<tr class="fc-th-top">');
    html.push('<th class="fc-sticky-col" style="width:74px;"' + (hasPairVisible ? ' rowspan="2"' : '') + '>日付</th>');
    visibleCats.forEach(function (c) {
      if (c.isPair) {
        html.push('<th colspan="2">' + escHtml(c.label) + '</th>');
      } else {
        html.push('<th' + (hasPairVisible ? ' rowspan="2"' : '') + '>' + escHtml(c.label) + '</th>');
      }
    });
    html.push('</tr>');

    if (hasPairVisible) {
      html.push('<tr class="fc-th-sub">');
      visibleCats.forEach(function (c) {
        if (c.isPair) {
          html.push('<th>' + escHtml(c.leftLabel) + '</th>');
          html.push('<th>' + escHtml(c.rightLabel) + '</th>');
        }
      });
      html.push('</tr>');
    }
    html.push('</thead><tbody>');

    (data.days || []).forEach(function (d) {
      const wCls = getWeekClass(d.week);
      html.push('<tr>');
      html.push('<td class="fc-date-cell fc-sticky-col ' + wCls + '">' + escHtml(d.date) + '（' + escHtml(d.week) + '）</td>');
      visibleCats.forEach(function (c) {
        if (!c.isPair) {
          html.push('<td>' + formatMultiline(d[c.key]) + '</td>');
        } else {
          const p = normalizePair(d[c.key]);
          if (p.merged) {
            html.push('<td colspan="2">' + formatMultiline(p.common) + '</td>');
          } else {
            html.push('<td>' + formatMultiline(p.left) + '</td>');
            html.push('<td>' + formatMultiline(p.right) + '</td>');
          }
        }
      });
      html.push('</tr>');
    });
    html.push('</tbody></table></div>');

    const ym = getMonthYear(data, monthTitle);
    const todayYmd = getTodayYmd();
    const upcomingDays = (data.days || []).filter(function (d) {
      return !isPastDay(d, ym, todayYmd);
    });

    html.push('<div class="fc-cards">');
    if (upcomingDays.length === 0) {
      html.push('<div class="fc-empty-box">');
      if (activeMonthIdx === allMonths.length - 1) {
        html.push('今月の予定はすべて終了しました。<br>翌月のスケジュールが確定されるまでしばらくお待ちください。');
      } else {
        html.push('この月の予定はすべて終了しました。');
      }
      html.push('<span class="fc-empty-sub">（過去の予定は「表形式で見る」または「印刷用PDF」からご確認いただけます）</span>');
      html.push('</div>');
    } else {
      const displayDays = (!isCardsExpanded && upcomingDays.length > MAX_INITIAL_CARDS)
        ? upcomingDays.slice(0, MAX_INITIAL_CARDS)
        : upcomingDays;

      displayDays.forEach(function (d) {
        const items = [];
        visibleCats.forEach(function (c) {
          if (!c.isPair) {
            const t = String(d[c.key] || "").trim();
            if (t) items.push({ badge: c.label, text: t });
          } else {
            const p = normalizePair(d[c.key]);
            if (p.merged) {
              if (p.common && p.common.trim()) items.push({ badge: c.label, text: p.common.trim() });
            } else {
              if (p.left && p.left.trim()) items.push({ badge: c.leftLabel, text: p.left.trim() });
              if (p.right && p.right.trim()) items.push({ badge: c.rightLabel, text: p.right.trim() });
            }
          }
        });

        const wCls = getWeekClass(d.week);
        html.push('<div class="fc-card">');
        html.push('<div class="fc-card-date ' + wCls + '">' + escHtml(d.date) + '（' + escHtml(d.week) + '）</div>');
        if (items.length === 0) {
          html.push('<div class="fc-empty">予定なし</div>');
        } else {
          items.forEach(function (it) {
            html.push('<div class="fc-card-item">');
            html.push('<span class="fc-badge">' + escHtml(it.badge) + '</span>');
            html.push('<div class="fc-card-text">' + escHtml(it.text) + '</div>');
            html.push('</div>');
          });
        }
        html.push('</div>');
      });

      if (upcomingDays.length > MAX_INITIAL_CARDS) {
        const remain = upcomingDays.length - MAX_INITIAL_CARDS;
        html.push('<div class="fc-more-wrap">');
        if (!isCardsExpanded) {
          html.push('<button type="button" class="fc-more-btn" data-more="expand">▼ もっと見る（残り' + remain + '件）</button>');
        } else {
          html.push('<button type="button" class="fc-more-btn" data-more="collapse">▲ 閉じる</button>');
        }
        html.push('</div>');
      }
    }
    html.push('</div>');

    scheduleRootEl.innerHTML = html.join("");

    scheduleRootEl.querySelectorAll(".fc-month-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        activeMonthIdx = parseInt(btn.getAttribute("data-month-idx"), 10) || 0;
        isCardsExpanded = false;
        renderSchedule();
      });
    });

    scheduleRootEl.querySelectorAll(".fc-view-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        scheduleViewMode = btn.getAttribute("data-view") || "card";
        renderSchedule();
      });
    });

    scheduleRootEl.querySelectorAll(".fc-filter-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const cat = btn.getAttribute("data-cat");
        if (cat === "all") {
          selectedCats = [];
        } else {
          const idx = selectedCats.indexOf(cat);
          if (idx >= 0) selectedCats.splice(idx, 1);
          else selectedCats.push(cat);
        }
        isCardsExpanded = false;
        renderSchedule();
      });
    });

    const moreBtn = scheduleRootEl.querySelector(".fc-more-btn");
    if (moreBtn) {
      moreBtn.addEventListener("click", function () {
        isCardsExpanded = (moreBtn.getAttribute("data-more") === "expand");
        renderSchedule();
      });
    }
  }

  function loadScheduleData(forceReload) {
    if (scheduleLoading) return;
    if (scheduleLoaded && !forceReload) {
      renderSchedule();
      return;
    }

    scheduleLoading = true;
    scheduleRootEl.innerHTML = '<div class="fc-msg">スケジュールを読み込み中...</div>';

    const cbName = "samplefcScheduleCb_" + Date.now();
    let settled = false;
    let scriptEl = null;

    const cleanup = function () {
      try { delete window[cbName]; } catch (e) {}
      if (scriptEl && scriptEl.parentNode) {
        scriptEl.parentNode.removeChild(scriptEl);
      }
    };

    const timeoutTimer = setTimeout(function () {
      if (settled) return;
      settled = true;
      scheduleLoading = false;
      cleanup();
      renderScheduleError("スケジュールの読み込みに時間がかかっています。公式ページからもご確認いただけます。");
    }, 12000);

    window[cbName] = function (res) {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutTimer);
      scheduleLoading = false;
      cleanup();

      if (!res || res.error) {
        renderScheduleError((res && res.error) || "スケジュールの読み込みに失敗しました。");
        return;
      }

      if (Array.isArray(res.months)) {
        allMonths = res.months.slice();
      } else if (res.days) {
        allMonths = [res];
      } else {
        allMonths = [];
      }

      allMonths.sort(function (a, b) {
        return getMonthSortKey(a) - getMonthSortKey(b);
      });
      activeMonthIdx = findInitialMonthIdx(allMonths);
      isCardsExpanded = false;
      scheduleLoaded = true;
      renderSchedule();
    };

    scriptEl = document.createElement("script");
    scriptEl.src = SCHEDULE_GAS_URL + (SCHEDULE_GAS_URL.indexOf("?") >= 0 ? "&" : "?") + "callback=" + cbName + "&_=" + Date.now();
    scriptEl.onerror = function () {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutTimer);
      scheduleLoading = false;
      cleanup();
      renderScheduleError("スケジュールの読み込みに失敗しました。");
    };
    (document.head || document.body).appendChild(scriptEl);
  }

  function openScheduleView() {
    savedChatScrollTop = chatEl.scrollTop;
    chatViewEl.classList.add("is-hidden");
    scheduleViewEl.classList.remove("is-hidden");
    scheduleScrollEl.scrollTop = 0;
    loadScheduleData(false);
  }

  function closeScheduleView() {
    scheduleViewEl.classList.add("is-hidden");
    chatViewEl.classList.remove("is-hidden");
    chatEl.scrollTop = savedChatScrollTop;
  }

  backToChatBtn.addEventListener("click", closeScheduleView);
`;
