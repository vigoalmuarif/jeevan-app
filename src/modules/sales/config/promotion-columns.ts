import { h } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import { Badge } from '@/components/ui/badge'
import { actionColumn, plainColumn, sortableColumn } from '@/lib/data-table-column'
import type { Promotion } from '../types/promotion.types'
import { formatRupiah } from '../utils/format'
import DataTablePromotionAction from '../pages/promotion/DataTablePromotionAction.vue'

interface PromotionActions {
  onEdit: (row: Promotion) => void
  onToggleActive: (row: Promotion) => void
  onDelete: (row: Promotion) => void
}

const DAY_LABELS: Record<number, string> = {
  1: 'Sen',
  2: 'Sel',
  3: 'Rab',
  4: 'Kam',
  5: 'Jum',
  6: 'Sab',
  7: 'Min',
}

function summarizeBenefit(p: Promotion): string {
  if (p.promo_type === 'bxgy') {
    const buy = p.rules?.buy_qty ?? 1
    const get = p.rules?.get_qty ?? 1
    const pct = p.rules?.get_discount_percent ?? 100
    return pct >= 100 ? `Beli ${buy} Gratis ${get}` : `Beli ${buy} Diskon ${pct}% (${get} item)`
  }
  if (p.promo_type === 'mix_match') {
    const qty = p.rules?.bundle_qty ?? 2
    const price = p.rules?.bundle_price ?? 0
    return `${qty} item seharga ${formatRupiah(price)}`
  }
  const val = p.discount_type === 'fixed' ? formatRupiah(p.discount_value) : `${p.discount_value}%`
  if (p.min_order_amount && p.min_order_amount > 0) {
    return `Potongan ${val} · Min. ${formatRupiah(p.min_order_amount)}`
  }
  return `Potongan ${val}`
}

function summarizeSchedule(p: Promotion): string {
  const parts: string[] = []
  if (p.active_days && p.active_days.length > 0 && p.active_days.length < 7) {
    parts.push(p.active_days.map((d) => DAY_LABELS[d] ?? String(d)).join(', '))
  }
  if (p.active_time_start && p.active_time_end) {
    parts.push(`${p.active_time_start}–${p.active_time_end}`)
  }
  if (parts.length === 0) {
    if (p.starts_at || p.ends_at) {
      const start = p.starts_at ? p.starts_at.slice(0, 10) : 'Sekarang'
      const end = p.ends_at ? p.ends_at.slice(0, 10) : 'Seterusnya'
      return `${start} s.d. ${end}`
    }
    return 'Setiap saat'
  }
  return parts.join(' · ')
}

export const promotionColumns = (
  actions: PromotionActions,
): ColumnDef<Promotion, unknown>[] => [
  sortableColumn<Promotion>('name', 'Promo & Kode', {
    cell: ({ row }) =>
      h('div', { class: 'flex flex-col gap-0.5' }, [
        h('div', { class: 'flex items-center gap-2 flex-wrap' }, [
          h('span', { class: 'font-sans text-xs font-semibold tracking-tight text-foreground' }, row.original.name),
          h(
            Badge,
            { variant: 'outline', class: 'text-[10px] font-sans font-semibold tracking-tight tabular-nums' },
            () => row.original.code,
          ),
        ]),
        h('span', { class: 'text-[11px] text-muted-foreground tabular-nums' }, summarizeBenefit(row.original)),
      ]),
  }),

  plainColumn<Promotion>('promo_type', 'Mekanisme', (r) => r.promo_type_label, {
    cell: ({ row }) =>
      h('div', { class: 'flex flex-col gap-1' }, [
        h(Badge, { variant: 'secondary', class: 'w-fit text-[11px]' }, () => row.original.promo_type_label),
        h(
          'span',
          { class: 'text-[11px] text-muted-foreground' },
          `${row.original.stacking_mode_label} · Prioritas ${row.original.priority}`,
        ),
      ]),
  }),

  plainColumn<Promotion>('schedule', 'Jadwal & Kuota', () => '', {
    cell: ({ row }) => {
      const p = row.original
      const quotaText = p.max_uses_total
        ? `Kuota ${p.used_count} / ${p.max_uses_total}`
        : `Terpakai ${p.used_count}x`
      return h('div', { class: 'flex flex-col gap-0.5' }, [
        h('span', { class: 'text-xs text-foreground tabular-nums' }, summarizeSchedule(p)),
        h('span', { class: 'text-[11px] text-muted-foreground tabular-nums' }, quotaText),
      ])
    },
  }),

  plainColumn<Promotion>('schedule_status', 'Status', (r) => r.schedule_status, {
    cell: ({ row }) => {
      const st = row.original.schedule_status
      const map: Record<string, { label: string; cls: string }> = {
        running: {
          label: 'Berjalan',
          cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/25',
        },
        scheduled: {
          label: 'Terjadwal',
          cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-400 border-sky-500/25',
        },
        expired: {
          label: 'Berakhir',
          cls: 'bg-muted text-muted-foreground border-border',
        },
        exhausted: {
          label: 'Kuota Habis',
          cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25',
        },
        inactive: {
          label: 'Nonaktif',
          cls: 'bg-muted text-muted-foreground border-border',
        },
      }
      const meta = map[st] ?? map.inactive!
      return h(Badge, { variant: 'outline', class: `text-[11px] ${meta.cls}` }, () => meta.label)
    },
  }),

  actionColumn<Promotion>(DataTablePromotionAction, {
    onEdit: (val) => actions.onEdit(val),
    onToggleActive: (val) => actions.onToggleActive(val),
    onDelete: (val) => actions.onDelete(val),
  }),
]
