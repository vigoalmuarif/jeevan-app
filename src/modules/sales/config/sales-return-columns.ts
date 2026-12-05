import { h } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import { Badge } from '@/components/ui/badge'
import { actionColumn, plainColumn, sortableColumn } from '@/lib/data-table-column'
import type { SalesReturn } from '../types/sales.types'
import { formatDateTime, formatRupiah } from '../utils/format'
import DataTableSalesReturnAction from '../pages/return/DataTableSalesReturnAction.vue'

type SalesReturnActions = {
  onDetail: (row: SalesReturn) => void
  onVoid: (row: SalesReturn) => void
}

export const salesReturnColumns = (
  action: SalesReturnActions,
): ColumnDef<SalesReturn, any>[] => {
  return [
    sortableColumn<SalesReturn>('return_number', 'No. Retur', {
      cell: ({ row }) =>
        h('div', { class: 'flex flex-col' }, [
          h('span', { class: 'font-mono text-xs font-semibold text-foreground' }, row.original.return_number),
          h(
            'span',
            { class: 'text-[11px] text-muted-foreground' },
            `Ref: ${row.original.transaction?.transaction_number ?? '-'}`,
          ),
        ]),
    }),

    plainColumn<SalesReturn>('return_type', 'Tipe', (r) => r.return_type_label, {
      cell: ({ row }) => {
        const isExchange = row.original.return_type === 'exchange'
        return h('div', { class: 'flex flex-col gap-0.5' }, [
          h(
            Badge,
            {
              variant: isExchange ? 'secondary' : 'outline',
              class: isExchange
                ? 'w-fit text-[11px] bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/25'
                : 'w-fit text-[11px]',
            },
            () => row.original.return_type_label,
          ),
          h(
            'span',
            { class: 'text-[11px] text-muted-foreground' },
            row.original.settlement_amount === 0
              ? 'Tanpa selisih kas'
              : row.original.refund_method_label,
          ),
        ])
      },
    }),

    plainColumn<SalesReturn>('branch', 'Cabang & Pelanggan', (r) => r.branch?.name ?? '-', {
      cell: ({ row }) =>
        h('div', { class: 'flex flex-col' }, [
          h('span', { class: 'text-xs font-medium' }, row.original.branch?.name ?? '-'),
          h(
            'span',
            { class: 'text-[11px] text-muted-foreground' },
            row.original.customer?.name ?? 'Pelanggan Umum',
          ),
        ]),
    }),

    sortableColumn<SalesReturn>('total_refund', 'Nominal & Selisih', {
      cell: ({ row }) => {
        const isExchange = row.original.return_type === 'exchange'
        const settlement = Number(row.original.settlement_amount ?? 0)

        if (!isExchange) {
          const fee = Number(row.original.return_fee ?? 0)
          return h('div', { class: 'flex flex-col' }, [
            h(
              'span',
              { class: 'font-semibold tabular-nums text-xs text-foreground' },
              formatRupiah(Math.abs(settlement)),
            ),
            h(
              'span',
              { class: 'text-[11px] text-muted-foreground' },
              fee > 0
                ? `${row.original.items_count ?? 0} item · Biaya ${formatRupiah(fee)} (${row.original.return_fee_bearer_label})`
                : `${row.original.items_count ?? 0} item diretur`,
            ),
          ])
        }

        const settlementText =
          settlement === 0
            ? 'Impas (Rp 0)'
            : settlement > 0
              ? `Bayar +${formatRupiah(settlement)}`
              : `Refund ${formatRupiah(Math.abs(settlement))}`

        const settlementClass =
          settlement === 0
            ? 'text-muted-foreground'
            : settlement > 0
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-amber-600 dark:text-amber-400'

        return h('div', { class: 'flex flex-col' }, [
          h('span', { class: `font-semibold tabular-nums text-xs ${settlementClass}` }, settlementText),
          h(
            'span',
            { class: 'text-[11px] text-muted-foreground tabular-nums' },
            `Retur ${formatRupiah(row.original.total_refund)} → Ganti ${formatRupiah(row.original.exchange_total)}`,
          ),
        ])
      },
    }),

    plainColumn<SalesReturn>('status', 'Status', (r) => r.status, {
      cell: ({ row }) => {
        const isCompleted = row.original.status === 'completed'
        return h(
          Badge,
          {
            variant: isCompleted ? 'default' : 'destructive',
            class: isCompleted
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 border-emerald-500/25'
              : '',
          },
          () => row.original.status_label,
        )
      },
    }),

    sortableColumn<SalesReturn>('returned_at', 'Tanggal Retur', {
      cell: ({ row }) =>
        h('div', { class: 'flex flex-col text-xs' }, [
          h('span', { class: 'tabular-nums' }, formatDateTime(row.original.returned_at)),
          h(
            'span',
            { class: 'text-[11px] text-muted-foreground truncate max-w-[140px]' },
            row.original.creator?.name ?? '-',
          ),
        ]),
    }),

    actionColumn<SalesReturn>(DataTableSalesReturnAction, {
      onDetail: (val) => action.onDetail(val),
      onVoid: (val) => action.onVoid(val),
    }),
  ]
}
