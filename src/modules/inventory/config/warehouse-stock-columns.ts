import { h } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import { ArrowRightLeft, Eye, SlidersHorizontal } from '@lucide/vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { plainColumn, sortableColumn } from '@/lib/data-table-column'
import type {
  StockHealthStatus,
  WarehouseRole,
  WarehouseStockConsolidatedItem,
  WarehouseStockListItem,
} from '@/core/types/warehouse-stock.types'

const quantityFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })
const currencyFormat = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})
const dateTimeFormat = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium',
  timeStyle: 'short',
})

const DEFAULT_PRODUCT_TYPE_META = {
  label: 'Produk Jadi',
  className: 'bg-blue-500/10 text-blue-700 border-blue-300/50 dark:text-blue-300',
}

const PRODUCT_TYPE_META: Record<string, { label: string; className: string }> = {
  product: DEFAULT_PRODUCT_TYPE_META,
  raw_material: {
    label: 'Bahan Baku',
    className: 'bg-amber-500/10 text-amber-700 border-amber-300/50 dark:text-amber-300',
  },
  semi_finished: {
    label: 'Setengah Jadi',
    className: 'bg-purple-500/10 text-purple-700 border-purple-300/50 dark:text-purple-300',
  },
}

export const WAREHOUSE_ROLE_META: Record<WarehouseRole, { label: string; shortLabel: string; className: string }> = {
  pos_primary: {
    label: 'Etalase / Outlet (POS)',
    shortLabel: 'Etalase (POS)',
    className: 'bg-emerald-500/10 text-emerald-700 border-emerald-300/50 dark:text-emerald-300',
  },
  backroom: {
    label: 'Gudang Cabang',
    shortLabel: 'Gudang Cabang',
    className: 'bg-slate-500/10 text-slate-700 border-slate-300/60 dark:text-slate-300',
  },
  distribution_center: {
    label: 'Gudang Pusat (DC)',
    shortLabel: 'Pusat (DC)',
    className: 'bg-violet-500/10 text-violet-700 border-violet-300/50 dark:text-violet-300',
  },
}

const STOCK_STATUS_META: Record<StockHealthStatus, { label: string; className: string }> = {
  in_stock: {
    label: 'Aman',
    className: 'bg-emerald-500/10 text-emerald-700 border-emerald-300/50 dark:text-emerald-300',
  },
  low_stock: {
    label: 'Menipis',
    className: 'bg-amber-500/10 text-amber-700 border-amber-300/50 dark:text-amber-300',
  },
  out_of_stock: {
    label: 'Habis',
    className: 'bg-rose-500/10 text-rose-700 border-rose-300/50 dark:text-rose-300',
  },
  negative: {
    label: 'Negatif',
    className: 'bg-destructive/15 text-destructive border-destructive/40 font-semibold',
  },
  overstock: {
    label: 'Overstock',
    className: 'bg-sky-500/10 text-sky-700 border-sky-300/50 dark:text-sky-300',
  },
  unstocked: {
    label: 'Belum Pernah Masuk',
    className: 'bg-muted/60 text-muted-foreground border-dashed border-muted-foreground/40',
  },
}

export interface WarehouseStockColumnOptions {
  canViewCost: boolean
  canEditThreshold: boolean
  canQuickRestock: boolean
  hasSiblingInBranch: (row: WarehouseStockListItem) => boolean
  onOpenDetail: (row: WarehouseStockListItem) => void
  onEditThreshold: (row: WarehouseStockListItem) => void
  onQuickRestock: (row: WarehouseStockListItem) => void
}

export function createWarehouseStockColumns(
  options: WarehouseStockColumnOptions,
): ColumnDef<WarehouseStockListItem, any>[] {
  const columns: ColumnDef<WarehouseStockListItem, any>[] = [
    sortableColumn<WarehouseStockListItem>('product_name', 'Produk / Bahan', {
      cell: ({ row }) => {
        const item = row.original
        const isUnstocked = item.id === null || item.is_unstocked
        return h('div', { class: 'flex flex-col gap-0.5 min-w-[180px]' }, [
          h('div', { class: 'flex items-center gap-1.5 flex-wrap' }, [
            isUnstocked
              ? h('span', { class: 'font-medium text-foreground' }, item.product_name)
              : h(
                  'button',
                  {
                    type: 'button',
                    class: 'text-left font-medium text-foreground hover:text-primary hover:underline cursor-pointer',
                    onClick: () => options.onOpenDetail(item),
                  },
                  item.product_name,
                ),
            !item.is_product_active
              ? h(Badge, { variant: 'outline', class: 'text-[10px] px-1.5 py-0 text-muted-foreground' }, () => 'Nonaktif')
              : null,
          ]),
          h('div', { class: 'text-xs text-muted-foreground flex items-center gap-1.5' }, [
            h('span', { class: 'font-mono' }, item.sku),
            item.variant_name
              ? h('span', {}, `· ${item.variant_name}`)
              : null,
          ]),
        ])
      },
    }),

    plainColumn<WarehouseStockListItem>('product_type', 'Jenis', row => row.product_type, {
      cell: ({ row }) => {
        const meta = PRODUCT_TYPE_META[row.original.product_type] ?? DEFAULT_PRODUCT_TYPE_META
        return h(Badge, { variant: 'outline', class: `text-[11px] font-medium whitespace-nowrap ${meta.className}` }, () => meta.label)
      },
    }),

    sortableColumn<WarehouseStockListItem>('warehouse_name', 'Lokasi & Cabang', {
      cell: ({ row }) => {
        const item = row.original
        const role: WarehouseRole = item.warehouse_role ?? (item.branches?.length ? 'backroom' : 'distribution_center')
        const roleMeta = WAREHOUSE_ROLE_META[role] ?? WAREHOUSE_ROLE_META.backroom
        const branches = item.branches ?? []
        const branchLabel = branches.length === 0
          ? 'Gudang Pusat / Independen'
          : branches.length === 1
            ? branches[0]!.name
            : `${branches[0]!.name} (+${branches.length - 1} cabang)`

        return h('div', { class: 'flex flex-col gap-0.5 min-w-[185px]' }, [
          h('div', { class: 'flex items-center gap-1.5 flex-wrap' }, [
            h('span', { class: 'font-medium text-foreground' }, item.warehouse_name),
            h(Badge, { variant: 'outline', class: `text-[10px] px-1.5 py-0 whitespace-nowrap ${roleMeta.className}` }, () => roleMeta.label),
            !item.is_warehouse_active
              ? h(Badge, { variant: 'outline', class: 'text-[10px] px-1.5 py-0 text-muted-foreground' }, () => 'Nonaktif')
              : null,
          ]),
          h('span', { class: 'text-xs text-muted-foreground' }, branchLabel),
        ])
      },
    }),

    sortableColumn<WarehouseStockListItem>('quantity', 'On Hand', {
      cell: ({ row }) => {
        const item = row.original
        const unit = item.base_unit_code || item.base_unit_name || ''
        const qtyClass = item.quantity < 0
          ? 'text-destructive font-semibold'
          : item.quantity === 0
            ? 'text-muted-foreground font-medium'
            : 'text-foreground font-semibold'

        return h('div', { class: 'text-right font-mono tabular-nums whitespace-nowrap' }, [
          h('span', { class: qtyClass }, `${quantityFormat.format(item.quantity)}`),
          unit ? h('span', { class: 'ml-1 text-xs text-muted-foreground font-sans' }, unit) : null,
        ])
      },
    }),

    plainColumn<WarehouseStockListItem>(
      'incoming',
      'In-Transit / On Order',
      row => row.in_transit_quantity + row.on_order_quantity,
      {
        cell: ({ row }) => {
          const item = row.original
          const unit = item.base_unit_code || item.base_unit_name || ''
          const hasTransit = item.in_transit_quantity > 0
          const hasOrder = item.on_order_quantity > 0

          if (!hasTransit && !hasOrder) {
            return h('span', { class: 'text-xs text-muted-foreground' }, '—')
          }

          return h('div', { class: 'flex flex-col gap-0.5 text-xs whitespace-nowrap' }, [
            hasTransit
              ? h('span', { class: 'text-sky-700 dark:text-sky-300 font-mono' }, `Transit +${quantityFormat.format(item.in_transit_quantity)} ${unit}`)
              : null,
            hasOrder
              ? h('span', { class: 'text-indigo-700 dark:text-indigo-300 font-mono' }, `PO +${quantityFormat.format(item.on_order_quantity)} ${unit}`)
              : null,
          ])
        },
      },
    ),

    plainColumn<WarehouseStockListItem>(
      'threshold',
      'Min / Max',
      row => row.min_quantity,
      {
        cell: ({ row }) => {
          const item = row.original
          if (item.min_quantity === null && item.max_quantity === null) {
            return h('span', { class: 'text-xs text-muted-foreground' }, 'Belum diatur')
          }

          const minText = item.min_quantity !== null ? quantityFormat.format(item.min_quantity) : '—'
          const maxText = item.max_quantity !== null ? quantityFormat.format(item.max_quantity) : '—'

          return h('div', { class: 'flex flex-col text-xs font-mono tabular-nums whitespace-nowrap' }, [
            h('span', { class: 'text-foreground' }, `${minText} / ${maxText}`),
            item.min_quantity_source === 'product'
              ? h('span', { class: 'text-[10px] text-muted-foreground font-sans' }, 'Default produk')
              : null,
          ])
        },
      },
    ),

    plainColumn<WarehouseStockListItem>('stock_status', 'Status', row => row.stock_status, {
      cell: ({ row }) => {
        const meta = STOCK_STATUS_META[row.original.stock_status] ?? STOCK_STATUS_META.in_stock
        return h(Badge, { variant: 'outline', class: `text-[11px] whitespace-nowrap ${meta.className}` }, () => meta.label)
      },
    }),
  ]

  if (options.canViewCost) {
    columns.push(
      sortableColumn<WarehouseStockListItem>('avg_cost', 'HPP Rata-rata', {
        cell: ({ row }) => {
          const val = row.original.avg_cost
          if (val === null || val === undefined) {
            return h('span', { class: 'text-xs text-muted-foreground' }, '—')
          }
          return h('span', { class: 'block text-right font-mono text-xs tabular-nums whitespace-nowrap' }, currencyFormat.format(val))
        },
      }),
      sortableColumn<WarehouseStockListItem>('stock_value', 'Nilai Persediaan', {
        cell: ({ row }) => {
          const val = row.original.stock_value
          if (val === null || val === undefined) {
            return h('span', { class: 'text-xs text-muted-foreground' }, '—')
          }
          return h('span', { class: 'block text-right font-mono text-xs font-medium tabular-nums whitespace-nowrap' }, currencyFormat.format(val))
        },
      }),
    )
  }

  columns.push(
    sortableColumn<WarehouseStockListItem>('last_mutated_at', 'Mutasi Terakhir', {
      cell: ({ row }) => {
        const raw = row.original.last_mutated_at
        if (!raw) {
          return h(
            'span',
            { class: 'text-xs text-muted-foreground italic' },
            row.original.id === null ? 'Belum pernah' : '—',
          )
        }
        return h('span', { class: 'text-xs text-muted-foreground whitespace-nowrap' }, dateTimeFormat.format(new Date(raw)))
      },
    }),
    plainColumn<WarehouseStockListItem>('actions', 'Aksi', row => row.row_key ?? row.id, {
      enableHiding: false,
      cell: ({ row }) => {
        const item = row.original
        const isUnstocked = item.id === null || item.is_unstocked
        const allowQuick = !isUnstocked && options.canQuickRestock && options.hasSiblingInBranch(item)

        return h('div', { class: 'flex items-center justify-end gap-1' }, [
          allowQuick
            ? h(
                Button,
                {
                  variant: 'ghost',
                  size: 'icon',
                  class: 'size-8 text-primary hover:text-primary',
                  title: 'Isi ulang cepat dalam cabang (Gudang Cabang ↔ Stok Outlet (POS))',
                  onClick: () => options.onQuickRestock(item),
                },
                () => h(ArrowRightLeft, { class: 'size-4' }),
              )
            : null,
          !isUnstocked
            ? h(
                Button,
                {
                  variant: 'ghost',
                  size: 'icon',
                  class: 'size-8',
                  title: 'Lihat detail stok & kartu stok',
                  onClick: () => options.onOpenDetail(item),
                },
                () => h(Eye, { class: 'size-4' }),
              )
            : null,
          options.canEditThreshold
            ? h(
                Button,
                {
                  variant: 'ghost',
                  size: 'icon',
                  class: 'size-8',
                  title: 'Atur batas Min/Max stok',
                  onClick: () => options.onEditThreshold(item),
                },
                () => h(SlidersHorizontal, { class: 'size-4' }),
              )
            : null,
        ])
      },
    }),
  )

  return columns
}

export interface ConsolidatedStockColumnOptions {
  canViewCost: boolean
  onOpenWarehouseDetail: (warehouseStockId: number) => void
}

export function createConsolidatedStockColumns(
  options: ConsolidatedStockColumnOptions,
): ColumnDef<WarehouseStockConsolidatedItem, any>[] {
  const columns: ColumnDef<WarehouseStockConsolidatedItem, any>[] = [
    sortableColumn<WarehouseStockConsolidatedItem>('product_name', 'Produk / Bahan', {
      cell: ({ row }) => {
        const item = row.original
        return h('div', { class: 'flex flex-col gap-0.5 min-w-[180px]' }, [
          h('div', { class: 'flex items-center gap-1.5 flex-wrap' }, [
            h('span', { class: 'font-medium text-foreground' }, item.product_name),
            !item.is_product_active
              ? h(Badge, { variant: 'outline', class: 'text-[10px] px-1.5 py-0 text-muted-foreground' }, () => 'Nonaktif')
              : null,
          ]),
          h('div', { class: 'text-xs text-muted-foreground flex items-center gap-1.5' }, [
            h('span', { class: 'font-mono' }, item.sku),
            item.variant_name ? h('span', {}, `· ${item.variant_name}`) : null,
          ]),
        ])
      },
    }),

    plainColumn<WarehouseStockConsolidatedItem>('product_type', 'Jenis', row => row.product_type, {
      cell: ({ row }) => {
        const meta = PRODUCT_TYPE_META[row.original.product_type] ?? DEFAULT_PRODUCT_TYPE_META
        return h(Badge, { variant: 'outline', class: `text-[11px] font-medium whitespace-nowrap ${meta.className}` }, () => meta.label)
      },
    }),

    plainColumn<WarehouseStockConsolidatedItem>('pos_primary_quantity', 'Stok Outlet (POS)', row => row.pos_primary_quantity, {
      cell: ({ row }) => {
        const item = row.original
        const unit = item.base_unit_code || item.base_unit_name || ''
        return h('div', { class: 'text-right font-mono tabular-nums whitespace-nowrap' }, [
          h('span', { class: item.pos_primary_quantity > 0 ? 'font-semibold text-emerald-700 dark:text-emerald-300' : 'text-muted-foreground' }, quantityFormat.format(item.pos_primary_quantity)),
          unit ? h('span', { class: 'ml-1 text-xs text-muted-foreground font-sans' }, unit) : null,
        ])
      },
    }),

    plainColumn<WarehouseStockConsolidatedItem>('backroom_quantity', 'Gudang Cabang', row => row.backroom_quantity, {
      cell: ({ row }) => {
        const item = row.original
        const unit = item.base_unit_code || item.base_unit_name || ''
        return h('div', { class: 'text-right font-mono tabular-nums whitespace-nowrap' }, [
          h('span', { class: item.backroom_quantity > 0 ? 'font-semibold text-foreground' : 'text-muted-foreground' }, quantityFormat.format(item.backroom_quantity)),
          unit ? h('span', { class: 'ml-1 text-xs text-muted-foreground font-sans' }, unit) : null,
        ])
      },
    }),

    plainColumn<WarehouseStockConsolidatedItem>('dc_quantity', 'Gudang Pusat (DC)', row => row.dc_quantity, {
      cell: ({ row }) => {
        const item = row.original
        const unit = item.base_unit_code || item.base_unit_name || ''
        return h('div', { class: 'text-right font-mono tabular-nums whitespace-nowrap' }, [
          h('span', { class: item.dc_quantity > 0 ? 'font-semibold text-violet-700 dark:text-violet-300' : 'text-muted-foreground' }, quantityFormat.format(item.dc_quantity)),
          unit ? h('span', { class: 'ml-1 text-xs text-muted-foreground font-sans' }, unit) : null,
        ])
      },
    }),

    sortableColumn<WarehouseStockConsolidatedItem>('total_quantity', 'Total On Hand', {
      cell: ({ row }) => {
        const item = row.original
        const unit = item.base_unit_code || item.base_unit_name || ''
        return h('div', { class: 'text-right font-mono font-bold tabular-nums whitespace-nowrap' }, [
          h('span', { class: item.total_quantity < 0 ? 'text-destructive' : 'text-foreground' }, quantityFormat.format(item.total_quantity)),
          unit ? h('span', { class: 'ml-1 text-xs text-muted-foreground font-sans font-normal' }, unit) : null,
        ])
      },
    }),

    plainColumn<WarehouseStockConsolidatedItem>('warehouses', 'Rincian Lokasi', row => row.warehouses_count, {
      cell: ({ row }) => {
        const item = row.original
        const unit = item.base_unit_code || item.base_unit_name || ''
        return h('div', { class: 'flex flex-wrap gap-1.5 min-w-[220px]' }, item.warehouses.map((w) => {
          const roleMeta = WAREHOUSE_ROLE_META[w.warehouse_role] ?? WAREHOUSE_ROLE_META.backroom
          return h(
            'button',
            {
              type: 'button',
              key: w.warehouse_stock_id,
              class: `inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] transition hover:opacity-80 cursor-pointer ${roleMeta.className}`,
              title: `${w.warehouse_name} (${roleMeta.label}) — klik untuk detail`,
              onClick: () => options.onOpenWarehouseDetail(w.warehouse_stock_id),
            },
            [
              h('span', { class: 'font-medium' }, w.warehouse_name),
              h('span', { class: 'font-mono font-semibold' }, `${quantityFormat.format(w.quantity)} ${unit}`.trim()),
            ],
          )
        }))
      },
    }),

    plainColumn<WarehouseStockConsolidatedItem>('stock_status', 'Status', row => row.stock_status, {
      cell: ({ row }) => {
        const meta = STOCK_STATUS_META[row.original.stock_status] ?? STOCK_STATUS_META.in_stock
        return h(Badge, { variant: 'outline', class: `text-[11px] whitespace-nowrap ${meta.className}` }, () => meta.label)
      },
    }),
  ]

  if (options.canViewCost) {
    columns.push(
      sortableColumn<WarehouseStockConsolidatedItem>('total_stock_value', 'Total Nilai', {
        cell: ({ row }) => {
          const val = row.original.total_stock_value
          if (val === null || val === undefined) {
            return h('span', { class: 'text-xs text-muted-foreground' }, '—')
          }
          return h('span', { class: 'block text-right font-mono text-xs font-medium tabular-nums whitespace-nowrap' }, currencyFormat.format(val))
        },
      }),
    )
  }

  return columns
}
