import { api } from '../lib/api';
import { ApiError } from '../lib/api';
import type { Product } from '../context/CartContext';
import { normalizeOrder, type Order, type BuyerTaxId } from './order';
import type { NewProductPurchaseBill } from './purchase';
import type { User } from '../context/AuthContext';
import type { SavingsEnrollment, SavingsAdminUpdatePayload, SavingsPaymentMethod } from './savings';
import type { SchemePlan, SchemePlanInput } from './schemePlan';
import type { UserIdProof, IdProofVerificationStatus } from './idProof';

export interface OfflineSaleItem {
  product: string;
  quantity: number;
  /** Chosen size variant's weight, when the product has variants. */
  variantWeight?: string;
}

export interface OfflineSaleQuotePayload {
  items: OfflineSaleItem[];
  couponCode?: string;
  /** Bill without GST (the server then prices with gstPercent 0). */
  withoutGst?: boolean;
}

export interface OfflineSalePayload extends OfflineSaleQuotePayload {
  paymentMethod: 'cash' | 'upi' | 'card';
  saleLocation?: string;
  customer?: { name?: string; phone?: string; address?: string };
  /** PAN / GSTIN, required above ₹50,000. */
  buyer?: BuyerTaxId;
}

/** One saved silver/gold rate (rates can change several times a day). */
export interface RateChange {
  id: string;
  /** The rate's day, YYYY-MM-DD (IST). */
  date: string;
  metal: 'SILVER' | 'GOLD';
  karat: number | null;
  ratePerGram: number;
  ratePerKg: number;
  updatedBy?: string;
  /** When this value was saved. */
  changedAt: string;
}

export interface OfflineSaleQuote {
  items: { product: string; name: string; quantity: number; weight: number; unitPrice: number; totalPrice: number }[];
  subtotal: number;
  discount: number;
  couponCode: string | null;
  gstPercent: number;
  taxAmount: number;
  /** ESTIMATE when billed without GST. */
  billType?: 'INVOICE' | 'ESTIMATE';
  grandTotal: number;
}

export interface StoreConfig {
  theme: string;
  isDark: boolean;
  marqueeMessages?: string[];
}

export interface AdminStats {
  totalRevenue: number;
  totalOrders: number;
  totalProducts: number;
  totalCustomers: number;
  recentOrders: Order[];
  changes?: {
    revenue?: string;
    orders?: string;
    products?: string;
    customers?: string;
  };
}

export const adminService = {
  getStats: async (): Promise<AdminStats> => {
    const stats = await api.get<AdminStats>('/admin/stats');
    return { ...stats, recentOrders: (stats.recentOrders ?? []).map(normalizeOrder) };
  },

  /** Owner (2026-12-23): add a customer at the shop (email optional; they sign in with a mobile code). */
  addCustomer: async (payload: { name: string; phone: string; email?: string }): Promise<User> => {
    const u = await api.post<User>('/admin/customers', payload);
    return { ...u, id: u.id || (u as any)._id || '' };
  },

  getAllUsers: async (): Promise<User[]> => {
    const users = await api.get<User[]>('/admin/users');
    return users.map(u => ({ ...u, id: u.id || (u as any)._id || '' }));
  },

  getAllOrders: async (): Promise<Order[]> => {
    const orders = await api.get<Order[]>('/admin/orders');
    return orders.map(normalizeOrder);
  },

  /** Owner (2026-12-23): open a scheme for an existing customer at the shop (no customer code). */
  enrollCustomerInScheme: async (
    customerId: string,
    payload: { schemeType: SchemePlan['type']; monthlyAmount: number; holderName: string },
  ): Promise<SavingsEnrollment> => {
    return api.post<SavingsEnrollment>(`/admin/users/${customerId}/savings/enroll`, payload);
  },

  getAllSavingsSchemes: async (): Promise<SavingsEnrollment[]> => {
    return api.get<SavingsEnrollment[]>('/admin/savings');
  },

  /** Admin-only passbook correction — staff cannot call this (backend enforces `admin`, not `adminOrStaff`). */
  updateSavingsScheme: async (id: string, payload: SavingsAdminUpdatePayload): Promise<SavingsEnrollment> => {
    return api.put<SavingsEnrollment>(`/admin/savings/${id}`, payload);
  },

  /** Admin-only passbook deletion — staff cannot call this. */
  deleteSavingsScheme: async (id: string): Promise<void> => {
    return api.delete<void>(`/admin/savings/${id}`);
  },

  /** Manual/offline collection entry (cash payment, correction, legacy migration). Staff and
   * admin can both call this. `materialRate` optionally overrides the live rate for the
   * scheme's metal. */
  recordSavingsPayment: async (
    id: string,
    payload: { amount: number; materialRate?: number; method?: Exclude<SavingsPaymentMethod, 'ONLINE'>; reference?: string },
  ): Promise<SavingsEnrollment> => {
    return api.post<SavingsEnrollment>(`/admin/savings/${id}/pay`, payload);
  },

  /** Admin-only correction of a single ledger row. Staff cannot call this. */
  updateSavingsPaymentRow: async (
    id: string,
    index: number,
    patch: { amount?: number; materialRate?: number; devidentAmount?: number; devidentMaterialRate?: number; paidAt?: string },
  ): Promise<SavingsEnrollment> => {
    return api.put<SavingsEnrollment>(`/admin/savings/${id}/payments/${index}`, patch);
  },

  /** Admin-only removal of an erroneous ledger row. Staff cannot call this. */
  deleteSavingsPaymentRow: async (id: string, index: number): Promise<SavingsEnrollment> => {
    return api.delete<SavingsEnrollment>(`/admin/savings/${id}/payments/${index}`);
  },

  /** Admin-only early-exit cancellation — computes the card-rule-6 forfeit/redeemable split. */
  cancelSavingsScheme: async (
    id: string,
    payload: { giftsValueDeducted?: number; note?: string },
  ): Promise<SavingsEnrollment> => {
    return api.post<SavingsEnrollment>(`/admin/savings/${id}/cancel`, payload);
  },

  /** Admin-only: compute a Diwali scheme's redemption payout (gold value/grams, silver value,
   * gifts value) from today's rates — requires the scheme to have completed all installments. */
  computeSavingsRedemption: async (id: string): Promise<SavingsEnrollment> => {
    return api.post<SavingsEnrollment>(`/admin/savings/${id}/redemption/compute`, {});
  },

  /** Item 2 — KYC review queue (admin + staff, mirrors the return-video reconciliation queue).
   * Omit `status` to list every submission. */
  getIdProofs: async (status?: IdProofVerificationStatus): Promise<UserIdProof[]> => {
    return api.get<UserIdProof[]>(`/admin/id-proofs${status ? `?status=${status}` : ''}`);
  },

  verifyIdProof: async (
    id: string,
    payload: { status: 'Verified' | 'Rejected'; rejectionReason?: string },
  ): Promise<UserIdProof> => {
    return api.put<UserIdProof>(`/admin/id-proofs/${id}/verify`, payload);
  },

  /** Admin catalog of scheme plans (Gold Purchase Plan, Silver Purchase Plan, Diwali, etc). */
  getAllSchemePlans: async (): Promise<SchemePlan[]> => {
    const res = await api.get<{ status?: string; data?: SchemePlan[] } | SchemePlan[]>('/admin/scheme-plans');
    return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
  },

  createSchemePlan: async (payload: SchemePlanInput): Promise<SchemePlan> => {
    const res = await api.post<{ status?: string; data?: SchemePlan } | SchemePlan>('/admin/scheme-plans', payload);
    return (res as { data?: SchemePlan })?.data ?? (res as SchemePlan);
  },

  updateSchemePlan: async (id: string, payload: Partial<SchemePlanInput>): Promise<SchemePlan> => {
    const res = await api.put<{ status?: string; data?: SchemePlan } | SchemePlan>(`/admin/scheme-plans/${id}`, payload);
    return (res as { data?: SchemePlan })?.data ?? (res as SchemePlan);
  },

  deleteSchemePlan: async (id: string): Promise<void> => {
    await api.delete(`/admin/scheme-plans/${id}`);
  },

  /** With `purchaseBill` (admin only), the opening `quantity` is recorded as bought on that bill. */
  createProduct: async (
    productData: Omit<Product, 'id'> & { quantity?: number; purchaseBill?: NewProductPurchaseBill },
  ): Promise<Product & { purchaseBillError?: string }> => {
    return api.post<Product & { purchaseBillError?: string }>('/admin/products', productData);
  },

  updateProduct: async (id: string, productData: Partial<Product>): Promise<Product> => {
    return api.put<Product>(`/admin/products/${id}`, productData);
  },

  deleteProduct: async (id: string): Promise<void> => {
    return api.delete<void>(`/admin/products/${id}`);
  },

  updateOrderStatus: async (id: string, status: string): Promise<Order> => {
    return normalizeOrder(await api.put<Order>(`/admin/orders/${id}/status`, { status }));
  },

  /** Every rate save in the last `days` days, newest first. */
  getRateChanges: async (days = 90): Promise<RateChange[]> => {
    return api.get<RateChange[]>(`/admin/rate-changes?days=${days}`);
  },

  /** Server-priced totals for the In-store Sale screen (live rate, coupon, GST, no delivery). Saves nothing. */
  quoteOfflineSale: async (payload: OfflineSaleQuotePayload): Promise<OfflineSaleQuote> => {
    return api.post<OfflineSaleQuote>('/admin/offline-sales/quote', payload);
  },

  /** Records an in-store / stall sale (admin or staff): reduces stock and returns the invoiced order. */
  createOfflineSale: async (payload: OfflineSalePayload): Promise<Order> => {
    return normalizeOrder(await api.post<Order>('/admin/offline-sales', payload));
  },

  deleteUser: async (id: string): Promise<void> => {
    return api.delete<void>(`/admin/users/${id}`);
  },

  updateUser: async (id: string, data: Partial<Pick<User, 'name' | 'phone' | 'city' | 'isAdmin' | 'referredByPhone'>>): Promise<User> => {
    return api.put<User>(`/admin/users/${id}`, data);
  },

  getStoreConfig: async (): Promise<StoreConfig> => {
    return api.get<StoreConfig>('/admin/store-config');
  },

  updateStoreConfig: async (config: StoreConfig): Promise<void> => {
    try {
      await api.put<void>('/admin/store-config', config);
    } catch (error) {
      if (error instanceof ApiError && (error.statusCode === 404 || error.statusCode === 405)) {
        await api.post<void>('/admin/store-config', config);
        return;
      }
      throw error;
    }
  },

  /** Send a WhatsApp broadcast (festival promotions etc.) to all registered customers. */
  sendWhatsAppBroadcast: async (
    message: string,
  ): Promise<{ recipients: number; sent: number; failed: number }> => {
    const res = await api.post<{ status?: string; data?: { recipients: number; sent: number; failed: number } }>(
      '/admin/whatsapp/broadcast',
      { message },
    );
    return res.data ?? { recipients: 0, sent: 0, failed: 0 };
  },
};
