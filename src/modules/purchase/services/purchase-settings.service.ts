import api from '@/core/api/axios'

export interface PurchasePrintSettings {
  paper_size: 'a4' | 'a5' | 'letter'
  orientation: 'portrait' | 'landscape'
  company_name: string
  address: string
  phone: string
  email: string
  tax_number: string
  footer_note: string
}

export type PrProductScope = 'all' | 'branch_soft' | 'branch_strict' | 'warehouse_type'

export interface PurchaseSettingsPayload {
  default_tax_id?: number | null
  default_tax_rate: number
  tax_in_cost: boolean
  prices_include_tax: boolean
  request_enabled: boolean
  separate_approver: boolean
  require_po: boolean
  price_variance_tolerance_percent: number
  block_invoice_on_variance_exceeded: boolean
  pr_product_scope?: PrProductScope
  print: PurchasePrintSettings
}

export const purchaseSettingsService = {
  async get() {
    const { data } = await api.get<{ data: PurchaseSettingsPayload }>('/purchase/settings')
    return data.data
  },

  async update(payload: PurchaseSettingsPayload) {
    const { data } = await api.put<{ data: PurchaseSettingsPayload }>('/purchase/settings', payload)
    return data.data
  },
}
