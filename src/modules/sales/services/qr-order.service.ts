import axios from 'axios'
import api from '@/core/api/axios'
import type { PaginatedMeta } from '../types/sales.types'
import type {
  PublicQrMenuResponse,
  PublicQrOrderStatus,
  QrOrderRequest,
  QrOrderSummary,
  TableQrInfo,
} from '../types/qr-order.types'

/**
 * Plain axios client khusus tamu publik (tanpa interceptor auth/session merchant).
 */
const publicApi = axios.create({
  baseURL: (import.meta.env.VITE_API_URL ?? '/api').replace(/\/v1\/?$/, ''),
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
})

export const qrOrderService = {
  // --- Staff Endpoints ---
  async getTableQr(tableId: number): Promise<TableQrInfo> {
    const { data } = await api.get<{ data: TableQrInfo }>(`/sales/tables/${tableId}/qr`)
    return data.data
  },

  async regenerateTableQr(tableId: number): Promise<{ data: TableQrInfo; message: string }> {
    const { data } = await api.post<{ data: TableQrInfo; message: string }>(
      `/sales/tables/${tableId}/qr/regenerate`,
    )
    return data
  },

  async toggleTableQr(
    tableId: number,
    qrEnabled: boolean,
  ): Promise<{ data: TableQrInfo; message: string }> {
    const { data } = await api.patch<{ data: TableQrInfo; message: string }>(
      `/sales/tables/${tableId}/qr/toggle`,
      { qr_enabled: qrEnabled },
    )
    return data
  },

  async listOrders(params?: {
    branch_id?: number
    date?: string
    status?: string
    search?: string
    page?: number
    per_page?: number
  }): Promise<{
    data: QrOrderRequest[]
    meta: PaginatedMeta
    summary: QrOrderSummary
  }> {
    const { data } = await api.get<{
      data: QrOrderRequest[]
      meta: PaginatedMeta
      summary: QrOrderSummary
    }>('/sales/qr-orders', { params })
    return data
  },

  async approveOrder(id: number): Promise<{ data: QrOrderRequest; message: string }> {
    const { data } = await api.post<{ data: QrOrderRequest; message: string }>(
      `/sales/qr-orders/${id}/approve`,
    )
    return data
  },

  async rejectOrder(
    id: number,
    reason: string,
  ): Promise<{ data: QrOrderRequest; message: string }> {
    const { data } = await api.post<{ data: QrOrderRequest; message: string }>(
      `/sales/qr-orders/${id}/reject`,
      { reason },
    )
    return data
  },

  // --- Public Guest Endpoints ---
  async getPublicMenu(
    token: string,
    params?: { search?: string; category_id?: number },
  ): Promise<PublicQrMenuResponse> {
    const { data } = await publicApi.get<{ data: PublicQrMenuResponse }>(
      `/public/qr/${encodeURIComponent(token)}/menu`,
      { params },
    )
    return data.data
  },

  async submitPublicOrder(
    token: string,
    payload: {
      guest_name?: string | null
      guest_phone?: string | null
      guest_count?: number
      notes?: string | null
      items: Array<{
        product_variant_unit_id: number
        quantity: number
        notes?: string | null
        modifiers?: Array<{ modifier_option_id: number; quantity?: number }>
      }>
    },
  ): Promise<{ data: PublicQrOrderStatus; message: string }> {
    const { data } = await publicApi.post<{ data: PublicQrOrderStatus; message: string }>(
      `/public/qr/${encodeURIComponent(token)}/orders`,
      payload,
    )
    return data
  },

  async getPublicOrderStatus(token: string, orderCode: string): Promise<PublicQrOrderStatus> {
    const { data } = await publicApi.get<{ data: PublicQrOrderStatus }>(
      `/public/qr/${encodeURIComponent(token)}/orders/${encodeURIComponent(orderCode)}`,
    )
    return data.data
  },
}
