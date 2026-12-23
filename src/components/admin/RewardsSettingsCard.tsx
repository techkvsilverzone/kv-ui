import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Gift, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { walletService, type RewardConfig } from '@/services/wallet';

/** Admin Settings: the referral reward and the joining bonus, each on/off with its amount. */
export default function RewardsSettingsCard() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['admin-rewards-config'], queryFn: walletService.adminGetRewardConfig });
  const [form, setForm] = useState<RewardConfig | null>(null);
  useEffect(() => {
    if (data) setForm(data);
  }, [data]);

  const save = useMutation({
    mutationFn: (config: RewardConfig) => walletService.adminSaveRewardConfig(config),
    onSuccess: (saved) => {
      queryClient.setQueryData(['admin-rewards-config'], saved);
      toast({ title: 'Wallet rewards saved' });
    },
  });

  if (isLoading || !form) {
    return (
      <Card className="flex justify-center p-6"><Loader2 className="h-6 w-6 animate-spin text-primary" /></Card>
    );
  }

  const amountInvalid = (n: number) => !Number.isFinite(n) || n < 0 || n > 100000;

  return (
    <Card className="p-6">
      <h2 className="mb-1 flex items-center gap-2 font-serif text-xl font-semibold"><Gift className="h-5 w-5" /> Wallet rewards</h2>
      <p className="mb-6 text-sm text-muted-foreground">
        Money added to a customer's KV wallet. It can be spent on online orders only, never paid out as cash.
      </p>
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4 rounded-lg border p-4">
          <div className="flex-1">
            <Label htmlFor="reward-referral" className="cursor-pointer">Referral reward</Label>
            <p className="text-xs text-muted-foreground">
              Given to the person who shared their code, once their friend's first order or scheme payment is paid.
            </p>
          </div>
          <div className="w-32">
            <Label htmlFor="reward-referral-amount" className="text-xs">Amount (₹)</Label>
            <Input
              id="reward-referral-amount"
              type="number"
              min={0}
              className="mt-1"
              value={form.referralAmount}
              onChange={(e) => setForm({ ...form, referralAmount: Number(e.target.value) })}
            />
          </div>
          <Switch id="reward-referral" checked={form.referralEnabled} onCheckedChange={(v) => setForm({ ...form, referralEnabled: v })} />
        </div>
        <div className="flex flex-wrap items-end justify-between gap-4 rounded-lg border p-4">
          <div className="flex-1">
            <Label htmlFor="reward-joining" className="cursor-pointer">Joining bonus</Label>
            <p className="text-xs text-muted-foreground">Given to every new account, once per mobile number.</p>
          </div>
          <div className="w-32">
            <Label htmlFor="reward-joining-amount" className="text-xs">Amount (₹)</Label>
            <Input
              id="reward-joining-amount"
              type="number"
              min={0}
              className="mt-1"
              value={form.joiningBonusAmount}
              onChange={(e) => setForm({ ...form, joiningBonusAmount: Number(e.target.value) })}
            />
          </div>
          <Switch id="reward-joining" checked={form.joiningBonusEnabled} onCheckedChange={(v) => setForm({ ...form, joiningBonusEnabled: v })} />
        </div>
      </div>
      {(amountInvalid(form.referralAmount) || amountInvalid(form.joiningBonusAmount)) && (
        <p className="mt-3 text-sm text-destructive">Amounts must be between ₹0 and ₹1,00,000.</p>
      )}
      <Button
        className="mt-6"
        onClick={() => save.mutate(form)}
        disabled={save.isPending || amountInvalid(form.referralAmount) || amountInvalid(form.joiningBonusAmount)}
      >
        {save.isPending ? 'Saving…' : 'Save rewards'}
      </Button>
    </Card>
  );
}
