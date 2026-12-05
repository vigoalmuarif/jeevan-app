import api from '@/core/api/axios'
import type { ServerTableResponse } from '@/core/types/data-table.types'
import type {
  BranchEditResponse,
  BranchInfo,
  BranchPayload,
  BranchStorePayload,
  BranchCombobox,
  BranchOperational,
  BranchResources,
  BranchSnapshot,
} from '@/core/types/branch.types'

export const branchService = {
  async getData(params?: Record<string, unknown>) {
    const { data } = await api.get<ServerTableResponse<BranchInfo>>('/branches', { params })
    return data
  },

  async store(payload: BranchStorePayload) {
    const { data } = await api.post<{ data: BranchInfo }>('/branches', payload)
    return data
  },

  async edit(slug: string) {
    const { data } = await api.get<{ data: BranchEditResponse }>(`/branches/${slug}/edit`)
    return data
  },

  async update(payload: BranchPayload, slug: string) {
    const { data } = await api.patch<{ data: BranchPayload }>(`/branches/${slug}`, payload)
    return data
  },

  async delete(id: number) {
    const { data } = await api.delete(`/branches/${id}`)
    return data
  },

  async combobox() {
    const { data } = await api.get<{ data: BranchCombobox[] }>(`/branches/simple/combobox`)
    return data
  },

  async operational(slug: string) {
    const { data } = await api.get<{ data: BranchOperational }>(`/branches/${slug}/operational`)
    return data.data
  },

  async resources(slug: string) {
    const { data } = await api.get<{ data: BranchResources }>(`/branches/${slug}/resources`)
    return data.data
  },

  async snapshot(slug: string) {
    const { data } = await api.get<{ data: BranchSnapshot | null }>(`/branches/${slug}/snapshot`)
    return data.data
  },
}
