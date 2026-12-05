import { h } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import { Badge } from '@/components/ui/badge'
import { actionColumn, plainColumn } from '@/lib/data-table-column'
import { useCan } from '@/core/composables/useCan'
import PurchaseInvoiceTableAction from '../pages/purchase-invoice/PurchaseInvoiceTableAction.vue'
import type { PurchaseInvoiceListItem } from '../types/purchase-invoice.types'

export interface PurchaseInvoiceActions {
  onShow: (row: PurchaseInvoiceListItem) => void
  onEdit: (row: PurchaseInvoiceListItem) => void
  onDelete: (row: PurchaseInvoiceListItem) => void
  onPost: (row: PurchaseInvoiceListItem) => void
  onVoid: (row: PurchaseInvoiceListItem) => void
  onPay: (row: PurchaseInvoiceListItem) => void
}

const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' })
const currencyFormat = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})
const documentStatuses: Record<string, string> = {
  draft: 'Draft',
  posted: 'Diposting',
  voided: 'Dibatalkan',
}
const paymentStatuses: Record<string, string> = {
  unpaid: 'Belum dibayar',
  partial: 'Dibayar sebagian',
  paid: 'Lunas',
}

function formatDateOnly(value: string | null | undefined): string {
  if (!value) return '—'
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(parsed.getTime()) ? value : dateFormat.format(parsed)
}

export const purchaseInvoiceColumns = (actions: PurchaseInvoiceActions): ColumnDef<PurchaseInvoiceListItem, unknown>[] => {
  const { can } = useCan()
  const hasAnyAction =
    can('purchase.invoice.view') ||
    can('purchase.invoice.update') ||
    can('purchase.invoice.delete') ||
    can('purchase.invoice.post') ||
    can('purchase.invoice.void') ||
    can('purchase.payment.create')

  return [
    plainColumn<PurchaseInvoiceListItem>('document_number', 'No. Dokumen', row => row.document_number),
    plainColumn<PurchaseInvoiceListItem>('supplier_invoice_number', 'No. Faktur Supplier', row => row.supplier_invoice_number),
    plainColumn<PurchaseInvoiceListItem>('supplier_name', 'Supplier', row => row.supplier_name),
    plainColumn<PurchaseInvoiceListItem>('invoice_date', 'Tanggal', row => formatDateOnly(row.invoice_date), {
      cell: ({ row }) => h('span', { class: 'tabular-nums' }, formatDateOnly(row.original.invoice_date)),
    }),
    plainColumn<PurchaseInvoiceListItem>('due_date', 'Jatuh Tempo', row => formatDateOnly(row.due_date), {
      cell: ({ row }) => h('div', { class: 'flex flex-wrap items-center gap-2 tabular-nums' }, [
        h('span', formatDateOnly(row.original.due_date)),
        row.original.is_overdue
          ? h(Badge, { variant: 'destructive' }, () => 'Terlambat')
          : null,
      ]),
    }),
    plainColumn<PurchaseInvoiceListItem>('grand_total', 'Total', row => currencyFormat.format(Number(row.grand_total)), {
      header: () => h('div', { class: 'text-right' }, 'Total'),
      cell: ({ row }) => h('div', { class: 'text-right font-medium tabular-nums' }, currencyFormat.format(Number(row.original.grand_total))),
    }),
    plainColumn<PurchaseInvoiceListItem>('paid_amount', 'Dibayar', row => currencyFormat.format(Number(row.paid_amount)), {
      header: () => h('div', { class: 'text-right' }, 'Dibayar'),
      cell: ({ row }) => h('div', { class: 'text-right tabular-nums text-muted-foreground' }, currencyFormat.format(Number(row.original.paid_amount))),
    }),
    plainColumn<PurchaseInvoiceListItem>('balance_amount', 'Sisa', row => currencyFormat.format(Number(row.balance_amount)), {
      header: () => h('div', { class: 'text-right' }, 'Sisa'),
      cell: ({ row }) => h('div', { class: 'text-right font-medium tabular-nums' }, currencyFormat.format(Number(row.original.balance_amount))),
    }),
    plainColumn<PurchaseInvoiceListItem>('payment_status', 'Status Bayar', row => paymentStatuses[row.payment_status] ?? row.payment_status, {
      cell: ({ row }) => h(Badge, {
        variant: row.original.payment_status === 'paid'
          ? 'default'
          : row.original.payment_status === 'partial'
            ? 'secondary'
            : 'outline',
      }, () => paymentStatuses[row.original.payment_status] ?? row.original.payment_status),
    }),
    plainColumn<PurchaseInvoiceListItem>('status', 'Status Dokumen', row => documentStatuses[row.status] ?? row.status, {
      cell: ({ row }) => h(Badge, {
        variant: row.original.status === 'voided'
          ? 'destructive'
          : row.original.status === 'posted'
            ? 'default'
            : 'secondary',
      }, () => documentStatuses[row.original.status] ?? row.original.status),
    }),
    ...(hasAnyAction
      ? [actionColumn<PurchaseInvoiceListItem>(PurchaseInvoiceTableAction, {
          onShow: actions.onShow,
          onEdit: actions.onEdit,
          onDelete: actions.onDelete,
          onPost: actions.onPost,
          onVoid: actions.onVoid,
          onPay: actions.onPay,
        })]
      : []),
  ]
}
