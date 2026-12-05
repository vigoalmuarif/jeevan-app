import api from '@/core/api/axios'
import type { ModifierGroup, ModifierOption } from '@/core/types/product.types'

export interface ModifierGroupPayload {
  name: string
  selection_type: 'single' | 'multiple'
  is_required: boolean
  min_select?: number
  max_select?: number | null
  sort_order?: number
  is_active: boolean
  options: Array<
    Pick<ModifierOption, 'id' | 'name' | 'price_adjustment' | 'is_default' | 'sort_order' | 'is_active'> & {
      recipes?: Array<{ ingredient_variant_unit_id: number; quantity: number }>
    }
  >
}

export const modifierGroupService = {
  async list(params?: {
    search?: string
    is_active?: boolean | ''
    per_page?: number
    page?: number
  }): Promise<{
    data: ModifierGroup[]
    meta: { current_page: number; per_page: number; total: number; last_page: number }
  }> {
    const { data } = await api.get('/modifier-groups', { params })
    return data
  },

  async show(id: number): Promise<ModifierGroup> {
    const { data } = await api.get<{ data: ModifierGroup }>(`/modifier-groups/${id}`)
    return data.data
  },

  async create(payload: ModifierGroupPayload): Promise<{ data: ModifierGroup; message: string }> {
    const { data } = await api.post<{ data: ModifierGroup; message: string }>('/modifier-groups', payload)
    return data
  },

  async update(id: number, payload: ModifierGroupPayload): Promise<{ data: ModifierGroup; message: string }> {
    const { data } = await api.patch<{ data: ModifierGroup; message: string }>(`/modifier-groups/${id}`, payload)
    return data
  },

  async remove(id: number): Promise<{ message: string }> {
    const { data } = await api.delete<{ message: string }>(`/modifier-groups/${id}`)
    return data
  },

  async syncProductGroups(
    productId: number,
    modifierGroupIds: number[],
  ): Promise<{ data: ModifierGroup[]; message: string }> {
    const { data } = await api.put<{ data: ModifierGroup[]; message: string }>(
      `/products/${productId}/modifier-groups`,
      { modifier_group_ids: modifierGroupIds },
    )
    return data
  },
}
