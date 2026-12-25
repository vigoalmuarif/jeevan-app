import api from '@/core/api/axios'
import type {
  BundleComponentSearchOption,
  BundleType,
  ProductBundle,
  ProductBundlePayload,
} from '../types/bundle.types'

export const bundleService = {
  async list(params?: {
    search?: string
    bundle_type?: BundleType | 'all' | ''
    is_active?: boolean | 'all' | ''
    per_page?: number
    page?: number
  }): Promise<{
    data: ProductBundle[]
    meta: { current_page: number; per_page: number; total: number; last_page: number }
  }> {
    const { data } = await api.get('/bundles', { params })
    return data
  },

  async show(id: number): Promise<ProductBundle> {
    const { data } = await api.get<{ data: ProductBundle }>(`/bundles/${id}`)
    return data.data
  },

  async searchComponents(
    params?: {
      search?: string
      limit?: number
    },
    signal?: AbortSignal,
  ): Promise<BundleComponentSearchOption[]> {
    const { data } = await api.get<{ data: BundleComponentSearchOption[] }>(
      '/bundles/component-search',
      { params, signal },
    )
    return data.data ?? []
  },

  async create(payload: ProductBundlePayload): Promise<{ data: ProductBundle; message: string }> {
    const { data } = await api.post<{ data: ProductBundle; message: string }>('/bundles', payload)
    return data
  },

  async update(
    id: number,
    payload: Partial<ProductBundlePayload>,
  ): Promise<{ data: ProductBundle; message: string }> {
    const { data } = await api.patch<{ data: ProductBundle; message: string }>(
      `/bundles/${id}`,
      payload,
    )
    return data
  },

  async remove(id: number): Promise<{ message: string }> {
    const { data } = await api.delete<{ message: string }>(`/bundles/${id}`)
    return data
  },
}
