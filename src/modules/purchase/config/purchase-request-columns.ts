import { h } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import { Badge } from '@/components/ui/badge'
import { actionColumn, plainColumn } from '@/lib/data-table-column'
import { useCan } from '@/core/composables/useCan'
import PurchaseRequestTableAction from '../pages/purchase-request/PurchaseRequestTableAction.vue'
import type { PurchaseRequestListItem } from '../types/purchase-request.types'
import { formatIndonesianDate, formatPurchaseRequestSource } from '../utils/purchase-format'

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
  onConvert: (row: PurchaseRequestListItem) => void
}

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

function statusBadgeLabel(row: PurchaseRequestListItem): string {
  const base = statuses[row.status] ?? row.status
  if (row.status === 'submitted' && row.current_approval_step) {
    return `${base} · Lv.${row.current_approval_step.level}`
  }
  if (row.status === 'partially_ordered' && typeof row.ordered_percentage === 'number' && row.ordered_percentage > 0) {
    return `${base} (${row.ordered_percentage}%)`
  }
  return base
}

export const purchaseRequestColumns = (
  actions: PurchaseRequestActions,
  opts?: { locationLabel?: string },
): ColumnDef<PurchaseRequestListItem, unknown>[] => {
  const { can } = useCan()
  const locationHeader = opts?.locationLabel ?? 'Gudang'
  const hasAnyAction =
    can('purchase.request.view') ||
    can('purchase.request.create') ||
    can('purchase.request.update') ||
    can('purchase.request.delete') ||
    can('purchase.request.submit') ||
    can('purchase.request.approve') ||
    can('purchase.request.reject') ||
    can('purchase.request.cancel') ||
    can('purchase.request.close') ||
    can('purchase.request.convert') ||
    can('purchase.order.create')

  return [
    plainColumn<PurchaseRequestListItem>('document_number', 'No. PR', row => row.document_number, {
      cell: ({ row }) => h('span', { class: 'font-medium tabular-nums' }, row.original.document_number),
    }),
    plainColumn<PurchaseRequestListItem>('request_date', 'Tgl Pengajuan', row => formatIndonesianDate(row.request_date)),
    plainColumn<PurchaseRequestListItem>('required_date', 'Tgl Dibutuhkan', row => formatIndonesianDate(row.required_date)),
    plainColumn<PurchaseRequestListItem>('warehouse_name', locationHeader, row => row.warehouse_name ?? '—'),
    plainColumn<PurchaseRequestListItem>('branch_name', 'Cabang', row => row.branch_name ?? '—'),
    plainColumn<PurchaseRequestListItem>('source', 'Sumber', row => formatPurchaseRequestSource(row.source)),
    plainColumn<PurchaseRequestListItem>('items_count', 'Item', row => String(row.items_count), {
      cell: ({ row }) => h('span', { class: 'tabular-nums' }, String(row.original.items_count)),
    }),
    plainColumn<PurchaseRequestListItem>('estimated_total', 'Estimasi Total', row => Number(row.estimated_total ?? 0) > 0 ? currencyFormat.format(Number(row.estimated_total)) : '—', {
      cell: ({ row }) => h(
        'span',
        { class: 'tabular-nums' },
        Number(row.original.estimated_total ?? 0) > 0
          ? currencyFormat.format(Number(row.original.estimated_total))
          : '—',
      ),
    }),
    plainColumn<PurchaseRequestListItem>('status', 'Status', row => statusBadgeLabel(row), {
      cell: ({ row }) => h(
        Badge,
        { variant: statusVariants[row.original.status] ?? 'secondary', class: 'tabular-nums' },
        () => statusBadgeLabel(row.original),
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
          onConvert: actions.onConvert,
        })]
      : []),
  ]
}
