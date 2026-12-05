import type { RouteRecordRaw } from 'vue-router'

export const productRecipeRoutes: RouteRecordRaw[] = [
  {
    path: 'raw-materials',
    name: 'products.raw-materials',
    meta: { requiresAuth: true, breadcrumb: 'Bahan Baku' },
    children: [
      {
        path: '',
        name: 'products.raw-materials.index',
        meta: { requiresAuth: true, permission: 'product.view' },
        component: () => import('@/modules/product/pages/raw-material/RawMaterialPage.vue'),
      },
    ],
  },
  {
    path: 'recipes',
    name: 'products.recipes',
    meta: { requiresAuth: true, breadcrumb: 'Resep & BOM' },
    children: [
      {
        path: '',
        name: 'products.recipes.index',
        meta: { requiresAuth: true, permission: 'product.view' },
        component: () => import('@/modules/product/pages/recipe/RecipePage.vue'),
      },
    ],
  },
]
