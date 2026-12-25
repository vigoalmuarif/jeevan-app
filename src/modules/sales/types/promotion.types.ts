import type { SalesDiscountType } from './sales.types'

export type PromotionType = 'item_discount' | 'order_discount' | 'bxgy' | 'mix_match'
export type PromotionTriggerMode = 'automatic' | 'voucher_only'
export type PromotionStackingMode = 'exclusive' | 'stackable'
export type PromotionScopeType = 'branch' | 'order_type' | 'price_list'
export type PromotionScopeMode = 'include' | 'exclude'
export type PromotionTargetRole = 'buy_condition' | 'get_reward'
export type PromotionTargetType = 'all' | 'product' | 'product_variant' | 'category' | 'brand'
export type PromotionScheduleStatus = 'running' | 'scheduled' | 'expired' | 'inactive' | 'exhausted'

export interface PromotionScope {
  id?: number
  scope_type: PromotionScopeType
  scope_value: string
  mode: PromotionScopeMode
}

export interface PromotionTarget {
  id?: number
  role: PromotionTargetRole
  target_type: PromotionTargetType
  target_id: number | null
  target_name?: string | null
}

export interface PromotionTargetOption {
  [key: string]: unknown
  id: number
  name: string
  subtitle?: string | null
}

export interface PromotionRules {
  buy_qty?: number
  get_qty?: number
  get_discount_percent?: number
  bundle_qty?: number
  bundle_price?: number
  max_cycles?: number | null
}

export interface Promotion {
  id: number
  code: string
  name: string
  description: string | null
  promo_type: PromotionType
  promo_type_label: string
  trigger_mode: PromotionTriggerMode
  trigger_mode_label: string
  discount_type: Exclude<SalesDiscountType, 'none'> | null
  discount_value: number
  max_discount_amount: number | null
  min_order_amount: number | null
  min_order_qty: number | null
  rules: PromotionRules | null
  priority: number
  stacking_mode: PromotionStackingMode
  stacking_mode_label: string
  allow_manual_discount_stacking: boolean
  starts_at: string | null
  ends_at: string | null
  active_days: number[] | null
  active_time_start: string | null
  active_time_end: string | null
  max_uses_total: number | null
  used_count: number
  max_uses_per_customer: number | null
  is_active: boolean
  schedule_status: PromotionScheduleStatus
  scopes?: PromotionScope[]
  targets?: PromotionTarget[]
  created_at: string | null
  updated_at: string | null
}

export interface PromotionPayload {
  code: string
  name: string
  description?: string | null
  promo_type: PromotionType
  trigger_mode?: PromotionTriggerMode
  discount_type?: Exclude<SalesDiscountType, 'none'> | null
  discount_value?: number
  max_discount_amount?: number | null
  min_order_amount?: number | null
  min_order_qty?: number | null
  rules?: PromotionRules | null
  priority?: number
  stacking_mode?: PromotionStackingMode
  allow_manual_discount_stacking?: boolean
  starts_at?: string | null
  ends_at?: string | null
  active_days?: number[] | null
  active_time_start?: string | null
  active_time_end?: string | null
  max_uses_total?: number | null
  max_uses_per_customer?: number | null
  is_active?: boolean
  scopes?: PromotionScope[]
  targets?: PromotionTarget[]
}

export interface PromotionFormOptions {
  branches: Array<{ id: number; name: string }>
  price_lists: Array<{ id: number; code: string | null; name: string }>
}
