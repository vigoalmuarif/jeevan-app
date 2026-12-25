import { h } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import { Badge } from '@/components/ui/badge'
import { formatRupiah } from '../utils/format'
import type { Voucher } from '../types/voucher.types'
import DataTableVoucherAction from '../pages/voucher/DataTableVoucherAction.vue'

interface VoucherColumnsCallbacks {
  onManageCodes: (row: Voucher) => void
  onEdit: (row: Voucher) => void
  onToggleActive: (row: Voucher) => void
  onDelete: (row: Voucher) => void
}

function formatDateShort(iso: string | null): string {
  if (!iso) return 'Tanpa batas'
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso))
}

function formatVoucherBenefit(v: Voucher): string {
  const val =
    v.discount_type === 'percentage'
      ? `${Number(Number(v.discount_value).toFixed(2))}%`
      : formatRupiah(v.discount_value)
  const cap = v.max_discount_amount ? ` (maks. ${formatRupiah(v.max_discount_amount)})` : ''
  const target = v.promo_type === 'item_discount' ? 'Produk' : 'Total Nota'
  return `${target} ${val}${cap}`
}

export function voucherColumns(callbacks: VoucherColumnsCallbacks): ColumnDef<Voucher>[] {
  return [
    {
      accessorKey: 'name',
      header: 'Voucher',
      cell: ({ row }) => {
        const v = row.original
        const codeLabel =
          v.code_type === 'public_single'
            ? v.public_code || '-'
            : `${v.code_prefix || 'VCR'}-XXXXXX (${v.total_codes_count} kode)`
        return h('div', { class: 'min-w-[200px] space-y-0.5' }, [
          h('div', { class: 'flex items-center gap-1.5 flex-wrap' }, [
            h(
              Badge,
              { variant: v.code_type === 'public_single' ? 'secondary' : 'outline', class: 'text-[10px] font-semibold tracking-tight' },
              () => codeLabel,
            ),
            h('span', { class: 'font-medium text-sm text-foreground' }, v.name),
          ]),
          v.description
            ? h('p', { class: 'text-xs text-muted-foreground line-clamp-1' }, v.description)
            : null,
        ])
      },
    },
    {
      accessorKey: 'code_type',
      header: 'Jenis Kode',
      cell: ({ row }) =>
        h(
          Badge,
          { variant: 'outline', class: 'text-[11px] font-normal' },
          () => row.original.code_type_label,
        ),
    },
    {
      id: 'benefit',
      header: 'Potongan',
      cell: ({ row }) => {
        const v = row.original
        const minText = v.min_order_amount ? `Min. belanja ${formatRupiah(v.min_order_amount)}` : null
        return h('div', { class: 'space-y-0.5 tabular-nums' }, [
          h('p', { class: 'text-xs font-medium text-foreground' }, formatVoucherBenefit(v)),
          minText ? h('p', { class: 'text-[11px] text-muted-foreground' }, minText) : null,
        ])
      },
    },
    {
      id: 'quota',
      header: 'Pemakaian',
      cell: ({ row }) => {
        const v = row.original
        if (v.code_type === 'unique_batch') {
          return h('div', { class: 'text-xs tabular-nums space-y-0.5' }, [
            h('p', { class: 'font-medium text-foreground' }, `${v.redeemed_codes_count} / ${v.total_codes_count} terpakai`),
            h('p', { class: 'text-[11px] text-muted-foreground' }, `${v.available_codes_count} kode tersedia`),
          ])
        }
        return h(
          'span',
          { class: 'text-xs tabular-nums font-medium text-foreground' },
          v.total_quota ? `${v.used_count} / ${v.total_quota}` : `${v.used_count} / Bebas`,
        )
      },
    },
    {
      id: 'period',
      header: 'Masa Berlaku',
      cell: ({ row }) => {
        const v = row.original
        if (!v.starts_at && !v.ends_at) {
          return h('span', { class: 'text-xs text-muted-foreground' }, 'Selalu berlaku')
        }
        return h(
          'span',
          { class: 'text-xs text-muted-foreground tabular-nums' },
          `${formatDateShort(v.starts_at)} – ${formatDateShort(v.ends_at)}`,
        )
      },
    },
    {
      accessorKey: 'schedule_status',
      header: 'Status',
      cell: ({ row }) => {
        const s = row.original.schedule_status
        const map: Record<string, { label: string; cls: string }> = {
          running: { label: 'Berjalan', cls: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' },
          scheduled: { label: 'Terjadwal', cls: 'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300' },
          expired: { label: 'Berakhir', cls: 'border-muted-foreground/30 bg-muted text-muted-foreground' },
          exhausted: { label: 'Habis', cls: 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300' },
          inactive: { label: 'Nonaktif', cls: 'border-border bg-muted/60 text-muted-foreground' },
        }
        const cfg = map[s] ?? map.inactive!
        return h(Badge, { variant: 'outline', class: `text-[11px] font-medium ${cfg.cls}` }, () => cfg.label)
      },
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) =>
        h(DataTableVoucherAction, {
          row: row.original,
          onManageCodes: callbacks.onManageCodes,
          onEdit: callbacks.onEdit,
          onToggleActive: callbacks.onToggleActive,
          onDelete: callbacks.onDelete,
        }),
    },
  ]
}
