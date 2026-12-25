import api from '@/core/api/axios'
import type {
  CreateRolePayload,
  PermissionGroup,
  RoleItem,
  UpdateRolePayload,
} from '../types/role.types'

export const roleService = {
  async permissionCatalog(): Promise<PermissionGroup[]> {
    const { data } = await api.get<{ data: PermissionGroup[] }>('/permissions')
    return data.data ?? []
  },

  async show(id: number): Promise<RoleItem> {
    const { data } = await api.get<{ data: RoleItem }>(`/roles/${id}`)
    return data.data
  },

  async create(payload: CreateRolePayload): Promise<RoleItem> {
    const { data } = await api.post<{ data: RoleItem }>('/roles', payload)
    return data.data
  },

  async update(id: number, payload: UpdateRolePayload): Promise<RoleItem> {
    const { data } = await api.patch<{ data: RoleItem }>(`/roles/${id}`, payload)
    return data.data
  },

  async duplicate(id: number): Promise<RoleItem> {
    const { data } = await api.post<{ data: RoleItem }>(`/roles/${id}/duplicate`)
    return data.data
  },

  async remove(id: number): Promise<void> {
    await api.delete(`/roles/${id}`)
  },
}
