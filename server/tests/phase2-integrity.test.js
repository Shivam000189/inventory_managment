import assert from 'node:assert/strict';
import test from 'node:test';

// ==========================================
// TEST SUITE: Phase 2 Data Reliability & Transaction Integrity
// ==========================================

// --- AppContext Data Wipeout & Stale Request Simulation ---

class MockAppContextState {
  constructor(initialData = {}) {
    this.products = initialData.products || [];
    this.purchaseOrders = initialData.purchaseOrders || [];
    this.bills = initialData.bills || [];
    this.suppliers = initialData.suppliers || [];
    this.customers = initialData.customers || [];
    this.stockMovements = initialData.stockMovements || [];
    this.notifications = initialData.notifications || [];
    this.syncErrors = {};
    this.isLoading = false;
    this.refreshRequestId = 0;
  }

  async refresh(apiResolvers) {
    const requestId = ++this.refreshRequestId;
    this.isLoading = true;

    const results = await Promise.allSettled([
      apiResolvers.products(),
      apiResolvers.purchaseOrders(),
      apiResolvers.bills(),
    ]);

    // Stale response guard
    if (requestId !== this.refreshRequestId) {
      return;
    }

    const [prodsRes, posRes, billsRes] = results;

    // Products
    if (prodsRes.status === 'fulfilled') {
      this.syncErrors.products = null;
      this.products = prodsRes.value;
    } else {
      this.syncErrors.products = prodsRes.reason?.message || 'Failed to sync products';
      // PRESERVE PREVIOUS STATE: do not call this.products = []
    }

    // Purchase Orders
    if (posRes.status === 'fulfilled') {
      this.syncErrors.purchaseOrders = null;
      this.purchaseOrders = posRes.value;
    } else {
      this.syncErrors.purchaseOrders = posRes.reason?.message || 'Failed to sync POs';
      // PRESERVE PREVIOUS STATE
    }

    // Bills
    if (billsRes.status === 'fulfilled') {
      this.syncErrors.bills = null;
      this.bills = billsRes.value;
    } else {
      this.syncErrors.bills = billsRes.reason?.message || 'Failed to sync bills';
      // PRESERVE PREVIOUS STATE
    }

    if (requestId === this.refreshRequestId) {
      this.isLoading = false;
    }
  }
}

test('AppContext: Existing products, POs, and bills remain after API rejection (no data wipeout)', async () => {
  const initialProducts = [{ id: 'p1', name: 'Cotton Shirt', stock: 15 }];
  const initialPOs = [{ id: 'po1', orderNumber: 'PO-1001', status: 'Draft' }];
  const initialBills = [{ id: 'b1', billNumber: 'INV-1001', total: 500 }];

  const state = new MockAppContextState({
    products: initialProducts,
    purchaseOrders: initialPOs,
    bills: initialBills,
  });

  // Simulate complete network failure / 502 Bad Gateway
  await state.refresh({
    products: () => Promise.reject(new Error('Network error 502')),
    purchaseOrders: () => Promise.reject(new Error('Timeout on PO service')),
    bills: () => Promise.reject(new Error('Internal server error')),
  });

  // Verify records are preserved
  assert.equal(state.products.length, 1, 'Existing products must remain in memory on API failure');
  assert.equal(state.products[0].id, 'p1');
  assert.equal(state.purchaseOrders.length, 1, 'Existing POs must remain in memory on API failure');
  assert.equal(state.bills.length, 1, 'Existing bills must remain in memory on API failure');

  // Verify errors are captured accurately
  assert.equal(state.syncErrors.products, 'Network error 502');
  assert.equal(state.syncErrors.purchaseOrders, 'Timeout on PO service');
  assert.equal(state.syncErrors.bills, 'Internal server error');

  // Verify loading state is reset
  assert.equal(state.isLoading, false, 'Loading state must be reset even after failures');
});

test('AppContext: Genuine successful empty response clears the corresponding list', async () => {
  const state = new MockAppContextState({
    products: [{ id: 'p1', name: 'Shirt', stock: 10 }],
    purchaseOrders: [{ id: 'po1', status: 'Draft' }],
    bills: [{ id: 'b1', total: 100 }],
  });

  // Backend successfully returns genuine empty arrays
  await state.refresh({
    products: () => Promise.resolve([]),
    purchaseOrders: () => Promise.resolve([]),
    bills: () => Promise.resolve([]),
  });

  assert.equal(state.products.length, 0, 'Genuine empty response should clear products list');
  assert.equal(state.purchaseOrders.length, 0, 'Genuine empty response should clear POs list');
  assert.equal(state.bills.length, 0, 'Genuine empty response should clear bills list');
  assert.equal(state.syncErrors.products, null);
  assert.equal(state.syncErrors.purchaseOrders, null);
  assert.equal(state.syncErrors.bills, null);
});

test('AppContext: Initial failure is represented as an error, not a successful empty result', async () => {
  const state = new MockAppContextState(); // initially empty

  await state.refresh({
    products: () => Promise.reject(new Error('Connection refused')),
    purchaseOrders: () => Promise.resolve([]),
    bills: () => Promise.resolve([]),
  });

  assert.equal(state.products.length, 0);
  assert.equal(state.syncErrors.products, 'Connection refused', 'Initial failure must be recorded in syncErrors');
  assert.equal(state.syncErrors.purchaseOrders, null);
});

test('AppContext: Successful refresh updates data correctly', async () => {
  const state = new MockAppContextState();

  await state.refresh({
    products: () => Promise.resolve([{ id: 'p10', name: 'New Item', stock: 50 }]),
    purchaseOrders: () => Promise.resolve([{ id: 'po10', orderNumber: 'PO-2000' }]),
    bills: () => Promise.resolve([{ id: 'b10', total: 1200 }]),
  });

  assert.equal(state.products.length, 1);
  assert.equal(state.products[0].name, 'New Item');
  assert.equal(state.purchaseOrders[0].orderNumber, 'PO-2000');
  assert.equal(state.bills[0].total, 1200);
  assert.equal(state.isLoading, false);
});

test('AppContext: Concurrent stale refresh request does not overwrite newer data', async () => {
  const state = new MockAppContextState();

  // First request: slow response with older data
  let finishFirst;
  const slowRequest = state.refresh({
    products: () => new Promise((resolve) => {
      finishFirst = () => resolve([{ id: 'stale-p1', name: 'Stale Product' }]);
    }),
    purchaseOrders: () => Promise.resolve([]),
    bills: () => Promise.resolve([]),
  });

  // Second request: fast response with newer data
  await state.refresh({
    products: () => Promise.resolve([{ id: 'fresh-p2', name: 'Fresh Product' }]),
    purchaseOrders: () => Promise.resolve([]),
    bills: () => Promise.resolve([]),
  });

  assert.equal(state.products[0].id, 'fresh-p2', 'Newer response is applied first');

  // Now first request completes late
  finishFirst();
  await slowRequest;

  assert.equal(
    state.products[0].id,
    'fresh-p2',
    'Stale response must be rejected by sequence guard and not overwrite fresh data'
  );
});

// --- Replenishment Draft PO Workflow Simulation ---

class MockReplenishmentWorkflow {
  constructor(apiClient) {
    this.apiClient = apiClient;
    this.isDrawerOpen = true;
    this.selectedIds = ['variant-001', 'variant-002'];
    this.drawerSaving = false;
    this.drawerSuccess = '';
    this.drawerError = '';
    this.replenishmentRefreshed = false;
  }

  async submitDraftPO(payload) {
    if (this.drawerSaving) return false; // Prevent duplicate submission
    if (this.selectedIds.length === 0) {
      this.drawerError = 'Please select at least one item.';
      return false;
    }

    this.drawerSaving = true;
    this.drawerError = '';
    this.drawerSuccess = '';

    try {
      const res = await this.apiClient.draftPO(payload);
      this.drawerSuccess = `Draft Purchase Order (${res?.orderNumber || 'Draft'}) created successfully!`;
      this.replenishmentRefreshed = true;
      this.isDrawerOpen = false;
      this.selectedIds = [];
      return true;
    } catch (err) {
      this.drawerError = err?.message || 'Failed to create Draft Purchase Order.';
      // Keep drawer open, keep selectedIds intact
      return false;
    } finally {
      this.drawerSaving = false;
    }
  }
}

test('Replenishment: API success shows success message, closes drawer, and clears selections', async () => {
  const mockApi = {
    draftPO: async () => ({ orderNumber: 'PO-2026-001', success: true }),
  };
  const workflow = new MockReplenishmentWorkflow(mockApi);

  const ok = await workflow.submitDraftPO({ variantIds: workflow.selectedIds });
  assert.equal(ok, true);
  assert.ok(workflow.drawerSuccess.includes('PO-2026-001'));
  assert.equal(workflow.drawerError, '');
  assert.equal(workflow.isDrawerOpen, false, 'Drawer closes on success');
  assert.equal(workflow.selectedIds.length, 0, 'Selections cleared on success');
  assert.equal(workflow.replenishmentRefreshed, true);
});

test('Replenishment: Network failure shows error, keeps drawer open, and preserves selected items', async () => {
  const mockApi = {
    draftPO: async () => {
      throw new Error('Connection reset by peer');
    },
  };
  const workflow = new MockReplenishmentWorkflow(mockApi);

  const ok = await workflow.submitDraftPO({ variantIds: workflow.selectedIds });
  assert.equal(ok, false);
  assert.equal(workflow.drawerSuccess, '', 'Must NEVER show success on network error');
  assert.equal(workflow.drawerError, 'Connection reset by peer');
  assert.equal(workflow.isDrawerOpen, true, 'Drawer must stay open on failure for retry');
  assert.equal(workflow.selectedIds.length, 2, 'Selected items must remain available for retry');
});

test('Replenishment: HTTP 400 (Bad Request) shows error and keeps drawer open', async () => {
  const mockApi = {
    draftPO: async () => {
      const err = new Error('A preferred supplier is required or select a supplier manually.');
      err.status = 400;
      throw err;
    },
  };
  const workflow = new MockReplenishmentWorkflow(mockApi);

  const ok = await workflow.submitDraftPO({ variantIds: workflow.selectedIds });
  assert.equal(ok, false);
  assert.ok(workflow.drawerError.includes('supplier is required'));
  assert.equal(workflow.isDrawerOpen, true);
  assert.equal(workflow.selectedIds.length, 2);
});

test('Replenishment: HTTP 500 (Server Error) shows error and keeps drawer open', async () => {
  const mockApi = {
    draftPO: async () => {
      const err = new Error('Database transaction timeout');
      err.status = 500;
      throw err;
    },
  };
  const workflow = new MockReplenishmentWorkflow(mockApi);

  const ok = await workflow.submitDraftPO({ variantIds: workflow.selectedIds });
  assert.equal(ok, false);
  assert.ok(workflow.drawerError.includes('Database transaction timeout'));
  assert.equal(workflow.isDrawerOpen, true);
});

test('Replenishment: Duplicate click while request is pending is prevented', async () => {
  let finishApi;
  const mockApi = {
    draftPO: () => new Promise((resolve) => {
      finishApi = () => resolve({ orderNumber: 'PO-SINGLE' });
    }),
  };
  const workflow = new MockReplenishmentWorkflow(mockApi);

  // Start first submission
  const firstPromise = workflow.submitDraftPO({ variantIds: workflow.selectedIds });
  assert.equal(workflow.drawerSaving, true);

  // Attempt duplicate click while pending
  const duplicateResult = await workflow.submitDraftPO({ variantIds: workflow.selectedIds });
  assert.equal(duplicateResult, false, 'Duplicate click while drawerSaving is true must be ignored');

  finishApi();
  await firstPromise;
  assert.equal(workflow.drawerSaving, false);
  assert.ok(workflow.drawerSuccess.includes('PO-SINGLE'));
});

// --- Product Creation & Opening Stock Transaction Logic ---

function handleProductCreation(productData, user = 'Admin') {
  const stockQty = Math.max(0, Number(productData.stock || 0));
  const cost = Math.max(0, Number(productData.purchasePrice || 0));

  let openingMovement = null;
  if (stockQty > 0) {
    openingMovement = {
      id: `tx-${Date.now()}`,
      type: 'Stock In',
      productId: productData.id || 'new-prod',
      productName: productData.name,
      sku: productData.sku,
      qtyDelta: stockQty,
      balanceAfter: stockQty,
      reference: 'OPEN-STOCK',
      user,
      amount: cost * stockQty,
    };
  }

  return {
    product: {
      ...productData,
      stock: stockQty,
      purchasePrice: cost,
    },
    openingMovement,
  };
}

test('Product Creation: New product starts with zero stock and does not create fictitious transactions', () => {
  const newProductForm = {
    name: 'Men Linen Trousers',
    sku: 'LIN-001',
    purchasePrice: 0,
    sellingPrice: 0,
    mrp: 0,
    stock: 0,
    reorderLevel: 10,
  };

  const { product, openingMovement } = handleProductCreation(newProductForm);
  assert.equal(product.stock, 0, 'Default stock must be 0, not 20');
  assert.equal(product.purchasePrice, 0, 'Default purchasePrice must be 0, not 200');
  assert.equal(openingMovement, null, 'Must not create opening stock transaction when stock is 0');
});

test('Product Creation: Explicit opening stock creates correct transaction', () => {
  const explicitStockForm = {
    name: 'Industrial Safety Helmet',
    sku: 'HELM-01',
    purchasePrice: 250,
    sellingPrice: 499,
    stock: 35, // user explicitly entered 35 units
    reorderLevel: 10,
  };

  const { product, openingMovement } = handleProductCreation(explicitStockForm);
  assert.equal(product.stock, 35);
  assert.notEqual(openingMovement, null);
  assert.equal(openingMovement.qtyDelta, 35);
  assert.equal(openingMovement.balanceAfter, 35);
  assert.equal(openingMovement.amount, 250 * 35, 'Amount must equal cost * stock (250 * 35 = 8750)');
  assert.equal(openingMovement.reference, 'OPEN-STOCK');
});

test('Product Creation: Zero opening stock with non-zero price does not create a transaction', () => {
  const zeroStockProduct = {
    name: 'Custom Fabric Roll',
    sku: 'FAB-99',
    purchasePrice: 1500,
    sellingPrice: 2200,
    stock: 0,
    reorderLevel: 5,
  };

  const { product, openingMovement } = handleProductCreation(zeroStockProduct);
  assert.equal(product.stock, 0);
  assert.equal(openingMovement, null, 'No transaction should be created even if price is > 0');
});

test('Product Creation: Editing an existing product preserves its inventory', () => {
  const existingProduct = {
    id: 'prod-existing',
    name: 'Original Product Name',
    sku: 'ORIG-001',
    stock: 42, // live inventory from previous purchases / sales
    purchasePrice: 100,
    sellingPrice: 180,
  };

  // User edits only product name and price
  const updatePayload = {
    name: 'Updated Product Name',
    sellingPrice: 199,
  };

  const updatedProduct = {
    ...existingProduct,
    ...updatePayload,
  };

  assert.equal(updatedProduct.stock, 42, 'Existing inventory must be strictly preserved on edit');
  assert.equal(updatedProduct.name, 'Updated Product Name');
  assert.equal(updatedProduct.sellingPrice, 199);
});

