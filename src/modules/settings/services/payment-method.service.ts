import api from '@/core/api/axios'
import type {
  PaymentMethodDefaultTarget,
  PaymentMethodItem,
  PaymentMethodListParams,
  PaymentMethodListResponse,
  PaymentMethodPayload,
} from '../types/payment-master.types'

export const paymentMethodService = {
  async list(params: PaymentMethodListParams = {}): Promise<PaymentMethodListResponse> {
    const query: Record<string, string | number> = {}
    if (params.search && params.search.trim() !== '') {
      query.search = params.search.trim()
    }
    if (params.category) {
      query.category = params.category
    }
    if (params.scope) {
      query.scope = params.scope
    }
    if (params.is_active !== '' && params.is_active !== undefined) {
      query.is_active = params.is_active ? 1 : 0
    }
    if (params.page) {
      query.page = params.page
    }
    if (params.per_page) {
      query.per_page = params.per_page
    }

    const { data } = await api.get<{
      data: PaymentMethodItem[]
      meta: PaymentMethodListResponse['meta']
    }>('/payment-methods', { params: query })

    return {
      data: data.data ?? [],
      meta: data.meta ?? {
        current_page: 1,
        per_page: 15,
        total: 0,
        last_page: 1,
      },
    }
  },

  async options(scope?: 'sales' | 'purchase'): Promise<PaymentMethodItem[]> {
    const { data } = await api.get<{ data: PaymentMethodItem[] }>('/payment-methods/options', {
      params: scope ? { scope } : undefined,
    })
    return data.data ?? []
  },

  async create(payload: PaymentMethodPayload): Promise<PaymentMethodItem> {
    const { data } = await api.post<{ data: PaymentMethodItem }>('/payment-methods', payload)
    return data.data
  },

  async update(id: number, payload: Partial<PaymentMethodPayload>): Promise<PaymentMethodItem> {
    const { data } = await api.patch<{ data: PaymentMethodItem }>(`/payment-methods/${id}`, payload)
    return data.data
  },

  async setDefault(id: number, target: PaymentMethodDefaultTarget): Promise<PaymentMethodItem> {
    const { data } = await api.post<{ data: PaymentMethodItem }>(`/payment-methods/${id}/set-default`, { target })
    return data.data
  },

  async seedDefaults(): Promise<PaymentMethodItem[]> {
    const { data } = await api.post<{ data: PaymentMethodItem[] }>('/payment-methods/seed-defaults')
    return data.data ?? []
  },

  async remove(id: number): Promise<void> {
    await api.delete(`/payment-methods/${id}`)
  },
}
