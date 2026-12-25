import type { WarehouseRole } from '@/core/types/warehouse-stock.types'

export type StockAdjustmentStatus = 'draft' | 'posted' | 'voided'
export type StockAdjustmentMode = 'delta' | 'opname'

export interface StockAdjustmentBranchInfo {
  id: number
  name: string
  code: string
  is_primary: boolean
}

export interface StockAdjustmentListItem {
  id: number
  document_number: string
  branch_id: number | null
  branch_name: string | null
  branches: StockAdjustmentBranchInfo[]
  warehouse_id: number
  warehouse_name: string
  warehouse_code: string | null
  warehouse_role: WarehouseRole
  adjustment_date: string
  reason: string
  adjustment_mode: StockAdjustmentMode
  status: StockAdjustmentStatus
  notes: string | null
  items_count: number
  total_in_qty: number
  total_out_qty: number
  can_view_cost: boolean
  total_value_impact: number | null
  created_by_name: string | null
  posted_by_name: string | null
  posted_at: string | null
  created_at: string
}

export interface StockAdjustmentUnitOption {
  unit_id: number
  unit_name: string
  unit_code: string
  conversion_rate: number
  is_base: boolean
  unit_cost: number | null
}

export interface StockAdjustmentItem {
  id?: number | null
  product_id?: number
  product_name?: string
  product_type?: 'product' | 'raw_material' | 'semi_finished' | string
  product_variant_id: number
  variant_name?: string | null
  sku?: string
  unit_id: number
  unit_name?: string
  unit_code?: string
  system_quantity?: number | null
  counted_quantity?: number | null
  current_stock_quantity?: number | null
  unit_quantity: number
  conversion_rate?: number
  base_quantity?: number
  can_view_cost?: boolean
  unit_cost?: number | null
  batch_number?: string | null
  expiry_date?: string | null
  notes?: string | null
  units?: StockAdjustmentUnitOption[]
}

export interface StockAdjustment extends StockAdjustmentListItem {
  created_by: number | null
  posted_by: number | null
  voided_at: string | null
  voided_by: number | null
  voided_by_name: string | null
  void_reason: string | null
  updated_at: string
  items: StockAdjustmentItem[]
}

export interface StockAdjustmentItemPayload {
  product_variant_id: number
  unit_id: number
  unit_quantity?: number | null
  counted_quantity?: number | null
  unit_cost?: number | null
  batch_number?: string | null
  expiry_date?: string | null
  notes?: string | null
}

export interface StockAdjustmentPayload {
  warehouse_id: number
  adjustment_date: string
  reason: string
  adjustment_mode: StockAdjustmentMode
  notes: string | null
  items: StockAdjustmentItemPayload[]
}

export interface StockAdjustmentReasonOption {
  value: string
  label: string
  direction: 'in' | 'out' | 'both'
  requires_cost_access: boolean
  allowed_for_create: boolean
}

export interface StockAdjustmentOptions {
  branches: Array<{ id: number; name: string; code: string }>
  warehouses: Array<{
    id: number
    name: string
    code: string
    type?: string
    is_system_outlet?: boolean
    warehouse_role?: WarehouseRole
    branch_id: number | null
    branch_ids?: number[]
    primary_branch_ids?: number[]
  }>
  has_physical_warehouses?: boolean
  categories: Array<{ id: number; name: string }>
  reasons: StockAdjustmentReasonOption[]
  can_view_cost: boolean
}

export interface StockAdjustmentProductOption extends Record<string, unknown> {
  product_variant_id: number
  product_id: number
  product_name: string
  product_type: string
  variant_name: string | null
  sku: string
  label: string
  stock_quantity: number
  avg_cost: number | null
  can_view_cost: boolean
  units: StockAdjustmentUnitOption[]
}

export interface StockAdjustmentSummary {
  total_documents: number
  draft_count: number
  posted_count: number
  voided_count: number
  can_view_cost: boolean
  net_value_impact: number | null
}

export type StockAdjustmentFilterOptions = StockAdjustmentOptions
