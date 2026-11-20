import api from '@/core/api/axios'
import type { ServerTableResponse } from '@/core/types/data-table.types'
import type { ComboboxFetcher } from '@/core/composables/useComboBox'
import type {
  StockRequest,
  StockRequestListItem,
  StockRequestOptions,
  StockRequestPayload,
  StockRequestProductOption,
  LowStockSuggestion,
  ConvertToTransferPayload,
} from '../types/stock-request.types'
import type { StockTransfer } from '../types/stock-transfer.types'

export const stockRequestService = {
  async getOptions() {
    const { data } = await api.get<StockRequestOptions>('/stock-requests/options')
    return data
  },

  searchProductOptions: (async (search, params, options) => {
    const { data } = await api.get<{ data: StockRequestProductOption[] }>('/stock-requests/product-options', {
      params: { search, ...params },
      ...options,
    })
    return data.data
  }) satisfies ComboboxFetcher,

  async getLowStockSuggestions(destinationWarehouseId: number, branchId?: number | null) {
    const { data } = await api.get<{ data: LowStockSuggestion[] }>('/stock-requests/low-stock-suggestions', {
      params: {
        destination_warehouse_id: destinationWarehouseId,
        branch_id: branchId || undefined,
      },
    })
    return data.data
  },

  async show(id: number) {
    const { data } = await api.get<{ data: StockRequest }>(`/stock-requests/${id}`)
    return data.data
  },

  async store(payload: StockRequestPayload) {
    const { data } = await api.post<{ data: StockRequest }>('/stock-requests', payload)
    return data.data
  },

  async update(id: number, payload: StockRequestPayload) {
    const { data } = await api.patch<{ data: StockRequest }>(`/stock-requests/${id}`, payload)
    return data.data
  },

  async delete(id: number) {
    return api.delete(`/stock-requests/${id}`)
  },

  async submit(id: number) {
    const { data } = await api.post<{ data: StockRequest }>(`/stock-requests/${id}/submit`)
    return data.data
  },

  async approve(id: number, approvedItems?: Array<{ item_id: number; approved_base_quantity: number }>) {
    const { data } = await api.post<{ data: StockRequest }>(`/stock-requests/${id}/approve`, {
      approved_items: approvedItems,
    })
    return data.data
  },

  async reject(id: number, reason: string) {
    const { data } = await api.post<{ data: StockRequest }>(`/stock-requests/${id}/reject`, { reason })
    return data.data
  },

  async cancel(id: number, reason: string) {
    const { data } = await api.post<{ data: StockRequest }>(`/stock-requests/${id}/cancel`, { reason })
    return data.data
  },

  async convertToTransfer(id: number, payload: ConvertToTransferPayload) {
    const { data } = await api.post<{ data: StockTransfer; message: string }>(
      `/stock-requests/${id}/convert-to-transfer`,
      payload,
    )
    return data
  },

  async getData(params?: Record<string, unknown>) {
    const { data } = await api.get<ServerTableResponse<StockRequestListItem>>('/stock-requests', {
      params,
    })
    return data
  },
}

