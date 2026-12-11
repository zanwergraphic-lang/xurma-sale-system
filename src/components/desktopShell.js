const DESKTOP_QUERY = "(min-width: 1024px)";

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
    <div class="desktop-utility-title">
      <span class="desktop-utility-eyebrow">خورما سەیڵ</span>
      <strong data-desktop-page-title>سەرەکی</strong>
    </div>
    <div class="desktop-utility-actions">
      <button class="desktop-utility-store" type="button" data-utility-store-switcher aria-label="Switch store">
        <i class="ph-duotone ph-storefront" aria-hidden="true"></i>
        <span data-desktop-store-label>فرۆشگای چالاک</span>
        <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
      </button>
      <span class="desktop-utility-badge"><i class="ph-duotone ph-shield-check" aria-hidden="true"></i><span>سیستەم</span></span>
      <button class="icon-button" type="button" data-desktop-theme-toggle aria-label="Toggle theme"><i class="ph-duotone ph-moon-stars" data-theme-icon aria-hidden="true"></i></button>
      <div class="desktop-utility-languages" role="group" aria-label="زمانی بەرنامە" data-no-i18n>
        <button class="desktop-utility-language" type="button" data-desktop-language="ku" aria-label="Kurdish" aria-pressed="true">KU</button>
        <button class="desktop-utility-language" type="button" data-desktop-language="en" aria-label="English" aria-pressed="false">EN</button>
        <button class="desktop-utility-language" type="button" data-desktop-language="ar" aria-label="Arabic" aria-pressed="false">AR</button>
      </div>
      <button class="desktop-new-sale" type="button" data-open-screen="pos"><i class="ph-bold ph-plus" aria-hidden="true"></i><span>فرۆشتنی نوێ</span></button>
    </div>`;
  bar.querySelector("[data-utility-store-switcher]").addEventListener("click", () => {
    root.querySelector(".desktop-store-badge")?.click();
  });
  const existingThemeToggle = root.querySelector("[data-theme-toggle]");
  bar.querySelector("[data-desktop-theme-toggle]").addEventListener("click", () => {
    existingThemeToggle?.click();
  });
  bar.querySelectorAll("[data-desktop-language]").forEach((button) => {
    button.addEventListener("click", () => {
      root.querySelector(`.desktop-language-options [data-drawer-language="${button.dataset.desktopLanguage}"]`)?.click();
    });
  });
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
    if (button) button.querySelector("[data-theme-icon]").className = `ph-duotone ${isDark ? "ph-sun" : "ph-moon-stars"}`;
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
  const storeLabel = root.querySelector("[data-desktop-store-label]");
  const activeStoreName = root.querySelector("#account-active-name")?.textContent?.trim();
  if (storeLabel && activeStoreName) storeLabel.textContent = activeStoreName;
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

export function mountDesktopShell(root = document) {
  const app = root.querySelector("#app");
  if (!app) return;
  const media = window.matchMedia(DESKTOP_QUERY);
  const sync = () => {
    if (media.matches) {
      app.dataset.desktopUtility = "true";
      createUtilityBar(app);
      createAuthUtility(app);
      const sidebarBrand = app.querySelector(".desktop-sidebar-brand > span");
      if (sidebarBrand) sidebarBrand.textContent = "خورما سەیڵ";
      syncUtilityBar(app);
    } else {
      delete app.dataset.desktopUtility;
      app.querySelector(".desktop-utility-bar")?.remove();
    }
  };
  sync();
  new MutationObserver(() => media.matches && syncUtilityBar(app)).observe(app, {
    subtree: true,
    attributes: true,
    attributeFilter: ["hidden", "class", "lang", "dir", "data-theme"]
  });
  media.addEventListener?.("change", sync);
}
