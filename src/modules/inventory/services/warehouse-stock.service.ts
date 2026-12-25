import api from '@/core/api/axios'
import type {
  QuickRestockPayload,
  UpsertWarehouseStockThresholdPayload,
  WarehouseStockConsolidatedItem,
  WarehouseStockDetail,
  WarehouseStockFilterOptions,
  WarehouseStockListItem,
  WarehouseStockSummary,
} from '@/core/types/warehouse-stock.types'
import type { ServerTableResponse } from '@/core/types/data-table.types'

export interface WarehouseStockQueryFilters {
  search?: string
  product_type?: string
  branch_id?: string | number
  warehouse_id?: string | number
  warehouse_role?: string
  category_id?: string | number
  stock_status?: string
  product_id?: string | number
}

function buildFilterParams(filters?: WarehouseStockQueryFilters) {
  if (!filters) return undefined
  const clean: Record<string, string | number> = {}
  for (const [key, val] of Object.entries(filters)) {
    if (val !== undefined && val !== null && val !== '') {
      clean[key] = val
    }
  }
  return Object.keys(clean).length > 0 ? { filter: clean } : undefined
}

export const warehouseStockService = {
  async getFilterOptions() {
    const { data } = await api.get<{ data: WarehouseStockFilterOptions }>('/warehouse-stocks/options')
    return data.data
  },

  async getSummary(filters?: WarehouseStockQueryFilters) {
    const { data } = await api.get<{ data: WarehouseStockSummary }>('/warehouse-stocks/summary', {
      params: buildFilterParams(filters),
    })
    return data.data
  },

  async getDetail(id: number) {
    const { data } = await api.get<{ data: WarehouseStockDetail }>(`/warehouse-stocks/${id}`)
    return data.data
  },

  async upsertThreshold(payload: UpsertWarehouseStockThresholdPayload) {
    const { data } = await api.put('/warehouse-stocks/thresholds', payload)
    return data.data
  },

  async deleteThreshold(thresholdId: number) {
    await api.delete(`/warehouse-stocks/thresholds/${thresholdId}`)
  },

  async getConsolidated(params?: { page?: number; per_page?: number; sort?: string; filters?: WarehouseStockQueryFilters }) {
    const { data } = await api.get<ServerTableResponse<WarehouseStockConsolidatedItem>>('/warehouse-stocks/consolidated', {
      params: {
        page: params?.page ?? 1,
        per_page: params?.per_page ?? 15,
        sort: params?.sort,
        ...(buildFilterParams(params?.filters) ?? {}),
      },
    })
    return data
  },

  async quickRestock(payload: QuickRestockPayload) {
    const { data } = await api.post('/warehouse-stocks/quick-restock', payload)
    return data.data
  },

  async exportCsv(filters?: WarehouseStockQueryFilters) {
    const response = await api.get<Blob>('/warehouse-stocks/export', {
      params: buildFilterParams(filters),
      responseType: 'blob',
    })

    const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    const disposition = response.headers['content-disposition'] as string | undefined
    const matchedName = disposition?.match(/filename="?([^"]+)"?/i)?.[1]
    link.href = url
    link.download = matchedName ?? `stok-produk-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)
  },

  async getData() {
    const { data } = await api.get<ServerTableResponse<WarehouseStockListItem>>('/warehouse-stocks')
    return data
  },

  async getByProductId(productId: number) {
    const { data } = await api.get<ServerTableResponse<WarehouseStockListItem>>('/warehouse-stocks', {
      params: {
        'filter[product_id]': productId,
        per_page: 100,
      },
    })
    return data.data
  },
}
