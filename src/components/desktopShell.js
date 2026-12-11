const DESKTOP_QUERY = "(min-width: 1024px)";
const DESKTOP_SCREEN_IDS = new Set([
  "dashboard-screen", "screen-add-product", "screen-customers", "screen-customer-details",
  "screen-installments", "screen-debts", "screen-categories", "screen-purchases", "screen-safe",
  "screen-expenses", "screen-low-stock", "screen-expired-items", "screen-wasted-items",
  "screen-delivery-cities", "screen-store-settings", "screen-activities", "screen-tutorials",
  "screen-inventory", "screen-pos", "screen-sales", "screen-reports", "screen-backup",
  "screen-language", "screen-app-settings", "screen-subscriptions", "screen-online-store",
  "screen-faq", "screen-feedback", "screen-terms", "screen-about-app", "screen-about-dev"
]);
const AUTH_SCREEN_IDS = new Set(["login-screen", "signup-screen", "verify-otp-screen", "reset-password-screen"]);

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

const titleForScreen = (screen) => {
  if (!screen) return "خورما سەیڵ";
  const heading = screen.querySelector("h1:not(.visually-hidden)");
  const labelledBy = screen.getAttribute("aria-labelledby");
  const labelledHeading = labelledBy
    ? labelledBy.split(/\s+/).map((id) => document.getElementById(id)?.textContent?.trim()).find(Boolean)
    : "";
  return heading?.textContent?.trim() || labelledHeading || screen.getAttribute("aria-label") || "خورما سەیڵ";
};

const createUtilityBar = (root) => {
  if (root.querySelector(".desktop-utility-bar")) return;
  const bar = document.createElement("header");
  bar.className = "desktop-utility-bar";
  bar.setAttribute("data-desktop-utility", "true");
  bar.innerHTML = `
    <div class="desktop-utility-start">
      <img src="/assets/logo4.png" alt="XURMA SALE" class="desktop-utility-logo" data-theme-logo>
      <button class="desktop-new-sale" type="button" data-open-screen="pos"><i class="ph-bold ph-plus" aria-hidden="true"></i><span>فرۆشتنی نوێ</span></button>
      <div class="desktop-utility-languages" role="group" aria-label="زمانی بەرنامە" data-no-i18n>
        <button class="desktop-utility-language" type="button" data-desktop-language="ar" aria-label="Arabic" aria-pressed="false">AR</button>
        <button class="desktop-utility-language" type="button" data-desktop-language="en" aria-label="English" aria-pressed="false">EN</button>
        <button class="desktop-utility-language" type="button" data-desktop-language="ku" aria-label="Kurdish" aria-pressed="true">KU</button>
      </div>
      <button class="icon-button" type="button" data-desktop-theme-toggle aria-label="Toggle theme"><i class="ph-duotone ph-moon-stars" data-theme-icon aria-hidden="true"></i></button>
      <span class="desktop-utility-badge"><i class="ph-duotone ph-shield-check" aria-hidden="true"></i><span>سیستەم</span></span>
      <button class="icon-button desktop-utility-quick-action" type="button" data-desktop-subscriptions aria-label="XURMA PRO"><i class="ph-duotone ph-crown" aria-hidden="true"></i></button>
      <button class="icon-button desktop-utility-quick-action" type="button" data-desktop-user-switch aria-label="گۆڕینی بەکارهێنەر"><i class="ph-duotone ph-user-switch" aria-hidden="true"></i></button>
      <span class="desktop-utility-whatsapp" data-desktop-whatsapp></span>
    </div>
    <div class="desktop-utility-title">
      <span class="desktop-utility-eyebrow">خورما سەیڵ</span>
      <strong data-desktop-page-title>سەرەکی</strong>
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
  const title = root.querySelector("[data-desktop-page-title]");
  if (title) title.textContent = titleForScreen(active);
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
