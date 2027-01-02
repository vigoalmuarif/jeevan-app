import api from '@/core/api/axios'
import type { CashCategory, UpsertCashCategoryPayload } from '../types/finance-reporting.types'

export const cashCategoryService = {
  async list(params?: {
    search?: string
    direction?: 'in' | 'out'
    classification?: string
    per_page?: number
  }): Promise<{ data: CashCategory[] }> {
    const { data } = await api.get<{ data: CashCategory[] }>('/cash-categories', { params })
    return data
  },

  async options(direction?: 'in' | 'out'): Promise<CashCategory[]> {
    const { data } = await api.get<{ data: CashCategory[] }>('/cash-categories/options', {
      params: direction ? { direction } : undefined,
    })
    return data.data ?? []
  },

  async create(payload: UpsertCashCategoryPayload): Promise<{ data: CashCategory; message: string }> {
    const { data } = await api.post<{ data: CashCategory; message: string }>('/cash-categories', payload)
    return data
  },

  async update(id: number, payload: Partial<UpsertCashCategoryPayload>): Promise<{ data: CashCategory; message: string }> {
    const { data } = await api.patch<{ data: CashCategory; message: string }>(`/cash-categories/${id}`, payload)
    return data
  },

  async seedDefaults(): Promise<{ data: CashCategory[]; message: string }> {
    const { data } = await api.post<{ data: CashCategory[]; message: string }>('/cash-categories/seed-defaults')
    return data
  },

  async remove(id: number): Promise<void> {
    await api.delete(`/cash-categories/${id}`)
  },
}
