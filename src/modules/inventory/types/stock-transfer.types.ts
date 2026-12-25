export type StockTransferStatus = 'draft' | 'shipped' | 'received' | 'cancelled'
export type TransferWarehouseRole = 'pos_primary' | 'backroom' | 'distribution_center'

export interface StockTransferWarehouseOption {
  id: number
  name: string
  code: string | null
  type?: string
  role?: TransferWarehouseRole
  role_label?: string
}

export interface StockTransferOptions {
  warehouses: StockTransferWarehouseOption[]
  from_warehouses: StockTransferWarehouseOption[]
  has_physical_warehouses?: boolean
  can_view_cost: boolean
  settings?: {
    transfer_require_request_from_dc: boolean
  }
}

export interface ApprovedStockRequestItemOption {
  stock_request_item_id: number
  product_variant_id: number
  product_name: string
  variant_name: string | null
  sku: string
  unit_id: number
  unit_name: string
  unit_code: string
  conversion_rate: number
  approved_unit_quantity: number
  remaining_unit_quantity: number
  remaining_base_quantity: number
  source_stock_quantity: number | null
  notes: string | null
}

export interface ApprovedStockRequestOption {
  id: number
  document_number: string
  branch_id: number
  branch_name: string | null
  destination_warehouse_id: number
  destination_warehouse_name: string | null
  destination_warehouse_code: string | null
  source_warehouse_id: number | null
  source_warehouse_name: string | null
  request_date: string | null
  expected_date: string | null
  status: string
  notes: string | null
  items: ApprovedStockRequestItemOption[]
}

export interface StockTransferSummary {
  total_count: number
  draft_count: number
  shipped_count: number
  received_count: number
  cancelled_count: number
  variance_count: number
}

export interface StockTransferListItem {
  id: number
  document_number: string
  stock_request_id: number | null
  stock_request_number: string | null
  from_warehouse_id: number
  from_warehouse_name: string
  from_warehouse_role: TransferWarehouseRole | null
  from_warehouse_role_label: string | null
  to_warehouse_id: number
  to_warehouse_name: string
  to_warehouse_role: TransferWarehouseRole | null
  to_warehouse_role_label: string | null
  transfer_date: string
  status: StockTransferStatus
  items_count: number
  has_variance: boolean
  notes: string | null
  created_by: number | null
  created_by_name: string | null
  shipped_at: string | null
  shipped_by_name: string | null
  received_at: string | null
  received_by_name: string | null
  created_at: string
  can_edit?: boolean
  can_delete?: boolean
  can_ship?: boolean
  can_receive?: boolean
  can_cancel?: boolean
}

export interface StockTransferItemUnitOption {
  unit_id: number
  unit_name: string
  unit_code: string
  conversion_rate: number
  is_base: boolean
  unit_cost: number | null
}

export interface StockTransferItem {
  id: number
  product_variant_id: number
  product_id: number | null
  product_name: string | null
  variant_name: string | null
  sku: string | null
  unit_id: number
  unit_name: string | null
  unit_code: string | null
  base_unit_code: string | null
  unit_quantity: string
  conversion_rate: string
  base_quantity: string
  received_base_quantity: string | null
  variance_base_quantity: string | null
  received_unit_quantity: number | null
  variance_unit_quantity: number | null
  source_stock_quantity: number | null
  destination_stock_quantity: number | null
  available_units: StockTransferItemUnitOption[]
  unit_cost: number | null
  notes: string | null
}

export interface StockTransfer {
  id: number
  document_number: string
  stock_request_id: number | null
  stock_request_number: string | null
  from_warehouse_id: number
  from_warehouse_name: string
  from_warehouse_code: string | null
  from_warehouse_role: TransferWarehouseRole | null
  from_warehouse_role_label: string | null
  to_warehouse_id: number
  to_warehouse_name: string
  to_warehouse_code: string | null
  to_warehouse_role: TransferWarehouseRole | null
  to_warehouse_role_label: string | null
  transfer_date: string
  status: StockTransferStatus
  can_view_cost: boolean
  can_edit?: boolean
  can_delete?: boolean
  can_ship?: boolean
  can_receive?: boolean
  can_cancel?: boolean
  notes: string | null
  receive_notes: string | null
  created_by: number | null
  created_by_name: string | null
  shipped_at: string | null
  shipped_by: number | null
  shipped_by_name: string | null
  received_at: string | null
  received_by: number | null
  received_by_name: string | null
  cancelled_at: string | null
  cancelled_by: number | null
  cancelled_by_name: string | null
  cancel_reason: string | null
  created_at: string
  updated_at: string
  items: StockTransferItem[]
}

export interface StockTransferLinePayload {
  product_variant_id: number
  unit_id: number
  unit_quantity: string
  notes?: string | null
}

export interface StockTransferPayload {
  from_warehouse_id?: number
  to_warehouse_id?: number
  transfer_date: string
  notes?: string | null
  items?: StockTransferLinePayload[]
}

export type StockTransferProductOption = {
  product_variant_id: number
  product_name: string
  product_type?: string
  variant_name: string | null
  sku: string
  label: string
  stock_quantity: number
  source_stock_quantity: number
  destination_stock_quantity: number | null
  units: Array<{
    unit_id: number
    unit_name: string
    unit_code: string
    conversion_rate: number
    is_base: boolean
    unit_cost: number | null
  }>
}
