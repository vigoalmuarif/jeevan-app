import api from '@/core/api/axios'
import type {
  DocumentNumberSeriesItem,
  DocumentNumberSeriesPayload,
  DocumentSeriesModule,
  GeneralSettingData,
  GeneralSettingPayload,
  PricingDefaultsData,
} from '../types/general-setting.types'

export const generalSettingService = {
  async getGeneral(): Promise<GeneralSettingData> {
    const { data } = await api.get<{ data: GeneralSettingData }>('/settings/general')
    return data.data
  },

  async getPricingDefaults(): Promise<PricingDefaultsData> {
    const { data } = await api.get<{ data: PricingDefaultsData }>('/settings/pricing-defaults')
    return data.data
  },

  async updateGeneral(payload: GeneralSettingPayload): Promise<GeneralSettingData> {
    const { data } = await api.patch<{ data: GeneralSettingData }>('/settings/general', payload)
    return data.data
  },

  async listDocumentSeries(params: {
    module?: DocumentSeriesModule | ''
    search?: string
  } = {}): Promise<DocumentNumberSeriesItem[]> {
    const query: Record<string, string> = {}
    if (params.module) {
      query.module = params.module
    }
    if (params.search && params.search.trim() !== '') {
      query.search = params.search.trim()
    }
    const { data } = await api.get<{ data: DocumentNumberSeriesItem[] }>('/document-series', {
      params: query,
    })
    return data.data ?? []
  },

  async updateDocumentSeries(
    id: number,
    payload: DocumentNumberSeriesPayload,
  ): Promise<DocumentNumberSeriesItem> {
    const { data } = await api.patch<{ data: DocumentNumberSeriesItem }>(`/document-series/${id}`, payload)
    return data.data
  },

  async seedDocumentSeries(): Promise<DocumentNumberSeriesItem[]> {
    const { data } = await api.post<{ data: DocumentNumberSeriesItem[] }>('/document-series/seed-defaults')
    return data.data ?? []
  },
}
