export type TaxType = 'exclusive' | 'inclusive'
export type TaxScope = 'sales' | 'purchase' | 'both'
export type TaxDefaultTarget = 'sales' | 'purchase'

export interface TaxItem {
  id: number
  code: string
  name: string
  rate: number
  type: TaxType
  type_label: string
  scope: TaxScope
  scope_label: string
  is_default_sales: boolean
  is_default_purchase: boolean
  is_active: boolean
  description: string | null
  sort_order: number
  products_count?: number
  created_at?: string | null
  updated_at?: string | null
}

export interface TaxPayload {
  code: string
  name: string
  rate: number
  type: TaxType
  scope: TaxScope
  is_default_sales?: boolean
  is_default_purchase?: boolean
  is_active?: boolean
  description?: string | null
  sort_order?: number
}

export interface TaxListParams {
  search?: string
  scope?: TaxScope | ''
  type?: TaxType | ''
  is_active?: boolean | ''
  page?: number
  per_page?: number
}

export interface TaxListResponse {
  data: TaxItem[]
  meta: {
    current_page: number
    per_page: number
    total: number
    last_page: number
  }
}
