import api from '@/core/api/axios'
import type { ProfitLossReport } from '../types/finance-reporting.types'

export interface ProfitLossFilters {
  date_from?: string
  date_to?: string
  branch_id?: number | null
  include_inventory_loss?: boolean
}

export const profitLossService = {
  async fetch(filters: ProfitLossFilters): Promise<ProfitLossReport> {
    const params: Record<string, string | number> = {}
    if (filters.date_from) params.date_from = filters.date_from
    if (filters.date_to) params.date_to = filters.date_to
    if (filters.branch_id) params.branch_id = filters.branch_id
    if (filters.include_inventory_loss !== undefined) {
      params.include_inventory_loss = filters.include_inventory_loss ? 1 : 0
    }

    const { data } = await api.get<{ data: ProfitLossReport }>('/finance/profit-loss', { params })
    return data.data
  },

  async exportCsv(filters: ProfitLossFilters): Promise<void> {
    const params: Record<string, string | number> = {}
    if (filters.date_from) params.date_from = filters.date_from
    if (filters.date_to) params.date_to = filters.date_to
    if (filters.branch_id) params.branch_id = filters.branch_id
    if (filters.include_inventory_loss !== undefined) {
      params.include_inventory_loss = filters.include_inventory_loss ? 1 : 0
    }

    const response = await api.get('/finance/profit-loss/export', {
      params,
      responseType: 'blob',
    })

    const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    const disposition = String(response.headers['content-disposition'] ?? '')
    const match = disposition.match(/filename="?([^"]+)"?/)
    link.download = match?.[1] || 'laporan-laba-rugi.csv'
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)
  },
}
