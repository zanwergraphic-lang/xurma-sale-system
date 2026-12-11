export const MODULE_KEYS = [
  "pos", "sales", "inventory", "addProduct", "categories", "customers", "reports",
  "safe", "expenses", "debts", "installments", "purchases", "lowStock", "expiredItems",
  "wastedItems", "onlineStore", "deliveryCities", "activities", "storeSettings",
  "tutorials", "backup", "faq", "staff"
];
const FREE = new Set(["pos", "sales", "inventory", "addProduct", "categories", "customers", "reports", "storeSettings", "tutorials", "backup", "faq"]);
const PAID = new Set([...FREE, "safe", "expenses", "debts", "installments", "purchases"]);
const ALL = new Set(MODULE_KEYS);
export const normalizePlan = (plan) => ({
  yearly: "annual", annual: "annual", semiannual: "semiannual", "6_month": "semiannual", "6_months": "semiannual",
  monthly: "monthly", trialing: "trial", trial: "trial", free: "free"
}[String(plan || "free").toLowerCase()] || "free");
export const planLabel = (plan) => ({
  monthly: "Monthly", semiannual: "Six-Month", annual: "Yearly", trial: "Trial", free: "Free"
}[normalizePlan(plan)] || "Free");
export function modulesForSubscription(subscription = {}) {
  const plan = normalizePlan(subscription.plan || subscription.billing_cycle || subscription.subscription_plan);
  const defaults = plan === "annual" || plan === "semiannual" ? ALL : plan === "monthly" ? PAID : FREE;
  const requested = subscription.enabled_modules;
  const selected = requested && typeof requested === "object" && !Array.isArray(requested) && Object.keys(requested).length
    ? new Set(Object.entries(requested).filter(([key, value]) => defaults.has(key) && value === true).map(([key]) => key))
    : defaults;
  return Object.fromEntries(MODULE_KEYS.map((key) => [key, selected.has(key)]));
}
export function resolveSubscription(subscription = {}) {
  const blocked = subscription.subscriptionBlocked === true || subscription.subscription_blocked === true;
  return { plan: normalizePlan(subscription.plan || subscription.subscription_plan), label: planLabel(subscription.plan || subscription.subscription_plan), blocked, modules: modulesForSubscription(subscription), canAccess: (module) => !blocked && Boolean(modulesForSubscription(subscription)[module]) };
}
