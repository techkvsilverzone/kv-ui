import { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { CreditCard, Shield, CheckCircle, Tag, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useCart } from '@/context/CartContext';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { paymentService, type RazorpayOrder } from '@/services/payment';
import { couponService } from '@/services/coupon';
import { pricingConfigService, DEFAULT_PRICING_CONFIG } from '@/services/pricingConfig';
import {
  deliveryConfigService,
  DEFAULT_DELIVERY_CONFIG,
  getDeliveryCharge,
} from '@/services/deliveryConfig';
import { addressService, type Address } from '@/services/address';
import { computeOrderSummary } from '@/lib/pricing';
import { ApiError } from '@/lib/api';
import { validateForm, shippingAddressSchema } from '@/lib/validation';
import { loadRazorpayScript } from '@/lib/razorpay';
import Seo from '@/components/Seo';
import BuyerTaxIdFields from '@/components/BuyerTaxIdFields';
import { BUYER_ID_THRESHOLD, EMPTY_BUYER, buyerTaxIdErrors, toBuyerPayload, type BuyerTaxIdForm } from '@/lib/buyerTaxId';
import { walletService } from '@/services/wallet';

const SAVED_ADDRESS_KEY = 'kv-silver-address';

const emptyAddress = {
  firstName: '',
  lastName: '',
  address: '',
  city: '',
  state: '',
  pincode: '',
  phone: '',
};

type ShippingAddress = typeof emptyAddress;

const loadSavedAddress = (): ShippingAddress | null => {
  try {
    const raw = localStorage.getItem(SAVED_ADDRESS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return { ...emptyAddress, ...parsed };
  } catch {
    return null;
  }
};

const Payment = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { totalPrice, taxableTotal, clearCart, items } = useCart();
  const { user, isAuthenticated } = useAuth();
  const { toast } = useToast();
  const [isProcessing, setIsProcessing] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [isCouponLoading, setIsCouponLoading] = useState(false);
  const savedAddress = loadSavedAddress();
  const [address, setAddress] = useState<ShippingAddress>(savedAddress ?? emptyAddress);
  const [saveAddress, setSaveAddress] = useState(true);
  const [addressTouched, setAddressTouched] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // Server quote from create-order, shown for confirmation before Razorpay opens.
  const [quote, setQuote] = useState<RazorpayOrder | null>(null);
  const [useWallet, setUseWallet] = useState(true);
  const [buyer, setBuyer] = useState<BuyerTaxIdForm>(EMPTY_BUYER);
  const [buyerErrors, setBuyerErrors] = useState<Partial<Record<keyof BuyerTaxIdForm, string>>>({});

  const { data: wallet } = useQuery({
    queryKey: ['my-wallet'],
    queryFn: walletService.getMyWallet,
    enabled: isAuthenticated,
  });
  const walletBalance = wallet?.balance ?? 0;

  // Account-bound address book (server). Falls back to the localStorage prefill for guests.
  const { data: savedAddresses = [] } = useQuery({
    queryKey: ['my-addresses'],
    queryFn: addressService.getAddresses,
    enabled: isAuthenticated,
  });

  const toShipping = (a: Address): ShippingAddress => ({
    firstName: a.firstName ?? '',
    lastName: a.lastName ?? '',
    address: a.address ?? '',
    city: a.city ?? '',
    state: a.state ?? '',
    pincode: a.pincode ?? '',
    phone: a.phone ?? '',
  });

  // Prefill from the default (or first) saved address, unless the user has edited the form.
  useEffect(() => {
    if (addressTouched || savedAddresses.length === 0) return;
    const def = savedAddresses.find((a) => a.isDefault) ?? savedAddresses[0];
    if (def) setAddress(toShipping(def));
  }, [savedAddresses, addressTouched]);

  const selectSavedAddress = (a: Address) => {
    setAddress(toShipping(a));
    setAddressTouched(true);
    setErrors({});
  };

  const persistAddress = async () => {
    try {
      if (saveAddress) {
        localStorage.setItem(SAVED_ADDRESS_KEY, JSON.stringify(address));
      } else {
        localStorage.removeItem(SAVED_ADDRESS_KEY);
      }
    } catch {
      /* ignore storage failures */
    }

    // Authenticated users get an account-bound copy too (skip exact duplicates).
    if (isAuthenticated && saveAddress) {
      const isDuplicate = savedAddresses.some(
        (a) => a.address === address.address && a.pincode === address.pincode && a.phone === address.phone,
      );
      if (!isDuplicate) {
        try {
          await addressService.createAddress({ ...address });
          queryClient.invalidateQueries({ queryKey: ['my-addresses'] });
        } catch {
          /* non-blocking — the order is already placed */
        }
      }
    }
  };

  const handleAddressChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setAddress({ ...address, [e.target.id]: e.target.value });
    setAddressTouched(true);
    if (errors[e.target.id]) setErrors((prev) => ({ ...prev, [e.target.id]: '' }));
  };

  const formatPrice = (price: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(price);
  };

  const { data: pricingConfig = DEFAULT_PRICING_CONFIG } = useQuery({
    queryKey: ['pricing-config'],
    queryFn: pricingConfigService.getPricingConfig,
    staleTime: 10 * 60_000,
  });

  const { data: deliveryConfig = DEFAULT_DELIVERY_CONFIG } = useQuery({
    queryKey: ['delivery-config'],
    queryFn: deliveryConfigService.getDeliveryConfig,
    staleTime: 10 * 60_000,
  });

  // Delivery is zone-based on the destination; only known once a city/state is entered.
  const hasDestination = !!(address.city || address.state);
  const deliveryCharge = hasDestination ? getDeliveryCharge(deliveryConfig, address) : 0;

  // Display only — the server computes the authoritative total at /payments/create-order.
  // Order of operations: discount first → GST on the discounted (taxable) subtotal → delivery last.
  const summary = computeOrderSummary({
    subtotal: totalPrice,
    taxableSubtotal: taxableTotal,
    discount: couponDiscount,
    gstPercent: pricingConfig.gstPercent,
    deliveryCharge,
  });
  const subtotal = summary.subtotal;
  const totalWithTax = summary.total;
  // Display estimate; the server applies the wallet (leaving at least ₹1 for Razorpay).
  const walletEstimate = useWallet && walletBalance > 0 ? Math.max(0, Math.min(walletBalance, totalWithTax - 1)) : 0;
  const needsBuyerId = totalWithTax > BUYER_ID_THRESHOLD;

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) return;
    setIsCouponLoading(true);
    try {
      const result = await couponService.applyCoupon({
        code: couponCode.trim().toUpperCase(),
        orderAmount: subtotal,
      });
      if (result.valid) {
        setCouponDiscount(result.discount);
        setAppliedCoupon(couponCode.trim().toUpperCase());
        toast({ title: 'Coupon Applied', description: result.message });
      } else {
        toast({ title: 'Invalid Coupon', description: result.message, variant: 'destructive' });
      }
    } catch (error) {
      toast({
        title: 'Coupon Error',
        description: error instanceof ApiError ? error.message : 'Unable to apply coupon.',
        variant: 'destructive',
      });
    } finally {
      setIsCouponLoading(false);
    }
  };

  const removeCoupon = () => {
    setCouponDiscount(0);
    setAppliedCoupon('');
    setCouponCode('');
  };

  // Step 1: get the server-priced quote; the confirm dialog shows it before any charge.
  const requestQuote = async () => {
    const loaded = await loadRazorpayScript();
    if (!loaded) {
      toast({ title: 'Payment Error', description: 'Failed to load payment gateway.', variant: 'destructive' });
      return;
    }

    try {
      // Create order on backend. The server prices it from the line items + coupon;
      // no client-computed amount is sent or trusted.
      const razorpayOrder = await paymentService.createRazorpayOrder({
        items: items.map((item) => ({
          product: item.id,
          quantity: item.quantity,
          // Selected size/weight variant — lets the server price this line at the same
          // weight the customer was shown, instead of falling back to the base product weight.
          weight: item.weight || undefined,
          ...(item.isGiftVoucher ? { isGiftVoucher: true, giftVoucherId: item.giftVoucherId || item.id } : {}),
        })),
        couponCode: appliedCoupon || undefined,
        pincode: address.pincode || undefined,
        // Full address (not just pincode) so the initial order amount already
        // includes the zone delivery charge — must match what /verify recomputes.
        shippingAddress: address,
        useWallet: useWallet && walletBalance > 0,
        buyer: toBuyerPayload(buyer),
      });
      setQuote(razorpayOrder);
    } catch (error) {
      toast({
        title: 'Payment Failed',
        description: error instanceof ApiError ? error.message : 'Could not initiate payment.',
        variant: 'destructive',
      });
    }
  };

  // Step 2: the customer confirmed the server total — open Razorpay for that order.
  const openCheckout = (razorpayOrder: RazorpayOrder) => {
    setIsProcessing(true);
    try {
      const options = {
        key: import.meta.env.VITE_RAZORPAY_KEY_ID,
        amount: razorpayOrder.amount,
        currency: razorpayOrder.currency,
        name: 'KV Silver Zone',
        description: `Order payment - ${items.length} item(s)`,
        order_id: razorpayOrder.id,
        prefill: {
          name: `${address.firstName} ${address.lastName}`,
          email: user?.email || '',
          contact: address.phone,
        },
        theme: {
          color: '#1a1a1a',
        },
        handler: async (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          try {
            const verifyResult = await paymentService.verifyPayment({
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
              orderData: {
                items: items.map(item => ({
                  product: item.id,
                  name: item.name,
                  price: item.price,
                  quantity: item.quantity,
                  image: item.image,
                  weight: item.weight || undefined,
                  ...(item.isGiftVoucher ? { isGiftVoucher: true, giftVoucherId: item.giftVoucherId || item.id } : {}),
                })),
                shippingAddress: address,
                paymentMethod: 'razorpay',
                totalAmount: razorpayOrder.breakdown?.grandTotal ?? razorpayOrder.amount / 100,
                couponCode: appliedCoupon || undefined,
                useWallet: (razorpayOrder.breakdown?.walletAmount ?? 0) > 0,
                buyer: toBuyerPayload(buyer),
              },
            });

            if (verifyResult.success) {
              persistAddress();
              toast({ title: 'Payment Successful!', description: 'Your order has been placed.' });
              queryClient.invalidateQueries({ queryKey: ['my-wallet'] });
              clearCart();
              navigate(`/order/${verifyResult.orderId}`);
            }
          } catch {
            toast({ title: 'Verification Failed', description: 'Payment verification failed. Contact support.', variant: 'destructive' });
          }
        },
        modal: {
          ondismiss: () => {
            setIsProcessing(false);
          },
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch {
      toast({ title: 'Payment Failed', description: 'Could not initiate payment.', variant: 'destructive' });
      setIsProcessing(false);
    }
  };

  const handlePayment = async () => {
    const result = validateForm(shippingAddressSchema, address);
    if (!result.success) {
      setErrors(result.errors);
      toast({
        title: 'Missing Information',
        description: 'Please correct the highlighted shipping details.',
        variant: 'destructive',
      });
      return;
    }
    setErrors({});
    const idErrors = buyerTaxIdErrors(buyer, needsBuyerId);
    setBuyerErrors(idErrors);
    if (Object.keys(idErrors).length > 0) {
      toast({ title: 'PAN or GSTIN needed', description: Object.values(idErrors)[0], variant: 'destructive' });
      return;
    }

    setIsProcessing(true);
    await requestQuote();
    setIsProcessing(false);
  };

  const breakdown = quote?.breakdown;
  const quoteTotal = breakdown?.grandTotal ?? (quote ? quote.amount / 100 : 0);
  // What Razorpay charges: the total less any wallet money.
  const quotePayable = quote ? quote.amount / 100 : 0;

  if (items.length === 0) {
    navigate('/cart');
    return null;
  }

  return (
    <div className="min-h-screen pt-24 pb-16">
      <Seo title="Checkout" noindex />
      <div className="container mx-auto px-4">
        <h1 className="font-serif text-4xl font-bold text-foreground mb-8">
          Checkout
        </h1>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Payment Form */}
          <div className="lg:col-span-2 space-y-6">
            {/* Shipping Address */}
            <Card className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-serif text-xl font-semibold">Shipping Address</h2>
                {savedAddresses.length === 0 && savedAddress && (
                  <span className="text-xs text-muted-foreground">Prefilled from your last order</span>
                )}
              </div>

              {savedAddresses.length > 0 && (
                <div className="mb-5">
                  <p className="text-xs uppercase tracking-wider text-muted-foreground mb-2">Saved addresses</p>
                  <div className="flex flex-wrap gap-2">
                    {savedAddresses.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => selectSavedAddress(a)}
                        className="text-left text-xs border border-border rounded-md px-3 py-2 hover:border-primary transition-colors"
                      >
                        <span className="font-medium block">
                          {a.label || `${a.firstName} ${a.lastName}`.trim() || 'Address'}
                          {a.isDefault && <span className="ml-1 text-[10px] text-primary">• Default</span>}
                        </span>
                        <span className="block text-muted-foreground">{a.city}, {a.pincode}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="firstName">First Name</Label>
                  <Input id="firstName" className="mt-1" placeholder="John" value={address.firstName} onChange={handleAddressChange} aria-invalid={!!errors.firstName} />
                  {errors.firstName && <p className="text-xs text-destructive mt-1">{errors.firstName}</p>}
                </div>
                <div>
                  <Label htmlFor="lastName">Last Name</Label>
                  <Input id="lastName" className="mt-1" placeholder="Doe" value={address.lastName} onChange={handleAddressChange} aria-invalid={!!errors.lastName} />
                  {errors.lastName && <p className="text-xs text-destructive mt-1">{errors.lastName}</p>}
                </div>
                <div className="md:col-span-2">
                  <Label htmlFor="address">Address</Label>
                  <Input id="address" className="mt-1" placeholder="123 Main Street" value={address.address} onChange={handleAddressChange} aria-invalid={!!errors.address} />
                  {errors.address && <p className="text-xs text-destructive mt-1">{errors.address}</p>}
                </div>
                <div>
                  <Label htmlFor="city">City</Label>
                  <Input id="city" className="mt-1" placeholder="Chennai" value={address.city} onChange={handleAddressChange} aria-invalid={!!errors.city} />
                  {errors.city && <p className="text-xs text-destructive mt-1">{errors.city}</p>}
                </div>
                <div>
                  <Label htmlFor="state">State</Label>
                  <Input id="state" className="mt-1" placeholder="Tamil Nadu" value={address.state} onChange={handleAddressChange} aria-invalid={!!errors.state} />
                  {errors.state && <p className="text-xs text-destructive mt-1">{errors.state}</p>}
                </div>
                <div>
                  <Label htmlFor="pincode">PIN Code</Label>
                  <Input id="pincode" className="mt-1" placeholder="600001" value={address.pincode} onChange={handleAddressChange} aria-invalid={!!errors.pincode} />
                  {errors.pincode && <p className="text-xs text-destructive mt-1">{errors.pincode}</p>}
                </div>
                <div>
                  <Label htmlFor="phone">Phone</Label>
                  <Input id="phone" className="mt-1" placeholder="+91 98765 43210" value={address.phone} onChange={handleAddressChange} aria-invalid={!!errors.phone} />
                  {errors.phone && <p className="text-xs text-destructive mt-1">{errors.phone}</p>}
                </div>
              </div>
              <label className="flex items-center gap-2 mt-4 cursor-pointer text-sm text-muted-foreground">
                <Checkbox
                  checked={saveAddress}
                  onCheckedChange={(checked) => setSaveAddress(checked === true)}
                />
                Save this address for next time
              </label>
            </Card>

            {/* Payment Method */}
            <Card className="p-6">
              <h2 className="font-serif text-xl font-semibold mb-4">Payment Method</h2>
              <div className="flex items-center gap-4 p-4 border border-border rounded-lg bg-muted/30">
                <CreditCard className="h-5 w-5 text-muted-foreground" />
                <div className="flex-1">
                  <span className="block">Pay Online (Razorpay)</span>
                  <span className="text-xs text-muted-foreground">Card, UPI, Net Banking, Wallets</span>
                </div>
              </div>
              {walletBalance > 0 && (
                <label className="mt-3 flex cursor-pointer items-center gap-3 rounded-lg border border-border p-4">
                  <Checkbox checked={useWallet} onCheckedChange={(c) => setUseWallet(c === true)} />
                  <div className="flex-1">
                    <span className="block">Use my KV wallet balance</span>
                    <span className="text-xs text-muted-foreground">{formatPrice(walletBalance)} available</span>
                  </div>
                </label>
              )}
            </Card>

            {(needsBuyerId || buyer.pan || buyer.gstin) && (
              <Card className="p-6">
                <h2 className="font-serif text-xl font-semibold mb-4">PAN / GSTIN</h2>
                <BuyerTaxIdFields
                  value={buyer}
                  onChange={(next) => { setBuyer(next); setBuyerErrors({}); }}
                  errors={buyerErrors}
                />
              </Card>
            )}
          </div>

          {/* Order Summary */}
          <div>
            <Card className="p-6 sticky top-24">
              <h2 className="font-serif text-xl font-semibold mb-6">Order Summary</h2>
              
              <div className="space-y-4 mb-6">
                {items.map((item) => (
                  <div key={`${item.id}::${item.weight}`} className="flex gap-3">
                    <img
                      src={item.image}
                      alt={item.name}
                      className="w-16 h-16 object-cover rounded"
                    />
                    <div className="flex-1">
                      <p className="text-sm font-medium line-clamp-1">{item.name}</p>
                      <p className="text-xs text-muted-foreground">Qty: {item.quantity}</p>
                      <p className="text-sm font-semibold">{formatPrice(item.price * item.quantity)}</p>
                    </div>
                  </div>
                ))}
              </div>

              <hr className="mb-4" />

              {/* Coupon Code */}
              <div className="mb-4">
                {appliedCoupon ? (
                  <div className="flex items-center justify-between bg-green-50 p-3 rounded-md">
                    <div className="flex items-center gap-2">
                      <Tag className="h-4 w-4 text-green-600" />
                      <span className="text-sm font-medium text-green-700">{appliedCoupon}</span>
                    </div>
                    <button onClick={removeCoupon} className="text-muted-foreground hover:text-foreground" aria-label="Remove coupon">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <Input
                      placeholder="Coupon code"
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value)}
                      className="text-sm"
                    />
                    <Button variant="outline" size="sm" onClick={handleApplyCoupon} disabled={isCouponLoading}>
                      Apply
                    </Button>
                  </div>
                )}
              </div>
              
              <div className="space-y-2 mb-6">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Subtotal (before GST)</span>
                  <span>{formatPrice(subtotal)}</span>
                </div>
                {summary.discount > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-green-600">Coupon Discount</span>
                    <span className="text-green-600">-{formatPrice(summary.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">GST ({pricingConfig.gstPercent}%)</span>
                  <span>{formatPrice(summary.gst)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Delivery</span>
                  {hasDestination ? (
                    <span>{formatPrice(summary.deliveryCharge)}</span>
                  ) : (
                    <span className="text-muted-foreground">Calculated at checkout</span>
                  )}
                </div>
                <hr />
                <div className="flex justify-between text-lg font-semibold">
                  <span>Estimated total</span>
                  <span className="text-primary">{formatPrice(totalWithTax)}</span>
                </div>
                {walletEstimate > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-green-600">From your wallet</span>
                    <span className="text-green-600">-{formatPrice(walletEstimate)}</span>
                  </div>
                )}
                <p className="text-xs text-muted-foreground">The final amount is confirmed before you pay.</p>
              </div>

              <Button
                className="w-full btn-shine"
                size="lg"
                onClick={handlePayment}
                disabled={isProcessing}
              >
                {isProcessing ? (
                  'Processing...'
                ) : (
                  <>
                    Review & Pay · est. {formatPrice(totalWithTax - walletEstimate)}
                    <CheckCircle className="ml-2 h-5 w-5" />
                  </>
                )}
              </Button>

              <div className="flex items-center justify-center gap-2 mt-4 text-xs text-muted-foreground">
                <Shield className="h-4 w-4" />
                <span>Secure 256-bit SSL encryption</span>
              </div>
            </Card>
          </div>
        </div>
      </div>

      <AlertDialog open={!!quote} onOpenChange={(open) => !open && setQuote(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-serif">Confirm your order</AlertDialogTitle>
            <AlertDialogDescription>Final amount, priced at today's silver rate.</AlertDialogDescription>
          </AlertDialogHeader>
          {breakdown && (
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal (before GST)</span>
                <span>{formatPrice(breakdown.subtotal ?? 0)}</span>
              </div>
              {(breakdown.discount ?? 0) > 0 && (
                <div className="flex justify-between text-green-600">
                  <span>Coupon Discount{breakdown.couponCode ? ` (${breakdown.couponCode})` : ''}</span>
                  <span>-{formatPrice(breakdown.discount ?? 0)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted-foreground">GST{breakdown.gstPercent != null ? ` (${breakdown.gstPercent}%)` : ''}</span>
                <span>{formatPrice(breakdown.taxAmount ?? 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Delivery</span>
                {(breakdown.deliveryFee ?? 0) > 0 ? <span>{formatPrice(breakdown.deliveryFee ?? 0)}</span> : <span className="text-green-600">Free</span>}
              </div>
              <hr />
              <div className="flex justify-between text-base font-semibold">
                <span>Total</span>
                <span className="text-primary">{formatPrice(quoteTotal)}</span>
              </div>
              {(breakdown.walletAmount ?? 0) > 0 && (
                <>
                  <div className="flex justify-between text-green-600">
                    <span>From your wallet</span>
                    <span>-{formatPrice(breakdown.walletAmount ?? 0)}</span>
                  </div>
                  <div className="flex justify-between text-base font-semibold">
                    <span>To pay now</span>
                    <span>{formatPrice(quotePayable)}</span>
                  </div>
                </>
              )}
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Back</AlertDialogCancel>
            <AlertDialogAction onClick={() => quote && openCheckout(quote)}>
              Pay {formatPrice(quotePayable)}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Payment;
