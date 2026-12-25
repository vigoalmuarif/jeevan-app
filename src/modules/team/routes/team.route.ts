import type { RouteRecordRaw } from 'vue-router'

export const teamGroupRoutes: RouteRecordRaw[] = [
  {
    path: '/team',
    meta: { requiresAuth: true, breadcrumb: 'Tim & Akses' },
    component: () => import('@/core/layouts/DashboardLayout.vue'),
    children: [
      {
        path: 'users',
        name: 'team.users.index',
        meta: {
          requiresAuth: true,
          permission: 'core.user.view',
          breadcrumb: 'Staf',
        },
        component: () => import('@/modules/team/pages/StaffPage.vue'),
      },
      {
        path: 'roles',
        name: 'team.roles.index',
        meta: {
          requiresAuth: true,
          permission: 'core.role.view',
          breadcrumb: 'Role & Hak Akses',
        },
        component: () => import('@/modules/team/pages/RolePage.vue'),
      },
    ],
  },
]
