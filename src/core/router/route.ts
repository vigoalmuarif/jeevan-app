import { authRoutes } from "@/modules/auth/routes";
import { dashboardRoutes } from "@/modules/dashboard/routes/dashbaord.route";
import { merchantRoutes } from "@/modules/merchant/routes/merchant.route";
import { operationalGroupRoutes } from "@/modules/operational/routes";
import { partnerGroupRoutes } from "@/modules/partner/routes";
import { productGroupRoutes } from "@/modules/product/routes/index.route";
import { setupWizardRoutes } from "@/modules/setup-wizard/routes/setup-wizard.route";
import { inventoryRoutes } from "@/modules/inventory/routes/inventory.route";
import { purchaseRoutes } from "@/modules/purchase/routes/purchase.route";
import { financeRoutes } from "@/modules/finance/routes/finance.route";
import { reportRoutes } from "@/modules/report/routes/report.routes";
import { teamGroupRoutes } from "@/modules/team/routes/team.route";
import {
  publicCustomerDisplayRoute,
  publicQrMenuRoute,
  salesKdsRoute,
  salesPosRoute,
  salesQueueDisplayRoute,
  salesRoutes,
} from "@/modules/sales/routes/sales.route";
import { createWebHistory, createRouter } from "vue-router";

const routes = [
  ...authRoutes,
  ...setupWizardRoutes,
  ...dashboardRoutes,
  ...merchantRoutes,
  ...productGroupRoutes,
  ...operationalGroupRoutes,
  ...partnerGroupRoutes,
  ...teamGroupRoutes,
  {
    path: "/inventory",
    meta: { requiresAuth: true, module: 'inventory' },
    component: () => import('@/core/layouts/DashboardLayout.vue'),
    children: inventoryRoutes,
  },
  {
    path: "/purchase",
    meta: { requiresAuth: true, module: 'purchase' },
    component: () => import('@/core/layouts/DashboardLayout.vue'),
    children: purchaseRoutes,
  },
  publicQrMenuRoute,
  publicCustomerDisplayRoute,
  salesPosRoute,
  salesKdsRoute,
  salesQueueDisplayRoute,
  {
    path: "/sales",
    meta: { requiresAuth: true, module: 'sales' },
    component: () => import('@/core/layouts/DashboardLayout.vue'),
    children: salesRoutes,
  },
  {
    path: "/finance",
    meta: { requiresAuth: true },
    component: () => import('@/core/layouts/DashboardLayout.vue'),
    children: financeRoutes,
  },
  {
    path: "/reports",
    meta: { requiresAuth: true, breadcrumb: "Laporan" },
    component: () => import('@/core/layouts/DashboardLayout.vue'),
    children: reportRoutes,
  },
  {
    path: "/settings",
    meta: { requiresAuth: true, breadcrumb: "Pengaturan" },
    component: () => import('@/core/layouts/DashboardLayout.vue'),
    children: [
      {
        path: "",
        name: "settings.index",
        meta: { requiresAuth: true, breadcrumb: "Pengaturan" },
        component: () => import("@/modules/settings/pages/SettingsPage.vue"),
      },
    ],
  },
  {
    path: "/forbidden",
    name: "forbidden",
    component: () => import("@/components/ForbiddenPage.vue"),
  },
  {
    path: "/:pathMatch(.*)*",
    name: "not-found",
    component: () => import("@/components/NotFoundPage.vue"),
  },
];

export const router = createRouter({
  history: createWebHistory(),
  routes,
});
