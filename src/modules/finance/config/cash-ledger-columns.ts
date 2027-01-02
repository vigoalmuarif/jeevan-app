import { h } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { plainColumn, sortableColumn } from '@/lib/data-table-column'
import { formatDateTime, formatRupiah } from '@/modules/sales/utils/format'
import type { CashTransaction } from '../types/cash-ledger.types'

type CashLedgerActions = {
  onPrint: (row: CashTransaction) => void
  onVoid: (row: CashTransaction) => void
}

function typeBadgeClass(type: string): string {
  switch (type) {
    case 'cash_in':
    case 'sales_settlement':
    case 'purchase_refund':
      return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
    case 'cash_out':
    case 'purchase_payment':
      return 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
    case 'transfer_in':
    case 'transfer_out':
      return 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300'
    default:
      return 'border-border bg-muted text-muted-foreground'
  }
}

export const cashLedgerColumns = (
  actions: CashLedgerActions,
): ColumnDef<CashTransaction, any>[] => {
  return [
    sortableColumn<CashTransaction>('transacted_at', 'Waktu & Nomor', {
      cell: ({ row }) =>
        h('div', { class: 'flex flex-col gap-0.5' }, [
          h(
            'span',
            { class: 'text-xs font-semibold tracking-tight text-foreground tabular-nums' },
            row.original.transaction_number,
          ),
          h(
            'span',
            { class: 'text-[11px] text-muted-foreground tabular-nums' },
            row.original.transacted_at ? formatDateTime(row.original.transacted_at) : '-',
          ),
        ]),
    }),

    plainColumn<CashTransaction>('account', 'Akun Kas / Bank', (r) => r.account?.name ?? '-', {
      cell: ({ row }) =>
        h('div', { class: 'flex flex-col gap-0.5' }, [
          h('span', { class: 'text-xs font-medium text-foreground' }, row.original.account?.name ?? '-'),
          row.original.counterparty_account
            ? h(
                'span',
                { class: 'text-[11px] text-muted-foreground' },
                `${row.original.direction === 'out' ? '→' : '←'} ${row.original.counterparty_account.name}`,
              )
            : row.original.reference_number
              ? h(
                  'span',
                  { class: 'text-[11px] text-muted-foreground tabular-nums' },
                  `Ref: ${row.original.reference_number}`,
                )
              : null,
        ]),
    }),

    plainColumn<CashTransaction>('transaction_type', 'Jenis & Keterangan', (r) => r.transaction_type_label, {
      cell: ({ row }) =>
        h('div', { class: 'flex flex-col gap-1 max-w-[280px]' }, [
          h('div', { class: 'flex items-center gap-1.5 flex-wrap' }, [
            h(
              Badge,
              {
                variant: 'outline',
                class: `w-fit text-[10px] font-medium ${typeBadgeClass(row.original.transaction_type)}`,
              },
              () => row.original.transaction_type_label,
            ),
            row.original.category
              ? h('span', { class: 'text-[11px] text-muted-foreground' }, row.original.category)
              : null,
          ]),
          row.original.description
            ? h(
                'span',
                {
                  class: 'truncate text-[11px] text-muted-foreground',
                  title: row.original.description,
                },
                row.original.description,
              )
            : null,
        ]),
    }),

    sortableColumn<CashTransaction>('amount', 'Nominal', {
      cell: ({ row }) => {
        const isIn = row.original.direction === 'in'
        const isVoided = row.original.status === 'voided'
        return h(
          'span',
          {
            class: isVoided
              ? 'text-xs font-medium text-muted-foreground line-through tabular-nums'
              : isIn
                ? 'text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums'
                : 'text-xs font-semibold text-rose-600 dark:text-rose-400 tabular-nums',
          },
          `${isIn ? '+' : '-'}${formatRupiah(row.original.amount)}`,
        )
      },
    }),

    plainColumn<CashTransaction>('balance_after', 'Saldo Akhir', (r) => String(r.balance_after), {
      cell: ({ row }) =>
        h(
          'span',
          { class: 'text-xs font-medium text-foreground tabular-nums' },
          formatRupiah(row.original.balance_after),
        ),
    }),

    plainColumn<CashTransaction>('status', 'Status', (r) => r.status, {
      cell: ({ row }) => {
        const isVoided = row.original.status === 'voided'
        const canVoid = !isVoided && !row.original.is_system_managed
        return h('div', { class: 'flex items-center gap-2' }, [
          h(
            Badge,
            {
              variant: isVoided ? 'destructive' : 'outline',
              class: isVoided
                ? 'text-[10px]'
                : 'text-[10px] border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
            },
            () => (isVoided ? 'Void' : 'Posted'),
          ),
          h(
            Button,
            {
              variant: 'ghost',
              size: 'sm',
              class: 'h-6 px-2 text-[11px] text-primary hover:text-primary',
              onClick: () => actions.onPrint(row.original),
            },
            () => 'PDF',
          ),
          canVoid
            ? h(
                Button,
                {
                  variant: 'ghost',
                  size: 'sm',
                  class: 'h-6 px-2 text-[11px] text-rose-600 hover:text-rose-700',
                  onClick: () => actions.onVoid(row.original),
                },
                () => 'Void',
              )
            : null,
        ])
      },
    }),
  ]
}
