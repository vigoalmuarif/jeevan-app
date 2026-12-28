import { h } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import {
  ArrowDataTransferHorizontalIcon,
  MoreHorizontalIcon,
  PreferenceHorizontalIcon,
  ViewIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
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

const PRODUCT_TYPE_LABELS: Record<string, string> = {
  product: 'Produk Jadi',
  raw_material: 'Bahan Baku',
  semi_finished: 'Setengah Jadi',
}

export const WAREHOUSE_ROLE_META: Record<WarehouseRole, { label: string; shortLabel: string; className: string }> = {
  pos_primary: {
    label: 'Etalase / Outlet (POS)',
    shortLabel: 'Outlet',
    className: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-300',
  },
  backroom: {
    label: 'Gudang Cabang',
    shortLabel: 'Gudang',
    className: 'bg-muted text-muted-foreground border-border',
  },
  distribution_center: {
    label: 'Gudang Pusat (DC)',
    shortLabel: 'Pusat DC',
    className: 'bg-violet-500/10 text-violet-700 border-violet-500/20 dark:text-violet-300',
  },
}

const STOCK_STATUS_META: Record<StockHealthStatus, { label: string; dotClass: string; className: string }> = {
  in_stock: {
    label: 'Aman',
    dotClass: 'bg-emerald-500',
    className: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-300',
  },
  low_stock: {
    label: 'Menipis',
    dotClass: 'bg-amber-500',
    className: 'bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-300',
  },
  out_of_stock: {
    label: 'Habis',
    dotClass: 'bg-rose-500',
    className: 'bg-rose-500/10 text-rose-700 border-rose-500/20 dark:text-rose-300',
  },
  negative: {
    label: 'Negatif',
    dotClass: 'bg-destructive',
    className: 'bg-destructive/10 text-destructive border-destructive/30 font-semibold',
  },
  overstock: {
    label: 'Overstock',
    dotClass: 'bg-sky-500',
    className: 'bg-sky-500/10 text-sky-700 border-sky-500/20 dark:text-sky-300',
  },
  unstocked: {
    label: 'Belum Masuk',
    dotClass: 'bg-muted-foreground/60',
    className: 'bg-muted/60 text-muted-foreground border-dashed border-muted-foreground/30',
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

function renderStatusBadge(status: StockHealthStatus) {
  const meta = STOCK_STATUS_META[status] ?? STOCK_STATUS_META.in_stock
  return h(
    Badge,
    {
      variant: 'outline',
      class: `inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${meta.className}`,
    },
    () => [
      h('span', { class: `size-1.5 rounded-full shrink-0 ${meta.dotClass}`, 'aria-hidden': 'true' }),
      meta.label,
    ],
  )
}

export function createWarehouseStockColumns(
  options: WarehouseStockColumnOptions,
): ColumnDef<WarehouseStockListItem, unknown>[] {
  const columns: ColumnDef<WarehouseStockListItem, unknown>[] = [
    sortableColumn<WarehouseStockListItem>('product_name', 'Produk', {
      cell: ({ row }) => {
        const item = row.original
        const isUnstocked = item.id === null || item.is_unstocked
        const typeLabel = PRODUCT_TYPE_LABELS[item.product_type] ?? 'Produk Jadi'
        const metaParts = [item.sku, item.variant_name, typeLabel].filter(Boolean)

        return h('div', { class: 'flex flex-col gap-0.5 max-w-[260px]' }, [
          h('div', { class: 'flex items-center gap-1.5' }, [
            isUnstocked
              ? h('span', { class: 'truncate font-medium text-foreground' }, item.product_name)
              : h(
                  'button',
                  {
                    type: 'button',
                    class: 'truncate text-left font-medium text-foreground transition-colors hover:text-primary hover:underline cursor-pointer',
                    title: item.product_name,
                    onClick: () => options.onOpenDetail(item),
                  },
                  item.product_name,
                ),
            !item.is_product_active
              ? h(Badge, { variant: 'outline', class: 'shrink-0 px-1.5 py-0 text-[10px] text-muted-foreground' }, () => 'Nonaktif')
              : null,
          ]),
          h(
            'span',
            {
              class: 'truncate text-[11px] text-muted-foreground tabular-nums',
              title: metaParts.join(' · '),
            },
            metaParts.join(' · '),
          ),
        ])
      },
    }),

    sortableColumn<WarehouseStockListItem>('warehouse_name', 'Lokasi', {
      cell: ({ row }) => {
        const item = row.original
        const role: WarehouseRole = item.warehouse_role ?? (item.branches?.length ? 'backroom' : 'distribution_center')
        const roleMeta = WAREHOUSE_ROLE_META[role] ?? WAREHOUSE_ROLE_META.backroom
        const branches = item.branches ?? []
        const branchLabel = branches.length === 0
          ? 'Gudang Pusat'
          : branches.length === 1
            ? branches[0]!.name
            : `${branches[0]!.name} (+${branches.length - 1})`

        return h('div', { class: 'flex flex-col gap-0.5 max-w-[210px]' }, [
          h('div', { class: 'flex items-center gap-1.5' }, [
            h('span', { class: 'truncate font-medium text-foreground', title: item.warehouse_name }, item.warehouse_name),
            h(
              Badge,
              {
                variant: 'outline',
                class: `shrink-0 rounded-full px-1.5 py-0 text-[10px] font-medium whitespace-nowrap ${roleMeta.className}`,
              },
              () => roleMeta.shortLabel,
            ),
            !item.is_warehouse_active
              ? h(Badge, { variant: 'outline', class: 'shrink-0 px-1.5 py-0 text-[10px] text-muted-foreground' }, () => 'Nonaktif')
              : null,
          ]),
          h('span', { class: 'truncate text-[11px] text-muted-foreground', title: branchLabel }, branchLabel),
        ])
      },
    }),

    sortableColumn<WarehouseStockListItem>('quantity', 'Stok', {
      cell: ({ row }) => {
        const item = row.original
        const unit = item.base_unit_code || item.base_unit_name || ''
        const qtyClass = item.quantity < 0
          ? 'text-destructive font-semibold'
          : item.quantity === 0
            ? 'text-muted-foreground font-medium'
            : 'text-foreground font-semibold'

        const subParts: Array<ReturnType<typeof h>> = []
        if (item.in_transit_quantity > 0) {
          subParts.push(
            h('span', { class: 'text-sky-700 dark:text-sky-300 font-medium' }, `+${quantityFormat.format(item.in_transit_quantity)} transit`),
          )
        }
        if (item.on_order_quantity > 0) {
          subParts.push(
            h('span', { class: 'text-indigo-700 dark:text-indigo-300 font-medium' }, `+${quantityFormat.format(item.on_order_quantity)} PO`),
          )
        }
        if (subParts.length === 0 && (item.min_quantity !== null || item.max_quantity !== null)) {
          const minText = item.min_quantity !== null ? quantityFormat.format(item.min_quantity) : '—'
          const maxText = item.max_quantity !== null ? quantityFormat.format(item.max_quantity) : '—'
          subParts.push(
            h('span', { class: 'text-muted-foreground' }, `Min ${minText} · Max ${maxText}`),
          )
        }

        return h('div', { class: 'flex flex-col items-end gap-0.5 tabular-nums whitespace-nowrap' }, [
          h('div', { class: 'text-sm leading-tight' }, [
            h('span', { class: qtyClass }, quantityFormat.format(item.quantity)),
            unit ? h('span', { class: 'ml-1 text-[11px] font-normal text-muted-foreground' }, unit) : null,
          ]),
          subParts.length > 0
            ? h('div', { class: 'flex items-center gap-1.5 text-[11px]' }, subParts)
            : null,
        ])
      },
    }),

    plainColumn<WarehouseStockListItem>('stock_status', 'Status', row => row.stock_status, {
      cell: ({ row }) => renderStatusBadge(row.original.stock_status),
    }),
  ]

  if (options.canViewCost) {
    columns.push(
      sortableColumn<WarehouseStockListItem>('stock_value', 'Valuasi', {
        cell: ({ row }) => {
          const val = row.original.stock_value
          const avg = row.original.avg_cost
          if ((val === null || val === undefined) && (avg === null || avg === undefined)) {
            return h('span', { class: 'block text-right text-xs text-muted-foreground' }, '—')
          }

          return h('div', { class: 'flex flex-col items-end gap-0.5 tabular-nums whitespace-nowrap' }, [
            h(
              'span',
              { class: 'text-xs font-semibold text-foreground' },
              val !== null && val !== undefined ? currencyFormat.format(val) : '—',
            ),
            avg !== null && avg !== undefined
              ? h('span', { class: 'text-[11px] text-muted-foreground' }, `HPP ${currencyFormat.format(avg)}`)
              : null,
          ])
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
            { class: 'text-xs text-muted-foreground' },
            row.original.id === null ? 'Belum pernah' : '—',
          )
        }
        return h('span', { class: 'text-xs text-muted-foreground tabular-nums whitespace-nowrap' }, dateTimeFormat.format(new Date(raw)))
      },
    }),
    plainColumn<WarehouseStockListItem>('actions', 'Aksi', row => row.row_key ?? row.id, {
      enableHiding: false,
      cell: ({ row }) => {
        const item = row.original
        const isUnstocked = item.id === null || item.is_unstocked
        const allowQuick = !isUnstocked && options.canQuickRestock && options.hasSiblingInBranch(item)
        const hasAnyMenuAction = !isUnstocked || allowQuick || options.canEditThreshold

        if (!hasAnyMenuAction) {
          return h('span', { class: 'block text-right text-xs text-muted-foreground' }, '—')
        }

        return h('div', { class: 'flex items-center justify-end gap-1' }, [
          !isUnstocked
            ? h(
                Button,
                {
                  variant: 'ghost',
                  size: 'icon',
                  class: 'size-7 text-muted-foreground hover:text-foreground',
                  title: 'Lihat detail & kartu stok',
                  onClick: () => options.onOpenDetail(item),
                },
                () => h(HugeiconsIcon, { icon: ViewIcon, class: 'size-4' }),
              )
            : null,
          allowQuick || options.canEditThreshold
            ? h(DropdownMenu, {}, {
                default: () => [
                  h(DropdownMenuTrigger, { asChild: true }, () =>
                    h(
                      Button,
                      {
                        variant: 'ghost',
                        size: 'icon',
                        class: 'size-7 text-muted-foreground hover:text-foreground',
                        'aria-label': 'Aksi lainnya',
                      },
                      () => h(HugeiconsIcon, { icon: MoreHorizontalIcon, class: 'size-4' }),
                    ),
                  ),
                  h(DropdownMenuContent, { align: 'end', class: 'w-48' }, () => [
                    h(DropdownMenuGroup, {}, () => [
                      !isUnstocked
                        ? h(
                            DropdownMenuItem,
                            { onSelect: () => options.onOpenDetail(item) },
                            () => [
                              h(HugeiconsIcon, { icon: ViewIcon, class: 'size-4 text-muted-foreground' }),
                              h('span', {}, 'Detail & Kartu Stok'),
                            ],
                          )
                        : null,
                      allowQuick
                        ? h(
                            DropdownMenuItem,
                            { onSelect: () => options.onQuickRestock(item) },
                            () => [
                              h(HugeiconsIcon, { icon: ArrowDataTransferHorizontalIcon, class: 'size-4 text-primary' }),
                              h('span', {}, 'Isi Ulang Outlet'),
                            ],
                          )
                        : null,
                    ]),
                    options.canEditThreshold && (!isUnstocked || allowQuick)
                      ? h(DropdownMenuSeparator)
                      : null,
                    options.canEditThreshold
                      ? h(DropdownMenuGroup, {}, () => [
                          h(
                            DropdownMenuItem,
                            { onSelect: () => options.onEditThreshold(item) },
                            () => [
                              h(HugeiconsIcon, { icon: PreferenceHorizontalIcon, class: 'size-4 text-muted-foreground' }),
                              h('span', {}, 'Atur Batas Min/Max'),
                            ],
                          ),
                        ])
                      : null,
                  ]),
                ],
              })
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
): ColumnDef<WarehouseStockConsolidatedItem, unknown>[] {
  const columns: ColumnDef<WarehouseStockConsolidatedItem, unknown>[] = [
    sortableColumn<WarehouseStockConsolidatedItem>('product_name', 'Produk', {
      cell: ({ row }) => {
        const item = row.original
        const typeLabel = PRODUCT_TYPE_LABELS[item.product_type] ?? 'Produk Jadi'
        const metaParts = [item.sku, item.variant_name, typeLabel].filter(Boolean)

        return h('div', { class: 'flex flex-col gap-0.5 max-w-[260px]' }, [
          h('div', { class: 'flex items-center gap-1.5' }, [
            h('span', { class: 'truncate font-medium text-foreground', title: item.product_name }, item.product_name),
            !item.is_product_active
              ? h(Badge, { variant: 'outline', class: 'shrink-0 px-1.5 py-0 text-[10px] text-muted-foreground' }, () => 'Nonaktif')
              : null,
          ]),
          h(
            'span',
            {
              class: 'truncate text-[11px] text-muted-foreground tabular-nums',
              title: metaParts.join(' · '),
            },
            metaParts.join(' · '),
          ),
        ])
      },
    }),

    sortableColumn<WarehouseStockConsolidatedItem>('total_quantity', 'Total Stok', {
      cell: ({ row }) => {
        const item = row.original
        const unit = item.base_unit_code || item.base_unit_name || ''
        const breakdown: string[] = []
        if (item.pos_primary_quantity !== 0) {
          breakdown.push(`Outlet ${quantityFormat.format(item.pos_primary_quantity)}`)
        }
        if (item.backroom_quantity !== 0) {
          breakdown.push(`Gudang ${quantityFormat.format(item.backroom_quantity)}`)
        }
        if (item.dc_quantity !== 0) {
          breakdown.push(`DC ${quantityFormat.format(item.dc_quantity)}`)
        }

        return h('div', { class: 'flex flex-col items-end gap-0.5 tabular-nums whitespace-nowrap' }, [
          h('div', { class: 'text-sm leading-tight font-semibold' }, [
            h('span', { class: item.total_quantity < 0 ? 'text-destructive' : 'text-foreground' }, quantityFormat.format(item.total_quantity)),
            unit ? h('span', { class: 'ml-1 text-[11px] font-normal text-muted-foreground' }, unit) : null,
          ]),
          breakdown.length > 0
            ? h('span', { class: 'text-[11px] text-muted-foreground' }, breakdown.join(' · '))
            : null,
        ])
      },
    }),

    plainColumn<WarehouseStockConsolidatedItem>('warehouses', 'Sebaran Lokasi', row => row.warehouses_count, {
      cell: ({ row }) => {
        const item = row.original
        const unit = item.base_unit_code || item.base_unit_name || ''
        const visible = item.warehouses.slice(0, 3)
        const remaining = item.warehouses.length - visible.length

        return h('div', { class: 'flex flex-wrap items-center gap-1.5 max-w-[320px]' }, [
          ...visible.map((w) => {
            const roleMeta = WAREHOUSE_ROLE_META[w.warehouse_role] ?? WAREHOUSE_ROLE_META.backroom
            return h(
              'button',
              {
                type: 'button',
                key: w.warehouse_stock_id,
                class: `inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] transition-opacity hover:opacity-80 cursor-pointer ${roleMeta.className}`,
                title: `${w.warehouse_name} (${roleMeta.label}) — klik untuk detail`,
                onClick: () => options.onOpenWarehouseDetail(w.warehouse_stock_id),
              },
              [
                h('span', { class: 'max-w-[110px] truncate font-medium' }, w.warehouse_name),
                h('span', { class: 'font-semibold tabular-nums' }, `${quantityFormat.format(w.quantity)}${unit ? ` ${unit}` : ''}`),
              ],
            )
          }),
          remaining > 0
            ? h(Badge, { variant: 'secondary', class: 'rounded-full px-2 py-0.5 text-[10px] tabular-nums' }, () => `+${remaining} lokasi`)
            : null,
        ])
      },
    }),

    plainColumn<WarehouseStockConsolidatedItem>('stock_status', 'Status', row => row.stock_status, {
      cell: ({ row }) => renderStatusBadge(row.original.stock_status),
    }),
  ]

  if (options.canViewCost) {
    columns.push(
      sortableColumn<WarehouseStockConsolidatedItem>('total_stock_value', 'Total Nilai', {
        cell: ({ row }) => {
          const val = row.original.total_stock_value
          if (val === null || val === undefined) {
            return h('span', { class: 'block text-right text-xs text-muted-foreground' }, '—')
          }
          return h('span', { class: 'block text-right text-xs font-semibold tabular-nums whitespace-nowrap' }, currencyFormat.format(val))
        },
      }),
    )
  }

  return columns
}
