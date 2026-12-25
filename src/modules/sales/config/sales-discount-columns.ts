import { h } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import { Badge } from '@/components/ui/badge'
import { actionColumn, plainColumn, sortableColumn } from '@/lib/data-table-column'
import type { SalesDiscount } from '../types/sales.types'
import { formatRupiah } from '../utils/format'
import DataTableSalesDiscountAction from '../pages/discount/DataTableSalesDiscountAction.vue'

interface SalesDiscountActions {
  onEdit: (row: SalesDiscount) => void
  onToggleActive: (row: SalesDiscount) => void
  onDelete: (row: SalesDiscount) => void
}

export const salesDiscountColumns = (
  actions: SalesDiscountActions,
): ColumnDef<SalesDiscount, unknown>[] => [
  sortableColumn<SalesDiscount>('code', 'Kode & Nama', {
    cell: ({ row }) =>
      h('div', { class: 'flex flex-col gap-0.5' }, [
        h('div', { class: 'flex items-center gap-2' }, [
          h(
            'span',
            { class: 'font-sans text-xs font-semibold tracking-tight text-foreground' },
            row.original.name,
          ),
          h(
            Badge,
            { variant: 'outline', class: 'text-[10px] font-sans font-semibold tracking-tight tabular-nums' },
            () => row.original.code,
          ),
        ]),
        row.original.description
          ? h(
              'span',
              { class: 'text-[11px] text-muted-foreground line-clamp-1 max-w-[260px]' },
              row.original.description,
            )
          : null,
      ]),
  }),

  plainColumn<SalesDiscount>('scope', 'Cakupan', (r) => r.scope_label, {
    cell: ({ row }) => {
      const scope = row.original.scope
      const variant = scope === 'both' ? 'secondary' : 'outline'
      return h('div', { class: 'flex flex-col gap-1' }, [
        h(Badge, { variant, class: 'w-fit text-[11px]' }, () => row.original.scope_label),
        h(
          'span',
          { class: 'text-[11px] text-muted-foreground' },
          row.original.branch_ids && row.original.branch_ids.length > 0
            ? `${row.original.branch_ids.length} cabang terpilih`
            : 'Semua cabang',
        ),
      ])
    },
  }),

  sortableColumn<SalesDiscount>('discount_value', 'Nilai Potongan', {
    cell: ({ row }) => {
      const d = row.original
      const primaryValue =
        d.discount_type === 'percentage'
          ? `${d.discount_value}%`
          : formatRupiah(d.discount_value)

      const hints: string[] = []
      if (d.discount_type === 'percentage' && d.max_discount_amount) {
        hints.push(`Maks ${formatRupiah(d.max_discount_amount)}`)
      }
      if (d.min_order_amount && d.min_order_amount > 0) {
        hints.push(`Min. belanja ${formatRupiah(d.min_order_amount)}`)
      }

      return h('div', { class: 'flex flex-col gap-0.5' }, [
        h('span', { class: 'text-xs font-semibold tabular-nums text-foreground' }, primaryValue),
        hints.length > 0
          ? h('span', { class: 'text-[11px] text-muted-foreground tabular-nums' }, hints.join(' · '))
          : null,
      ])
    },
  }),

  plainColumn<SalesDiscount>('guardrail', 'Kebijakan Kasir', () => '', {
    cell: ({ row }) => {
      const badges = []
      if (row.original.requires_pin) {
        badges.push(
          h(
            Badge,
            {
              variant: 'outline',
              class: 'text-[10px] border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300',
            },
            () => 'Wajib PIN',
          ),
        )
      }
      if (row.original.requires_reason) {
        badges.push(
          h(
            Badge,
            {
              variant: 'outline',
              class: 'text-[10px] border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300',
            },
            () => 'Wajib Alasan',
          ),
        )
      }
      if (badges.length === 0) {
        return h('span', { class: 'text-xs text-muted-foreground' }, 'Langsung dipakai')
      }
      return h('div', { class: 'flex flex-wrap gap-1' }, badges)
    },
  }),

  plainColumn<SalesDiscount>('is_active', 'Status', (r) => (r.is_active ? 'Aktif' : 'Nonaktif'), {
    cell: ({ row }) =>
      h(
        Badge,
        {
          variant: row.original.is_active ? 'default' : 'secondary',
          class: row.original.is_active
            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 border-emerald-500/25'
            : 'text-muted-foreground',
        },
        () => (row.original.is_active ? 'Aktif' : 'Nonaktif'),
      ),
  }),

  actionColumn<SalesDiscount>(DataTableSalesDiscountAction, {
    onEdit: (val) => actions.onEdit(val),
    onToggleActive: (val) => actions.onToggleActive(val),
    onDelete: (val) => actions.onDelete(val),
  }),
]
