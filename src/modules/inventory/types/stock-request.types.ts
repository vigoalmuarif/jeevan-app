export type StockRequestStatus =
  | 'draft'
  | 'submitted'
  | 'approved'
  | 'partial_transferred'
  | 'transferred'
  | 'rejected'
  | 'cancelled'

export interface StockRequestListItem {
  id: number
  document_number: string
  branch_id: number
  branch_name: string
  destination_warehouse_id: number
  destination_warehouse_name: string
  source_warehouse_id: number | null
  source_warehouse_name: string | null
  request_date: string
  expected_date: string | null
  status: StockRequestStatus
  items_count: number
  notes: string | null
  created_at: string
}

export interface StockRequestItem {
  id?: number
  product_variant_id: number
  product_id?: number
  product_name?: string
  variant_name?: string | null
  sku?: string
  unit_id: number
  unit_name?: string
  unit_code?: string
  unit_quantity: number
  conversion_rate?: number
  base_quantity?: number
  approved_base_quantity?: number | null
  transferred_base_quantity?: number
  remaining_base_quantity?: number
  notes?: string | null
}

export interface StockRequest extends StockRequestListItem {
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
  items: StockRequestItem[]
  transfers?: Array<{
    id: number
    document_number: string
    status: string
    transfer_date: string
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
  warehouses: Array<{ id: number; name: string; code: string }>
  branches: Array<{ id: number; name: string; code: string }>
  branch_warehouses: Array<{ branch_id: number; warehouse_id: number; is_primary: boolean }>
}

export interface StockRequestProductOption extends Record<string, unknown> {
  selection: string
  product_variant_id: number
  product_id: number
  product_name: string
  variant_name: string | null
  sku: string
  destination_stock: number
  source_stock: number | null
  is_assigned_to_source?: boolean
  is_source_out_of_stock?: boolean
  label: string
  units: Array<{
    unit_id: number
    unit_name: string
    unit_code: string
    conversion_rate: number
    is_base: boolean
    unit_cost: number
  }>
}

export interface LowStockSuggestion {
  product_variant_id: number
  product_name: string
  variant_name: string | null
  sku: string
  current_stock: number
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

