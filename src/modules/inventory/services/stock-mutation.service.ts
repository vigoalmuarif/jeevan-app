import api from '@/core/api/axios'
import type { ServerTableResponse } from '@/core/types/data-table.types'
import type {
  StockCardResponse,
  StockMutationFilterOptions,
  StockMutationListItem,
  StockMutationSummary,
  StockMutationVariantOption,
} from '@/core/types/stock-mutation.types'

export interface StockCardQueryParams {
  warehouse_id: number
  product_variant_id: number
  date_from?: string | null
  date_to?: string | null
  page?: number
  per_page?: number
}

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

export const stockMutationService = {
  async getData(params?: Record<string, unknown>) {
    const { data } = await api.get<ServerTableResponse<StockMutationListItem>>('/stock-mutations', { params })
    return data
  },

  async getFilterOptions() {
    const { data } = await api.get<{ data: StockMutationFilterOptions }>('/stock-mutations/options')
    return data.data
  },

  async getSummary(params?: Record<string, unknown>) {
    const { data } = await api.get<{ data: StockMutationSummary }>('/stock-mutations/summary', { params })
    return data.data
  },

  async getVariantOptions(params?: { search?: string; warehouse_id?: number; limit?: number }) {
    const { data } = await api.get<{ data: StockMutationVariantOption[] }>('/stock-mutations/variant-options', {
      params,
    })
    return data.data
  },

  async getDetail(id: number) {
    const { data } = await api.get<{ data: StockMutationListItem }>(`/stock-mutations/${id}`)
    return data.data
  },

  async getStockCard(params: StockCardQueryParams) {
    const cleanParams: Record<string, unknown> = {
      warehouse_id: params.warehouse_id,
      product_variant_id: params.product_variant_id,
      page: params.page ?? 1,
      per_page: params.per_page ?? 50,
    }
    if (params.date_from) cleanParams.date_from = params.date_from
    if (params.date_to) cleanParams.date_to = params.date_to

    const { data } = await api.get<{ data: StockCardResponse }>('/stock-mutations/stock-card', {
      params: cleanParams,
    })
    return data.data
  },

  async exportCsv(params?: Record<string, unknown>) {
    const response = await api.get('/stock-mutations/export', {
      params,
      responseType: 'blob',
    })
    triggerCsvDownload(
      response.data as Blob,
      `mutasi-stok-${new Date().toISOString().slice(0, 10)}.csv`,
      response.headers['content-disposition'],
    )
  },

  async exportStockCardCsv(params: StockCardQueryParams) {
    const cleanParams: Record<string, unknown> = {
      warehouse_id: params.warehouse_id,
      product_variant_id: params.product_variant_id,
    }
    if (params.date_from) cleanParams.date_from = params.date_from
    if (params.date_to) cleanParams.date_to = params.date_to

    const response = await api.get('/stock-mutations/stock-card/export', {
      params: cleanParams,
      responseType: 'blob',
    })
    triggerCsvDownload(
      response.data as Blob,
      `kartu-stok-${new Date().toISOString().slice(0, 10)}.csv`,
      response.headers['content-disposition'],
    )
  },
}
