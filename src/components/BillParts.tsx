import { useState, type ReactNode, type RefObject } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useReactToPrint } from 'react-to-print';
import { Download, Loader2, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { invoiceConfigService, DEFAULT_INVOICE_CONFIG } from '@/services/invoiceConfig';
import { amountInWords } from '@/lib/amountInWords';
import { downloadPdf } from '@/lib/downloadPdf';
import { A4_CONTENT_PX, PRINT_PAGE_STYLE, printFitToA4 } from '@/lib/printA4';
import { STORE_PHONES_TEXT } from '@/lib/contact';

/** The store's own details, used when the admin hasn't filled in Invoice settings (same as the Contact page). */
const STORE_FALLBACK = {
  companyAddress: '14, Rajaram St, Gnanamoorthy Nagar Extension, Town Planning Colony, Ambattur, Chennai, Tamil Nadu 600053',
  companyPhone: STORE_PHONES_TEXT,
  companyEmail: 'kvszchennai@gmail.com',
};

const useStoreDetails = () => {
  const { data = DEFAULT_INVOICE_CONFIG } = useQuery({
    queryKey: ['invoice-config'],
    queryFn: invoiceConfigService.getInvoiceConfig,
    staleTime: 10 * 60_000,
  });
  return {
    name: data.companyName || 'KV Silver Zone',
    address: data.companyAddress || STORE_FALLBACK.companyAddress,
    phone: data.companyPhone || STORE_FALLBACK.companyPhone,
    email: data.companyEmail || STORE_FALLBACK.companyEmail,
    gstin: data.gstin,
  };
};

/** Letterhead for every bill, receipt and passbook: logo, store name, address, contacts, GSTIN and the document title. */
export const BillHeader = ({ title, children }: { title: string; children?: ReactNode }) => {
  const store = useStoreDetails();
  return (
    <div className="mb-5">
      <div className="flex items-center gap-4 border-b-2 border-gray-800 pb-3">
        <img src="/kvlogo.png" alt="" className="h-16 w-16 shrink-0 object-contain" />
        <div className="flex-1 text-center">
          <h1 className="text-2xl font-bold uppercase tracking-wider">{store.name}</h1>
          <p className="text-[11px] text-gray-600 leading-snug">{store.address}</p>
          <p className="text-[11px] text-gray-600">
            Ph: {store.phone} · {store.email}
          </p>
          {store.gstin && <p className="text-[11px] font-medium text-gray-700">GSTIN: {store.gstin}</p>}
        </div>
        {/* Balances the logo so the name stays centred. */}
        <div className="h-16 w-16 shrink-0" />
      </div>
      <p className="my-2 border-b border-gray-300 pb-1 text-center text-sm font-semibold uppercase tracking-[0.2em]">{title}</p>
      {children}
    </div>
  );
};

/**
 * Amount in words, signature block and closing line, as on a shop's printed bill. Bills the
 * system makes on its own (online orders, online scheme payments, passbook statements) pass
 * `computerGenerated` and carry that line instead of signatures; bills staff make by hand
 * (in-store sales, collections at the shop) keep the signature block.
 */
export const BillFooter = ({
  amount,
  note,
  computerGenerated,
}: {
  amount?: number;
  note?: string;
  /** e.g. "invoice", "receipt", "statement". */
  computerGenerated?: string;
}) => {
  const store = useStoreDetails();
  return (
    <div className="mt-6 text-xs text-gray-700">
      {amount !== undefined && (
        <p className="border-y border-gray-300 py-2">
          <span className="font-semibold">Amount in words: </span>
          {amountInWords(amount)}
        </p>
      )}
      {computerGenerated ? (
        <p className="mt-6 text-center font-medium text-gray-600">
          This is a computer generated {computerGenerated}, no signature required.
        </p>
      ) : (
        <div className="mt-10 flex items-end justify-between">
          <p className="text-gray-500">Customer Signature</p>
          <div className="text-right">
            <p className="font-semibold">For {store.name}</p>
            <p className="mt-8 text-gray-500">Authorised Signatory</p>
          </div>
        </div>
      )}
      <p className="mt-4 border-t border-gray-200 pt-2 text-center text-gray-500">
        {note ?? 'Thank you for shopping with us. Visit again!'}
      </p>
    </div>
  );
};

/** Print and Download PDF buttons for a rendered bill (it may sit in a hidden container). */
export const BillActions = ({
  contentRef,
  filename,
  printLabel = 'Print',
  className = '',
  size = 'sm',
}: {
  contentRef: RefObject<HTMLDivElement>;
  filename: string;
  printLabel?: string;
  className?: string;
  size?: 'sm' | 'default';
}) => {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const print = useReactToPrint({ contentRef, documentTitle: filename, pageStyle: PRINT_PAGE_STYLE, print: printFitToA4 });

  const save = async () => {
    const el = contentRef.current;
    if (!el) return;
    setSaving(true);
    // A bill kept in a `hidden` wrapper has no layout to capture, so show it off-screen while drawing.
    const wrapper = el.parentElement;
    const wasHidden = !!wrapper?.classList.contains('hidden');
    if (wasHidden) wrapper!.classList.replace('hidden', 'fixed');
    if (wasHidden) Object.assign(wrapper!.style, { left: '-10000px', top: '0', width: `${A4_CONTENT_PX}px` });
    try {
      await downloadPdf(el, filename);
    } catch {
      toast({ variant: 'destructive', title: "Couldn't create the PDF", description: 'Please use Print and choose "Save as PDF".' });
    } finally {
      if (wasHidden) {
        wrapper!.classList.replace('fixed', 'hidden');
        Object.assign(wrapper!.style, { left: '', top: '', width: '' });
      }
      setSaving(false);
    }
  };

  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      <Button type="button" variant="outline" size={size} className="gap-1.5" onClick={() => print()}>
        <Printer className="h-3.5 w-3.5" />
        {printLabel}
      </Button>
      <Button type="button" variant="outline" size={size} className="gap-1.5" onClick={() => void save()} disabled={saving}>
        {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
        Download PDF
      </Button>
    </div>
  );
};
