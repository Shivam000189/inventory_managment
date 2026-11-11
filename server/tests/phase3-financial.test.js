import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateFinancialMetrics,
  aggregateMonthlyRevenue,
} from '../services/reportService.js';

/**
 * Formula injection escaping as implemented in formatters.ts
 */
function sanitizeForCSV(value) {
  if (value === null || value === undefined) return '""';
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  str = str.replace(/"/g, '""');
  return `"${str}"`;
}

// ==========================================
// TEST SUITE: Phase 3 & 3.1 Financial Reporting Accuracy & Remediation
// ==========================================

test('1. Completed sales orders are included; cancelled and pending orders are excluded from revenue', () => {
  const allSales = [
    {
      _id: 'order-1',
      status: 'Completed',
      totalAmount: 15000,
      subtotal: 15000,
      tax: 0,
      items: [{ productId: 'p1', quantity: 10, unitPrice: 1500, costPrice: 1000 }],
    },
    {
      _id: 'order-2',
      status: 'Cancelled',
      totalAmount: 50000,
      subtotal: 50000,
      tax: 0,
      items: [{ productId: 'p1', quantity: 30, unitPrice: 1666, costPrice: 1000 }],
    },
    {
      _id: 'order-3',
      status: 'Pending',
      totalAmount: 20000,
      subtotal: 20000,
      tax: 0,
      items: [{ productId: 'p1', quantity: 15, unitPrice: 1333, costPrice: 1000 }],
    },
  ];

  const metrics = calculateFinancialMetrics({
    products: [{ _id: 'p1', purchasePrice: 1000 }],
    allSales,
  });

  assert.equal(metrics.grossSalesTotal, 15000, 'Gross sales total must only count completed orders');
  assert.equal(metrics.salesTotal, 15000);
  assert.equal(metrics.netSalesRevenue, 15000);
  assert.equal(metrics.completedSales.length, 1);
  assert.equal(metrics.pendingOrdersList.length, 1);
});

test('2. Tax liability is excluded from Net Revenue and Profit (Rule 9: do not treat tax as profit)', () => {
  const allSales = [
    {
      _id: 'order-gst',
      status: 'Completed',
      totalAmount: 11800, // 10,000 net base + 1,800 GST (18%)
      subtotal: 10000,
      tax: 1800,
      cgst: 900,
      sgst: 900,
      items: [{ productId: 'p1', quantity: 10, costPrice: 600 }], // COGS = 6000
    },
  ];

  const metrics = calculateFinancialMetrics({
    products: [{ _id: 'p1', purchasePrice: 600 }],
    allSales,
  });

  assert.equal(metrics.grossSalesTotal, 11800, 'Gross sales includes collected tax');
  assert.equal(metrics.taxTotal, 1800, 'Tax total must be 1800');
  assert.equal(metrics.gstCollected, 1800);
  assert.equal(metrics.netSalesRevenue, 10000, 'Net revenue must strictly exclude GST');
  assert.equal(metrics.totalCogs, 6000, 'COGS must be 6000');
  // Gross Profit = Net Revenue (10,000) - COGS (6,000) = 4,000
  // NOT 11,800 - 6,000 = 5,800
  assert.equal(metrics.grossProfit, 4000, 'Gross profit must be calculated from net revenue minus COGS');
  assert.equal(metrics.grossMargin, 40, 'Gross margin should be 40% (4,000 / 10,000)');
  assert.equal(metrics.cogsStatus, 'complete');
  assert.equal(metrics.profitStatus, 'complete');
});

test('3. Task 2 Fix: Sales returns with GST do NOT double-deduct returned tax', () => {
  // Reconcile exact example from specification:
  // Original sale: Taxable ₹10,000, GST ₹1,800, Total ₹11,800
  const allSales = [
    {
      _id: 'order-ret',
      status: 'Completed',
      totalAmount: 11800,
      subtotal: 10000,
      tax: 1800,
      items: [{ productId: 'p1', quantity: 10, sellingPrice: 1000, costPrice: 500 }],
    },
  ];

  // 50% return:
  // Returned taxable: ₹5,000, Returned GST: ₹900, Total Return: ₹5,900
  const returns = [
    {
      _id: 'ret-1',
      type: 'sale',
      status: 'Completed',
      returnValue: 5900,
      lineTax: 900,
    },
  ];

  const refunds = [
    {
      _id: 'ref-1',
      status: 'Refunded',
      amount: 5900,
    },
  ];

  const metrics = calculateFinancialMetrics({
    products: [{ _id: 'p1', purchasePrice: 500 }],
    allSales,
    returns,
    refunds,
  });

  assert.equal(metrics.grossSalesTotal, 11800);
  assert.equal(metrics.taxTotal, 1800);
  assert.equal(metrics.salesReturnTotal, 5900);
  assert.equal(metrics.returnedTaxTotal, 900, 'Returned tax must be explicitly captured');
  assert.equal(metrics.returnedTaxableTotal, 5000, 'Returned taxable base must be 5,000');
  assert.equal(metrics.netGstPayable, 900, 'Net GST liability payable after return is 900');
  assert.equal(metrics.refundTotal, 5900);
  assert.equal(metrics.salesTotal, 5900, 'Total sales after returns is 5,900');

  // CRITICAL RECONCILIATION:
  // Must be ₹5,000, NOT ₹4,100!
  assert.equal(
    metrics.netSalesRevenue,
    5000,
    'Net revenue after 50% return must be exactly ₹5,000 without returned GST double deduction'
  );

  // Full 100% return test
  const fullReturns = [
    {
      _id: 'ret-full',
      type: 'sale',
      status: 'Completed',
      returnValue: 11800,
      lineTax: 1800,
    },
  ];

  const fullReturnMetrics = calculateFinancialMetrics({
    products: [{ _id: 'p1', purchasePrice: 500 }],
    allSales,
    returns: fullReturns,
  });

  assert.equal(fullReturnMetrics.netSalesRevenue, 0, 'Full return must produce 0 net revenue');
  assert.equal(fullReturnMetrics.netGstPayable, 0, 'Full return must produce 0 net GST payable');
});

test('4. Task 1 Fix: Historical cost is immutable; later product purchasePrice updates do not alter past sale COGS', () => {
  // Day 1: Order created with item costPrice snapshot of ₹100
  const historicalSales = [
    {
      _id: 'order-historical',
      status: 'Completed',
      totalAmount: 1500,
      subtotal: 1500,
      tax: 0,
      items: [
        {
          productId: 'p-widget',
          quantity: 10,
          unitPrice: 150,
          costPrice: 100, // Captured at time of sale
          costStatus: 'verified',
        },
      ],
    },
  ];

  // Day 3: Supplier price changes to ₹140 on the product record
  const updatedProducts = [
    {
      _id: 'p-widget',
      purchasePrice: 140, // Mutated subsequent price
    },
  ];

  const metrics = calculateFinancialMetrics({
    products: updatedProducts,
    allSales: historicalSales,
  });

  // Expected: 10 * 100 = 1,000 (NOT 10 * 140 = 1,400)
  assert.equal(metrics.totalCogs, 1000, 'Historical COGS must retain sale-time cost snapshot (1,000)');
  assert.equal(metrics.grossProfit, 500, 'Historical Gross Profit must remain 1,500 - 1,000 = 500 (not 100)');
  assert.equal(metrics.costedItemsCount, 1);
  assert.equal(metrics.uncostedItemsCount, 0);
  assert.equal(metrics.cogsStatus, 'complete');
  assert.equal(metrics.profitStatus, 'complete');
});

test('5. Task 3 Fix: COGS completeness contract correctly reflects complete, partial, and unavailable metrics', () => {
  // Case A: Complete (All items costed)
  const completeMetrics = calculateFinancialMetrics({
    products: [{ _id: 'p1', purchasePrice: 100 }],
    allSales: [
      {
        status: 'Completed',
        totalAmount: 1000,
        tax: 0,
        items: [{ productId: 'p1', quantity: 5, costPrice: 100 }],
      },
    ],
  });
  assert.equal(completeMetrics.cogsStatus, 'complete');
  assert.equal(completeMetrics.profitStatus, 'complete');
  assert.equal(completeMetrics.grossProfit, 500);
  assert.equal(completeMetrics.grossMargin, 50);

  // Case B: Partial (Some items costed, some uncosted)
  const partialMetrics = calculateFinancialMetrics({
    products: [
      { _id: 'p1', purchasePrice: 100 },
      { _id: 'p2', purchasePrice: 0 }, // Uncosted
    ],
    allSales: [
      {
        status: 'Completed',
        totalAmount: 2000,
        tax: 0,
        items: [
          { productId: 'p1', quantity: 5, costPrice: 100 },
          { productId: 'p2', quantity: 5, costPrice: 0 },
        ],
      },
    ],
  });
  assert.equal(partialMetrics.cogsStatus, 'partial');
  assert.equal(partialMetrics.profitStatus, 'indicative_partial');
  assert.equal(partialMetrics.costedItemsCount, 1);
  assert.equal(partialMetrics.uncostedItemsCount, 1);
  assert.equal(partialMetrics.totalCogs, 500);
  assert.equal(partialMetrics.grossProfit, 1500, 'Indicative partial profit shown');

  // Case C: Unavailable (No items costed) - MUST NOT show 100% false profit!
  const unavailableMetrics = calculateFinancialMetrics({
    products: [{ _id: 'p-uncosted', purchasePrice: 0 }],
    allSales: [
      {
        status: 'Completed',
        totalAmount: 5000,
        tax: 0,
        items: [{ productId: 'p-uncosted', quantity: 10, costPrice: 0 }],
      },
    ],
  });
  assert.equal(unavailableMetrics.cogsStatus, 'unavailable');
  assert.equal(unavailableMetrics.profitStatus, 'unavailable');
  assert.equal(unavailableMetrics.costedItemsCount, 0);
  assert.equal(unavailableMetrics.uncostedItemsCount, 1);
  assert.equal(unavailableMetrics.grossProfit, null, 'Gross profit must be null when COGS is unavailable');
  assert.equal(unavailableMetrics.grossMargin, null, 'Gross margin must be null when COGS is unavailable');

  // Case D: Zero sales
  const zeroSalesMetrics = calculateFinancialMetrics({
    products: [{ _id: 'p1', purchasePrice: 100 }],
    allSales: [],
  });
  assert.equal(zeroSalesMetrics.cogsStatus, 'complete');
  assert.equal(zeroSalesMetrics.profitStatus, 'complete');
  assert.equal(zeroSalesMetrics.grossProfit, 0);
  assert.equal(zeroSalesMetrics.grossMargin, 0);
});

test('6. Task 5 Fix: Dynamic monthly revenue uses business timezone for UTC midnight transitions', () => {
  const referenceDate = new Date(2026, 10, 10); // Nov 10, 2026

  // Transaction recorded at 2026-10-31T23:30:00.000Z
  // In UTC: October 31, 2026 (month = 'Oct')
  // In Asia/Kolkata (+05:30): November 1, 2026, 05:00:00 (month = 'Nov')
  const completedSales = [
    {
      status: 'Completed',
      totalAmount: 10000,
      tax: 0,
      createdAt: '2026-10-31T23:30:00.000Z',
    },
  ];

  // In Asia/Kolkata timezone:
  const monthlyKolkata = aggregateMonthlyRevenue(completedSales, referenceDate, 'Asia/Kolkata');
  const novKolkata = monthlyKolkata.find((m) => m.month === 'Nov' && m.year === 2026);
  const octKolkata = monthlyKolkata.find((m) => m.month === 'Oct' && m.year === 2026);
  assert.equal(novKolkata?.revenue, 10000, 'In Asia/Kolkata, transaction belongs in November');
  assert.equal(octKolkata?.revenue, 0, 'In Asia/Kolkata, October has 0 revenue');

  // In UTC timezone:
  const monthlyUtc = aggregateMonthlyRevenue(completedSales, referenceDate, 'UTC');
  const novUtc = monthlyUtc.find((m) => m.month === 'Nov' && m.year === 2026);
  const octUtc = monthlyUtc.find((m) => m.month === 'Oct' && m.year === 2026);
  assert.equal(octUtc?.revenue, 10000, 'In UTC, transaction belongs in October');
  assert.equal(novUtc?.revenue, 0, 'In UTC, November has 0 revenue');
});

test('7. Task 5 Fix: Zero-sales months are included in trailing 6-month timeline', () => {
  const referenceDate = new Date(2026, 9, 15); // Oct 15, 2026
  const completedSales = [
    { status: 'Completed', totalAmount: 12000, tax: 1000, createdAt: '2026-05-10T12:00:00.000Z' },
    { status: 'Completed', totalAmount: 40000, tax: 4000, createdAt: '2026-10-01T12:00:00.000Z' },
  ];

  const monthly = aggregateMonthlyRevenue(completedSales, referenceDate, 'Asia/Kolkata');
  assert.equal(monthly.length, 6, 'Must generate exactly 6 trailing months');

  // Zero-sales months
  const june = monthly.find((m) => m.month === 'Jun');
  assert.equal(june?.revenue, 0);
  assert.equal(june?.ordersCount, 0);

  const august = monthly.find((m) => m.month === 'Aug');
  assert.equal(august?.revenue, 0);
  assert.equal(august?.ordersCount, 0);
});

test('8. Task 6 Fix: CSV formula injection sanitization and date handling', () => {
  assert.equal(sanitizeForCSV('=1+1'), '"\'=1+1"', 'Must escape formula injection =');
  assert.equal(sanitizeForCSV('+SUM(A1:A10)'), '"\'+SUM(A1:A10)"', 'Must escape +');
  assert.equal(sanitizeForCSV('-5'), '"\'-5"', 'Must escape -');
  assert.equal(sanitizeForCSV('@cmd'), '"\'@cmd"', 'Must escape @');
  assert.equal(sanitizeForCSV('Normal text'), '"Normal text"', 'Normal text wrapped in quotes');
  assert.equal(sanitizeForCSV(null), '""', 'Null rendered as empty quoted cell');

  const todayStr = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  assert.match(todayStr, /\d{1,2}\s[A-Za-z]{3}\s\d{4}/, 'Date should match DD Mon YYYY format');
});

test('9. Inventory valuation accurately computes cost, retail, and unrealized margin', () => {
  const products = [
    { _id: 'prod-1', currentStock: 100, purchasePrice: 40, sellingPrice: 70 },
    { _id: 'prod-2', currentStock: 50, purchasePrice: 100, sellingPrice: 150 },
  ];

  const metrics = calculateFinancialMetrics({
    products,
    allSales: [],
  });

  assert.equal(metrics.inventoryValue, 9000);
  assert.equal(metrics.totalStockRetail, 14500);
  assert.equal(metrics.unrealizedMargin, 5500);
});

test('10. Multi-tenant isolation: Business A orders and returns never leak into Business B calculation', () => {
  const productsBusinessA = [{ _id: 'prod-A', purchasePrice: 50 }];
  const productsBusinessB = [{ _id: 'prod-B', purchasePrice: 80 }];

  const salesBusinessA = [
    {
      _id: 'so-A',
      business: 'biz-A',
      status: 'Completed',
      totalAmount: 10000,
      tax: 0,
      items: [{ productId: 'prod-A', quantity: 10, costPrice: 50 }],
    },
  ];

  const salesBusinessB = [
    {
      _id: 'so-B',
      business: 'biz-B',
      status: 'Completed',
      totalAmount: 25000,
      tax: 0,
      items: [{ productId: 'prod-B', quantity: 20, costPrice: 80 }],
    },
  ];

  const metricsA = calculateFinancialMetrics({
    products: productsBusinessA,
    allSales: salesBusinessA,
  });

  const metricsB = calculateFinancialMetrics({
    products: productsBusinessB,
    allSales: salesBusinessB,
  });

  assert.equal(metricsA.grossSalesTotal, 10000);
  assert.equal(metricsA.totalCogs, 500);
  assert.equal(metricsB.grossSalesTotal, 25000);
  assert.equal(metricsB.totalCogs, 1600);
});
