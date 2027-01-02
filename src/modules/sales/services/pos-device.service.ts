import api, { ensureCsrfCookie } from '@/core/api/axios'
import type {
  CreatePosDevicePayload,
  PosDeviceActivateResponse,
  PosDeviceCurrentResponse,
  PosDeviceItem,
  PosDeviceListParams,
  PosDeviceListResponse,
  PosDevicePairingResponse,
  UpdatePosDevicePayload,
} from '../types/pos-device.types'

export const posDeviceService = {
  async current(): Promise<PosDeviceCurrentResponse> {
    const { data } = await api.get<{ data: PosDeviceCurrentResponse }>('/sales/pos/devices/current')
    return data.data
  },

  async list(params: PosDeviceListParams = {}): Promise<PosDeviceListResponse> {
    const query: Record<string, string | number | boolean> = {}
    if (params.search && params.search.trim() !== '') {
      query.search = params.search.trim()
    }
    if (params.branch_id !== '' && params.branch_id !== undefined) {
      query.branch_id = params.branch_id
    }
    if (params.status) {
      query.status = params.status
    }
    if (params.exclude_revoked) {
      query.exclude_revoked = true
    }
    if (params.page) {
      query.page = params.page
    }
    if (params.per_page) {
      query.per_page = params.per_page
    }

    const { data } = await api.get<PosDeviceListResponse>('/sales/pos/devices', { params: query })
    return data
  },

  async show(id: number): Promise<PosDeviceItem> {
    const { data } = await api.get<{ data: PosDeviceItem }>(`/sales/pos/devices/${id}`)
    return data.data
  },

  async create(payload: CreatePosDevicePayload): Promise<PosDevicePairingResponse> {
    await ensureCsrfCookie()
    const { data } = await api.post<{ data: PosDevicePairingResponse }>('/sales/pos/devices', payload)
    return data.data
  },

  async update(id: number, payload: UpdatePosDevicePayload): Promise<PosDeviceItem> {
    await ensureCsrfCookie()
    const { data } = await api.patch<{ data: PosDeviceItem }>(`/sales/pos/devices/${id}`, payload)
    return data.data
  },

  async activate(pairingCode: string): Promise<PosDeviceActivateResponse> {
    await ensureCsrfCookie()
    const { data } = await api.post<{ data: PosDeviceActivateResponse }>('/sales/pos/devices/activate', {
      pairing_code: pairingCode,
    })
    return data.data
  },

  async quickRegister(payload: CreatePosDevicePayload): Promise<PosDeviceActivateResponse> {
    await ensureCsrfCookie()
    const { data } = await api.post<{ data: PosDeviceActivateResponse }>('/sales/pos/devices/quick-register', payload)
    return data.data
  },

  async deactivateCurrent(): Promise<void> {
    await ensureCsrfCookie()
    await api.post('/sales/pos/devices/deactivate-current')
  },

  async regeneratePairingCode(id: number): Promise<PosDevicePairingResponse> {
    await ensureCsrfCookie()
    const { data } = await api.post<{ data: PosDevicePairingResponse }>(`/sales/pos/devices/${id}/pairing-code`)
    return data.data
  },

  async unbind(id: number, reason?: string): Promise<PosDevicePairingResponse> {
    await ensureCsrfCookie()
    const { data } = await api.post<{ data: PosDevicePairingResponse }>(`/sales/pos/devices/${id}/unbind`, {
      reason: reason?.trim() || null,
    })
    return data.data
  },

  async suspend(id: number, reason?: string): Promise<PosDeviceItem> {
    await ensureCsrfCookie()
    const { data } = await api.post<{ data: PosDeviceItem }>(`/sales/pos/devices/${id}/suspend`, {
      reason: reason?.trim() || null,
    })
    return data.data
  },

  async resume(id: number): Promise<PosDeviceItem> {
    await ensureCsrfCookie()
    const { data } = await api.post<{ data: PosDeviceItem }>(`/sales/pos/devices/${id}/resume`)
    return data.data
  },

  async revoke(id: number, reason?: string): Promise<PosDeviceItem> {
    await ensureCsrfCookie()
    const { data } = await api.post<{ data: PosDeviceItem }>(`/sales/pos/devices/${id}/revoke`, {
      reason: reason?.trim() || null,
    })
    return data.data
  },

  async unbindCustomerDisplay(id: number): Promise<PosDeviceItem> {
    await ensureCsrfCookie()
    const { data } = await api.post<{ data: PosDeviceItem }>(
      `/sales/pos/devices/${id}/customer-display/unbind`,
    )
    return data.data
  },
}
