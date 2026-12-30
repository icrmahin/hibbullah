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
 * live product rows. The header subtotal is gross regular-price value; the per-line
 * savings and delivery charge reconcile it to the sum of payable line totals.
 */

import { config } from '../constants/config'
import { formatDateLongDhaka } from '../utils/date'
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
 * A4 page size handed to expo-print, in points (72 ppi).
 *
 * expo-print's Android implementation converts width/height to a physical
 * media size at 72 ppi (`width / (72/1000)` mils), so the values are points,
 * not CSS pixels. Passing 794x1123 (A4 at 96 dpi) therefore created an
 * ~11.0in x 15.6in page: the 210mm (595pt) of A4 content filled only about
 * 75% of the width and every CSS `px` font shrank by a further 72/96. A4 is
 * 595.28 x 841.89 pt, hence 595 x 842.
 */
export const A4_PRINT_SIZE = { width: 595, height: 842 } as const;

const round2 = (value: number): number => Number(value.toFixed(2));

const hasSnapshot = (item: { originalUnitPrice?: number }): boolean =>
  item.originalUnitPrice != null && Number.isFinite(Number(item.originalUnitPrice));

/**
 * Original (pre-discount) unit price. The stored snapshot
 * (`originalUnitPrice`, written by create_order since the snapshot
 * migration) wins. Without a snapshot it is reconstructed from the stored
 * final unit price and discount percent, rounded to 2dp so the backwards
 * computation lands on a clean amount (final 90 at 10% off -> original 100).
 *
 * Returns `null` only when neither source can produce a value: no snapshot
 * and a 100% discount (division by zero) or an unknown percent. Callers
 * display that as an explicit unknown instead of a fabricated price.
 * A known 0% discount means original == final.
 */
export function originalUnitPrice(item: {
  unitPrice: number;
  discountPercent?: number;
  originalUnitPrice?: number;
  discountSnapshotKnown?: boolean;
}): number | null {
  const { unitPrice, discountPercent } = item;
  if (item.discountSnapshotKnown === false) return null;
  if (hasSnapshot(item)) return Number(item.originalUnitPrice);
  if (discountPercent == null || !Number.isFinite(discountPercent)) return null;
  if (discountPercent === 0) return unitPrice;
  // A 100% discount is valid; dividing by (1 - 1) would print "Infinity".
  if (discountPercent < 0 || discountPercent >= 100) return null;
  return round2(unitPrice / (1 - discountPercent / 100));
}

/**
 * Discount (savings) per unit = original - final. The amount saved, not the
 * discounted price (the invoice's "Discount Price" column shows the
 * discounted unit price; see `priceCells`). Returns 0 when there is no
 * discount or when the original price is unknowable from stored data —
 * aggregates use this, so an unknown legacy discount contributes nothing
 * rather than a made-up figure.
 */
export function discountUnitPrice(item: {
  unitPrice: number;
  discountPercent?: number;
  originalUnitPrice?: number;
  discountSnapshotKnown?: boolean;
}): number {
  const original = originalUnitPrice(item);
  if (original == null) return 0;
  return round2(Math.max(0, original - Number(item.unitPrice || 0)));
}

/**
 * The payable line total is always the discounted unit price multiplied by quantity.
 * The stored total is deliberately ignored because historical rows may contain a
 * per-unit value or a stale amount after a quantity change.
 */
export function lineTotalOf(item: {
  unitPrice: number;
  quantity: number;
  total: number;
}): number {
  // The line total is always the discounted unit price multiplied by quantity.
  // A persisted total can be stale or represent a pre-discount amount on legacy rows.
  return round2(Number(item.unitPrice || 0) * Number(item.quantity || 0));
}

/**
 * The per-unit and line-total cells shared by invoices and statements.
 * The discount cell shows both the percentage and the amount saved per unit.
 * A known zero discount renders as 0%; an unknown historical snapshot stays explicit.
 */
export function priceCells(item: {
  unitPrice: number;
  discountPercent?: number;
  originalUnitPrice?: number;
  discountSnapshotKnown?: boolean;
  quantity: number;
  total: number;
}): { originalPrice: string; discountPercent: string; discountAmount: string; discountPrice: string; finalPrice: string } {
  const finalUnit = Number(item.unitPrice || 0);
  const original = originalUnitPrice(item);
  const percentKnown = item.discountSnapshotKnown !== false && item.discountPercent != null && Number.isFinite(Number(item.discountPercent));

  return {
    originalPrice: original == null ? '—' : money(original),
    discountPercent: percentKnown ? `${Number(item.discountPercent)}%` : '—',
    discountAmount: original == null ? '—' : money(round2(Math.max(0, original - finalUnit))),
    discountPrice: money(finalUnit),
    finalPrice: money(lineTotalOf(item)),
  };
}

/** Escapes text for safe placement inside HTML attributes / text nodes. */
export const esc = (value: string): string =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/**
 * Builds the invoice HTML. A4 portrait with a restrained green-and-paper print palette.
 */
export function buildInvoiceHtml(order: Order): string {
  const items = order.items || [];
  const businessName = esc(config.appName);

  const orderNumber = esc(order.orderNumber || '—');
  const orderDate = esc(order.createdAt ? formatDateLongDhaka(order.createdAt) : '—');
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
    const cells = priceCells(item);
    return {
      productName: esc(item.productName || 'Unnamed product'),
      quantity: String(Number(item.quantity || 0)),
      originalPrice: cells.originalPrice,
      discountPercent: cells.discountPercent,
      discountAmount: cells.discountAmount,
      discountPrice: cells.discountPrice,
      finalPrice: cells.finalPrice,
      lineFinal: cells.finalPrice,
    };
  });

  // Header subtotal is the regular-price amount; line totals are the payable amount.
  // The invoice reconciles the gross subtotal, product savings, free/paid delivery,
  // and the sum of all discounted line totals.
  const lineItemsTotal = round2(items.reduce((sum, item) => sum + lineTotalOf(item), 0));
  const deliveryFee = Number(order.deliveryFee || 0);
  const orderSubtotal = Number(order.subtotal || 0) || lineItemsTotal + Number(order.discount || 0);
  const orderDiscount = round2(Math.max(0, orderSubtotal - lineItemsTotal));
  const orderTotal = round2(lineItemsTotal + deliveryFee);

  const rowsHtml = rows
    .map(
      (r) => `
    <tr>
      <td class="product">${r.productName}</td>
      <td class="quantity">${r.quantity}</td>
      <td class="price">${r.originalPrice}</td>
      <td class="price discount"><span class="discount-percent">${r.discountPercent}</span><span class="discount-saving">${r.discountAmount === '—' ? '—' : `−${r.discountAmount} / unit`}</span></td>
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
    font-size: 10pt;
    color: #0a0a0a;
    margin: 0;
    padding: 0;
    line-height: 1.45;
  }
  .page {
    width: 210mm;
    min-height: 297mm;
    padding: 14mm 13mm 16mm;
    background: #ffffff;
  }
  .brand {
    text-align: left;
    color: #242E25;
    font-size: 19pt;
    font-weight: 700;
    letter-spacing: -0.3px;
    margin-bottom: 5px;
  }
  .brand-small {
    text-align: center;
    font-size: 8pt;
    color: #555555;
    letter-spacing: 0.5px;
    margin-bottom: 14px;
  }
  .invoice-heading {
    display: inline-block;
    color: #242E25;
    font-size: 23pt;
    font-weight: 700;
    letter-spacing: 0.3px;
    text-align: left;
    margin: 0 0 18px;
    padding-bottom: 5px;
    border-bottom: 3px solid #8AAB8F;
  }
  .info {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 20px;
    margin-bottom: 22px;
    padding: 13px 14px;
    background: #F5F7F3;
    border: 1px solid #D7E2D8;
    border-radius: 8px;
  }
  .info-col {
    min-width: 0;
    flex: 1;
  }
  .customer-col {
    flex: 1.15;
  }
  .customer-name {
    font-size: 11.5pt;
    font-weight: 700;
    color: #111111;
    margin: 0 0 3px;
  }
  .customer-address {
    font-size: 10pt;
    line-height: 1.5;
    color: #222222;
    white-space: normal;
    overflow-wrap: break-word;
  }
  .order-col {
    flex: 1;
  }
  .order-row {
    display: flex;
    gap: 12px;
    font-size: 10pt;
    line-height: 1.5;
    margin: 0 0 4px;
  }
  .order-label {
    flex: 0 0 112px;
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
  table.invoice-table td:nth-child(2) { width: 7%; }
  table.invoice-table th:nth-child(3),
  table.invoice-table td:nth-child(3) { width: 15%; }
  table.invoice-table th:nth-child(4),
  table.invoice-table td:nth-child(4) { width: 18%; }
  table.invoice-table th:nth-child(5),
  table.invoice-table td:nth-child(5) { width: 17%; }
  table.invoice-table th:nth-child(6),
  table.invoice-table td:nth-child(6) { width: 18%; }
  table.invoice-table thead { display: table-header-group; }
  table.invoice-table tr { page-break-inside: avoid; break-inside: avoid; }
  table.invoice-table thead tr {
    background: #242E25;
  }
  table.invoice-table th {
    font-size: 7.8pt;
    font-weight: 700;
    letter-spacing: 0;
    color: #FFFFFF;
    padding: 9px 5px;
    text-align: right;
    border-bottom: 1.5px solid #242E25;
    line-height: 1.3;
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
    font-size: 8.8pt;
    padding: 9px 5px;
    vertical-align: middle;
    line-height: 1.4;
    font-variant-numeric: tabular-nums;
  }
  table.invoice-table td.product {
    text-align: left;
    overflow-wrap: break-word;
  }
  table.invoice-table td.quantity {
    text-align: center;
    font-weight: 700;
  }
  table.invoice-table td.discount { white-space: normal; }
  .discount-percent { display: block; font-weight: 700; color: #242E25; }
  .discount-saving { display: block; margin-top: 2px; color: #7C827C; font-size: 7pt; white-space: nowrap; }
  table.invoice-table td.final { font-weight: 700; color: #242E25; }
  .totals {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    width: 100%;
    max-width: 270px;
    margin-left: auto;
    margin-top: 10px;
  }
  .totals-row {
    display: flex;
    justify-content: flex-end;
    width: 100%;
    font-size: 9.5pt;
    padding: 5px 0;
  }
  .totals-row .label {
    min-width: 110px;
    text-align: right;
    margin-right: 12px;
    color: #333333;
  }
  .totals-row .value {
    font-variant-numeric: tabular-nums;
  }
  .totals-row.subtotal .value {
    color: #0a0a0a;
  }
  .totals-row.total {
    border-top: 2px solid #242E25;
    border-bottom: 2px solid #242E25;
    margin-top: 5px;
    padding: 9px 8px;
    background: #242E25;
    color: #FFFFFF;
  }
  .totals-row.total .label {
    font-weight: 700;
    color: #FFFFFF;
  }
  .totals-row.total .value {
    font-weight: 700;
    color: #FFFFFF;
    font-size: 12pt;
  }
  .totals-row.delivery .value { color: #426B4A; font-weight: 700; }
  .free-delivery { color: #426B4A; font-weight: 700; letter-spacing: 0.4px; }
  .footer {
    margin-top: 24px;
    font-size: 8pt;
    color: #777777;
    text-align: center;
    border-top: 0.5px solid #dddddd;
    padding-top: 6px;
  }
  @media print {
    body { -webkit-print-color-adjust: exact; }
  }

  /* Monochrome, low-ink print layout: thin rules, no filled panels or badges. */
  .brand, .invoice-heading, .info, .customer-card, .order, .summary, .summary-card, .summary-card-highlight {
    background: #ffffff !important;
    border: 0 !important;
    border-radius: 0 !important;
    box-shadow: none !important;
  }
  table.invoice-table thead tr, table.order-table thead tr, table.financial-table thead tr,
  .orders-list .order-table thead tr { background: #ffffff !important; }
  table.invoice-table th, table.order-table th, table.financial-table th,
  .orders-list .order-table th {
    color: #111111 !important;
    background: #ffffff !important;
    border-top: 0.7px solid #222222 !important;
    border-bottom: 0.7px solid #222222 !important;
  }
  .totals-row.total {
    background: #ffffff !important;
    color: #111111 !important;
    border-top: 1px solid #111111 !important;
    border-bottom: 1px solid #111111 !important;
    padding-left: 0 !important;
    padding-right: 0 !important;
  }
  .totals-row.total .label, .totals-row.total .value { color: #111111 !important; }
  .summary-grid { gap: 10px !important; }
  .status-cancelled, .status-delivered, .status-badge {
    background: #ffffff !important;
    color: #111111 !important;
    border: 0 !important;
    border-radius: 0 !important;
    padding-left: 0 !important;
    padding-right: 0 !important;
  }
  .free-delivery, .delivery-row .value, .totals-row.delivery .value,
  .discount-percent, table.invoice-table td.final, table.order-table td.final {
    color: #111111 !important;
  }
  table.invoice-table tbody tr, table.order-table tbody tr,
  table.financial-table tbody tr, .orders-list .order-table tbody tr {
    background: #ffffff !important;
    border-bottom: 0.5px solid #bbbbbb !important;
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
        ${order.address ? `<div class="customer-address">${esc(order.address)}</div>` : ''}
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
          <th class="price">Regular / unit</th>
          <th class="price">Discount / unit</th>
          <th class="price">After discount / unit</th>
          <th class="price">Line Total</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <div class="totals">
      <div class="totals-row subtotal">
        <span class="label">Subtotal (regular prices)</span>
        <span class="value">${money(orderSubtotal)}</span>
      </div>
      ${orderDiscount > 0 ? `
      <div class="totals-row">
        <span class="label">Product discount</span>
        <span class="value">-${money(orderDiscount)}</span>
      </div>` : ''}
      <div class="totals-row items-total">
        <span class="label">Items total</span>
        <span class="value">${money(lineItemsTotal)}</span>
      </div>
      <div class="totals-row delivery">
        <span class="label">Delivery charge</span>
        <span class="value">${deliveryFee > 0 ? money(deliveryFee) : '<span class="free-delivery">FREE !</span>'}</span>
      </div>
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
