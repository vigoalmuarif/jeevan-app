import api from '@/core/api/axios'
import type {
  DiscountReport,
  FnbAnalyticsReport,
  InventoryValuationReport,
  PurchaseSummaryReport,
  ShiftVarianceReport,
} from '../types/phase2-report.types'

type ExportFormat = 'xlsx' | 'pdf'

function triggerBlobDownload(data: BlobPart, headers: Record<string, unknown>, fallbackName: string, format: ExportFormat) {
  const mimeType =
    format === 'pdf'
      ? 'application/pdf'
      : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

  const blob = new Blob([data], { type: mimeType })
  const url = window.URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url

  const disposition = String(headers['content-disposition'] ?? '')
  const match = disposition.match(/filename="?([^"]+)"?/)
  link.download = match?.[1] || `${fallbackName}.${format}`
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.URL.revokeObjectURL(url)
}

function cleanParams(raw: Record<string, string | number | null | undefined>): Record<string, string | number> {
  const out: Record<string, string | number> = {}
  for (const [k, v] of Object.entries(raw)) {
    if (v !== undefined && v !== null && v !== '') {
      out[k] = v
    }
  }
  return out
}

export const phase2ReportService = {
  async getDiscounts(filters: {
    date_from?: string
    date_to?: string
    branch_id?: number | null
    source_type?: string | null
    search?: string
  }): Promise<DiscountReport> {
    const { data } = await api.get<{ data: DiscountReport }>('/sales/reports/discounts', {
      params: cleanParams(filters),
    })
    return data.data
  },

  async exportDiscounts(format: ExportFormat, filters: Record<string, string | number | null | undefined>): Promise<void> {
    const response = await api.get('/sales/reports/discounts/export', {
      params: cleanParams({ ...filters, format }),
      responseType: 'blob',
    })
    triggerBlobDownload(response.data, response.headers as Record<string, unknown>, 'laporan-diskon-promo', format)
  },

  async getShifts(filters: {
    date_from?: string
    date_to?: string
    branch_id?: number | null
    search?: string
  }): Promise<ShiftVarianceReport> {
    const { data } = await api.get<{ data: ShiftVarianceReport }>('/sales/reports/shifts', {
      params: cleanParams(filters),
    })
    return data.data
  },

  async exportShifts(format: ExportFormat, filters: Record<string, string | number | null | undefined>): Promise<void> {
    const response = await api.get('/sales/reports/shifts/export', {
      params: cleanParams({ ...filters, format }),
      responseType: 'blob',
    })
    triggerBlobDownload(response.data, response.headers as Record<string, unknown>, 'laporan-shift-kasir', format)
  },

  async getInventoryValuation(filters: {
    warehouse_id?: number | null
    dead_stock_days?: number
    date_from?: string
    date_to?: string
    search?: string
  }): Promise<InventoryValuationReport> {
    const { data } = await api.get<{ data: InventoryValuationReport }>('/inventory/reports/valuation', {
      params: cleanParams(filters),
    })
    return data.data
  },

  async exportInventoryValuation(format: ExportFormat, filters: Record<string, string | number | null | undefined>): Promise<void> {
    const response = await api.get('/inventory/reports/valuation/export', {
      params: cleanParams({ ...filters, format }),
      responseType: 'blob',
    })
    triggerBlobDownload(response.data, response.headers as Record<string, unknown>, 'laporan-valuasi-persediaan', format)
  },

  async getPurchaseSummary(filters: {
    date_from?: string
    date_to?: string
    branch_id?: number | null
    supplier_id?: number | null
    search?: string
  }): Promise<PurchaseSummaryReport> {
    const { data } = await api.get<{ data: PurchaseSummaryReport }>('/purchase/reports/summary', {
      params: cleanParams(filters),
    })
    return data.data
  },

  async exportPurchaseSummary(format: ExportFormat, filters: Record<string, string | number | null | undefined>): Promise<void> {
    const response = await api.get('/purchase/reports/summary/export', {
      params: cleanParams({ ...filters, format }),
      responseType: 'blob',
    })
    triggerBlobDownload(response.data, response.headers as Record<string, unknown>, 'laporan-rekap-pembelian', format)
  },

  async getFnbAnalytics(filters: {
    date_from?: string
    date_to?: string
    branch_id?: number | null
  }): Promise<FnbAnalyticsReport> {
    const { data } = await api.get<{ data: FnbAnalyticsReport }>('/sales/reports/fnb-analytics', {
      params: cleanParams(filters),
    })
    return data.data
  },

  async exportFnbAnalytics(format: ExportFormat, filters: Record<string, string | number | null | undefined>): Promise<void> {
    const response = await api.get('/sales/reports/fnb-analytics/export', {
      params: cleanParams({ ...filters, format }),
      responseType: 'blob',
    })
    triggerBlobDownload(response.data, response.headers as Record<string, unknown>, 'laporan-menu-engineering-fnb', format)
  },
}
