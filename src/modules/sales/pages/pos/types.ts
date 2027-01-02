import type {
  PosCatalogBundle,
  PosCatalogItem,
  PosModifierGroup,
  SalesDiscountType,
  SalesTransactionAppliedDiscount,
} from '../../types/sales.types'
import type { VoucherFeedback } from '../../types/voucher.types'

export interface SelectedCartModifier {
  modifier_group_id: number
  modifier_group_name: string
  modifier_option_id: number
  modifier_option_name: string
  price_adjustment: number
  quantity: number
}

export interface SelectedBundleComponent {
  product_bundle_group_id: number | null
  product_bundle_item_id: number
  group_name: string | null
  product_name: string
  variant_name: string | null
  unit_name: string
  quantity: number
  upcharge_amount: number
  resolved_price: number
}

export interface CartLine {
  key: string
  product_variant_id: number
  product_variant_unit_id: number
  product_name: string
  variant_name: string | null
  sku: string | null
  unit_name: string
  conversion_value: number
  quantity: number
  unit_price: number
  modifiers: SelectedCartModifier[]
  modifiers_total: number
  tax_rate: number
  tax_type?: 'exclusive' | 'inclusive'
  is_taxable: boolean
  sales_discount_id?: number | null
  discount_type: SalesDiscountType
  discount_value: number
  show_discount: boolean
  notes: string
  show_notes: boolean
  track_stock: boolean
  has_recipe?: boolean
  recipe_available_stock?: number | null
  on_hand_stock: number | null
  pricing_source?: string
  course_number?: number
  is_held_for_kitchen?: boolean
  send_to_kitchen?: boolean
  sent_to_kitchen_qty?: number
  available_units: PosCatalogItem['units']
  available_modifier_groups?: PosModifierGroup[]
  bundle_type?: 'fixed' | 'configurable' | null
  bundle_selections?: SelectedBundleComponent[]
  available_bundle?: PosCatalogBundle | null
  bundle_available_stock?: number | null
}

export interface CartTotals {
  subtotal: number
  itemDiscounts: number
  orderDisc: number
  totalDiscount: number
  serviceChargeRate: number
  serviceChargeAmount: number
  taxAmount: number
  grandTotal: number
  requiresSupervisorPin?: boolean
  requiresDiscountReason?: boolean
  policyWarnings?: string[]
  promoDiscountAmount?: number
  voucherDiscountAmount?: number
  voucherFeedback?: VoucherFeedback | null
  promoHints?: string[]
  appliedDiscounts?: SalesTransactionAppliedDiscount[]
}
