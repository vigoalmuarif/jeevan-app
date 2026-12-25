import { h } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import { CancelCircleIcon, Delete03Icon, ViewIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { plainColumn, sortableColumn } from '@/lib/data-table-column'
import type {
  StockOpnameCountMode,
  StockOpnameListItem,
  StockOpnameStatus,
  StockOpnameType,
} from '../types/stock-opname.types'
import { WAREHOUSE_ROLE_META } from './warehouse-stock-columns'

const dateFormat = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

const currencyFormat = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})

export const OPNAME_STATUS_META: Record<StockOpnameStatus, { label: string; className: string }> = {
  draft: {
    label: 'Draft',
    className: 'bg-slate-500/10 text-slate-700 border-slate-300/60 dark:text-slate-300',
  },
  in_progress: {
    label: 'Sedang Dihitung',
    className: 'bg-sky-500/10 text-sky-700 border-sky-300/60 dark:text-sky-300',
  },
  in_review: {
    label: 'Menunggu Review',
    className: 'bg-amber-500/10 text-amber-700 border-amber-300/60 dark:text-amber-300',
  },
  posted: {
    label: 'Diposting (Final)',
    className: 'bg-emerald-500/10 text-emerald-700 border-emerald-300/60 dark:text-emerald-300',
  },
  cancelled: {
    label: 'Dibatalkan',
    className: 'bg-rose-500/10 text-rose-700 border-rose-300/60 dark:text-rose-300',
  },
}

export const OPNAME_TYPE_META: Record<StockOpnameType, { label: string }> = {
  full: { label: 'Full Opname' },
  cycle: { label: 'Cycle Count' },
  partial: { label: 'Spot Check' },
  expiry: { label: 'Batch & Expired' },
}

export const OPNAME_COUNT_MODE_META: Record<StockOpnameCountMode, { label: string; className: string }> = {
  blind: {
    label: 'Blind Count',
    className: 'bg-violet-500/10 text-violet-700 border-violet-300/60 dark:text-violet-300',
  },
  guided: {
    label: 'Guided',
    className: 'bg-muted text-muted-foreground border-border',
  },
}

export interface StockOpnameColumnOptions {
  canViewCost: boolean
  canDeleteDraft: boolean
  canCancel: boolean
  onOpenWorkspace: (item: StockOpnameListItem) => void
  onDeleteDraft: (item: StockOpnameListItem) => void
  onCancel: (item: StockOpnameListItem) => void
}

export function createStockOpnameColumns(
  options: StockOpnameColumnOptions,
): ColumnDef<StockOpnameListItem, unknown>[] {
  const columns: ColumnDef<StockOpnameListItem, unknown>[] = [
    sortableColumn<StockOpnameListItem>('document_number', 'No. Dokumen', {
      cell: ({ row }) => {
        const item = row.original
        return h('div', { class: 'flex flex-col gap-0.5 min-w-[165px]' }, [
          h(
            'button',
            {
              type: 'button',
              class: 'text-left font-medium text-foreground hover:text-primary hover:underline cursor-pointer tabular-nums',
              onClick: () => options.onOpenWorkspace(item),
            },
            item.document_number,
          ),
          item.session_group_code
            ? h('span', { class: 'text-[11px] text-muted-foreground tabular-nums' }, `Paket: ${item.session_group_code}`)
            : null,
        ])
      },
    }),

    sortableColumn<StockOpnameListItem>('warehouse_name', 'Lokasi Stok', {
      cell: ({ row }) => {
        const item = row.original
        const roleMeta = WAREHOUSE_ROLE_META[item.warehouse_role] ?? WAREHOUSE_ROLE_META.backroom
        const branchText = item.branch_name || 'Gudang Pusat / Independen'

        return h('div', { class: 'flex flex-col gap-0.5 min-w-[180px]' }, [
          h('div', { class: 'flex items-center gap-1.5 flex-wrap' }, [
            h('span', { class: 'font-medium text-foreground' }, item.warehouse_name),
            h(
              Badge,
              { variant: 'outline', class: `text-[10px] px-1.5 py-0 whitespace-nowrap ${roleMeta.className}` },
              () => roleMeta.shortLabel,
            ),
          ]),
          h('span', { class: 'text-xs text-muted-foreground' }, branchText),
        ])
      },
    }),

    sortableColumn<StockOpnameListItem>('opname_date', 'Tanggal', {
      cell: ({ row }) => h(
        'span',
        { class: 'text-sm whitespace-nowrap tabular-nums' },
        row.original.opname_date ? dateFormat.format(new Date(row.original.opname_date)) : '—',
      ),
    }),

    plainColumn<StockOpnameListItem>('opname_type', 'Tipe & Mode', row => row.opname_type, {
      cell: ({ row }) => {
        const item = row.original
        const typeLabel = OPNAME_TYPE_META[item.opname_type]?.label ?? item.opname_type
        const modeMeta = OPNAME_COUNT_MODE_META[item.count_mode] ?? OPNAME_COUNT_MODE_META.guided
        return h('div', { class: 'flex flex-col gap-1 items-start' }, [
          h('span', { class: 'text-xs font-medium text-foreground' }, typeLabel),
          h(Badge, { variant: 'outline', class: `text-[10px] px-1.5 py-0 ${modeMeta.className}` }, () => modeMeta.label),
        ])
      },
    }),

    plainColumn<StockOpnameListItem>('progress', 'Progres Hitung', row => row.counted_items_count, {
      cell: ({ row }) => {
        const item = row.original
        const total = item.total_items_count
        const counted = item.counted_items_count
        const pct = total > 0 ? Math.round((counted / total) * 100) : 0
        return h('div', { class: 'flex flex-col gap-1 min-w-[115px] tabular-nums' }, [
          h('div', { class: 'flex items-center justify-between text-xs' }, [
            h('span', { class: 'font-medium text-foreground' }, `${counted} / ${total}`),
            h('span', { class: 'text-muted-foreground' }, `${pct}%`),
          ]),
          h('div', { class: 'h-1.5 w-full rounded-full bg-muted overflow-hidden' }, [
            h('div', {
              class: 'h-full rounded-full bg-primary transition-all',
              style: { width: `${pct}%` },
            }),
          ]),
          item.recount_items_count > 0
            ? h('span', { class: 'text-[10px] text-amber-600 dark:text-amber-400 font-medium' }, `${item.recount_items_count} perlu recount`)
            : null,
        ])
      },
    }),

    sortableColumn<StockOpnameListItem>('status', 'Status', {
      cell: ({ row }) => {
        const meta = OPNAME_STATUS_META[row.original.status] ?? OPNAME_STATUS_META.draft
        return h(Badge, { variant: 'outline', class: `text-[11px] whitespace-nowrap ${meta.className}` }, () => meta.label)
      },
    }),
  ]

  if (options.canViewCost) {
    columns.push(
      plainColumn<StockOpnameListItem>('net_variance_value', 'Dampak Nilai', row => row.net_variance_value, {
        cell: ({ row }) => {
          const val = row.original.net_variance_value
          if (val === null || val === undefined) {
            return h('span', { class: 'text-xs text-muted-foreground' }, 'Tersensor')
          }
          const color = val < 0
            ? 'text-rose-600 dark:text-rose-400'
            : val > 0
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-muted-foreground'
          return h('span', { class: `block text-right text-xs font-medium tabular-nums whitespace-nowrap ${color}` }, currencyFormat.format(val))
        },
      }),
    )
  }

  columns.push(
    plainColumn<StockOpnameListItem>('actions', 'Aksi', row => row.id, {
      enableHiding: false,
      cell: ({ row }) => {
        const item = row.original
        const canCancelRow = options.canCancel && ['draft', 'in_progress', 'in_review'].includes(item.status)
        const canDeleteRow = options.canDeleteDraft && item.status === 'draft'

        return h('div', { class: 'flex items-center justify-end gap-1' }, [
          h(
            Button,
            {
              variant: 'outline',
              size: 'sm',
              class: 'h-8 gap-1.5',
              onClick: () => options.onOpenWorkspace(item),
            },
            () => [
              h(HugeiconsIcon, { icon: ViewIcon, class: 'size-3.5' }),
              h('span', {}, item.status === 'in_progress' ? 'Hitung' : 'Buka'),
            ],
          ),
          canDeleteRow
            ? h(
                Button,
                {
                  variant: 'ghost',
                  size: 'icon',
                  class: 'size-8 text-destructive hover:text-destructive',
                  title: 'Hapus Draft',
                  onClick: () => options.onDeleteDraft(item),
                },
                () => h(HugeiconsIcon, { icon: Delete03Icon, class: 'size-4' }),
              )
            : null,
          canCancelRow
            ? h(
                Button,
                {
                  variant: 'ghost',
                  size: 'icon',
                  class: 'size-8 text-amber-600 hover:text-amber-700',
                  title: 'Batalkan Sesi Opname',
                  onClick: () => options.onCancel(item),
                },
                () => h(HugeiconsIcon, { icon: CancelCircleIcon, class: 'size-4' }),
              )
            : null,
        ])
      },
    }),
  )

  return columns
}
