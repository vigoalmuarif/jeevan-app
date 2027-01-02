export type CustomerDisplayState = 'idle' | 'cart' | 'payment' | 'completed'

export interface CustomerDisplayOutletInfo {
  merchant_name: string
  branch_name: string
  logo_url: string | null
  device_name: string | null
}

export interface CustomerDisplayItem {
  key: string
  name: string
  variant_name: string | null
  unit_name: string
  quantity: number
  unit_price: number
  discount_amount: number
  line_total: number
  modifiers: string[]
  bundle_items: string[]
  notes: string | null
}

export interface CustomerDisplayAppliedPromo {
  name: string
  amount: number
}

export interface CustomerDisplaySummary {
  item_count: number
  subtotal: number
  total_discount: number
  service_charge: number
  tax_amount: number
  rounding_amount: number
  grand_total: number
}

export interface CustomerDisplayOrderPayload {
  order_type: string | null
  table_name: string | null
  customer_name: string | null
  items: CustomerDisplayItem[]
  applied_promos: CustomerDisplayAppliedPromo[]
  voucher_code: string | null
  summary: CustomerDisplaySummary
}

export interface CustomerDisplayPaymentPayload {
  method_code?: string | null
  method_name: string | null
  paid_amount: number
  change_amount: number
  is_qris?: boolean
  qris_payload: string | null
  qris_image_url?: string | null
}

export interface CustomerDisplayConfig {
  welcome_message?: string | null
  thank_you_message?: string | null
  completed_display_seconds?: number
  qris_payload?: string | null
  qris_image_url?: string | null
  idle_banners?: string[]
  banner_interval_seconds?: number
}

export interface CustomerDisplayCompletedPayload {
  transaction_number: string
  grand_total: number
  paid_amount: number
  change_amount: number
  payment_summary: string | null
}

export interface CustomerDisplayPayload {
  version: 1
  updated_at: string
  state: CustomerDisplayState
  outlet: CustomerDisplayOutletInfo
  order: CustomerDisplayOrderPayload
  payment: CustomerDisplayPaymentPayload | null
  completed: CustomerDisplayCompletedPayload | null
  config?: CustomerDisplayConfig | null
}

export interface CustomerDisplayStatus {
  is_paired: boolean
  id: number | null
  name: string | null
  status: 'unpaired' | 'pending' | 'active' | 'revoked'
  pos_device_id: number | null
  pos_device_name: string | null
  branch_name: string | null
  paired_at: string | null
  last_seen_at: string | null
  device_meta: {
    os_family?: string
    browser_family?: string
    device_type?: string
  } | null
  has_valid_pairing_code: boolean
  pairing_code_expires_at: string | null
}

export interface CustomerDisplayPairingCodeResponse {
  display_id: number
  pos_device_id: number
  pos_device_name: string
  pairing_code: string
  pairing_url: string
  expires_at: string
  ttl_minutes: number
}

export interface PublicCustomerDisplaySession {
  paired: boolean
  display_id: number | null
  merchant_id: number | null
  pos_device_id: number | null
  channel_name: string | null
  outlet: CustomerDisplayOutletInfo | null
  snapshot: CustomerDisplayPayload | null
}
