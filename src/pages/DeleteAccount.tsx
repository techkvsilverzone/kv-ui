import { Mail, Phone, UserX } from 'lucide-react';
import Seo from '@/components/Seo';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';

const STORE_EMAIL = 'kvszchennai@gmail.com';
const STORE_PHONE = '+918825649680';

/**
 * How to delete a KV Silver Zone account (Google Play requires this page, reachable in the app
 * and on the web). Deletion is done by the shop on request; the admin panel deletes the customer.
 */
const DeleteAccount = () => {
  const { user } = useAuth();
  const body = [
    'Please delete my KV Silver Zone account and personal data.',
    '',
    `Name: ${user?.name ?? ''}`,
    `Email: ${user?.email ?? ''}`,
    `Mobile: ${user?.phone ?? ''}`,
  ].join('\n');
  const mailto = `mailto:${STORE_EMAIL}?subject=${encodeURIComponent('Account deletion request')}&body=${encodeURIComponent(body)}`;

  return (
    <div className="min-h-screen bg-background">
      <Seo title="Delete your account" description="How to delete your KV Silver Zone account and personal data." />
      <div className="container mx-auto max-w-3xl px-4 py-16">
        <div className="mb-4 flex items-center gap-3">
          <UserX className="h-5 w-5 text-muted-foreground" strokeWidth={1.5} />
          <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Your account</span>
        </div>
        <h1 className="mb-6 font-serif text-4xl font-normal text-primary">Delete your account</h1>

        <div className="space-y-6 text-sm leading-relaxed text-muted-foreground">
          <p>
            You can ask us to delete your KV Silver Zone account (website and app) at any time. Send the request from the
            email address or mobile number on your account so we can confirm it's you. We delete the account within 7
            working days and confirm by email.
          </p>

          <div className="flex flex-wrap gap-3">
            <Button asChild className="gap-2">
              <a href={mailto}>
                <Mail className="h-4 w-4" /> Email a deletion request
              </a>
            </Button>
            <Button asChild variant="outline" className="gap-2">
              <a href={`tel:${STORE_PHONE}`}>
                <Phone className="h-4 w-4" /> Call (+91) 88256 49680
              </a>
            </Button>
            <Button asChild variant="outline" className="gap-2">
              <a href="tel:+919092224666">
                <Phone className="h-4 w-4" /> Call (+91) 90922 24666
              </a>
            </Button>
          </div>

          <div>
            <h2 className="mb-2 font-serif text-xl font-medium text-primary">What we delete</h2>
            <p>
              Your login, profile, saved addresses, cart, wishlist, notifications, app notification tokens and ID proof
              documents.
            </p>
          </div>

          <div>
            <h2 className="mb-2 font-serif text-xl font-medium text-primary">What we have to keep</h2>
            <p>
              Tax invoices and payment records for orders, and the ledger of any savings scheme payments, are kept for 8
              years as Indian tax and accounting law requires. They are used for nothing else. If you have an active savings
              scheme, please settle or close it with us before the account is deleted.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DeleteAccount;
