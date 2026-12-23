import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { walletService, WALLET_KIND_LABELS } from '@/services/wallet';

const inr = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/** Admin: one customer's wallet balance, history, and a correction (add or take, with a reason). */
export default function CustomerWalletDialog({
  customer,
  onClose,
}: {
  customer: { id: string; name: string } | null;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const { data, isLoading } = useQuery({
    queryKey: ['admin-wallet', customer?.id],
    queryFn: () => walletService.adminGetWallet(customer!.id),
    enabled: !!customer,
  });

  const adjust = useMutation({
    mutationFn: () => walletService.adminAdjust(customer!.id, Number(amount), note.trim()),
    onSuccess: (wallet) => {
      queryClient.setQueryData(['admin-wallet', customer?.id], wallet);
      void queryClient.invalidateQueries({ queryKey: ['admin-wallet-balances'] });
      setAmount('');
      setNote('');
      toast({ title: 'Wallet updated', description: `New balance ${inr(wallet.balance)}` });
    },
  });

  const value = Number(amount);
  return (
    <Dialog open={!!customer} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-serif">{customer?.name}'s wallet</DialogTitle>
        </DialogHeader>
        {isLoading || !data ? (
          <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
        ) : (
          <div className="space-y-5">
            <p className="text-3xl font-bold">{inr(data.balance)}</p>
            <div className="max-h-64 divide-y overflow-y-auto rounded-lg border text-sm">
              {data.transactions.length === 0 ? (
                <p className="p-4 text-center text-muted-foreground">No wallet activity yet.</p>
              ) : (
                data.transactions.map((t) => (
                  <div key={t._id} className="flex items-start justify-between gap-3 px-3 py-2">
                    <div>
                      <p className="font-medium">{WALLET_KIND_LABELS[t.kind] ?? t.kind}</p>
                      <p className="text-xs text-muted-foreground">
                        {t.note} · {new Date(t.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                      </p>
                    </div>
                    <span className={t.amount < 0 ? 'text-red-600' : 'text-green-700'}>
                      {t.amount < 0 ? '−' : '+'}{inr(Math.abs(t.amount))}
                    </span>
                  </div>
                ))
              )}
            </div>
            <div className="space-y-3 rounded-lg border p-3">
              <p className="text-sm font-medium">Correct the balance</p>
              <div className="grid grid-cols-[120px_1fr] gap-3">
                <div>
                  <Label htmlFor="wallet-adjust-amount" className="text-xs">Amount (₹)</Label>
                  <Input id="wallet-adjust-amount" type="number" className="mt-1" placeholder="+100 or -50" value={amount} onChange={(e) => setAmount(e.target.value)} />
                </div>
                <div>
                  <Label htmlFor="wallet-adjust-note" className="text-xs">Reason</Label>
                  <Input id="wallet-adjust-note" className="mt-1" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
                </div>
              </div>
              <Button size="sm" onClick={() => adjust.mutate()} disabled={adjust.isPending || !value || !note.trim()}>
                {adjust.isPending ? 'Saving…' : value < 0 ? `Take ${inr(Math.abs(value))}` : value > 0 ? `Add ${inr(value)}` : 'Save'}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
