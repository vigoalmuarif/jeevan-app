import api from '@/core/api/axios'
import type {
  ModuleEntitlementItem,
  RequestAddonChangePayload,
  RequestIndustryPackageChangePayload,
  RequestPlanChangePayload,
  SubscriptionCatalogData,
  SubscriptionChangeRequestItem,
  SubscriptionOverviewData,
  SubscriptionRequestStatus,
} from '../types/subscription.types'

export const subscriptionService = {
  async getOverview(): Promise<SubscriptionOverviewData> {
    const { data } = await api.get<{ data: SubscriptionOverviewData }>('/subscription')
    return data.data
  },

  async getCatalog(): Promise<SubscriptionCatalogData> {
    const { data } = await api.get<{ data: SubscriptionCatalogData }>('/subscription/catalog')
    return data.data
  },

  async getModules(): Promise<ModuleEntitlementItem[]> {
    const { data } = await api.get<{ data: ModuleEntitlementItem[] }>('/subscription/modules')
    return data.data ?? []
  },

  async listRequests(status?: SubscriptionRequestStatus | ''): Promise<SubscriptionChangeRequestItem[]> {
    const params: Record<string, string> = {}
    if (status) {
      params.status = status
    }
    const { data } = await api.get<{ data: SubscriptionChangeRequestItem[] }>('/subscription/requests', {
      params,
    })
    return data.data ?? []
  },

  async requestPlanChange(payload: RequestPlanChangePayload): Promise<SubscriptionChangeRequestItem> {
    const { data } = await api.post<{ data: SubscriptionChangeRequestItem }>(
      '/subscription/requests/plan',
      payload,
    )
    return data.data
  },

  async requestAddonChange(payload: RequestAddonChangePayload): Promise<SubscriptionChangeRequestItem> {
    const { data } = await api.post<{ data: SubscriptionChangeRequestItem }>(
      '/subscription/requests/addon',
      payload,
    )
    return data.data
  },

  async requestIndustryPackageChange(
    payload: RequestIndustryPackageChangePayload,
  ): Promise<SubscriptionChangeRequestItem> {
    const { data } = await api.post<{ data: SubscriptionChangeRequestItem }>(
      '/subscription/requests/industry-package',
      payload,
    )
    return data.data
  },

  async cancelRequest(requestId: number): Promise<SubscriptionChangeRequestItem> {
    const { data } = await api.post<{ data: SubscriptionChangeRequestItem }>(
      `/subscription/requests/${requestId}/cancel`,
    )
    return data.data
  },
}
