(() => {
  const STORAGE_KEY = "xurma-sale-onboarding-complete";
  const screens = {
    splash: document.querySelector("#splash-screen"),
    language: document.querySelector("#language-screen"),
    onboarding: document.querySelector("#onboarding-screen"),
    survey: document.querySelector("#survey-screen"),
    dashboard: document.querySelector("#dashboard-screen"),
    addProduct: document.querySelector("#screen-add-product"),
    customers: document.querySelector("#screen-customers"),
    customerDetails: document.querySelector("#screen-customer-details"),
    installments: document.querySelector("#screen-installments"),
    categories: document.querySelector("#screen-categories"),
    purchases: document.querySelector("#screen-purchases"),
    safe: document.querySelector("#screen-safe")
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

  function initModules() {
    const categoryDefaults = [
      { id: "category-test", name: "Test Category", subcategories: [] },
      { id: "category-food", name: "خۆراک", subcategories: [] },
      { id: "category-drinks", name: "خواردنەوە", subcategories: [] },
      { id: "category-beauty", name: "جوانکاری", subcategories: [] },
      { id: "category-electronics", name: "ئەلیکترۆنی", subcategories: [] },
      { id: "category-clothing", name: "پۆشاک", subcategories: [] },
      { id: "category-general", name: "گشتی", subcategories: [] }
    ];
    const moduleState = {
      products: [],
      categories: [],
      customers: [],
      installments: [],
      invoices: [],
      purchases: [],
      suppliers: [],
      safeBalance: 0,
      safeTransactions: [],
      isPro: true,
      selectedCustomerId: null,
      customerTab: "info",
      reportPeriod: "all",
      installmentTab: "contracts",
      installmentFilter: { sort: "newest", active: true, completed: true },
      productImage: null,
      csvFile: null,
      modalReturnFocus: null,
      customerSortAscending: false,
      categoryEditId: null,
      subcategoryCategoryId: null,
      purchaseTab: "purchases",
      purchaseDateFilter: "all",
      safeMode: "deposit"
    };

    const todayISO = () => {
      const today = new Date();
      const offset = today.getTimezoneOffset();
      return new Date(today.getTime() - offset * 60000).toISOString().slice(0, 10);
    };
    const addDaysISO = (value, days) => {
      const date = new Date(`${value}T12:00:00`);
      date.setDate(date.getDate() + days);
      return date.toISOString().slice(0, 10);
    };
    const clone = (value) => JSON.parse(JSON.stringify(value));
    const dateNow = new Date().toISOString();
    const sampleCustomers = [
      { id: "customer-1", code: 1, name: "ڕێباز عەلی", phone: "0750 123 4567", address: "هەولێر، شاری نوێ", email: "r.ebaz@example.com", openingDebt: 25000, balanceAdjustment: 0, notes: "کڕیاری بەردەوام", createdAt: dateNow },
      { id: "customer-2", code: 2, name: "کاروان محەمەد", phone: "0770 234 5678", address: "هەولێر، عەنکاوە", email: "", openingDebt: 0, balanceAdjustment: 0, notes: "", createdAt: dateNow },
      { id: "customer-3", code: 3, name: "شیلان عەبدولڕەحمان", phone: "0751 345 6789", address: "سلێمانی، بازاڕی شار", email: "shilan@example.com", openingDebt: 15000, balanceAdjustment: 0, notes: "پەیوەندی پێش نیوەڕۆ", createdAt: dateNow }
    ];
    const sampleProducts = [
      { id: "product-1", barcode: "6281000000001", name: "برنجی باسمەتی ٥ کیلۆ", category: "خۆراک", costPrice: 22000, sellingPrice: 28000, stock: 18, wholesalePrice: 26000, unit: "دانە", lowStockAlert: 5, expiryDate: "", notes: "", image: null, createdAt: dateNow },
      { id: "product-2", barcode: "6281000000002", name: "چاوی ڕەش ٤٠٠ گرام", category: "خواردنەوە", costPrice: 4500, sellingPrice: 6500, stock: 32, wholesalePrice: 6000, unit: "دانە", lowStockAlert: 5, expiryDate: "", notes: "", image: null, createdAt: dateNow },
      { id: "product-3", barcode: "6281000000003", name: "شامپۆی ڕۆژانە", category: "جوانکاری", costPrice: 7000, sellingPrice: 9500, stock: 11, wholesalePrice: 8700, unit: "دانە", lowStockAlert: 5, expiryDate: "", notes: "", image: null, createdAt: dateNow },
      { id: "product-4", barcode: "6281000000004", name: "کابلی USB-C", category: "ئەلیکترۆنی", costPrice: 5000, sellingPrice: 8000, stock: 24, wholesalePrice: 7300, unit: "دانە", lowStockAlert: 5, expiryDate: "", notes: "", image: null, createdAt: dateNow }
    ];
    const sampleInvoices = [
      { id: "invoice-1", customerId: "customer-1", number: "INV-001", date: addDaysISO(todayISO(), -12), items: [{ name: "برنجی باسمەتی ٥ کیلۆ", quantity: 2 }], total: 56000, paid: 56000, profit: 12000 },
      { id: "invoice-2", customerId: "customer-1", number: "INV-002", date: addDaysISO(todayISO(), -3), items: [{ name: "چاوی ڕەش ٤٠٠ گرام", quantity: 4 }], total: 26000, paid: 26000, profit: 8000 },
      { id: "invoice-3", customerId: "customer-2", number: "INV-003", date: addDaysISO(todayISO(), -8), items: [{ name: "کابلی USB-C", quantity: 5 }, { name: "شامپۆی ڕۆژانە", quantity: 2 }], total: 59000, paid: 40000, profit: 17500 },
      { id: "invoice-4", customerId: "customer-3", number: "INV-004", date: addDaysISO(todayISO(), -1), items: [{ name: "برنجی باسمەتی ٥ کیلۆ", quantity: 1 }], total: 28000, paid: 28000, profit: 6000 }
    ];
    const sampleInstallments = [
      { id: "installment-1", customerId: "customer-1", itemTitle: "مۆبایلی Samsung A15", totalAmount: 480000, paidAmount: 120000, monthlyAmount: 40000, nextDueDate: addDaysISO(todayISO(), -12), createdAt: addDaysISO(todayISO(), -90), payments: [] },
      { id: "installment-2", customerId: "customer-2", itemTitle: "لەپتۆپی Lenovo", totalAmount: 900000, paidAmount: 300000, monthlyAmount: 100000, nextDueDate: addDaysISO(todayISO(), 8), createdAt: addDaysISO(todayISO(), -60), payments: [] },
      { id: "installment-3", customerId: "customer-3", itemTitle: "ساردکەرەوەی LG", totalAmount: 1250000, paidAmount: 250000, monthlyAmount: 100000, nextDueDate: todayISO(), createdAt: addDaysISO(todayISO(), -45), payments: [] }
    ];
    const defaults = {
      xurma_products: sampleProducts,
      xurma_categories: categoryDefaults,
      xurma_customers: sampleCustomers,
      xurma_installments: sampleInstallments,
      xurma_invoices: sampleInvoices,
      xurma_purchases: [],
      xurma_suppliers: [],
      xurma_safe_transactions: []
    };

    function storageFailure(error, message) {
      console.error("XURMA SALE localStorage error:", error);
      showToast(message);
    }

    function loadCollection(key, fallback) {
      try {
        const stored = localStorage.getItem(key);
        if (stored === null) {
          localStorage.setItem(key, JSON.stringify(fallback));
          return clone(fallback);
        }
        const parsed = JSON.parse(stored);
        if (!Array.isArray(parsed)) {
          throw new TypeError(`${key} must contain a JSON array.`);
        }
        return parsed;
      } catch (error) {
        storageFailure(error, "هەڵەیەک لە خوێندنەوەی داتاکان ڕوویدا؛ نموونە داتاکان پیشان دەدرێن.");
        return clone(fallback);
      }
    }

    function saveCollection(key, nextValue) {
      try {
        localStorage.setItem(key, JSON.stringify(nextValue));
        moduleState[key.slice("xurma_".length)] = nextValue;
        return true;
      } catch (error) {
        storageFailure(error, "داتاکە پاشەکەوت نەکرا. شوێنی بەردەست لە بیرگەکە بپشکنە.");
        return false;
      }
    }

    function persistValuesAtomically(values, message) {
      const previous = new Map();
      const written = [];
      try {
        Object.keys(values).forEach((key) => previous.set(key, localStorage.getItem(key)));
        Object.entries(values).forEach(([key, value]) => {
          localStorage.setItem(key, value);
          written.push(key);
        });
        return true;
      } catch (error) {
        written.reverse().forEach((key) => {
          try {
            const oldValue = previous.get(key);
            if (oldValue === null) {
              localStorage.removeItem(key);
            } else {
              localStorage.setItem(key, oldValue);
            }
          } catch (rollbackError) {
            console.error(`XURMA SALE localStorage rollback error for ${key}:`, rollbackError);
          }
        });
        storageFailure(error, message);
        return false;
      }
    }

    moduleState.products = loadCollection("xurma_products", defaults.xurma_products);
    const storedCategories = loadCollection("xurma_categories", defaults.xurma_categories);
    moduleState.categories = storedCategories.map((entry) => {
      if (typeof entry === "string" && entry.trim()) {
        return { id: makeId("category"), name: entry.trim(), subcategories: [] };
      }
      if (!entry || typeof entry !== "object" || typeof entry.name !== "string" || !entry.name.trim()) {
        return null;
      }
      const subcategories = Array.isArray(entry.subcategories)
        ? entry.subcategories.map((subcategory) => typeof subcategory === "string" ? subcategory.trim() : "").filter(Boolean)
        : [];
      return {
        id: typeof entry.id === "string" && entry.id ? entry.id : makeId("category"),
        name: entry.name.trim(),
        subcategories
      };
    }).filter(Boolean);
    if (JSON.stringify(storedCategories) !== JSON.stringify(moduleState.categories)) {
      saveCollection("xurma_categories", moduleState.categories);
    }
    moduleState.customers = loadCollection("xurma_customers", defaults.xurma_customers);
    moduleState.installments = loadCollection("xurma_installments", defaults.xurma_installments);
    moduleState.invoices = loadCollection("xurma_invoices", defaults.xurma_invoices);
    moduleState.purchases = loadCollection("xurma_purchases", defaults.xurma_purchases);
    moduleState.suppliers = loadCollection("xurma_suppliers", defaults.xurma_suppliers);
    moduleState.safeTransactions = loadCollection("xurma_safe_transactions", defaults.xurma_safe_transactions);
    try {
      const storedBalance = localStorage.getItem("xurma_safe_balance");
      if (storedBalance === null) {
        localStorage.setItem("xurma_safe_balance", "0");
      } else {
        const balance = numberFrom(storedBalance);
        if (!Number.isFinite(balance) || balance < 0) {
          throw new TypeError("xurma_safe_balance must be a non-negative number.");
        }
        moduleState.safeBalance = balance;
      }
    } catch (error) {
      storageFailure(error, "بڕی پارەی قاسە نەتوانرا بخوێندرێتەوە.");
    }
    try {
      const storedPro = localStorage.getItem("xurma_is_pro");
      moduleState.isPro = storedPro === null ? true : storedPro === "true";
      if (storedPro === null) {
        localStorage.setItem("xurma_is_pro", "true");
      }
    } catch (error) {
      storageFailure(error, "دۆخی XURMA PRO نەخوێندرایەوە.");
    }

    const byId = (id) => document.getElementById(id);
    const productForm = byId("product-form");
    const customerSearch = byId("customer-search");
    const installmentSearch = byId("installment-search");

    function normalizeDigits(value) {
      const arabic = "٠١٢٣٤٥٦٧٨٩";
      const persian = "۰۱۲۳۴۵۶۷۸۹";
      return String(value).replace(/[٠-٩۰-۹]/g, (digit) => {
        const index = arabic.indexOf(digit);
        return String(index < 0 ? persian.indexOf(digit) : index);
      });
    }

    function numberFrom(value) {
      const normalized = normalizeDigits(value).replace(/[٬, ]/g, "").replace("٫", ".");
      if (!normalized.trim()) {
        return NaN;
      }
      const number = Number(normalized);
      return Number.isFinite(number) ? number : NaN;
    }

    function formatMoney(value) {
      return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.round(Number(value) || 0));
    }

    function formatDate(value) {
      if (!value) {
        return "—";
      }
      const date = new Date(`${value.slice(0, 10)}T12:00:00`);
      if (Number.isNaN(date.getTime())) {
        return "—";
      }
      const month = new Intl.DateTimeFormat("en-US", { month: "short" }).format(date);
      return `${month}, ${date.getDate()}, ${date.getFullYear()}`;
    }

    function makeId(prefix) {
      const token = window.crypto && typeof window.crypto.randomUUID === "function"
        ? window.crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      return `${prefix}-${token}`;
    }

    function node(tagName, className, text) {
      const element = document.createElement(tagName);
      if (className) {
        element.className = className;
      }
      if (text !== undefined) {
        element.textContent = text;
      }
      return element;
    }

    function emptyState(message = "هیچ داتایەک نەدۆزرایەوە") {
      const state = node("div", "empty-state");
      state.innerHTML = '<svg viewBox="0 0 120 90" fill="none" aria-hidden="true"><rect x="20" y="13" width="80" height="62" rx="14" fill="currentColor" opacity=".10"/><path d="M37 34h46M37 45h34M37 56h24" stroke="currentColor" stroke-width="4" stroke-linecap="round" opacity=".62"/><circle cx="87" cy="63" r="13" fill="var(--bg-surface)" stroke="currentColor" stroke-width="3"/><path d="m96 72 9 9" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>';
      state.append(node("strong", "", message));
      return state;
    }

    function openModuleScreen(name) {
      if (name === "add-product") {
        renderCategories();
        showScreen("addProduct");
      } else if (name === "customers") {
        renderCustomers();
        showScreen("customers");
      } else if (name === "installments") {
        renderInstallments();
        showScreen("installments");
      } else if (name === "categories") {
        renderCategoryList();
        showScreen("categories");
      } else if (name === "purchases") {
        renderPurchases();
        showScreen("purchases");
      } else if (name === "safe") {
        renderSafe();
        showScreen("safe");
      }
    }

    document.querySelectorAll("[data-open-screen]").forEach((button) => {
      button.addEventListener("click", () => openModuleScreen(button.dataset.openScreen));
    });
    document.querySelectorAll("[data-go-dashboard]").forEach((button) => {
      button.addEventListener("click", () => showScreen("dashboard"));
    });

    function openModal(modalId) {
      const modal = byId(modalId);
      if (!modal) {
        return;
      }
      moduleState.modalReturnFocus = document.activeElement;
      modal.hidden = false;
      const firstFocusable = modal.querySelector("input:not([type='file']), select, textarea, button:not([data-close-modal]), label.file-picker-button");
      if (firstFocusable) {
        firstFocusable.focus();
      }
    }

    function closeModal(modal) {
      if (!modal || modal.hidden) {
        return;
      }
      modal.hidden = true;
      if (moduleState.modalReturnFocus instanceof HTMLElement && moduleState.modalReturnFocus.isConnected) {
        moduleState.modalReturnFocus.focus();
      }
    }

    document.querySelectorAll(".module-modal-backdrop").forEach((modal) => {
      modal.addEventListener("click", (event) => {
        if (event.target === modal) {
          closeModal(modal);
        }
      });
    });
    document.querySelectorAll("[data-close-modal]").forEach((button) => {
      button.addEventListener("click", () => closeModal(button.closest(".module-modal-backdrop")));
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        const openModalElement = document.querySelector(".module-modal-backdrop:not([hidden])");
        if (openModalElement) {
          closeModal(openModalElement);
        }
      }
    });

    function renderCategories(selectedValue) {
      const select = byId("product-category");
      select.replaceChildren();
      moduleState.categories.forEach((category) => {
        const option = node("option", "", category.name);
        option.value = category.name;
        select.append(option);
      });
      if (selectedValue && moduleState.categories.some((category) => category.name === selectedValue)) {
        select.value = selectedValue;
      }
    }

    function addCategory(name) {
      const cleanName = name.trim();
      if (!cleanName) {
        return false;
      }
      if (moduleState.categories.some((category) => category.name.toLocaleLowerCase() === cleanName.toLocaleLowerCase())) {
        showToast("ئەم هاوپۆلە پێشتر زیادکراوە.");
        return false;
      }
      const next = [...moduleState.categories, { id: makeId("category"), name: cleanName, subcategories: [] }];
      if (!saveCollection("xurma_categories", next)) {
        return false;
      }
      renderCategories(cleanName);
      renderCategoryList();
      return true;
    }

    function renderCategoryList() {
      const list = byId("category-list");
      list.replaceChildren();
      if (moduleState.categories.length === 0) {
        list.append(emptyState("هیچ هاوپۆلێک نەدۆزرایەوە"));
        return;
      }
      moduleState.categories.forEach((category) => {
        const card = node("article", "category-card");
        const copy = node("div", "category-card-copy");
        copy.append(node("strong", "", category.name));
        copy.append(node("span", "", `(${category.subcategories.length} هاوپۆلی لاوەکی)`));
        const actions = node("div", "category-card-actions");
        const subcategories = node("button", "category-icon-button");
        subcategories.type = "button";
        subcategories.dataset.categorySubcategories = category.id;
        subcategories.setAttribute("aria-label", `هاوپۆلە لاوەکییەکانی ${category.name}`);
        subcategories.innerHTML = '<i class="ph-duotone ph-shapes" aria-hidden="true"></i>';
        const edit = node("button", "category-icon-button");
        edit.type = "button";
        edit.dataset.categoryEdit = category.id;
        edit.setAttribute("aria-label", `دەستکاریکردنی ${category.name}`);
        edit.innerHTML = '<i class="ph-duotone ph-pencil-simple" aria-hidden="true"></i>';
        actions.append(subcategories, edit);
        card.append(copy, actions);
        list.append(card);
      });
    }

    function currentManagedCategory() {
      return moduleState.categories.find((category) => category.id === moduleState.categoryEditId) || null;
    }

    function renderSubcategories() {
      const category = moduleState.categories.find((item) => item.id === moduleState.subcategoryCategoryId);
      const list = byId("subcategory-list");
      list.replaceChildren();
      byId("subcategory-title").textContent = category ? `هاوپۆلە لاوەکییەکانی ${category.name}` : "هاوپۆلە لاوەکییەکان";
      if (!category || category.subcategories.length === 0) {
        list.append(emptyState("هیچ هاوپۆلی لاوەکییەک نییە"));
        return;
      }
      category.subcategories.forEach((subcategory, index) => {
        const row = node("div", "subcategory-row");
        row.append(node("span", "", subcategory));
        const remove = node("button", "subcategory-remove");
        remove.type = "button";
        remove.dataset.subcategoryIndex = String(index);
        remove.setAttribute("aria-label", `سڕینەوەی ${subcategory}`);
        remove.innerHTML = '<i class="ph-bold ph-trash" aria-hidden="true"></i>';
        row.append(remove);
        list.append(row);
      });
    }

    byId("category-list").addEventListener("click", (event) => {
      const subcategoryButton = event.target.closest("[data-category-subcategories]");
      if (subcategoryButton) {
        moduleState.subcategoryCategoryId = subcategoryButton.dataset.categorySubcategories;
        byId("subcategory-form").reset();
        renderSubcategories();
        openModal("sheet-subcategories");
        return;
      }
      const editButton = event.target.closest("[data-category-edit]");
      if (editButton) {
        moduleState.categoryEditId = editButton.dataset.categoryEdit;
        const category = currentManagedCategory();
        if (!category) {
          showToast("هاوپۆلەکە نەدۆزرایەوە.");
          return;
        }
        byId("category-edit-name").value = category.name;
        openModal("sheet-category-edit");
      }
    });

    byId("category-fab").addEventListener("click", () => {
      byId("category-manager-form").reset();
      openModal("sheet-add-category");
    });
    byId("category-manager-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const name = byId("category-manager-name").value;
      if (addCategory(name)) {
        closeModal(byId("sheet-add-category"));
        showToast("هاوپۆلەکە زیاد کرا.");
      }
    });
    byId("category-edit-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const category = currentManagedCategory();
      const name = byId("category-edit-name").value.trim();
      if (!category || !name) {
        showToast("ناوی هاوپۆل بە دروستی بنووسە.");
        return;
      }
      if (moduleState.categories.some((item) => item.id !== category.id && item.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
        showToast("ئەم هاوپۆلە پێشتر زیادکراوە.");
        return;
      }
      const nextCategories = moduleState.categories.map((item) => item.id === category.id ? { ...item, name } : item);
      const nextProducts = moduleState.products.map((product) => product.category === category.name ? { ...product, category: name } : product);
      const values = { xurma_categories: JSON.stringify(nextCategories) };
      if (JSON.stringify(nextProducts) !== JSON.stringify(moduleState.products)) {
        values.xurma_products = JSON.stringify(nextProducts);
      }
      if (persistValuesAtomically(values, "هاوپۆلەکە بە تەواوی پاشەکەوت نەکرا.")) {
        moduleState.categories = nextCategories;
        if (values.xurma_products) {
          moduleState.products = nextProducts;
        }
        renderCategoryList();
        renderCategories(name);
        closeModal(byId("sheet-category-edit"));
        showToast("زانیارییەکانی هاوپۆل نوێکرانەوە.");
      }
    });
    byId("category-delete").addEventListener("click", () => {
      const category = currentManagedCategory();
      if (!category) {
        showToast("هاوپۆلەکە نەدۆزرایەوە.");
        return;
      }
      if (moduleState.products.some((product) => product.category === category.name)) {
        showToast("سەرەتا هاوپۆلی ئەو کاڵایانە بگۆڕە، پاشان ئەم هاوپۆلە بسڕەوە.");
        return;
      }
      if (saveCollection("xurma_categories", moduleState.categories.filter((item) => item.id !== category.id))) {
        closeModal(byId("sheet-category-edit"));
        renderCategoryList();
        renderCategories();
        showToast("هاوپۆلەکە سڕایەوە.");
      }
    });
    byId("subcategory-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const category = moduleState.categories.find((item) => item.id === moduleState.subcategoryCategoryId);
      const name = byId("subcategory-name").value.trim();
      if (!category || !name) {
        showToast("ناوی هاوپۆلی لاوەکی پڕبکەرەوە.");
        return;
      }
      if (category.subcategories.some((item) => item.toLocaleLowerCase() === name.toLocaleLowerCase())) {
        showToast("ئەم هاوپۆلی لاوەکییە پێشتر هەیە.");
        return;
      }
      const nextCategories = moduleState.categories.map((item) => item.id === category.id ? { ...item, subcategories: [...item.subcategories, name] } : item);
      if (saveCollection("xurma_categories", nextCategories)) {
        byId("subcategory-form").reset();
        renderSubcategories();
        renderCategoryList();
        showToast("هاوپۆلی لاوەکی زیاد کرا.");
      }
    });
    byId("subcategory-list").addEventListener("click", (event) => {
      const remove = event.target.closest("[data-subcategory-index]");
      if (!remove) {
        return;
      }
      const category = moduleState.categories.find((item) => item.id === moduleState.subcategoryCategoryId);
      const index = Number(remove.dataset.subcategoryIndex);
      if (!category || !Number.isInteger(index) || index < 0 || index >= category.subcategories.length) {
        return;
      }
      const nextCategories = moduleState.categories.map((item) => item.id === category.id
        ? { ...item, subcategories: item.subcategories.filter((_, itemIndex) => itemIndex !== index) }
        : item);
      if (saveCollection("xurma_categories", nextCategories)) {
        renderSubcategories();
        renderCategoryList();
        showToast("هاوپۆلی لاوەکی سڕایەوە.");
      }
    });

    function updateProductProfit() {
      const cost = numberFrom(byId("product-cost").value);
      const selling = numberFrom(byId("product-selling").value);
      const profit = Number.isFinite(cost) && Number.isFinite(selling) ? selling - cost : 0;
      byId("product-profit").textContent = `قازانج: ${formatMoney(profit)} د.ع`;
    }

    byId("product-cost").addEventListener("input", updateProductProfit);
    byId("product-selling").addEventListener("input", updateProductProfit);
    renderCategories();

    document.querySelectorAll("[data-product-mode]").forEach((button) => {
      button.addEventListener("click", () => {
        const advanced = button.dataset.productMode === "advanced";
        document.querySelectorAll("[data-product-mode]").forEach((tab) => {
          const selected = tab === button;
          tab.classList.toggle("is-active", selected);
          tab.setAttribute("aria-selected", String(selected));
        });
        if (advanced && byId("product-advanced-fields").hidden) {
          byId("product-advanced-fields").hidden = false;
          byId("product-advanced-toggle").setAttribute("aria-expanded", "true");
        }
      });
    });

    byId("product-advanced-toggle").addEventListener("click", () => {
      const fields = byId("product-advanced-fields");
      const expanded = fields.hidden;
      fields.hidden = !expanded;
      byId("product-advanced-toggle").setAttribute("aria-expanded", String(expanded));
      if (expanded) {
        document.querySelector('[data-product-mode="advanced"]').click();
      } else {
        document.querySelector('[data-product-mode="basic"]').click();
      }
    });

    function updateProductImage(file) {
      if (!file) {
        return;
      }
      if (!file.type.startsWith("image/")) {
        showToast("تکایە فایلێکی وێنە هەڵبژێرە.");
        return;
      }
      if (file.size > 1_500_000) {
        showToast("قەبارەی وێنە نابێت لە ١.٥ مێگابایت زیاتر بێت.");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== "string") {
          showToast("خوێندنەوەی وێنەکە سەرکەوتوو نەبوو.");
          return;
        }
        moduleState.productImage = reader.result;
        byId("product-image").src = reader.result;
        byId("product-image").hidden = false;
        byId("product-image-preview").querySelector("i").hidden = true;
      };
      reader.onerror = () => showToast("خوێندنەوەی وێنەکە سەرکەوتوو نەبوو.");
      reader.readAsDataURL(file);
    }

    byId("product-camera").addEventListener("click", () => byId("product-image-camera-input").click());
    byId("product-gallery").addEventListener("click", () => byId("product-image-gallery-input").click());
    byId("product-image-preview").addEventListener("click", () => byId("product-image-gallery-input").click());
    [byId("product-image-camera-input"), byId("product-image-gallery-input")].forEach((input) => {
      input.addEventListener("change", () => updateProductImage(input.files[0]));
    });

    function makeBarcode() {
      const digits = Array.from({ length: 12 }, () => Math.floor(Math.random() * 10));
      const sum = digits.reduce((total, digit, index) => total + digit * (index % 2 === 0 ? 1 : 3), 0);
      digits.push((10 - (sum % 10)) % 10);
      return digits.join("");
    }

    byId("product-generate-barcode").addEventListener("click", () => {
      byId("product-barcode").value = makeBarcode();
      showToast("بارکۆدی ١٣ ژمارەیی دروست کرا.");
    });
    byId("product-scan").addEventListener("click", () => openModal("modal-product-scan"));
    byId("simulate-scan").addEventListener("click", () => {
      byId("product-barcode").value = makeBarcode();
      closeModal(byId("modal-product-scan"));
      showToast("بارکۆد سکان کرا.");
      byId("product-name").focus();
    });

    byId("add-category-open").addEventListener("click", () => {
      byId("category-form").reset();
      openModal("modal-add-category");
    });
    byId("category-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const category = byId("category-name").value.trim();
      if (!category) {
        byId("category-name").focus();
        return;
      }
      if (addCategory(category)) {
        closeModal(byId("modal-add-category"));
        showToast("هاوپۆلەکە زیاد کرا.");
      }
    });

    function resetProductForm() {
      productForm.reset();
      byId("product-low-stock").value = "5";
      moduleState.productImage = null;
      byId("product-image").removeAttribute("src");
      byId("product-image").hidden = true;
      byId("product-image-preview").querySelector("i").hidden = false;
      byId("product-advanced-fields").hidden = true;
      byId("product-advanced-toggle").setAttribute("aria-expanded", "false");
      document.querySelector('[data-product-mode="basic"]').click();
      renderCategories();
      updateProductProfit();
      byId("product-image-camera-input").value = "";
      byId("product-image-gallery-input").value = "";
    }

    productForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const formData = new FormData(productForm);
      const barcode = normalizeDigits(String(formData.get("barcode") || "").trim());
      const name = String(formData.get("name") || "").trim();
      const costPrice = numberFrom(formData.get("costPrice"));
      const sellingPrice = numberFrom(formData.get("sellingPrice"));
      const stock = numberFrom(formData.get("stock"));
      const lowStockValue = String(formData.get("lowStockAlert") || "").trim();
      if (!barcode || !name || !Number.isFinite(costPrice) || costPrice < 0 || !Number.isFinite(sellingPrice) || sellingPrice <= 0 || !Number.isInteger(stock) || stock < 0) {
        showToast("بارکۆد، ناو، نرخ و دانەی کاڵا بە دروستی پڕبکەرەوە.");
        return;
      }
      if (moduleState.products.some((product) => product.barcode === barcode)) {
        showToast("ئەم بارکۆدە پێشتر بۆ کاڵایەک تۆمار کراوە.");
        byId("product-barcode").focus();
        return;
      }
      const product = {
        id: makeId("product"),
        barcode,
        name,
        category: String(formData.get("category") || ""),
        costPrice,
        sellingPrice,
        stock,
        wholesalePrice: formData.get("wholesalePrice") ? numberFrom(formData.get("wholesalePrice")) : null,
        unit: String(formData.get("unit") || "دانە"),
        lowStockAlert: lowStockValue ? numberFrom(lowStockValue) : 5,
        expiryDate: String(formData.get("expiryDate") || ""),
        notes: String(formData.get("notes") || "").trim(),
        image: moduleState.productImage,
        createdAt: new Date().toISOString()
      };
      if (saveCollection("xurma_products", [...moduleState.products, product])) {
        resetProductForm();
        showToast("کاڵاکە بە سەرکەوتوویی زیاد کرا.");
      }
    });

    const csvTrigger = byId("csv-trigger");
    const proToggle = byId("drawer-pro-toggle");
    function updateProControl() {
      proToggle.setAttribute("aria-pressed", String(moduleState.isPro));
      proToggle.innerHTML = moduleState.isPro
        ? '<i class="ph-bold ph-check" aria-hidden="true"></i><span>PRO</span>'
        : '<i class="ph-bold ph-lock-key" aria-hidden="true"></i><span>FREE</span>';
    }

    function setProStatus(value) {
      const next = Boolean(value);
      try {
        localStorage.setItem("xurma_is_pro", String(next));
        moduleState.isPro = next;
        updateProControl();
        return true;
      } catch (error) {
        storageFailure(error, "دۆخی XURMA PRO پاشەکەوت نەکرا.");
        return false;
      }
    }

    updateProControl();
    proToggle.addEventListener("click", () => {
      if (setProStatus(!moduleState.isPro)) {
        showToast(moduleState.isPro ? "XURMA PRO چالاکە." : "دۆخی بەخۆڕایی چالاک کرا.");
      }
    });
    csvTrigger.addEventListener("click", () => {
      if (!moduleState.isPro) {
        openModal("modal-pro-gate");
        return;
      }
      moduleState.csvFile = null;
      byId("csv-file").value = "";
      byId("csv-file-name").textContent = "هیچ فایلێک هەڵنەبژێردراوە";
      byId("csv-import-feedback").textContent = "";
      openModal("modal-csv-import");
    });
    byId("pro-gate-activate").addEventListener("click", () => {
      if (setProStatus(true)) {
        closeModal(byId("modal-pro-gate"));
        showToast("XURMA PRO چالاک کرا.");
      }
    });

    function parseCSV(text) {
      const firstLine = text.split(/\r?\n/, 1)[0] || "";
      const delimiter = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ";" : ",";
      const rows = [];
      let row = [];
      let cell = "";
      let quoted = false;
      for (let index = 0; index < text.length; index += 1) {
        const character = text[index];
        if (character === '"') {
          if (quoted && text[index + 1] === '"') {
            cell += '"';
            index += 1;
          } else {
            quoted = !quoted;
          }
        } else if (character === delimiter && !quoted) {
          row.push(cell.trim());
          cell = "";
        } else if ((character === "\n" || character === "\r") && !quoted) {
          if (character === "\r" && text[index + 1] === "\n") {
            index += 1;
          }
          row.push(cell.trim());
          if (row.some((value) => value.length > 0)) {
            rows.push(row);
          }
          row = [];
          cell = "";
        } else {
          cell += character;
        }
      }
      if (quoted) {
        throw new SyntaxError("CSV contains an unclosed quoted field.");
      }
      row.push(cell.trim());
      if (row.some((value) => value.length > 0)) {
        rows.push(row);
      }
      return rows;
    }

    byId("csv-file").addEventListener("change", () => {
      moduleState.csvFile = byId("csv-file").files[0] || null;
      byId("csv-file-name").textContent = moduleState.csvFile ? moduleState.csvFile.name : "هیچ فایلێک هەڵنەبژێردراوە";
      byId("csv-import-feedback").textContent = "";
    });
    byId("csv-import-submit").addEventListener("click", async () => {
      if (!moduleState.csvFile) {
        byId("csv-import-feedback").textContent = "تکایە سەرەتا فایلێک هەڵبژێرە.";
        return;
      }
      try {
        const rows = parseCSV(await moduleState.csvFile.text());
        const additions = [];
        const categories = [...moduleState.categories];
        let rejected = 0;
        rows.forEach((row, index) => {
          const firstValue = (row[0] || "").replace(/^\uFEFF/, "").toLocaleLowerCase();
          if (index === 0 && (firstValue.includes("barcode") || firstValue.includes("بارکۆد"))) {
            return;
          }
          const [rawBarcode, rawName, rawCategory, rawCost, rawSelling, rawStock] = row;
          const barcode = normalizeDigits(rawBarcode || "").trim();
          const name = (rawName || "").trim();
          const category = (rawCategory || "").trim() || "گشتی";
          const costPrice = numberFrom(rawCost);
          const sellingPrice = numberFrom(rawSelling);
          const stock = numberFrom(rawStock);
          const duplicate = moduleState.products.some((item) => item.barcode === barcode) || additions.some((item) => item.barcode === barcode);
          if (!barcode || !name || !Number.isFinite(costPrice) || costPrice < 0 || !Number.isFinite(sellingPrice) || sellingPrice <= 0 || !Number.isInteger(stock) || stock < 0 || duplicate) {
            rejected += 1;
            return;
          }
          additions.push({
            id: makeId("product"),
            barcode,
            name,
            category,
            costPrice,
            sellingPrice,
            stock,
            wholesalePrice: null,
            unit: "دانە",
            lowStockAlert: 5,
            expiryDate: "",
            notes: "",
            image: null,
            createdAt: new Date().toISOString()
          });
          if (!categories.some((item) => item.name.toLocaleLowerCase() === category.toLocaleLowerCase())) {
            categories.push({ id: makeId("category"), name: category, subcategories: [] });
          }
        });
        if (additions.length === 0) {
          byId("csv-import-feedback").textContent = `هیچ کاڵایەکی دروست نەدۆزرایەوە${rejected ? `؛ ${rejected} ڕیز ڕەتکرایەوە` : ""}.`;
          return;
        }
        const nextProducts = [...moduleState.products, ...additions];
        const values = { xurma_products: JSON.stringify(nextProducts) };
        if (categories.length !== moduleState.categories.length) {
          values.xurma_categories = JSON.stringify(categories);
        }
        if (!persistValuesAtomically(values, "کاڵاکان و هاوپۆلەکانیان بە تەواوی پاشەکەوت نەکران.")) {
          return;
        }
        moduleState.products = nextProducts;
        if (values.xurma_categories) {
          moduleState.categories = categories;
          renderCategories();
          renderCategoryList();
        }
        closeModal(byId("modal-csv-import"));
        moduleState.csvFile = null;
        showToast(`${additions.length} کاڵا زیاد کرا${rejected ? `؛ ${rejected} ڕیز ڕەتکرایەوە` : ""}.`);
      } catch (error) {
        console.error("XURMA SALE CSV import error:", error);
        byId("csv-import-feedback").textContent = "فایلی CSV نەتوانرا بخوێندرێتەوە. ڕیزبەندی و نیشانەکانی فایلەکە بپشکنە.";
      }
    });

    function currentCustomer() {
      return moduleState.customers.find((customer) => customer.id === moduleState.selectedCustomerId) || null;
    }

    function customerInvoices(customerId) {
      return moduleState.invoices.filter((invoice) => invoice.customerId === customerId);
    }

    function customerInstallments(customerId) {
      return moduleState.installments.filter((installment) => installment.customerId === customerId);
    }

    function installmentRemaining(installment) {
      return Math.max(0, Number(installment.totalAmount) - Number(installment.paidAmount));
    }

    function customerDebt(customer) {
      const invoiceDebt = customerInvoices(customer.id).reduce((total, invoice) => total + Math.max(0, Number(invoice.total) - Number(invoice.paid)), 0);
      const installmentDebt = customerInstallments(customer.id).reduce((total, installment) => total + installmentRemaining(installment), 0);
      return Math.max(0, Number(customer.openingDebt || 0) + Number(customer.balanceAdjustment || 0) + invoiceDebt + installmentDebt);
    }

    function customerName(customerId) {
      const customer = moduleState.customers.find((item) => item.id === customerId);
      return customer ? customer.name : "کڕیاری سڕاوە";
    }

    function renderCustomers() {
      const list = byId("customer-list");
      list.replaceChildren();
      const query = customerSearch.value.trim().toLocaleLowerCase();
      const customers = moduleState.customers.filter((customer) => `${customer.name} ${customer.phone} ${customer.address}`.toLocaleLowerCase().includes(query));
      const collator = new Intl.Collator("ckb");
      if (moduleState.customerSortAscending) {
        customers.sort((left, right) => collator.compare(left.name, right.name));
      }
      if (customers.length === 0) {
        list.append(emptyState());
        return;
      }
      customers.forEach((customer) => {
        const card = node("article", "customer-card");
        const open = node("button", "customer-card-open");
        open.type = "button";
        open.setAttribute("aria-label", `بینینی وردەکاری ${customer.name}`);
        open.append(node("strong", "", customer.name));
        open.append(node("span", "", `${customer.address || "ناونیشان تۆمار نەکراوە"} | ${customer.phone}`));
        open.addEventListener("click", () => {
          moduleState.selectedCustomerId = customer.id;
          moduleState.customerTab = "info";
          moduleState.reportPeriod = "all";
          renderCustomerDetails();
          showScreen("customerDetails");
        });
        const phone = node("a", "customer-phone-button");
        phone.href = `tel:${customer.phone.replace(/[^\d+]/g, "")}`;
        phone.setAttribute("aria-label", `پەیوەندی بە ${customer.name}`);
        phone.innerHTML = '<i class="ph-duotone ph-phone" aria-hidden="true"></i>';
        card.append(open, phone);
        list.append(card);
      });
    }

    customerSearch.addEventListener("input", renderCustomers);
    byId("customer-sort").addEventListener("click", (event) => {
      moduleState.customerSortAscending = !moduleState.customerSortAscending;
      event.currentTarget.setAttribute("aria-pressed", String(moduleState.customerSortAscending));
      event.currentTarget.setAttribute("aria-label", moduleState.customerSortAscending ? "گەڕانەوە بۆ ڕیزبەندی بنەڕەت" : "ڕیزکردن بە پیتی A-Z");
      renderCustomers();
    });
    byId("customer-print").addEventListener("click", () => window.print());
    byId("customer-details-print").addEventListener("click", () => window.print());
    byId("add-customer-open").addEventListener("click", () => {
      byId("customer-form").reset();
      byId("customer-opening-debt").value = "0";
      openModal("modal-add-customer");
    });

    byId("customer-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const name = byId("customer-name").value.trim();
      const phone = byId("customer-phone").value.trim();
      const openingDebt = numberFrom(byId("customer-opening-debt").value);
      if (!name || !phone || !Number.isFinite(openingDebt) || openingDebt < 0) {
        showToast("ناو، ژمارەی مۆبایل و قەرزی سەرەتایی بە دروستی پڕبکەرەوە.");
        return;
      }
      const customer = {
        id: makeId("customer"),
        code: Math.max(0, ...moduleState.customers.map((item) => Number(item.code) || 0)) + 1,
        name,
        phone,
        address: byId("customer-address").value.trim(),
        email: byId("customer-email").value.trim(),
        openingDebt,
        balanceAdjustment: 0,
        debtHistory: [],
        notes: byId("customer-notes").value.trim(),
        createdAt: new Date().toISOString()
      };
      if (saveCollection("xurma_customers", [...moduleState.customers, customer])) {
        closeModal(byId("modal-add-customer"));
        renderCustomers();
        showToast("کڕیارەکە زیاد کرا.");
      }
    });

    function appendField(form, id, labelText, value, type = "text", multiline = false) {
      const wrapper = node("div", "form-field");
      const label = node("label", "", labelText);
      label.htmlFor = id;
      const control = node(multiline ? "textarea" : "input");
      control.id = id;
      control.name = id;
      if (multiline) {
        control.rows = 3;
      } else {
        control.type = type;
      }
      control.value = value || "";
      wrapper.append(label, control);
      form.append(wrapper);
      return control;
    }

    function appendStat(container, label, value, type, buttonAction) {
      const stat = node(buttonAction ? "button" : "div", `customer-stat${buttonAction ? " customer-stat-button" : ""}`);
      if (buttonAction) {
        stat.type = "button";
        stat.addEventListener("click", buttonAction);
      }
      stat.dataset.stat = type;
      stat.append(node("span", "", label), node("strong", "", value));
      container.append(stat);
    }

    function renderCustomerDetails() {
      const customer = currentCustomer();
      if (!customer) {
        showToast("کڕیارەکە نەدۆزرایەوە.");
        showScreen("customers");
        return;
      }
      byId("customer-hero-name").textContent = customer.name;
      byId("customer-hero-date").textContent = `بەروار: ${formatDate(customer.createdAt)}`;
      byId("customer-code").textContent = `کۆدی کڕیار #${customer.code || 0}`;
      byId("customer-call").onclick = () => {
        window.location.href = `tel:${customer.phone.replace(/[^\d+]/g, "")}`;
      };
      document.querySelectorAll("[data-customer-tab]").forEach((tab) => {
        const active = tab.dataset.customerTab === moduleState.customerTab;
        tab.classList.toggle("is-active", active);
        tab.setAttribute("aria-selected", String(active));
      });
      document.querySelectorAll("[data-customer-panel]").forEach((panel) => {
        panel.hidden = panel.dataset.customerPanel !== moduleState.customerTab;
      });
      renderCustomerInfo(customer);
      renderCustomerReport(customer);
      renderCustomerInstallments(customer);
    }

    function renderCustomerInfo(customer) {
      const panel = byId("customer-panel-info");
      panel.replaceChildren();
      const form = node("form", "customer-edit-form");
      form.id = "customer-edit-form";
      appendField(form, "edit-customer-name", "ناو", customer.name);
      appendField(form, "edit-customer-phone", "ژ.مۆبایل", customer.phone, "tel");
      appendField(form, "edit-customer-address", "ناونیشان", customer.address);
      appendField(form, "edit-customer-email", "ئیمەیڵ", customer.email, "email");
      appendField(form, "edit-customer-notes", "تێبینی", customer.notes, "text", true);
      const actions = node("div", "customer-edit-actions");
      const remove = node("button", "module-danger-button", "سڕینەوە");
      remove.type = "button";
      remove.addEventListener("click", () => {
        if (!window.confirm(`دڵنیایت لە سڕینەوەی ${customer.name}؟`)) {
          return;
        }
        const nextCustomers = moduleState.customers.filter((item) => item.id !== customer.id);
        if (saveCollection("xurma_customers", nextCustomers)) {
          moduleState.selectedCustomerId = null;
          renderCustomers();
          showScreen("customers");
          showToast("کڕیارەکە سڕایەوە.");
        }
      });
      const update = node("button", "module-primary-button", "نوێکردنەوە");
      update.type = "submit";
      actions.append(remove, update);
      form.append(actions);
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const nextCustomer = {
          ...customer,
          name: byId("edit-customer-name").value.trim(),
          phone: byId("edit-customer-phone").value.trim(),
          address: byId("edit-customer-address").value.trim(),
          email: byId("edit-customer-email").value.trim(),
          notes: byId("edit-customer-notes").value.trim()
        };
        if (!nextCustomer.name || !nextCustomer.phone) {
          showToast("ناو و ژمارەی مۆبایل پێویستن.");
          return;
        }
        const next = moduleState.customers.map((item) => item.id === customer.id ? nextCustomer : item);
        if (saveCollection("xurma_customers", next)) {
          renderCustomerDetails();
          showToast("زانیارییەکانی کڕیار نوێکرانەوە.");
        }
      });
      panel.append(form);
    }

    function customerInvoicePeriod(invoices) {
      if (moduleState.reportPeriod === "all") {
        return invoices;
      }
      const start = addDaysISO(todayISO(), -30);
      return invoices.filter((invoice) => invoice.date >= start && invoice.date <= todayISO());
    }

    function renderCustomerReport(customer) {
      const panel = byId("customer-panel-reports");
      panel.replaceChildren();
      const invoices = customerInvoicePeriod(customerInvoices(customer.id));
      const soldQuantity = invoices.reduce((sum, invoice) => sum + invoice.items.reduce((itemSum, item) => itemSum + Number(item.quantity || 0), 0), 0);
      const sales = invoices.reduce((sum, invoice) => sum + Number(invoice.total || 0), 0);
      const profit = invoices.reduce((sum, invoice) => sum + Number(invoice.profit || 0), 0);
      const filterRow = node("div", "report-filter-row");
      filterRow.append(node("span", "eyebrow", "پوختەی مامەڵەکان"));
      const filter = node("button", "report-filter-pill", moduleState.reportPeriod === "all" ? "هەموو کات" : "٣٠ ڕۆژی ڕابردوو");
      filter.type = "button";
      filter.addEventListener("click", () => {
        moduleState.reportPeriod = moduleState.reportPeriod === "all" ? "30days" : "all";
        renderCustomerDetails();
      });
      filterRow.append(filter);
      const stats = node("div", "customer-stat-grid");
      appendStat(stats, "ژمارەی کاڵای فرۆشراو", formatMoney(soldQuantity), "sold");
      appendStat(stats, "نرخی فرۆشراوەکان", `${formatMoney(sales)} د.ع`, "revenue");
      appendStat(stats, "قازانج", `${formatMoney(profit)} د.ع`, "profit");
      appendStat(stats, "قەرزی ئێستا", `${formatMoney(customerDebt(customer))} د.ع`, "debt", () => {
        byId("customer-debt-form").reset();
        byId("debt-amount").value = "";
        byId("debt-note").value = "";
        byId("debt-modal-title").textContent = `قەرزی ${customer.name}`;
        openModal("modal-customer-debt");
      });
      panel.append(filterRow, stats);
      const heading = node("div", "section-heading-row");
      heading.append(node("h2", "", "پسوولەکان"));
      const print = node("button", "text-action", "چاپکردنی کەشف حساب");
      print.type = "button";
      print.addEventListener("click", () => window.print());
      heading.append(print);
      panel.append(heading);
      if (invoices.length === 0) {
        panel.append(emptyState());
        return;
      }
      invoices.slice().sort((left, right) => right.date.localeCompare(left.date)).forEach((invoice) => {
        const card = node("article", "invoice-card");
        const top = node("div", "invoice-card-top");
        top.append(node("strong", "", invoice.number), node("span", "installment-status", formatDate(invoice.date)));
        const description = invoice.items.map((item) => `${item.name} × ${formatMoney(item.quantity)}`).join("، ");
        card.append(top, node("p", "", description), node("p", "", `کۆی گشتی: ${formatMoney(invoice.total)} د.ع · پارەدراو: ${formatMoney(invoice.paid)} د.ع`));
        panel.append(card);
      });
    }

    function makeInstallmentSummaryCard(label, value, className) {
      const card = node("div", `installment-summary-card ${className || ""}`.trim());
      card.append(node("span", "", label), node("strong", "", value));
      return card;
    }

    function renderCustomerInstallments(customer) {
      const panel = byId("customer-panel-installments");
      panel.replaceChildren();
      const contracts = customerInstallments(customer.id);
      const summary = node("div", "installment-summary");
      const received = contracts.reduce((sum, item) => sum + Number(item.paidAmount), 0);
      const remaining = contracts.reduce((sum, item) => sum + installmentRemaining(item), 0);
      summary.append(
        makeInstallmentSummaryCard("ژمارەی قیستەکان", formatMoney(contracts.length)),
        makeInstallmentSummaryCard("بڕی پارەی وەرگیراو", `${formatMoney(received)} د.ع`, "received"),
        makeInstallmentSummaryCard("بڕی پارەی ماوە", `${formatMoney(remaining)} د.ع`, "remaining")
      );
      panel.append(summary);
      if (contracts.length === 0) {
        panel.append(emptyState());
        return;
      }
      contracts.slice().sort((left, right) => right.createdAt.localeCompare(left.createdAt)).forEach((contract) => {
        panel.append(makeInstallmentCard(contract, false));
      });
    }

    document.querySelectorAll("[data-customer-tab]").forEach((button) => {
      button.addEventListener("click", () => {
        moduleState.customerTab = button.dataset.customerTab;
        renderCustomerDetails();
      });
    });
    byId("customer-details-back").addEventListener("click", () => {
      renderCustomers();
      showScreen("customers");
    });

    byId("customer-debt-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const customer = currentCustomer();
      const amount = numberFrom(byId("debt-amount").value);
      const action = byId("debt-action").value;
      if (!customer || !Number.isFinite(amount) || amount <= 0) {
        showToast("بڕی پارە بە دروستی بنووسە.");
        return;
      }
      if (action === "receive" && amount > customerDebt(customer)) {
        showToast("بڕی وەرگیراو نابێت لە قەرزی ئێستای کڕیار زیاتر بێت.");
        return;
      }
      const adjustment = Number(customer.balanceAdjustment || 0) + (action === "add" ? amount : -amount);
      const nextCustomer = {
        ...customer,
        balanceAdjustment: adjustment,
        debtHistory: [...(customer.debtHistory || []), {
          id: makeId("debt"),
          action,
          amount,
          note: byId("debt-note").value.trim(),
          date: new Date().toISOString()
        }]
      };
      if (saveCollection("xurma_customers", moduleState.customers.map((item) => item.id === customer.id ? nextCustomer : item))) {
        closeModal(byId("modal-customer-debt"));
        renderCustomerDetails();
        showToast(action === "add" ? "قەرز زیاد کرا." : "وەرگرتنی پارە تۆمار کرا.");
      }
    });

    function installmentStatus(installment) {
      return installmentRemaining(installment) <= 0 ? "completed" : "active";
    }

    function addMonthsISO(value, count) {
      const source = new Date(`${value || todayISO()}T12:00:00`);
      const day = source.getDate();
      source.setDate(1);
      source.setMonth(source.getMonth() + count);
      const lastDay = new Date(source.getFullYear(), source.getMonth() + 1, 0).getDate();
      source.setDate(Math.min(day, lastDay));
      return source.toISOString().slice(0, 10);
    }

    function duePeriodCount(installment) {
      if (installmentStatus(installment) === "completed" || installment.nextDueDate > todayISO()) {
        return 0;
      }
      let dueDate = installment.nextDueDate;
      let count = 0;
      while (dueDate <= todayISO() && count < 120) {
        count += 1;
        dueDate = addMonthsISO(dueDate, 1);
      }
      return count;
    }

    function dueAmount(installment) {
      return Math.min(installmentRemaining(installment), Number(installment.monthlyAmount) * duePeriodCount(installment));
    }

    function makeInstallmentCard(installment, showCustomer = true) {
      const card = node("article", "installment-card");
      const top = node("div", "installment-card-top");
      top.append(
        node("strong", "", installment.itemTitle),
        node("span", `installment-status${installmentStatus(installment) === "completed" ? " is-complete" : ""}`, installmentStatus(installment) === "completed" ? "تەواو" : "چالاک")
      );
      const customer = node("p", "", `کڕیار: ${customerName(installment.customerId)}`);
      customer.hidden = !showCustomer;
      const monthly = node("p", "", `قیستی مانگانە: ${formatMoney(installment.monthlyAmount)} د.ع`);
      const progressWrap = node("div", "installment-progress");
      const progress = node("span");
      const percent = installment.totalAmount > 0 ? Math.min(100, Math.round((installment.paidAmount / installment.totalAmount) * 100)) : 0;
      progress.style.width = `${percent}%`;
      progressWrap.append(progress);
      const progressText = node("p", "", `پارەدراو ${formatMoney(installment.paidAmount)} لە ${formatMoney(installment.totalAmount)} د.ع`);
      const bottom = node("div", "installment-card-bottom");
      bottom.append(node("p", "", `بەرواری قیستی داهاتوو: ${formatDate(installment.nextDueDate)}`));
      const collect = node("button", "installment-collect", "وەرگرتنی قیست");
      collect.type = "button";
      collect.dataset.payInstallment = installment.id;
      collect.disabled = installmentStatus(installment) === "completed";
      bottom.append(collect);
      card.append(top, customer, monthly, progressWrap, progressText, bottom);
      return card;
    }

    function renderInstallmentSummary() {
      const activeContracts = moduleState.installments;
      const received = activeContracts.reduce((sum, item) => sum + Number(item.paidAmount || 0), 0);
      const remaining = activeContracts.reduce((sum, item) => sum + installmentRemaining(item), 0);
      const summary = byId("installment-summary");
      summary.replaceChildren(
        makeInstallmentSummaryCard("ژمارەی قیستەکان", formatMoney(activeContracts.length)),
        makeInstallmentSummaryCard("بڕی پارەی وەرگیراو", `${formatMoney(received)} د.ع`, "received"),
        makeInstallmentSummaryCard("بڕی پارەی ماوە", `${formatMoney(remaining)} د.ع`, "remaining")
      );
      const dueTotal = activeContracts.reduce((sum, item) => sum + dueAmount(item), 0);
      const dueCard = byId("due-total-card");
      dueCard.replaceChildren(node("span", "", "کۆی ئەو قیستانەی کاتی وەرگرتنیان هاتووە"), node("strong", "", `IQD ${formatMoney(dueTotal)}`));
    }

    function renderInstallments() {
      renderInstallmentSummary();
      document.querySelectorAll("[data-installment-tab]").forEach((tab) => {
        const active = tab.dataset.installmentTab === moduleState.installmentTab;
        tab.classList.toggle("is-active", active);
        tab.setAttribute("aria-selected", String(active));
      });
      const dueMode = moduleState.installmentTab === "due";
      byId("due-total-card").hidden = !dueMode;
      const query = installmentSearch.value.trim().toLocaleLowerCase();
      let contracts = moduleState.installments.filter((item) => {
        const searchText = `${item.itemTitle} ${customerName(item.customerId)}`.toLocaleLowerCase();
        return searchText.includes(query);
      });
      if (dueMode) {
        contracts = contracts.filter((item) => dueAmount(item) > 0);
      } else {
        contracts = contracts.filter((item) => {
          const status = installmentStatus(item);
          return status === "active" ? moduleState.installmentFilter.active : moduleState.installmentFilter.completed;
        });
      }
      contracts.sort((left, right) => {
        const comparison = String(left.createdAt).localeCompare(String(right.createdAt));
        return moduleState.installmentFilter.sort === "newest" ? -comparison : comparison;
      });
      const list = byId("installment-list");
      list.replaceChildren();
      if (contracts.length === 0) {
        list.append(emptyState());
        return;
      }
      contracts.forEach((contract) => list.append(makeInstallmentCard(contract)));
    }

    installmentSearch.addEventListener("input", renderInstallments);
    document.querySelectorAll("[data-installment-tab]").forEach((tab) => {
      tab.addEventListener("click", () => {
        moduleState.installmentTab = tab.dataset.installmentTab;
        renderInstallments();
      });
    });
    byId("installment-filter-open").addEventListener("click", () => {
      document.querySelector(`input[name="installment-sort"][value="${moduleState.installmentFilter.sort}"]`).checked = true;
      byId("filter-active").checked = moduleState.installmentFilter.active;
      byId("filter-completed").checked = moduleState.installmentFilter.completed;
      openModal("modal-installment-filter");
    });
    byId("installment-filter-reset").addEventListener("click", () => {
      document.querySelector('input[name="installment-sort"][value="newest"]').checked = true;
      byId("filter-active").checked = true;
      byId("filter-completed").checked = true;
    });
    byId("installment-filter-apply").addEventListener("click", () => {
      moduleState.installmentFilter = {
        sort: document.querySelector('input[name="installment-sort"]:checked').value,
        active: byId("filter-active").checked,
        completed: byId("filter-completed").checked
      };
      closeModal(byId("modal-installment-filter"));
      renderInstallments();
    });
    byId("installment-print").addEventListener("click", () => window.print());
    byId("add-installment-open").addEventListener("click", () => {
      const select = byId("installment-customer");
      select.replaceChildren();
      moduleState.customers.forEach((customer) => {
        const option = node("option", "", customer.name);
        option.value = customer.id;
        select.append(option);
      });
      byId("installment-form").reset();
      byId("installment-due-date").value = addDaysISO(todayISO(), 30);
      if (moduleState.customers.length === 0) {
        showToast("بۆ زیادکردنی قیست، سەرەتا کڕیارێک زیاد بکە.");
        return;
      }
      openModal("modal-add-installment");
    });
    byId("installment-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const customerId = byId("installment-customer").value;
      const totalAmount = numberFrom(byId("installment-total").value);
      const monthlyAmount = numberFrom(byId("installment-monthly").value);
      const itemTitle = byId("installment-item").value.trim();
      const nextDueDate = byId("installment-due-date").value;
      if (!moduleState.customers.some((item) => item.id === customerId) || !itemTitle || !Number.isFinite(totalAmount) || totalAmount <= 0 || !Number.isFinite(monthlyAmount) || monthlyAmount <= 0 || !nextDueDate) {
        showToast("زانیارییەکانی قیست بە دروستی پڕبکەرەوە.");
        return;
      }
      const installment = {
        id: makeId("installment"),
        customerId,
        itemTitle,
        totalAmount,
        paidAmount: 0,
        monthlyAmount: Math.min(monthlyAmount, totalAmount),
        nextDueDate,
        createdAt: new Date().toISOString(),
        payments: []
      };
      if (saveCollection("xurma_installments", [...moduleState.installments, installment])) {
        closeModal(byId("modal-add-installment"));
        renderInstallments();
        showToast("قیستەکە تۆمار کرا.");
      }
    });

    document.addEventListener("click", (event) => {
      const collectButton = event.target.closest("[data-pay-installment]");
      if (!collectButton) {
        return;
      }
      const installment = moduleState.installments.find((item) => item.id === collectButton.dataset.payInstallment);
      if (!installment || installmentStatus(installment) === "completed") {
        return;
      }
      const amount = Math.min(Number(installment.monthlyAmount), installmentRemaining(installment));
      const updated = {
        ...installment,
        paidAmount: Number(installment.paidAmount) + amount,
        nextDueDate: addMonthsISO(installment.nextDueDate, 1),
        payments: [...(installment.payments || []), { id: makeId("payment"), amount, date: new Date().toISOString() }]
      };
      const next = moduleState.installments.map((item) => item.id === installment.id ? updated : item);
      if (saveCollection("xurma_installments", next)) {
        renderInstallments();
        if (!screens.customerDetails.hidden) {
          renderCustomerDetails();
        }
        showToast(`${formatMoney(amount)} د.ع وەک قیست وەرگیرا.`);
      }
    });

    function supplierName(supplierId) {
      const supplier = moduleState.suppliers.find((item) => item.id === supplierId);
      return supplier ? supplier.name : "بێ دابینکەر";
    }

    const purchaseFilterLabels = { all: "هەموو کات", today: "ئەمڕۆ", month: "ئەم مانگە" };

    function updatePurchaseFilterLabel() {
      const label = purchaseFilterLabels[moduleState.purchaseDateFilter];
      byId("purchase-filter-caption").textContent = label;
      byId("purchase-date-filter").setAttribute("aria-label", `پاڵاوتن بە ${label}`);
      byId("purchase-date-filter").title = label;
    }

    function renderPurchaseTabs() {
      document.querySelectorAll("[data-purchase-tab]").forEach((tab) => {
        const active = tab.dataset.purchaseTab === moduleState.purchaseTab;
        tab.classList.toggle("is-active", active);
        tab.setAttribute("aria-selected", String(active));
      });
      const supplierMode = moduleState.purchaseTab === "suppliers";
      const fab = byId("purchase-fab");
      fab.setAttribute("aria-label", supplierMode ? "زیادکردنی دابینکەر" : "زیادکردنی کڕین");
      fab.innerHTML = supplierMode
        ? '<i class="ph-duotone ph-user-plus" aria-hidden="true"></i>'
        : '<i class="ph-bold ph-plus" aria-hidden="true"></i>';
      updatePurchaseFilterLabel();
    }

    function renderPurchases() {
      renderPurchaseTabs();
      const list = byId("purchase-list");
      list.replaceChildren();
      const query = byId("purchase-search").value.trim().toLocaleLowerCase();
      if (moduleState.purchaseTab === "suppliers") {
        const suppliers = moduleState.suppliers.filter((supplier) =>
          `${supplier.name} ${supplier.phone} ${supplier.address}`.toLocaleLowerCase().includes(query)
        );
        if (suppliers.length === 0) {
          list.append(emptyState("هیچ دابینکەرێک نەدۆزرایەوە"));
          return;
        }
        suppliers.forEach((supplier) => {
          const outstanding = moduleState.purchases
            .filter((purchase) => purchase.supplierId === supplier.id)
            .reduce((sum, purchase) => sum + Math.max(0, Number(purchase.total || 0) - Number(purchase.paidAmount || 0)), 0);
          const card = node("article", "supplier-card");
          const top = node("div", "purchase-card-top");
          top.append(node("strong", "", supplier.name), node("span", "supplier-balance", `${formatMoney(outstanding)} د.ع`));
          card.append(top);
          card.append(node("p", "", `${supplier.phone}${supplier.address ? ` · ${supplier.address}` : ""}`));
          card.append(node("p", "supplier-debt-line", `بڕی قەرز / حسابی ماوە: ${formatMoney(outstanding)} د.ع`));
          if (supplier.notes) {
            card.append(node("p", "purchase-note", supplier.notes));
          }
          list.append(card);
        });
        return;
      }

      const today = todayISO();
      const purchases = moduleState.purchases.filter((purchase) => {
        const searchText = `${purchase.number} ${purchase.itemName} ${supplierName(purchase.supplierId)}`.toLocaleLowerCase();
        if (!searchText.includes(query)) {
          return false;
        }
        if (moduleState.purchaseDateFilter === "today") {
          return purchase.date === today;
        }
        if (moduleState.purchaseDateFilter === "month") {
          return String(purchase.date).slice(0, 7) === today.slice(0, 7);
        }
        return true;
      }).sort((left, right) => String(right.createdAt || right.date).localeCompare(String(left.createdAt || left.date)));
      if (purchases.length === 0) {
        list.append(emptyState());
        return;
      }
      purchases.forEach((purchase) => {
        const card = node("article", "purchase-card");
        const top = node("div", "purchase-card-top");
        top.append(node("strong", "", purchase.number), node("span", "", formatDate(purchase.date)));
        card.append(top);
        card.append(node("p", "purchase-supplier-name", supplierName(purchase.supplierId)));
        card.append(node("h2", "purchase-item-title", purchase.itemName));
        const detail = node("div", "purchase-card-detail");
        detail.append(
          node("span", "", `کۆی گشتی: ${formatMoney(purchase.total)} د.ع`),
          node("span", "", `ژمارەی کاڵاکان: ${formatMoney(purchase.quantity)}`)
        );
        card.append(detail);
        if (purchase.notes) {
          card.append(node("p", "purchase-note", purchase.notes));
        }
        list.append(card);
      });
    }

    byId("purchase-search").addEventListener("input", renderPurchases);
    document.querySelectorAll("[data-purchase-tab]").forEach((tab) => {
      tab.addEventListener("click", () => {
        moduleState.purchaseTab = tab.dataset.purchaseTab;
        renderPurchases();
      });
    });
    byId("purchase-date-filter").addEventListener("click", () => {
      const filters = ["all", "today", "month"];
      const currentIndex = filters.indexOf(moduleState.purchaseDateFilter);
      moduleState.purchaseDateFilter = filters[(currentIndex + 1) % filters.length];
      renderPurchases();
    });
    byId("purchase-print").addEventListener("click", () => window.print());
    byId("purchase-fab").addEventListener("click", () => {
      if (moduleState.purchaseTab === "suppliers") {
        byId("supplier-form").reset();
        openModal("sheet-add-supplier");
        return;
      }
      const select = byId("purchase-supplier");
      select.replaceChildren(node("option", "", "بێ دابینکەر"));
      select.options[0].value = "";
      moduleState.suppliers.forEach((supplier) => {
        const option = node("option", "", supplier.name);
        option.value = supplier.id;
        select.append(option);
      });
      byId("purchase-form").reset();
      byId("purchase-date").value = todayISO();
      openModal("sheet-add-purchase");
    });
    byId("supplier-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const name = byId("supplier-name").value.trim();
      const phone = byId("supplier-phone").value.trim();
      if (!name || !phone) {
        showToast("ناوی دابینکەر و ژمارەی مۆبایل پێویستن.");
        return;
      }
      const normalizedPhone = phone.replace(/[^\d+]/g, "");
      if (moduleState.suppliers.some((supplier) => supplier.phone.replace(/[^\d+]/g, "") === normalizedPhone)) {
        showToast("ئەم ژمارەی مۆبایلە پێشتر بۆ دابینکەرێک تۆمار کراوە.");
        return;
      }
      const supplier = {
        id: makeId("supplier"),
        name,
        phone,
        address: byId("supplier-address").value.trim(),
        notes: byId("supplier-notes").value.trim(),
        createdAt: new Date().toISOString()
      };
      if (saveCollection("xurma_suppliers", [...moduleState.suppliers, supplier])) {
        closeModal(byId("sheet-add-supplier"));
        renderPurchases();
        showToast("دابینکەرەکە زیاد کرا.");
      }
    });
    byId("purchase-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const supplierId = byId("purchase-supplier").value;
      const itemName = byId("purchase-item").value.trim();
      const quantity = numberFrom(byId("purchase-quantity").value);
      const unitCost = numberFrom(byId("purchase-unit-cost").value);
      const date = byId("purchase-date").value;
      if ((supplierId && !moduleState.suppliers.some((supplier) => supplier.id === supplierId)) || !itemName || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(unitCost) || unitCost < 0 || !date) {
        showToast("زانیارییەکانی کڕین بە دروستی پڕبکەرەوە.");
        return;
      }
      const total = quantity * unitCost;
      if (!Number.isFinite(total)) {
        showToast("کۆی نرخی کڕین لە سنووری ژمێریاری زیاترە.");
        return;
      }
      const purchase = {
        id: makeId("purchase"),
        number: `PUR-${String(moduleState.purchases.length + 1).padStart(4, "0")}`,
        supplierId,
        itemName,
        quantity,
        unitCost,
        total,
        paidAmount: 0,
        date,
        notes: byId("purchase-notes").value.trim(),
        createdAt: new Date().toISOString()
      };
      const matchingProduct = moduleState.products.find((product) => product.name.toLocaleLowerCase() === itemName.toLocaleLowerCase());
      const nextProducts = matchingProduct
        ? moduleState.products.map((product) => product.id === matchingProduct.id ? { ...product, stock: Number(product.stock || 0) + quantity } : product)
        : moduleState.products;
      const values = { xurma_purchases: JSON.stringify([...moduleState.purchases, purchase]) };
      if (matchingProduct) {
        values.xurma_products = JSON.stringify(nextProducts);
      }
      if (persistValuesAtomically(values, "کڕینەکە پاشەکەوت نەکرا.")) {
        moduleState.purchases = [...moduleState.purchases, purchase];
        if (matchingProduct) {
          moduleState.products = nextProducts;
        }
        closeModal(byId("sheet-add-purchase"));
        renderPurchases();
        showToast(matchingProduct ? "کڕینەکە تۆمار کرا و کۆگای کاڵاکە نوێکرایەوە." : "کڕینەکە تۆمار کرا.");
      }
    });

    function renderSafe() {
      byId("safe-balance").textContent = `${formatMoney(moduleState.safeBalance)} د.ع`;
      const list = byId("safe-transaction-list");
      list.replaceChildren();
      const transactions = moduleState.safeTransactions.slice().sort((left, right) =>
        String(right.createdAt || right.date).localeCompare(String(left.createdAt || left.date))
      );
      if (transactions.length === 0) {
        list.append(emptyState("هیچ مامەڵەیەکی قاسە نییە"));
        return;
      }
      transactions.forEach((transaction) => {
        const deposit = transaction.type === "deposit";
        const card = node("article", `safe-transaction-card ${deposit ? "is-deposit" : "is-withdraw"}`);
        const icon = node("span", "safe-transaction-icon");
        icon.innerHTML = deposit
          ? '<i class="ph-bold ph-arrow-up-left" aria-hidden="true"></i>'
          : '<i class="ph-bold ph-arrow-down-right" aria-hidden="true"></i>';
        const content = node("div", "safe-transaction-content");
        content.append(
          node("strong", "", deposit ? "پارە دانان" : "پارە ڕاکێشان"),
          node("span", "", `${formatDate(transaction.date)}${transaction.note ? ` · ${transaction.note}` : ""}`)
        );
        const amount = node("strong", "safe-transaction-amount", `${deposit ? "+" : "−"} ${formatMoney(transaction.amount)} د.ع`);
        card.append(icon, content, amount);
        list.append(card);
      });
    }

    byId("safe-add-open").addEventListener("click", () => openModal("sheet-safe-choice"));
    document.querySelectorAll("[data-safe-mode]").forEach((button) => {
      button.addEventListener("click", () => {
        moduleState.safeMode = button.dataset.safeMode;
        byId("safe-transaction-form").reset();
        byId("safe-date").value = todayISO();
        const deposit = moduleState.safeMode === "deposit";
        byId("safe-form-title").textContent = deposit ? "پارە دانان" : "پارە ڕاکێشان";
        byId("safe-submit").textContent = deposit ? "پارە دانان" : "پارە ڕاکێشان";
        closeModal(byId("sheet-safe-choice"));
        openModal("sheet-safe-form");
      });
    });
    byId("safe-transaction-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const amount = numberFrom(byId("safe-amount").value);
      const date = byId("safe-date").value;
      if (!Number.isInteger(amount) || amount <= 0 || !date) {
        showToast("بڕ و بەرواری پارەدان بە دروستی پڕبکەرەوە.");
        return;
      }
      if (moduleState.safeMode === "withdraw" && amount > moduleState.safeBalance) {
        showToast("بڕی پارە ڕاکێشان لە کۆی پارەی قاسە زیاترە.");
        return;
      }
      const deposit = moduleState.safeMode === "deposit";
      const nextBalance = moduleState.safeBalance + (deposit ? amount : -amount);
      const transaction = {
        id: makeId("safe-transaction"),
        type: moduleState.safeMode,
        amount,
        date,
        note: byId("safe-note").value.trim(),
        createdAt: new Date().toISOString()
      };
      const nextTransactions = [transaction, ...moduleState.safeTransactions];
      if (persistValuesAtomically({
        xurma_safe_balance: String(nextBalance),
        xurma_safe_transactions: JSON.stringify(nextTransactions)
      }, "مامەڵەی قاسە پاشەکەوت نەکرا.")) {
        moduleState.safeBalance = nextBalance;
        moduleState.safeTransactions = nextTransactions;
        closeModal(byId("sheet-safe-form"));
        renderSafe();
        showToast(deposit ? "پارەکە بۆ قاسە زیاد کرا." : "پارەکە لە قاسە ڕاکێشرا.");
      }
    });

  }

  initModules();
  renderSlide();
  renderSurveyStep();
  applyTheme(currentTheme, false);
  icons();
  startSplash();
})();
