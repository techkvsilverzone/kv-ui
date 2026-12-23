import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { ApiError } from '@/lib/api';
import { EMPTY_LINE, lineError, lineTotals, type PurchaseLineForm } from '@/lib/purchaseBill';
import { purchaseService, type PurchaseBill } from '@/services/purchase';
import type { Product } from '@/context/CartContext';
import { DataGrid, inr } from './DataGrid';

const istToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const shortDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

const EMPTY_BILL = {
  supplierName: '', supplierGstin: '', supplierPhone: '', billNumber: '', billDate: istToday(),
  paymentStatus: 'UNPAID' as 'PAID' | 'UNPAID', notes: '',
};

/**
 * Admin → Purchases: bills from the suppliers we buy stock from. Recording a bill adds each line's
 * quantity to that product's stock (lines without a product, e.g. packing material, only record cost).
 */
export default function PurchasesPanel({ products }: { products: Product[] }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [viewing, setViewing] = useState<PurchaseBill | null>(null);
  const [bill, setBill] = useState(EMPTY_BILL);
  const [lines, setLines] = useState<PurchaseLineForm[]>([{ ...EMPTY_LINE }]);
  const [tried, setTried] = useState(false);

  const { data: bills = [], isLoading } = useQuery({ queryKey: ['admin-purchases'], queryFn: () => purchaseService.list() });
  const { data: suppliers = [] } = useQuery({ queryKey: ['admin-suppliers'], queryFn: purchaseService.suppliers });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin-purchases'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-suppliers'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-inventory-stock'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-products'] });
  };

  const create = useMutation({
    mutationFn: () =>
      purchaseService.create({
        supplier: {
          name: bill.supplierName.trim(),
          ...(bill.supplierGstin.trim() && { gstin: bill.supplierGstin.trim() }),
          ...(bill.supplierPhone.trim() && { phone: bill.supplierPhone.trim() }),
        },
        billNumber: bill.billNumber.trim(),
        billDate: bill.billDate,
        paymentStatus: bill.paymentStatus,
        ...(bill.notes.trim() && { notes: bill.notes.trim() }),
        items: lines.map((l) => ({
          ...(l.productId ? { productId: l.productId } : {}),
          ...(l.description.trim() && { description: l.description.trim() }),
          quantity: Number(l.quantity),
          weight: Number(l.weight) || 0,
          ratePerGram: Number(l.ratePerGram) || 0,
          amount: Number(l.amount),
          gstPercent: Number(l.gstPercent),
        })),
      }),
    onSuccess: (saved) => {
      refresh();
      setCreating(false);
      setBill(EMPTY_BILL);
      setLines([{ ...EMPTY_LINE }]);
      setTried(false);
      toast({ title: 'Purchase bill recorded', description: `${saved.billNumber} · ${inr(saved.total)} · stock updated` });
    },
    onError: (e) => toast({ variant: 'destructive', title: "Couldn't record the bill", description: e instanceof ApiError ? e.message : 'Please try again.' }),
  });

  const markPaid = useMutation({
    mutationFn: (b: PurchaseBill) => purchaseService.update(b._id, { paymentStatus: b.paymentStatus === 'PAID' ? 'UNPAID' : 'PAID' }),
    onSuccess: (saved) => {
      refresh();
      setViewing(saved);
    },
  });

  const headerError =
    bill.supplierName.trim().length < 2 ? 'Enter the supplier name'
      : !bill.billNumber.trim() ? "Enter the supplier's bill number"
      : !bill.billDate || bill.billDate > istToday() ? 'Enter the bill date (not in the future)'
      : null;
  const lineErrors = lines.map(lineError);
  const firstError = headerError ?? lineErrors.map((e, i) => (e ? `Line ${i + 1}: ${e}` : null)).find(Boolean) ?? null;
  const totals = lineTotals(lines);
  const setLine = (i: number, patch: Partial<PurchaseLineForm>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const unpaid = bills.filter((b) => b.paymentStatus === 'UNPAID').reduce((s, b) => s + b.total, 0);

  return (
    <Card className="p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl font-semibold">Purchase bills</h2>
          <p className="text-sm text-muted-foreground">
            Bills from your suppliers. Recording one adds the items to stock and to the Purchase register report.
            {unpaid > 0 && <> Unpaid to suppliers: <span className="font-medium text-foreground">{inr(unpaid)}</span>.</>}
          </p>
        </div>
        <Button size="sm" onClick={() => setCreating(true)}><Plus className="mr-1.5 h-4 w-4" />Record purchase bill</Button>
      </div>

      <DataGrid<PurchaseBill>
        rows={bills}
        getRowId={(b) => b._id}
        loading={isLoading}
        searchPlaceholder="Search supplier, bill no.…"
        exportName="kv-purchases"
        emptyText="No purchase bills yet."
        onRowClick={(b: PurchaseBill) => setViewing(b)}
        columns={[
          { headerName: 'Bill date', field: 'billDate', valueFormatter: (c) => shortDate(c.value), sort: 'desc', maxWidth: 140 },
          { headerName: 'Supplier', colId: 'supplier', valueGetter: (c) => c.data?.supplier.name, minWidth: 180 },
          { headerName: 'Bill no.', field: 'billNumber', maxWidth: 160 },
          { headerName: 'Items', colId: 'items', type: 'numericColumn', valueGetter: (c) => c.data?.items.reduce((n, i) => n + i.quantity, 0), maxWidth: 100 },
          { headerName: 'Before GST', field: 'subtotal', type: 'numericColumn', valueFormatter: (c) => inr(c.value) },
          { headerName: 'GST', field: 'taxAmount', type: 'numericColumn', valueFormatter: (c) => inr(c.value), maxWidth: 120 },
          { headerName: 'Total', field: 'total', type: 'numericColumn', valueFormatter: (c) => inr(c.value) },
          {
            headerName: 'Paid', field: 'paymentStatus', maxWidth: 110,
            cellRenderer: (c: { value?: string }) => (
              <span className={`rounded-full px-2 py-0.5 text-xs ${c.value === 'PAID' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-800'}`}>
                {c.value === 'PAID' ? 'Paid' : 'Unpaid'}
              </span>
            ),
          },
        ]}
      />

      {/* Record a bill */}
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto">
          <DialogHeader><DialogTitle className="font-serif">Record purchase bill</DialogTitle></DialogHeader>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Label htmlFor="pb-supplier">Supplier</Label>
              <Input
                id="pb-supplier"
                list="pb-suppliers"
                className="mt-1"
                maxLength={200}
                value={bill.supplierName}
                onChange={(e) => {
                  const known = suppliers.find((s) => s.name.toLowerCase() === e.target.value.trim().toLowerCase());
                  setBill({ ...bill, supplierName: e.target.value, ...(known && { supplierGstin: known.gstin ?? '', supplierPhone: known.phone ?? '' }) });
                }}
              />
              <datalist id="pb-suppliers">{suppliers.map((s) => <option key={s._id} value={s.name} />)}</datalist>
            </div>
            <div>
              <Label htmlFor="pb-gstin">Supplier GSTIN (optional)</Label>
              <Input id="pb-gstin" className="mt-1 uppercase" maxLength={15} value={bill.supplierGstin} onChange={(e) => setBill({ ...bill, supplierGstin: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="pb-number">Bill no.</Label>
              <Input id="pb-number" className="mt-1" maxLength={100} value={bill.billNumber} onChange={(e) => setBill({ ...bill, billNumber: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="pb-date">Bill date</Label>
              <Input id="pb-date" type="date" max={istToday()} className="mt-1" value={bill.billDate} onChange={(e) => setBill({ ...bill, billDate: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="pb-paid">Payment to supplier</Label>
              <Select value={bill.paymentStatus} onValueChange={(v) => setBill({ ...bill, paymentStatus: v as 'PAID' | 'UNPAID' })}>
                <SelectTrigger id="pb-paid" className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="UNPAID">Not paid yet</SelectItem>
                  <SelectItem value="PAID">Paid</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="mt-2 space-y-3">
            <p className="text-sm font-medium">Items on the bill</p>
            {lines.map((l, i) => (
              <div key={i} className={`grid grid-cols-2 gap-2 rounded-lg border p-3 sm:grid-cols-[2fr_70px_90px_90px_110px_70px_auto] ${tried && lineErrors[i] ? 'border-destructive' : ''}`}>
                <div className="col-span-2 sm:col-span-1">
                  <Label className="text-xs" htmlFor={`pb-line-${i}`}>Product (or describe it)</Label>
                  <Input
                    id={`pb-line-${i}`}
                    list="pb-products"
                    className="mt-1"
                    placeholder="e.g. Silver anklet 12g"
                    value={l.productId ? products.find((p) => p.id === l.productId)?.name ?? l.description : l.description}
                    onChange={(e) => {
                      const match = products.find((p) => p.name === e.target.value);
                      setLine(i, match ? { productId: match.id, description: match.name } : { productId: '', description: e.target.value });
                    }}
                  />
                  <p className="mt-1 text-[11px] text-muted-foreground">{l.productId ? 'Adds to this product\'s stock' : 'Not linked to a product: cost only, no stock change'}</p>
                </div>
                <div>
                  <Label className="text-xs">Qty</Label>
                  <Input type="number" min={1} step={1} className="mt-1" value={l.quantity} onChange={(e) => setLine(i, { quantity: e.target.value })} />
                </div>
                <div>
                  <Label className="text-xs">Weight (g)</Label>
                  <Input type="number" min={0} step="0.001" className="mt-1" value={l.weight} onChange={(e) => setLine(i, { weight: e.target.value })} />
                </div>
                <div>
                  <Label className="text-xs">Rate / g</Label>
                  <Input type="number" min={0} className="mt-1" value={l.ratePerGram} onChange={(e) => setLine(i, { ratePerGram: e.target.value })} />
                </div>
                <div>
                  <Label className="text-xs">Amount before GST</Label>
                  <Input type="number" min={0} className="mt-1" value={l.amount} onChange={(e) => setLine(i, { amount: e.target.value })} />
                </div>
                <div>
                  <Label className="text-xs">GST %</Label>
                  <Input type="number" min={0} max={28} className="mt-1" value={l.gstPercent} onChange={(e) => setLine(i, { gstPercent: e.target.value })} />
                </div>
                <div className="flex items-end">
                  <Button variant="ghost" size="icon" aria-label={`Remove line ${i + 1}`} disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, j) => j !== i))}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
            <datalist id="pb-products">{products.filter((p) => !p.isGiftVoucher).map((p) => <option key={p.id} value={p.name} />)}</datalist>
            <Button variant="outline" size="sm" onClick={() => setLines([...lines, { ...EMPTY_LINE }])}><Plus className="mr-1 h-4 w-4" />Add line</Button>
          </div>

          <div>
            <Label htmlFor="pb-notes">Notes (optional)</Label>
            <Textarea id="pb-notes" className="mt-1" rows={2} maxLength={1000} value={bill.notes} onChange={(e) => setBill({ ...bill, notes: e.target.value })} />
          </div>

          <div className="ml-auto w-full max-w-xs space-y-1 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Before GST</span><span>{inr(totals.subtotal)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">GST</span><span>{inr(totals.taxAmount)}</span></div>
            <div className="flex justify-between border-t pt-1 text-base font-semibold"><span>Bill total</span><span>{inr(totals.total)}</span></div>
          </div>
          {tried && firstError && <p className="text-sm text-destructive">{firstError}</p>}
          <Button
            onClick={() => {
              setTried(true);
              if (!firstError) create.mutate();
            }}
            disabled={create.isPending}
          >
            {create.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save bill and add to stock'}
          </Button>
        </DialogContent>
      </Dialog>

      {/* One bill */}
      <Dialog open={!!viewing} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          {viewing && (
            <>
              <DialogHeader>
                <DialogTitle className="font-serif">{viewing.supplier.name} · {viewing.billNumber}</DialogTitle>
              </DialogHeader>
              <p className="text-sm text-muted-foreground">
                {shortDate(viewing.billDate)}
                {viewing.supplier.gstin && <> · GSTIN {viewing.supplier.gstin}</>}
                {viewing.createdByName && <> · recorded by {viewing.createdByName}</>}
              </p>
              <div className="divide-y rounded-lg border text-sm">
                {viewing.items.map((it) => (
                  <div key={it._id} className="flex justify-between gap-3 px-3 py-2">
                    <div>
                      <p className="font-medium">{it.productName ?? it.description}</p>
                      <p className="text-xs text-muted-foreground">
                        {it.quantity} pcs{it.weight > 0 && ` · ${it.weight} g`}{it.ratePerGram > 0 && ` @ ${inr(it.ratePerGram)}/g`} · GST {it.gstPercent}%
                        {!it.productId && ' · not in stock'}
                      </p>
                    </div>
                    <span>{inr(it.amount + it.gstAmount)}</span>
                  </div>
                ))}
              </div>
              <div className="ml-auto w-full max-w-xs space-y-1 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Before GST</span><span>{inr(viewing.subtotal)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">GST</span><span>{inr(viewing.taxAmount)}</span></div>
                <div className="flex justify-between border-t pt-1 font-semibold"><span>Total</span><span>{inr(viewing.total)}</span></div>
              </div>
              {viewing.notes && <p className="text-sm text-muted-foreground">{viewing.notes}</p>}
              <Button variant="outline" onClick={() => markPaid.mutate(viewing)} disabled={markPaid.isPending}>
                {viewing.paymentStatus === 'PAID' ? 'Mark as not paid' : 'Mark as paid to supplier'}
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
