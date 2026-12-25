import type { RouteRecordRaw } from 'vue-router';

// modules/inventory/routes.ts
export const inventoryRoutes: RouteRecordRaw[] = [
  {
    path: '/inventory/warehouse-stocks',
    name: 'inventory.warehouse-stocks',
    meta: { requiresAuth: true, breadcrumb: 'Stok Produk' },
    children: [
      {
        path: '',
        name: 'inventory.warehouse-stocks.index',
        meta: { requiresAuth: true, permission: 'inventory.view' },
        component: () => import('@/modules/inventory/pages/warehouse-stok/WarehouseStockPage.vue'),
      },
    ],
  },
  {
    path: '/inventory/stock-batches',
    name: 'inventory.stock-batches',
    meta: { requiresAuth: true, breadcrumb: 'Batch & Kedaluwarsa' },
    children: [
      {
        path: '',
        name: 'inventory.stock-batches.index',
        meta: { requiresAuth: true, permission: 'inventory.view' },
        component: () => import('@/modules/inventory/pages/stock-batch/StockBatchMonitoringPage.vue'),
      },
    ],
  },
  {
    path: '/inventory/stock-mutations',
    name: 'inventory.stock-mutations',
    meta: { requiresAuth: true, breadcrumb: 'Mutasi Stok' },
    children: [
      {
        path: '',
        name: 'inventory.stock-mutations.index',
        meta: { requiresAuth: true, permission: 'inventory.movement.view' },
        component: () => import('@/modules/inventory/pages/stok-mutation/StockMutationPage.vue'),
      },
    ],
  },
  {
    path: '/inventory/stock-card',
    name: 'inventory.stock-card',
    meta: { requiresAuth: true, breadcrumb: 'Kartu Stok' },
    children: [
      {
        path: '',
        name: 'inventory.stock-card.index',
        meta: { requiresAuth: true, permission: 'inventory.movement.view' },
        component: () => import('@/modules/inventory/pages/stok-mutation/StockCardPage.vue'),
      },
    ],
  },
  {
    path: '/inventory/stock-opnames',
    name: 'inventory.stock-opnames',
    meta: { requiresAuth: true, breadcrumb: 'Stock Opname' },
    children: [
      {
        path: '',
        name: 'inventory.stock-opnames.index',
        meta: { requiresAuth: true, permission: 'inventory.opname.view' },
        component: () => import('@/modules/inventory/pages/stock-opname/StockOpnamePage.vue'),
      },
      {
        path: ':id',
        name: 'inventory.stock-opnames.workspace',
        meta: { requiresAuth: true, breadcrumb: 'Lembar Kerja Opname', permission: 'inventory.opname.view' },
        component: () => import('@/modules/inventory/pages/stock-opname/StockOpnameWorkspacePage.vue'),
      },
    ],
  },
  {
    path: '/inventory/stok-adjusment',
    name: 'inventory.stok-adjusment',
    meta: { requiresAuth: true, breadcrumb: 'Penyesuaian Stok' },
    children: [
      {
        path: '',
        name: 'inventory.stok-adjusment.index',
        meta: { requiresAuth: true, permission: 'inventory.adjustment.view' },
        component: () => import('@/modules/inventory/pages/stok-adjusment/StockAdjustmentPage.vue'),
      },
    ],
  },
  {
    path: '/inventory/stock-transfers',
    name: 'inventory.stock-transfers',
    meta: { requiresAuth: true, breadcrumb: 'Transfer Stok' },
    children: [{
      path: '',
      name: 'inventory.stock-transfers.index',
      meta: { requiresAuth: true, permission: 'inventory.transfer.view' },
      component: () => import('@/modules/inventory/pages/stock-transfer/StockTransferPage.vue'),
    }],
  },
  {
    path: '/inventory/stock-requests',
    name: 'inventory.stock-requests',
    meta: { requiresAuth: true, breadcrumb: 'Permintaan Stok' },
    children: [
      {
        path: '',
        name: 'inventory.stock-requests.index',
        meta: { requiresAuth: true, permission: 'inventory.request.view' },
        component: () => import('@/modules/inventory/pages/stock-request/StockRequestPage.vue'),
      },
    ],
  },
]
