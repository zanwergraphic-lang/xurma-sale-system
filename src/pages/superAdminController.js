/* Legacy super-admin behavior controller retained during page-by-page extraction. */
(() => {
  const MODULES = [
    { key: "pos", label: "فرۆشتن (POS)", open: [], bottom: ["pos"], screens: ["pos"] },
    { key: "sales", label: "فرۆشتنەکان", open: [], bottom: ["sales"], screens: ["sales"] },
    { key: "inventory", label: "کۆگا", open: [], bottom: ["inventory"], screens: ["inventory"] },
    { key: "addProduct", label: "زیادکردنی کاڵا", open: ["add-product"], bottom: [], screens: ["add-product"] },
    { key: "categories", label: "هاوپۆل", open: ["categories"], bottom: [], screens: ["categories"] },
    { key: "customers", label: "کڕیارەکان", open: ["customers"], bottom: [], screens: ["customers"] },
    { key: "reports", label: "ڕاپۆرتەکان", open: [], bottom: ["reports"], screens: ["reports"] },
    { key: "safe", label: "قاسە", open: ["safe"], bottom: [], screens: ["safe"] },
    { key: "expenses", label: "خەرجییەکان", open: ["expenses"], bottom: [], screens: ["expenses"] },
    { key: "debts", label: "قەرزەکان", open: ["debts"], bottom: [], screens: ["debts"] },
    { key: "installments", label: "قیستەکان", open: ["installments"], bottom: [], screens: ["installments"] },
    { key: "purchases", label: "کڕینەکان و دابینکەر", open: ["purchases"], bottom: [], screens: ["purchases"] },
    { key: "lowStock", label: "کاڵا کەمبووەکان", open: ["low-stock"], bottom: [], screens: ["low-stock"] },
    { key: "expiredItems", label: "کاڵا بەسەرچووەکان", open: ["expired-items"], bottom: [], screens: ["expired-items"] },
    { key: "wastedItems", label: "کاڵا بەفیڕۆچووەکان", open: ["wasted-items"], bottom: [], screens: ["wasted-items"] },
    { key: "onlineStore", label: "فرۆشگای ئۆنلاین", open: ["online-store"], bottom: [], screens: ["online-store"] },
    { key: "deliveryCities", label: "شارەکانی گەیاندن", open: ["delivery-cities"], bottom: [], screens: ["delivery-cities"] },
    { key: "activities", label: "چالاکییەکان", open: ["activities"], bottom: [], screens: ["activities"] },
    { key: "storeSettings", label: "ڕێکخستنی فرۆشگا", open: ["store-settings"], bottom: [], screens: ["store-settings"] },
    { key: "tutorials", label: "فێرکارییەکان", open: ["tutorials"], bottom: [], screens: ["tutorials"] },
    { key: "backup", label: "پاراستنی داتاکان", open: [], drawer: ["backup"], bottom: [], screens: ["backup"] },
    { key: "faq", label: "پرسیارە باوەکان", open: [], drawer: ["faq"], bottom: [], screens: ["faq"] },
    { key: "staff", label: "هەژماری زیاتر", open: [], elements: ["staff"], bottom: [], screens: [] }
  ];

  const FREE_MODULE_KEYS = [
    "pos", "sales", "inventory", "addProduct", "categories", "customers", "reports",
    "storeSettings", "tutorials", "backup", "faq"
  ];
  const MONTHLY_MODULE_KEYS = [...FREE_MODULE_KEYS, "safe", "expenses", "debts", "installments", "purchases"];
  const modulesForPlan = (enabledKeys) => {
    const enabled = new Set(enabledKeys);
    return MODULES.reduce((defaults, module) => {
      defaults[module.key] = enabled.has(module.key);
      return defaults;
    }, {});
  };
  const ALL_MODULE_KEYS = MODULES.map((module) => module.key);
  const PLAN_MODULE_DEFAULTS = {
    free: modulesForPlan(FREE_MODULE_KEYS),
    monthly: modulesForPlan(MONTHLY_MODULE_KEYS),
    trial: modulesForPlan(FREE_MODULE_KEYS),
    semiannual: modulesForPlan(ALL_MODULE_KEYS),
    annual: modulesForPlan(ALL_MODULE_KEYS)
  };

  const PLAN_LABELS = {
    trial: "٧ ڕۆژ تاقیکردنەوە",
    free: "پلانی سەرەتایی",
    monthly: "پلانی مانگانە",
    semiannual: "پلانی ٦ مانگی",
    annual: "پلانی ساڵانە"
  };

  let adminUsers = [];
  let activeFilter = "all";
  let selectedUser = null;
  let uiInjected = false;
  let currentEnabledModules = null;

  function bridge() {
    return window.xurmaAdminBridge || null;
  }

  function moduleDefaultsForPlan(plan) {
    return PLAN_MODULE_DEFAULTS[String(plan || "free").toLowerCase()] || PLAN_MODULE_DEFAULTS.free;
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[ch]);
  }

  function daysRemaining(expiresAt) {
    if (!expiresAt) return null;
    const ms = Date.parse(expiresAt);
    if (!Number.isFinite(ms)) return null;
    return Math.ceil((ms - Date.now()) / 86400000);
  }

  function isUserExpired(user) {
    if (user.is_admin) return false;
    const status = String(user.subscription_status || "").toLowerCase();
    if (status === "expired" || status === "suspended") return true;
    const days = daysRemaining(user.expires_at);
    return days !== null && days <= 0;
  }

  function ensureAdminUI() {
    if (uiInjected) return;
    const app = document.getElementById("app");
    if (!app) return;

    const drawerLinks = document.querySelector("#side-drawer .drawer-links");
    if (drawerLinks && !document.getElementById("drawer-super-admin-btn")) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.id = "drawer-super-admin-btn";
      btn.className = "drawer-admin-button";
      btn.hidden = true;
      btn.dataset.superAdminOnly = "";
      btn.innerHTML = `
        <span class="drawer-link-icon"><i class="ph-duotone ph-shield-star" aria-hidden="true"></i></span>
        <span>داشبۆردی بەڕێوەبەری گشتی</span>
        <i class="drawer-link-chevron ph-bold ph-caret-left" aria-hidden="true"></i>
      `;
      btn.addEventListener("click", openSuperAdminScreen);
      drawerLinks.prepend(btn);
    }

    const desktopNav = document.querySelector(".desktop-nav");
    if (desktopNav && !document.getElementById("desktop-super-admin-btn")) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.id = "desktop-super-admin-btn";
      btn.className = "desktop-admin-button";
      btn.dataset.superAdminOnly = "";
      btn.innerHTML = `
        <i class="ph-duotone ph-shield-star" aria-hidden="true"></i>
        <span>داشبۆردی بەڕێوەبەری گشتی</span>
      `;
      btn.addEventListener("click", openSuperAdminScreen);
      const subscriptionLink = desktopNav.querySelector(".desktop-pro-link");
      desktopNav.insertBefore(btn, subscriptionLink || null);
    }

    const screen = document.createElement("section");
    screen.className = "screen module-screen";
    screen.id = "screen-super-admin";
    screen.hidden = true;
    screen.innerHTML = `
      <header class="module-header">
        <button class="module-back" id="sa-back" type="button" aria-label="گەڕانەوە">
          <i class="ph-bold ph-arrow-right" aria-hidden="true"></i>
        </button>
        <h1>بەڕێوەبەری گشتی</h1>
        <span class="module-header-spacer" aria-hidden="true"></span>
      </header>
      <div class="module-scroll sa-scroll">
        <div class="sa-content">
          <div class="sa-stats-grid" id="sa-stats"></div>
          <div class="sa-control-bar">
            <div class="sa-toolbar">
              <button class="sa-refresh-button" id="sa-refresh" type="button" aria-label="نوێکردنەوە">
                <i class="ph-duotone ph-arrows-clockwise" aria-hidden="true"></i>
              </button>
              <label class="module-search">
                <i class="ph-duotone ph-magnifying-glass" aria-hidden="true"></i>
                <input id="sa-search" type="search" placeholder="گەڕان بە ناوی دوکان، ئیمەیڵ، مۆبایل، پیشە...">
              </label>
            </div>
            <div class="sa-filters" id="sa-filters" role="group" aria-label="پاڵاوتنی بەکارهێنەران">
              <button type="button" class="sa-filter-chip is-active" data-sa-filter="all">هەمووی</button>
              <button type="button" class="sa-filter-chip" data-sa-filter="active">چالاک</button>
              <button type="button" class="sa-filter-chip" data-sa-filter="trial">تاقیکردنەوە</button>
              <button type="button" class="sa-filter-chip" data-sa-filter="blocked">بەسەرچوو / ڕاگیراو</button>
            </div>
          </div>
          <div class="sa-user-list" id="sa-user-list" aria-live="polite"></div>
        </div>
      </div>
    `;

    const sheet = document.createElement("div");
    sheet.className = "module-modal-backdrop filter-sheet-backdrop module-sheet-backdrop";
    sheet.id = "sheet-super-admin-user";
    sheet.hidden = true;
    sheet.innerHTML = `
      <form class="filter-bottom-sheet module-bottom-sheet module-modal-form" id="sa-user-form" role="dialog" aria-modal="true" aria-labelledby="sa-sheet-title">
        <span class="sheet-handle" aria-hidden="true"></span>
        <h2 id="sa-sheet-title">بەڕێوەبردنی دوکاندار</h2>
        <div class="sa-sheet-user-box" id="sa-sheet-user-box"></div>
        <div class="sa-sheet-contact" id="sa-sheet-contact"></div>
        <div class="module-sheet-fields">
          <div class="form-field">
            <label for="sa-edit-plan">پلانی بەشداری</label>
            <select id="sa-edit-plan">
              <option value="trial">٧ ڕۆژ تاقیکردنەوە (trial)</option>
              <option value="free">پلانی سەرەتایی (free)</option>
              <option value="monthly">پلانی مانگانە (monthly)</option>
              <option value="semiannual">پلانی ٦ مانگی (semiannual)</option>
              <option value="annual">پلانی ساڵانە (annual)</option>
            </select>
          </div>
          <div class="form-field">
            <label for="sa-edit-status">دۆخی هەژمار</label>
            <select id="sa-edit-status">
              <option value="active">چالاک (active)</option>
              <option value="trialing">تاقیکردنەوە (trialing)</option>
              <option value="suspended">ڕاگیراو / بلۆک (suspended)</option>
              <option value="expired">بەسەرچوو (expired)</option>
            </select>
          </div>
          <div class="form-field">
            <label for="sa-edit-expires">بەرواری بەسەرچوون</label>
            <input id="sa-edit-expires" type="date">
            <div class="sa-quick-days">
              <button type="button" class="sa-quick-day-btn" data-sa-days="7">+٧ ڕۆژ</button>
              <button type="button" class="sa-quick-day-btn" data-sa-days="30">+١ مانگ</button>
              <button type="button" class="sa-quick-day-btn" data-sa-days="180">+٦ مانگ</button>
              <button type="button" class="sa-quick-day-btn" data-sa-days="365">+١ ساڵ</button>
            </div>
          </div>
          <div class="sa-modules-section">
            <div class="sa-modules-head">
              <h3>بەشە چالاکەکان</h3>
              <div class="sa-preset-row">
                <button type="button" class="sa-preset-btn" data-sa-plan="free">سەرەتایی</button>
                <button type="button" class="sa-preset-btn" data-sa-plan="monthly">مانگانە</button>
                <button type="button" class="sa-preset-btn" data-sa-plan="semiannual">٦ مانگی / ساڵانە</button>
              </div>
            </div>
            <div class="sa-modules-grid" id="sa-modules-grid"></div>
          </div>
        </div>
        <div class="modal-actions">
          <button class="module-secondary-button" type="button" id="sa-sheet-close">داخستن</button>
          <button class="module-primary-button" type="submit" id="sa-sheet-save">پاشەکەوتکردن</button>
        </div>
      </form>
    `;

    const appFrame = app.querySelector(".app-frame") || app;
    appFrame.append(screen);
    app.append(sheet);
    uiInjected = true;

    document.getElementById("sa-back").addEventListener("click", closeSuperAdminScreen);
    document.getElementById("sa-refresh").addEventListener("click", () => fetchAdminUsers(true));
    document.getElementById("sa-search").addEventListener("input", renderUserList);
    document.getElementById("sa-filters").addEventListener("click", (event) => {
      const btn = event.target.closest("[data-sa-filter]");
      if (!btn) return;
      activeFilter = btn.dataset.saFilter;
      document.querySelectorAll("[data-sa-filter]").forEach((el) => {
        el.classList.toggle("is-active", el === btn);
      });
      renderUserList();
    });

    document.getElementById("sa-sheet-close").addEventListener("click", closeUserSheet);
    sheet.addEventListener("click", (event) => {
      if (event.target === sheet) closeUserSheet();
    });

    sheet.querySelectorAll("[data-sa-days]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const days = Number(btn.dataset.saDays);
        const date = new Date();
        date.setDate(date.getDate() + days);
        const iso = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
        document.getElementById("sa-edit-expires").value = iso;
        if (document.getElementById("sa-edit-status").value === "expired") {
          document.getElementById("sa-edit-status").value = "active";
        }
      });
    });

    const applyPlanPreset = (plan) => {
      document.getElementById("sa-edit-plan").value = plan;
      const defaults = moduleDefaultsForPlan(plan);
      document.querySelectorAll("#sa-modules-grid input[type='checkbox']").forEach((checkbox) => {
        checkbox.checked = defaults[checkbox.dataset.moduleKey] === true;
      });
    };

    document.getElementById("sa-edit-plan").addEventListener("change", (event) => {
      applyPlanPreset(event.currentTarget.value);
    });

    document.querySelectorAll("[data-sa-plan]").forEach((button) => {
      button.addEventListener("click", () => {
        applyPlanPreset(button.dataset.saPlan);
      });
    });

    document.getElementById("sa-user-form").addEventListener("submit", saveUserChanges);
  }

  function openSuperAdminScreen() {
    const b = bridge();
    if (!b
      || !b.getProfile()?.is_admin
      || !b.getProfile()?.is_super_admin
      || document.body.dataset.userRole === "staff") return;
    ensureAdminUI();
    b.closeDrawer(false);
    document.querySelectorAll("#app > .screen").forEach((el) => {
      el.hidden = true;
      el.classList.remove("is-visible");
    });
    const bottomNav = document.querySelector(".bottom-nav");
    if (bottomNav) bottomNav.hidden = true;
    const screen = document.getElementById("screen-super-admin");
    screen.hidden = false;
    screen.classList.add("is-visible");
    document.querySelectorAll(".desktop-nav [data-open-screen]").forEach((button) => {
      button.classList.remove("is-active");
      button.setAttribute("aria-current", "false");
    });
    const desktopAdminButton = document.getElementById("desktop-super-admin-btn");
    if (desktopAdminButton) {
      desktopAdminButton.classList.add("is-active");
      desktopAdminButton.setAttribute("aria-current", "page");
    }
    fetchAdminUsers(false);
  }

  function closeSuperAdminScreen() {
    const screen = document.getElementById("screen-super-admin");
    if (screen) {
      screen.hidden = true;
      screen.classList.remove("is-visible");
    }
    const b = bridge();
    if (b) b.showScreen("dashboard");
  }

  async function fetchAdminUsers(notify = false) {
    const b = bridge();
    if (!b || !b.supabase) return;
    const list = document.getElementById("sa-user-list");
    list.innerHTML = `<div class="empty-state"><strong>بارکردنی لیستی دوکاندارەکان...</strong></div>`;
    try {
      const { data, error } = await b.supabase.rpc("admin_list_users");
      if (error) throw error;
      adminUsers = Array.isArray(data) ? data : [];
      renderStats();
      renderUserList();
      if (notify) b.showToast("لیستی بەکارهێنەران نوێکرایەوە.");
    } catch (error) {
      console.error("Super Admin fetch error:", error);
      list.innerHTML = `<div class="empty-state"><strong>نەتوانرا لیستەکە بهێنرێت: ${escapeHtml(error.message || "")}</strong></div>`;
    }
  }

  function renderStats() {
    const total = adminUsers.length;
    const blocked = adminUsers.filter((u) => isUserExpired(u)).length;
    const trial = adminUsers.filter((u) => !isUserExpired(u) && String(u.plan_type || "").toLowerCase().includes("trial")).length;
    const active = total - blocked;
    document.getElementById("sa-stats").innerHTML = `
      <article class="sa-stat-card"><span>کۆی دوکانداران</span><strong>${total}</strong></article>
      <article class="sa-stat-card is-active"><span>هەژماری چالاک</span><strong>${active}</strong></article>
      <article class="sa-stat-card is-trial"><span>لە تاقیکردنەوەدا</span><strong>${trial}</strong></article>
      <article class="sa-stat-card is-blocked"><span>بەسەرچوو / ڕاگیراو</span><strong>${blocked}</strong></article>
    `;
  }

  function renderUserList() {
    const list = document.getElementById("sa-user-list");
    const query = (document.getElementById("sa-search")?.value || "").trim().toLowerCase();
    const filtered = adminUsers.filter((u) => {
      const blocked = isUserExpired(u);
      const isTrial = String(u.plan_type || "").toLowerCase().includes("trial");
      if (activeFilter === "active" && blocked) return false;
      if (activeFilter === "trial" && (!isTrial || blocked)) return false;
      if (activeFilter === "blocked" && !blocked) return false;
      if (!query) return true;
      const haystack = `${u.shop_name || ""} ${u.email || ""} ${u.phone || ""} ${u.business_type || ""} ${u.profession_name || ""}`.toLowerCase();
      return haystack.includes(query);
    });

    list.replaceChildren();
    if (!filtered.length) {
      list.innerHTML = `<div class="empty-state"><strong>هیچ دوکاندارێک نەدۆزرایەوە</strong></div>`;
      return;
    }

    filtered.forEach((user) => {
      const days = daysRemaining(user.expires_at);
      const status = String(user.subscription_status || "active").toLowerCase();
      let badgeClass = "is-active";
      let badgeText = "چالاک";
      if (user.is_admin) {
        badgeClass = "is-admin";
        badgeText = "بەڕێوەبەر";
      } else if (status === "suspended") {
        badgeClass = "is-danger";
        badgeText = "ڕاگیراو";
      } else if (isUserExpired(user)) {
        badgeClass = "is-danger";
        badgeText = "بەسەرچوو";
      } else if (String(user.plan_type || "").toLowerCase().includes("trial")) {
        badgeClass = "is-trial";
        badgeText = "تاقیکردنەوە";
      }

      const planLabel = PLAN_LABELS[String(user.plan_type || "free").toLowerCase()] || user.plan_type || "سەرەتایی";
      const daysText = user.is_admin
        ? "بێ سنوور"
        : days === null ? "—" : days > 0 ? `${days} ڕۆژ ماوە` : "بەسەرچووە";

      const card = document.createElement("button");
      card.type = "button";
      card.className = "sa-user-card";
      card.innerHTML = `
        <div class="sa-user-top">
          <div class="sa-user-title">
            <strong>${escapeHtml(user.shop_name || "بێ ناو")}</strong>
            <small dir="ltr">${escapeHtml(user.email || "")}</small>
          </div>
          <span class="sa-badge ${badgeClass}">${badgeText}</span>
        </div>
        <div class="sa-user-meta">
          ${user.business_type ? `<span><i class="ph-duotone ph-briefcase"></i> ${escapeHtml(user.business_type)}</span>` : ""}
          ${user.profession_name ? `<span><i class="ph-duotone ph-tag"></i> ${escapeHtml(user.profession_name)}</span>` : ""}
          ${user.phone ? `<span dir="ltr"><i class="ph-duotone ph-phone"></i> ${escapeHtml(user.phone)}</span>` : ""}
        </div>
        <div class="sa-user-footer">
          <span class="sa-plan-pill">${escapeHtml(planLabel)}</span>
          <span>${daysText}</span>
        </div>
      `;
      card.addEventListener("click", () => openUserSheet(user));
      list.append(card);
    });
  }

  function openUserSheet(user) {
    selectedUser = user;
    document.getElementById("sa-sheet-user-box").innerHTML = `
      <strong>${escapeHtml(user.shop_name || "بێ ناو")}</strong>
      <small dir="ltr">${escapeHtml(user.email || "")}</small>
      <small>${escapeHtml([user.business_type, user.profession_name].filter(Boolean).join(" · ") || "جۆری کار تۆمار نەکراوە")}</small>
    `;

    const cleanPhone = String(user.phone || "").replace(/[^\d+]/g, "");
    const waPhone = cleanPhone.startsWith("0") ? `964${cleanPhone.slice(1)}` : cleanPhone.replace(/^\+/, "");
    document.getElementById("sa-sheet-contact").innerHTML = cleanPhone
      ? `<a href="tel:${escapeHtml(cleanPhone)}"><i class="ph-duotone ph-phone"></i> پەیوەندی</a>
         <a href="https://wa.me/${escapeHtml(waPhone)}" target="_blank" rel="noopener noreferrer"><i class="ph-duotone ph-whatsapp-logo"></i> WhatsApp</a>`
      : "";

    const planSelect = document.getElementById("sa-edit-plan");
    const currentPlan = String(user.plan_type || "free").toLowerCase();
    planSelect.value = PLAN_LABELS[currentPlan] ? currentPlan : "free";

    const statusSelect = document.getElementById("sa-edit-status");
    const currentStatus = String(user.subscription_status || "active").toLowerCase();
    statusSelect.value = ["active", "trialing", "suspended", "expired"].includes(currentStatus) ? currentStatus : "active";

    document.getElementById("sa-edit-expires").value = user.expires_at ? String(user.expires_at).slice(0, 10) : "";

    const modulesGrid = document.getElementById("sa-modules-grid");
    modulesGrid.replaceChildren();
    const hasExplicitModules = user.enabled_modules !== null &&
      typeof user.enabled_modules === "object" &&
      !Array.isArray(user.enabled_modules);
    const planDefaults = moduleDefaultsForPlan(planSelect.value);
    const userMods = Object.fromEntries(ALL_MODULE_KEYS.map((key) => [
      key,
      planDefaults[key] === true && (!hasExplicitModules || user.enabled_modules[key] !== false)
    ]));
    MODULES.forEach((mod) => {
      const enabled = userMods[mod.key] !== false;
      const label = document.createElement("label");
      label.className = "sa-module-toggle";
      label.innerHTML = `<span>${mod.label}</span><input type="checkbox" data-module-key="${mod.key}" ${enabled ? "checked" : ""}>`;
      modulesGrid.append(label);
    });

    document.getElementById("sheet-super-admin-user").hidden = false;
  }

  function closeUserSheet() {
    document.getElementById("sheet-super-admin-user").hidden = true;
    selectedUser = null;
  }

  async function saveUserChanges(event) {
    event.preventDefault();
    const b = bridge();
    if (!b || !b.supabase || !selectedUser) return;
    const saveBtn = document.getElementById("sa-sheet-save");
    saveBtn.disabled = true;
    saveBtn.textContent = "پاشەکەوت دەکرێت...";
    try {
      const planType = document.getElementById("sa-edit-plan").value;
      const status = document.getElementById("sa-edit-status").value;
      const expiresRaw = document.getElementById("sa-edit-expires").value;
      const expiresAt = expiresRaw ? new Date(`${expiresRaw}T23:59:59Z`).toISOString() : null;

      const enabledModules = {};
      document.querySelectorAll("#sa-modules-grid input[type='checkbox']").forEach((cb) => {
        enabledModules[cb.dataset.moduleKey] = cb.checked;
      });

      const { error } = await b.supabase.rpc("admin_update_user", {
        target_user_id: selectedUser.id,
        new_plan_type: planType,
        new_status: status,
        new_expires_at: expiresAt,
        new_enabled_modules: enabledModules
      });
      if (error) throw error;

      b.showToast("زانیارییەکانی دوکاندار بە سەرکەوتوویی نوێکرانەوە.");
      closeUserSheet();
      await fetchAdminUsers(false);
    } catch (error) {
      console.error("Super Admin update error:", error);
      b.showToast(`پاشەکەوتکردن سەرکەوتوو نەبوو: ${error.message || ""}`);
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = "پاشەکەوتکردن";
    }
  }

  function applyEnabledModules(profile) {
    const isAdmin = profile
      && profile.is_admin === true
      && profile.is_super_admin === true;
    const status = String(profile && profile.subscription_status || "").toLowerCase();
    const expiresAt = profile && profile.expires_at ? Date.parse(profile.expires_at) : NaN;
    const subscriptionBlocked = !isAdmin && (
      status === "expired" ||
      status === "suspended" ||
      (Number.isFinite(expiresAt) && expiresAt <= Date.now())
    );
    const profileModules = profile && profile.enabled_modules;
    const hasExplicitModules = profileModules !== null &&
      typeof profileModules === "object" &&
      !Array.isArray(profileModules);
    const planDefaults = moduleDefaultsForPlan(profile && profile.plan_type);
    currentEnabledModules = isAdmin || subscriptionBlocked
      ? (isAdmin ? null : Object.fromEntries(ALL_MODULE_KEYS.map((key) => [key, false])))
      : Object.fromEntries(ALL_MODULE_KEYS.map((key) => [
        key,
        planDefaults[key] === true && (!hasExplicitModules || profileModules[key] !== false)
      ]));

    const updateModuleElement = (element, locked, addBadge) => {
      element.classList.toggle("is-module-locked", locked);
      const badge = element.querySelector(".module-lock-badge");
      if (locked && addBadge && !badge) {
        const lockBadge = document.createElement("span");
        lockBadge.className = "module-lock-badge";
        lockBadge.setAttribute("aria-hidden", "true");
        lockBadge.innerHTML = '<i class="ph-bold ph-lock-simple"></i>';
        element.append(lockBadge);
      } else if ((!locked || !addBadge) && badge) {
        badge.remove();
      }
    };

    MODULES.forEach((mod) => {
      const allowed = !currentEnabledModules || currentEnabledModules[mod.key] !== false;
      mod.open.forEach((screenName) => {
        document.querySelectorAll(`[data-open-screen="${screenName}"]`).forEach((el) => {
          updateModuleElement(el, !allowed, true);
        });
      });
      (mod.drawer || []).forEach((screenName) => {
        document.querySelectorAll(`[data-drawer-screen="${screenName}"]`).forEach((el) => {
          updateModuleElement(el, !allowed, true);
        });
      });
      (mod.elements || []).forEach((elementName) => {
        document.querySelectorAll(`[data-module-key="${elementName}"]`).forEach((el) => {
          updateModuleElement(el, !allowed, true);
          if (elementName === "staff") {
            el.inert = !allowed;
            el.setAttribute("aria-disabled", String(!allowed));
          }
        });
      });
      mod.bottom.forEach((tabName) => {
        document.querySelectorAll(`[data-bottom-screen="${tabName}"]`).forEach((el) => {
          updateModuleElement(el, !allowed, false);
        });
      });
    });
  }

  window.xurmaIsModuleAllowed = (screenName) => {
    if (!currentEnabledModules) return true;
    const mod = MODULES.find((m) => m.screens.includes(screenName));
    if (!mod) return true;
    return currentEnabledModules[mod.key] !== false;
  };

  window.xurmaSyncSuperAdminUI = (profile) => {
    ensureAdminUI();
    const isAdmin = Boolean(
      profile
      && profile.is_admin === true
      && profile.is_super_admin === true
      && document.body.dataset.userRole !== "staff"
    );
    [document.getElementById("drawer-super-admin-btn"), document.getElementById("desktop-super-admin-btn")]
      .filter(Boolean)
      .forEach((button) => {
        button.hidden = !isAdmin;
        if (!isAdmin) {
          button.classList.remove("is-active");
          button.setAttribute("aria-current", "false");
        }
      });
    if (!isAdmin) {
      const screen = document.getElementById("screen-super-admin");
      if (screen) screen.hidden = true;
    }
    applyEnabledModules(profile);
  };

  if (window.xurmaAdminBridge && typeof window.xurmaAdminBridge.getProfile === "function") {
    const existingProfile = window.xurmaAdminBridge.getProfile();
    if (existingProfile) {
      window.xurmaSyncSuperAdminUI(existingProfile);
    }
  }
})();
