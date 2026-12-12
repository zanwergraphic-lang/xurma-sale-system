export const money = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
export const lineTotal = (line) => money(line.quantity ?? 1) * money(line.unitPrice ?? line.price);
export const saleProfit = (sale) => money(sale.total ?? (sale.items || []).reduce((sum, item) => sum + lineTotal(item), 0)) - money(sale.costTotal ?? (sale.items || []).reduce((sum, item) => sum + money(item.quantity ?? 1) * money(item.costPrice), 0));
export const outstandingDebt = (debt) => Math.max(0, money(debt.total ?? debt.amount) - money(debt.paid ?? debt.paidAmount));
export const outstandingInstallment = (item) => Math.max(0, money(item.total ?? item.amount) - money(item.paid ?? item.paidAmount));

const parseScaled = (value, scale) => {
  const normalized = String(value ?? "0").replace(/,/g, "").trim();
  if (!normalized) return 0n;
  const sign = normalized.startsWith("-") ? -1n : 1n;
  const unsigned = normalized.replace(/^[+-]/, "");
  const [whole, fraction = ""] = unsigned.split(".");
  const digits = fraction.slice(0, scale).padEnd(scale, "0");
  const factor = BigInt(10) ** BigInt(scale);
  const wholeMinor = BigInt(whole || "0") * factor;
  const fractionMinor = digits ? BigInt(digits) : 0n;
  return sign * (wholeMinor + fractionMinor);
};

export const toIqdMinor = (value) => parseScaled(value, 0);
export const toUsdMinor = (value) => parseScaled(value, 2);
export const addMinor = (left, right) => BigInt(left || 0n) + BigInt(right || 0n);
export const subtractMinor = (left, right) => BigInt(left || 0n) - BigInt(right || 0n);
export const minorToNumber = (minor, scale = 0) => {
  const value = BigInt(minor || 0n);
  if (scale === 0) return Number(value);
  const factor = 10n ** BigInt(scale);
  const sign = value < 0n ? "-" : "";
  const absolute = value < 0n ? -value : value;
  return Number(`${sign}${absolute / factor}.${String(absolute % factor).padStart(scale, "0")}`);
};
export const multiplyMinor = (quantity, unitMinor) =>
  BigInt(quantity || 0) * BigInt(unitMinor || 0);
export const exchangeSnapshot = (settings, currency = "IQD") => ({
  currency,
  displayCurrency: settings?.displayCurrency === "USD" ? "USD" : "IQD",
  exchangeRateIqdPerUsd: Number(settings?.exchangeRateIqdPerUsd) > 0
    ? String(Number(settings.exchangeRateIqdPerUsd))
    : "1"
});
