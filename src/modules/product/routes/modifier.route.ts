import type { RouteRecordRaw } from 'vue-router'

export const productModifierRoutes: RouteRecordRaw[] = [
  {
    path: 'modifiers',
    name: 'products.modifiers',
    meta: { requiresAuth: true, breadcrumb: 'Modifier & Topping' },
    children: [
      {
        path: '',
        name: 'products.modifiers.index',
        meta: { requiresAuth: true, permission: 'product.view' },
        component: () => import('@/modules/product/pages/modifier/ModifierGroupPage.vue'),
      },
    ],
  },
]
