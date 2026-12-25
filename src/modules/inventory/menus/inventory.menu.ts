import {
  ArrowRightLeft,
  BookOpen,
  Boxes,
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
  GitPullRequest,
  History,
  Warehouse,
} from '@lucide/vue'
import type { MenuNode } from '@/core/types/menu.types'

export const inventoryMenu: MenuNode = {
  key: 'inventory',
  label: 'Inventori',
  icon: Boxes,
  module: 'inventory',
  children: [
    {
      key: 'inventory.warehouse-stocks',
      label: 'Stok Produk',
      icon: Warehouse,
      routeName: 'inventory.warehouse-stocks.index',
      permission: 'inventory.view',
    },
    {
      key: 'inventory.stock-batches',
      label: 'Batch & Kedaluwarsa',
      icon: CalendarClock,
      routeName: 'inventory.stock-batches.index',
      permission: 'inventory.view',
    },
    {
      key: 'inventory.stock-mutations',
      label: 'Mutasi Stok',
      icon: History,
      routeName: 'inventory.stock-mutations.index',
      permission: 'inventory.movement.view',
    },
    {
      key: 'inventory.stock-card',
      label: 'Kartu Stok',
      icon: BookOpen,
      routeName: 'inventory.stock-card.index',
      permission: 'inventory.movement.view',
    },
    {
      key: 'inventory.stock-opnames',
      label: 'Stock Opname',
      icon: ClipboardList,
      routeName: 'inventory.stock-opnames.index',
      permission: 'inventory.opname.view',
    },
    {
      key: 'inventory.stock-adjustments',
      label: 'Penyesuaian Stok',
      icon: ClipboardCheck,
      routeName: 'inventory.stok-adjusment.index',
      permission: 'inventory.adjustment.view',
    },
    {
      key: 'inventory.stock-requests',
      label: 'Permintaan Stok',
      icon: GitPullRequest,
      routeName: 'inventory.stock-requests.index',
      permission: 'inventory.request.view',
    },
    {
      key: 'inventory.stock-transfers',
      label: 'Transfer Stok',
      icon: ArrowRightLeft,
      routeName: 'inventory.stock-transfers.index',
      permission: 'inventory.transfer.view',
    },
  ],
}
