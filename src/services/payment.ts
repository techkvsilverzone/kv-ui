import { api } from '../lib/api';
import type { BuyerTaxId } from './order';

export interface RazorpayOrderPayload {
  /** Server prices the order from these line items; no client amount is trusted. */
  items: Array<{
    product: string;
    quantity: number;
    isGiftVoucher?: boolean;
    giftVoucherId?: string;
    /** Selected size/weight variant (e.g. "200g") — overrides the product's base weight server-side. */
    weight?: string;
  }>;
  couponCode?: string;
  pincode?: string;
  /** Full shipping address — drives the zone delivery charge. Send this (not just pincode) so the
   * create-order amount already includes delivery, matching what /payments/verify recomputes. */
  shippingAddress?: {
    firstName?: string;
    lastName?: string;
    address?: string;
    city?: string;
    state?: string;
    pincode?: string;
    phone?: string;
  };
  /** Spend the wallet balance (the server caps it, leaving at least ₹1 to pay online). */
  useWallet?: boolean;
  /** PAN / GSTIN, required above ₹50,000. */
  buyer?: BuyerTaxId;
}

export interface RazorpayOrderBreakdown {
  subtotal?: number;
  taxAmount?: number;
  discount?: number;
  couponCode?: string | null;
  gstPercent?: number;
  deliveryFee?: number;
  grandTotal?: number;
  walletBalance?: number;
  /** Wallet money applied to this order. */
  walletAmount?: number;
  /** What Razorpay will charge: grandTotal − walletAmount. */
  amountPayable?: number;
}

export interface RazorpayOrder {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
  /** Server-computed amounts for display only. */
  breakdown?: RazorpayOrderBreakdown;
}

export interface PaymentVerificationPayload {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  orderData: {
    items: Array<{
      product: string;
      name: string;
      price: number;
      quantity: number;
      image: string;
      isGiftVoucher?: boolean;
      giftVoucherId?: string;
      /** Selected size/weight variant (e.g. "200g") — overrides the product's base weight server-side. */
      weight?: string;
    }>;
    shippingAddress: {
      firstName: string;
      lastName: string;
      address: string;
      city: string;
      state: string;
      pincode: string;
      phone: string;
    };
    paymentMethod: string;
    totalAmount: number;
    couponCode?: string;
    useWallet?: boolean;
    buyer?: BuyerTaxId;
  };
}

export interface PaymentVerificationResponse {
  success: boolean;
  orderId: string;
  message: string;
}

export const paymentService = {
  createRazorpayOrder: async (payload: RazorpayOrderPayload): Promise<RazorpayOrder> => {
    return api.post<RazorpayOrder>('/payments/create-order', payload);
  },

  verifyPayment: async (payload: PaymentVerificationPayload): Promise<PaymentVerificationResponse> => {
    return api.post<PaymentVerificationResponse>('/payments/verify', payload);
  },
};
