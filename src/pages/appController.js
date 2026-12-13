/* Legacy behavior controller retained during page-by-page extraction. */
import { requireTurnstileToken, resetTurnstile } from "../core/turnstile.js";
import { supabase as bundledSupabase } from "../core/supabase.js";
import { createIcons, icons } from "lucide";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";
import { enqueueMutation, getMutationOutbox, ackMutation } from "../core/storage.js";
import { exchangeSnapshot, toIqdMinor, multiplyMinor, minorToNumber, subtractMinor } from "../core/accounting.js";

window.lucide = {
  createIcons: (options = {}) => createIcons({
    icons,
    root: options.root || document
  })
};
(() => {
  const IRAQ_TIME_ZONE = "Asia/Baghdad";
  function parseIraqDateInput(dateInput) {
    if (dateInput instanceof Date) return new Date(dateInput.getTime());
    if (typeof dateInput === "string") {
      const value = dateInput.trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return new Date(`${value}T12:00:00Z`);
      }
      if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(value)) {
        const normalized = value.replace(" ", "T");
        return /(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(normalized)
          ? new Date(normalized)
          : new Date(`${normalized}Z`);
      }
    }
    return new Date(dateInput);
  }

  function parseUtcTimestamp(dateInput) {
    if (typeof dateInput === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
      return new Date(`${dateInput.trim()}T00:00:00Z`);
    }
    return parseIraqDateInput(dateInput);
  }

  function getIraqNow() {
    return new Date();
  }

  function getIraqDateString(dateInput = new Date()) {
    const date = parseIraqDateInput(dateInput);
    if (Number.isNaN(date.getTime())) return "";
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: IRAQ_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(date);
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${values.year}-${values.month}-${values.day}`;
  }

  function formatIraqDateTime(dateInput) {
    const date = parseIraqDateInput(dateInput);
    if (Number.isNaN(date.getTime())) return "—";
    return new Intl.DateTimeFormat(getIntlLocale(), {
      timeZone: IRAQ_TIME_ZONE,
      dateStyle: "medium",
      timeStyle: "short",
      hour12: true
    }).format(date);
  }

  function formatIraqDate(dateInput) {
    const date = parseIraqDateInput(dateInput);
    if (Number.isNaN(date.getTime())) return "—";
    return new Intl.DateTimeFormat(getIntlLocale(), {
      timeZone: IRAQ_TIME_ZONE,
      dateStyle: "medium"
    }).format(date);
  }

  function formatIraqTime(dateInput) {
    const date = parseIraqDateInput(dateInput);
    if (Number.isNaN(date.getTime())) return "—";
    return new Intl.DateTimeFormat(getIntlLocale(), {
      timeZone: IRAQ_TIME_ZONE,
      timeStyle: "short",
      hour12: true
    }).format(date);
  }

  function formatIraqDateOrDateTime(dateInput) {
    const value = typeof dateInput === "string" ? dateInput.trim() : "";
    return /^\d{4}-\d{2}-\d{2}[T ]/.test(value)
      ? formatIraqDateTime(value)
      : formatIraqDate(dateInput);
  }

  function getIraqCalendarDate(value) {
    const text = String(value || "");
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
    return getIraqDateString(value);
  }

  window.getIraqNow = getIraqNow;
  window.getIraqDateString = getIraqDateString;
  window.formatIraqDateTime = formatIraqDateTime;
  window.formatIraqDate = formatIraqDate;
  window.formatIraqTime = formatIraqTime;

  const STORAGE_KEY = "xurma-sale-onboarding-complete";
  const supabaseClient = bundledSupabase;
  let currentAuthUser = null;
  let currentAuthProfile = null;
  let cloudAccountReady = false;
  let activeSupabaseSession = false;
  let staffCloudOwnerId = "";
  let suppressStaffAuthStateChange = false;
  let subscriptionBlocked = false;
  let authInitializationPending = false;
  let splashTransitionPending = false;
  let startupSplashSkipped = false;
  let passwordRecoveryActive = false;
  let pendingRecoveryEmail = "";
  let activeSession = { role: "owner", name: "خاوەن کار" };
  let crossTabChannel = null;
  try {
    if ("BroadcastChannel" in window) {
      crossTabChannel = new BroadcastChannel("xurma-sale-security");
      crossTabChannel.addEventListener("message", (event) => {
        if (!event.data || !["logout", "lock", "account-switch"].includes(event.data.type)) return;
        wipeDeviceForAccountChange(false);
        window.location.reload();
      });
    }
  } catch (error) {
    console.error("XURMA SALE cross-tab security channel unavailable:", error);
  }
  window.addEventListener("storage", (event) => {
    if (event.key === "xurma_security_event") {
      wipeDeviceForAccountChange(false);
      window.location.reload();
    }
  });

  function clearEmployeeManagementInputs() {
    const nameInput = document.querySelector("#staff-name");
    const passwordInput = document.querySelector("#staff-password");
    const loginNameInput = document.querySelector("#staff-login-name");
    const loginPasswordInput = document.querySelector("#staff-login-password");
    if (nameInput) nameInput.value = "";
    if (passwordInput) passwordInput.value = "";
    if (loginNameInput) loginNameInput.value = "";
    if (loginPasswordInput) loginPasswordInput.value = "";
    document.querySelectorAll("[data-staff-permission]").forEach((input) => {
      input.checked = input.dataset.staffPermission === "pos";
    });
    const saveButton = document.querySelector("#staff-save");
    if (saveButton) saveButton.textContent = "زیادکردنی کارمەند";
    const cancelButton = document.querySelector("#staff-cancel-edit");
    if (cancelButton) cancelButton.hidden = true;
  }

  async function wipeDeviceForAccountChange(broadcast = true) {
    clearEmployeeManagementInputs();
    if (typeof window.resetStaffEditor === "function") window.resetStaffEditor();
    activeSession = { role: "owner", name: "خاوەن کار" };
    try {
      sessionStorage.clear();
    } catch {}
    try {
      const preserved = {
        lang: localStorage.getItem("lang"),
        theme: localStorage.getItem("theme"),
        activeStoreId: localStorage.getItem("activeStoreId")
      };
      const keys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)).filter(Boolean);
      keys.forEach((key) => {
        if (!["lang", "theme", "activeStoreId"].includes(key)) localStorage.removeItem(key);
      });
      Object.entries(preserved).forEach(([key, value]) => {
        if (value !== null) localStorage.setItem(key, value);
      });
    } catch {}
    const databaseNames = ["xurma_sale_db", "xurma-sale-local-mirror", "xurma-sale-pending-images"];
    try {
      if (indexedDB.databases) {
        const databases = await indexedDB.databases();
        databases.forEach((database) => {
          if (database.name) databaseNames.push(database.name);
        });
      }
    } catch {}
    await Promise.all(Array.from(new Set(databaseNames)).map((name) => new Promise((resolve) => {
      let request;
      try {
        request = indexedDB.deleteDatabase(name);
      } catch {
        resolve();
        return;
      }
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
      request.onblocked = () => resolve();
    })));
    if (broadcast) {
      const event = { type: "account-switch", at: Date.now() };
      try {
        crossTabChannel?.postMessage(event);
      } catch {}
      try {
        localStorage.setItem("xurma_security_event", JSON.stringify(event));
        localStorage.removeItem("xurma_security_event");
      } catch {}
    }
  }
  const staffPermissionByScreen = {
    pos: "pos",
    customers: "customers",
    customerDetails: "customers",
    expenses: "expenses",
    debts: "debts",
    installments: "installments"
  };
  const staffScreenOrder = ["pos", "customers", "expenses", "debts", "installments"];
  const nonStoreScreens = new Set(["splash", "language", "onboarding", "survey", "login", "signup", "verifyOtp", "resetPassword"]);
  function canActiveSessionOpenScreen(name) {
    if (activeSession.role !== "staff") return true;
    const permission = staffPermissionByScreen[name];
    return Boolean(permission && activeSession.permissions && activeSession.permissions[permission] === true);
  }
  function firstPermittedStaffScreen() {
    const screen = staffScreenOrder.find((name) => canActiveSessionOpenScreen(name));
    return screen || "login";
  }
  function effectiveCloudUserId() {
    return staffCloudOwnerId || currentAuthUser?.id || "";
  }
  function getActiveCloudOwnerId() {
    if (staffCloudOwnerId) return staffCloudOwnerId;
    if (currentAuthUser?.id && /^[0-9a-f-]{36}$/i.test(currentAuthUser.id)) {
      return currentAuthUser.id;
    }
    return "";
  }
  function getStaffDisplayName(row) {
    return String(
      row?.name ||
      row?.full_name ||
      row?.staff_name ||
      row?.username ||
      row?.display_name ||
      ""
    ).trim();
  }
  function isStaffRowActive(row) {
    return Boolean(
      row &&
      row.active !== false &&
      row.is_active !== false &&
      row.status !== "inactive"
    );
  }
  function readTerminalStaffSession() {
    try {
      const parsed = JSON.parse(sessionStorage.getItem("xurma_terminal_staff_session") || "null");
      if (!parsed || parsed.role !== "staff" || typeof parsed.name !== "string") return null;
      return {
        role: "staff",
        id: typeof parsed.id === "string" ? parsed.id : "",
        staffId: typeof parsed.id === "string" ? parsed.id : "",
        name: parsed.name,
        permissions: parsed.permissions && typeof parsed.permissions === "object" ? { ...parsed.permissions } : {}
      };
    } catch (error) {
      console.error("XURMA SALE terminal staff session could not be restored:", error);
      return null;
    }
  }
  async function resolveStaffOwnerForUser(user) {
    if (!supabaseClient || !user) return null;
    const metadata = user.user_metadata && typeof user.user_metadata === "object"
      ? user.user_metadata
      : {};
    const appMetadata = user.app_metadata && typeof user.app_metadata === "object"
      ? user.app_metadata
      : {};
    const likelyStaff = metadata.role === "staff" ||
      appMetadata.role === "staff";
    try {
      const { data, error } = await supabaseClient
        .from("staff_members")
        .select("*")
        .eq("auth_user_id", user.id)
        .maybeSingle();
      if (error) {
        console.error("XURMA SALE staff owner lookup failed:", error);
        return likelyStaff && typeof metadata.owner_id === "string" ? metadata.owner_id : null;
      }
      if (data?.owner_id && isStaffRowActive(data)) {
        staffCloudOwnerId = data.owner_id;
        activeSession = {
          role: "staff",
          staffId: data.id,
          name: getStaffDisplayName(data),
          permissions: data.permissions || {}
        };
        return data.owner_id;
      }
    } catch (error) {
      console.error("XURMA SALE staff owner lookup threw:", error);
    }
    return likelyStaff && typeof metadata.owner_id === "string" ? metadata.owner_id : null;
  }
  const authenticatedScreens = new Set([
    "dashboard", "addProduct", "customers", "customerDetails", "installments", "debts",
    "categories", "purchases", "safe", "expenses", "lowStock", "expiredItems", "wastedItems",
    "deliveryCities", "storeSettings", "activities", "tutorials", "inventory", "pos",
    "sales", "reports", "backup", "appLanguage", "appSettings"
  ]);
  const desktopShellScreens = new Set([
    ...authenticatedScreens, "subscriptions", "onlineStore", "faq", "feedback", "terms", "aboutApp", "aboutDev"
  ]);
  const I18N = {
    ku: {
      copy_store_link: "کۆپیکردنی بەستەری فرۆشگا",
      home: "سەرەکی", pos: "فرۆشتن (POS)", inventory: "کۆگا", sales: "فرۆشتنەکان", reports: "ڕاپۆرتەکان",
      backup: "پاراستنی داتاکان لە فەوتان", language: "زمانی بەرنامە", settings: "ڕێکخستنەکان",
      faq: "پرسیارە باوەکان", feedback: "پێشنیار", share: "ناردن بۆ هاوڕێیان",
      terms: "مەرج و یاساکانی بەکارهێنان", about: "دەربارەی بەرنامە", developers: "دەربارەی گەشەپێدەران",
      plan: "بەشداری پلانێک بکە", planCopy: "تایبەتمەندی زیاتر بە دەست بهێنە",
      replay: "پیشاندانەوەی پێشەکی ئەپ", languageLabel: "زمانی بەرنامە",
      daily: "بەڕێوەبردنی ڕۆژانە", notifications: "ئاگادارییەکان", store: "فرۆشگای ئۆنلاین دروست بکە",
      corePages: "پەڕە سەرەکییەکان", planSystem: "پلان و سیستەم", infoSupport: "زانیاری و پاڵپشتی",
      activeStore: "فرۆشگای چالاک", owner: "خاوەن کار", staff: "کارمەند", switchUser: "گۆڕینی بەکارهێنەر",
      logout: "چوونەدەرەوە", login: "چوونەژوورەوە", posReview: "پێداچوونەوە بە فرۆشتن",
      cashSale: "فرۆشتنی نەقد", debtSale: "فرۆشتنی قەرز", chooseLanguage: "زمان هەڵبژێرە",
      languageIntro: "زمانی دڵخوازت هەڵبژێرە بۆ بەکارهێنانی XURMA SALE.",
      continue: "بەردەوامبوون", skip: "بازدانەوە", email: "ئیمەیڵ", password: "وشەی نهێنی",
      loginWelcome: "بەخێربێیتەوە", loginPrompt: "بۆ بەڕێوەبردنی فرۆشگاکەت بچۆ ژوورەوە.",
      forgotPassword: "وشەی نهێنیت لەبیر کردووە؟", noAccount: "هەژمارت نییە؟ هەژمارێکی نوێ دروست بکە",
      signupPrompt: "هەژمارێک دروست بکە بۆ بەڕێوەبردنی فرۆشگاکەت.", signupIntro: "زانیارییەکانی خوارەوە پڕبکەرەوە بۆ بەردەوامبوون.",
      haveAccount: "هەژمارت هەیە؟ بچۆ ژوورەوە", storeAccount: "هەژماری فرۆشگاکەت",
      createAccountTitle: "هەژمارێکی نوێ دروست بکە", shopName: "ناوی دوکان / پڕۆژە", businessType: "جۆری کار / پیشە",
      professionName: "ناوی پیشە / کارەکەت", phone: "ژمارە مۆبایل",
      businessTypeExample: "نموونە: مارکێت، مۆبایل، پۆشاک، خزمەتگوزاری...",
      professionExample: "نموونە: فرۆشگای خۆراک، چاککردنەوەی مۆبایل، دیزاینەر...",
      kurdish: "کوردی", centralKurdish: "کوردیی ناوەندی", unitedKingdom: "شانشینی یەکگرتوو",
      arabic: "العربية", iraq: "عێراق",
      register: "دروستکردنی هەژمار", close: "داخستن", okay: "باشە",
      customers: "کڕیارەکان", installments: "قیستەکان", debts: "قەرزەکان", expenses: "خەرجییەکان",
      safe: "قاسە", categories: "هاوپۆلەکان", purchases: "کڕینەکان", employees: "کارمەندەکان",
      quickServices: "خزمەتگوزارییە خێراکان", inventoryWatch: "چاودێری کۆگا", moreFrom: "زیاتر لە XURMA",
      toolsSettings: "ئامراز و ڕێکخستنەکان", storeSettings: "ڕێکخستنی فرۆشگا",
      activities: "چالاکییەکان", tutorials: "فێرکارییەکان", addProduct: "زیادکردنی کاڵا",
      category: "هاوپۆل", lowStock: "کاڵا کەمبووەکان", expiredProducts: "کاڵا بەسەرچووەکان",
      wastedProducts: "کاڵا بەفیڕۆچووەکان", deliveryCities: "شارەکانی گەیاندن",
      new: "نوێ", storeEverywhere: "فرۆشگاکەت، لە هەموو شوێنێک",
      createStore: "دروستکردنی فرۆشگا", growBusiness: "بزنسەکەت گەورەترە و پێویستت بە سیستەمە؟",
      proAvailable: "بەڕێوەبەری زیرەک XURMA PRO بە گونجاوترین نرخ بەردەستە",
      moreInformation: "بینینی زانیاری زیاتر", debtFeature: "قەرزەکان", detailedReport: "ڕاپۆرتی ورد",
      onlineOffline: "ئۆنلاین و ئۆفلاین", purchasesSuppliers: "کڕین و دابینکەر و مەندوب",
      cashRevenue: "کۆی فرۆشی نەقدی", cashProfit: "کۆی قازانجی فرۆشی نەقدی",
      financeSummary: "پوختەی دارایی فرۆشگاکەت", invoices: "پسوولەکان",
      last30Days: "کۆتا 30 ڕۆژ", currencyDinar: "دینار",
      expenseActionCopy: "تۆمارکردن و جۆرەکانی خەرجی",
      sectionOne: "٠١", sectionTwo: "٠٢", sectionThree: "٠٣",
      allTime: "هەموو کات", today: "ئەمڕۆ", thisWeek: "ئەم هەفتەیە", thisMonth: "ئەم مانگە",
      lastMonth: "مانگی ڕابردوو", thisYear: "ئەم ساڵە", customRange: "ماوەیەکی دیاریکراو",
      reportType: "جۆری ڕاپۆرت", date: "بەروار", fromDate: "لە بەرواری", toDate: "تا بەرواری",
      allPayments: "هەمووی", cash: "نەقد", credit: "قەرز", installmentPayments: "قیستەکان",
      reportCategories: "ڕاپۆرتی هاوپۆلەکان", reportProducts: "ڕاپۆرتی کاڵاکان",
      reportCustomers: "ڕاپۆرتی کڕیارەکان", annualReport: "ڕاپۆرتی ساڵانە",
      reportInstallments: "ڕاپۆرتی قیستەکان", taxReport: "ڕاپۆرتی باج",
      soldProductCount: "ژمارەی کاڵای فرۆشراو", soldProductValue: "نرخی فرۆشراوەکان",
      grossProfit: "قازانجی گشتی پێش خەرجی", wasteLoss: "زیانی کاڵای بەفیڕۆچوو",
      totalExpenses: "کۆی خەرجییەکان", netProfit: "قازانجی خاوێن دوای خەرجی",
      expenseByCategory: "خەرجییەکان بە جۆر", categoryReport: "ڕاپۆرتی هاوپۆلەکان",
      print: "چاپکردن", search: "گەڕان", searchProducts: "گەڕان لە کاڵاکان",
      searchSales: "گەڕان لە فرۆشتنەکان", searchCustomer: "دۆزینەوەی کڕیار",
      searchDebtor: "دۆزینەوەی قەرزدار", searchInstallment: "دۆزینەوەی قیست",
      searchExpenses: "گەڕان لە خەرجییەکان", searchByBarcode: "گەڕان بە بارکۆد",
      barcodeScan: "سکانکردنی بارکۆد", closeCamera: "داخستنی کامێرا",
      selectCustomer: "هەڵبژاردنی کڕیار", customerName: "ناوی کڕیار",
      findCustomers: "گەڕان بۆ کڕیارەکان", removeCustomer: "لابردنی کڕیار",
      loadMore: "زیاتر پیشان بدە", addMore: "+ زیادکردن",
      dateSales: "بەرواری فرۆشتن", expenseType: "جۆر",
      expenseToday: "کۆی خەرجی ئەمڕۆ", expenseMonth: "کۆی خەرجی ئەم مانگە",
      expensesOverall: "کۆی گشتی خەرجییەکان", safeBalance: "کۆی پارەی قاسە",
      depositMoney: "+ پارە دانان", withdrawMoney: "− پارە ڕاکێشان",
      transactionHistory: "مێژووی مامەڵەکان", repayment: "پارە دانان",
      debtors: "قەرزدارەکان", debtHistory: "مێژووی قەرزەکان",
      installmentDue: "کاتی قیست", customerDetails: "وردەکاری کڕیار",
      customerInfo: "زانیاریەکان", delivery: "گەیاندن", noProductsFound: "هیچ کاڵایەک نەدۆزرایەوە",
      noTransactions: "هیچ مامەڵەیەکی قاسە نییە", languageKurdish: "کوردی",
      resetPasswordTitle: "دانانی وشەی نهێنی نوێ",
      authShowcaseTitle: "سیستەمی زیرەکی بەڕێوەبردنی فرۆش و کۆگا",
      darkMode: "دۆخی تاریک", biometric: "بایۆمەتری", autoBackup: "باکئەپی ئۆتۆماتیکی ڕۆژانە",
      feedbackSubject: "سەردێڕی پێشنیار", feedbackMessage: "پێشنیارەکەت",
      send: "ناردن", chooseLanguagePrompt: "زمان هەڵبژێرە",
      barcodeLookup: "گەڕان بە بارکۆد", barcodeLabels: "چاپکردنی لیبڵی بارکۆد",
      editProduct: "دەستکاریکردنی کاڵا", receiptSale: "پسووڵەی فرۆشتن",
      invoiceDetails: "وردەکاری پسووڵە", addNewCustomer: "زیادکردنی کڕیارێکی نوێ",
      quickProduct: "زیادکردنی کاڵای خێرا", addProductTitle: "زیادکردنی کاڵا",
      customerReport: "ڕاپۆرتی کڕیار", installmentType: "جۆری قیست",
      filterSort: "پاڵاوتن و ڕیزکردن", filterDebts: "پاڵاوتن و ڕیزکردنی قەرزەکان",
      debtCustomer: "قەرزی کڕیار", addCustomerDebt: "زیادکردنی قەرزی کڕیار",
      collectInstallment: "وەرگرتنی قیست", installmentReceipt: "وەسڵی وەرگرتنی قیست",
      previousDaySummary: "پوختەی حیساباتی ڕۆژی ڕابردوو",
      verifyCode: "پشتڕاستکردنەوەی کۆد", resetPassword: "گەڕاندنەوەی وشەی نهێنی",
      expenseRegister: "تۆمارکردنی خەرجی", manageExpenseTypes: "بەڕێوەبردنی جۆرەکانی خەرجی",
      expenseCategoryAdd: "+ جۆری خەرجی", expenseAdd: "+ تۆمارکردنی خەرجی",
      purchaseRegister: "تۆمارکردنی کڕین", supplierPayment: "پارەدان بە دابینکەر",
      addSupplier: "زیادکردنی دابینکەر", addStoreAccount: "زیادکردنی هەژمارێکی نوێ",
      restock: "زیادکردنی کۆگا", chooseTransaction: "جۆری مامەڵە هەڵبژێرە",
      importCsv: "زیادکردنی کاڵا لە فایلی CSV", planRequired: "بۆ کردنەوەی ئەم بەشە بەشداری پلانێک بکە",
      masterDeletePassword: "پاسوۆردی سڕینەوە", deleteAccountPermanently: "سڕینەوەی هەژمار بە یەکجاری",
      storeBackupHeadline: "پاراستنی داتاکان لە گۆگڵ درایڤ",
      backupHeadline: "باکئەپ و گەڕاندنەوەی داتاکان",
      backupConnect: "پەیوەستکردن", localBackupDownload: "دابەزاندنی فایلی باکئەپ (Export Backup)",
      localBackupChoose: "هەڵبژاردنی فایل لەسەر ئامێر",
      feedbackTitle: "سەردێڕی پێشنیار", feedbackWrite: "تکایە پێشنیارەکەت بنووسە",
      aboutContact: "پەیوەندیمان بکە لە ڕێگەی", socialMedia: "ئێمە لە سۆشیاڵ میدیا",
      legalHeading: "مەرج و یاساکانی XURMA SALE", privacyHeading: "پاراستنی تایبەتمەندی",
      backupResponsibility: "بەرپرسیاری باکئەپ", licenseUsage: "مۆڵەت و بەکارهێنان",
      updates: "نوێکارییەکان", aboutVersion: "وەشان",
      edit: "دەستکاری", delete: "سڕینەوە", update: "نوێکردنەوە",
      returned: "گەڕێندراوەتەوە", transactionSummary: "پوختەی مامەڵەکان",
      printStatement: "چاپکردنی کەشف حساب", receiveDebt: "وەرگرتنی قەرز",
      addDebt: "زیادکردنی قەرز", deleteTransaction: "سڕینەوەی مامەڵە",
      paySupplier: "پارەدان بە دابینکەر",
      appTitle: "XURMA SALE - سیستەمی فرۆشتن",
      authShowcaseCopy: "هەموو ئامرازەکانی فرۆشگاکەت لە یەک شوێنی خێرا و ئاساندا.",
      fastSales: "خێرایی لە فرۆشتن", offlineOperation: "کارکردن بێ ئینتەرنێت",
      profitStaffControl: "کۆنترۆڵی قازانج و کارمەندان",
      smartManagementTagline: "بەڕێوەبردنی زیرەک، هەموو ڕۆژێک",
      systemAdmin: "بەڕێوەبەری سیستەم", trialPlan: "٧ ڕۆژ تاقیکردنەوە",
      freePlan: "پلانی سەرەتایی", monthlyPlan: "پلانی مانگانە",
      semiannualPlan: "پلانی ٦ مانگی", annualPlan: "پلانی ساڵانە",
      daysRemaining: "ڕۆژ ماوە", startDate: "دەستپێک", endDate: "کۆتایی",
      changePlan: "گۆڕینی پلان، پلانی ئێستا", planActivated: "لەم ئامێرەدا چالاک کرا",
      planChanged: "پلان گۆڕدرا بۆ",
      lastBackup: "دوایین باکئەپ", backupNotYet: "هێشتا باکئەپ نەکراوە",
      syncSaving: "هاوکات دەکرێت...", syncSaved: "هاوکات کرا",
      syncOffline: "ئۆفلاین - پاشەکەوتکرا لە ئامێرەکە", syncError: "هاوکاتکردن سەرکەوتوو نەبوو",
      retailSale: "فرۆشی تاک", wholesaleSale: "فرۆشی کۆمەڵ",
      itemCount: "کاڵاکان", itemsAdded: "کاڵا زیادکراوەکان", stock: "کۆگا",
      discount: "داشکاندن", tax: "باج", subtotal: "کۆی کاڵاکان",
      grandTotal: "کۆی گشتی", quantity: "دانە", decreaseQuantity: "کەمکردنەوەی دانە",
      price: "نرخ", unit: "دانە", remaining: "ماوە",
      increaseQuantity: "زیادکردنی دانە", removeItem: "لابردنی کاڵا",
      cartEmpty: "سەبەتەکە بەتاڵە", chooseCustomerForCredit: "بۆ فرۆشتنی قەرز، کڕیارێک هەڵبژێرە.",
      completeAndPrint: "تەواوکردنی فرۆشتن و پرینت", backToCart: "گەڕانەوە بۆ سەبەتە",
      profit: "قازانج", deposit: "پارە دانان", withdraw: "پارە ڕاکێشان",
      invoiceNumber: "ژمارە", employee: "کارمەند", product: "کاڵا",
      lineTotal: "کۆی نرخ", totalProducts: "کۆی کاڵاکان",
      payment: "پارەدان", unknownCustomer: "کڕیاری نەناسراو",
      inventorySearch: "گەڕان لە کاڵاکان", searchSalesPlaceholder: "دەتوانیت بە بارکۆدی کاڵای فرۆشراو بگەڕێیت...",
      barcodeInputHint: "تکایە کلیک لێرە بکە و کاڵاکانت بە بارکۆد سکانەر سکان...",
      noBarcodeProduct: "کاڵایەک بەو بارکۆدە نەدۆزرایەوە.",
      receiptNumber: "ژمارەی وەسڵ", paymentDate: "بەرواری پارەدان",
      itemContract: "ناوی کاڵا / گرێبەست", installmentTotal: "کۆی گشتی نرخی قیست",
      receivedOnReceipt: "بڕی پارەی وەرگیراو لەم وەسڵەدا",
      paidSoFar: "کۆی گشتی پارەدراو تا ئێستا", remainingInstallment: "بڕی قیستی ماوە لەسەر کڕیار",
      nextInstallment: "بەرواری قیستی داهاتوو", completed: "تەواو بووە",
      active: "چالاک", note: "تێبینی", noPaymentRecorded: "هیچ پارەدانێک تۆمار نەکراوە",
      installmentStatement: "کەشفی قیست", customerPhone: "ژمارەی مۆبایل",
      status: "دۆخ", totalInstallment: "کۆی گشتی قیست",
      receivedTotal: "کۆی پارەی وەرگیراو", installmentBalance: "بڕی قیستی ماوە",
      paymentReceipts: "وەسڵەکانی پارەدان", remainingAfterPayment: "ماوە دوای پارەدان",
      legalTerms: "مەرجەکانی بەکارهێنان", privacyPolicy: "سیاسەتی تایبەتمەندی",
      refundPolicy: "سیاسەتی گەڕاندنەوە",
      languageChanged: "زمان گۆڕدرا بۆ", languageUnsupported: "زمانی هەڵبژێردراو پشتگیری ناکرێت.",
      languageSaveError: "زمان پاشەکەوت نەکرا. دووبارە هەوڵ بدە."
    },
    en: {
      copy_store_link: "Copy Store Link",
      home: "Home", pos: "Point of Sale", inventory: "Inventory", sales: "Sales", reports: "Reports",
      backup: "Backup & Restore", language: "App Language", settings: "Settings",
      faq: "Frequently Asked Questions", feedback: "Feedback", share: "Share with Friends",
      terms: "Terms of Use", about: "About the App", developers: "About the Developers",
      plan: "Choose a Plan", planCopy: "Unlock more features",
      replay: "Replay App Introduction", languageLabel: "App Language",
      daily: "Daily Management", notifications: "Alerts", store: "Create an Online Store",
      corePages: "Main Pages", planSystem: "Plans & System", infoSupport: "Information & Support",
      activeStore: "Active Store", owner: "Owner", staff: "Staff", switchUser: "Switch User",
      logout: "Log Out", login: "Log In", posReview: "Review Sale",
      cashSale: "Cash Sale", debtSale: "Debt Sale", chooseLanguage: "Choose a Language",
      languageIntro: "Choose your preferred language to use XURMA SALE.",
      continue: "Continue", skip: "Skip", email: "Email", password: "Password",
      loginWelcome: "Welcome back", loginPrompt: "Log in to manage your store.",
      forgotPassword: "Forgot your password?", noAccount: "Don't have an account? Create one",
      signupPrompt: "Create an account to manage your store.", signupIntro: "Complete the information below to continue.",
      haveAccount: "Already have an account? Log in", storeAccount: "Your Store Account",
      createAccountTitle: "Create a New Account", shopName: "Store / Project Name", businessType: "Business Type",
      professionName: "Business / Profession Name", phone: "Phone Number",
      businessTypeExample: "Example: market, mobile, clothing, services...",
      professionExample: "Example: grocery store, mobile repair, designer...",
      kurdish: "Kurdish", centralKurdish: "Central Kurdish", unitedKingdom: "United Kingdom",
      arabic: "Arabic", iraq: "Iraq",
      register: "Create Account", close: "Close", okay: "OK",
      customers: "Customers", installments: "Installments", debts: "Debts", expenses: "Expenses",
      safe: "Cash Drawer", categories: "Categories", purchases: "Purchases", employees: "Staff",
      quickServices: "Quick Services", inventoryWatch: "Inventory Monitoring", moreFrom: "More from XURMA",
      toolsSettings: "Tools & Settings", storeSettings: "Store Settings",
      activities: "Activity Log", tutorials: "Tutorials", addProduct: "Add Product",
      category: "Category", lowStock: "Low Stock", expiredProducts: "Expired Products",
      wastedProducts: "Wasted Products", deliveryCities: "Delivery Cities",
      new: "New", storeEverywhere: "Your store, everywhere",
      createStore: "Create Store", growBusiness: "Growing your business? You need a system.",
      proAvailable: "XURMA PRO smart management is available at an affordable price.",
      moreInformation: "Learn More", debtFeature: "Debts", detailedReport: "Detailed Reports",
      onlineOffline: "Online & Offline", purchasesSuppliers: "Purchases, Suppliers & Agents",
      cashRevenue: "Total Cash Sales", cashProfit: "Total Cash Sales Profit",
      financeSummary: "Your Store Financial Summary", invoices: "Invoices",
      last30Days: "Last 30 Days", currencyDinar: "IQD",
      expenseActionCopy: "Record and Manage Expense Categories",
      sectionOne: "01", sectionTwo: "02", sectionThree: "03",
      allTime: "All Time", today: "Today", thisWeek: "This Week", thisMonth: "This Month",
      lastMonth: "Last Month", thisYear: "This Year", customRange: "Custom Range",
      reportType: "Report Type", date: "Date", fromDate: "From Date", toDate: "To Date",
      allPayments: "All", cash: "Cash", credit: "Credit", installmentPayments: "Installments",
      reportCategories: "Category Report", reportProducts: "Product Report",
      reportCustomers: "Customer Report", annualReport: "Annual Report",
      reportInstallments: "Installment Report", taxReport: "Tax Report",
      soldProductCount: "Products Sold", soldProductValue: "Sales Revenue",
      grossProfit: "Gross Profit Before Expenses", wasteLoss: "Loss from Wasted Products",
      totalExpenses: "Total Expenses", netProfit: "Net Profit After Expenses",
      expenseByCategory: "Expenses by Category", categoryReport: "Category Report",
      print: "Print", search: "Search", searchProducts: "Search Products",
      searchSales: "Search Sales", searchCustomer: "Find a Customer",
      searchDebtor: "Find a Debtor", searchInstallment: "Find an Installment",
      searchExpenses: "Search Expenses", searchByBarcode: "Search by Barcode",
      barcodeScan: "Scan Barcode", closeCamera: "Close Camera",
      selectCustomer: "Select Customer", customerName: "Customer Name",
      findCustomers: "Search Customers", removeCustomer: "Remove Customer",
      loadMore: "Show More", addMore: "+ Add",
      dateSales: "Sales Date", expenseType: "Category",
      expenseToday: "Today's Expenses", expenseMonth: "This Month's Expenses",
      expensesOverall: "Total Expenses", safeBalance: "Cash Drawer Balance",
      depositMoney: "+ Deposit", withdrawMoney: "− Withdraw",
      transactionHistory: "Transaction History", repayment: "Deposit",
      debtors: "Debtors", debtHistory: "Debt History",
      installmentDue: "Due Installments", customerDetails: "Customer Details",
      customerInfo: "Information", delivery: "Delivery", noProductsFound: "No products found",
      noTransactions: "No cash drawer transactions", languageKurdish: "Kurdish",
      resetPasswordTitle: "Set a New Password",
      authShowcaseTitle: "Smart Sales & Inventory Management System",
      darkMode: "Dark Mode", biometric: "Biometrics", autoBackup: "Daily Automatic Backup",
      feedbackSubject: "Suggestion Title", feedbackMessage: "Your Suggestion",
      send: "Send", chooseLanguagePrompt: "Choose a Language",
      barcodeLookup: "Search by Barcode", barcodeLabels: "Print Barcode Labels",
      editProduct: "Edit Product", receiptSale: "Sales Receipt",
      invoiceDetails: "Invoice Details", addNewCustomer: "Add a New Customer",
      quickProduct: "Add Quick Product", addProductTitle: "Add Product",
      customerReport: "Customer Report", installmentType: "Installment Type",
      filterSort: "Filter & Sort", filterDebts: "Filter and Sort Debts",
      debtCustomer: "Customer Debt", addCustomerDebt: "Add Customer Debt",
      collectInstallment: "Collect Installment", installmentReceipt: "Installment Receipt",
      previousDaySummary: "Previous Day Summary",
      verifyCode: "Verify Code", resetPassword: "Reset Password",
      expenseRegister: "Record Expense", manageExpenseTypes: "Manage Expense Categories",
      expenseCategoryAdd: "+ Expense Category", expenseAdd: "+ Record Expense",
      purchaseRegister: "Record Purchase", supplierPayment: "Pay Supplier",
      addSupplier: "Add Supplier", addStoreAccount: "Add a New Account",
      restock: "Restock Inventory", chooseTransaction: "Choose Transaction Type",
      importCsv: "Import Products from CSV", planRequired: "Choose a plan to open this section",
      masterDeletePassword: "Master Delete Password", deleteAccountPermanently: "Permanently Delete Account",
      storeBackupHeadline: "Protect Data with Google Drive",
      backupHeadline: "Back Up and Restore Data",
      backupConnect: "Connect", localBackupDownload: "Download Backup File (Export Backup)",
      localBackupChoose: "Choose database file locally",
      feedbackTitle: "Suggestion Title", feedbackWrite: "Please write your suggestion",
      aboutContact: "Contact Us", socialMedia: "Find Us on Social Media",
      legalHeading: "XURMA SALE Terms of Use", privacyHeading: "Privacy Protection",
      backupResponsibility: "Backup Responsibility", licenseUsage: "License and Usage",
      updates: "Updates", aboutVersion: "Version",
      edit: "Edit", delete: "Delete", update: "Update",
      returned: "Returned", transactionSummary: "Transaction Summary",
      printStatement: "Print Statement", receiveDebt: "Collect Debt",
      addDebt: "Add Debt", deleteTransaction: "Delete Transaction",
      paySupplier: "Pay Supplier",
      appTitle: "XURMA SALE - Sales System",
      authShowcaseCopy: "All your store tools in one fast, easy-to-use workspace.",
      fastSales: "Fast Checkout", offlineOperation: "Works Offline",
      profitStaffControl: "Profit & Staff Controls",
      smartManagementTagline: "Smart Management, Every Day",
      systemAdmin: "System Administrator", trialPlan: "7-Day Trial",
      freePlan: "Free Plan", monthlyPlan: "Monthly Plan",
      semiannualPlan: "6-Month Plan", annualPlan: "Annual Plan",
      daysRemaining: "days remaining", startDate: "Start", endDate: "End",
      changePlan: "Change plan, current plan", planActivated: "activated on this device",
      planChanged: "Plan changed to",
      lastBackup: "Last Backup", backupNotYet: "No backup yet",
      syncSaving: "Syncing...", syncSaved: "Synced",
      syncOffline: "Offline - saved on this device", syncError: "Sync failed",
      retailSale: "Retail Sale", wholesaleSale: "Wholesale Sale",
      itemCount: "Items", itemsAdded: "Items in Cart", stock: "Stock",
      discount: "Discount", tax: "Tax", subtotal: "Subtotal",
      grandTotal: "Total", quantity: "Quantity", decreaseQuantity: "Decrease quantity",
      price: "Price", unit: "items", remaining: "Remaining",
      increaseQuantity: "Increase quantity", removeItem: "Remove item",
      cartEmpty: "Your cart is empty", chooseCustomerForCredit: "Select a customer for a credit sale.",
      completeAndPrint: "Complete Sale & Print", backToCart: "Back to Cart",
      profit: "Profit", deposit: "Deposit", withdraw: "Withdraw",
      invoiceNumber: "Number", employee: "Staff", product: "Product",
      lineTotal: "Line Total", totalProducts: "Products Total",
      payment: "Payment", unknownCustomer: "Unspecified Customer",
      inventorySearch: "Search Products", searchSalesPlaceholder: "Search sales by the barcode of a sold product...",
      barcodeInputHint: "Click here, then scan products with your barcode scanner...",
      noBarcodeProduct: "No product found for that barcode.",
      receiptNumber: "Receipt Number", paymentDate: "Payment Date",
      itemContract: "Product / Contract", installmentTotal: "Total Installment Price",
      receivedOnReceipt: "Amount Received on This Receipt",
      paidSoFar: "Total Paid to Date", remainingInstallment: "Remaining Installment Balance",
      nextInstallment: "Next Installment Date", completed: "Completed",
      active: "Active", note: "Note", noPaymentRecorded: "No payments recorded",
      installmentStatement: "Installment Statement", customerPhone: "Phone Number",
      status: "Status", totalInstallment: "Total Installments",
      receivedTotal: "Total Received", installmentBalance: "Remaining Balance",
      paymentReceipts: "Payment Receipts", remainingAfterPayment: "Balance After Payment",
      legalTerms: "Terms of Use", privacyPolicy: "Privacy Policy",
      refundPolicy: "Refund Policy",
      languageChanged: "Language changed to", languageUnsupported: "That language is not supported.",
      languageSaveError: "Could not save the language. Please try again."
    },
    ar: {
      copy_store_link: "نسخ رابط المتجر",
      home: "الرئيسية", pos: "نقطة البيع", inventory: "المخزون", sales: "المبيعات", reports: "التقارير",
      backup: "النسخ الاحتياطي والاستعادة", language: "لغة التطبيق", settings: "الإعدادات",
      faq: "الأسئلة الشائعة", feedback: "اقتراح", share: "شارك مع الأصدقاء",
      terms: "شروط الاستخدام", about: "حول التطبيق", developers: "حول المطورين",
      plan: "اختر خطة", planCopy: "احصل على المزيد من الميزات",
      replay: "إعادة مقدمة التطبيق", languageLabel: "لغة التطبيق",
      daily: "الإدارة اليومية", notifications: "التنبيهات", store: "أنشئ متجرك الإلكتروني",
      corePages: "الصفحات الرئيسية", planSystem: "الخطط والنظام", infoSupport: "المعلومات والدعم",
      activeStore: "المتجر النشط", owner: "المالك", staff: "الموظف", switchUser: "تبديل المستخدم",
      logout: "تسجيل الخروج", login: "تسجيل الدخول", posReview: "مراجعة البيع",
      cashSale: "بيع نقدي", debtSale: "بيع آجل", chooseLanguage: "اختر اللغة",
      languageIntro: "اختر لغتك المفضلة لاستخدام XURMA SALE.",
      continue: "متابعة", skip: "تخطي", email: "البريد الإلكتروني", password: "كلمة المرور",
      loginWelcome: "مرحباً بعودتك", loginPrompt: "سجّل الدخول لإدارة متجرك.",
      forgotPassword: "هل نسيت كلمة المرور؟", noAccount: "ليس لديك حساب؟ أنشئ حساباً",
      signupPrompt: "أنشئ حساباً لإدارة متجرك.", signupIntro: "أكمل المعلومات أدناه للمتابعة.",
      haveAccount: "لديك حساب؟ سجّل الدخول", storeAccount: "حساب متجرك",
      createAccountTitle: "إنشاء حساب جديد", shopName: "اسم المتجر / المشروع", businessType: "نوع النشاط",
      professionName: "اسم المهنة / العمل", phone: "رقم الهاتف",
      businessTypeExample: "مثال: متجر، هواتف، ملابس، خدمات...",
      professionExample: "مثال: متجر مواد غذائية، صيانة هواتف، تصميم...",
      kurdish: "الكردية", centralKurdish: "الكردية المركزية", unitedKingdom: "المملكة المتحدة",
      arabic: "العربية", iraq: "العراق",
      register: "إنشاء حساب", close: "إغلاق", okay: "حسناً",
      customers: "العملاء", installments: "الأقساط", debts: "الديون", expenses: "المصروفات",
      safe: "الصندوق", categories: "الفئات", purchases: "المشتريات", employees: "الموظفون",
      quickServices: "الخدمات السريعة", inventoryWatch: "مراقبة المخزون", moreFrom: "المزيد من XURMA",
      toolsSettings: "الأدوات والإعدادات", storeSettings: "إعدادات المتجر",
      activities: "سجل النشاط", tutorials: "الدروس التعليمية", addProduct: "إضافة منتج",
      category: "الفئة", lowStock: "مخزون منخفض", expiredProducts: "منتجات منتهية الصلاحية",
      wastedProducts: "منتجات تالفة", deliveryCities: "مدن التوصيل",
      new: "جديد", storeEverywhere: "متجرك في كل مكان",
      createStore: "إنشاء متجر", growBusiness: "هل ينمو عملك؟ أنت بحاجة إلى نظام.",
      proAvailable: "إدارة XURMA PRO الذكية متاحة بسعر مناسب.",
      moreInformation: "معرفة المزيد", debtFeature: "الديون", detailedReport: "تقارير مفصلة",
      onlineOffline: "متصل وغير متصل", purchasesSuppliers: "المشتريات والموردون والوكلاء",
      cashRevenue: "إجمالي المبيعات النقدية", cashProfit: "إجمالي ربح المبيعات النقدية",
      financeSummary: "الملخص المالي لمتجرك", invoices: "الفواتير",
      last30Days: "آخر 30 يوماً", currencyDinar: "دينار",
      expenseActionCopy: "تسجيل المصروفات وإدارة فئاتها",
      sectionOne: "٠١", sectionTwo: "٠٢", sectionThree: "٠٣",
      allTime: "كل الوقت", today: "اليوم", thisWeek: "هذا الأسبوع", thisMonth: "هذا الشهر",
      lastMonth: "الشهر الماضي", thisYear: "هذا العام", customRange: "فترة مخصصة",
      reportType: "نوع التقرير", date: "التاريخ", fromDate: "من تاريخ", toDate: "إلى تاريخ",
      allPayments: "الكل", cash: "نقداً", credit: "آجل", installmentPayments: "الأقساط",
      reportCategories: "تقرير الفئات", reportProducts: "تقرير المنتجات",
      reportCustomers: "تقرير العملاء", annualReport: "التقرير السنوي",
      reportInstallments: "تقرير الأقساط", taxReport: "تقرير الضرائب",
      soldProductCount: "عدد المنتجات المباعة", soldProductValue: "قيمة المبيعات",
      grossProfit: "إجمالي الربح قبل المصروفات", wasteLoss: "خسارة المنتجات التالفة",
      totalExpenses: "إجمالي المصروفات", netProfit: "صافي الربح بعد المصروفات",
      expenseByCategory: "المصروفات حسب الفئة", categoryReport: "تقرير الفئات",
      print: "طباعة", search: "بحث", searchProducts: "البحث عن المنتجات",
      searchSales: "البحث في المبيعات", searchCustomer: "البحث عن عميل",
      searchDebtor: "البحث عن مدين", searchInstallment: "البحث عن قسط",
      searchExpenses: "البحث في المصروفات", searchByBarcode: "البحث بالباركود",
      barcodeScan: "مسح الباركود", closeCamera: "إغلاق الكاميرا",
      selectCustomer: "اختيار عميل", customerName: "اسم العميل",
      findCustomers: "البحث عن العملاء", removeCustomer: "إزالة العميل",
      loadMore: "عرض المزيد", addMore: "+ إضافة",
      dateSales: "تاريخ البيع", expenseType: "الفئة",
      expenseToday: "مصروفات اليوم", expenseMonth: "مصروفات هذا الشهر",
      expensesOverall: "إجمالي المصروفات", safeBalance: "رصيد الصندوق",
      depositMoney: "+ إيداع", withdrawMoney: "− سحب",
      transactionHistory: "سجل المعاملات", repayment: "إيداع",
      debtors: "المدينون", debtHistory: "سجل الديون",
      installmentDue: "الأقساط المستحقة", customerDetails: "تفاصيل العميل",
      customerInfo: "المعلومات", delivery: "التوصيل", noProductsFound: "لم يتم العثور على منتجات",
      noTransactions: "لا توجد معاملات في الصندوق", languageKurdish: "الكردية",
      resetPasswordTitle: "إنشاء كلمة مرور جديدة",
      authShowcaseTitle: "نظام ذكي لإدارة المبيعات والمخزون",
      darkMode: "الوضع الداكن", biometric: "القياسات الحيوية", autoBackup: "نسخ احتياطي يومي تلقائي",
      feedbackSubject: "عنوان الاقتراح", feedbackMessage: "اقتراحك",
      send: "إرسال", chooseLanguagePrompt: "اختر اللغة",
      barcodeLookup: "البحث بالباركود", barcodeLabels: "طباعة ملصقات الباركود",
      editProduct: "تعديل المنتج", receiptSale: "إيصال البيع",
      invoiceDetails: "تفاصيل الفاتورة", addNewCustomer: "إضافة عميل جديد",
      quickProduct: "إضافة منتج سريع", addProductTitle: "إضافة منتج",
      customerReport: "تقرير العملاء", installmentType: "نوع القسط",
      filterSort: "تصفية وترتيب", filterDebts: "تصفية وترتيب الديون",
      debtCustomer: "دين العميل", addCustomerDebt: "إضافة دين للعميل",
      collectInstallment: "استلام القسط", installmentReceipt: "إيصال القسط",
      previousDaySummary: "ملخص حساب اليوم السابق",
      verifyCode: "التحقق من الرمز", resetPassword: "استعادة كلمة المرور",
      expenseRegister: "تسجيل مصروف", manageExpenseTypes: "إدارة فئات المصروفات",
      expenseCategoryAdd: "+ فئة مصروف", expenseAdd: "+ تسجيل مصروف",
      purchaseRegister: "تسجيل عملية شراء", supplierPayment: "الدفع للمورد",
      addSupplier: "إضافة مورد", addStoreAccount: "إضافة حساب جديد",
      restock: "إضافة مخزون", chooseTransaction: "اختر نوع المعاملة",
      importCsv: "استيراد المنتجات من CSV", planRequired: "اشترك في خطة لفتح هذا القسم",
      masterDeletePassword: "كلمة مرور الحذف الرئيسية", deleteAccountPermanently: "حذف الحساب نهائياً",
      storeBackupHeadline: "حماية البيانات عبر Google Drive",
      backupHeadline: "نسخ البيانات احتياطياً واستعادتها",
      backupConnect: "اتصال", localBackupDownload: "تنزيل ملف النسخة الاحتياطية",
      localBackupChoose: "اختر ملف قاعدة البيانات من الجهاز",
      feedbackTitle: "عنوان الاقتراح", feedbackWrite: "يرجى كتابة اقتراحك",
      aboutContact: "اتصل بنا", socialMedia: "تابعنا على وسائل التواصل",
      legalHeading: "شروط استخدام XURMA SALE", privacyHeading: "حماية الخصوصية",
      backupResponsibility: "مسؤولية النسخ الاحتياطي", licenseUsage: "الترخيص والاستخدام",
      updates: "التحديثات", aboutVersion: "الإصدار",
      edit: "تعديل", delete: "حذف", update: "تحديث",
      returned: "تم الإرجاع", transactionSummary: "ملخص المعاملات",
      printStatement: "طباعة كشف الحساب", receiveDebt: "تحصيل الدين",
      addDebt: "إضافة دين", deleteTransaction: "حذف المعاملة",
      paySupplier: "الدفع للمورد",
      appTitle: "XURMA SALE - نظام المبيعات",
      authShowcaseCopy: "كل أدوات متجرك في مساحة عمل سريعة وسهلة الاستخدام.",
      fastSales: "بيع سريع", offlineOperation: "يعمل دون اتصال بالإنترنت",
      profitStaffControl: "التحكم في الأرباح والموظفين",
      smartManagementTagline: "إدارة ذكية كل يوم",
      systemAdmin: "مدير النظام", trialPlan: "تجربة لمدة 7 أيام",
      freePlan: "الخطة المجانية", monthlyPlan: "الخطة الشهرية",
      semiannualPlan: "خطة 6 أشهر", annualPlan: "الخطة السنوية",
      daysRemaining: "يوماً متبقياً", startDate: "البداية", endDate: "النهاية",
      changePlan: "تغيير الخطة، الخطة الحالية", planActivated: "تم تفعيلها على هذا الجهاز",
      planChanged: "تم تغيير الخطة إلى",
      lastBackup: "آخر نسخة احتياطية", backupNotYet: "لم يتم إنشاء نسخة احتياطية بعد",
      syncSaving: "جارٍ المزامنة...", syncSaved: "تمت المزامنة",
      syncOffline: "غير متصل - محفوظ على هذا الجهاز", syncError: "فشلت المزامنة",
      retailSale: "بيع بالتجزئة", wholesaleSale: "بيع بالجملة",
      itemCount: "منتجات", itemsAdded: "المنتجات في السلة", stock: "المخزون",
      discount: "الخصم", tax: "الضريبة", subtotal: "المجموع الفرعي",
      grandTotal: "الإجمالي", quantity: "الكمية", decreaseQuantity: "تقليل الكمية",
      price: "السعر", unit: "منتجات", remaining: "المتبقي",
      increaseQuantity: "زيادة الكمية", removeItem: "إزالة المنتج",
      cartEmpty: "السلة فارغة", chooseCustomerForCredit: "اختر عميلاً للبيع بالدين.",
      completeAndPrint: "إتمام البيع والطباعة", backToCart: "العودة إلى السلة",
      profit: "الربح", deposit: "إيداع", withdraw: "سحب",
      invoiceNumber: "الرقم", employee: "الموظف", product: "المنتج",
      lineTotal: "الإجمالي", totalProducts: "إجمالي المنتجات",
      payment: "الدفع", unknownCustomer: "عميل غير محدد",
      inventorySearch: "البحث عن المنتجات", searchSalesPlaceholder: "ابحث في المبيعات برمز المنتج المباع...",
      barcodeInputHint: "انقر هنا ثم امسح المنتجات باستخدام قارئ الباركود...",
      noBarcodeProduct: "لم يتم العثور على منتج بهذا الباركود.",
      receiptNumber: "رقم الإيصال", paymentDate: "تاريخ الدفع",
      itemContract: "المنتج / العقد", installmentTotal: "إجمالي سعر الأقساط",
      receivedOnReceipt: "المبلغ المستلم في هذا الإيصال",
      paidSoFar: "إجمالي المدفوع حتى الآن", remainingInstallment: "رصيد الأقساط المتبقي",
      nextInstallment: "موعد القسط التالي", completed: "مكتمل",
      active: "نشط", note: "ملاحظة", noPaymentRecorded: "لم يتم تسجيل أي دفعات",
      installmentStatement: "كشف الأقساط", customerPhone: "رقم الهاتف",
      status: "الحالة", totalInstallment: "إجمالي الأقساط",
      receivedTotal: "إجمالي المستلم", installmentBalance: "الرصيد المتبقي",
      paymentReceipts: "إيصالات الدفع", remainingAfterPayment: "المتبقي بعد الدفع",
      legalTerms: "شروط الاستخدام", privacyPolicy: "سياسة الخصوصية",
      refundPolicy: "سياسة الاسترداد",
      languageChanged: "تم تغيير اللغة إلى", languageUnsupported: "هذه اللغة غير مدعومة.",
      languageSaveError: "تعذر حفظ اللغة. حاول مرة أخرى."
    }
  };
  const translationKeyByText = new Map();
  const supplementalTextTranslations = [
    ["پێویستت بە ئینتەرنێت نییە", "No Internet Required", "لا حاجة إلى الإنترنت"],
    ["بەرنامەکە ئۆفلاینە و پێویستی بە ئینتەرنێت نییە بۆ بەکارهێنان", "The app works offline and does not require an internet connection.", "يعمل التطبيق دون اتصال ولا يحتاج إلى الإنترنت للاستخدام."],
    ["زیاتر لە هەژمارێک و دراوێک", "Multiple Accounts and Currencies", "أكثر من حساب وعملة"],
    ["لە بەرنامەکەدا دەتوانیت زیاتر لە هەژمارێک و دراوێکت بەکاربهێنیت و ڕاپۆرتی فرۆشتن و قازانجی کاڵاکانت ببینیت", "Use multiple accounts and currencies, and review sales and product profit reports.", "يمكنك استخدام أكثر من حساب وعملة، ومراجعة تقارير المبيعات وأرباح المنتجات."],
    ["فرۆشگای ئۆنلاین", "Online Store", "متجر إلكتروني"],
    ["دەتوانیت فرۆشگاکەت بکەیت بە لینکێک و بڵاوی بکەیتەوە لە سۆشیال میدیاکانتدا وەک ئەوەی وێبسایتێکی تایبەت بە خۆت هەبێت بۆ فرۆشتنی کاڵاکانت", "Turn your store into a shareable link for social media, like having your own website to sell products.", "حوّل متجرك إلى رابط لمشاركته على وسائل التواصل، كأن لديك موقعك الخاص لبيع منتجاتك."],
    ["ئاگادارکردنەوەی قیستەکان", "Installment Reminders", "تذكيرات الأقساط"],
    ["دەتوانیت کاڵا بە قیست بفرۆشیت و مانگانە لە کاتی پارەدانی قیستەکاندا بەرنامەکە ئاگادارت دەکاتەوە", "Sell products in installments and receive monthly reminders when payments are due.", "يمكنك بيع المنتجات بالتقسيط وتلقي تذكيرات شهرية عند استحقاق الدفعات."],
    ["داتاکانت پارێزراون", "Your Data Is Protected", "بياناتك محمية"],
    ["داتاکانت لەسەر ئامێرەکەت و لە هەوری XURMA SALE هەڵدەگیرێن بۆ ئەوەی لە ئامێری جیاوازەکان دەستت پێیان بگات؛ هەمیشە باکئەپێکی زیاتر هەڵبگرە.", "Your data is stored on your device and in the XURMA SALE cloud so you can access it across devices. Keep an additional backup.", "تُحفظ بياناتك على جهازك وفي سحابة XURMA SALE لتتمكن من الوصول إليها من أجهزة مختلفة. احتفظ بنسخة احتياطية إضافية."],
    ["داتاکانت لەسەر ئامێرەکەت و لە هەوری XURMA SALE هەڵدەگیرێن بۆ ئەوەی لە ئامێرە جیاوازەکان دەستت پێیان بگات؛ هەمیشە باکئەپێکی زیاتر هەڵگرە.", "Your data is stored on your device and in the XURMA SALE cloud so you can access it across devices. Keep an additional backup.", "تُحفظ بياناتك على جهازك وفي سحابة XURMA SALE لتتمكن من الوصول إليها من أجهزة مختلفة. احتفظ بنسخة احتياطية إضافية."],
    ["دەستپێکردن", "Get Started", "ابدأ الآن"],
    ["دواتر", "Next", "التالي"],
    ["بازدانەوە", "Skip", "تخطي"],
    ["ئەزموونێکی تایبەت و پارێزراو", "A private and secure experience", "تجربة خاصة وآمنة"],
    ["ڕێکخستنی سەرەتایی", "Initial Setup", "الإعداد الأولي"],
    ["وەڵامی نزیکترین بۆ خۆت هەڵبژێرە", "Choose the answer that best describes you", "اختر الإجابة الأقرب إليك"],
    ["ناردن", "Submit", "إرسال"],
    ["هۆکاری سەرەکیت بۆ بەکارهێنانی ئەپی فرۆشگاکەم XURMA SALE چییە؟", "What is your main reason for using XURMA SALE?", "ما السبب الرئيسي لاستخدامك XURMA SALE؟"],
    ["بۆ زانینی ڕێژەی فرۆش و قازانجم", "To track my sales and profit", "لمتابعة مبيعاتي وأرباحي"],
    ["بۆ دروستکردنی وەسڵ بە خێرایی بۆ کڕیارەکانم", "To quickly create receipts for my customers", "لإنشاء إيصالات لعملائي بسرعة"],
    ["بۆ دروستکردنی فرۆشگایەکی ئۆنلاینی هاوشێوەی وێبسایتێک", "To create an online store like a website", "لإنشاء متجر إلكتروني يشبه موقعاً على الإنترنت"],
    ["بۆ تۆمارکردنی قیستەکانم", "To record my installments", "لتسجيل الأقساط"],
    ["هۆکارێکی تر", "Another reason", "سبب آخر"],
    ["بە نزیکەیی چەند کاڵات هەیە و دەتەوێت لە ئەپەکەدا داخڵی بکەیت؟", "About how many products do you want to add to the app?", "كم منتجاً تقريباً تريد إضافته إلى التطبيق؟"],
    ["کەمتر لە 100 کاڵا", "Fewer than 100 products", "أقل من 100 منتج"],
    ["100-500 کاڵا", "100–500 products", "100–500 منتج"],
    ["500-1000 کاڵا", "500–1,000 products", "500–1,000 منتج"],
    ["1000-2000 کاڵا", "1,000–2,000 products", "1,000–2,000 منتج"],
    ["زیاتر لە 2000 کاڵا", "More than 2,000 products", "أكثر من 2,000 منتج"],
    ["تا ئێستا چۆن فرۆش و قازانج و کۆگاکەت بەڕێوە بردووە؟", "How have you managed sales, profit, and inventory so far?", "كيف أدرت المبيعات والأرباح والمخزون حتى الآن؟"],
    ["بە بەکارهێنانی بەرنامەی مۆبایلی تر", "Using another mobile app", "باستخدام تطبيق هاتف آخر"],
    ["سیستەمی کاشێری و بەڕێوەبردنم هەبووە", "I used a cashier and management system", "استخدمت نظاماً لإدارة المبيعات والصندوق"],
    ["دەفتەرم بەکارهێناوە", "I used a notebook", "استخدمت دفتراً"],
    ["تا ئێستا فرۆش و قازانجم تۆمار نەکردووە", "I have not recorded sales or profit yet", "لم أسجل المبيعات أو الأرباح بعد"],
    ["بە ڕێگایەکی تر", "Another way", "بطريقة أخرى"],
    ["چۆن دەربارەی ئەپی XURMA SALE بیست و داتبەزاند؟", "How did you hear about and download XURMA SALE?", "كيف سمعت عن تطبيق XURMA SALE وقمت بتنزيله؟"],
    ["لە ڕێگەی ڤیدیۆیەکی تیکتۆکەوە", "Through a TikTok video", "من خلال مقطع على تيك توك"],
    ["لە لایەن هاوڕێیەک یان هاوپیشەیەکەمەوە بۆیان پێشنیار کردم", "A friend or colleague recommended it to me", "نصحني به صديق أو زميل"],
    ["لە ڕێگەی سۆشیال میدیاکانی ترەوە وەک (فەیسبووک، ئینستاگرام، یوتوب هتد..)", "Through other social media, such as Facebook, Instagram, or YouTube", "من خلال وسائل تواصل أخرى مثل فيسبوك أو إنستغرام أو يوتيوب"],
    ["بەکارهێنەری یەکێک لە بەرنامەکانی ترمانم و لەوێوە بینیم", "I used another app and discovered it there", "استخدمت تطبيقاً آخر واكتشفت التطبيق من خلاله"],
    ["ئێمە فیدباکەکانتان بە گرنگ وەردەگرین و بەکاریدەهێنین بۆ باشترکردنی ئەپەکەمان. داتاکانتان لای ئێمە سەلامەتن و تەنها بۆ دابینکردنی ئەزموونێکی باشتر بۆتان بەکاردەهێنرێت.", "We value your feedback and use it to improve the app. Your data is kept secure and used only to provide a better experience.", "نقدّر ملاحظاتك ونستخدمها لتحسين التطبيق. بياناتك آمنة لدينا ولا تُستخدم إلا لتوفير تجربة أفضل."],
    ["پاراستنی هەژمار", "Account Security", "أمان الحساب"],
    ["وشەی نهێنییەکی نوێ و بەهێز دابنێ پێش چوونە ناو هەژمارەکەت.", "Set a new, strong password before signing in to your account.", "أنشئ كلمة مرور جديدة وقوية قبل تسجيل الدخول إلى حسابك."],
    ["وشەی نهێنی نوێ", "New Password", "كلمة مرور جديدة"],
    ["دووبارەکردنەوەی وشەی نهێنی", "Confirm Password", "تأكيد كلمة المرور"],
    ["پاشەکەوتکردنی وشەی نهێنی", "Save Password", "حفظ كلمة المرور"],
    ["پاشگەزبوونەوە و گەڕانەوە بۆ چوونەژوورەوە", "Cancel and return to Log In", "إلغاء والعودة إلى تسجيل الدخول"],
    ["داتاکانت لە فەوتان بپارێزە لە ڕێگەی خەزن کردنی لە گۆگڵ درایڤی خۆتدا", "Protect your data by backing it up to your Google Drive.", "احمِ بياناتك بنسخها احتياطياً إلى Google Drive الخاص بك."],
    ["کۆپییەکی JSON لە داتاکانی ئەپەکەت دابەزێنە، یان فایلێکی باکئەپ هەڵبژێرە بۆ گەڕاندنەوە.", "Download a JSON copy of your app data or choose a backup file to restore.", "نزّل نسخة JSON من بيانات التطبيق أو اختر ملفاً احتياطياً لاستعادته."],
    ["پاشەکەوتکردنی هەڵبژاردەی پاراستنی بایۆمەتری", "Save biometric security preference", "حفظ تفضيل الحماية البيومترية"],
    ["هەڵبژاردەکەت لەسەر ئەم ئامێرە پاشەکەوت دەبێت", "Your preference is saved on this device.", "يُحفظ تفضيلك على هذا الجهاز."],
    ["شاردنەوەی وێنەی ئەو کاڵایانەی سایزی وێنەکەیان زۆرە لە پەڕەی ئایتمەکان بۆ پێرفۆرمانسێکی باشتر", "Hide large product images on item pages for better performance.", "أخفِ صور المنتجات الكبيرة في صفحات العناصر لتحسين الأداء."],
    ["ڕاپۆرتی پەڕەی سەرەکی", "Dashboard Report", "تقرير لوحة التحكم"],
    ["جۆری ڕاپۆرتی پەڕەی سەرەکی", "Dashboard Report Type", "نوع تقرير لوحة التحكم"],
    ["هەژماری هەور", "Cloud Account", "الحساب السحابي"],
    ["چۆن بتوانم داتاکانم بپارێزم لە فەوتان", "How can I protect my data from loss?", "كيف أحمي بياناتي من الفقدان؟"],
    ["لە بەشی پاراستنی داتا، فایلی باکئەپ دابەزێنە و لە شوێنێکی پارێزراودا هەڵیبگرە. دەتوانیت هەر کاتێک بە هەمان فایل داتاکانت بگەڕێنیتەوە.", "Download a backup file from Data Protection and keep it somewhere safe. You can restore your data later using that file.", "نزّل ملفاً احتياطياً من قسم حماية البيانات واحتفظ به في مكان آمن. يمكنك استعادة بياناتك لاحقاً باستخدام الملف نفسه."],
    ["ئایا دەتوانم زیاتر لە دراوێک یان هەژمارێک بەکاربهێنم؟", "Can I use more than one currency or account?", "هل يمكنني استخدام أكثر من عملة أو حساب؟"],
    ["بەڵێ، دەتوانیت لە لیستی هەژمارەکان هەژماری فرۆشگای نوێ زیاد بکەیت. هەر هەژمارێک داتای جیاوازی خۆی هەیە.", "Yes. Add another store account from the account list. Each account keeps its own data.", "نعم. أضف حساب متجر آخر من قائمة الحسابات. لكل حساب بياناته الخاصة."],
    ["قازانجی فرۆشتنی کاڵاکانم چۆن هەژمار دەکرێت؟", "How is product profit calculated?", "كيف يتم احتساب ربح المنتجات؟"],
    ["قازانج بە جیاوازی نرخی فرۆشتن و تێچووی کاڵای فرۆشراو، لەگەڵ داشکاندن و باجی تۆمارکراو، هەژمار دەکرێت.", "Profit is calculated from the difference between the selling price and product cost, including recorded discounts and tax.", "يُحسب الربح من الفرق بين سعر البيع وتكلفة المنتج، مع احتساب الخصومات والضرائب المسجلة."],
    ["ئایا ئێوە دەتوانن ببینن من چی و چەندە دەفرۆشم و قازانجم چەندە؟", "Can you see what I sell, how much I sell, or my profit?", "هل يمكنكم معرفة ما أبيع وكميته وأرباحي؟"],
    ["نەخێر. داتاکانت لە بیرگەی وێبگەڕی ئامێرەکەتدا هەڵدەگیرێن و بۆ ئێمە نانێردرێن.", "No. Your data is stored in your device's browser storage and is not sent to us.", "لا. تُحفظ بياناتك في مساحة تخزين المتصفح على جهازك ولا تُرسل إلينا."],
    ["دەتوانم لە مۆبایلێکدا زیاتر لە فرۆشگایەکم هەبێت؟", "Can I manage more than one store on one phone?", "هل يمكنني إدارة أكثر من متجر على هاتف واحد؟"],
    ["بەڵێ، لە هەژماری سەرەوە هەژماری نوێ زیاد بکە و بۆ هەر فرۆشگایەک داتای جیاواز بەکاربهێنە.", "Yes. Add another account from the account switcher; each store has separate data.", "نعم. أضف حساباً من قائمة تبديل الحسابات، فلكل متجر بيانات منفصلة."],
    ["ئایا ئەگەر باک ئەپ بکەم سەرجەم داتاکانی سەرجەم ئەکاونتەکان بە جارێک باک ئەپ دەبن؟", "Does a backup include data from all accounts?", "هل تتضمن النسخة الاحتياطية بيانات جميع الحسابات؟"],
    ["بەڵێ، باکئەپی تەواو زانیارییە خەزنکراوەکانی ئەم ئامێرە، لەوانە هەژمارەکان، دەگرێتەوە.", "Yes. A full backup includes the data stored on this device, including its accounts.", "نعم. تتضمن النسخة الكاملة البيانات المحفوظة على هذا الجهاز، بما فيها الحسابات."],
    ["لە چی کاتێکدا پێویستم بە ئینتەرنێت هەیە؟", "When do I need an internet connection?", "متى أحتاج إلى اتصال بالإنترنت؟"],
    ["بۆ کارکردنی بنەڕەتی و تۆمارکردنی فرۆشتن پێویستت بە ئینتەرنێت نییە. بۆ پەیوەندی و هەندێک خزمەتگوزاری دەرەکی پێویست دەبێت.", "You can use core features and record sales offline. Internet is needed for account access and some external services.", "يمكنك استخدام الوظائف الأساسية وتسجيل المبيعات دون إنترنت. يلزم الاتصال للدخول إلى الحساب وبعض الخدمات الخارجية."],
    ["ئایا دەتوانم بەرنامەکەم بە چەند مۆبایلێکەم بەکاربهێنم لە هەمان کاتدا؟", "Can I use the app on several phones at the same time?", "هل يمكنني استخدام التطبيق على عدة هواتف في الوقت نفسه؟"],
    ["داتاکان لەسەر هەر ئامێرێک بە جیاوازی هەڵدەگیرێن. بۆ گواستنەوە، باکئەپ لە ئامێری سەرچاوە بگرە و لە ئامێری تر بیگەڕێنەوە.", "Data is stored separately on each device. To transfer it, create a backup on the original device and restore it on the other one.", "تُحفظ البيانات بشكل منفصل على كل جهاز. لنقلها، أنشئ نسخة احتياطية على الجهاز الأصلي واستعدها على الجهاز الآخر."],
    ["ئایا چالاکیە ئەنجام دراوەکان بەردەوام لە بەرنامەکەدا دەمێنن؟", "Are completed activities kept in the app?", "هل تبقى الأنشطة المكتملة في التطبيق؟"],
    ["بەڵێ، چالاکییە تۆمارکراوەکان لە ئامێرەکەتدا دەمێنن تا کاتی پاککردنەوەی داتای وێبگەڕ یان گۆڕینی هەژمار.", "Yes. Recorded activities remain on your device until browser data is cleared or the account is changed.", "نعم. تبقى الأنشطة المسجلة على جهازك حتى مسح بيانات المتصفح أو تغيير الحساب."],
    ["من کارەکەم گەورەترە و پێویستم بەوەیە ئۆنلاین بێت و کڕین و هەموو وردەکاریەکی تیا بێت ، چی بکەم؟", "My business needs online features, purchasing, and more. What should I do?", "يحتاج عملي إلى ميزات عبر الإنترنت والمشتريات والمزيد. ماذا أفعل؟"],
    ["بۆ داواکارییە تایبەتەکان پەیوەندی بە XURMA DIGITAL بکە لە ژمارەی پەیوەندیی ناو بەشی دەربارەی گەشەپێدەران.", "For custom requirements, contact XURMA DIGITAL using the number in About the Developers.", "للطلبات الخاصة، تواصل مع XURMA DIGITAL عبر الرقم الموجود في قسم حول المطورين."],
    ["بە بەکارهێنانی XURMA SALE، تۆ بەرپرسیاری بەڕێوەبردن و پاراستنی زانیارییەکانی فرۆشگاکەت دەبیت. داتاکان لە بیرگەی ئامێرەکەتدا هەڵدەگیرێن و بۆ پاراستنیان بەکاپییەکی بەردەوام دابەزێنە و لە شوێنێکی پارێزراودا بیپارێزە.", "By using XURMA SALE, you are responsible for managing and protecting your store information. Data is stored on your device; download regular backups and keep them somewhere safe.", "باستخدام XURMA SALE، أنت مسؤول عن إدارة معلومات متجرك وحمايتها. تُحفظ البيانات على جهازك؛ نزّل نسخاً احتياطية بانتظام واحتفظ بها في مكان آمن."],
    ["زانیارییەکانی کاڵا، کڕیار، فرۆشتن و حسابەکان بۆ کارکردنی خێرا لە بیرگەی وێبگەڕەکەتدا هەڵدەگیرێن و کاتێک بە ئینتەرنێتەوە پەیوەستیت بۆ هەژماری هەوری تایبەت بە بەکارهێنەرەکەت هاوکات دەکرێن. کاتێک ئۆفلاین بیت، گۆڕانکارییەکان لەسەر ئامێرەکەت دەمێننەوە تا پەیوەندی بگەڕێتەوە. پاککردنەوەی داتای وێبگەڕ دەتوانێت کۆپی ناوخۆییەکە بسڕێتەوە؛ لەبەر ئەوە باکئەپێکی زیاتر هەڵبگرە.", "Product, customer, sales, and account data is stored in your browser for fast access and synced to your private cloud account when online. Offline changes remain on your device until connectivity returns. Clearing browser data may erase the local copy, so keep an additional backup.", "تُحفظ بيانات المنتجات والعملاء والمبيعات والحسابات في المتصفح للوصول السريع، وتتم مزامنتها مع حسابك السحابي الخاص عند الاتصال. تبقى التغييرات دون اتصال على جهازك حتى عودة الاتصال. قد يؤدي مسح بيانات المتصفح إلى حذف النسخة المحلية؛ لذلك احتفظ بنسخة احتياطية إضافية."],
    ["بەرنامەکە ئامرازی دابەزاندن و گەڕاندنەوەی فایلەکانی باکئەپ پێشکەش دەکات. پێش گەڕاندنەوە، دڵنیابە فایلەکە هی خۆتە و ناوەڕۆکەکەی دروستە؛ گەڕاندنەوە دەتوانێت داتای ئێستات بگۆڕێت.", "The app provides tools to download and restore backup files. Before restoring, make sure the file is yours and valid; restoration may replace current data.", "يوفر التطبيق أدوات لتنزيل ملفات النسخ الاحتياطية واستعادتها. قبل الاستعادة، تأكد من ملكية الملف وصحته؛ فقد تستبدل الاستعادة بياناتك الحالية."],
    ["ناو، نیشانە و دیزاینی XURMA SALE مافی بەکارهێنانیان بۆ ژینگەی XURMA SALE POS پارێزراوە. بەکارهێنەر نابێت بەرنامەکە بۆ تێکدانی داتا، هێرش، یان شکاندنی مافی کەسانی تر بەکاربهێنێت.", "The XURMA SALE name, marks, and design are protected. Do not use the app to damage data, attack systems, or violate others' rights.", "اسم XURMA SALE وعلاماته وتصميمه محمية. يُمنع استخدام التطبيق لإتلاف البيانات أو مهاجمة الأنظمة أو انتهاك حقوق الآخرين."],
    ["ئامراز و تایبەتمەندییەکان دەتوانن لە وەشانەکانی داهاتوودا نوێ بکرێنەوە. بەکارهێنانی بەرنامەکە بەردەوامە لەگەڵ پابەندبوون بە ئەم مەرجانە.", "Tools and features may change in future versions. Continued use of the app is subject to these terms.", "قد تتغير الأدوات والميزات في الإصدارات القادمة. ويخضع استمرار استخدام التطبيق لهذه الشروط."],
    ["وەشان 2.4.0", "Version 2.4.0", "الإصدار 2.4.0"],
    ["XURMA SALE سیستەمێکی فرۆشتنی ئۆفلاینە بۆ بەڕێوەبردنی کۆگا و فرۆشتن، چاودێریکردنی قازانج، قیست و قەرز، ئاگادارکردنەوەی کاڵا و پاراستنی داتا بە باکئەپێکی ناوخۆیی.", "XURMA SALE is an offline sales system for managing inventory and sales, tracking profit, installments, and debts, receiving product alerts, and protecting data with local backups.", "XURMA SALE نظام مبيعات يعمل دون اتصال لإدارة المخزون والمبيعات وتتبع الأرباح والأقساط والديون والتنبيهات وحماية البيانات بنسخ احتياطية محلية."],
    ["ستۆدیۆیەکی تایبەتمەندین لە دروستکردنی ئەپی مۆبایل، وێبسایت، سیستەمی داتابەیس، چارەسەری POS و دیزاینی UI/UX. ئامانجمان دروستکردنی چارەسەری دیجیتاڵی بەسوود و بەکارهێنانی ئاسانە.", "We specialize in mobile apps, websites, database systems, POS solutions, and UI/UX design. Our goal is to build useful, easy-to-use digital solutions.", "نحن متخصصون في تطبيقات الهاتف والمواقع وأنظمة قواعد البيانات وحلول نقاط البيع وتصميم واجهات وتجربة المستخدم. هدفنا بناء حلول رقمية مفيدة وسهلة الاستخدام."],
    ["فێرکاری بەشداریکردن", "Subscription Tutorial", "شرح الاشتراك"],
    ["زیاتر لە هەژمار و دراوێک بەکاربهێنە و فرۆشگای ئۆنلاینت دروست بکە", "Use multiple accounts and currencies and create your online store.", "استخدم عدة حسابات وعملات وأنشئ متجرك الإلكتروني."],
    ["بەشداری لە پلانەکان بکە و سوودمەند بە لە سەرجەم تایبەتمەندییەکان", "Subscribe to a plan and get access to all features.", "اشترك في خطة واستفد من جميع الميزات."],
    ["دەستپێک: —", "Starts: —", "البداية: —"],
    ["کۆتایی: —", "Ends: —", "النهاية: —"],
    ["بۆ نوێکردنەوەی بەشداری یان یارمەتی، پەیوەندیمان پێوە بکە.", "Contact us to renew your subscription or get help.", "تواصل معنا لتجديد اشتراكك أو للحصول على المساعدة."],
    ["١ مانگ", "1 month", "شهر واحد"],
    ["بەشە سەرەتاییەکان لەگەڵ قاسە، قەرز، قیست، کڕین و دابینکەر", "Core features plus cash drawer, debts, installments, purchasing, and suppliers.", "الميزات الأساسية إضافة إلى الصندوق والديون والأقساط والمشتريات والموردين."],
    ["پلانی شەش مانگی", "Six-Month Plan", "خطة ستة أشهر"],
    ["٦ مانگ", "6 months", "6 أشهر"],
    ["پاشەکەوتی زیاتر + هەموو تایبەتمەندییەکان، ئاگادارییەکان، فرۆشگای ئۆنلاین، گەیاندن، چالاکی و هەژماری زیاتر", "Greater savings + all features, alerts, online store, delivery, activity history, and additional accounts.", "توفير أكبر + جميع الميزات والتنبيهات والمتجر الإلكتروني والتوصيل وسجل النشاط والحسابات الإضافية."],
    ["١٢ مانگ", "12 months", "12 شهراً"],
    ["بەراوردی تایبەتمەندییەکان", "Feature Comparison", "مقارنة الميزات"],
    ["تایبەتمەندی", "Feature", "الميزة"],
    ["سەرەتایی", "Basic", "أساسي"],
    ["مانگانە", "Monthly", "شهري"],
    ["٦ مانگی / ساڵانە", "6-Month / Annual", "6 أشهر / سنوي"],
    ["فرۆشتن (POS) و فرۆشتنەکان", "Point of Sale and Sales", "نقطة البيع والمبيعات"],
    ["کۆگا، زیادکردنی کاڵا و هاوپۆل", "Inventory, products, and categories", "المخزون والمنتجات والفئات"],
    ["کڕیارەکان و ڕاپۆرتەکان", "Customers and reports", "العملاء والتقارير"],
    ["قاسە، قەرزەکان و قیستەکان", "Cash drawer, debts, and installments", "الصندوق والديون والأقساط"],
    ["کڕینەکان و دابینکەر", "Purchases and suppliers", "المشتريات والموردون"],
    ["ئاگادارییەکان (کەمبوو، بەسەرچوو، بەفیڕۆچوو)", "Alerts (low stock, expired, and wasted products)", "التنبيهات (نقص المخزون والمنتهي والتالف)"],
    ["فرۆشگای ئۆنلاین و شارەکانی گەیاندن", "Online store and delivery cities", "المتجر الإلكتروني ومدن التوصيل"],
    ["چالاکییەکان و هەژماری زیاتر", "Activity history and extra accounts", "سجل النشاط والحسابات الإضافية"],
    ["چۆن هەژمار و دراوی زیاتر بەکاربهێنم؟", "How can I use more accounts and currencies?", "كيف أستخدم حسابات وعملات إضافية؟"],
    ["لە پلانە شەش مانگی و ساڵانەکاندا دەتوانیت هەژماری فرۆشگای جیاواز زیاد بکەیت و دراوی هەر هەژمارێک دیاری بکەیت.", "With six-month and annual plans, you can add separate store accounts and choose a currency for each one.", "في الخطتين نصف السنوية والسنوية، يمكنك إضافة حسابات متاجر منفصلة واختيار عملة لكل حساب."],
    ["قازانجی فرۆشتن چۆن هەژمار دەکرێت؟", "How is sales profit calculated?", "كيف يتم احتساب أرباح المبيعات؟"],
    ["قازانج بە پێی نرخی فرۆشتن، تێچووی کاڵا، داشکاندن و باجی تۆمارکراو هەژمار دەکرێت.", "Profit is calculated using the selling price, product cost, and recorded discounts and tax.", "يُحسب الربح وفق سعر البيع وتكلفة المنتج والخصومات والضرائب المسجلة."],
    ["داتاکانی من لە کوێ هەڵدەگیرێن؟", "Where is my data stored?", "أين تُحفظ بياناتي؟"],
    ["داتاکانت لەسەر ئامێرەکەت دەمێننەوە. باکئەپەکەت بە شێوەیەکی بەردەوام دابەزێنە و لە شوێنێکی پارێزراودا هەڵیبگرە.", "Your data stays on your device. Download backups regularly and keep them somewhere safe.", "تبقى بياناتك على جهازك. نزّل نسخاً احتياطية بانتظام واحتفظ بها في مكان آمن."],
    ["بۆ بەشداریکردن لە پلانەکان پەیوەندیمان پێوە بکە", "Contact us to subscribe to a plan.", "تواصل معنا للاشتراك في إحدى الخطط."],
    ["پێشبینینی فرۆشگای ئۆنلاین", "Online Store Preview", "معاينة المتجر الإلكتروني"],
    ["فرۆشگاکەت", "Your Store", "متجرك"],
    ["لۆگۆی کۆمپانیا", "Company Logo", "شعار الشركة"],
    ["بەڕێوەبردنی کارمەندان و قوفڵی سڕینەوە", "Staff Management and Delete Lock", "إدارة الموظفين وقفل الحذف"],
    ["بۆ پاراستنی سڕینەوەی تۆمارەکان، پاسوۆردێکی تایبەت دابنێ. وشەی نهێنی بە شێوەی کۆدکراو هەڵدەگیرێت.", "Set a separate password to protect record deletion. The password is stored in encrypted form.", "عيّن كلمة مرور منفصلة لحماية حذف السجلات. تُحفظ كلمة المرور بصيغة مشفرة."],
    ["پاسوۆردی نوێ", "New Password", "كلمة مرور جديدة"],
    ["پاشەکەوتکردن", "Save", "حفظ"],
    ["لابردنی پاسوۆرد", "Remove Password", "إزالة كلمة المرور"],
    ["ناوی کارمەند", "Staff Name", "اسم الموظف"],
    ["یەکەم هەنگاو", "First Step", "الخطوة الأولى"],
    ["هەنگاوی ١ لە ٤", "Step 1 of 4", "الخطوة 1 من 4"],
    ["وشەی نهێنی / PIN", "Password / PIN", "كلمة المرور / PIN"],
    ["بۆ نوێکردنەوەی هەژمار، ئەم خانەیە بەتاڵ بهێڵەوە ئەگەر وشەی نهێنی ناگۆڕیت.", "Leave this field empty if you are not changing the password.", "اترك هذا الحقل فارغاً إذا لم تكن تريد تغيير كلمة المرور."],
    ["مۆڵەتەکانی کارمەند", "Staff Permissions", "صلاحيات الموظف"],
    ["زیادکردنی کارمەند", "Add Staff Member", "إضافة موظف"],
    ["پاشگەزبوونەوە", "Cancel", "إلغاء"],
    ["هێشتا هیچ کارمەندێک زیاد نەکراوە", "No staff members have been added yet", "لم تتم إضافة أي موظف بعد"],
    ["ناوی کۆمپانیا", "Company Name", "اسم الشركة"],
    ["ناونیشان", "Address", "العنوان"],
    ["ژ.مۆبایل", "Phone", "رقم الهاتف"],
    ["ژ.مۆبایلی 2", "Phone 2", "رقم الهاتف 2"],
    ["کورتەی کۆمپانیاکەت", "A short description of your company", "نبذة قصيرة عن شركتك"],
    ["چەند ڕۆژ پێش بەسەرچوون ئاگادارت بکاتەوە", "Notify me this many days before expiry", "أعلمني قبل انتهاء الصلاحية بهذا العدد من الأيام"],
    ["چەند کاڵات بمێنێت ئاگادارت بکاتەوە لە کەمبون", "Alert me when stock reaches this quantity", "نبّهني عندما يصل المخزون إلى هذه الكمية"],
    ["لینکی پەیجی فەیسبووکت بۆ فرۆشگا", "Your store's Facebook page link", "رابط صفحة متجرك على فيسبوك"],
    ["لینکی پەیجی ئینستاگرامت بۆ فرۆشگا", "Your store's Instagram page link", "رابط صفحة متجرك على إنستغرام"],
    ["لینکی پەیجی تیکتۆکت بۆ فرۆشگا", "Your store's TikTok page link", "رابط صفحة متجرك على تيك توك"],
    ["لینکی وێبسایتەکەت بۆ فرۆشگا", "Your store's website link", "رابط موقع متجرك"],
    ["پیشاندانی ژمارەی کاڵاکان لە فرۆشگا ئۆنلاینەکەت", "Show product quantities in your online store", "عرض كميات المنتجات في متجرك الإلكتروني"],
    ["پیشاندانی نرخی فرۆشی تاک لە فرۆشگای ئۆنلاین", "Show retail prices in the online store", "عرض أسعار التجزئة في المتجر الإلكتروني"],
    ["ڕێژەی باج (%)", "Tax Rate (%)", "نسبة الضريبة (%)"],
    ["ڕێژەی باج بنووسە وەک ڕێژەی سەدی (نموونە: 15 واتا 15%)", "Enter tax as a percentage (for example, 15 means 15%).", "أدخل الضريبة كنسبة مئوية (مثال: 15 تعني 15%)."],
    ["دراوی پیشاندان", "Display Currency", "عملة العرض"],
    ["دیناری عێراقی (IQD)", "Iraqi Dinar (IQD)", "الدينار العراقي (IQD)"],
    ["دۆلاری ئەمریکی (USD)", "US Dollar (USD)", "الدولار الأمريكي (USD)"],
    ["نرخی گۆڕینی ١ دۆلار بە دینار", "Exchange rate for 1 USD in dinars", "سعر صرف الدولار الواحد بالدينار"],
    ["بڕە پارە هەڵگیراوەکان ناگۆڕدرێن؛ تەنها بڕی پیشاندراو بە نرخی گۆڕین دەگۆڕێت.", "Stored amounts will not change; only displayed values use the exchange rate.", "لن تتغير المبالغ المحفوظة؛ يتغير المعروض فقط وفق سعر الصرف."],
    ["بارکۆد", "Barcode", "الباركود"],
    ["ژمارەی لیبڵ", "Number of Labels", "عدد الملصقات"],
    ["ناوی کاڵا", "Product Name", "اسم المنتج"],
    ["دانەی کۆگا", "Stock Quantity", "كمية المخزون"],
    ["تێچوو", "Cost", "التكلفة"],
    ["نرخی فرۆشتن", "Selling Price", "سعر البيع"],
    ["ناو *", "Name *", "الاسم *"],
    ["ژ.مۆبایل *", "Phone *", "رقم الهاتف *"],
    ["زیادکردن", "Add", "إضافة"],
    ["زیادکردن بۆ سەبەتە", "Add to Cart", "إضافة إلى السلة"],
    ["پێشکەوتوو", "Advanced", "متقدم"],
    ["خۆراک", "Groceries", "مواد غذائية"],
    ["خواردنەوە", "Beverages", "مشروبات"],
    ["جوانکاری", "Beauty", "العناية والجمال"],
    ["ئەلیکترۆنی", "Electronics", "إلكترونيات"],
    ["پۆشاک", "Clothing", "ملابس"],
    ["گشتی", "General", "عام"],
    ["قازانج: ٠ د.ع", "Profit: IQD 0", "الربح: 0 د.ع"],
    ["▾ وردەکاری زیاتر", "▾ More Details", "▾ تفاصيل أكثر"],
    ["نرخی جوملە", "Wholesale Price", "سعر الجملة"],
    ["یەکە", "Unit", "الوحدة"],
    ["کارتۆن", "Carton", "كرتون"],
    ["کیلۆ", "Kilogram", "كيلوغرام"],
    ["مەتر", "Meter", "متر"],
    ["کەمترین ئاگادارکردنەوەی کۆگا", "Low Stock Alert Threshold", "حد تنبيه انخفاض المخزون"],
    ["بەرواری بەسەرچوون", "Expiry Date", "تاريخ انتهاء الصلاحية"],
    ["دابینکەرەکان", "Suppliers", "الموردون"],
    ["زیادکردنی کاڵای بەفیڕۆچووەی نوێ", "Add Wasted Product", "إضافة منتج تالف"],
    ["کاڵا *", "Product *", "المنتج *"],
    ["گەڕان بۆ کاڵاکان", "Search Products", "البحث عن المنتجات"],
    ["دانەی کاڵا *", "Product Quantity *", "كمية المنتج *"],
    ["هۆکار", "Reason", "السبب"],
    ["زیادکردنی شار", "Add City", "إضافة مدينة"],
    ["ناوی شار", "City Name", "اسم المدينة"],
    ["نرخی گەیاندن", "Delivery Fee", "رسوم التوصيل"],
    ["زیادکردنی هاوپۆلێکی نوێ", "Add New Category", "إضافة فئة جديدة"],
    ["ناو", "Name", "الاسم"],
    ["دەستکاریکردنی هاوپۆل", "Edit Category", "تعديل الفئة"],
    ["هاوپۆلە لاوەکییەکان", "Subcategories", "الفئات الفرعية"],
    ["دابینکەر", "Supplier", "المورد"],
    ["کاڵای هەبوو (ئارەزوومەندانە)", "Existing Product (Optional)", "منتج موجود (اختياري)"],
    ["کاڵایەکی هەڵنەبژێردراو", "No product selected", "لم يتم اختيار منتج"],
    ["ناوی کاڵا / بابەت *", "Product / Item Name *", "اسم المنتج / العنصر *"],
    ["بڕی دانە *", "Quantity *", "الكمية *"],
    ["نرخی کڕینی یەکە *", "Unit Purchase Price *", "سعر شراء الوحدة *"],
    ["شێوازی پارەدان", "Payment Method", "طريقة الدفع"],
    ["بەروار *", "Date *", "التاريخ *"],
    ["بڕی پارەدان *", "Payment Amount *", "مبلغ الدفع *"],
    ["ناونیشانی خەرجی *", "Expense Title *", "عنوان المصروف *"],
    ["جۆری خەرجی *", "Expense Category *", "فئة المصروف *"],
    ["+ جۆری نوێ", "+ New Category", "+ فئة جديدة"],
    ["بڕی پارە *", "Amount *", "المبلغ *"],
    ["کەمکردنەوە لە باڵانسی قاسە", "Deduct from Cash Drawer Balance", "الخصم من رصيد الصندوق"],
    ["زیادکردنی جۆری خەرجی", "Add Expense Category", "إضافة فئة مصروف"],
    ["ناوی جۆر *", "Category Name *", "اسم الفئة *"],
    ["ئایکۆن (ئارەزوومەندانە)", "Icon (Optional)", "الأيقونة (اختياري)"],
    ["ڕەنگ", "Color", "اللون"],
    ["ناوی دابینکەر *", "Supplier Name *", "اسم المورد *"],
    ["ژمارە مۆبایل *", "Phone Number *", "رقم الهاتف *"],
    ["ناونیشان / کۆمپانیا", "Address / Company", "العنوان / الشركة"],
    ["ناوی هەژمار / فرۆشگا *", "Account / Store Name *", "اسم الحساب / المتجر *"],
    ["دراو *", "Currency *", "العملة *"],
    ["IQD - دیناری عێراقی", "IQD - Iraqi Dinar", "IQD - الدينار العراقي"],
    ["USD - دۆلاری ئەمریکی", "USD - US Dollar", "USD - الدولار الأمريكي"],
    ["دروستکردن", "Create", "إنشاء"],
    ["چەند دانە زیاد بکرێت؟ *", "How many units should be added? *", "كم وحدة تريد إضافتها؟ *"],
    ["تۆمارکردن وەک کڕینی نەقدی", "Record as a Cash Purchase", "تسجيلها كمشتريات نقدية"],
    ["بڕ *", "Quantity *", "الكمية *"],
    ["ڕیزبەندی کۆڵۆمی دروست بریتییە لە (بارکۆد، ناو، پۆل، نرخی کڕین، نرخی فرۆشتن، دانەی کاڵا لە کۆگا) پێویستە ئەمە پەیڕەو بکەیت.", "Use this exact column order: barcode, name, category, purchase price, selling price, and stock quantity.", "استخدم ترتيب الأعمدة التالي: الباركود، الاسم، الفئة، سعر الشراء، سعر البيع، وكمية المخزون."],
    ["هیچ فایلێک هەڵنەبژێردراوە", "No file selected", "لم يتم اختيار ملف"],
    ["زیادکردنی کاڵاکان", "Add Products", "إضافة المنتجات"],
    ["بینینی پلانەکان", "View Plans", "عرض الخطط"],
    ["بەڵێ، بەردەوام بە", "Yes, Continue", "نعم، متابعة"],
    ["ناوی هاوپۆل", "Category Name", "اسم الفئة"],
    ["زیادکردنی کڕیار", "Add Customer", "إضافة عميل"],
    ["قەرزی سەرەتایی", "Opening Debt", "الدين الافتتاحي"],
    ["جۆری مامەڵە", "Transaction Type", "نوع المعاملة"],
    ["وەرگرتنی پارە", "Receive Payment", "استلام دفعة"],
    ["بڕی پارە", "Amount", "المبلغ"],
    ["تۆمارکردن", "Record", "تسجيل"],
    ["زیادکردنی قیست", "Add Installment", "إضافة قسط"],
    ["کڕیار *", "Customer *", "العميل *"],
    ["ناوی کاڵا *", "Product Name *", "اسم المنتج *"],
    ["کۆی گشتی *", "Total *", "الإجمالي *"],
    ["پێشەکی (Down Payment)", "Down Payment", "الدفعة المقدمة"],
    ["بڕی قیستی مانگانە *", "Monthly Installment *", "قيمة القسط الشهري *"],
    ["بەرواری قیستی داهاتوو *", "Next Installment Date *", "تاريخ القسط التالي *"],
    ["ڕیزکردن", "Sort", "ترتيب"],
    ["نوێترین", "Newest", "الأحدث"],
    ["کۆنترین", "Oldest", "الأقدم"],
    ["دۆخی قیستەکان", "Installment Status", "حالة الأقساط"],
    ["تەواونەبووەکان", "Unpaid", "غير مدفوع"],
    ["تەواوبووەکان", "Paid", "مدفوع"],
    ["پاکردنەوە", "Clear", "مسح"],
    ["جێبەجێکردن", "Apply", "تطبيق"],
    ["هیچ کارمەندێکی چالاک نییە", "No active staff members", "لا يوجد موظفون نشطون"],
    ["چوونەژوورەوە وەک کارمەند", "Log In as Staff", "تسجيل الدخول كموظف"],
    ["گەڕانەوە بۆ خاوەن کار", "Return to Owner", "العودة إلى المالك"],
    ["وشەی نهێنی هەژماری Supabase بنووسە بۆ پشتڕاستکردنەوە.", "Enter your Supabase account password to confirm.", "أدخل كلمة مرور حساب Supabase للتأكيد."],
    ["وشەی نهێنی خاوەن کار", "Owner Password", "كلمة مرور المالك"],
    ["پشتڕاستکردنەوە و گەڕانەوە", "Confirm and Return", "تأكيد والعودة"],
    ["بۆ بەردەوامبوون، پاسوۆردی سڕینەوە بنووسە.", "Enter the delete password to continue.", "أدخل كلمة مرور الحذف للمتابعة."],
    ["بڕی پارەی وەرگیراو (IQD) *", "Amount Received (IQD) *", "المبلغ المستلم (IQD) *"],
    ["بەرواری وەرگرتن", "Date Received", "تاريخ الاستلام"],
    ["پاشەکەوتکردن و وەرگرتنی پارە", "Save and Receive Payment", "حفظ واستلام الدفعة"],
    ["زۆرترین قەرز", "Highest Debt", "أعلى دين"],
    ["ئیمەڵەکەت بنووسە تا کۆدی پشتڕاستکردنەوە بۆ بنێرین.", "Enter your email and we will send you a verification code.", "أدخل بريدك الإلكتروني لنرسل إليك رمز التحقق."],
    ["ئیمەڵ *", "Email *", "البريد الإلكتروني *"],
    ["ناردنی کۆد", "Send Code", "إرسال الرمز"],
    ["کۆدی پشتڕاستکردنەوە بۆ ئیمەڵەکەت نێردراوە. کۆدەکە بنووسە بۆ بەردەوامبوون.", "A verification code was sent to your email. Enter it to continue.", "أُرسل رمز التحقق إلى بريدك الإلكتروني. أدخله للمتابعة."],
    ["کۆدی پشتڕاستکردنەوە", "Verification Code", "رمز التحقق"],
    ["پشتڕاستکردنی کۆد", "Verify Code", "التحقق من الرمز"],
    ["ناردنەوەی کۆد", "Resend Code", "إعادة إرسال الرمز"],
    ["گەڕانەوە بۆ چوونەژوورەوە", "Return to Log In", "العودة إلى تسجيل الدخول"],
    ["فرۆشتن", "Sales", "المبيعات"],
    ["کڕیار", "Customer", "العميل"],
    ["خەرجی", "Expense", "مصروف"],
    ["قیست", "Installment", "قسط"],
    ["XURMA SALE (چالاک)", "XURMA SALE (Active)", "XURMA SALE (نشط)"],
    ["+ زیادکردنی هەژماری نوێ", "+ Add a New Account", "+ إضافة حساب جديد"]
  ];
  const supplementalTextByLanguage = { ku: new Map(), en: new Map(), ar: new Map() };
  supplementalTextTranslations.forEach(([kurdish, english, arabic]) => {
    supplementalTextByLanguage.ku.set(kurdish, kurdish);
    supplementalTextByLanguage.en.set(kurdish, english);
    supplementalTextByLanguage.ar.set(kurdish, arabic);
    supplementalTextByLanguage.ku.set(english, kurdish);
    supplementalTextByLanguage.en.set(english, english);
    supplementalTextByLanguage.ar.set(english, arabic);
    supplementalTextByLanguage.ku.set(arabic, kurdish);
    supplementalTextByLanguage.en.set(arabic, english);
    supplementalTextByLanguage.ar.set(arabic, arabic);
  });
  const planTranslationKeys = {
    trial: "trialPlan",
    free: "freePlan",
    monthly: "monthlyPlan",
    semiannual: "semiannualPlan",
    annual: "annualPlan"
  };
  const syncStatusTranslationKeys = {
    saving: "syncSaving",
    saved: "syncSaved",
    offline: "syncOffline",
    error: "syncError"
  };
  Object.values(I18N).forEach((dictionary) => {
    Object.entries(dictionary).forEach(([key, value]) => translationKeyByText.set(value, key));
  });
  function getTextTranslation(text, language) {
    const supplemental = supplementalTextByLanguage[language].get(text);
    if (supplemental !== undefined) return supplemental;
    const key = translationKeyByText.get(text);
    return key ? I18N[language][key] ?? I18N.ku[key] : undefined;
  }

  function normalizeLanguage(language) {
    const normalized = language === "ckb" ? "ku" : language;
    return Object.prototype.hasOwnProperty.call(I18N, normalized) ? normalized : null;
  }

  function translate(key) {
    const language = normalizeLanguage(document.documentElement.lang) || "ku";
    return I18N[language][key] ?? I18N.ku[key] ?? key;
  }

  function localizedPlanName(planKey) {
    return translate(planTranslationKeys[planKey] || "freePlan");
  }

  function getIntlLocale() {
    const language = normalizeLanguage(document.documentElement.lang) || "ku";
    return language === "ku" ? "ckb-IQ" : language === "ar" ? "ar-IQ" : "en-US";
  }

  function localizeTextNodes(language) {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let textNode;
    while ((textNode = walker.nextNode())) {
      if (textNode.parentElement && textNode.parentElement.closest("[data-no-i18n]")) continue;
      const original = textNode.nodeValue;
      const trimmed = original.trim();
      const translated = getTextTranslation(trimmed, language);
      if (translated === undefined) continue;
      const start = original.indexOf(trimmed);
      textNode.nodeValue = `${original.slice(0, start)}${translated}${original.slice(start + trimmed.length)}`;
    }
  }

  function applyLanguage(language) {
    const supported = normalizeLanguage(language) || "ku";
    const translations = I18N[supported];
    document.documentElement.lang = supported;
    document.documentElement.dir = supported === "en" ? "ltr" : "rtl";
    document.title = translations.appTitle;
    document.body.classList.toggle("dir-ltr", supported === "en");
    document.body.classList.toggle("dir-rtl", supported !== "en");
    document.querySelectorAll("[data-i18n]").forEach((element) => {
      const value = translations[element.dataset.i18n];
      if (value === undefined) return;
      const textNode = Array.from(element.childNodes).find((node) => node.nodeType === Node.TEXT_NODE);
      if (textNode) {
        textNode.textContent = ` ${value}`;
      } else {
        element.textContent = value;
      }
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((element) => {
      const value = translations[element.dataset.i18nPlaceholder];
      if (value !== undefined) element.setAttribute("placeholder", value);
    });
    document.querySelectorAll("[data-i18n-title]").forEach((element) => {
      const value = translations[element.dataset.i18nTitle];
      if (value !== undefined) element.setAttribute("title", value);
    });
    document.querySelectorAll("[data-i18n-aria-label]").forEach((element) => {
      const value = translations[element.dataset.i18nAriaLabel];
      if (value !== undefined) element.setAttribute("aria-label", value);
    });
    document.querySelectorAll("[placeholder], [title], [aria-label]").forEach((element) => {
      ["placeholder", "title", "aria-label"].forEach((attribute) => {
        if (!element.hasAttribute(attribute)) return;
        const value = getTextTranslation(element.getAttribute(attribute).trim(), supported);
        if (value) element.setAttribute(attribute, value);
      });
    });
    document.querySelectorAll("[data-active-session-name]").forEach((element) => {
      if (activeSession.role === "owner" && activeSession.name === "خاوەن کار") {
        element.textContent = translations.owner;
      }
    });
    document.querySelectorAll("[data-desktop-session-role]").forEach((element) => {
      const role = activeSession.role === "staff" ? "staff" : "owner";
      element.textContent = translations[role];
      const defaultOwnerName = activeSession.role === "owner" && activeSession.name === "خاوەن کار";
      element.hidden = defaultOwnerName || element.textContent.trim() === activeSession.name.trim();
    });
    document.querySelectorAll(".cloud-plan-summary[data-plan-key], #settings-plan-summary[data-plan-key]").forEach((element) => {
      const planLabel = element.dataset.planAdmin === "true"
        ? translations.systemAdmin
        : localizedPlanName(element.dataset.planKey);
      const remainingDays = element.dataset.remainingDays;
      element.textContent = remainingDays === ""
        ? planLabel
        : `${planLabel} · ${remainingDays} ${translations.daysRemaining}`;
    });
    document.querySelectorAll(".cloud-sync-status[data-sync-state]").forEach((element) => {
      const key = syncStatusTranslationKeys[element.dataset.syncState];
      if (key) element.textContent = translations[key];
    });
    localizeTextNodes(supported);
  }

  function getStoredLanguage() {
    try {
      const stored = localStorage.getItem("xurma_language");
      const normalized = normalizeLanguage(stored) || "ku";
      if (stored === "ckb") localStorage.setItem("xurma_language", normalized);
      return normalized;
    } catch (error) {
      console.error("XURMA SALE language initialization error:", error);
      return "ku";
    }
  }

  function setAppLanguage(language, options = {}) {
    const supported = normalizeLanguage(language);
    if (!supported) {
      showToast(translate("languageUnsupported"));
      return false;
    }
    try {
      localStorage.setItem("xurma_language", supported);
    } catch (error) {
      console.error("XURMA SALE language preference error:", error);
      showToast(translate("languageSaveError"));
      return false;
    }
    applyLanguage(supported);
    syncLanguageControls(supported);
    if (typeof window.xurmaRerenderLocalizedView === "function") {
      window.xurmaRerenderLocalizedView();
      applyLanguage(supported);
    }
    if (options.notify) {
      const languageNames = { ku: "Kurdish", en: "English", ar: "العربية" };
      showToast(`${translate("languageChanged")} ${languageNames[supported]}.`);
    }
    return true;
  }

  window.setAppLanguage = setAppLanguage;
  const initialLanguage = getStoredLanguage();
  applyLanguage(initialLanguage);

  const screens = {
    splash: document.querySelector("#splash-screen"),
    language: document.querySelector("#language-screen"),
    onboarding: document.querySelector("#onboarding-screen"),
    survey: document.querySelector("#survey-screen"),
    login: document.querySelector("#login-screen"),
    signup: document.querySelector("#signup-screen"),
    verifyOtp: document.querySelector("#verify-otp-screen"),
    resetPassword: document.querySelector("#reset-password-screen"),
    dashboard: document.querySelector("#dashboard-screen"),
    addProduct: document.querySelector("#screen-add-product"),
    customers: document.querySelector("#screen-customers"),
    customerDetails: document.querySelector("#screen-customer-details"),
    installments: document.querySelector("#screen-installments"),
    debts: document.querySelector("#screen-debts"),
    categories: document.querySelector("#screen-categories"),
    purchases: document.querySelector("#screen-purchases"),
    safe: document.querySelector("#screen-safe"),
    expenses: document.querySelector("#screen-expenses"),
    lowStock: document.querySelector("#screen-low-stock"),
    expiredItems: document.querySelector("#screen-expired-items"),
    wastedItems: document.querySelector("#screen-wasted-items"),
    deliveryCities: document.querySelector("#screen-delivery-cities"),
    storeSettings: document.querySelector("#screen-store-settings"),
    activities: document.querySelector("#screen-activities"),
    tutorials: document.querySelector("#screen-tutorials"),
    inventory: document.querySelector("#screen-inventory"),
    pos: document.querySelector("#screen-pos"),
    sales: document.querySelector("#screen-sales"),
    reports: document.querySelector("#screen-reports"),
    subscriptions: document.querySelector("#screen-subscriptions"),
    onlineStore: document.querySelector("#screen-online-store"),
    backup: document.querySelector("#screen-backup"),
    appLanguage: document.querySelector("#screen-language"),
    appSettings: document.querySelector("#screen-app-settings"),
    faq: document.querySelector("#screen-faq"),
    feedback: document.querySelector("#screen-feedback"),
    terms: document.querySelector("#screen-terms"),
    aboutApp: document.querySelector("#screen-about-app"),
    aboutDev: document.querySelector("#screen-about-dev")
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
      description: "داتاکانت لەسەر ئامێرەکەت و لە هەوری XURMA SALE هەڵدەگیرێن بۆ ئەوەی لە ئامێرە جیاوازەکان دەستت پێیان بگات؛ هەمیشە باکئەپێکی زیاتر هەڵبگرە.",
      illustration: "secure"
    }
  ];
  const expenseCategoryDefaults = [
    { id: "exp-cat-rent", name: "کرێی دوکان", icon: "ph-buildings", color: "#B34B20" },
    { id: "exp-cat-utilities", name: "کارەبا و ئاو و ئینتەرنێت", icon: "ph-lightning", color: "#D97706" },
    { id: "exp-cat-salary", name: "مووچەی کارمەند", icon: "ph-users-three", color: "#2563EB" },
    { id: "exp-cat-transport", name: "گواستنەوە و گەیاندن", icon: "ph-truck", color: "#0D9488" },
    { id: "exp-cat-supplies", name: "پێداویستی دوکان", icon: "ph-bag", color: "#7C3AED" },
    { id: "exp-cat-food", name: "خواردن و میوانداری", icon: "ph-coffee", color: "#EA580C" },
    { id: "exp-cat-other", name: "خەرجی تر", icon: "ph-receipt", color: "#64748B" }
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
  let slideIndex = 0;
  let surveyIndex = 0;
  let selectedAnswers = Array(surveySteps.length).fill(null);
  let drawerReturnFocus = null;
  let drawerReturnScreen = "dashboard";
  let toastTimer;
  let appPreferences = {};
  let dashboardMasked = false;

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
  const appRoot = document.querySelector("#app");
  const bottomNav = document.querySelector(".bottom-nav");
  const visibilityToggle = document.querySelector("#visibility-toggle");
  let currentTheme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  function syncAuthNavigation() {
    const isAuthenticated = activeSupabaseSession;
    const loggedOutDrawerItems = [
      "[data-owner-only]",
      "[data-drawer-screen=\"backup\"]",
      ".drawer-pro-open",
      ".drawer-active-user",
      ".account-switcher",
      "[data-session-switch-open]"
    ];
    document.querySelectorAll(".session-logout-control").forEach((button) => {
      button.hidden = !isAuthenticated;
    });
    document.querySelectorAll(".session-login-control").forEach((button) => {
      button.hidden = isAuthenticated;
    });
    document.querySelectorAll(loggedOutDrawerItems.join(",")).forEach((element) => {
      element.hidden = !isAuthenticated || (element.hasAttribute("data-owner-only") && currentAuthProfile?.role === "staff");
    });
  }
  syncAuthNavigation();
  syncThemeLogos(currentTheme);
  appRoot.append(bottomNav, drawerBackdrop, drawer, drawerModalBackdrop);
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
      copy: "ڕێکخستنەکانی ئەپ و هەژمار لێرە بەڕێوەببە."
    },
    faq: {
      icon: "ph-question",
      title: "پرسیارە باوەکان",
      copy: "وەڵامی پرسیارە باوەکانت لەسەر بەکارهێنانی XURMA SALE لێرە دەبینیت."
    },
    feedback: {
      icon: "ph-warning",
      title: "پێشنیار",
      copy: "پێشنیارەکانت لە فۆڕمی پێشنیارەوە بنێرە."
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
  const drawerScreenNames = new Set(["backup", "appLanguage", "appSettings", "faq", "feedback", "terms", "aboutApp", "aboutDev"]);

  function openDrawerScreen(name) {
    if (typeof window.xurmaIsModuleAllowed === "function" && !window.xurmaIsModuleAllowed(name)) {
      showToast("ئەم بەشە لە پلانەکەتدا بەردەست نییە، تکایە پلانەکەت بەرز بکەرەوە");
      return;
    }
    const activeScreen = Object.entries(screens).find(([key, screen]) => key !== "splash" && key !== "language" && key !== "onboarding" && key !== "survey" && !screen.hidden);
    if (activeScreen && !drawerScreenNames.has(activeScreen[0])) {
      drawerReturnScreen = activeScreen[0];
    }
    closeDrawer(false);
    if (typeof window.openXurmaAppScreen === "function") {
      window.openXurmaAppScreen(name);
    } else {
      showToast("ئەم بەشە ئامادە نییە. جارێکی تر هەوڵ بدە.");
    }
  }

  function syncLanguageControls(language) {
    document.querySelectorAll("[data-drawer-language]").forEach((button) => {
      const active = normalizeLanguage(button.dataset.drawerLanguage) === language;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    document.querySelectorAll("[data-language-card]").forEach((button) => {
      const active = normalizeLanguage(button.dataset.languageCard) === language;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    document.querySelectorAll(".language-option").forEach((option) => {
      const active = normalizeLanguage(option.dataset.language) === language;
      option.classList.toggle("is-selected", active);
      option.setAttribute("aria-checked", String(active));
    });
  }

  function saveLanguagePreference(language, notify = true) {
    return setAppLanguage(language, { notify });
  }

  syncLanguageControls(initialLanguage);

  function syncDesktopShell(name) {
    const showDesktopAuthShell = window.matchMedia("(min-width: 1024px)").matches &&
      ["login", "signup", "verifyOtp", "resetPassword"].includes(name);
    appRoot.dataset.desktopShell = desktopShellScreens.has(name)
      ? "true"
      : showDesktopAuthShell ? "auth" : "false";
  }

  function renderIcons(root = document) {
    createIcons({ icons, root });
  }

  function getSavedActiveView() {
    let savedView = null;
    try {
      savedView = sessionStorage.getItem("xurma_active_view");
    } catch (error) {
      console.error("XURMA SALE active view could not be read:", error);
      return null;
    }
    if (!savedView || !desktopShellScreens.has(savedView) || !canActiveSessionOpenScreen(savedView)) {
      return null;
    }
    return savedView;
  }

  function clearSavedActiveView() {
    try {
      sessionStorage.removeItem("xurma_active_view");
    } catch (error) {
      console.error("XURMA SALE active view could not be cleared:", error);
    }
  }

  function clearStartupSplashSeen() {
    try {
      sessionStorage.removeItem("xurma_splash_seen");
    } catch (error) {
      console.error("XURMA SALE splash state could not be cleared:", error);
    }
  }

  function restoreActiveViewOrDashboard() {
    const savedView = getSavedActiveView() || "dashboard";
    if (typeof window.xurmaRestoreView === "function") {
      window.xurmaRestoreView(savedView);
    } else {
      showScreen(savedView);
    }
  }

  function focusPosBarcodeInput() {
    if (!window.matchMedia("(min-width: 1024px)").matches) return;
    window.requestAnimationFrame(() => {
      const input = document.querySelector("[data-pos-barcode-input]");
      const modalIsOpen = Boolean(
        document.querySelector(".module-modal-backdrop:not([hidden]), dialog[open], #drawer-modal-backdrop:not([hidden])")
      );
      if (screens.pos.hidden || modalIsOpen || !input) return;
      input.focus({ preventScroll: true });
    });
  }

  function showScreen(name) {
    if (name === "storeSettings" || name === "appSettings") {
      clearEmployeeManagementInputs();
      if (typeof window.resetStaffEditor === "function") window.resetStaffEditor();
      if (name === "storeSettings") {
        syncStaffUsersFromDatabase();
      }
    }
    if (["login", "signup", "verifyOtp", "resetPassword", "language", "onboarding", "survey"].includes(name)) {
      closeDrawer(false);
      drawerModalBackdrop.hidden = true;
      document.body.style.overflow = "";
    }
    if (activeSession.role === "staff" && !nonStoreScreens.has(name) && !canActiveSessionOpenScreen(name)) {
      name = firstPermittedStaffScreen();
    }
    if (!nonStoreScreens.has(name) && name !== "splash" &&
        typeof window.xurmaIsModuleAllowed === "function" && !window.xurmaIsModuleAllowed(name)) {
      showToast("ئەم بەشە لە پلانەکەتدا بەردەست نییە، تکایە پلانەکەت بەرز بکەرەوە");
      name = "dashboard";
    }
    if (passwordRecoveryActive && name !== "verifyOtp" && name !== "resetPassword" && name !== "splash") {
      name = pendingRecoveryEmail ? "verifyOtp" : "resetPassword";
    } else if (authenticatedScreens.has(name) && !cloudAccountReady &&
        !(name === "dashboard" && (currentAuthUser || activeSupabaseSession))) {
      name = "login";
    }
    if (name === "login") {
      document.querySelector("#login-password").value = "";
    }
    syncDesktopShell(name);
    const activeScreen = screens[name];
    if (!activeScreen) {
      console.error(`XURMA SALE cannot show unknown screen "${name}".`);
      return;
    }
    if (!nonStoreScreens.has(name) && name !== "splash") {
      try {
        sessionStorage.setItem("xurma_active_view", name);
      } catch (error) {
        console.error("XURMA SALE active view could not be saved:", error);
      }
    }
    if (name !== "pos" && !screens.pos.hidden) {
      void stopCameraScanner();
    }
    document.querySelectorAll(".screen").forEach((element) => {
      const isVisible = element === activeScreen;
      element.hidden = !isVisible;
      element.classList.toggle("is-visible", isVisible);
    });
    const showBottomNav = activeSession.role === "staff"
      ? Boolean(staffPermissionByScreen[name])
      : ["dashboard", "inventory", "sales", "reports"].includes(name);
    bottomNav.hidden = !showBottomNav;
    bottomNav.querySelectorAll("[data-bottom-screen]").forEach((tab) => {
      const active = tab.dataset.bottomScreen === name;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-current", active ? "page" : "false");
    });
    bottomNav.querySelectorAll(".staff-bottom-tab").forEach((tab) => {
      const active = tab.dataset.openScreen === name;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-current", active ? "page" : "false");
    });
    const desktopNavigationScreen = name === "onlineStore" ? "online-store" : name;
    document.querySelectorAll(".desktop-nav [data-open-screen]").forEach((tab) => {
      const active = tab.dataset.openScreen === desktopNavigationScreen;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-current", active ? "page" : "false");
    });
    document.querySelectorAll(".desktop-nav [data-drawer-screen]").forEach((tab) => {
      const active = tab.dataset.drawerScreen === name;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-current", active ? "page" : "false");
    });
    document.querySelectorAll(".desktop-nav [data-drawer-store-settings]").forEach((tab) => {
      const active = name === "storeSettings";
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-current", active ? "page" : "false");
    });
    const desktopAdminButton = document.querySelector("#desktop-super-admin-btn");
    if (desktopAdminButton) {
      desktopAdminButton.classList.remove("is-active");
      desktopAdminButton.setAttribute("aria-current", "false");
    }
    if (name === "dashboard" && typeof window.xurmaRenderDashboardReport === "function") {
      window.xurmaRenderDashboardReport();
    }
    renderIcons(activeScreen);
    if (name === "pos") focusPosBarcodeInput();
    if (name === "dashboard") {
      if (typeof window.xurmaCheckDailyEodSummary === "function") { window.xurmaCheckDailyEodSummary(); }
    }
    applyLanguage(document.documentElement.lang);
  }
  window.addEventListener("resize", () => {
    const activeScreen = Object.entries(screens).find(([, screen]) => !screen.hidden);
    if (activeScreen) syncDesktopShell(activeScreen[0]);
  });

  function enterAfterSplash() {
    window.clearTimeout(splashTimer);
    if (passwordRecoveryActive) {
      showScreen(pendingRecoveryEmail ? "verifyOtp" : "resetPassword");
      return;
    }
    if (screens.splash.hidden && !startupSplashSkipped) return;
    if (currentAuthUser || cloudAccountReady || activeSupabaseSession) {
      restoreActiveViewOrDashboard();
      return;
    }
    if (authInitializationPending) {
      splashTransitionPending = true;
      return;
    }
    showScreen("login");
  }

  function startSplash() {
    window.clearTimeout(splashTimer);
    splashTransitionPending = false;
    let splashSeen = false;
    try {
      splashSeen = sessionStorage.getItem("xurma_splash_seen") === "1";
      if (!splashSeen) sessionStorage.setItem("xurma_splash_seen", "1");
    } catch (error) {
      console.error("XURMA SALE splash state could not be read or saved:", error);
    }
    if (splashSeen) {
      startupSplashSkipped = true;
      screens.splash.hidden = true;
      screens.splash.classList.remove("is-visible");
      document.documentElement.removeAttribute("data-skip-splash");
      enterAfterSplash();
      return;
    }
    showScreen("splash");
    splashTimer = window.setTimeout(() => {
      enterAfterSplash();
    }, 5000);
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

  const cameraScannerFormats = [
    "QR_CODE",
    "EAN_13",
    "EAN_8",
    "UPC_A",
    "UPC_E",
    "CODE_128",
    "CODE_39",
    "CODE_93",
    "ITF",
    "CODABAR",
    "DATA_MATRIX"
  ];
  let activeCameraScanner = null;
  let cameraScannerStartPromise = null;
  let cameraScannerStopPromise = Promise.resolve();
  let cameraScannerGeneration = 0;

  async function stopActiveCameraScanner() {
    const scanner = activeCameraScanner;
    activeCameraScanner = null;
    const pendingStart = cameraScannerStartPromise;
    if (pendingStart) {
      await pendingStart;
    }
    if (!scanner) {
      return;
    }
    try {
      if (scanner.isScanning) {
        await scanner.stop();
      }
      scanner.clear();
    } catch (error) {
      console.error("XURMA SALE camera scanner cleanup error:", error);
      showToast("کامێرا نەوەستێت. تکایە جارێکی تر هەوڵ بدە.");
    }
  }

  async function stopCameraScanner() {
    cameraScannerGeneration += 1;
    cameraScannerStopPromise = cameraScannerStopPromise.then(() => stopActiveCameraScanner());
    await cameraScannerStopPromise;
  }

  async function startCameraScanner(containerId, onScanSuccess) {
    const generation = ++cameraScannerGeneration;
    await cameraScannerStopPromise;
    if (generation !== cameraScannerGeneration) {
      return false;
    }
    await stopActiveCameraScanner();
    if (generation !== cameraScannerGeneration) {
      return false;
    }
    if (typeof Html5Qrcode !== "function" || !Html5QrcodeSupportedFormats) {
      console.error("html5-qrcode is unavailable; camera scanning cannot start.");
      showToast("مۆڵەتی کامێرا نەدرا یان کامێرا لەسەر ئەم ئامێرە بەردەست نییە.");
      return false;
    }

    const supportedFormats = Html5QrcodeSupportedFormats;
    const formats = cameraScannerFormats
      .filter((format) => Object.prototype.hasOwnProperty.call(supportedFormats, format))
      .map((format) => supportedFormats[format]);
    let scanner;
    try {
      scanner = new Html5Qrcode(containerId, {
        formatsToSupport: formats,
        experimentalFeatures: { useBarCodeDetectorIfSupported: true },
        verbose: false
      });
    } catch (error) {
      console.error("XURMA SALE camera scanner initialization error:", error);
      showToast("مۆڵەتی کامێرا نەدرا یان کامێرا لەسەر ئەم ئامێرە بەردەست نییە.");
      return false;
    }

    activeCameraScanner = scanner;
    const startPromise = Promise.resolve().then(() => {
      if (generation !== cameraScannerGeneration) {
        return false;
      }
      return Promise.resolve(scanner.start(
        { facingMode: "environment" },
        {
          fps: 15,
          qrbox: (viewfinderWidth, viewfinderHeight) => ({
            width: Math.min(320, Math.max(220, Math.floor(viewfinderWidth * 0.85))),
            height: Math.min(180, Math.max(120, Math.floor(viewfinderHeight * 0.55)))
          }),
          aspectRatio: 1.5,
          disableFlip: false,
          videoConstraints: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 }
          }
        },
        (decodedText) => {
          if (generation !== cameraScannerGeneration) {
            return;
          }
          const code = String(decodedText || "").trim();
          if (!code) {
            return;
          }
          try {
            const accepted = onScanSuccess(code) !== false;
            if (accepted) {
              navigator.vibrate?.(60);
            }
          } catch (error) {
            console.error("XURMA SALE camera scan handler error:", error);
            showToast("بارکۆدەکە نەتوانرا بخوێندرێتەوە.");
          }
        },
        () => {}
      )).then((result) => {
        const video = document.getElementById(containerId)?.querySelector("video");
        const track = video?.srcObject?.getVideoTracks?.()[0];
        try {
          const focusPromise = track?.applyConstraints?.({ advanced: [{ focusMode: "continuous" }] });
          focusPromise?.catch?.(() => {});
        } catch (error) {
          console.debug("Continuous camera autofocus is unavailable.", error);
        }
        return result;
      });
    }).then(
      (result) => result !== false && generation === cameraScannerGeneration,
      (error) => {
        if (generation === cameraScannerGeneration) {
          console.error("XURMA SALE camera scanner start error:", error);
          showToast("مۆڵەتی کامێرا نەدرا یان کامێرا لەسەر ئەم ئامێرە بەردەست نییە.");
        }
        return false;
      }
    );
    cameraScannerStartPromise = startPromise;
    const started = await startPromise;
    if (cameraScannerStartPromise === startPromise) {
      cameraScannerStartPromise = null;
    }
    if (!started && generation === cameraScannerGeneration && activeCameraScanner === scanner) {
      activeCameraScanner = null;
      try {
        scanner.clear();
      } catch (error) {
        console.error("XURMA SALE camera scanner initialization cleanup error:", error);
      }
    }
    return started && generation === cameraScannerGeneration;
  }

  function syncThemeLogos(theme) {
    document.querySelectorAll("img[data-theme-logo]").forEach((img) => {
      img.src = theme === "dark" ? "/assets/logo4.png" : "/assets/logo5.png";
    });
  }

  function applyTheme(theme, persist = true) {
    currentTheme = theme === "dark" ? "dark" : "light";
    const isDark = currentTheme === "dark";
    document.documentElement.dataset.theme = currentTheme;
    syncThemeLogos(currentTheme);
    document.querySelector('meta[name="theme-color"]').content = isDark ? "#12100e" : "#f8f7f5";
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
      appPreferences = { ...appPreferences, darkMode: isDark };
      localStorage.setItem("xurma_app_prefs", JSON.stringify(appPreferences));
      const preferenceToggle = document.querySelector("#pref-dark-mode");
      if (preferenceToggle) {
        preferenceToggle.checked = isDark;
      }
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
    if (!activeSupabaseSession && !currentAuthUser && !cloudAccountReady) {
      closeDrawer(false);
      return;
    }
    drawerReturnFocus = document.activeElement;
    accountDropdown.hidden = true;
    accountSwitcher.setAttribute("aria-expanded", "false");
    drawerBackdrop.hidden = false;
    drawer.setAttribute("aria-hidden", "false");
    drawer.setAttribute("role", "dialog");
    drawer.setAttribute("aria-modal", "true");
    document.querySelectorAll(".drawer-trigger").forEach((button) => button.setAttribute("aria-expanded", "true"));
    requestAnimationFrame(() => {
      drawerBackdrop.classList.add("is-open");
      drawer.classList.add("is-open");
      const drawerFocusTarget = drawer.contains(accountSwitcher)
        ? accountSwitcher
        : drawer.querySelector("[data-theme-toggle]");
      if (drawerFocusTarget) drawerFocusTarget.focus();
    });
  }

  function closeDrawer(restoreFocus = true) {
    const wasOpen = drawer.classList.contains("is-open") || !drawerBackdrop.hidden;
    drawer.classList.remove("is-open", "open", "active");
    drawerBackdrop.classList.remove("is-open", "open", "active");
    drawer.setAttribute("aria-hidden", "true");
    drawer.removeAttribute("aria-modal");
    drawerBackdrop.hidden = true;
    document.body.style.overflow = "";
    document.querySelectorAll(".drawer-trigger").forEach((button) => button.setAttribute("aria-expanded", "false"));
    if (wasOpen && restoreFocus && drawerReturnFocus instanceof HTMLElement) {
      drawerReturnFocus.focus();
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

  document.querySelector("#language-continue").addEventListener("click", () => {
    slideIndex = 0;
    renderSlide();
    showScreen("onboarding");
  });

  document.querySelectorAll(".language-option").forEach((option) => {
    option.addEventListener("click", () => {
      saveLanguagePreference(option.dataset.language || "ku");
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
    dashboardMasked = !dashboardMasked;
    if (typeof window.xurmaRenderDashboardReport === "function") {
      window.xurmaRenderDashboardReport();
    }
    visibilityToggle.setAttribute("aria-pressed", String(dashboardMasked));
    visibilityToggle.setAttribute(
      "aria-label",
      dashboardMasked ? "پیشاندانی زانیاری دارایی" : "شاردنەوەی زانیاری دارایی"
    );
    visibilityToggle.innerHTML =
      `<i class="ph-duotone ${dashboardMasked ? "ph-eye-slash" : "ph-eye"}" aria-hidden="true"></i>`;
  });

  themeToggleButtons.forEach((button) => {
    button.addEventListener("click", () => applyTheme(currentTheme === "dark" ? "light" : "dark"));
  });
  document.querySelectorAll(".drawer-trigger").forEach((button) => button.addEventListener("click", openDrawer));
  drawerBackdrop.addEventListener("click", () => closeDrawer());
  accountSwitcher.addEventListener("click", () => {
    const isExpanded = accountSwitcher.getAttribute("aria-expanded") === "true";
    accountSwitcher.setAttribute("aria-expanded", String(!isExpanded));
    accountDropdown.hidden = isExpanded;
  });
  document.querySelectorAll("[data-drawer-modal]").forEach((button) => {
    button.addEventListener("click", () => {
      if (button.dataset.drawerModal === "pro") {
        closeDrawer(false);
        if (localStorage.getItem("xurma_is_pro") === "true" && typeof window.openXurmaProGate !== "function") {
          showToast("XURMA PRO چالاکە.");
        } else if (typeof window.openXurmaProGate === "function" && localStorage.getItem("xurma_is_pro") !== "true") {
          window.openXurmaProGate();
        } else {
          openDrawerModal("pro");
        }
        return;
      }
      openDrawerModal(button.dataset.drawerModal);
    });
  });
  document.querySelectorAll("[data-drawer-screen]").forEach((button) => {
    button.addEventListener("click", () => {
      if (button.classList.contains("is-module-locked")) {
        showToast("ئەم بەشە لە پلانەکەتدا بەردەست نییە، تکایە پلانەکەت بەرز بکەرەوە");
        return;
      }
      openDrawerScreen(button.dataset.drawerScreen);
    });
  });
  document.querySelectorAll("[data-drawer-store-settings]").forEach((button) => {
    button.addEventListener("click", () => {
      closeDrawer(false);
      if (typeof window.openXurmaStoreSettings === "function") {
        window.openXurmaStoreSettings();
      } else if (typeof window.openXurmaAppScreen === "function") {
        window.openXurmaAppScreen("store-settings");
      }
    });
  });
  document.querySelectorAll("[data-drawer-back]").forEach((button) => {
    button.addEventListener("click", () => showScreen(drawerReturnScreen));
  });
  accountDropdown.addEventListener("click", (event) => {
    const deleteButton = event.target.closest("[data-delete-profile]");
    if (deleteButton && typeof window.xurmaDeleteStoreProfile === "function") {
      window.xurmaDeleteStoreProfile(deleteButton.dataset.deleteProfile);
      return;
    }
    const profileButton = event.target.closest("[data-profile-id]");
    if (profileButton && typeof window.xurmaSwitchStoreProfile === "function") {
      window.xurmaSwitchStoreProfile(profileButton.dataset.profileId);
      return;
    }
    const addButton = event.target.closest("[data-add-profile]");
    if (addButton && typeof window.xurmaAddStoreProfile === "function") {
      window.xurmaAddStoreProfile();
    }
  });
  document.querySelectorAll("[data-drawer-language]").forEach((button) => {
    button.addEventListener("click", () => {
      saveLanguagePreference(button.dataset.drawerLanguage);
    });
  });
  document.querySelectorAll("[data-share]").forEach((button) => {
    button.addEventListener("click", async () => {
      const url = window.location.href;
      const message = "XURMA SALE — سیستەمی زیرەکی فرۆشتن و بەڕێوەبردنی فرۆشگا.";
      closeDrawer(false);
      try {
        if (typeof navigator.share === "function") {
          await navigator.share({ title: "XURMA SALE", text: message, url });
          return;
        }
        if (!navigator.clipboard || typeof navigator.clipboard.writeText !== "function") {
          throw new Error("Clipboard API is not available.");
        }
        await navigator.clipboard.writeText(url);
        showToast("لینکی XURMA SALE کۆپی کرا");
      } catch (error) {
        if (error && error.name === "AbortError") {
          return;
        }
        try {
          if (!navigator.clipboard || typeof navigator.clipboard.writeText !== "function") {
            throw new Error("Clipboard API is not available.");
          }
          await navigator.clipboard.writeText(url);
          showToast("لینکی XURMA SALE کۆپی کرا");
        } catch (copyError) {
          console.error("XURMA SALE share error:", copyError);
          showToast("نەتوانرا لینکەکە هاوبەش بکرێت یان کۆپی بکرێت.");
        }
      }
    });
  });
  document.querySelector("#drawer-modal-close").addEventListener("click", closeDrawerModal);
  document.querySelector("#drawer-modal-done").addEventListener("click", closeDrawerModal);
  drawerModalBackdrop.addEventListener("click", (event) => {
    if (event.target === drawerModalBackdrop) {
      closeDrawerModal();
    }
  });
  document.querySelectorAll("[data-replay-intro]").forEach((button) => {
    button.addEventListener("click", () => {
      closeDrawer(false);
      slideIndex = 0;
      selectedAnswers = Array(surveySteps.length).fill(null);
      renderSlide();
      showScreen("onboarding");
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !drawerModalBackdrop.hidden) {
      closeDrawerModal();
      return;
    }

    if (event.key === "Escape" && !accountDropdown.hidden) {
      accountDropdown.hidden = true;
      accountSwitcher.setAttribute("aria-expanded", "false");
      accountSwitcher.focus();
      return;
    }

    if (event.key === "Escape" && drawer.classList.contains("is-open")) {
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

  document.querySelectorAll("[data-toast]:not(.bottom-tab)").forEach((button) => {
    button.addEventListener("click", () => showToast(button.dataset.toast));
  });

  document.querySelectorAll(".bottom-tab").forEach((button) => {
    button.addEventListener("click", () => {
      const destination = button.dataset.bottomScreen;
      if (destination === "dashboard") {
        showScreen("dashboard");
        return;
      }
      if (destination && typeof window.openXurmaAppScreen === "function") {
        window.openXurmaAppScreen(destination);
        return;
      }
      if (button.dataset.toast) {
        showToast(button.dataset.toast);
      }
    });
  });

  async function initModules() {
    if (supabaseClient) {
      try {
        const { data } = await supabaseClient.auth.getSession();
        if (data?.session?.user) {
          const terminalStaff = readTerminalStaffSession();
          if (terminalStaff) {
            currentAuthUser = data.session.user;
            staffCloudOwnerId = "";
            activeSupabaseSession = true;
            setActiveSession(terminalStaff);
          }
          await resolveStaffOwnerForUser(data.session.user);
          if (staffCloudOwnerId) {
            activeSupabaseSession = true;
            currentAuthUser = data.session.user;
            setActiveSession(activeSession.role === "staff"
              ? activeSession
              : { role: "staff", staffId: "", name: "کارمەند", permissions: {} });
          }
        }
      } catch (error) {
        console.error("XURMA SALE staff session hydration at startup failed:", error);
      }
    }
    let storeProfiles = [];
    let activeStoreProfileId = "";
    let modalStackZIndex = 35;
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
      expenses: [],
      expenseCategories: [],
      staffUsers: [],
      suppliers: [],
      waste: [],
      deliveryCities: [],
      debtsLedger: [],
      activities: [],
      storeSettings: {},
      currency: "IQD",
      cart: [],
      posCustomerId: null,
      posReceiptInvoiceId: null,
      posPriceMode: "retail",
      posCameraOpen: false,
      posCategory: "all",
      posSortAscending: false,
      posVisibleCount: 40,
      posReturnScreen: "dashboard",
      inventoryCategory: "all",
      inventoryDateFilter: "all",
      inventoryVisibleCount: 40,
      salesDateFilter: "all",
      reportsType: "categories",
      reportsDateFilter: "month",
      reportsPayment: "all",
      selectedSalesInvoiceId: null,
      editingInventoryProductId: null,
      safeBalance: 0,
      safeTransactions: [],
      isPro: true,
      plan: "annual",
      selectedCustomerId: null,
      customerTab: "info",
      reportPeriod: "all",
      installmentTab: "contracts",
      debtTab: "debtors",
      debtSort: "all",
      installmentFilter: { sort: "newest", active: true, completed: true },
      productImage: null,
      csvFile: null,
      modalReturnFocus: null,
      customerSortAscending: false,
      categoryEditId: null,
      editingExpenseCategoryId: null,
      subcategoryCategoryId: null,
      purchaseTab: "purchases",
      purchaseDateFilter: "all",
      purchasePaymentMethod: "cash",
      selectedSupplierId: null,
      selectedInstallmentId: null,
      installmentReceipt: null,
      safeMode: "deposit",
      lowStockSortAscending: false,
      expiredSortAscending: false,
      wasteSortAscending: false,
      selectedWasteProductId: null,
      selectedRestockProductId: null,
      editingCityId: null
    };
    function normalizeStaffUsers(rows) {
      return (Array.isArray(rows) ? rows : []).filter((staff) =>
        staff && typeof staff === "object" && typeof staff.id === "string" && staff.id &&
        typeof staff.name === "string" && staff.name.trim()
      ).map((staff) => ({
        id: staff.id,
        name: staff.name.trim(),
        authUserId: typeof staff.authUserId === "string" ? staff.authUserId : null,
        authEmail: typeof staff.authEmail === "string" ? staff.authEmail : "",
        active: staff.active !== false,
        deleted: staff.deleted === true,
        permissions: Object.fromEntries(["pos", "customers", "expenses", "debts", "installments"].map((key) =>
          [key, Boolean(staff.permissions && staff.permissions[key])]
        )),
        createdAt: typeof staff.createdAt === "string" ? staff.createdAt : getIraqNow().toISOString(),
        updatedAt: typeof staff.updatedAt === "string" ? staff.updatedAt : staff.createdAt || getIraqNow().toISOString()
      }));
    }
    let posHardwareInputDebounceTimer = null;
    let posProductSearchTimer = null;
    let inventorySearchTimer = null;
    let posHardwareBarcodeBuffer = "";
    let posHardwareBarcodeLastKeyAt = 0;
    let cloudSyncTimer = null;
    let cloudSyncInFlight = false;
    let cloudSyncDirty = false;
    let cloudSyncSuppressed = false;
    let isCompletingSale = false;
    let localMirrorDbPromise = null;
    let pendingImageDbPromise = null;
    let cloudRealtimeChannel = null;
    let subscriptionExpiryTimer = null;
    let authLoadPromise = null;
    let authLoadUserId = "";
    let authLoadGeneration = 0;

    const todayISO = () => getIraqDateString();
    const addDaysISO = (value, days) => {
      const [year, month, day] = value.split("-").map(Number);
      const date = new Date(Date.UTC(year, month - 1, day + days));
      return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
    };
    const startOfWeekISO = (value) => {
      const date = new Date(`${value}T00:00:00Z`);
      return addDaysISO(value, -((date.getUTCDay() + 6) % 7));
    };
    const clone = (value) => JSON.parse(JSON.stringify(value));
    const dateNow = getIraqNow().toISOString();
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
    const defaultStoreSettings = {
      companyName: "XURMA SALE",
      address: "سلێمانی",
      phone1: "",
      phone2: "",
      companyBio: "",
      logoDataUrl: "",
      expiryAlertDays: 30,
      lowStockThreshold: 5,
      lowStockAlertDays: 5,
      facebookUrl: "",
      instagramUrl: "",
      tiktokUrl: "",
      websiteUrl: "",
      showProductQuantities: false,
      showRetailPrice: true,
      taxRate: 0,
      displayCurrency: "IQD",
      exchangeRateIqdPerUsd: 1500
    };

    function isSupportedImageUrl(value) {
      return typeof value === "string" && (
        /^data:image\//i.test(value) ||
        /^idb:\/\/img_/i.test(value) ||
        /^blob:/i.test(value) ||
        /^https?:\/\//i.test(value)
      );
    }

    function imageFileFromBlob(blob, name) {
      if (typeof File === "function") {
        return new File([blob], name, { type: blob.type });
      }
      const fallback = new Blob([blob], { type: blob.type });
      Object.defineProperty(fallback, "name", { value: name });
      return fallback;
    }

    async function optimizeImage(source, maxDimension) {
      let originalFile;
      try {
        originalFile = source instanceof Blob
          ? source
          : typeof source === "string"
            ? await fetch(source).then((response) => response.blob())
            : null;
      } catch (error) {
        console.warn("XURMA SALE image source could not be loaded; using the original image.", error);
        return source;
      }
      const originalName = typeof source === "string"
        ? "image"
        : source && typeof source.name === "string"
          ? source.name
          : "image";
      if (!originalFile || !/^image\//i.test(originalFile.type)) return source;

      let imageUrl = "";
      try {
        imageUrl = source instanceof Blob ? URL.createObjectURL(source) : String(source);
        const image = new Image();
        await new Promise((resolve, reject) => {
          image.addEventListener("load", resolve, { once: true });
          image.addEventListener("error", reject, { once: true });
          image.src = imageUrl;
        });
        const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext("2d");
        if (!context) return source;
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const exportCanvas = (type) => new Promise((resolve) => canvas.toBlob(resolve, type, 0.78));
        let output = await exportCanvas("image/webp");
        if (output && output.type === "image/webp") {
          return imageFileFromBlob(output, `${originalName.replace(/\.[^.]+$/, "")}.webp`);
        }
        output = await exportCanvas("image/jpeg");
        if (output && output.type === "image/jpeg") {
          return imageFileFromBlob(output, `${originalName.replace(/\.[^.]+$/, "")}.jpg`);
        }
        return source;
      } catch (error) {
        console.warn("XURMA SALE image optimization failed; using the original image.", error);
        return source;
      } finally {
        if (imageUrl.startsWith("blob:")) URL.revokeObjectURL(imageUrl);
      }
    }

    const defaults = {
      xurma_products: sampleProducts,
      xurma_categories: categoryDefaults,
      xurma_customers: sampleCustomers,
      xurma_installments: sampleInstallments,
      xurma_invoices: sampleInvoices,
      xurma_purchases: [],
      xurma_expenses: [],
      xurma_expense_categories: expenseCategoryDefaults,
      xurma_staff_users: [],
      xurma_suppliers: [],
      xurma_waste: [],
      xurma_delivery_cities: [],
      xurma_safe_transactions: []
    };

    function isQuotaExceededError(error) {
      return Boolean(error && (error.name === "QuotaExceededError" || error.code === 22 || error.code === 1014));
    }

    function clearNonEssentialStorageCaches() {
      const removable = [];
      for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index);
        if (key === "xurma_auto_backup_snapshot" || key === "xurma_feedback" || key?.startsWith("xurma_cloud_cached_profile_")) {
          removable.push(key);
        }
      }
      removable.forEach((key) => localStorage.removeItem(key));
      if (removable.length) mirrorStorageValues({}, removable);
    }

    function compactStorageValue(key, value, force = false) {
      if (typeof value !== "string" || (!force && value.length < 200000)) return value;
      if (key !== "xurma_products" && key !== "xurma_store_settings") return value;
      try {
        const parsed = JSON.parse(value);
        const stripDataUrl = (item) => typeof item === "string" && item.startsWith("data:") ? "" : item;
        if (key === "xurma_products" && Array.isArray(parsed)) {
          return JSON.stringify(parsed.map((product) => ({ ...product, image: stripDataUrl(product.image) })));
        }
        if (key === "xurma_store_settings" && parsed && typeof parsed === "object") {
          return JSON.stringify({ ...parsed, logoDataUrl: stripDataUrl(parsed.logoDataUrl) });
        }
      } catch (error) {
        return value;
      }
      return value;
    }

    function setLocalStorageWithQuotaRetry(key, value) {
      const compacted = compactStorageValue(key, value);
      try {
        localStorage.setItem(key, compacted);
        return true;
      } catch (error) {
        if (!isQuotaExceededError(error)) throw error;
        clearNonEssentialStorageCaches();
        localStorage.setItem(key, compactStorageValue(key, value, true));
        return true;
      }
    }

    function storageFailure(error, message) {
      console.error("XURMA SALE localStorage error:", error);
      showToast(message);
    }

    function loadCollection(key, fallback) {
      try {
        const stored = localStorage.getItem(key);
        if (stored === null) {
          setLocalStorageWithQuotaRetry(key, JSON.stringify(fallback));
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
      const stateKeys = {
        xurma_products: "products",
        xurma_categories: "categories",
        xurma_customers: "customers",
        xurma_installments: "installments",
        xurma_invoices: "invoices",
        xurma_purchases: "purchases",
        xurma_expenses: "expenses",
        xurma_expense_categories: "expenseCategories",
        xurma_staff_users: "staffUsers",
        xurma_suppliers: "suppliers",
        xurma_waste: "waste",
        xurma_delivery_cities: "deliveryCities",
        xurma_safe_transactions: "safeTransactions",
        xurma_activities: "activities",
        xurma_store_settings: "storeSettings",
        xurma_debts_ledger: "debtsLedger"
      };
      const stateKey = stateKeys[key];
      if (!stateKey) {
        storageFailure(new TypeError(`Unsupported collection key: ${key}`), "جۆری داتا ناسراو نییە و پاشەکەوت نەکرا.");
        return false;
      }
      try {
        setLocalStorageWithQuotaRetry(key, JSON.stringify(nextValue));
        mirrorStorageValues({ [key]: JSON.stringify(nextValue) });
        moduleState[stateKey] = nextValue;
        syncActiveStoreProfileData();
        if (currentAuthUser) {
          const idempotencyKey = makeId("mutation");
          enqueueMutation({
            idempotencyKey,
            ownerId: currentAuthUser.id,
            operation: "collection_update",
            payload: collectCloudStorePayload(),
            createdAt: getIraqNow().toISOString()
          }).catch((error) => {
            console.error("XURMA SALE mutation outbox write failed:", error);
          });
        }
        queueCloudSync();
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
          setLocalStorageWithQuotaRetry(key, value);
          written.push(key);
        });
        mirrorStorageValues(values);
        syncActiveStoreProfileData();
        if (currentAuthUser) {
          const idempotencyKey = makeId("mutation");
          enqueueMutation({
            idempotencyKey,
            ownerId: currentAuthUser.id,
            operation: "snapshot_update",
            payload: collectCloudStorePayload(),
            createdAt: getIraqNow().toISOString()
          }).catch((error) => {
            console.error("XURMA SALE mutation outbox write failed:", error);
          });
        }
        queueCloudSync();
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

    const criticalArrayStorageKeys = new Set([
      "xurma_products", "xurma_invoices", "xurma_customers", "xurma_debts_ledger",
      "xurma_installments", "xurma_purchases", "xurma_expenses", "xurma_expense_categories",
      "xurma_categories", "xurma_suppliers", "xurma_waste", "xurma_delivery_cities",
      "xurma_activities", "xurma_safe_transactions", "xurma_staff_users"
    ]);
    const criticalKeysForMirror = new Set([
      ...criticalArrayStorageKeys,
      "xurma_safe_balance",
      "xurma_store_settings"
    ]);

    function isValidCriticalStorageValue(key, value) {
      if (typeof value !== "string" || !value.trim()) return false;
      if (key === "xurma_safe_balance") {
        const balance = Number(value);
        return Number.isFinite(balance) && balance >= 0;
      }
      if (key === "xurma_store_settings") {
        try {
          const settings = JSON.parse(value);
          return Boolean(settings && typeof settings === "object" && !Array.isArray(settings));
        } catch (error) {
          return false;
        }
      }
      if (criticalArrayStorageKeys.has(key)) {
        try {
          return Array.isArray(JSON.parse(value));
        } catch (error) {
          return false;
        }
      }
      return true;
    }

    function criticalStorageValueIsEmpty(key, value) {
      if (value === null || !value.trim()) return true;
      if (criticalArrayStorageKeys.has(key)) {
        const parsed = JSON.parse(value);
        return parsed.length === 0;
      }
      if (key === "xurma_store_settings") {
        return Object.keys(JSON.parse(value)).length === 0;
      }
      return false;
    }

    async function restoreCriticalStorageFromMirror() {
      const criticalKeys = new Set([
        ...criticalArrayStorageKeys,
        "xurma_safe_balance",
        "xurma_store_settings"
      ]);
      try {
        const database = await openLocalMirror();
        if (!database) return;
        const mirroredValues = await new Promise((resolve, reject) => {
          const transaction = database.transaction("values", "readonly");
          const request = transaction.objectStore("values").getAll();
          request.addEventListener("success", () => resolve(request.result || []), { once: true });
          request.addEventListener("error", () => reject(request.error || new Error("IndexedDB mirror read failed.")), { once: true });
        });
        const backup = new Map(mirroredValues
          .filter((entry) => entry && criticalKeys.has(entry.key) && typeof entry.value === "string")
          .map((entry) => [entry.key, entry.value]));
        const restore = {};
        backup.forEach((value, key) => {
          const current = localStorage.getItem(key);
          if (!isValidCriticalStorageValue(key, value)) {
            console.error(`XURMA SALE IndexedDB backup for ${key} is invalid.`);
            return;
          }
          let shouldRestore = current === null || !isValidCriticalStorageValue(key, current);
          if (!shouldRestore && criticalStorageValueIsEmpty(key, current) && !criticalStorageValueIsEmpty(key, value)) {
            shouldRestore = true;
          }
          if (shouldRestore) restore[key] = value;
        });
        if (Object.keys(restore).length && !writeStorageAtomically(restore)) {
          throw new Error("IndexedDB backup could not be restored to local storage.");
        }
      } catch (error) {
        console.error("XURMA SALE startup recovery failed:", error);
        showToast("هەندێک لە داتاکان لە بیرگەی ناوخۆیی نەتوانران بگەڕێندرێنەوە.");
      }
    }

    await restoreCriticalStorageFromMirror();
    getDeviceIdentifier();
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
    const storedCustomers = loadCollection("xurma_customers", defaults.xurma_customers);
    moduleState.customers = storedCustomers.map((customer) => {
      const history = Array.isArray(customer.debtHistory) ? customer.debtHistory : [];
      const legacyAdjustment = Number(customer.balanceAdjustment) || 0;
      if (history.length || !legacyAdjustment) {
        return customer;
      }
      return {
        ...customer,
        debtHistory: [{
          id: makeId("debt-migration"),
          action: legacyAdjustment > 0 ? "add" : "receive",
          amount: Math.abs(legacyAdjustment),
          note: "گواستنەوەی تۆماری قەرزی کۆن",
          date: customer.updatedAt || customer.createdAt || dateNow
        }]
      };
    });
    if (JSON.stringify(storedCustomers) !== JSON.stringify(moduleState.customers)) {
      saveCollection("xurma_customers", moduleState.customers);
    }
    moduleState.installments = loadCollection("xurma_installments", defaults.xurma_installments);
    moduleState.invoices = loadCollection("xurma_invoices", defaults.xurma_invoices);
    moduleState.purchases = loadCollection("xurma_purchases", defaults.xurma_purchases);
    moduleState.expenses = loadCollection("xurma_expenses", defaults.xurma_expenses);
    const storedExpenseCategories = loadCollection("xurma_expense_categories", defaults.xurma_expense_categories);
    moduleState.expenseCategories = (storedExpenseCategories.length ? storedExpenseCategories : expenseCategoryDefaults).map((category) => {
      if (!category || typeof category !== "object" || typeof category.name !== "string" || !category.name.trim()) {
        return null;
      }
      return {
        id: typeof category.id === "string" && category.id ? category.id : makeId("exp-cat"),
        name: category.name.trim(),
        icon: typeof category.icon === "string" && /^ph-[a-z0-9-]+$/i.test(category.icon) ? category.icon : "ph-receipt",
        color: typeof category.color === "string" && /^#[\da-f]{6}$/i.test(category.color) ? category.color : "#64748B"
      };
    }).filter(Boolean);
    if (!moduleState.expenseCategories.length) {
      moduleState.expenseCategories = clone(expenseCategoryDefaults);
    }
    if (JSON.stringify(storedExpenseCategories) !== JSON.stringify(moduleState.expenseCategories)) {
      saveCollection("xurma_expense_categories", moduleState.expenseCategories);
    }
    moduleState.suppliers = loadCollection("xurma_suppliers", defaults.xurma_suppliers);
    moduleState.waste = loadCollection("xurma_waste", defaults.xurma_waste);
    moduleState.deliveryCities = loadCollection("xurma_delivery_cities", defaults.xurma_delivery_cities);
    moduleState.safeTransactions = loadCollection("xurma_safe_transactions", defaults.xurma_safe_transactions);
    moduleState.activities = loadCollection("xurma_activities", []);
    moduleState.debtsLedger = loadCollection("xurma_debts_ledger", []);
    const storedStaffUsers = loadCollection("xurma_staff_users", defaults.xurma_staff_users);
    moduleState.staffUsers = normalizeStaffUsers(storedStaffUsers);
    if (JSON.stringify(storedStaffUsers) !== JSON.stringify(moduleState.staffUsers)) {
      saveCollection("xurma_staff_users", moduleState.staffUsers);
    }
    try {
      const savedSession = JSON.parse(sessionStorage.getItem("xurma_active_session") || "null");
      const staff = savedSession && savedSession.role === "staff"
        ? moduleState.staffUsers.find((entry) => entry.id === savedSession.staffId && entry.active)
        : null;
      activeSession = staff
        ? { role: "staff", staffId: staff.id, name: staff.name, permissions: { ...staff.permissions } }
        : { role: "owner", name: "خاوەن کار" };
      if (!staff) sessionStorage.removeItem("xurma_active_session");
    } catch (error) {
      console.error("XURMA SALE active staff session could not be restored:", error);
      activeSession = { role: "owner", name: "خاوەن کار" };
    }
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
      const storedCurrency = localStorage.getItem("xurma_currency");
      moduleState.currency = storedCurrency === "USD" ? "USD" : "IQD";
      if (storedCurrency === null) {
        localStorage.setItem("xurma_currency", moduleState.currency);
      }
    } catch (error) {
      storageFailure(error, "دراوی هەژمارەکە نەتوانرا بخوێندرێتەوە.");
    }
    try {
      const validPlans = new Set(["free", "trial", "monthly", "semiannual", "annual"]);
      const storedPlan = localStorage.getItem("xurma_plan");
      moduleState.plan = validPlans.has(storedPlan) ? storedPlan : "annual";
      moduleState.isPro = moduleState.plan !== "free";
      if (storedPlan === null || !validPlans.has(storedPlan)) {
        localStorage.setItem("xurma_plan", moduleState.plan);
      }
    } catch (error) {
      storageFailure(error, "پلانی هەژمارەکە نەتوانرا بخوێندرێتەوە.");
    }
    try {
      const rawSettings = localStorage.getItem("xurma_store_settings");
      const storedSettings = rawSettings === null ? {} : JSON.parse(rawSettings);
      if (!storedSettings || typeof storedSettings !== "object" || Array.isArray(storedSettings)) {
        throw new TypeError("xurma_store_settings must contain a JSON object.");
      }
      const lowStockValue = Number(storedSettings.lowStockThreshold ?? storedSettings.lowStockAlertDays ?? defaultStoreSettings.lowStockThreshold);
      const expiryValue = Number(storedSettings.expiryAlertDays ?? defaultStoreSettings.expiryAlertDays);
      const taxValue = Number(storedSettings.taxRate ?? defaultStoreSettings.taxRate);
      moduleState.storeSettings = {
        ...defaultStoreSettings,
        ...storedSettings,
        companyName: typeof storedSettings.companyName === "string" && storedSettings.companyName.trim() ? storedSettings.companyName.trim() : defaultStoreSettings.companyName,
        address: typeof storedSettings.address === "string" ? storedSettings.address : defaultStoreSettings.address,
        phone1: typeof storedSettings.phone1 === "string" ? storedSettings.phone1 : "",
        phone2: typeof storedSettings.phone2 === "string" ? storedSettings.phone2 : "",
        companyBio: typeof storedSettings.companyBio === "string" ? storedSettings.companyBio : "",
        logoDataUrl: isSupportedImageUrl(storedSettings.logoDataUrl) ? storedSettings.logoDataUrl : "",
        facebookUrl: typeof storedSettings.facebookUrl === "string" ? storedSettings.facebookUrl : "",
        instagramUrl: typeof storedSettings.instagramUrl === "string" ? storedSettings.instagramUrl : "",
        tiktokUrl: typeof storedSettings.tiktokUrl === "string" ? storedSettings.tiktokUrl : "",
        websiteUrl: typeof storedSettings.websiteUrl === "string" ? storedSettings.websiteUrl : "",
        expiryAlertDays: Number.isInteger(expiryValue) && expiryValue >= 0 ? expiryValue : defaultStoreSettings.expiryAlertDays,
        lowStockThreshold: Number.isInteger(lowStockValue) && lowStockValue >= 0 ? lowStockValue : defaultStoreSettings.lowStockThreshold,
        lowStockAlertDays: Number.isInteger(lowStockValue) && lowStockValue >= 0 ? lowStockValue : defaultStoreSettings.lowStockThreshold,
        showProductQuantities: storedSettings.showProductQuantities === true,
        showRetailPrice: storedSettings.showRetailPrice !== false,
        taxRate: Number.isFinite(taxValue) && taxValue >= 0 && taxValue <= 100 ? taxValue : defaultStoreSettings.taxRate,
        displayCurrency: storedSettings.displayCurrency === "USD" || storedSettings.displayCurrency === "IQD"
          ? storedSettings.displayCurrency
          : moduleState.currency,
        exchangeRateIqdPerUsd: Number.isFinite(Number(storedSettings.exchangeRateIqdPerUsd)) && Number(storedSettings.exchangeRateIqdPerUsd) > 0
          ? Number(storedSettings.exchangeRateIqdPerUsd)
          : defaultStoreSettings.exchangeRateIqdPerUsd
      };
      if (rawSettings === null) {
        localStorage.setItem("xurma_store_settings", JSON.stringify(moduleState.storeSettings));
      }
    } catch (error) {
      storageFailure(error, "ڕێکخستنەکانی فرۆشگا نەتوانرا بخوێندرێنەوە؛ ڕێکخستنی بنەڕەت بەکاردەهێنرێت.");
      moduleState.storeSettings = clone(defaultStoreSettings);
    }

    const byId = (id) => document.getElementById(id);
    const posScreen = byId("screen-pos");
    const posCheckoutForm = byId("pos-checkout-form");
    const posCheckoutBackdrop = byId("sheet-pos-checkout");
    const posCustomerCard = byId("pos-customer-open");
    const posHeader = posScreen.querySelector(".pos-header");
    const posWhatsappButton = byId("pos-whatsapp");
    const desktopUtilityActions = document.querySelector("[data-desktop-whatsapp]");
    const accountSwitcherWrap = accountSwitcher.closest(".account-switcher-wrap");
    const drawerAccount = accountSwitcher.closest(".drawer-account");
    const drawerThemeToggle = drawerAccount.querySelector("[data-theme-toggle]");
    const desktopStoreSwitcher = document.querySelector("[data-desktop-store-switcher]");
    const desktopStoreBadge = document.querySelector(".desktop-store-badge");
    const posContent = posScreen.querySelector(".pos-content");
    const posToolbar = byId("pos-product-search").closest(".pos-toolbar");
    if (desktopStoreBadge) {
      desktopStoreBadge.addEventListener("click", (event) => {
        if (!window.matchMedia("(min-width: 1024px)").matches || accountSwitcherWrap?.contains(event.target)) return;
        accountSwitcher.click();
      });
    }
    function syncDesktopStoreSwitcher() {
      if (!accountSwitcherWrap) return;
      if (window.matchMedia("(min-width: 1024px)").matches) {
        if (!desktopStoreSwitcher) return;
        desktopStoreSwitcher.append(accountSwitcherWrap);
      } else {
        if (!drawerAccount || !drawerThemeToggle) return;
        drawerAccount.insertBefore(accountSwitcherWrap, drawerThemeToggle);
      }
    }
    function syncDesktopPosLayout() {
      const desktop = window.matchMedia("(min-width: 1024px)").matches;
      syncDesktopStoreSwitcher();
      if (desktop) {
        if (!posCheckoutBackdrop.hidden) {
          closeModal(posCheckoutBackdrop);
        }
        if (posCheckoutForm.parentElement !== posScreen) {
          posScreen.append(posCheckoutForm);
        }
        if (posCustomerCard.parentElement !== posCheckoutForm) {
          posCheckoutForm.insertBefore(posCustomerCard, byId("pos-checkout-lines"));
        }
        if (desktopUtilityActions && posWhatsappButton.parentElement !== desktopUtilityActions) {
          desktopUtilityActions.append(posWhatsappButton);
        }
        posCheckoutForm.classList.add("is-desktop-inline");
        posCheckoutForm.setAttribute("role", "region");
        posCheckoutForm.removeAttribute("aria-modal");
      } else {
        if (posCheckoutForm.parentElement !== posCheckoutBackdrop) {
          posCheckoutBackdrop.append(posCheckoutForm);
        }
        if (posCustomerCard.parentElement !== posContent) {
          posContent.insertBefore(posCustomerCard, posToolbar);
        }
        if (posWhatsappButton.parentElement !== posHeader) {
          posHeader.append(posWhatsappButton);
        }
        posCheckoutForm.classList.remove("is-desktop-inline");
        posCheckoutForm.setAttribute("role", "dialog");
        posCheckoutForm.setAttribute("aria-modal", "true");
      }
    }
    syncDesktopPosLayout();
    window.addEventListener("resize", syncDesktopPosLayout);

    function setActiveSession(nextSession) {
      if (nextSession.role !== "staff") staffCloudOwnerId = "";
      activeSession = nextSession.role === "staff"
        ? {
          role: "staff",
          staffId: nextSession.staffId || nextSession.id || "",
          name: nextSession.name,
          permissions: { ...nextSession.permissions }
        }
        : { role: "owner", name: "خاوەن کار" };
      try {
        if (activeSession.role === "staff") {
          sessionStorage.setItem("xurma_active_session", JSON.stringify({
            role: "staff",
            staffId: activeSession.staffId
          }));
        } else {
          sessionStorage.removeItem("xurma_active_session");
        }
      } catch (error) {
        console.error("XURMA SALE active session could not be saved:", error);
        showToast("دۆخی بەکارهێنەر پاشەکەوت نەکرا.");
      }
      applySessionAccess();
    }

    function applySessionAccess() {
      const isStaff = activeSession.role === "staff";
      const terminalSwitchBack = byId("staff-switch-back-owner");
      if (terminalSwitchBack) {
        terminalSwitchBack.hidden = !(isStaff && !staffCloudOwnerId && Boolean(currentAuthUser));
      }
      const canAccessCustomers = !isStaff || Boolean(activeSession.permissions.customers);
      document.body.dataset.userRole = activeSession.role;
      document.querySelectorAll("[data-active-session-name]").forEach((label) => {
        label.textContent = activeSession.role === "owner" && activeSession.name === "خاوەن کار"
          ? translate("owner")
          : activeSession.name;
      });
      document.querySelectorAll("[data-desktop-session-role]").forEach((label) => {
        label.textContent = translate(isStaff ? "staff" : "owner");
        const sessionName = activeSession.role === "owner" && activeSession.name === "خاوەن کار"
          ? translate("owner")
          : activeSession.name;
        label.hidden = label.textContent.trim() === sessionName.trim();
      });
      document.querySelectorAll("[data-open-screen]").forEach((button) => {
        const permission = staffPermissionByScreen[button.dataset.openScreen];
        button.hidden = isStaff && (!permission || !activeSession.permissions[permission]);
      });
      document.querySelectorAll("[data-bottom-screen]").forEach((button) => {
        button.hidden = isStaff;
      });
      document.querySelectorAll(".staff-bottom-tab").forEach((button) => {
        const permission = staffPermissionByScreen[button.dataset.openScreen];
        button.hidden = isStaff && (!permission || !activeSession.permissions[permission]);
      });
      document.querySelectorAll("[data-drawer-screen], [data-drawer-store-settings], .drawer-pro-card, .pro-crown").forEach((element) => {
        element.hidden = isStaff;
      });
      const accountSwitcherWrap = document.querySelector(".account-switcher-wrap");
      if (accountSwitcherWrap) accountSwitcherWrap.hidden = isStaff;
      document.querySelectorAll(".staff-owner-settings").forEach((section) => {
        section.hidden = isStaff;
      });
      document.querySelectorAll("[data-owner-only]").forEach((element) => {
        element.hidden = isStaff;
      });
      document.querySelectorAll("[data-super-admin-only]").forEach((element) => {
        element.hidden = isStaff
          || currentAuthProfile?.is_admin !== true
          || currentAuthProfile?.is_super_admin !== true;
      });
      const customerReportTab = document.querySelector('[data-customer-tab="reports"]');
      if (customerReportTab) customerReportTab.hidden = isStaff;
      const customerReportPanel = byId("customer-panel-reports");
      if (customerReportPanel && isStaff) customerReportPanel.hidden = true;
      if (isStaff && moduleState.customerTab === "reports") moduleState.customerTab = "info";
      const ownerUnlock = document.querySelector(".staff-owner-unlock");
      if (ownerUnlock) ownerUnlock.hidden = true;
      const posCustomerPicker = byId("pos-customer-open");
      if (posCustomerPicker) posCustomerPicker.hidden = !canAccessCustomers;
      const posNewCustomerButton = byId("pos-new-customer-open");
      if (posNewCustomerButton) posNewCustomerButton.hidden = !canAccessCustomers;
      if (isStaff && !canAccessCustomers) moduleState.posCustomerId = null;
      renderDashboardReport();
      if (isStaff) {
        renderInventory();
        renderSales();
        renderReports();
        if (!screens.customerDetails.hidden && moduleState.selectedCustomerId) renderCustomerDetails();
        ["product-profit", "daily-eod-sales-total", "daily-eod-cash-total", "daily-eod-credit-total",
          "daily-eod-net-profit", "daily-eod-purchases-total", "daily-eod-safe-balance", "daily-eod-reconciliation"]
          .forEach((id) => { if (byId(id)) byId(id).textContent = ""; });
        const dailySummary = byId("sheet-daily-eod-summary");
        if (dailySummary && !dailySummary.hidden) closeModal(dailySummary);
      }
    }

    function renderStaffUserList() {
      const list = byId("staff-user-list");
      if (!list) return;
      list.replaceChildren();
      const users = moduleState.staffUsers.filter((staff) => !staff.deleted);
      if (!users.length) {
        list.append(emptyState("هێشتا هیچ کارمەندێک زیاد نەکراوە"));
        return;
      }
      const labels = { pos: "POS", customers: "کڕیار", expenses: "خەرجی", debts: "قەرز", installments: "قیست" };
      users.forEach((staff) => {
        const row = node("article", "staff-user-row");
        const copy = node("div", "staff-user-copy");
        const permissions = Object.keys(labels)
          .filter((key) => staff.permissions[key])
          .map((key) => labels[key])
          .join("، ") || "هیچ مۆڵەتێک نییە";
        copy.append(node("strong", "", staff.name), node("small", "", `${staff.active ? "چالاک" : "ناچالاک"} · ${permissions}`));
        const actions = node("div", "staff-user-actions");
        const toggle = node("button", "module-secondary-button", staff.active ? "ناچالاککردن" : "چالاککردن");
        toggle.type = "button";
        toggle.dataset.staffAction = "toggle";
        toggle.dataset.staffId = staff.id;
        toggle.dataset.staffName = staff.name;
        const edit = node("button", "module-secondary-button", "دەستکاری");
        edit.type = "button";
        edit.dataset.staffAction = "edit";
        edit.dataset.staffId = staff.id;
        edit.dataset.staffName = staff.name;
        const remove = node("button", "module-danger-button", "سڕینەوە");
        remove.type = "button";
        remove.dataset.staffAction = "delete";
        remove.dataset.staffId = staff.id;
        remove.dataset.staffName = staff.name;
        actions.append(toggle, edit, remove);
        row.append(copy, actions);
        list.append(row);
      });
    }

    async function syncStaffUsersFromDatabase() {
      if (!supabaseClient || !currentAuthUser || activeSession.role === "staff") {
        renderStaffUserList();
        return moduleState.staffUsers;
      }
      try {
        const { data, error } = await supabaseClient
          .from("staff_members")
          .select("*")
          .eq("owner_id", currentAuthUser.id);
        if (error) throw error;

        const databaseUsers = normalizeStaffUsers((data || []).map((row) => ({
          id: row.id,
          name: getStaffDisplayName(row),
          authUserId: row.auth_user_id,
          authEmail: "",
          active: isStaffRowActive(row),
          deleted: false,
          permissions: row.permissions || {},
          createdAt: row.created_at,
          updatedAt: row.updated_at
        })));
        const merged = [];
        for (const databaseStaff of databaseUsers) {
          const legacy = moduleState.staffUsers.find((staff) =>
            staff.id === databaseStaff.id ||
            staff.name.trim().toLocaleLowerCase() === databaseStaff.name.trim().toLocaleLowerCase()
          );
          merged.push(legacy ? normalizeStaffUsers([{
            ...legacy,
            ...databaseStaff,
            authEmail: legacy.authEmail || databaseStaff.authEmail,
            permissions: { ...legacy.permissions, ...databaseStaff.permissions }
          }])[0] : databaseStaff);
        }
        for (const legacyStaff of moduleState.staffUsers) {
          const matchedByDatabase = databaseUsers.some((databaseStaff) =>
            databaseStaff.id === legacyStaff.id ||
            databaseStaff.name.trim().toLocaleLowerCase() === legacyStaff.name.trim().toLocaleLowerCase()
          );
          if (!legacyStaff.deleted && !matchedByDatabase) {
            merged.push(legacyStaff);
          }
        }
        moduleState.staffUsers = normalizeStaffUsers(merged);
        persistStaffUsers(moduleState.staffUsers, "لیستی کارمەندان نوێکرایەوە.");
        renderStaffUserList();
        renderStaffLoginOptions();
        return moduleState.staffUsers;
      } catch (error) {
        console.error("XURMA SALE staff database list could not be loaded:", error);
        renderStaffUserList();
        showToast("لیستی کارمەندەکان لە هەور بارنەکرا.");
        return moduleState.staffUsers;
      }
    }

    function renderStaffLoginOptions() {
      // Staff login now uses the staff name entered directly, not a local account selector.
      const input = byId("staff-login-name");
      if (input) input.placeholder = "ناوی کارمەند";
    }

    function resetStaffEditor() {
      moduleState.staffEditingId = null;
      byId("staff-name").value = "";
      byId("staff-password").value = "";
      document.querySelectorAll("[data-staff-permission]").forEach((input) => {
        input.checked = input.dataset.staffPermission === "pos";
      });
      byId("staff-save").textContent = "زیادکردنی کارمەند";
      byId("staff-cancel-edit").hidden = true;
    }
    window.resetStaffEditor = resetStaffEditor;

    function persistStaffUsers(nextUsers, message) {
      if (!persistValuesAtomically({ xurma_staff_users: JSON.stringify(nextUsers) }, message)) return false;
      moduleState.staffUsers = nextUsers;
      renderStaffUserList();
      renderStaffLoginOptions();
      return true;
    }

    const productForm = byId("product-form");
    const customerSearch = byId("customer-search");
    const installmentSearch = byId("installment-search");
    const defaultAppPreferences = {
      darkMode: false,
      biometrics: false,
      automaticDailyBackup: false,
      hideLargeProductImages: false,
      dashboardPeriod: "30d",
      dashboardPayment: "cash"
    };
    try {
      const rawPreferences = localStorage.getItem("xurma_app_prefs");
      const parsedPreferences = rawPreferences === null ? {} : JSON.parse(rawPreferences);
      if (!parsedPreferences || typeof parsedPreferences !== "object" || Array.isArray(parsedPreferences)) {
        throw new TypeError("xurma_app_prefs must contain a JSON object.");
      }
      appPreferences = {
        ...defaultAppPreferences,
        ...parsedPreferences,
        darkMode: typeof parsedPreferences.darkMode === "boolean" ? parsedPreferences.darkMode : undefined,
        biometrics: parsedPreferences.biometrics === true,
        automaticDailyBackup: parsedPreferences.automaticDailyBackup === true,
        hideLargeProductImages: parsedPreferences.hideLargeProductImages === true,
        dashboardPeriod: ["30d", "today", "week", "all"].includes(parsedPreferences.dashboardPeriod) ? parsedPreferences.dashboardPeriod : "30d",
        dashboardPayment: ["cash", "credit", "all"].includes(parsedPreferences.dashboardPayment) ? parsedPreferences.dashboardPayment : "cash"
      };
      const legacyTheme = localStorage.getItem("xurma-theme");
      currentTheme = typeof parsedPreferences.darkMode === "boolean"
        ? (parsedPreferences.darkMode ? "dark" : "light")
        : legacyTheme === "dark" ? "dark" : "light";
      appPreferences.darkMode = currentTheme === "dark";
      document.documentElement.dataset.theme = currentTheme;
      syncThemeLogos(currentTheme);
      if (rawPreferences === null) {
        localStorage.setItem("xurma_app_prefs", JSON.stringify(appPreferences));
      }
    } catch (error) {
      storageFailure(error, "ڕێکخستنەکانی ئەپ نەتوانرا بخوێندرێنەوە.");
      appPreferences = { ...defaultAppPreferences };
    }

    function normalizeDigits(value) {
      const arabic = "٠١٢٣٤٥٦٧٨٩";
      const persian = "۰۱۲۳۴۵۶۷۸۹";
      return String(value).replace(/[٠-٩۰-۹]/g, (digit) => {
        const index = arabic.indexOf(digit);
        return String(index < 0 ? persian.indexOf(digit) : index);
      });
    }

    function barcodesMatch(a, b) {
      const left = normalizeDigits(a == null ? "" : a).trim();
      const right = normalizeDigits(b == null ? "" : b).trim();
      return Boolean(
        left &&
        right &&
        (left === right ||
          (left.startsWith("0") && left.slice(1) === right) ||
          (right.startsWith("0") && right.slice(1) === left))
      );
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
      return new Intl.NumberFormat(getIntlLocale(), { maximumFractionDigits: 0 }).format(Math.round(Number(value) || 0));
    }

    function formatDisplayMoney(value) {
      const amount = Number(value) || 0;
      const rate = Number(moduleState.storeSettings.exchangeRateIqdPerUsd);
      const displayCurrency = moduleState.storeSettings.displayCurrency || moduleState.currency;
      if (moduleState.currency === displayCurrency) {
        return formatMoney(amount);
      }
      if (!Number.isFinite(rate) || rate <= 0) {
        return formatMoney(amount);
      }
      const converted = moduleState.currency === "IQD" ? amount / rate : amount * rate;
      return moduleState.currency === "IQD" && displayCurrency === "USD"
        ? new Intl.NumberFormat(getIntlLocale(), { maximumFractionDigits: 2 }).format(converted)
        : formatMoney(converted);
    }

    function currencySymbol() {
      return (moduleState.storeSettings.displayCurrency || moduleState.currency) === "USD" ? "$" : "د.ع";
    }

    function currencyName() {
      return (moduleState.storeSettings.displayCurrency || moduleState.currency) === "USD" ? "$" : translate("currencyDinar");
    }

    function formatCurrency(value) {
      return `${formatDisplayMoney(value)} ${currencySymbol()}`;
    }

    const planRank = { free: 0, monthly: 1, semiannual: 2, annual: 3, trial: 3 };
    function hasPlan(minimumPlan) {
      return (planRank[moduleState.plan] || 0) >= planRank[minimumPlan];
    }

    function requirePlan(minimumPlan, featureName) {
      if (hasPlan(minimumPlan)) {
        return true;
      }
      openModuleScreen("subscriptions");
      showToast(`بۆ بەکارهێنانی ${featureName} پلانێکی ${localizedPlanName(minimumPlan)} پێویستە.`);
      return false;
    }

    function productStock(product) {
      const value = product.stock !== undefined && product.stock !== null ? product.stock : product.qty;
      const stock = Number(value);
      return Number.isFinite(stock) ? stock : 0;
    }

    function productWithStock(product, stock) {
      const updated = { ...product, stock };
      if (Object.prototype.hasOwnProperty.call(product, "qty")) {
        updated.qty = stock;
      }
      return updated;
    }

    function formatDate(value) {
      return value ? formatIraqDate(value) : "—";
    }

    function makeId(prefix) {
      const token = window.crypto && typeof window.crypto.randomUUID === "function"
        ? window.crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      return `${prefix}-${token}`;
    }

    function getDeviceIdentifier() {
      const key = "xurma_device_id";
      const existing = localStorage.getItem(key);
      if (existing && /^[A-Z0-9]{4}$/.test(existing)) return existing;
      const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
      const randomValues = new Uint8Array(4);
      if (window.crypto && typeof window.crypto.getRandomValues === "function") {
        window.crypto.getRandomValues(randomValues);
      } else {
        for (let index = 0; index < randomValues.length; index += 1) {
          randomValues[index] = Math.floor(Math.random() * 256);
        }
      }
      const identifier = Array.from(randomValues, (value) => alphabet[value % alphabet.length]).join("");
      localStorage.setItem(key, identifier);
      return identifier;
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

    function storeProfilesStorageKey() {
      return currentAuthUser ? `xurma_store_profiles_${currentAuthUser.id}` : "xurma_store_profiles";
    }

    function activeStoreProfileStorageKey() {
      return currentAuthUser ? `xurma_active_store_profile_${currentAuthUser.id}` : "xurma_active_store_profile";
    }

    function isProfileMetadataKey(key) {
      return key === "xurma_store_profiles" ||
        key === "xurma_active_store_profile" ||
        key.startsWith("xurma_store_profiles_") ||
        key.startsWith("xurma_active_store_profile_");
    }

    const profileGlobalKeys = new Set(["xurma_language", "xurma_app_prefs", "xurma-theme", "xurma_last_backup_at", "xurma_plan", "xurma_auto_backup_snapshot", "xurma_auto_backup_date", "xurma_cloud_local_pending_user", "xurma_sync_pending", "xurma_last_auth_user_id", "xurma_last_eod_summary_date", "xurma_device_id"]);
    const dailyEodDismissedDates = {};
    let activeDailyEodSummary = null;
    let dailyEodStorageErrorReported = false;

    function syncActiveStoreProfileData() {
      if (!activeStoreProfileId || !Array.isArray(storeProfiles) || !storeProfiles.length) return;
      const activeProfile = storeProfiles.find((profile) => profile.id === activeStoreProfileId);
      if (!activeProfile) return;
      const nextData = collectStoreData();
      const nextProfiles = storeProfiles.map((profile) =>
        profile.id === activeStoreProfileId ? { ...profile, data: nextData } : profile
      );
      storeProfiles = nextProfiles;
      try {
        localStorage.setItem(storeProfilesStorageKey(), JSON.stringify(nextProfiles));
        mirrorStorageValues({ [storeProfilesStorageKey()]: JSON.stringify(nextProfiles) });
      } catch (error) {
        console.error("XURMA SALE active store profile sync failed:", error);
      }
    }

    function clearLocalStoreData() {
      let storageError = null;
      try {
        const keysToRemove = [];
        for (let index = 0; index < localStorage.length; index += 1) {
          const key = localStorage.key(index);
          if (key && key.startsWith("xurma_") && key !== "xurma_language" && key !== "xurma_app_prefs" && key !== "xurma_last_eod_summary_date" && key !== "xurma_device_id") {
            keysToRemove.push(key);
          }
        }
        keysToRemove.forEach((key) => {
          try {
            localStorage.removeItem(key);
          } catch (error) {
            storageError = storageError || error;
          }
        });
        mirrorStorageValues({}, keysToRemove);
      } catch (error) {
        storageError = storageError || error;
      }
      if (storageError) {
        storageFailure(storageError, "داتای فرۆشگا نەتوانرا لەسەر ئەم ئامێرە پاک بکرێتەوە.");
      }
      moduleState.products = [];
      moduleState.invoices = [];
      moduleState.customers = [];
      moduleState.debtsLedger = [];
      moduleState.installments = [];
      moduleState.purchases = [];
      moduleState.expenses = [];
      moduleState.expenseCategories = clone(expenseCategoryDefaults);
      moduleState.staffUsers = [];
      moduleState.suppliers = [];
      moduleState.waste = [];
      moduleState.deliveryCities = [];
      moduleState.activities = [];
      moduleState.safeTransactions = [];
      moduleState.safeBalance = 0;
      moduleState.categories = clone(categoryDefaults);
      moduleState.storeSettings = clone(defaultStoreSettings);
      moduleState.currency = "IQD";
      storeProfiles = [];
      activeStoreProfileId = "";
      renderStoreProfiles();
      return !storageError;
    }

    function collectStoreData() {
      const data = {};
      for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index);
        if (key && key.startsWith("xurma_") && !key.startsWith("xurma_cloud_cached_profile_") && !isProfileMetadataKey(key) && !profileGlobalKeys.has(key)) {
          data[key] = localStorage.getItem(key);
        }
      }
      return data;
    }

    function openLocalMirror() {
      if (!("indexedDB" in window)) return Promise.resolve(null);
      if (!localMirrorDbPromise) {
        localMirrorDbPromise = new Promise((resolve, reject) => {
          const request = window.indexedDB.open("xurma-sale-local-mirror", 1);
          request.addEventListener("upgradeneeded", () => {
            if (!request.result.objectStoreNames.contains("values")) {
              request.result.createObjectStore("values", { keyPath: "key" });
            }
          });
          request.addEventListener("success", () => resolve(request.result), { once: true });
          request.addEventListener("error", () => reject(request.error || new Error("IndexedDB mirror could not be opened.")), { once: true });
          request.addEventListener("blocked", () => reject(new Error("IndexedDB mirror upgrade was blocked.")), { once: true });
        }).catch((error) => {
          localMirrorDbPromise = null;
          console.error("XURMA SALE IndexedDB mirror unavailable:", error);
          return null;
        });
      }
      return localMirrorDbPromise;
    }

    function openPendingImagesDb() {
      if (!("indexedDB" in window)) return Promise.reject(new Error("IndexedDB is unavailable for offline image storage."));
      if (!pendingImageDbPromise) {
        pendingImageDbPromise = new Promise((resolve, reject) => {
          const request = window.indexedDB.open("xurma-sale-pending-images", 1);
          request.addEventListener("upgradeneeded", () => {
            if (!request.result.objectStoreNames.contains("pending_images")) {
              request.result.createObjectStore("pending_images", { keyPath: "id" });
            }
          });
          request.addEventListener("success", () => resolve(request.result), { once: true });
          request.addEventListener("error", () => reject(request.error || new Error("Pending image database could not be opened.")), { once: true });
          request.addEventListener("blocked", () => reject(new Error("Pending image database upgrade was blocked.")), { once: true });
        }).catch((error) => {
          pendingImageDbPromise = null;
          throw error;
        });
      }
      return pendingImageDbPromise;
    }

    async function savePendingImage(id, blob) {
      const database = await openPendingImagesDb();
      return new Promise((resolve, reject) => {
        const transaction = database.transaction("pending_images", "readwrite");
        transaction.objectStore("pending_images").put({ id, blob, createdAt: getIraqNow().toISOString() });
        transaction.addEventListener("complete", () => resolve(true), { once: true });
        transaction.addEventListener("error", () => reject(transaction.error || new Error("Offline image could not be stored.")), { once: true });
        transaction.addEventListener("abort", () => reject(transaction.error || new Error("Offline image storage was aborted.")), { once: true });
      });
    }

    async function readPendingImage(id) {
      const database = await openPendingImagesDb();
      return new Promise((resolve, reject) => {
        const request = database.transaction("pending_images", "readonly").objectStore("pending_images").get(id);
        request.addEventListener("success", () => resolve(request.result && request.result.blob || null), { once: true });
        request.addEventListener("error", () => reject(request.error || new Error("Offline image could not be read.")), { once: true });
      });
    }

    async function deletePendingImage(id) {
      const database = await openPendingImagesDb();
      return new Promise((resolve, reject) => {
        const transaction = database.transaction("pending_images", "readwrite");
        transaction.objectStore("pending_images").delete(id);
        transaction.addEventListener("complete", () => resolve(true), { once: true });
        transaction.addEventListener("error", () => reject(transaction.error || new Error("Uploaded offline image could not be removed.")), { once: true });
      });
    }

    function setProductImageSource(image, source) {
      if (typeof source !== "string") return;
      if (!source.startsWith("idb://img_")) {
        if (!isSupportedImageUrl(source)) {
          applyProductImageFallback(image);
          return;
        }
        image.addEventListener("error", () => applyProductImageFallback(image), { once: true });
        image.src = source;
        return;
      }
      const imageId = source.slice("idb://".length);
      readPendingImage(imageId).then((blob) => {
        if (!blob) return;
        const objectUrl = URL.createObjectURL(blob);
        const revoke = () => URL.revokeObjectURL(objectUrl);
        image.addEventListener("load", revoke, { once: true });
        image.addEventListener("error", () => {
          revoke();
          applyProductImageFallback(image);
        }, { once: true });
        image.src = objectUrl;
      }).catch((error) => {
        console.error(`XURMA SALE pending image ${imageId} could not be displayed:`, error);
        applyProductImageFallback(image);
      });
    }

    function applyProductImageFallback(image) {
      image.removeAttribute("src");
      image.hidden = true;
      const container = image.closest(".pos-product-thumb, .inventory-product-image, .online-store-product-image");
      if (container) {
        container.classList.remove("has-image");
        if (!container.querySelector(".ph-package")) {
          const fallback = document.createElement("i");
          fallback.className = "ph-duotone ph-package";
          fallback.setAttribute("aria-hidden", "true");
          container.append(fallback);
        }
      }
    }

    function mirrorStorageValues(values, removeKeys = []) {
      openLocalMirror().then((database) => {
        if (!database) return;
        const transaction = database.transaction("values", "readwrite");
        const store = transaction.objectStore("values");
        removeKeys.forEach((key) => store.delete(key));
        Object.entries(values).forEach(([key, value]) => {
          if (!key.startsWith("xurma_")) return;
          if (criticalKeysForMirror.has(key) && !isValidCriticalStorageValue(key, value)) {
            console.error(`XURMA SALE skipped invalid IndexedDB mirror value for ${key}.`);
            return;
          }
          store.put({ key, value });
        });
        transaction.addEventListener("error", () => {
          console.error("XURMA SALE IndexedDB mirror write failed:", transaction.error);
        }, { once: true });
        transaction.addEventListener("abort", () => {
          console.error("XURMA SALE IndexedDB mirror transaction was aborted:", transaction.error);
        }, { once: true });
      }).catch((error) => {
        console.error("XURMA SALE IndexedDB mirror write failed:", error);
      });
    }

    mirrorStorageValues(collectStoreData());

    function writeStorageAtomically(values, removeKeys = []) {
      const allKeys = new Set([...Object.keys(values), ...removeKeys]);
      const previous = new Map();
      try {
        allKeys.forEach((key) => previous.set(key, localStorage.getItem(key)));
        removeKeys.forEach((key) => localStorage.removeItem(key));
        Object.entries(values).forEach(([key, value]) => setLocalStorageWithQuotaRetry(key, value));
        mirrorStorageValues(values, removeKeys);
        syncActiveStoreProfileData();
        return true;
      } catch (error) {
        allKeys.forEach((key) => {
          try {
            const oldValue = previous.get(key);
            if (oldValue === null) {
              localStorage.removeItem(key);
            } else if (oldValue !== undefined) {
              localStorage.setItem(key, oldValue);
            }
          } catch (rollbackError) {
            console.error(`XURMA SALE localStorage rollback error for ${key}:`, rollbackError);
          }
        });
        storageFailure(error, "گۆڕانکارییەکان پاشەکەوت نەکران. شوێنی بیرگەکە بپشکنە.");
        return false;
      }
    }

    function renderStoreProfiles() {
      const activeProfile = storeProfiles.find((profile) => profile.id === activeStoreProfileId);
      const activeName = byId("account-active-name");
      if (activeName) {
        activeName.textContent = activeProfile ? activeProfile.name : "هەژماری سەرەکی";
      }
      accountDropdown.replaceChildren();
      storeProfiles.forEach((profile) => {
        const row = node("div", "account-profile-row");
        const button = node("button", "account-option", `${profile.name}${profile.id === activeStoreProfileId ? " (چالاک)" : ""}`);
        button.type = "button";
        button.dataset.profileId = profile.id;
        const deleteButton = node("button", "account-profile-delete", "×");
        deleteButton.type = "button";
        deleteButton.dataset.deleteProfile = profile.id;
        deleteButton.setAttribute("aria-label", `سڕینەوەی هەژماری ${profile.name}`);
        deleteButton.disabled = storeProfiles.length <= 1;
        row.append(button, deleteButton);
        accountDropdown.append(row);
      });
      const addButton = node("button", "account-option account-add-option", "+ زیادکردنی هەژماری نوێ");
      addButton.type = "button";
      addButton.dataset.addProfile = "true";
      accountDropdown.append(addButton);
    }

    function initializeStoreProfiles() {
      try {
        const profilesKey = storeProfilesStorageKey();
        const activeProfileKey = activeStoreProfileStorageKey();
        const rawProfiles = localStorage.getItem(profilesKey);
        const parsedProfiles = rawProfiles === null ? [] : JSON.parse(rawProfiles);
        if (!Array.isArray(parsedProfiles) || parsedProfiles.some((profile) =>
          !profile || typeof profile.id !== "string" || !profile.id ||
          typeof profile.name !== "string" || !profile.name.trim() ||
          !profile.data || typeof profile.data !== "object" || Array.isArray(profile.data) ||
          Object.entries(profile.data).some(([key, value]) => !key.startsWith("xurma_") || typeof value !== "string")
        )) {
          throw new TypeError("xurma_store_profiles contains invalid profile data.");
        }
        storeProfiles = parsedProfiles;
        activeStoreProfileId = localStorage.getItem(activeProfileKey) || "";
        if (!storeProfiles.length) {
          activeStoreProfileId = "store-main";
          storeProfiles = [{
            id: activeStoreProfileId,
            name: moduleState.storeSettings.companyName || "هەژماری سەرەکی",
            data: collectStoreData()
          }];
          if (!writeStorageAtomically({
            [profilesKey]: JSON.stringify(storeProfiles),
            [activeProfileKey]: activeStoreProfileId
          })) {
            return;
          }
        } else if (!storeProfiles.some((profile) => profile.id === activeStoreProfileId)) {
          activeStoreProfileId = storeProfiles[0].id;
          localStorage.setItem(activeProfileKey, activeStoreProfileId);
        }
        renderStoreProfiles();
      } catch (error) {
        storageFailure(error, "هەژمارەکان نەتوانرا بخوێندرێنەوە.");
        storeProfiles = [{
          id: "store-session",
          name: moduleState.storeSettings.companyName || "هەژماری سەرەکی",
          data: collectStoreData()
        }];
        activeStoreProfileId = "store-session";
        renderStoreProfiles();
      }
    }

    function switchStoreProfile(profileId) {
      const profile = storeProfiles.find((entry) => entry.id === profileId);
      if (!profile || profile.id === activeStoreProfileId) {
        accountDropdown.hidden = true;
        accountSwitcher.setAttribute("aria-expanded", "false");
        return;
      }
      if (!requirePlan("semiannual", "هەژماری فرۆشگای زیاتر")) {
        accountDropdown.hidden = true;
        accountSwitcher.setAttribute("aria-expanded", "false");
        return;
      }
      const nextProfiles = storeProfiles.map((entry) =>
        entry.id === activeStoreProfileId ? { ...entry, data: collectStoreData() } : entry
      );
      const target = nextProfiles.find((entry) => entry.id === profileId);
      const removeKeys = [];
      for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index);
        if (key && key.startsWith("xurma_") && !key.startsWith("xurma_cloud_cached_profile_") && !isProfileMetadataKey(key) && !profileGlobalKeys.has(key)) {
          removeKeys.push(key);
        }
      }
      if (writeStorageAtomically({
        ...target.data,
        [storeProfilesStorageKey()]: JSON.stringify(nextProfiles),
        [activeStoreProfileStorageKey()]: profileId
      }, removeKeys)) {
        if (!markLocalStoreForCloudSync()) return;
        window.location.reload();
      }
    }

    function deleteStoreProfile(profileId) {
      if (storeProfiles.length <= 1) {
        closeModal(byId("modal-data-action-confirm"));
        showToast("ناتوانیت دوا هەژماری ماوە بسڕیتەوە.");
        return false;
      }
      const nextProfiles = storeProfiles
        .filter((profile) => profile.id !== profileId)
        .map((profile) => profile.id === activeStoreProfileId
          ? { ...profile, data: collectStoreData() }
          : profile);
      if (nextProfiles.length === storeProfiles.length) {
        closeModal(byId("modal-data-action-confirm"));
        showToast("هەژمارەکە نەدۆزرایەوە.");
        return false;
      }
      const isDeletingActive = profileId === activeStoreProfileId;
      if (isDeletingActive) {
        const nextActive = nextProfiles[0];
        const removeKeys = [];
        for (let index = 0; index < localStorage.length; index += 1) {
          const key = localStorage.key(index);
          if (key && key.startsWith("xurma_") && !key.startsWith("xurma_cloud_cached_profile_") && !isProfileMetadataKey(key) && !profileGlobalKeys.has(key)) {
            removeKeys.push(key);
          }
        }
        if (!writeStorageAtomically({
          ...nextActive.data,
          [storeProfilesStorageKey()]: JSON.stringify(nextProfiles),
          [activeStoreProfileStorageKey()]: nextActive.id
        }, removeKeys)) {
          return false;
        }
        if (!markLocalStoreForCloudSync()) return false;
        window.location.reload();
        return true;
      }
      if (!writeStorageAtomically({
        [storeProfilesStorageKey()]: JSON.stringify(nextProfiles)
      })) {
        return false;
      }
      storeProfiles = nextProfiles;
      renderStoreProfiles();
      closeModal(byId("modal-data-action-confirm"));
      showToast("هەژماری فرۆشگا سڕایەوە.");
      return true;
    }

    function addStoreProfile() {
      if (!requirePlan("semiannual", "زیادکردنی هەژماری نوێ")) {
        return;
      }
      byId("store-account-form").reset();
      byId("store-account-currency").value = moduleState.currency;
      openModal("sheet-add-account");
    }

    byId("store-account-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const name = byId("store-account-name").value.trim();
      const currency = byId("store-account-currency").value;
      if (!name) {
        showToast("تکایە ناوی هەژمارەکە بنووسە.");
        return;
      }
      if (!["IQD", "USD"].includes(currency)) {
        showToast("تکایە دراوێکی دروست هەڵبژێرە.");
        return;
      }
      const id = makeId("store");
      const nextProfiles = [
        ...storeProfiles.map((entry) => entry.id === activeStoreProfileId ? { ...entry, data: collectStoreData() } : entry),
        {
          id,
          name,
          data: {
            xurma_products: "[]",
            xurma_categories: "[]",
            xurma_customers: "[]",
            xurma_installments: "[]",
            xurma_invoices: "[]",
            xurma_purchases: "[]",
            xurma_expenses: "[]",
            xurma_expense_categories: JSON.stringify(expenseCategoryDefaults),
            xurma_staff_users: "[]",
            xurma_suppliers: "[]",
            xurma_waste: "[]",
            xurma_delivery_cities: "[]",
            xurma_safe_transactions: "[]",
            xurma_activities: "[]",
            xurma_safe_balance: "0",
            xurma_currency: currency,
            xurma_store_settings: JSON.stringify({ ...defaultStoreSettings, companyName: name, displayCurrency: currency })
          }
        }
      ];
      if (writeStorageAtomically({ [storeProfilesStorageKey()]: JSON.stringify(nextProfiles) })) {
        closeModal(byId("sheet-add-account"));
        storeProfiles = nextProfiles;
        switchStoreProfile(id);
      }
    });

    window.xurmaSwitchStoreProfile = switchStoreProfile;
    window.xurmaAddStoreProfile = addStoreProfile;
    window.xurmaDeleteStoreProfile = (profileId) => confirmDataAction(`delete-profile:${profileId}`);
    initializeStoreProfiles();

    function formatCloudError(error) {
      let message = "";
      if (error && typeof error === "object") {
        if (typeof error.message === "string" && error.message) {
          message = error.message;
        } else if (typeof error.error_description === "string" && error.error_description) {
          message = error.error_description;
        }
      } else if (typeof error === "string") {
        message = error;
      }
      if (!message) {
        try {
          const serialized = JSON.stringify(error);
          message = typeof serialized === "string" ? serialized : String(error);
        } catch {
          message = String(error);
        }
      }
      const normalizedMessage = message.toLowerCase();
      if (normalizedMessage.includes("invalid login credentials")) return "ئیمەیڵ یان وشەی نهێنی هەڵەیە.";
      if (normalizedMessage.includes("email not confirmed")) return "تکایە سەرەتا ئیمەیڵەکەت پشتڕاست بکەرەوە.";
      if (normalizedMessage.includes("user already registered")) return "ئەم ئیمەیڵە پێشتر تۆمار کراوە.";
      if (normalizedMessage.includes("password should be at least")) return "وشەی نهێنی دەبێت لانیکەم ٦ پیت یان ژمارە بێت.";
      if (normalizedMessage.includes("unable to validate email address") || normalizedMessage.includes("invalid format")) {
        return "شێوازی ئیمەیڵەکە دروست نییە.";
      }
      if (normalizedMessage.includes("email rate limit exceeded") || normalizedMessage.includes("for security purposes")) {
        return "تکایە کەمێک چاوەڕێ بکە و دووبارە هەوڵ بدە.";
      }
      if (/failed to fetch|fetch failed|network(error| request)?|load failed|connection/i.test(normalizedMessage)) {
        return "پەیوەندی ئینتەرنێت نییە یان سێرڤەر وەڵام ناداتەوە.";
      }
      return message;
    }

    function markLocalStoreForCloudSync() {
      if (!currentAuthUser || !cloudAccountReady) return true;
      try {
        localStorage.setItem("xurma_cloud_local_pending_user", effectiveCloudUserId());
        return true;
      } catch (error) {
        storageFailure(error, "داتای نوێ پاشەکەوت کرا، بەڵام نەتوانرا بۆ هەور نیشانە بکرێت. پێش نوێکردنەوە دووبارە هەوڵ بدە.");
        return false;
      }
    }

    function setCloudSyncStatus(state, detail = "") {
      const key = syncStatusTranslationKeys[state];
      const label = key ? translate(key) : "";
      document.querySelectorAll(".cloud-sync-status").forEach((badge) => {
        badge.hidden = !currentAuthUser;
        badge.textContent = label;
        badge.title = detail || label;
        badge.dataset.syncState = state;
      });
      document.querySelectorAll(".cloud-status-container").forEach((container) => {
        container.hidden = !currentAuthUser;
      });
    }

    function markCloudSyncPending() {
      if (!currentAuthUser) return;
      try {
        const pending = JSON.stringify({
          user_id: effectiveCloudUserId(),
          updated_at: getIraqNow().toISOString()
        });
        localStorage.setItem("xurma_sync_pending", pending);
        mirrorStorageValues({ xurma_sync_pending: pending });
      } catch (error) {
        console.error("XURMA SALE pending cloud sync marker could not be saved:", error);
        setCloudSyncStatus("error", "داتاکە لە ئامێرەکە پاشەکەوت کرا، بەڵام نیشانەی هاوکاتکردن نەنووسرا.");
      }
    }

    function pendingSyncBelongsTo(userId) {
      try {
        const pending = JSON.parse(localStorage.getItem("xurma_sync_pending") || "null");
        return Boolean(pending && pending.user_id === userId);
      } catch (error) {
        console.error("XURMA SALE pending cloud sync marker could not be read:", error);
        return false;
      }
    }

    function clearCloudSyncPending(userId) {
      if (!pendingSyncBelongsTo(userId)) return;
      try {
        localStorage.removeItem("xurma_sync_pending");
        mirrorStorageValues({}, ["xurma_sync_pending"]);
      } catch (error) {
        console.error("XURMA SALE pending cloud sync marker could not be cleared:", error);
      }
    }

    function collectCloudStorePayload() {
      return {
        user_id: effectiveCloudUserId(),
        store_id: "default",
        revision: 1,
        updated_at: getIraqNow().toISOString(),
        products: moduleState.products,
        sales: moduleState.invoices,
        customers: moduleState.customers,
        debts: moduleState.debtsLedger,
        installments: moduleState.installments,
        settings: {
          ...moduleState.storeSettings,
          xurmaSale: {
            categories: moduleState.categories,
            purchases: moduleState.purchases,
            expenses: moduleState.expenses,
            expenseCategories: moduleState.expenseCategories,
            staffUsers: moduleState.staffUsers,
            suppliers: moduleState.suppliers,
            waste: moduleState.waste,
            deliveryCities: moduleState.deliveryCities,
            activities: moduleState.activities,
            safeTransactions: moduleState.safeTransactions,
            safeBalance: moduleState.safeBalance,
            currency: moduleState.currency
          }
        }
      };
    }

    async function readCloudSyncBaseline(userId) {
      const database = await openLocalMirror();
      if (!database) return null;
      return new Promise((resolve, reject) => {
        const request = database.transaction("values", "readonly")
          .objectStore("values")
          .get(`cloud-sync-baseline:${userId}`);
        request.addEventListener("success", () => resolve(request.result?.value || null), { once: true });
        request.addEventListener("error", () => reject(request.error || new Error("Cloud sync baseline read failed.")), { once: true });
      });
    }

    async function saveCloudSyncBaseline(userId, row) {
      const database = await openLocalMirror();
      if (!database) return false;
      return new Promise((resolve, reject) => {
        const transaction = database.transaction("values", "readwrite");
        transaction.objectStore("values").put({
          key: `cloud-sync-baseline:${userId}`,
          value: row
        });
        transaction.addEventListener("complete", () => resolve(true), { once: true });
        transaction.addEventListener("error", () => reject(transaction.error || new Error("Cloud sync baseline write failed.")), { once: true });
        transaction.addEventListener("abort", () => reject(transaction.error || new Error("Cloud sync baseline write was aborted.")), { once: true });
      });
    }

    function collectionItemId(item, index) {
      if (item && typeof item === "object" && item.id !== undefined && item.id !== null && String(item.id)) {
        return String(item.id);
      }
      return `__item_${index}_${JSON.stringify(item)}`;
    }

    function cloudRecordChanged(value, baselineValue) {
      return JSON.stringify(value) !== JSON.stringify(baselineValue);
    }

    function cloudRecordTimestamp(record, fallback) {
      const timestamp = record && typeof record === "object"
        ? record.updatedAt || record.updated_at || record.modifiedAt || record.timestamp || record.createdAt || record.date
        : "";
      const time = parseUtcTimestamp(timestamp || "").getTime();
      const fallbackTime = parseUtcTimestamp(fallback || "").getTime();
      return Number.isFinite(time) ? time : fallbackTime || 0;
    }

    function mergeCloudCollection(baselineRows, localRows, remoteRows, localTimestamp, remoteTimestamp) {
      const toMap = (rows) => new Map((Array.isArray(rows) ? rows : []).map((item, index) => [collectionItemId(item, index), item]));
      const baseline = toMap(baselineRows);
      const local = toMap(localRows);
      const remote = toMap(remoteRows);
      const ids = new Set([...baseline.keys(), ...local.keys(), ...remote.keys()]);
      const merged = [];
      ids.forEach((id) => {
        const before = baseline.get(id);
        const localItem = local.get(id);
        const remoteItem = remote.get(id);
        if (localItem === undefined) {
          if (remoteItem !== undefined) merged.push(remoteItem);
          return;
        }
        if (remoteItem === undefined) {
          merged.push(localItem);
          return;
        }
        if (before === undefined) {
          const localTime = cloudRecordTimestamp(localItem, localTimestamp);
          const remoteTime = cloudRecordTimestamp(remoteItem, remoteTimestamp);
          merged.push(localTime > remoteTime ? localItem : remoteItem);
          return;
        }
        const localChanged = cloudRecordChanged(localItem, before);
        const remoteChanged = cloudRecordChanged(remoteItem, before);
        if (localChanged && !remoteChanged) {
          merged.push(localItem);
        } else if (remoteChanged && !localChanged) {
          merged.push(remoteItem);
        } else if (localChanged && remoteChanged) {
          const localTime = cloudRecordTimestamp(localItem, localTimestamp);
          const remoteTime = cloudRecordTimestamp(remoteItem, remoteTimestamp);
          merged.push(localTime > remoteTime ? localItem : remoteItem);
        } else {
          merged.push(remoteItem);
        }
      });
      return merged;
    }

    function mergeCloudStoreRows(localRow, remoteRow, baseline, localTimestamp) {
      const merged = { ...remoteRow };
      const remoteTimestamp = remoteRow.updated_at || "";
      const base = baseline || {};
      ["products", "sales", "customers", "debts", "installments"].forEach((key) => {
        merged[key] = mergeCloudCollection(base[key], localRow[key], remoteRow[key], localTimestamp, remoteTimestamp);
      });
      const localSettings = localRow.settings && typeof localRow.settings === "object" ? localRow.settings : {};
      const remoteSettings = remoteRow.settings && typeof remoteRow.settings === "object" ? remoteRow.settings : {};
      const baseSettings = base.settings && typeof base.settings === "object" ? base.settings : {};
      const localExtras = localSettings.xurmaSale && typeof localSettings.xurmaSale === "object" ? localSettings.xurmaSale : {};
      const remoteExtras = remoteSettings.xurmaSale && typeof remoteSettings.xurmaSale === "object" ? remoteSettings.xurmaSale : {};
      const baseExtras = baseSettings.xurmaSale && typeof baseSettings.xurmaSale === "object" ? baseSettings.xurmaSale : {};
      const mergedExtras = { ...remoteExtras };
      [
        "categories", "purchases", "expenses", "expenseCategories", "staffUsers", "suppliers", "waste",
        "deliveryCities", "activities", "safeTransactions"
      ].forEach((key) => {
        mergedExtras[key] = mergeCloudCollection(baseExtras[key], localExtras[key], remoteExtras[key], localTimestamp, remoteTimestamp);
      });
      const localBalance = Number(localExtras.safeBalance);
      const remoteBalance = Number(remoteExtras.safeBalance);
      if (Number.isFinite(localBalance) && Number.isFinite(remoteBalance)) {
        const transactionIds = (rows) => new Set((Array.isArray(rows) ? rows : []).map((item, index) => collectionItemId(item, index)));
        const remoteIds = transactionIds(remoteExtras.safeTransactions);
        const baselineIds = transactionIds(baseExtras.safeTransactions);
        const localAdded = (Array.isArray(localExtras.safeTransactions) ? localExtras.safeTransactions : [])
          .filter((item, index) => !baselineIds.has(collectionItemId(item, index)));
        const signedAmount = (item) => {
          const amount = Math.max(0, Number(item && item.amount) || 0);
          return item && /^(withdraw|withdrawal|expense)$/i.test(String(item.type || "")) ? -amount : amount;
        };
        const localEffect = localAdded.reduce((total, item) => total + signedAmount(item), 0);
        const baseBalance = Number(baseExtras.safeBalance);
        const untrackedLocalChange = Number.isFinite(baseBalance) ? localBalance - baseBalance - localEffect : 0;
        const localTransactionsNotRemote = localAdded
          .filter((item, index) => !remoteIds.has(collectionItemId(item, index)))
          .reduce((total, item) => total + signedAmount(item), 0);
        mergedExtras.safeBalance = remoteBalance + untrackedLocalChange + localTransactionsNotRemote;
      }
      const mergedSettings = { ...remoteSettings };
      const localSettingsTime = parseUtcTimestamp(localSettings.updatedAt || localTimestamp).getTime() || 0;
      const remoteSettingsTime = parseUtcTimestamp(remoteSettings.updatedAt || remoteTimestamp).getTime() || 0;
      if (!baseline && localSettingsTime > remoteSettingsTime) {
        Object.assign(mergedSettings, localSettings);
      }
      new Set([...Object.keys(baseSettings), ...Object.keys(localSettings), ...Object.keys(remoteSettings)]).forEach((key) => {
        if (key === "xurmaSale") return;
        if (!baseline) return;
        const localChanged = cloudRecordChanged(localSettings[key], baseSettings[key]);
        const remoteChanged = cloudRecordChanged(remoteSettings[key], baseSettings[key]);
        if (localChanged && !remoteChanged) mergedSettings[key] = localSettings[key];
        else if (localChanged && remoteChanged && localSettingsTime > remoteSettingsTime) mergedSettings[key] = localSettings[key];
      });
      mergedSettings.xurmaSale = mergedExtras;
      merged.settings = mergedSettings;
      merged.updated_at = getIraqNow().toISOString();
      return merged;
    }

    async function syncStoreData() {
      if (!supabaseClient || !currentAuthUser || !cloudAccountReady) return false;
      if (cloudSyncInFlight) {
        cloudSyncDirty = true;
        return false;
      }
      if (!navigator.onLine) {
        cloudSyncDirty = true;
        markCloudSyncPending();
        setCloudSyncStatus("offline");
        return false;
      }
      cloudSyncInFlight = true;
      cloudSyncDirty = false;
      setCloudSyncStatus("saving");
      let saved = false;
      try {
        const imagesUploaded = await syncPendingImages();
        if (!imagesUploaded) {
          markCloudSyncPending();
          cloudSyncDirty = true;
          setCloudSyncStatus("error", "هەندێک وێنە بۆ هەور نەنێردران؛ کاتێک پەیوەندی باشتر بوو دووبارە هەوڵ دەدرێتەوە.");
          return false;
        }
        const userId = effectiveCloudUserId();
        const mutations = await getMutationOutbox(userId);
        for (const mutation of mutations) {
          const { error: mutationError } = await supabaseClient.rpc("apply_store_mutation", {
            mutation_idempotency_key: mutation.idempotencyKey,
            mutation_operation: mutation.operation,
            mutation_payload: mutation.payload
          });
          if (mutationError) throw mutationError;
          await ackMutation(mutation.idempotencyKey);
        }
        const baseline = await readCloudSyncBaseline(userId);
        const { data: remoteRow, error: fetchError } = await supabaseClient
          .from("store_data")
          .select("*")
          .eq("user_id", userId)
          .maybeSingle();
        if (fetchError) throw fetchError;
        let payload = collectCloudStorePayload();
        if (remoteRow) {
          let localTimestamp = getIraqNow().toISOString();
          try {
            const pending = JSON.parse(localStorage.getItem("xurma_sync_pending") || "null");
            if (pending && pending.user_id === userId && pending.updated_at) {
              localTimestamp = pending.updated_at;
            }
          } catch (error) {
            console.error("XURMA SALE pending sync timestamp could not be read:", error);
          }
          const baselineTimestamp = parseUtcTimestamp(baseline && baseline.updated_at || "").getTime() || 0;
          const remoteTimestamp = parseUtcTimestamp(remoteRow.updated_at || "").getTime() || 0;
          if (!baseline || remoteTimestamp > baselineTimestamp) {
            payload = mergeCloudStoreRows(payload, remoteRow, baseline, localTimestamp);
            applyCloudStoreRow(payload);
          }
        }
        const { error } = await supabaseClient
          .from("store_data")
          .upsert({ ...payload, store_id: "default" }, { onConflict: "user_id,store_id" });
        if (error) {
          markCloudSyncPending();
          setCloudSyncStatus("error", formatCloudError(error));
          cloudSyncDirty = true;
          return false;
        }
        saved = true;
        try {
          await saveCloudSyncBaseline(userId, payload);
        } catch (baselineError) {
          console.error("XURMA SALE cloud sync baseline could not be saved:", baselineError);
        }
        clearCloudSyncPending(effectiveCloudUserId());
        setCloudSyncStatus("saved");
        return true;
      } catch (error) {
        markCloudSyncPending();
        setCloudSyncStatus("error", formatCloudError(error));
        cloudSyncDirty = true;
        return false;
      } finally {
        cloudSyncInFlight = false;
        if (saved && cloudSyncDirty) queueCloudSync();
      }
    }

    function queueCloudSync() {
      if (cloudSyncSuppressed || !currentAuthUser) return;
      cloudSyncDirty = true;
      if (!navigator.onLine) {
        markCloudSyncPending();
        setCloudSyncStatus("offline");
        return;
      }
      if (!cloudAccountReady) {
        markCloudSyncPending();
        return;
      }
      setCloudSyncStatus("saving");
      window.clearTimeout(cloudSyncTimer);
      cloudSyncTimer = window.setTimeout(() => {
        syncStoreData();
      }, 2000);
    }

    function applyCloudStoreRow(row) {
      const cloudSettings = row.settings && typeof row.settings === "object" && !Array.isArray(row.settings)
        ? row.settings
        : {};
      const extras = cloudSettings.xurmaSale && typeof cloudSettings.xurmaSale === "object" && !Array.isArray(cloudSettings.xurmaSale)
        ? cloudSettings.xurmaSale
        : {};
      const settings = { ...defaultStoreSettings, ...cloudSettings };
      delete settings.xurmaSale;
      const arrayJSON = (value, fallback = []) => JSON.stringify(Array.isArray(value) ? value : fallback);
      const expenseCategories = Array.isArray(extras.expenseCategories) && extras.expenseCategories.length
        ? extras.expenseCategories
        : expenseCategoryDefaults;
      const staffUsers = normalizeStaffUsers(extras.staffUsers);
      const safeBalance = Number(extras.safeBalance);
      const currency = extras.currency === "USD" ? "USD" : "IQD";
      settings.displayCurrency = cloudSettings.displayCurrency === "USD" || cloudSettings.displayCurrency === "IQD"
        ? cloudSettings.displayCurrency
        : currency;
      settings.exchangeRateIqdPerUsd = Number.isFinite(Number(settings.exchangeRateIqdPerUsd)) && Number(settings.exchangeRateIqdPerUsd) > 0
        ? Number(settings.exchangeRateIqdPerUsd)
        : defaultStoreSettings.exchangeRateIqdPerUsd;
      const values = {
        xurma_products: arrayJSON(row.products),
        xurma_invoices: arrayJSON(row.sales),
        xurma_customers: arrayJSON(row.customers),
        xurma_debts_ledger: arrayJSON(row.debts),
        xurma_installments: arrayJSON(row.installments),
        xurma_categories: arrayJSON(extras.categories, categoryDefaults),
        xurma_purchases: arrayJSON(extras.purchases),
        xurma_expenses: arrayJSON(extras.expenses),
        xurma_expense_categories: arrayJSON(expenseCategories, expenseCategoryDefaults),
        xurma_staff_users: arrayJSON(staffUsers),
        xurma_suppliers: arrayJSON(extras.suppliers),
        xurma_waste: arrayJSON(extras.waste),
        xurma_delivery_cities: arrayJSON(extras.deliveryCities),
        xurma_activities: arrayJSON(extras.activities),
        xurma_safe_transactions: arrayJSON(extras.safeTransactions),
        xurma_safe_balance: String(Number.isFinite(safeBalance) && safeBalance >= 0 ? safeBalance : 0),
        xurma_currency: currency,
        xurma_store_settings: JSON.stringify(settings)
      };
      cloudSyncSuppressed = true;
      try {
        if (!writeStorageAtomically(values)) {
          throw new Error("Cloud data could not be saved to local storage.");
        }
        moduleState.products = JSON.parse(values.xurma_products);
        moduleState.invoices = JSON.parse(values.xurma_invoices);
        moduleState.customers = JSON.parse(values.xurma_customers);
        moduleState.debtsLedger = JSON.parse(values.xurma_debts_ledger);
        moduleState.installments = JSON.parse(values.xurma_installments);
        moduleState.categories = JSON.parse(values.xurma_categories);
        moduleState.purchases = JSON.parse(values.xurma_purchases);
        moduleState.expenses = JSON.parse(values.xurma_expenses);
        moduleState.expenseCategories = JSON.parse(values.xurma_expense_categories);
        moduleState.staffUsers = staffUsers;
        if (activeSession.role === "staff") {
          const terminalStaff = readTerminalStaffSession();
          if (terminalStaff && !staffCloudOwnerId) {
            setActiveSession(terminalStaff);
          } else {
            const currentStaff = staffUsers.find((staff) =>
            staff.id === activeSession.staffId && staff.active && !staff.deleted
            );
            if (currentStaff) {
              setActiveSession({
                role: "staff",
                staffId: activeSession.staffId,
                name: activeSession.name || currentStaff.name,
                permissions: activeSession.permissions && Object.keys(activeSession.permissions).length
                  ? activeSession.permissions
                  : currentStaff.permissions
              });
            } else {
              setActiveSession(activeSession);
            }
          }
          const visibleScreen = Object.entries(screens).find(([, screen]) => !screen.hidden);
          if (visibleScreen && !canActiveSessionOpenScreen(visibleScreen[0])) {
            showScreen(firstPermittedStaffScreen());
          }
        }
        moduleState.suppliers = JSON.parse(values.xurma_suppliers);
        moduleState.waste = JSON.parse(values.xurma_waste);
        moduleState.deliveryCities = JSON.parse(values.xurma_delivery_cities);
        moduleState.activities = JSON.parse(values.xurma_activities);
        moduleState.safeTransactions = JSON.parse(values.xurma_safe_transactions);
        moduleState.safeBalance = Number(values.xurma_safe_balance);
        moduleState.currency = currency;
        moduleState.storeSettings = settings;
        const refreshedProfiles = storeProfiles.map((profile) => profile.id === activeStoreProfileId
          ? { ...profile, data: { ...profile.data, ...values } }
          : profile);
        if (refreshedProfiles.some((profile) => profile.id === activeStoreProfileId)) {
          if (!writeStorageAtomically({ [storeProfilesStorageKey()]: JSON.stringify(refreshedProfiles) })) {
            throw new Error("Cloud data could not be saved to the active store profile.");
          }
          storeProfiles = refreshedProfiles;
          renderStoreProfiles();
        }
      } finally {
        cloudSyncSuppressed = false;
      }
    }

    async function fetchCloudProfile(userId) {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        let { data, error } = await supabaseClient
          .from("profiles")
          .select("shop_name, business_type, profession_name, enabled_modules, phone, plan_type, subscription_status, expires_at, is_admin, is_super_admin")
          .eq("id", userId)
          .maybeSingle();
        const errorMessage = error ? formatCloudError(error) : "";
        const missingBusinessDetailsColumn = error &&
          /(business_type|profession_name|enabled_modules)/i.test(errorMessage) &&
          /column|schema cache|does not exist|not found/i.test(errorMessage);
        if (missingBusinessDetailsColumn) {
          ({ data, error } = await supabaseClient
            .from("profiles")
            .select("shop_name, phone, plan_type, subscription_status, expires_at, is_admin, is_super_admin")
            .eq("id", userId)
            .maybeSingle());
          if (!error && data) data = { ...data, business_type: "", profession_name: "", enabled_modules: null };
        }
        if (error) throw error;
        if (data) return data;
        if (attempt < 2) {
          await new Promise((resolve) => window.setTimeout(resolve, 350));
        }
      }
      if (staffCloudOwnerId && userId !== currentAuthUser?.id) {
        return {
          shop_name: "",
          business_type: "",
          profession_name: "",
          enabled_modules: null,
          phone: "",
          plan_type: "annual",
          subscription_status: "active",
          expires_at: null,
          is_admin: false,
          is_super_admin: false
        };
      }
      const metadata = currentAuthUser?.id === userId &&
        currentAuthUser.user_metadata &&
        typeof currentAuthUser.user_metadata === "object"
        ? currentAuthUser.user_metadata
        : {};
      const defaultProfile = {
        id: userId,
        shop_name: typeof metadata.shop_name === "string" ? metadata.shop_name.trim() : "",
        business_type: typeof metadata.business_type === "string" ? metadata.business_type.trim() : "",
        profession_name: typeof metadata.profession_name === "string" ? metadata.profession_name.trim() : "",
        phone: typeof metadata.phone === "string" ? metadata.phone.trim() : "",
        plan_type: "trial"
      };
      let { data, error } = await supabaseClient
        .from("profiles")
        .upsert(defaultProfile, { onConflict: "id", ignoreDuplicates: true })
        .select("shop_name, business_type, profession_name, enabled_modules, phone, plan_type, subscription_status, expires_at, is_admin, is_super_admin")
        .maybeSingle();
      const errorMessage = error ? formatCloudError(error) : "";
      const missingBusinessDetailsColumn = error &&
        /(business_type|profession_name|enabled_modules)/i.test(errorMessage) &&
        /column|schema cache|does not exist|not found/i.test(errorMessage);
      if (missingBusinessDetailsColumn) {
        ({ data, error } = await supabaseClient
          .from("profiles")
          .upsert({
            id: userId,
            shop_name: defaultProfile.shop_name,
            phone: defaultProfile.phone,
            plan_type: "trial"
          }, { onConflict: "id", ignoreDuplicates: true })
          .select("shop_name, phone, plan_type, subscription_status, expires_at, is_admin, is_super_admin")
          .maybeSingle());
        if (!error && data) {
          data = {
            ...data,
            business_type: defaultProfile.business_type,
            profession_name: defaultProfile.profession_name,
            enabled_modules: null
          };
        }
      }
      if (error) throw error;
      if (data) return data;
      throw new Error("پڕۆفایلی هەژمارەکەت نەتوانرا دروست بکرێت.");
    }

    function cacheCloudProfile(userId, profile) {
      try {
        localStorage.setItem(`xurma_cloud_cached_profile_${userId}`, JSON.stringify(profile));
      } catch (error) {
        storageFailure(error, "زانیاری هەژماری هەور لەسەر ئەم ئامێرە کۆپی نەکرا.");
      }
    }

    function readCachedCloudProfile(userId) {
      try {
        const raw = localStorage.getItem(`xurma_cloud_cached_profile_${userId}`);
        if (raw === null) return null;
        const profile = JSON.parse(raw);
        if (!profile || typeof profile !== "object" || Array.isArray(profile)) {
          throw new TypeError("Cached cloud profile has an invalid format.");
        }
        return profile;
      } catch (error) {
        storageFailure(error, "زانیاری هەژماری پاشەکەوتکراو نەتوانرا بخوێندرێتەوە.");
        return null;
      }
    }

    function isCloudNetworkError(error) {
      const message = formatCloudError(error);
      return !navigator.onLine || error instanceof TypeError || /failed to fetch|network|timeout|connection/i.test(message);
    }

    function getSubscriptionPlanKey(profile) {
      const planType = String(profile.plan_type ?? profile.subscription_plan ?? profile.tier ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
      const planKeys = {
        trial: "trial", trialing: "trial", "7_day_trial": "trial", trial_7_days: "trial",
        free: "free", monthly: "monthly", month: "monthly", "1_month": "monthly",
        semiannual: "semiannual", "6_month": "semiannual", "6_months": "semiannual",
        annual: "annual", yearly: "annual", "12_month": "annual", "12_months": "annual"
      };
      return planKeys[planType] || "free";
    }

    function refreshSubscriptionAccess(profile) {
      const planKey = getSubscriptionPlanKey(profile);
      const isAdmin = profile.is_admin === true && profile.is_super_admin === true;
      const expiresAt = profile.expires_at ? parseUtcTimestamp(profile.expires_at).getTime() : NaN;
      const remainingDays = Number.isFinite(expiresAt)
        ? Math.max(0, Math.ceil((expiresAt - Date.now()) / 86400000))
        : null;
      const status = String(profile.subscription_status || "").toLowerCase();
      subscriptionBlocked = !isAdmin && (
        status === "expired" ||
        status === "suspended" ||
        (Number.isFinite(expiresAt) && expiresAt <= Date.now())
      );
      if (typeof window.xurmaSyncSuperAdminUI === "function") {
        window.xurmaSyncSuperAdminUI(profile);
      }
      window.clearTimeout(subscriptionExpiryTimer);
      if (!isAdmin && Number.isFinite(expiresAt) && expiresAt > Date.now()) {
        subscriptionExpiryTimer = window.setTimeout(() => {
          if (!currentAuthProfile) return;
          refreshSubscriptionAccess(currentAuthProfile);
        }, Math.min(expiresAt - Date.now() + 10, 2147483647));
      }
      const planLabel = isAdmin ? translate("systemAdmin") : localizedPlanName(planKey);
      const summary = remainingDays === null ? planLabel : `${planLabel} · ${remainingDays} ${translate("daysRemaining")}`;
      document.querySelectorAll(".cloud-plan-summary").forEach((summaryElement) => {
        summaryElement.textContent = summary;
        summaryElement.hidden = false;
        summaryElement.dataset.planKey = planKey;
        summaryElement.dataset.planAdmin = String(isAdmin);
        summaryElement.dataset.remainingDays = remainingDays === null ? "" : String(remainingDays);
      });
      const settingsPlanSummary = byId("settings-plan-summary");
      settingsPlanSummary.dataset.planKey = planKey;
      settingsPlanSummary.dataset.planAdmin = String(isAdmin);
      settingsPlanSummary.dataset.remainingDays = remainingDays === null ? "" : String(remainingDays);
      document.querySelectorAll(".cloud-status-container").forEach((container) => {
        container.hidden = false;
      });
      byId("settings-account-email").textContent = currentAuthUser ? currentAuthUser.email || "هەژماری هەور" : "هەژماری هەور";
      byId("settings-plan-summary").textContent = summary;
      const notice = byId("subscription-account-notice");
      notice.hidden = !subscriptionBlocked;
      if (subscriptionBlocked) {
        byId("subscription-account-message").textContent = status === "suspended"
          ? "هەژمارەکەت بەهۆی وەستاندنەوە دەستی پێ ناگات."
          : "ماوەی بەشدارییەکەت بەسەرچووە.";
      }
      moduleState.plan = isAdmin ? "annual" : (planKey in planRank ? planKey : "free");
      moduleState.isPro = moduleState.plan !== "free";
      renderSubscriptionPlans();
    }

    function renderVisibleDataScreen() {
      const current = Object.entries(screens).find(([, screen]) => !screen.hidden);
      if (!current) return;
      const renderers = {
        onboarding: renderSlide,
        survey: renderSurveyStep,
        dashboard: renderDashboardReport,
        addProduct: renderCategories,
        customers: renderCustomers,
        customerDetails: renderCustomerDetails,
        installments: renderInstallments,
        debts: renderDebts,
        categories: renderCategoryList,
        purchases: renderPurchases,
        safe: renderSafe,
        expenses: renderExpenses,
        lowStock: renderLowStock,
        expiredItems: renderExpiredItems,
        wastedItems: renderWastedItems,
        deliveryCities: renderDeliveryCities,
        storeSettings: renderStoreSettings,
        activities: renderActivities,
        tutorials: renderTutorials,
        inventory: renderInventory,
        pos: renderPOS,
        sales: renderSales,
        reports: renderReports,
        onlineStore: renderOnlineStore
      };
      if (renderers[current[0]]) renderers[current[0]]();
    }

    function subscribeToStoreChanges(userId) {
      if (cloudRealtimeChannel) {
        supabaseClient.removeChannel(cloudRealtimeChannel).catch(() => {});
      }
      cloudRealtimeChannel = supabaseClient
        .channel(`store-data-${userId}`)
        .on("postgres_changes", {
          event: "*",
          schema: "public",
          table: "store_data",
          filter: `user_id=eq.${userId}`
        }, (change) => {
          if (effectiveCloudUserId() !== userId || !cloudAccountReady || cloudSyncDirty || cloudSyncInFlight) return;
          if (change.eventType === "DELETE") {
            setCloudSyncStatus("error", "The cloud store_data row was removed.");
            return;
          }
          try {
            applyCloudStoreRow(change.new);
            saveCloudSyncBaseline(userId, change.new).catch((error) => {
              console.error("XURMA SALE realtime sync baseline could not be saved:", error);
            });
            setCloudSyncStatus("saved");
            renderVisibleDataScreen();
          } catch (error) {
            setCloudSyncStatus("error", formatCloudError(error));
          }
        })
        .subscribe((status) => {
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            setCloudSyncStatus("error", `Realtime subscription: ${status}`);
          }
        });
    }

    async function loadAuthenticatedUser(user) {
      if (!supabaseClient || !user || passwordRecoveryActive) return;
      if (cloudAccountReady && currentAuthUser && currentAuthUser.id === user.id) return;
      if (authLoadUserId === user.id && authLoadPromise) return authLoadPromise;
      const generation = ++authLoadGeneration;
      authLoadUserId = user.id;
      currentAuthUser = user;
      cloudAccountReady = false;
      authLoadPromise = (async () => {
        try {
          await resolveStaffOwnerForUser(user);
          const terminalStaff = readTerminalStaffSession();
          if (terminalStaff && !staffCloudOwnerId) {
            setActiveSession(terminalStaff);
          }
          const cloudUserId = effectiveCloudUserId();
          let lastAuthUserId;
          let pendingUserId;
          let pendingSyncUserId;
          try {
            lastAuthUserId = localStorage.getItem("xurma_last_auth_user_id");
            pendingUserId = localStorage.getItem("xurma_cloud_local_pending_user");
            const pendingSyncValue = localStorage.getItem("xurma_sync_pending");
            if (pendingSyncValue) {
              try {
                const pendingSync = JSON.parse(pendingSyncValue);
                pendingSyncUserId = pendingSync && typeof pendingSync.user_id === "string" ? pendingSync.user_id : "";
              } catch (error) {
                console.error("XURMA SALE pending cloud sync marker is invalid:", error);
                pendingSyncUserId = "";
              }
            }
          } catch (error) {
            throw new Error(`Local account state could not be read: ${formatCloudError(error)}`);
          }
          if (lastAuthUserId !== cloudUserId && pendingUserId !== cloudUserId && pendingSyncUserId !== cloudUserId) {
            if (!clearLocalStoreData()) {
              throw new Error("Local store data could not be cleared before account switching.");
            }
          }
          try {
            localStorage.setItem("xurma_last_auth_user_id", cloudUserId);
          } catch (error) {
            throw new Error(`Local account state could not be saved: ${formatCloudError(error)}`);
          }
          let profile;
          let storeResult;
          let useLocalCache = false;
          try {
            profile = await fetchCloudProfile(cloudUserId);
            cacheCloudProfile(cloudUserId, profile);
            storeResult = await supabaseClient.from("store_data").select("*").eq("user_id", cloudUserId).maybeSingle();
            if (storeResult.error) throw storeResult.error;
          } catch (error) {
            const cachedProfile = isCloudNetworkError(error) ? readCachedCloudProfile(cloudUserId) : null;
            if (!cachedProfile) throw error;
            profile = cachedProfile;
            storeResult = { data: null, error: null };
            useLocalCache = true;
          }
          if (generation !== authLoadGeneration || currentAuthUser?.id !== user.id) return;
          const userMetadata = user.user_metadata && typeof user.user_metadata === "object"
            ? user.user_metadata
            : {};
          currentAuthProfile = {
            ...profile,
            business_type: profile.business_type || userMetadata.business_type || "",
            profession_name: profile.profession_name || userMetadata.profession_name || ""
          };
          let preserveLocalData = false;
          try {
            preserveLocalData = localStorage.getItem("xurma_cloud_local_pending_user") === cloudUserId ||
              pendingSyncUserId === cloudUserId;
            if (preserveLocalData) localStorage.removeItem("xurma_cloud_local_pending_user");
          } catch (error) {
            throw new Error(`Local cloud migration state could not be read: ${formatCloudError(error)}`);
          }
          preserveLocalData = preserveLocalData || useLocalCache;
          const shopName = (
            (typeof profile.shop_name === "string" && profile.shop_name.trim()) ||
            (typeof userMetadata.shop_name === "string" && userMetadata.shop_name.trim()) ||
            ""
          );
          if (shopName && !profile.shop_name && !useLocalCache && cloudUserId === user.id) {
            supabaseClient.from("profiles").update({
              shop_name: shopName,
              business_type: currentAuthProfile.business_type || null,
              profession_name: currentAuthProfile.profession_name || null
            }).eq("id", user.id).then(({ error }) => {
              if (error) console.error("XURMA SALE profile shop name sync failed:", error);
            }).catch((error) => {
              console.error("XURMA SALE profile shop name sync failed:", error);
            });
          }
          if (!storeResult.data && !preserveLocalData) {
            if (!clearLocalStoreData()) {
              throw new Error("Local store data could not be cleared for the new account.");
            }
            try {
              localStorage.setItem("xurma_last_auth_user_id", cloudUserId);
            } catch (error) {
              throw new Error(`Local account state could not be saved: ${formatCloudError(error)}`);
            }
          }
          initializeStoreProfiles();
          if (storeResult.data && !preserveLocalData) {
            applyCloudStoreRow(storeResult.data);
            try {
              await saveCloudSyncBaseline(cloudUserId, storeResult.data);
            } catch (error) {
              console.error("XURMA SALE initial cloud sync baseline could not be saved:", error);
            }
          }
          if (activeSession.role === "staff" && staffCloudOwnerId) {
            setActiveSession({
              role: "staff",
              staffId: activeSession.staffId,
              name: activeSession.name,
              permissions: activeSession.permissions || {}
            });
          }
          let storeProfileSettingsChanged = false;
          const currentCompanyName = typeof moduleState.storeSettings.companyName === "string"
            ? moduleState.storeSettings.companyName.trim()
            : "";
          const activeProfileObj = storeProfiles.find((entry) => entry.id === activeStoreProfileId);
          const shouldApplyShopName = Boolean(
            shopName && (
              !currentCompanyName ||
              currentCompanyName === "XURMA SALE" ||
              !activeProfileObj ||
              activeProfileObj.name === "XURMA SALE" ||
              activeProfileObj.name === "هەژماری سەرەکی"
            )
          );
          if (!storeResult.data || shouldApplyShopName) {
            const storeSettings = {
              ...moduleState.storeSettings,
              companyName: shopName || "XURMA SALE",
              phone1: moduleState.storeSettings.phone1 || (typeof profile.phone === "string" ? profile.phone : "")
            };
            const serializedSettings = JSON.stringify(storeSettings);
            const activeProfileExists = storeProfiles.some((entry) => entry.id === activeStoreProfileId);
            const nextProfiles = activeProfileExists
              ? storeProfiles.map((entry) => entry.id === activeStoreProfileId
                ? {
                  ...entry,
                  name: shopName || "هەژماری سەرەکی",
                  data: { ...entry.data, ...collectStoreData(), xurma_store_settings: serializedSettings }
                }
                : entry)
              : storeProfiles;
            const storageValues = { xurma_store_settings: serializedSettings };
            if (activeProfileExists) {
              storageValues[storeProfilesStorageKey()] = JSON.stringify(nextProfiles);
            }
            if (!writeStorageAtomically(storageValues)) {
              throw new Error("Shop profile details could not be saved locally.");
            }
            moduleState.storeSettings = storeSettings;
            if (activeProfileExists) {
              storeProfiles = nextProfiles;
              renderStoreProfiles();
            }
            storeProfileSettingsChanged = true;
          }
          initializeStoreProfiles();
          refreshSubscriptionAccess(profile);
          window.xurmaAdminBridge = { showScreen, showToast, closeDrawer, getProfile: () => currentAuthProfile, getUser: () => currentAuthUser };
          if (typeof window.xurmaSyncSuperAdminUI === "function") window.xurmaSyncSuperAdminUI(currentAuthProfile);
          cloudAccountReady = true;
          if (!useLocalCache) subscribeToStoreChanges(cloudUserId);
          if (useLocalCache) {
            cloudSyncDirty = true;
            setCloudSyncStatus(navigator.onLine ? "error" : "offline", "Cloud is unavailable; using the last local data and subscription status.");
          } else if (storeResult.data && !preserveLocalData) {
            setCloudSyncStatus("saved");
            if (storeProfileSettingsChanged) queueCloudSync();
          } else {
            cloudSyncDirty = true;
            await syncStoreData();
          }
          if (navigator.onLine && (pendingSyncBelongsTo(cloudUserId) || hasPendingLocalImages())) {
            cloudSyncDirty = true;
            queueCloudSync();
          }
          if (generation !== authLoadGeneration || currentAuthUser?.id !== user.id) return;
          setAuthMessage("login", "");
          setAuthMessage("signup", "");
          if (screens.splash.hidden) restoreActiveViewOrDashboard();
        } catch (error) {
          if (generation === authLoadGeneration && currentAuthUser?.id === user.id) {
            cloudAccountReady = false;
            if (screens.splash.hidden) showScreen("login");
            setAuthMessage("login", `نەتوانرا داتاکانی هەژمارەکەت باربکرێن. ${formatCloudError(error)}`);
          }
          throw error;
        } finally {
          if (generation === authLoadGeneration) {
            authLoadPromise = null;
            authLoadUserId = "";
          }
        }
      })();
      return authLoadPromise;
    }

    function resetAuthenticatedState() {
      wipeDeviceForAccountChange(false);
      staffCloudOwnerId = "";
      closeDrawer(false);
      drawerModalBackdrop.hidden = true;
      document.body.style.overflow = "";
      authLoadGeneration += 1;
      authLoadPromise = null;
      authLoadUserId = "";
      passwordRecoveryActive = false;
      pendingRecoveryEmail = "";
      const dailyEodModal = byId("sheet-daily-eod-summary");
      if (dailyEodModal && !dailyEodModal.hidden) closeModal(dailyEodModal);
      currentAuthUser = null;
      currentAuthProfile = null;
      byId("drawer-pro-toggle").hidden = true;
      cloudAccountReady = false;
      activeSupabaseSession = false;
      syncAuthNavigation();
      clearLocalStoreData();
      subscriptionBlocked = false;
      window.clearTimeout(subscriptionExpiryTimer);
      cloudSyncDirty = false;
      window.clearTimeout(cloudSyncTimer);
      if (cloudRealtimeChannel && supabaseClient) {
        supabaseClient.removeChannel(cloudRealtimeChannel).catch(() => {});
      }
      cloudRealtimeChannel = null;
      document.querySelectorAll(".cloud-plan-summary, .cloud-sync-status, .cloud-status-container").forEach((element) => {
        element.hidden = true;
      });
      byId("subscription-account-notice").hidden = true;
      byId("login-password").value = "";
      byId("signup-password").value = "";
      setAuthMessage("login", "");
      setAuthMessage("signup", "");
      if (typeof window.xurmaSyncSuperAdminUI === "function") window.xurmaSyncSuperAdminUI(null);
    }

    function setAuthMessage(screenName, message) {
      const messageElement = byId(`${screenName}-message`);
      if (messageElement) messageElement.textContent = message;
    }

    document.querySelectorAll("[data-auth-screen]").forEach((button) => {
      button.addEventListener("click", () => {
        closeDrawer(false);
        setAuthMessage("login", "");
        setAuthMessage("signup", "");
        showScreen(button.dataset.authScreen === "signup" ? "signup" : "login");
      });
    });

    function activatePasswordRecovery(screenName = "resetPassword") {
      if (!passwordRecoveryActive) {
        authLoadGeneration += 1;
        authLoadPromise = null;
        authLoadUserId = "";
      }
      passwordRecoveryActive = true;
      cloudAccountReady = false;
      if (screens.splash.hidden) showScreen(screenName);
    }

    async function initializeCloudAuthentication() {
      authInitializationPending = true;
      syncAuthNavigation();
      const recoveryHash = window.location.hash;
      if (recoveryHash.includes("type=recovery") || recoveryHash.includes("access_token=")) {
        activatePasswordRecovery("resetPassword");
      }
      if (!supabaseClient) {
        syncAuthNavigation();
        setAuthMessage(passwordRecoveryActive ? "reset-password" : "login", "پەیوەندی بە هەوری Supabase بەردەست نییە.");
        return;
      }
      supabaseClient.auth.onAuthStateChange((event, session) => {
        if (suppressStaffAuthStateChange) return;
        const recoveryHash = window.location.hash;
        if (event === "PASSWORD_RECOVERY" ||
            recoveryHash.includes("type=recovery") ||
            recoveryHash.includes("access_token=")) {
          activatePasswordRecovery("resetPassword");
          return;
        }
        if (passwordRecoveryActive) return;
        if (session?.user) {
          activeSupabaseSession = true;
          syncAuthNavigation();
          window.setTimeout(async () => {
            if (authLoadUserId === session.user.id ||
                (cloudAccountReady && currentAuthUser?.id === session.user.id)) {
              return;
            }
            await resolveStaffOwnerForUser(session.user);
            loadAuthenticatedUser(session.user).catch((error) => {
              console.error("XURMA SALE staff/owner session bootstrap failed:", error);
            });
          }, 0);
        } else if (event === "SIGNED_OUT") {
          activeSupabaseSession = false;
          syncAuthNavigation();
          resetAuthenticatedState();
          showScreen("login");
        }
      });
      const { data, error } = await supabaseClient.auth.getSession();
      if (error) throw error;
      activeSupabaseSession = Boolean(data.session?.user);
      syncAuthNavigation();
      if (data.session?.user && !passwordRecoveryActive) {
        await resolveStaffOwnerForUser(data.session.user);
        await loadAuthenticatedUser(data.session.user);
      }
    }

    byId("login-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const submit = byId("login-submit");
      const turnstileContainer = form.querySelector("[data-turnstile]");
      submit.disabled = true;
      setAuthMessage("login", "چوونەژوورەوە...");
      try {
        if (!supabaseClient) throw new Error("پەیوەندی بە هەوری Supabase بەردەست نییە.");
        const email = new FormData(form).get("email").toString().trim();
        const password = new FormData(form).get("password").toString();
        const captchaToken = await requireTurnstileToken(turnstileContainer);
        const { data, error } = await supabaseClient.auth.signInWithPassword({
          email,
          password,
          options: { captchaToken }
        });
        if (error) throw error;
        activeSupabaseSession = Boolean(data.session?.user);
        syncAuthNavigation();
        if (data.user) await loadAuthenticatedUser(data.user);
      } catch (error) {
        setAuthMessage("login", formatCloudError(error));
      } finally {
        submit.disabled = false;
        resetTurnstile(turnstileContainer);
      }
    });

    byId("signup-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const submit = byId("signup-submit");
      const turnstileContainer = form.querySelector("[data-turnstile]");
      submit.disabled = true;
      setAuthMessage("signup", "هەژمارەکەت دروست دەکرێت...");
      try {
        if (!supabaseClient) throw new Error("پەیوەندی بە هەوری Supabase بەردەست نییە.");
        const formData = new FormData(form);
        const shopName = formData.get("shop_name").toString().trim();
        const businessType = formData.get("business_type").toString().trim();
        const professionName = formData.get("profession_name").toString().trim();
        const phone = formData.get("phone").toString().trim();
        const email = formData.get("email").toString().trim();
        const password = formData.get("password").toString();
        const captchaToken = await requireTurnstileToken(turnstileContainer);
        const { data, error } = await supabaseClient.auth.signUp({
          email,
          password,
          options: {
            captchaToken,
            data: { shop_name: shopName, business_type: businessType, profession_name: professionName, phone }
          }
        });
        if (error) throw error;
        if (data.user && data.session) {
          activeSupabaseSession = true;
          syncAuthNavigation();
          await loadAuthenticatedUser(data.user);
        } else {
          form.reset();
          setAuthMessage("signup", "هەژمارەکە دروست کرا. تکایە ئیمەیڵەکەت پشتڕاست بکەرەوە، پاشان بچۆ ژوورەوە.");
        }
      } catch (error) {
        setAuthMessage("signup", formatCloudError(error));
      } finally {
        submit.disabled = false;
        resetTurnstile(turnstileContainer);
      }
    });

    byId("forgot-password-open").addEventListener("click", () => {
      const form = byId("forgot-password-form");
      form.reset();
      setAuthMessage("forgot-password", "");
      const loginEmail = byId("login-email").value.trim();
      if (loginEmail) byId("forgot-password-email").value = loginEmail;
      openModal("sheet-forgot-password");
    });

    byId("forgot-password-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const submit = byId("forgot-password-submit");
      const turnstileContainer = form.querySelector("[data-turnstile]");
      const email = byId("forgot-password-email").value.trim();
      submit.disabled = true;
      setAuthMessage("forgot-password", "ناردنی کۆد...");
      try {
        if (!supabaseClient) throw new Error("پەیوەندی بە هەوری Supabase بەردەست نییە.");
        const captchaToken = await requireTurnstileToken(turnstileContainer);
        const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin + window.location.pathname,
          captchaToken
        });
        if (error) throw error;
        pendingRecoveryEmail = email;
        byId("recovery-otp-code").value = "";
        setAuthMessage("verify-otp", "کۆدی پشتڕاستکردنەوە بۆ ئیمەیڵەکەت نێردرا. تکایە Inbox یان Spam بپشکنە.");
        closeModal(byId("sheet-forgot-password"));
        activatePasswordRecovery("verifyOtp");
      } catch (error) {
        setAuthMessage("forgot-password", formatCloudError(error));
      } finally {
        submit.disabled = false;
        resetTurnstile(turnstileContainer);
      }
    });

    byId("recovery-otp-code").addEventListener("input", (event) => {
      event.currentTarget.value = normalizeDigits(event.currentTarget.value);
    });

    byId("verify-otp-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const codeInput = byId("recovery-otp-code");
      const submit = byId("verify-otp-submit");
      const turnstileContainer = form.querySelector("[data-turnstile]");
      const code = normalizeDigits(codeInput.value.trim());
      codeInput.value = code;
      submit.disabled = true;
      try {
        if (!/^[0-9]{6,8}$/.test(code)) {
          setAuthMessage("verify-otp", "تکایە کۆدی پشتڕاستکردنەوە (٦ تا ٨ ژمارە) بە دروستی بنووسە.");
          return;
        }
        if (!pendingRecoveryEmail) throw new Error("ئیمەیڵی گەڕاندنەوەی وشەی نهێنی لەدەستچووە. تکایە دووبارە داواکاری بکە.");
        if (!supabaseClient) throw new Error("پەیوەندی بە هەوری Supabase بەردەست نییە.");
        setAuthMessage("verify-otp", "پشتڕاستکردنەوەی کۆد...");
        const captchaToken = await requireTurnstileToken(turnstileContainer);
        const { data, error } = await supabaseClient.auth.verifyOtp({
          email: pendingRecoveryEmail,
          token: code,
          type: "recovery",
          options: { captchaToken }
        });
        if (error) throw error;
        if (!data.user || !data.session) throw new Error("کۆدەکە پشتڕاست نەکرایەوە. تکایە دووبارە هەوڵ بدە.");
        passwordRecoveryActive = true;
        cloudAccountReady = false;
        byId("reset-password-form").reset();
        setAuthMessage("reset-password", "");
        setAuthMessage("verify-otp", "");
        showScreen("resetPassword");
      } catch (error) {
        setAuthMessage(
          "verify-otp",
          `${formatCloudError(error)} ئەگەر کۆدی پشتڕاستکردنەوە لە ئیمەیڵەکەتدا نەگەیشت، کلیک لەسەر لینکی "Reset password" لە ناو ئیمەیڵەکە بکە؛ ئەوەش ڕاستەوخۆ پەڕەی دانانی وشەی نهێنی نوێ دەکاتەوە.`
        );
      } finally {
        submit.disabled = false;
        resetTurnstile(turnstileContainer);
      }
    });

    byId("resend-recovery-otp").addEventListener("click", async (event) => {
      const button = event.currentTarget;
      const turnstileContainer = byId("verify-otp-form").querySelector("[data-turnstile]");
      button.disabled = true;
      try {
        if (!pendingRecoveryEmail) throw new Error("ئیمەیڵی گەڕاندنەوەی وشەی نهێنی لەدەستچووە. تکایە دووبارە داواکاری بکە.");
        if (!supabaseClient) throw new Error("پەیوەندی بە هەوری Supabase بەردەست نییە.");
        setAuthMessage("verify-otp", "ناردنەوەی کۆد...");
        const captchaToken = await requireTurnstileToken(turnstileContainer);
        const { error } = await supabaseClient.auth.resetPasswordForEmail(pendingRecoveryEmail, {
          redirectTo: window.location.origin + window.location.pathname,
          captchaToken
        });
        if (error) throw error;
        setAuthMessage("verify-otp", "کۆدی پشتڕاستکردنەوە بە سەرکەوتوویی نێردرایەوە.");
      } catch (error) {
        setAuthMessage("verify-otp", formatCloudError(error));
      } finally {
        button.disabled = false;
        resetTurnstile(turnstileContainer);
      }
    });

    byId("reset-password-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const submit = byId("reset-password-submit");
      const newPassword = byId("reset-new-password").value;
      const confirmPassword = byId("reset-confirm-password").value;
      submit.disabled = true;
      try {
        if (newPassword.length < 6 || newPassword !== confirmPassword) {
          setAuthMessage("reset-password", "وشەی نهێنییەکان یەکسان نین یان کەمترن لە ٦ پیت.");
          return;
        }
        if (!supabaseClient) throw new Error("پەیوەندی بە هەوری Supabase بەردەست نییە.");
        setAuthMessage("reset-password", "پاشەکەوتکردن...");
        const { data, error } = await supabaseClient.auth.updateUser({ password: newPassword });
        if (error) throw error;
        const user = data.user;
        if (!user) throw new Error("نەتوانرا زانیاری هەژمارەکەت دوای نوێکردنەوە وەربگیرێت.");
        pendingRecoveryEmail = "";
        passwordRecoveryActive = false;
        if (window.location.hash) {
          window.history.replaceState(null, "", window.location.pathname + window.location.search);
        }
        form.reset();
        setAuthMessage("reset-password", "");
        showToast("وشەی نهێنی بە سەرکەوتوویی نوێکرایەوە.");
        try {
          await loadAuthenticatedUser(user);
        } catch (loadError) {
          setAuthMessage("login", `نەتوانرا داتاکانی هەژمارەکەت باربکرێن. ${formatCloudError(loadError)}`);
        }
      } catch (error) {
        setAuthMessage("reset-password", formatCloudError(error));
      } finally {
        submit.disabled = false;
      }
    });

    async function cancelPasswordRecovery(button, messageScreen) {
      button.disabled = true;
      try {
        if (!supabaseClient) throw new Error("پەیوەندی بە هەوری Supabase بەردەست نییە.");
        if (window.location.hash) {
          window.history.replaceState(null, "", window.location.pathname + window.location.search);
        }
        const { error } = await supabaseClient.auth.signOut();
        if (error) throw error;
        resetAuthenticatedState();
        showScreen("login");
      } catch (error) {
        setAuthMessage(messageScreen, formatCloudError(error));
      } finally {
        button.disabled = false;
      }
    }

    byId("reset-password-cancel").addEventListener("click", (event) => {
      cancelPasswordRecovery(event.currentTarget, "reset-password");
    });

    byId("verify-otp-cancel").addEventListener("click", (event) => {
      cancelPasswordRecovery(event.currentTarget, "verify-otp");
    });

    document.querySelectorAll("[data-auth-logout]").forEach((button) => {
      button.addEventListener("click", async () => {
        if (!window.confirm("ئایا دڵنیایت لە چوونەدەرەوە لە هەژمارەکەت؟")) {
          return;
        }
        button.disabled = true;
        try {
          if (!supabaseClient) throw new Error("پەیوەندی بە هەوری Supabase بەردەست نییە.");
          const { error } = await supabaseClient.auth.signOut();
          if (error) throw error;
          wipeDeviceForAccountChange(true);
          clearSavedActiveView();
          clearStartupSplashSeen();
          resetAuthenticatedState();
          showScreen("login");
        } catch (error) {
          showToast(`چوونەدەرەوە سەرکەوتوو نەبوو. ${formatCloudError(error)}`);
        } finally {
          button.disabled = false;
        }
      });
    });

    byId("auth-delete-account").addEventListener("click", async (event) => {
      const button = event.currentTarget;
      if (!currentAuthUser || !(await requireDeletePassword()) ||
          !window.confirm("دڵنیایت لە سڕینەوەی هەژمارەکەت؟ هەموو داتای فرۆشگا و زانیارییەکانی هەژمارەکەت بە یەکجاری دەسڕدرێنەوە و ناتوانرێنەوە بگەڕێندرێنەوە.")) {
        return;
      }
      button.disabled = true;
      const userId = effectiveCloudUserId();
      try {
        if (!supabaseClient) throw new Error("پەیوەندی بە هەوری Supabase بەردەست نییە.");
        cloudAccountReady = false;
        window.clearTimeout(cloudSyncTimer);
        while (cloudSyncInFlight) {
          await new Promise((resolve) => window.setTimeout(resolve, 50));
        }
        const { data: deleted, error: deleteError } = await supabaseClient.rpc("delete_owner_account", {
          candidate_pin: verifiedActionPin
        });
        if (deleteError) throw deleteError;
        if (deleted !== true) throw new Error("Account deletion PIN could not be verified.");
        if (!clearLocalStoreData()) {
          throw new Error("داتای فرۆشگا نەتوانرا لەسەر ئەم ئامێرە پاک بکرێتەوە.");
        }
        const { error: signOutError } = await supabaseClient.auth.signOut();
        if (signOutError) throw signOutError;
        wipeDeviceForAccountChange(true);
        resetAuthenticatedState();
        showScreen("login");
        showToast("هەژمارەکەت و هەموو داتاکانت بە یەکجاری سڕدرانەوە.");
      } catch (error) {
        showToast(`سڕینەوەی هەژمارەکە سەرکەوتوو نەبوو. ${formatCloudError(error)}`);
      } finally {
        button.disabled = false;
      }
    });

    window.addEventListener("online", () => {
      if (currentAuthUser && cloudAccountReady) {
        cloudSyncDirty = true;
        markCloudSyncPending();
      }
      if (currentAuthUser && cloudAccountReady && !cloudRealtimeChannel) {
        subscribeToStoreChanges(currentAuthUser.id);
      }
      if (cloudSyncDirty) queueCloudSync();
    });

    window.addEventListener("offline", () => {
      if (currentAuthUser) {
        setCloudSyncStatus("offline");
        if (cloudSyncDirty) markCloudSyncPending();
      }
    });

    function resumePendingCloudSync() {
      if (!currentAuthUser || !cloudAccountReady || !navigator.onLine) return;
      if (cloudSyncDirty || pendingSyncBelongsTo(currentAuthUser.id) || hasPendingLocalImages()) {
        cloudSyncDirty = true;
        queueCloudSync();
      }
    }

    window.addEventListener("focus", resumePendingCloudSync);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        resumePendingCloudSync();
        checkDailyEodSummary();
      }
    });
    window.setInterval(checkDailyEodSummary, 60_000);

    initializeCloudAuthentication().then(() => {
      authInitializationPending = false;
      if (splashTransitionPending && (startupSplashSkipped || !screens.splash.hidden)) {
        enterAfterSplash();
      }
    }).catch((error) => {
      authInitializationPending = false;
      setAuthMessage(passwordRecoveryActive ? "reset-password" : "login", `پەیوەندی هەور سەرکەوتوو نەبوو. ${formatCloudError(error)}`);
      const continueSplash = splashTransitionPending;
      splashTransitionPending = false;
      if (continueSplash && (startupSplashSkipped || !screens.splash.hidden)) {
        enterAfterSplash();
      }
    });

    function createBackupEnvelope() {
      const data = {};
      for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index);
        if (key && key.startsWith("xurma_") && !key.startsWith("xurma_cloud_cached_profile_") && key !== "xurma_cloud_local_pending_user" && key !== "xurma_sync_pending" && key !== "xurma_device_id") {
          data[key] = localStorage.getItem(key);
        }
      }
      return { format: "xurma-sale-backup", version: 1, exportedAt: getIraqNow().toISOString(), data };
    }

    function runDailyAutoBackup() {
      if (!appPreferences.automaticDailyBackup || !hasPlan("annual")) {
        return;
      }
      const today = todayISO();
      try {
        if (localStorage.getItem("xurma_auto_backup_date") === today) {
          return;
        }
        const envelope = createBackupEnvelope();
        delete envelope.data.xurma_auto_backup_snapshot;
        delete envelope.data.xurma_auto_backup_date;
        const values = {
          xurma_auto_backup_snapshot: JSON.stringify(envelope),
          xurma_auto_backup_date: today
        };
        if (persistValuesAtomically(values, "باکئەپی ئۆتۆماتیک پاشەکەوت نەکرا.")) {
          showToast("باکئەپی ڕۆژانە لەسەر ئەم ئامێرە پاشەکەوت کرا.");
        }
      } catch (error) {
        storageFailure(error, "باکئەپی ڕۆژانە دروست نەکرا.");
      }
    }

    function renderBackupDate() {
      const label = byId("backup-last-date");
      if (!label) {
        return;
      }
      try {
        const value = localStorage.getItem("xurma_last_backup_at");
        label.textContent = value
          ? `${translate("lastBackup")}: ${formatIraqDateTime(value)}`
          : `${translate("lastBackup")}: ${translate("backupNotYet")}`;
      } catch (error) {
        storageFailure(error, "بەرواری دوایین باکئەپ نەتوانرا بخوێندرێتەوە.");
      }
    }

    function downloadBackup(source = "manual") {
      try {
        const blob = new Blob([JSON.stringify(createBackupEnvelope(), null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `xurma-sale-backup-${todayISO()}.json`;
        document.body.append(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        localStorage.setItem("xurma_last_backup_at", getIraqNow().toISOString());
        renderBackupDate();
        showToast(source === "drive"
          ? "فایلی باکئەپ دابەزێنرا؛ دەتوانیت لە Google Drive خۆت بیپارێزیت."
          : "فایلی باکئەپ بە سەرکەوتوویی دابەزێنرا.");
        return true;
      } catch (error) {
        storageFailure(error, "فایلی باکئەپ دروست نەکرا.");
        return false;
      }
    }

    function restoreBackupEnvelope(envelope) {
      if (!envelope || envelope.format !== "xurma-sale-backup" || envelope.version !== 1 ||
          !envelope.data || typeof envelope.data !== "object" || Array.isArray(envelope.data)) {
        throw new TypeError("فایلی باکئەپ ناسراو نییە.");
      }
      const entries = Object.entries(envelope.data).filter(([key]) => key !== "xurma_device_id");
      if (!entries.length || entries.some(([key, value]) => !/^xurma_[a-z0-9_-]+$/i.test(key) || typeof value !== "string")) {
        throw new TypeError("ناوەڕۆکی فایلی باکئەپ دروست نییە.");
      }
      const currentKeys = [];
      for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index);
        if (key && key.startsWith("xurma_") && !key.startsWith("xurma_cloud_cached_profile_") && key !== "xurma_cloud_local_pending_user" && key !== "xurma_sync_pending" && key !== "xurma_device_id") {
          currentKeys.push(key);
        }
      }
      if (writeStorageAtomically(Object.fromEntries(entries), currentKeys.filter((key) => !(key in envelope.data)))) {
        if (!markLocalStoreForCloudSync()) return;
        showToast("باکئەپ بە سەرکەوتوویی گەڕێندرایەوە.");
        window.setTimeout(() => window.location.reload(), 500);
      }
    }

    function saveDatasetToActiveProfile(values, successMessage) {
      const activeData = { ...collectStoreData(), ...values };
      const nextProfiles = storeProfiles.map((profile) =>
        profile.id === activeStoreProfileId ? { ...profile, data: activeData } : profile
      );
      if (!nextProfiles.some((profile) => profile.id === activeStoreProfileId)) {
        storageFailure(new Error("Active store profile is unavailable."), "هەژماری چالاک نەدۆزرایەوە.");
        return false;
      }
      if (!writeStorageAtomically({
        ...values,
        [storeProfilesStorageKey()]: JSON.stringify(nextProfiles),
        [activeStoreProfileStorageKey()]: activeStoreProfileId
      })) {
        return false;
      }
      if (!markLocalStoreForCloudSync()) return false;
      storeProfiles = nextProfiles;
      renderStoreProfiles();
      closeModal(byId("modal-data-action-confirm"));
      showToast(successMessage);
      window.setTimeout(() => window.location.reload(), 450);
      return true;
    }

    function marketDemoData() {
      const today = todayISO();
      const categories = ["خۆراک", "خواردنەوە", "شیرەمەنی", "شیرینی و پسکیت", "پاککەرەوە", "جوانکاری"]
        .map((name) => ({ id: makeId("category"), name, subcategories: [] }));
      const productRows = [
        ["برنجی بەسمەتی مەحمود ٥ کگم", "628100100001", "خۆراک", 11500, 14000, 12750, 35, "2027-09-15"],
        ["زەیتی گەنمەشامی ئاڵتونسا ١.٨ لیتر", "628100100002", "خۆراک", 4250, 5500, 4900, 4, "2027-06-20"],
        ["چای مەحمود ٥٠٠ گرام", "628100100003", "خۆراک", 4500, 6000, 5250, 28, "2027-11-10"],
        ["شەکر ٢ کگم", "628100100004", "خۆراک", 2250, 3000, 2600, 3, "2028-01-01"],
        ["شیری وشکی نیدۆ ٩٠٠ گرام", "628100100005", "شیرەمەنی", 12500, 15000, 13750, 14, "2026-12-12"],
        ["پەنیری کێری ٦ پارچە", "628100100006", "شیرەمەنی", 1500, 2250, 1850, 22, "2026-12-08"],
        ["بیبسی قووتوو ٣٣٠ مل", "628100100007", "خواردنەوە", 400, 750, 550, 96, "2027-05-15"],
        ["ئاوی کانزایی سیت ٥٠٠ مل", "628100100008", "خواردنەوە", 150, 250, 200, 140, "2027-10-01"],
        ["پسکیتی ئۆلکەر شوکولاتە", "628100100009", "شیرینی و پسکیت", 500, 1000, 750, 48, "2027-03-20"],
        ["تایتی جلشۆردن ٢.٥ کگم", "628100100010", "پاککەرەوە", 5500, 7500, 6500, 19, "2028-04-01"]
      ];
      const products = productRows.map(([name, barcode, category, costPrice, sellingPrice, wholesalePrice, stock, expiryDate]) => ({
        id: makeId("product"), name, barcode, category, costPrice, sellingPrice, wholesalePrice, stock,
        unit: "دانە", lowStockAlert: 5, expiryDate, notes: "", image: null, createdAt: getIraqNow().toISOString()
      }));
      const customerNames = ["ئارام محەمەد", "سارا کەمال", "کاروان عەلی", "شیلان عومەر"];
      const openingDebts = [0, 80000, 35000, 0];
      const customers = customerNames.map((name, index) => ({
        id: makeId("customer"), code: index + 1, name,
        phone: ["0750 110 2233", "0770 220 3344", "0751 330 4455", "0771 440 5566"][index],
        address: "", email: "", openingDebt: 0,
        soldCount: 0, totalSales: 0, profit: 0,
        debtHistory: openingDebts[index] ? [{
          id: makeId("debt-history"), action: "add", amount: openingDebts[index],
          note: "قەرزی سەرەتایی داتای نموونە", date: getIraqNow().toISOString()
        }] : [],
        notes: "داتای نموونەی مارکێت", createdAt: getIraqNow().toISOString()
      }));
      const byBarcode = (barcode) => products.find((product) => product.barcode === barcode);
      const makeInvoice = (number, customerIndex, product, quantity, method, dateOffset) => {
        const subtotal = product.sellingPrice * quantity;
        const cost = product.costPrice * quantity;
        const date = addDaysISO(today, dateOffset);
        const invoice = {
          id: makeId("invoice"), invoiceNumber: `XS-DEMO-${number}`, number: `XS-DEMO-${number}`,
          customerId: customers[customerIndex].id, customerName: customers[customerIndex].name,
          items: [{ productId: product.id, name: product.name, barcode: product.barcode, quantity, unitPrice: product.sellingPrice, costPrice: product.costPrice }],
          subtotal, discount: 0, taxAmount: 0, total: subtotal, profit: subtotal - cost,
          paymentMethod: method, date, timestamp: new Date(`${date}T12:00:00Z`).toISOString(),
          paid: method === "cash" ? subtotal : 0, status: "completed"
        };
        customers[customerIndex].soldCount += quantity;
        customers[customerIndex].totalSales += subtotal;
        customers[customerIndex].profit += invoice.profit;
        return invoice;
      };
      const invoices = [
        makeInvoice("003", 2, byBarcode("628100100007"), 6, "cash", 0),
        makeInvoice("002", 0, byBarcode("628100100002"), 1, "credit", -1),
        makeInvoice("001", 1, byBarcode("628100100001"), 2, "cash", -2)
      ];
      const suppliers = [
        { id: makeId("supplier"), name: "کۆمپانیای شەماڵ بۆ خۆراک", phone: "0770 111 2233", notes: "" },
        { id: makeId("supplier"), name: "دابەشکاری بەرەکەت", phone: "0750 222 3344", notes: "" }
      ];
      const purchases = [
        { id: makeId("purchase"), number: "PUR-DEMO-002", supplierId: suppliers[1].id, itemName: "شەکر ٢ کگم", productId: byBarcode("628100100004").id, quantity: 20, unitCost: 2250, total: 45000, paidAmount: 0, paymentMethod: "credit", date: today, notes: "داتای نموونە", payments: [] },
        { id: makeId("purchase"), number: "PUR-DEMO-001", supplierId: suppliers[0].id, itemName: "برنجی بەسمەتی مەحمود ٥ کگم", productId: byBarcode("628100100001").id, quantity: 20, unitCost: 11500, total: 230000, paidAmount: 0, paymentMethod: "credit", date: addDaysISO(today, -3), notes: "داتای نموونە", payments: [] }
      ];
      const installments = [
        { id: makeId("installment"), customerId: customers[0].id, itemTitle: "مۆبایلی Samsung A15", totalAmount: 480000, paidAmount: 120000, monthlyAmount: 40000, nextDueDate: today, createdAt: addDaysISO(today, -60), payments: [{ id: makeId("payment"), amount: 120000, date: today, type: "down-payment" }] },
        { id: makeId("installment"), customerId: customers[3].id, itemTitle: "لەپتۆپی Lenovo", totalAmount: 900000, paidAmount: 100000, monthlyAmount: 100000, nextDueDate: addDaysISO(today, 30), createdAt: addDaysISO(today, -35), payments: [{ id: makeId("payment"), amount: 100000, date: addDaysISO(today, -35), type: "down-payment" }] }
      ];
      const cashInvoices = invoices.filter((invoice) => invoice.paymentMethod === "cash");
      const safeTransactions = [
        { id: makeId("safe-transaction"), type: "deposit", amount: 1697500, note: "باڵانسی سەرەتایی دیمۆ", date: today, timestamp: getIraqNow().toISOString() },
        ...cashInvoices.map((invoice) => ({ id: makeId("safe-transaction"), type: "deposit", amount: invoice.total, note: `فرۆشتنی دیمۆ ${invoice.invoiceNumber}`, date: invoice.date, timestamp: invoice.timestamp, invoiceId: invoice.id })),
        { id: makeId("safe-transaction"), type: "deposit", amount: 120000, note: `پێشەکی قیست - ${installments[0].itemTitle} (${customers[0].name})`, date: today, timestamp: getIraqNow().toISOString(), installmentId: installments[0].id }
      ];
      const ledger = invoices.filter((invoice) => invoice.paymentMethod === "credit").map((invoice) => ({
        id: makeId("debt-ledger"), customerId: invoice.customerId, action: "invoice",
        amount: invoice.total, note: `پسووڵە ${invoice.invoiceNumber}`, invoiceId: invoice.id, date: invoice.timestamp
      }));
      const activities = [
        { id: makeId("activity"), category: "sale", title: "فرۆشتنی نموونە تۆمار کرا", detail: `٣ پسووڵەی نموونە · ${today}`, timestamp: getIraqNow().toISOString() },
        { id: makeId("activity"), category: "product", title: "کاڵاکانی نموونە زیاد کران", detail: "١٠ کاڵا لە ٦ هاوپۆل", timestamp: getIraqNow().toISOString() }
      ];
      const cities = [
        ["سلێمانی", 3000], ["هەولێر", 5000], ["دهۆک", 6000], ["کەرکوک", 4000], ["هەڵەبجە", 4000]
      ].map(([name, fee]) => ({ id: makeId("city"), name, fee, deliveryFee: fee }));
      return {
        xurma_products: JSON.stringify(products),
        xurma_categories: JSON.stringify(categories),
        xurma_customers: JSON.stringify(customers),
        xurma_installments: JSON.stringify(installments),
        xurma_invoices: JSON.stringify(invoices),
        xurma_purchases: JSON.stringify(purchases),
        xurma_expenses: "[]",
        xurma_expense_categories: JSON.stringify(expenseCategoryDefaults),
        xurma_suppliers: JSON.stringify(suppliers),
        xurma_waste: "[]",
        xurma_delivery_cities: JSON.stringify(cities),
        xurma_safe_balance: "1850000",
        xurma_safe_transactions: JSON.stringify(safeTransactions),
        xurma_debts_ledger: JSON.stringify(ledger),
        xurma_activities: JSON.stringify(activities)
      };
    }

    let pendingDataAction = "";
    function confirmDataAction(action) {
      pendingDataAction = action;
      const isDemo = action === "demo";
      const isProfileDelete = action.startsWith("delete-profile:");
      byId("data-action-confirm-title").textContent = isDemo ? "بارکردنی داتای نموونەی مارکێت؟" : "سفرکردنەوەی داتاکان؟";
      if (isProfileDelete) {
        const profile = storeProfiles.find((entry) => entry.id === action.slice("delete-profile:".length));
        byId("data-action-confirm-title").textContent = "سڕینەوەی هەژماری فرۆشگا؟";
        byId("data-action-confirm-copy").textContent = profile
          ? `هەموو داتاکانی «${profile.name}» بە تەواوی دەسڕدرێنەوە و ئەم کردارە ناگەڕێندرێتەوە.`
          : "هەژماری داواکراو نەدۆزرایەوە.";
        byId("data-action-confirm").textContent = "بەڵێ، هەژمارەکە بسڕەوە";
      } else {
        byId("data-action-confirm-copy").textContent = isDemo
          ? "ئەم کردارە داتاکانی هەژماری چالاک دەگۆڕێت بە داتای مارکێت. پێشتر باکئەپ بگرە ئەگەر داتاکانت پێویستن."
          : "ئەم کردارە کاڵا، کڕیار، فرۆشتن، قیست، قەرز، کڕین، خەرجی و مامەڵەکانی قاسەی هەژماری چالاک پاک دەکاتەوە. ئەم کردارە ناگەڕێندرێتەوە.";
        byId("data-action-confirm").textContent = isDemo ? "بەڵێ، داتای نموونە باربکە" : "بەڵێ، داتا سفر بکە";
      }
      byId("data-action-confirm").classList.toggle("module-danger-button", !isDemo);
      byId("data-action-confirm").classList.toggle("module-primary-button", isDemo);
      openModal("modal-data-action-confirm");
    }

    byId("backup-load-demo").addEventListener("click", () => confirmDataAction("demo"));
    byId("backup-reset-data").addEventListener("click", () => confirmDataAction("reset"));
    byId("data-action-confirm").addEventListener("click", async () => {
      if ((pendingDataAction === "reset" || pendingDataAction.startsWith("delete-profile:")) &&
          !(await requireDeletePassword())) return;
      let completed = false;
      if (pendingDataAction === "demo") {
        completed = saveDatasetToActiveProfile(marketDemoData(), "داتای نموونەی مارکێت بارکرا.");
      } else if (pendingDataAction === "reset") {
        completed = saveDatasetToActiveProfile({
          xurma_products: "[]",
          xurma_categories: "[]",
          xurma_customers: "[]",
          xurma_installments: "[]",
          xurma_invoices: "[]",
          xurma_purchases: "[]",
          xurma_expenses: "[]",
          xurma_expense_categories: JSON.stringify(expenseCategoryDefaults),
          xurma_staff_users: "[]",
          xurma_suppliers: "[]",
          xurma_waste: "[]",
          xurma_delivery_cities: "[]",
          xurma_safe_transactions: "[]",
          xurma_debts_ledger: "[]",
          xurma_activities: "[]",
          xurma_safe_balance: "0"
        }, "داتاکانی هەژماری چالاک سفر کرانەوە.");
      } else if (pendingDataAction.startsWith("delete-profile:")) {
        completed = deleteStoreProfile(pendingDataAction.slice("delete-profile:".length));
      }
      if (completed) pendingDataAction = "";
    });

    function renderAppLanguageCards() {
      const list = byId("app-language-list");
      if (!list) {
        return;
      }
      const languages = [
        ["ku", "Kurdish", '<svg viewBox="0 0 36 24" role="img" aria-label="Kurdistan flag"><rect width="36" height="8" fill="#ED1C24"/><rect y="8" width="36" height="8" fill="#fff"/><rect y="16" width="36" height="8" fill="#00A650"/><circle cx="18" cy="12" r="4" fill="#F8C300"/></svg>'],
        ["en", "English", "🇬🇧"], ["ar", "Arabic", "🇮🇶"]
      ];
      list.replaceChildren();
      languages.forEach(([code, name, flag]) => {
        const button = node("button", "language-card", "");
        button.type = "button";
        button.dataset.languageCard = code;
        button.innerHTML = `<span class="language-flag" aria-hidden="true">${flag}</span><strong>${name}</strong><i class="language-check ph-fill ph-check-circle" aria-hidden="true"></i>`;
        button.addEventListener("click", () => saveLanguagePreference(code));
        list.append(button);
      });
      const selected = getStoredLanguage();
      syncLanguageControls(selected);
    }

    function renderAppPreferences() {
      byId("pref-dark-mode").checked = currentTheme === "dark";
      byId("pref-biometrics").checked = appPreferences.biometrics;
      byId("pref-auto-backup").checked = appPreferences.automaticDailyBackup;
      byId("pref-hide-images").checked = appPreferences.hideLargeProductImages;
      byId("pref-dashboard-period").value = appPreferences.dashboardPeriod;
      byId("pref-dashboard-payment").value = appPreferences.dashboardPayment;
      document.documentElement.classList.toggle("hide-product-images", appPreferences.hideLargeProductImages);
    }

    function saveAppPreferences(nextPreferences) {
      const next = { ...appPreferences, ...nextPreferences };
      if (!persistValuesAtomically({
        xurma_app_prefs: JSON.stringify(next),
        "xurma-theme": next.darkMode ? "dark" : "light"
      }, "ڕێکخستنەکان پاشەکەوت نەکران.")) {
        return false;
      }
      appPreferences = next;
      return true;
    }

    function invoicePaymentMethod(invoice) {
      return invoice.paymentMethod || (Number(invoice.paid) >= Number(invoice.total) ? "cash" : "credit");
    }

    function renderDashboardReport() {
      if (activeSession.role === "staff") {
        ["profit-amount", "dashboard-sales-total", "dashboard-profit-currency", "dashboard-sales-currency",
          "dashboard-invoice-count", "dashboard-period-label", "dashboard-profit-label", "dashboard-sales-label"]
          .forEach((id) => { if (byId(id)) byId(id).textContent = ""; });
        if (byId("dashboard-safe-badge")) byId("dashboard-safe-badge").textContent = "";
        return;
      }
      const today = todayISO();
      let start = today;
      if (appPreferences.dashboardPeriod === "30d") {
        start = addDaysISO(today, -29);
      } else if (appPreferences.dashboardPeriod === "week") {
        start = startOfWeekISO(today);
      }
      const filtered = moduleState.invoices.filter((invoice) => {
        if (invoice.returnedAt || invoice.status === "returned") {
          return false;
        }
        if (appPreferences.dashboardPayment !== "all" && invoicePaymentMethod(invoice) !== appPreferences.dashboardPayment) {
          return false;
        }
        if (appPreferences.dashboardPeriod === "all") {
          return true;
        }
        const invoiceDate = getIraqCalendarDate(invoice.date || invoice.timestamp);
        return Boolean(invoiceDate) && invoiceDate >= start && invoiceDate <= today;
      });
      const totals = filtered.reduce((result, invoice) => {
        result.sales += Number(invoice.total) || 0;
        result.profit += Number(invoice.profit) || 0;
        return result;
      }, { sales: 0, profit: 0 });
      byId("profit-amount").textContent = dashboardMasked ? "•••••" : formatDisplayMoney(totals.profit);
      byId("dashboard-sales-total").textContent = dashboardMasked ? "•••••" : formatDisplayMoney(totals.sales);
      byId("dashboard-profit-currency").textContent = currencyName();
      byId("dashboard-sales-currency").textContent = currencyName();
      const safeBadge = byId("dashboard-safe-badge");
      if (safeBadge) {
        safeBadge.textContent = dashboardMasked ? "•••••" : formatMoney(moduleState.safeBalance);
      }
      byId("dashboard-invoice-count").textContent = formatMoney(filtered.length);
      const updateBadge = (id, count) => {
        const badge = byId(id);
        if (!badge) {
          return;
        }
        badge.hidden = count <= 0;
        badge.textContent = formatMoney(count);
      };
      updateBadge("dashboard-debt-badge", moduleState.customers.filter((customer) => directCustomerDebt(customer) > 0).length);
      updateBadge("dashboard-installment-badge", moduleState.installments.filter((installment) => dueAmount(installment) > 0).length);
      updateBadge("dashboard-low-stock-badge", moduleState.products.filter((product) => productStock(product) <= Number(moduleState.storeSettings.lowStockThreshold)).length);
      const expiryLimit = addDaysISO(todayISO(), Number(moduleState.storeSettings.expiryAlertDays) || 0);
      updateBadge("dashboard-expired-badge", moduleState.products.filter((product) => {
        const expiryDate = validISODate(product.expiryDate);
        return expiryDate && expiryDate <= expiryLimit;
      }).length);
      const periodLabels = { "30d": "کۆتا 30 ڕۆژ", today: "ئەمڕۆ", week: "ئەم هەفتەیە", all: "هەموو کات" };
      const paymentLabels = { cash: "نەقدی", credit: "قەرزی", all: "" };
      byId("dashboard-period-label").textContent = periodLabels[appPreferences.dashboardPeriod];
      byId("dashboard-profit-label").textContent = `کۆی قازانجی فرۆشی ${paymentLabels[appPreferences.dashboardPayment]}`.trim();
      byId("dashboard-sales-label").textContent = `کۆی فرۆشی ${paymentLabels[appPreferences.dashboardPayment]}`.trim();
    }
    window.xurmaRenderDashboardReport = renderDashboardReport;

    const faqEntries = [
      ["چۆن بتوانم داتاکانم بپارێزم لە فەوتان", "لە بەشی پاراستنی داتا، فایلی باکئەپ دابەزێنە و لە شوێنێکی پارێزراودا هەڵیبگرە. دەتوانیت هەر کاتێک بە هەمان فایل داتاکانت بگەڕێنیتەوە."],
      ["ئایا دەتوانم زیاتر لە دراوێک یان هەژمارێک بەکاربهێنم؟", "بەڵێ، دەتوانیت لە لیستی هەژمارەکان هەژماری فرۆشگای نوێ زیاد بکەیت. هەر هەژمارێک داتای جیاوازی خۆی هەیە."],
      ["قازانجی فرۆشتنی کاڵاکانم چۆن هەژمار دەکرێت؟", "قازانج بە جیاوازی نرخی فرۆشتن و تێچووی کاڵای فرۆشراو، لەگەڵ داشکاندن و باجی تۆمارکراو، هەژمار دەکرێت."],
      ["ئایا ئێوە دەتوانن ببینن من چی و چەندە دەفرۆشم و قازانجم چەندە؟", "نەخێر. داتاکانت لە بیرگەی وێبگەڕی ئامێرەکەتدا هەڵدەگیرێن و بۆ ئێمە نانێردرێن."],
      ["دەتوانم لە مۆبایلێکدا زیاتر لە فرۆشگایەکم هەبێت؟", "بەڵێ، لە هەژماری سەرەوە هەژماری نوێ زیاد بکە و بۆ هەر فرۆشگایەک داتای جیاواز بەکاربهێنە."],
      ["ئایا ئەگەر باک ئەپ بکەم سەرجەم داتاکانی سەرجەم ئەکاونتەکان بە جارێک باک ئەپ دەبن؟", "بەڵێ، باکئەپی تەواو زانیارییە خەزنکراوەکانی ئەم ئامێرە، لەوانە هەژمارەکان، دەگرێتەوە."],
      ["لە چی کاتێکدا پێویستم بە ئینتەرنێت هەیە؟", "بۆ کارکردنی بنەڕەتی و تۆمارکردنی فرۆشتن پێویستت بە ئینتەرنێت نییە. بۆ پەیوەندی و هەندێک خزمەتگوزاری دەرەکی پێویست دەبێت."],
      ["ئایا دەتوانم بەرنامەکەم بە چەند مۆبایلێکەم بەکاربهێنم لە هەمان کاتدا؟", "داتاکان لەسەر هەر ئامێرێک بە جیاوازی هەڵدەگیرێن. بۆ گواستنەوە، باکئەپ لە ئامێری سەرچاوە بگرە و لە ئامێری تر بیگەڕێنەوە."],
      ["ئایا چالاکیە ئەنجام دراوەکان بەردەوام لە بەرنامەکەدا دەمێنن؟", "بەڵێ، چالاکییە تۆمارکراوەکان لە ئامێرەکەتدا دەمێنن تا کاتی پاککردنەوەی داتای وێبگەڕ یان گۆڕینی هەژمار."],
      ["من کارەکەم گەورەترە و پێویستم بەوەیە ئۆنلاین بێت و کڕین و هەموو وردەکاریەکی تیا بێت ، چی بکەم؟", "بۆ داواکارییە تایبەتەکان پەیوەندی بە XURMA DIGITAL بکە لە ژمارەی پەیوەندیی ناو بەشی دەربارەی گەشەپێدەران."]
    ];

    function renderFAQ() {
      const list = byId("faq-list");
      list.replaceChildren();
      faqEntries.forEach(([question, answer]) => {
        const item = node("details", "faq-item");
        item.append(node("summary", "", question), node("p", "", answer));
        list.append(item);
      });
    }

    byId("pref-dark-mode").addEventListener("change", (event) => {
      const nextDarkMode = event.currentTarget.checked;
      if (saveAppPreferences({ darkMode: nextDarkMode })) {
        applyTheme(nextDarkMode ? "dark" : "light", false);
      } else {
        event.currentTarget.checked = currentTheme === "dark";
      }
    });
    byId("pref-biometrics").addEventListener("change", (event) => {
      if (!saveAppPreferences({ biometrics: event.currentTarget.checked })) {
        event.currentTarget.checked = appPreferences.biometrics;
      }
    });
    byId("pref-auto-backup").addEventListener("change", (event) => {
      if (event.currentTarget.checked && !requirePlan("annual", "باکئەپی ئۆتۆماتیک")) {
        event.currentTarget.checked = appPreferences.automaticDailyBackup;
        return;
      }
      if (!saveAppPreferences({ automaticDailyBackup: event.currentTarget.checked })) {
        event.currentTarget.checked = appPreferences.automaticDailyBackup;
      }
    });
    byId("pref-hide-images").addEventListener("change", (event) => {
      if (saveAppPreferences({ hideLargeProductImages: event.currentTarget.checked })) {
        document.documentElement.classList.toggle("hide-product-images", event.currentTarget.checked);
      } else {
        event.currentTarget.checked = appPreferences.hideLargeProductImages;
      }
    });
    byId("pref-dashboard-period").addEventListener("change", (event) => {
      if (saveAppPreferences({ dashboardPeriod: event.currentTarget.value })) {
        renderDashboardReport();
      }
    });
    byId("pref-dashboard-payment").addEventListener("change", (event) => {
      if (saveAppPreferences({ dashboardPayment: event.currentTarget.value })) {
        renderDashboardReport();
      }
    });
    byId("backup-export").addEventListener("click", () => downloadBackup());
    byId("backup-drive-export").addEventListener("click", () => downloadBackup("drive"));
    byId("backup-import-open").addEventListener("click", () => byId("backup-import-file").click());
    byId("backup-import-file").addEventListener("change", async (event) => {
      const input = event.currentTarget;
      const file = input.files && input.files[0];
      if (!file) {
        return;
      }
      try {
        restoreBackupEnvelope(JSON.parse(await file.text()));
      } catch (error) {
        console.error("XURMA SALE backup restore error:", error);
        showToast(error instanceof SyntaxError ? "فایلی JSON ـی دروست هەڵبژێرە." : (error.message || "گەڕاندنەوەی باکئەپ سەرکەوتوو نەبوو."));
      } finally {
        input.value = "";
      }
    });
    byId("feedback-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const subject = byId("feedback-subject").value.trim();
      const message = byId("feedback-message").value.trim();
      if (!message) {
        byId("feedback-message").focus();
        showToast("تکایە ناوەڕۆکی پێشنیارەکەت بنووسە.");
        return;
      }
      try {
        const rawFeedback = localStorage.getItem("xurma_feedback");
        const feedback = rawFeedback === null ? [] : JSON.parse(rawFeedback);
        if (!Array.isArray(feedback)) {
          throw new TypeError("xurma_feedback must contain a JSON array.");
        }
        feedback.unshift({ id: makeId("feedback"), subject, message, date: getIraqNow().toISOString() });
        localStorage.setItem("xurma_feedback", JSON.stringify(feedback));
        event.currentTarget.reset();
        showToast("سوپاس! پێشنیارەکەت بە سەرکەوتوویی نێردرا");
      } catch (error) {
        storageFailure(error, "پێشنیارەکەت پاشەکەوت نەکرا.");
      }
    });

    renderAppPreferences();
    renderBackupDate();
    renderAppLanguageCards();
    renderFAQ();
    runDailyAutoBackup();

    function renderSubscriptionPlans() {
      const currentPlanLabel = currentAuthProfile?.is_admin === true
        && currentAuthProfile?.is_super_admin === true
        ? translate("systemAdmin")
        : localizedPlanName(currentAuthProfile ? getSubscriptionPlanKey(currentAuthProfile) : moduleState.plan);
      const currentExpiry = currentAuthProfile?.expires_at
        ? parseUtcTimestamp(currentAuthProfile.expires_at).getTime()
        : NaN;
      const planKey = currentAuthProfile ? getSubscriptionPlanKey(currentAuthProfile) : moduleState.plan;
      const planDurationDays = { trial: 7, monthly: 30, semiannual: 180, annual: 365 }[planKey];
      const dayInMilliseconds = 86400000;
      let startDateLabel = `${translate("startDate")}: —`;
      let endDateLabel = `${translate("endDate")}: —`;
      let daysLabel = "—";
      let remainingPercentage = 100;
      let health = "high";
      if (Number.isFinite(currentExpiry)) {
        const remainingMilliseconds = currentExpiry - Date.now();
        const remainingDays = Math.max(0, Math.ceil(remainingMilliseconds / dayInMilliseconds));
        endDateLabel = `${translate("endDate")}: ${formatIraqDate(currentExpiry)}`;
        daysLabel = `${remainingDays} ${translate("daysRemaining")}`;
        if (Number.isFinite(planDurationDays) && planDurationDays > 0) {
          const durationMilliseconds = planDurationDays * dayInMilliseconds;
          startDateLabel = `${translate("startDate")}: ${formatIraqDate(currentExpiry - durationMilliseconds)}`;
          remainingPercentage = Math.min(100, Math.max(0, remainingMilliseconds / durationMilliseconds * 100));
        }
        health = remainingDays <= 5 ? "low" : remainingPercentage >= 50 ? "high" : "medium";
      }
      byId("subscription-plan-label").textContent = currentPlanLabel;
      byId("subscription-days-badge").textContent = daysLabel;
      byId("subscription-start-date").textContent = startDateLabel;
      byId("subscription-end-date").textContent = endDateLabel;
      byId("subscription-progress-card").dataset.health = health;
      byId("subscription-health-fill").style.width = `${remainingPercentage}%`;
      byId("subscription-health-track").setAttribute("aria-valuenow", String(Math.round(remainingPercentage)));
      byId("subscription-health-track").setAttribute("aria-valuetext", daysLabel);
      const toggle = byId("drawer-pro-toggle");
      if (toggle) {
        toggle.hidden = currentAuthProfile?.is_admin !== true
          || currentAuthProfile?.is_super_admin !== true;
        const shortLabels = { free: "FREE", trial: "TRIAL", monthly: "1M", semiannual: "6M", annual: "12M" };
        toggle.setAttribute("aria-pressed", String(moduleState.plan !== "free"));
        toggle.setAttribute("aria-label", `${translate("changePlan")} ${localizedPlanName(moduleState.plan)}`);
        toggle.innerHTML = `${moduleState.plan === "free" ? '<i class="ph-bold ph-lock-key" aria-hidden="true"></i>' : '<i class="ph-bold ph-check" aria-hidden="true"></i>'}<span>${shortLabels[moduleState.plan]}</span>`;
      }
    }

    function renderOnlineStore() {
      const settings = moduleState.storeSettings;
      byId("online-store-name").textContent = settings.companyName || "فرۆشگاکەت";
      byId("online-store-description").textContent = [settings.companyBio, settings.address, settings.phone1].filter(Boolean).join(" · ");
      const logo = byId("online-store-logo");
      const fallbackLogo = byId("online-store-fallback-logo");
      if (isSupportedImageUrl(settings.logoDataUrl)) {
        logo.src = settings.logoDataUrl;
        logo.hidden = false;
        fallbackLogo.hidden = true;
      } else {
        logo.removeAttribute("src");
        logo.hidden = true;
        fallbackLogo.hidden = false;
      }
      const socials = byId("online-store-socials");
      socials.replaceChildren();
      [
        ["facebookUrl", "ph-facebook-logo", "Facebook"],
        ["instagramUrl", "ph-instagram-logo", "Instagram"],
        ["tiktokUrl", "ph-tiktok-logo", "TikTok"],
        ["websiteUrl", "ph-globe", "Website"]
      ].forEach(([key, icon, label]) => {
        const rawUrl = String(settings[key] || "").trim();
        if (!rawUrl) return;
        try {
          const url = new URL(rawUrl);
          if (!["http:", "https:"].includes(url.protocol)) return;
          const link = node("a", "", "");
          link.href = url.href;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.setAttribute("aria-label", label);
          link.innerHTML = `<i class="ph-duotone ${icon}" aria-hidden="true"></i>`;
          socials.append(link);
        } catch (error) {
          console.warn(`Invalid ${key} store URL omitted from online preview.`);
        }
      });
      const products = byId("online-store-products");
      products.replaceChildren();
      const availableProducts = moduleState.products.filter((product) => productStock(product) > 0);
      if (!availableProducts.length) {
        products.append(emptyState("هیچ کاڵایەک بۆ پیشاندان نییە"));
        return;
      }
      availableProducts.forEach((product) => {
        const card = node("article", "online-store-product-card");
        const imageBox = node("span", "online-store-product-image");
        if (isSupportedImageUrl(product.image) || (typeof product.image === "string" && product.image.startsWith("idb://img_"))) {
          const image = node("img");
          setProductImageSource(image, product.image);
          image.alt = "";
          image.loading = "lazy";
          imageBox.append(image);
        } else {
          imageBox.innerHTML = '<i class="ph-duotone ph-package" aria-hidden="true"></i>';
        }
        const details = node("span", "online-store-product-details");
        details.append(node("strong", "", product.name), node("small", "", product.category || "هاوپۆل نەناسراوە"));
        if (settings.showRetailPrice) {
          details.append(node("b", "online-store-product-price", formatCurrency(product.sellingPrice)));
        }
        if (settings.showProductQuantities) {
          details.append(node("small", "online-store-stock", `بڕی بەردەست: ${formatMoney(productStock(product))}`));
        }
        card.append(imageBox, details);
        products.append(card);
      });
    }

    function openModuleScreen(name) {
      if (activeSession.role === "staff" && !canActiveSessionOpenScreen(name)) {
        showToast("ئەم بەشە مۆڵەتی پێویستی بۆ ئەم کارمەندە نییە.");
        return;
      }
      const hasModuleAccessCheck = typeof window.xurmaIsModuleAllowed === "function";
      if (hasModuleAccessCheck && !window.xurmaIsModuleAllowed(name)) {
        showToast("ئەم بەشە لە پلانەکەتدا بەردەست نییە، تکایە پلانەکەت بەرز بکەرەوە");
        return;
      }
      if (!hasModuleAccessCheck && name === "debts" && !requirePlan("monthly", "بەشی قەرزەکان")) return;
      if (!hasModuleAccessCheck && name === "online-store" && !requirePlan("semiannual", "فرۆشگای ئۆنلاین")) return;
      if (name === "dashboard") {
        renderDashboardReport();
        showScreen("dashboard");
      } else if (name === "add-product") {
        renderCategories();
        showScreen("addProduct");
      } else if (name === "customers") {
        renderCustomers();
        showScreen("customers");
      } else if (name === "installments") {
        renderInstallments();
        showScreen("installments");
      } else if (name === "debts") {
        renderDebts();
        showScreen("debts");
      } else if (name === "categories") {
        renderCategoryList();
        showScreen("categories");
      } else if (name === "purchases") {
        renderPurchases();
        showScreen("purchases");
      } else if (name === "safe") {
        renderSafe();
        showScreen("safe");
      } else if (name === "expenses") {
        renderExpenses();
        showScreen("expenses");
      } else if (name === "low-stock") {
        renderLowStock();
        showScreen("lowStock");
      } else if (name === "expired-items") {
        renderExpiredItems();
        showScreen("expiredItems");
      } else if (name === "wasted-items") {
        renderWastedItems();
        showScreen("wastedItems");
      } else if (name === "delivery-cities") {
        renderDeliveryCities();
        showScreen("deliveryCities");
      } else if (name === "store-settings") {
        renderStoreSettings();
        showScreen("storeSettings");
      } else if (name === "activities") {
        renderActivities();
        showScreen("activities");
      } else if (name === "tutorials") {
        renderTutorials();
        showScreen("tutorials");
      } else if (name === "inventory") {
        renderInventory();
        showScreen("inventory");
      } else if (name === "pos") {
        const current = Object.entries(screens).find(([key, screen]) => key !== "pos" && !screen.hidden);
        moduleState.posReturnScreen = current && ["dashboard", "inventory", "sales"].includes(current[0]) ? current[0] : "dashboard";
        if (screens.pos.hidden) {
          moduleState.posCameraOpen = false;
        }
        renderPOS();
        showScreen("pos");
      } else if (name === "sales") {
        renderSales();
        showScreen("sales");
      } else if (name === "reports") {
        renderReports();
        showScreen("reports");
      } else if (name === "subscriptions") {
        renderSubscriptionPlans();
        showScreen("subscriptions");
      } else if (name === "online-store") {
        renderOnlineStore();
        showScreen("onlineStore");
      } else if (name === "backup") {
        renderBackupDate();
        showScreen("backup");
      } else if (name === "appLanguage") {
        renderAppLanguageCards();
        showScreen("appLanguage");
      } else if (name === "appSettings") {
        renderAppPreferences();
        showScreen("appSettings");
      } else if (name === "faq") {
        renderFAQ();
        showScreen("faq");
      } else if (name === "feedback") {
        showScreen("feedback");
      } else if (name === "terms") {
        showScreen("terms");
      } else if (name === "aboutApp") {
        showScreen("aboutApp");
      } else if (name === "aboutDev") {
        showScreen("aboutDev");
      }
    }
    window.openXurmaAppScreen = openModuleScreen;
    window.xurmaRestoreView = (viewName) => {
      if (viewName === "customerDetails") {
        if (typeof window.xurmaIsModuleAllowed === "function" && !window.xurmaIsModuleAllowed("customers")) {
          showToast("ئەم بەشە لە پلانەکەتدا بەردەست نییە، تکایە پلانەکەت بەرز بکەرەوە");
          openModuleScreen("dashboard");
          return;
        }
        openModuleScreen("customers");
        renderCustomerDetails();
        showScreen("customerDetails");
        return;
      }
      const routes = {
        dashboard: "dashboard",
        addProduct: "add-product",
        customers: "customers",
        installments: "installments",
        debts: "debts",
        categories: "categories",
        purchases: "purchases",
        safe: "safe",
        expenses: "expenses",
        lowStock: "low-stock",
        expiredItems: "expired-items",
        wastedItems: "wasted-items",
        deliveryCities: "delivery-cities",
        storeSettings: "store-settings",
        activities: "activities",
        tutorials: "tutorials",
        inventory: "inventory",
        pos: "pos",
        sales: "sales",
        reports: "reports",
        subscriptions: "subscriptions",
        onlineStore: "online-store",
        backup: "backup",
        appLanguage: "appLanguage",
        appSettings: "appSettings",
        faq: "faq",
        feedback: "feedback",
        terms: "terms",
        aboutApp: "aboutApp",
        aboutDev: "aboutDev"
      };
      const route = routes[viewName];
      if (route) {
        openModuleScreen(route);
      } else {
        console.error(`XURMA SALE cannot restore unknown view "${viewName}".`);
        openModuleScreen("dashboard");
      }
    };

    function setActivePlan(plan, notify = true) {
      if (!Object.prototype.hasOwnProperty.call(planRank, plan)) {
        showToast("پلانەکە دروست نییە.");
        return false;
      }
      if (!persistValuesAtomically({
        xurma_plan: plan,
        xurma_is_pro: String(plan !== "free")
      }, "پلانەکە پاشەکەوت نەکرا.")) {
        return false;
      }
      moduleState.plan = plan;
      moduleState.isPro = plan !== "free";
      renderSubscriptionPlans();
      renderDashboardReport();
      if (notify) {
        showToast(`${localizedPlanName(plan)} ${translate("planActivated")}.`);
      }
      return true;
    }

    byId("subscription-contact-btn").addEventListener("click", () => {
      const message = "سڵاو، تکایە یارمەتیم بدەن بۆ چالاککردنی بەشداری لە پلانەکانی XURMA SALE.";
      window.open(`https://wa.me/9647708884226?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
    });
    byId("subscription-help").addEventListener("click", () => openModuleScreen("tutorials"));
    byId("subscription-gift").addEventListener("click", () => {
      window.open(`https://wa.me/9647708884226?text=${encodeURIComponent("سڵاو، دەمەوێت زانیاری لەسەر پلانی دیاری XURMA SALE وەربگرم.")}`, "_blank", "noopener,noreferrer");
    });
    byId("online-store-copy-link").addEventListener("click", async () => {
      const storeSlug = String(moduleState.storeSettings.companyName || "xurma-sale")
        .normalize("NFKD")
        .replace(/[^\w-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .toLowerCase() || "xurma-sale";
      const storeUrl = new URL(window.location.href);
      storeUrl.searchParams.set("store", storeSlug);
      storeUrl.hash = "screen-online-store";
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(storeUrl.href);
        } else {
          const field = node("textarea");
          field.value = storeUrl.href;
          field.setAttribute("readonly", "");
          field.style.position = "fixed";
          field.style.opacity = "0";
          document.body.append(field);
          field.select();
          const copied = document.execCommand("copy");
          field.remove();
          if (!copied) throw new Error("Clipboard copy was rejected.");
        }
        showToast("لینکی پێشبینینی فرۆشگاکەت کۆپی کرا.");
      } catch (error) {
        console.error("XURMA SALE store link copy error:", error);
        showToast("لینکەکە کۆپی نەکرا؛ تکایە دەستی کۆپی بکە.");
      }
    });

    function refreshAllAccountingViews() {
      renderDashboardReport();
      if (!screens.inventory.hidden) renderInventory();
      if (!screens.pos.hidden) renderPOS();
      if (!screens.sales.hidden) renderSales();
      if (!screens.reports.hidden) renderReports();
      if (!screens.customers.hidden) renderCustomers();
      if (!screens.customerDetails.hidden && moduleState.selectedCustomerId) renderCustomerDetails();
      if (!screens.installments.hidden) renderInstallments();
      if (!screens.purchases.hidden) renderPurchases();
      if (!screens.safe.hidden) renderSafe();
      if (!screens.expenses.hidden) renderExpenses();
      if (!screens.lowStock.hidden) renderLowStock();
      if (!screens.expiredItems.hidden) renderExpiredItems();
      if (!screens.wastedItems.hidden) renderWastedItems();
      if (!screens.activities.hidden) renderActivities();
      if (screens.debts && !screens.debts.hidden && typeof renderDebts === "function") renderDebts();
    }
    window.refreshXurmaAccountingViews = refreshAllAccountingViews;

    const inventoryDateModes = ["all", "today", "week", "month"];
    const inventoryDateLabels = { all: "هەموو کات", today: "ئەمڕۆ", week: "ئەم هەفتەیە", month: "ئەم مانگە" };
    const salesDateModes = ["all", "today", "week", "month"];
    const salesDateLabels = { all: "هەموو کات", today: "ئەمڕۆ", week: "ئەم هەفتەیە", month: "ئەم مانگە" };

    function rangeStartFor(mode) {
      const today = todayISO();
      if (mode === "today") {
        return today;
      }
      if (mode === "week") {
        return startOfWeekISO(today);
      }
      if (mode === "month") {
        return `${today.slice(0, 7)}-01`;
      }
      return "";
    }

    function productCost(product) {
      const value = Number(product.costPrice ?? product.cost ?? 0);
      return Number.isFinite(value) && value >= 0 ? value : 0;
    }

    function productPrice(product) {
      const value = Number(product.sellingPrice ?? product.price ?? 0);
      return Number.isFinite(value) && value >= 0 ? value : 0;
    }

    function productCategory(product) {
      return String(product.category || "بێ هاوپۆل");
    }

    function productMatchesCategory(product, categoryId) {
      if (categoryId === "all") {
        return true;
      }
      const category = moduleState.categories.find((entry) => entry.id === categoryId);
      return product.categoryId === categoryId || Boolean(category && productCategory(product) === category.name);
    }

    function renderCategoryChips(containerId, selected, onSelect) {
      const container = byId(containerId);
      container.replaceChildren();
      const categories = [{ id: "all", name: "هەموو هاوپۆلەکان" }, ...moduleState.categories];
      categories.forEach((category) => {
        const chip = node("button", `category-filter-chip${category.id === selected ? " is-active" : ""}`, category.name);
        chip.type = "button";
        chip.dataset.categoryId = category.id;
        chip.setAttribute("aria-pressed", String(category.id === selected));
        chip.addEventListener("click", () => onSelect(category.id));
        container.append(chip);
      });
    }

    function inventoryProducts() {
      const query = byId("inventory-search").value.trim().toLocaleLowerCase();
      const start = rangeStartFor(moduleState.inventoryDateFilter);
      let products = moduleState.products.filter((product) => {
        const categoryMatches = productMatchesCategory(product, moduleState.inventoryCategory);
        const searchMatches =
          `${product.name} ${product.barcode || ""} ${productCategory(product)}`.toLocaleLowerCase().includes(query) ||
          barcodesMatch(product.barcode, query);
        const created = getIraqCalendarDate(product.createdAt);
        return categoryMatches && searchMatches && (!start || created >= start);
      });
      products.sort((left, right) => new Intl.Collator(getIntlLocale()).compare(left.name, right.name));
      return products;
    }

    function renderInventory() {
      if (activeSession.role === "staff") {
        byId("inventory-products-list").replaceChildren();
        byId("inventory-kpis").replaceChildren();
        byId("inventory-load-more").hidden = true;
        return;
      }
      const dateFilterLabel = inventoryDateLabels[moduleState.inventoryDateFilter];
      byId("inventory-date-filter").querySelector("span").textContent = dateFilterLabel;
      byId("inventory-date-filter").title = `پاڵاوتنی بەروار: ${dateFilterLabel}`;
      renderCategoryChips("inventory-category-chips", moduleState.inventoryCategory, (categoryId) => {
        moduleState.inventoryCategory = categoryId;
        moduleState.inventoryVisibleCount = 40;
        renderInventory();
      });
      const products = inventoryProducts();
      const quantity = products.reduce((sum, product) => sum + productStock(product), 0);
      const cost = products.reduce((sum, product) => sum + productCost(product) * productStock(product), 0);
      const sales = products.reduce((sum, product) => sum + productPrice(product) * productStock(product), 0);
      byId("inventory-kpis").replaceChildren(
        inventoryKpi("ژمارەی کاڵاکان", formatMoney(quantity), "ph-cube"),
        inventoryKpi("تێچووی کاڵاکان", `${formatDisplayMoney(cost)} ${currencySymbol()}`, "ph-coins"),
        inventoryKpi("فرۆشتنی کاڵاکان", `${formatDisplayMoney(sales)} ${currencySymbol()}`, "ph-chart-line-up")
      );
      const list = byId("inventory-products-list");
      list.replaceChildren();
      const loadMore = byId("inventory-load-more");
      loadMore.hidden = products.length <= moduleState.inventoryVisibleCount;
      if (products.length === 0) {
        list.append(emptyState());
        populateInventoryLabelProducts();
        return;
      }
      products.slice(0, moduleState.inventoryVisibleCount).forEach((product) => {
        const card = node("article", "inventory-product-card");
        const image = node("span", "inventory-product-image");
        if (isSupportedImageUrl(product.image) || (typeof product.image === "string" && product.image.startsWith("idb://img_"))) {
          image.classList.add("has-image");
          const img = node("img");
          setProductImageSource(img, product.image);
          img.alt = "";
          image.append(img);
        } else {
          image.innerHTML = '<i class="ph-duotone ph-package" aria-hidden="true"></i>';
        }
        const details = node("div", "inventory-product-details");
        details.append(
          node("strong", "", product.name),
          node("span", "inventory-subtitle", `${productCategory(product)} · ${product.barcode || "بێ بارکۆد"}`)
        );
        const stock = productStock(product);
        const lowThreshold = Number(moduleState.storeSettings.lowStockThreshold);
        const cardTop = node("div", "inventory-product-top");
        cardTop.append(image, details, node("span", `inventory-pill ${stock <= lowThreshold ? "is-danger" : "is-neutral"}`, `${translate("stock")}: ${formatMoney(stock)}`));
        const prices = node("div", "inventory-product-prices");
        prices.append(
          node("span", "", `تێچوو: ${formatDisplayMoney(productCost(product))} ${currencySymbol()}`),
          node("span", "", `فرۆشتن: ${formatDisplayMoney(productPrice(product))} ${currencySymbol()}`)
        );
        const actions = node("div", "inventory-product-actions");
        const edit = node("button", "inventory-icon-action");
        edit.type = "button";
        edit.dataset.inventoryEdit = product.id;
        edit.setAttribute("aria-label", `دەستکاریکردنی ${product.name}`);
        edit.innerHTML = '<i class="ph-duotone ph-pencil-simple" aria-hidden="true"></i>';
        const remove = node("button", "inventory-icon-action is-danger");
        remove.type = "button";
        remove.dataset.inventoryDelete = product.id;
        remove.setAttribute("aria-label", `سڕینەوەی ${product.name}`);
        remove.innerHTML = '<i class="ph-duotone ph-trash" aria-hidden="true"></i>';
        actions.append(edit, remove);
        const footer = node("div", "inventory-product-footer");
        footer.append(prices, actions);
        card.append(cardTop, footer);
        list.append(card);
      });
      populateInventoryLabelProducts();
    }

    function inventoryKpi(label, value, icon) {
      const card = node("article", "inventory-kpi-card");
      card.append(node("i", `ph-duotone ${icon}`), node("span", "", label), node("strong", "", value));
      return card;
    }

    function populateInventoryLabelProducts() {
      const select = byId("inventory-label-product");
      const previous = select.value;
      select.replaceChildren();
      moduleState.products.forEach((product) => {
        const option = node("option", "", `${product.name} · ${product.barcode || "بێ بارکۆد"}`);
        option.value = product.id;
        select.append(option);
      });
      if (moduleState.products.some((product) => product.id === previous)) {
        select.value = previous;
      }
    }

    function openInventoryEdit(productId) {
      const product = moduleState.products.find((item) => item.id === productId);
      if (!product) {
        showToast("کاڵاکە نەدۆزرایەوە.");
        return;
      }
      moduleState.editingInventoryProductId = product.id;
      byId("inventory-edit-id").value = product.id;
      byId("inventory-edit-name").value = product.name;
      byId("inventory-edit-barcode").value = product.barcode || "";
      byId("inventory-edit-stock").value = productStock(product);
      byId("inventory-edit-cost").value = productCost(product);
      byId("inventory-edit-price").value = productPrice(product);
      openModal("sheet-inventory-edit");
    }

    byId("inventory-search").addEventListener("input", () => {
      window.clearTimeout(inventorySearchTimer);
      inventorySearchTimer = window.setTimeout(() => {
        moduleState.inventoryVisibleCount = 40;
        renderInventory();
      }, 180);
    });
    byId("inventory-load-more").addEventListener("click", () => {
      moduleState.inventoryVisibleCount += 40;
      renderInventory();
    });
    byId("inventory-date-filter").addEventListener("click", () => {
      const currentIndex = inventoryDateModes.indexOf(moduleState.inventoryDateFilter);
      moduleState.inventoryDateFilter = inventoryDateModes[(currentIndex + 1) % inventoryDateModes.length];
      moduleState.inventoryVisibleCount = 40;
      renderInventory();
    });
    byId("inventory-print").addEventListener("click", printWithCompanyDetails);
    byId("inventory-barcode-open").addEventListener("click", () => {
      byId("inventory-barcode-form").reset();
      openModal("sheet-inventory-barcode");
    });
    byId("inventory-barcode-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const barcode = normalizeDigits(byId("inventory-barcode-input").value.trim());
      const product = moduleState.products.find((item) => barcodesMatch(item.barcode, barcode));
      if (!product) {
        showToast("هیچ کاڵایەک بەو بارکۆدە نەدۆزرایەوە.");
        return;
      }
      moduleState.inventoryCategory = "all";
      moduleState.inventoryVisibleCount = 40;
      byId("inventory-search").value = barcode;
      renderInventory();
      closeModal(byId("sheet-inventory-barcode"));
      byId("inventory-search").focus();
    });
    byId("inventory-labels-open").addEventListener("click", () => {
      populateInventoryLabelProducts();
      if (moduleState.products.length === 0) {
        showToast("بۆ چاپکردنی لیبڵ، سەرەتا کاڵایەک زیاد بکە.");
        return;
      }
      byId("inventory-label-form").reset();
      byId("inventory-label-quantity").value = "1";
      openModal("sheet-inventory-labels");
    });
    byId("inventory-label-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const product = moduleState.products.find((item) => item.id === byId("inventory-label-product").value);
      const count = numberFrom(byId("inventory-label-quantity").value);
      if (!product || !Number.isInteger(count) || count < 1 || count > 100) {
        showToast("کاڵا و ژمارەی لیبڵەکان بە دروستی هەڵبژێرە.");
        return;
      }
      const printArea = byId("inventory-label-print");
      printArea.replaceChildren();
      for (let index = 0; index < count; index += 1) {
        const label = node("article", "barcode-label");
        label.append(node("strong", "", product.name), node("span", "barcode-bars"), node("span", "barcode-value", product.barcode || ""), node("b", "", `${formatDisplayMoney(productPrice(product))} ${currencySymbol()}`));
        printArea.append(label);
      }
      closeModal(byId("sheet-inventory-labels"));
      printArea.hidden = false;
      window.addEventListener("afterprint", () => { printArea.hidden = true; }, { once: true });
      printWithCompanyDetails("inventory-label-print");
    });
    byId("inventory-products-list").addEventListener("click", async (event) => {
      const edit = event.target.closest("[data-inventory-edit]");
      if (edit) {
        openInventoryEdit(edit.dataset.inventoryEdit);
        return;
      }
      const remove = event.target.closest("[data-inventory-delete]");
      if (!remove) {
        return;
      }
      const product = moduleState.products.find((item) => item.id === remove.dataset.inventoryDelete);
      if (!product || !(await requireDeletePassword()) || !window.confirm(`کاڵای «${product.name}» بسڕدرێتەوە؟`)) {
        return;
      }
      const nextProducts = moduleState.products.filter((item) => item.id !== product.id);
      if (saveCollection("xurma_products", nextProducts)) {
        moduleState.products = nextProducts;
        window.logXurmaActivity("Product deleted", product.name, "product");
        renderInventory();
        renderLowStock();
        renderExpiredItems();
        showToast("کاڵاکە سڕایەوە.");
      }
    });
    byId("inventory-edit-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const product = moduleState.products.find((item) => item.id === moduleState.editingInventoryProductId);
      const name = byId("inventory-edit-name").value.trim();
      const barcode = normalizeDigits(byId("inventory-edit-barcode").value.trim());
      const stock = numberFrom(byId("inventory-edit-stock").value);
      const costPrice = numberFrom(byId("inventory-edit-cost").value);
      const sellingPrice = numberFrom(byId("inventory-edit-price").value);
      if (!product || !name || !barcode || !Number.isInteger(stock) || stock < 0 || !Number.isFinite(costPrice) || costPrice < 0 || !Number.isFinite(sellingPrice) || sellingPrice < 0) {
        showToast("زانیارییەکانی کاڵا بە دروستی پڕبکەرەوە.");
        return;
      }
      if (moduleState.products.some((item) => item.id !== product.id && item.barcode === barcode)) {
        showToast("ئەم بارکۆدە بۆ کاڵایەکی تر بەکارهاتووە.");
        return;
      }
      const updated = productWithStock({ ...product, name, barcode, costPrice, sellingPrice }, stock);
      const nextProducts = moduleState.products.map((item) => item.id === product.id ? updated : item);
      if (saveCollection("xurma_products", nextProducts)) {
        moduleState.products = nextProducts;
        moduleState.editingInventoryProductId = null;
        closeModal(byId("sheet-inventory-edit"));
        renderInventory();
        renderLowStock();
        renderExpiredItems();
        showToast("زانیارییەکانی کاڵا نوێکرانەوە.");
      }
    });
    byId("inventory-edit-delete").addEventListener("click", async () => {
      const product = moduleState.products.find((item) => item.id === moduleState.editingInventoryProductId);
      if (!product || !(await requireDeletePassword()) || !window.confirm(`کاڵای «${product.name}» بسڕدرێتەوە؟`)) {
        return;
      }
      const nextProducts = moduleState.products.filter((item) => item.id !== product.id);
      if (saveCollection("xurma_products", nextProducts)) {
        moduleState.products = nextProducts;
        closeModal(byId("sheet-inventory-edit"));
        window.logXurmaActivity("Product deleted", product.name, "product");
        renderInventory();
        renderLowStock();
        renderExpiredItems();
        showToast("کاڵاکە سڕایەوە.");
      }
    });

    function currentPosCustomer() {
      return moduleState.customers.find((customer) => customer.id === moduleState.posCustomerId) || null;
    }

    function cartSubtotal() {
      return moduleState.cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    }

    function posProducts() {
      const query = byId("pos-product-search").value.trim().toLocaleLowerCase();
      let products = moduleState.products.filter((product) =>
        productStock(product) > 0 &&
        productMatchesCategory(product, moduleState.posCategory) &&
        `${product.name} ${product.barcode || ""} ${productCategory(product)}`.toLocaleLowerCase().includes(query)
      );
      if (moduleState.posSortAscending) {
        products = products.slice().sort((left, right) => new Intl.Collator(getIntlLocale()).compare(left.name, right.name));
      }
      return products;
    }

    function addProductToCart(product, quantity = 1) {
      if (!product || !Number.isInteger(quantity) || quantity <= 0) {
        showToast("کاڵا یان بڕی داواکراو دروست نییە.");
        return false;
      }
      const existing = moduleState.cart.find((item) => item.productId === product.id);
      const nextQuantity = (existing ? existing.quantity : 0) + quantity;
      if (nextQuantity > productStock(product)) {
        showToast(`کۆگای ${product.name} تەنها ${formatMoney(productStock(product))} دانەی ماوە.`);
        return false;
      }
      const unitPrice = moduleState.posPriceMode === "wholesale"
        ? Number(product.wholesalePrice || productPrice(product))
        : productPrice(product);
      if (existing) {
        existing.quantity = nextQuantity;
      } else {
        moduleState.cart.push({
          id: makeId("cart-item"),
          productId: product.id,
          name: product.name,
          barcode: String(product.barcode || ""),
          category: productCategory(product),
          quantity,
          unitPrice,
          costPrice: productCost(product),
          isCustom: false
        });
      }
      renderCart();
      showToast(`${product.name} بۆ سەبەتە زیاد کرا.`);
      return true;
    }

    function addCustomItem(name, price, quantity) {
      if (!name || !Number.isFinite(price) || price <= 0 || !Number.isInteger(quantity) || quantity <= 0) {
        showToast("ناو، نرخ و دانەی کاڵا بە دروستی بنووسە.");
        return false;
      }
      moduleState.cart.push({
        id: makeId("custom-item"),
        productId: null,
        name,
        barcode: "",
        category: "کاڵای دەستی",
        quantity,
        unitPrice: price,
        costPrice: 0,
        isCustom: true
      });
      renderCart();
      return true;
    }

    function updatePosCustomerCard() {
      const customer = currentPosCustomer();
      byId("pos-selected-customer").textContent = customer ? customer.name : "گەڕان بۆ کڕیارەکان";
      byId("pos-clear-customer").hidden = !customer;
    }

    function renderPosCustomerList() {
      const list = byId("pos-customer-list");
      list.replaceChildren();
      const query = byId("pos-customer-search").value.trim().toLocaleLowerCase();
      const customers = moduleState.customers.filter((customer) =>
        `${customer.name} ${customer.phone || ""}`.toLocaleLowerCase().includes(query)
      );
      if (customers.length === 0) {
        list.append(emptyState());
        return;
      }
      customers.forEach((customer) => {
        const row = node("button", `pos-customer-option${customer.id === moduleState.posCustomerId ? " is-selected" : ""}`);
        row.type = "button";
        row.dataset.posCustomerId = customer.id;
        const avatar = node("span", "pos-customer-avatar");
        avatar.innerHTML = '<i class="ph-duotone ph-user" aria-hidden="true"></i>';
        const copy = node("span", "pos-customer-option-copy");
        const details = node("span", "pos-customer-option-details");
        const debt = node("span", "pos-customer-debt", `${formatDisplayMoney(customerDebt(customer))} ${currencySymbol()}`);
        details.append(
          node("small", "", `#${customer.code || 0} · ${customer.phone || "ژمارەی مۆبایل نییە"}`),
          debt
        );
        copy.append(node("strong", "", customer.name), details);
        row.append(avatar, copy);
        list.append(row);
      });
    }

    function renderPOS() {
      byId("pos-title").textContent = translate(moduleState.posPriceMode === "wholesale" ? "wholesaleSale" : "retailSale");
      byId("pos-hardware-strip").hidden = false;
      byId("pos-camera-preview").hidden = !moduleState.posCameraOpen;
      const scanButton = byId("pos-scan-mode");
      scanButton.innerHTML = `<i class="ph-duotone ${moduleState.posCameraOpen ? "ph-camera" : "ph-qr-code"}" aria-hidden="true"></i>`;
      scanButton.setAttribute("aria-label", moduleState.posCameraOpen ? "داخستنی کامێرای بارکۆد" : "کردنەوەی کامێرای بارکۆد");
      renderCategoryChips("pos-category-chips", moduleState.posCategory, (categoryId) => {
        moduleState.posCategory = categoryId;
        moduleState.posVisibleCount = 40;
        renderPOS();
      });
      const grid = byId("pos-product-grid");
      grid.replaceChildren();
      const products = posProducts();
      const loadMore = byId("pos-load-more");
      loadMore.hidden = products.length <= moduleState.posVisibleCount;
      if (products.length === 0) {
        grid.append(emptyState("هیچ کاڵایەک نەدۆزرایەوە"));
      } else {
        products.slice(0, moduleState.posVisibleCount).forEach((product) => {
          const card = node("button", "pos-product-card");
          card.type = "button";
          card.dataset.posProduct = product.id;
          const thumb = node("span", "pos-product-thumb");
          if (isSupportedImageUrl(product.image) || (typeof product.image === "string" && product.image.startsWith("idb://img_"))) {
            thumb.classList.add("has-image");
            const image = node("img");
            setProductImageSource(image, product.image);
            image.alt = "";
            image.loading = "lazy";
            thumb.append(image);
          } else {
            thumb.innerHTML = '<i class="ph-duotone ph-package" aria-hidden="true"></i>';
          }
          const name = node("strong", "", product.name);
          const stock = node("small", "", `${translate("stock")}: ${formatMoney(productStock(product))}`);
          const price = node("b", "", `${formatDisplayMoney(moduleState.posPriceMode === "wholesale" ? Number(product.wholesalePrice || productPrice(product)) : productPrice(product))} ${currencySymbol()}`);
          const info = node("span", "pos-product-info");
          const meta = node("span", "pos-product-meta");
          meta.append(stock, price);
          info.append(name, meta);
          card.append(thumb, info);
          grid.append(card);
        });
      }
      updatePosCustomerCard();
      renderCart();
      renderPosCustomerList();
    }

    function renderCart() {
      renderPosCartBar();
      renderCheckout();
    }

    function startPosCameraScanner() {
      let lastScannedBarcode = "";
      let lastScannedAt = 0;
      void startCameraScanner("pos-qr-reader", (barcode) => {
        const normalizedBarcode = normalizeDigits(barcode);
        const now = Date.now();
        if (barcodesMatch(normalizedBarcode, lastScannedBarcode) && now - lastScannedAt < 1500) {
          return false;
        }
        lastScannedBarcode = normalizedBarcode;
        lastScannedAt = now;
        const product = moduleState.products.find((item) => barcodesMatch(item.barcode, normalizedBarcode));
        if (!product) {
          showToast(translate("noBarcodeProduct"));
          return true;
        }
        addProductToCart(product);
        return true;
      });
    }

    function processPosHardwareBarcode(rawValue, showNotFoundToast) {
      const barcode = normalizeDigits(String(rawValue || "").trim());
      const input = byId("pos-hardware-input");
      if (!barcode) {
        return false;
      }
      const product = moduleState.products.find((item) => barcodesMatch(item.barcode, barcode));
      if (!product) {
        if (showNotFoundToast) {
          showToast("کاڵایەک بەو بارکۆدە نەدۆزرایەوە.");
          window.clearTimeout(posHardwareInputDebounceTimer);
          posHardwareInputDebounceTimer = null;
          input.value = "";
          focusPosBarcodeInput();
        }
        return false;
      }
      addProductToCart(product);
      window.clearTimeout(posHardwareInputDebounceTimer);
      posHardwareInputDebounceTimer = null;
      input.value = "";
      focusPosBarcodeInput();
      return true;
    }

    function renderPosCartBar() {
      const count = moduleState.cart.reduce((sum, item) => sum + item.quantity, 0);
      byId("pos-cart-count-label").textContent = `${formatMoney(count)} ${translate("itemCount")} ⌄`;
      byId("pos-cart-total-label").textContent = `${formatDisplayMoney(cartSubtotal())} ${currencySymbol()}`;
    }

    function renderCheckout() {
      const lines = byId("pos-checkout-lines");
      lines.replaceChildren();
      if (moduleState.cart.length === 0) {
        lines.append(emptyState(translate("cartEmpty")));
      }
      moduleState.cart.forEach((item) => {
        const row = node("article", "pos-checkout-line");
        const details = node("div", "pos-checkout-line-copy");
        details.append(node("strong", "", item.name), node("small", "", `${formatDisplayMoney(item.unitPrice)} × ${formatMoney(item.quantity)} ${currencySymbol()}`));
        const actions = node("div", "pos-quantity-actions");
        const minus = node("button", "pos-quantity-button", "−");
        minus.type = "button";
        minus.dataset.cartMinus = item.id;
        minus.setAttribute("aria-label", translate("decreaseQuantity"));
        const quantity = node("b", "", formatMoney(item.quantity));
        const plus = node("button", "pos-quantity-button", "+");
        plus.type = "button";
        plus.dataset.cartPlus = item.id;
        plus.setAttribute("aria-label", translate("increaseQuantity"));
        const remove = node("button", "pos-remove-item");
        remove.type = "button";
        remove.dataset.cartRemove = item.id;
        remove.setAttribute("aria-label", translate("removeItem"));
        remove.innerHTML = '<i class="ph-duotone ph-trash" aria-hidden="true"></i>';
        actions.append(minus, quantity, plus, remove);
        row.append(details, actions);
        lines.append(row);
      });
      const subtotal = cartSubtotal();
      const discount = Math.min(Math.max(0, numberFrom(byId("pos-discount").value) || 0), subtotal);
      const taxable = window.xurmaCalculateTax(Math.max(0, subtotal - discount));
      const totals = byId("pos-checkout-totals");
      totals.replaceChildren(
        totalRow(translate("subtotal"), subtotal),
        totalRow(translate("discount"), -discount),
        totalRow(`${translate("tax")} (${taxable.taxRate}%)`, taxable.taxAmount),
        totalRow(translate("grandTotal"), taxable.total, true)
      );
      const credit = byId("pos-payment-toggle").querySelector('[data-pos-payment="credit"]');
      const creditSelected = credit.classList.contains("is-active");
      byId("pos-credit-hint").hidden = !(creditSelected && !currentPosCustomer());
      byId("pos-complete-sale").disabled = moduleState.cart.length === 0 || (creditSelected && !currentPosCustomer());
      renderPosCartBar();
    }

    function totalRow(label, amount, isGrand = false) {
      const row = node("div", `pos-total-row${isGrand ? " is-grand" : ""}`);
      row.append(node("span", "", label), node("strong", "", `${amount < 0 ? "−" : ""}${formatDisplayMoney(Math.abs(amount))} ${currencySymbol()}`));
      return row;
    }

    function openPosCheckout() {
      renderCheckout();
      if (!window.matchMedia("(min-width: 1024px)").matches) {
        openModal("sheet-pos-checkout");
      }
    }

    function receiptMarkup(invoice) {
      const settings = moduleState.storeSettings;
      const customer = invoice.customerId && moduleState.customers.find((entry) => entry.id === invoice.customerId);
      const previousDebt = customer ? Math.max(0, directCustomerDebt(customer) - (invoice.paymentMethod === "credit" ? Number(invoice.total) || 0 : 0)) : 0;
      const remainingDebt = customer ? directCustomerDebt(customer) : 0;
      const invoiceDateLabel = formatIraqDateOrDateTime(invoice.timestamp || invoice.date);
      const items = (invoice.items || []).map((item) =>
        `<tr><td>${escapeHtml(item.name)}</td><td>${formatMoney(item.quantity)}</td><td>${formatDisplayMoney(item.unitPrice || item.price || 0)}</td><td>${formatDisplayMoney(Number(item.quantity) * Number(item.unitPrice || item.price || 0))}</td></tr>`
      ).join("");
      const payment = translate(invoice.paymentMethod === "credit" ? "credit" : "cash");
      const direction = document.documentElement.dir;
      return `<article class="receipt-document" dir="${direction}"><header>${settings.logoDataUrl ? `<img src="${escapeHtml(settings.logoDataUrl)}" alt="">` : ""}<h1>${escapeHtml(settings.companyName || "XURMA SALE")}</h1><p>${escapeHtml(settings.address || "")}</p><p>${escapeHtml([settings.phone1, settings.phone2].filter(Boolean).join(" · "))}</p></header><h2>${translate("receiptSale")}</h2><p>${translate("invoiceNumber")}: ${escapeHtml(invoice.invoiceNumber || invoice.number || "")}</p><p>${translate("customerName")}: ${escapeHtml(invoice.customerName || translate("unknownCustomer"))}</p><p>${translate("employee")}: ${escapeHtml(invoice.createdBy || translate("owner"))}</p><p>${translate("date")}: ${escapeHtml(invoiceDateLabel)}</p>${customer ? `<p>قەرزی پێشوو: ${formatDisplayMoney(previousDebt)} ${currencySymbol()}</p><p>قەرزی ماوە: ${formatDisplayMoney(remainingDebt)} ${currencySymbol()}</p>` : ""}<table><thead><tr><th>${translate("product")}</th><th>${translate("quantity")}</th><th>${translate("price")}</th><th>${translate("lineTotal")}</th></tr></thead><tbody>${items}</tbody></table><p>${translate("totalProducts")}: ${formatDisplayMoney(invoice.subtotal || invoice.total)} ${currencySymbol()}</p><p>${translate("discount")}: ${formatDisplayMoney(invoice.discount || 0)} ${currencySymbol()}</p><p>${translate("tax")}: ${formatDisplayMoney(invoice.taxAmount || 0)} ${currencySymbol()}</p><strong class="receipt-total">${translate("grandTotal")}: ${formatDisplayMoney(invoice.total)} ${currencySymbol()}</strong><p>${translate("payment")}: ${payment}</p><footer>${escapeHtml(settings.companyBio || "")}</footer></article>`;
    }

    function escapeHtml(value) {
      return String(value === null || value === undefined ? "" : value).replace(/[&<>"']/g, (character) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
      })[character]);
    }

    function shareInvoice(invoice) {
      const text = `${moduleState.storeSettings.companyName || "XURMA SALE"}\n${invoice.invoiceNumber || invoice.number || ""}\n${invoice.items.map((item) => `${item.name} × ${item.quantity}`).join("\n")}\n${translate("grandTotal")}: ${formatDisplayMoney(invoice.total)} ${currencySymbol()}`;
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
    }

    function showReceipt(invoice) {
      moduleState.posReceiptInvoiceId = invoice.id;
      byId("pos-receipt-summary").innerHTML = receiptMarkup(invoice);
      openModal("sheet-pos-receipt");
    }

    function completeSale() {
      if (isCompletingSale) return;
      isCompletingSale = true;
      const submitButton = byId("pos-complete-sale");
      submitButton.disabled = true;
      try {
      if (!hasPlan("monthly") && moduleState.invoices.length >= 10) {
        requirePlan("monthly", "زیاتر لە ١٠ فرۆشتن");
        return;
      }
      const paymentMethod = byId("pos-payment-toggle").querySelector('[data-pos-payment].is-active')?.dataset.posPayment || "cash";
      const customer = currentPosCustomer();
      const subtotal = cartSubtotal();
      const discount = numberFrom(byId("pos-discount").value);
      if (moduleState.cart.length === 0 || !Number.isFinite(discount) || discount < 0 || discount > subtotal) {
        showToast("سەبەتە و بڕی داشکاندن پشکنە.");
        return;
      }
      if (paymentMethod === "credit" && !customer) {
        showToast(translate("chooseCustomerForCredit"));
        return;
      }
      for (const item of moduleState.cart) {
        if (!item.isCustom) {
          const product = moduleState.products.find((entry) => entry.id === item.productId);
          if (!product || item.quantity > productStock(product)) {
            showToast(`کۆگای ${item.name} گۆڕاوە؛ جارێکی تر پشکنینی سەبەتە بکە.`);
            renderPOS();
            return;
          }
        }
      }
      const tax = window.xurmaCalculateTax(subtotal - discount);
      const cost = moduleState.cart.reduce((sum, item) => sum + item.costPrice * item.quantity, 0);
      const costMinor = moduleState.cart.reduce(
        (sum, item) => sum + multiplyMinor(item.quantity, toIqdMinor(item.costPrice)),
        0n
      );
      const now = getIraqNow();
      const invoiceNumber = `XS-${getIraqDateString(now).replace(/-/g, "")}-${getDeviceIdentifier()}-${Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "0")}`;
      const invoice = {
        id: makeId("invoice"),
        exchangeRateSnapshot: exchangeSnapshot(moduleState.storeSettings, moduleState.currency),
        currencySnapshot: moduleState.currency,
        subtotalMinor: minorToNumber(toIqdMinor(subtotal), 0),
        discountMinor: minorToNumber(toIqdMinor(discount), 0),
        taxMinor: minorToNumber(toIqdMinor(tax.taxAmount), 0),
        invoiceNumber,
        number: invoiceNumber,
        customerId: customer ? customer.id : null,
        customerName: customer ? customer.name : "کڕیاری نەناسراو",
        createdBy: activeSession.name,
        items: moduleState.cart.map((item) => ({
          productId: item.productId,
          name: item.name,
          barcode: item.barcode,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          costPrice: item.costPrice,
          isCustom: item.isCustom
        })),
        subtotal,
        discount,
        taxAmount: tax.taxAmount,
        total: tax.total,
        profit: minorToNumber(
          subtractMinor(
            subtractMinor(toIqdMinor(subtotal), toIqdMinor(discount)),
            costMinor
          ),
          0
        ),
        paymentMethod,
        date: todayISO(),
        timestamp: now.toISOString(),
        paid: paymentMethod === "cash" ? tax.total : 0
      };
      const nextProducts = moduleState.products.map((product) => {
        const sold = moduleState.cart.find((item) => item.productId === product.id);
        return sold ? productWithStock(product, productStock(product) - sold.quantity) : product;
      });
      const nextInvoices = [invoice, ...moduleState.invoices];
      const nextValues = {
        xurma_products: JSON.stringify(nextProducts),
        xurma_invoices: JSON.stringify(nextInvoices)
      };
      let nextDebtsLedger = moduleState.debtsLedger;
      if (paymentMethod === "credit" && customer) {
        nextDebtsLedger = [{
          id: makeId("debt-ledger"),
          exchangeRateSnapshot: exchangeSnapshot(moduleState.storeSettings, moduleState.currency),
          currencySnapshot: moduleState.currency,
          customerId: customer.id,
          action: "invoice",
          amount: invoice.total,
          note: `پسووڵە ${invoice.invoiceNumber}`,
          invoiceId: invoice.id,
          date: invoice.timestamp,
          createdBy: activeSession.name
        }, ...moduleState.debtsLedger];
        nextValues.xurma_debts_ledger = JSON.stringify(nextDebtsLedger);
      }
      let nextCustomers = moduleState.customers;
      if (customer) {
        nextCustomers = moduleState.customers.map((entry) => {
          if (entry.id !== customer.id) {
            return entry;
          }
          const previousSales = Number(entry.totalSales || 0);
          const previousProfit = Number(entry.profit || 0);
          const updated = {
            ...entry,
            soldCount: Number(entry.soldCount || 0) + invoice.items.reduce((sum, item) => sum + item.quantity, 0),
            totalSales: previousSales + invoice.total,
            profit: previousProfit + invoice.profit
          };
          return updated;
        });
        nextValues.xurma_customers = JSON.stringify(nextCustomers);
      }
      let nextBalance = moduleState.safeBalance;
      let nextTransactions = moduleState.safeTransactions;
      if (paymentMethod === "cash") {
        nextBalance += invoice.total;
        nextTransactions = [{
          id: makeId("safe-transaction"),
          exchangeRateSnapshot: exchangeSnapshot(moduleState.storeSettings, moduleState.currency),
          currencySnapshot: moduleState.currency,
          type: "deposit",
          amount: invoice.total,
          note: `فرۆشتن ${invoiceNumber}`,
          date: invoice.date,
          timestamp: invoice.timestamp,
          invoiceId: invoice.id,
          createdBy: activeSession.name
        }, ...moduleState.safeTransactions];
        nextValues.xurma_safe_balance = String(nextBalance);
        nextValues.xurma_safe_transactions = JSON.stringify(nextTransactions);
      }
      if (!persistValuesAtomically(nextValues, "فرۆشتنەکە پاشەکەوت نەکرا؛ هیچ گۆڕانکارییەک لە کۆگا و حسابدا نەکرا.")) {
        return;
      }
      if (navigator.onLine && supabaseClient) {
        supabaseClient.rpc("record_atomic_sale", {
          idempotency_key: invoice.id,
          sale_payload: invoice
        }).catch((error) => {
          console.error("XURMA SALE atomic sale sync failed:", error);
        });
      }
      moduleState.products = nextProducts;
      moduleState.invoices = nextInvoices;
      moduleState.customers = nextCustomers;
      moduleState.debtsLedger = nextDebtsLedger;
      moduleState.safeBalance = nextBalance;
      moduleState.safeTransactions = nextTransactions;
      moduleState.cart = [];
      byId("pos-discount").value = "0";
      byId("pos-payment-toggle").querySelectorAll("[data-pos-payment]").forEach((button) => {
        button.classList.toggle("is-active", button.dataset.posPayment === "cash");
      });
      if (window.logXurmaActivity) {
        window.logXurmaActivity("فرۆشتنی نوێ", `${invoiceNumber} · ${formatDisplayMoney(invoice.total)} ${currencySymbol()} · ${invoice.paymentMethod === "cash" ? "نەقد" : "قەرز"}`, "sale");
      }
      refreshAllAccountingViews();
      closeModal(byId("sheet-pos-checkout"));
      showReceipt(invoice);
      showToast("فرۆشتن بە سەرکەوتوویی تۆمار کرا.");
      } catch (error) {
        console.error("XURMA SALE sale completion failed:", error);
        showToast("فرۆشتنەکە تەواو نەبوو؛ جارێکی تر هەوڵ بدە.");
      } finally {
        isCompletingSale = false;
        const creditSelected = byId("pos-payment-toggle").querySelector('[data-pos-payment="credit"].is-active');
        submitButton.disabled = moduleState.cart.length === 0 || Boolean(creditSelected && !currentPosCustomer());
      }
    }

    function printInvoice(invoice, targetId) {
      const target = byId(targetId);
      target.innerHTML = receiptMarkup(invoice);
      window.addEventListener("afterprint", () => { target.replaceChildren(); }, { once: true });
      printWithCompanyDetails(targetId, false);
    }

    byId("pos-back").addEventListener("click", () => openModuleScreen(moduleState.posReturnScreen));
    byId("pos-price-mode").addEventListener("click", () => {
      moduleState.posPriceMode = moduleState.posPriceMode === "retail" ? "wholesale" : "retail";
      renderPOS();
    });
    byId("pos-whatsapp").addEventListener("click", () => {
      if (moduleState.cart.length === 0) {
        showToast("سەبەتەکە بەتاڵە.");
        return;
      }
      const message = `${moduleState.storeSettings.companyName || "XURMA SALE"}\n${moduleState.cart.map((item) => `${item.name} × ${item.quantity} = ${formatDisplayMoney(item.unitPrice * item.quantity)} ${currencySymbol()}`).join("\n")}\nکۆی گشتی: ${formatDisplayMoney(cartSubtotal())} ${currencySymbol()}`;
      window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener");
    });
    byId("pos-scan-mode").addEventListener("click", () => {
      moduleState.posCameraOpen = !moduleState.posCameraOpen;
      renderPOS();
      if (moduleState.posCameraOpen) {
        startPosCameraScanner();
      } else {
        void stopCameraScanner();
      }
    });
    byId("pos-camera-close").addEventListener("click", () => {
      moduleState.posCameraOpen = false;
      void stopCameraScanner();
      renderPOS();
    });
    const posHardwareInput = byId("pos-hardware-input");
    posHardwareInput.addEventListener("input", () => {
      window.clearTimeout(posHardwareInputDebounceTimer);
      posHardwareInputDebounceTimer = window.setTimeout(() => {
        posHardwareInputDebounceTimer = null;
        if (!screens.pos.hidden) {
          processPosHardwareBarcode(posHardwareInput.value, false);
        }
      }, 120);
    });
    posHardwareInput.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || screens.pos.hidden) {
        return;
      }
      event.preventDefault();
      processPosHardwareBarcode(event.currentTarget.value, true);
    });
    document.addEventListener("keydown", (event) => {
      const now = Date.now();
      const activeElement = document.activeElement;
      const modalIsOpen = Boolean(
        document.querySelector(".module-modal-backdrop:not([hidden]), dialog[open]") ||
        drawer.classList.contains("is-open") ||
        !drawerModalBackdrop.hidden
      );
      if (!screens.pos.hidden && window.matchMedia("(min-width: 1024px)").matches && !modalIsOpen) {
        if (event.key === "F2") {
          event.preventDefault();
          focusPosBarcodeInput();
          posHardwareBarcodeBuffer = "";
          posHardwareBarcodeLastKeyAt = 0;
          return;
        }
        if (event.key === "/" &&
            !(activeElement instanceof HTMLElement &&
              activeElement.matches("input, textarea, select, [contenteditable='true']") &&
              activeElement !== byId("pos-product-search"))) {
          event.preventDefault();
          byId("pos-product-search").focus();
          byId("pos-product-search").select();
          posHardwareBarcodeBuffer = "";
          posHardwareBarcodeLastKeyAt = 0;
          return;
        }
        if (event.key === "F9" && moduleState.cart.length > 0) {
          event.preventDefault();
          byId("pos-checkout-form").querySelector('[data-pos-desktop-payment="cash"]').click();
          posHardwareBarcodeBuffer = "";
          posHardwareBarcodeLastKeyAt = 0;
          return;
        }
      }
      if (
        screens.pos.hidden ||
        modalIsOpen ||
        activeElement === posHardwareInput ||
        (activeElement instanceof HTMLElement &&
          (activeElement.matches("input, textarea, select") || activeElement.isContentEditable))
      ) {
        posHardwareBarcodeBuffer = "";
        posHardwareBarcodeLastKeyAt = 0;
        return;
      }
      if (event.key === "Enter") {
        if (posHardwareBarcodeBuffer && now - posHardwareBarcodeLastKeyAt <= 150) {
          event.preventDefault();
          processPosHardwareBarcode(posHardwareBarcodeBuffer, true);
        }
        posHardwareBarcodeBuffer = "";
        posHardwareBarcodeLastKeyAt = 0;
        return;
      }
      if (event.ctrlKey || event.altKey || event.metaKey || event.repeat || event.key.length !== 1) {
        return;
      }
      if (now - posHardwareBarcodeLastKeyAt > 150) {
        posHardwareBarcodeBuffer = "";
      }
      posHardwareBarcodeBuffer += event.key;
      posHardwareBarcodeLastKeyAt = now;
    });
    byId("pos-product-search").addEventListener("input", () => {
      window.clearTimeout(posProductSearchTimer);
      posProductSearchTimer = window.setTimeout(() => {
        moduleState.posVisibleCount = 40;
        renderPOS();
      }, 180);
    });
    byId("pos-load-more").addEventListener("click", () => {
      moduleState.posVisibleCount += 40;
      renderPOS();
    });
    byId("pos-sort").addEventListener("click", (event) => {
      moduleState.posSortAscending = !moduleState.posSortAscending;
      moduleState.posVisibleCount = 40;
      event.currentTarget.setAttribute("aria-pressed", String(moduleState.posSortAscending));
      renderPOS();
    });
    byId("pos-product-grid").addEventListener("click", (event) => {
      const card = event.target.closest("[data-pos-product]");
      if (card) {
        addProductToCart(moduleState.products.find((product) => product.id === card.dataset.posProduct));
      }
    });
    byId("pos-customer-open").addEventListener("click", (event) => {
      if (activeSession.role === "staff" && !activeSession.permissions.customers) return;
      if (event.target.closest("#pos-clear-customer")) {
        return;
      }
      renderPosCustomerList();
      openModal("sheet-pos-customer");
    });
    byId("pos-customer-open").addEventListener("keydown", (event) => {
      if (activeSession.role === "staff" && !activeSession.permissions.customers) return;
      if ((event.key === "Enter" || event.key === " ") && event.target.id !== "pos-clear-customer") {
        event.preventDefault();
        renderPosCustomerList();
        openModal("sheet-pos-customer");
      }
    });
    byId("pos-clear-customer").addEventListener("click", () => {
      moduleState.posCustomerId = null;
      renderPOS();
    });
    byId("pos-customer-search").addEventListener("input", renderPosCustomerList);
    byId("pos-customer-list").addEventListener("click", (event) => {
      const option = event.target.closest("[data-pos-customer-id]");
      if (!option) {
        return;
      }
      moduleState.posCustomerId = option.dataset.posCustomerId;
      closeModal(byId("sheet-pos-customer"));
      renderPOS();
    });
    byId("pos-new-customer-open").addEventListener("click", () => {
      if (activeSession.role === "staff" && !activeSession.permissions.customers) return;
      byId("pos-new-customer-form").reset();
      openModal("sheet-pos-new-customer");
    });
    byId("pos-new-customer-form").addEventListener("submit", (event) => {
      event.preventDefault();
      if (activeSession.role === "staff" && !activeSession.permissions.customers) return;
      const name = byId("pos-new-customer-name").value.trim();
      const phone = byId("pos-new-customer-phone").value.trim();
      if (!name || !phone) {
        showToast("ناو و ژمارەی مۆبایلی کڕیار پێویستن.");
        return;
      }
      const customer = {
        id: makeId("customer"),
        code: moduleState.customers.reduce((max, entry) => Math.max(max, Number(entry.code) || 0), 0) + 1,
        name,
        phone,
        address: byId("pos-new-customer-address").value.trim(),
        email: byId("pos-new-customer-email").value.trim(),
        notes: byId("pos-new-customer-notes").value.trim(),
        openingDebt: 0,
        balanceAdjustment: 0,
        createdAt: getIraqNow().toISOString(),
        createdBy: activeSession.name
      };
      const nextCustomers = [customer, ...moduleState.customers];
      if (saveCollection("xurma_customers", nextCustomers)) {
        moduleState.customers = nextCustomers;
        moduleState.posCustomerId = customer.id;
        closeModal(byId("sheet-pos-new-customer"));
        closeModal(byId("sheet-pos-customer"));
        renderPOS();
        if (window.logXurmaActivity) {
          window.logXurmaActivity("کڕیاری نوێ زیاد کرا", name, "customer");
        }
        showToast("کڕیارەکە زیاد کرا.");
      }
    });
    byId("pos-custom-item-open").addEventListener("click", () => {
      byId("pos-custom-item-form").reset();
      byId("pos-custom-quantity").value = "1";
      openModal("sheet-pos-custom-item");
    });
    byId("pos-custom-item-form").addEventListener("submit", (event) => {
      event.preventDefault();
      if (addCustomItem(byId("pos-custom-name").value.trim(), numberFrom(byId("pos-custom-price").value), numberFrom(byId("pos-custom-quantity").value))) {
        closeModal(byId("sheet-pos-custom-item"));
        showToast("کاڵای خێرا بۆ سەبەتە زیاد کرا.");
      }
    });
    byId("pos-cart-open").addEventListener("click", openPosCheckout);
    byId("pos-checkout-open").addEventListener("click", openPosCheckout);
    byId("pos-checkout-form").addEventListener("click", (event) => {
      const action = event.target.closest("[data-pos-desktop-payment]");
      if (!action || moduleState.cart.length === 0) {
        return;
      }
      event.preventDefault();
      const payment = byId("pos-payment-toggle").querySelector(`[data-pos-payment="${action.dataset.posDesktopPayment}"]`);
      payment.click();
      byId("pos-complete-sale").click();
    });
    byId("pos-checkout-lines").addEventListener("click", (event) => {
      const minus = event.target.closest("[data-cart-minus]");
      const plus = event.target.closest("[data-cart-plus]");
      const remove = event.target.closest("[data-cart-remove]");
      const itemId = minus?.dataset.cartMinus || plus?.dataset.cartPlus || remove?.dataset.cartRemove;
      if (!itemId) {
        return;
      }
      const item = moduleState.cart.find((entry) => entry.id === itemId);
      if (!item) {
        return;
      }
      if (remove) {
        moduleState.cart = moduleState.cart.filter((entry) => entry.id !== itemId);
      } else if (minus) {
        item.quantity -= 1;
        if (item.quantity <= 0) {
          moduleState.cart = moduleState.cart.filter((entry) => entry.id !== itemId);
        }
      } else if (plus) {
        if (item.isCustom) {
          item.quantity += 1;
        } else {
          const product = moduleState.products.find((entry) => entry.id === item.productId);
          if (product && item.quantity < productStock(product)) {
            item.quantity += 1;
          } else {
            showToast("کۆگای بەردەست زیاتر نییە.");
          }
        }
      }
      renderCart();
    });
    byId("pos-discount").addEventListener("input", renderCheckout);
    byId("pos-payment-toggle").addEventListener("click", (event) => {
      const button = event.target.closest("[data-pos-payment]");
      if (!button) {
        return;
      }
      byId("pos-payment-toggle").querySelectorAll("[data-pos-payment]").forEach((option) => option.classList.toggle("is-active", option === button));
      renderCheckout();
    });
    byId("pos-checkout-form").addEventListener("submit", (event) => {
      event.preventDefault();
      completeSale();
    });
    byId("pos-receipt-close").addEventListener("click", () => closeModal(byId("sheet-pos-receipt")));
    byId("pos-receipt-print-button").addEventListener("click", () => {
      const invoice = moduleState.invoices.find((item) => item.id === moduleState.posReceiptInvoiceId);
      if (invoice) {
        printInvoice(invoice, "pos-receipt-print");
      }
    });
    byId("pos-receipt-whatsapp").addEventListener("click", () => {
      const invoice = moduleState.invoices.find((item) => item.id === moduleState.posReceiptInvoiceId);
      if (invoice) {
        shareInvoice(invoice);
      }
    });

    function invoiceDate(invoice) {
      return getIraqCalendarDate(invoice.date || invoice.timestamp);
    }

    function visibleSalesInvoices() {
      const query = byId("sales-search").value.trim().toLocaleLowerCase();
      const start = rangeStartFor(moduleState.salesDateFilter);
      return moduleState.invoices.filter((invoice) => {
        const date = invoiceDate(invoice);
        if (start && (date < start || date > todayISO())) {
          return false;
        }
        const items = Array.isArray(invoice.items) ? invoice.items : [];
        const itemSearch = items.map((item) => `${item.name || ""} ${item.barcode || ""}`).join(" ");
        const text = `${invoice.invoiceNumber || invoice.number || ""} ${invoice.customerName || customerName(invoice.customerId)} ${itemSearch}`.toLocaleLowerCase();
        return text.includes(query);
      }).slice().sort((left, right) => String(right.timestamp || right.date || "").localeCompare(String(left.timestamp || left.date || "")));
    }

    function renderSales() {
      if (activeSession.role === "staff") {
        byId("sales-list").replaceChildren();
        return;
      }
      byId("sales-date-range-label").textContent = salesDateLabels[moduleState.salesDateFilter];
      const list = byId("sales-list");
      list.replaceChildren();
      const invoices = visibleSalesInvoices();
      if (invoices.length === 0) {
        list.append(emptyState());
        return;
      }
      invoices.forEach((invoice) => {
        const method = invoice.paymentMethod || (Number(invoice.paid) >= Number(invoice.total) ? "cash" : "credit");
        const card = node("button", `sales-invoice-card${invoice.returnedAt || invoice.status === "returned" ? " is-returned" : ""}`);
        card.type = "button";
        card.dataset.salesInvoice = invoice.id;
        const top = node("div", "sales-invoice-top");
        const badges = node("div", "sales-status-badges");
        badges.append(node("span", `sales-payment-badge ${method === "cash" ? "is-cash" : "is-credit"}`, method === "cash" ? "نەقد" : "قەرز"));
        if (invoice.returnedAt || invoice.status === "returned") {
          badges.append(node("span", "sales-returned-badge", "گەڕێندراوەتەوە"));
        }
        top.append(node("strong", "", `#${invoice.invoiceNumber || invoice.number || "—"}`), badges);
        const meta = node("div", "sales-invoice-meta");
        const customer = node("span", "sales-invoice-customer");
        const customerIcon = node("i", "ph-duotone ph-user");
        customerIcon.setAttribute("aria-hidden", "true");
        customer.append(customerIcon, document.createTextNode(invoice.customerName || customerName(invoice.customerId)));
        meta.append(customer, node("time", "", formatIraqDateOrDateTime(invoice.timestamp || invoice.date)));
        const summary = node("div", "sales-invoice-summary");
        summary.append(
          node("strong", "", `${formatDisplayMoney(invoice.total)} ${currencySymbol()}`),
          node("span", "sales-profit-badge", `${translate("profit")}: ${formatDisplayMoney(invoice.profit || 0)} ${currencySymbol()}`)
        );
        card.append(top, meta, summary);
        list.append(card);
      });
    }

    const reportTypeLabels = {
      categories: "ڕاپۆرتی هاوپۆلەکان",
      products: "ڕاپۆرتی کاڵاکان",
      customers: "ڕاپۆرتی کڕیارەکان",
      annual: "ڕاپۆرتی ساڵانە",
      installments: "ڕاپۆرتی قیستەکان",
      tax: "ڕاپۆرتی باج"
    };

    function reportDateBounds() {
      const todayValue = todayISO();
      const year = Number(todayValue.slice(0, 4));
      if (moduleState.reportsDateFilter === "today") {
        return { start: todayValue, end: todayValue, valid: true };
      }
      if (moduleState.reportsDateFilter === "week") {
        return { start: startOfWeekISO(todayValue), end: todayValue, valid: true };
      }
      if (moduleState.reportsDateFilter === "all") {
        return { start: "0000-01-01", end: "9999-12-31", valid: true };
      }
      if (moduleState.reportsDateFilter === "custom") {
        const from = byId("reports-date-from").value;
        const to = byId("reports-date-to").value;
        return { start: from, end: to, valid: Boolean(from && to && from <= to) };
      }
      if (moduleState.reportsDateFilter === "this-year") {
        return { start: `${year}-01-01`, end: todayValue, valid: true };
      }
      if (moduleState.reportsDateFilter === "last-month") {
        const end = addDaysISO(`${todayValue.slice(0, 7)}-01`, -1);
        return { start: `${end.slice(0, 7)}-01`, end, valid: true };
      }
      return { start: `${todayValue.slice(0, 7)}-01`, end: todayValue, valid: true };
    }

    function reportYear() {
      if (moduleState.reportsDateFilter === "last-month") {
        return Number(reportDateBounds().start.slice(0, 4));
      }
      if (moduleState.reportsDateFilter === "custom" && byId("reports-date-from").value) {
        return Number(byId("reports-date-from").value.slice(0, 4));
      }
      return Number(todayISO().slice(0, 4));
    }

    function reportInvoiceDate(invoice) {
      const date = getIraqCalendarDate(invoice.date || invoice.timestamp);
      return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "";
    }

    function reportIncludesPayment(invoice) {
      if (moduleState.reportsPayment === "all") {
        return true;
      }
      const method = invoicePaymentMethod(invoice);
      return moduleState.reportsPayment === "cash"
        ? method === "cash"
        : method === "credit" || method === "installment";
    }

    function reportInvoices() {
      const bounds = reportDateBounds();
      if (!bounds.valid) {
        return [];
      }
      const year = reportYear();
      return moduleState.invoices.filter((invoice) => {
        if (invoice.status === "returned" || invoice.returnedAt || !reportIncludesPayment(invoice)) {
          return false;
        }
        const date = reportInvoiceDate(invoice);
        if (!date) {
          return false;
        }
        if (moduleState.reportsType === "annual") {
          return date >= `${year}-01-01` && date <= `${year}-12-31`;
        }
        return date >= bounds.start && date <= bounds.end;
      });
    }

    function buildReportInvoiceRows(invoices) {
      return invoices.map((invoice) => {
        const items = (Array.isArray(invoice.items) ? invoice.items : []).map((item) => {
          const product = moduleState.products.find((entry) =>
            (item.productId && entry.id === item.productId) ||
            (item.barcode && String(entry.barcode || "") === String(item.barcode)) ||
            (!item.productId && !item.barcode && entry.name === item.name)
          );
          const quantity = Math.max(0, Number(item.quantity) || 0);
          const unitPrice = Number(item.unitPrice ?? item.price ?? (product ? productPrice(product) : 0)) || 0;
          const costPrice = Number(item.costPrice ?? item.cost ?? (product ? productCost(product) : 0)) || 0;
          const category = product
            ? (moduleState.categories.find((entry) => entry.id === product.categoryId || entry.name === productCategory(product))?.name || productCategory(product))
            : String(item.category || "بێ هاوپۆل");
          return {
            item,
            product,
            quantity,
            gross: unitPrice * quantity,
            margin: (unitPrice - costPrice) * quantity,
            category
          };
        });
        const gross = items.reduce((sum, item) => sum + item.gross, 0);
        const fallbackProfit = items.reduce((sum, item) => sum + item.margin, 0);
        const explicitProfit = Number(invoice.profit);
        const profit = Number.isFinite(explicitProfit) ? explicitProfit : fallbackProfit;
        const total = Number(invoice.total);
        const revenue = Number.isFinite(total) ? total : gross;
        const distributed = items.map((item) => {
          const share = gross > 0 ? item.gross / gross : (items.length ? 1 / items.length : 0);
          return { ...item, revenue: revenue * share, profit: profit * share };
        });
        const soldQuantity = items.reduce((sum, item) => sum + item.quantity, 0);
        return { invoice, items: distributed, revenue, profit, soldQuantity };
      });
    }

    function addReportMetric(container, label, value, className = "") {
      const metric = node("div", `report-breakdown-metric ${className}`.trim());
      metric.append(node("small", "", label), node("strong", "", value));
      container.append(metric);
    }

    function makeReportBreakdownCard(name, details) {
      const card = node("article", "report-breakdown-card");
      const header = node("div", "report-breakdown-header");
      header.append(node("strong", "", name));
      const metrics = node("div", "report-breakdown-metrics");
      details.forEach(([label, value, className]) => addReportMetric(metrics, label, value, className));
      card.append(header, metrics);
      return card;
    }

    function renderReportsBreakdown(rows) {
      const list = byId("reports-breakdown-list");
      const title = byId("reports-breakdown-title");
      const type = moduleState.reportsType;
      title.textContent = reportTypeLabels[type];
      list.replaceChildren();

      if (type === "categories" || type === "products") {
        const groups = new Map();
        rows.forEach((row) => row.items.forEach((line) => {
          const name = type === "categories"
            ? line.category
            : String(line.item.name || line.product?.name || "کاڵای نەناسراو");
          const key = type === "categories" ? name : String(line.product?.id || name);
          const group = groups.get(key) || { name, quantity: 0, revenue: 0, profit: 0 };
          group.quantity += line.quantity;
          group.revenue += line.revenue;
          group.profit += line.profit;
          groups.set(key, group);
        }));
        const ordered = Array.from(groups.values()).sort((left, right) => right.revenue - left.revenue);
        if (!ordered.length) {
          list.append(emptyState());
          return;
        }
        ordered.forEach((group) => list.append(makeReportBreakdownCard(group.name, [
          ["ژمارەی دانە", formatMoney(group.quantity)],
          ["فرۆشتن", `${formatDisplayMoney(group.revenue)} ${currencyName()}`],
          ["قازانج", `${formatDisplayMoney(group.profit)} ${currencyName()}`, "is-profit"]
        ])));
        return;
      }

      if (type === "customers") {
        const groups = new Map();
        rows.forEach(({ invoice, revenue }) => {
          const key = invoice.customerId || invoice.customerName || "guest";
          const group = groups.get(key) || { customerId: invoice.customerId, name: invoice.customerName || customerName(invoice.customerId), count: 0, purchases: 0 };
          group.count += 1;
          group.purchases += revenue;
          groups.set(key, group);
        });
        const ordered = Array.from(groups.values()).sort((left, right) => right.purchases - left.purchases);
        if (!ordered.length) {
          list.append(emptyState());
          return;
        }
        ordered.forEach((group) => {
          const customer = moduleState.customers.find((entry) => entry.id === group.customerId);
          list.append(makeReportBreakdownCard(group.name, [
            ["ژمارەی پسووڵە", formatMoney(group.count)],
            ["کڕین", `${formatDisplayMoney(group.purchases)} ${currencyName()}`],
            ["قەرزی ماوە", `${formatDisplayMoney(customer ? customerDebt(customer) : 0)} ${currencyName()}`]
          ]));
        });
        return;
      }

      if (type === "annual") {
        if (!rows.length) {
          list.append(emptyState());
          return;
        }
        const months = Array.from({ length: 12 }, (_, index) => ({
          month: index + 1,
          sales: 0,
          profit: 0
        }));
        rows.forEach((row) => {
          const month = Number(reportInvoiceDate(row.invoice).slice(5, 7)) - 1;
          if (months[month]) {
            months[month].sales += row.revenue;
            months[month].profit += row.profit;
          }
        });
        months.forEach((month) => list.append(makeReportBreakdownCard(`مانگی ${month.month}`, [
          ["فرۆشتن", `${formatDisplayMoney(month.sales)} ${currencyName()}`],
          ["قازانج", `${formatDisplayMoney(month.profit)} ${currencyName()}`, "is-profit"]
        ])));
        return;
      }

      if (type === "installments") {
        const bounds = reportDateBounds();
        const contracts = moduleState.reportsPayment === "cash" || !bounds.valid
          ? []
          : moduleState.installments.filter((installment) => {
            const date = getIraqCalendarDate(installment.createdAt);
            const createdInRange = date >= bounds.start && date <= bounds.end;
            const paidInRange = Array.isArray(installment.payments) && installment.payments.some((payment) => {
              const paymentDate = getIraqCalendarDate(payment.date || payment.timestamp);
              return /^\d{4}-\d{2}-\d{2}$/.test(paymentDate) && paymentDate >= bounds.start && paymentDate <= bounds.end;
            });
            return createdInRange || paidInRange;
          });
        if (!contracts.length) {
          list.append(emptyState());
          return;
        }
        const collected = contracts.reduce((sum, installment) => {
          const payments = Array.isArray(installment.payments) ? installment.payments : [];
          if (payments.length) {
            return sum + payments.reduce((paymentSum, payment) => {
              const date = getIraqCalendarDate(payment.date || payment.timestamp);
              return date >= bounds.start && date <= bounds.end ? paymentSum + (Number(payment.amount) || 0) : paymentSum;
            }, 0);
          }
          return sum + (Number(installment.paidAmount) || 0);
        }, 0);
        const remaining = contracts.reduce((sum, installment) => sum + installmentRemaining(installment), 0);
        list.append(makeReportBreakdownCard("پوختەی قیستەکان", [
          ["کۆی گرێبەستەکان", formatMoney(contracts.length)],
          ["پارەی وەرگیراو", `${formatDisplayMoney(collected)} ${currencyName()}`],
          ["باڵانسی ماوە", `${formatDisplayMoney(remaining)} ${currencyName()}`]
        ]));
        return;
      }

      if (type === "tax") {
        if (!rows.length) {
          list.append(emptyState());
          return;
        }
        const taxableSales = rows.reduce((sum, row) => {
          const subtotal = Number(row.invoice.subtotal);
          const discount = Number(row.invoice.discount) || 0;
          const fallbackSubtotal = row.items.reduce((itemSum, item) => itemSum + item.gross, 0);
          return sum + Math.max(0, (Number.isFinite(subtotal) ? subtotal : fallbackSubtotal) - discount);
        }, 0);
        const tax = rows.reduce((sum, row) => sum + (Number(row.invoice.taxAmount) || 0), 0);
        list.append(makeReportBreakdownCard("پوختەی باج", [
          ["فرۆشی باج‌لێوەرگیراو", `${formatDisplayMoney(taxableSales)} ${currencyName()}`],
          ["ڕێژەی باج", `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(Number(moduleState.storeSettings.taxRate) || 0)}%`],
          ["کۆی باجی وەرگیراو", `${formatDisplayMoney(tax)} ${currencyName()}`]
        ]));
      }
    }

    function renderReportsExpenseBreakdown(expenses) {
      const list = byId("reports-expense-breakdown-list");
      list.replaceChildren();
      const groups = new Map();
      expenses.forEach((expense) => {
        const category = moduleState.expenseCategories.find((entry) => entry.id === expense.categoryId);
        const name = category ? category.name : expense.categoryName || "خەرجی تر";
        const group = groups.get(name) || { amount: 0, count: 0 };
        group.amount += Math.max(0, Number(expense.amount) || 0);
        group.count += 1;
        groups.set(name, group);
      });
      const ordered = Array.from(groups.entries()).sort((left, right) => right[1].amount - left[1].amount);
      if (!ordered.length) {
        list.append(emptyState("هیچ خەرجییەک لەم ماوەیەدا نییە"));
        return;
      }
      ordered.forEach(([name, group]) => {
        list.append(makeReportBreakdownCard(name, [
          ["ژمارەی خەرجی", formatMoney(group.count)],
          ["کۆی خەرجی", `${formatDisplayMoney(group.amount)} ${currencyName()}`]
        ]));
      });
    }

    function renderReports() {
      if (activeSession.role === "staff") {
        ["reports-summary-quantity", "reports-summary-revenue", "reports-summary-profit",
          "reports-summary-waste", "reports-summary-expenses", "reports-summary-net-profit"]
          .forEach((id) => { if (byId(id)) byId(id).textContent = ""; });
        byId("reports-breakdown-list").replaceChildren();
        byId("reports-expense-breakdown-list").replaceChildren();
        return;
      }
      byId("reports-type").value = moduleState.reportsType;
      byId("reports-date-filter").value = moduleState.reportsDateFilter;
      byId("reports-custom-dates").hidden = moduleState.reportsDateFilter !== "custom";
      document.querySelectorAll("[data-report-payment]").forEach((button) => {
        const active = button.dataset.reportPayment === moduleState.reportsPayment;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", String(active));
      });
      const reportRows = buildReportInvoiceRows(reportInvoices());
      const summary = reportRows.reduce((result, row) => {
        result.quantity += row.soldQuantity;
        result.revenue += row.revenue;
        result.profit += row.profit;
        return result;
      }, { quantity: 0, revenue: 0, profit: 0 });
      const bounds = reportDateBounds();
      const wasteStart = moduleState.reportsType === "annual" ? `${reportYear()}-01-01` : bounds.start;
      const wasteEnd = moduleState.reportsType === "annual" ? `${reportYear()}-12-31` : bounds.end;
      const wasteLoss = !bounds.valid ? 0 : moduleState.waste.reduce((total, record) => {
        const date = getIraqCalendarDate(record.date || record.createdAt);
        if (!date || date < wasteStart || date > wasteEnd) {
          return total;
        }
        const fallback = (Number(record.qty ?? record.quantity) || 0) * (Number(record.costPrice) || 0);
        return total + Math.max(0, Number(record.lossAmount ?? fallback) || 0);
      }, 0);
      const reportExpenses = bounds.valid ? moduleState.expenses.filter((expense) => {
        const date = getIraqCalendarDate(expense.date || expense.createdAt);
        return /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= bounds.start && date <= bounds.end;
      }) : [];
      const totalExpenses = reportExpenses.reduce((total, expense) => total + Math.max(0, Number(expense.amount) || 0), 0);
      byId("reports-summary-quantity").textContent = formatMoney(summary.quantity);
      byId("reports-summary-revenue").textContent = `${formatDisplayMoney(summary.revenue)} ${currencyName()}`;
      byId("reports-summary-profit").textContent = `${formatDisplayMoney(summary.profit)} ${currencyName()}`;
      byId("reports-summary-waste").textContent = `${formatDisplayMoney(wasteLoss)} ${currencyName()}`;
      byId("reports-summary-expenses").textContent = `${formatDisplayMoney(totalExpenses)} ${currencyName()}`;
      byId("reports-summary-net-profit").textContent = `${formatDisplayMoney(summary.profit - totalExpenses - wasteLoss)} ${currencyName()}`;
      renderReportsBreakdown(reportRows);
      renderReportsExpenseBreakdown(reportExpenses);
    }

    byId("reports-type").addEventListener("change", (event) => {
      moduleState.reportsType = event.currentTarget.value;
      renderReports();
    });
    byId("reports-date-filter").addEventListener("change", (event) => {
      moduleState.reportsDateFilter = event.currentTarget.value;
      renderReports();
    });
    [byId("reports-date-from"), byId("reports-date-to")].forEach((input) => {
      input.addEventListener("input", renderReports);
      input.addEventListener("change", renderReports);
    });
    document.querySelectorAll("[data-report-payment]").forEach((button) => {
      button.addEventListener("click", () => {
        moduleState.reportsPayment = button.dataset.reportPayment;
        renderReports();
      });
    });
    byId("reports-print").addEventListener("click", () => {
      document.body.dataset.printTarget = "reports";
      try {
        window.print();
      } catch (error) {
        console.error("XURMA SALE report print error:", error);
        showToast("ڕاپۆرتەکە نەتوانرا چاپ بکرێت.");
      } finally {
        window.setTimeout(() => {
          if (document.body.dataset.printTarget === "reports") {
            delete document.body.dataset.printTarget;
          }
        }, 1000);
      }
    });

    function renderInvoiceDetails(invoice) {
      const content = byId("sales-invoice-content");
      content.replaceChildren();
      content.append(
        node("p", "invoice-detail-number", `#${invoice.invoiceNumber || invoice.number || "—"}`),
        node("p", "", `${invoice.customerName || customerName(invoice.customerId)} · ${formatIraqDateOrDateTime(invoice.timestamp || invoice.date)}`)
      );
      const items = node("div", "invoice-detail-items");
      (invoice.items || []).forEach((item) => {
        items.append(node("div", "invoice-detail-item", `${item.name} · ${formatMoney(item.quantity)} × ${formatDisplayMoney(item.unitPrice || item.price || 0)} ${currencySymbol()}`));
      });
      content.append(items, node("strong", "invoice-detail-total", `کۆی گشتی: ${formatDisplayMoney(invoice.total)} ${currencySymbol()}`));
      byId("sales-invoice-return").hidden = Boolean(invoice.returnedAt || invoice.status === "returned");
    }

    byId("sales-search").addEventListener("input", renderSales);
    byId("sales-date-range").addEventListener("click", cycleSalesDateFilter);
    byId("sales-date-cycle").addEventListener("click", cycleSalesDateFilter);
    function cycleSalesDateFilter() {
      const currentIndex = salesDateModes.indexOf(moduleState.salesDateFilter);
      moduleState.salesDateFilter = salesDateModes[(currentIndex + 1) % salesDateModes.length];
      renderSales();
    }
    byId("sales-print").addEventListener("click", printWithCompanyDetails);
    byId("sales-list").addEventListener("click", (event) => {
      const card = event.target.closest("[data-sales-invoice]");
      if (!card) {
        return;
      }
      const invoice = moduleState.invoices.find((item) => item.id === card.dataset.salesInvoice);
      if (!invoice) {
        return;
      }
      moduleState.selectedSalesInvoiceId = invoice.id;
      renderInvoiceDetails(invoice);
      openModal("modal-sales-invoice");
    });
    byId("sales-invoice-print").addEventListener("click", () => {
      const invoice = moduleState.invoices.find((item) => item.id === moduleState.selectedSalesInvoiceId);
      if (invoice) {
        printInvoice(invoice, "sales-invoice-print-area");
      }
    });
    byId("sales-invoice-whatsapp").addEventListener("click", () => {
      const invoice = moduleState.invoices.find((item) => item.id === moduleState.selectedSalesInvoiceId);
      if (invoice) {
        shareInvoice(invoice);
      }
    });
    byId("sales-invoice-return").addEventListener("click", async () => {
      const invoice = moduleState.invoices.find((item) => item.id === moduleState.selectedSalesInvoiceId);
      if (!invoice || invoice.returnedAt || invoice.status === "returned") {
        showToast("ئەم پسووڵەیە پێشتر گەڕێندراوەتەوە.");
        return;
      }
      const method = invoice.paymentMethod || (Number(invoice.paid) >= Number(invoice.total) ? "cash" : "credit");
      if (method === "cash" && moduleState.safeBalance < Number(invoice.total)) {
        showToast("باڵانسی قاسە بۆ گەڕاندنەوەی تەواوی ئەم پسووڵەیە بەس نییە.");
        return;
      }
      const stockDeductions = [];
      for (const item of invoice.items || []) {
        if (item.isCustom) {
          continue;
        }
        const product = moduleState.products.find((entry) =>
          entry.id === item.productId || (item.barcode && entry.barcode === item.barcode) || entry.name === item.name
        );
        if (product && Number.isInteger(Number(item.quantity)) && Number(item.quantity) > 0) {
          stockDeductions.push({ product, quantity: Number(item.quantity) });
        } else if (item.productId || item.barcode) {
          showToast(`کاڵای «${item.name}» نەدۆزرایەوە؛ گەڕاندنەوەکە جێبەجێ نەکرا.`);
          return;
        }
      }
      if (!(await requireDeletePassword()) ||
          !window.confirm(`دڵنیایت لە گەڕاندنەوەی پسووڵەی ${invoice.invoiceNumber || invoice.number || ""}؟`)) {
        return;
      }
      const nextProducts = moduleState.products.map((product) => {
        const restore = stockDeductions.filter((entry) => entry.product.id === product.id).reduce((sum, entry) => sum + entry.quantity, 0);
        return restore ? productWithStock(product, productStock(product) + restore) : product;
      });
      const now = getIraqNow().toISOString();
      const nextInvoices = moduleState.invoices.map((item) =>
        item.id === invoice.id ? { ...item, returnedAt: now, status: "returned" } : item
      );
      const values = {
        xurma_products: JSON.stringify(nextProducts),
        xurma_invoices: JSON.stringify(nextInvoices)
      };
      let nextDebtsLedger = moduleState.debtsLedger;
      if (method !== "cash" && invoice.customerId) {
        nextDebtsLedger = [{
          id: makeId("debt-ledger"),
          exchangeRateSnapshot: exchangeSnapshot(moduleState.storeSettings, moduleState.currency),
          currencySnapshot: moduleState.currency,
          customerId: invoice.customerId,
          action: "return",
          amount: Number(invoice.total) || 0,
          note: `گەڕاندنەوەی پسووڵە ${invoice.invoiceNumber || invoice.number || ""}`,
          invoiceId: invoice.id,
          date: now,
          createdBy: activeSession.name
        }, ...moduleState.debtsLedger];
        values.xurma_debts_ledger = JSON.stringify(nextDebtsLedger);
      }
      let nextBalance = moduleState.safeBalance;
      let nextTransactions = moduleState.safeTransactions;
      if (method === "cash") {
        nextBalance -= Number(invoice.total);
        nextTransactions = [{
          id: makeId("safe-transaction"),
          exchangeRateSnapshot: exchangeSnapshot(moduleState.storeSettings, moduleState.currency),
          currencySnapshot: moduleState.currency,
          type: "withdraw",
          amount: Number(invoice.total),
          note: `گەڕاندنەوەی فرۆشتن ${invoice.invoiceNumber || invoice.number || ""}`,
          date: todayISO(),
          timestamp: now,
          invoiceId: invoice.id,
          createdBy: activeSession.name
        }, ...moduleState.safeTransactions];
        values.xurma_safe_balance = String(nextBalance);
        values.xurma_safe_transactions = JSON.stringify(nextTransactions);
      }
      let nextCustomers = moduleState.customers;
      const customer = moduleState.customers.find((entry) => entry.id === invoice.customerId);
      if (customer) {
        nextCustomers = moduleState.customers.map((entry) => {
          if (entry.id !== customer.id) {
            return entry;
          }
          const updated = {
            ...entry,
            soldCount: Math.max(0, Number(entry.soldCount || 0) - (invoice.items || []).reduce((sum, item) => sum + Number(item.quantity || 0), 0)),
            totalSales: Math.max(0, Number(entry.totalSales || 0) - Number(invoice.total || 0)),
            profit: Math.max(0, Number(entry.profit || 0) - Number(invoice.profit || 0))
          };
          return updated;
        });
        values.xurma_customers = JSON.stringify(nextCustomers);
      }
      if (!persistValuesAtomically(values, "گەڕاندنەوەی فرۆشتن پاشەکەوت نەکرا؛ داتاکان وەک خۆیان ماونەتەوە.")) {
        return;
      }
      if (navigator.onLine && supabaseClient) {
        supabaseClient.rpc("record_atomic_return", {
          idempotency_key: `return:${invoice.id}`,
          return_payload: {
            saleId: invoice.id,
            timestamp: now
          },
          candidate_pin: verifiedActionPin
        }).catch((error) => {
          console.error("XURMA SALE atomic return sync failed:", error);
        });
      }
      moduleState.products = nextProducts;
      moduleState.invoices = nextInvoices;
      moduleState.customers = nextCustomers;
      moduleState.debtsLedger = nextDebtsLedger;
      moduleState.safeBalance = nextBalance;
      moduleState.safeTransactions = nextTransactions;
      closeModal(byId("modal-sales-invoice"));
      if (window.logXurmaActivity) {
        window.logXurmaActivity("فرۆشتن گەڕێندرایەوە", invoice.invoiceNumber || invoice.number || "", "sale");
      }
      refreshAllAccountingViews();
      showToast("فرۆشتن گەڕێندرایەوە و کۆگا نوێکرایەوە.");
    });

    let productImageSelectionGeneration = 0;
    let storeLogoSelectionGeneration = 0;
    let productImageUpdatePromise = Promise.resolve();
    let storeLogoUpdatePromise = Promise.resolve();

    async function uploadImageToStorage(file, folder, userId) {
      if (!supabaseClient || !userId || !currentAuthUser || effectiveCloudUserId() !== userId || !navigator.onLine) return null;
      const safeName = String(file.name || "image").replace(/[^a-zA-Z0-9._-]/g, "_") || "image";
      const objectPath = `${userId}/${folder}/${Date.now()}-${safeName}`;
      try {
        const { error } = await supabaseClient.storage
          .from("xurma-media")
          .upload(objectPath, file, { contentType: file.type, upsert: true });
        if (error) throw error;
        const { data } = supabaseClient.storage.from("xurma-media").getPublicUrl(objectPath);
        if (!data || typeof data.publicUrl !== "string" || !/^https:\/\//i.test(data.publicUrl)) {
          throw new Error("Supabase Storage did not return an HTTPS public URL.");
        }
        return data.publicUrl;
      } catch (error) {
        console.error("XURMA SALE image upload failed; using local image data:", error);
        return null;
      }
    }

    function hasPendingLocalImages() {
      return moduleState.products.some((product) => typeof product.image === "string" && (/^data:image\//i.test(product.image) || product.image.startsWith("idb://img_"))) ||
        (typeof moduleState.storeSettings.logoDataUrl === "string" && /^data:image\//i.test(moduleState.storeSettings.logoDataUrl));
    }

    async function syncPendingImages() {
      if (!currentAuthUser || !navigator.onLine) return !hasPendingLocalImages();
      const userId = effectiveCloudUserId();
      const productImages = moduleState.products
        .filter((product) => typeof product.image === "string" && (/^data:image\//i.test(product.image) || product.image.startsWith("idb://img_")))
        .map((product) => ({ id: product.id, source: product.image }));
      const uploadedProductImages = [];
      const originalLogo = moduleState.storeSettings.logoDataUrl;
      let allUploadsSucceeded = true;

      for (const productImage of productImages) {
        try {
          const blob = productImage.source.startsWith("idb://img_")
            ? await readPendingImage(productImage.source.slice("idb://".length))
            : await fetch(productImage.source).then((response) => response.blob());
          if (!blob) {
            allUploadsSucceeded = false;
            continue;
          }
          const baseName = String(productImage.id || "product").replace(/[^a-zA-Z0-9._-]/g, "_") || "product";
          const extension = blob.type === "image/webp" ? "webp" : blob.type === "image/jpeg" ? "jpg" : "img";
          const optimized = await optimizeImage(imageFileFromBlob(blob, `${baseName}.${extension}`), 800);
          if (!(optimized instanceof Blob)) {
            allUploadsSucceeded = false;
            continue;
          }
          const publicUrl = await uploadImageToStorage(optimized, "products", userId);
          if (!publicUrl) {
            allUploadsSucceeded = false;
            continue;
          }
          uploadedProductImages.push({
            ...productImage,
            publicUrl,
            pendingImageId: productImage.source.startsWith("idb://img_")
              ? productImage.source.slice("idb://".length)
              : ""
          });
        } catch (error) {
          console.error(`XURMA SALE offline image sync failed for product ${productImage.id || "unknown"}:`, error);
          allUploadsSucceeded = false;
        }
      }

      let publicLogoUrl = "";
      if (typeof originalLogo === "string" && /^data:image\//i.test(originalLogo)) {
        try {
          const blob = await fetch(originalLogo).then((response) => response.blob());
          const optimized = await optimizeImage(imageFileFromBlob(blob, "store-logo.webp"), 350);
          if (!(optimized instanceof Blob)) {
            allUploadsSucceeded = false;
          } else {
            publicLogoUrl = await uploadImageToStorage(optimized, "logo", userId);
            if (!publicLogoUrl) {
              allUploadsSucceeded = false;
            }
          }
        } catch (error) {
          console.error("XURMA SALE offline store logo sync failed:", error);
          allUploadsSucceeded = false;
        }
      }

      if (effectiveCloudUserId() !== userId) return false;
      let products = moduleState.products;
      let productsChanged = false;
      if (uploadedProductImages.length) {
        products = moduleState.products.map((product) => {
          const uploaded = uploadedProductImages.find((entry) => entry.id === product.id && entry.source === product.image);
          if (!uploaded) return product;
          productsChanged = true;
          return { ...product, image: uploaded.publicUrl };
        });
      }
      const settings = publicLogoUrl && moduleState.storeSettings.logoDataUrl === originalLogo
        ? { ...moduleState.storeSettings, logoDataUrl: publicLogoUrl }
        : moduleState.storeSettings;
      const settingsChanged = settings !== moduleState.storeSettings;
      if (productsChanged || settingsChanged) {
        const values = {};
        if (productsChanged) values.xurma_products = JSON.stringify(products);
        if (settingsChanged) values.xurma_store_settings = JSON.stringify(settings);
        if (!writeStorageAtomically(values)) return false;
        if (productsChanged) moduleState.products = products;
        if (settingsChanged) {
          moduleState.storeSettings = settings;
        }
        for (const uploadedImage of uploadedProductImages) {
          if (!uploadedImage.pendingImageId) continue;
          try {
            await deletePendingImage(uploadedImage.pendingImageId);
          } catch (error) {
            console.error(`XURMA SALE uploaded image ${uploadedImage.pendingImageId} could not be cleaned up:`, error);
          }
        }
        if (productsChanged && !screens.inventory.hidden) renderInventory();
        if (productsChanged && !screens.onlineStore.hidden) renderOnlineStore();
        if (settingsChanged) {
          renderStoreLogo();
          updatePrintCompanyHeader();
          if (!screens.onlineStore.hidden) renderOnlineStore();
        }
      }
      return allUploadsSucceeded && !hasPendingLocalImages();
    }

    function readImageAsDataUrl(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.addEventListener("load", () => {
          if (typeof reader.result === "string") {
            resolve(reader.result);
          } else {
            reject(new Error("Image file could not be read."));
          }
        });
        reader.addEventListener("error", () => reject(new Error("Image file could not be read.")));
        reader.readAsDataURL(file);
      });
    }

    function renderStoreLogo() {
      const image = byId("store-logo-preview");
      const placeholder = byId("store-logo-placeholder");
      const logo = moduleState.storeSettings.logoDataUrl;
      const validLogo = isSupportedImageUrl(logo);
      image.hidden = !validLogo;
      placeholder.hidden = validLogo;
      if (validLogo) {
        image.src = logo;
      } else {
        image.removeAttribute("src");
      }
    }

    function renderStoreSettings() {
      const settings = moduleState.storeSettings;
      const values = {
        "setting-company-name": settings.companyName,
        "setting-address": settings.address,
        "setting-phone1": settings.phone1,
        "setting-phone2": settings.phone2,
        "setting-company-bio": settings.companyBio,
        "setting-expiry-days": settings.expiryAlertDays,
        "setting-low-stock": settings.lowStockThreshold,
        "setting-facebook": settings.facebookUrl,
        "setting-instagram": settings.instagramUrl,
        "setting-tiktok": settings.tiktokUrl,
        "setting-website": settings.websiteUrl,
        "setting-tax-rate": settings.taxRate,
        "setting-display-currency": settings.displayCurrency || moduleState.currency,
        "setting-iqd-usd-rate": settings.exchangeRateIqdPerUsd || defaultStoreSettings.exchangeRateIqdPerUsd
      };
      Object.entries(values).forEach(([id, value]) => {
        byId(id).value = value === null || value === undefined ? "" : String(value);
      });
      byId("setting-show-quantity").checked = settings.showProductQuantities;
      byId("setting-show-price").checked = settings.showRetailPrice;
      renderStoreLogo();
    }

    function updatePrintCompanyHeader() {
      const settings = moduleState.storeSettings;
      const logo = byId("print-company-logo");
      const validLogo = isSupportedImageUrl(settings.logoDataUrl);
      logo.hidden = !validLogo;
      if (validLogo) {
        logo.src = settings.logoDataUrl;
      } else {
        logo.removeAttribute("src");
      }
      byId("print-company-name").textContent = settings.companyName;
      byId("print-company-address").textContent = settings.address;
      byId("print-company-phones").textContent = [settings.phone1, settings.phone2].filter(Boolean).map((phone) => `+964 ${phone}`).join(" · ");
      byId("print-company-bio").textContent = settings.companyBio;
    }

    function printWithCompanyDetails(targetId, includeHeader = true) {
      const header = byId("print-company-header");
      updatePrintCompanyHeader();
      header.hidden = !includeHeader;
      if (targetId) {
        document.body.dataset.printTarget = targetId;
      }
      window.addEventListener("afterprint", () => {
        header.hidden = true;
        if (targetId) {
          delete document.body.dataset.printTarget;
        }
      }, { once: true });
      window.print();
    }

    function saveStoreSettings(settings) {
      const updatedSettings = { ...settings, updatedAt: getIraqNow().toISOString() };
      if (saveCollection("xurma_store_settings", updatedSettings)) {
        moduleState.storeSettings = updatedSettings;
        const companyName = typeof updatedSettings.companyName === "string" ? updatedSettings.companyName.trim() : "";
        if (companyName) {
          const nextProfiles = storeProfiles.map((profile) =>
            profile.id === activeStoreProfileId
              ? { ...profile, name: companyName, data: { ...profile.data, ...collectStoreData() } }
              : profile
          );
          if (nextProfiles.some((profile) => profile.id === activeStoreProfileId)) {
            if (!writeStorageAtomically({
              [storeProfilesStorageKey()]: JSON.stringify(nextProfiles)
            })) {
              return false;
            }
            storeProfiles = nextProfiles;
          }
          renderStoreProfiles();
        }
        renderLowStock();
        renderExpiredItems();
        updatePrintCompanyHeader();
        refreshAllAccountingViews();
        return true;
      }
      return false;
    }

    window.openXurmaStoreSettings = () => openModuleScreen("store-settings");
    window.xurmaGetStoreSettings = () => ({ ...moduleState.storeSettings });
    window.xurmaCalculateTax = (subtotal) => {
      const amount = numberFrom(subtotal);
      if (!Number.isFinite(amount) || amount < 0) {
        throw new TypeError("Checkout subtotal must be a non-negative number.");
      }
      const taxRate = Number(moduleState.storeSettings.taxRate) || 0;
      const taxAmount = Math.round(amount * taxRate / 100);
      return { subtotal: amount, taxRate, taxAmount, total: amount + taxAmount };
    };

    function logXurmaActivity(title, detail, category = "system") {
      const entry = {
        id: makeId("activity"),
        title: String(title || "").trim(),
        detail: String(detail || "").trim(),
        category: String(category || "system"),
        createdBy: activeSession.name,
        timestamp: getIraqNow().toISOString()
      };
      if (!entry.title) {
        return false;
      }
      const nextActivities = [entry, ...moduleState.activities];
      if (!saveCollection("xurma_activities", nextActivities)) {
        return false;
      }
      moduleState.activities = nextActivities;
      if (!byId("screen-activities").hidden) {
        renderActivities();
      }
      return entry;
    }

    window.logXurmaActivity = logXurmaActivity;

    const activityIcons = {
      product: "ph-package",
      customer: "ph-user-plus",
      installment: "ph-calendar-check",
      safe: "ph-vault",
      expense: "ph-wallet",
      debt: "ph-hand-coins",
      purchase: "ph-shopping-bag-open",
      waste: "ph-trash",
      sale: "ph-receipt",
      settings: "ph-gear-six",
      system: "ph-bell"
    };

    function activityTime(value) {
      return formatIraqDateTime(value);
    }

    function renderActivities() {
      const list = byId("activities-list");
      list.replaceChildren();
      byId("activities-clear").hidden = moduleState.activities.length === 0;
      const query = byId("activities-search").value.trim().toLocaleLowerCase();
      const activities = moduleState.activities
        .filter((entry) => `${entry.title} ${entry.detail}`.toLocaleLowerCase().includes(query))
        .slice()
        .sort((left, right) => String(right.timestamp || "").localeCompare(String(left.timestamp || "")));
      if (activities.length === 0) {
        list.append(emptyState());
        return;
      }
      activities.forEach((entry) => {
        const card = node("article", "activity-card");
        const badge = node("span", "activity-icon-badge");
        const iconName = activityIcons[entry.category] || activityIcons.system;
        badge.innerHTML = `<i class="ph-duotone ${iconName}" aria-hidden="true"></i>`;
        const copy = node("div", "activity-copy");
        copy.append(node("strong", "", entry.title));
        if (entry.detail) {
          copy.append(node("p", "", entry.detail));
        }
        const time = node("time", "activity-time", activityTime(entry.timestamp));
        if (entry.timestamp) {
          time.dateTime = entry.timestamp;
        }
        card.append(badge, copy, time);
        list.append(card);
      });
    }

    const tutorials = [
      { title: "زیادکردنی کاڵا و هاوپۆلەکان", steps: ["لە داشبۆرد «زیادکردنی کاڵا» بکەرەوە و بارکۆد و ناو بنووسە.", "هاوپۆل هەڵبژێرە؛ بۆ هاوپۆلی نوێ دوگمەی + بەکاربهێنە.", "تێچوو، نرخی فرۆشتن و کۆگا پڕبکەرەوە و «زیادکردنی کاڵا» دابگرە."] },
      { title: "زیادکردنی هاوپۆلی لاوەکی و کاڵاکان و جۆری کاڵاکان لە ئەپی XURMA SALE", steps: ["لە داشبۆرد بەشی «هاوپۆل» بکەرەوە.", "لەسەر هاوپۆلێک دوگمەی شێوەکان هەڵبژێرە و هاوپۆلی لاوەکی زیاد بکە.", "لە فۆڕمی کاڵادا هاوپۆل و جۆری کاڵاکە دیاری بکە و پاشەکەوتی بکە."] },
      { title: "بەشی کڕیارەکان لە ئەپی XURMA SALE", steps: ["«کڕیارەکان» بکەرەوە و دوگمەی زیادکردنی کڕیار دابگرە.", "ناو و ژمارەی مۆبایل بنووسە؛ ناونیشان و قەرزی سەرەتایی دەتوانیت زیاد بکەیت.", "پاش پاشەکەوتکردن، کارتی کڕیار بکەرەوە بۆ بینینی ڕاپۆرت و قیستەکانی."] },
      { title: "ڕێکخستنەکانی فرۆشگا لە ئەپی XURMA SALE", steps: ["لە داشبۆرد «ڕێکخستنی فرۆشگا» بکەرەوە.", "زانیاری کۆمپانیا، ژمارەکان، ئاگادارکردنەوەی کۆگا و ڕێژەی باج ڕێکبخە.", "«نوێکردنەوە» دابگرە بۆ پاشەکەوتکردن و نوێکردنەوەی ئاگادارییەکان."] },
      { title: "بەشی فرۆشتن و دروستکردنی پسوولە لە ئەپی XURMA SALE", steps: ["لە ناوبەری خوارەوە بەشی فرۆشتن بکەرەوە.", "کاڵاکان و بڕی فرۆشتن هەڵبژێرە و کڕیار دیاری بکە.", "وردەکارییەکان پشکنە و پسوولەکە چاپ یان پاشەکەوت بکە."] },
      { title: "بەشی کڕین و فرۆشتن بە قەرز و بە نەقد لە ئەپی XURMA SALE", steps: ["لە بەشی فرۆشتن، جۆری پارەدان دیاری بکە.", "بۆ نەقد، بڕی پارەی وەرگیراو تەواو بکە؛ بۆ قەرز کڕیار هەڵبژێرە.", "کۆی گشتی و بڕی ماوە پشکنە و مامەڵەکە تەواو بکە."] },
      { title: "بەشی چالاکیەکان لە ئەپی XURMA SALE", steps: ["لە داشبۆرد «چالاکییەکان» بکەرەوە.", "چالاکییەکان بە کاتی نوێترینەوە دەردەکەون؛ گەڕان بۆ دۆزینەوەی تۆمارێک بەکاربهێنە.", "بۆ نوێکردنەوەی ڕاپۆرت، دووبارە بگەڕێوە یان تۆمارەکان پاک بکەرەوە."] },
      { title: "بەشی قیستەکان لە ئەپی XURMA SALE", steps: ["«قیستەکان» بکەرەوە و قیستی نوێ زیاد بکە.", "کڕیار، ناوی کاڵا، کۆی قیست و بڕی مانگانە دیاری بکە.", "بەرواری قیستی داهاتوو پشکنە؛ وەرگرتنی پارە لە کارتی قیست تۆمار بکە."] },
      { title: "بەشی قاسە لە ئەپلیکەیشنی XURMA SALE", steps: ["لە داشبۆرد «قاسە» بکەرەوە و باڵانسی ئێستا ببینە.", "دوگمەی + هەڵبژێرە و «پارە دانان» یان «پارە ڕاکێشان» دیاری بکە.", "بڕ و بەروار بنووسە و دوای پاشەکەوتکردن مێژووی مامەڵەکان بپشکنە."] },
      { title: "ڕاپۆرتەکان لە ئەپی XURMA SALE", steps: ["لە ناوبەری خوارەوە بەشی ڕاپۆرتەکان بکەرەوە.", "ماوەی کات و جۆری ڕاپۆرت هەڵبژێرە.", "کۆی فرۆش، قازانج و قەرز پشکنە و ئەگەر پێویست بوو چاپی بکە."] },
      { title: "دروستکردنی فرۆشگای ئۆنلاین لە ئەپی XURMA SALE", steps: ["لە داشبۆرد دوگمەی فرۆشگای ئۆنلاین بکەرەوە.", "زانیاری فرۆشگا، لۆگۆ و ڕێکخستنەکانی پیشاندانی کاڵا دابنێ.", "پێش بڵاوکردنەوە، ناو و لینکی فرۆشگا پشکنە."] },
      { title: "چۆنیەتی دروستکردنی زیاتر لە دراو و هەژمار و فرۆشگایەک لە ئەپی XURMA SALE", steps: ["لە ڕێکخستنەکانی هەژمار، هەژمارێکی نوێ زیاد بکە.", "دراو و ناوی فرۆشگای دووەم دیاری بکە.", "بە پێی پێویست بگۆڕە بۆ هەژماری چالاک و ڕاپۆرتی هەر هەژمارێک جیاواز ببینە."] },
      { title: "چۆنیەتی بەشداریکردن لە پلانەکانی ئەپی XURMA SALE", steps: ["بەشی XURMA PRO لە داشبۆرد یان لیستی لاوەکی بکەرەوە.", "تایبەتمەندی و پلانە بەردەستەکان بخوێنەوە.", "پلانی گونجاو هەڵبژێرە و زانیاری داواکراو تەواو بکە."] },
      { title: "چۆنیەتی باکئەپکردن و پاراستنی داتاکان لە فەوتان لە ئەپی XURMA SALE", steps: ["لە لیستی لاوەکی «پاراستنی داتاکان لە فەوتان» بکەرەوە.", "شوێنی هەڵگرتنی باکئەپ و هەژماری پەیوەندیدار دیاری بکە.", "باکئەپ دروست بکە و دوای تەواوبوون دڵنیابە لە هەڵگرتنی فایلەکە."] },
      { title: "چۆنیەتی بەکارهێنانی ئەپی XURMA SALE لەسەر دیسکتۆپ و لاپتۆپ", steps: ["XURMA SALE لە وێبگەڕی نوێدا بکەرەوە.", "بۆ بەکارهێنانی ئاسان، پەڕەکە بکە بە shortcut یان web app.", "بە کیبۆرد و ماوس لە فۆڕم و پەڕەکاندا بجوڵێ و پێش چاپ پێشبینینەکە ببینە."] },
      { title: "جۆرەکانی داشکاندن لە ئەپی XURMA SALE و گۆڕینی نرخ لە کاتی فرۆشتن", steps: ["لە فۆڕمی فرۆشتن، کاڵا و نرخی بنەڕەتی دیاری بکە.", "جۆری داشکاندن (ڕێژە یان بڕ) و نرخە نوێیەکە دابنێ.", "پێش تەواوکردن، کۆی نوێ و قازانج پشکنە."] },
      { title: "چارەسەری کێشەی کارنەکردنی باک ئەپ لە ئەپی XURMA SALE", steps: ["پەیوەندی ئینتەرنێت و هەژماری هەڵبژێردراو پشکنە.", "شوێنی بەردەست و مۆڵەتی هەڵگرتنی فایل دڵنیا بکە.", "ئەگەر هەڵەکە بەردەوام بوو، دووبارە هەوڵ بدە و لە پشتیوانی یارمەتی بخوازە."] },
      { title: "گەڕاندنەوەی کاڵای فرۆشراو لە ئەپی XURMA SALE", steps: ["لە مێژووی فرۆشتن پسوولەی کڕیار بدۆزەوە.", "کاڵا و بڕی گەڕاوە هەڵبژێرە و مەرجی گەڕاندنەوە پشکنە.", "گەڕاندنەوە پاشەکەوت بکە و بڕی کۆگا و حسابی کڕیار نوێ بکەرەوە."] },
      { title: "کڕینی کاڵای بۆ کۆگا لە ئەپی XURMA SALE", steps: ["لە داشبۆرد «کڕینەکان» بکەرەوە و دابینکەر هەڵبژێرە.", "ناوی کاڵا، دانە و نرخی کڕین بنووسە.", "پسوولەی کڕین پاشەکەوت بکە و دڵنیابە کۆگای کاڵاکە زیاد بووە."] },
      { title: "بەکارهێنانی ١ ئەکاونت لە ٢ مۆبایلی جیاوازەوە لە ئەپی XURMA SALE", steps: ["هەمان هەژماری XURMA لە مۆبایلی دووەمدا بەکاربهێنە.", "هەژمار و فرۆشگای دروست هەڵبژێرە پێش ئەوەی مامەڵە بکەیت.", "باکئەپ/هاوکاتکردن پشکنە و لە یەک کاتدا داتای یەکسان بەکاربهێنە."] },
      { title: "چۆنیەتی پرینتکردنی وەسڵ لە ڕێگەی ئەپی XURMA SALE", steps: ["پسوولە یان کەشف‌حسابی پێویست بکەرەوە.", "دوگمەی چاپ دابگرە و لە پێشبینینی چاپدا قەبارەی کاغەز هەڵبژێرە.", "پرینتەر دیاری بکە و چاپ بکە؛ ناوی فرۆشگا و زانیاری پسوولە بپشکنە."] },
      { title: "چۆنیەتی بەکارهێنانی بەشی قیستەکانی ئەپی XURMA SALE وەکو قەرز", steps: ["بۆ کڕیار قیستێکی نوێ دروست بکە و کۆی قەرز بنووسە.", "بڕی پارەی وەرگیراو و ماوەی پارەدان دیاری بکە.", "هەر پارەدانێک وەک وەرگرتنی قیست تۆمار بکە و بڕی ماوە پشکنە."] }
    ];

    function renderTutorials() {
      const list = byId("tutorial-list");
      list.replaceChildren();
      tutorials.forEach((tutorial, index) => {
        const card = node("button", "tutorial-card");
        card.type = "button";
        card.dataset.tutorialIndex = String(index);
        const number = node("span", "tutorial-number-badge", String(index + 1));
        const title = node("span", "tutorial-card-title", tutorial.title);
        const play = node("span", "tutorial-play-button");
        play.innerHTML = '<i class="ph-fill ph-play" aria-hidden="true"></i>';
        card.append(number, title, play);
        list.append(card);
      });
    }

    byId("store-settings-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      let pendingLogoUpdate;
      do {
        pendingLogoUpdate = storeLogoUpdatePromise;
        await pendingLogoUpdate;
      } while (pendingLogoUpdate !== storeLogoUpdatePromise);
      const expiryAlertDays = numberFrom(byId("setting-expiry-days").value);
      const lowStockThreshold = numberFrom(byId("setting-low-stock").value);
      const taxRate = numberFrom(byId("setting-tax-rate").value);
      const exchangeRateIqdPerUsd = numberFrom(byId("setting-iqd-usd-rate").value);
      const displayCurrency = byId("setting-display-currency").value;
      if (!byId("setting-company-name").value.trim() || !Number.isInteger(expiryAlertDays) || expiryAlertDays < 0 || !Number.isInteger(lowStockThreshold) || lowStockThreshold < 0 || !Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100 || !Number.isFinite(exchangeRateIqdPerUsd) || exchangeRateIqdPerUsd <= 0 || !["IQD", "USD"].includes(displayCurrency)) {
        showToast("ناوی کۆمپانیا، ئاگادارکردنەوەی کۆگا و ڕێژەی باج بە دروستی بنووسە.");
        return;
      }
      const nextSettings = {
        companyName: byId("setting-company-name").value.trim(),
        address: byId("setting-address").value.trim(),
        phone1: byId("setting-phone1").value.trim(),
        phone2: byId("setting-phone2").value.trim(),
        companyBio: byId("setting-company-bio").value.trim(),
        logoDataUrl: moduleState.storeSettings.logoDataUrl || "",
        expiryAlertDays,
        lowStockThreshold,
        lowStockAlertDays: lowStockThreshold,
        facebookUrl: byId("setting-facebook").value.trim(),
        instagramUrl: byId("setting-instagram").value.trim(),
        tiktokUrl: byId("setting-tiktok").value.trim(),
        websiteUrl: byId("setting-website").value.trim(),
        showProductQuantities: byId("setting-show-quantity").checked,
        showRetailPrice: byId("setting-show-price").checked,
        taxRate,
        displayCurrency,
        exchangeRateIqdPerUsd
      };
      if (saveStoreSettings(nextSettings)) {
        window.logXurmaActivity("ڕێکخستنەکانی فرۆشگا نوێکرانەوە", `${nextSettings.companyName} · باج ${nextSettings.taxRate}%`, "settings");
        showToast("ڕێکخستنەکانی فرۆشگا پاشەکەوت کران.");
      }
    });

    byId("store-logo-input").addEventListener("change", (event) => {
      const file = event.currentTarget.files && event.currentTarget.files[0];
      if (!file) {
        return;
      }
      if (!file.type.startsWith("image/") || file.size > 20 * 1024 * 1024) {
        event.currentTarget.value = "";
        showToast("تکایە وێنەیەکی دروست و کەمتر لە ٢٠ مێگابایت هەڵبژێرە.");
        return;
      }
      const selectionGeneration = ++storeLogoSelectionGeneration;
      const selectedUserId = effectiveCloudUserId() || null;
      storeLogoUpdatePromise = (async () => {
        try {
          const optimizedFile = await optimizeImage(file, 350);
          const localImage = await readImageAsDataUrl(optimizedFile);
          if (selectionGeneration !== storeLogoSelectionGeneration ||
              (currentAuthUser ? currentAuthUser.id : null) !== selectedUserId) return;
          const previousSuppression = cloudSyncSuppressed;
          cloudSyncSuppressed = true;
          const localSaved = saveCollection("xurma_store_settings", { ...moduleState.storeSettings, logoDataUrl: localImage });
          cloudSyncSuppressed = previousSuppression;
          if (!localSaved) return;
          if (!navigator.onLine && currentAuthUser) {
            cloudSyncDirty = true;
            markCloudSyncPending();
            setCloudSyncStatus("offline");
          }
          renderStoreLogo();
          const publicUrl = await uploadImageToStorage(optimizedFile, "logo", selectedUserId);
          if (publicUrl && selectionGeneration === storeLogoSelectionGeneration &&
              currentAuthUser && currentAuthUser.id === selectedUserId) {
            const previousUploadSuppression = cloudSyncSuppressed;
            cloudSyncSuppressed = true;
            const publicSaved = saveCollection("xurma_store_settings", { ...moduleState.storeSettings, logoDataUrl: publicUrl });
            cloudSyncSuppressed = previousUploadSuppression;
            if (!publicSaved) return;
            renderStoreLogo();
          }
          if (selectionGeneration === storeLogoSelectionGeneration) queueCloudSync();
        } catch (error) {
          if (selectionGeneration === storeLogoSelectionGeneration) {
            console.error("XURMA SALE store logo could not be read:", error);
            showToast("هەڵەیەک لە خوێندنەوەی وێنەی لۆگۆ ڕوویدا.");
          }
        } finally {
          if (selectionGeneration === storeLogoSelectionGeneration) queueCloudSync();
        }
      })();
    });

    byId("activities-search").addEventListener("input", renderActivities);
    byId("activities-clear").addEventListener("click", async () => {
      if (!(await requireDeletePassword())) return;
      if (saveCollection("xurma_activities", [])) {
        moduleState.activities = [];
        renderActivities();
        showToast("تۆماری چالاکییەکان پاککرایەوە.");
      }
    });
    byId("tutorial-list").addEventListener("click", (event) => {
      const card = event.target.closest("[data-tutorial-index]");
      if (!card) {
        return;
      }
      const tutorial = tutorials[Number(card.dataset.tutorialIndex)];
      if (!tutorial) {
        return;
      }
      byId("tutorial-detail-number").textContent = String(Number(card.dataset.tutorialIndex) + 1);
      byId("tutorial-detail-title").textContent = tutorial.title;
      const steps = byId("tutorial-detail-steps");
      steps.replaceChildren();
      tutorial.steps.forEach((step) => steps.append(node("li", "", step)));
      openModal("sheet-tutorial-detail");
    });

    document.querySelectorAll("[data-open-screen]").forEach((button) => {
      button.addEventListener("click", () => {
        if (button.classList.contains("is-module-locked")) {
          showToast("ئەم بەشە لە پلانەکەتدا بەردەست نییە، تکایە پلانەکەت بەرز بکەرەوە");
          return;
        }
        if (button.closest("#side-drawer")) {
          closeDrawer(false);
        }
        openModuleScreen(button.dataset.openScreen);
        const targetId = button.dataset.settingsScrollTarget;
        if (targetId && !screens.storeSettings.hidden) {
          window.requestAnimationFrame(() => {
            const target = byId(targetId);
            if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
          });
        }
      });
    });
    document.querySelectorAll("[data-go-dashboard]").forEach((button) => {
      button.addEventListener("click", () => showScreen("dashboard"));
    });

    const legalPolicyDialog = byId("legal-policy-dialog");
    document.querySelectorAll("[data-legal-policy]").forEach((button) => {
      button.addEventListener("click", (event) => {
        event.preventDefault();
        const selectedPolicy = byId(`legal-policy-${button.dataset.legalPolicy}`);
        if (!selectedPolicy) {
          showToast("پۆلیسی یاسایی نەدۆزرایەوە.");
          return;
        }
        document.querySelectorAll("#legal-policy-dialog .legal-policy-content").forEach((policy) => {
          policy.hidden = policy !== selectedPolicy;
        });
        byId("legal-policy-title").textContent = button.textContent.trim();
        legalPolicyDialog.showModal();
      });
    });
    document.querySelector("[data-legal-close]").addEventListener("click", () => legalPolicyDialog.close());
    legalPolicyDialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      legalPolicyDialog.close();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && legalPolicyDialog.open) {
        event.preventDefault();
        legalPolicyDialog.close();
      }
    });
    legalPolicyDialog.addEventListener("click", (event) => {
      if (event.target === legalPolicyDialog) {
        legalPolicyDialog.close();
      }
    });

    function openModal(modalId) {
      const modal = byId(modalId);
      if (!modal) {
        return;
      }
      moduleState.modalReturnFocus = document.activeElement;
      modalStackZIndex += 1;
      modal.style.zIndex = String(modalStackZIndex);
      modal.hidden = false;
      const firstFocusable = modal.querySelector("input:not([type='file']), select, textarea, button:not([data-close-modal]), label.file-picker-button");
      if (firstFocusable) {
        firstFocusable.focus();
      }
    }

    let deletePasswordRequestResolve = null;
    let verifiedActionPin = "";
    function finishDeletePasswordRequest(accepted) {
      const resolve = deletePasswordRequestResolve;
      deletePasswordRequestResolve = null;
      const modal = byId("modal-delete-master-password");
      byId("delete-master-password-input").value = "";
      closeModal(modal);
      if (resolve) resolve(accepted);
    }

    function requireDeletePassword() {
      if (deletePasswordRequestResolve) return Promise.resolve(false);
      byId("delete-master-password-input").value = "";
      openModal("modal-delete-master-password");
      return new Promise((resolve) => {
        deletePasswordRequestResolve = resolve;
      });
    }

    function closeModal(modal) {
      if (!modal || modal.hidden) {
        return;
      }
      if (modal.id === "modal-delete-master-password" && deletePasswordRequestResolve) {
        const resolve = deletePasswordRequestResolve;
        deletePasswordRequestResolve = null;
        byId("delete-master-password-input").value = "";
        resolve(false);
      }
      if (modal.id === "modal-product-scan") {
        void stopCameraScanner();
      }
      if (modal.id === "sheet-daily-eod-summary") {
        markDailyEodSummaryDismissed();
      }
      modal.hidden = true;
      modal.style.zIndex = "";
      if (modal.id === "sheet-pos-receipt" && !screens.pos.hidden) {
        focusPosBarcodeInput();
      } else if (moduleState.modalReturnFocus instanceof HTMLElement && moduleState.modalReturnFocus.isConnected) {
        moduleState.modalReturnFocus.focus();
      }
    }

    byId("delete-master-password-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const password = byId("delete-master-password-input").value;
      try {
        const { data, error } = await supabaseClient.rpc("verify_action_pin", {
          candidate_pin: password
        });
        if (error) throw error;
        const valid = data === true;
        verifiedActionPin = valid ? password : "";
        if (!valid) showToast("پاسوۆردی سڕینەوە هەڵەیە!");
        finishDeletePasswordRequest(valid);
      } catch (error) {
        console.error("XURMA SALE delete password verification failed:", error);
        showToast("پشکنینی پاسوۆردی سڕینەوە سەرکەوتوو نەبوو.");
        finishDeletePasswordRequest(false);
      }
    });
    byId("delete-master-password-cancel").addEventListener("click", () => finishDeletePasswordRequest(false));

    byId("master-delete-save").addEventListener("click", async () => {
      const password = byId("master-delete-password").value;
      if (password.length < 6) {
        showToast("پاسوۆردی سڕینەوە دەبێت لانیکەم ٦ پیت بێت.");
        return;
      }
      try {
        const { error } = await supabaseClient.rpc("set_action_pin", {
          candidate_pin: password
        });
        if (error) throw error;
        byId("master-delete-password").value = "";
        showToast("پاسۆردی سڕینەوە بە سەرکەوتوویی پاشەکەوت کرا.");
      } catch (error) {
        console.error("XURMA SALE delete password setup failed:", error);
        showToast(error?.message || "پاسۆردی سڕینەوە پاشەکەوت نەکرا.");
      }
    });
    byId("master-delete-clear").addEventListener("click", async () => {
      try {
        const { error } = await supabaseClient.rpc("clear_action_pin");
        if (error) throw error;
        byId("master-delete-password").value = "";
        showToast("پاسۆردی سڕینەوە بە سەرکەوتوویی لابرا.");
      } catch (error) {
        console.error("XURMA SALE delete password clear failed:", error);
        showToast(error?.message || "پاسۆردی سڕینەوە لابران.");
      }
    });

    byId("staff-save").addEventListener("click", async () => {
      const name = byId("staff-name").value.trim();
      const password = byId("staff-password").value;
      const editing = moduleState.staffEditingId
        ? moduleState.staffUsers.find((staff) => staff.id === moduleState.staffEditingId && !staff.deleted)
        : null;
      const permissions = Object.fromEntries(Array.from(document.querySelectorAll("[data-staff-permission]"), (input) =>
        [input.dataset.staffPermission, input.checked]
      ));
      if (!name || !Object.values(permissions).some(Boolean)) {
        showToast("ناوی کارمەند و لانیکەم یەک مۆڵەت دیاری بکە.");
        return;
      }
      if (moduleState.staffUsers.some((staff) => !staff.deleted && staff.id !== (editing && editing.id) &&
          staff.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
        showToast("ئەم ناوە پێشتر بۆ کارمەندێکی تر بەکارهاتووە.");
        return;
      }
      if ((!editing && password.length < 4) || (password && password.length < 4)) {
        showToast("وشەی نهێنی / PIN دەبێت لانیکەم ٤ پیت بێت.");
        return;
      }
      try {
        const now = getIraqNow().toISOString();
        const staff = {
          id: editing ? editing.id : makeId("staff"),
          name,
          authUserId: editing ? editing.authUserId || null : null,
          authEmail: editing ? editing.authEmail || "" : "",
          active: editing ? editing.active : true,
          deleted: false,
          permissions,
          createdAt: editing ? editing.createdAt : now,
          updatedAt: now
        };
        const nextUsers = editing
          ? moduleState.staffUsers.map((entry) => entry.id === editing.id ? staff : entry)
          : [...moduleState.staffUsers, staff];
        const { data: rpcStaff, error: staffError } = await supabaseClient.rpc("create_or_update_staff_account", {
          p_staff_name: staff.name,
          p_password: password,
          p_permissions: permissions,
          p_staff_id: editing ? staff.id : null
        });
        if (staffError) throw staffError;
        if (rpcStaff) {
          staff.authUserId = rpcStaff.auth_user_id || null;
          staff.authEmail = rpcStaff.auth_email || "";
        }
        if (!persistStaffUsers(nextUsers, "زانیارییەکانی کارمەند پاشەکەوت نەکران.")) return;
        await syncStaffUsersFromDatabase();
        resetStaffEditor();
        window.logXurmaActivity(editing ? "هەژماری کارمەند نوێکرایەوە" : "هەژماری کارمەند زیاد کرا", name, "settings");
        showToast(editing ? "زانیارییەکانی کارمەند نوێکرانەوە." : "هەژماری کارمەند زیاد کرا.");
      } catch (error) {
        console.error("XURMA SALE staff password setup failed:", error);
        showToast(error?.message || "هەژماری کارمەند بە شێوەی پارێزراو پاشەکەوت نەکرا.");
      }
    });
    byId("staff-cancel-edit").addEventListener("click", resetStaffEditor);
    byId("staff-user-list").addEventListener("click", async (event) => {
      const actionButton = event.target.closest("[data-staff-action]");
      if (!actionButton) return;
      const staffId = actionButton.dataset.staffId;
      const staffName = actionButton.dataset.staffName || "";
      const staff = moduleState.staffUsers.find((entry) => entry.id === staffId && !entry.deleted);
      if (!staff) return;

      if (actionButton.dataset.staffAction === "edit") {
        if (!staff) return;
        moduleState.staffEditingId = staff.id;
        byId("staff-name").value = staff.name;
        byId("staff-password").value = "";
        document.querySelectorAll("[data-staff-permission]").forEach((input) => {
          input.checked = Boolean(staff.permissions[input.dataset.staffPermission]);
        });
        byId("staff-save").textContent = "پاشەکەوتکردنی گۆڕانکاری";
        byId("staff-cancel-edit").hidden = false;
        byId("staff-name").focus();
        byId("staff-name").scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      if (actionButton.dataset.staffAction === "toggle") {
        const updated = { ...staff, active: !staff.active, updatedAt: getIraqNow().toISOString() };
        const nextUsers = moduleState.staffUsers.map((entry) => entry.id === staff.id ? updated : entry);
        persistStaffUsers(nextUsers, "دۆخی کارمەند نەتوانرا بگۆڕدرێت.");
        try {
          const { error } = await supabaseClient.rpc("set_staff_account_active", {
            p_staff_id: staffId,
            p_active: updated.active
          });
          if (error) throw error;
          await syncStaffUsersFromDatabase();
          showToast(updated.active ? "کارمەند چالاککرا." : "کارمەند ناچالاککرا.");
        } catch (error) {
          console.error("XURMA SALE staff status update failed:", error);
          persistStaffUsers(moduleState.staffUsers.map((entry) =>
            entry.id === staff.id ? staff : entry
          ), "دۆخی کارمەند نوێکرایەوە.");
          showToast("دۆخی کارمەند نەتوانرا بگۆڕدرێت.");
        }
        return;
      }
      if (actionButton.dataset.staffAction !== "delete") return;
      if (!staff || !(await requireDeletePassword()) ||
          !window.confirm(`دڵنیایت لە سڕینەوەی هەژماری کارمەندی «${staffName || staff.name}»؟`)) return;
      const nextUsers = moduleState.staffUsers.filter((entry) => entry.id !== staff.id);
      const { error: staffError } = await supabaseClient.rpc("delete_staff_member", {
        p_staff_id: staffId
      });
      if (staffError) {
        console.error("XURMA SALE staff delete failed:", staffError);
        showToast("هەژماری کارمەند نەتوانرا بسڕدرێتەوە.");
        return;
      }
      if (persistStaffUsers(nextUsers, "هەژماری کارمەند نەتوانرا بسڕدرێتەوە.")) {
        void syncStaffUsersFromDatabase();
        window.logXurmaActivity("هەژماری کارمەند سڕدرایەوە", staff.name, "settings");
        showToast("هەژماری کارمەند سڕدرایەوە.");
      }
    });

    document.querySelectorAll("[data-session-switch-open]").forEach((button) => {
      button.addEventListener("click", () => {
        if (button.closest("#side-drawer")) closeDrawer(false);
        renderStaffLoginOptions();
        if (byId("staff-login-name")) byId("staff-login-name").value = "";
        byId("staff-login-password").value = "";
        byId("owner-unlock-password").value = "";
        openModal("modal-staff-switch");
      });
    });
    const loginStaffSwitchOpen = byId("login-staff-switch-open");
    if (loginStaffSwitchOpen) {
      loginStaffSwitchOpen.addEventListener("click", () => {
        renderStaffLoginOptions();
        if (byId("staff-login-name")) byId("staff-login-name").value = "";
        byId("staff-login-password").value = "";
        openModal("modal-staff-switch");
      });
    }
    const staffSwitchBackOwner = byId("staff-switch-back-owner");
    if (staffSwitchBackOwner) {
      staffSwitchBackOwner.addEventListener("click", () => {
        sessionStorage.removeItem("xurma_terminal_staff_session");
        staffCloudOwnerId = "";
        setActiveSession({ id: "owner", name: "خاوەن کار", role: "owner", permissions: {} });
        applySessionAccess();
        closeModal(byId("modal-staff-switch"));
        showScreen("dashboard");
        showToast("گەڕانەوە بۆ هەژماری خاوەن کار.");
      });
    }
    byId("staff-login-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const turnstileContainer = form?.querySelector("[data-turnstile]");
      const submit = form?.querySelector('[type="submit"]');
      const errorElement = byId("staff-login-error");
      if (errorElement) {
        errorElement.hidden = true;
        errorElement.textContent = "";
      }
      if (submit) submit.disabled = true;
      try {
        const staffName = byId("staff-login-name").value.trim();
        const staffPassword = byId("staff-login-password").value;
        if (!staffName || !staffPassword) {
          const message = "ناوی کارمەند و وشەی نهێنی / PIN پێویستن.";
          if (errorElement) {
            errorElement.textContent = message;
            errorElement.hidden = false;
          }
          return;
        }

        const ownerId = getActiveCloudOwnerId();
        if (currentAuthUser && ownerId) {
          const { data, error } = await supabaseClient.rpc("verify_staff_switch", {
            p_owner_id: ownerId,
            p_staff_name: staffName,
            p_password: staffPassword
          });
          if (error) throw new Error(error.message || "ناوی کارمەند یان وشەی نهێنی هەڵەیە.");
          if (!data?.ok) throw new Error(data?.error || "ناوی کارمەند یان وشەی نهێنی هەڵەیە.");
          const switchedStaff = {
            id: data.id,
            staffId: data.id,
            role: "staff",
            name: data.name,
            permissions: data.permissions || {}
          };
          sessionStorage.setItem("xurma_terminal_staff_session", JSON.stringify(switchedStaff));
          setActiveSession(switchedStaff);
          closeModal(byId("modal-staff-switch"));
          applySessionAccess();
          showScreen(firstPermittedStaffScreen());
          showToast(`بەکارهێنەری کارمەند گۆڕدرا بۆ ${data.name}.`);
          return;
        }

        const { data: authenticatedStaff, error: authLookupError } = await supabaseClient.rpc("authenticate_staff_account", {
          p_staff_name: staffName,
          p_password: staffPassword
        });
        if (authLookupError) throw new Error(authLookupError.message || "ناوی کارمەند یان وشەی نهێنی هەڵەیە.");
        if (!authenticatedStaff?.ok && authenticatedStaff?.ok !== undefined) {
          throw new Error(authenticatedStaff.error || "ناوی کارمەند یان وشەی نهێنی هەڵەیە.");
        }
        if (authenticatedStaff?.active === false) throw new Error("ئەژماری کارمەند ناچالاکە.");
        const staffAuthEmail = authenticatedStaff.email || authenticatedStaff.auth_email;
        if (!staffAuthEmail) throw new Error("ئیمەیڵی ئەژماری کارمەند لە وەڵامی RPC بەردەست نییە.");
        staffCloudOwnerId = typeof authenticatedStaff.owner_id === "string" ? authenticatedStaff.owner_id : "";

        suppressStaffAuthStateChange = true;
        await supabaseClient.auth.signOut({ scope: "local" }).catch(() => {});
        await wipeDeviceForAccountChange(false);
        let captchaToken = "";
        if (turnstileContainer) {
          captchaToken = await requireTurnstileToken(turnstileContainer);
        }
        const { data: staffAuth, error: staffSignInError } =
          await supabaseClient.auth.signInWithPassword({
            email: staffAuthEmail,
            password: staffPassword,
            options: captchaToken ? { captchaToken } : undefined
          });
        if (staffSignInError) {
          console.error("XURMA SALE staff Supabase sign-in failed:", staffSignInError);
          throw new Error("چوونەژوورەوەی کارمەند سەرکەوتوو نەبوو؛ ناوی کارمەند یان PIN ـەکە بپشکنە.");
        }
        if (!staffAuth.session?.user) throw new Error("Staff session could not be created");

        suppressStaffAuthStateChange = false;
        activeSupabaseSession = true;
        await resolveStaffOwnerForUser(staffAuth.session.user);
        await loadAuthenticatedUser(staffAuth.session.user);
        closeDrawer(false);
        document.querySelectorAll(".module-modal-backdrop").forEach((modal) => {
          modal.hidden = true;
        });
        document.querySelectorAll(
          "#login, #signup, #verifyOtp, #resetPassword"
        ).forEach((screen) => {
          screen.hidden = true;
          screen.classList.remove("is-visible");
        });
        document.body.style.overflow = "";
        setActiveSession({
          role: "staff",
          staffId: authenticatedStaff.staff_id,
          name: authenticatedStaff.name,
          permissions: authenticatedStaff.permissions || {}
        });
        showScreen(firstPermittedStaffScreen());
        showToast(`بەخێربێیت ${authenticatedStaff.name || staffName}.`);
      } catch (error) {
        console.error("XURMA SALE staff authentication failed:", error);
        const message = error?.message || "پشکنینی وشەی نهێنی سەرکەوتوو نەبوو.";
        const errorElement = byId("staff-login-error");
        if (errorElement) {
          errorElement.textContent = message;
          errorElement.hidden = false;
        } else {
          showToast(message);
        }
      } finally {
        suppressStaffAuthStateChange = false;
        if (submit) submit.disabled = false;
        if (turnstileContainer) resetTurnstile(turnstileContainer);
      }
    });
    byId("owner-unlock-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      if (activeSession.role === "staff") {
        showToast("کارمەند ناتوانێت بگەڕێتەوە بۆ هەژماری خاوەن کار.");
        return;
      }
      if (!currentAuthUser || !currentAuthUser.email || !supabaseClient) {
        showToast("بۆ گەڕانەوە بۆ خاوەن کار، پەیوەندی بە هەژماری Supabase پێویستە.");
        return;
      }
      const form = event.currentTarget;
      const turnstileContainer = form.querySelector("[data-turnstile]");
      try {
        const captchaToken = await requireTurnstileToken(turnstileContainer);
        const { error } = await supabaseClient.auth.signInWithPassword({
          email: currentAuthUser.email,
          password: byId("owner-unlock-password").value,
          options: { captchaToken }
        });
        if (error) throw error;
        closeModal(byId("modal-staff-switch"));
        staffCloudOwnerId = "";
        setActiveSession({ role: "owner" });
        showScreen("dashboard");
        showToast("گەڕانەوە بۆ خاوەن کار سەرکەوتوو بوو.");
      } catch (error) {
        console.error("XURMA SALE owner reauthentication failed:", error);
        showToast("وشەی نهێنی خاوەن کار هەڵەیە یان پەیوەندی بەردەست نییە.");
      } finally {
        resetTurnstile(turnstileContainer);
      }
    });
    renderStaffUserList();
    renderStaffLoginOptions();
    applySessionAccess();

    function dailyEodScopeKey() {
      return JSON.stringify([currentAuthUser.id, activeStoreProfileId || "store-main"]);
    }

    function readDailyEodDismissedDates() {
      try {
        const stored = localStorage.getItem("xurma_last_eod_summary_date");
        if (stored === null) return {};
        const parsed = JSON.parse(stored);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          throw new TypeError("xurma_last_eod_summary_date must contain an object.");
        }
        return parsed;
      } catch (error) {
        if (!dailyEodStorageErrorReported) {
          dailyEodStorageErrorReported = true;
          storageFailure(error, "بەرواری پوختەی حیسابی ڕۆژانە نەتوانرا بخوێندرێتەوە.");
        }
        return null;
      }
    }

    function markDailyEodSummaryDismissed() {
      if (!activeDailyEodSummary) return;
      const { scope, date } = activeDailyEodSummary;
      activeDailyEodSummary = null;
      dailyEodDismissedDates[scope] = date;
      const storedDates = readDailyEodDismissedDates();
      if (!storedDates) return;
      try {
        storedDates[scope] = date;
        localStorage.setItem("xurma_last_eod_summary_date", JSON.stringify(storedDates));
      } catch (error) {
        if (!dailyEodStorageErrorReported) {
          dailyEodStorageErrorReported = true;
          storageFailure(error, "بەرواری پوختەی حیسابی ڕۆژانە نەتوانرا پاشەکەوت بکرێت.");
        }
      }
    }

    function hasDailyEodStoreActivity() {
      return moduleState.products.length > 0 ||
        moduleState.invoices.length > 0 ||
        moduleState.customers.length > 0 ||
        moduleState.debtsLedger.length > 0 ||
        moduleState.installments.length > 0 ||
        moduleState.purchases.length > 0 ||
        moduleState.waste.length > 0 ||
        moduleState.safeTransactions.length > 0 ||
        moduleState.activities.length > 0 ||
        Number(moduleState.safeBalance) !== 0;
    }

    function dailyEodRecordDate(record) {
      if (!record || typeof record !== "object") return "";
      const date = getIraqCalendarDate(record.date || record.timestamp || record.createdAt);
      return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "";
    }

    function renderDailyEodSummary(date) {
      if (activeSession.role === "staff") return;
      const invoices = moduleState.invoices.filter((invoice) =>
        invoice && dailyEodRecordDate(invoice) === date && !invoice.returnedAt && invoice.status !== "returned"
      );
      const sales = invoices.reduce((sum, invoice) => sum + (Number(invoice.total) || 0), 0);
      const cashSales = invoices.reduce((sum, invoice) =>
        sum + (invoicePaymentMethod(invoice) === "cash" ? Number(invoice.total) || 0 : 0), 0
      );
      const creditSales = invoices.reduce((sum, invoice) =>
        sum + (invoicePaymentMethod(invoice) !== "cash" ? Number(invoice.total) || 0 : 0), 0
      );
      const invoiceProfit = invoices.reduce((sum, invoice) => sum + (Number(invoice.profit) || 0), 0);
      const wasteLoss = moduleState.waste.reduce((sum, record) => {
        if (dailyEodRecordDate(record) !== date) return sum;
        const fallback = (Number(record.qty ?? record.quantity) || 0) * (Number(record.costPrice) || 0);
        return sum + Math.max(0, Number(record.lossAmount ?? fallback) || 0);
      }, 0);
      const debtCollected = moduleState.debtsLedger.reduce((sum, entry) =>
        sum + (entry && entry.action === "receive" && dailyEodRecordDate(entry) === date ? Number(entry.amount) || 0 : 0), 0
      );
      const installmentsCollected = moduleState.installments.reduce((sum, installment) => {
        const payments = installment && Array.isArray(installment.payments) ? installment.payments : [];
        return sum + payments.reduce((paymentSum, payment) =>
          paymentSum + (payment && dailyEodRecordDate(payment) === date ? Number(payment.amount) || 0 : 0), 0
        );
      }, 0);
      const purchases = moduleState.purchases.reduce((sum, purchase) =>
        sum + (dailyEodRecordDate(purchase) === date ? Number(purchase.total) || 0 : 0), 0
      );
      const threshold = Number(moduleState.storeSettings.lowStockThreshold);
      const lowStockCount = moduleState.products.filter((product) =>
        product && productStock(product) <= (Number.isFinite(threshold) ? threshold : 0)
      ).length;
      const dailyExpenses = moduleState.expenses.reduce((sum, expense) =>
        sum + (dailyEodRecordDate(expense) === date ? Math.max(0, Number(expense.amount) || 0) : 0), 0
      );
      const dailyTransactions = moduleState.safeTransactions.filter((transaction) => dailyEodRecordDate(transaction) === date);
      const manualDeposits = dailyTransactions.reduce((sum, transaction) =>
        sum + (transaction.type === "deposit" && !transaction.invoiceId && !transaction.debtId && !transaction.installmentId ? Number(transaction.amount) || 0 : 0), 0
      );
      const cashReturns = dailyTransactions.reduce((sum, transaction) =>
        sum + (transaction.type === "withdraw" && transaction.invoiceId ? Number(transaction.amount) || 0 : 0), 0
      );
      const manualWithdrawals = dailyTransactions.reduce((sum, transaction) =>
        sum + (transaction.type === "withdraw" && !transaction.invoiceId && !transaction.expenseId && !transaction.purchaseId && !transaction.supplierId && !transaction.debtId && !transaction.installmentId ? Number(transaction.amount) || 0 : 0), 0
      );
      const expectedCashMovement = cashSales + debtCollected + installmentsCollected + manualDeposits - dailyExpenses - cashReturns - manualWithdrawals;
      const actualCashMovement = dailyTransactions.reduce((sum, transaction) =>
        sum + (transaction.type === "deposit" ? Number(transaction.amount) || 0 : -(Number(transaction.amount) || 0)), 0
      );
      const reconciliationDifference = actualCashMovement - expectedCashMovement;
      const amount = (value) => `${formatDisplayMoney(value)} ${currencySymbol()}`;

      byId("daily-eod-shop-name").textContent = moduleState.storeSettings.companyName || "XURMA SALE";
      byId("daily-eod-date").textContent = formatDate(date);
      byId("daily-eod-sales-total").textContent = amount(sales);
      byId("daily-eod-invoice-count").textContent = formatMoney(invoices.length);
      byId("daily-eod-cash-total").textContent = amount(cashSales);
      byId("daily-eod-credit-total").textContent = amount(creditSales);
      byId("daily-eod-net-profit").textContent = amount(invoiceProfit - dailyExpenses - wasteLoss);
      byId("daily-eod-debt-collected").textContent = amount(debtCollected);
      byId("daily-eod-installments-collected").textContent = amount(installmentsCollected);
      byId("daily-eod-purchases-total").textContent = amount(purchases);
      byId("daily-eod-safe-balance").textContent = amount(moduleState.safeBalance);
      byId("daily-eod-reconciliation").textContent = amount(reconciliationDifference);
      byId("daily-eod-low-stock-count").textContent = formatMoney(lowStockCount);
    }

    function checkDailyEodSummary() {
      if (!currentAuthUser || !cloudAccountReady || !hasDailyEodStoreActivity()) return;
      if (moduleState.cart.length > 0 || !byId("sheet-pos-checkout").hidden) return;
      const activeModal = document.querySelector(".module-modal-backdrop:not([hidden])");
      if (activeModal) return;

      const yesterday = addDaysISO(todayISO(), -1);
      const scope = dailyEodScopeKey();
      if (dailyEodDismissedDates[scope] === yesterday) return;
      const storedDates = readDailyEodDismissedDates();
      if (storedDates && storedDates[scope] === yesterday) return;

      renderDailyEodSummary(yesterday);
      activeDailyEodSummary = { scope, date: yesterday };
      openModal("sheet-daily-eod-summary");
    }
    window.xurmaCheckDailyEodSummary = checkDailyEodSummary;

    byId("daily-eod-close").addEventListener("click", () => {
      closeModal(byId("sheet-daily-eod-summary"));
    });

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
    byId("category-delete").addEventListener("click", async () => {
      const category = currentManagedCategory();
      if (!category) {
        showToast("هاوپۆلەکە نەدۆزرایەوە.");
        return;
      }
      if (moduleState.products.some((product) => product.category === category.name)) {
        showToast("سەرەتا هاوپۆلی ئەو کاڵایانە بگۆڕە، پاشان ئەم هاوپۆلە بسڕەوە.");
        return;
      }
      if (!(await requireDeletePassword())) return;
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
    byId("subcategory-list").addEventListener("click", async (event) => {
      const remove = event.target.closest("[data-subcategory-index]");
      if (!remove) {
        return;
      }
      const category = moduleState.categories.find((item) => item.id === moduleState.subcategoryCategoryId);
      const index = Number(remove.dataset.subcategoryIndex);
      if (!category || !Number.isInteger(index) || index < 0 || index >= category.subcategories.length) {
        return;
      }
      if (!(await requireDeletePassword())) return;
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
      byId("product-profit").textContent = `قازانج: ${formatDisplayMoney(profit)} ${currencySymbol()}`;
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
        return productImageUpdatePromise;
      }
      if (!file.type.startsWith("image/") || file.size > 20 * 1024 * 1024) {
        showToast("تکایە وێنەیەکی دروست و کەمتر لە ٢٠ مێگابایت هەڵبژێرە.");
        return productImageUpdatePromise;
      }
      const selectionGeneration = ++productImageSelectionGeneration;
      const selectedUserId = effectiveCloudUserId() || null;
      productImageUpdatePromise = (async () => {
        try {
          const optimizedFile = await optimizeImage(file, 800);
          const localImage = await readImageAsDataUrl(optimizedFile);
          if (selectionGeneration !== productImageSelectionGeneration ||
              (currentAuthUser ? currentAuthUser.id : null) !== selectedUserId) return null;
          moduleState.productImage = localImage;
          byId("product-image").src = localImage;
          byId("product-image").hidden = false;
          byId("product-image-preview").querySelector("i").hidden = true;
          const publicUrl = await uploadImageToStorage(optimizedFile, "products", selectedUserId);
          if (selectionGeneration !== productImageSelectionGeneration ||
              (currentAuthUser ? currentAuthUser.id : null) !== selectedUserId) return null;
          if (publicUrl) {
            moduleState.productImage = publicUrl;
            return publicUrl;
          }
          const imageId = `img_${makeId("image").replace(/[^a-zA-Z0-9_-]/g, "")}`;
          await savePendingImage(imageId, optimizedFile);
          moduleState.productImage = `idb://${imageId}`;
          return moduleState.productImage;
        } catch (error) {
          if (selectionGeneration === productImageSelectionGeneration) {
            console.error("XURMA SALE product image could not be read:", error);
            showToast("خوێندنەوەی وێنەکە سەرکەوتوو نەبوو.");
          }
          return null;
        }
      })();
      return productImageUpdatePromise;
    }

    byId("product-camera").addEventListener("click", () => byId("product-image-camera-input").click());
    byId("product-gallery").addEventListener("click", () => byId("product-image-gallery-input").click());
    byId("product-image-preview").addEventListener("click", () => byId("product-image-gallery-input").click());
    [byId("product-image-camera-input"), byId("product-image-gallery-input")].forEach((input) => {
      input.addEventListener("change", () => {
        productImageUpdatePromise = updateProductImage(input.files[0]);
      });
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
    byId("product-scan").addEventListener("click", () => {
      let scanHandled = false;
      openModal("modal-product-scan");
      void startCameraScanner("product-qr-reader", (barcode) => {
        if (scanHandled) {
          return false;
        }
        scanHandled = true;
        byId("product-barcode").value = normalizeDigits(barcode);
        closeModal(byId("modal-product-scan"));
        byId("product-name").focus();
        showToast("بارکۆد سکان کرا.");
        return true;
      });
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
      productImageSelectionGeneration += 1;
      productImageUpdatePromise = Promise.resolve(null);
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

    productForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      let pendingImageUpdate;
      do {
        pendingImageUpdate = productImageUpdatePromise;
        await pendingImageUpdate;
      } while (pendingImageUpdate !== productImageUpdatePromise);
      if (!hasPlan("monthly") && moduleState.products.length >= 10) {
        requirePlan("monthly", "زیاتر لە ١٠ کاڵا");
        return;
      }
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
        createdAt: getIraqNow().toISOString()
      };
      if (saveCollection("xurma_products", [...moduleState.products, product])) {
        resetProductForm();
        window.logXurmaActivity("کاڵای نوێ زیاد کرا", `${product.name} · ${product.barcode}`, "product");
        showToast("کاڵاکە بە سەرکەوتوویی زیاد کرا.");
      }
    });

    const csvTrigger = byId("csv-trigger");
    const proToggle = byId("drawer-pro-toggle");
    function updateProControl() {
      proToggle.hidden = currentAuthProfile?.is_admin !== true
        || currentAuthProfile?.is_super_admin !== true;
      const shortLabels = { free: "FREE", trial: "TRIAL", monthly: "1M", semiannual: "6M", annual: "12M" };
      proToggle.setAttribute("aria-pressed", String(moduleState.plan !== "free"));
      proToggle.setAttribute("aria-label", `${translate("changePlan")} ${localizedPlanName(moduleState.plan)}`);
      proToggle.innerHTML = `${moduleState.plan === "free" ? '<i class="ph-bold ph-lock-key" aria-hidden="true"></i>' : '<i class="ph-bold ph-check" aria-hidden="true"></i>'}<span>${shortLabels[moduleState.plan]}</span>`;
    }

    updateProControl();
    proToggle.addEventListener("click", () => {
      if (currentAuthProfile?.is_admin !== true
        || currentAuthProfile?.is_super_admin !== true) {
        proToggle.hidden = true;
        return;
      }
      const plans = ["free", "monthly", "semiannual", "annual"];
      const nextPlan = plans[(plans.indexOf(moduleState.plan) + 1) % plans.length];
      if (setActivePlan(nextPlan, false)) {
        showToast(`${translate("planChanged")} ${localizedPlanName(nextPlan)}.`);
      }
    });
    csvTrigger.addEventListener("click", () => {
      if (!requirePlan("monthly", "هاوردەکردنی CSV")) {
        return;
      }
      moduleState.csvFile = null;
      byId("csv-file").value = "";
      byId("csv-file-name").textContent = "هیچ فایلێک هەڵنەبژێردراوە";
      byId("csv-import-feedback").textContent = "";
      openModal("modal-csv-import");
    });
    byId("pro-gate-activate").addEventListener("click", () => {
      closeModal(byId("modal-pro-gate"));
      openModuleScreen("subscriptions");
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
            createdAt: getIraqNow().toISOString()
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
      return moduleState.invoices.filter((invoice) =>
        invoice.customerId === customerId && !invoice.returnedAt && invoice.status !== "returned"
      );
    }

    function customerInstallments(customerId) {
      return moduleState.installments.filter((installment) => installment.customerId === customerId);
    }

    function installmentRemaining(installment) {
      return Math.max(0, Number(installment.totalAmount) - Number(installment.paidAmount));
    }

    function directCustomerDebt(customer) {
      if (!customer) {
        return 0;
      }
      const openingDebt = Math.max(0, Number(customer.openingDebt) || 0);
      const invoiceDebt = customerInvoices(customer.id)
        .filter((invoice) => invoicePaymentMethod(invoice) !== "cash")
        .reduce((total, invoice) => {
          const amount = Math.max(0, Number(invoice.total) || 0);
          const paid = Math.min(amount, Math.max(0, Number(invoice.paid) || 0));
          return total + Math.max(0, amount - paid);
        }, 0);
      const historyBalance = (Array.isArray(customer.debtHistory) ? customer.debtHistory : []).reduce((total, entry) => {
        const amount = Math.max(0, Number(entry.amount) || 0);
        if (entry.action === "add") {
          return total + amount;
        }
        if (entry.action === "receive") {
          return total - amount;
        }
        return total;
      }, 0);
      return Math.max(0, openingDebt + invoiceDebt + historyBalance);
    }

    function customerDebt(customer) {
      const installmentDebt = customerInstallments(customer.id).reduce((total, installment) => total + installmentRemaining(installment), 0);
      return directCustomerDebt(customer) + installmentDebt;
    }

    function customerName(customerId) {
      const customer = moduleState.customers.find((item) => item.id === customerId);
      return customer ? customer.name : "کڕیاری سڕاوە";
    }

    function openCustomerDetailsFromCard(customer, focusEdit = false) {
      moduleState.selectedCustomerId = customer.id;
      moduleState.customerTab = "info";
      moduleState.reportPeriod = "all";
      renderCustomerDetails();
      showScreen("customerDetails");
      if (focusEdit) {
        byId("edit-customer-name").focus();
      }
    }

    async function deleteCustomer(customer) {
      if (!customer || !(await requireDeletePassword()) || !window.confirm(`دڵنیایت لە سڕینەوەی ${customer.name}؟`)) {
        return;
      }
      const nextCustomers = moduleState.customers.filter((item) => item.id !== customer.id);
      if (saveCollection("xurma_customers", nextCustomers)) {
        moduleState.selectedCustomerId = null;
        window.logXurmaActivity("Customer deleted", customer.name, "customer");
        renderCustomers();
        showScreen("customers");
        showToast("کڕیارەکە سڕایەوە.");
      }
    }

    function renderCustomers() {
      const list = byId("customer-list");
      list.replaceChildren();
      const query = customerSearch.value.trim().toLocaleLowerCase();
      const customers = moduleState.customers.filter((customer) => `${customer.name} ${customer.phone} ${customer.address}`.toLocaleLowerCase().includes(query));
      const collator = new Intl.Collator(getIntlLocale());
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
        open.addEventListener("click", () => openCustomerDetailsFromCard(customer));
        const phone = node("a", "customer-phone-button");
        phone.href = `tel:${customer.phone.replace(/[^\d+]/g, "")}`;
        phone.setAttribute("aria-label", `پەیوەندی بە ${customer.name}`);
        phone.innerHTML = '<i class="ph-duotone ph-phone" aria-hidden="true"></i>';
        const actions = node("div", "customer-card-actions");
        const edit = node("button", "customer-card-action customer-card-edit");
        edit.type = "button";
        edit.setAttribute("aria-label", `دەستکاری زانیارییەکانی ${customer.name}`);
        edit.innerHTML = '<i class="ph-duotone ph-pencil-simple" aria-hidden="true"></i>';
        edit.addEventListener("click", () => openCustomerDetailsFromCard(customer, true));
        const remove = node("button", "customer-card-action customer-card-delete");
        remove.type = "button";
        remove.setAttribute("aria-label", `سڕینەوەی کڕیار ${customer.name}`);
        remove.innerHTML = '<i class="ph-duotone ph-trash" aria-hidden="true"></i>';
        remove.addEventListener("click", () => deleteCustomer(customer));
        actions.append(phone, edit, remove);
        card.append(open, actions);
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
    byId("customer-print").addEventListener("click", printWithCompanyDetails);
    byId("customer-details-print").addEventListener("click", printWithCompanyDetails);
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
        createdAt: getIraqNow().toISOString()
      };
      if (saveCollection("xurma_customers", [...moduleState.customers, customer])) {
        closeModal(byId("modal-add-customer"));
        renderCustomers();
        window.logXurmaActivity("کڕیاری نوێ زیاد کرا", `${customer.name} · ${customer.phone}`, "customer");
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
      remove.addEventListener("click", () => deleteCustomer(customer));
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
      const start = addDaysISO(todayISO(), -29);
      const today = todayISO();
      return invoices.filter((invoice) => {
        const date = invoiceDate(invoice);
        return date >= start && date <= today;
      });
    }

    function renderCustomerReport(customer) {
      const panel = byId("customer-panel-reports");
      panel.replaceChildren();
      if (activeSession.role === "staff") return;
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
      appendStat(stats, "نرخی فرۆشراوەکان", `${formatDisplayMoney(sales)} ${currencySymbol()}`, "revenue");
      appendStat(stats, "قازانج", `${formatDisplayMoney(profit)} ${currencySymbol()}`, "profit");
      appendStat(stats, "قەرزی ئێستا", `${formatDisplayMoney(customerDebt(customer))} ${currencySymbol()}`, "debt", () => {
        byId("customer-debt-form").reset();
        byId("debt-amount").value = "";
        byId("debt-note").value = "";
        byId("debt-modal-title").textContent = `قەرزی ${customer.name}`;
        renderDirectDebtBalance(customer);
        openModal("modal-customer-debt");
      });
      panel.append(filterRow, stats);
      const heading = node("div", "section-heading-row");
      heading.append(node("h2", "", "پسوولەکان"));
      const print = node("button", "text-action", "چاپکردنی کەشف حساب");
      print.type = "button";
      print.addEventListener("click", printWithCompanyDetails);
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
        card.append(top, node("p", "", description), node("p", "", `کۆی گشتی: ${formatDisplayMoney(invoice.total)} ${currencySymbol()} · پارەدراو: ${formatDisplayMoney(invoice.paid)} ${currencySymbol()}`));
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
        makeInstallmentSummaryCard("بڕی پارەی وەرگیراو", `${formatDisplayMoney(received)} ${currencySymbol()}`, "received"),
        makeInstallmentSummaryCard("بڕی پارەی ماوە", `${formatDisplayMoney(remaining)} ${currencySymbol()}`, "remaining")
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

    function recordCustomerDebt(customer, action, amount, note) {
      if (!customer || !["add", "receive"].includes(action) || !Number.isInteger(amount) || amount <= 0) {
        showToast("بڕی پارە بە دروستی بنووسە.");
        return false;
      }
      const directDebt = directCustomerDebt(customer);
      if (action === "receive" && amount > directDebt) {
        showToast(`بڕی وەرگیراو نابێت لە قەرزی ڕاستەوخۆی ماوە (${formatDisplayMoney(directDebt)} ${currencySymbol()}) زیاتر بێت.`);
        return false;
      }
      const now = getIraqNow().toISOString();
      const historyEntry = {
        id: makeId("debt"),
        action,
        amount,
        note: String(note || "").trim(),
        date: now,
        createdBy: activeSession.name
      };
      const nextCustomer = {
        ...customer,
        debtHistory: [...(Array.isArray(customer.debtHistory) ? customer.debtHistory : []), historyEntry]
      };
      delete nextCustomer.debt;
      delete nextCustomer.balanceAdjustment;
      const nextCustomers = moduleState.customers.map((item) => item.id === customer.id ? nextCustomer : item);
      const ledgerEntry = {
        id: makeId("debt-ledger"),
        historyId: historyEntry.id,
        customerId: customer.id,
        action,
        amount,
        note: historyEntry.note,
        date: now,
        createdBy: activeSession.name
      };
      const nextDebtsLedger = [ledgerEntry, ...moduleState.debtsLedger];
      const values = {
        xurma_customers: JSON.stringify(nextCustomers),
        xurma_debts_ledger: JSON.stringify(nextDebtsLedger)
      };
      let nextBalance = moduleState.safeBalance;
      let nextTransactions = moduleState.safeTransactions;
      if (action === "receive") {
        nextBalance += amount;
        nextTransactions = [{
          id: makeId("safe-transaction"),
          type: "deposit",
          amount,
          note: `وەرگرتنی قەرز لە ${customer.name}`,
          date: todayISO(),
          timestamp: now,
          debtId: ledgerEntry.id,
          createdBy: activeSession.name
        }, ...moduleState.safeTransactions];
        values.xurma_safe_balance = String(nextBalance);
        values.xurma_safe_transactions = JSON.stringify(nextTransactions);
      }
      if (!persistValuesAtomically(values, "مامەڵەی قەرز و قاسە پاشەکەوت نەکرا.")) {
        return false;
      }
      moduleState.customers = nextCustomers;
      moduleState.debtsLedger = nextDebtsLedger;
      moduleState.safeBalance = nextBalance;
      moduleState.safeTransactions = nextTransactions;
      if (window.logXurmaActivity) {
        window.logXurmaActivity(action === "add" ? "قەرزی کڕیار زیاد کرا" : "قەرزی کڕیار وەرگیرا", `${customer.name} · ${formatDisplayMoney(amount)} ${currencySymbol()}`, "debt");
      }
      refreshAllAccountingViews();
      return true;
    }

    byId("customer-debt-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const customer = currentCustomer();
      const amount = numberFrom(byId("debt-amount").value);
      const action = byId("debt-action").value;
      if (recordCustomerDebt(customer, action, amount, byId("debt-note").value)) {
        closeModal(byId("modal-customer-debt"));
        showToast(action === "add" ? "قەرز زیاد کرا." : "وەرگرتنی پارە تۆمار کرا.");
      }
    });

    function renderDirectDebtBalance(customer) {
      const debt = directCustomerDebt(customer);
      byId("debt-direct-balance").textContent = `قەرزی ڕاستەوخۆی ماوە: ${formatDisplayMoney(debt)} ${currencySymbol()}`;
      byId("debt-amount").max = byId("debt-action").value === "receive" ? String(debt) : "";
    }

    byId("debt-action").addEventListener("change", () => {
      const customer = currentCustomer();
      if (customer) {
        renderDirectDebtBalance(customer);
      }
    });

    function populateQuickDebtCustomers() {
      const select = byId("quick-debt-customer");
      select.replaceChildren();
      moduleState.customers.forEach((customer) => {
        const option = node("option", "", customer.name);
        option.value = customer.id;
        select.append(option);
      });
    }

    function renderQuickDebtBalance() {
      const customer = moduleState.customers.find((item) => item.id === byId("quick-debt-customer").value);
      const balance = customer ? directCustomerDebt(customer) : 0;
      byId("quick-debt-balance").textContent = `قەرزی ڕاستەوخۆی ماوە: ${formatDisplayMoney(balance)} ${currencySymbol()}`;
      byId("quick-debt-amount").max = byId("quick-debt-action").value === "receive" ? String(balance) : "";
    }

    byId("quick-debt-open").addEventListener("click", () => {
      if (moduleState.customers.length === 0) {
        showToast("بۆ مامەڵەی قەرز، سەرەتا کڕیارێک زیاد بکە.");
        return;
      }
      byId("quick-debt-form").reset();
      populateQuickDebtCustomers();
      renderQuickDebtBalance();
      openModal("modal-quick-debt");
    });
    byId("quick-debt-customer").addEventListener("change", renderQuickDebtBalance);
    byId("quick-debt-action").addEventListener("change", renderQuickDebtBalance);
    byId("quick-debt-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const customer = moduleState.customers.find((item) => item.id === byId("quick-debt-customer").value);
      const action = byId("quick-debt-action").value;
      const amount = numberFrom(byId("quick-debt-amount").value);
      if (recordCustomerDebt(customer, action, amount, byId("quick-debt-note").value)) {
        closeModal(byId("modal-quick-debt"));
        showToast(action === "add" ? "قەرز زیاد کرا." : "وەرگرتنی پارە تۆمار کرا.");
      }
    });

    function debtLedgerRecords() {
      const records = moduleState.debtsLedger.slice();
      const knownHistory = new Set(records.map((record) => record.historyId).filter(Boolean));
      const knownInvoices = new Set(records.map((record) => record.invoiceId).filter(Boolean));
      moduleState.customers.forEach((customer) => {
        (Array.isArray(customer.debtHistory) ? customer.debtHistory : []).forEach((entry) => {
          if (knownHistory.has(entry.id)) {
            return;
          }
          records.push({
            id: entry.id || makeId("legacy-debt"),
            customerId: customer.id,
            action: entry.action,
            amount: Number(entry.amount) || 0,
            note: entry.note || "",
            date: entry.date || customer.createdAt || ""
          });
        });
      });
      moduleState.invoices.forEach((invoice) => {
        if (knownInvoices.has(invoice.id) || invoicePaymentMethod(invoice) === "cash") {
          return;
        }
        records.push({
          id: `invoice-${invoice.id}`,
          customerId: invoice.customerId,
          invoiceId: invoice.id,
          action: invoice.status === "returned" || invoice.returnedAt ? "return" : "invoice",
          amount: Number(invoice.total) || 0,
          note: `پسووڵە ${invoice.invoiceNumber || invoice.number || ""}`,
          date: invoice.returnedAt || invoice.timestamp || invoice.date
        });
      });
      return records.sort((left, right) => String(right.date || "").localeCompare(String(left.date || "")));
    }

    function renderDebts() {
      const list = byId("debts-list");
      const query = byId("debts-search").value.trim().toLocaleLowerCase();
      const debtors = moduleState.customers.filter((customer) =>
        directCustomerDebt(customer) > 0 && `${customer.name} ${customer.phone || ""}`.toLocaleLowerCase().includes(query)
      );
      if (moduleState.debtSort === "highest") {
        debtors.sort((left, right) => directCustomerDebt(right) - directCustomerDebt(left));
      } else if (moduleState.debtSort === "newest") {
        debtors.sort((left, right) => String(right.createdAt || "").localeCompare(String(left.createdAt || "")));
      }
      const received = moduleState.customers.reduce((sum, customer) =>
        sum + (Array.isArray(customer.debtHistory) ? customer.debtHistory : [])
          .filter((entry) => entry.action === "receive")
          .reduce((total, entry) => total + Math.max(0, Number(entry.amount) || 0), 0), 0);
      const outstanding = moduleState.customers.reduce((sum, customer) => sum + directCustomerDebt(customer), 0);
      const summary = byId("debts-summary");
      summary.replaceChildren(
        makeInstallmentSummaryCard("ژمارەی قەرزدارەکان", formatMoney(moduleState.customers.filter((customer) => directCustomerDebt(customer) > 0).length)),
        makeInstallmentSummaryCard("کۆی قەرزی وەرگیراو", `${formatDisplayMoney(received)} ${currencySymbol()}`, "received"),
        makeInstallmentSummaryCard("کۆی قەرزی ماوە", `${formatDisplayMoney(outstanding)} ${currencySymbol()}`, "remaining")
      );
      document.querySelectorAll("[data-debt-tab]").forEach((tab) => {
        const active = tab.dataset.debtTab === moduleState.debtTab;
        tab.classList.toggle("is-active", active);
        tab.setAttribute("aria-selected", String(active));
      });
      list.replaceChildren();
      if (moduleState.debtTab === "debtors") {
        if (debtors.length === 0) {
          list.append(emptyState("هیچ قەرزدارێک نەدۆزرایەوە"));
          return;
        }
        debtors.forEach((customer) => {
          const card = node("article", "debtor-card");
          const top = node("div", "debtor-card-top");
          top.append(node("strong", "", customer.name), node("span", "debtor-amount", `${formatDisplayMoney(directCustomerDebt(customer))} ${currencySymbol()}`));
          const phone = node("p", "debtor-phone", customer.phone || "ژمارەی مۆبایل تۆمار نەکراوە");
          const actions = node("div", "debtor-actions");
          const receive = node("button", "module-primary-button", "وەرگرتنی قەرز");
          receive.type = "button";
          receive.dataset.debtCustomer = customer.id;
          receive.dataset.debtAction = "receive";
          const add = node("button", "module-secondary-button", "زیادکردنی قەرز");
          add.type = "button";
          add.dataset.debtCustomer = customer.id;
          add.dataset.debtAction = "add";
          actions.append(receive, add);
          card.append(top, phone, actions);
          list.append(card);
        });
        return;
      }
      const records = debtLedgerRecords().filter((record) => {
        const customer = moduleState.customers.find((entry) => entry.id === record.customerId);
        return !query || `${customer ? customer.name : ""} ${record.note || ""}`.toLocaleLowerCase().includes(query);
      });
      if (records.length === 0) {
        list.append(emptyState("هیچ تۆمارێکی قەرز نییە"));
        return;
      }
      records.forEach((record) => {
        const card = node("article", `debt-ledger-card ${record.action === "receive" || record.action === "return" ? "is-credit" : "is-debit"}`);
        const customer = moduleState.customers.find((entry) => entry.id === record.customerId);
        const actionLabels = { add: "قەرز زیاد کرا", invoice: "فرۆشتنی قەرز", receive: "قەرز وەرگیرا", return: "گەڕاندنەوەی فرۆشتن" };
        const amountPrefix = record.action === "receive" || record.action === "return" ? "−" : "+";
        card.append(
          node("strong", "", actionLabels[record.action] || "مامەڵەی قەرز"),
          node("span", "", customer ? customer.name : "کڕیاری سڕاوە"),
          node("span", "", record.note || formatIraqDateOrDateTime(record.timestamp || record.date)),
          ...(record.createdBy ? [node("small", "", `کارمەند: ${record.createdBy}`)] : []),
          node("time", "", formatIraqDateOrDateTime(record.timestamp || record.date)),
          node("b", "", `${amountPrefix} ${formatDisplayMoney(record.amount)} ${currencySymbol()}`)
        );
        if (["add", "receive"].includes(record.action) && record.historyId) {
          const remove = node("button", "module-danger-button", "سڕینەوەی مامەڵە");
          remove.type = "button";
          remove.dataset.debtDelete = record.id;
          card.append(remove);
        }
        list.append(card);
      });
    }

    byId("debts-search").addEventListener("input", renderDebts);
    document.querySelectorAll("[data-debt-tab]").forEach((tab) => {
      tab.addEventListener("click", () => {
        moduleState.debtTab = tab.dataset.debtTab;
        renderDebts();
      });
    });
    byId("debts-filter-open").addEventListener("click", () => {
      byId("debt-sort").value = moduleState.debtSort;
      openModal("sheet-debt-filter");
    });
    byId("debt-filter-apply").addEventListener("click", () => {
      moduleState.debtSort = byId("debt-sort").value;
      closeModal(byId("sheet-debt-filter"));
      renderDebts();
    });
    byId("debts-print").addEventListener("click", printWithCompanyDetails);
    byId("debts-list").addEventListener("click", async (event) => {
      const deleteButton = event.target.closest("[data-debt-delete]");
      if (deleteButton) {
        const record = moduleState.debtsLedger.find((entry) => entry.id === deleteButton.dataset.debtDelete);
        const customer = record && moduleState.customers.find((entry) => entry.id === record.customerId);
        if (!record || !customer || !(await requireDeletePassword()) ||
            !window.confirm(`دڵنیایت لە سڕینەوەی مامەڵەی قەرزی ${customer.name}؟`)) return;
        const history = Array.isArray(customer.debtHistory) ? customer.debtHistory : [];
        if (!history.some((entry) => entry.id === record.historyId)) {
          showToast("تۆماری سەرچاوەی ئەم مامەڵەیە نەدۆزرایەوە؛ سڕینەوە جێبەجێ نەکرا.");
          return;
        }
        if (record.action === "receive" && Number(record.amount) > moduleState.safeBalance) {
          showToast("باڵانسی قاسە بۆ گەڕاندنەوەی پارەی ئەم مامەڵەیە بەس نییە.");
          return;
        }
        const nextCustomers = moduleState.customers.map((entry) => entry.id === customer.id
          ? { ...entry, debtHistory: history.filter((historyEntry) => historyEntry.id !== record.historyId) }
          : entry);
        const nextLedger = moduleState.debtsLedger.filter((entry) => entry.id !== record.id);
        const values = {
          xurma_customers: JSON.stringify(nextCustomers),
          xurma_debts_ledger: JSON.stringify(nextLedger)
        };
        let nextBalance = moduleState.safeBalance;
        let nextTransactions = moduleState.safeTransactions;
        if (record.action === "receive") {
          nextBalance -= Number(record.amount);
          nextTransactions = [{
            id: makeId("safe-transaction"),
            type: "withdraw",
            amount: Number(record.amount),
            note: `گەڕاندنەوەی پارەی قەرزی سڕاوە - ${customer.name}`,
            date: todayISO(),
            timestamp: getIraqNow().toISOString(),
            debtId: record.id,
            createdBy: activeSession.name
          }, ...moduleState.safeTransactions];
          values.xurma_safe_balance = String(nextBalance);
          values.xurma_safe_transactions = JSON.stringify(nextTransactions);
        }
        if (!persistValuesAtomically(values, "سڕینەوەی مامەڵەی قەرز و حسابی قاسە پاشەکەوت نەکرا.")) return;
        moduleState.customers = nextCustomers;
        moduleState.debtsLedger = nextLedger;
        moduleState.safeBalance = nextBalance;
        moduleState.safeTransactions = nextTransactions;
        renderDebts();
        refreshAllAccountingViews();
        window.logXurmaActivity("مامەڵەی قەرز سڕدرایەوە", `${customer.name} · ${formatCurrency(record.amount)}`, "debt");
        showToast("مامەڵەی قەرز سڕدرایەوە.");
        return;
      }
      const button = event.target.closest("[data-debt-customer]");
      if (!button) {
        return;
      }
      const customer = moduleState.customers.find((entry) => entry.id === button.dataset.debtCustomer);
      if (!customer) {
        showToast("کڕیارەکە نەدۆزرایەوە.");
        return;
      }
      moduleState.selectedCustomerId = customer.id;
      byId("customer-debt-form").reset();
      byId("debt-action").value = button.dataset.debtAction;
      byId("debt-amount").value = "";
      byId("debt-note").value = "";
      byId("debt-modal-title").textContent = `قەرزی ${customer.name}`;
      renderDirectDebtBalance(customer);
      openModal("modal-customer-debt");
    });

    function installmentStatus(installment) {
      return installmentRemaining(installment) <= 0 ? "completed" : "active";
    }

    function addMonthsISO(value, count) {
      const [year, month, day] = (value || todayISO()).split("-").map(Number);
      const source = new Date(Date.UTC(year, month - 1 + count, 1));
      const lastDay = new Date(Date.UTC(source.getUTCFullYear(), source.getUTCMonth() + 1, 0)).getUTCDate();
      source.setUTCDate(Math.min(day, lastDay));
      return `${source.getUTCFullYear()}-${String(source.getUTCMonth() + 1).padStart(2, "0")}-${String(source.getUTCDate()).padStart(2, "0")}`;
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

    function installmentPaymentHistory(installment) {
      const totalAmount = Math.max(0, Number(installment.totalAmount) || 0);
      const totalPaid = Math.max(0, Number(installment.paidAmount) || 0);
      const sourcePayments = Array.isArray(installment.payments) ? installment.payments : [];
      const recordedTotal = sourcePayments.reduce((sum, payment) => sum + Math.max(0, Number(payment.amount) || 0), 0);
      const payments = sourcePayments.map((payment, index) => ({
        ...payment,
        amount: Math.max(0, Number(payment.amount) || 0),
        _order: index
      }));
      const unrecordedAmount = Math.max(0, totalPaid - recordedTotal);
      if (unrecordedAmount > 0) {
        payments.push({
          id: `baseline-${installment.id}`,
          amount: unrecordedAmount,
          date: installment.createdAt || todayISO(),
          note: "پێشەکی / پارەدانی پێشوو",
          _order: -1
        });
      }
      payments.sort((left, right) =>
        String(left.date || left.timestamp || "").localeCompare(String(right.date || right.timestamp || "")) ||
        left._order - right._order
      );
      let paidSoFar = 0;
      return payments.map((payment, index) => {
        paidSoFar = Math.min(totalAmount, paidSoFar + payment.amount);
        const paidAfter = Number.isFinite(Number(payment.paidAfter))
          ? Number(payment.paidAfter)
          : paidSoFar;
        const remainingAfter = Number.isFinite(Number(payment.remainingAfter))
          ? Number(payment.remainingAfter)
          : Math.max(0, totalAmount - paidAfter);
        const receiptDigits = String(payment.id || index + 1).replace(/\D/g, "").slice(-6);
        return {
          ...payment,
          receiptNumber: payment.receiptNumber || `INS-${receiptDigits.padStart(6, "0")}`,
          totalAmount: Number(payment.totalAmount) || totalAmount,
          paidAfter,
          remainingAfter
        };
      });
    }

    function installmentReceiptMarkup(installment, payment) {
      const settings = moduleState.storeSettings;
      const customer = moduleState.customers.find((entry) => entry.id === installment.customerId);
      const totalAmount = Number(payment.totalAmount) || Number(installment.totalAmount) || 0;
      const paidAfter = Number(payment.paidAfter) || 0;
      const remainingAfter = Math.max(0, Number(payment.remainingAfter) || 0);
      const logo = settings.logoDataUrl
        ? `<img src="${escapeHtml(settings.logoDataUrl)}" alt="">`
        : "";
      const remainingText = remainingAfter > 0
        ? `${formatDisplayMoney(remainingAfter)} ${currencySymbol()}`
        : `${translate("completed")} (${formatDisplayMoney(0)} ${currencySymbol()})`;
      return `<article class="receipt-document installment-payment-receipt" dir="${document.documentElement.dir}">
        <header>${logo}<h1>${escapeHtml(settings.companyName || "XURMA SALE")}</h1><p>${escapeHtml(settings.address || "")}</p><p>${escapeHtml([settings.phone1, settings.phone2].filter(Boolean).join(" · "))}</p></header>
        <h2>${translate("installmentReceipt")}</h2>
        <p>${translate("receiptNumber")}: #${escapeHtml(payment.receiptNumber || "")}</p>
        <p>${translate("paymentDate")}: ${escapeHtml(formatIraqDateOrDateTime(payment.timestamp || payment.date))}</p>
        <p>${translate("employee")}: ${escapeHtml(payment.createdBy || installment.createdBy || translate("owner"))}</p>
        <div class="installment-receipt-facts">
          <p><span>${translate("customerName")}</span><strong>${escapeHtml(customer ? customer.name : customerName(installment.customerId))}</strong></p>
          <p><span>${translate("itemContract")}</span><strong>${escapeHtml(installment.itemTitle || "")}</strong></p>
          <p><span>${translate("installmentTotal")}</span><strong>${formatDisplayMoney(totalAmount)} ${currencySymbol()}</strong></p>
          <p class="is-paid-now"><span>${translate("receivedOnReceipt")}</span><strong>${formatDisplayMoney(payment.amount)} ${currencySymbol()}</strong></p>
          <p><span>${translate("paidSoFar")}</span><strong>${formatDisplayMoney(paidAfter)} ${currencySymbol()}</strong></p>
          <p class="is-balance"><span>${translate("remainingInstallment")}</span><strong>${remainingText}</strong></p>
          <p><span>${translate("nextInstallment")}</span><strong>${remainingAfter > 0 ? escapeHtml(formatDate(payment.nextDueDate || installment.nextDueDate)) : translate("completed")}</strong></p>
          ${payment.note ? `<p><span>${translate("note")}</span><strong>${escapeHtml(payment.note)}</strong></p>` : ""}
        </div>
        <footer>${escapeHtml(settings.companyBio || "")}</footer>
      </article>`;
    }

    function installmentContractMarkup(installment) {
      const settings = moduleState.storeSettings;
      const customer = moduleState.customers.find((entry) => entry.id === installment.customerId);
      const payments = installmentPaymentHistory(installment).slice().reverse();
      const paymentRows = payments.map((payment) =>
        `<tr><td>#${escapeHtml(payment.receiptNumber)}</td><td>${escapeHtml(formatIraqDateOrDateTime(payment.timestamp || payment.date))}</td><td>${escapeHtml(payment.createdBy || installment.createdBy || "خاوەن کار")}</td><td>${formatDisplayMoney(payment.amount)} ${currencySymbol()}</td><td>${formatDisplayMoney(payment.remainingAfter)} ${currencySymbol()}</td><td>${escapeHtml(payment.note || "")}</td></tr>`
      ).join("");
      const logo = settings.logoDataUrl
        ? `<img src="${escapeHtml(settings.logoDataUrl)}" alt="">`
        : "";
      return `<article class="receipt-document installment-contract-document" dir="${document.documentElement.dir}">
        <header>${logo}<h1>${escapeHtml(settings.companyName || "XURMA SALE")}</h1><p>${escapeHtml(settings.address || "")}</p><p>${escapeHtml([settings.phone1, settings.phone2].filter(Boolean).join(" · "))}</p></header>
        <h2>${translate("installmentStatement")}</h2>
        <p>${translate("customerName")}: ${escapeHtml(customer ? customer.name : customerName(installment.customerId))}</p>
        <p>${translate("customerPhone")}: ${escapeHtml(customer ? customer.phone || "" : "")}</p>
        <p>${translate("itemContract")}: ${escapeHtml(installment.itemTitle || "")}</p>
        <p>${translate("status")}: ${translate(installmentStatus(installment) === "completed" ? "completed" : "active")}</p>
        <p>${translate("nextInstallment")}: ${escapeHtml(formatDate(installment.nextDueDate))}</p>
        <p>${translate("totalInstallment")}: ${formatDisplayMoney(installment.totalAmount)} ${currencySymbol()}</p>
        <p>${translate("receivedTotal")}: ${formatDisplayMoney(installment.paidAmount)} ${currencySymbol()}</p>
        <p>${translate("installmentBalance")}: ${formatDisplayMoney(installmentRemaining(installment))} ${currencySymbol()}</p>
        <h2>${translate("paymentReceipts")}</h2>
        <table><thead><tr><th>${translate("receiptNumber")}</th><th>${translate("date")}</th><th>${translate("employee")}</th><th>${translate("receivedTotal")}</th><th>${translate("remainingAfterPayment")}</th><th>${translate("note")}</th></tr></thead>
        <tbody>${paymentRows || `<tr><td colspan="6">${translate("noPaymentRecorded")}</td></tr>`}</tbody></table>
        <footer>${escapeHtml(settings.companyBio || "")}</footer>
      </article>`;
    }

    function showInstallmentPaymentReceipt(installment, payment) {
      moduleState.installmentReceipt = { installmentId: installment.id, payment };
      byId("installment-receipt-content").innerHTML = installmentReceiptMarkup(installment, payment);
      openModal("sheet-installment-receipt");
    }

    function renderInstallmentDetails(installment) {
      const customer = moduleState.customers.find((entry) => entry.id === installment.customerId);
      byId("installment-details-title").textContent = installment.itemTitle || "قیست";
      byId("installment-details-customer").textContent = `${customer ? customer.name : customerName(installment.customerId)}${customer && customer.phone ? ` · ${customer.phone}` : ""}`;
      const status = installmentStatus(installment);
      const statusElement = byId("installment-details-status");
      statusElement.textContent = status === "completed" ? "تەواو" : "چالاک";
      statusElement.className = `installment-status${status === "completed" ? " is-complete" : ""}`;
      byId("installment-details-next-due").textContent = `بەرواری قیستی داهاتوو: ${formatDate(installment.nextDueDate)}`;
      byId("installment-details-total").textContent = `${formatDisplayMoney(installment.totalAmount)} ${currencySymbol()}`;
      byId("installment-details-paid").textContent = `${formatDisplayMoney(installment.paidAmount)} ${currencySymbol()}`;
      byId("installment-details-remaining").textContent = `${formatDisplayMoney(installmentRemaining(installment))} ${currencySymbol()}`;
      const collect = byId("installment-details-collect");
      collect.disabled = status === "completed";
      collect.onclick = () => openInstallmentCollection(installment.id);
      byId("installment-details-print").onclick = () => printInstallmentContract(installment.id);
      const list = byId("installment-payment-list");
      list.replaceChildren();
      const payments = installmentPaymentHistory(installment).slice().reverse();
      if (!payments.length) {
        list.append(emptyState("هیچ وەسڵێکی پارەدان نییە"));
        return;
      }
      payments.forEach((payment) => {
        const card = node("article", "installment-payment-card");
        const copy = node("div", "installment-payment-copy");
        copy.append(
          node("strong", "", `#${payment.receiptNumber}`),
          node("span", "", formatIraqDateOrDateTime(payment.timestamp || payment.date)),
          node("span", "installment-payment-amount", `+ ${formatDisplayMoney(payment.amount)} ${currencySymbol()}`),
          node("span", "installment-payment-balance", `ماوە: ${formatDisplayMoney(payment.remainingAfter)} ${currencySymbol()}`)
        );
        if (payment.note) {
          copy.append(node("small", "", payment.note));
        }
        const view = node("button", "installment-payment-view", "");
        view.type = "button";
        view.setAttribute("aria-label", `بینینی وەسڵی ${payment.receiptNumber}`);
        view.innerHTML = '<i class="ph-duotone ph-receipt" aria-hidden="true"></i><span>بینینی وەسڵ</span>';
        view.addEventListener("click", () => showInstallmentPaymentReceipt(installment, payment));
        card.append(copy, view);
        list.append(card);
      });
    }

    function openInstallmentDetails(installmentId) {
      const installment = moduleState.installments.find((item) => item.id === installmentId);
      if (!installment) {
        showToast("گرێبەستی قیست نەدۆزرایەوە.");
        return;
      }
      moduleState.selectedInstallmentId = installment.id;
      renderInstallmentDetails(installment);
      openModal("sheet-installment-details");
    }

    byId("installment-details-delete").addEventListener("click", async () => {
      const installment = moduleState.installments.find((item) => item.id === moduleState.selectedInstallmentId);
      if (!installment || !(await requireDeletePassword()) ||
          !window.confirm(`دڵنیایت لە سڕینەوەی قیستی «${installment.itemTitle}»؟`)) return;
      const paidAmount = Math.max(0, Number(installment.paidAmount) || 0);
      if (paidAmount > moduleState.safeBalance) {
        showToast("باڵانسی قاسە بۆ گەڕاندنەوەی پارەی ئەم قیستە بەس نییە.");
        return;
      }
      const nextInstallments = moduleState.installments.filter((entry) => entry.id !== installment.id);
      const nextBalance = moduleState.safeBalance - paidAmount;
      const nextTransactions = paidAmount > 0 ? [{
        id: makeId("safe-transaction"),
        type: "withdraw",
        amount: paidAmount,
        reason: `گەڕاندنەوەی پارەی قیستی سڕاوە: ${installment.itemTitle}`,
        note: `گەڕاندنەوەی پارەی قیستی سڕاوە: ${installment.itemTitle}`,
        date: todayISO(),
        timestamp: getIraqNow().toISOString(),
        installmentId: installment.id,
        createdBy: activeSession.name
      }, ...moduleState.safeTransactions] : moduleState.safeTransactions;
      const values = { xurma_installments: JSON.stringify(nextInstallments) };
      if (paidAmount > 0) {
        values.xurma_safe_balance = String(nextBalance);
        values.xurma_safe_transactions = JSON.stringify(nextTransactions);
      }
      if (!persistValuesAtomically(values, "سڕینەوەی قیست و ڕێکخستنی قاسە سەرکەوتوو نەبوو.")) return;
      moduleState.installments = nextInstallments;
      moduleState.safeBalance = nextBalance;
      moduleState.safeTransactions = nextTransactions;
      moduleState.selectedInstallmentId = null;
      closeModal(byId("sheet-installment-details"));
      renderInstallments();
      refreshAllAccountingViews();
      window.logXurmaActivity("قیست سڕدرایەوە", `${installment.itemTitle} · ${formatCurrency(paidAmount)}`, "installment");
      showToast("قیستەکە سڕایەوە و پارەی وەرگیراو گەڕێندرایەوە.");
    });

    function updateInstallmentCollectionPreview() {
      const installment = moduleState.installments.find((item) => item.id === moduleState.selectedInstallmentId);
      const amount = numberFrom(byId("collect-installment-amount").value);
      const remaining = installment ? installmentRemaining(installment) : 0;
      const remainingAfter = Math.max(0, remaining - (Number.isFinite(amount) ? amount : 0));
      byId("collect-installment-preview").textContent =
        `بڕی ماوە دوای ئەم پارەدانە: ${formatDisplayMoney(remainingAfter)} ${currencySymbol()}`;
    }

    function openInstallmentCollection(installmentId) {
      const installment = moduleState.installments.find((item) => item.id === installmentId);
      if (!installment || installmentStatus(installment) === "completed") {
        return;
      }
      moduleState.selectedInstallmentId = installment.id;
      const customer = moduleState.customers.find((entry) => entry.id === installment.customerId);
      byId("collect-installment-customer").textContent = customer ? customer.name : customerName(installment.customerId);
      byId("collect-installment-item").textContent = `ناوی کاڵا: ${installment.itemTitle}`;
      byId("collect-installment-remaining").textContent = `${formatDisplayMoney(installmentRemaining(installment))} ${currencySymbol()}`;
      byId("collect-installment-amount").value = String(Math.min(Number(installment.monthlyAmount) || installmentRemaining(installment), installmentRemaining(installment)));
      byId("collect-installment-date").value = todayISO();
      byId("collect-installment-note").value = "";
      updateInstallmentCollectionPreview();
      openModal("sheet-collect-installment");
    }

    function printInstallmentContract(installmentId) {
      const installment = moduleState.installments.find((item) => item.id === installmentId);
      if (!installment) {
        showToast("گرێبەستی قیست نەدۆزرایەوە.");
        return;
      }
      const targetId = "installment-contract-print-area";
      const target = byId(targetId);
      target.innerHTML = installmentContractMarkup(installment);
      const cleanup = () => {
        target.replaceChildren();
        if (document.body.dataset.printTarget === targetId) {
          delete document.body.dataset.printTarget;
        }
      };
      document.body.dataset.printTarget = targetId;
      window.addEventListener("afterprint", cleanup, { once: true });
      try {
        window.print();
      } catch (error) {
        window.removeEventListener("afterprint", cleanup);
        cleanup();
        console.error("XURMA SALE installment contract print error:", error);
        showToast("کەشفی قیست نەتوانرا چاپ بکرێت.");
      }
    }

    function printInstallmentReceipt() {
      const selected = moduleState.installmentReceipt;
      const installment = selected && moduleState.installments.find((item) => item.id === selected.installmentId);
      if (!installment || !selected.payment) {
        showToast("وەسڵی قیست بەردەست نییە.");
        return;
      }
      const targetId = "installment-receipt-print-area";
      const target = byId(targetId);
      target.innerHTML = installmentReceiptMarkup(installment, selected.payment);
      const cleanup = () => {
        target.replaceChildren();
        if (document.body.dataset.printTarget === targetId) {
          delete document.body.dataset.printTarget;
        }
      };
      document.body.dataset.printTarget = targetId;
      window.addEventListener("afterprint", cleanup, { once: true });
      try {
        window.print();
      } catch (error) {
        window.removeEventListener("afterprint", cleanup);
        cleanup();
        console.error("XURMA SALE installment receipt print error:", error);
        showToast("وەسڵی قیست نەتوانرا چاپ بکرێت.");
      }
    }

    function makeInstallmentCard(installment, showCustomer = true) {
      const card = node("article", "installment-card");
      card.tabIndex = 0;
      card.setAttribute("aria-label", `بینینی وردەکاری قیستی ${installment.itemTitle}`);
      card.addEventListener("click", (event) => {
        if (!event.target.closest("[data-pay-installment]")) {
          openInstallmentDetails(installment.id);
        }
      });
      card.addEventListener("keydown", (event) => {
        if ((event.key === "Enter" || event.key === " ") && !event.target.closest("button")) {
          event.preventDefault();
          openInstallmentDetails(installment.id);
        }
      });
      const top = node("div", "installment-card-top");
      const viewIndicator = node("span", "installment-card-view");
      viewIndicator.setAttribute("aria-hidden", "true");
      viewIndicator.innerHTML = '<i class="ph-bold ph-caret-left" aria-hidden="true"></i>';
      top.append(
        node("strong", "", installment.itemTitle),
        node("span", `installment-status${installmentStatus(installment) === "completed" ? " is-complete" : ""}`, installmentStatus(installment) === "completed" ? "تەواو" : "چالاک"),
        viewIndicator
      );
      const customer = node("p", "", `کڕیار: ${customerName(installment.customerId)}`);
      customer.hidden = !showCustomer;
      const monthly = node("p", "", `قیستی مانگانە: ${formatDisplayMoney(installment.monthlyAmount)} ${currencySymbol()}`);
      const progressWrap = node("div", "installment-progress");
      const progress = node("span");
      const percent = installment.totalAmount > 0 ? Math.min(100, Math.round((installment.paidAmount / installment.totalAmount) * 100)) : 0;
      progress.style.width = `${percent}%`;
      progressWrap.append(progress);
      const progressText = node("p", "", `پارەدراو ${formatDisplayMoney(installment.paidAmount)} لە ${formatDisplayMoney(installment.totalAmount)} ${currencySymbol()}`);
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
        makeInstallmentSummaryCard("بڕی پارەی وەرگیراو", `${formatDisplayMoney(received)} ${currencySymbol()}`, "received"),
        makeInstallmentSummaryCard("بڕی پارەی ماوە", `${formatDisplayMoney(remaining)} ${currencySymbol()}`, "remaining")
      );
      const dueTotal = activeContracts.reduce((sum, item) => sum + dueAmount(item), 0);
      const dueCard = byId("due-total-card");
      dueCard.replaceChildren(node("span", "", "کۆی ئەو قیستانەی کاتی وەرگرتنیان هاتووە"), node("strong", "", `${formatDisplayMoney(dueTotal)} ${currencySymbol()}`));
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
    byId("installment-print").addEventListener("click", printWithCompanyDetails);
    byId("add-installment-open").addEventListener("click", () => {
      if (!hasPlan("monthly") && moduleState.installments.length >= 3) {
        requirePlan("monthly", "زیاتر لە ٣ قیست");
        return;
      }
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
      if (!hasPlan("monthly") && moduleState.installments.length >= 3) {
        requirePlan("monthly", "زیاتر لە ٣ قیست");
        return;
      }
      const customerId = byId("installment-customer").value;
      const totalAmount = numberFrom(byId("installment-total").value);
      const downPayment = numberFrom(byId("installment-down-payment").value || "0");
      const monthlyAmount = numberFrom(byId("installment-monthly").value);
      const itemTitle = byId("installment-item").value.trim();
      const nextDueDate = byId("installment-due-date").value;
      if (!moduleState.customers.some((item) => item.id === customerId) || !itemTitle || !Number.isInteger(totalAmount) || totalAmount <= 0 || !Number.isInteger(downPayment) || downPayment < 0 || downPayment > totalAmount || !Number.isFinite(monthlyAmount) || monthlyAmount <= 0 || !nextDueDate) {
        showToast("زانیارییەکانی قیست بە دروستی پڕبکەرەوە.");
        return;
      }
      const now = getIraqNow().toISOString();
      const installment = {
        id: makeId("installment"),
        customerId,
        itemTitle,
        totalAmount,
        paidAmount: downPayment,
        monthlyAmount: Math.min(monthlyAmount, totalAmount),
        nextDueDate,
        createdAt: now,
        createdBy: activeSession.name,
        payments: downPayment > 0 ? [{ id: makeId("payment"), amount: downPayment, date: now, type: "down-payment", createdBy: activeSession.name }] : []
      };
      const nextInstallments = [installment, ...moduleState.installments];
      let nextBalance = moduleState.safeBalance;
      let nextTransactions = moduleState.safeTransactions;
      const values = { xurma_installments: JSON.stringify(nextInstallments) };
      if (downPayment > 0) {
        nextBalance += downPayment;
        nextTransactions = [{
          id: makeId("safe-transaction"),
          type: "deposit",
          amount: downPayment,
          note: `پێشەکی قیست - ${itemTitle} (${customerName(customerId)})`,
          date: todayISO(),
          timestamp: now,
          installmentId: installment.id
        }, ...moduleState.safeTransactions];
        values.xurma_safe_balance = String(nextBalance);
        values.xurma_safe_transactions = JSON.stringify(nextTransactions);
      }
      if (persistValuesAtomically(values, "قیست و پێشەکییەکە پاشەکەوت نەکران.")) {
        moduleState.installments = nextInstallments;
        moduleState.safeBalance = nextBalance;
        moduleState.safeTransactions = nextTransactions;
        closeModal(byId("modal-add-installment"));
        if (window.logXurmaActivity) {
          window.logXurmaActivity("قیستی نوێ تۆمار کرا", `${itemTitle} · ${formatDisplayMoney(totalAmount)} ${currencySymbol()}`, "installment");
          if (downPayment > 0) {
            window.logXurmaActivity("پێشەکی قیست وەرگیرا", `${customerName(customerId)} · ${formatDisplayMoney(downPayment)} ${currencySymbol()}`, "installment");
          }
        }
        refreshAllAccountingViews();
        showToast("قیستەکە تۆمار کرا.");
      }
    });

    byId("collect-installment-amount").addEventListener("input", updateInstallmentCollectionPreview);
    byId("collect-installment-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const installment = moduleState.installments.find((item) => item.id === moduleState.selectedInstallmentId);
      if (!installment || installmentStatus(installment) === "completed") {
        showToast("گرێبەستی قیستی چالاک نەدۆزرایەوە.");
        return;
      }
      const amount = numberFrom(byId("collect-installment-amount").value);
      const date = byId("collect-installment-date").value;
      const remaining = installmentRemaining(installment);
      if (!Number.isFinite(amount) || amount <= 0 || amount > remaining || !validISODate(date)) {
        showToast("بڕی پارە و بەرواری وەرگرتن بە دروستی پشکنە.");
        return;
      }
      const totalAmount = Number(installment.totalAmount);
      const newPaidAmount = Number(installment.paidAmount || 0) + amount;
      const remainingAfter = Math.max(0, totalAmount - newPaidAmount);
      const nextDueDate = addMonthsISO(installment.nextDueDate, 1);
      const now = getIraqNow().toISOString();
      const payment = {
        id: makeId("inst-pay"),
        receiptNumber: `INS-${String(Date.now()).slice(-6)}`,
        amount,
        date,
        note: byId("collect-installment-note").value.trim(),
        createdBy: activeSession.name,
        totalAmount,
        paidAfter: newPaidAmount,
        remainingAfter,
        nextDueDate,
        timestamp: now
      };
      const updated = {
        ...installment,
        paidAmount: newPaidAmount,
        nextDueDate,
        payments: [...(Array.isArray(installment.payments) ? installment.payments : []), payment]
      };
      const nextInstallments = moduleState.installments.map((item) => item.id === installment.id ? updated : item);
      const nextBalance = moduleState.safeBalance + amount;
      const nextTransactions = [{
        id: makeId("safe-transaction"),
        type: "deposit",
        amount,
        note: `وەرگرتنی قیست - ${installment.itemTitle} (${customerName(installment.customerId)})`,
        date,
        timestamp: now,
        installmentId: installment.id,
        createdBy: activeSession.name
      }, ...moduleState.safeTransactions];
      if (!persistValuesAtomically({
        xurma_installments: JSON.stringify(nextInstallments),
        xurma_safe_balance: String(nextBalance),
        xurma_safe_transactions: JSON.stringify(nextTransactions)
      }, "وەرگرتنی قیست و مامەڵەی قاسە پاشەکەوت نەکران.")) {
        return;
      }
      moduleState.installments = nextInstallments;
      moduleState.safeBalance = nextBalance;
      moduleState.safeTransactions = nextTransactions;
      if (window.logXurmaActivity) {
        window.logXurmaActivity("وەرگرتنی قیست", `${installment.itemTitle} · ${customerName(installment.customerId)} · ${formatDisplayMoney(amount)} ${currencySymbol()}`, "installment");
      }
      refreshAllAccountingViews();
      const detailsSheet = byId("sheet-installment-details");
      if (!detailsSheet.hidden) {
        renderInstallmentDetails(updated);
      }
      closeModal(byId("sheet-collect-installment"));
      showInstallmentPaymentReceipt(updated, payment);
      showToast(`${formatDisplayMoney(amount)} ${currencySymbol()} وەک قیست وەرگیرا.`);
    });

    document.addEventListener("click", (event) => {
      const collectButton = event.target.closest("[data-pay-installment]");
      if (collectButton) {
        openInstallmentCollection(collectButton.dataset.payInstallment);
      }
    });

    byId("installment-receipt-whatsapp").addEventListener("click", () => {
      const selected = moduleState.installmentReceipt;
      const installment = selected && moduleState.installments.find((item) => item.id === selected.installmentId);
      if (!installment || !selected.payment) {
        showToast("وەسڵی قیست بەردەست نییە.");
        return;
      }
      const customer = moduleState.customers.find((entry) => entry.id === installment.customerId);
      const payment = selected.payment;
      const text = [
        moduleState.storeSettings.companyName || "XURMA SALE",
        "وەسڵی وەرگرتنی قیست",
        `ژمارە: #${payment.receiptNumber}`,
        `کڕیار: ${customer ? customer.name : customerName(installment.customerId)}`,
        `کاڵا: ${installment.itemTitle}`,
        `پارەی وەرگیراو: ${formatDisplayMoney(payment.amount)} ${currencySymbol()}`,
        `کۆی پارەدراو: ${formatDisplayMoney(payment.paidAfter)} ${currencySymbol()}`,
        `بڕی قیستی ماوە: ${formatDisplayMoney(payment.remainingAfter)} ${currencySymbol()}`
      ].join("\n");
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
    });
    byId("installment-receipt-print-btn").addEventListener("click", printInstallmentReceipt);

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
          top.append(node("strong", "", supplier.name), node("span", "supplier-balance", `${formatDisplayMoney(outstanding)} ${currencySymbol()}`));
          card.append(top);
          card.append(node("p", "", `${supplier.phone}${supplier.address ? ` · ${supplier.address}` : ""}`));
          card.append(node("p", "supplier-debt-line", `بڕی قەرز / حسابی ماوە: ${formatDisplayMoney(outstanding)} ${currencySymbol()}`));
          if (supplier.notes) {
            card.append(node("p", "purchase-note", supplier.notes));
          }
          if (outstanding > 0) {
            const pay = node("button", "module-primary-button supplier-payment-open", "پارەدان بە دابینکەر");
            pay.type = "button";
            pay.dataset.paySupplier = supplier.id;
            card.append(pay);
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
        const purchaseDate = getIraqCalendarDate(purchase.date || purchase.createdAt);
        if (moduleState.purchaseDateFilter === "today") {
          return purchaseDate === today;
        }
        if (moduleState.purchaseDateFilter === "month") {
          return purchaseDate.slice(0, 7) === today.slice(0, 7);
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
          node("span", "", `کۆی گشتی: ${formatDisplayMoney(purchase.total)} ${currencySymbol()}`),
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
    byId("purchase-list").addEventListener("click", (event) => {
      const button = event.target.closest("[data-pay-supplier]");
      if (!button) {
        return;
      }
      const supplier = moduleState.suppliers.find((item) => item.id === button.dataset.paySupplier);
      if (!supplier) {
        showToast("دابینکەرەکە نەدۆزرایەوە.");
        return;
      }
      const outstanding = moduleState.purchases
        .filter((purchase) => purchase.supplierId === supplier.id)
        .reduce((sum, purchase) => sum + Math.max(0, Number(purchase.total || 0) - Number(purchase.paidAmount || 0)), 0);
      if (outstanding <= 0) {
        showToast("هیچ قەرزێکی ماوە بۆ ئەم دابینکەرە نییە.");
        return;
      }
      moduleState.selectedSupplierId = supplier.id;
      byId("supplier-payment-title").textContent = `پارەدان بە ${supplier.name}`;
      byId("supplier-payment-balance").textContent = `قەرزی ماوە: ${formatDisplayMoney(outstanding)} ${currencySymbol()}`;
      byId("supplier-payment-form").reset();
      byId("supplier-payment-amount").max = String(Math.floor(outstanding));
      byId("supplier-payment-amount").value = String(Math.floor(outstanding));
      openModal("sheet-pay-supplier");
    });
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
    byId("purchase-print").addEventListener("click", printWithCompanyDetails);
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
      const productSelect = byId("purchase-product-select");
      productSelect.replaceChildren(node("option", "", "کاڵایەکی هەڵنەبژێردراو"));
      productSelect.options[0].value = "";
      moduleState.products.forEach((product) => {
        const option = node("option", "", product.name);
        option.value = product.id;
        productSelect.append(option);
      });
      byId("purchase-form").reset();
      moduleState.purchasePaymentMethod = "cash";
      document.querySelectorAll("[data-purchase-payment]").forEach((button) => {
        const active = button.dataset.purchasePayment === "cash";
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", String(active));
      });
      byId("purchase-date").value = todayISO();
      openModal("sheet-add-purchase");
    });
    byId("purchase-product-select").addEventListener("change", (event) => {
      const product = moduleState.products.find((item) => item.id === event.currentTarget.value);
      if (!product) {
        return;
      }
      byId("purchase-item").value = product.name;
      byId("purchase-unit-cost").value = String(productCost(product));
    });
    document.querySelectorAll("[data-purchase-payment]").forEach((button) => {
      button.addEventListener("click", () => {
        moduleState.purchasePaymentMethod = button.dataset.purchasePayment;
        document.querySelectorAll("[data-purchase-payment]").forEach((entry) => {
          const active = entry === button;
          entry.classList.toggle("is-active", active);
          entry.setAttribute("aria-pressed", String(active));
        });
      });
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
        createdAt: getIraqNow().toISOString()
      };
      if (saveCollection("xurma_suppliers", [...moduleState.suppliers, supplier])) {
        closeModal(byId("sheet-add-supplier"));
        renderPurchases();
        showToast("دابینکەرەکە زیاد کرا.");
      }
    });
    byId("purchase-form").addEventListener("submit", (event) => {
      event.preventDefault();
      if (!hasPlan("monthly") && moduleState.purchases.length >= 10) {
        requirePlan("monthly", "زیاتر لە ١٠ کڕین");
        return;
      }
      const supplierId = byId("purchase-supplier").value;
      const itemName = byId("purchase-item").value.trim();
      const selectedProductId = byId("purchase-product-select").value;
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
      if (moduleState.purchasePaymentMethod === "cash" && total > moduleState.safeBalance) {
        showToast("باڵانسی قاسە بۆ پارەدانی ئەم کڕینە بەس نییە.");
        return;
      }
      const matchingProduct = selectedProductId
        ? moduleState.products.find((product) => product.id === selectedProductId)
        : moduleState.products.find((product) => product.name.toLocaleLowerCase() === itemName.toLocaleLowerCase());
      if (selectedProductId && !matchingProduct) {
        showToast("کاڵای هەڵبژێردراو نەدۆزرایەوە.");
        return;
      }
      const now = getIraqNow().toISOString();
      const purchase = {
        id: makeId("purchase"),
        exchangeRateSnapshot: exchangeSnapshot(moduleState.storeSettings, moduleState.currency),
        currencySnapshot: moduleState.currency,
        number: `PUR-${String(moduleState.purchases.length + 1).padStart(4, "0")}`,
        supplierId,
        itemName: matchingProduct ? matchingProduct.name : itemName,
        productId: matchingProduct ? matchingProduct.id : "",
        quantity,
        unitCost,
        total,
        paidAmount: moduleState.purchasePaymentMethod === "cash" ? total : 0,
        paymentMethod: moduleState.purchasePaymentMethod,
        date,
        notes: byId("purchase-notes").value.trim(),
        createdAt: now,
        payments: moduleState.purchasePaymentMethod === "cash" ? [{ amount: total, date: now }] : []
      };
      const nextProducts = matchingProduct
        ? moduleState.products.map((product) => product.id === matchingProduct.id
          ? { ...productWithStock(product, productStock(product) + quantity), costPrice: unitCost }
          : product)
        : moduleState.products;
      const nextPurchases = [purchase, ...moduleState.purchases];
      const values = { xurma_purchases: JSON.stringify(nextPurchases) };
      let nextBalance = moduleState.safeBalance;
      let nextTransactions = moduleState.safeTransactions;
      if (matchingProduct) {
        values.xurma_products = JSON.stringify(nextProducts);
      }
      if (moduleState.purchasePaymentMethod === "cash") {
        nextBalance -= total;
        nextTransactions = [{
          id: makeId("safe-transaction"),
          type: "withdraw",
          amount: total,
          note: `کڕینی ${purchase.itemName} ${purchase.number}`,
          date,
          timestamp: now,
          purchaseId: purchase.id,
          createdBy: activeSession.name
        }, ...moduleState.safeTransactions];
        values.xurma_safe_balance = String(nextBalance);
        values.xurma_safe_transactions = JSON.stringify(nextTransactions);
      }
      if (persistValuesAtomically(values, "کڕینەکە پاشەکەوت نەکرا.")) {
        if (navigator.onLine && supabaseClient) {
          supabaseClient.rpc("record_atomic_purchase", {
            idempotency_key: purchase.id,
            purchase_payload: purchase
          }).catch((error) => {
            console.error("XURMA SALE atomic purchase sync failed:", error);
          });
        }
        moduleState.purchases = nextPurchases;
        if (matchingProduct) {
          moduleState.products = nextProducts;
        }
        moduleState.safeBalance = nextBalance;
        moduleState.safeTransactions = nextTransactions;
        closeModal(byId("sheet-add-purchase"));
        if (window.logXurmaActivity) {
          window.logXurmaActivity("کڕینی نوێ تۆمار کرا", `${purchase.itemName} · ${formatDisplayMoney(total)} ${currencySymbol()} · ${purchase.paymentMethod === "cash" ? "نەقد" : "قەرز"}`, "purchase");
        }
        refreshAllAccountingViews();
        showToast(matchingProduct ? "کڕینەکە تۆمار کرا و کۆگای کاڵاکە نوێکرایەوە." : "کڕینەکە تۆمار کرا.");
      }
    });

    byId("supplier-payment-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const supplier = moduleState.suppliers.find((item) => item.id === moduleState.selectedSupplierId);
      const amount = numberFrom(byId("supplier-payment-amount").value);
      const supplierPurchases = supplier
        ? moduleState.purchases.filter((purchase) => purchase.supplierId === supplier.id)
        : [];
      const outstanding = supplierPurchases.reduce((sum, purchase) => sum + Math.max(0, Number(purchase.total || 0) - Number(purchase.paidAmount || 0)), 0);
      if (!supplier || !Number.isInteger(amount) || amount <= 0 || amount > outstanding) {
        showToast("بڕی پارەدان نابێت لە قەرزی دابینکەر زیاتر بێت.");
        return;
      }
      if (amount > moduleState.safeBalance) {
        showToast("باڵانسی قاسە بۆ ئەم پارەدانە بەس نییە.");
        return;
      }
      let remainingPayment = amount;
      const allocations = new Map();
      moduleState.purchases
        .filter((purchase) => purchase.supplierId === supplier.id)
        .slice()
        .sort((left, right) => String(left.createdAt || left.date).localeCompare(String(right.createdAt || right.date)))
        .forEach((purchase) => {
          if (remainingPayment <= 0) {
            return;
          }
        const unpaid = Math.max(0, Number(purchase.total || 0) - Number(purchase.paidAmount || 0));
        const applied = Math.min(unpaid, remainingPayment);
        remainingPayment -= applied;
        allocations.set(purchase.id, {
          ...purchase,
          paidAmount: Number(purchase.paidAmount || 0) + applied,
          payments: [...(Array.isArray(purchase.payments) ? purchase.payments : []), { amount: applied, date: getIraqNow().toISOString() }]
        });
      });
      const nextPurchases = moduleState.purchases.map((purchase) => allocations.get(purchase.id) || purchase);
      const now = getIraqNow().toISOString();
      const nextBalance = moduleState.safeBalance - amount;
      const nextTransactions = [{
        id: makeId("safe-transaction"),
        type: "withdraw",
        amount,
        note: `پارەدان بە دابینکەر: ${supplier.name}`,
        date: todayISO(),
        timestamp: now,
        supplierId: supplier.id,
        createdBy: activeSession.name
      }, ...moduleState.safeTransactions];
      if (persistValuesAtomically({
        xurma_purchases: JSON.stringify(nextPurchases),
        xurma_safe_balance: String(nextBalance),
        xurma_safe_transactions: JSON.stringify(nextTransactions)
      }, "پارەدانی دابینکەر پاشەکەوت نەکرا.")) {
        moduleState.purchases = nextPurchases;
        moduleState.safeBalance = nextBalance;
        moduleState.safeTransactions = nextTransactions;
        closeModal(byId("sheet-pay-supplier"));
        if (window.logXurmaActivity) {
          window.logXurmaActivity("پارەدان بە دابینکەر", `${supplier.name} · ${formatDisplayMoney(amount)} ${currencySymbol()}`, "purchase");
        }
        refreshAllAccountingViews();
        showToast("پارەدان بە دابینکەر تۆمار کرا.");
      }
    });

    function getSafeBalance() {
      return moduleState.safeBalance;
    }

    function renderExpenseCategoryOptions() {
      const selectedCategory = byId("expense-category-select").value;
      const expenseCategorySelect = byId("expense-category-select");
      expenseCategorySelect.replaceChildren();
      moduleState.expenseCategories.forEach((category) => {
        const option = document.createElement("option");
        option.value = category.id;
        option.textContent = category.name;
        expenseCategorySelect.append(option);
      });
      if (moduleState.expenseCategories.some((category) => category.id === selectedCategory)) {
        expenseCategorySelect.value = selectedCategory;
      }

      const filter = byId("expense-filter-category");
      const selectedFilter = filter.value || "all";
      filter.replaceChildren();
      const allOption = document.createElement("option");
      allOption.value = "all";
      allOption.textContent = "هەموو جۆرەکان";
      filter.append(allOption);
      moduleState.expenseCategories.forEach((category) => {
        const option = document.createElement("option");
        option.value = category.id;
        option.textContent = category.name;
        filter.append(option);
      });
      filter.value = moduleState.expenseCategories.some((category) => category.id === selectedFilter) ? selectedFilter : "all";
    }

    function renderExpenseCategories() {
      const list = byId("expense-category-list");
      list.replaceChildren();
      if (!moduleState.expenseCategories.length) {
        list.append(emptyState("هیچ جۆرێکی خەرجی نییە"));
        return;
      }
      moduleState.expenseCategories.forEach((category) => {
        const row = node("article", "expense-category-row");
        const badge = node("span", "expense-category-icon");
        badge.style.setProperty("--expense-category-color", category.color);
        badge.innerHTML = `<i class="ph-duotone ${escapeHtml(category.icon)}" aria-hidden="true"></i>`;
        const name = node("strong", "", category.name);
        const actions = node("div", "expense-category-actions");
        const edit = node("button", "module-secondary-button", "دەستکاری");
        edit.type = "button";
        edit.dataset.expenseCategoryEdit = category.id;
        const remove = node("button", "module-danger-button", "سڕینەوە");
        remove.type = "button";
        remove.dataset.expenseCategoryDelete = category.id;
        actions.append(edit, remove);
        row.append(badge, name, actions);
        list.append(row);
      });
    }

    function renderExpenses() {
      const today = todayISO();
      const month = today.slice(0, 7);
      const expenses = moduleState.expenses;
      byId("expenses-today-total").textContent = formatCurrency(expenses.reduce((sum, expense) =>
        sum + (getIraqCalendarDate(expense.date || expense.createdAt) === today ? Number(expense.amount) || 0 : 0), 0));
      byId("expenses-month-total").textContent = formatCurrency(expenses.reduce((sum, expense) =>
        sum + (getIraqCalendarDate(expense.date || expense.createdAt).slice(0, 7) === month ? Number(expense.amount) || 0 : 0), 0));
      byId("expenses-total").textContent = formatCurrency(expenses.reduce((sum, expense) =>
        sum + (Number(expense.amount) || 0), 0));
      renderExpenseCategoryOptions();

      const query = byId("expense-search").value.trim().toLocaleLowerCase();
      const categoryId = byId("expense-filter-category").value;
      const dateFilter = byId("expense-filter-date").value;
      const visibleExpenses = expenses.filter((expense) => {
        const category = moduleState.expenseCategories.find((entry) => entry.id === expense.categoryId);
        const categoryName = category ? category.name : expense.categoryName || "";
        const searchMatches = `${expense.title || ""} ${expense.note || ""} ${categoryName}`.toLocaleLowerCase().includes(query);
        const categoryMatches = categoryId === "all" || expense.categoryId === categoryId;
        const expenseDate = getIraqCalendarDate(expense.date || expense.createdAt);
        const dateMatches = dateFilter === "all" ||
          (dateFilter === "today" && expenseDate === today) ||
          (dateFilter === "month" && expenseDate.slice(0, 7) === month);
        return searchMatches && categoryMatches && dateMatches;
      }).slice().sort((left, right) =>
        String(right.date || "").localeCompare(String(left.date || "")) ||
        String(right.createdAt || "").localeCompare(String(left.createdAt || ""))
      );
      const list = byId("expenses-list");
      list.replaceChildren();
      if (!visibleExpenses.length) {
        list.append(emptyState("هیچ خەرجییەک نەدۆزرایەوە"));
        return;
      }
      visibleExpenses.forEach((expense) => {
        const category = moduleState.expenseCategories.find((entry) => entry.id === expense.categoryId);
        const categoryName = category ? category.name : expense.categoryName || "خەرجی تر";
        const card = node("article", "expense-card");
        const header = node("div", "expense-card-header");
        const badge = node("span", "expense-category-badge", categoryName);
        badge.style.setProperty("--expense-category-color", category ? category.color : "#64748B");
        if (category) badge.insertAdjacentHTML("afterbegin", `<i class="ph-duotone ${category.icon}" aria-hidden="true"></i>`);
        const date = node("time", "expense-date", formatIraqDateOrDateTime(expense.createdAt || expense.date));
        header.append(badge, date);
        const title = node("h3", "expense-title", expense.title);
        const status = node("span", `expense-safe-status${expense.deductFromSafe ? " is-deducted" : ""}`,
          expense.deductFromSafe ? "لە قاسە دراوە" : "دەرەوەی قاسە");
        const detail = node("div", "expense-card-details");
        detail.append(status);
        if (expense.note) detail.append(node("p", "expense-note", expense.note));
        const footer = node("div", "expense-card-footer");
        footer.append(node("strong", "expense-amount", formatCurrency(expense.amount)));
        const remove = node("button", "expense-delete-button");
        remove.type = "button";
        remove.dataset.expenseDelete = expense.id;
        remove.setAttribute("aria-label", `سڕینەوەی خەرجی ${expense.title}`);
        remove.innerHTML = '<i class="ph-duotone ph-trash" aria-hidden="true"></i>';
        footer.append(remove);
        card.append(header, title, detail, footer);
        if (expense.createdBy) card.append(node("small", "expense-created-by", `کارمەند: ${expense.createdBy}`));
        list.append(card);
      });
    }

    function resetExpenseCategoryForm() {
      moduleState.editingExpenseCategoryId = null;
      byId("expense-category-form").reset();
      byId("expense-category-icon").value = "";
      byId("expense-category-color").value = "#64748B";
      byId("expense-category-form-title").textContent = "زیادکردنی جۆری خەرجی";
      byId("expense-category-save").textContent = "زیادکردن";
      byId("expense-category-cancel-edit").hidden = true;
    }

    byId("btn-manage-expense-categories").addEventListener("click", () => {
      resetExpenseCategoryForm();
      renderExpenseCategories();
      openModal("modal-expense-categories");
    });
    byId("btn-open-add-expense").addEventListener("click", () => {
      byId("expense-form").reset();
      byId("expense-date").value = todayISO();
      byId("expense-deduct-from-safe").checked = true;
      renderExpenseCategoryOptions();
      openModal("modal-add-expense");
    });
    byId("expense-category-quick-add").addEventListener("click", () => {
      resetExpenseCategoryForm();
      renderExpenseCategories();
      openModal("modal-expense-categories");
    });
    byId("expense-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const title = byId("expense-title").value.trim();
      const category = moduleState.expenseCategories.find((entry) => entry.id === byId("expense-category-select").value);
      const amount = numberFrom(byId("expense-amount").value);
      const date = validISODate(byId("expense-date").value);
      const deductFromSafe = byId("expense-deduct-from-safe").checked;
      if (!title || !category || !Number.isFinite(amount) || amount <= 0 || !date) {
        showToast("ناونیشان، جۆر، بڕ و بەروار بە دروستی پڕبکەرەوە.");
        return;
      }
      if (deductFromSafe && amount > getSafeBalance()) {
        showToast("باڵانسی قاسە بەشی ئەم خەرجییە ناکات");
        return;
      }
      const now = getIraqNow().toISOString();
      const expense = {
        id: makeId("expense"),
        title,
        categoryId: category.id,
        categoryName: category.name,
        amount,
        date,
        deductFromSafe,
        note: byId("expense-note").value.trim(),
        createdBy: activeSession.name,
        createdAt: now
      };
      const nextExpenses = [expense, ...moduleState.expenses];
      const values = { xurma_expenses: JSON.stringify(nextExpenses) };
      let nextTransactions = moduleState.safeTransactions;
      let nextBalance = moduleState.safeBalance;
      if (deductFromSafe) {
        nextBalance -= amount;
        nextTransactions = [{
          id: makeId("safe-transaction"),
          type: "withdraw",
          amount,
          reason: `خەرجی: ${title} (${category.name})`,
          note: `خەرجی: ${title} (${category.name})`,
          date,
          timestamp: now,
          createdAt: now,
          expenseId: expense.id
        }, ...moduleState.safeTransactions];
        values.xurma_safe_balance = String(nextBalance);
        values.xurma_safe_transactions = JSON.stringify(nextTransactions);
      }
      if (!persistValuesAtomically(values, "خەرجییەکە پاشەکەوت نەکرا.")) return;
      moduleState.expenses = nextExpenses;
      if (deductFromSafe) {
        moduleState.safeBalance = nextBalance;
        moduleState.safeTransactions = nextTransactions;
      }
      closeModal(byId("modal-add-expense"));
      window.logXurmaActivity("خەرجی نوێ تۆمار کرا", `${title} · ${category.name} · ${formatCurrency(amount)}`, "expense");
      refreshAllAccountingViews();
      showToast("خەرجییەکە تۆمار کرا.");
    });
    byId("expenses-list").addEventListener("click", async (event) => {
      const button = event.target.closest("[data-expense-delete]");
      if (!button) return;
      const expense = moduleState.expenses.find((entry) => entry.id === button.dataset.expenseDelete);
      if (!expense || !(await requireDeletePassword()) ||
          !window.confirm(`دڵنیایت لە سڕینەوەی خەرجی «${expense.title}»؟`)) return;
      const nextExpenses = moduleState.expenses.filter((entry) => entry.id !== expense.id);
      const values = { xurma_expenses: JSON.stringify(nextExpenses) };
      let nextBalance = moduleState.safeBalance;
      let nextTransactions = moduleState.safeTransactions;
      if (expense.deductFromSafe) {
        nextBalance += Number(expense.amount) || 0;
        nextTransactions = moduleState.safeTransactions.filter((transaction) => transaction.expenseId !== expense.id);
        values.xurma_safe_balance = String(nextBalance);
        values.xurma_safe_transactions = JSON.stringify(nextTransactions);
      }
      if (!persistValuesAtomically(values, "سڕینەوەی خەرجییەکە سەرکەوتوو نەبوو.")) return;
      moduleState.expenses = nextExpenses;
      if (expense.deductFromSafe) {
        moduleState.safeBalance = nextBalance;
        moduleState.safeTransactions = nextTransactions;
      }
      window.logXurmaActivity("خەرجی سڕدرایەوە", `${expense.title} · ${formatCurrency(expense.amount)}`, "expense");
      refreshAllAccountingViews();
      showToast("خەرجییەکە سڕدرایەوە و باڵانسی قاسە گەڕێندرایەوە.");
    });
    ["expense-search", "expense-filter-category", "expense-filter-date"].forEach((id) => {
      byId(id).addEventListener(id === "expense-search" ? "input" : "change", renderExpenses);
    });
    byId("expense-category-list").addEventListener("click", async (event) => {
      const editButton = event.target.closest("[data-expense-category-edit]");
      if (editButton) {
        const category = moduleState.expenseCategories.find((entry) => entry.id === editButton.dataset.expenseCategoryEdit);
        if (!category) return;
        moduleState.editingExpenseCategoryId = category.id;
        byId("expense-category-name").value = category.name;
        byId("expense-category-icon").value = category.icon;
        byId("expense-category-color").value = category.color;
        byId("expense-category-form-title").textContent = "دەستکاریکردنی جۆری خەرجی";
        byId("expense-category-save").textContent = "پاشەکەوتکردن";
        byId("expense-category-cancel-edit").hidden = false;
        byId("expense-category-name").focus();
        return;
      }
      const deleteButton = event.target.closest("[data-expense-category-delete]");
      if (!deleteButton) return;
      const category = moduleState.expenseCategories.find((entry) => entry.id === deleteButton.dataset.expenseCategoryDelete);
      if (!category) return;
      if (moduleState.expenses.some((expense) => expense.categoryId === category.id)) {
        showToast("ئەم جۆرە خەرجییە بەکاردێت؛ پێش سڕینەوە خەرجییەکان بگوازەرەوە.");
        return;
      }
      if (!(await requireDeletePassword()) ||
          !window.confirm(`دڵنیایت لە سڕینەوەی جۆری «${category.name}»؟`)) return;
      const nextCategories = moduleState.expenseCategories.filter((entry) => entry.id !== category.id);
      if (!persistValuesAtomically({ xurma_expense_categories: JSON.stringify(nextCategories) }, "جۆری خەرجییەکە نەتوانرا بسڕدرێتەوە.")) return;
      moduleState.expenseCategories = nextCategories;
      resetExpenseCategoryForm();
      renderExpenseCategories();
      renderExpenseCategoryOptions();
      window.logXurmaActivity("جۆری خەرجی سڕدرایەوە", category.name, "expense");
      refreshAllAccountingViews();
      showToast("جۆری خەرجی سڕدرایەوە.");
    });
    byId("expense-category-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const name = byId("expense-category-name").value.trim();
      const rawIcon = byId("expense-category-icon").value.trim();
      const icon = rawIcon ? (/^ph-[a-z0-9-]+$/i.test(rawIcon) ? rawIcon : "") : "ph-receipt";
      const color = byId("expense-category-color").value;
      if (!name || !icon || !/^#[\da-f]{6}$/i.test(color)) {
        showToast("ناو، شێوازی ئایکۆن یان ڕەنگ دروست نییە.");
        return;
      }
      const editingId = moduleState.editingExpenseCategoryId;
      const existing = editingId && moduleState.expenseCategories.find((entry) => entry.id === editingId);
      const category = existing ? { ...existing, name, icon, color } : { id: makeId("exp-cat"), name, icon, color };
      const nextCategories = existing
        ? moduleState.expenseCategories.map((entry) => entry.id === editingId ? category : entry)
        : [...moduleState.expenseCategories, category];
      const nextExpenses = existing
        ? moduleState.expenses.map((expense) => expense.categoryId === editingId ? { ...expense, categoryName: name } : expense)
        : moduleState.expenses;
      const values = { xurma_expense_categories: JSON.stringify(nextCategories) };
      if (existing && nextExpenses !== moduleState.expenses) values.xurma_expenses = JSON.stringify(nextExpenses);
      if (!persistValuesAtomically(values, "جۆری خەرجییەکە پاشەکەوت نەکرا.")) return;
      moduleState.expenseCategories = nextCategories;
      moduleState.expenses = nextExpenses;
      resetExpenseCategoryForm();
      renderExpenseCategories();
      renderExpenseCategoryOptions();
      if (window.logXurmaActivity) {
        window.logXurmaActivity(existing ? "جۆری خەرجی نوێکرایەوە" : "جۆری خەرجی دروست کرا", name, "expense");
      }
      refreshAllAccountingViews();
      showToast(existing ? "جۆری خەرجی نوێکرایەوە." : "جۆری خەرجی زیاد کرا.");
    });
    byId("expense-category-cancel-edit").addEventListener("click", resetExpenseCategoryForm);

    function renderSafe() {
      byId("safe-balance").textContent = `${formatDisplayMoney(moduleState.safeBalance)} ${currencySymbol()}`;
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
          node("strong", "", translate(deposit ? "deposit" : "withdraw")),
          node("span", "", `${formatIraqDateOrDateTime(transaction.timestamp || transaction.date)}${transaction.note ? ` · ${transaction.note}` : ""}`)
        );
        const amount = node("strong", "safe-transaction-amount", `${deposit ? "+" : "−"} ${formatDisplayMoney(transaction.amount)} ${currencySymbol()}`);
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
        createdAt: getIraqNow().toISOString(),
        createdBy: activeSession.name
      };
      const nextTransactions = [transaction, ...moduleState.safeTransactions];
      if (persistValuesAtomically({
        xurma_safe_balance: String(nextBalance),
        xurma_safe_transactions: JSON.stringify(nextTransactions)
      }, "مامەڵەی قاسە پاشەکەوت نەکرا.")) {
        moduleState.safeBalance = nextBalance;
        moduleState.safeTransactions = nextTransactions;
        closeModal(byId("sheet-safe-form"));
        window.logXurmaActivity(deposit ? "پارە بۆ قاسە زیاد کرا" : "پارە لە قاسە ڕاکێشرا", `${formatDisplayMoney(amount)} ${currencySymbol()} · ${date}`, "safe");
        refreshAllAccountingViews();
        showToast(deposit ? "پارەکە بۆ قاسە زیاد کرا." : "پارەکە لە قاسە ڕاکێشرا.");
      }
    });

    function validISODate(value) {
      const dateString = String(value || "").slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
        return null;
      }
      const [year, month, day] = dateString.split("-").map(Number);
      const date = new Date(Date.UTC(year, month - 1, day));
      const normalized = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
      return normalized === dateString ? dateString : null;
    }

    function sortByProductName(products, ascending) {
      const sorted = products.slice();
      if (ascending) {
        sorted.sort((left, right) => new Intl.Collator(getIntlLocale()).compare(left.name, right.name));
      }
      return sorted;
    }

    function bindInventorySort(buttonId, stateKey, render) {
      byId(buttonId).addEventListener("click", (event) => {
        moduleState[stateKey] = !moduleState[stateKey];
        event.currentTarget.setAttribute("aria-pressed", String(moduleState[stateKey]));
        event.currentTarget.setAttribute("aria-label", moduleState[stateKey] ? "گەڕانەوە بۆ ڕیزبەندی بنەڕەت" : "ڕیزکردن بە پیتی A-Z");
        render();
      });
    }

    function csvCell(value) {
      return `"${String(value === null || value === undefined ? "" : value).replace(/"/g, '""')}"`;
    }

    function downloadCSV(fileName, rows) {
      try {
        const content = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
        const file = new Blob([content], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(file);
        const link = node("a");
        link.href = url;
        link.download = fileName;
        link.hidden = true;
        document.body.append(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast("فایلی CSV دابەزێنرا.");
      } catch (error) {
        console.error("XURMA SALE CSV download error:", error);
        showToast("فایلی CSV دروست نەکرا؛ جارێکی تر هەوڵ بدە.");
      }
    }

    function lowStockProducts() {
      const query = byId("low-stock-search").value.trim().toLocaleLowerCase();
      const threshold = Number(moduleState.storeSettings.lowStockThreshold);
      const products = moduleState.products.filter((product) => {
        return productStock(product) <= threshold && `${product.name} ${product.barcode || ""}`.toLocaleLowerCase().includes(query);
      });
      return sortByProductName(products, moduleState.lowStockSortAscending);
    }

    function renderLowStock() {
      const list = byId("low-stock-list");
      list.replaceChildren();
      const products = lowStockProducts();
      if (products.length === 0) {
        list.append(emptyState());
        return;
      }
      products.forEach((product) => {
        const stock = productStock(product);
        const threshold = Number(moduleState.storeSettings.lowStockThreshold);
        const card = node("article", "inventory-card");
        const info = node("div", "inventory-card-copy");
        info.append(node("strong", "", product.name));
        info.append(node("span", "inventory-subtitle", `${product.category || "بێ هاوپۆل"} · ${product.barcode || "بێ بارکۆد"}`));
        const meta = node("div", "inventory-card-meta");
        const pill = node("span", `inventory-pill ${stock <= Math.max(1, threshold / 2) ? "is-danger" : "is-warning"}`, `${translate("remaining")}: ${formatMoney(stock)} ${translate("unit")}`);
        meta.append(pill);
        const restock = node("button", "inventory-action restock-action");
        restock.type = "button";
        restock.dataset.restockProduct = product.id;
        restock.innerHTML = `<i class="ph-bold ph-plus" aria-hidden="true"></i><span>${translate("restock")}</span>`;
        card.append(info, meta, restock);
        list.append(card);
      });
    }

    byId("low-stock-search").addEventListener("input", renderLowStock);
    bindInventorySort("low-stock-sort", "lowStockSortAscending", renderLowStock);
    byId("low-stock-export").addEventListener("click", () => {
      const products = lowStockProducts();
      const rows = [["ناوی کاڵا", "هاوپۆل", "بارکۆد", "دانەی ماوە", "ئاگاداری کەمترین کۆگا"]];
      products.forEach((product) => rows.push([
        product.name,
        product.category || "",
        product.barcode || "",
        productStock(product),
        Number(moduleState.storeSettings.lowStockThreshold)
      ]));
      downloadCSV(`xurma-low-stock-${todayISO()}.csv`, rows);
    });
    byId("low-stock-list").addEventListener("click", (event) => {
      const button = event.target.closest("[data-restock-product]");
      if (!button) {
        return;
      }
      const product = moduleState.products.find((item) => item.id === button.dataset.restockProduct);
      if (!product) {
        showToast("کاڵاکە نەدۆزرایەوە.");
        return;
      }
      moduleState.selectedRestockProductId = product.id;
      byId("restock-product-name").textContent = product.name;
      byId("restock-product-form").reset();
      byId("restock-quantity").value = "1";
      openModal("sheet-restock-product");
    });
    byId("restock-product-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const product = moduleState.products.find((item) => item.id === moduleState.selectedRestockProductId);
      const quantity = numberFrom(byId("restock-quantity").value);
      if (!product || !Number.isInteger(quantity) || quantity <= 0) {
        showToast("کاڵا و بڕی زیادکردنی کۆگا بە دروستی دیاری بکە.");
        return;
      }
      const nextProducts = moduleState.products.map((item) =>
        item.id === product.id ? productWithStock(item, productStock(item) + quantity) : item
      );
      const values = { xurma_products: JSON.stringify(nextProducts) };
      let nextBalance = moduleState.safeBalance;
      let nextTransactions = moduleState.safeTransactions;
      let nextPurchases = moduleState.purchases;
      if (byId("restock-as-purchase").checked) {
        const total = productCost(product) * quantity;
        if (total > moduleState.safeBalance) {
          showToast("باڵانسی قاسە بۆ تۆمارکردنی ئەم کڕینە بەس نییە.");
          return;
        }
        const now = getIraqNow().toISOString();
        const purchase = {
          id: makeId("purchase"),
          number: `PUR-${String(moduleState.purchases.length + 1).padStart(4, "0")}`,
          supplierId: "",
          itemName: product.name,
          productId: product.id,
          quantity,
          unitCost: productCost(product),
          total,
          paidAmount: total,
          paymentMethod: "cash",
          date: todayISO(),
          notes: "کڕینی کۆگا",
          createdAt: now
        };
        nextPurchases = [purchase, ...moduleState.purchases];
        nextBalance -= total;
        nextTransactions = [{
          id: makeId("safe-transaction"),
          type: "withdraw",
          amount: total,
          note: `کڕینی کۆگا: ${product.name}`,
          date: todayISO(),
          timestamp: now,
          purchaseId: purchase.id,
          createdBy: activeSession.name
        }, ...moduleState.safeTransactions];
        values.xurma_purchases = JSON.stringify(nextPurchases);
        values.xurma_safe_balance = String(nextBalance);
        values.xurma_safe_transactions = JSON.stringify(nextTransactions);
      }
      if (persistValuesAtomically(values, "کۆگا و مامەڵەی کڕین پاشەکەوت نەکران.")) {
        moduleState.products = nextProducts;
        moduleState.purchases = nextPurchases;
        moduleState.safeBalance = nextBalance;
        moduleState.safeTransactions = nextTransactions;
        moduleState.selectedRestockProductId = null;
        closeModal(byId("sheet-restock-product"));
        renderInventory();
        renderPOS();
        renderLowStock();
        renderExpiredItems();
        renderPurchases();
        renderSafe();
        renderDashboardReport();
        if (window.logXurmaActivity) {
          window.logXurmaActivity("کۆگا نوێکرایەوە", `${product.name} · ${quantity} دانە`, "inventory");
        }
        showToast(`${quantity} دانە بۆ کۆگای ${product.name} زیاد کرا.`);
      }
    });

    function expiringProducts() {
      const today = todayISO();
      const limit = addDaysISO(today, Number(moduleState.storeSettings.expiryAlertDays));
      const query = byId("expired-items-search").value.trim().toLocaleLowerCase();
      const products = moduleState.products.filter((product) => {
        const expiryDate = validISODate(product.expiryDate);
        return expiryDate && expiryDate <= limit && `${product.name} ${product.barcode || ""}`.toLocaleLowerCase().includes(query);
      });
      return sortByProductName(products, moduleState.expiredSortAscending);
    }

    function renderExpiredItems() {
      const list = byId("expired-items-list");
      list.replaceChildren();
      const products = expiringProducts();
      if (products.length === 0) {
        list.append(emptyState());
        return;
      }
      const today = todayISO();
      products.forEach((product) => {
        const stock = productStock(product);
        const expired = validISODate(product.expiryDate) < today;
        const card = node("article", "inventory-card");
        const info = node("div", "inventory-card-copy");
        info.append(node("strong", "", product.name));
        info.append(node("span", "inventory-subtitle", `بەرواری بەسەرچوون: ${validISODate(product.expiryDate)}`));
        const meta = node("div", "inventory-card-meta");
        meta.append(
          node("span", "inventory-pill is-neutral", `کۆگا: ${formatMoney(stock)} دانە`),
          node("span", `inventory-pill ${expired ? "is-danger" : "is-warning"}`, expired ? "بەسەرچووە" : "نزیکە لە بەسەرچوون")
        );
        const moveToWaste = node("button", "inventory-action waste-action");
        moveToWaste.type = "button";
        moveToWaste.dataset.expiredWasteProduct = product.id;
        moveToWaste.disabled = stock <= 0;
        moveToWaste.innerHTML = '<i class="ph-duotone ph-trash" aria-hidden="true"></i><span>گواستنەوە بۆ بەفیڕۆچوو</span>';
        if (stock > 0) {
          moveToWaste.setAttribute("aria-label", `گواستنەوەی ${product.name} بۆ بەفیڕۆچوو`);
        } else {
          moveToWaste.title = "کۆگای ئەم کاڵایە بەتاڵە";
        }
        card.append(info, meta, moveToWaste);
        list.append(card);
      });
    }

    byId("expired-items-search").addEventListener("input", renderExpiredItems);
    bindInventorySort("expired-items-sort", "expiredSortAscending", renderExpiredItems);
    byId("expired-items-export").addEventListener("click", () => {
      const rows = [["ناوی کاڵا", "بارکۆد", "بەرواری بەسەرچوون", "دانەی کۆگا", "دۆخ"]];
      const today = todayISO();
      expiringProducts().forEach((product) => rows.push([
        product.name,
        product.barcode || "",
        validISODate(product.expiryDate),
        productStock(product),
        validISODate(product.expiryDate) < today ? "بەسەرچووە" : "نزیکە لە بەسەرچوون"
      ]));
      downloadCSV(`xurma-expiring-items-${todayISO()}.csv`, rows);
    });
    byId("expired-items-list").addEventListener("click", (event) => {
      const button = event.target.closest("[data-expired-waste-product]");
      if (!button || button.disabled) {
        return;
      }
      const product = moduleState.products.find((item) => item.id === button.dataset.expiredWasteProduct);
      if (product) {
        openWasteSheet(product.id, productStock(product));
      }
    });

    function populateWasteProducts(selectedProductId, suggestedQuantity) {
      const select = byId("waste-product");
      select.replaceChildren();
      const placeholder = node("option", "", moduleState.products.length ? "گەڕان بۆ کاڵاکان" : "هیچ کاڵایەک تۆمار نەکراوە");
      placeholder.value = "";
      placeholder.disabled = true;
      placeholder.selected = true;
      select.append(placeholder);
      moduleState.products.forEach((product) => {
        const stock = productStock(product);
        const option = node("option", "", `${product.name} (بەردەست: ${formatMoney(stock)})`);
        option.value = product.id;
        option.disabled = stock <= 0;
        select.append(option);
      });
      const quantity = byId("waste-quantity");
      const selectedProduct = moduleState.products.find((product) => product.id === selectedProductId);
      quantity.value = selectedProduct && suggestedQuantity > 0 ? String(Math.min(suggestedQuantity, productStock(selectedProduct))) : "";
      quantity.max = selectedProduct ? String(productStock(selectedProduct)) : "";
      select.value = selectedProduct ? selectedProduct.id : "";
      moduleState.selectedWasteProductId = selectedProduct ? selectedProduct.id : null;
    }

    function openWasteSheet(productId, suggestedQuantity) {
      byId("waste-form").reset();
      populateWasteProducts(productId || "", Number(suggestedQuantity) || 0);
      openModal("sheet-add-waste");
    }

    byId("add-waste-open").addEventListener("click", () => openWasteSheet());
    byId("waste-product").addEventListener("change", (event) => {
      const product = moduleState.products.find((item) => item.id === event.currentTarget.value);
      moduleState.selectedWasteProductId = product ? product.id : null;
      byId("waste-quantity").max = product ? String(productStock(product)) : "";
      if (product && !byId("waste-quantity").value) {
        byId("waste-quantity").value = productStock(product) >= 1 ? "1" : String(productStock(product));
      }
    });
    byId("waste-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const product = moduleState.products.find((item) => item.id === byId("waste-product").value);
      const quantity = numberFrom(byId("waste-quantity").value);
      if (!product || !Number.isInteger(quantity) || quantity <= 0) {
        showToast("کاڵا و دانەی بەفیڕۆچوو بە دروستی هەڵبژێرە.");
        return;
      }
      const available = productStock(product);
      if (quantity > available) {
        byId("waste-quantity").value = String(available);
        showToast(`دانەی بەردەست تەنها ${formatMoney(available)} دانەیە.`);
        return;
      }
      const cost = Number(product.costPrice);
      if (!Number.isFinite(cost) || cost < 0) {
        showToast("نرخی کڕینی کاڵاکە بە دروستی تۆمار نەکراوە.");
        return;
      }
      const lossAmount = quantity * cost;
      if (!Number.isFinite(lossAmount)) {
        showToast("بڕی زیانی دارایی لە سنووری ژمێریاری زیاترە.");
        return;
      }
      const record = {
        id: makeId("waste"),
        productId: product.id,
        productName: product.name,
        barcode: product.barcode || "",
        qty: quantity,
        lossAmount,
        reason: byId("waste-reason").value.trim(),
        date: todayISO(),
        createdAt: getIraqNow().toISOString()
      };
      const nextProducts = moduleState.products.map((item) =>
        item.id === product.id ? productWithStock(item, productStock(item) - quantity) : item
      );
      const nextWaste = [record, ...moduleState.waste];
      if (persistValuesAtomically({
        xurma_products: JSON.stringify(nextProducts),
        xurma_waste: JSON.stringify(nextWaste)
      }, "کاڵای بەفیڕۆچوو و کۆگاکەی بە تەواوی پاشەکەوت نەکران.")) {
        moduleState.products = nextProducts;
        moduleState.waste = nextWaste;
        moduleState.selectedWasteProductId = null;
        closeModal(byId("sheet-add-waste"));
        window.logXurmaActivity("کاڵای بەفیڕۆچوو تۆمار کرا", `${product.name} · ${quantity} دانە · زیان ${formatDisplayMoney(lossAmount)} ${currencySymbol()}`, "waste");
        refreshAllAccountingViews();
        showToast(`کاڵای بەفیڕۆچوو تۆمار کرا؛ زیان: ${formatDisplayMoney(lossAmount)} ${currencySymbol()}.`);
      }
    });

    function wasteRecords() {
      const query = byId("wasted-items-search").value.trim().toLocaleLowerCase();
      const records = moduleState.waste.filter((record) =>
        `${record.productName} ${record.barcode || ""} ${record.reason || ""}`.toLocaleLowerCase().includes(query)
      );
      if (moduleState.wasteSortAscending) {
        records.sort((left, right) => new Intl.Collator(getIntlLocale()).compare(left.productName, right.productName));
      } else {
        records.sort((left, right) => String(right.createdAt || right.date).localeCompare(String(left.createdAt || left.date)));
      }
      return records;
    }

    function renderWastedItems() {
      const list = byId("wasted-items-list");
      list.replaceChildren();
      const records = wasteRecords();
      if (records.length === 0) {
        list.append(emptyState());
        return;
      }
      records.forEach((record) => {
        const card = node("article", "waste-record-card");
        const top = node("div", "waste-record-top");
        top.append(node("strong", "", record.productName), node("span", "inventory-pill is-danger", `-${formatMoney(record.qty)} دانە`));
        const details = node("div", "waste-record-details");
        details.append(
          node("span", "waste-loss", `زیان: ${formatDisplayMoney(record.lossAmount)} ${currencySymbol()}`),
          node("span", "", formatDate(record.date))
        );
        card.append(top, details, node("p", "waste-reason", `هۆکار: ${record.reason || "تۆمار نەکراوە"}`));
        list.append(card);
      });
    }

    byId("wasted-items-search").addEventListener("input", renderWastedItems);
    bindInventorySort("wasted-items-sort", "wasteSortAscending", renderWastedItems);
    byId("wasted-items-export").addEventListener("click", () => {
      const rows = [["ناوی کاڵا", "بارکۆد", "دانەی بەفیڕۆچوو", "زیانی دارایی", "هۆکار", "بەروار"]];
      wasteRecords().forEach((record) => rows.push([
        record.productName,
        record.barcode || "",
        record.qty,
        record.lossAmount,
        record.reason || "",
        record.date
      ]));
      downloadCSV(`xurma-waste-${todayISO()}.csv`, rows);
    });

    function renderDeliveryCities() {
      const list = byId("delivery-city-list");
      list.replaceChildren();
      const query = byId("delivery-city-search").value.trim().toLocaleLowerCase();
      const cities = moduleState.deliveryCities.filter((city) => city.name.toLocaleLowerCase().includes(query));
      if (cities.length === 0) {
        list.append(emptyState());
        return;
      }
      cities.forEach((city) => {
        const card = node("article", "delivery-city-card");
        const copy = node("div", "delivery-city-copy");
        copy.append(node("strong", "", city.name));
        copy.append(node("span", "delivery-city-fee", `نرخی گەیاندن: ${formatDisplayMoney(city.fee)} ${currencySymbol()}`));
        const actions = node("div", "delivery-city-actions");
        const edit = node("button", "city-icon-button");
        edit.type = "button";
        edit.dataset.editCity = city.id;
        edit.setAttribute("aria-label", `دەستکاریکردنی ${city.name}`);
        edit.innerHTML = '<i class="ph-duotone ph-pencil-simple" aria-hidden="true"></i>';
        const remove = node("button", "city-icon-button city-delete-button");
        remove.type = "button";
        remove.dataset.deleteCity = city.id;
        remove.setAttribute("aria-label", `سڕینەوەی ${city.name}`);
        remove.innerHTML = '<i class="ph-duotone ph-trash" aria-hidden="true"></i>';
        actions.append(edit, remove);
        card.append(copy, actions);
        list.append(card);
      });
    }

    byId("delivery-city-search").addEventListener("input", renderDeliveryCities);
    byId("add-city-open").addEventListener("click", () => {
      moduleState.editingCityId = null;
      byId("delivery-city-form").reset();
      byId("delivery-city-form-title").textContent = "زیادکردنی شار";
      byId("delivery-city-submit").textContent = "زیادکردن";
      openModal("sheet-add-city");
    });
    byId("delivery-city-list").addEventListener("click", async (event) => {
      const edit = event.target.closest("[data-edit-city]");
      if (edit) {
        const city = moduleState.deliveryCities.find((item) => item.id === edit.dataset.editCity);
        if (!city) {
          showToast("شاری گەیاندن نەدۆزرایەوە.");
          return;
        }
        moduleState.editingCityId = city.id;
        byId("delivery-city-name").value = city.name;
        byId("delivery-city-fee").value = String(city.fee);
        byId("delivery-city-form-title").textContent = "دەستکاریکردنی شاری گەیاندن";
        byId("delivery-city-submit").textContent = "نوێکردنەوە";
        openModal("sheet-add-city");
        return;
      }
      const remove = event.target.closest("[data-delete-city]");
      if (remove) {
        const city = moduleState.deliveryCities.find((item) => item.id === remove.dataset.deleteCity);
        if (!city) {
          showToast("شاری گەیاندن نەدۆزرایەوە.");
          return;
        }
        if (!(await requireDeletePassword()) || !window.confirm(`دڵنیایت لە سڕینەوەی ${city.name}؟`)) return;
        const nextCities = moduleState.deliveryCities.filter((item) => item.id !== city.id);
        if (saveCollection("xurma_delivery_cities", nextCities)) {
          moduleState.deliveryCities = nextCities;
          window.logXurmaActivity("Delivery city deleted", city.name, "system");
          renderDeliveryCities();
          showToast("شاری گەیاندن سڕایەوە.");
        }
      }
    });
    byId("delivery-city-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const name = byId("delivery-city-name").value.trim();
      const fee = numberFrom(byId("delivery-city-fee").value);
      if (!name || !Number.isInteger(fee) || fee < 0) {
        showToast("ناوی شار و نرخی گەیاندن بە دروستی پڕبکەرەوە.");
        return;
      }
      if (moduleState.deliveryCities.some((city) => city.id !== moduleState.editingCityId && city.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
        showToast("ئەم شارە پێشتر زیادکراوە.");
        return;
      }
      const editing = moduleState.deliveryCities.find((city) => city.id === moduleState.editingCityId);
      const city = editing ? { ...editing, name, fee } : { id: makeId("city"), name, fee, createdAt: getIraqNow().toISOString() };
      const nextCities = editing
        ? moduleState.deliveryCities.map((item) => item.id === editing.id ? city : item)
        : [...moduleState.deliveryCities, city];
      if (saveCollection("xurma_delivery_cities", nextCities)) {
        moduleState.deliveryCities = nextCities;
        closeModal(byId("sheet-add-city"));
        moduleState.editingCityId = null;
        renderDeliveryCities();
        showToast(editing ? "زانیارییەکانی شار نوێکرانەوە." : "شاری گەیاندن زیاد کرا.");
      }
    });

    window.xurmaRerenderLocalizedView = () => {
      const activeView = Object.entries(screens).find(([, screen]) => !screen.hidden);
      if (!activeView) return;
      const renderers = {
        dashboard: renderDashboardReport,
        pos: renderPOS,
        inventory: renderInventory,
        sales: renderSales,
        reports: renderReports,
        customers: renderCustomers,
        customerDetails: renderCustomerDetails,
        debts: renderDebts,
        installments: renderInstallments,
        expenses: renderExpenses,
        safe: renderSafe,
        lowStock: renderLowStock,
        expiredItems: renderExpiredItems,
        wastedItems: renderWastedItems,
        deliveryCities: renderDeliveryCities,
        purchases: renderPurchases,
        onlineStore: renderOnlineStore,
        subscriptions: renderSubscriptionPlans,
        backup: renderBackupDate,
        appLanguage: renderAppLanguageCards,
        faq: renderFAQ
      };
      renderers[activeView[0]]?.();
    };
  }

  async function startApplication() {
    await initModules();
    renderSlide();
    renderSurveyStep();
    applyLanguage(initialLanguage);
    syncLanguageControls(initialLanguage);
    applyTheme(currentTheme, false);
    renderIcons();
    startSplash();
  }

  startApplication().catch((error) => {
    console.error("XURMA SALE application initialization failed:", error);
    showToast("بەرنامەکە نەتوانرا تەواو باربکرێت.");
  });
})();
