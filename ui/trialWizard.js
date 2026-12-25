export function renderTrialViewHtml() {
  return `  <div id="trialView" class="view-pane is-hidden">
    <div class="trial-bar">
      <button type="button" id="trialBackToChatBtn" class="back-chat-btn">← 前の画面に戻る</button>
      <span id="trialStepBadge" class="trial-step-badge">ステップ 1 / 5</span>
    </div>
    <div class="trial-progress-track" aria-hidden="true">
      <div id="trialProgressFill" class="trial-progress-fill"></div>
    </div>
    <div class="trial-scroll" id="trialScroll">
      <div id="trialWizardBody" class="trial-card"></div>
    </div>
  </div>`;
}

export const TRIAL_WIZARD_CLIENT_SCRIPT = `
  const TRIAL_INQUIRY_TYPES = [
    "練習見学",
    "体験入部",
    "キッズサークル",
    "練習試合",
    "メディア/マスコミ",
    "その他"
  ];

  const TRIAL_GRADES = [
    "未就学児(年中)",
    "未就学児(年長)",
    "1年生",
    "2年生",
    "3年生",
    "4年生",
    "5年生",
    "6年生",
    "その他"
  ];

  const TRIAL_REFERRAL_SOURCES = [
    "GoogleやYahoo!などの検索サイトから",
    "Instagramのプロフィールから",
    "ポスターのQRコードで知った",
    "チラシのQRコードで知った",
    "当クラブ関係者から教えてもらった",
    "その他"
  ];

  const TRIAL_EMAIL_RE = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/;

  const trialViewEl = root.getElementById("trialView");
  const trialBackToChatBtn = root.getElementById("trialBackToChatBtn");
  const trialStepBadgeEl = root.getElementById("trialStepBadge");
  const trialProgressFillEl = root.getElementById("trialProgressFill");
  const trialScrollEl = root.getElementById("trialScroll");
  const trialBodyEl = root.getElementById("trialWizardBody");

  function createInitialTrialState() {
    return {
      step: 1,
      openedAt: 0,
      submitting: false,
      errorMsg: "",
      nonSalesConfirmed: false,
      inquiryType: "",
      childName: "",
      grade: "",
      school: "",
      email: "",
      phone: "",
      message: "",
      referralSource: "",
      referralDetail: "",
      website: ""
    };
  }

  let trialState = createInitialTrialState();
  let trialEntrySource = "chat";

  function trialEsc(str) {
    return String(str || "")
      .split("&").join("&amp;")
      .split("<").join("&lt;")
      .split(">").join("&gt;")
      .split('"').join("&quot;")
      .split("'").join("&#39;");
  }

  function needsReferralDetail(src) {
    return src === "当クラブ関係者から教えてもらった" || src === "その他";
  }

  function updateTrialHeader() {
    if (!trialStepBadgeEl || !trialProgressFillEl) return;
    if (trialState.step >= 1 && trialState.step <= 5) {
      trialStepBadgeEl.textContent = "ステップ " + trialState.step + " / 5";
      trialProgressFillEl.style.width = (trialState.step * 18) + "%";
    } else if (trialState.step === 6) {
      trialStepBadgeEl.textContent = "入力内容の確認";
      trialProgressFillEl.style.width = "95%";
    } else {
      trialStepBadgeEl.textContent = "受付完了";
      trialProgressFillEl.style.width = "100%";
    }
  }

  function renderTrialWizard() {
    if (!trialBodyEl) return;
    updateTrialHeader();
    const s = trialState;
    const html = [];

    if (s.errorMsg) {
      html.push('<div class="trial-error" role="alert">' + trialEsc(s.errorMsg) + '</div>');
    }

    if (s.step === 1) {
      html.push('<h2 class="trial-heading">ステップ 1 / 5：ご用件</h2>');
      html.push(
        '<div class="trial-lead">' +
          '練習見学や無料体験等の申し込み、各種お問い合わせは以下のフォームより送信をお願いします。<br>' +
          '※原則メールでのご連絡となります。営業・セールス・販促・勧誘等のご案内は固くお断りしております。' +
        '</div>'
      );
      html.push('<label class="trial-check-box' + (s.nonSalesConfirmed ? ' is-checked' : '') + '">');
      html.push('<input type="checkbox" id="trialNonSalesChk"' + (s.nonSalesConfirmed ? ' checked' : '') + ' />');
      html.push('<span>営業・セールス・勧誘目的ではありません（業者の方からの送信はご遠慮ください）<em class="trial-req">必須</em></span>');
      html.push('</label>');

      const locked = !s.nonSalesConfirmed;
      html.push('<div class="trial-field-block' + (locked ? ' is-locked' : '') + '">');
      html.push('<div class="trial-label">お問い合わせ内容 <em class="trial-req">必須</em></div>');
      if (locked) {
        html.push('<div class="trial-lock-hint">上のチェックボックスにチェックを入れると選択できます。</div>');
      }
      html.push('<div class="trial-choice-grid">');
      TRIAL_INQUIRY_TYPES.forEach(function (item) {
        const active = s.inquiryType === item ? " is-selected" : "";
        html.push(
          '<button type="button" class="trial-choice-btn' + active + '" data-inquiry-type="' + trialEsc(item) + '"' + (locked ? ' disabled' : '') + '>' +
            trialEsc(item) +
          '</button>'
        );
      });
      html.push('</div>');
      html.push('</div>');

      html.push('<div class="trial-nav">');
      html.push(
        '<button type="button" id="trialStep1Next" class="trial-btn primary"' + (locked || !s.inquiryType ? ' disabled' : '') + '>次へ進む →</button>'
      );
      html.push('</div>');
    } else if (s.step === 2) {
      html.push('<h2 class="trial-heading">ステップ 2 / 5：お子さまについて</h2>');

      html.push('<div class="trial-field-block">');
      html.push('<label class="trial-label" for="trialChildName">名前 <span class="trial-sub-note">※お子様の名前をご入力ください</span> <em class="trial-req">必須</em></label>');
      html.push('<input type="text" id="trialChildName" class="trial-input" maxlength="200" autocomplete="name" placeholder="例：みなみ 太郎" value="' + trialEsc(s.childName) + '" />');
      html.push('</div>');

      html.push('<div class="trial-field-block">');
      html.push('<div class="trial-label">学年 <em class="trial-req">必須</em></div>');
      html.push('<div class="trial-choice-grid cols-3">');
      TRIAL_GRADES.forEach(function (g) {
        const active = s.grade === g ? " is-selected" : "";
        html.push('<button type="button" class="trial-choice-btn' + active + '" data-grade="' + trialEsc(g) + '">' + trialEsc(g) + '</button>');
      });
      html.push('</div>');
      html.push('</div>');

      html.push('<div class="trial-field-block">');
      html.push('<label class="trial-label" for="trialSchool">在籍小学校、幼稚園、保育園など <em class="trial-req">必須</em></label>');
      html.push('<input type="text" id="trialSchool" class="trial-input" maxlength="200" placeholder="例：〇〇小学校 / △△幼稚園" value="' + trialEsc(s.school) + '" />');
      html.push('</div>');

      html.push('<div class="trial-nav">');
      html.push('<button type="button" id="trialPrevBtn" class="trial-btn secondary">← 戻る</button>');
      html.push('<button type="button" id="trialStep2Next" class="trial-btn primary">次へ進む →</button>');
      html.push('</div>');
    } else if (s.step === 3) {
      html.push('<h2 class="trial-heading">ステップ 3 / 5：ご連絡先</h2>');

      html.push('<div class="trial-field-block">');
      html.push('<label class="trial-label" for="trialEmail">メールアドレス <em class="trial-req">必須</em></label>');
      html.push('<input type="email" id="trialEmail" class="trial-input" maxlength="200" autocomplete="email" inputmode="email" placeholder="example@example.com" value="' + trialEsc(s.email) + '" />');
      html.push('<div class="trial-hint">※原則メールでのご連絡となります。受信可能なアドレスをご入力ください。</div>');
      html.push('</div>');

      html.push('<div class="trial-field-block">');
      html.push('<label class="trial-label" for="trialPhone">電話番号(任意) <em class="trial-opt">任意</em></label>');
      html.push('<input type="tel" id="trialPhone" class="trial-input" maxlength="50" autocomplete="tel" inputmode="tel" placeholder="例：090-1234-5678" value="' + trialEsc(s.phone) + '" />');
      html.push('</div>');

      html.push('<div class="trial-nav">');
      html.push('<button type="button" id="trialPrevBtn" class="trial-btn secondary">← 戻る</button>');
      html.push('<button type="button" id="trialStep3Next" class="trial-btn primary">次へ進む →</button>');
      html.push('</div>');
    } else if (s.step === 4) {
      html.push('<h2 class="trial-heading">ステップ 4 / 5：ご希望日・詳細</h2>');

      html.push('<div class="trial-field-block">');
      html.push('<label class="trial-label" for="trialMessage">体験の希望日、そのたお問い合わせなどあればお知らせください <em class="trial-opt">任意</em></label>');
      html.push('<textarea id="trialMessage" class="trial-textarea" rows="5" maxlength="2000" placeholder="例：〇月〇日(土)の練習体験を希望しています。サッカー未経験です。">' + trialEsc(s.message) + '</textarea>');
      html.push('<div class="trial-hint"><span id="trialMsgCount">' + s.message.length + '</span> / 2000文字</div>');
      html.push('</div>');

      html.push('<div class="trial-nav">');
      html.push('<button type="button" id="trialPrevBtn" class="trial-btn secondary">← 戻る</button>');
      html.push('<button type="button" id="trialStep4Next" class="trial-btn primary">次へ進む →</button>');
      html.push('</div>');
    } else if (s.step === 5) {
      html.push('<h2 class="trial-heading">ステップ 5 / 5：知ったきっかけ</h2>');

      html.push('<div class="trial-field-block">');
      html.push('<div class="trial-label">Sample FCのホームページはどこで知りましたか <em class="trial-req">必須</em></div>');
      html.push('<div class="trial-choice-grid cols-1">');
      TRIAL_REFERRAL_SOURCES.forEach(function (src) {
        const active = s.referralSource === src ? " is-selected" : "";
        html.push('<button type="button" class="trial-choice-btn' + active + '" data-referral="' + trialEsc(src) + '">' + trialEsc(src) + '</button>');
      });
      html.push('</div>');
      html.push('</div>');

      if (needsReferralDetail(s.referralSource)) {
        html.push('<div class="trial-field-block">');
        html.push('<label class="trial-label" for="trialReferralDetail">当クラブ関係者から教えてもらった場合、お差し支えなければその者の名前を教えてください。 ※その他の場合はその旨ご記入ください <em class="trial-opt">任意</em></label>');
        html.push('<input type="text" id="trialReferralDetail" class="trial-input" maxlength="200" value="' + trialEsc(s.referralDetail) + '" />');
        html.push('</div>');
      }

      html.push('<div class="trial-nav">');
      html.push('<button type="button" id="trialPrevBtn" class="trial-btn secondary">← 戻る</button>');
      html.push('<button type="button" id="trialStep5Next" class="trial-btn primary">確認画面へ進む →</button>');
      html.push('</div>');
    } else if (s.step === 6) {
      html.push('<h2 class="trial-heading">入力内容の確認</h2>');
      html.push('<div class="trial-lead">以下の内容でよろしければ「この内容で申し込む」ボタンを押してください。</div>');

      const rows = [
        ["お問い合わせ内容", s.inquiryType],
        ["お子さまのお名前", s.childName],
        ["学年", s.grade],
        ["在籍園・学校など", s.school],
        ["メールアドレス", s.email],
        ["電話番号", s.phone || "（未入力）"],
        ["ご希望日・お問い合わせ内容", s.message || "（未入力）"],
        ["ホームページを知ったきっかけ", s.referralSource]
      ];
      if (needsReferralDetail(s.referralSource) && s.referralDetail) {
        rows.push(["ご紹介者名・その他詳細", s.referralDetail]);
      }

      html.push('<dl class="trial-confirm-list">');
      rows.forEach(function (r) {
        html.push('<div class="trial-confirm-row">');
        html.push('<dt>' + trialEsc(r[0]) + '</dt>');
        html.push('<dd>' + trialEsc(r[1]) + '</dd>');
        html.push('</div>');
      });
      html.push('</dl>');

      // ボット対策ハニーポット（画面外配置・非表示）
      html.push(
        '<div class="trial-hp" aria-hidden="true">' +
          '<label for="trialWebsiteHp">Website</label>' +
          '<input type="text" id="trialWebsiteHp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" value="' + trialEsc(s.website) + '" />' +
        '</div>'
      );

      // プライバシーポリシー適用案内（Jimdoフォーム踏襲・チェックボックスなし）
      html.push(
        '<p class="trial-privacy-note">' +
          '<a href="' + trialEsc(PRIVACY_POLICY_URL) + '" target="_blank" rel="noopener noreferrer">プライバシーポリシー</a>が適用されます。' +
        '</p>'
      );

      html.push('<div class="trial-nav">');
      html.push('<button type="button" id="trialPrevBtn" class="trial-btn secondary"' + (s.submitting ? ' disabled' : '') + '>← 戻る（修正）</button>');
      html.push('<button type="button" id="trialSubmitBtn" class="trial-btn submit"' + (s.submitting ? ' disabled' : '') + '>' + (s.submitting ? '送信中...' : 'この内容で申し込む') + '</button>');
      html.push('</div>');
    } else {
      html.push('<div class="trial-done-box">');
      html.push('<div class="trial-done-icon" aria-hidden="true">✓</div>');
      html.push('<h2 class="trial-done-title">お申し込みを受け付けました</h2>');
      html.push(
        '<p class="trial-done-text">' +
          'お問い合わせありがとうございます。<br>' +
          'ご入力いただいたメールアドレス宛に控えメールを送信しました。<br>' +
          '担当者より改めてメールにてご連絡いたしますので、しばらくお待ちください。' +
        '</p>'
      );
      html.push('<button type="button" id="trialDoneBackBtn" class="trial-btn primary full">前の画面に戻る</button>');
      html.push('</div>');
    }

    trialBodyEl.innerHTML = html.join("");
    bindTrialStepEvents();
  }

  function bindTrialStepEvents() {
    const s = trialState;

    const prevBtn = trialBodyEl.querySelector("#trialPrevBtn");
    if (prevBtn) {
      prevBtn.addEventListener("click", function () {
        if (s.submitting) return;
        syncCurrentStepInputs();
        s.errorMsg = "";
        s.step = Math.max(1, s.step - 1);
        renderTrialWizard();
        trialScrollEl.scrollTop = 0;
      });
    }

    if (s.step === 1) {
      const chk = trialBodyEl.querySelector("#trialNonSalesChk");
      if (chk) {
        chk.addEventListener("change", function () {
          s.nonSalesConfirmed = Boolean(chk.checked);
          s.errorMsg = "";
          renderTrialWizard();
        });
      }
      trialBodyEl.querySelectorAll("[data-inquiry-type]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          if (!s.nonSalesConfirmed) return;
          s.inquiryType = btn.getAttribute("data-inquiry-type") || "";
          s.errorMsg = "";
          s.step = 2;
          renderTrialWizard();
          trialScrollEl.scrollTop = 0;
        });
      });
      const nextBtn = trialBodyEl.querySelector("#trialStep1Next");
      if (nextBtn) {
        nextBtn.addEventListener("click", function () {
          if (!s.nonSalesConfirmed) {
            s.errorMsg = "営業・セールス・勧誘目的ではないことの確認チェックを入れてください。";
            renderTrialWizard();
            return;
          }
          if (!s.inquiryType) {
            s.errorMsg = "お問い合わせ内容を選択してください。";
            renderTrialWizard();
            return;
          }
          s.errorMsg = "";
          s.step = 2;
          renderTrialWizard();
          trialScrollEl.scrollTop = 0;
        });
      }
    } else if (s.step === 2) {
      trialBodyEl.querySelectorAll("[data-grade]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          syncCurrentStepInputs();
          s.grade = btn.getAttribute("data-grade") || "";
          s.errorMsg = "";
          renderTrialWizard();
        });
      });
      const nextBtn = trialBodyEl.querySelector("#trialStep2Next");
      if (nextBtn) {
        nextBtn.addEventListener("click", function () {
          syncCurrentStepInputs();
          if (!s.childName.trim()) {
            s.errorMsg = "お子さまのお名前をご入力ください。";
            renderTrialWizard();
            return;
          }
          if (!s.grade) {
            s.errorMsg = "学年を選択してください。";
            renderTrialWizard();
            return;
          }
          if (!s.school.trim()) {
            s.errorMsg = "在籍小学校・幼稚園・保育園などをご入力ください。";
            renderTrialWizard();
            return;
          }
          s.errorMsg = "";
          s.step = 3;
          renderTrialWizard();
          trialScrollEl.scrollTop = 0;
        });
      }
    } else if (s.step === 3) {
      const nextBtn = trialBodyEl.querySelector("#trialStep3Next");
      if (nextBtn) {
        nextBtn.addEventListener("click", function () {
          syncCurrentStepInputs();
          const emailVal = s.email.trim();
          if (!emailVal) {
            s.errorMsg = "メールアドレスをご入力ください。";
            renderTrialWizard();
            return;
          }
          if (!TRIAL_EMAIL_RE.test(emailVal)) {
            s.errorMsg = "メールアドレスの形式をご確認のうえ、正しく入力してください。";
            renderTrialWizard();
            return;
          }
          s.email = emailVal;
          s.phone = s.phone.trim();
          s.errorMsg = "";
          s.step = 4;
          renderTrialWizard();
          trialScrollEl.scrollTop = 0;
        });
      }
    } else if (s.step === 4) {
      const ta = trialBodyEl.querySelector("#trialMessage");
      const cnt = trialBodyEl.querySelector("#trialMsgCount");
      if (ta && cnt) {
        ta.addEventListener("input", function () {
          s.message = ta.value;
          cnt.textContent = String(ta.value.length);
        });
      }
      const nextBtn = trialBodyEl.querySelector("#trialStep4Next");
      if (nextBtn) {
        nextBtn.addEventListener("click", function () {
          syncCurrentStepInputs();
          const msgVal = s.message.trim();
          if (msgVal.length > 2000) {
            s.errorMsg = "お問い合わせ内容は2000文字以内でご入力ください。";
            renderTrialWizard();
            return;
          }
          s.message = msgVal;
          s.errorMsg = "";
          s.step = 5;
          renderTrialWizard();
          trialScrollEl.scrollTop = 0;
        });
      }
    } else if (s.step === 5) {
      trialBodyEl.querySelectorAll("[data-referral]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          syncCurrentStepInputs();
          const picked = btn.getAttribute("data-referral") || "";
          s.referralSource = (s.referralSource === picked) ? "" : picked;
          if (!needsReferralDetail(s.referralSource)) {
            s.referralDetail = "";
          }
          s.errorMsg = "";
          renderTrialWizard();
        });
      });
      const nextBtn = trialBodyEl.querySelector("#trialStep5Next");
      if (nextBtn) {
        nextBtn.addEventListener("click", function () {
          syncCurrentStepInputs();
          if (!s.referralSource) {
            s.errorMsg = "ホームページを知ったきっかけを選択してください。";
            renderTrialWizard();
            return;
          }
          s.errorMsg = "";
          s.step = 6;
          renderTrialWizard();
          trialScrollEl.scrollTop = 0;
        });
      }
    } else if (s.step === 6) {
      const submitBtn = trialBodyEl.querySelector("#trialSubmitBtn");
      if (submitBtn) {
        submitBtn.addEventListener("click", submitTrialWizard);
      }
    } else {
      const doneBtn = trialBodyEl.querySelector("#trialDoneBackBtn");
      if (doneBtn) {
        doneBtn.addEventListener("click", function () {
          trialState = createInitialTrialState();
          closeTrialView();
        });
      }
    }
  }

  function syncCurrentStepInputs() {
    const s = trialState;
    if (s.step === 2) {
      const nameEl = trialBodyEl.querySelector("#trialChildName");
      const schoolEl = trialBodyEl.querySelector("#trialSchool");
      if (nameEl) s.childName = nameEl.value;
      if (schoolEl) s.school = schoolEl.value;
    } else if (s.step === 3) {
      const emailEl = trialBodyEl.querySelector("#trialEmail");
      const phoneEl = trialBodyEl.querySelector("#trialPhone");
      if (emailEl) s.email = emailEl.value;
      if (phoneEl) s.phone = phoneEl.value;
    } else if (s.step === 4) {
      const msgEl = trialBodyEl.querySelector("#trialMessage");
      if (msgEl) s.message = msgEl.value;
    } else if (s.step === 5) {
      const detEl = trialBodyEl.querySelector("#trialReferralDetail");
      if (detEl) s.referralDetail = detEl.value;
    } else if (s.step === 6) {
      const hpEl = trialBodyEl.querySelector("#trialWebsiteHp");
      if (hpEl) s.website = hpEl.value;
    }
  }

  async function submitTrialWizard() {
    const s = trialState;
    if (s.submitting) return;
    syncCurrentStepInputs();

    s.submitting = true;
    s.errorMsg = "";
    renderTrialWizard();

    const payload = {
      nonSalesConfirmed: s.nonSalesConfirmed === true,
      inquiryType: s.inquiryType.trim(),
      childName: s.childName.trim(),
      grade: s.grade.trim(),
      school: s.school.trim(),
      email: s.email.trim(),
      phone: s.phone.trim(),
      message: s.message.trim(),
      referralSource: s.referralSource.trim(),
      referralDetail: needsReferralDetail(s.referralSource) ? s.referralDetail.trim() : "",
      website: s.website,
      clientElapsedMs: Math.max(0, Date.now() - s.openedAt)
    };

    try {
      const res = await fetch(API_BASE + "/api/trial", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload)
      });
      let data = null;
      try {
        data = await res.json();
      } catch (_) {}

      if (res.ok && data && data.ok === true) {
        s.submitting = false;
        s.errorMsg = "";
        s.step = 7;
        renderTrialWizard();
        trialScrollEl.scrollTop = 0;
      } else {
        s.submitting = false;
        s.errorMsg = (data && data.error) || "送信に失敗しました。内容をご確認のうえ再度お試しください。";
        renderTrialWizard();
        trialScrollEl.scrollTop = 0;
      }
    } catch (err) {
      s.submitting = false;
      s.errorMsg = "通信エラーが発生しました。時間をおいて再度お試しください。";
      renderTrialWizard();
      trialScrollEl.scrollTop = 0;
    }
  }

  function openTrialView(opts) {
    const entrySource = opts && opts.source === "external" ? "external" : "chat";
    if (entrySource !== "external" && crisisClosed) return;
    if (!trialViewEl) return;
    const alreadyOpen = !trialViewEl.classList.contains("is-hidden");
    if (alreadyOpen && entrySource !== "external") return;
    if (chatViewEl && !chatViewEl.classList.contains("is-hidden")) {
      savedChatScrollTop = chatEl.scrollTop;
    }
    trialEntrySource = entrySource;
    if (typeof setExternalInquiryHeaderMode === "function") {
      setExternalInquiryHeaderMode(entrySource === "external");
    }
    if (trialState.step === 7) {
      trialState = createInitialTrialState();
    } else if (!trialState.openedAt) {
      trialState.openedAt = Date.now();
    }
    chatViewEl.classList.add("is-hidden");
    scheduleViewEl.classList.add("is-hidden");
    if (aiNoticeModalEl) {
      aiNoticeModalEl.classList.add("is-hidden");
    }
    trialViewEl.classList.remove("is-hidden");
    trialScrollEl.scrollTop = 0;
    renderTrialWizard();
  }

  function closeTrialView(opts) {
    const skipExternalModalClose = Boolean(opts && opts.skipExternalModalClose);
    const wasExternal = trialEntrySource === "external";
    trialEntrySource = "chat";
    if (typeof setExternalInquiryHeaderMode === "function") {
      setExternalInquiryHeaderMode(false);
    }
    trialViewEl.classList.add("is-hidden");
    chatViewEl.classList.remove("is-hidden");
    chatEl.scrollTop = savedChatScrollTop;
    if (wasExternal && !skipExternalModalClose && typeof onRequestCloseModal === "function") {
      onRequestCloseModal();
    }
  }

  if (trialBackToChatBtn) {
    trialBackToChatBtn.addEventListener("click", function () {
      closeTrialView();
    });
  }
`;
