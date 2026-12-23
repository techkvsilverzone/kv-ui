import { describe, expect, it } from 'vitest';
import { schemeAmountError } from './EnrolSchemeDialog';
import type { SchemePlan } from '@/services/schemePlan';

const plan = (p: Partial<SchemePlan>) => ({ paymentMode: 'FIXED', monthlyAmounts: [], ...p }) as SchemePlan;

describe('schemeAmountError', () => {
  it('accepts only a listed amount on a fixed-amount plan', () => {
    expect(schemeAmountError(plan({ monthlyAmounts: [500, 1000] }), 1000)).toBeNull();
    expect(schemeAmountError(plan({ monthlyAmounts: [500, 1000] }), 700)).toBe('Pick a monthly amount');
  });
  it('needs a whole amount at or above the floor on an open-amount plan', () => {
    expect(schemeAmountError(plan({ minPaymentAmount: 500 }), 500)).toBeNull();
    expect(schemeAmountError(plan({ minPaymentAmount: 500 }), 499)).toMatch(/at least/);
    expect(schemeAmountError(plan({ minPaymentAmount: 500 }), 500.5)).toMatch(/at least/);
  });
  it('asks no amount on a flexible plan', () => {
    expect(schemeAmountError(plan({ paymentMode: 'FLEXIBLE' }), 0)).toBeNull();
  });
});
