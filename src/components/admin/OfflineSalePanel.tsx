import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Loader2,
  MessageCircle,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Smartphone,
  Trash2,
  UserCheck,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import PrintInvoiceButton from '@/components/admin/PrintInvoiceButton';
import BuyerTaxIdFields from '@/components/BuyerTaxIdFields';
import { BUYER_ID_THRESHOLD, EMPTY_BUYER, buyerTaxIdErrors, toBuyerPayload, type BuyerTaxIdForm } from '@/lib/buyerTaxId';
import { useToast } from '@/hooks/use-toast';
import { ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { adminService, type OfflineSalePayload } from '@/services/admin';
import type { Order } from '@/services/order';
import type { Product, ProductVariant } from '@/context/CartContext';

const LOCATION_KEY = 'kv-sale-location';
const PAYMENT_METHODS: { value: OfflineSalePayload['paymentMethod']; label: string; icon: LucideIcon }[] = [
  { value: 'cash', label: 'Cash', icon: Banknote },
  { value: 'upi', label: 'UPI', icon: Smartphone },
  { value: 'card', label: 'Card', icon: CreditCard },
];

const formatPrice = (n: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(n);

const readStoredLocation = () => {
  try {
    return localStorage.getItem(LOCATION_KEY) ?? '';
  } catch {
    return '';
  }
};

const digitsOf = (phone?: string | null) => (phone ?? '').replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');

interface BillLine {
  key: string;
  product: Product;
  variant?: ProductVariant;
  quantity: number;
}

export interface SaleCustomer {
  name: string;
  phone?: string | null;
}

/**
 * In-store / stall billing for admin and staff, laid out like a shop counter: tap products on the
 * left, the bill builds on the right. Priced and stock-checked by the server, invoiced like an
 * online order.
 */
export default function OfflineSalePanel({ products, customers = [] }: { products: Product[]; customers?: SaleCustomer[] }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const searchRef = useRef<HTMLInputElement>(null);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [lines, setLines] = useState<BillLine[]>([]);
  const [customer, setCustomer] = useState({ name: '', phone: '', address: '' });
  const [saleLocation, setSaleLocation] = useState(readStoredLocation);
  const [paymentMethod, setPaymentMethod] = useState<OfflineSalePayload['paymentMethod']>('cash');
  const [couponDraft, setCouponDraft] = useState('');
  const [coupon, setCoupon] = useState('');
  const [withoutGst, setWithoutGst] = useState(false);
  const [buyer, setBuyer] = useState<BuyerTaxIdForm>(EMPTY_BUYER);
  const [completed, setCompleted] = useState<Order | null>(null);

  const forSale = useMemo(() => products.filter((p) => !p.isGiftVoucher), [products]);
  const categories = useMemo(() => Array.from(new Set(forSale.map((p) => p.category).filter(Boolean))).sort(), [forSale]);

  const sellable = useMemo(() => {
    const q = search.trim().toLowerCase();
    return forSale
      .filter((p) => !category || p.category === category)
      .filter((p) => !q || [p.name, p.category, p.subcategory, p.material, p.weight].some((v) => v?.toLowerCase().includes(q)))
      .slice(0, 60);
  }, [forSale, category, search]);

  const items = lines.map((l) => ({
    product: l.product.id,
    quantity: l.quantity,
    ...(l.variant && { variantWeight: l.variant.weight }),
  }));

  const quote = useQuery({
    queryKey: ['offline-sale-quote', items, coupon, withoutGst],
    queryFn: () => adminService.quoteOfflineSale({ items, withoutGst, ...(coupon && { couponCode: coupon }) }),
    enabled: items.length > 0,
    retry: false,
    placeholderData: (previous) => previous,
  });

  const phoneDigits = digitsOf(customer.phone);
  const phoneInvalid = customer.phone.trim() !== '' && !/^[6-9]\d{9}$/.test(phoneDigits);
  const knownCustomer = phoneDigits.length === 10 ? customers.find((c) => digitsOf(c.phone) === phoneDigits) : undefined;
  const itemCount = lines.reduce((n, l) => n + l.quantity, 0);
  const needsBuyerId = (quote.data?.grandTotal ?? 0) > BUYER_ID_THRESHOLD;
  const buyerErrors = buyerTaxIdErrors(buyer, needsBuyerId);
  const buyerInvalid = Object.keys(buyerErrors).length > 0;
  const billWord = withoutGst ? 'Estimate' : 'Invoice';

  const sale = useMutation({
    mutationFn: () =>
      adminService.createOfflineSale({
        items,
        paymentMethod,
        withoutGst,
        buyer: toBuyerPayload(buyer),
        ...(coupon && { couponCode: coupon }),
        ...(saleLocation.trim() && { saleLocation: saleLocation.trim() }),
        customer: { name: (customer.name.trim() || knownCustomer?.name) ?? '', phone: phoneDigits, address: customer.address.trim() },
      }),
    onSuccess: (order) => {
      setCompleted(order);
      try {
        localStorage.setItem(LOCATION_KEY, saleLocation.trim());
      } catch {
        /* remembering the location is a convenience only */
      }
      void queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-inventory-stock'] });
      toast({
        title: 'Sale recorded',
        description: `${order.billType === 'ESTIMATE' ? 'Estimate' : 'Invoice'} ${order.invoiceNumber} · ${formatPrice(order.totalAmount)}`,
      });
    },
    onError: (error) =>
      toast({
        title: 'Could not record the sale',
        description: error instanceof ApiError ? error.message : 'Please try again.',
        variant: 'destructive',
      }),
  });

  const addProduct = (product: Product, variant?: ProductVariant) => {
    const chosen = variant ?? product.variants?.[0];
    const key = `${product.id}|${chosen?.label ?? ''}`;
    setLines((current) =>
      current.some((l) => l.key === key)
        ? current.map((l) => (l.key === key ? { ...l, quantity: l.quantity + 1 } : l))
        : [...current, { key, product, variant: chosen, quantity: 1 }],
    );
  };

  const changeQuantity = (key: string, delta: number) =>
    setLines((current) =>
      current.map((l) => (l.key === key ? { ...l, quantity: l.quantity + delta } : l)).filter((l) => l.quantity > 0),
    );

  const startNewSale = () => {
    setLines([]);
    setCustomer({ name: '', phone: '', address: '' });
    setCoupon('');
    setCouponDraft('');
    setWithoutGst(false);
    setBuyer(EMPTY_BUYER);
    setPaymentMethod('cash');
    setCompleted(null);
    setTimeout(() => searchRef.current?.focus(), 0);
  };

  if (completed) {
    const phone = digitsOf(completed.shippingAddress?.phone) || phoneDigits;
    const message =
      `Thank you for shopping at KV Silver Zone! Your ${completed.billType === 'ESTIMATE' ? 'estimate' : 'invoice'} ${completed.invoiceNumber} for ` +
      `${formatPrice(completed.totalAmount)} is ready. We look forward to seeing you again.`;
    return (
      <Card className="mx-auto max-w-lg p-8 text-center">
        <CheckCircle2 className="mx-auto h-14 w-14 text-green-600" />
        <h2 className="mt-3 font-serif text-2xl font-semibold">Sale recorded</h2>
        <p className="mt-2 text-3xl font-bold">{formatPrice(completed.totalAmount)}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {completed.billType === 'ESTIMATE' ? 'Estimate' : 'Invoice'} <span className="font-medium text-foreground">{completed.invoiceNumber}</span> ·{' '}
          {PAYMENT_METHODS.find((m) => m.value === completed.paymentMethod)?.label}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">Stock has been reduced and the sale is listed under Orders.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <PrintInvoiceButton order={completed} size="default" />
          {phone.length === 10 && (
            <Button variant="outline" asChild className="gap-1.5">
              <a href={`https://wa.me/91${phone}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
                <MessageCircle className="h-4 w-4" />
                WhatsApp customer
              </a>
            </Button>
          )}
        </div>
        <Button size="lg" className="mt-4 w-full" onClick={startNewSale}>
          New sale
        </Button>
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_440px]">
      {/* 1. Pick products */}
      <Card className="p-4 sm:p-6">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={searchRef}
            autoFocus
            className="h-12 pl-10 text-base"
            placeholder="Search by name, category or weight"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              // Enter adds the product when the search narrows to exactly one.
              const only = sellable.length === 1 ? sellable[0] : undefined;
              if (e.key === 'Enter' && only && only.inStock && only.stockAvailable !== 0) {
                addProduct(only);
                setSearch('');
              }
            }}
            aria-label="Search products"
          />
        </div>
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter by category">
          {[null, ...categories].map((c) => (
            <Button
              key={c ?? 'all'}
              size="sm"
              variant={category === c ? 'default' : 'outline'}
              className="shrink-0 rounded-full"
              aria-pressed={category === c}
              onClick={() => setCategory(c)}
            >
              {c ?? 'All'}
            </Button>
          ))}
        </div>

        {sellable.length === 0 ? (
          <p className="py-16 text-center text-sm text-muted-foreground">No products match{search ? ` "${search}"` : ''}.</p>
        ) : (
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-4">
            {sellable.map((p) => {
              const outOfStock = !p.inStock || p.stockAvailable === 0;
              const inBill = lines.filter((l) => l.product.id === p.id).reduce((n, l) => n + l.quantity, 0);
              return (
                <li key={p.id} className={cn('relative flex flex-col overflow-hidden rounded-lg border bg-card', outOfStock && 'opacity-60')}>
                  {inBill > 0 && (
                    <span className="absolute right-2 top-2 z-10 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">
                      {inBill} in bill
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={outOfStock}
                    onClick={() => addProduct(p)}
                    aria-label={`Add ${p.name}`}
                    className="flex flex-1 flex-col text-left transition hover:bg-muted/50 disabled:cursor-not-allowed"
                  >
                    {p.image ? (
                      <img src={p.image} alt="" className="aspect-square w-full object-cover" />
                    ) : (
                      <div className="flex aspect-square w-full items-center justify-center bg-muted text-muted-foreground">
                        <ShoppingBag className="h-8 w-8" />
                      </div>
                    )}
                    <div className="p-2.5">
                      <p className="line-clamp-2 text-sm font-medium leading-snug" title={p.name}>{p.name}</p>
                      <p className="mt-1 text-sm font-semibold">{formatPrice(p.price)}</p>
                      <p className={cn('text-xs', outOfStock ? 'text-destructive' : 'text-muted-foreground')}>
                        {outOfStock ? 'Out of stock' : `${p.weight ? `${p.weight} · ` : ''}${p.stockAvailable ?? ''}${p.stockAvailable !== undefined ? ' in stock' : p.category}`}
                      </p>
                    </div>
                  </button>
                  {!!p.variants?.length && !outOfStock && (
                    <div className="flex flex-wrap gap-1 border-t p-2">
                      {p.variants.map((v) => (
                        <Button key={v.label} size="sm" variant="secondary" className="h-7 px-2 text-xs" onClick={() => addProduct(p, v)} aria-label={`Add ${p.name} ${v.label}`}>
                          {v.label}
                        </Button>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {/* 2. The bill */}
      <Card className="flex h-fit flex-col p-4 sm:p-6 xl:sticky xl:top-[88px]">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-lg font-semibold">
            <ShoppingBag className="h-5 w-5" /> Bill
            {itemCount > 0 && <span className="text-sm font-normal text-muted-foreground">· {itemCount} item{itemCount === 1 ? '' : 's'}</span>}
          </h3>
          {lines.length > 0 && (
            <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setLines([])}>
              Clear
            </Button>
          )}
        </div>

        {lines.length === 0 ? (
          <p className="mt-3 rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            Tap a product to add it to the bill.
          </p>
        ) : (
          <ul className="mt-2 divide-y">
            {lines.map((l) => {
              const priced = quote.data?.items.find(
                (i) => i.product === l.product.id && (!l.variant || i.weight === parseFloat(l.variant.weight)),
              );
              return (
                <li key={l.key} className="flex items-center gap-3 py-2.5">
                  {l.product.image && <img src={l.product.image} alt="" className="h-11 w-11 shrink-0 rounded object-cover" />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{l.product.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {l.variant ? `${l.variant.label} · ` : ''}
                      {priced ? `${formatPrice(priced.unitPrice)} each` : '…'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="outline" size="icon" className="h-8 w-8" aria-label={`Decrease quantity of ${l.product.name}`} onClick={() => changeQuantity(l.key, -1)}>
                      {l.quantity === 1 ? <Trash2 className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
                    </Button>
                    <span className="w-7 text-center text-sm font-medium">{l.quantity}</span>
                    <Button variant="outline" size="icon" className="h-8 w-8" aria-label={`Increase quantity of ${l.product.name}`} onClick={() => changeQuantity(l.key, 1)}>
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <p className="w-20 text-right text-sm font-semibold">{priced ? formatPrice(priced.totalPrice) : ''}</p>
                </li>
              );
            })}
          </ul>
        )}

        <div className="mt-4 space-y-2 border-t pt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Customer (optional)</p>
          <div>
            <Input
              placeholder="Mobile number"
              inputMode="tel"
              value={customer.phone}
              onChange={(e) => setCustomer((c) => ({ ...c, phone: e.target.value }))}
              aria-label="Customer mobile"
              aria-invalid={phoneInvalid}
            />
            {phoneInvalid ? (
              <p className="mt-1 text-xs text-destructive">Enter a 10-digit mobile number.</p>
            ) : knownCustomer ? (
              <p className="mt-1 flex items-center gap-1 text-xs text-green-700">
                <UserCheck className="h-3.5 w-3.5" /> {knownCustomer.name} — this sale will show in their orders.
              </p>
            ) : (
              <p className="mt-1 text-xs text-muted-foreground">If it matches a customer account, the sale shows in their orders.</p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input
              placeholder={knownCustomer?.name ?? 'Name'}
              value={customer.name}
              onChange={(e) => setCustomer((c) => ({ ...c, name: e.target.value }))}
              aria-label="Customer name"
            />
            <Input placeholder="Address" value={customer.address} onChange={(e) => setCustomer((c) => ({ ...c, address: e.target.value }))} aria-label="Customer address" />
          </div>
        </div>

        <div className="mt-4 space-y-3 border-t pt-4">
          <div>
            <Label>Payment</Label>
            <div className="mt-1 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Payment method">
              {PAYMENT_METHODS.map(({ value, label, icon: Icon }) => (
                <Button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={paymentMethod === value}
                  variant={paymentMethod === value ? 'default' : 'outline'}
                  className="h-12 flex-col gap-0.5"
                  onClick={() => setPaymentMethod(value)}
                >
                  <Icon className="h-4 w-4" />
                  <span className="text-xs">{label}</span>
                </Button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label htmlFor="sale-location">Sale location</Label>
              <Input
                id="sale-location"
                className="mt-1"
                placeholder="e.g. Showroom"
                value={saleLocation}
                onChange={(e) => setSaleLocation(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="sale-coupon">Coupon</Label>
              <div className="mt-1 flex gap-1">
                <Input
                  id="sale-coupon"
                  placeholder="Code"
                  value={couponDraft}
                  onChange={(e) => setCouponDraft(e.target.value.toUpperCase())}
                />
                {coupon ? (
                  <Button variant="outline" size="sm" className="h-10" onClick={() => { setCoupon(''); setCouponDraft(''); }}>
                    Remove
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" className="h-10" disabled={!couponDraft.trim()} onClick={() => setCoupon(couponDraft.trim())}>
                    Apply
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
          <Label htmlFor="sale-without-gst" className="cursor-pointer">
            Bill without GST
            <span className="block text-xs font-normal text-muted-foreground">
              No GST is added; an Estimate (EST-…) is issued instead of a tax invoice.
            </span>
          </Label>
          <Switch id="sale-without-gst" checked={withoutGst} onCheckedChange={setWithoutGst} />
        </div>

        {(needsBuyerId || buyer.pan || buyer.gstin) && (
          <div className="mt-3 rounded-lg border px-3 py-3">
            <BuyerTaxIdFields value={buyer} onChange={setBuyer} errors={needsBuyerId || buyer.pan || buyer.gstin ? buyerErrors : {}} idPrefix="sale-buyer" />
          </div>
        )}

        {lines.length > 0 && (
          <div className="mt-4 space-y-1.5 rounded-lg bg-muted/50 p-3 text-sm" aria-live="polite">
            {quote.isError ? (
              <p className="text-destructive">
                {quote.error instanceof ApiError ? quote.error.message : 'Could not price this bill.'}
              </p>
            ) : !quote.data ? (
              <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Pricing…</p>
            ) : (
              <>
                <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span>{formatPrice(quote.data.subtotal)}</span></div>
                {quote.data.discount > 0 && (
                  <div className="flex justify-between text-green-700">
                    <span>Discount ({quote.data.couponCode})</span><span>−{formatPrice(quote.data.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between"><span className="text-muted-foreground">{withoutGst ? 'GST (not billed)' : `GST (${quote.data.gstPercent}%)`}</span><span>{formatPrice(quote.data.taxAmount)}</span></div>
                <div className="flex justify-between border-t pt-2 text-lg font-bold"><span>{withoutGst ? 'Estimate total' : 'Total'}</span><span>{formatPrice(quote.data.grandTotal)}</span></div>
              </>
            )}
          </div>
        )}

        <Button
          className="mt-4 h-14 w-full text-base"
          size="lg"
          disabled={lines.length === 0 || !quote.data || quote.isError || quote.isFetching || phoneInvalid || buyerInvalid || sale.isPending}
          onClick={() => sale.mutate()}
        >
          {sale.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : `Complete sale · ${billWord}${quote.data && lines.length ? ` · ${formatPrice(quote.data.grandTotal)}` : ''}`}
        </Button>
      </Card>
    </div>
  );
}
