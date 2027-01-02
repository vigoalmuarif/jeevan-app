import type { RouteRecordRaw } from 'vue-router'

export const financeRoutes: RouteRecordRaw[] = [
  {
    path: '/finance/cash-bank',
    name: 'finance.cash_bank',
    meta: { requiresAuth: true, breadcrumb: 'Kas & Bank' },
    children: [
      {
        path: '',
        name: 'finance.cash_bank.index',
        meta: { requiresAuth: true },
        component: () => import('@/modules/finance/pages/CashBankPage.vue'),
      },
    ],
  },
  {
    path: '/finance/cash-categories',
    name: 'finance.cash_categories',
    meta: { requiresAuth: true, breadcrumb: 'Kategori Kas & Biaya' },
    children: [
      {
        path: '',
        name: 'finance.cash_categories.index',
        meta: { requiresAuth: true },
        component: () => import('@/modules/finance/pages/CashCategoryPage.vue'),
      },
    ],
  },
  {
    path: '/finance/profit-loss',
    name: 'finance.profit_loss',
    meta: { requiresAuth: true, breadcrumb: 'Laporan Laba Rugi' },
    children: [
      {
        path: '',
        name: 'finance.profit_loss.index',
        meta: { requiresAuth: true },
        component: () => import('@/modules/finance/pages/ProfitLossPage.vue'),
      },
    ],
  },
  {
    path: '/finance/accounting-export',
    name: 'finance.accounting_export',
    meta: { requiresAuth: true, breadcrumb: 'Export Akuntansi' },
    children: [
      {
        path: '',
        name: 'finance.accounting_export.index',
        meta: { requiresAuth: true },
        component: () => import('@/modules/finance/pages/AccountingExportPage.vue'),
      },
    ],
  },
]
