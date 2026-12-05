import api from '@/core/api/axios'

export interface SupplierCreditBalanceRow {
  supplier_id: number
  supplier_name: string
  supplier_code: string | null
  balance: string
  last_mutated_at: string | null
}

export interface SupplierCreditMutation {
  id: number
  mutation_type: string
  amount: string
  balance_before: string
  balance_after: string
  reference_type: string | null
  reference_id: number | null
  reference_number: string | null
  payment_method: string | null
  notes: string | null
  mutated_at: string | null
  created_at: string | null
}

export interface SupplierCreditDetail {
  supplier: {
    id: number
    name: string
    code: string | null
  }
  balance: string
  mutations: SupplierCreditMutation[]
}

export interface StoreDownPaymentPayload {
  payment_date: string
  payment_method: 'cash' | 'transfer' | 'giro' | 'other'
  amount: number | string
  reference_number?: string | null
  notes?: string | null
}

export const supplierCreditService = {
  async listBalances() {
    const { data } = await api.get<{ data: SupplierCreditBalanceRow[] }>('/purchase/supplier-credits')
    return data.data
  },

  async getSupplierDetail(supplierId: number) {
    const { data } = await api.get<{ data: SupplierCreditDetail }>(`/purchase/supplier-credits/${supplierId}`)
    return data.data
  },

  async recordDownPayment(supplierId: number, payload: StoreDownPaymentPayload) {
    const { data } = await api.post(`/purchase/supplier-credits/${supplierId}/down-payments`, payload)
    return data.data
  },
}
