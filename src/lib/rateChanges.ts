import type { RateChange } from '@/services/admin';

export interface CountedRateChange extends RateChange {
  /** 1 for the day's first save of this metal, 2 for the next… */
  changeNo: number;
  /** How many times this metal's rate was saved for that day. */
  changesThatDay: number;
}

const dayKey = (r: RateChange) => `${r.date}|${r.metal}|${r.karat ?? ''}`;

/** Numbers each save within its day and metal, so the table reads "2 of 3" for the second of three updates. */
export function countRateChanges(changes: RateChange[]): CountedRateChange[] {
  const groups = new Map<string, RateChange[]>();
  for (const c of changes) groups.set(dayKey(c), [...(groups.get(dayKey(c)) ?? []), c]);
  const order = new Map<RateChange, number>();
  for (const list of groups.values()) {
    [...list].sort((a, b) => a.changedAt.localeCompare(b.changedAt)).forEach((c, i) => order.set(c, i + 1));
  }
  return changes.map((c) => ({ ...c, changeNo: order.get(c) ?? 1, changesThatDay: groups.get(dayKey(c))?.length ?? 1 }));
}

/** One line per metal for a day: how often it changed, with the times. */
export function daySummary(changes: RateChange[], day: string): { metal: string; count: number; times: string[] }[] {
  const ofDay = changes.filter((c) => c.date === day).sort((a, b) => a.changedAt.localeCompare(b.changedAt));
  const byMetal = new Map<string, string[]>();
  for (const c of ofDay) {
    const label = c.metal === 'GOLD' ? `Gold ${c.karat ?? 22}K` : 'Silver';
    const time = new Date(c.changedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
    byMetal.set(label, [...(byMetal.get(label) ?? []), time]);
  }
  return [...byMetal.entries()].map(([metal, times]) => ({ metal, count: times.length, times }));
}
