import type { RouteRecordRaw } from 'vue-router'

/** Route publik tamu QR Self-Order & Digital Menu (tanpa auth merchant). */
export const publicQrMenuRoute: RouteRecordRaw = {
  path: '/qr/:token',
  name: 'public.qr_menu',
  meta: {
    public: true,
    breadcrumb: 'Menu Digital',
  },
  component: () => import('@/modules/sales/pages/qr/PublicQrMenuPage.vue'),
}

/** Route publik Layar Customer (Customer Facing Display — Mode Dual Screen & Tablet Terpisah). */
export const publicCustomerDisplayRoute: RouteRecordRaw = {
  path: '/customer-display',
  name: 'public.customer_display',
  meta: {
    public: true,
    breadcrumb: 'Layar Customer',
  },
  component: () => import('@/modules/sales/pages/display/CustomerDisplayPage.vue'),
}

/** Route layar penuh Kasir POS (tanpa sidebar DashboardLayout). */
export const salesPosRoute: RouteRecordRaw = {
  path: '/sales/pos',
  name: 'sales.pos',
  meta: {
    requiresAuth: true,
    module: 'sales',
    permission: 'sales.pos.access',
    breadcrumb: 'Kasir POS',
  },
  component: () => import('@/modules/sales/pages/pos/PosPage.vue'),
}

/** Route layar penuh Kitchen Display System / KDS (tanpa sidebar DashboardLayout). */
export const salesKdsRoute: RouteRecordRaw = {
  path: '/sales/kds',
  name: 'sales.kds',
  meta: {
    requiresAuth: true,
    module: 'kitchen_display',
    permission: 'sales.pos.access',
    breadcrumb: 'Kitchen Display (KDS)',
  },
  component: () => import('@/modules/sales/pages/kds/KitchenDisplayPage.vue'),
}

/** Route layar penuh Customer Queue Display / Layar Antrian Pelanggan (tanpa sidebar). */
export const salesQueueDisplayRoute: RouteRecordRaw = {
  path: '/sales/queue-display',
  name: 'sales.queue_display',
  meta: {
    requiresAuth: true,
    module: 'kitchen_display',
    permission: 'sales.pos.access',
    breadcrumb: 'Layar Antrian Pelanggan',
  },
  component: () => import('@/modules/sales/pages/kds/CustomerQueueDisplayPage.vue'),
}

/** Route backoffice Penjualan (di dalam DashboardLayout dengan sidebar). */
export const salesRoutes: RouteRecordRaw[] = [
  {
    path: '/sales/transactions',
    name: 'sales.transactions',
    meta: { requiresAuth: true, breadcrumb: 'Riwayat Penjualan' },
    children: [
      {
        path: '',
        name: 'sales.transactions.index',
        meta: { requiresAuth: true, permission: 'sales.view' },
        component: () => import('@/modules/sales/pages/history/SalesHistoryPage.vue'),
      },
    ],
  },
  {
    path: '/sales/returns',
    name: 'sales.returns',
    meta: { requiresAuth: true, breadcrumb: 'Retur Penjualan' },
    children: [
      {
        path: '',
        name: 'sales.returns.index',
        meta: { requiresAuth: true, permission: 'sales.view' },
        component: () => import('@/modules/sales/pages/return/SalesReturnPage.vue'),
      },
    ],
  },
  {
    path: '/sales/shifts',
    name: 'sales.shifts',
    meta: { requiresAuth: true, breadcrumb: 'Shift Kasir' },
    children: [
      {
        path: '',
        name: 'sales.shifts.index',
        meta: { requiresAuth: true, permission: 'sales.shift.manage' },
        component: () => import('@/modules/sales/pages/shift/CashierShiftPage.vue'),
      },
    ],
  },
  {
    path: '/sales/discounts',
    name: 'sales.discounts',
    meta: { requiresAuth: true, module: 'sales', breadcrumb: 'Master Diskon' },
    children: [
      {
        path: '',
        name: 'sales.discounts.index',
        meta: { requiresAuth: true, module: 'sales', permission: 'sales.discount.manage' },
        component: () => import('@/modules/sales/pages/discount/SalesDiscountPage.vue'),
      },
    ],
  },
  {
    path: '/sales/promotions',
    name: 'sales.promotions',
    meta: { requiresAuth: true, module: 'sales', breadcrumb: 'Promo Otomatis' },
    children: [
      {
        path: '',
        name: 'sales.promotions.index',
        meta: { requiresAuth: true, module: 'sales', permission: 'sales.promotion.view' },
        component: () => import('@/modules/sales/pages/promotion/PromotionPage.vue'),
      },
    ],
  },
  {
    path: '/sales/vouchers',
    name: 'sales.vouchers',
    meta: { requiresAuth: true, module: 'sales', breadcrumb: 'Voucher' },
    children: [
      {
        path: '',
        name: 'sales.vouchers.index',
        meta: { requiresAuth: true, module: 'sales', permission: 'sales.voucher.view' },
        component: () => import('@/modules/sales/pages/voucher/VoucherPage.vue'),
      },
    ],
  },
  {
    path: '/sales/reports/kitchen-voids',
    name: 'sales.reports.kitchen_voids',
    meta: { requiresAuth: true, module: 'sales', breadcrumb: 'Audit Void Dapur' },
    children: [
      {
        path: '',
        name: 'sales.reports.kitchen_voids.index',
        meta: { requiresAuth: true, module: 'sales', permission: 'sales.view' },
        component: () => import('@/modules/sales/pages/report/KitchenVoidReportPage.vue'),
      },
    ],
  },
  {
    path: '/sales/settings',
    name: 'sales.settings',
    redirect: { name: 'settings.index', query: { tab: 'pos' } },
  },
  {
    path: '/sales/devices',
    name: 'sales.devices',
    meta: { requiresAuth: true, module: 'sales', breadcrumb: 'Perangkat Kasir' },
    children: [
      {
        path: '',
        name: 'sales.devices.index',
        meta: { requiresAuth: true, module: 'sales', permission: 'sales.device.view' },
        component: () => import('@/modules/sales/pages/device/PosDevicePage.vue'),
      },
    ],
  },
  {
    path: '/sales/reservations',
    name: 'sales.reservations',
    meta: { requiresAuth: true, module: 'table_management', breadcrumb: 'Reservasi & Antrian' },
    children: [
      {
        path: '',
        name: 'sales.reservations.index',
        meta: { requiresAuth: true, module: 'table_management', permission: 'sales.pos.access' },
        component: () => import('@/modules/sales/pages/reservation/ReservationPage.vue'),
      },
    ],
  },
  {
    path: '/sales/qr-orders',
    name: 'sales.qr_orders',
    meta: { requiresAuth: true, module: 'table_management', breadcrumb: 'Pesanan QR' },
    children: [
      {
        path: '',
        name: 'sales.qr_orders.index',
        meta: { requiresAuth: true, module: 'table_management', permission: 'sales.pos.access' },
        component: () => import('@/modules/sales/pages/qr/QrOrderQueuePage.vue'),
      },
    ],
  },
  {
    path: '/sales/tables',
    name: 'sales.tables',
    meta: { requiresAuth: true, module: 'table_management', breadcrumb: 'Denah & Meja' },
    children: [
      {
        path: '',
        name: 'sales.tables.index',
        meta: { requiresAuth: true, module: 'table_management', permission: 'sales.shift.manage' },
        component: () => import('@/modules/sales/pages/table/TableManagementPage.vue'),
      },
    ],
  },
]
