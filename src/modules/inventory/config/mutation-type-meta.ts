export interface MutationTypeMeta {
  value: string
  label: string
  group: string
  badgeClass: string
}

const IN_BADGE = 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30'
const OUT_BADGE = 'bg-rose-500/10 text-rose-700 border-rose-500/20 dark:text-rose-300 dark:border-rose-500/30'
const TRANSFER_BADGE = 'bg-sky-500/10 text-sky-700 border-sky-500/20 dark:text-sky-300 dark:border-sky-500/30'
const ADJUST_BADGE = 'bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-300 dark:border-amber-500/30'
const VOID_BADGE = 'bg-muted text-muted-foreground border-border/80'
const RECIPE_BADGE = 'bg-violet-500/10 text-violet-700 border-violet-500/20 dark:text-violet-300 dark:border-violet-500/30'

export const MUTATION_TYPE_META: Record<string, MutationTypeMeta> = {
  opening_stock: {
    value: 'opening_stock',
    label: 'Saldo Awal',
    group: 'Penyesuaian',
    badgeClass: IN_BADGE,
  },
  stock_adjustment: {
    value: 'stock_adjustment',
    label: 'Penyesuaian Stok',
    group: 'Penyesuaian',
    badgeClass: ADJUST_BADGE,
  },
  stock_adjustment_void: {
    value: 'stock_adjustment_void',
    label: 'Void Penyesuaian Stok',
    group: 'Penyesuaian',
    badgeClass: VOID_BADGE,
  },
  stock_opname: {
    value: 'stock_opname',
    label: 'Stock Opname',
    group: 'Stock Opname',
    badgeClass: ADJUST_BADGE,
  },
  purchase_receipt: {
    value: 'purchase_receipt',
    label: 'Penerimaan Barang',
    group: 'Pembelian',
    badgeClass: IN_BADGE,
  },
  purchase_receipt_void: {
    value: 'purchase_receipt_void',
    label: 'Void Penerimaan Barang',
    group: 'Pembelian',
    badgeClass: VOID_BADGE,
  },
  purchase_return: {
    value: 'purchase_return',
    label: 'Retur Pembelian',
    group: 'Pembelian',
    badgeClass: OUT_BADGE,
  },
  purchase_return_void: {
    value: 'purchase_return_void',
    label: 'Void Retur Pembelian',
    group: 'Pembelian',
    badgeClass: VOID_BADGE,
  },
  transfer_out: {
    value: 'transfer_out',
    label: 'Transfer Keluar',
    group: 'Transfer',
    badgeClass: TRANSFER_BADGE,
  },
  transfer_in: {
    value: 'transfer_in',
    label: 'Transfer Masuk',
    group: 'Transfer',
    badgeClass: TRANSFER_BADGE,
  },
  transfer_out_void: {
    value: 'transfer_out_void',
    label: 'Batal Transfer Keluar',
    group: 'Transfer',
    badgeClass: VOID_BADGE,
  },
  sales_out: {
    value: 'sales_out',
    label: 'Penjualan POS',
    group: 'Penjualan',
    badgeClass: OUT_BADGE,
  },
  sales_void: {
    value: 'sales_void',
    label: 'Void Penjualan POS',
    group: 'Penjualan',
    badgeClass: VOID_BADGE,
  },
  sales_return: {
    value: 'sales_return',
    label: 'Retur Penjualan',
    group: 'Penjualan',
    badgeClass: IN_BADGE,
  },
  sales_return_void: {
    value: 'sales_return_void',
    label: 'Void Retur Penjualan',
    group: 'Penjualan',
    badgeClass: VOID_BADGE,
  },
  recipe_out: {
    value: 'recipe_out',
    label: 'Pemakaian Bahan Resep',
    group: 'Produksi / F&B',
    badgeClass: RECIPE_BADGE,
  },
  recipe_void: {
    value: 'recipe_void',
    label: 'Pengembalian Bahan Resep',
    group: 'Produksi / F&B',
    badgeClass: VOID_BADGE,
  },
  expiry_writeoff: {
    value: 'expiry_writeoff',
    label: 'Pemusnahan Kedaluwarsa',
    group: 'Batch & Kedaluwarsa',
    badgeClass: OUT_BADGE,
  },
  pos_sale: {
    value: 'pos_sale',
    label: 'Penjualan POS',
    group: 'Penjualan',
    badgeClass: OUT_BADGE,
  },
  adjustment_in: {
    value: 'adjustment_in',
    label: 'Penyesuaian Masuk',
    group: 'Penyesuaian',
    badgeClass: IN_BADGE,
  },
  adjustment_out: {
    value: 'adjustment_out',
    label: 'Penyesuaian Keluar',
    group: 'Penyesuaian',
    badgeClass: OUT_BADGE,
  },
  adjustment_void: {
    value: 'adjustment_void',
    label: 'Void Penyesuaian Stok',
    group: 'Penyesuaian',
    badgeClass: VOID_BADGE,
  },
}

export function getMutationTypeMeta(type: string): MutationTypeMeta {
  const known = MUTATION_TYPE_META[type]
  if (known) return known

  const formatted = type
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, character => character.toUpperCase())

  return {
    value: type,
    label: formatted,
    group: 'Lainnya',
    badgeClass: VOID_BADGE,
  }
}

export function formatMutationType(type: string): string {
  return getMutationTypeMeta(type).label
}
