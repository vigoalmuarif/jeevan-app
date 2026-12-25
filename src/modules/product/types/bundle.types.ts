export type BundleType = 'fixed' | 'configurable'
export type BundlePricingMode = 'fixed_price' | 'sum_minus_discount'
export type BundleDiscountType = 'percentage' | 'fixed'

export interface ProductBundleItemDto {
  id: number
  product_bundle_group_id: number | null
  product_id: number | null
  product_variant_id: number
  product_variant_unit_id: number
  product_name: string
  variant_name: string | null
  sku: string | null
  unit_name: string
  unit_code: string | null
  conversion_value: number
  default_price: number
  track_stock: boolean
  quantity: number
  upcharge_amount: number
  is_default: boolean
  sort_order: number
}

export interface ProductBundleGroupDto {
  id: number
  name: string
  min_select: number
  max_select: number
  sort_order: number
  options: ProductBundleItemDto[]
}

export interface ProductBundle {
  id: number
  product_id: number
  product_variant_id: number | null
  product_variant_unit_id: number | null
  name: string
  sku: string | null
  barcode: string | null
  description: string | null
  base_unit_id: number | null
  unit_name: string
  bundle_type: BundleType
  bundle_type_label: string
  pricing_mode: BundlePricingMode
  pricing_mode_label: string
  price: number
  discount_type: BundleDiscountType | null
  discount_value: number
  estimated_normal_price: number
  estimated_bundle_price: number
  is_active: boolean
  is_taxable: boolean
  tax_id: number | null
  tax_rate: number | null
  categories: Array<{ id: number; name: string }>
  category_ids: number[]
  branch_ids: number[]
  fixed_items: ProductBundleItemDto[]
  groups: ProductBundleGroupDto[]
  items_count: number
  groups_count: number
  created_at: string | null
  updated_at: string | null
}

export interface BundleComponentSearchOption {
  product_id: number
  product_variant_id: number
  product_variant_unit_id: number
  product_name: string
  variant_name: string | null
  sku: string | null
  unit_name: string
  unit_code: string | null
  conversion_value: number
  default_price: number
  track_stock: boolean
}

export interface ProductBundlePayload {
  name: string
  sku: string
  barcode?: string | null
  description?: string | null
  bundle_type: BundleType
  pricing_mode: BundlePricingMode
  price?: number | null
  discount_type?: BundleDiscountType | null
  discount_value?: number | null
  is_active?: boolean
  branch_ids?: number[]
  items?: Array<{
    product_variant_unit_id: number
    quantity: number
    sort_order?: number
  }>
  groups?: Array<{
    name: string
    min_select: number
    max_select: number
    sort_order?: number
    options: Array<{
      product_variant_unit_id: number
      quantity: number
      upcharge_amount?: number
      is_default?: boolean
      sort_order?: number
    }>
  }>
}
