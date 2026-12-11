const DESKTOP_QUERY = "(min-width: 1024px)";
const DESKTOP_SCREEN_IDS = new Set([
  "dashboard-screen", "screen-add-product", "screen-customers", "screen-customer-details",
  "screen-installments", "screen-debts", "screen-categories", "screen-purchases", "screen-safe",
  "screen-expenses", "screen-low-stock", "screen-expired-items", "screen-wasted-items",
  "screen-delivery-cities", "screen-store-settings", "screen-activities", "screen-tutorials",
  "screen-inventory", "screen-pos", "screen-sales", "screen-reports", "screen-backup",
  "screen-language", "screen-app-settings", "screen-subscriptions", "screen-online-store",
  "screen-faq", "screen-feedback", "screen-terms", "screen-about-app", "screen-about-dev",
  "screen-super-admin"
]);
const AUTH_SCREEN_IDS = new Set(["login-screen", "signup-screen", "verify-otp-screen", "reset-password-screen"]);
const SCREEN_TITLES = {
  en: {
    "dashboard-screen": "Home",
    "screen-add-product": "Add Product",
    "screen-customers": "Customers",
    "screen-customer-details": "Customer Details",
    "screen-installments": "Installments",
    "screen-debts": "Debts",
    "screen-categories": "Categories",
    "screen-purchases": "Purchases",
    "screen-safe": "Cashbox",
    "screen-expenses": "Expenses",
    "screen-low-stock": "Low Stock",
    "screen-expired-items": "Expired Items",
    "screen-wasted-items": "Wasted Items",
    "screen-delivery-cities": "Delivery Cities",
    "screen-store-settings": "Store Settings",
    "screen-activities": "Activities",
    "screen-tutorials": "Tutorials",
    "screen-inventory": "Inventory",
    "screen-pos": "POS",
    "screen-sales": "Sales",
    "screen-reports": "Reports",
    "screen-backup": "Backup",
    "screen-language": "Language",
    "screen-app-settings": "Settings",
    "screen-subscriptions": "Subscriptions",
    "screen-online-store": "Online Store",
    "screen-faq": "FAQ",
    "screen-feedback": "Feedback",
    "screen-terms": "Terms",
    "screen-about-app": "About",
    "screen-about-dev": "Developers",
    "screen-super-admin": "Super Admin"
  },
  ar: {
    "dashboard-screen": "لوحة التحكم",
    "screen-pos": "نقطة البيع",
    "screen-inventory": "المخزون",
    "screen-sales": "المبيعات",
    "screen-reports": "التقارير",
    "screen-subscriptions": "الاشتراكات"
  }
};
const UTILITY_LABELS = {
  ku: {
    eyebrow: "خورما سەیڵ",
    newSale: "فرۆشتنی نوێ",
    theme: "گۆڕینی دۆخی ڕووناکی",
    userSwitch: "گۆڕینی بەکارهێنەر",
    subscriptions: "XURMA PRO",
    languages: "زمانی بەرنامە",
    whatsapp: "ناردنی پوختەی فرۆشتن بۆ WhatsApp",
    superAdmin: "داشبۆردی بەڕێوەبەری گشتی"
  },
  en: {
    eyebrow: "Xurma Sale",
    newSale: "New Sale",
    theme: "Toggle theme",
    userSwitch: "Switch user",
    subscriptions: "XURMA PRO",
    languages: "App language",
    whatsapp: "Send sale summary to WhatsApp",
    superAdmin: "Super Admin Dashboard"
  },
  ar: {
    eyebrow: "Xurma Sale",
    newSale: "بيع جديد",
    theme: "تبديل السمة",
    userSwitch: "تغيير المستخدم",
    subscriptions: "XURMA PRO",
    languages: "لغة التطبيق",
    whatsapp: "إرسال ملخص البيع إلى واتساب",
    superAdmin: "لوحة تحكم المسؤول العام"
  }
};
const KPI_LABELS = {
  ku: {
    period: "کۆتا 30 ڕۆژ",
    profit: "کۆی قازانجی فرۆشی نەقدی",
    sales: "کۆی فرۆشی نەقدی",
    invoices: "پسوولەکان",
    caption: "پوختەی دارایی فرۆشگاکەت"
  },
  en: {
    period: "Last 30 days",
    profit: "Total Cash Sales Profit",
    sales: "Total Cash Sales",
    invoices: "Invoices",
    caption: "Your Store Financial Summary"
  },
  ar: {
    period: "آخر 30 يومًا",
    profit: "إجمالي ربح المبيعات النقدية",
    sales: "إجمالي المبيعات النقدية",
    invoices: "الفواتير",
    caption: "الملخص المالي لمتجرك"
  }
};
const PERIOD_LABELS = {
  ku: { "کۆتا 30 ڕۆژ": "کۆتا 30 ڕۆژ", "ئەمڕۆ": "ئەمڕۆ", "ئەم هەفتەیە": "ئەم هەفتەیە", "هەموو کات": "هەموو کات" },
  en: { "کۆتا 30 ڕۆژ": "Last 30 days", "ئەمڕۆ": "Today", "ئەم هەفتەیە": "This week", "هەموو کات": "All time" },
  ar: { "کۆتا 30 ڕۆژ": "آخر 30 يومًا", "ئەمڕۆ": "اليوم", "ئەم هەفتەیە": "هذا الأسبوع", "هەموو کات": "كل الوقت" }
};

const authShowcaseMarkup = `
  <aside class="auth-showcase" aria-label="XURMA SALE">
    <div class="auth-showcase-brand">
      <img src="/assets/logo4.png" alt="XURMA SALE" class="auth-showcase-logo" data-theme-logo>
      <span>by Xurma Digital</span>
    </div>
    <div class="auth-showcase-copy">
      <span class="auth-showcase-kicker">XURMA SALE · WORKSPACE</span>
      <h2>سیستەمی زیرەکی بەڕێوەبردنی فرۆش و کۆگا</h2>
      <p>هەموو ئامرازەکانی فرۆشگاکەت لە یەک شوێنی خێرا و ئاساندا.</p>
    </div>
    <div class="auth-showcase-features">
      <div><span class="auth-feature-icon"><i class="ph-duotone ph-lightning" aria-hidden="true"></i></span><span>خێرایی لە فرۆشتن</span></div>
      <div><span class="auth-feature-icon"><i class="ph-duotone ph-wifi-slash" aria-hidden="true"></i></span><span>کارکردن بێ ئینتەرنێت</span></div>
      <div><span class="auth-feature-icon"><i class="ph-duotone ph-chart-line-up" aria-hidden="true"></i></span><span>کۆنترۆڵی قازانج و کارمەندان</span></div>
    </div>
    <span class="auth-showcase-footnote">XURMA DIGITAL <span>·</span> بەڕێوەبردنی زیرەک، هەموو ڕۆژێک</span>
  </aside>`;

const ensureAuthShowcase = (app) => {
  app.querySelectorAll(".auth-shell").forEach((shell) => {
    if (!shell.querySelector(".auth-showcase")) shell.insertAdjacentHTML("beforeend", authShowcaseMarkup);
    shell.querySelectorAll(".auth-showcase-features > div").forEach((feature) => {
      const icon = feature.querySelector(":scope > i.ph-duotone");
      if (!icon) return;
      const iconBox = document.createElement("span");
      iconBox.className = "auth-feature-icon";
      iconBox.append(icon);
      feature.prepend(iconBox);
    });
  });
};

const currentLocale = () => ["ku", "en", "ar"].includes(document.documentElement.lang)
  ? document.documentElement.lang
  : "ku";

const titleForScreen = (screen, locale = currentLocale()) => {
  if (!screen) return locale === "en" ? "Xurma Sale" : "خورما سەیڵ";
  const heading = screen.querySelector("h1:not(.visually-hidden)");
  const labelledBy = screen.getAttribute("aria-labelledby");
  const labelledHeading = labelledBy
    ? labelledBy.split(/\s+/).map((id) => document.getElementById(id)?.textContent?.trim()).find(Boolean)
    : "";
  return SCREEN_TITLES[locale]?.[screen.id]
    || heading?.textContent?.trim()
    || labelledHeading
    || screen.getAttribute("aria-label")
    || (locale === "en" ? "Xurma Sale" : "خورما سەیڵ");
};

const createUtilityBar = (root) => {
  if (root.querySelector(".desktop-utility-bar")) return;
  const bar = document.createElement("header");
  bar.className = "desktop-utility-bar";
  bar.setAttribute("data-desktop-utility", "true");
  bar.innerHTML = `
    <div class="desktop-utility-title">
      <span class="desktop-utility-eyebrow">خورما سەیڵ</span>
      <strong data-desktop-page-title>سەرەکی</strong>
    </div>
    <div class="desktop-utility-start">
      <img src="/assets/logo4.png" alt="XURMA SALE" class="desktop-utility-logo" data-theme-logo>
      <button class="icon-button" type="button" data-desktop-theme-toggle aria-label="Toggle theme"><i class="ph-duotone ph-moon-stars" data-theme-icon aria-hidden="true"></i></button>
      <button class="icon-button desktop-utility-quick-action" type="button" data-desktop-user-switch aria-label="گۆڕینی بەکارهێنەر"><i class="ph-duotone ph-user-switch" aria-hidden="true"></i></button>
      <button class="icon-button desktop-utility-quick-action" type="button" data-desktop-subscriptions aria-label="XURMA PRO"><i class="ph-duotone ph-crown" aria-hidden="true"></i></button>
      <div class="desktop-utility-languages" role="group" aria-label="زمانی بەرنامە" data-no-i18n>
        <button class="desktop-utility-language" type="button" data-desktop-language="ku" aria-label="Kurdish" aria-pressed="true">KU</button>
        <button class="desktop-utility-language" type="button" data-desktop-language="en" aria-label="English" aria-pressed="false">EN</button>
        <button class="desktop-utility-language" type="button" data-desktop-language="ar" aria-label="Arabic" aria-pressed="false">AR</button>
      </div>
      <button class="desktop-new-sale" type="button" data-open-screen="pos"><i class="ph-bold ph-plus" aria-hidden="true"></i><span>فرۆشتنی نوێ</span></button>
      <span class="desktop-utility-whatsapp" data-desktop-whatsapp></span>
    </div>`;
  const existingThemeToggle = root.querySelector("[data-theme-toggle]");
  bar.querySelector("[data-desktop-theme-toggle]").addEventListener("click", () => {
    existingThemeToggle?.click();
  });
  bar.querySelectorAll("[data-desktop-language]").forEach((button) => {
    button.addEventListener("click", () => {
      root.querySelector(`.desktop-language-options [data-drawer-language="${button.dataset.desktopLanguage}"]`)?.click();
    });
  });
  bar.querySelector("[data-desktop-subscriptions]").addEventListener("click", () => {
    root.querySelector('.desktop-nav [data-open-screen="subscriptions"]')?.click();
  });
  bar.querySelector("[data-desktop-user-switch]").addEventListener("click", () => {
    root.querySelector(".desktop-session-switch")?.click();
  });
  const whatsappButton = root.querySelector("#pos-whatsapp");
  if (whatsappButton) bar.querySelector("[data-desktop-whatsapp]").append(whatsappButton);
  root.prepend(bar);
};

const createAuthUtility = (root) => {
  if (root.querySelector(".desktop-auth-utility")) return;
  const utility = document.createElement("div");
  utility.className = "desktop-auth-utility";
  utility.dataset.desktopAuthUtility = "true";
  utility.setAttribute("aria-label", "Display and language settings");
  utility.innerHTML = `
    <button class="icon-button" type="button" data-auth-theme-toggle aria-label="Toggle theme" aria-pressed="false">
      <i class="ph-duotone ph-moon-stars" data-theme-icon aria-hidden="true"></i>
    </button>
    <div class="desktop-auth-languages" role="group" aria-label="Language">
      <button type="button" data-auth-language="ku" aria-pressed="false">KU</button>
      <button type="button" data-auth-language="en" aria-pressed="false">EN</button>
      <button type="button" data-auth-language="ar" aria-pressed="false">AR</button>
    </div>`;
  const syncThemeButton = () => {
    const isDark = document.documentElement.dataset.theme === "dark";
    const button = utility.querySelector("[data-auth-theme-toggle]");
    button?.setAttribute("aria-pressed", String(isDark));
    if (button) {
      button.setAttribute("aria-label", isDark ? "Switch to light theme" : "Switch to dark theme");
      button.querySelector("[data-theme-icon]").className = `ph-duotone ${isDark ? "ph-sun" : "ph-moon-stars"}`;
    }
  };
  utility.querySelector("[data-auth-theme-toggle]").addEventListener("click", () => {
    // The legacy controller owns persistence, logos, preferences, and all theme state.
    root.querySelector("[data-theme-toggle]")?.click();
    syncThemeButton();
  });
  utility.querySelectorAll("[data-auth-language]").forEach((button) => {
    button.addEventListener("click", () => {
      const language = button.dataset.authLanguage;
      if (typeof window.setAppLanguage === "function") {
        window.setAppLanguage(language, { notify: false });
      }
      document.documentElement.lang = language;
      document.documentElement.dir = language === "en" ? "ltr" : "rtl";
      utility.querySelectorAll("[data-auth-language]").forEach((option) => {
        option.setAttribute("aria-pressed", String(option.dataset.authLanguage === language));
      });
    });
  });
  syncThemeButton();
  utility.querySelectorAll("[data-auth-language]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.authLanguage === document.documentElement.lang));
  });
  root.prepend(utility);
};

const syncUtilityBar = (root) => {
  const active = Array.from(root.querySelectorAll(".app-frame > .screen:not([hidden])"))
    .find((screen) => !screen.matches("#splash-screen"));
  const ownerDocument = root.ownerDocument || document;
  const title = root.querySelector("[data-desktop-page-title]");
  const locale = currentLocale();
  const labels = UTILITY_LABELS[locale];
  const kpiLabels = KPI_LABELS[locale];
  if (title) title.textContent = titleForScreen(active, locale);
  const eyebrow = root.querySelector(".desktop-utility-eyebrow");
  if (eyebrow) eyebrow.textContent = labels.eyebrow;
  const newSale = root.querySelector(".desktop-new-sale span");
  if (newSale) newSale.textContent = labels.newSale;
  root.querySelector("[data-desktop-theme-toggle]")?.setAttribute("aria-label", labels.theme);
  root.querySelector("[data-desktop-user-switch]")?.setAttribute("aria-label", labels.userSwitch);
  root.querySelector("[data-desktop-subscriptions]")?.setAttribute("aria-label", labels.subscriptions);
  root.querySelector(".desktop-utility-languages")?.setAttribute("aria-label", labels.languages);
  root.querySelector("#pos-whatsapp")?.setAttribute("aria-label", labels.whatsapp);
  const sidebarBrand = root.querySelector(".desktop-sidebar-brand > span");
  if (sidebarBrand) sidebarBrand.textContent = locale === "en" ? "XURMA SALE" : "خورما سەیڵ";
  root.querySelectorAll("#desktop-super-admin-btn > span, #drawer-super-admin-btn > span:not(.drawer-link-icon)")
    .forEach((label) => { label.textContent = labels.superAdmin; });
  const dashboardLabels = {
    "dashboard-profit-label": kpiLabels.profit,
    "dashboard-sales-label": kpiLabels.sales
  };
  Object.entries(dashboardLabels).forEach(([id, text]) => {
    const element = ownerDocument.getElementById(id);
    if (element && element.textContent.trim()) element.textContent = text;
  });
  const period = ownerDocument.getElementById("dashboard-period-label");
  if (period?.textContent.trim()) {
    period.textContent = PERIOD_LABELS[locale][period.textContent.trim()] || kpiLabels.period;
  }
  const metrics = root.querySelectorAll("#screen-dashboard .hero-metric");
  if (metrics[0]?.querySelector(":scope > span")?.textContent.trim()) {
    metrics[0].querySelector(":scope > span").textContent = kpiLabels.sales;
  }
  if (metrics[1]?.querySelector(":scope > span")?.textContent.trim()) {
    metrics[1].querySelector(":scope > span").textContent = kpiLabels.invoices;
  }
  const caption = root.querySelector("#screen-dashboard .hero-caption");
  if (caption?.textContent.trim()) caption.textContent = kpiLabels.caption;
  const language = document.documentElement.lang;
  root.querySelectorAll("[data-desktop-language]").forEach((button) => {
    const active = button.dataset.desktopLanguage === language;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  const isDark = document.documentElement.dataset.theme === "dark";
  const themeButton = root.querySelector("[data-desktop-theme-toggle]");
  themeButton?.setAttribute("aria-pressed", String(isDark));
  if (themeButton) {
    themeButton.querySelector("[data-theme-icon]").className =
      `ph-duotone ${isDark ? "ph-sun" : "ph-moon-stars"}`;
  }
};

const decorateDashboardHero = (app) => {
  const hero = app.querySelector("#screen-dashboard .hero-card");
  if (!hero || hero.dataset.desktopKpiCards === "true") return;
  const metrics = hero.querySelectorAll(".hero-metric");
  metrics.forEach((metric, index) => {
    const icon = document.createElement("i");
    icon.className = `ph-duotone ${index === 0 ? "ph-money" : "ph-receipt"}`;
    icon.setAttribute("aria-hidden", "true");
    metric.prepend(icon);
  });
  hero.dataset.desktopKpiCards = "true";
};

const syncDesktopShellMode = (app) => {
  const activeScreen = Array.from(app.querySelectorAll(".app-frame > .screen:not([hidden])"))
    .find((screen) => screen.classList.contains("is-visible")) || app.querySelector(".app-frame > .screen:not([hidden])");
  if (!activeScreen) return;

  if (activeScreen.matches("#splash-screen")) {
    app.dataset.desktopShell = "false";
  } else if (AUTH_SCREEN_IDS.has(activeScreen.id)) {
    app.dataset.desktopShell = "auth";
  } else if (DESKTOP_SCREEN_IDS.has(activeScreen.id)) {
    app.dataset.desktopShell = "true";
  } else {
    app.dataset.desktopShell = "false";
  }
};

export function mountDesktopShell(root = document) {
  const app = root.querySelector("#app");
  if (!app) return;
  const media = window.matchMedia(DESKTOP_QUERY);
  const observedRoot = root.documentElement;
  const observerOptions = {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["hidden", "class", "lang", "dir", "data-theme"]
  };
  const observe = (observer) => {
    observer.observe(app, observerOptions);
    if (observedRoot) observer.observe(observedRoot, observerOptions);
  };
  const sync = () => {
    if (media.matches) {
      syncDesktopShellMode(app);
      app.dataset.desktopUtility = "true";
      createUtilityBar(app);
      createAuthUtility(app);
      ensureAuthShowcase(app);
      decorateDashboardHero(app);
      const sidebarBrand = app.querySelector(".desktop-sidebar-brand > span");
      if (sidebarBrand) sidebarBrand.textContent = "خورما سەیڵ";
      syncUtilityBar(app);
    } else {
      delete app.dataset.desktopUtility;
      app.querySelector(".desktop-utility-bar")?.remove();
      app.querySelector(".desktop-auth-utility")?.remove();
    }
  };
  sync();
  const observer = new MutationObserver(() => {
    if (!media.matches) return;
    observer.disconnect();
    try {
      syncDesktopShellMode(app);
      syncUtilityBar(app);
    } finally {
      observe(observer);
    }
  });
  observe(observer);
  media.addEventListener?.("change", sync);
}
