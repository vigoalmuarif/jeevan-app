import type {
  PosCatalogItem,
  PosModifierGroup,
  SalesDiscountType,
} from '../../types/sales.types'

export interface SelectedCartModifier {
  modifier_group_id: number
  modifier_group_name: string
  modifier_option_id: number
  modifier_option_name: string
  price_adjustment: number
  quantity: number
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
  is_taxable: boolean
  discount_type: SalesDiscountType
  discount_value: number
  show_discount: boolean
  notes: string
  show_notes: boolean
  track_stock: boolean
  on_hand_stock: number | null
  pricing_source?: string
  course_number?: number
  is_held_for_kitchen?: boolean
  sent_to_kitchen_qty?: number
  available_units: PosCatalogItem['units']
  available_modifier_groups?: PosModifierGroup[]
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
}
