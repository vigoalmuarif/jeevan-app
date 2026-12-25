import { h } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import { Badge } from '@/components/ui/badge'
import { actionColumn, plainColumn } from '@/lib/data-table-column'
import { useCan } from '@/core/composables/useCan'
import GoodsReceiptTableAction from '../pages/goods-receipt/GoodsReceiptTableAction.vue'
import type { GoodsReceiptListItem } from '../types/goods-receipt.types'
import { formatIndonesianDate } from '../utils/purchase-format'

export interface GoodsReceiptActions {
  onShow: (row: GoodsReceiptListItem) => void
  onEdit: (row: GoodsReceiptListItem) => void
  onDelete: (row: GoodsReceiptListItem) => void
  onPost: (row: GoodsReceiptListItem) => void
  onVoid: (row: GoodsReceiptListItem) => void
}

const currencyFormat = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })
const statuses: Record<string, string> = { draft: 'Draft', posted: 'Diposting', voided: 'Dibatalkan' }
const statusVariants: Record<string, 'secondary' | 'default' | 'destructive'> = {
  draft: 'secondary',
  posted: 'default',
  voided: 'destructive',
}

export const goodsReceiptColumns = (actions: GoodsReceiptActions): ColumnDef<GoodsReceiptListItem, unknown>[] => {
  const { can } = useCan()
  const hasAnyAction =
    can('purchase.receipt.view') ||
    can('purchase.receipt.update') ||
    can('purchase.receipt.delete') ||
    can('purchase.receipt.post') ||
    can('purchase.receipt.void')

  return [
    plainColumn<GoodsReceiptListItem>('document_number', 'No. Dokumen', row => row.document_number, {
      cell: ({ row }) => h('div', { class: 'flex flex-col gap-0.5' }, [
        h('span', { class: 'font-medium tabular-nums' }, row.original.document_number),
        row.original.purchase_order_number
          ? h('span', { class: 'text-xs text-muted-foreground tabular-nums' }, `PO: ${row.original.purchase_order_number}`)
          : null,
      ]),
    }),
    plainColumn<GoodsReceiptListItem>('receipt_date', 'Tanggal', row => formatIndonesianDate(row.receipt_date), {
      cell: ({ row }) => h('span', { class: 'tabular-nums' }, formatIndonesianDate(row.original.receipt_date)),
    }),
    plainColumn<GoodsReceiptListItem>('supplier_name', 'Supplier', row => row.supplier_name ?? '—'),
    plainColumn<GoodsReceiptListItem>('warehouse_name', 'Gudang', row => row.warehouse_name ?? '—'),
    plainColumn<GoodsReceiptListItem>('items_count', 'Item', row => String(row.items_count), {
      header: () => h('div', { class: 'text-right' }, 'Item'),
      cell: ({ row }) => h('div', { class: 'text-right tabular-nums' }, String(row.original.items_count)),
    }),
    plainColumn<GoodsReceiptListItem>('grand_total', 'Total', row => currencyFormat.format(Number(row.grand_total)), {
      header: () => h('div', { class: 'text-right' }, 'Total'),
      cell: ({ row }) => h('div', { class: 'text-right tabular-nums font-medium' }, currencyFormat.format(Number(row.original.grand_total))),
    }),
    plainColumn<GoodsReceiptListItem>('status', 'Status', row => statuses[row.status] ?? row.status, {
      cell: ({ row }) => h('div', { class: 'flex flex-wrap items-center gap-1.5' }, [
        h(Badge, { variant: statusVariants[row.original.status] ?? 'secondary' }, () => statuses[row.original.status] ?? row.original.status),
        row.original.status === 'posted'
          ? h(Badge, {
              variant: row.original.is_invoiced ? 'outline' : 'secondary',
              class: 'text-[11px] font-normal',
            }, () => row.original.is_invoiced ? 'Difakturkan' : 'Belum difakturkan')
          : null,
      ]),
    }),
    ...(hasAnyAction
      ? [actionColumn<GoodsReceiptListItem>(GoodsReceiptTableAction, {
          onShow: actions.onShow,
          onEdit: actions.onEdit,
          onDelete: actions.onDelete,
          onPost: actions.onPost,
          onVoid: actions.onVoid,
        })]
      : []),
  ]
}
