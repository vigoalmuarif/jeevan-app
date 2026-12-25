import { h } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import {
  CancelCircleIcon,
  CheckmarkCircleIcon,
  Clock01Icon,
  File01Icon,
  PackageCheck,
  RotateClockwiseIcon,
  UnavailableIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Badge } from '@/components/ui/badge'
import { actionColumn, plainColumn } from '@/lib/data-table-column'
import { useCan } from '@/core/composables/useCan'
import PurchaseOrderTableAction from '../pages/purchase-order/PurchaseOrderTableAction.vue'
import type { PurchaseOrderListItem, PurchaseOrderStatus } from '../types/purchase-order.types'
import { formatIndonesianDate } from '../utils/purchase-format'

export interface PurchaseOrderActions {
  onShow: (row: PurchaseOrderListItem) => void
  onEdit: (row: PurchaseOrderListItem) => void
  onDelete: (row: PurchaseOrderListItem) => void
  onSubmit: (row: PurchaseOrderListItem) => void
  onApprove: (row: PurchaseOrderListItem) => void
  onRequestRevision: (row: PurchaseOrderListItem) => void
  onReject: (row: PurchaseOrderListItem) => void
  onCancel: (row: PurchaseOrderListItem) => void
  onClose: (row: PurchaseOrderListItem) => void
  onReceive: (row: PurchaseOrderListItem) => void
}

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

function statusIconFor(status: PurchaseOrderStatus): unknown {
  switch (status) {
    case 'pending_approval':
      return Clock01Icon
    case 'revision_requested':
      return RotateClockwiseIcon
    case 'approved':
      return CheckmarkCircleIcon
    case 'partially_received':
    case 'received':
      return PackageCheck
    case 'rejected':
    case 'cancelled':
      return CancelCircleIcon
    case 'closed':
      return UnavailableIcon
    default:
      return File01Icon
  }
}

function statusBadgeLabel(row: PurchaseOrderListItem): string {
  const base = statuses[row.status] ?? row.status
  if (row.status === 'pending_approval' && row.current_approval_step) {
    return `${base} · Lv.${row.current_approval_step.level}`
  }
  if (row.status === 'partially_received' && typeof row.received_percentage === 'number' && row.received_percentage > 0) {
    return `${base} (${row.received_percentage}%)`
  }
  return base
}

export const purchaseOrderColumns = (
  actions: PurchaseOrderActions,
  opts?: { locationLabel?: string },
): ColumnDef<PurchaseOrderListItem, unknown>[] => {
  const { can } = useCan()
  const locationHeader = opts?.locationLabel ?? 'Gudang Tujuan'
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
    plainColumn<PurchaseOrderListItem>('document_number', 'No. PO', row => row.document_number, {
      cell: ({ row }) => h('span', { class: 'font-medium tabular-nums' }, row.original.document_number),
    }),
    plainColumn<PurchaseOrderListItem>('order_date', 'Tanggal Order', row => formatIndonesianDate(row.order_date), {
      cell: ({ row }) => h('span', { class: 'tabular-nums' }, formatIndonesianDate(row.original.order_date)),
    }),
    plainColumn<PurchaseOrderListItem>('expected_date', 'Estimasi Datang', row => formatIndonesianDate(row.expected_date), {
      cell: ({ row }) => {
        const text = formatIndonesianDate(row.original.expected_date)
        if (!row.original.is_overdue) {
          return h('span', { class: 'tabular-nums' }, text)
        }
        return h('div', { class: 'flex flex-wrap items-center gap-1.5' }, [
          h('span', { class: 'tabular-nums font-medium text-destructive' }, text),
          h(Badge, { variant: 'destructive', class: 'px-1.5 py-0 text-[10px]' }, () => 'Terlambat'),
        ])
      },
    }),
    plainColumn<PurchaseOrderListItem>('supplier_name', 'Supplier', row => row.supplier_name ?? '—'),
    plainColumn<PurchaseOrderListItem>('warehouse_name', locationHeader, row => row.warehouse_name ?? '—', {
      cell: ({ row }) => {
        const name = row.original.warehouse_name ?? '—'
        if (!row.original.branch_name) {
          return h('span', name)
        }
        return h('div', { class: 'flex flex-col' }, [
          h('span', name),
          h('span', { class: 'text-xs text-muted-foreground' }, row.original.branch_name),
        ])
      },
    }),
    plainColumn<PurchaseOrderListItem>('items_count', 'Item', row => String(row.items_count), {
      header: () => h('div', { class: 'text-right' }, 'Item'),
      cell: ({ row }) => h('div', { class: 'text-right tabular-nums' }, String(row.original.items_count)),
    }),
    plainColumn<PurchaseOrderListItem>('grand_total', 'Total', row => currencyFormat.format(Number(row.grand_total)), {
      header: () => h('div', { class: 'text-right' }, 'Total'),
      cell: ({ row }) => h('div', { class: 'text-right font-medium tabular-nums' }, currencyFormat.format(Number(row.original.grand_total))),
    }),
    plainColumn<PurchaseOrderListItem>('status', 'Status', row => statusBadgeLabel(row), {
      cell: ({ row }) => h(
        Badge,
        { variant: statusVariants[row.original.status] ?? 'secondary', class: 'gap-1 tabular-nums' },
        () => [
          h(HugeiconsIcon, { icon: statusIconFor(row.original.status), class: 'size-3 shrink-0', 'aria-hidden': 'true' }),
          h('span', statusBadgeLabel(row.original)),
        ],
      ),
    }),
    ...(hasAnyAction
      ? [actionColumn<PurchaseOrderListItem>(PurchaseOrderTableAction, {
          onShow: actions.onShow,
          onEdit: actions.onEdit,
          onDelete: actions.onDelete,
          onSubmit: actions.onSubmit,
          onApprove: actions.onApprove,
          onRequestRevision: actions.onRequestRevision,
          onReject: actions.onReject,
          onCancel: actions.onCancel,
          onClose: actions.onClose,
          onReceive: actions.onReceive,
        })]
      : []),
  ]
}
