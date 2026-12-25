import { h } from 'vue'
import type { Column, ColumnDef } from '@tanstack/vue-table'
import { ArrowDown, ArrowDownLeft, ArrowUp, ArrowUpRight, BookOpen, ChevronsUpDown, Eye } from '@lucide/vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { StockMutationListItem } from '@/core/types/stock-mutation.types'
import { getMutationTypeMeta } from './mutation-type-meta'

const quantityFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })
const dateOnlyFormat = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
})
const timeOnlyFormat = new Intl.DateTimeFormat('id-ID', {
  hour: '2-digit',
  minute: '2-digit',
})

function formatDateParts(value: string): { date: string; time: string } {
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return { date: '—', time: '' }
  }
  return {
    date: dateOnlyFormat.format(parsed),
    time: timeOnlyFormat.format(parsed),
  }
}

function sortableHeader(
  column: Column<StockMutationListItem, unknown>,
  title: string,
  align: 'left' | 'right' | 'center' = 'left',
) {
  const sorted = column.getIsSorted()
  return h(
    'button',
    {
      type: 'button',
      class: [
        'inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors cursor-pointer select-none',
        align === 'right' ? 'ml-auto justify-end' : align === 'center' ? 'mx-auto justify-center' : 'justify-start',
      ].join(' '),
      onClick: () => column.toggleSorting(sorted === 'asc'),
    },
    [
      h('span', title),
      sorted === 'desc'
        ? h(ArrowDown, { class: 'size-3.5 text-foreground' })
        : sorted === 'asc'
          ? h(ArrowUp, { class: 'size-3.5 text-foreground' })
          : h(ChevronsUpDown, { class: 'size-3.5 opacity-45' }),
    ],
  )
}

function plainHeader(title: string, align: 'left' | 'right' | 'center' = 'left') {
  return h(
    'span',
    {
      class: [
        'block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground select-none',
        align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left',
      ].join(' '),
    },
    title,
  )
}

export interface StockMutationColumnOptions {
  canViewCost: boolean
  onOpenDetail: (row: StockMutationListItem) => void
  onOpenStockCard: (row: StockMutationListItem) => void
}

export function createStockMutationColumns(
  options: StockMutationColumnOptions,
): ColumnDef<StockMutationListItem, any>[] {
  return [
    {
      accessorKey: 'mutated_at',
      meta: { label: 'Waktu', align: 'left' },
      header: ({ column }) => sortableHeader(column, 'Waktu', 'left'),
      cell: ({ row }) => {
        const { date, time } = formatDateParts(row.original.mutated_at)
        return h('div', { class: 'flex flex-col leading-snug whitespace-nowrap tabular-nums' }, [
          h('span', { class: 'text-[13px] font-medium text-foreground' }, date),
          time ? h('span', { class: 'text-xs text-muted-foreground' }, time) : null,
        ])
      },
    },
    {
      accessorKey: 'product_name',
      meta: { label: 'Produk', align: 'left' },
      header: ({ column }) => sortableHeader(column, 'Produk', 'left'),
      cell: ({ row }) => {
        const item = row.original
        return h('div', { class: 'flex flex-col gap-0.5 min-w-[180px] max-w-[250px]' }, [
          h('div', { class: 'flex items-center gap-1.5' }, [
            h(
              'button',
              {
                type: 'button',
                class: 'text-left text-[13px] font-medium text-foreground hover:text-primary transition-colors cursor-pointer truncate',
                title: item.product_name,
                onClick: () => options.onOpenDetail(item),
              },
              item.product_name,
            ),
            item.is_product_deleted
              ? h(Badge, { variant: 'secondary', class: 'rounded-full text-[10px] font-medium px-1.5 py-0 shrink-0' }, () => 'Arsip')
              : null,
          ]),
          h('div', { class: 'flex items-center gap-1.5 text-xs text-muted-foreground truncate' }, [
            h('span', { class: 'truncate' }, item.variant_name || 'Default'),
            h('span', { class: 'text-border' }, '•'),
            h('span', { class: 'shrink-0 tabular-nums' }, item.sku),
          ]),
        ])
      },
    },
    {
      accessorKey: 'warehouse_name',
      meta: { label: 'Lokasi', align: 'left' },
      header: ({ column }) => sortableHeader(column, 'Lokasi', 'left'),
      cell: ({ row }) => {
        const item = row.original
        const branchText = item.branches.length > 0
          ? item.branches.map(b => b.name).join(', ')
          : 'Gudang Pusat (DC)'

        return h('div', { class: 'flex flex-col gap-0.5 min-w-[150px] max-w-[210px]' }, [
          h('span', { class: 'text-[13px] font-medium text-foreground truncate', title: item.warehouse_name }, item.warehouse_name),
          h('span', { class: 'text-xs text-muted-foreground truncate', title: branchText }, branchText),
        ])
      },
    },
    {
      accessorKey: 'mutation_type',
      meta: { label: 'Aktivitas', align: 'left' },
      header: ({ column }) => sortableHeader(column, 'Aktivitas', 'left'),
      cell: ({ row }) => {
        const item = row.original
        const meta = getMutationTypeMeta(item.mutation_type)
        return h('div', { class: 'flex flex-col gap-1 items-start' }, [
          h(
            Badge,
            {
              variant: 'outline',
              class: `rounded-full text-[11px] font-medium px-2.5 py-0.5 whitespace-nowrap ${meta.badgeClass}`,
            },
            () => item.mutation_type_label || meta.label,
          ),
          item.reference_number
            ? h(
                'span',
                {
                  class: 'text-xs text-muted-foreground pl-1 truncate max-w-[175px] tabular-nums',
                  title: item.reference_number,
                },
                item.reference_number,
              )
            : null,
        ])
      },
    },
    {
      id: 'base_unit_code',
      accessorFn: row => row.base_unit_code || row.base_unit_name,
      enableSorting: false,
      meta: { label: 'Satuan', align: 'center' },
      header: () => plainHeader('Satuan', 'center'),
      cell: ({ row }) => {
        const label = row.original.base_unit_name || row.original.base_unit_code || '—'
        return h('div', { class: 'flex justify-center whitespace-nowrap' }, [
          h(
            'span',
            {
              class: 'inline-flex items-center rounded-md border border-border/70 bg-muted/40 px-2 py-0.5 text-xs font-medium text-foreground',
              title: label,
            },
            label,
          ),
        ])
      },
    },
    {
      id: 'quantity_before',
      accessorFn: row => row.quantity_before,
      enableSorting: false,
      meta: { label: 'Stok Sebelum', align: 'right' },
      header: () => plainHeader('Stok Sebelum', 'right'),
      cell: ({ row }) =>
        h(
          'span',
          { class: 'block text-right text-[13px] text-muted-foreground tabular-nums whitespace-nowrap' },
          quantityFormat.format(Number(row.original.quantity_before) || 0),
        ),
    },
    {
      accessorKey: 'quantity',
      meta: { label: 'Perubahan', align: 'right' },
      header: ({ column }) => sortableHeader(column, 'Perubahan', 'right'),
      cell: ({ row }) => {
        const qty = Number(row.original.quantity) || 0
        const isIn = qty >= 0
        return h('div', { class: 'flex justify-end' }, [
          h(
            'span',
            {
              class: [
                'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-semibold tabular-nums whitespace-nowrap',
                isIn
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
              ].join(' '),
            },
            [
              h(isIn ? ArrowDownLeft : ArrowUpRight, { class: 'size-3.5 shrink-0' }),
              h('span', `${isIn ? '+' : '−'}${quantityFormat.format(Math.abs(qty))}`),
            ],
          ),
        ])
      },
    },
    {
      id: 'quantity_after',
      accessorFn: row => row.quantity_after,
      enableSorting: false,
      meta: { label: 'Saldo', align: 'right' },
      header: () => plainHeader('Saldo', 'right'),
      cell: ({ row }) =>
        h(
          'span',
          { class: 'block text-right text-[13px] font-semibold text-foreground tabular-nums whitespace-nowrap' },
          quantityFormat.format(Number(row.original.quantity_after) || 0),
        ),
    },
    {
      id: 'actions',
      enableSorting: false,
      enableHiding: false,
      meta: { label: 'Aksi', align: 'right' },
      header: () => h('span', { class: 'sr-only' }, 'Aksi'),
      cell: ({ row }) => {
        const item = row.original
        return h('div', { class: 'flex items-center justify-end gap-1' }, [
          h(
            Button,
            {
              variant: 'ghost',
              size: 'icon',
              class: 'size-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted',
              title: 'Lihat Detail Mutasi',
              'aria-label': 'Lihat detail mutasi',
              onClick: () => options.onOpenDetail(item),
            },
            () => h(Eye, { class: 'size-4' }),
          ),
          h(
            Button,
            {
              variant: 'ghost',
              size: 'icon',
              class: 'size-8 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10',
              title: 'Buka Kartu Stok Item Ini',
              'aria-label': 'Buka Kartu Stok',
              onClick: () => options.onOpenStockCard(item),
            },
            () => h(BookOpen, { class: 'size-4' }),
          ),
        ])
      },
    },
  ]
}
