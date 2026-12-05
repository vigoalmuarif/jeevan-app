import api from '@/core/api/axios'

export type ExpiryStatus = 'expired' | 'expiring_30' | 'expiring_90' | 'safe'

export interface StockBatchItem {
  id: number
  warehouse_id: number
  warehouse_name: string
  product_variant_id: number
  product_name: string
  variant_name: string | null
  sku: string
  batch_number: string
  expiry_date: string
  days_until_expiry: number
  expiry_status: ExpiryStatus
  qty_received: string
  quantity: string
  unit_cost: string
  stock_value: string
  received_at: string | null
  notes: string | null
}

export interface StockBatchMonitoringResponse {
  summary: {
    total_batches: number
    expired_count: number
    expiring_30_count: number
    expiring_90_count: number
    safe_count: number
    expired_value: string
    expiring_30_value: string
  }
  items: StockBatchItem[]
}

export interface StockBatchOptions {
  warehouses: Array<{ id: number; name: string; code: string }>
}

export const stockBatchService = {
  async getOptions(): Promise<StockBatchOptions> {
    const { data } = await api.get<{ data: StockBatchOptions }>('/stock-batches/options')
    return data.data
  },

  async monitoring(params: {
    warehouse_id?: number | null
    status?: string
    search?: string
    include_empty?: boolean
  } = {}): Promise<StockBatchMonitoringResponse> {
    const { data } = await api.get<{ data: StockBatchMonitoringResponse }>('/stock-batches', {
      params,
    })
    return data.data
  },
}
