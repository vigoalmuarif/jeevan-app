import type { RouteRecordRaw } from 'vue-router'

export const reportRoutes: RouteRecordRaw[] = [
  {
    path: '',
    name: 'reports.index',
    meta: {
      requiresAuth: true,
      breadcrumb: 'Pusat Laporan',
    },
    component: () => import('../pages/ReportHubPage.vue'),
  },
  {
    path: 'sales/summary',
    name: 'reports.sales.summary',
    meta: {
      requiresAuth: true,
      module: 'sales',
      permission: 'sales.view',
      breadcrumb: 'Ringkasan Penjualan',
    },
    component: () => import('../pages/SalesSummaryReportPage.vue'),
  },
  {
    path: 'sales/items',
    name: 'reports.sales.items',
    meta: {
      requiresAuth: true,
      module: 'sales',
      permission: 'sales.view',
      breadcrumb: 'Penjualan per Produk & Kategori',
    },
    component: () => import('../pages/ItemSalesReportPage.vue'),
  },
  {
    path: 'sales/payments',
    name: 'reports.sales.payments',
    meta: {
      requiresAuth: true,
      module: 'sales',
      permission: 'sales.view',
      breadcrumb: 'Metode Pembayaran & Channel',
    },
    component: () => import('../pages/PaymentChannelReportPage.vue'),
  },
  {
    path: 'sales/taxes',
    name: 'reports.sales.taxes',
    meta: {
      requiresAuth: true,
      module: 'sales',
      permission: 'sales.view',
      breadcrumb: 'Pajak & Service Charge',
    },
    component: () => import('../pages/TaxReportPage.vue'),
  },
  {
    path: 'sales/discounts',
    name: 'reports.sales.discounts',
    meta: {
      requiresAuth: true,
      module: 'sales',
      permission: 'sales.view',
      breadcrumb: 'Diskon, Promo & Voucher',
    },
    component: () => import('../pages/DiscountReportPage.vue'),
  },
  {
    path: 'sales/shifts',
    name: 'reports.sales.shifts',
    meta: {
      requiresAuth: true,
      module: 'sales',
      permission: 'sales.view',
      breadcrumb: 'Rekap Shift & Selisih Kasir',
    },
    component: () => import('../pages/ShiftVarianceReportPage.vue'),
  },
  {
    path: 'inventory/valuation',
    name: 'reports.inventory.valuation',
    meta: {
      requiresAuth: true,
      module: 'inventory',
      permission: 'inventory.view',
      breadcrumb: 'Valuasi Persediaan & Stok Mati',
    },
    component: () => import('../pages/InventoryValuationReportPage.vue'),
  },
  {
    path: 'purchase/summary',
    name: 'reports.purchase.summary',
    meta: {
      requiresAuth: true,
      module: 'purchase',
      permission: 'purchase.order.view',
      breadcrumb: 'Rekap Pembelian',
    },
    component: () => import('../pages/PurchaseSummaryReportPage.vue'),
  },
  {
    path: 'sales/fnb-analytics',
    name: 'reports.sales.fnb_analytics',
    meta: {
      requiresAuth: true,
      module: 'sales',
      permission: 'sales.view',
      breadcrumb: 'Menu Engineering & Analitik F&B',
    },
    component: () => import('../pages/FnbAnalyticsReportPage.vue'),
  },
]
