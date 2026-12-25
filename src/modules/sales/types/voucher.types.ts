import type { PromotionScope, PromotionTarget } from './promotion.types'

export type VoucherCodeType = 'public_single' | 'unique_batch'
export type VoucherCodeStatus = 'available' | 'redeemed' | 'voided'
export type VoucherScheduleStatus = 'running' | 'scheduled' | 'expired' | 'exhausted' | 'inactive'

export interface Voucher {
  id: number
  promotion_id: number
  name: string
  description: string | null
  code_type: VoucherCodeType
  code_type_label: string
  public_code: string | null
  code_prefix: string | null
  promo_type: 'order_discount' | 'item_discount' | null
  promo_type_label: string | null
  discount_type: 'percentage' | 'fixed' | null
  discount_value: number
  max_discount_amount: number | null
  min_order_amount: number | null
  min_order_qty: number | null
  total_quota: number | null
  used_count: number
  per_customer_limit: number | null
  allow_promo_stacking: boolean
  starts_at: string | null
  ends_at: string | null
  is_active: boolean
  schedule_status: VoucherScheduleStatus
  total_codes_count: number
  available_codes_count: number
  redeemed_codes_count: number
  scopes: PromotionScope[]
  targets: PromotionTarget[]
  created_at: string | null
  updated_at: string | null
}

export interface VoucherCodeItem {
  id: number
  voucher_id: number
  code: string
  status: VoucherCodeStatus
  status_label: string
  redeemed_by_customer_id: number | null
  redeemed_transaction_id: number | null
  redeemed_at: string | null
  created_at: string | null
}

export interface VoucherPayload {
  name: string
  description?: string | null
  code_type: VoucherCodeType
  public_code?: string | null
  code_prefix?: string | null
  generate_count?: number | null
  promo_type: 'order_discount' | 'item_discount'
  discount_type: 'percentage' | 'fixed'
  discount_value: number
  max_discount_amount?: number | null
  min_order_amount?: number | null
  min_order_qty?: number | null
  total_quota?: number | null
  per_customer_limit?: number | null
  allow_promo_stacking?: boolean
  starts_at?: string | null
  ends_at?: string | null
  is_active?: boolean
  scopes?: PromotionScope[]
  targets?: PromotionTarget[]
}

export interface VoucherFeedback {
  valid: boolean
  code: string
  voucher_id: number | null
  voucher_code_id?: number | null
  name: string | null
  discount_amount: number
  message: string
}
