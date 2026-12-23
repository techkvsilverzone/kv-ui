import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { adminService } from '@/services/admin';
import { schemePlanService, type SchemePlan } from '@/services/schemePlan';

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

/** What the amount must be for this plan, or null when the plan takes no amount (flexible). */
export function schemeAmountError(plan: SchemePlan | undefined, amount: number): string | null {
  if (!plan || plan.paymentMode === 'FLEXIBLE') return null;
  if (plan.monthlyAmounts.length > 0) {
    return plan.monthlyAmounts.includes(amount) ? null : 'Pick a monthly amount';
  }
  const min = plan.minPaymentAmount ?? 0;
  return Number.isInteger(amount) && amount >= min && amount > 0 ? null : `Enter a whole amount of at least ${inr(min)}`;
}

/** Admin/staff: open a savings scheme for an existing customer at the shop. */
export default function EnrolSchemeDialog({
  customer,
  onClose,
}: {
  customer: { id: string; name: string } | null;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [planId, setPlanId] = useState('');
  const [amount, setAmount] = useState('');
  const [holderName, setHolderName] = useState('');
  const { data: plans = [], isLoading } = useQuery({
    queryKey: ['scheme-plans'],
    queryFn: schemePlanService.getPlans,
    enabled: !!customer,
  });

  useEffect(() => {
    setPlanId('');
    setAmount('');
    setHolderName(customer?.name ?? '');
  }, [customer]);

  const plan = plans.find((p) => p._id === planId);
  const flexible = plan?.paymentMode === 'FLEXIBLE';
  const value = flexible ? (plan?.minPaymentAmount ?? 0) : Number(amount);
  const amountError = schemeAmountError(plan, value);
  const nameError = holderName.trim().length < 2 ? "Enter the scheme holder's name" : null;

  const enrol = useMutation({
    mutationFn: () =>
      adminService.enrollCustomerInScheme(customer!.id, { schemeType: plan!.type, monthlyAmount: value, holderName: holderName.trim() }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-savings'] });
      toast({
        title: 'Scheme opened',
        description: `${plan?.name} for ${holderName.trim()}. The passbook number is issued with the first payment (Savings tab → + Payment).`,
      });
      onClose();
    },
  });

  return (
    <Dialog open={!!customer} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif">Enrol {customer?.name} in a scheme</DialogTitle>
          <DialogDescription>The scheme shows in the customer's account straight away.</DialogDescription>
        </DialogHeader>
        {isLoading ? (
          <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
        ) : plans.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">No schemes are open for enrolment.</p>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (plan && !amountError && !nameError) enrol.mutate();
            }}
          >
            <div>
              <Label>Scheme</Label>
              <Select value={planId} onValueChange={(id) => { setPlanId(id); setAmount(''); }}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="Choose a scheme" /></SelectTrigger>
                <SelectContent>
                  {plans.map((p) => <SelectItem key={p._id} value={p._id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {plan && !flexible && (
              <div>
                <Label htmlFor="enrol-amount">Monthly amount</Label>
                {plan.monthlyAmounts.length > 0 ? (
                  <Select value={amount} onValueChange={setAmount}>
                    <SelectTrigger id="enrol-amount" className="mt-1"><SelectValue placeholder="Choose an amount" /></SelectTrigger>
                    <SelectContent>
                      {plan.monthlyAmounts.map((a) => <SelectItem key={a} value={String(a)}>{inr(a)} / month</SelectItem>)}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input id="enrol-amount" type="number" inputMode="numeric" className="mt-1" min={plan.minPaymentAmount}
                    placeholder={`At least ${inr(plan.minPaymentAmount ?? 0)}`} value={amount} onChange={(e) => setAmount(e.target.value)} />
                )}
                {amount !== '' && amountError && <p className="mt-1 text-xs text-destructive">{amountError}</p>}
              </div>
            )}
            {plan && flexible && (
              <p className="text-sm text-muted-foreground">No fixed amount: any payment of at least {inr(plan.minPaymentAmount ?? 0)}.</p>
            )}
            <div>
              <Label htmlFor="enrol-holder">Scheme holder's name</Label>
              <Input id="enrol-holder" className="mt-1" placeholder="Who is this scheme for?" value={holderName} onChange={(e) => setHolderName(e.target.value)} />
              {nameError && holderName !== '' && <p className="mt-1 text-xs text-destructive">{nameError}</p>}
            </div>
            <Button type="submit" className="w-full" disabled={!plan || !!amountError || !!nameError || enrol.isPending}>
              {enrol.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Open scheme
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
