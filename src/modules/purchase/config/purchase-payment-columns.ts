import { h } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import { Badge } from '@/components/ui/badge'
import { actionColumn, plainColumn } from '@/lib/data-table-column'
import { useCan } from '@/core/composables/useCan'
import PurchasePaymentTableAction from '../pages/purchase-payment/PurchasePaymentTableAction.vue'
import type { PurchasePaymentListItem } from '../types/purchase-payment.types'

export interface PurchasePaymentActions {
  onShow: (row: PurchasePaymentListItem) => void
  onVoid: (row: PurchasePaymentListItem) => void
}

const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' })
const currencyFormat = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})
const paymentMethods: Record<string, string> = {
  cash: 'Tunai',
  transfer: 'Transfer Bank',
  giro: 'Giro / Cek',
  debit_note: 'Potong Retur (Debit Note)',
  supplier_credit: 'Saldo Kredit / Deposit Supplier',
  other: 'Lainnya',
}

function formatDateOnly(value: string | null | undefined): string {
  if (!value) return '—'
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(parsed.getTime()) ? value : dateFormat.format(parsed)
}

export const purchasePaymentColumns = (actions: PurchasePaymentActions): ColumnDef<PurchasePaymentListItem, unknown>[] => {
  const { can } = useCan()

  return [
    plainColumn<PurchasePaymentListItem>('document_number', 'No. Pembayaran', row => row.document_number),
    plainColumn<PurchasePaymentListItem>('supplier_name', 'Supplier', row => row.supplier_name),
    plainColumn<PurchasePaymentListItem>('payment_date', 'Tanggal', row => formatDateOnly(row.payment_date), {
      cell: ({ row }) => h('span', { class: 'tabular-nums' }, formatDateOnly(row.original.payment_date)),
    }),
    plainColumn<PurchasePaymentListItem>('payment_method', 'Metode', row => paymentMethods[row.payment_method] ?? row.payment_method),
    plainColumn<PurchasePaymentListItem>('reference_number', 'Referensi', row => row.reference_number || '—'),
    plainColumn<PurchasePaymentListItem>('invoices_count', 'Jumlah Faktur', row => String(row.invoices_count), {
      header: () => h('div', { class: 'text-right' }, 'Jumlah Faktur'),
      cell: ({ row }) => h('div', { class: 'text-right tabular-nums' }, String(row.original.invoices_count)),
    }),
    plainColumn<PurchasePaymentListItem>('amount', 'Nominal', row => currencyFormat.format(Number(row.amount)), {
      header: () => h('div', { class: 'text-right' }, 'Nominal'),
      cell: ({ row }) => h('div', { class: 'text-right font-medium tabular-nums' }, currencyFormat.format(Number(row.original.amount))),
    }),
    plainColumn<PurchasePaymentListItem>('status', 'Status', row => row.status === 'voided' ? 'Dibatalkan' : 'Diposting', {
      cell: ({ row }) => h(Badge, {
        variant: row.original.status === 'voided' ? 'destructive' : 'default',
      }, () => row.original.status === 'voided' ? 'Dibatalkan' : 'Diposting'),
    }),
    ...(can('purchase.payment.view') || can('purchase.payment.void')
      ? [actionColumn<PurchasePaymentListItem>(PurchasePaymentTableAction, {
          onShow: actions.onShow,
          onVoid: actions.onVoid,
        })]
      : []),
  ]
}
