import api from '@/core/api/axios'
import type {
  DashboardBootstrapData,
  DashboardFilterParams,
  DashboardInventoryData,
  DashboardPurchaseData,
  DashboardSalesData,
} from '../types/dashboard.types'

interface ApiEnvelope<T> {
  success: boolean
  message?: string
  data: T
}

function cleanParams(params: DashboardFilterParams): Record<string, string | number> {
  const out: Record<string, string | number> = {}
  if (params.preset) out.preset = params.preset
  if (params.preset === 'custom') {
    if (params.date_from) out.date_from = params.date_from
    if (params.date_to) out.date_to = params.date_to
  }
  if (params.branch_id !== undefined && params.branch_id !== null) {
    out.branch_id = params.branch_id
  }
  if (params.warehouse_id !== undefined && params.warehouse_id !== null) {
    out.warehouse_id = params.warehouse_id
  }
  if (params.top_products_by) {
    out.top_products_by = params.top_products_by
  }
  if (params.fresh) {
    out.fresh = 1
  }
  return out
}

export const dashboardService = {
  async getBootstrap(): Promise<DashboardBootstrapData> {
    const res = await api.get<ApiEnvelope<DashboardBootstrapData>>('/dashboard/bootstrap')
    return res.data.data
  },

  async getSalesOverview(params: DashboardFilterParams = {}): Promise<DashboardSalesData> {
    const res = await api.get<ApiEnvelope<DashboardSalesData>>('/dashboard/sales', {
      params: cleanParams(params),
    })
    return res.data.data
  },

  async getInventoryOverview(params: DashboardFilterParams = {}): Promise<DashboardInventoryData> {
    const res = await api.get<ApiEnvelope<DashboardInventoryData>>('/dashboard/inventory', {
      params: cleanParams(params),
    })
    return res.data.data
  },

  async getPurchaseOverview(params: DashboardFilterParams = {}): Promise<DashboardPurchaseData> {
    const res = await api.get<ApiEnvelope<DashboardPurchaseData>>('/dashboard/purchase', {
      params: cleanParams(params),
    })
    return res.data.data
  },
}
