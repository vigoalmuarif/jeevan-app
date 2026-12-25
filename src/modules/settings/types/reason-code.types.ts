export type ReasonCategory =
  | 'stock_adjustment'
  | 'stock_write_off'
  | 'sales_void'
  | 'sales_return'
  | 'purchase_return'
  | 'discount_override'

export interface ReasonCodeItem {
  id: number
  code: string
  name: string
  category: ReasonCategory
  category_label: string
  requires_note: boolean
  requires_approval: boolean
  affects_inventory: boolean
  is_system: boolean
  is_active: boolean
  description: string | null
  sort_order: number
  created_at: string | null
  updated_at: string | null
}

export interface ReasonCodePayload {
  code: string
  name: string
  category: ReasonCategory
  requires_note?: boolean
  requires_approval?: boolean
  affects_inventory?: boolean
  is_active?: boolean
  description?: string | null
  sort_order?: number
}

export interface ReasonCodeListParams {
  search?: string
  category?: ReasonCategory | ''
  is_active?: boolean | ''
  requires_note?: boolean | ''
  requires_approval?: boolean | ''
  page?: number
  per_page?: number
}

export interface ReasonCodeListResponse {
  data: ReasonCodeItem[]
  meta: {
    current_page: number
    per_page: number
    total: number
    last_page: number
  }
}
