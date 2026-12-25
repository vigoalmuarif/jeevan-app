import { h } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import { Badge } from '@/components/ui/badge'
import { actionColumn } from '@/lib/data-table-column'
import { useCan } from '@/core/composables/useCan'
import DataTableStockRequestAction from '../pages/stock-request/DataTableStockRequestAction.vue'
import type { StockRequestListItem, StockRequestStatus, WarehouseRole } from '../types/stock-request.types'

export const STOCK_REQUEST_STATUS_META: Record<
  StockRequestStatus,
  { label: string; badgeClass: string; variant: 'secondary' | 'default' | 'destructive' | 'outline' }
> = {
  draft: {
    label: 'Draft',
    variant: 'secondary',
    badgeClass: 'border-border bg-muted text-muted-foreground',
  },
  submitted: {
    label: 'Menunggu Persetujuan',
    variant: 'outline',
    badgeClass: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  },
  approved: {
    label: 'Disetujui',
    variant: 'outline',
    badgeClass: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
  partial_transferred: {
    label: 'Diproses Sebagian',
    variant: 'outline',
    badgeClass: 'border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300',
  },
  transferred: {
    label: 'Selesai Dipenuhi',
    variant: 'default',
    badgeClass: 'border-primary/40 bg-primary/10 text-primary',
  },
  rejected: {
    label: 'Ditolak',
    variant: 'destructive',
    badgeClass: 'border-destructive/40 bg-destructive/10 text-destructive',
  },
  cancelled: {
    label: 'Dibatalkan',
    variant: 'destructive',
    badgeClass: 'border-destructive/40 bg-destructive/10 text-destructive',
  },
}

const WAREHOUSE_ROLE_LABEL: Record<WarehouseRole, string> = {
  pos_primary: 'Stok Outlet (POS)',
  backroom: 'Gudang Cabang',
  distribution_center: 'Gudang Pusat (DC)',
}

const dateFormat = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
})

const intFmt = new Intl.NumberFormat('id-ID')
const { can } = useCan()

function formatDate(raw?: string | null): string {
  if (!raw) return '-'
  const d = new Date(raw)
  return Number.isNaN(d.getTime()) ? raw : dateFormat.format(d)
}

export const stockRequestColumns = (actions: {
  onShow: (row: StockRequestListItem) => void
  onEdit: (row: StockRequestListItem) => void
  onDelete: (row: StockRequestListItem) => void
}): ColumnDef<StockRequestListItem, any>[] => [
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
        item.expected_date
          ? h('span', { class: 'text-xs text-muted-foreground tabular-nums' }, `Target: ${formatDate(item.expected_date)}`)
          : null,
      ])
    },
  },
  {
    id: 'request_date',
    accessorKey: 'request_date',
    header: 'Tanggal',
    enableSorting: true,
    cell: ({ row }) =>
      h('span', { class: 'text-sm text-foreground tabular-nums' }, formatDate(row.original.request_date)),
  },
  {
    id: 'destination_warehouse_name',
    accessorKey: 'destination_warehouse_name',
    header: 'Cabang & Gudang Tujuan',
    enableSorting: false,
    cell: ({ row }) => {
      const item = row.original
      const roleLabel = item.destination_warehouse_role
        ? WAREHOUSE_ROLE_LABEL[item.destination_warehouse_role]
        : null
      return h('div', { class: 'flex flex-col gap-0.5 py-0.5' }, [
        h('span', { class: 'text-sm font-medium text-foreground' }, item.destination_warehouse_name),
        h(
          'span',
          { class: 'text-xs text-muted-foreground' },
          roleLabel ? `${item.branch_name} · ${roleLabel}` : item.branch_name,
        ),
      ])
    },
  },
  {
    id: 'source_warehouse_name',
    accessorKey: 'source_warehouse_name',
    header: 'Gudang Penyedia',
    enableSorting: false,
    cell: ({ row }) => {
      const item = row.original
      if (!item.source_warehouse_name) {
        return h('span', { class: 'text-xs text-muted-foreground italic' }, 'Gudang Pusat (Ditentukan Nanti)')
      }
      const roleLabel = item.source_warehouse_role
        ? WAREHOUSE_ROLE_LABEL[item.source_warehouse_role]
        : null
      return h('div', { class: 'flex flex-col gap-0.5 py-0.5' }, [
        h('span', { class: 'text-sm text-foreground' }, item.source_warehouse_name),
        roleLabel ? h('span', { class: 'text-xs text-muted-foreground' }, roleLabel) : null,
      ])
    },
  },
  {
    id: 'items_count',
    accessorKey: 'items_count',
    header: 'Pemenuhan',
    enableSorting: false,
    cell: ({ row }) => {
      const item = row.original
      const count = item.items_count ?? 0
      const pct = item.fulfillment_percent ?? 0
      const showProgress = ['approved', 'partial_transferred', 'transferred'].includes(item.status)
      return h('div', { class: 'flex flex-col gap-1 py-0.5 min-w-[96px]' }, [
        h('span', { class: 'text-sm text-foreground tabular-nums' }, `${intFmt.format(count)} item`),
        showProgress
          ? h('div', { class: 'flex items-center gap-2' }, [
              h('div', { class: 'h-1.5 w-16 overflow-hidden rounded-full bg-muted' }, [
                h('div', {
                  class: 'h-full rounded-full bg-primary transition-all',
                  style: { width: `${pct}%` },
                }),
              ]),
              h('span', { class: 'text-[11px] text-muted-foreground tabular-nums' }, `${pct}%`),
            ])
          : null,
      ])
    },
  },
  {
    id: 'status',
    accessorKey: 'status',
    header: 'Status',
    enableSorting: true,
    cell: ({ row }) => {
      const status = row.original.status
      const meta = STOCK_REQUEST_STATUS_META[status] ?? {
        label: status,
        variant: 'outline' as const,
        badgeClass: '',
      }
      return h(
        Badge,
        { variant: 'outline', class: meta.badgeClass },
        () => meta.label,
      )
    },
  },
  ...(can('inventory.request.view') || can('inventory.transfer.view') || can('inventory.view')
    ? [
        actionColumn<StockRequestListItem>(DataTableStockRequestAction, {
          onShow: actions.onShow,
          onEdit: actions.onEdit,
          onDelete: actions.onDelete,
        }),
      ]
    : []),
]
