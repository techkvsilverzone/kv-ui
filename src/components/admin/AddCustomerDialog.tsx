import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { adminService } from '@/services/admin';

/** Admin/staff: add a customer at the shop, then optionally enrol them in a scheme straight away. */
export default function AddCustomerDialog({
  open,
  onClose,
  onEnrol,
}: {
  open: boolean;
  onClose: () => void;
  onEnrol: (customer: { id: string; name: string }) => void;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ name: '', phone: '', email: '' });
  const [added, setAdded] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    if (open) {
      setForm({ name: '', phone: '', email: '' });
      setAdded(null);
    }
  }, [open]);

  const mobile = form.phone.replace(/\D/g, '').slice(-10);
  const nameError = form.name.trim().length < 2 ? "Enter the customer's name" : null;
  const phoneError = /^[6-9]\d{9}$/.test(mobile) ? null : 'Enter a 10-digit mobile number';

  const add = useMutation({
    mutationFn: () => adminService.addCustomer({ name: form.name.trim(), phone: mobile, email: form.email.trim() || undefined }),
    onSuccess: (user) => {
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      setAdded({ id: user.id, name: user.name });
      toast({ title: 'Customer added', description: `${user.name} can sign in with a code sent to ${mobile}.` });
    },
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif">{added ? 'Customer added' : 'Add a customer'}</DialogTitle>
          <DialogDescription>
            {added
              ? `${added.name} can now sign in on the website or app with a code sent to their WhatsApp.`
              : 'No password needed: the customer signs in with a code sent to their mobile.'}
          </DialogDescription>
        </DialogHeader>
        {added ? (
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={onClose}>Done</Button>
            <Button className="flex-1" onClick={() => { onClose(); onEnrol(added); }}>Enrol in a scheme</Button>
          </div>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!nameError && !phoneError) add.mutate();
            }}
          >
            <div>
              <Label htmlFor="add-customer-name">Name</Label>
              <Input id="add-customer-name" className="mt-1" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              {form.name !== '' && nameError && <p className="mt-1 text-xs text-destructive">{nameError}</p>}
            </div>
            <div>
              <Label htmlFor="add-customer-phone">Mobile number</Label>
              <Input id="add-customer-phone" type="tel" inputMode="numeric" className="mt-1" placeholder="10-digit mobile"
                value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              {form.phone !== '' && phoneError && <p className="mt-1 text-xs text-destructive">{phoneError}</p>}
            </div>
            <div>
              <Label htmlFor="add-customer-email">Email <span className="text-muted-foreground">(optional)</span></Label>
              <Input id="add-customer-email" type="email" className="mt-1" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <Button type="submit" className="w-full" disabled={!!nameError || !!phoneError || add.isPending}>
              {add.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Add customer
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
