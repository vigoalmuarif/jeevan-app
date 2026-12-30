export type KitchenVoidReasonCode =
  | 'wrong_input'
  | 'guest_cancelled'
  | 'out_of_stock'
  | 'kitchen_issue'
  | 'other'

export interface KitchenVoidLog {
  id: number
  branch_id: number
  sales_transaction_id: number
  dining_table_id: number | null
  product_id: number | null
  product_variant_unit_id: number | null
  item_name: string
  voided_qty: number
  unit_price: number
  voided_amount: number
  reason_code: KitchenVoidReasonCode | string
  reason_label: string
  reason_note: string | null
  requested_by: number | null
  authorized_by: number | null
  created_at: string | null
  branch?: { id: number; name: string } | null
  transaction?: {
    id: number
    transaction_number: string
    status: string
    hold_label: string | null
  } | null
  dining_table?: { id: number; code: string; name: string | null } | null
  requester?: { id: number; name: string } | null
  authorizer?: { id: number; name: string } | null
}

export interface KitchenVoidReasonBreakdownItem {
  code: string
  label: string
  count: number
  total_qty: number
  total_amount: number
}

export interface KitchenVoidSummary {
  total_logs: number
  total_voided_qty: number
  total_voided_amount: number
  unique_transactions_count: number
  top_reason: {
    code: string
    label: string
    count: number
    total_amount: number
  } | null
  reason_breakdown: KitchenVoidReasonBreakdownItem[]
  top_requester: {
    id: number
    name: string
    count: number
    total_amount: number
  } | null
}

export interface KitchenVoidFilterOptions {
  branches: Array<{ id: number; name: string }>
  reasons: Array<{ value: string; label: string }>
  requesters: Array<{ id: number; name: string }>
  authorizers: Array<{ id: number; name: string }>
}
