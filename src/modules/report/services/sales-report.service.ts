import api from '@/core/api/axios'
import type {
  ItemSalesReport,
  PaymentChannelReport,
  SalesReportBaseFilters,
  SalesReportOptions,
  SalesSummaryReport,
  TaxReport,
} from '../types/sales-report.types'

type SalesReportEndpoint = 'summary' | 'items' | 'payments' | 'taxes'
type ExportFormat = 'xlsx' | 'pdf'

function buildParams(filters: SalesReportBaseFilters, extra?: Record<string, string>): Record<string, string | number> {
  const params: Record<string, string | number> = { ...extra }
  if (filters.date_from) params.date_from = filters.date_from
  if (filters.date_to) params.date_to = filters.date_to
  if (filters.branch_id) params.branch_id = filters.branch_id
  if (filters.group_by) params.group_by = filters.group_by
  if (filters.search) params.search = filters.search
  return params
}

export const salesReportService = {
  async getOptions(): Promise<SalesReportOptions> {
    const { data } = await api.get<{ data: SalesReportOptions }>('/sales/reports/options')
    return data.data
  },

  async getSummary(filters: SalesReportBaseFilters): Promise<SalesSummaryReport> {
    const { data } = await api.get<{ data: SalesSummaryReport }>('/sales/reports/summary', {
      params: buildParams(filters),
    })
    return data.data
  },

  async getItems(filters: SalesReportBaseFilters): Promise<ItemSalesReport> {
    const { data } = await api.get<{ data: ItemSalesReport }>('/sales/reports/items', {
      params: buildParams(filters),
    })
    return data.data
  },

  async getPayments(filters: SalesReportBaseFilters): Promise<PaymentChannelReport> {
    const { data } = await api.get<{ data: PaymentChannelReport }>('/sales/reports/payments', {
      params: buildParams(filters),
    })
    return data.data
  },

  async getTaxes(filters: SalesReportBaseFilters): Promise<TaxReport> {
    const { data } = await api.get<{ data: TaxReport }>('/sales/reports/taxes', {
      params: buildParams(filters),
    })
    return data.data
  },

  async exportReport(
    endpoint: SalesReportEndpoint,
    format: ExportFormat,
    filters: SalesReportBaseFilters,
  ): Promise<void> {
    const response = await api.get(`/sales/reports/${endpoint}/export`, {
      params: buildParams(filters, { format }),
      responseType: 'blob',
    })

    const mimeType =
      format === 'pdf'
        ? 'application/pdf'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

    const blob = new Blob([response.data], { type: mimeType })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url

    const disposition = String(response.headers['content-disposition'] ?? '')
    const match = disposition.match(/filename="?([^"]+)"?/)
    link.download = match?.[1] || `laporan-${endpoint}.${format}`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)
  },
}
