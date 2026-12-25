import api from '@/core/api/axios'
import type {
  CashBankAccountItem,
  CashBankAccountListParams,
  CashBankAccountListResponse,
  CashBankAccountPayload,
  CashBankAccountType,
} from '../types/payment-master.types'

export const cashBankAccountService = {
  async list(params: CashBankAccountListParams = {}): Promise<CashBankAccountListResponse> {
    const query: Record<string, string | number> = {}
    if (params.search && params.search.trim() !== '') {
      query.search = params.search.trim()
    }
    if (params.account_type) {
      query.account_type = params.account_type
    }
    if (params.branch_id !== '' && params.branch_id !== undefined) {
      query.branch_id = params.branch_id
    }
    if (params.is_active !== '' && params.is_active !== undefined) {
      query.is_active = params.is_active ? 1 : 0
    }
    if (params.page) {
      query.page = params.page
    }
    if (params.per_page) {
      query.per_page = params.per_page
    }

    const { data } = await api.get<{
      data: CashBankAccountItem[]
      meta: CashBankAccountListResponse['meta']
    }>('/cash-bank-accounts', { params: query })

    return {
      data: data.data ?? [],
      meta: data.meta ?? {
        current_page: 1,
        per_page: 15,
        total: 0,
        last_page: 1,
      },
    }
  },

  async options(params?: { branch_id?: number; account_type?: CashBankAccountType }): Promise<CashBankAccountItem[]> {
    const { data } = await api.get<{ data: CashBankAccountItem[] }>('/cash-bank-accounts/options', {
      params,
    })
    return data.data ?? []
  },

  async create(payload: CashBankAccountPayload): Promise<CashBankAccountItem> {
    const { data } = await api.post<{ data: CashBankAccountItem }>('/cash-bank-accounts', payload)
    return data.data
  },

  async update(id: number, payload: Partial<CashBankAccountPayload>): Promise<CashBankAccountItem> {
    const { data } = await api.patch<{ data: CashBankAccountItem }>(`/cash-bank-accounts/${id}`, payload)
    return data.data
  },

  async setDefault(id: number): Promise<CashBankAccountItem> {
    const { data } = await api.post<{ data: CashBankAccountItem }>(`/cash-bank-accounts/${id}/set-default`)
    return data.data
  },

  async seedDefaults(): Promise<CashBankAccountItem[]> {
    const { data } = await api.post<{ data: CashBankAccountItem[] }>('/cash-bank-accounts/seed-defaults')
    return data.data ?? []
  },

  async remove(id: number): Promise<void> {
    await api.delete(`/cash-bank-accounts/${id}`)
  },
}
