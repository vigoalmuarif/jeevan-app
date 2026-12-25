import api from '@/core/api/axios'

export interface InventorySettingsPayload {
  allow_negative_stock: boolean
  block_expired_sale: boolean
  expiry_critical_days: number
  expiry_warning_days: number
  request_separate_approver: boolean
  transfer_require_request_from_dc: boolean
}

export const inventorySettingsService = {
  async get(): Promise<InventorySettingsPayload> {
    const { data } = await api.get<{ data: InventorySettingsPayload }>('/inventory/settings')
    return data.data
  },

  async update(payload: InventorySettingsPayload): Promise<InventorySettingsPayload> {
    const { data } = await api.put<{ data: InventorySettingsPayload }>('/inventory/settings', payload)
    return data.data
  },
}
