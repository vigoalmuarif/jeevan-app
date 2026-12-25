import api from '@/core/api/axios'
import type { PaginatedMeta } from '../types/sales.types'
import type {
  Promotion,
  PromotionFormOptions,
  PromotionPayload,
  PromotionTargetOption,
} from '../types/promotion.types'

export const promotionService = {
  async list(params?: Record<string, unknown>): Promise<{ data: Promotion[]; meta: PaginatedMeta }> {
    const { data } = await api.get<{ data: Promotion[]; meta: PaginatedMeta }>('/sales/promotions', {
      params,
    })
    return data
  },

  async options(): Promise<PromotionFormOptions> {
    const { data } = await api.get<{ data: PromotionFormOptions }>('/sales/promotions/options')
    return data.data
  },

  async searchTargets(
    type: 'product' | 'category' | 'brand',
    search = '',
    limit = 20,
    signal?: AbortSignal,
  ): Promise<PromotionTargetOption[]> {
    const { data } = await api.get<{ data: PromotionTargetOption[] }>('/sales/promotions/targets/search', {
      params: { type, search, limit },
      signal,
    })
    return data.data ?? []
  },

  async show(id: number): Promise<Promotion> {
    const { data } = await api.get<{ data: Promotion }>(`/sales/promotions/${id}`)
    return data.data
  },

  async create(payload: PromotionPayload): Promise<{ data: Promotion; message: string }> {
    const { data } = await api.post<{ data: Promotion; message: string }>('/sales/promotions', payload)
    return data
  },

  async update(
    id: number,
    payload: Partial<PromotionPayload>,
  ): Promise<{ data: Promotion; message: string }> {
    const { data } = await api.patch<{ data: Promotion; message: string }>(
      `/sales/promotions/${id}`,
      payload,
    )
    return data
  },

  async destroy(id: number): Promise<{ message: string }> {
    const { data } = await api.delete<{ message: string }>(`/sales/promotions/${id}`)
    return data
  },
}
