import { describe, expect, it } from "vitest";
import { outstandingDebt, outstandingInstallment, saleProfit } from "../src/core/accounting.js";
describe("accounting", () => {
  it("calculates profit from sale lines", () => { expect(saleProfit({ items: [{ quantity: 2, unitPrice: 10, costPrice: 6 }] })).toBe(8); });
  it("calculates debt and installment balances", () => { expect(outstandingDebt({ amount: 100, paid: 35 })).toBe(65); expect(outstandingInstallment({ total: 200, paidAmount: 80 })).toBe(120); });
});
