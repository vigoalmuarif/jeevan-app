import api from '@/core/api/axios'
import type {
  PaginatedMeta,
  PosDiscountOptionsResponse,
  PricingEvaluatePayload,
  PricingEvaluateResponse,
  SalesDiscount,
  SalesDiscountPayload,
} from '../types/sales.types'

export const discountService = {
  async list(params?: Record<string, unknown>): Promise<{ data: SalesDiscount[]; meta: PaginatedMeta }> {
    const { data } = await api.get<{ data: SalesDiscount[]; meta: PaginatedMeta }>('/sales/discounts', {
      params,
    })
    return data
  },

  async getPosOptions(params?: {
    branch_id?: number | null
    order_type?: string | null
  }): Promise<PosDiscountOptionsResponse> {
    const { data } = await api.get<{ data: PosDiscountOptionsResponse }>('/sales/discounts/pos-options', {
      params,
    })
    return data.data
  },

  async show(id: number): Promise<SalesDiscount> {
    const { data } = await api.get<{ data: SalesDiscount }>(`/sales/discounts/${id}`)
    return data.data
  },

  async create(payload: SalesDiscountPayload): Promise<{ data: SalesDiscount; message: string }> {
    const { data } = await api.post<{ data: SalesDiscount; message: string }>('/sales/discounts', payload)
    return data
  },

  async update(
    id: number,
    payload: Partial<SalesDiscountPayload>,
  ): Promise<{ data: SalesDiscount; message: string }> {
    const { data } = await api.patch<{ data: SalesDiscount; message: string }>(
      `/sales/discounts/${id}`,
      payload,
    )
    return data
  },

  async destroy(id: number): Promise<{ message: string }> {
    const { data } = await api.delete<{ message: string }>(`/sales/discounts/${id}`)
    return data
  },

  async evaluatePricing(
    payload: PricingEvaluatePayload,
    signal?: AbortSignal,
  ): Promise<PricingEvaluateResponse> {
    const { data } = await api.post<{ data: PricingEvaluateResponse }>('/sales/pricing/evaluate', payload, {
      signal,
    })
    return data.data
  },
}
