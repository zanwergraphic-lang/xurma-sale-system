import { describe, expect, it } from "vitest";
import { COLLECTIONS, migrateLegacyStorage } from "../src/core/storage.js";
describe("storage safety", () => {
  it("keeps business data out of localStorage", () => { expect(COLLECTIONS).toEqual(["products", "sales", "customers", "installments", "debts", "purchases", "expenses", "logs"]); });
  it("removes legacy oversized keys without quota writes", () => { const values = { xurma_products: "[large]", lang: "ku", theme: "dark" }; const storage = { get length() { return Object.keys(values).length; }, key: (i) => Object.keys(values)[i], removeItem: (key) => delete values[key] }; expect(migrateLegacyStorage(storage).removed).toBe(1); expect(values.lang).toBe("ku"); });
});
