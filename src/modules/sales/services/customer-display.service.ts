import api, { ensureCsrfCookie } from '@/core/api/axios'
import type {
  CustomerDisplayPairingCodeResponse,
  CustomerDisplayPayload,
  CustomerDisplayStatus,
  PublicCustomerDisplaySession,
} from '../types/customer-display.types'

export const customerDisplayService = {
  async status(): Promise<CustomerDisplayStatus> {
    const { data } = await api.get<{ data: CustomerDisplayStatus }>('/sales/pos/customer-display/status')
    return data.data
  },

  async generatePairingCode(): Promise<CustomerDisplayPairingCodeResponse> {
    await ensureCsrfCookie()
    const { data } = await api.post<{ data: CustomerDisplayPairingCodeResponse }>(
      '/sales/pos/customer-display/pairing-code',
    )
    return data.data
  },

  async pushSnapshot(payload: CustomerDisplayPayload): Promise<void> {
    await api.post('/sales/pos/customer-display/push', { payload })
  },

  async unbind(): Promise<void> {
    await ensureCsrfCookie()
    await api.post('/sales/pos/customer-display/unbind')
  },

  async pairPublic(pairingCode: string): Promise<PublicCustomerDisplaySession> {
    await ensureCsrfCookie()
    const { data } = await api.post<{ data: PublicCustomerDisplaySession }>(
      '/public/customer-display/pair',
      { pairing_code: pairingCode.trim().toUpperCase() },
    )
    return data.data
  },

  async getPublicSession(): Promise<PublicCustomerDisplaySession> {
    const { data } = await api.get<{ data: PublicCustomerDisplaySession }>(
      '/public/customer-display/session',
    )
    return data.data
  },
}
