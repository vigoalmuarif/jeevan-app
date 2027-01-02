import { h } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import { Badge } from '@/components/ui/badge'
import { actionColumn, plainColumn, sortableColumn } from '@/lib/data-table-column'
import DataTableCashCategoryAction from '../pages/DataTableCashCategoryAction.vue'
import type { CashCategory } from '../types/finance-reporting.types'

type CashCategoryActions = {
  onEdit: (row: CashCategory) => void
  onToggleActive: (row: CashCategory) => void
  onDelete: (row: CashCategory) => void
}

export const cashCategoryColumns = (
  actions: CashCategoryActions,
): ColumnDef<CashCategory, any>[] => {
  return [
    sortableColumn<CashCategory>('name', 'Nama Kategori', {
      cell: ({ row }) =>
        h('div', { class: 'flex flex-col gap-0.5' }, [
          h(
            'span',
            { class: 'text-sm font-medium text-foreground' },
            row.original.name,
          ),
          row.original.description
            ? h('span', { class: 'text-xs text-muted-foreground' }, row.original.description)
            : null,
        ]),
    }),

    sortableColumn<CashCategory>('code', 'Kode Internal', {
      cell: ({ row }) =>
        h(
          'span',
          { class: 'text-xs font-medium tracking-tight text-muted-foreground tabular-nums' },
          row.original.code || '—',
        ),
    }),

    sortableColumn<CashCategory>('external_account_code', 'Kode Akun (COA)', {
      cell: ({ row }) =>
        h(
          Badge,
          {
            variant: 'outline',
            class: 'text-xs font-sans tracking-tight tabular-nums',
          },
          () => row.original.external_account_code || 'Belum diatur',
        ),
    }),

    plainColumn<CashCategory>('direction', 'Arah', (r) => r.direction, {
      cell: ({ row }) =>
        h(
          Badge,
          {
            variant: 'outline',
            class:
              row.original.direction === 'out'
                ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs',
          },
          () => (row.original.direction === 'out' ? 'Kas Keluar' : 'Kas Masuk'),
        ),
    }),

    plainColumn<CashCategory>('classification', 'Klasifikasi Laba Rugi', (r) => r.classification_label, {
      cell: ({ row }) =>
        h(
          Badge,
          {
            variant: row.original.affects_profit_loss ? 'secondary' : 'outline',
            class: 'text-xs',
          },
          () => row.original.classification_label,
        ),
    }),

    plainColumn<CashCategory>('is_active', 'Status', (r) => (r.is_active ? 'Aktif' : 'Nonaktif'), {
      cell: ({ row }) =>
        h(
          Badge,
          {
            variant: row.original.is_active ? 'default' : 'outline',
            class: 'text-xs',
          },
          () => (row.original.is_active ? 'Aktif' : 'Nonaktif'),
        ),
    }),

    actionColumn<CashCategory>(DataTableCashCategoryAction, {
      onEdit: (row: CashCategory) => actions.onEdit(row),
      onToggleActive: (row: CashCategory) => actions.onToggleActive(row),
      onDelete: (row: CashCategory) => actions.onDelete(row),
    }),
  ]
}
