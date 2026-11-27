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

export interface ModifierOption {
    id?: number
    name: string
    price_adjustment: number
    is_default: boolean
    sort_order?: number
    is_active: boolean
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

export interface Product {
    id: number
    type: 'product' | 'service'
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
    is_taxable: boolean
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
