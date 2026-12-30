/**
 * Pure customer statement / consolidated report HTML generation.
 *
 * No Expo / native imports: this module can be tested in plain Node. The PDF
 * export step lives in `src/lib/customer-statement.ts`.
 *
 * Builds A4-portrait statements consistent with the Hibbullah invoice:
 *   - centred Hibbullah branding at the top
 *   - clear document title and reporting period
 *   - customer name and available contact information
 *   - per-order blocks: number, date, payment method, status, product table,
 *     order-level total
 *   - thin grey row dividers, black rules around table headers and totals
 *   - strong visual separation between customers and between orders
 *   - page numbers where practical (via CSS counters)
 *
 * Money figures come from stored order / order-item snapshots, never from live
 * product rows. Cancelled orders are never counted as delivered revenue.
 */

import { config } from '../constants/config'
import { formatDateTime } from '../utils/date'
import { money, priceCells, lineTotalOf, esc } from './invoice-html'
import type { Order } from '../types/order'

/** Minimal customer shape needed by the statements. */
export interface StatementCustomer {
  id: string
  name: string
  email?: string | null
  phone?: string | null
}

/** One order as rendered in a statement, pre-computed for display. */
export interface StatementOrder {
  order: Order
  /** Sum of item final prices (order total, from the stored snapshot). */
  orderTotal: number
  /** Whether this order counts toward delivered revenue. */
  isDelivered: boolean
  /** Whether this order counts toward total order value (non-cancelled). */
  countsAsValue: boolean
}

/** Escapes text for safe placement inside HTML text nodes. */
const escText = (value: string): string =>
  esc(value)

/** Title-case a stored status/payment string ("CANCELLED" → "Cancelled"). */
const titleCase = (value: string): string =>
  value
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());

/** Renders one order block inside a customer statement. */
function orderBlockHtml(order: StatementOrder, index: number, total: number): string {
  const o = order.order
  const items = o.items || []
  const isLast = index === total - 1

  const rowsHtml = items
    .map((item) => {
      const cells = priceCells(item)

      return `
    <tr>
      <td class="product">${escText(item.productName || 'Unnamed product')}</td>
      <td class="quantity">${Number(item.quantity || 0)}</td>
      <td class="price">${cells.originalPrice}</td>
      <td class="price discount"><span class="discount-percent">${cells.discountPercent}</span><span class="discount-saving">${cells.discountAmount === '—' ? '—' : `−${cells.discountAmount} / unit`}</span></td>
      <td class="price">${cells.discountPrice}</td>
      <td class="price final">${cells.finalPrice}</td>
    </tr>`
    })
    .join('')

  const lineItemsTotal = items.reduce((sum, item) => sum + lineTotalOf(item), 0)
  const deliveryFee = Number(o.deliveryFee || 0)
  const orderSubtotal = Number(o.subtotal || 0) || lineItemsTotal + Number(o.discount || 0)
  const orderDiscount = Math.max(0, orderSubtotal - lineItemsTotal)
  const orderTotal = lineItemsTotal + deliveryFee

  const statusLabel = titleCase(o.status || '—')
  const statusTone = o.status === 'CANCELLED' ? ' status-cancelled' : ''

  return `
    <div class="order${isLast ? ' order-last' : ''}">
      <div class="order-header">
        <div class="order-id">Order #${escText(o.orderNumber || '—')}</div>
        <div class="order-meta">
          <span>${escText(formatDateTime(o.createdAt))}</span>
          <span>·</span>
          <span>${escText(o.paymentMethod ? o.paymentMethod.toLowerCase().replace(/_/g, ' ').replace(/^\w/, (letter) => letter.toUpperCase()) : '—')}</span>
          <span>·</span>
          <span class="status${statusTone}">${escText(statusLabel)}</span>
        </div>
      </div>
      <table class="order-table">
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
      <div class="order-summary">
        <div class="order-summary-row">
          <span class="label">Subtotal (regular prices)</span>
          <span class="value">${money(orderSubtotal)}</span>
        </div>
        ${orderDiscount > 0 ? `
        <div class="order-summary-row">
          <span class="label">Product discount</span>
          <span class="value">-${money(orderDiscount)}</span>
        </div>` : ''}
        <div class="order-summary-row">
          <span class="label">Items total</span>
          <span class="value">${money(lineItemsTotal)}</span>
        </div>
        <div class="order-summary-row delivery-row">
          <span class="label">Delivery charge</span>
          <span class="value">${deliveryFee > 0 ? money(deliveryFee) : '<span class="free-delivery">FREE !</span>'}</span>
        </div>
        <div class="order-total">
          <span class="label">Order total</span>
          <span class="value">${money(orderTotal)}</span>
        </div>
      </div>
    </div>
  `
}

/** Renders the customer order history statement (complete or last-30-days). */
export function buildCustomerStatementHtml(params: {
  customer: StatementCustomer
  orders: StatementOrder[]
  title: string
  subtitle?: string
  reportingPeriod?: string
  asOf: string
  emptyMessage?: string
}): string {
  const { customer, orders, title, subtitle, reportingPeriod, asOf, emptyMessage } = params
  const businessName = esc(config.appName)

  const orderCount = orders.length
  const totalOrderValue = orders
    .filter((o) => o.countsAsValue)
    .reduce((sum, o) => sum + o.orderTotal, 0)
  const deliveredRevenue = orders
    .filter((o) => o.isDelivered)
    .reduce((sum, o) => sum + o.orderTotal, 0)

  const hasOrders = orderCount > 0
  const ordersHtml = hasOrders
    ? orders.map((o, i) => orderBlockHtml(o, i, orderCount)).join('')
    : `
      <div class="empty">
        ${emptyMessage || 'No orders found for this customer.'}
      </div>
    `

  return `
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escText(title)}</title>
<style>
  @page {
    size: A4 portrait;
    margin: 0;
    @bottom-center {
      content: "Page " counter(page) " of " counter(pages);
      font-family: "Helvetica Neue", Helvetica, Arial, sans-serif;
      font-size: 7px;
      color: #777777;
    }
  }
  * { box-sizing: border-box; }
  body {
    font-family: Arial, Helvetica, sans-serif;
    font-size: 10pt;
    color: #0a0a0a;
    margin: 0;
    padding: 0;
    line-height: 1.35;
  }
  .page {
    width: 210mm;
    padding: 12mm 12mm 14mm;
    background: #ffffff;
  }
  .brand {
    text-align: center;
    font-size: 18pt;
    font-weight: 700;
    letter-spacing: 1px;
    margin-bottom: 2px;
  }
  .doc-title {
    font-size: 16pt;
    font-weight: 700;
    letter-spacing: 2px;
    text-align: center;
    margin: 4px 0 2px 0;
  }
  .doc-subtitle {
    text-align: center;
    font-size: 8.5pt;
    color: #666666;
    margin-bottom: 14px;
  }
  .customer-card {
    border: 1px solid #dddddd;
    border-radius: 6px;
    padding: 10px 12px;
    margin-bottom: 16px;
    background: #fafafa;
  }
  .customer-name {
    font-size: 12.5pt;
    font-weight: 700;
    margin: 0 0 4px 0;
  }
  .customer-meta {
    font-size: 9pt;
    color: #444444;
    margin: 0 0 2px 0;
  }
  .reporting-period {
    text-align: center;
    font-size: 9.5pt;
    font-weight: 700;
    color: #333333;
    margin: 2px 0 14px 0;
  }
  .generated-at {
    text-align: right;
    font-size: 8.5pt;
    color: #777777;
    margin-bottom: 12px;
  }
  .section-title {
    font-size: 10.5pt;
    font-weight: 700;
    letter-spacing: 1px;
    color: #444444;
    text-transform: uppercase;
    margin: 0 0 8px 0;
    border-bottom: 1.5px solid #0a0a0a;
    padding-bottom: 3px;
  }
  .order {
    border: 1px solid #dddddd;
    border-radius: 6px;
    padding: 10px 12px;
    margin-bottom: 12px;
    /* No break-inside: avoid here: an order taller than one page must be
       allowed to flow (rows keep together and the header repeats). */
  }
  .order-last {
    margin-bottom: 0;
  }
  .order-header {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    margin-bottom: 8px;
  }
  .order-id {
    font-size: 11pt;
    font-weight: 700;
  }
  .order-meta {
    font-size: 9pt;
    color: #444444;
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }
  .status {
    font-size: 8.5pt;
    font-weight: 700;
    padding: 1px 6px;
    border-radius: 3px;
  }
  .status-cancelled {
    background: #fbe4e2;
    color: #b3261e;
    border: 0.5px solid #f0c4c0;
  }
  table.order-table {
    width: 100%;
    table-layout: fixed;
    border-collapse: collapse;
    margin: 8px 0;
  }
  table.order-table thead { display: table-header-group; }
  table.order-table tr { page-break-inside: avoid; break-inside: avoid; }
  table.order-table th:nth-child(1),
  table.order-table td:nth-child(1) { width: 25%; }
  table.order-table th:nth-child(2),
  table.order-table td:nth-child(2) { width: 7%; }
  table.order-table th:nth-child(3),
  table.order-table td:nth-child(3) { width: 15%; }
  table.order-table th:nth-child(4),
  table.order-table td:nth-child(4) { width: 18%; }
  table.order-table th:nth-child(5),
  table.order-table td:nth-child(5) { width: 17%; }
  table.order-table th:nth-child(6),
  table.order-table td:nth-child(6) { width: 18%; }
  table.order-table thead tr { background: #242E25; }
  table.order-table th {
    font-size: 8.5pt;
    font-weight: 700;
    letter-spacing: 0;
    color: #FFFFFF;
    padding: 7px 4px;
    text-align: right;
    border-bottom: 1.5px solid #242E25;
  }
  table.order-table th.quantity,
  table.order-table td.quantity { text-align: center; }
  table.order-table th.price,
  table.order-table td.price {
    text-align: right;
    white-space: nowrap;
  }
  table.order-table th.product,
  table.order-table td.product {
    text-align: left;
    overflow-wrap: break-word;
  }
  table.order-table th.quantity,
  table.order-table td.quantity { text-align: center; }
  table.order-table tbody tr {
    border-bottom: 0.5px solid #bbbbbb;
  }
  table.order-table tbody tr:last-child {
    border-bottom: none;
  }
  table.order-table td {
    font-size: 8.6pt;
    padding: 7px 4px;
    vertical-align: middle;
    font-variant-numeric: tabular-nums;
  }
  table.order-table td.discount { white-space: normal; }
  .discount-percent { display: block; font-weight: 700; color: #242E25; }
  .discount-saving { display: block; margin-top: 2px; color: #7C827C; font-size: 7pt; white-space: nowrap; }
  table.order-table td.final { font-weight: 700; color: #242E25; }
  .delivery-row .value, .free-delivery { color: #426B4A; font-weight: 700; }
  .order-summary {
    width: 100%;
    max-width: 260px;
    margin-left: auto;
    margin-top: 6px;
  }
  .order-summary-row {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    font-size: 9.5pt;
    padding: 3px 0;
  }
  .order-summary-row .label {
    color: #333333;
  }
  .order-summary-row .value {
    color: #0a0a0a;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .order-total {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    margin-top: 4px;
    padding-top: 5px;
    border-top: 1.5px solid #0a0a0a;
    font-weight: 700;
  }
  .order-total .label,
  .order-total .value {
    color: #0a0a0a;
  }
  .order-total .value {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .summary {
    border: 1px solid #dddddd;
    border-radius: 6px;
    padding: 12px;
    background: #fafafa;
    margin-top: 4px;
    page-break-inside: avoid;
  }
  .summary-title {
    font-size: 10.5pt;
    font-weight: 700;
    letter-spacing: 1px;
    color: #444444;
    text-transform: uppercase;
    margin: 0 0 8px 0;
    border-bottom: 1.5px solid #0a0a0a;
    padding-bottom: 3px;
  }
  .summary-row {
    display: flex;
    justify-content: space-between;
    font-size: 10pt;
    padding: 3px 0;
  }
  .summary-row .label {
    color: #333333;
  }
  .summary-row .value {
    font-variant-numeric: tabular-nums;
    color: #0a0a0a;
  }
  .summary-row.total {
    border-top: 1.5px solid #0a0a0a;
    margin-top: 4px;
    padding-top: 4px;
    font-weight: 700;
  }
  .summary-row.total .value {
    font-size: 10.5pt;
  }
  .empty {
    text-align: center;
    font-size: 10.5pt;
    color: #666666;
    padding: 30px 0;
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
    <div class="doc-title">${escText(title)}</div>
    ${subtitle ? `<div class="doc-subtitle">${escText(subtitle)}</div>` : ''}
    <div class="generated-at">Generated ${escText(formatDateTime(asOf))}</div>

    <div class="customer-card">
      <div class="customer-name">${escText(customer.name)}</div>
      <div class="customer-meta">
        ${customer.email ? `Email: ${escText(customer.email)} · ` : ''}
        ${customer.phone ? `Phone: ${escText(customer.phone)}` : ''}
        ${!customer.email && !customer.phone ? 'No contact details on file' : ''}
      </div>
    </div>

    ${reportingPeriod ? `<div class="reporting-period">${escText(reportingPeriod)}</div>` : ''}

    <div class="section-title">Orders</div>
    ${ordersHtml}

    <div class="summary">
      <div class="summary-title">Summary</div>
      <div class="summary-row">
        <span class="label">Total orders</span>
        <span class="value">${orderCount}</span>
      </div>
      <div class="summary-row">
        <span class="label">Total order value</span>
        <span class="value">${money(totalOrderValue)}</span>
      </div>
      <div class="summary-row">
        <span class="label">Delivered revenue</span>
        <span class="value">${money(deliveredRevenue)}</span>
      </div>
      ${!hasOrders ? `<div class="summary-row"><span class="label">Note</span><span class="value" style="color:#666666;">Cancelled orders are excluded from value and revenue.</span></div>` : ''}
    </div>
  </div>
</body>
</html>
`
}

/** Renders the all-customers consolidated report. */
export function buildAllCustomersHtml(params: {
  customers: (StatementCustomer & { orders: StatementOrder[] })[]
  asOf: string
}): string {
  const { customers, asOf } = params
  const businessName = esc(config.appName)

  const totalCustomers = customers.length
  const customersWithOrders = customers.filter((c) => c.orders.length > 0).length
  const totalOrders = customers.reduce((sum, c) => sum + c.orders.length, 0)
  const totalOrderValue = customers.reduce(
    (sum, c) => sum + c.orders.filter((o) => o.countsAsValue).reduce((s, o) => s + o.orderTotal, 0),
    0,
  )
  const deliveredRevenue = customers.reduce(
    (sum, c) => sum + c.orders.filter((o) => o.isDelivered).reduce((s, o) => s + o.orderTotal, 0),
    0,
  )

  const customerBlocksHtml = customers
    .map((c) => {
      const hasOrders = c.orders.length > 0
      const customerTotal = c.orders
        .filter((o) => o.countsAsValue)
        .reduce((sum, o) => sum + o.orderTotal, 0)
      const ordersHtml = hasOrders
        ? c.orders.map((o, i) => orderBlockHtml(o, i, c.orders.length)).join('')
        : `<div class="empty">No orders placed.</div>`

      return `
      <div class="customer-report">
        <div class="customer-header">
          <div class="customer-name">${escText(c.name)}</div>
          <div class="customer-meta">
            ${c.email ? `Email: ${escText(c.email)} · ` : ''}
            ${c.phone ? `Phone: ${escText(c.phone)}` : ''}
            ${!c.email && !c.phone ? 'No contact details on file' : ''}
            ${hasOrders ? ` · ${c.orders.length} order${c.orders.length === 1 ? '' : 's'}` : ' · No orders'}
          </div>
        </div>
        <div class="orders-list">
          ${hasOrders ? `<div class="section-title">Orders</div>` : ''}
          ${ordersHtml}
          ${hasOrders ? `<div class="customer-total"><span class="label">Customer total</span><span class="value">${money(customerTotal)}</span></div>` : ''}
        </div>
      </div>
    `
    })
    .join('')

  return `
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>All Customers Report</title>
<style>
  @page {
    size: A4 portrait;
    margin: 0;
    @bottom-center {
      content: "Page " counter(page) " of " counter(pages);
      font-family: "Helvetica Neue", Helvetica, Arial, sans-serif;
      font-size: 7px;
      color: #777777;
    }
  }
  * { box-sizing: border-box; }
  body {
    font-family: "Sora", "Helvetica Neue", Helvetica, Arial, sans-serif;
    font-size: 10pt;
    color: #0a0a0a;
    margin: 0;
    padding: 0;
    line-height: 1.35;
  }
  .page {
    width: 210mm;
    padding: 12mm 12mm 14mm;
    background: #ffffff;
  }
  .brand {
    text-align: center;
    font-size: 18pt;
    font-weight: 700;
    letter-spacing: 1px;
    margin-bottom: 2px;
  }
  .doc-title {
    font-size: 16pt;
    font-weight: 700;
    letter-spacing: 2px;
    text-align: center;
    margin: 4px 0 2px 0;
  }
  .doc-subtitle {
    text-align: center;
    font-size: 8.5pt;
    color: #666666;
    margin-bottom: 14px;
  }
  .generated-at {
    text-align: right;
    font-size: 8.5pt;
    color: #777777;
    margin-bottom: 12px;
  }
  .reporting-period {
    text-align: center;
    font-size: 9.5pt;
    font-weight: 700;
    color: #333333;
    margin-bottom: 14px;
  }
  .section-title {
    font-size: 10.5pt;
    font-weight: 700;
    letter-spacing: 1px;
    color: #444444;
    text-transform: uppercase;
    margin: 0 0 8px 0;
    border-bottom: 1.5px solid #0a0a0a;
    padding-bottom: 3px;
  }
  .customer-report {
    border: 1px solid #dddddd;
    border-radius: 6px;
    padding: 12px;
    margin-bottom: 14px;
    /* A customer block can span several pages; never force it onto one. */
  }
  .customer-header {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    margin-bottom: 8px;
  }
  .customer-name {
    font-size: 11.5pt;
    font-weight: 700;
    margin: 0;
  }
  .customer-meta {
    font-size: 9pt;
    color: #444444;
    margin: 2px 0 0 0;
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }
  .orders-list {
    margin-top: 6px;
  }
  .orders-list .order {
    margin-bottom: 8px;
  }
  .customer-total {
    display: flex;
    justify-content: flex-end;
    margin-top: 6px;
    padding-top: 6px;
    border-top: 1.5px solid #0a0a0a;
    page-break-inside: avoid;
  }
  .customer-total .label {
    font-weight: 700;
    margin-right: 10px;
    color: #0a0a0a;
  }
  .customer-total .value {
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    color: #0a0a0a;
    font-size: 10.5pt;
  }
  .summary {
    border: 1px solid #dddddd;
    border-radius: 6px;
    padding: 12px;
    background: #fafafa;
    page-break-inside: avoid;
  }
  .summary-title {
    font-size: 10.5pt;
    font-weight: 700;
    letter-spacing: 1px;
    color: #444444;
    text-transform: uppercase;
    margin: 0 0 8px 0;
    border-bottom: 1.5px solid #0a0a0a;
    padding-bottom: 3px;
  }
  .summary-row {
    display: flex;
    justify-content: space-between;
    font-size: 10pt;
    padding: 3px 0;
  }
  .summary-row .label {
    color: #333333;
  }
  .summary-row .value {
    font-variant-numeric: tabular-nums;
    color: #0a0a0a;
  }
  .summary-row.total {
    border-top: 1.5px solid #0a0a0a;
    margin-top: 4px;
    padding-top: 4px;
    font-weight: 700;
  }
  .summary-row.total .value {
    font-size: 10.5pt;
  }
  .orders-list .order-table th.quantity,
  .orders-list .order-table td.quantity { text-align: center; }
  .orders-list .order-table th.price,
  .orders-list .order-table td.price { text-align: right; }
  .orders-list .order-table th.product,
  .orders-list .order-table td.product {
    text-align: left;
  }
  .orders-list .order-table tbody tr {
    border-bottom: 0.5px solid #bbbbbb;
  }
  .orders-list .order-table tbody tr:last-child {
    border-bottom: none;
  }
  .orders-list .order-table td {
    font-size: 8.6pt;
    padding: 7px 4px;
    vertical-align: middle;
    font-variant-numeric: tabular-nums;
  }
  .orders-list .order-table td.discount { white-space: normal; }
  .orders-list .order-table td.final { font-weight: 700; color: #242E25; }
  .orders-list .order-table th {
    font-size: 8pt;
    font-weight: 700;
    letter-spacing: 0;
    color: #FFFFFF;
    background: #242E25;
    padding: 7px 4px;
    text-align: right;
    border-bottom: 1.5px solid #242E25;
  }
  .orders-list .order-table {
    width: 100%;
    table-layout: fixed;
    border-collapse: collapse;
    margin: 6px 0 6px 0;
  }
  .orders-list .order-table thead { display: table-header-group; }
  .orders-list .order-table tr { page-break-inside: avoid; break-inside: avoid; }
  .orders-list .order-table th:nth-child(1),
  .orders-list .order-table td:nth-child(1) { width: 25%; }
  .orders-list .order-table th:nth-child(2),
  .orders-list .order-table td:nth-child(2) { width: 7%; }
  .orders-list .order-table th:nth-child(3),
  .orders-list .order-table td:nth-child(3) { width: 15%; }
  .orders-list .order-table th:nth-child(4),
  .orders-list .order-table td:nth-child(4) { width: 18%; }
  .orders-list .order-table th:nth-child(5),
  .orders-list .order-table td:nth-child(5) { width: 17%; }
  .orders-list .order-table th:nth-child(6),
  .orders-list .order-table td:nth-child(6) { width: 18%; }
  .orders-list .order-table td.product {
    text-align: left;
    overflow-wrap: break-word;
  }
  .orders-list .order-table td.price {
    text-align: right;
    white-space: nowrap;
  }
  .orders-list .order-table thead tr {
    border-top: 1.5px solid #0a0a0a;
    border-bottom: 1.5px solid #0a0a0a;
  }
  @media print {
    body { -webkit-print-color-adjust: exact; }
  }
</style>
</head>
<body>
  <div class="page">
    <div class="brand">${businessName}</div>
    <div class="doc-title">All Customers Report</div>
    <div class="generated-at">Generated ${escText(formatDateTime(asOf))}</div>
    <div class="reporting-period">All customers — complete order history</div>

    <div class="summary">
      <div class="summary-title">Overall Summary</div>
      <div class="summary-row">
        <span class="label">Total customers</span>
        <span class="value">${totalCustomers}</span>
      </div>
      <div class="summary-row">
        <span class="label">Customers with orders</span>
        <span class="value">${customersWithOrders}</span>
      </div>
      <div class="summary-row">
        <span class="label">Customers without orders</span>
        <span class="value">${totalCustomers - customersWithOrders}</span>
      </div>
      <div class="summary-row">
        <span class="label">Total orders</span>
        <span class="value">${totalOrders}</span>
      </div>
      <div class="summary-row">
        <span class="label">Total order value</span>
        <span class="value">${money(totalOrderValue)}</span>
      </div>
      <div class="summary-row">
        <span class="label">Delivered revenue</span>
        <span class="value">${money(deliveredRevenue)}</span>
      </div>
    </div>

    <div class="section-title">Customers</div>
    ${customerBlocksHtml}
  </div>
</body>
</html>
`
}
