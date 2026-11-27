(() => {
  const STORAGE_KEY = "xurma-sale-onboarding-complete";
  const screens = {
    splash: document.querySelector("#splash-screen"),
    language: document.querySelector("#language-screen"),
    onboarding: document.querySelector("#onboarding-screen"),
    survey: document.querySelector("#survey-screen"),
    dashboard: document.querySelector("#dashboard-screen")
  };

  const slides = [
    {
      title: "پێویستت بە ئینتەرنێت نییە",
      description: "بەرنامەکە ئۆفلاینە و پێویستی بە ئینتەرنێت نییە بۆ بەکارهێنان",
      illustration: "offline"
    },
    {
      title: "زیاتر لە هەژمارێک و دراوێک",
      description: "لە بەرنامەکەدا دەتوانیت زیاتر لە هەژمارێک و دراوێکت بەکاربهێنیت و ڕاپۆرتی فرۆشتن و قازانجی کاڵاکانت ببینیت",
      illustration: "reports"
    },
    {
      title: "فرۆشگای ئۆنلاین",
      description: "دەتوانیت فرۆشگاکەت بکەیت بە لینکێک و بڵاوی بکەیتەوە لە سۆشیال میدیاکانتدا وەک ئەوەی وێبسایتێکی تایبەت بە خۆت هەبێت بۆ فرۆشتنی کاڵاکانت",
      illustration: "store"
    },
    {
      title: "ئاگادارکردنەوەی قیستەکان",
      description: "دەتوانیت کاڵا بە قیست بفرۆشیت و مانگانە لە کاتی پارەدانی قیستەکاندا بەرنامەکە ئاگادارت دەکاتەوە",
      illustration: "reminders"
    },
    {
      title: "داتاکانت پارێزراون",
      description: "داتاکانت پارێزراون و دەتوانیت بەردەوام کۆپییەک لە داتاکنت لە گۆگڵ درایڤەکەی خۆتدا هەڵبگریت و بە هیچ شێوەیەک ئێمە ناتوانین داتاکانت ببینین",
      illustration: "secure"
    }
  ];

  const surveySteps = [
    {
      question: "هۆکاری سەرەکیت بۆ بەکارهێنانی ئەپی فرۆشگاکەم XURMA SALE چییە؟",
      options: [
        "بۆ زانینی ڕێژەی فرۆش و قازانجم",
        "بۆ دروستکردنی وەسڵ بە خێرایی بۆ کڕیارەکانم",
        "بۆ دروستکردنی فرۆشگایەکی ئۆنلاینی هاوشێوەی وێبسایتێک",
        "بۆ تۆمارکردنی قیستەکانم",
        "هۆکارێکی تر"
      ]
    },
    {
      question: "بە نزیکەیی چەند کاڵات هەیە و دەتەوێت لە ئەپەکەدا داخڵی بکەیت؟",
      options: [
        "کەمتر لە 100 کاڵا",
        "100-500 کاڵا",
        "500-1000 کاڵا",
        "1000-2000 کاڵا",
        "زیاتر لە 2000 کاڵا"
      ]
    },
    {
      question: "تا ئێستا چۆن فرۆش و قازانج و کۆگاکەت بەڕێوە بردووە؟",
      options: [
        "بە بەکارهێنانی بەرنامەی مۆبایلی تر",
        "سیستەمی کاشێری و بەڕێوەبردنم هەبووە",
        "دەفتەرم بەکارهێناوە",
        "تا ئێستا فرۆش و قازانجم تۆمار نەکردووە",
        "بە ڕێگایەکی تر"
      ]
    },
    {
      question: "چۆن دەربارەی ئەپی XURMA SALE بیست و داتبەزاند؟",
      options: [
        "لە ڕێگەی ڤیدیۆیەکی تیکتۆکەوە",
        "لە لایەن هاوڕێیەک یان هاوپیشەیەکەمەوە بۆیان پێشنیار کردم",
        "لە ڕێگەی سۆشیال میدیاکانی ترەوە وەک (فەیسبووک، ئینستاگرام، یوتوب هتد..)",
        "بەکارهێنەری یەکێک لە بەرنامەکانی ترمانم و لەوێوە بینیم",
        "بە ڕێگایەکی تر"
      ]
    }
  ];

  const illustrations = {
    offline: `<svg viewBox="0 0 300 230" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="150" cy="111" r="87" fill="#F2E4D8"/><circle cx="150" cy="111" r="67" stroke="#E7CDBA" stroke-width="1.5" stroke-dasharray="4 7"/>
      <rect x="101" y="52" width="98" height="132" rx="18" fill="#fff" stroke="#E6D8CC" stroke-width="2"/><rect x="111" y="67" width="78" height="92" rx="9" fill="#FAF7F4"/>
      <path d="M124 91h50M124 105h31M124 119h44" stroke="#D7C2B2" stroke-width="5" stroke-linecap="round"/>
      <circle cx="150" cy="173" r="4" fill="#D9C6B8"/><circle cx="207" cy="67" r="20" fill="#A84E24"/><path d="m199 67 5 5 10-11" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M79 56 91 44m-12 0 12 12M217 158l10 10m-10 0 10-10" stroke="#D99B26" stroke-width="3" stroke-linecap="round"/>
      <rect x="62" y="133" width="38" height="38" rx="12" fill="#5C1D16"/><path d="m70 147 22 0m-18-7 14 14m-14 0 14-14" stroke="#F2D9B6" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M123 194h54" stroke="#D9C5B6" stroke-width="3" stroke-linecap="round"/><circle cx="110" cy="194" r="4" fill="#D99B26"/><circle cx="190" cy="194" r="4" fill="#A84E24"/>
    </svg>`,
    reports: `<svg viewBox="0 0 300 230" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="151" cy="111" r="88" fill="#F2E4D8"/><rect x="77" y="50" width="146" height="134" rx="17" fill="#fff" stroke="#E6D8CC" stroke-width="2"/>
      <rect x="92" y="65" width="51" height="36" rx="8" fill="#FBF3EA"/><text x="117" y="81" fill="#8C4830" text-anchor="middle" font-size="8" font-family="sans-serif">DINAR</text><path d="M108 90h19" stroke="#A84E24" stroke-width="3" stroke-linecap="round"/>
      <rect x="151" y="65" width="57" height="36" rx="8" fill="#F4F0E3"/><text x="179" y="81" fill="#8C6A27" text-anchor="middle" font-size="8" font-family="sans-serif">USD</text><path d="M168 90h21" stroke="#D99B26" stroke-width="3" stroke-linecap="round"/>
      <path d="M95 158v-16h15v16m7 0v-31h15v31m7 0v-22h15v22m7 0v-41h15v41m7 0v-28h15v28" fill="#E8B27F" stroke="#A84E24" stroke-width="1.5"/>
      <path d="m94 129 27-9 24 6 36-26 20 4" stroke="#5C1D16" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="201" cy="104" r="4" fill="#D99B26"/>
      <circle cx="69" cy="76" r="17" fill="#A84E24"/><path d="M69 66v20m-6-15h9a4 4 0 0 1 0 8h-7" stroke="white" stroke-width="2" stroke-linecap="round"/>
      <path d="M220 141c12 0 20 8 20 19s-8 19-20 19-20-8-20-19 8-19 20-19Z" fill="#5C1D16"/><path d="M220 149v12l8 5" stroke="#F6D38B" stroke-width="2" stroke-linecap="round"/>
      <path d="M124 197h54" stroke="#D9C5B6" stroke-width="3" stroke-linecap="round"/>
    </svg>`,
    store: `<svg viewBox="0 0 300 230" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="151" cy="112" r="88" fill="#F2E4D8"/><path d="M79 99h142v83H79z" fill="#fff" stroke="#E6D8CC" stroke-width="2"/>
      <path d="m71 99 15-35h128l15 35" fill="#A84E24"/><path d="m71 99 11 15c10 0 15-6 15-15 0 9 6 15 15 15s15-6 15-15c0 9 6 15 15 15s15-6 15-15c0 9 6 15 15 15s15-6 15-15c0 9 5 15 15 15l11-15" fill="#F1C781" stroke="#A84E24" stroke-width="2"/>
      <path d="M94 127h39v55H94z" fill="#F8ECE1"/><path d="M147 128h55v32h-55z" fill="#F4E6D9"/><path d="M157 138h35m-35 9h25" stroke="#B58A70" stroke-width="3" stroke-linecap="round"/>
      <path d="M144 182c0-15 12-27 27-27s27 12 27 27" fill="#5C1D16"/><path d="M171 160v22" stroke="#F2D9B6" stroke-width="2"/>
      <circle cx="222" cy="72" r="22" fill="#fff"/><path d="M213 72h18m-9-9v18" stroke="#A84E24" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M71 72h20m-10-10v20" stroke="#D99B26" stroke-width="3" stroke-linecap="round"/>
      <path d="M114 190h72" stroke="#D9C5B6" stroke-width="3" stroke-linecap="round"/>
    </svg>`,
    reminders: `<svg viewBox="0 0 300 230" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="150" cy="112" r="88" fill="#F2E4D8"/><rect x="97" y="49" width="106" height="139" rx="17" fill="#fff" stroke="#E6D8CC" stroke-width="2"/>
      <path d="M97 80h106" stroke="#E6D8CC" stroke-width="2"/><path d="M119 44v13m62-13v13" stroke="#A84E24" stroke-width="4" stroke-linecap="round"/>
      <text x="150" y="72" fill="#9A7560" text-anchor="middle" font-size="8" font-family="sans-serif">INSTALLMENTS</text>
      <g fill="#F3E9E0"><rect x="111" y="94" width="17" height="17" rx="5"/><rect x="141" y="94" width="17" height="17" rx="5"/><rect x="171" y="94" width="17" height="17" rx="5"/><rect x="111" y="123" width="17" height="17" rx="5"/><rect x="141" y="123" width="17" height="17" rx="5"/><rect x="171" y="123" width="17" height="17" rx="5"/></g>
      <rect x="141" y="123" width="17" height="17" rx="5" fill="#D99B26"/><path d="m145 131 3 3 6-7" stroke="white" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="207" cy="153" r="26" fill="#A84E24"/><path d="M207 139v15l10 6" stroke="white" stroke-width="2.5" stroke-linecap="round"/><path d="M200 135h14" stroke="white" stroke-width="2.5" stroke-linecap="round"/>
      <circle cx="80" cy="82" r="15" fill="#5C1D16"/><path d="M80 74v16m-4-12h6a3 3 0 0 1 0 6h-5" stroke="white" stroke-width="1.7" stroke-linecap="round"/>
      <path d="M121 167h53" stroke="#E4D6CA" stroke-width="4" stroke-linecap="round"/><path d="M121 177h35" stroke="#E4D6CA" stroke-width="4" stroke-linecap="round"/>
    </svg>`,
    secure: `<svg viewBox="0 0 300 230" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="150" cy="112" r="88" fill="#F2E4D8"/><path d="M150 47 211 69v43c0 39-25 66-61 83-36-17-61-44-61-83V69l61-22Z" fill="#fff" stroke="#E6D8CC" stroke-width="2"/>
      <path d="M150 62 197 79v33c0 30-18 51-47 66-29-15-47-36-47-66V79l47-17Z" fill="#F7EDE4"/>
      <rect x="130" y="104" width="40" height="34" rx="8" fill="#5C1D16"/><path d="M137 104v-8a13 13 0 0 1 26 0v8" stroke="#A84E24" stroke-width="5" stroke-linecap="round"/><circle cx="150" cy="119" r="4" fill="#F3CD83"/><path d="M150 123v5" stroke="#F3CD83" stroke-width="2" stroke-linecap="round"/>
      <path d="m74 103 8 8 15-17m108 55 7 7 13-15" stroke="#D99B26" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="87" cy="68" r="17" fill="#A84E24"/><path d="M79 68h16M87 60v16" stroke="white" stroke-width="2.3" stroke-linecap="round"/>
      <path d="M116 192h68" stroke="#D9C5B6" stroke-width="3" stroke-linecap="round"/>
    </svg>`
  };

  let splashTimer;
  let forceIntroFlow = false;
  let slideIndex = 0;
  let surveyIndex = 0;
  let selectedAnswers = Array(surveySteps.length).fill(null);
  let drawerReturnFocus = null;
  let toastTimer;

  const onboardingTitle = document.querySelector("#onboarding-title");
  const onboardingDescription = document.querySelector("#onboarding-description");
  const onboardingKicker = document.querySelector("#onboarding-kicker");
  const onboardingArt = document.querySelector("#onboarding-art");
  const slideDots = document.querySelector("#slide-dots");
  const onboardingNext = document.querySelector("#onboarding-next");
  const surveyQuestion = document.querySelector("#survey-question");
  const surveyOptions = document.querySelector("#survey-options");
  const surveyProgress = document.querySelector("#survey-progress");
  const surveyStepLabel = document.querySelector("#survey-step-label");
  const surveyNext = document.querySelector("#survey-next");
  const drawer = document.querySelector("#side-drawer");
  const drawerBackdrop = document.querySelector("#drawer-backdrop");
  const drawerModalBackdrop = document.querySelector("#drawer-modal-backdrop");
  const drawerModalIcon = document.querySelector("#drawer-modal-icon");
  const drawerModalTitle = document.querySelector("#drawer-modal-title");
  const drawerModalCopy = document.querySelector("#drawer-modal-copy");
  const developerBrand = document.querySelector("#developer-brand");
  const accountSwitcher = document.querySelector("#account-switcher");
  const accountDropdown = document.querySelector("#account-dropdown");
  const themeToggleButtons = document.querySelectorAll("[data-theme-toggle]");
  const toastRegion = document.querySelector("#toast-region");
  const profitAmount = document.querySelector("#profit-amount");
  const visibilityToggle = document.querySelector("#visibility-toggle");
  let currentTheme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  const drawerModalContent = {
    pro: {
      icon: "ph-crown",
      title: "بەشداری پلانێک بکە",
      copy: "بە XURMA PRO تایبەتمەندی زیاتر و ئامرازی پێشکەوتوو بۆ بەڕێوەبردنی فرۆشگاکەت بە دەست بهێنە."
    },
    backup: {
      icon: "ph-cloud-arrow-up",
      title: "پاراستنی داتاکان لە فەوتان",
      copy: "ڕێنمایی و هەڵبژاردەکانی پاراستنی داتاکانت لەم بەشەدا بەردەست دەبن."
    },
    language: {
      icon: "ph-globe",
      title: "زمانی بەرنامە",
      copy: "زمانی دڵخوازت لە خوارەوەی لیستی لاوەکی هەڵبژێرە."
    },
    settings: {
      icon: "ph-gear-six",
      title: "ڕێکخستنەکان",
      copy: "ڕێکخستنەکانی هەژمار و ئەپ لەم بەشەدا بە زوویی بەردەست دەبن."
    },
    faq: {
      icon: "ph-question",
      title: "پرسیارە باوەکان",
      copy: "وەڵامی پرسیارە باوەکانت لەسەر بەکارهێنانی XURMA SALE لێرە دەبینیت."
    },
    feedback: {
      icon: "ph-warning",
      title: "پێشنیار",
      copy: "بەشی ناردنی پێشنیار و تێبینی بۆ باشترکردنی ئەپەکە بە زوویی ئامادە دەبێت."
    },
    terms: {
      icon: "ph-file-text",
      title: "مەرج و یاساکانی بەکارهێنان",
      copy: "مەرج و یاساکانی بەکارهێنانی XURMA SALE لەم بەشەدا دەخوێنیتەوە."
    },
    about: {
      icon: "ph-info",
      title: "دەربارەی بەرنامە",
      copy: "XURMA SALE سیستەمێکی زیرەکی فرۆشتن و بەڕێوەبردنی فرۆشگایە، دروستکراو بۆ ڕێکخستنی کارە ڕۆژانەکانت."
    },
    developers: {
      icon: "ph-code",
      title: "دەربارەی گەشەپێدەران",
      copy: "XURMA DIGITAL دروستکەر و گەشەپێدەری ژینگەی XURMA SALE POS ـە؛ سیستەمێک بۆ بەڕێوەبردنی زیرەکی فرۆشگا."
    }
  };

  function icons() {
    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  function showScreen(name) {
    Object.entries(screens).forEach(([screenName, element]) => {
      const isVisible = screenName === name;
      element.hidden = !isVisible;
      element.classList.toggle("is-visible", isVisible);
    });
    icons();
  }

  function hasCompletedOnboarding() {
    try {
      return localStorage.getItem(STORAGE_KEY) === "true";
    } catch (error) {
      if (error instanceof DOMException) {
        return false;
      }
      throw error;
    }
  }

  function enterAfterSplash() {
    window.clearTimeout(splashTimer);
    if (forceIntroFlow) {
      forceIntroFlow = false;
      showScreen("language");
      return;
    }
    if (hasCompletedOnboarding()) {
      showScreen("dashboard");
      return;
    }
    showScreen("language");
  }

  function startSplash(forceIntro = false) {
    window.clearTimeout(splashTimer);
    forceIntroFlow = forceIntro;
    showScreen("splash");
    splashTimer = window.setTimeout(() => {
      if (forceIntro) {
        forceIntroFlow = false;
        showScreen("language");
      } else {
        enterAfterSplash();
      }
    }, 2200);
  }

  function renderSlide() {
    const slide = slides[slideIndex];
    onboardingTitle.textContent = slide.title;
    onboardingDescription.textContent = slide.description;
    onboardingKicker.textContent = `XURMA SALE · 0${slideIndex + 1}`;
    onboardingArt.innerHTML = illustrations[slide.illustration];
    onboardingNext.querySelector("span").textContent =
      slideIndex === slides.length - 1 ? "دەستپێکردن" : "دواتر";

    slideDots.replaceChildren();
    slides.forEach((item, index) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = `slide-dot${index === slideIndex ? " is-active" : ""}`;
      dot.setAttribute("aria-label", `بینینی پێشەکی ${index + 1}`);
      dot.setAttribute("aria-current", index === slideIndex ? "step" : "false");
      dot.addEventListener("click", () => {
        slideIndex = index;
        renderSlide();
      });
      slideDots.append(dot);
    });
  }

  function openSurvey() {
    surveyIndex = 0;
    selectedAnswers = Array(surveySteps.length).fill(null);
    renderSurveyStep();
    showScreen("survey");
  }

  function renderSurveyStep() {
    const step = surveySteps[surveyIndex];
    surveyQuestion.textContent = step.question;
    surveyStepLabel.textContent = `هەنگاوی ${["١", "٢", "٣", "٤"][surveyIndex]} لە ٤`;
    surveyNext.querySelector("span").textContent =
      surveyIndex === surveySteps.length - 1 ? "ناردن" : "دواتر";
    surveyNext.disabled = selectedAnswers[surveyIndex] === null;

    surveyProgress.replaceChildren();
    surveySteps.forEach((item, index) => {
      const progress = document.createElement("span");
      progress.className = "progress-step";
      if (index < surveyIndex) {
        progress.classList.add("is-complete");
      } else if (index === surveyIndex) {
        progress.classList.add("is-current");
      }
      surveyProgress.append(progress);
    });

    surveyOptions.replaceChildren();
    step.options.forEach((option, index) => {
      const button = document.createElement("button");
      const selected = selectedAnswers[surveyIndex] === index;
      button.type = "button";
      button.className = `survey-option${selected ? " is-selected" : ""}`;
      button.setAttribute("role", "radio");
      button.setAttribute("aria-checked", String(selected));

      const radio = document.createElement("span");
      radio.className = "option-radio";
      radio.setAttribute("aria-hidden", "true");
      const label = document.createElement("span");
      label.className = "option-label";
      label.textContent = option;
      button.append(radio, label);
      button.addEventListener("click", () => {
        selectedAnswers[surveyIndex] = index;
        renderSurveyStep();
        const selectedButton = surveyOptions.querySelector('[aria-checked="true"]');
        if (selectedButton) {
          selectedButton.focus();
        }
      });
      surveyOptions.append(button);
    });
  }

  function showToast(message) {
    toastRegion.replaceChildren();
    const toast = document.createElement("div");
    toast.className = "toast-message";
    toast.textContent = message;
    toastRegion.append(toast);
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.remove(), 3000);
  }

  function applyTheme(theme, persist = true) {
    currentTheme = theme === "dark" ? "dark" : "light";
    const isDark = currentTheme === "dark";
    document.documentElement.dataset.theme = currentTheme;
    document.querySelector('meta[name="theme-color"]').content = isDark ? "#0E0C0B" : "#F7F5F2";
    themeToggleButtons.forEach((button) => {
      button.setAttribute("aria-label", isDark ? "چالاککردنی دۆخی ڕووناکی" : "چالاککردنی دۆخی تاریک");
      button.setAttribute("aria-pressed", String(isDark));
      button.querySelector("[data-theme-icon]").className =
        `ph-duotone ${isDark ? "ph-sun" : "ph-moon-stars"}`;
    });

    if (!persist) {
      return;
    }
    try {
      localStorage.setItem("xurma-theme", currentTheme);
    } catch (error) {
      if (!(error instanceof DOMException)) {
        throw error;
      }
      showToast("ڕووکار گۆڕا، بەڵام ڕێکخستنەکە لەم جارەدا پاشەکەوت نەکرا.");
    }
  }

  function finishOnboarding() {
    try {
      localStorage.setItem(STORAGE_KEY, "true");
    } catch (error) {
      if (!(error instanceof DOMException)) {
        throw error;
      }
      showToast("پێشەکییەکەت ئەم جارە تۆمار نەکرا، بەڵام دەتوانیت بەردەوام بیت.");
    }
    closeDrawer();
    showScreen("dashboard");
    window.setTimeout(() => showToast("بەخێربێیت بۆ XURMA SALE، فرۆشگاکەت ئامادەیە!"), 220);
  }

  function openDrawer() {
    drawerReturnFocus = document.activeElement;
    accountDropdown.hidden = true;
    accountSwitcher.setAttribute("aria-expanded", "false");
    drawerBackdrop.hidden = false;
    drawer.setAttribute("aria-hidden", "false");
    drawer.setAttribute("role", "dialog");
    drawer.setAttribute("aria-modal", "true");
    document.querySelector("#drawer-open").setAttribute("aria-expanded", "true");
    requestAnimationFrame(() => {
      drawerBackdrop.classList.add("is-open");
      drawer.classList.add("is-open");
      accountSwitcher.focus();
    });
  }

  function closeDrawer(restoreFocus = true) {
    if (drawer.classList.contains("is-open")) {
      drawer.classList.remove("is-open");
      drawerBackdrop.classList.remove("is-open");
      drawer.setAttribute("aria-hidden", "true");
      drawer.removeAttribute("aria-modal");
      document.querySelector("#drawer-open").setAttribute("aria-expanded", "false");
      window.setTimeout(() => {
        drawerBackdrop.hidden = true;
      }, 280);
      if (restoreFocus && drawerReturnFocus instanceof HTMLElement) {
        drawerReturnFocus.focus();
      }
    }
  }

  function openDrawerModal(key) {
    const content = drawerModalContent[key];
    if (!content) {
      return;
    }
    closeDrawer(false);
    drawerModalTitle.textContent = content.title;
    drawerModalCopy.textContent = content.copy;
    drawerModalIcon.innerHTML = `<i class="ph-duotone ${content.icon}" aria-hidden="true"></i>`;
    developerBrand.hidden = key !== "developers";
    drawerModalBackdrop.hidden = false;
    document.querySelector("#drawer-modal-close").focus();
  }

  function closeDrawerModal() {
    if (drawerModalBackdrop.hidden) {
      return;
    }
    drawerModalBackdrop.hidden = true;
    document.querySelector("#drawer-open").focus();
  }

  screens.splash.addEventListener("click", enterAfterSplash);
  document.querySelector("#language-continue").addEventListener("click", () => {
    slideIndex = 0;
    renderSlide();
    showScreen("onboarding");
  });

  document.querySelectorAll(".language-option").forEach((option) => {
    option.addEventListener("click", () => {
      document.querySelectorAll(".language-option").forEach((item) => {
        const isSelected = item === option;
        item.classList.toggle("is-selected", isSelected);
        item.setAttribute("aria-checked", String(isSelected));
      });
    });
  });

  onboardingNext.addEventListener("click", () => {
    if (slideIndex < slides.length - 1) {
      slideIndex += 1;
      renderSlide();
    } else {
      openSurvey();
    }
  });
  document.querySelector("#skip-onboarding").addEventListener("click", openSurvey);

  document.querySelector("#survey-back").addEventListener("click", () => {
    if (surveyIndex > 0) {
      surveyIndex -= 1;
      renderSurveyStep();
      return;
    }
    slideIndex = slides.length - 1;
    renderSlide();
    showScreen("onboarding");
  });

  surveyNext.addEventListener("click", () => {
    if (selectedAnswers[surveyIndex] === null) {
      return;
    }
    if (surveyIndex < surveySteps.length - 1) {
      surveyIndex += 1;
      renderSurveyStep();
      return;
    }
    finishOnboarding();
  });

  visibilityToggle.addEventListener("click", () => {
    const isMasked = profitAmount.textContent === "•••••";
    profitAmount.textContent = isMasked ? "0" : "•••••";
    visibilityToggle.setAttribute("aria-pressed", String(!isMasked));
    visibilityToggle.setAttribute(
      "aria-label",
      isMasked ? "شاردنەوەی زانیاری دارایی" : "پیشاندانی زانیاری دارایی"
    );
    visibilityToggle.innerHTML =
      `<i class="ph-duotone ${isMasked ? "ph-eye" : "ph-eye-slash"}" aria-hidden="true"></i>`;
  });

  themeToggleButtons.forEach((button) => {
    button.addEventListener("click", () => applyTheme(currentTheme === "dark" ? "light" : "dark"));
  });
  document.querySelector("#drawer-open").addEventListener("click", openDrawer);
  drawerBackdrop.addEventListener("click", () => closeDrawer());
  accountSwitcher.addEventListener("click", () => {
    const isExpanded = accountSwitcher.getAttribute("aria-expanded") === "true";
    accountSwitcher.setAttribute("aria-expanded", String(!isExpanded));
    accountDropdown.hidden = isExpanded;
  });
  document.querySelectorAll("[data-drawer-modal]").forEach((button) => {
    button.addEventListener("click", () => openDrawerModal(button.dataset.drawerModal));
  });
  document.querySelectorAll("[data-drawer-language]").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll("[data-drawer-language]").forEach((option) => {
        const isActive = option === button;
        option.classList.toggle("is-active", isActive);
        option.setAttribute("aria-pressed", String(isActive));
      });
      const languageNames = { en: "English", ckb: "Kurdish", ar: "Arabic" };
      showToast(`زمان گۆڕدرا بۆ ${languageNames[button.dataset.drawerLanguage]}.`);
    });
  });
  document.querySelector("[data-share]").addEventListener("click", async () => {
    const message = "XURMA SALE — سیستەمی زیرەکی فرۆشتن و بەڕێوەبردنی فرۆشگا.";
    closeDrawer(false);
    if (!navigator.clipboard || !navigator.clipboard.writeText) {
      showToast("XURMA SALE: سیستەمی زیرەکی فرۆشتن و بەڕێوەبردنی فرۆشگا.");
      return;
    }
    try {
      await navigator.clipboard.writeText(message);
      showToast("پەیامی XURMA SALE کۆپی کرا بۆ هاوبەشکردن.");
    } catch (error) {
      showToast("XURMA SALE — سیستەمی زیرەکی فرۆشتن و بەڕێوەبردنی فرۆشگا.");
    }
  });
  document.querySelector("#drawer-modal-close").addEventListener("click", closeDrawerModal);
  document.querySelector("#drawer-modal-done").addEventListener("click", closeDrawerModal);
  drawerModalBackdrop.addEventListener("click", (event) => {
    if (event.target === drawerModalBackdrop) {
      closeDrawerModal();
    }
  });
  document.querySelector("#replay-intro").addEventListener("click", () => {
    closeDrawer(false);
    slideIndex = 0;
    selectedAnswers = Array(surveySteps.length).fill(null);
    startSplash(true);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !drawerModalBackdrop.hidden) {
      closeDrawerModal();
      return;
    }

    if (event.key === "Escape" && drawer.classList.contains("is-open")) {
      if (!accountDropdown.hidden) {
        accountDropdown.hidden = true;
        accountSwitcher.setAttribute("aria-expanded", "false");
        accountSwitcher.focus();
        return;
      }
      closeDrawer();
    }

    if (event.key === "Tab" && !drawerModalBackdrop.hidden) {
      const modalFocusable = Array.from(
        drawerModalBackdrop.querySelectorAll('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')
      );
      const first = modalFocusable[0];
      const last = modalFocusable[modalFocusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    } else if (event.key === "Tab" && drawer.classList.contains("is-open")) {
      const focusable = Array.from(
        drawer.querySelectorAll('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  document.querySelectorAll("[data-toast]").forEach((button) => {
    button.addEventListener("click", () => showToast(button.dataset.toast));
  });

  document.querySelectorAll(".bottom-tab:not(.bottom-tab-center)").forEach((button) => {
    button.addEventListener("click", () => {
      if (button.classList.contains("is-active")) {
        return;
      }
      document.querySelectorAll(".bottom-tab").forEach((tab) => {
        tab.classList.toggle("is-active", tab === button);
      });
      showToast(button.dataset.toast);
    });
  });

  renderSlide();
  renderSurveyStep();
  applyTheme(currentTheme, false);
  icons();
  startSplash();
})();
