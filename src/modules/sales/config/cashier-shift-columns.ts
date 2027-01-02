import { h } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import { Badge } from '@/components/ui/badge'
import { actionColumn, plainColumn, sortableColumn } from '@/lib/data-table-column'
import type { CashierShift, CashMovementType } from '../types/sales.types'
import { formatDateTime, formatRupiah } from '../utils/format'
import DataTableCashierShiftAction from '../pages/shift/DataTableCashierShiftAction.vue'

type CashierShiftActions = {
  onMovement: (payload: { shift: CashierShift; type: CashMovementType }) => void
  onClose: (shift: CashierShift) => void
}

export const cashierShiftColumns = (
  action: CashierShiftActions,
): ColumnDef<CashierShift, any>[] => {
  return [
    sortableColumn<CashierShift>('shift_number', 'No. Shift', {
      cell: ({ row }) =>
        h('span', { class: 'font-mono text-xs font-semibold text-foreground' }, row.original.shift_number),
    }),

    plainColumn<CashierShift>('branch', 'Cabang & Kasir', (r) => r.branch?.name ?? '-', {
      cell: ({ row }) =>
        h('div', { class: 'flex flex-col' }, [
          h('span', { class: 'text-xs font-medium text-foreground' }, row.original.branch?.name ?? '-'),
          h(
            'span',
            { class: 'text-[11px] text-muted-foreground truncate max-w-[160px]' },
            row.original.user?.name ?? '-',
          ),
        ]),
    }),

    sortableColumn<CashierShift>('opened_at', 'Waktu Buka / Tutup', {
      cell: ({ row }) =>
        h('div', { class: 'flex flex-col gap-0.5 text-xs text-muted-foreground tabular-nums' }, [
          h('span', `Buka: ${formatDateTime(row.original.opened_at)}`),
          row.original.closed_at
            ? h('span', { class: 'text-[11px]' }, `Tutup: ${formatDateTime(row.original.closed_at)}`)
            : null,
        ]),
    }),

    sortableColumn<CashierShift>('opening_cash', 'Modal Awal', {
      cell: ({ row }) =>
        h(
          'span',
          { class: 'text-xs font-medium tabular-nums text-foreground' },
          formatRupiah(row.original.opening_cash),
        ),
    }),

    plainColumn<CashierShift>('expected_cash', 'Expected / Aktual', (r) => r.expected_cash ?? 0, {
      cell: ({ row }) => {
        if (row.original.status !== 'closed') {
          return h('span', { class: 'text-xs text-muted-foreground' }, '—')
        }
        return h('div', { class: 'flex flex-col tabular-nums' }, [
          h('span', { class: 'text-xs font-medium text-foreground' }, `Exp: ${formatRupiah(row.original.expected_cash)}`),
          h('span', { class: 'text-[11px] text-muted-foreground' }, `Akt: ${formatRupiah(row.original.actual_cash)}`),
        ])
      },
    }),

    sortableColumn<CashierShift>('variance', 'Selisih', {
      cell: ({ row }) => {
        const variance = row.original.variance
        if (variance === null || variance === undefined) {
          return h('span', { class: 'text-xs text-muted-foreground' }, '—')
        }
        const cls =
          variance === 0
            ? 'text-emerald-600 dark:text-emerald-400'
            : variance > 0
              ? 'text-blue-600 dark:text-blue-400'
              : 'text-destructive'
        return h(
          'span',
          { class: `text-xs font-semibold tabular-nums ${cls}` },
          `${variance >= 0 ? '+' : ''}${formatRupiah(variance)}`,
        )
      },
    }),

    plainColumn<CashierShift>('status', 'Status', (r) => r.status, {
      cell: ({ row }) => {
        const isOpen = row.original.status === 'open'
        return h(
          Badge,
          {
            variant: isOpen ? 'default' : 'secondary',
            class: isOpen
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 border-emerald-500/25'
              : '',
          },
          () => row.original.status_label,
        )
      },
    }),

    actionColumn<CashierShift>(DataTableCashierShiftAction, {
      onMovement: (payload: any) => action.onMovement(payload),
      onClose: (shift: CashierShift) => action.onClose(shift),
    }),
  ]
}
