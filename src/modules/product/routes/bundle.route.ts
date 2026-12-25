import type { RouteRecordRaw } from 'vue-router'

export const productBundleRoutes: RouteRecordRaw[] = [
  {
    path: 'bundles',
    name: 'products.bundles',
    meta: { requiresAuth: true, breadcrumb: 'Paket & Combo' },
    children: [
      {
        path: '',
        name: 'products.bundles.index',
        meta: { requiresAuth: true, permission: 'product.view' },
        component: () => import('@/modules/product/pages/bundle/ProductBundlePage.vue'),
      },
    ],
  },
]
