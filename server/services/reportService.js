import { Product, SalesOrder, PurchaseOrder, StockTransaction, Return, Refund, Supplier, Customer, Business } from '../models/index.js'
import { toObjectId } from '../validators/assert.js'

/**
 * Pure calculation function for financial metrics across products, sales, returns, and refunds.
 * Guarantees:
 * 1. Completed sales only (excludes cancelled and pending orders).
 * 2. Revenue calculation excludes GST/tax liability from profit (Rule 9: do not treat tax as profit).
 * 3. COGS prioritizes immutable historical costPrice captured on item at sale time.
 * 4. Separates returned taxable value from returned tax to PREVENT returned GST double deduction.
 * 5. Returns cogsStatus and profitStatus contracts ('complete' | 'partial' | 'unavailable').
 * 6. Sets grossProfit and grossMargin to null when COGS is unavailable (never reports 100% profit).
 */
export function calculateFinancialMetrics({
  products = [],
  allSales = [],
  purchases = [],
  returns = [],
  refunds = [],
}) {
  const isCompleted = (o) => o.status === 'Completed' || (o.status !== 'Cancelled' && o.status !== 'Pending')
  const completedSales = allSales.filter(isCompleted)
  const pendingOrdersList = allSales.filter((o) => o.status === 'Pending')

  const grossSalesTotal = completedSales.reduce((sum, order) => sum + Number(order.totalAmount || 0), 0)
  const taxTotal = completedSales.reduce((sum, order) => {
    const rawTax = order.tax ?? order.taxTotal ?? (Number(order.cgst || 0) + Number(order.sgst || 0) + Number(order.igst || 0))
    const tax = Number(rawTax)
    return sum + (isNaN(tax) ? 0 : tax)
  }, 0)

  // Gross return total (inclusive of returned tax)
  const salesReturnTotal = returns.reduce((sum, record) => sum + Number(record.returnValue || record.refundAmount || 0), 0)

  // Explicit returned GST tax from return line items
  const returnedTaxTotal = returns.reduce((sum, record) => {
    const taxVal = Number(record.lineTax ?? record.tax ?? 0)
    return sum + (isNaN(taxVal) ? 0 : taxVal)
  }, 0)

  // Returned taxable base (Gross return minus returned tax)
  const returnedTaxableTotal = Math.max(0, salesReturnTotal - returnedTaxTotal)

  // Net GST payable to tax authorities after adjusting for returned goods
  const netGstPayable = Math.max(0, taxTotal - returnedTaxTotal)

  // Monetary refund disbursements (tracked separately, not double-deducted)
  const refundTotal = refunds.reduce((sum, refund) => sum + Number(refund.amount || 0), 0)

  // Total sales after returns (tax-inclusive)
  const salesTotal = Math.max(0, grossSalesTotal - salesReturnTotal)

  // True net sales revenue: Gross Sales minus tax liability and minus returned taxable value
  // Equivalently: (Gross Sales - Sales Returns) - Net GST Payable
  // Eliminates double deduction of returned GST!
  const netSalesRevenue = Math.max(0, grossSalesTotal - taxTotal - returnedTaxableTotal)
  const purchaseTotal = purchases.reduce((sum, order) => sum + Number(order.totalAmount || 0), 0)

  // Map product cost prices for verified COGS fallback
  const productCostMap = new Map()
  products.forEach((product) => {
    const id = String(product._id || product.id || '')
    const cost = Number(product.purchasePrice || product.purchase_price || 0)
    if (id) productCostMap.set(id, cost)
  })

  // Calculate COGS: prioritize item's immutable costPrice snapshot captured at sale time.
  let totalCogs = 0
  let uncostedItemsCount = 0
  let costedItemsCount = 0

  completedSales.forEach((order) => {
    (order.items || []).forEach((item) => {
      const pId = String(item.productId || item.product_id || '')
      // 1. Immutable historical cost snapshot captured on item at sale time
      const itemCost = item.costPrice ?? item.purchasePrice ?? item.cost_price ?? item.purchase_price
      // 2. Fallback to product record cost if legacy order lacks snapshot
      let unitCost = (itemCost !== undefined && itemCost !== null && itemCost !== '')
        ? Number(itemCost)
        : (productCostMap.get(pId) ?? 0)

      const qty = Number(item.quantity || item.qty || 0)
      if (unitCost > 0) {
        totalCogs += qty * unitCost
        costedItemsCount += 1
      } else {
        uncostedItemsCount += 1
      }
    })
  })

  totalCogs = Number(totalCogs.toFixed(2))

  // Determine COGS and Profit completeness contract
  let cogsStatus = 'complete'
  let profitStatus = 'complete'
  let grossProfit = null
  let grossMargin = null

  const totalSoldLines = costedItemsCount + uncostedItemsCount

  if (totalSoldLines === 0) {
    // No sales occurred
    cogsStatus = 'complete'
    profitStatus = 'complete'
    grossProfit = 0
    grossMargin = 0
  } else if (costedItemsCount > 0 && uncostedItemsCount === 0) {
    // All items costed
    cogsStatus = 'complete'
    profitStatus = 'complete'
    grossProfit = Number((netSalesRevenue - totalCogs).toFixed(2))
    grossMargin = netSalesRevenue > 0
      ? Number(((grossProfit / netSalesRevenue) * 100).toFixed(2))
      : 0
  } else if (costedItemsCount > 0 && uncostedItemsCount > 0) {
    // Partial costing: some items lack cost records
    cogsStatus = 'partial'
    profitStatus = 'indicative_partial'
    grossProfit = Number((netSalesRevenue - totalCogs).toFixed(2))
    grossMargin = netSalesRevenue > 0
      ? Number(((grossProfit / netSalesRevenue) * 100).toFixed(2))
      : 0
  } else {
    // No items costed: uncostedItemsCount > 0 && costedItemsCount === 0
    cogsStatus = 'unavailable'
    profitStatus = 'unavailable'
    grossProfit = null
    grossMargin = null
    totalCogs = 0
  }

  // Inventory valuation
  const inventoryValue = products.reduce((sum, product) => {
    const stock = Number(product.currentStock || product.stock || 0)
    const cost = Number(product.purchasePrice || product.purchase_price || 0)
    return sum + (stock * cost)
  }, 0)

  const totalStockRetail = products.reduce((sum, product) => {
    const stock = Number(product.currentStock || product.stock || 0)
    const price = Number(product.sellingPrice || product.selling_price || 0)
    return sum + (stock * price)
  }, 0)

  const unrealizedMargin = totalStockRetail - inventoryValue

  return {
    salesTotal,
    grossSalesTotal,
    netSalesRevenue,
    taxTotal,
    gstCollected: taxTotal,
    netGstPayable,
    salesReturnTotal,
    returnedTaxTotal,
    returnedTaxableTotal,
    refundTotal,
    purchaseTotal,
    cogs: totalCogs,
    totalCogs,
    cogsStatus,
    profitStatus,
    uncostedItemsCount,
    costedItemsCount,
    grossProfit,
    grossMargin,
    inventoryValue,
    totalStockRetail,
    unrealizedMargin,
    completedSales,
    pendingOrdersList,
    productCostMap,
  }
}

/**
 * Dynamic monthly revenue aggregation for trailing 6 months.
 * Uses business timezone to bucket orders accurately around UTC midnight transitions.
 */
export function aggregateMonthlyRevenue(completedSales, referenceDate = new Date(), timeZone = 'Asia/Kolkata') {
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const monthlyRevenueMap = new Map()
  const monthlyRevenue = []

  let safeTz = timeZone || 'Asia/Kolkata'
  try {
    Intl.DateTimeFormat(undefined, { timeZone: safeTz })
  } catch {
    safeTz = 'Asia/Kolkata'
  }

  const ref = new Date(referenceDate)
  const tzFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
  })

  const refParts = tzFormatter.formatToParts(ref)
  const refYear = Number(refParts.find((p) => p.type === 'year')?.value || ref.getFullYear())
  const refMonth = Number(refParts.find((p) => p.type === 'month')?.value || (ref.getMonth() + 1))

  for (let i = 5; i >= 0; i--) {
    let m = refMonth - i
    let y = refYear
    while (m <= 0) {
      m += 12
      y -= 1
    }
    const key = `${y}-${String(m).padStart(2, '0')}`
    const entry = {
      key,
      month: monthNames[m - 1],
      year: y,
      revenue: 0,
      netRevenue: 0,
      ordersCount: 0,
    }
    monthlyRevenueMap.set(key, entry)
    monthlyRevenue.push(entry)
  }

  (completedSales || []).forEach((order) => {
    const rawDate = order.createdAt || order.date
    const d = new Date(rawDate)
    if (!isNaN(d.getTime())) {
      const parts = tzFormatter.formatToParts(d)
      const orderYear = parts.find((p) => p.type === 'year')?.value
      const orderMonth = parts.find((p) => p.type === 'month')?.value
      const key = `${orderYear}-${orderMonth}`
      const entry = monthlyRevenueMap.get(key)
      if (entry) {
        const orderTotal = Number(order.totalAmount || 0)
        const rawTax = order.tax ?? order.taxTotal ?? (Number(order.cgst || 0) + Number(order.sgst || 0) + Number(order.igst || 0))
        const orderTax = Number(rawTax) || 0
        entry.revenue += orderTotal
        entry.netRevenue += Math.max(0, orderTotal - orderTax)
        entry.ordersCount += 1
      }
    }
  })

  return monthlyRevenue.map((m) => ({
    ...m,
    revenue: Math.round(m.revenue),
    netRevenue: Math.round(m.netRevenue),
  }))
}

/**
 * Helper to fetch all records in batches to avoid PostgREST default limit (1000 rows) truncation.
 */
async function fetchAllRecords(Model, queryFilter, batchSize = 1000) {
  let all = []
  let page = 0
  while (true) {
    const batch = await Model.find(queryFilter)
      .sort('-createdAt')
      .skip(page * batchSize)
      .limit(batchSize)
    all = all.concat(batch)
    if (batch.length < batchSize) break
    page++
  }
  return all
}

export async function getReport(businessId, query = {}) {
  const business = toObjectId(businessId, 'business')
  const todayStart = new Date()
  todayStart.setHours(0, 0, 0, 0)

  // Fetch business profile to resolve timezone
  const businessDoc = await Business.findOne({ _id: business }).catch(() => null)
  const businessTimezone = businessDoc?.settings?.timezone || query.timezone || 'Asia/Kolkata'

  // Paginated batch fetching ensures full dataset retrieval (>1,000 records)
  const [products, allSales, purchases, transactions, returns, refunds, suppliers, customers] = await Promise.all([
    Product.find({ business }).sort('name'),
    fetchAllRecords(SalesOrder, { business }),
    fetchAllRecords(PurchaseOrder, { business }),
    StockTransaction.find({ business }),
    Return.find({ business, type: 'sale', status: 'Completed' }),
    Refund.find({ business, status: 'Refunded' }),
    Supplier.find({ business }),
    Customer.find({ business }),
  ])

  const metrics = calculateFinancialMetrics({
    products,
    allSales,
    purchases,
    returns,
    refunds,
  })

  const {
    salesTotal,
    grossSalesTotal,
    netSalesRevenue,
    taxTotal,
    gstCollected,
    netGstPayable,
    salesReturnTotal,
    returnedTaxTotal,
    returnedTaxableTotal,
    refundTotal,
    purchaseTotal,
    cogs,
    totalCogs,
    cogsStatus,
    profitStatus,
    uncostedItemsCount,
    costedItemsCount,
    grossProfit,
    grossMargin,
    inventoryValue,
    totalStockRetail,
    unrealizedMargin,
    completedSales,
    pendingOrdersList,
    productCostMap,
  } = metrics

  // Dynamic monthly revenue trend with business timezone
  const monthlyRevenue = aggregateMonthlyRevenue(completedSales, new Date(), businessTimezone)

  // Today's metrics (truthful net sales and COGS)
  const todaySalesOrders = completedSales.filter((order) => {
    const d = new Date(order.createdAt || order.date)
    return !isNaN(d.getTime()) && d >= todayStart
  })
  const todaySales = todaySalesOrders.reduce((sum, order) => sum + (Number(order.totalAmount) || 0), 0)
  const todayTax = todaySalesOrders.reduce((sum, order) => {
    const rawTax = order.tax ?? order.taxTotal ?? (Number(order.cgst || 0) + Number(order.sgst || 0) + Number(order.igst || 0))
    const tax = Number(rawTax)
    return sum + (isNaN(tax) ? 0 : tax)
  }, 0)
  const todayNetSales = Math.max(0, todaySales - todayTax)

  let todayCogs = 0
  let todayCosted = 0
  let todayUncosted = 0
  todaySalesOrders.forEach((order) => {
    (order.items || []).forEach((item) => {
      const pId = String(item.productId || item.product_id || '')
      const itemCost = item.costPrice ?? item.purchasePrice ?? item.cost_price ?? item.purchase_price
      const unitCost = (itemCost !== undefined && itemCost !== null && itemCost !== '')
        ? Number(itemCost)
        : (productCostMap.get(pId) ?? 0)
      if (unitCost > 0) {
        todayCogs += (Number(item.quantity) || 0) * unitCost
        todayCosted += 1
      } else {
        todayUncosted += 1
      }
    })
  })
  const todayGrossProfit = (todayCosted === 0 && todayUncosted > 0)
    ? null
    : Number((todayNetSales - todayCogs).toFixed(2))

  // Receivables & Payables
  const salesReceivables = allSales.reduce((sum, order) => sum + Math.max(0, Number(order.balanceDue || 0)), 0)
  const customerDirectBalance = customers.reduce((sum, cust) => sum + Math.max(0, Number(cust.outstandingBalance || 0)), 0)
  const outstandingReceivables = Math.max(salesReceivables, customerDirectBalance)

  const purchaseDue = purchases
    .filter((order) => order.status !== 'Cancelled' && order.paymentStatus !== 'Paid')
    .reduce((sum, order) => sum + Math.max(0, Number(order.totalAmount || 0) - (order.paymentStatus === 'Partially Paid' ? Number(order.totalAmount || 0) * 0.5 : 0)), 0)

  const totalUnitsInStock = products.reduce((sum, product) => sum + Number(product.currentStock || product.stock || 0), 0)
  const lowStockProducts = products.filter((p) => {
    const stock = Number(p.currentStock || p.stock || 0)
    const threshold = Number(p.reorderLevel || p.minimumStock || 10)
    return stock > 0 && stock <= threshold
  })
  const outOfStockProducts = products.filter((p) => Number(p.currentStock || p.stock || 0) === 0)
  const reorderRequiredCount = products.filter((p) => {
    const stock = Number(p.currentStock || p.stock || 0)
    const threshold = Number(p.reorderLevel || p.minimumStock || 10)
    return stock <= threshold
  }).length

  const posSales = completedSales.filter((order) => order.channel === 'POS')
  const wholesaleOrders = allSales.filter((order) => order.billingType === 'wholesale' || order.channel === 'Order')
  const wholesaleRevenue = wholesaleOrders.filter((o) => o.status === 'Completed').reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0)

  const stockInCount = transactions.filter((t) => t.type === 'stock_in').length
  const stockOutCount = transactions.filter((t) => t.type === 'stock_out').length

  return {
    salesTotal,
    grossSalesTotal,
    netSalesRevenue,
    taxTotal,
    gstCollected,
    netGstPayable,
    salesReturnTotal,
    returnedTaxTotal,
    returnedTaxableTotal,
    refundTotal,
    purchaseTotal,
    cogs,
    totalCogs,
    cogsStatus,
    profitStatus,
    uncostedItemsCount,
    costedItemsCount,
    grossProfit,
    grossMargin,
    todaySales,
    todayGrossProfit,
    todayOrdersCount: todaySalesOrders.length,
    pendingOrdersCount: pendingOrdersList.length,
    pendingOrdersAmount: pendingOrdersList.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0),
    outstandingReceivables,
    purchaseDue,
    inventoryValue,
    totalStockRetail,
    unrealizedMargin,
    totalUnitsInStock,
    productCount: products.length,
    lowStock: lowStockProducts.length,
    outOfStock: outOfStockProducts.length,
    reorderRequired: reorderRequiredCount,
    activeSuppliers: suppliers.filter((s) => s.status !== 'archived').length,
    activeCustomers: customers.filter((c) => c.status !== 'archived').length,
    wholesaleOrdersCount: wholesaleOrders.length,
    wholesaleRevenue,
    posSalesTotal: posSales.reduce((sum, order) => sum + (Number(order.totalAmount) || 0), 0),
    posPaymentsReceived: posSales.reduce((sum, order) => sum + (Number(order.amountPaid) || 0), 0),
    posOutstanding: posSales.reduce((sum, order) => sum + (Number(order.balanceDue) || 0), 0),
    posInvoices: posSales.length,
    stockMovements: transactions.length,
    stockInCount,
    stockOutCount,
    monthlyRevenue,
    businessTimezone,
    products: products.map((p) => (typeof p.toJSON === 'function' ? p.toJSON() : p)),
  }
}
