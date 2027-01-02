import { LayoutDashboard, SlidersHorizontal } from '@lucide/vue'
import type { MenuNode, MenuSection } from '../types/menu.types'
import { productMenu } from '@/modules/product/config/product.menu'
import { purchaseMenu } from '@/modules/purchase/config/purchase.menu'
import { operationalMenu } from '@/modules/operational/config/operational.menu'
import { partnerMenu } from '@/modules/partner/config/partner.menu'
import { inventoryMenu } from '@/modules/inventory/menus/inventory.menu'
import { financeMenu } from '@/modules/finance/menus/finance.menu'
import { reportMenu } from '@/modules/report/menus/report.menu'
import { teamMenu } from '@/modules/team/config/team.menu'
import {
  salesDeviceMenuItem,
  salesDisplayMenu,
  salesMenu,
  salesPosMenuItem,
  salesTableMenuItem,
} from '@/modules/sales/menus/sales.menu'

const outletMenu: MenuNode = {
  ...operationalMenu,
  children: [
    ...(operationalMenu.children ?? []),
    salesDeviceMenuItem,
    salesTableMenuItem,
  ],
}

/**
 * Composition root struktur navigasi sidebar dalam 4 zona semantik:
 * 1. Utama               → Dashboard, Kasir POS, & dropdown Display (KDS, Layar Antrian)
 * 2. Transaksi           → Penjualan, Pembelian, Inventori
 * 3. Katalog & Mitra     → Produk & Mitra (Pelanggan, Supplier)
 * 4. Outlet & Pengaturan → Outlet & Gudang (termasuk Denah & Meja) serta Pengaturan POS
 */
export const appMenuSections: MenuSection[] = [
  {
    key: 'primary',
    label: 'Utama',
    items: [
      {
        key: 'dashboard',
        label: 'Dashboard',
        icon: LayoutDashboard,
        routeName: 'dashboard',
      },
      salesPosMenuItem,
      salesDisplayMenu,
    ],
  },
  {
    key: 'transactions',
    label: 'Transaksi',
    items: [
      salesMenu,
      purchaseMenu,
      inventoryMenu,
      financeMenu,
      reportMenu,
    ],
  },
  {
    key: 'catalog',
    label: 'Katalog & Mitra',
    items: [
      productMenu,
      partnerMenu,
    ],
  },
  {
    key: 'outlet',
    label: 'Outlet & Pengaturan',
    items: [
      outletMenu,
      teamMenu,
      {
        key: 'settings',
        label: 'Pengaturan',
        icon: SlidersHorizontal,
        routeName: 'settings.index',
      },
    ],
  },
]

export const appMenu: MenuNode[] = appMenuSections.flatMap((section) => section.items)
