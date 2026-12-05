import api from '@/core/api/axios'
import type { SupplierCatalogInfo } from '../types/goods-receipt.types'

export interface SupplierCatalogEntry extends SupplierCatalogInfo {
  id: number
  supplier_id: number
  product_id: number
  product_name: string
  updated_at: string | null
}

export interface UpsertSupplierCatalogPayload {
  product_id: number
  supplier_sku?: string | null
  contract_price?: number | string | null
  min_order_qty?: number | string | null
  lead_time_days?: number | null
  is_preferred?: boolean
}

export const supplierCatalogService = {
  async list(supplierId: number, search?: string) {
    const { data } = await api.get<{ data: SupplierCatalogEntry[] }>(
      `/purchase/suppliers/${supplierId}/catalog`,
      { params: search ? { search } : undefined },
    )
    return data.data
  },

  async upsert(supplierId: number, payload: UpsertSupplierCatalogPayload) {
    const { data } = await api.put<{ data: SupplierCatalogEntry }>(
      `/purchase/suppliers/${supplierId}/catalog`,
      payload,
    )
    return data.data
  },

  async remove(supplierId: number, productId: number) {
    return api.delete(`/purchase/suppliers/${supplierId}/catalog/${productId}`)
  },
}
