import { forwardRef } from 'react';
import type { Order } from '@/services/order';
import { BillHeader, BillFooter } from '@/components/BillParts';

interface InvoiceViewProps {
  order: Order;
  customerName?: string;
  customerEmail?: string;
}

const formatPrice = (price: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(price);

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

/**
 * Read-only invoice layout. Pass a `ref` when using react-to-print.
 * Styled for clean browser printing via @media print rules.
 */
const InvoiceView = forwardRef<HTMLDivElement, InvoiceViewProps>(
  ({ order, customerName, customerEmail }, ref) => {
    const subtotal = order.subtotal;
    const discount = order.couponDiscount ?? 0;
    const tax = order.taxAmount;
    const taxable = subtotal - discount;
    const gstPercent = taxable > 0 ? Math.round((tax / taxable) * 1000) / 10 : 3;
    const isInStore = order.channel === 'OFFLINE';
    const isEstimate = order.billType === 'ESTIMATE';
    const wallet = order.walletAmount ?? 0;
    const buyer = order.buyer;
    // Server-generated sequential invoice number; falls back to the order id for
    // orders created before invoice numbering shipped.
    const invoiceNumber = order.invoiceNumber ?? (order.id ?? order._id ?? '').slice(-10).toUpperCase();

    return (
      <div
        ref={ref}
        className="bg-white text-gray-900 p-8 max-w-2xl mx-auto print:p-6 print:shadow-none"
        style={{ fontFamily: 'sans-serif' }}
      >
        <BillHeader title={isEstimate ? 'Estimate' : 'Tax Invoice'}>
          <div className="flex justify-between text-sm">
            <p><span className="text-gray-500">{isEstimate ? 'Estimate No: ' : 'Invoice No: '}</span><span className="font-semibold">{invoiceNumber}</span></p>
            <p><span className="text-gray-500">Date: </span><span className="font-semibold">{formatDate(order.createdAt)}</span></p>
          </div>
        </BillHeader>

        {/* Bill To */}
        <div className="grid grid-cols-2 gap-6 mb-8 text-sm">
          <div>
            <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Bill To</p>
            <p className="font-semibold">{customerName ?? `${order.shippingAddress.firstName} ${order.shippingAddress.lastName}`.trim()}</p>
            {customerEmail && <p className="text-gray-600">{customerEmail}</p>}
            {order.shippingAddress.phone && <p className="text-gray-600">{order.shippingAddress.phone}</p>}
            {isInStore && order.shippingAddress.address && <p className="text-gray-600">{order.shippingAddress.address}</p>}
            {buyer?.type === 'COMPANY' && (
              <p className="text-gray-700">
                {buyer.company && <>{buyer.company}<br /></>}
                GSTIN: <span className="font-medium">{buyer.gstin}</span>
              </p>
            )}
            {buyer?.type === 'INDIVIDUAL' && buyer.pan && (
              <p className="text-gray-700">PAN: <span className="font-medium">{buyer.pan}</span></p>
            )}
          </div>
          {isInStore ? (
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Sold At</p>
              <p className="text-gray-700 leading-relaxed">
                {order.saleLocation || 'In-store'}
                {order.soldBy?.name && <><br />Billed by {order.soldBy.name}</>}
              </p>
            </div>
          ) : (
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Ship To</p>
              <p className="text-gray-700 leading-relaxed">
                {order.shippingAddress.address},<br />
                {order.shippingAddress.city}, {order.shippingAddress.state} – {order.shippingAddress.pincode}
              </p>
            </div>
          )}
        </div>

        {/* Line Items */}
        <table className="w-full text-sm mb-6 border border-gray-300">
          <thead>
            <tr className="bg-gray-100 text-left text-xs text-gray-600 uppercase">
              <th className="py-2 px-3">#</th>
              <th className="py-2 px-3">Item</th>
              <th className="py-2 px-3 text-center">Weight</th>
              <th className="py-2 px-3 text-center">Qty</th>
              <th className="py-2 px-3 text-right">Unit Price</th>
              <th className="py-2 px-3 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item, i) => (
              <tr key={i} className="border-b border-gray-100">
                <td className="py-2 px-3 text-gray-400">{i + 1}</td>
                <td className="py-2 px-3">{item.name}</td>
                <td className="py-2 px-3 text-center text-gray-600">{item.weight ? `${item.weight} g` : '—'}</td>
                <td className="py-2 px-3 text-center">{item.quantity}</td>
                <td className="py-2 px-3 text-right">{formatPrice(item.price)}</td>
                <td className="py-2 px-3 text-right font-medium">{formatPrice(item.price * item.quantity)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totals */}
        <div className="flex justify-end mb-8">
          <div className="w-56 text-sm space-y-1.5">
            <div className="flex justify-between">
              <span className="text-gray-600">Subtotal</span>
              <span>{formatPrice(subtotal)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between">
                <span className="text-gray-600">Discount{order.couponCode ? ` (${order.couponCode})` : ''}</span>
                <span>−{formatPrice(discount)}</span>
              </div>
            )}
            {!isEstimate && (
              <div className="flex justify-between">
                <span className="text-gray-600">GST ({gstPercent}%)</span>
                <span>{formatPrice(tax)}</span>
              </div>
            )}
            {order.deliveryFee > 0 && (
              <div className="flex justify-between">
                <span className="text-gray-600">Delivery</span>
                <span>{formatPrice(order.deliveryFee)}</span>
              </div>
            )}
            {order.giftWrapFee > 0 && (
              <div className="flex justify-between">
                <span className="text-gray-600">Gift wrapping</span>
                <span>{formatPrice(order.giftWrapFee)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-base border-t border-gray-300 pt-2 mt-2">
              <span>Total</span>
              <span>{formatPrice(order.totalAmount)}</span>
            </div>
            {wallet > 0 && (
              <>
                <div className="flex justify-between">
                  <span className="text-gray-600">Paid from wallet</span>
                  <span>−{formatPrice(wallet)}</span>
                </div>
                <div className="flex justify-between font-semibold">
                  <span>Paid online</span>
                  <span>{formatPrice(order.totalAmount - wallet)}</span>
                </div>
              </>
            )}
          </div>
        </div>

        {isEstimate && (
          <p className="mb-4 text-xs text-gray-600">This is an estimate, not a tax invoice: no GST has been charged.</p>
        )}

        {/* Payment Info */}
        <div className="text-sm text-gray-600 mb-6">
          <span className="font-medium">Payment Method: </span>
          {({ cash: 'Cash', upi: 'UPI', card: 'Card', razorpay: 'Online (Razorpay)', cod: 'Cash on delivery' } as Record<string, string>)[
            order.paymentMethod?.toLowerCase()
          ] ?? order.paymentMethod}
        </div>

        {/* Online orders are billed by the system; in-store bills are made by staff and signed. */}
        <BillFooter amount={order.totalAmount} computerGenerated={isInStore ? undefined : 'invoice'} />
      </div>
    );
  },
);

InvoiceView.displayName = 'InvoiceView';

export default InvoiceView;
