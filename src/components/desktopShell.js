const DESKTOP_QUERY = "(min-width: 1024px)";

const titleForScreen = (screen) => {
  if (!screen) return "XURMA SALE";
  const heading = screen.querySelector("h1:not(.visually-hidden), [aria-labelledby]");
  return heading?.textContent?.trim() || screen.getAttribute("aria-label") || "XURMA SALE";
};

const createUtilityBar = (root) => {
  if (root.querySelector(".desktop-utility-bar")) return;
  const bar = document.createElement("header");
  bar.className = "desktop-utility-bar";
  bar.setAttribute("data-desktop-utility", "true");
  bar.innerHTML = `
    <div class="desktop-utility-title">
      <span class="desktop-utility-eyebrow">XURMA SALE</span>
      <strong data-desktop-page-title>Dashboard</strong>
    </div>
    <div class="desktop-utility-actions">
      <button class="desktop-utility-store" type="button" data-utility-store-switcher aria-label="Switch store">
        <i class="ph-duotone ph-storefront" aria-hidden="true"></i>
        <span data-desktop-store-label>Active store</span>
        <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
      </button>
      <span class="desktop-utility-badge"><i class="ph-duotone ph-shield-check" aria-hidden="true"></i><span>Workspace</span></span>
      <button class="icon-button" type="button" data-theme-toggle aria-label="Toggle theme"><i class="ph-duotone ph-moon-stars" data-theme-icon aria-hidden="true"></i></button>
      <button class="desktop-utility-language" type="button" data-drawer-language="en" aria-label="Change language">EN</button>
      <button class="desktop-new-sale" type="button" data-open-screen="pos"><i class="ph-bold ph-plus" aria-hidden="true"></i><span>New Sale</span></button>
    </div>`;
  bar.querySelector("[data-utility-store-switcher]").addEventListener("click", () => {
    root.querySelector(".desktop-store-badge")?.click();
  });
  root.prepend(bar);
};

const syncUtilityBar = (root) => {
  const active = Array.from(root.querySelectorAll(":scope > .screen:not([hidden])")).find((screen) => !screen.matches("#splash-screen"));
  const title = root.querySelector("[data-desktop-page-title]");
  if (title) title.textContent = titleForScreen(active);
};

export function mountDesktopShell(root = document) {
  const app = root.querySelector("#app");
  if (!app) return;
  const media = window.matchMedia(DESKTOP_QUERY);
  const sync = () => {
    if (media.matches) {
      app.dataset.desktopUtility = "true";
      createUtilityBar(app);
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
    attributeFilter: ["hidden", "class"]
  });
  media.addEventListener?.("change", sync);
}
