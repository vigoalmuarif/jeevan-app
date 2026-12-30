import api from '@/core/api/axios'
import type { KitchenVoidFilterOptions } from '../types/kitchen-void.types'

export interface KitchenVoidExportFilters {
  search?: string
  branch_id?: string
  reason_code?: string
  requested_by?: string
  authorized_by?: string
  date_from?: string
  date_to?: string
}

export const kitchenVoidService = {
  async getOptions(): Promise<KitchenVoidFilterOptions> {
    const { data } = await api.get<{ data: KitchenVoidFilterOptions }>(
      '/sales/reports/kitchen-voids/options',
    )
    return data.data
  },

  async exportCsv(filters: KitchenVoidExportFilters): Promise<void> {
    const params: Record<string, string> = {}
    if (filters.search?.trim()) params['filter[search]'] = filters.search.trim()
    if (filters.branch_id) params['filter[branch_id]'] = filters.branch_id
    if (filters.reason_code) params['filter[reason_code]'] = filters.reason_code
    if (filters.requested_by) params['filter[requested_by]'] = filters.requested_by
    if (filters.authorized_by) params['filter[authorized_by]'] = filters.authorized_by
    if (filters.date_from) params['filter[date_from]'] = filters.date_from
    if (filters.date_to) params['filter[date_to]'] = filters.date_to

    const response = await api.get('/sales/reports/kitchen-voids/export', {
      params,
      responseType: 'blob',
    })

    const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    const disposition = String(response.headers['content-disposition'] ?? '')
    const match = disposition.match(/filename="?([^"]+)"?/)
    link.download = match?.[1] || 'audit-void-dapur.csv'
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)
  },
}
