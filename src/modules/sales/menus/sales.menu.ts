import {
  Calculator,
  CalendarClock,
  ChefHat,
  Clock,
  Monitor,
  QrCode,
  Receipt,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Ticket,
  UtensilsCrossed,
} from '@lucide/vue'
import type { MenuNode } from '@/core/types/menu.types'

/**
 * Akses langsung 1-klik Kasir POS (tab baru) untuk grup Utama.
 */
export const salesPosMenuItem: MenuNode = {
  key: 'sales.pos',
  label: 'Kasir POS',
  icon: Calculator,
  routeName: 'sales.pos',
  module: 'sales',
  permission: 'sales.pos.access',
  openInNewTab: true,
}

/**
 * Dropdown layar display eksternal (KDS & Layar Antrian) untuk grup Utama.
 */
export const salesDisplayMenu: MenuNode = {
  key: 'sales.display',
  label: 'Display',
  icon: Monitor,
  module: 'kitchen_display',
  children: [
    {
      key: 'sales.kds',
      label: 'Kitchen Display (KDS)',
      icon: ChefHat,
      routeName: 'sales.kds',
      module: 'kitchen_display',
      permission: 'sales.pos.access',
      openInNewTab: true,
    },
    {
      key: 'sales.queue_display',
      label: 'Layar Antrian',
      icon: Monitor,
      routeName: 'sales.queue_display',
      module: 'kitchen_display',
      permission: 'sales.pos.access',
      openInNewTab: true,
    },
  ],
}

/**
 * Aktivitas back-office & pasca-penjualan untuk grup Transaksi.
 */
export const salesMenu: MenuNode = {
  key: 'sales',
  label: 'Penjualan',
  icon: Receipt,
  module: 'sales',
  children: [
    {
      key: 'sales.transactions',
      label: 'Riwayat Penjualan',
      icon: Receipt,
      routeName: 'sales.transactions.index',
      permission: 'sales.view',
    },
    {
      key: 'sales.returns',
      label: 'Retur Penjualan',
      icon: RotateCcw,
      routeName: 'sales.returns.index',
      permission: 'sales.view',
    },
    {
      key: 'sales.shifts',
      label: 'Shift Kasir',
      icon: Clock,
      routeName: 'sales.shifts.index',
      permission: 'sales.shift.manage',
    },
    {
      key: 'sales.discounts',
      label: 'Master Diskon',
      icon: Tag,
      routeName: 'sales.discounts.index',
      permission: 'sales.discount.manage',
    },
    {
      key: 'sales.promotions',
      label: 'Promo Otomatis',
      icon: Sparkles,
      routeName: 'sales.promotions.index',
      permission: 'sales.promotion.view',
    },
    {
      key: 'sales.vouchers',
      label: 'Voucher',
      icon: Ticket,
      routeName: 'sales.vouchers.index',
      permission: 'sales.voucher.view',
    },
    {
      key: 'sales.reservations',
      label: 'Reservasi & Antrian',
      icon: CalendarClock,
      routeName: 'sales.reservations.index',
      module: 'table_management',
      permission: 'sales.pos.access',
    },
    {
      key: 'sales.qr_orders',
      label: 'Pesanan QR',
      icon: QrCode,
      routeName: 'sales.qr_orders.index',
      module: 'table_management',
      permission: 'sales.pos.access',
    },
    {
      key: 'sales.reports.kitchen_voids',
      label: 'Audit Void Dapur',
      icon: ShieldAlert,
      routeName: 'sales.reports.kitchen_voids.index',
      module: 'kitchen_display',
      permission: 'sales.view',
    },
  ],
}

/**
 * Manajemen perangkat kasir POS terdaftar (digabung ke grup Outlet & Gudang).
 */
export const salesDeviceMenuItem: MenuNode = {
  key: 'sales.devices',
  label: 'Perangkat Kasir',
  icon: Monitor,
  routeName: 'sales.devices.index',
  module: 'sales',
  permission: 'sales.device.view',
}

/**
 * Manajemen denah & meja outlet (digabung ke grup Outlet & Gudang).
 */
export const salesTableMenuItem: MenuNode = {
  key: 'sales.tables',
  label: 'Denah & Meja',
  icon: UtensilsCrossed,
  routeName: 'sales.tables.index',
  module: 'table_management',
  permission: 'sales.shift.manage',
}

/**
 * Pengaturan POS cabang (untuk grup Outlet & Pengaturan).
 */
export const salesSettingsMenuItem: MenuNode = {
  key: 'sales.settings',
  label: 'Pengaturan POS',
  icon: SlidersHorizontal,
  routeName: 'sales.settings.index',
  module: 'sales',
  permission: 'sales.shift.manage',
}
