import { useRef } from 'react';
import InvoiceView from '@/components/InvoiceView';
import { BillActions } from '@/components/BillParts';
import type { Order } from '@/services/order';

/** Print or save an order's tax invoice (rendered off-screen) — online orders and in-store sales alike. */
export default function PrintInvoiceButton({
  order,
  label = 'Print invoice',
  size = 'sm',
}: { order: Order; label?: string; size?: 'sm' | 'default' }) {
  const ref = useRef<HTMLDivElement>(null);

  return (
    <>
      <BillActions contentRef={ref} filename={`KV-Silver-Zone-${order.invoiceNumber ?? order.id}`} printLabel={label} size={size} />
      <div className="hidden">
        <InvoiceView ref={ref} order={order} />
      </div>
    </>
  );
}
