import type { MenuNode } from '@/core/types/menu.types'

export const salesMenu: MenuNode = {
  key: 'sales',
  label: 'Penjualan',
  icon: 'ShoppingCart',
  module: 'sales',
  children: [
    {
      key: 'sales.pos',
      label: 'Kasir POS',
      icon: 'Calculator',
      routeName: 'sales.pos',
      permission: 'sales.pos.access',
      openInNewTab: true,
    },
    {
      key: 'sales.transactions',
      label: 'Riwayat Penjualan',
      icon: 'Receipt',
      routeName: 'sales.transactions.index',
      permission: 'sales.view',
    },
    {
      key: 'sales.returns',
      label: 'Retur Penjualan',
      icon: 'RotateCcw',
      routeName: 'sales.returns.index',
      permission: 'sales.view',
    },
    {
      key: 'sales.shifts',
      label: 'Shift Kasir',
      icon: 'Clock',
      routeName: 'sales.shifts.index',
      permission: 'sales.shift.manage',
    },
    {
      key: 'sales.settings',
      label: 'Pengaturan POS',
      icon: 'SlidersHorizontal',
      routeName: 'sales.settings.index',
      permission: 'sales.shift.manage',
    },
    {
      key: 'sales.tables',
      label: 'Denah & Meja',
      icon: 'UtensilsCrossed',
      routeName: 'sales.tables.index',
      module: 'table_management',
      permission: 'sales.shift.manage',
    },
    {
      key: 'sales.kds',
      label: 'Kitchen Display (KDS)',
      icon: 'ChefHat',
      routeName: 'sales.kds',
      module: 'kitchen_display',
      permission: 'sales.pos.access',
      openInNewTab: true,
    },
  ],
}
