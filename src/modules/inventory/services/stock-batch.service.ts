import api from '@/core/api/axios'
import type { WarehouseRole, WarehouseStockBranchRef } from '@/core/types/warehouse-stock.types'

export type ExpiryStatus = 'expired' | 'expiring_30' | 'expiring_90' | 'safe'

export interface StockBatchItem {
  id: number
  warehouse_id: number
  warehouse_name: string
  warehouse_code: string | null
  warehouse_role: WarehouseRole
  branches: WarehouseStockBranchRef[]
  product_id: number
  product_variant_id: number
  product_name: string
  variant_name: string | null
  sku: string
  base_unit_name: string
  base_unit_code: string
  batch_number: string
  expiry_date: string
  days_until_expiry: number
  expiry_status: ExpiryStatus
  qty_received: string
  quantity: string
  can_view_cost: boolean
  unit_cost: string | null
  stock_value: string | null
  warehouse_on_hand: number
  variant_batches_total: number
  has_drift: boolean
  received_at: string | null
  notes: string | null
}

export interface StockBatchSummary {
  total_batches: number
  expired_count: number
  expiring_30_count: number
  expiring_90_count: number
  safe_count: number
  expired_value: string | null
  expiring_30_value: string | null
  can_view_cost: boolean
  critical_days: number
  warning_days: number
}

export interface StockBatchMeta {
  current_page: number
  per_page: number
  total: number
  last_page: number
}

export interface StockBatchMonitoringResponse {
  summary: StockBatchSummary
  items: StockBatchItem[]
  meta: StockBatchMeta
}

export interface StockBatchOptions {
  branches: Array<{ id: number; name: string; code: string }>
  warehouses: Array<{
    id: number
    name: string
    code: string
    type: string
    warehouse_role: WarehouseRole
    branch_id: number | null
    branch_ids: number[]
  }>
  thresholds: {
    critical_days: number
    warning_days: number
  }
}

export interface StockBatchMutationTrace {
  id: number
  stock_mutation_id: number
  mutation_type: string
  quantity: number
  unit_cost: number | null
  reference_type: string | null
  reference_number: string | null
  notes: string | null
  mutated_at: string | null
}

export interface StockBatchDetailResponse {
  batch: StockBatchItem
  mutations: StockBatchMutationTrace[]
}

export interface StockBatchQueryParams {
  branch_id?: number | null
  warehouse_id?: number | null
  warehouse_role?: string
  status?: string
  search?: string
  include_empty?: boolean
  sort?: string
  page?: number
  per_page?: number
}

export interface WriteOffStockBatchPayload {
  quantity: number
  note: string
  reference_no?: string | null
}

function cleanParams(params: StockBatchQueryParams): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {}
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      out[k] = v
    }
  }
  return out
}

export const stockBatchService = {
  async getOptions(): Promise<StockBatchOptions> {
    const { data } = await api.get<{ data: StockBatchOptions }>('/stock-batches/options')
    return data.data
  },

  async monitoring(params: StockBatchQueryParams = {}, signal?: AbortSignal): Promise<StockBatchMonitoringResponse> {
    const { data } = await api.get<{ data: StockBatchMonitoringResponse }>('/stock-batches', {
      params: cleanParams(params),
      signal,
    })
    return data.data
  },

  async getDetail(id: number): Promise<StockBatchDetailResponse> {
    const { data } = await api.get<{ data: StockBatchDetailResponse }>(`/stock-batches/${id}`)
    return data.data
  },

  async writeOff(id: number, payload: WriteOffStockBatchPayload) {
    const { data } = await api.post(`/stock-batches/${id}/write-off`, payload)
    return data.data
  },

  async exportCsv(params: StockBatchQueryParams = {}) {
    const response = await api.get<Blob>('/stock-batches/export', {
      params: cleanParams(params),
      responseType: 'blob',
    })

    const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    const disposition = response.headers['content-disposition'] as string | undefined
    const matchedName = disposition?.match(/filename="?([^"]+)"?/i)?.[1]
    link.href = url
    link.download = matchedName ?? `batch-kedaluwarsa-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)
  },
}
