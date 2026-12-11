import { describe, expect, it } from "vitest";
import { modulesForSubscription, planLabel, resolveSubscription } from "../src/core/subscription.js";
describe("subscription access", () => {
  it("resolves billing labels", () => { expect(planLabel("monthly")).toBe("Monthly"); expect(planLabel("yearly")).toBe("Yearly"); expect(planLabel("trialing")).toBe("Trial"); });
  it("uses plan defaults for empty module objects", () => {
    expect(modulesForSubscription({ plan: "trial", enabled_modules: {} }).safe).toBe(false);
    expect(modulesForSubscription({ plan: "monthly", enabled_modules: {} }).expenses).toBe(true);
    expect(modulesForSubscription({ plan: "monthly", enabled_modules: {} }).activities).toBe(false);
    expect(modulesForSubscription({ plan: "semiannual", enabled_modules: {} }).activities).toBe(true);
  });
  it("never grants modules outside the plan tier", () => {
    expect(modulesForSubscription({ plan: "trial", enabled_modules: { safe: true } }).safe).toBe(false);
    expect(modulesForSubscription({ plan: "monthly", enabled_modules: { activities: true } }).activities).toBe(false);
  });
  it("enforces subscriptionBlocked", () => { expect(resolveSubscription({ plan: "annual", subscriptionBlocked: true }).canAccess("pos")).toBe(false); });
});
