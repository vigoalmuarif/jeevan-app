import { h } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import { Badge } from '@/components/ui/badge'
import { actionColumn, plainColumn } from '@/lib/data-table-column'
import { useCan } from '@/core/composables/useCan'
import DataTableStockRequestAction from '../pages/stock-request/DataTableStockRequestAction.vue'
import type { StockRequestListItem, StockRequestStatus } from '../types/stock-request.types'

const statusLabels: Record<StockRequestStatus, string> = {
  draft: 'Draft',
  submitted: 'Diajukan',
  approved: 'Disetujui',
  partial_transferred: 'Kirim Sebagian',
  transferred: 'Selesai Dikirim',
  rejected: 'Ditolak',
  cancelled: 'Dibatalkan',
}

const statusVariants: Record<StockRequestStatus, 'secondary' | 'default' | 'destructive' | 'outline'> = {
  draft: 'secondary',
  submitted: 'outline',
  approved: 'default',
  partial_transferred: 'outline',
  transferred: 'default',
  rejected: 'destructive',
  cancelled: 'destructive',
}

const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' })
const { can } = useCan()

export const stockRequestColumns = (actions: {
  onShow: (row: StockRequestListItem) => void
  onEdit: (row: StockRequestListItem) => void
  onDelete: (row: StockRequestListItem) => void
}): ColumnDef<StockRequestListItem, any>[] => [
  plainColumn('document_number', 'No. Permintaan', (row) => row.document_number),
  plainColumn('request_date', 'Tanggal', (row) => dateFormat.format(new Date(row.request_date))),
  plainColumn('branch_name', 'Cabang', (row) => row.branch_name),
  plainColumn('destination_warehouse_name', 'Gudang Tujuan', (row) => row.destination_warehouse_name),
  plainColumn('source_warehouse_name', 'Gudang Penyedia', (row) => row.source_warehouse_name ?? 'Gudang Pusat / Bebas'),
  plainColumn('items_count', 'Item', (row) => String(row.items_count ?? 0)),
  plainColumn('status', 'Status', (row) => statusLabels[row.status] ?? row.status, {
    cell: ({ row }) =>
      h(
        Badge,
        {
          variant: statusVariants[row.original.status] ?? 'outline',
          class:
            row.original.status === 'submitted'
              ? 'border-amber-500 text-amber-600 bg-amber-50 dark:bg-amber-950/20'
              : row.original.status === 'partial_transferred'
                ? 'border-blue-500 text-blue-600 bg-blue-50 dark:bg-blue-950/20'
                : undefined,
        },
        () => statusLabels[row.original.status] ?? row.original.status,
      ),
  }),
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

