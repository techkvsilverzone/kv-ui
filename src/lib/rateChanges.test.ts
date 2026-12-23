import { describe, expect, it } from 'vitest';
import { countRateChanges, daySummary } from './rateChanges';
import type { RateChange } from '@/services/admin';

const change = (id: string, metal: 'SILVER' | 'GOLD', date: string, changedAt: string, ratePerGram = 100): RateChange => ({
  id, metal, date, changedAt, ratePerGram, ratePerKg: ratePerGram * 1000, karat: metal === 'GOLD' ? 22 : null,
});

describe('rate change counts', () => {
  const rows = [
    change('3', 'SILVER', '2026-12-23', '2026-12-23T11:30:00.000Z'),
    change('2', 'SILVER', '2026-12-23', '2026-12-23T07:00:00.000Z'),
    change('1', 'SILVER', '2026-12-23', '2026-12-23T04:30:00.000Z'),
    change('4', 'GOLD', '2026-12-23', '2026-12-23T04:31:00.000Z'),
    change('5', 'SILVER', '2026-12-22', '2026-12-22T04:30:00.000Z'),
  ];

  it('numbers each save within its day and metal', () => {
    const counted = Object.fromEntries(countRateChanges(rows).map((r) => [r.id, `${r.changeNo} of ${r.changesThatDay}`]));
    expect(counted).toEqual({ '1': '1 of 3', '2': '2 of 3', '3': '3 of 3', '4': '1 of 1', '5': '1 of 1' });
  });

  it('summarises a day per metal with IST times', () => {
    expect(daySummary(rows, '2026-12-23')).toEqual([
      { metal: 'Silver', count: 3, times: ['10:00 am', '12:30 pm', '5:00 pm'] },
      { metal: 'Gold 22K', count: 1, times: ['10:01 am'] },
    ]);
  });
});
