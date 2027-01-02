import api from '@/core/api/axios'
import type { ServerTableResponse } from '@/core/types/data-table.types'
import type {
  StockOpnameCreatePayload,
  StockOpnameDetail,
  StockOpnameItem,
  StockOpnameItemsPage,
  StockOpnameListItem,
  StockOpnameOptions,
  StockOpnameProductOption,
  StockOpnameSaveCountItemPayload,
  StockOpnameSummary,
  StockOpnameVarianceReview,
} from '../types/stock-opname.types'

function triggerCsvDownload(blob: Blob, fallbackName: string, contentDisposition?: string): void {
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

export const stockOpnameService = {
  async getOptions(): Promise<StockOpnameOptions> {
    const { data } = await api.get<{ data: StockOpnameOptions }>('/stock-opnames/options')
    return data.data
  },

  async getSummary(params?: Record<string, unknown>): Promise<StockOpnameSummary> {
    const { data } = await api.get<{ data: StockOpnameSummary }>('/stock-opnames/summary', { params })
    return data.data
  },

  async searchProductOptions(warehouseId: number, search = '', perPage = 20): Promise<StockOpnameProductOption[]> {
    const { data } = await api.get<{ data: StockOpnameProductOption[] }>('/stock-opnames/product-options', {
      params: { warehouse_id: warehouseId, search, per_page: perPage },
    })
    return data.data
  },

  async getData(params?: Record<string, unknown>): Promise<ServerTableResponse<StockOpnameListItem>> {
    const { data } = await api.get<ServerTableResponse<StockOpnameListItem>>('/stock-opnames', { params })
    return data
  },

  async show(id: number): Promise<StockOpnameDetail> {
    const { data } = await api.get<{ data: StockOpnameDetail }>(`/stock-opnames/${id}`)
    return data.data
  },

  async store(payload: StockOpnameCreatePayload): Promise<{ opname: StockOpnameDetail; created_opnames: StockOpnameDetail[] }> {
    const { data } = await api.post<{ data: { opname: StockOpnameDetail; created_opnames: StockOpnameDetail[] } }>('/stock-opnames', payload)
    return data.data
  },

  async delete(id: number): Promise<void> {
    await api.delete(`/stock-opnames/${id}`)
  },

  async start(id: number): Promise<StockOpnameDetail> {
    const { data } = await api.post<{ data: StockOpnameDetail }>(`/stock-opnames/${id}/start`)
    return data.data
  },

  async getItems(id: number, params?: Record<string, unknown>): Promise<StockOpnameItemsPage> {
    const { data } = await api.get<{ data: StockOpnameItemsPage }>(`/stock-opnames/${id}/items`, { params })
    return data.data
  },

  async barcodeLookup(id: number, code: string, autoAdd = true): Promise<{ added: boolean; item: StockOpnameItem }> {
    const { data } = await api.get<{ data: { added: boolean; item: StockOpnameItem } }>(`/stock-opnames/${id}/barcode-lookup`, {
      params: { code, auto_add: autoAdd ? 1 : 0 },
    })
    return data.data
  },

  async addItems(id: number, productVariantIds: number[]): Promise<{ added_count: number; items: StockOpnameItem[] }> {
    const { data } = await api.post<{ data: { added_count: number; items: StockOpnameItem[] } }>(`/stock-opnames/${id}/items`, {
      product_variant_ids: productVariantIds,
    })
    return data.data
  },

  async saveCounts(id: number, items: StockOpnameSaveCountItemPayload[]): Promise<{
    saved_count: number
    items: StockOpnameItem[]
    opname: StockOpnameDetail
  }> {
    const { data } = await api.post<{ data: { saved_count: number; items: StockOpnameItem[]; opname: StockOpnameDetail } }>(`/stock-opnames/${id}/counts`, {
      items,
    })
    return data.data
  },

  async submit(id: number, options?: { treat_uncounted_as_zero?: boolean; skip_uncounted?: boolean }): Promise<StockOpnameDetail> {
    const { data } = await api.post<{ data: StockOpnameDetail }>(`/stock-opnames/${id}/submit`, options ?? {})
    return data.data
  },

  async getVarianceReview(id: number): Promise<StockOpnameVarianceReview> {
    const { data } = await api.get<{ data: StockOpnameVarianceReview }>(`/stock-opnames/${id}/variance-review`)
    return data.data
  },

  async requestRecount(id: number, itemIds: number[], recountNote: string): Promise<StockOpnameDetail> {
    const { data } = await api.post<{ data: StockOpnameDetail }>(`/stock-opnames/${id}/recount`, {
      item_ids: itemIds,
      recount_note: recountNote,
    })
    return data.data
  },

  async post(id: number, allowFastTrack = false): Promise<StockOpnameDetail> {
    const { data } = await api.post<{ data: StockOpnameDetail }>(`/stock-opnames/${id}/post`, {
      allow_fast_track: allowFastTrack,
    })
    return data.data
  },

  async cancel(id: number, cancelReason: string): Promise<StockOpnameDetail> {
    const { data } = await api.post<{ data: StockOpnameDetail }>(`/stock-opnames/${id}/cancel`, {
      cancel_reason: cancelReason,
    })
    return data.data
  },

  async exportWorksheetCsv(id: number, docNumber?: string): Promise<void> {
    const response = await api.get(`/stock-opnames/${id}/export-worksheet`, {
      params: { format: 'xlsx' },
      responseType: 'blob',
    })
    triggerCsvDownload(
      response.data as Blob,
      `lembar-kerja-opname-${docNumber ?? id}.xlsx`,
      response.headers['content-disposition'],
    )
  },

  async importWorksheetCsv(id: number, file: File): Promise<{ imported_items_count: number; opname: StockOpnameDetail }> {
    const formData = new FormData()
    formData.append('file', file)
    const { data } = await api.post<{ data: { imported_items_count: number; opname: StockOpnameDetail } }>(`/stock-opnames/${id}/import-worksheet`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return data.data
  },

  async exportVarianceCsv(id: number, docNumber?: string): Promise<void> {
    const response = await api.get(`/stock-opnames/${id}/export-variance`, { responseType: 'blob' })
    triggerCsvDownload(
      response.data as Blob,
      `laporan-selisih-opname-${docNumber ?? id}.csv`,
      response.headers['content-disposition'],
    )
  },
}
