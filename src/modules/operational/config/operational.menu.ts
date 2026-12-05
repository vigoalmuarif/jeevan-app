import { Building2, MapPinned, Store, Warehouse } from '@lucide/vue'
import type { MenuNode } from '@/core/types/menu.types'

export const operationalMenu: MenuNode = {
  key: 'operational',
  label: 'Outlet & Gudang',
  module: 'operational',
  icon: Building2,
  children: [
    {
      key: 'operational.branches',
      label: 'Cabang',
      icon: Store,
      routeName: 'operational.branches.index',
      permission: 'core.branch.view',
    },
    {
      key: 'operational.warehouses',
      label: 'Gudang',
      icon: Warehouse,
      routeName: 'operational.warehouses.index',
      permission: 'core.warehouse.view',
    },
    {
      key: 'operational.regions',
      label: 'Regional',
      icon: MapPinned,
      routeName: 'operational.regions.index',
      permission: 'core.regional.view',
    },
  ],
}
