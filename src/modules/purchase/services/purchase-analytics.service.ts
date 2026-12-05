import api from '@/core/api/axios'

export interface PurchaseAnalyticsKpis {
  total_spend: string
  total_received: string
  total_payable: string
  overdue_payable: string
  open_po_count: number
  open_po_value: string
  total_returns: string
  return_rate_percent: number
}

export interface VendorScorecardRow {
  supplier_id: number
  supplier_name: string
  supplier_code: string | null
  receipt_count: number
  invoice_count: number
  return_count: number
  total_spend: string
  received_total: string
  total_returned: string
  return_rate_percent: number
  on_time_delivery_rate: number | null
  avg_lead_time_days: number | null
  price_variance_total: string
  score: number
  grade: 'A' | 'B' | 'C'
}

export interface TopPurchasedProduct {
  product_variant_id: number
  product_name: string
  variant_name: string | null
  sku: string
  total_base_qty: number
  total_spend: string
  avg_unit_cost: string
}

export interface PurchaseAnalyticsOverview {
  date_from: string | null
  date_to: string | null
  kpis: PurchaseAnalyticsKpis
  vendors: VendorScorecardRow[]
  top_products: TopPurchasedProduct[]
}

export const purchaseAnalyticsService = {
  async getOverview(params?: { date_from?: string; date_to?: string; branch_id?: number }) {
    const { data } = await api.get<{ data: PurchaseAnalyticsOverview }>('/purchase/analytics/overview', { params })
    return data.data
  },
}
