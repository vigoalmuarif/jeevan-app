import api from '@/core/api/axios'
import type { PaginatedMeta } from '../types/sales.types'
import type { Voucher, VoucherCodeItem, VoucherPayload } from '../types/voucher.types'

export const voucherService = {
  async list(params?: Record<string, unknown>): Promise<{ data: Voucher[]; meta: PaginatedMeta }> {
    const { data } = await api.get<{ data: Voucher[]; meta: PaginatedMeta }>('/sales/vouchers', {
      params,
    })
    return data
  },

  async show(id: number): Promise<Voucher> {
    const { data } = await api.get<{ data: Voucher }>(`/sales/vouchers/${id}`)
    return data.data
  },

  async create(payload: VoucherPayload): Promise<{ data: Voucher; message: string }> {
    const { data } = await api.post<{ data: Voucher; message: string }>('/sales/vouchers', payload)
    return data
  },

  async update(
    id: number,
    payload: Partial<VoucherPayload>,
  ): Promise<{ data: Voucher; message: string }> {
    const { data } = await api.patch<{ data: Voucher; message: string }>(
      `/sales/vouchers/${id}`,
      payload,
    )
    return data
  },

  async destroy(id: number): Promise<{ message: string }> {
    const { data } = await api.delete<{ message: string }>(`/sales/vouchers/${id}`)
    return data
  },

  async listCodes(
    voucherId: number,
    params?: { search?: string; status?: string; page?: number; per_page?: number },
  ): Promise<{ data: VoucherCodeItem[]; meta: PaginatedMeta }> {
    const { data } = await api.get<{ data: VoucherCodeItem[]; meta: PaginatedMeta }>(
      `/sales/vouchers/${voucherId}/codes`,
      { params },
    )
    return data
  },

  async generateCodes(
    voucherId: number,
    payload: { count: number; prefix?: string | null },
  ): Promise<{ data: { generated_count: number; total_codes_count: number }; message: string }> {
    const { data } = await api.post<{
      data: { generated_count: number; total_codes_count: number }
      message: string
    }>(`/sales/vouchers/${voucherId}/codes/generate`, payload)
    return data
  },

  async voidCode(voucherId: number, codeId: number): Promise<{ data: VoucherCodeItem; message: string }> {
    const { data } = await api.patch<{ data: VoucherCodeItem; message: string }>(
      `/sales/vouchers/${voucherId}/codes/${codeId}/void`,
    )
    return data
  },

  async downloadCodesCsv(voucherId: number, status?: string): Promise<void> {
    const response = await api.get(`/sales/vouchers/${voucherId}/codes/export`, {
      params: status ? { status } : undefined,
      responseType: 'blob',
    })
    const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    const disposition = String(response.headers['content-disposition'] ?? '')
    const match = disposition.match(/filename="?([^"]+)"?/)
    link.download = match?.[1] || `voucher-codes-${voucherId}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)
  },
}
