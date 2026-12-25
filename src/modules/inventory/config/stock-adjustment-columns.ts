import { h } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import { Badge } from '@/components/ui/badge'
import { actionColumn, plainColumn, sortableColumn } from '@/lib/data-table-column'
import { useCan } from '@/core/composables/useCan'
import DataTableStockAdjustmentAction from '../pages/stok-adjusment/DataTableStockAdjustmentAction.vue'
import type { StockAdjustmentListItem } from '../types/stock-adjustment.types'
import { WAREHOUSE_ROLE_META } from './warehouse-stock-columns'

export interface StockAdjustmentActions {
  canViewCost: boolean
  onShow: (row: StockAdjustmentListItem) => void
  onEdit: (row: StockAdjustmentListItem) => void
  onDelete: (row: StockAdjustmentListItem) => void
  onPost: (row: StockAdjustmentListItem) => void
  onVoid: (row: StockAdjustmentListItem) => void
}

const dateFormat = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
})
const qtyFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })
const currencyFormat = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})

export const ADJUSTMENT_REASON_META: Record<string, { label: string; className: string }> = {
  stock_opname: {
    label: 'Stock Opname',
    className: 'bg-sky-500/10 text-sky-700 border-sky-500/20 dark:text-sky-300',
  },
  correction: {
    label: 'Koreksi Stok',
    className: 'bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-300',
  },
  damaged: {
    label: 'Rusak',
    className: 'bg-rose-500/10 text-rose-700 border-rose-500/20 dark:text-rose-300',
  },
  expired: {
    label: 'Kedaluwarsa',
    className: 'bg-rose-500/10 text-rose-700 border-rose-500/20 dark:text-rose-300',
  },
  lost: {
    label: 'Hilang',
    className: 'bg-rose-500/10 text-rose-700 border-rose-500/20 dark:text-rose-300',
  },
  found: {
    label: 'Ditemukan',
    className: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-300',
  },
  opening_stock: {
    label: 'Saldo Awal',
    className: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-300',
  },
  other: {
    label: 'Lainnya',
    className: 'bg-muted text-muted-foreground border-border/80',
  },
}

const STATUS_META: Record<string, { label: string; className: string }> = {
  draft: {
    label: 'Draft',
    className: 'bg-amber-500/10 text-amber-700 border-amber-500/25 dark:text-amber-300',
  },
  posted: {
    label: 'Diposting',
    className: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/25 dark:text-emerald-300',
  },
  voided: {
    label: 'Dibatalkan',
    className: 'bg-rose-500/10 text-rose-700 border-rose-500/25 dark:text-rose-300',
  },
}

function formatDate(iso: string): string {
  const parts = iso.slice(0, 10).split('-').map(Number)
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    return dateFormat.format(new Date(parts[0]!, parts[1]! - 1, parts[2]!))
  }
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : dateFormat.format(d)
}

export function createStockAdjustmentColumns(
  actions: StockAdjustmentActions,
): ColumnDef<StockAdjustmentListItem, any>[] {
  const { can } = useCan()

  const columns: ColumnDef<StockAdjustmentListItem, any>[] = [
    sortableColumn<StockAdjustmentListItem>('document_number', 'No. Dokumen', {
      cell: ({ row }) => {
        const item = row.original
        return h('div', { class: 'flex flex-col gap-0.5 min-w-[165px]' }, [
          h(
            'button',
            {
              type: 'button',
              class: 'text-left text-sm font-medium text-foreground hover:text-primary transition-colors cursor-pointer tabular-nums',
              onClick: () => actions.onShow(item),
            },
            item.document_number,
          ),
          h('span', { class: 'text-xs text-muted-foreground' }, item.adjustment_mode === 'opname' ? 'Mode Hitung Fisik' : 'Mode Selisih (+/−)'),
        ])
      },
    }),
    sortableColumn<StockAdjustmentListItem>('adjustment_date', 'Tanggal', {
      cell: ({ row }) =>
        h('span', { class: 'text-sm text-foreground whitespace-nowrap tabular-nums' }, formatDate(row.original.adjustment_date)),
    }),
    sortableColumn<StockAdjustmentListItem>('warehouse_name', 'Lokasi', {
      cell: ({ row }) => {
        const item = row.original
        const roleMeta = WAREHOUSE_ROLE_META[item.warehouse_role] ?? WAREHOUSE_ROLE_META.backroom
        const branchText = item.branches?.length
          ? item.branches.map(b => b.name).join(', ')
          : 'Gudang Pusat (DC)'

        return h('div', { class: 'flex flex-col gap-0.5 min-w-[180px]' }, [
          h('div', { class: 'flex items-center gap-1.5 flex-wrap' }, [
            h('span', { class: 'text-sm font-medium text-foreground' }, item.warehouse_name),
            h(
              Badge,
              { variant: 'outline', class: `rounded-full text-[10px] font-medium px-1.5 py-0 ${roleMeta.className}` },
              () => roleMeta.shortLabel,
            ),
          ]),
          h('span', { class: 'text-xs text-muted-foreground truncate max-w-[200px]', title: branchText }, branchText),
        ])
      },
    }),
    sortableColumn<StockAdjustmentListItem>('reason', 'Alasan', {
      cell: ({ row }) => {
        const meta = ADJUSTMENT_REASON_META[row.original.reason] ?? ADJUSTMENT_REASON_META.other!
        return h(
          Badge,
          { variant: 'outline', class: `rounded-full text-[11px] font-medium px-2.5 py-0.5 whitespace-nowrap ${meta.className}` },
          () => meta.label,
        )
      },
    }),
    plainColumn<StockAdjustmentListItem>('items_count', 'Ringkasan Item', row => row.items_count, {
      cell: ({ row }) => {
        const item = row.original
        return h('div', { class: 'flex flex-col items-end tabular-nums whitespace-nowrap' }, [
          h('span', { class: 'text-sm font-medium text-foreground' }, `${item.items_count} item`),
          h('div', { class: 'flex items-center gap-1.5 text-xs' }, [
            item.total_in_qty > 0
              ? h('span', { class: 'text-emerald-600 dark:text-emerald-400 font-medium' }, `+${qtyFormat.format(item.total_in_qty)}`)
              : null,
            item.total_out_qty > 0
              ? h('span', { class: 'text-rose-600 dark:text-rose-400 font-medium' }, `−${qtyFormat.format(item.total_out_qty)}`)
              : null,
          ]),
        ])
      },
    }),
  ]

  if (actions.canViewCost) {
    columns.push(
      plainColumn<StockAdjustmentListItem>('total_value_impact', 'Dampak Nilai', row => row.total_value_impact, {
        cell: ({ row }) => {
          const val = row.original.total_value_impact
          if (val === null || val === undefined) {
            return h('span', { class: 'block text-right text-sm text-muted-foreground' }, '—')
          }
          return h(
            'span',
            {
              class: `block text-right text-sm font-medium tabular-nums whitespace-nowrap ${
                val > 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : val < 0
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-muted-foreground'
              }`,
            },
            `${val > 0 ? '+' : ''}${currencyFormat.format(val)}`,
          )
        },
      }),
    )
  }

  columns.push(
    sortableColumn<StockAdjustmentListItem>('status', 'Status', {
      cell: ({ row }) => {
        const meta = STATUS_META[row.original.status] ?? { label: row.original.status, className: '' }
        return h(
          Badge,
          { variant: 'outline', class: `rounded-full text-[11px] font-medium px-2.5 py-0.5 whitespace-nowrap ${meta.className}` },
          () => meta.label,
        )
      },
    }),
    plainColumn<StockAdjustmentListItem>('created_by_name', 'Petugas', row => row.created_by_name, {
      cell: ({ row }) =>
        h('span', { class: 'text-sm text-muted-foreground whitespace-nowrap' }, row.original.created_by_name || 'Sistem'),
    }),
  )

  if (can('inventory.adjustment.view') || can('inventory.adjustment.create') || can('inventory.adjustment.approve')) {
    columns.push(
      actionColumn<StockAdjustmentListItem>(DataTableStockAdjustmentAction, {
        onShow: actions.onShow,
        onEdit: actions.onEdit,
        onDelete: actions.onDelete,
        onPost: actions.onPost,
        onVoid: actions.onVoid,
      }),
    )
  }

  return columns
}
