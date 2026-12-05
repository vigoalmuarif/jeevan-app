import type { ColumnDef } from '@tanstack/vue-table'
import { plainColumn } from '@/lib/data-table-column'
import type { WarehouseStockListItem } from '@/core/types/warehouse-stock.types'

const quantityFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })

const formatProductType = (type?: string) => {
  if (type === 'raw_material') return 'Bahan Baku'
  if (type === 'semi_finished') return 'Setengah Jadi'
  return 'Produk Jadi'
}

export const warehouseStockColumns: ColumnDef<WarehouseStockListItem, any>[] = [
  plainColumn<WarehouseStockListItem>('product_name', 'Produk / Bahan', row => row.product_name),
  plainColumn<WarehouseStockListItem>('product_type', 'Jenis', row => formatProductType(row.product_type)),
  plainColumn<WarehouseStockListItem>('variant_name', 'Varian', row => row.variant_name || 'Default'),
  plainColumn<WarehouseStockListItem>('sku', 'SKU', row => row.sku),
  plainColumn<WarehouseStockListItem>('branch_name', 'Cabang', row => row.branch_name),
  plainColumn<WarehouseStockListItem>('warehouse_name', 'Gudang', row => row.warehouse_name),
  plainColumn<WarehouseStockListItem>('quantity', 'Stok', row => `${quantityFormat.format(Number(row.quantity) || 0)} ${row.base_unit_code || row.base_unit_name}`.trim()),
]
