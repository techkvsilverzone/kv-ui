import { api } from '../lib/api';

export interface Supplier {
  _id: string;
  name: string;
  gstin: string | null;
  phone: string | null;
  address: string | null;
  billCount?: number;
  totalPurchased?: number;
}

export interface PurchaseBillItem {
  _id: string;
  productId: string | null;
  productName: string | null;
  description: string;
  quantity: number;
  weight: number;
  ratePerGram: number;
  /** Taxable value before GST. */
  amount: number;
  gstPercent: number;
  gstAmount: number;
}

export interface PurchaseBill {
  _id: string;
  supplier: Supplier;
  billNumber: string;
  /** YYYY-MM-DD */
  billDate: string;
  subtotal: number;
  taxAmount: number;
  total: number;
  paymentStatus: 'PAID' | 'UNPAID';
  notes: string | null;
  createdByName: string | null;
  createdAt: string | null;
  items: PurchaseBillItem[];
}

export interface PurchaseBillInput {
  supplier: { name: string; gstin?: string; phone?: string; address?: string };
  billNumber: string;
  billDate: string;
  paymentStatus: 'PAID' | 'UNPAID';
  notes?: string;
  items: {
    productId?: string;
    description?: string;
    quantity: number;
    weight?: number;
    ratePerGram?: number;
    amount: number;
    gstPercent: number;
  }[];
}

/** The purchase bill sent with a new product: its opening stock came on this bill. */
export interface NewProductPurchaseBill {
  supplierName: string;
  billNumber: string;
  billDate: string;
  amount: number;
  gstPercent: number;
  ratePerGram?: number;
  weight?: number;
}

/** Admin only: supplier bills; recording one adds its lines' quantities to stock. */
export const purchaseService = {
  list: (filters: { from?: string; to?: string; supplierId?: string } = {}) => {
    const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v) as [string, string][]).toString();
    return api.get<PurchaseBill[]>(`/admin/purchases${qs ? `?${qs}` : ''}`);
  },
  get: (id: string) => api.get<PurchaseBill>(`/admin/purchases/${id}`),
  create: (bill: PurchaseBillInput) => api.post<PurchaseBill>('/admin/purchases', bill),
  update: (id: string, patch: { paymentStatus?: 'PAID' | 'UNPAID'; notes?: string }) =>
    api.put<PurchaseBill>(`/admin/purchases/${id}`, patch),
  suppliers: () => api.get<Supplier[]>('/admin/suppliers'),
};
