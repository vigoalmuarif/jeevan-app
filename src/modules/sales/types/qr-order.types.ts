export type QrOrderingMode = 'pending_approval' | 'direct_to_kitchen' | 'disabled'
export type QrOrderRequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled'

export interface TableQrInfo {
  dining_table_id: number
  code: string
  name: string
  qr_token: string
  qr_enabled: boolean
  qr_path: string
}

export interface PublicQrModifierOption {
  id: number
  name: string
  price_adjustment: number
}

export interface PublicQrModifierGroup {
  id: number
  name: string
  selection_type: 'single' | 'multiple'
  is_required: boolean
  min_select: number
  max_select: number | null
  options: PublicQrModifierOption[]
}

export interface PublicQrMenuItem {
  product_id: number
  product_variant_id: number
  product_variant_unit_id: number
  name: string
  variant_name: string | null
  category_id: number | null
  category_name: string | null
  price: number
  unit_name: string | null
  image_url: string | null
  is_sold_out: boolean
  modifier_groups: PublicQrModifierGroup[]
}

export interface PublicQrMenuResponse {
  merchant: { name: string }
  branch: { name: string }
  table: { code: string; name: string; capacity: number }
  ordering_mode: QrOrderingMode
  categories: Array<{ id: number; name: string }>
  items: PublicQrMenuItem[]
}

export interface QrOrderItemSnapshot {
  product_id: number
  product_variant_unit_id: number
  item_name: string
  variant_name: string | null
  quantity: number
  unit_price: number
  line_total: number
  notes: string | null
  modifiers: Array<{
    modifier_option_id: number
    name: string
    quantity: number
    price_adjustment: number
  }>
}

export interface PublicQrOrderStatus {
  order_code: string
  status: QrOrderRequestStatus
  status_label: string
  kitchen_status: 'waiting_approval' | 'confirmed' | 'pending' | 'preparing' | 'ready' | 'served' | 'rejected'
  guest_name: string | null
  guest_count: number
  estimated_total: number
  notes: string | null
  rejection_reason: string | null
  items: QrOrderItemSnapshot[]
  created_at: string | null
  approved_at: string | null
}

export interface QrOrderRequest {
  id: number
  branch_id: number
  dining_table_id: number
  order_code: string
  guest_name: string | null
  guest_phone: string | null
  guest_count: number
  status: QrOrderRequestStatus
  status_label: string
  items: QrOrderItemSnapshot[]
  estimated_total: number
  notes: string | null
  sales_transaction_id: number | null
  approved_at: string | null
  rejected_at: string | null
  rejection_reason: string | null
  created_at: string | null
  branch?: { id: number; name: string } | null
  dining_table?: { id: number; code: string; name: string; status: string } | null
  transaction?: { id: number; transaction_number: string; status: string } | null
  approver?: { id: number; name: string } | null
  rejecter?: { id: number; name: string } | null
}

export interface QrOrderSummary {
  total: number
  pending_count: number
  approved_count: number
  rejected_count: number
  pending_amount: number
}
