import { describe, expect, it } from "vitest";
import ku from "../src/locales/ku.js";
import en from "../src/locales/en.js";
import ar from "../src/locales/ar.js";
import DashboardPage from "../src/pages/DashboardPage.js";
import PosPage from "../src/pages/PosPage.js";
import InventoryPage from "../src/pages/InventoryPage.js";
import SalesPage from "../src/pages/SalesPage.js";
import CustomersPage from "../src/pages/CustomersPage.js";
import DebtsPage from "../src/pages/DebtsPage.js";
import InstallmentsPage from "../src/pages/InstallmentsPage.js";
import PurchasesPage from "../src/pages/PurchasesPage.js";
import ExpensesPage from "../src/pages/ExpensesPage.js";
import CashboxPage from "../src/pages/CashboxPage.js";
import ReportsPage from "../src/pages/ReportsPage.js";
import StaffPage from "../src/pages/StaffPage.js";
import SettingsPage from "../src/pages/SettingsPage.js";
import SubscriptionsPage from "../src/pages/SubscriptionsPage.js";
import SuperAdminPage from "../src/pages/SuperAdminPage.js";

describe("modular foundation smoke test", () => {
  it("exports every page controller and shared locale keys", () => {
    const pages = [DashboardPage, PosPage, InventoryPage, SalesPage, CustomersPage, DebtsPage, InstallmentsPage, PurchasesPage, ExpensesPage, CashboxPage, ReportsPage, StaffPage, SettingsPage, SubscriptionsPage, SuperAdminPage];
    expect(pages.every((page) => typeof page.mount === "function" && page.selector.startsWith("#"))).toBe(true);
    for (const key of ["appName", "owner", "staff", "monthly", "annual", "trial"]) expect(ku[key] && en[key] && ar[key]).toBeTruthy();
  });
});
