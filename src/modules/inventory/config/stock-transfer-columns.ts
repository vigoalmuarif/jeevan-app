import { h } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import { Badge } from '@/components/ui/badge'
import { actionColumn } from '@/lib/data-table-column'
import DataTableStockTransferAction from '../pages/stock-transfer/DataTableStockTransferAction.vue'
import type { StockTransferListItem, StockTransferStatus } from '../types/stock-transfer.types'

export const STOCK_TRANSFER_STATUS_META: Record<
  StockTransferStatus,
  { label: string; badgeClass: string; variant: 'secondary' | 'default' | 'destructive' | 'outline' }
> = {
  draft: {
    label: 'Draft',
    variant: 'secondary',
    badgeClass: 'border-border bg-muted text-muted-foreground',
  },
  shipped: {
    label: 'Dalam Pengiriman',
    variant: 'outline',
    badgeClass: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  },
  received: {
    label: 'Diterima',
    variant: 'default',
    badgeClass: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
  cancelled: {
    label: 'Dibatalkan',
    variant: 'destructive',
    badgeClass: 'border-destructive/40 bg-destructive/10 text-destructive',
  },
}

const dateFormat = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
})

const intFmt = new Intl.NumberFormat('id-ID')

function formatDate(raw?: string | null): string {
  if (!raw) return '-'
  const d = new Date(raw)
  return Number.isNaN(d.getTime()) ? raw : dateFormat.format(d)
}

export const stockTransferColumns = (actions: {
  onShow: (row: StockTransferListItem) => void
  onEdit: (row: StockTransferListItem) => void
  onDelete: (row: StockTransferListItem) => void
}): ColumnDef<StockTransferListItem, any>[] => [
  {
    id: 'document_number',
    accessorKey: 'document_number',
    header: 'Dokumen',
    enableSorting: true,
    cell: ({ row }) => {
      const item = row.original
      return h('div', { class: 'flex flex-col gap-0.5 py-0.5' }, [
        h(
          'button',
          {
            type: 'button',
            class: 'text-left text-sm font-semibold text-foreground hover:text-primary hover:underline tabular-nums',
            onClick: () => actions.onShow(item),
          },
          item.document_number,
        ),
        item.stock_request_number
          ? h(
              'span',
              { class: 'text-xs text-muted-foreground tabular-nums' },
              `Dari ${item.stock_request_number}`,
            )
          : null,
      ])
    },
  },
  {
    id: 'transfer_date',
    accessorKey: 'transfer_date',
    header: 'Tanggal Transfer',
    enableSorting: true,
    cell: ({ row }) =>
      h('span', { class: 'text-sm text-foreground tabular-nums whitespace-nowrap' }, formatDate(row.original.transfer_date)),
  },
  {
    id: 'from_warehouse_name',
    accessorKey: 'from_warehouse_name',
    header: 'Gudang Asal',
    enableSorting: true,
    cell: ({ row }) => {
      const item = row.original
      return h('div', { class: 'flex flex-col gap-0.5' }, [
        h('span', { class: 'text-sm font-medium text-foreground' }, item.from_warehouse_name || '-'),
        item.from_warehouse_role_label
          ? h('span', { class: 'text-xs text-muted-foreground' }, item.from_warehouse_role_label)
          : null,
      ])
    },
  },
  {
    id: 'to_warehouse_name',
    accessorKey: 'to_warehouse_name',
    header: 'Gudang Tujuan',
    enableSorting: true,
    cell: ({ row }) => {
      const item = row.original
      return h('div', { class: 'flex flex-col gap-0.5' }, [
        h('span', { class: 'text-sm font-medium text-foreground' }, item.to_warehouse_name || '-'),
        item.to_warehouse_role_label
          ? h('span', { class: 'text-xs text-muted-foreground' }, item.to_warehouse_role_label)
          : null,
      ])
    },
  },
  {
    id: 'items_count',
    accessorKey: 'items_count',
    header: 'Item',
    enableSorting: false,
    cell: ({ row }) =>
      h('span', { class: 'text-sm text-foreground tabular-nums whitespace-nowrap' }, `${intFmt.format(row.original.items_count ?? 0)} item`),
  },
  {
    id: 'status',
    accessorKey: 'status',
    header: 'Status',
    enableSorting: true,
    cell: ({ row }) => {
      const item = row.original
      const meta = STOCK_TRANSFER_STATUS_META[item.status] ?? {
        label: item.status,
        variant: 'secondary' as const,
        badgeClass: 'border-border bg-muted text-muted-foreground',
      }
      return h('div', { class: 'flex flex-wrap items-center gap-1.5' }, [
        h(Badge, { variant: meta.variant, class: meta.badgeClass }, () => meta.label),
        item.has_variance
          ? h(
              Badge,
              {
                variant: 'outline',
                class: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[11px]',
              },
              () => 'Ada Selisih',
            )
          : null,
      ])
    },
  },
  {
    id: 'created_by_name',
    accessorKey: 'created_by_name',
    header: 'Dibuat Oleh',
    enableSorting: false,
    cell: ({ row }) =>
      h('span', { class: 'text-sm text-muted-foreground' }, row.original.created_by_name || '-'),
  },
  actionColumn<StockTransferListItem>(DataTableStockTransferAction, {
    onShow: actions.onShow,
    onEdit: actions.onEdit,
    onDelete: actions.onDelete,
  }),
]
