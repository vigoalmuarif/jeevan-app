import type {
  CurrentApprovalStep,
  PurchaseApprovalStep,
} from '../services/purchase-approval-rule.service'

export type PurchaseRequestStatus =
  | 'draft'
  | 'submitted'
  | 'revision_requested'
  | 'approved'
  | 'rejected'
  | 'partially_ordered'
  | 'ordered'
  | 'closed'
  | 'cancelled'

export type PurchaseRequestSource = 'manual' | 'low_stock' | 'stock_request'

export interface PurchaseRequestSummary {
  total_count: number
  draft_count: number
  submitted_count: number
  revision_requested_count: number
  approved_open_count: number
  ordered_count: number
  closed_cancelled_count: number
  total_estimated_amount: string
}

export interface PurchaseRequestListParams {
  status?: string
  warehouse_id?: string | number
  branch_id?: string | number
  source?: string
  date_from?: string
  date_to?: string
  pending_my_approval?: string | boolean
  search?: string
}

export interface PurchaseRequestListItem {
  id: number
  document_number: string
  request_date: string
  required_date: string | null
  source: PurchaseRequestSource
  status: PurchaseRequestStatus
  warehouse_id: number
  warehouse_name: string | null
  branch_id: number | null
  branch_name: string | null
  stock_request_id?: number | null
  stock_request_number?: string | null
  items_count: number
  ordered_percentage?: number
  estimated_total?: string
  created_by?: number | null
  created_by_name?: string | null
  current_approval_step?: CurrentApprovalStep | null
  can_current_user_approve?: boolean | null
  notes: string | null
  created_at: string
}

export interface PurchaseRequestLinkedOrder {
  order_id: number
  document_number: string
  order_date: string
  status: string
  base_quantity: string
}

export interface PurchaseRequestItemDetail {
  id: number
  product_variant_id: number
  product_name: string
  variant_name: string | null
  sku: string
  can_be_sold?: boolean
  unit_id: number
  unit_name: string
  unit_code: string
  conversion_rate: string
  unit_quantity: string
  base_quantity: string
  ordered_base_quantity: string
  remaining_base_quantity: string
  on_hand_base_quantity: string | null
  suggested_supplier_id: number | null
  suggested_supplier_name: string | null
  estimated_unit_price: string | null
  notes: string | null
  available_units?: PurchaseRequestProductUnitOption[]
  orders: PurchaseRequestLinkedOrder[]
}

export interface PurchaseRequest {
  id: number
  document_number: string
  request_date: string
  required_date: string | null
  source: PurchaseRequestSource
  status: PurchaseRequestStatus
  warehouse_id: number
  warehouse_name: string | null
  branch_id: number | null
  branch_name: string | null
  stock_request_id?: number | null
  stock_request_number?: string | null
  estimated_total?: string
  notes: string | null
  created_by?: number | null
  created_by_name?: string | null
  submitted_at: string | null
  submitted_by_name?: string | null
  approved_at: string | null
  approved_by_name?: string | null
  rejected_at: string | null
  rejected_by_name?: string | null
  reject_reason: string | null
  revision_notes?: string | null
  cancelled_at: string | null
  cancelled_by_name?: string | null
  cancel_reason: string | null
  closed_at: string | null
  closed_by_name?: string | null
  approval_steps?: PurchaseApprovalStep[]
  current_approval_step?: CurrentApprovalStep | null
  can_current_user_approve?: boolean | null
  items: PurchaseRequestItemDetail[]
  created_at: string
  updated_at: string
}

export interface PurchaseRequestItemPayload {
  product_variant_id: number
  unit_id: number
  unit_quantity: number | string
  on_hand_base_quantity?: number | string | null
  suggested_supplier_id?: number | null
  estimated_unit_price?: number | string | null
  notes?: string | null
}

export interface PurchaseRequestPayload {
  branch_id?: number | null
  warehouse_id: number
  request_date: string
  required_date?: string | null
  source?: PurchaseRequestSource
  notes?: string | null
  items: PurchaseRequestItemPayload[]
}

export interface ApprovedItemSupplierCatalog {
  supplier_id: number
  contract_price: number | null
  last_purchase_price: number | null
  min_order_qty: number | null
  lead_time_days: number | null
  is_preferred: boolean
}

export interface ApprovedPurchaseRequestItem {
  purchase_request_item_id: number
  purchase_request_id: number
  document_number: string
  request_date: string
  required_date: string | null
  warehouse_id: number
  warehouse_name: string | null
  branch_id: number | null
  branch_name: string | null
  product_id?: number | null
  product_variant_id: number
  product_name: string
  variant_name: string | null
  sku: string
  tax_rate?: number
  unit_id: number
  unit_name: string
  unit_code: string
  conversion_rate: string
  base_quantity: string
  ordered_base_quantity: string
  remaining_base_quantity: string
  suggested_supplier_id: number | null
  suggested_supplier_name: string | null
  preferred_supplier_id?: number | null
  supplier_catalogs?: ApprovedItemSupplierCatalog[]
  estimated_unit_price: string | null
  notes: string | null
}

export interface ApprovedPurchaseRequestItemsResponse {
  data: ApprovedPurchaseRequestItem[]
  meta?: {
    has_more: boolean
    limit: number
  }
}
export interface ConvertOrderGroupItemPayload {
  purchase_request_item_id: number
  unit_id?: number | null
  unit_quantity: number | string
  unit_price: number | string
  discount_type?: 'percent' | 'amount' | null
  discount_value?: number | string | null
  tax_rate?: number | string | null
  notes?: string | null
}

export interface ConvertOrderGroupPayload {
  supplier_id: number
  warehouse_id: number
  branch_id?: number | null
  order_date: string
  expected_date?: string | null
  is_tax_inclusive?: boolean
  discount_type?: 'percent' | 'amount' | null
  discount_value?: number | string | null
  notes?: string | null
  items: ConvertOrderGroupItemPayload[]
}

export interface ConvertPurchaseRequestPayload {
  groups: ConvertOrderGroupPayload[]
}

export interface PurchaseRequestProductUnitOption {
  unit_id: number
  unit_name: string
  unit_code: string
  conversion_rate: number
  is_base: boolean
  unit_cost: number
}

export interface PurchaseRequestProductOption extends Record<string, unknown> {
  selection: string
  product_variant_id: number
  product_id: number
  product_name: string
  variant_name: string | null
  sku: string
  can_be_sold: boolean
  is_in_branch_catalog?: boolean
  on_hand_stock: number
  suggested_supplier_id: number | null
  suggested_unit_price?: number | null
  label: string
  units: PurchaseRequestProductUnitOption[]
}

export interface PurchaseRequestOptions {
  warehouses: Array<{
    id: number
    name: string
    code: string
    type?: 'storage' | 'distribution_center'
    is_system_outlet?: boolean
    branch_id?: number | null
  }>
  has_physical_warehouses?: boolean
  branches: Array<{ id: number; name: string; code: string }>
  branch_warehouses?: Array<{
    branch_id: number
    warehouse_id: number
    is_primary: boolean
  }>
  suppliers: Array<{ id: number; name: string; code: string }>
  settings: {
    request_enabled: boolean
    separate_approver: boolean
    prices_include_tax?: boolean
    default_tax_rate?: number
    pr_product_scope?: 'all' | 'branch_soft' | 'branch_strict' | 'warehouse_type'
  }
}
