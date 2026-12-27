import { h } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import { Badge } from '@/components/ui/badge'
import { actionColumn, plainColumn, sortableColumn } from '@/lib/data-table-column'
import type { SalesTransaction } from '../types/sales.types'
import { formatDateTime, formatRupiah } from '../utils/format'
import DataTableSalesHistoryAction from '../pages/history/DataTableSalesHistoryAction.vue'

type SalesHistoryActions = {
  onDetail: (row: SalesTransaction) => void
  onVoid: (row: SalesTransaction) => void
}

export const salesHistoryColumns = (
  action: SalesHistoryActions,
): ColumnDef<SalesTransaction, any>[] => {
  return [
    sortableColumn<SalesTransaction>('transaction_number', 'No. Struk', {
      cell: ({ row }) => {
        const tx = row.original
        const channelParts: string[] = []
        if (tx.order_type && tx.order_type !== 'retail') {
          channelParts.push(tx.order_type_label || tx.order_type)
          if (tx.sales_channel) channelParts.push(tx.sales_channel)
        }
        const channelLabel =
          channelParts.length > 0
            ? `${channelParts.join(' · ')}${tx.channel_order_ref ? ` (${tx.channel_order_ref})` : ''}`
            : null

        return h('div', { class: 'flex flex-col gap-0.5' }, [
          h('div', { class: 'flex flex-wrap items-center gap-1.5' }, [
            h('span', { class: 'font-mono text-xs font-semibold text-foreground' }, tx.transaction_number),
            tx.queue_number
              ? h(Badge, { variant: 'outline', class: 'h-4 px-1.5 text-[10px] font-mono' }, () => tx.queue_number)
              : null,
          ]),
          channelLabel
            ? h(Badge, { variant: 'secondary', class: 'w-fit h-4 px-1.5 text-[10px]' }, () => channelLabel)
            : null,
        ])
      },
    }),

    plainColumn<SalesTransaction>('branch', 'Cabang & Kasir', (r) => r.branch?.name ?? '-', {
      cell: ({ row }) =>
        h('div', { class: 'flex flex-col' }, [
          h('span', { class: 'text-xs font-medium text-foreground' }, row.original.branch?.name ?? '-'),
          h(
            'span',
            { class: 'text-[11px] text-muted-foreground truncate max-w-[160px]' },
            row.original.creator?.name ?? '-',
          ),
        ]),
    }),

    plainColumn<SalesTransaction>('customer', 'Pelanggan', (r) => r.customer?.name ?? 'Pelanggan Umum', {
      cell: ({ row }) =>
        h(
          'span',
          {
            class: row.original.customer?.name
              ? 'text-xs font-medium text-foreground'
              : 'text-xs text-muted-foreground',
          },
          row.original.customer?.name ?? 'Pelanggan Umum',
        ),
    }),

    sortableColumn<SalesTransaction>('grand_total', 'Total', {
      cell: ({ row }) => {
        const tx = row.original
        const subParts: string[] = []
        if (tx.items_count !== undefined && tx.items_count !== null) {
          subParts.push(`${tx.items_count} item`)
        }
        if ((tx.service_charge_amount || 0) > 0) {
          subParts.push(`SC ${formatRupiah(tx.service_charge_amount || 0)}`)
        }

        return h('div', { class: 'flex flex-col' }, [
          h('span', { class: 'text-xs font-semibold tabular-nums text-foreground' }, formatRupiah(tx.grand_total)),
          subParts.length > 0
            ? h('span', { class: 'text-[11px] text-muted-foreground tabular-nums' }, subParts.join(' · '))
            : null,
        ])
      },
    }),

    plainColumn<SalesTransaction>('status', 'Status', (r) => r.status, {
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

    sortableColumn<SalesTransaction>('sold_at', 'Waktu Transaksi', {
      cell: ({ row }) =>
        h(
          'span',
          { class: 'text-xs text-muted-foreground tabular-nums' },
          formatDateTime(row.original.sold_at || row.original.created_at),
        ),
    }),

    actionColumn<SalesTransaction>(DataTableSalesHistoryAction, {
      onDetail: (val) => action.onDetail(val),
      onVoid: (val) => action.onVoid(val),
    }),
  ]
}
