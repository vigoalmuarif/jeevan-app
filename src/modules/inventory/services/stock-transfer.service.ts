import api from '@/core/api/axios'
import type { ComboboxFetcher } from '@/core/composables/useComboBox'
import type {
  ApprovedStockRequestOption,
  StockTransfer,
  StockTransferOptions,
  StockTransferPayload,
  StockTransferProductOption,
  StockTransferSummary,
} from '../types/stock-transfer.types'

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

export const stockTransferService = {
  async getOptions(): Promise<StockTransferOptions> {
    const { data } = await api.get<{ data: StockTransferOptions }>('/stock-transfers/options')
    return data.data
  },

  async getApprovedRequests(params?: {
    from_warehouse_id?: number
    search?: string
    limit?: number
  }): Promise<ApprovedStockRequestOption[]> {
    const { data } = await api.get<{ data: ApprovedStockRequestOption[] }>('/stock-transfers/approved-requests', {
      params,
    })
    return data.data
  },

  async getSummary(params?: Record<string, unknown>): Promise<StockTransferSummary> {
    const { data } = await api.get<{ data: StockTransferSummary }>('/stock-transfers/summary', { params })
    return data.data
  },

  async exportCsv(params?: Record<string, unknown>) {
    const response = await api.get<Blob>('/stock-transfers/export', {
      params,
      responseType: 'blob',
    })
    triggerCsvDownload(
      response.data,
      `transfer-stok-${new Date().toISOString().slice(0, 10)}.csv`,
      response.headers['content-disposition'],
    )
  },

  searchProductOptions: (async (search, params, options) => {
    const { data } = await api.get<{ data: StockTransferProductOption[] }>('/stock-transfers/product-options', {
      params: { search, ...params },
      ...options,
    })
    return data.data
  }) satisfies ComboboxFetcher,

  async show(id: number): Promise<StockTransfer> {
    const { data } = await api.get<{ data: StockTransfer }>(`/stock-transfers/${id}`)
    return data.data
  },

  async store(payload: StockTransferPayload): Promise<StockTransfer> {
    const { data } = await api.post<{ data: StockTransfer }>('/stock-transfers', payload)
    return data.data
  },

  async update(id: number, payload: StockTransferPayload): Promise<StockTransfer> {
    const { data } = await api.patch<{ data: StockTransfer }>(`/stock-transfers/${id}`, payload)
    return data.data
  },

  async destroy(id: number): Promise<void> {
    await api.delete(`/stock-transfers/${id}`)
  },

  async ship(id: number): Promise<StockTransfer> {
    const { data } = await api.post<{ data: StockTransfer }>(`/stock-transfers/${id}/ship`)
    return data.data
  },

  async receive(
    id: number,
    payload: {
      received?: Record<number, number | string>
      received_units?: Record<number, number | string>
      receive_notes?: string | null
    },
  ): Promise<StockTransfer> {
    const { data } = await api.post<{ data: StockTransfer }>(`/stock-transfers/${id}/receive`, payload)
    return data.data
  },

  async cancel(id: number, reason: string): Promise<StockTransfer> {
    const { data } = await api.post<{ data: StockTransfer }>(`/stock-transfers/${id}/cancel`, { reason })
    return data.data
  },
}
