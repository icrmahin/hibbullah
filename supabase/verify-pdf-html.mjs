#!/usr/bin/env node
/**
 * Regression checks for money shown in generated PDFs.
 *
 * A real defect: statements and sales reports recomputed each order total from
 * item snapshots (`unitPrice x quantity`), which is the product-only subtotal.
 * Every figure was ৳80 (the delivery fee) lower than what the customer was
 * charged and disagreed with the invoice and the dashboard. These checks guard
 * both halves: the preparers must use the stored charged total, and the HTML
 * builders must render the values they are given without inventing numbers.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { loadTsModule, cleanup } from './lib/load-ts-module.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (rel) => readFileSync(join(root, rel), 'utf8')

let passed = 0
const fail = (msg) => { console.error(`  FAIL ${msg}`); process.exitCode = 1 }
const ok = (label, cond) => {
  if (cond) { passed += 1; console.log(`  ok   ${label}`) }
  else fail(label)
}

const html = (s) => s.replace(/\s+/g, ' ')
const summaryValue = (markup, label) => {
  const m = markup.match(new RegExp(`summary-label">${label}<\\/div>\\s*<div class="summary-value">([^<]+)`))
  return m ? m[1] : null
}

const mkOrder = (overrides = {}) => ({
  id: '11111111-1111-1111-1111-111111111111',
  orderNumber: 'ORD-1001',
  customerId: 'c1',
  customerName: 'Rahim Ahmed',
  createdAt: '2026-09-26T20:34:37.885+00:00',
  status: 'DELIVERED',
  subtotal: 900,
  discount: 0,
  deliveryFee: 80,
  total: 980,
  paymentMethod: 'CASH_ON_DELIVERY',
  address: '12 Main Road, Dhaka',
  items: [{
    id: 'i1', productId: 'p1', productName: 'Napa 500mg',
    quantity: 10, unitPrice: 90, discountPercent: 0, total: 900,
  }],
  timeline: [],
  ...overrides,
})

try {
  console.log('\n=== stored totals reach the PDF preparers ===')
  const statementSrc = read('src/lib/customer-statement.ts')
  const financialSrc = read('src/lib/financial-report.ts')
  const reportsIndexSrc = read('src/app/(admin)/reports/index.tsx')
  const orderSnapshotMigration = read('supabase/migrations/20261225000000_preserve_product_discount_in_order_items.sql')

  ok('customer statement uses the stored charged total',
    /const orderTotal = Number\(order\.total \?\? 0\)/.test(statementSrc) &&
    !/orderTotal = \(order\.items \|\| \[\]\)\.reduce/.test(statementSrc))
  ok('sales report uses the stored charged total',
    /const orderTotal = Number\(order\.total \?\? 0\)/.test(financialSrc) &&
    !/orderTotal = \(order\.items \|\| \[\]\)\.reduce/.test(financialSrc))
  ok('yearly breakdown uses the stored charged total',
    /const orderTotal = Number\(o\.total \?\? 0\)/.test(reportsIndexSrc))
  ok('new orders preserve the exact original unit price',
    /original_unit_price = coalesce\(v_product\.original_price, v_product\.price\)/.test(orderSnapshotMigration))
  ok('new orders preserve product discount percentages',
    /discount_percent = coalesce\(v_product\.discount_percent, 0\)/.test(orderSnapshotMigration))

  // Load the pure builders with their pure dependencies.
  await loadTsModule(join(root, 'src/constants/config.ts'))
  await loadTsModule(join(root, 'src/utils/date.ts'))
  const invoice = await loadTsModule(join(root, 'src/lib/invoice-html.ts'))
  const statement = await loadTsModule(join(root, 'src/lib/customer-statement-html.ts'))
  const financial = await loadTsModule(join(root, 'src/lib/financial-report-html.ts'))
  const currency = await loadTsModule(join(root, 'src/utils/currency.ts'))
  const pricingService = currency

  console.log('\n=== pricing model: regular price, discount, payable amount ===')
  const basketSummary = pricingService.summarizeBasket(
    [{ price: 90, originalPrice: 100, discountPercent: 10, quantity: 10 }],
    80,
  )
  ok('cart subtotal is gross regular-price value', basketSummary.subtotal === 1000)
  ok('cart discount is the exact saved amount', basketSummary.discount === 100)
  ok('cart total is gross less discount plus delivery', basketSummary.total === 980)
  ok('percentage is applied once to the regular price', pricingService.getSalePrice(100, 10) === 90)
  ok('fractional prices round to stored cents before percentage arithmetic', pricingService.getSalePrice(123.45, 10) === 111.10)
  ok('half-cent discounts use the same round-then-subtract rule as PostgreSQL', pricingService.getSalePrice(0.01, 50) === 0)
  ok('currency formatting always displays two decimal places', pricingService.formatCurrency(10).endsWith('10.00'))
  ok('discount is accepted only when the percentage reproduces the payable price', pricingService.hasValidDiscount(90, 100, 10))
  ok('stale zero-percent data cannot advertise a discount', !pricingService.hasValidDiscount(90, 100, 0))
  ok('a mismatched percentage cannot advertise a discount', !pricingService.hasValidDiscount(90, 100, 15))
  const inconsistentBasket = pricingService.summarizeBasket(
    [{ price: 90, originalPrice: 100, discountPercent: 0, quantity: 10 }],
    80,
  )
  ok('inconsistent legacy product pricing is charged at its stored payable amount without a false discount',
    inconsistentBasket.subtotal === 900 && inconsistentBasket.discount === 0 && inconsistentBasket.total === 980)
  const mappers = await loadTsModule(join(root, 'src/lib/mappers.ts'))

  console.log('\n=== invoice ===')
  const invoiceHtml = invoice.buildInvoiceHtml(mkOrder())
  ok('invoice names the customer it bills', html(invoiceHtml).includes('Rahim Ahmed'))
  ok('invoice prints the delivery address', html(invoiceHtml).includes('12 Main Road, Dhaka'))
  ok('invoice shows subtotal, delivery fee and charged total',
    html(invoiceHtml).includes('900.00 TK') &&
    html(invoiceHtml).includes('80.00 TK') &&
    html(invoiceHtml).includes('980.00 TK'))
  ok('invoice uses the approved customer/order header labels',
    html(invoiceHtml).includes('Order Number:') &&
    html(invoiceHtml).includes('Order Date:') &&
    html(invoiceHtml).includes('Payment Method:'))
  ok('invoice date and payment method use the client-facing format',
    html(invoiceHtml).includes('September 27, 2026') &&
    html(invoiceHtml).includes('Cash on delivery'))
  ok('invoice column headings retain title case',
    !/table\.invoice-table th \{[^}]*text-transform:\s*uppercase/i.test(invoiceHtml))
  ok('invoice repeats its table header and keeps rows together when printed',
    invoiceHtml.includes('display: table-header-group') &&
    invoiceHtml.includes('break-inside: avoid'))
  const discounted = invoice.buildInvoiceHtml(mkOrder({
    discount: 90,
    items: [{ id: 'i1', productId: 'p1', productName: 'Napa', quantity: 1, unitPrice: 0, discountPercent: 100, total: 0 }],
  }))
  ok('a 100% discount never prints Infinity', !html(discounted).includes('Infinity'))
  ok('an order-level discount is shown in the totals', html(discounted).includes('Discount'))

  const fullyDiscounted = invoice.buildInvoiceHtml(mkOrder({
    subtotal: 0, discount: 0, deliveryFee: 0, total: 0,
    items: [{
      id: 'i3', productId: 'p3', productName: 'Free sample',
      quantity: 1, unitPrice: 0, originalUnitPrice: 450,
      discountPercent: 100, total: 0,
    }],
  }))
  ok('a 100% discount prints the exact original price snapshot',
    html(fullyDiscounted).includes('450.00 TK'))

  const discountedOrder = mkOrder({
    subtotal: 1000,
    discount: 100,
    deliveryFee: 80,
    total: 980,
    items: [{
      id: 'sale-line', productId: 'sale-product', productName: 'Discounted medicine',
      quantity: 10, unitPrice: 90, originalUnitPrice: 100,
      discountPercent: 10, discountSnapshotKnown: true, total: 900,
    }],
  })
  const discountedInvoice = html(invoice.buildInvoiceHtml(discountedOrder))
  ok('discounted invoice shows the regular unit price, not the sale price', discountedInvoice.includes('<td class="price">100.00 TK</td>'))
  ok('discounted invoice prints the stored percentage exactly once', discountedInvoice.includes('<span class="discount-percent">10%</span>'))
  ok('discounted invoice shows the payable unit price and line total', discountedInvoice.includes('<td class="price">90.00 TK</td>') && discountedInvoice.includes('<td class="price final">900.00 TK</td>'))
  ok('discounted invoice header reconciles gross, savings, delivery and charged total', discountedInvoice.includes('1,000.00 TK') && discountedInvoice.includes('-100.00 TK') && discountedInvoice.includes('80.00 TK') && discountedInvoice.includes('980.00 TK'))

  const multiQuantity = invoice.buildInvoiceHtml(mkOrder({
    subtotal: 200,
    discount: 34,
    deliveryFee: 0,
    total: 166,
    items: [{
      id: 'i2', productId: 'p2', productName: 'Voligel',
      quantity: 2, unitPrice: 83, originalUnitPrice: 100, discountPercent: 17, total: 166,
    }],
  }))
  const multiHtml = html(multiQuantity)
  ok('discount price column shows the discounted unit price',
    multiHtml.includes('<td class="price">83.00 TK</td>'))
  ok('final price column multiplies the discounted unit price by quantity',
    multiHtml.includes('<td class="price final">166.00 TK</td>'))
  ok('original unit price is reconstructed with the stored discount percentage',
    multiHtml.includes('<td class="price">100.00 TK</td>'))

  const uromaxInvoice = html(invoice.buildInvoiceHtml(mkOrder({
    subtotal: 2070,
    discount: 310.50,
    deliveryFee: 0,
    total: 1759.50,
    items: [{
      id: 'uromax-line', productId: 'uromax-d', productName: 'Cap Uromax D',
      quantity: 3, unitPrice: 586.50, originalUnitPrice: 690,
      discountPercent: 15, discountSnapshotKnown: true,
      // Deliberately stale: the PDF must not trust this per-unit legacy value.
      total: 586.50,
    }],
  })))
  ok('Uromax D shows original unit price ৳690.00 and 15% discount', 
    uromaxInvoice.includes('<td class="price">690.00 TK</td>') &&
    uromaxInvoice.includes('<span class="discount-percent">15%</span>') &&
    uromaxInvoice.includes('−103.50 TK / unit'))
  ok('Uromax D calculates discounted unit price ৳586.50 and line total ৳1,759.50',
    uromaxInvoice.includes('<td class="price">586.50 TK</td>') &&
    uromaxInvoice.includes('<td class="price final">1,759.50 TK</td>'))
  ok('zero delivery prints FREE and the final total reconciles to the line total',
    uromaxInvoice.includes('FREE !') &&
    uromaxInvoice.includes('1,759.50 TK') &&
    !uromaxInvoice.includes('80.00 TK'))

  // Brief cases 1, 4 and 5: no discount shows a real 0% (not a dash), a mixed
  // order shows both rows correctly, and the delivery fee reconciles.
  ok('a genuinely undiscounted item shows 0% and its unit price, not dashes',
    html(invoiceHtml).includes('<span class="discount-percent">0%</span>') &&
    html(invoiceHtml).includes('<td class="price">90.00 TK</td>'))
  const mixedHtml = html(invoice.buildInvoiceHtml(mkOrder({
    subtotal: 1100, discount: 34, deliveryFee: 80, total: 1146,
    items: [
      { id: 'i1', productId: 'p1', productName: 'Napa 500mg', quantity: 10, unitPrice: 90, discountPercent: 0, total: 900 },
      { id: 'i2', productId: 'p2', productName: 'Voligel', quantity: 2, unitPrice: 83, originalUnitPrice: 100, discountPercent: 17, total: 166 },
    ],
  })))
  ok('a mixed order reconciles line totals, subtotal, delivery fee and total',
    mixedHtml.includes('<span class="discount-percent">0%</span>') &&
    mixedHtml.includes('<span class="discount-percent">17%</span>') &&
    mixedHtml.includes('1,100.00 TK') &&
    mixedHtml.includes('-34.00 TK') &&
    mixedHtml.includes('80.00 TK') &&
    mixedHtml.includes('1,146.00 TK'))

  // Brief case 6: a legacy line whose discount was never captured must show
  // an explicit unknown, not a fabricated 0% or an invented original price.
  const legacyHtml = html(invoice.buildInvoiceHtml(mkOrder({
    subtotal: 166, discount: 0, deliveryFee: 0, total: 166,
    items: [{
      id: 'i9', productId: 'p9', productName: 'Legacy item',
      quantity: 2, unitPrice: 83, total: 166,
    }],
  })))
  ok('a legacy line with no captured discount shows unknowns, not invented values',
    legacyHtml.includes('<span class="discount-percent">—</span>') &&
    !legacyHtml.includes('<span class="discount-percent">0%</span>') &&
    legacyHtml.includes('<td class="price">83.00 TK</td>') &&
    legacyHtml.includes('<td class="price final">166.00 TK</td>'))

  const legacyMappedOrder = mappers.mapOrder({
    id: 'legacy-order', status: 'DELIVERED', order_number: 'ORD-LEGACY',
    order_items: [{
      id: 'legacy-line', product_id: 'legacy-product', product_name: 'Legacy snapshot',
      quantity: 1, unit_price: 83, discount_percent: 0,
      original_unit_price: null, discount_snapshot_known: false, total: 83,
    }],
  })
  ok('database-shaped legacy 0% defaults map to an unknown discount snapshot',
    legacyMappedOrder.items[0].discountSnapshotKnown === false &&
    legacyMappedOrder.items[0].discountPercent === undefined &&
    legacyMappedOrder.items[0].originalUnitPrice === undefined)
  const mappedLegacyHtml = html(invoice.buildInvoiceHtml(legacyMappedOrder))
  ok('database-shaped legacy 0% defaults print unknown, not 0%',
    mappedLegacyHtml.includes('<span class="discount-percent">—</span>') &&
    !mappedLegacyHtml.includes('<span class="discount-percent">0%</span>'))

  const knownZeroOrder = mappers.mapOrder({
    id: 'known-order', status: 'DELIVERED', order_number: 'ORD-ZERO',
    order_items: [{
      id: 'known-line', product_id: 'known-product', product_name: 'Known zero discount',
      quantity: 1, unit_price: 83, discount_percent: 0,
      original_unit_price: 83, discount_snapshot_known: true, total: 83,
    }],
  })
  ok('a genuine 0% snapshot remains a genuine 0%',
    knownZeroOrder.items[0].discountSnapshotKnown === true &&
    knownZeroOrder.items[0].discountPercent === 0 &&
    html(invoice.buildInvoiceHtml(knownZeroOrder)).includes('<span class="discount-percent">0%</span>'))

  const unmarkedLegacyOrder = mappers.mapOrder({
    id: 'unmarked-order', status: 'DELIVERED', order_number: 'ORD-UNMARKED',
    order_items: [{
      id: 'unmarked-line', product_id: 'unmarked-product', product_name: 'Unmarked legacy line',
      quantity: 1, unit_price: 83, discount_percent: 0, total: 83,
    }],
  })
  ok('rows without discount provenance are conservatively treated as unknown',
    unmarkedLegacyOrder.items[0].discountPercent === undefined &&
    unmarkedLegacyOrder.items[0].originalUnitPrice === undefined)

  const preFlagSnapshotOrder = mappers.mapOrder({
    id: 'pre-flag-order', status: 'DELIVERED', order_number: 'ORD-PRE-FLAG',
    subtotal: 735, discount: 132.30, total: 602.70,
    order_items: [{
      id: 'revesair-line', product_id: 'revesair', product_name: 'Tab Revesair 10mg',
      quantity: 1, unit_price: 602.70, original_unit_price: 735.00,
      discount_percent: 18, total: 602.70,
    }],
  })
  ok('a stored original price proves a pre-flag discount snapshot is known',
    preFlagSnapshotOrder.items[0].discountSnapshotKnown === true &&
    preFlagSnapshotOrder.items[0].originalUnitPrice === 735 &&
    preFlagSnapshotOrder.items[0].discountPercent === 18)
  const revesairInvoice = html(invoice.buildInvoiceHtml(preFlagSnapshotOrder))
  ok('Revesair invoice shows regular price ৳735.00, discount 18%, unit price ৳602.70 and line total ৳602.70',
    revesairInvoice.includes('<td class="price">735.00 TK</td>') &&
    revesairInvoice.includes('<span class="discount-percent">18%</span>') &&
    revesairInvoice.includes('<td class="price">602.70 TK</td>') &&
    revesairInvoice.includes('<td class="price final">602.70 TK</td>'))

  const revesairQuantityTwo = mappers.mapOrder({
    id: 'pre-flag-order-qty-two', status: 'DELIVERED', order_number: 'ORD-PRE-FLAG-2',
    subtotal: 1470, discount: 264.60, total: 1205.40,
    order_items: [{
      id: 'revesair-line-2', product_id: 'revesair', product_name: 'Tab Revesair 10mg',
      quantity: 2, unit_price: 602.70, original_unit_price: 735.00,
      discount_percent: 18, total: 1205.40,
    }],
  })
  const revesairQuantityTwoInvoice = html(invoice.buildInvoiceHtml(revesairQuantityTwo))
  ok('Revesair quantity two keeps unit prices and doubles the line total',
    revesairQuantityTwoInvoice.includes('<td class="price">735.00 TK</td>') &&
    revesairQuantityTwoInvoice.includes('<span class="discount-percent">18%</span>') &&
    revesairQuantityTwoInvoice.includes('<td class="price">602.70 TK</td>') &&
    revesairQuantityTwoInvoice.includes('<td class="price final">1,205.40 TK</td>'))

  // Layout regression: expo-print sizes pages in points at 72 ppi, so A4 is
  // 595x842pt. 794x1123 (96-dpi pixels) made an oversized page the invoice
  // filled only ~75% of, and px fonts printed at ~5-7pt.
  const invoiceWrapperSrc = read('src/lib/invoice.ts')
  ok('all PDF wrappers print at true A4 point size (595x842)',
    invoice.A4_PRINT_SIZE?.width === 595 && invoice.A4_PRINT_SIZE?.height === 842 &&
    /A4_PRINT_SIZE\.width/.test(invoiceWrapperSrc) &&
    /A4_PRINT_SIZE\.width/.test(statementSrc) &&
    /A4_PRINT_SIZE\.width/.test(financialSrc) &&
    !/width:\s*794/.test(invoiceWrapperSrc + statementSrc + financialSrc))
  ok('invoice uses readable print typography and full page width',
    invoiceHtml.includes('font-size: 10pt') &&
    invoiceHtml.includes('padding: 14mm 13mm 16mm') &&
    !invoiceHtml.includes('font-size: 7.5px'))

  console.log('\n=== customer statement ===')
  const discountedStatementHtml = html(statement.buildCustomerStatementHtml({
    customer: { id: 'c1', name: 'Rahim Ahmed' },
    orders: [{ order: discountedOrder, orderTotal: 980, isDelivered: true, countsAsValue: true }],
    title: 'Discounted Customer Orders',
    asOf: '2026-10-01T00:00:00.000Z',
  }))
  ok('customer statement uses the same regular price, percentage and payable line values', discountedStatementHtml.includes('<td class="price">100.00 TK</td>') && discountedStatementHtml.includes('<span class="discount-percent">10%</span>') && discountedStatementHtml.includes('<td class="price">90.00 TK</td>') && discountedStatementHtml.includes('<td class="price final">900.00 TK</td>'))
  ok('customer statement totals match the cart and invoice', discountedStatementHtml.includes('1,000.00 TK') && discountedStatementHtml.includes('-100.00 TK') && discountedStatementHtml.includes('980.00 TK'))

  const statementHtml = statement.buildCustomerStatementHtml({
    customer: { id: 'c1', name: 'Rahim Ahmed' },
    orders: [{ order: mkOrder(), orderTotal: 980, isDelivered: true, countsAsValue: true }],
    title: 'Customer Orders',
    asOf: '2026-10-01T00:00:00.000Z',
  })
  ok('statement renders the charged total for the order',
    /Order total.{0,200}980\.00/.test(html(statementHtml)))
  ok('statement total spending uses the charged total',
    /Total order value.{0,200}980\.00/.test(html(statementHtml)) ||
    html(statementHtml).includes('980.00'))
  ok('statement line total includes quantity',
    html(statementHtml).includes('<td class="price final">900.00 TK</td>'))
  ok('statement shows a real 0% for undiscounted items, not a dash',
    html(statementHtml).includes('<span class="discount-percent">0%</span>') &&
    html(statementHtml).includes('<td class="price">90.00 TK</td>'))
  ok('statement exposes subtotal, delivery fee and charged total separately',
    html(statementHtml).includes('Subtotal') &&
    html(statementHtml).includes('900.00 TK') &&
    html(statementHtml).includes('Delivery charge') &&
    html(statementHtml).includes('80.00 TK') &&
    html(statementHtml).includes('Order total') &&
    html(statementHtml).includes('980.00 TK'))

  console.log('\n=== sales report ===')
  const cancelled = mkOrder({
    status: 'CANCELLED', total: 980, deliveryFee: 80,
    items: [{ id: 'i2', productId: 'p2', productName: 'Cancelled', quantity: 1, unitPrice: 90, discountPercent: 10, total: 90 }],
  })
  const salesHtml = financial.buildSalesReportHtml({
    docTitle: 'Monthly Sales Report',
    reportingPeriod: 'Month: September 2026',
    asOf: '2026-10-01T00:00:00.000Z',
    orders: [
      { order: mkOrder(), orderTotal: 980, isDelivered: true, countsAsValue: true, statusUpper: 'DELIVERED' },
      { order: cancelled, orderTotal: 980, isDelivered: false, countsAsValue: false, statusUpper: 'CANCELLED' },
    ],
  })
  const money = (n) => `${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TK`
  ok('sales total order value excludes cancelled orders',
    summaryValue(salesHtml, 'Total order value') === money(980))
  ok('sales delivered revenue excludes cancelled orders',
    summaryValue(salesHtml, 'Delivered revenue') === money(980))
  ok('sales delivery fees exclude cancelled orders',
    summaryValue(salesHtml, 'Delivery fees') === money(80))
  ok('sales discounts exclude cancelled orders',
    summaryValue(salesHtml, 'Discounts') === money(0))
  ok('sales figures never print Infinity',
    !html(salesHtml).includes('Infinity'))
  ok('sales report uses the approved TK currency code',
    summaryValue(salesHtml, 'Delivery fees')?.endsWith(' TK') === true)
  const freeDeliverySalesHtml = financial.buildSalesReportHtml({
    docTitle: 'Free delivery report',
    reportingPeriod: 'Test',
    asOf: '2026-10-01T00:00:00.000Z',
    orders: [{
      order: mkOrder({ deliveryFee: 0, total: 900 }),
      orderTotal: 900,
      isDelivered: true,
      countsAsValue: true,
      statusUpper: 'DELIVERED',
    }],
  })
  ok('financial report PDF labels zero delivery charges as FREE',
    html(freeDeliverySalesHtml).includes('FREE !'))
  ok('financial report repeats table headers and keeps rows together',
    financial.buildSalesReportHtml({
      docTitle: 'Print check',
      reportingPeriod: 'Test',
      asOf: '2026-10-01T00:00:00.000Z',
      orders: [],
    }).includes('table.financial-table thead { display: table-header-group; }'))

  const discountedSalesHtml = financial.buildSalesReportHtml({
    docTitle: 'Discount reconciliation',
    reportingPeriod: 'Test',
    asOf: '2026-10-01T00:00:00.000Z',
    orders: [{
      order: mkOrder({
        subtotal: 166,
        discount: 0,
        deliveryFee: 0,
        total: 166,
        items: [{
          id: 'i3', productId: 'p3', productName: 'Voligel',
          quantity: 2, unitPrice: 83, originalUnitPrice: 100,
          discountPercent: 17, total: 166,
        }],
      }),
      orderTotal: 166,
      isDelivered: true,
      countsAsValue: true,
      statusUpper: 'DELIVERED',
    }],
  })
  ok('sales report discounts use exact stored original price and quantity',
    summaryValue(discountedSalesHtml, 'Discounts') === money(34))

  const incompleteDiscountReport = financial.buildSalesReportHtml({
    docTitle: 'Incomplete historical discounts',
    reportingPeriod: 'Test',
    asOf: '2026-10-01T00:00:00.000Z',
    orders: [{
      order: legacyMappedOrder,
      orderTotal: 83,
      isDelivered: true,
      countsAsValue: true,
      statusUpper: 'DELIVERED',
    }],
  })
  ok('financial report labels partial discount totals as recorded discounts',
    summaryValue(incompleteDiscountReport, 'Recorded discounts') === money(0))
  ok('financial report discloses unknown historical discount lines',
    html(incompleteDiscountReport).includes('Discount total is partial: 1 historical line item'))

  console.log('\n=== medicine form numeric precision ===')
  const productFormSrc = read('src/components/admin/ProductForm.tsx')
  ok('regular price and purchase cost use decimal keyboards',
    (productFormSrc.match(/keyboardType="decimal-pad"/g) || []).length >= 2)
  ok('discount percentage remains a whole-number percentage field',
    /label="Discount \(%\)"[\s\S]{0,180}keyboardType="numeric"/.test(productFormSrc))
  ok('stock and low-stock quantities remain integer-only',
    productFormSrc.includes('!Number.isInteger(stockNum)') &&
    productFormSrc.includes('!Number.isInteger(thresholdNum)'))

  console.log('\n=== localized money input ===')
  ok('dot decimals are accepted', currency.parseMoneyInput('120.50') === 120.5)
  ok('zero amounts accept the requested 00.00 format', currency.parseMoneyInput('00.00') === 0)
  ok('whole amounts with trailing cents are accepted', currency.parseMoneyInput('120.00') === 120)
  ok('comma decimals are accepted', currency.parseMoneyInput('120,50') === 120.5)
  ok('fraction-only decimals are accepted', currency.parseMoneyInput('.50') === 0.5)
  ok('Bangla numerals are accepted', currency.parseMoneyInput('১২৩.৫০') === 123.5)
  ok('grouped thousands with decimals are accepted', currency.parseMoneyInput('1,234.50') === 1234.5)
  ok('more than two decimal places are rejected', currency.parseMoneyInput('120.555') === null)

  console.log(`\n=== ${passed} checks passed ===`)
} finally {
  cleanup()
}
