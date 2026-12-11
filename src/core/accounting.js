export const money = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
export const lineTotal = (line) => money(line.quantity ?? 1) * money(line.unitPrice ?? line.price);
export const saleProfit = (sale) => money(sale.total ?? (sale.items || []).reduce((sum, item) => sum + lineTotal(item), 0)) - money(sale.costTotal ?? (sale.items || []).reduce((sum, item) => sum + money(item.quantity ?? 1) * money(item.costPrice), 0));
export const outstandingDebt = (debt) => Math.max(0, money(debt.total ?? debt.amount) - money(debt.paid ?? debt.paidAmount));
export const outstandingInstallment = (item) => Math.max(0, money(item.total ?? item.amount) - money(item.paid ?? item.paidAmount));
