import api from '@/core/api/axios'

export type PriceRoundingMode = 'nearest' | 'up' | 'down'

export interface PriceList {
  id: number
  name: string
  code: string | null
  default_markup_percent: number | null
  rounding_unit: number | null
  rounding_mode: PriceRoundingMode | null
  description: string | null
  is_default: boolean
  is_active: boolean
  active_prices_count?: number
  created_at?: string | null
  updated_at?: string | null
}

export interface PriceListPayload {
  name: string
  code?: string | null
  default_markup_percent?: number | null
  rounding_unit?: number | null
  rounding_mode?: PriceRoundingMode | null
  description?: string | null
  is_default?: boolean
  is_active?: boolean
}

export interface PriceListMatrixItem {
  product_variant_unit_id: number
  product_id: number
  product_name: string
  product_variant_id: number
  variant_name: string | null
  sku: string | null
  unit_name: string
  unit_code: string | null
  is_base: boolean
  default_price: number
  auto_price: number
  override_price: number | null
  effective_price: number
  is_overridden: boolean
}

export interface PriceListItemsResponse {
  price_list: {
    id: number
    name: string
    code: string | null
    default_markup_percent: number | null
    rounding_unit: number | null
    rounding_mode: PriceRoundingMode | null
  }
  data: PriceListMatrixItem[]
  meta: {
    current_page: number
    per_page: number
    total: number
    last_page: number
  }
}

export const priceListService = {
  async list(): Promise<PriceList[]> {
    const res = await api.get<{ data: PriceList[] }>('/price-lists')
    return res.data.data ?? []
  },

  async create(payload: PriceListPayload): Promise<PriceList> {
    const res = await api.post<{ data: PriceList }>('/price-lists', payload)
    return res.data.data
  },

  async update(id: number, payload: Partial<PriceListPayload>): Promise<PriceList> {
    const res = await api.patch<{ data: PriceList }>(`/price-lists/${id}`, payload)
    return res.data.data
  },

  async deactivate(id: number): Promise<void> {
    await api.delete(`/price-lists/${id}`)
  },

  async listItems(
    id: number,
    params?: { search?: string; only_overridden?: boolean; page?: number; per_page?: number },
  ): Promise<PriceListItemsResponse> {
    const res = await api.get<PriceListItemsResponse>(`/price-lists/${id}/items`, { params })
    return res.data
  },

  async bulkUpsertItems(
    id: number,
    items: Array<{ product_variant_unit_id: number; override_price: number | null }>,
  ): Promise<{ updated: number; cleared: number }> {
    const res = await api.put<{ data: { updated: number; cleared: number } }>(
      `/price-lists/${id}/items`,
      { items },
    )
    return res.data.data
  },
}
