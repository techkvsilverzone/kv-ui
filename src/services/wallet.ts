import { api } from '../lib/api';

export type WalletKind = 'JOINING_BONUS' | 'REFERRAL' | 'ORDER' | 'ADJUSTMENT';

export interface WalletTransaction {
  _id: string;
  /** + credit, − spent */
  amount: number;
  kind: WalletKind;
  note: string;
  orderId: string | null;
  createdAt: string;
}

export interface Wallet {
  balance: number;
  transactions: WalletTransaction[];
}

/** Admin Settings → Wallet rewards (kv-api reward_config). */
export interface RewardConfig {
  referralEnabled: boolean;
  referralAmount: number;
  joiningBonusEnabled: boolean;
  joiningBonusAmount: number;
}

export const WALLET_KIND_LABELS: Record<WalletKind, string> = {
  JOINING_BONUS: 'Welcome bonus',
  REFERRAL: 'Referral reward',
  ORDER: 'Spent on an order',
  ADJUSTMENT: 'Adjustment by KV Silver Zone',
};

export const walletService = {
  getMyWallet: () => api.get<Wallet>('/users/me/wallet'),
  /** Public: which rewards are on, for the sign-up and refer-a-friend copy. */
  getRewardConfig: () => api.get<RewardConfig>('/public/rewards-config'),

  adminGetRewardConfig: () => api.get<RewardConfig>('/admin/rewards-config'),
  adminSaveRewardConfig: (config: RewardConfig) => api.put<RewardConfig>('/admin/rewards-config', config),
  adminGetBalances: () => api.get<Record<string, number>>('/admin/wallets'),
  adminGetWallet: (userId: string) => api.get<Wallet>(`/admin/users/${userId}/wallet`),
  adminAdjust: (userId: string, amount: number, note: string) =>
    api.post<Wallet>(`/admin/users/${userId}/wallet/adjust`, { amount, note }),
};
