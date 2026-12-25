/**
 * Pure invoice HTML generation.
 *
 * No Expo / native imports: this module can be tested in plain Node and imported
 * anywhere an invoice markup string is needed. `src/lib/invoice.ts` adds the
 * expo-print / expo-sharing export step on top.
 *
 * Builds an A4-portrait invoice from a stored order snapshot:
 *   - centred business name ("Hibbullah") at the top
 *   - prominent INVOICE heading
 *   - left: business name + address (address omitted when not configured)
 *   - right: order number, order date, payment method
 *   - full-width product table: Product | Quantity | Original Price | Discount (%) |
 *     Discount Price | Final Price
 *   - right-aligned Subtotal and Total below the table; Total bold, boxed by
 *     black rules above and below
 *   - thin grey row dividers; black rules around the header and total rows
 *
 * Money figures come from the order snapshot (`orders` + `order_items`), never from
 * live product rows, so the invoice always reflects what was actually charged.
 */

import { config } from '../constants/config'
import { toDate } from '../utils/date'
import type { Order } from '../types/order'

/** Two-decimal money formatting used inside the invoice PDF. */
export const money = (value: number): string => {
  const amount = Number.isFinite(Number(value)) ? Number(value) : 0;
  return `${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TK`;
};

/**
 * Business address printed on the invoice. It is intentionally absent:
 * `src/constants/config.ts` configures `appName` only, and there is no stored
 * business address anywhere in the app configuration. Rather than invent a
 * placeholder, the address line is omitted from the invoice. Report exactly what
 * is missing: a configured business address is required before an address line can
 * appear on issued invoices.
 */
export const businessAddress: string | null = null;

/**
 * Original (pre-discount) unit price, derived from the stored final unit price and
 * the stored discount percent. When no discount applies, original == final.
 *
 * Floating-point division is rounded to 2dp so the backwards computation lands on a
 * clean amount (e.g. final 90 with 10% discount -> original 100).
 */
export function originalUnitPrice(item: {
  unitPrice: number;
  discountPercent: number;
  originalUnitPrice?: number;
}): number {
  const { unitPrice, discountPercent } = item;
  if (item.originalUnitPrice != null && Number.isFinite(item.originalUnitPrice)) {
    return item.originalUnitPrice;
  }
  // A 100% discount is valid; dividing by (1 - 1) would print "৳ Infinity".
  if (!discountPercent || discountPercent <= 0 || discountPercent >= 100) return unitPrice;
  return Number((unitPrice / (1 - discountPercent / 100)).toFixed(2));
}

/** Discount (savings) per unit = original - final. */
export function discountUnitPrice(item: { unitPrice: number; discountPercent: number }): number {
  const { unitPrice, discountPercent } = item;
  if (!discountPercent || discountPercent <= 0 || discountPercent >= 100) return 0;
  return Number((originalUnitPrice(item) - unitPrice).toFixed(2));
}

/** Escapes text for safe placement inside HTML attributes / text nodes. */
export const esc = (value: string): string =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/**
 * Builds the invoice HTML. A4 portrait, white background, black typography.
 */
export function buildInvoiceHtml(order: Order): string {
  const items = order.items || [];
  const businessName = esc(config.appName);

  const orderNumber = esc(order.orderNumber || '—');
  const parsedOrderDate = order.createdAt ? toDate(order.createdAt) : null;
  const orderDate = esc(
    parsedOrderDate
      ? new Intl.DateTimeFormat('en-US', {
          month: 'long',
          day: 'numeric',
          year: 'numeric',
          timeZone: 'Asia/Dhaka',
        }).format(parsedOrderDate)
      : '—',
  );
  const paymentLabel = order.paymentMethod
    ? order.paymentMethod.toLowerCase().replace(/_/g, ' ')
    : '—';
  const paymentMethod = esc(
    paymentLabel.charAt(0).toUpperCase() + paymentLabel.slice(1),
  );

  // Per-line computations from the stored snapshot. The displayed Subtotal uses the
  // order's stored subtotal (source of truth); per-row figures are computed from the
  // item snapshot so the Discount Price / Final Price columns are accurate.
  const rows = items.map((item) => {
    const finalUnit = Number(item.unitPrice || 0);
    const quantity = Number(item.quantity || 0);
    const discountPercent = Number(item.discountPercent || 0);
    const originalUnit = originalUnitPrice(item);

    const lineFinal = finalUnit * quantity;

    return {
      productName: esc(item.productName || 'Unnamed product'),
      quantity: String(quantity),
      originalPrice: money(originalUnit),
      discountPercent: discountPercent ? `${discountPercent}%` : '—',
      // Discount Price is the discounted unit price; Final Price is the
      // actual line amount (unit price × quantity), as shown in the approved
      // customer reference. The persisted line total is the historical source.
      discountPrice: discountPercent > 0 ? money(finalUnit) : '—',
      finalPrice: money(Number(item.total ?? lineFinal)),
      lineFinal: money(Number(item.total ?? lineFinal)),
    };
  });

  // The order's stored subtotal is the source of truth for what was charged; it is
  // the sum of item final prices. Round to 2dp for display.
  const orderSubtotal = Number(order.subtotal || 0);
  const orderDiscount = Number(order.discount || 0);
  const deliveryFee = Number(order.deliveryFee || 0);
  const orderTotal = Number(order.total || 0);

  const rowsHtml = rows
    .map(
      (r) => `
    <tr>
      <td class="product">${r.productName}</td>
      <td class="quantity">${r.quantity}</td>
      <td class="price">${r.originalPrice}</td>
      <td class="price">${r.discountPercent}</td>
      <td class="price">${r.discountPrice}</td>
      <td class="price final">${r.finalPrice}</td>
    </tr>`,
    )
    .join('');

  return `
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Invoice ${orderNumber}</title>
<style>
  @page {
    size: A4 portrait;
    margin: 0;
  }
  * {
    box-sizing: border-box;
  }
  body {
    font-family: Arial, Helvetica, sans-serif;
    font-size: 9.5px;
    color: #0a0a0a;
    margin: 0;
    padding: 0;
    line-height: 1.35;
  }
  .page {
    width: 210mm;
    min-height: 297mm;
    padding: 8mm 18mm 16mm;
    background: #ffffff;
  }
  .brand {
    text-align: center;
    font-size: 18px;
    font-weight: 700;
    letter-spacing: 0;
    margin-bottom: 40px;
  }
  .brand-small {
    text-align: center;
    font-size: 8px;
    color: #555555;
    letter-spacing: 0.5px;
    margin-bottom: 14px;
  }
  .invoice-heading {
    font-size: 25px;
    font-weight: 700;
    letter-spacing: 0;
    text-align: left;
    margin: 0 0 24px;
  }
  .info {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 24px;
    margin-bottom: 28px;
  }
  .info-col {
    min-width: 0;
    flex: 1;
  }
  .customer-col {
    flex: 1.15;
  }
  .customer-name {
    font-size: 11px;
    font-weight: 500;
    color: #111111;
    margin: 0 0 3px;
  }
  .customer-address {
    font-size: 10px;
    line-height: 1.45;
    color: #222222;
    white-space: normal;
  }
  .order-col {
    flex: 1;
  }
  .order-row {
    display: flex;
    gap: 12px;
    font-size: 10px;
    line-height: 1.45;
    margin: 0 0 3px;
  }
  .order-label {
    flex: 0 0 122px;
    color: #222222;
  }
  .order-value {
    flex: 1;
    min-width: 0;
    color: #111111;
  }
  table.invoice-table {
    width: 100%;
    table-layout: fixed;
    border-collapse: collapse;
    margin-bottom: 18px;
  }
  table.invoice-table th:nth-child(1),
  table.invoice-table td:nth-child(1) { width: 25%; }
  table.invoice-table th:nth-child(2),
  table.invoice-table td:nth-child(2) { width: 10%; }
  table.invoice-table th:nth-child(3),
  table.invoice-table td:nth-child(3) { width: 15%; }
  table.invoice-table th:nth-child(4),
  table.invoice-table td:nth-child(4) { width: 14%; }
  table.invoice-table th:nth-child(5),
  table.invoice-table td:nth-child(5) { width: 18%; }
  table.invoice-table th:nth-child(6),
  table.invoice-table td:nth-child(6) { width: 18%; }
  table.invoice-table thead { display: table-header-group; }
  table.invoice-table tr { page-break-inside: avoid; break-inside: avoid; }
  table.invoice-table thead tr {
    border-top: 1.5px solid #0a0a0a;
    border-bottom: 1.5px solid #0a0a0a;
  }
  table.invoice-table th {
    font-size: 7.5px;
    font-weight: 700;
    letter-spacing: 0;
    color: #222222;
    padding: 6px 4px;
    text-align: left;
    border-bottom: 1.5px solid #0a0a0a;
  }
  table.invoice-table th.quantity,
  table.invoice-table td.quantity { text-align: center; }
  table.invoice-table th.price,
  table.invoice-table td.price {
    text-align: right;
    white-space: nowrap;
  }
  table.invoice-table th.product,
  table.invoice-table td.product {
    text-align: left;
  }
  table.invoice-table tbody tr {
    border-bottom: 0.5px solid #bbbbbb;
  }
  table.invoice-table tbody tr:last-child {
    border-bottom: none;
  }
  table.invoice-table td {
    font-size: 8.5px;
    padding: 5px 4px;
    vertical-align: top;
  }
  table.invoice-table td.product {
    text-align: left;
  }
  table.invoice-table td.quantity {
    text-align: center;
  }
  .totals {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    width: 100%;
    margin-top: 4px;
  }
  .totals-row {
    display: flex;
    justify-content: flex-end;
    width: 100%;
    font-size: 9px;
    padding: 3px 0;
  }
  .totals-row .label {
    min-width: 90px;
    text-align: right;
    margin-right: 10px;
    color: #333333;
  }
  .totals-row .value {
    font-variant-numeric: tabular-nums;
  }
  .totals-row.subtotal .value {
    color: #0a0a0a;
  }
  .totals-row.total {
    border-top: 1.5px solid #0a0a0a;
    border-bottom: 1.5px solid #0a0a0a;
    margin-top: 2px;
    padding-top: 4px;
    padding-bottom: 4px;
  }
  .totals-row.total .label {
    font-weight: 700;
    color: #0a0a0a;
  }
  .totals-row.total .value {
    font-weight: 700;
    color: #0a0a0a;
    font-size: 10px;
  }
  .footer {
    margin-top: 24px;
    font-size: 7px;
    color: #777777;
    text-align: center;
    border-top: 0.5px solid #dddddd;
    padding-top: 6px;
  }
  @media print {
    body { -webkit-print-color-adjust: exact; }
  }
</style>
</head>
<body>
  <div class="page">
    <div class="brand">${businessName}</div>
    <div class="invoice-heading">INVOICE</div>

    <div class="info">
      <div class="info-col customer-col">
        <div class="customer-name">${esc(order.customerName || '—')}</div>
        ${order.address ? `<div class="customer-address">${esc(order.address).replace(/,\s*/g, '<br>')}</div>` : ''}
      </div>
      <div class="info-col order-col">
        <div class="order-row"><span class="order-label">Order Number:</span><span class="order-value">${orderNumber}</span></div>
        <div class="order-row"><span class="order-label">Order Date:</span><span class="order-value">${orderDate}</span></div>
        <div class="order-row"><span class="order-label">Payment Method:</span><span class="order-value">${paymentMethod}</span></div>
      </div>
    </div>

    <table class="invoice-table">
      <thead>
        <tr>
          <th class="product">Product</th>
          <th class="quantity">Quantity</th>
          <th class="price">Original Price</th>
          <th class="price">Discount (%)</th>
          <th class="price">Discount Price</th>
          <th class="price">Final Price</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <div class="totals">
      <div class="totals-row subtotal">
        <span class="label">Subtotal</span>
        <span class="value">${money(orderSubtotal)}</span>
      </div>
      ${orderDiscount > 0 ? `
      <div class="totals-row">
        <span class="label">Discount</span>
        <span class="value">-${money(orderDiscount)}</span>
      </div>` : ''}
      ${deliveryFee > 0 ? `
      <div class="totals-row delivery">
        <span class="label">Delivery fee</span>
        <span class="value">${money(deliveryFee)}</span>
      </div>` : ''}
      <div class="totals-row total">
        <span class="label">Total</span>
        <span class="value">${money(orderTotal)}</span>
      </div>
    </div>

  </div>
</body>
</html>
`;
}
