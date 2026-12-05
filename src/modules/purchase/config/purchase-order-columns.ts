import { h } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import { Badge } from '@/components/ui/badge'
import { actionColumn, plainColumn } from '@/lib/data-table-column'
import { useCan } from '@/core/composables/useCan'
import PurchaseOrderTableAction from '../pages/purchase-order/PurchaseOrderTableAction.vue'
import type { PurchaseOrderListItem } from '../types/purchase-order.types'

export interface PurchaseOrderActions {
  onShow: (row: PurchaseOrderListItem) => void
  onEdit: (row: PurchaseOrderListItem) => void
  onDelete: (row: PurchaseOrderListItem) => void
  onSubmit: (row: PurchaseOrderListItem) => void
  onApprove: (row: PurchaseOrderListItem) => void
  onCancel: (row: PurchaseOrderListItem) => void
  onClose: (row: PurchaseOrderListItem) => void
  onReceive: (row: PurchaseOrderListItem) => void
}

const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' })
const currencyFormat = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })

const statuses: Record<string, string> = {
  draft: 'Draft',
  pending_approval: 'Menunggu Persetujuan',
  revision_requested: 'Perlu Revisi',
  approved: 'Disetujui',
  rejected: 'Ditolak',
  partially_received: 'Diterima Sebagian',
  received: 'Diterima Penuh',
  closed: 'Ditutup',
  cancelled: 'Dibatalkan',
}

const statusVariants: Record<string, 'secondary' | 'default' | 'destructive' | 'outline'> = {
  draft: 'secondary',
  pending_approval: 'outline',
  revision_requested: 'outline',
  approved: 'default',
  rejected: 'destructive',
  partially_received: 'outline',
  received: 'default',
  closed: 'secondary',
  cancelled: 'destructive',
}

function formatDateOnly(value: string | null | undefined): string {
  if (!value) return '—'
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim())
  if (match) {
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    return Number.isNaN(date.getTime()) ? value : dateFormat.format(date)
  }
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : dateFormat.format(parsed)
}

export const purchaseOrderColumns = (actions: PurchaseOrderActions): ColumnDef<PurchaseOrderListItem, unknown>[] => {
  const { can } = useCan()
  const hasAnyAction =
    can('purchase.order.view') ||
    can('purchase.order.create') ||
    can('purchase.order.update') ||
    can('purchase.order.delete') ||
    can('purchase.order.approve') ||
    can('purchase.order.cancel') ||
    can('purchase.order.close') ||
    (can('purchase.receipt.create') && can('purchase.receipt.view'))

  return [
    plainColumn<PurchaseOrderListItem>('document_number', 'No. PO', row => row.document_number),
    plainColumn<PurchaseOrderListItem>('order_date', 'Tanggal Order', row => formatDateOnly(row.order_date)),
    plainColumn<PurchaseOrderListItem>('expected_date', 'Estimasi Datang', row => formatDateOnly(row.expected_date)),
    plainColumn<PurchaseOrderListItem>('supplier_name', 'Supplier', row => row.supplier_name ?? '—'),
    plainColumn<PurchaseOrderListItem>('warehouse_name', 'Gudang Tujuan', row => row.warehouse_name ?? '—'),
    plainColumn<PurchaseOrderListItem>('items_count', 'Item', row => String(row.items_count), {
      header: () => h('div', { class: 'text-right' }, 'Item'),
      cell: ({ row }) => h('div', { class: 'text-right tabular-nums' }, String(row.original.items_count)),
    }),
    plainColumn<PurchaseOrderListItem>('grand_total', 'Total', row => currencyFormat.format(Number(row.grand_total)), {
      header: () => h('div', { class: 'text-right' }, 'Total'),
      cell: ({ row }) => h('div', { class: 'text-right tabular-nums font-medium' }, currencyFormat.format(Number(row.original.grand_total))),
    }),
    plainColumn<PurchaseOrderListItem>('status', 'Status', row => statuses[row.status] ?? row.status, {
      cell: ({ row }) => h(
        Badge,
        { variant: statusVariants[row.original.status] ?? 'secondary' },
        () => statuses[row.original.status] ?? row.original.status,
      ),
    }),
    ...(hasAnyAction
      ? [actionColumn<PurchaseOrderListItem>(PurchaseOrderTableAction, {
          onShow: actions.onShow,
          onEdit: actions.onEdit,
          onDelete: actions.onDelete,
          onSubmit: actions.onSubmit,
          onApprove: actions.onApprove,
          onCancel: actions.onCancel,
          onClose: actions.onClose,
          onReceive: actions.onReceive,
        })]
      : []),
  ]
}
