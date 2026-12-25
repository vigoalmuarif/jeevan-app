import api from '@/core/api/axios'
import type {
  ReasonCategory,
  ReasonCodeItem,
  ReasonCodeListParams,
  ReasonCodeListResponse,
  ReasonCodePayload,
} from '../types/reason-code.types'

export const reasonCodeService = {
  async list(params: ReasonCodeListParams = {}): Promise<ReasonCodeListResponse> {
    const query: Record<string, string | number> = {}
    if (params.search && params.search.trim() !== '') {
      query.search = params.search.trim()
    }
    if (params.category) {
      query.category = params.category
    }
    if (params.is_active !== '' && params.is_active !== undefined) {
      query.is_active = params.is_active ? 1 : 0
    }
    if (params.requires_note !== '' && params.requires_note !== undefined) {
      query.requires_note = params.requires_note ? 1 : 0
    }
    if (params.requires_approval !== '' && params.requires_approval !== undefined) {
      query.requires_approval = params.requires_approval ? 1 : 0
    }
    if (params.page) {
      query.page = params.page
    }
    if (params.per_page) {
      query.per_page = params.per_page
    }

    const { data } = await api.get<{
      data: ReasonCodeItem[]
      meta: ReasonCodeListResponse['meta']
    }>('/reason-codes', { params: query })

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

  async options(category?: ReasonCategory): Promise<ReasonCodeItem[]> {
    const { data } = await api.get<{ data: ReasonCodeItem[] }>('/reason-codes/options', {
      params: category ? { category } : undefined,
    })
    return data.data ?? []
  },

  async create(payload: ReasonCodePayload): Promise<ReasonCodeItem> {
    const { data } = await api.post<{ data: ReasonCodeItem }>('/reason-codes', payload)
    return data.data
  },

  async update(id: number, payload: Partial<ReasonCodePayload>): Promise<ReasonCodeItem> {
    const { data } = await api.patch<{ data: ReasonCodeItem }>(`/reason-codes/${id}`, payload)
    return data.data
  },

  async seedDefaults(): Promise<ReasonCodeItem[]> {
    const { data } = await api.post<{ data: ReasonCodeItem[] }>('/reason-codes/seed-defaults')
    return data.data ?? []
  },

  async remove(id: number): Promise<void> {
    await api.delete(`/reason-codes/${id}`)
  },
}
