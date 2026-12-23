import { describe, expect, it } from 'vitest';
import { EMPTY_LINE, lineError, lineTotals } from './purchaseBill';

describe('purchase bill form', () => {
  it('adds GST per line like the server', () => {
    expect(lineTotals([
      { ...EMPTY_LINE, amount: '10000', gstPercent: '3' },
      { ...EMPTY_LINE, amount: '333.33', gstPercent: '5' },
    ])).toEqual({ subtotal: 10333.33, taxAmount: 316.67, total: 10650 });
  });

  it('flags lines the server would refuse', () => {
    expect(lineError({ ...EMPTY_LINE, amount: '100' })).toMatch(/product or describe/);
    expect(lineError({ ...EMPTY_LINE, description: 'Anklets', quantity: '1.5', amount: '100' })).toMatch(/whole number/);
    expect(lineError({ ...EMPTY_LINE, description: 'Anklets', amount: '' })).toMatch(/amount/);
    expect(lineError({ ...EMPTY_LINE, description: 'Anklets', amount: '100', gstPercent: '30' })).toMatch(/GST/);
    expect(lineError({ ...EMPTY_LINE, productId: '7', amount: '100' })).toBeNull();
  });
});
