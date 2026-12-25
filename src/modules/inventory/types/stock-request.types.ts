export type StockRequestStatus =
  | 'draft'
  | 'submitted'
  | 'approved'
  | 'partial_transferred'
  | 'transferred'
  | 'rejected'
  | 'cancelled'

export type WarehouseRole = 'pos_primary' | 'backroom' | 'distribution_center'

export interface StockRequestUnitOption {
  unit_id: number
  unit_name: string
  unit_code: string
  conversion_rate: number
  is_base: boolean
  unit_cost: number | null
}

export interface StockRequestWarehouseOption {
  id: number
  name: string
  code: string | null
  type?: string
  role?: WarehouseRole
  role_label?: string
}

export interface StockRequestListItem {
  id: number
  document_number: string
  branch_id: number
  branch_name: string
  destination_warehouse_id: number
  destination_warehouse_name: string
  destination_warehouse_role?: WarehouseRole
  source_warehouse_id: number | null
  source_warehouse_name: string | null
  source_warehouse_role?: WarehouseRole | null
  request_date: string
  expected_date: string | null
  status: StockRequestStatus
  items_count: number
  total_target_base?: number
  total_fulfilled_base?: number
  fulfillment_percent?: number
  notes: string | null
  created_at: string
  can_edit?: boolean
  can_delete?: boolean
}

export interface StockRequestSummary {
  total_count: number
  draft_count: number
  submitted_count: number
  in_progress_count: number
  completed_count: number
  closed_count: number
}

export interface StockRequestItem {
  id?: number
  product_variant_id: number
  product_id?: number
  product_name?: string
  product_type?: string
  variant_name?: string | null
  sku?: string
  unit_id: number
  unit_name?: string
  unit_code?: string
  base_unit_code?: string
  unit_quantity: number
  conversion_rate?: number
  base_quantity?: number
  approved_base_quantity?: number | null
  approved_unit_quantity?: number | null
  transferred_base_quantity?: number
  transferred_unit_quantity?: number
  procured_base_quantity?: number
  procured_unit_quantity?: number
  remaining_base_quantity?: number
  remaining_unit_quantity?: number
  available_units?: StockRequestUnitOption[]
  notes?: string | null
}

export interface StockRequest extends StockRequestListItem {
  destination_warehouse_type?: string
  source_warehouse_type?: string | null
  submitted_at: string | null
  submitted_by: number | null
  submitted_by_name: string | null
  approved_at: string | null
  approved_by: number | null
  approved_by_name: string | null
  rejected_at: string | null
  rejected_by: number | null
  rejected_by_name: string | null
  reject_reason: string | null
  cancelled_at: string | null
  cancelled_by: number | null
  cancelled_by_name: string | null
  cancel_reason: string | null
  creator_name: string | null
  updated_at: string
  can_convert_to_purchase_request?: boolean
  can_submit?: boolean
  can_approve?: boolean
  can_reject?: boolean
  can_cancel?: boolean
  can_convert_to_transfer?: boolean
  can_create_purchase_request?: boolean
  items: StockRequestItem[]
  transfers?: Array<{
    id: number
    document_number: string
    status: string
    transfer_date: string
  }>
  purchase_requests?: Array<{
    id: number
    document_number: string
    status: string
    request_date: string
    required_date?: string | null
  }>
}

export interface StockRequestItemPayload {
  product_variant_id: number
  unit_id: number
  unit_quantity: number
  notes?: string | null
}

export interface StockRequestPayload {
  branch_id: number
  destination_warehouse_id: number
  source_warehouse_id?: number | null
  request_date: string
  expected_date?: string | null
  notes?: string | null
  items: StockRequestItemPayload[]
}

export interface StockRequestOptions {
  warehouses: StockRequestWarehouseOption[]
  source_warehouses?: StockRequestWarehouseOption[]
  accessible_source_warehouse_ids?: number[] | null
  branches: Array<{ id: number; name: string; code: string | null }>
  branch_warehouses: Array<{ branch_id: number; warehouse_id: number; is_primary?: boolean }>
  features?: {
    can_convert_to_purchase_request: boolean
    can_view_cost: boolean
  }
}

export interface StockRequestProductOption extends Record<string, unknown> {
  selection: string
  product_variant_id: number
  product_id: number
  product_name: string
  product_type?: string
  variant_name: string | null
  sku: string
  destination_stock: number
  source_stock: number | null
  is_assigned_to_source?: boolean
  is_source_out_of_stock?: boolean
  label: string
  units: StockRequestUnitOption[]
}

export interface LowStockSuggestion {
  product_variant_id: number
  product_name: string
  variant_name: string | null
  sku: string
  current_stock: number
  in_transit_quantity?: number
  on_order_quantity?: number
  open_request_quantity?: number
  projected_stock?: number
  min_quantity: number
  max_quantity: number
  suggested_quantity: number
  unit_id: number | null
  unit_name: string
  unit_code: string
  conversion_rate: number
}

export interface ConvertToTransferPayload {
  from_warehouse_id?: number
  transfer_date?: string
  notes?: string
  items: Array<{
    stock_request_item_id: number
    unit_quantity: number
    notes?: string
  }>
}

export interface ConvertToPurchaseRequestPayload {
  warehouse_id?: number
  required_date?: string | null
  notes?: string | null
  items: Array<{
    stock_request_item_id: number
    unit_quantity: number
    notes?: string
  }>
}
