import type { WarehouseRole } from '@/core/types/warehouse-stock.types'

export type StockOpnameStatus = 'draft' | 'in_progress' | 'in_review' | 'posted' | 'cancelled'
export type StockOpnameType = 'full' | 'cycle' | 'partial' | 'expiry'
export type StockOpnameCountMode = 'blind' | 'guided'
export type StockOpnameReconciliationMode = 'delta_from_count_time' | 'absolute_to_current'
export type StockOpnameItemCountStatus = 'pending' | 'counted' | 'needs_recount'
export type StockOpnameExpiredAction = 'keep_expired' | 'write_off_on_post'
export type StockOpnameBatchExpiryStatus = 'expired' | 'critical' | 'warning' | 'safe'

export interface StockOpnameBranchInfo {
  id: number
  name: string
  code: string
  is_primary: boolean
}

export interface StockOpnameListItem {
  id: number
  document_number: string
  session_group_code: string | null
  branch_id: number | null
  branch_name: string | null
  branches: StockOpnameBranchInfo[]
  warehouse_id: number
  warehouse_name: string
  warehouse_code: string | null
  is_system_outlet: boolean
  warehouse_role: WarehouseRole
  opname_date: string
  opname_type: StockOpnameType
  count_mode: StockOpnameCountMode
  reconciliation_mode: StockOpnameReconciliationMode
  status: StockOpnameStatus
  notes: string | null
  total_items_count: number
  counted_items_count: number
  recount_items_count: number
  variance_items_count: number | null
  can_view_cost: boolean
  net_variance_value: number | null
  assigned_to: number | null
  assigned_to_name: string | null
  created_by_name: string | null
  posted_by_name: string | null
  started_at: string | null
  submitted_at: string | null
  posted_at: string | null
  created_at: string
}

export interface StockOpnameSibling {
  id: number
  document_number: string
  warehouse_id: number
  warehouse_name: string
  is_system_outlet: boolean
  status: StockOpnameStatus
}

export interface StockOpnameProgress {
  total_items: number
  counted_items: number
  pending_items: number
  recount_items: number
  variance_items: number | null
  batch_tracked_items: number
  percent: number
  net_variance_value: number | null
}

export interface StockOpnameScopeFilters {
  category_ids?: number[]
  product_types?: string[]
  product_variant_ids?: number[]
  include_zero_stock?: boolean
  include_unstocked_catalog?: boolean
}

export interface StockOpnameDetail {
  id: number
  document_number: string
  session_group_code: string | null
  sibling_opnames: StockOpnameSibling[]
  branch_id: number | null
  branch_name: string | null
  branches: StockOpnameBranchInfo[]
  warehouse_id: number
  warehouse_name: string
  warehouse_code: string | null
  warehouse_type: string
  is_system_outlet: boolean
  warehouse_role: WarehouseRole
  opname_date: string
  opname_type: StockOpnameType
  count_mode: StockOpnameCountMode
  reconciliation_mode: StockOpnameReconciliationMode
  scope_filters: StockOpnameScopeFilters
  status: StockOpnameStatus
  notes: string | null
  cancel_reason: string | null
  assigned_to: number | null
  assigned_to_name: string | null
  created_by: number | null
  created_by_name: string | null
  submitted_by: number | null
  submitted_by_name: string | null
  posted_by: number | null
  posted_by_name: string | null
  cancelled_by: number | null
  cancelled_by_name: string | null
  started_at: string | null
  submitted_at: string | null
  posted_at: string | null
  cancelled_at: string | null
  created_at: string
  updated_at: string
  can_view_cost: boolean
  can_approve: boolean
  can_see_system_qty: boolean
  can_fast_track_post: boolean
  progress: StockOpnameProgress
}

export interface StockOpnameUnitOption {
  unit_id: number
  unit_name: string
  unit_code: string
  conversion_value: number
  is_base: boolean
  barcode: string | null
  cost: number | null
}

export interface StockOpnameItemBatch {
  id?: number
  stock_batch_id: number | null
  batch_number: string | null
  expiry_date: string
  days_until_expiry?: number
  expiry_status?: StockOpnameBatchExpiryStatus
  system_quantity: number | null
  counted_quantity: number | null
  variance_quantity: number | null
  is_new_batch: boolean
  expired_action: StockOpnameExpiredAction
  writeoff_id: number | null
  notes: string | null
}

export interface StockOpnameItem {
  id: number
  stock_opname_id: number
  product_variant_id: number
  product_id: number
  product_name: string
  product_type: string
  variant_name: string | null
  sku: string
  unit_id: number
  unit_name: string
  unit_code: string
  conversion_rate: number
  is_batch_tracked: boolean
  system_quantity: number | null
  system_avg_cost: number | null
  counted_unit_quantity: number | null
  counted_base_quantity: number | null
  variance_base_quantity: number | null
  posted_delta_quantity: number | null
  variance_value: number | null
  has_batch_drift: boolean
  unbatched_system_quantity: number | null
  count_status: StockOpnameItemCountStatus
  counted_at: string | null
  counted_by: number | null
  counted_by_name: string | null
  recount_note: string | null
  notes: string | null
  units: StockOpnameUnitOption[]
  batches: StockOpnameItemBatch[]
}

export interface StockOpnameItemsPage {
  data: StockOpnameItem[]
  meta: {
    current_page: number
    per_page: number
    total: number
    last_page: number
  }
}

export interface StockOpnameOptionEnumItem<T extends string = string> {
  value: T
  label: string
  description: string
}

export interface StockOpnameWarehouseOption {
  id: number
  name: string
  code: string
  type?: string
  is_system_outlet?: boolean
  warehouse_role?: WarehouseRole
  branch_id: number | null
  branch_ids?: number[]
  primary_branch_ids?: number[]
}

export interface StockOpnameOptions {
  branches: Array<{ id: number; name: string; code: string }>
  warehouses: StockOpnameWarehouseOption[]
  has_physical_warehouses?: boolean
  categories: Array<{ id: number; name: string }>
  assignees: Array<{ id: number; name: string; email: string }>
  opname_types: StockOpnameOptionEnumItem<StockOpnameType>[]
  count_modes: StockOpnameOptionEnumItem<StockOpnameCountMode>[]
  reconciliation_modes: StockOpnameOptionEnumItem<StockOpnameReconciliationMode>[]
  can_view_cost: boolean
  can_approve: boolean
}

export interface StockOpnameSummary {
  total_documents: number
  draft_count: number
  in_progress_count: number
  in_review_count: number
  posted_count: number
  cancelled_count: number
  can_view_cost: boolean
  net_variance_value: number | null
}

export interface StockOpnameProductOption extends Record<string, unknown> {
  product_variant_id: number
  product_id: number
  product_name: string
  product_type: string
  variant_name: string | null
  sku: string
  label: string
  stock_quantity: number
}

export interface StockOpnameCreatePayload {
  create_for_branch_locations?: boolean
  branch_id?: number | null
  warehouse_ids?: number[]
  warehouse_id?: number | null
  opname_date: string
  opname_type: StockOpnameType
  count_mode: StockOpnameCountMode
  reconciliation_mode: StockOpnameReconciliationMode
  scope_filters?: StockOpnameScopeFilters
  assigned_to?: number | null
  notes?: string | null
  auto_start?: boolean
}

export interface StockOpnameSaveCountBatchPayload {
  id?: number
  stock_batch_id?: number | null
  batch_number?: string | null
  expiry_date: string
  counted_quantity: number
  expired_action?: StockOpnameExpiredAction
  notes?: string | null
}

export interface StockOpnameSaveCountItemPayload {
  id: number
  unit_id?: number
  counted_unit_quantity?: number | null
  notes?: string | null
  refresh_snapshot?: boolean
  batches?: StockOpnameSaveCountBatchPayload[]
}

export interface StockOpnameVarianceReviewItem {
  id: number
  product_variant_id: number
  product_name: string
  variant_name: string | null
  sku: string
  unit_code: string
  is_batch_tracked: boolean
  has_batch_drift: boolean
  system_quantity: number
  counted_base_quantity: number | null
  variance_base_quantity: number
  posted_delta_quantity: number | null
  variance_value: number | null
  net_movement_during_count: number
}

export interface StockOpnameMovementWarning {
  product_variant_id: number
  product_name: string
  variant_name: string | null
  sku: string
  system_at_count: number
  current_live_qty: number
  net_movement_during_count: number
  projected_after_post: number
}

export interface StockOpnameScheduledWriteoff {
  id: number
  product_variant_id: number
  product_name: string
  variant_name: string | null
  sku: string
  batch_number: string | null
  expiry_date: string
  quantity: number
  writeoff_id: number | null
}

export interface StockOpnameVarianceReview {
  can_view_cost: boolean
  summary: {
    total_items: number
    matched_items: number
    surplus_items: number
    shortage_items: number
    total_surplus_qty: number
    total_shortage_qty: number
    total_surplus_value: number | null
    total_shortage_value: number | null
    net_variance_value: number | null
  }
  variance_items: StockOpnameVarianceReviewItem[]
  movements_during_count_items: StockOpnameMovementWarning[]
  scheduled_writeoffs: StockOpnameScheduledWriteoff[]
}
