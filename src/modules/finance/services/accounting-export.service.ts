import api from '@/core/api/axios'
import type {
  AccountingExportDataset,
  AccountingExportLogItem,
  AccountingExportPreset,
  AccountingExportPreview,
} from '../types/finance-reporting.types'

export interface AccountingExportFilters {
  preset: AccountingExportPreset
  dataset: AccountingExportDataset
  date_from?: string
  date_to?: string
  branch_id?: number | null
}

export const accountingExportService = {
  async preview(filters: AccountingExportFilters): Promise<AccountingExportPreview> {
    const params: Record<string, string | number> = {
      preset: filters.preset,
      dataset: filters.dataset,
    }
    if (filters.date_from) params.date_from = filters.date_from
    if (filters.date_to) params.date_to = filters.date_to
    if (filters.branch_id) params.branch_id = filters.branch_id

    const { data } = await api.get<{ data: AccountingExportPreview }>(
      '/finance/accounting-export/preview',
      { params },
    )
    return data.data
  },

  async download(filters: AccountingExportFilters): Promise<void> {
    const params: Record<string, string | number> = {
      preset: filters.preset,
      dataset: filters.dataset,
    }
    if (filters.date_from) params.date_from = filters.date_from
    if (filters.date_to) params.date_to = filters.date_to
    if (filters.branch_id) params.branch_id = filters.branch_id

    const response = await api.get('/finance/accounting-export/download', {
      params,
      responseType: 'blob',
    })

    const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    const disposition = String(response.headers['content-disposition'] ?? '')
    const match = disposition.match(/filename="?([^"]+)"?/)
    link.download = match?.[1] || `export-${filters.preset}-${filters.dataset}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)
  },

  async history(limit = 20): Promise<AccountingExportLogItem[]> {
    const { data } = await api.get<{ data: AccountingExportLogItem[] }>(
      '/finance/accounting-export/history',
      { params: { limit } },
    )
    return data.data ?? []
  },
}
