import type { RouteRecordRaw } from "vue-router";
import { productUnitRoutes } from "./unit.route";
import { productCategoryRoutes } from "./category.route";
import { productRoutes } from "./product.route";
import { productBrandRoutes } from "./brand.route";
import { productModifierRoutes } from "./modifier.route";
import { productPriceListRoutes } from "./price-list.route";
import { productRecipeRoutes } from "./recipe.route";
import { productBundleRoutes } from "./bundle.route";

export const productGroupRoutes: RouteRecordRaw[] = [
   {
    path: "/products",
    meta: { requiresAuth: true, module: 'product' },
    component: () => import('@/core/layouts/DashboardLayout.vue'),
    children: [
      ...productRoutes,
      ...productBundleRoutes,
      ...productUnitRoutes,
      ...productCategoryRoutes,
      ...productBrandRoutes,
      ...productModifierRoutes,
      ...productPriceListRoutes,
      ...productRecipeRoutes,
    ],
  },
]

