import "./styles/base.css";
import "./styles/layout.css";
import "./styles/components.css";
import "./styles/ltr.css";
import "./styles/super-admin.css";
import "./styles/print.css";
import "./styles/desktop.css";
import { registerSW } from "virtual:pwa-register";
import { mountLegacyMarkup } from "./components/LegacyMount.js";
import { mountSidebar } from "./components/Sidebar.js";
import { mountMobileDrawer } from "./components/MobileDrawer.js";
import { mountModals } from "./components/Modals.js";
import { mountAuthScreens } from "./components/AuthScreens.js";
import { mountDesktopShell } from "./components/desktopShell.js";
import { setLocale } from "./core/i18n.js";
import DashboardPage from "./pages/DashboardPage.js";
import PosPage from "./pages/PosPage.js";
import InventoryPage from "./pages/InventoryPage.js";
import SalesPage from "./pages/SalesPage.js";
import CustomersPage from "./pages/CustomersPage.js";
import DebtsPage from "./pages/DebtsPage.js";
import InstallmentsPage from "./pages/InstallmentsPage.js";
import PurchasesPage from "./pages/PurchasesPage.js";
import ExpensesPage from "./pages/ExpensesPage.js";
import CashboxPage from "./pages/CashboxPage.js";
import ReportsPage from "./pages/ReportsPage.js";
import StaffPage from "./pages/StaffPage.js";
import SettingsPage from "./pages/SettingsPage.js";
import SubscriptionsPage from "./pages/SubscriptionsPage.js";
import SuperAdminPage from "./pages/SuperAdminPage.js";

registerSW({ immediate: true });

const savedLanguage = localStorage.getItem("xurma_language") || localStorage.getItem("lang") || "ku";
const savedTheme = localStorage.getItem("xurma-theme") || localStorage.getItem("theme") || "light";
document.documentElement.dataset.theme = savedTheme === "dark" ? "dark" : "light";
setLocale(savedLanguage);
mountLegacyMarkup();
mountSidebar();
mountMobileDrawer();
mountModals();
mountAuthScreens();
[DashboardPage, PosPage, InventoryPage, SalesPage, CustomersPage, DebtsPage, InstallmentsPage, PurchasesPage, ExpensesPage, CashboxPage, ReportsPage, StaffPage, SettingsPage, SubscriptionsPage, SuperAdminPage].forEach((controller) => controller.mount());
mountDesktopShell();

// The legacy controllers are loaded only after the complete DOM has been mounted.
// Their behavior remains the compatibility boundary while individual controllers move
// into the page modules above.
async function initializeLegacyControllers() {
  await import("./pages/appController.js");
  await import("./pages/superAdminController.js");
}

initializeLegacyControllers().catch((error) => {
  console.error("XURMA SALE legacy controller initialization failed:", error);
  const appRoot = document.querySelector("#app");
  if (appRoot) {
    appRoot.setAttribute("data-init-error", "true");
  }
});

window.addEventListener("unhandledrejection", (event) => {
  console.error("XURMA SALE unhandled promise rejection:", event.reason);
});
