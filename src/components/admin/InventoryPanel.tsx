import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowDownToLine, ArrowUpFromLine, ClipboardCheck, Loader2, Package, PackageX, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { ApiError } from '@/lib/api';
import { inventoryService, type InventoryTransaction, type StockRow } from '@/services/inventory';
import { DataGrid } from './DataGrid';

type AdjustMode = 'in' | 'out' | 'count';

const MODE_COPY: Record<AdjustMode, { title: string; field: string; reason: string; button: string }> = {
  in: { title: 'Stock in', field: 'Quantity received', reason: 'e.g. Supplier delivery', button: 'Add to stock' },
  out: { title: 'Stock out', field: 'Quantity to remove', reason: 'e.g. Damaged, sent for repair', button: 'Remove from stock' },
  count: { title: 'Physical count', field: 'Count on the shelf', reason: 'e.g. Monthly stock check', button: 'Save count' },
};

const STATUS_STYLE: Record<StockRow['status'], { label: string; className: string }> = {
  IN_STOCK: { label: 'In stock', className: 'bg-green-100 text-green-700' },
  LOW: { label: 'Low', className: 'bg-amber-100 text-amber-700' },
  OUT: { label: 'Out of stock', className: 'bg-red-100 text-red-700' },
};

const dateTime = (v?: string | null) =>
  v ? new Date(v).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';

/**
 * Inventory: every product's live stock and the movement history. Stock moves on its own when a
 * product is added or edited, sold online, billed in store or an order is cancelled; the buttons
 * here are for everything else (deliveries, damage, the monthly count).
 */
export default function InventoryPanel() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [adjust, setAdjust] = useState<{ mode: AdjustMode; productId: string } | null>(null);
  const [form, setForm] = useState({ quantity: '', reason: '' });

  const stock = useQuery({ queryKey: ['admin-inventory-stock'], queryFn: inventoryService.getStock });
  const movements = useQuery({
    queryKey: ['admin-inventory-transactions'],
    queryFn: () => inventoryService.getTransactions({ limit: 500 }),
  });

  const rows = useMemo(() => stock.data ?? [], [stock.data]);
  const totals = useMemo(() => {
    const active = rows.filter((r) => r.isActive !== false);
    return {
      products: active.length,
      pieces: active.reduce((n, r) => n + r.currentStock, 0),
      low: active.filter((r) => r.status === 'LOW').length,
      out: active.filter((r) => r.status === 'OUT').length,
    };
  }, [rows]);

  const save = useMutation({
    mutationFn: async () => {
      if (!adjust) return;
      const quantity = Number(form.quantity);
      const reason = form.reason.trim();
      if (adjust.mode === 'in') await inventoryService.recordInward({ productId: adjust.productId, quantity, reason: reason || 'Stock received' });
      else if (adjust.mode === 'out') await inventoryService.recordOutward({ productId: adjust.productId, quantity, reason: reason || 'Stock removed' });
      else await inventoryService.reconcile({ productId: adjust.productId, physicalCount: quantity, reason: reason || 'Physical count' });
    },
    onSuccess: () => {
      for (const key of ['admin-inventory-stock', 'admin-inventory-transactions', 'admin-products']) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
      toast({ title: adjust ? `${MODE_COPY[adjust.mode].title} saved` : 'Saved' });
      setAdjust(null);
    },
    onError: (err) =>
      toast({ variant: 'destructive', title: "Couldn't update stock", description: err instanceof ApiError ? err.message : 'Please try again.' }),
  });

  const open = (mode: AdjustMode, productId = '') => {
    setForm({ quantity: '', reason: '' });
    setAdjust({ mode, productId });
  };

  const selected = rows.find((r) => r.productId === adjust?.productId);
  const qty = Number(form.quantity);
  const qtyValid = form.quantity !== '' && Number.isInteger(qty) && (adjust?.mode === 'count' ? qty >= 0 : qty > 0);
  const tooMany = adjust?.mode === 'out' && selected && qty > selected.currentStock;

  const cards = [
    { label: 'Products', value: totals.products, icon: Package, tone: 'text-primary bg-primary/10' },
    { label: 'Pieces in stock', value: totals.pieces, icon: ClipboardCheck, tone: 'text-green-700 bg-green-100' },
    { label: 'Running low', value: totals.low, icon: AlertCircle, tone: 'text-amber-700 bg-amber-100' },
    { label: 'Out of stock', value: totals.out, icon: PackageX, tone: 'text-red-700 bg-red-100' },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map(({ label, value, icon: Icon, tone }) => (
          <Card key={label} className="flex items-center gap-4 p-5">
            <div className={`flex h-11 w-11 items-center justify-center rounded-full ${tone}`}>
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">{label}</p>
              <p className="text-2xl font-bold">{stock.isLoading ? '…' : value}</p>
            </div>
          </Card>
        ))}
      </div>

      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <RefreshCw className="h-4 w-4" />
        Stock updates by itself when products are added or edited, sold online, billed in store, or an order is cancelled.
      </p>

      <Card className="p-6">
        <Tabs defaultValue="stock">
          <TabsList>
            <TabsTrigger value="stock">Stock</TabsTrigger>
            <TabsTrigger value="movements">Movements</TabsTrigger>
          </TabsList>
          <TabsContent value="stock" className="mt-4">
            {stock.isError ? (
              <p className="py-8 text-center text-sm text-destructive">Couldn't load stock. Please refresh the page.</p>
            ) : (
              <DataGrid<StockRow>
                rows={rows}
                getRowId={(r) => r.productId}
                loading={stock.isLoading}
                searchPlaceholder="Search products…"
                exportName="kv-stock"
                emptyText="No products yet."
                toolbar={
                  <>
                    <Button size="sm" className="gap-1.5" onClick={() => open('in')}>
                      <ArrowDownToLine className="h-4 w-4" /> Stock in
                    </Button>
                    <Button size="sm" variant="outline" className="gap-1.5" onClick={() => open('out')}>
                      <ArrowUpFromLine className="h-4 w-4" /> Stock out
                    </Button>
                    <Button size="sm" variant="outline" className="gap-1.5" onClick={() => open('count')}>
                      <ClipboardCheck className="h-4 w-4" /> Physical count
                    </Button>
                  </>
                }
                columns={[
                  { headerName: 'Product', field: 'name', minWidth: 200, flex: 2 },
                  { headerName: 'Code', field: 'code', valueFormatter: (c) => c.value || '—', maxWidth: 130 },
                  { headerName: 'Category', field: 'category', valueFormatter: (c) => c.value || '—' },
                  { headerName: 'Weight', field: 'weight', valueFormatter: (c) => (c.value ? `${c.value} g` : '—'), maxWidth: 120 },
                  { headerName: 'In stock', field: 'currentStock', type: 'numericColumn', maxWidth: 120, cellClass: 'font-semibold' },
                  { headerName: 'Alert at', field: 'threshold', type: 'numericColumn', maxWidth: 110 },
                  {
                    headerName: 'Status', field: 'status', maxWidth: 140,
                    valueFormatter: (c) => STATUS_STYLE[c.value as StockRow['status']]?.label ?? c.value,
                    cellRenderer: (c: { value?: StockRow['status']; data?: StockRow }) => (
                      <span className="flex items-center gap-1.5">
                        <span className={`rounded-full px-2 py-0.5 text-xs ${c.value ? STATUS_STYLE[c.value].className : ''}`}>
                          {c.value ? STATUS_STYLE[c.value].label : '—'}
                        </span>
                        {c.data?.isActive === false && <span className="text-xs text-muted-foreground">hidden</span>}
                      </span>
                    ),
                  },
                  { headerName: 'Last movement', field: 'lastMovementAt', valueFormatter: (c) => dateTime(c.value), minWidth: 170 },
                  {
                    headerName: '', colId: 'actions', width: 150, flex: 0, sortable: false, filter: false, pinned: 'right',
                    cellRenderer: (c: { data?: StockRow }) =>
                      c.data && (
                        <div className="flex h-full items-center justify-end gap-1">
                          <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Stock in ${c.data.name}`} onClick={() => open('in', c.data!.productId)}>
                            <ArrowDownToLine className="h-4 w-4 text-green-700" />
                          </Button>
                          <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Stock out ${c.data.name}`} onClick={() => open('out', c.data!.productId)}>
                            <ArrowUpFromLine className="h-4 w-4 text-red-700" />
                          </Button>
                          <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Count ${c.data.name}`} onClick={() => open('count', c.data!.productId)}>
                            <ClipboardCheck className="h-4 w-4" />
                          </Button>
                        </div>
                      ),
                  },
                ]}
              />
            )}
          </TabsContent>
          <TabsContent value="movements" className="mt-4">
            <DataGrid<InventoryTransaction>
              rows={movements.data ?? []}
              getRowId={(t) => t.id}
              loading={movements.isLoading}
              searchPlaceholder="Search movements…"
              exportName="kv-stock-movements"
              emptyText="No stock movements yet."
              columns={[
                { headerName: 'Date', field: 'date', valueFormatter: (c) => dateTime(c.value), sort: 'desc', minWidth: 170 },
                {
                  headerName: 'Type', field: 'type', maxWidth: 110,
                  cellRenderer: (c: { value?: string }) => (
                    <span className={`rounded px-2 py-0.5 text-[11px] font-bold ${c.value === 'IN' ? 'bg-green-100 text-green-700' : c.value === 'OUT' ? 'bg-red-100 text-red-700' : 'bg-primary/10 text-primary'}`}>
                      {c.value}
                    </span>
                  ),
                },
                { headerName: 'Product', field: 'productName', minWidth: 200, flex: 2 },
                {
                  headerName: 'Qty', field: 'quantity', type: 'numericColumn', maxWidth: 100,
                  valueFormatter: (c) => (c.data?.type === 'OUT' ? `−${Math.abs(c.value)}` : `+${Math.abs(c.value)}`),
                },
                { headerName: 'Reason', field: 'reason', minWidth: 200, flex: 2 },
                { headerName: 'By', colId: 'by', valueGetter: (c) => c.data?.performedByName || '—' },
              ]}
            />
          </TabsContent>
        </Tabs>
      </Card>

      <Dialog open={adjust !== null} onOpenChange={(o) => !o && setAdjust(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{adjust ? MODE_COPY[adjust.mode].title : ''}</DialogTitle>
          </DialogHeader>
          {adjust && (
            <div className="space-y-4">
              <div>
                <Label htmlFor="adjust-product">Product</Label>
                <Select value={adjust.productId} onValueChange={(productId) => setAdjust({ ...adjust, productId })}>
                  <SelectTrigger id="adjust-product" className="mt-1"><SelectValue placeholder="Choose a product" /></SelectTrigger>
                  <SelectContent className="max-h-72">
                    {rows.map((r) => (
                      <SelectItem key={r.productId} value={r.productId}>
                        {r.name}{r.code ? ` (${r.code})` : ''} · {r.currentStock} in stock
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="adjust-qty">{MODE_COPY[adjust.mode].field}</Label>
                <Input
                  id="adjust-qty"
                  type="number"
                  inputMode="numeric"
                  min={adjust.mode === 'count' ? 0 : 1}
                  className="mt-1"
                  value={form.quantity}
                  onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
                />
                {selected && (
                  <p className={`mt-1 text-xs ${tooMany ? 'text-destructive' : 'text-muted-foreground'}`}>
                    {tooMany
                      ? `Only ${selected.currentStock} in stock.`
                      : adjust.mode === 'count' && qtyValid
                        ? `Now ${selected.currentStock}; the difference of ${qty - selected.currentStock} will be recorded.`
                        : `Now ${selected.currentStock} in stock.`}
                  </p>
                )}
              </div>
              <div>
                <Label htmlFor="adjust-reason">Reason</Label>
                <Input
                  id="adjust-reason"
                  className="mt-1"
                  placeholder={MODE_COPY[adjust.mode].reason}
                  value={form.reason}
                  onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
                />
              </div>
              <Button className="w-full" onClick={() => save.mutate()} disabled={!adjust.productId || !qtyValid || !!tooMany || save.isPending}>
                {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {MODE_COPY[adjust.mode].button}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
