import api from '@/core/api/axios'
import type { ServerTableResponse } from '@/core/types/data-table.types'
import type { ComboboxFetcher } from '@/core/composables/useComboBox'
import type {
  StockAdjustment,
  StockAdjustmentFilterOptions,
  StockAdjustmentListItem,
  StockAdjustmentPayload,
  StockAdjustmentProductOption,
  StockAdjustmentSummary,
} from '../types/stock-adjustment.types'

function triggerCsvDownload(blob: Blob, fallbackName: string, contentDisposition?: string) {
  let filename = fallbackName
  if (contentDisposition) {
    const match = /filename="?([^";]+)"?/i.exec(contentDisposition)
    if (match?.[1]) {
      filename = match[1]
    }
  }
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export const stockAdjustmentService = {
  async getFilterOptions() {
    const { data } = await api.get<{ data: StockAdjustmentFilterOptions }>('/stock-adjustments/options')
    return data.data
  },

  async getSummary(params?: Record<string, unknown>) {
    const { data } = await api.get<{ data: StockAdjustmentSummary }>('/stock-adjustments/summary', { params })
    return data.data
  },

  searchProductOptions: (async (search, params, options) => {
    const { data } = await api.get<{ data: StockAdjustmentProductOption[] }>('/stock-adjustments/product-options', {
      params: { search, ...params },
      ...options,
    })
    return data.data
  }) satisfies ComboboxFetcher,

  async getWarehouseSnapshot(params: {
    warehouse_id: number
    category_id?: number
    product_type?: string
    include_zero?: boolean
    limit?: number
  }) {
    const { data } = await api.get<{ data: StockAdjustmentProductOption[] }>('/stock-adjustments/warehouse-snapshot', {
      params,
    })
    return data.data
  },

  async exportCsv(params?: Record<string, unknown>) {
    const response = await api.get('/stock-adjustments/export', {
      params,
      responseType: 'blob',
    })
    triggerCsvDownload(
      response.data as Blob,
      `penyesuaian-stok-${new Date().toISOString().slice(0, 10)}.csv`,
      response.headers['content-disposition'],
    )
  },

  async show(id: number) {
    const { data } = await api.get<{ data: StockAdjustment }>(`/stock-adjustments/${id}`)
    return data.data
  },

  async store(payload: StockAdjustmentPayload) {
    const { data } = await api.post<{ data: StockAdjustment }>('/stock-adjustments', payload)
    return data.data
  },

  async update(id: number, payload: StockAdjustmentPayload) {
    const { data } = await api.patch<{ data: StockAdjustment }>(`/stock-adjustments/${id}`, payload)
    return data.data
  },

  async delete(id: number) {
    return api.delete(`/stock-adjustments/${id}`)
  },

  async post(id: number) {
    const { data } = await api.post<{ data: StockAdjustment }>(`/stock-adjustments/${id}/post`)
    return data.data
  },

  async void(id: number, voidReason: string) {
    const { data } = await api.post<{ data: StockAdjustment }>(`/stock-adjustments/${id}/void`, {
      void_reason: voidReason,
    })
    return data.data
  },

  async getData(params?: Record<string, unknown>) {
    const { data } = await api.get<ServerTableResponse<StockAdjustmentListItem>>('/stock-adjustments', { params })
    return data
  },
}
