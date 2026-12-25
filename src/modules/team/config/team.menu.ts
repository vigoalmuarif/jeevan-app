import { ShieldCheck, UserCog, Users } from '@lucide/vue'
import type { MenuNode } from '@/core/types/menu.types'

export const teamMenu: MenuNode = {
  key: 'team',
  label: 'Tim & Akses',
  icon: Users,
  children: [
    {
      key: 'team.users',
      label: 'Staf',
      icon: UserCog,
      routeName: 'team.users.index',
      permission: 'core.user.view',
    },
    {
      key: 'team.roles',
      label: 'Role & Hak Akses',
      icon: ShieldCheck,
      routeName: 'team.roles.index',
      permission: 'core.role.view',
    },
  ],
}
