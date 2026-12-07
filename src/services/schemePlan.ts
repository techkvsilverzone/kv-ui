import { api } from '../lib/api';

export type SchemeType = 'GOLD_11_1' | 'SILVER_11_1' | 'DIWALI' | 'GOLD_INCOME' | 'SILVER_DEPOSIT' | 'SILVER_SMART' | 'GOLD_SMART';
export type SchemeMetal = 'GOLD' | 'SILVER';
/** FIXED = one monthly amount, paid once per calendar month: one of `monthlyAmounts`, or (when
 * that list is empty) any whole amount >= `minPaymentAmount`. FLEXIBLE = the KV Silver/Gold Smart
 * Plans — pay any amount >= `minPaymentAmount`, any number of times, within `durationMonths`. */
export type SchemePaymentMode = 'FIXED' | 'FLEXIBLE';

export interface SchemeHamper {
  /** Hallmark purity of the gold portion of the payout, e.g. "916". Gold is a fixed ₹ VALUE
   * (see SchemePlan — computed at redemption from totalPaid + 1 bonus month, minus giftsValue
   * and the silver coin's value), not a fixed weight. */
  goldCoinPurity?: string;
  /** Fixed weight of the silver coin in the hamper — its ₹ value floats with the rate. */
  silverCoinGrams?: number;
  /** ₹ cost of the fixed gift package (crackers, sweets/savories, gifts) — flat per plan. */
  giftsValue?: number;
  gifts?: string[];
}

/** One denomination; Deepavali tiers carry a fixed gold ₹ value, silver grams and a poster. */
export interface SchemeTier {
  amount: number;
  goldValue?: number | null;
  silverGrams?: number | null;
  imageUrl?: string | null;
}

/** FIXED plan with no published amounts: the customer types their own whole monthly amount. */
export const isOpenAmountPlan = (plan?: SchemePlan) =>
  !!plan && plan.paymentMode !== 'FLEXIBLE' && plan.monthlyAmounts.length === 0;

export const DEFAULT_OPEN_AMOUNT_MIN = 1000;

export interface SchemePlan {
  _id: string;
  type: SchemeType;
  name: string;
  description?: string;
  isActive: boolean;
  metal?: SchemeMetal;
  durationMonths: number;
  bonusMonths: number;
  paymentMode: SchemePaymentMode;
  /** FIXED plans: the published amounts (empty = customer picks any whole amount >= min). */
  monthlyAmounts: number[];
  /** The same amounts with tier details (Deepavali). */
  tiers?: SchemeTier[];
  /** Floor for a FLEXIBLE payment, or for an open-amount FIXED plan's monthly amount. */
  minPaymentAmount?: number;
  /** FLEXIBLE plans: bonus % of the amount paid, by the scheme month (1, 2, …) it is paid in. */
  monthlyInterestPercent?: number[];
  passbookPrefix: string;
  paymentDueDayOfMonth: number;
  earlyExitPenaltyPercent: number;
  maxConsecutiveMissedMonths?: number;
  redemptionMode: 'GOODS_ONLY' | 'CASH_ALLOWED';
  hamper?: SchemeHamper;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export type SchemePlanInput = Partial<Omit<SchemePlan, '_id' | 'createdAt' | 'updatedAt'>> & {
  type: SchemeType;
};

interface SchemePlansResponse {
  status?: string;
  data?: SchemePlan[];
}

export const schemePlanService = {
  /** Public storefront catalog — active plans only. */
  getPlans: async (): Promise<SchemePlan[]> => {
    const res = await api.get<SchemePlansResponse | SchemePlan[]>('/scheme-plans');
    return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
  },

  /** Admin catalog — includes inactive/draft plans. */
  getAllPlans: async (): Promise<SchemePlan[]> => {
    const res = await api.get<SchemePlansResponse | SchemePlan[]>('/admin/scheme-plans');
    return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
  },

  createPlan: async (payload: SchemePlanInput): Promise<SchemePlan> => {
    const res = await api.post<{ status?: string; data?: SchemePlan } | SchemePlan>('/admin/scheme-plans', payload);
    return (res as { data?: SchemePlan })?.data ?? (res as SchemePlan);
  },

  updatePlan: async (id: string, payload: Partial<SchemePlanInput>): Promise<SchemePlan> => {
    const res = await api.put<{ status?: string; data?: SchemePlan } | SchemePlan>(`/admin/scheme-plans/${id}`, payload);
    return (res as { data?: SchemePlan })?.data ?? (res as SchemePlan);
  },

  deletePlan: async (id: string): Promise<void> => {
    await api.delete(`/admin/scheme-plans/${id}`);
  },
};
