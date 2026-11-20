import type { ColumnDef } from '@tanstack/vue-table'
import { h } from 'vue'
import type { Product } from '@/core/types/product.types'
import { actionColumn, plainColumn, sortableColumn } from '@/lib/data-table-column'
import ProductTableAction from '../pages/product/ProductTableAction.vue'
import ColumnStatus from '@/components/ColumnStatus.vue'
import { useCan } from '@/core/composables/useCan'

type ProductActions = {
  onDetail: (product: Product) => void
  onEdit: (product: Product) => void
  onDelete: (product: Product) => void
}

export const productColumns = (actions: ProductActions): ColumnDef<Product, any>[] => {
  const { can } = useCan()
  return [
    sortableColumn<Product>('name', 'Nama Produk', {
      cell: ({ row }) => h('button', {
        type: 'button',
        class: 'font-semibold text-foreground hover:text-primary hover:underline text-left transition-colors cursor-pointer',
        onClick: (e: MouseEvent) => {
          e.stopPropagation()
          actions.onDetail(row.original)
        },
      }, row.original.name),
    }),
    plainColumn<Product>('type', 'Jenis', (product) => {
      const typeLabel = product.type === 'service' ? 'Jasa' : 'Produk'
      return product.can_be_sold === false ? `${typeLabel} (Internal)` : typeLabel
    }),
    plainColumn<Product>('variants', 'Varian / SKU', (product) => product.variants?.length
      ? product.variants.map((variant) => variant.sku).join(', ')
      : '-'),
    plainColumn<Product>('categories', 'Kategori', (product) => product.categories?.map((category) => category.name).join(', ') || '-'),
    plainColumn<Product>('is_active', 'Status', (product) => product.is_active, {
      cell: ({ row }) => h('div', { class: 'relative w-fit' }, h(ColumnStatus, {
        status: row.original.is_active,
        onExpand: row.toggleExpanded,
      })),
    }),
    ...(can('product.view') || can('product.update') || can('product.delete')
      ? [actionColumn<Product>(ProductTableAction, {
          onDetail: (product: Product) => actions.onDetail(product),
          onEdit: (product: Product) => actions.onEdit(product),
          onDelete: (product: Product) => actions.onDelete(product),
        })]
      : []),
  ]
}
