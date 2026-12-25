import type {
  CurrentApprovalStep,
  PurchaseApprovalStep,
} from '../services/purchase-approval-rule.service'

export type PurchaseOrderStatus =
  | 'draft'
  | 'pending_approval'
  | 'revision_requested'
  | 'approved'
  | 'rejected'
  | 'partially_received'
  | 'received'
  | 'closed'
  | 'cancelled'

export interface PurchaseOrderItem {
  id: number
  product_id?: number
  product_variant_id: number
  product_name?: string
  variant_name?: string
  sku?: string
  unit_id: number
  unit_name?: string
  unit_code?: string
  unit_quantity: number | string
  conversion_rate: number | string
  base_quantity: number | string
  received_base_quantity: number | string
  received_unit_quantity?: number | string
  returned_unit_quantity?: number | string
  returned_base_quantity?: number | string
  net_received_base_quantity?: number | string
  net_received_unit_quantity?: number | string
  remaining_base_quantity: number | string
  remaining_unit_quantity: number | string
  unit_price: number | string
  discount_type?: 'percent' | 'amount' | null
  discount_value: number | string
  discount_amount: number | string
  tax_rate: number | string
  tax_amount: number | string
  line_total: number | string
  notes?: string | null
  track_expiry?: boolean
  available_units?: Array<{
    unit_id: number
    unit_name: string
    unit_code: string
    conversion_rate: number
    is_base: boolean
    unit_cost: number
    suggested_unit_price?: number
  }>
  catalog_supplier_ids?: number[]
}

export interface PurchaseOrder {
  id: number
  document_number: string
  supplier_id: number
  supplier_name?: string
  supplier_code?: string
  payment_term_days: number
  warehouse_id: number
  warehouse_name?: string
  warehouse_code?: string
  branch_id?: number | null
  branch_name?: string | null
  order_date: string
  expected_date?: string | null
  status: PurchaseOrderStatus
  is_tax_inclusive: boolean
  items_subtotal: number | string
  discount_type?: 'percent' | 'amount' | null
  discount_value: number | string
  discount_amount: number | string
  tax_amount: number | string
  grand_total: number | string
  notes?: string | null
  submitted_at?: string | null
  submitted_by_name?: string | null
  approved_at?: string | null
  approved_by_name?: string | null
  rejected_at?: string | null
  rejected_by_name?: string | null
  reject_reason?: string | null
  revision_notes?: string | null
  cancelled_at?: string | null
  cancelled_by_name?: string | null
  cancel_reason?: string | null
  closed_at?: string | null
  closed_by_name?: string | null
  close_reason?: string | null
  created_by_name?: string | null
  updated_by_name?: string | null
  approval_steps?: PurchaseApprovalStep[]
  current_approval_step?: CurrentApprovalStep | null
  can_current_user_approve?: boolean | null
  created_at?: string
  updated_at?: string
  has_returns?: boolean
  total_returned_items?: number | string
  items: PurchaseOrderItem[]
  purchase_requests?: Array<{
    id: number
    document_number: string
    request_date: string
  }>
  goods_receipts?: Array<{
    id: number
    document_number: string
    status: string
    receipt_date: string
    has_returns?: boolean
    return_count?: number
  }>
}

export interface PurchaseOrderListItem {
  id: number
  document_number: string
  order_date: string
  expected_date?: string | null
  supplier_id: number
  supplier_name?: string
  supplier_code?: string
  warehouse_id: number
  warehouse_name?: string
  warehouse_code?: string
  branch_id?: number | null
  branch_name?: string | null
  status: PurchaseOrderStatus
  items_count: number
  received_percentage?: number
  is_overdue?: boolean
  grand_total: number | string
  current_approval_step?: CurrentApprovalStep | null
  can_current_user_approve?: boolean | null
  created_at?: string
}

export interface PurchaseOrderSummary {
  total_count: number
  draft_count: number
  pending_approval_count: number
  revision_requested_count: number
  open_receiving_count: number
  overdue_count: number
  received_count: number
  closed_cancelled_count: number
  total_amount: string
  active_amount: string
}

export interface PurchaseOrderListParams {
  search?: string
  status?: string
  supplier_id?: string | number
  warehouse_id?: string | number
  branch_id?: string | number
  date_from?: string
  date_to?: string
  pending_my_approval?: string | boolean
  overdue?: string | boolean
}

export interface PurchaseOrderOptions {
  suppliers: Array<{ id: number; name: string; code: string | null; payment_term_days: number }>
  suppliers_has_more?: boolean
  warehouses: Array<{
    id: number
    name: string
    code: string | null
    type?: string
    is_system_outlet?: boolean
    branch_id?: number | null
  }>
  has_physical_warehouses?: boolean
  branches: Array<{ id: number; name: string; code: string | null }>
  settings: {
    default_tax_rate: string
    tax_in_cost?: boolean
    prices_include_tax?: boolean
    require_po?: boolean
    separate_approver?: boolean
  }
}

export interface PurchaseOrderItemPayload {
  id?: number
  product_variant_id: number
  unit_id: number
  unit_quantity: number
  unit_price: number
  discount_type?: 'percent' | 'amount' | null
  discount_value?: number
  tax_rate?: number
  notes?: string | null
}

export interface PurchaseOrderPayload {
  supplier_id: number
  warehouse_id: number
  branch_id?: number | null
  order_date: string
  expected_date?: string | null
  is_tax_inclusive: boolean
  discount_type?: 'percent' | 'amount' | null
  discount_value?: number
  notes?: string | null
  items: PurchaseOrderItemPayload[]
}
