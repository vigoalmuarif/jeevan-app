import type { RouteRecordRaw } from 'vue-router'

export const productPriceListRoutes: RouteRecordRaw[] = [
  {
    path: 'price-lists',
    name: 'products.price-lists',
    meta: { requiresAuth: true, breadcrumb: 'Daftar Harga' },
    children: [
      {
        path: '',
        name: 'products.price-lists.index',
        meta: { requiresAuth: true, permission: 'product.view' },
        component: () => import('@/modules/product/pages/price-list/PriceListPage.vue'),
      },
    ],
  },
]
