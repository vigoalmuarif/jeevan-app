import api from '@/core/api/axios'
import type {
  CashTransaction,
  StoreCashTransactionPayload,
  TransferCashPayload,
} from '../types/cash-ledger.types'

export interface CashLedgerExportFilters {
  search?: string
  cash_bank_account_id?: string
  direction?: string
  transaction_type?: string
  status?: string
  date_from?: string
  date_to?: string
}

export const cashLedgerService = {
  async createManual(
    payload: StoreCashTransactionPayload,
  ): Promise<{ data: CashTransaction; message: string }> {
    const { data } = await api.post<{ data: CashTransaction; message: string }>(
      '/cash-transactions',
      payload,
    )
    return data
  },

  async transfer(payload: TransferCashPayload): Promise<{
    data: {
      transfer_group_code: string
      out_transaction: CashTransaction
      in_transaction: CashTransaction
    }
    message: string
  }> {
    const { data } = await api.post('/cash-transactions/transfer', payload)
    return data
  },

  async voidTransaction(
    id: number,
    reason: string,
  ): Promise<{ data: CashTransaction; message: string }> {
    const { data } = await api.post<{ data: CashTransaction; message: string }>(
      `/cash-transactions/${id}/void`,
      { reason },
    )
    return data
  },

  async exportCsv(filters: CashLedgerExportFilters): Promise<void> {
    const params: Record<string, string> = {}
    if (filters.search?.trim()) params['filter[search]'] = filters.search.trim()
    if (filters.cash_bank_account_id) params['filter[cash_bank_account_id]'] = filters.cash_bank_account_id
    if (filters.direction) params['filter[direction]'] = filters.direction
    if (filters.transaction_type) params['filter[transaction_type]'] = filters.transaction_type
    if (filters.status) params['filter[status]'] = filters.status
    if (filters.date_from) params['filter[date_from]'] = filters.date_from
    if (filters.date_to) params['filter[date_to]'] = filters.date_to

    const response = await api.get('/cash-transactions/export', {
      params,
      responseType: 'blob',
    })

    const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    const disposition = String(response.headers['content-disposition'] ?? '')
    const match = disposition.match(/filename="?([^"]+)"?/)
    link.download = match?.[1] || 'buku-kas-bank.csv'
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)
  },
}
