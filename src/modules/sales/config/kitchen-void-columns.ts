import { h } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import { Badge } from '@/components/ui/badge'
import { plainColumn, sortableColumn } from '@/lib/data-table-column'
import type { KitchenVoidLog } from '../types/kitchen-void.types'
import { formatDateTime, formatRupiah } from '../utils/format'

const qtyFmt = new Intl.NumberFormat('id-ID', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

function reasonBadgeClass(code: string): string {
  switch (code) {
    case 'wrong_input':
      return 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/25'
    case 'guest_cancelled':
      return 'bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/25'
    case 'out_of_stock':
      return 'bg-orange-500/15 text-orange-700 dark:text-orange-400 border-orange-500/25'
    case 'kitchen_issue':
      return 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/25'
    default:
      return 'bg-muted text-muted-foreground border-border'
  }
}

export const kitchenVoidColumns = (): ColumnDef<KitchenVoidLog, any>[] => {
  return [
    sortableColumn<KitchenVoidLog>('created_at', 'Waktu & Cabang', {
      cell: ({ row }) =>
        h('div', { class: 'flex flex-col gap-0.5' }, [
          h(
            'span',
            { class: 'text-xs font-medium text-foreground tabular-nums' },
            row.original.created_at ? formatDateTime(row.original.created_at) : '-',
          ),
          h(
            'span',
            { class: 'text-[11px] text-muted-foreground' },
            row.original.branch?.name ?? '-',
          ),
        ]),
    }),

    plainColumn<KitchenVoidLog>('transaction', 'Transaksi & Meja', (r) => r.transaction?.transaction_number ?? '-', {
      cell: ({ row }) => {
        const tableLabel = row.original.dining_table
          ? `${row.original.dining_table.code}${row.original.dining_table.name ? ` · ${row.original.dining_table.name}` : ''}`
          : (row.original.transaction?.hold_label ?? '-')

        return h('div', { class: 'flex flex-col gap-0.5' }, [
          h(
            'span',
            { class: 'text-xs font-semibold tracking-tight text-foreground tabular-nums' },
            row.original.transaction?.transaction_number ?? `#${row.original.sales_transaction_id}`,
          ),
          h(
            'span',
            { class: 'text-[11px] text-muted-foreground' },
            tableLabel,
          ),
        ])
      },
    }),

    sortableColumn<KitchenVoidLog>('item_name', 'Menu / Item', {
      cell: ({ row }) =>
        h('div', { class: 'flex flex-col gap-0.5 max-w-[240px]' }, [
          h(
            'span',
            { class: 'truncate text-xs font-medium text-foreground', title: row.original.item_name },
            row.original.item_name,
          ),
          h(
            'span',
            { class: 'text-[11px] text-muted-foreground tabular-nums' },
            `${qtyFmt.format(row.original.voided_qty)} × ${formatRupiah(row.original.unit_price)}`,
          ),
        ]),
    }),

    sortableColumn<KitchenVoidLog>('voided_amount', 'Nominal Void', {
      cell: ({ row }) =>
        h(
          'span',
          { class: 'text-xs font-semibold tracking-tight text-rose-600 dark:text-rose-400 tabular-nums' },
          formatRupiah(row.original.voided_amount),
        ),
    }),

    plainColumn<KitchenVoidLog>('reason_code', 'Alasan & Catatan', (r) => r.reason_label, {
      cell: ({ row }) =>
        h('div', { class: 'flex flex-col gap-1 max-w-[260px]' }, [
          h(
            Badge,
            {
              variant: 'outline',
              class: `w-fit text-[11px] font-medium ${reasonBadgeClass(row.original.reason_code)}`,
            },
            () => row.original.reason_label,
          ),
          row.original.reason_note
            ? h(
                'span',
                {
                  class: 'truncate text-[11px] text-muted-foreground',
                  title: row.original.reason_note,
                },
                row.original.reason_note,
              )
            : null,
        ]),
    }),

    plainColumn<KitchenVoidLog>('staff', 'Kasir & Supervisor', (r) => r.requester?.name ?? '-', {
      cell: ({ row }) =>
        h('div', { class: 'flex flex-col gap-0.5' }, [
          h(
            'span',
            { class: 'text-xs font-medium text-foreground' },
            row.original.requester?.name ?? '-',
          ),
          h(
            'span',
            { class: 'text-[11px] text-muted-foreground' },
            `Otorisasi: ${row.original.authorizer?.name ?? '-'}`,
          ),
        ]),
    }),
  ]
}
