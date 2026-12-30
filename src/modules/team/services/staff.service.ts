import api from '@/core/api/axios'
import type {
  CreateStaffPayload,
  ResetStaffPasswordPayload,
  StaffItem,
  StaffListParams,
  StaffListResponse,
  StaffRoleOption,
  UpdateStaffPayload,
  UpdateStaffPosPinPayload,
} from '../types/staff.types'

export const staffService = {
  async list(params: StaffListParams = {}): Promise<StaffListResponse> {
    const query: Record<string, string | number> = {}
    if (params.search && params.search.trim() !== '') {
      query.search = params.search.trim()
    }
    if (params.role && params.role !== '') {
      query.role = params.role
    }
    if (params.is_active !== '' && params.is_active !== undefined) {
      query.is_active = params.is_active ? 1 : 0
    }
    if (params.branch_id !== '' && params.branch_id !== undefined) {
      query.branch_id = params.branch_id
    }
    if (params.page) {
      query.page = params.page
    }
    if (params.per_page) {
      query.per_page = params.per_page
    }

    const { data } = await api.get<{
      data: StaffItem[]
      meta: StaffListResponse['meta']
    }>('/users', { params: query })

    return {
      data: data.data ?? [],
      meta: data.meta ?? {
        current_page: 1,
        per_page: 15,
        total: 0,
        last_page: 1,
        quota: { used: 0, limit: -1, remaining: null, is_unlimited: true },
      },
    }
  },

  async roleOptions(): Promise<StaffRoleOption[]> {
    const { data } = await api.get<{ data: StaffRoleOption[] }>('/users/options/roles')
    return data.data ?? []
  },

  async show(id: number): Promise<StaffItem> {
    const { data } = await api.get<{ data: StaffItem }>(`/users/${id}`)
    return data.data
  },

  async create(payload: CreateStaffPayload): Promise<StaffItem> {
    const { data } = await api.post<{ data: StaffItem }>('/users', payload)
    return data.data
  },

  async update(id: number, payload: UpdateStaffPayload): Promise<StaffItem> {
    const { data } = await api.patch<{ data: StaffItem }>(`/users/${id}`, payload)
    return data.data
  },

  async remove(id: number): Promise<void> {
    await api.delete(`/users/${id}`)
  },

  async resetPassword(id: number, payload: ResetStaffPasswordPayload): Promise<void> {
    await api.post(`/users/${id}/reset-password`, payload)
  },

  async updatePosPin(id: number, payload: UpdateStaffPosPinPayload): Promise<StaffItem> {
    const { data } = await api.patch<{ data: StaffItem }>(`/users/${id}/pos-pin`, payload)
    return data.data
  },

  async forceLogout(id: number): Promise<StaffItem> {
    const { data } = await api.post<{ data: StaffItem }>(`/users/${id}/force-logout`)
    return data.data
  },
}
