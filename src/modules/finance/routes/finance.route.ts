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
]
