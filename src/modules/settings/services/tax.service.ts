import api from '@/core/api/axios'
import type {
  TaxDefaultTarget,
  TaxItem,
  TaxListParams,
  TaxListResponse,
  TaxPayload,
} from '../types/tax.types'

export const taxService = {
  async list(params: TaxListParams = {}): Promise<TaxListResponse> {
    const query: Record<string, string | number | boolean> = {}
    if (params.search && params.search.trim() !== '') {
      query.search = params.search.trim()
    }
    if (params.scope) {
      query.scope = params.scope
    }
    if (params.type) {
      query.type = params.type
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
      data: TaxItem[]
      meta: TaxListResponse['meta']
    }>('/taxes', { params: query })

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

  async options(scope?: 'sales' | 'purchase'): Promise<TaxItem[]> {
    const { data } = await api.get<{ data: TaxItem[] }>('/taxes/options', {
      params: scope ? { scope } : undefined,
    })
    return data.data ?? []
  },

  async create(payload: TaxPayload): Promise<TaxItem> {
    const { data } = await api.post<{ data: TaxItem }>('/taxes', payload)
    return data.data
  },

  async update(id: number, payload: Partial<TaxPayload>): Promise<TaxItem> {
    const { data } = await api.patch<{ data: TaxItem }>(`/taxes/${id}`, payload)
    return data.data
  },

  async setDefault(id: number, target: TaxDefaultTarget): Promise<TaxItem> {
    const { data } = await api.post<{ data: TaxItem }>(`/taxes/${id}/set-default`, { target })
    return data.data
  },

  async seedDefaults(): Promise<TaxItem[]> {
    const { data } = await api.post<{ data: TaxItem[] }>('/taxes/seed-defaults')
    return data.data ?? []
  },

  async remove(id: number): Promise<void> {
    await api.delete(`/taxes/${id}`)
  },
}
