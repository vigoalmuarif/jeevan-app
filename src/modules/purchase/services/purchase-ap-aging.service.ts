import api from '@/core/api/axios'

export interface ApAgingBuckets {
  current: string
  days_1_30: string
  days_31_60: string
  days_61_90: string
  over_90: string
  overdue_total: string
  total_payable: string
}

export interface ApAgingTotals extends ApAgingBuckets {
  invoice_count: number
  supplier_count: number
}

export interface ApAgingSupplierRow extends ApAgingBuckets {
  supplier_id: number
  supplier_name: string
  supplier_code: string | null
  invoice_count: number
  oldest_due_date: string | null
}

export interface ApAgingSummary {
  as_of_date: string
  totals: ApAgingTotals
  suppliers: ApAgingSupplierRow[]
}

export interface SupplierStatementEntry {
  date: string
  id: number
  type: 'invoice' | 'payment' | 'debit_note'
  document_number: string
  reference: string | null
  due_date: string | null
  description: string
  debit: string
  credit: string
  running_balance: string
}

export interface SupplierStatement {
  supplier: {
    id: number
    name: string
    code: string | null
    phone: string | null
    email: string | null
    payment_term_days: number | null
  }
  date_from: string | null
  date_to: string | null
  opening_balance: string
  total_invoiced: string
  total_paid: string
  closing_balance: string
  entries: SupplierStatementEntry[]
}

export const purchaseApAgingService = {
  async getSummary(params?: { as_of_date?: string; supplier_id?: number; branch_id?: number }) {
    const { data } = await api.get<{ data: ApAgingSummary }>('/purchase/ap-aging', { params })
    return data.data
  },

  async getSupplierStatement(supplierId: number, params?: { date_from?: string; date_to?: string }) {
    const { data } = await api.get<{ data: SupplierStatement }>(
      `/purchase/ap-aging/suppliers/${supplierId}/statement`,
      { params },
    )
    return data.data
  },
}
