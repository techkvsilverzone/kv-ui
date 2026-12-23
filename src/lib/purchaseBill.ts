/** The admin purchase-bill form: one line per item bought. Totals mirror kv-api PurchaseService. */
export interface PurchaseLineForm {
  productId: string;
  description: string;
  quantity: string;
  weight: string;
  ratePerGram: string;
  amount: string;
  gstPercent: string;
}

export const EMPTY_LINE: PurchaseLineForm = {
  productId: '', description: '', quantity: '1', weight: '', ratePerGram: '', amount: '', gstPercent: '3',
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export function lineTotals(lines: PurchaseLineForm[]) {
  const subtotal = round2(lines.reduce((s, l) => s + (Number(l.amount) || 0), 0));
  const taxAmount = round2(lines.reduce((s, l) => s + round2(((Number(l.amount) || 0) * (Number(l.gstPercent) || 0)) / 100), 0));
  return { subtotal, taxAmount, total: round2(subtotal + taxAmount) };
}

/** First problem with a line, or null. Same rules as the server. */
export function lineError(l: PurchaseLineForm): string | null {
  if (!l.productId && !l.description.trim()) return 'pick a product or describe the item';
  const q = Number(l.quantity);
  if (!Number.isInteger(q) || q < 1) return 'quantity must be a whole number of at least 1';
  if (l.amount.trim() === '' || !(Number(l.amount) >= 0)) return 'enter the amount (before GST)';
  const g = Number(l.gstPercent);
  if (!(g >= 0 && g <= 28)) return 'GST % must be between 0 and 28';
  return null;
}
