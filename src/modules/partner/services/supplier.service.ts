import api from '@/core/api/axios'
import type { ServerTableResponse } from '@/core/types/data-table.types'
import type {
  Supplier,
  SupplierListItem,
  SupplierPayload,
  SupplierProductsResponse,
  SupplierUpdatePayload,
} from '@/core/types/supplier.types'

export const supplierService = {
  async getData() {
    const { data } = await api.get<ServerTableResponse<SupplierListItem>>('/partner/suppliers')
    return data
  },

  async store(payload: SupplierPayload) {
    const { data } = await api.post<{ data: Supplier}>(`/partner/suppliers`, payload)
    return data
  },

  async edit(id: number | string) {
    const { data } = await api.get<{ data: Supplier}>(`/partner/suppliers/${id}/edit`)
    return data
  },

  async update(payload: SupplierUpdatePayload, id: string | number) {
    const { data } = await api.patch<{ data: Supplier }>(`/partner/suppliers/${id}`, payload)
    return data
  },

  async delete(id: number) {
    const { data } = await api.delete(`/partner/suppliers/${id}`)
    return data
  },

  async getProducts(
    supplierId: number | string,
    params?: { search?: string; page?: number; per_page?: number },
  ) {
    const { data } = await api.get<SupplierProductsResponse>(
      `/partner/suppliers/${supplierId}/products`,
      { params },
    )
    return data
  },

  async search(
    query: string,
    params?: Record<string, unknown>,
    options?: Record<string, unknown>,
  ) {
    const baseFilter =
      params && typeof params.filter === 'object' && params.filter !== null
        ? (params.filter as Record<string, unknown>)
        : {}
    const restParams = params ? { ...params } : {}
    delete restParams.filter

    const filter: Record<string, unknown> = { ...baseFilter }
    if (query.trim()) {
      filter.search = query.trim()
    }

    const { data } = await api.get<{ data: SupplierListItem[] }>('/partner/suppliers', {
      params: {
        per_page: 20,
        ...restParams,
        ...(Object.keys(filter).length > 0 ? { filter } : {}),
      },
      ...options,
    })
    return data.data
  },

}