import { useQuery } from '@tanstack/react-query';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { purchaseService, type NewProductPurchaseBill } from '@/services/purchase';

export interface ProductBillForm {
  enabled: boolean;
  supplierName: string;
  billNumber: string;
  billDate: string;
  quantity: string;
  amount: string;
  gstPercent: string;
  ratePerGram: string;
}

const istToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

export const EMPTY_PRODUCT_BILL: ProductBillForm = {
  enabled: false, supplierName: '', billNumber: '', billDate: istToday(), quantity: '1', amount: '', gstPercent: '3', ratePerGram: '',
};

export function productBillError(f: ProductBillForm): string | null {
  if (!f.enabled) return null;
  if (f.supplierName.trim().length < 2) return 'Enter the supplier name';
  if (!f.billNumber.trim()) return "Enter the supplier's bill number";
  if (!f.billDate || f.billDate > istToday()) return 'Enter the bill date (not in the future)';
  const q = Number(f.quantity);
  if (!Number.isInteger(q) || q < 1) return 'Quantity bought must be a whole number of at least 1';
  if (f.amount.trim() === '' || !(Number(f.amount) >= 0)) return 'Enter the amount before GST';
  const g = Number(f.gstPercent);
  if (!(g >= 0 && g <= 28)) return 'GST % must be between 0 and 28';
  return null;
}

export const toProductBill = (f: ProductBillForm): NewProductPurchaseBill | undefined =>
  f.enabled
    ? {
        supplierName: f.supplierName.trim(),
        billNumber: f.billNumber.trim(),
        billDate: f.billDate,
        amount: Number(f.amount),
        gstPercent: Number(f.gstPercent),
        ...(Number(f.ratePerGram) > 0 && { ratePerGram: Number(f.ratePerGram) }),
      }
    : undefined;

/** New-product form (admin only): where the opening stock was bought. Saved as a purchase bill. */
export default function NewProductPurchaseBillFields({
  value,
  onChange,
  productWeight,
}: {
  value: ProductBillForm;
  onChange: (next: ProductBillForm) => void;
  productWeight: string;
}) {
  const { data: suppliers = [] } = useQuery({ queryKey: ['admin-suppliers'], queryFn: purchaseService.suppliers, enabled: value.enabled });
  const set = (patch: Partial<ProductBillForm>) => onChange({ ...value, ...patch });
  const grams = (parseFloat(productWeight) || 0) * (Number(value.quantity) || 0);

  return (
    <div className="rounded-lg border p-4">
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor="prod-bill-on" className="cursor-pointer">
          Purchase bill
          <span className="block text-xs font-normal text-muted-foreground">
            The supplier's bill for this stock. It is saved under Purchases and sets the opening stock.
          </span>
        </Label>
        <Switch id="prod-bill-on" checked={value.enabled} onCheckedChange={(enabled) => set({ enabled })} />
      </div>
      {value.enabled && (
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Label htmlFor="prod-bill-supplier">Supplier</Label>
            <Input id="prod-bill-supplier" list="prod-bill-suppliers" className="mt-1" maxLength={200} value={value.supplierName} onChange={(e) => set({ supplierName: e.target.value })} />
            <datalist id="prod-bill-suppliers">{suppliers.map((s) => <option key={s._id} value={s.name} />)}</datalist>
          </div>
          <div>
            <Label htmlFor="prod-bill-number">Bill no.</Label>
            <Input id="prod-bill-number" className="mt-1" maxLength={100} value={value.billNumber} onChange={(e) => set({ billNumber: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="prod-bill-date">Bill date</Label>
            <Input id="prod-bill-date" type="date" max={istToday()} className="mt-1" value={value.billDate} onChange={(e) => set({ billDate: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="prod-bill-qty">Quantity bought</Label>
            <Input id="prod-bill-qty" type="number" min={1} step={1} className="mt-1" value={value.quantity} onChange={(e) => set({ quantity: e.target.value })} />
            {grams > 0 && <p className="mt-1 text-xs text-muted-foreground">{grams.toFixed(3)} g in all</p>}
          </div>
          <div>
            <Label htmlFor="prod-bill-rate">Rate / g (optional)</Label>
            <Input id="prod-bill-rate" type="number" min={0} className="mt-1" value={value.ratePerGram} onChange={(e) => set({ ratePerGram: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="prod-bill-amount">Amount before GST (₹)</Label>
            <Input id="prod-bill-amount" type="number" min={0} className="mt-1" value={value.amount} onChange={(e) => set({ amount: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="prod-bill-gst">GST %</Label>
            <Input id="prod-bill-gst" type="number" min={0} max={28} className="mt-1" value={value.gstPercent} onChange={(e) => set({ gstPercent: e.target.value })} />
          </div>
        </div>
      )}
    </div>
  );
}
