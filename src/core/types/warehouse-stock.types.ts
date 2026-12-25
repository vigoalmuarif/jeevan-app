export type StockHealthStatus = 'in_stock' | 'low_stock' | 'out_of_stock' | 'negative' | 'overstock' | 'unstocked'
export type WarehouseRole = 'pos_primary' | 'backroom' | 'distribution_center'

export interface WarehouseStockBranchRef {
  id: number
  name: string
  code: string
  is_primary: boolean
}

export interface WarehouseStockListItem {
  id: number | null
  row_key?: string
  is_unstocked?: boolean
  product_id: number
  product_name: string
  product_type: 'product' | 'raw_material' | 'semi_finished' | string
  is_product_active: boolean
  product_variant_id: number
  variant_name: string | null
  sku: string
  branch_id: number | null
  branch_name: string | null
  branches: WarehouseStockBranchRef[]
  warehouse_id: number
  warehouse_name: string
  warehouse_code: string | null
  warehouse_type: 'storage' | 'distribution_center' | string
  warehouse_role?: WarehouseRole
  is_warehouse_active: boolean
  quantity: number
  in_transit_quantity: number
  on_order_quantity: number
  projected_quantity: number
  threshold_id: number | null
  min_quantity: number | null
  min_quantity_source: 'warehouse' | 'product' | null
  max_quantity: number | null
  stock_status: StockHealthStatus
  base_unit_name: string
  base_unit_code: string
  can_view_cost: boolean
  avg_cost: number | null
  stock_value: number | null
  last_mutated_at: string | null
}

export interface WarehouseStockOptionWarehouse {
  id: number
  name: string
  code: string
  type?: 'storage' | 'distribution_center' | string
  is_system_outlet?: boolean
  warehouse_role?: WarehouseRole
  branch_id: number | null
  branch_ids?: number[]
  primary_branch_ids?: number[]
}

export interface WarehouseStockFilterOptions {
  branches: Array<{ id: number; name: string; code: string }>
  warehouses: WarehouseStockOptionWarehouse[]
  has_physical_warehouses?: boolean
  categories?: Array<{ id: number; name: string; code?: string | null }>
}

export interface WarehouseStockSummary {
  total_records: number
  total_on_hand_units: number
  total_stock_value: number | null
  low_stock_count: number
  out_of_stock_count: number
  negative_stock_count: number
  overstock_count: number
  can_view_cost: boolean
}

export interface WarehouseStockUnitConversion {
  unit_id: number
  unit_name: string
  unit_code: string
  conversion_value: number
  is_base: boolean
  barcode: string | null
  converted_quantity: number
}

export interface WarehouseStockBatchItem {
  id: number
  batch_number: string | null
  expiry_date: string | null
  qty_received: number
  qty_remaining: number
  unit_cost: number | null
}

export interface WarehouseStockMutationItem {
  id: number
  mutation_type: string
  quantity: number
  quantity_before: number
  quantity_after: number
  unit_cost: number | null
  total_cost: number | null
  avg_cost_after: number | null
  reference_type: string | null
  reference_number: string | null
  notes: string | null
  mutated_at: string | null
}

export interface WarehouseStockIncomingTransfer {
  id: number
  document_number: string
  transfer_date: string
  from_warehouse_name: string
  base_quantity: number
}

export interface WarehouseStockOpenPurchaseOrder {
  id: number
  document_number: string
  order_date: string
  expected_date: string | null
  status: string
  supplier_name: string | null
  remaining_base_quantity: number
}

export interface WarehouseStockDetail {
  stock: WarehouseStockListItem
  unit_conversions: WarehouseStockUnitConversion[]
  active_batches: WarehouseStockBatchItem[]
  recent_mutations: WarehouseStockMutationItem[]
  incoming_transfers: WarehouseStockIncomingTransfer[]
  open_purchase_orders: WarehouseStockOpenPurchaseOrder[]
}

export interface UpsertWarehouseStockThresholdPayload {
  warehouse_id: number
  product_variant_id: number
  min_quantity: number
  max_quantity: number
  is_active?: boolean
}

export interface ConsolidatedWarehouseBreakdown {
  warehouse_stock_id: number
  warehouse_id: number
  warehouse_name: string
  warehouse_code: string | null
  warehouse_role: WarehouseRole
  branches: WarehouseStockBranchRef[]
  quantity: number
  in_transit_quantity: number
  on_order_quantity: number
  min_quantity: number | null
  max_quantity: number | null
  stock_status: StockHealthStatus
  avg_cost: number | null
  stock_value: number | null
}

export interface WarehouseStockConsolidatedItem {
  product_id: number
  product_name: string
  product_type: 'product' | 'raw_material' | 'semi_finished' | string
  is_product_active: boolean
  product_variant_id: number
  variant_name: string | null
  sku: string
  base_unit_name: string
  base_unit_code: string
  pos_primary_quantity: number
  backroom_quantity: number
  dc_quantity: number
  total_quantity: number
  in_transit_quantity: number
  on_order_quantity: number
  projected_quantity: number
  stock_status: StockHealthStatus
  warehouses_count: number
  can_view_cost: boolean
  total_stock_value: number | null
  last_mutated_at: string | null
  warehouses: ConsolidatedWarehouseBreakdown[]
}

export interface QuickRestockPayload {
  from_warehouse_id: number
  to_warehouse_id: number
  product_variant_id: number
  unit_id?: number | null
  unit_quantity: number
  notes?: string | null
}
