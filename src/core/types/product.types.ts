export interface Unit {
    id: number
    merchant_id: number
    name: string
    code: string
    is_system: boolean
    is_active: boolean
}

export interface Category {
    id: number
    merchant_id: number
    name: string
    code: string
    slug: string
    description: string
    is_active: boolean
}

export interface Brand {
    id: number
    merchant_id: number
    name: string
    is_active: boolean
}

export interface ModifierOptionRecipeItem {
    id?: number
    ingredient_variant_unit_id: number
    ingredient_name?: string
    variant_name?: string | null
    unit_name?: string
    quantity: number
}

export interface ModifierOption {
    id?: number
    name: string
    price_adjustment: number
    is_default: boolean
    sort_order?: number
    is_active: boolean
    recipes?: ModifierOptionRecipeItem[]
}

export interface ModifierGroup {
    id: number
    name: string
    selection_type: 'single' | 'multiple'
    is_required: boolean
    min_select: number
    max_select: number | null
    sort_order?: number
    is_active: boolean
    products_count?: number
    options?: ModifierOption[]
    created_at?: string | null
    updated_at?: string | null
}

export interface ProductUnitPrice {
    id: number
    price_list_id: number | null
    branch_id: number | null
    min_qty: number
    price: number
    pricing_mode: 'fixed' | 'margin' | 'follow_center'
    reason?: string | null
    is_active: boolean
}

export interface ProductVariantUnit {
    id: number
    unit: Pick<Unit, 'id' | 'name' | 'code'>
    conversion_value: number
    is_base: boolean
    barcode?: string | null
    cost: number
    default_price: number
    prices: ProductUnitPrice[]
}

export interface ProductVariant {
    id: number
    sku: string
    name?: string | null
    is_default: boolean
    is_active: boolean
    units: ProductVariantUnit[]
    images: ProductImage[]
}

export interface ProductUnitConversion {
    unit: Pick<Unit, 'id' | 'name' | 'code'>
    conversion_value: number
    is_base: boolean
}

export type ProductType = 'product' | 'raw_material' | 'semi_finished' | 'service'

export interface SelectedSupplierItem {
    id: number
    code?: string
    name: string
    contact_person?: string | null
    phone?: string | null
    email?: string | null
    address?: string | null
}

export interface Product {
    id: number
    type: ProductType
    name: string
    slug: string
    description?: string | null
    brand?: Pick<Brand, 'id' | 'name'> | null
    categories: Array<Pick<Category, 'id' | 'name'> & { is_primary?: boolean }>
    suppliers?: Array<{
        id: number
        code?: string
        name: string
        contact_person?: string | null
        phone?: string | null
        email?: string | null
        address?: string | null
    }>
    track_stock: boolean
    can_be_sold: boolean
    can_be_purchased?: boolean
    send_to_kitchen?: boolean
    can_change_type?: boolean
    type_lock_reason?: string | null
    can_edit_unit_conversion?: boolean
    unit_conversion_lock_reason?: string | null
    is_taxable: boolean
    tax_id?: number | null
    tax?: {
        id: number
        code: string
        name: string
        rate: number
        type: 'exclusive' | 'inclusive'
        scope: 'sales' | 'purchase' | 'both'
        is_active: boolean
    } | null
    tax_rate?: number | string | null
    min_stock?: number | string | null
    weight?: number | string | null
    is_active: boolean
    units?: ProductUnitConversion[]
    variants: ProductVariant[]
    modifier_groups?: ModifierGroup[]
    images: ProductImage[]
    created_at?: string
    updated_at?: string
}

export interface ProductImage {
    id: number
    url: string
    original_name: string | null
    sort_order: number
}

export interface RecipeIngredientOption {
    product_variant_unit_id: number
    product_variant_id: number
    product_id: number
    product_name: string
    variant_name: string | null
    product_type: ProductType
    sku: string | null
    unit_name: string
    unit_code: string | null
    conversion_value: number
    is_base: boolean
    estimated_unit_cost: number
}

export interface ProductRecipeItemRow {
    id: number
    ingredient_variant_unit_id: number
    ingredient_variant_id: number
    ingredient_name: string
    ingredient_variant_name: string | null
    sku: string | null
    unit_name: string
    conversion_value: number
    quantity: number
    waste_percent: number
    effective_base_qty: number
    unit_cost: number
    line_cost: number
    notes: string | null
}

export interface ProductVariantRecipeSummary {
    product_variant_id: number
    product_id: number
    product_name: string
    variant_name: string | null
    sku: string | null
    unit_name: string
    selling_price: number
    has_recipe: boolean
    recipe_id: number | null
    is_active: boolean
    yield_qty: number
    notes: string | null
    ingredient_count: number
    estimated_available_portions?: number | null
    estimated_food_cost: number
    food_cost_percent: number
    estimated_margin: number
    margin_percent: number
    items: ProductRecipeItemRow[]
}
