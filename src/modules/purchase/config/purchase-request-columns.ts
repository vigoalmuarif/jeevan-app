import { h } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import { Badge } from '@/components/ui/badge'
import { actionColumn, plainColumn } from '@/lib/data-table-column'
import { useCan } from '@/core/composables/useCan'
import PurchaseRequestTableAction from '../pages/purchase-request/PurchaseRequestTableAction.vue'
import type { PurchaseRequestListItem } from '../types/purchase-request.types'

export interface PurchaseRequestActions {
  onShow: (row: PurchaseRequestListItem) => void
  onEdit: (row: PurchaseRequestListItem) => void
  onDelete: (row: PurchaseRequestListItem) => void
  onSubmit: (row: PurchaseRequestListItem) => void
  onApprove: (row: PurchaseRequestListItem) => void
  onRequestRevision: (row: PurchaseRequestListItem) => void
  onReject: (row: PurchaseRequestListItem) => void
  onCancel: (row: PurchaseRequestListItem) => void
  onClose: (row: PurchaseRequestListItem) => void
}

const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' })
const currencyFormat = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })

const statuses: Record<string, string> = {
  draft: 'Draft',
  submitted: 'Diajukan',
  revision_requested: 'Perlu Revisi',
  approved: 'Disetujui',
  rejected: 'Ditolak',
  partially_ordered: 'Dipesan Sebagian',
  ordered: 'Sudah Dipesan',
  closed: 'Ditutup',
  cancelled: 'Dibatalkan',
}

const statusVariants: Record<string, 'secondary' | 'default' | 'destructive' | 'outline'> = {
  draft: 'secondary',
  submitted: 'outline',
  revision_requested: 'outline',
  approved: 'default',
  rejected: 'destructive',
  partially_ordered: 'outline',
  ordered: 'default',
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

export const purchaseRequestColumns = (actions: PurchaseRequestActions): ColumnDef<PurchaseRequestListItem, any>[] => {
  const { can } = useCan()
  const hasAnyAction =
    can('purchase.request.view') ||
    can('purchase.request.create') ||
    can('purchase.request.update') ||
    can('purchase.request.delete') ||
    can('purchase.request.submit') ||
    can('purchase.request.approve') ||
    can('purchase.request.reject') ||
    can('purchase.request.cancel') ||
    can('purchase.request.close')

  return [
    plainColumn<PurchaseRequestListItem>('document_number', 'No. PR', row => row.document_number),
    plainColumn<PurchaseRequestListItem>('request_date', 'Tgl Pengajuan', row => formatDateOnly(row.request_date)),
    plainColumn<PurchaseRequestListItem>('required_date', 'Tgl Dibutuhkan', row => formatDateOnly(row.required_date)),
    plainColumn<PurchaseRequestListItem>('warehouse_name', 'Gudang', row => row.warehouse_name ?? '—'),
    plainColumn<PurchaseRequestListItem>('branch_name', 'Cabang', row => row.branch_name ?? '—'),
    plainColumn<PurchaseRequestListItem>('items_count', 'Item', row => String(row.items_count)),
    plainColumn<PurchaseRequestListItem>('estimated_total', 'Estimasi Total', row => Number(row.estimated_total ?? 0) > 0 ? currencyFormat.format(Number(row.estimated_total)) : '—'),
    plainColumn<PurchaseRequestListItem>('status', 'Status', row => statuses[row.status] ?? row.status, {
      cell: ({ row }) => h(
        Badge,
        { variant: statusVariants[row.original.status] ?? 'secondary' },
        () => statuses[row.original.status] ?? row.original.status
      ),
    }),
    ...(hasAnyAction
      ? [actionColumn<PurchaseRequestListItem>(PurchaseRequestTableAction, {
          onShow: actions.onShow,
          onEdit: actions.onEdit,
          onDelete: actions.onDelete,
          onSubmit: actions.onSubmit,
          onApprove: actions.onApprove,
          onRequestRevision: actions.onRequestRevision,
          onReject: actions.onReject,
          onCancel: actions.onCancel,
          onClose: actions.onClose,
        })]
      : []),
  ]
}
