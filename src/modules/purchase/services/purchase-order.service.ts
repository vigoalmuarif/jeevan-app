import api from '@/core/api/axios'
import type { ComboboxFetcher } from '@/core/composables/useComboBox'
import type {
  PurchaseOrder,
  PurchaseOrderListParams,
  PurchaseOrderOptions,
  PurchaseOrderPayload,
  PurchaseOrderSummary,
} from '../types/purchase-order.types'

export const purchaseOrderService = {
  async getOptions() {
    const { data } = await api.get<{ data: PurchaseOrderOptions }>('/purchase/orders/options')
    return data.data
  },

  async getSummary(params?: PurchaseOrderListParams) {
    const { data } = await api.get<{ data: PurchaseOrderSummary }>('/purchase/orders/summary', { params })
    return data.data
  },

  searchSuppliers: (async (search, params, requestOptions) => {
    const { data } = await api.get<{
      data: Array<{ id: number; name: string; code: string | null; payment_term_days: number }>
    }>('/purchase/orders/suppliers', {
      params: { search, per_page: 30, ...params },
      ...requestOptions,
    })
    return data.data.map(supplier => ({
      ...supplier,
      value: String(supplier.id),
      label: supplier.code ? `${supplier.name} (${supplier.code})` : supplier.name,
    }))
  }) satisfies ComboboxFetcher,

  async getReceivable(supplierId?: number) {
    const { data } = await api.get<{ data: PurchaseOrder[] }>('/purchase/orders/receivable', {
      params: supplierId ? { supplier_id: supplierId } : undefined,
    })
    return data.data
  },

  async getReceivableById(id: number): Promise<PurchaseOrder | null> {
    const { data } = await api.get<{ data: PurchaseOrder[] }>('/purchase/orders/receivable', {
      params: { order_id: id, per_page: 1 },
    })
    return data.data[0] ?? null
  },

  searchReceivable: (async (search, params, requestOptions) => {
    const { data } = await api.get<{ data: PurchaseOrder[] }>('/purchase/orders/receivable', {
      params: { search, per_page: 30, ...params },
      ...requestOptions,
    })
    return data.data.map(order => ({
      ...order,
      value: String(order.id),
      label: `${order.document_number}${order.supplier_name ? ` · ${order.supplier_name}` : ''} (${order.order_date})`,
    }))
  }) satisfies ComboboxFetcher,

  async show(id: number) {
    const { data } = await api.get<{ data: PurchaseOrder }>(`/purchase/orders/${id}`)
    return data.data
  },

  async store(payload: PurchaseOrderPayload) {
    const { data } = await api.post<{ data: PurchaseOrder }>('/purchase/orders', payload)
    return data.data
  },

  async update(id: number, payload: PurchaseOrderPayload) {
    const { data } = await api.put<{ data: PurchaseOrder }>(`/purchase/orders/${id}`, payload)
    return data.data
  },

  async delete(id: number) {
    return api.delete(`/purchase/orders/${id}`)
  },

  async submit(id: number) {
    const { data } = await api.post<{ data: PurchaseOrder }>(`/purchase/orders/${id}/submit`)
    return data.data
  },

  async approve(id: number, notes?: string) {
    const { data } = await api.post<{ data: PurchaseOrder }>(`/purchase/orders/${id}/approve`, notes ? { notes } : undefined)
    return data.data
  },

  async reject(id: number, reason: string) {
    const { data } = await api.post<{ data: PurchaseOrder }>(`/purchase/orders/${id}/reject`, { reason })
    return data.data
  },

  async requestRevision(id: number, reason: string) {
    const { data } = await api.post<{ data: PurchaseOrder }>(`/purchase/orders/${id}/request-revision`, { reason })
    return data.data
  },

  async cancel(id: number, reason: string) {
    const { data } = await api.post<{ data: PurchaseOrder }>(`/purchase/orders/${id}/cancel`, { reason })
    return data.data
  },

  async close(id: number, reason?: string) {
    const { data } = await api.post<{ data: PurchaseOrder }>(`/purchase/orders/${id}/close`, reason ? { reason } : undefined)
    return data.data
  },
}
