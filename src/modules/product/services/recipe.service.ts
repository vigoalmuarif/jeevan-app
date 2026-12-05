import api from '@/core/api/axios'
import type {
  ProductVariantRecipeSummary,
  RecipeIngredientOption,
} from '@/core/types/product.types'

export interface UpsertProductRecipePayload {
  yield_qty: number
  notes?: string | null
  is_active: boolean
  items: Array<{
    ingredient_variant_unit_id: number
    quantity: number
    waste_percent?: number
    notes?: string | null
  }>
}

export const recipeService = {
  async list(params?: {
    search?: string
    has_recipe?: 'all' | 'yes' | 'no'
    per_page?: number
    page?: number
  }): Promise<{
    data: ProductVariantRecipeSummary[]
    meta: { current_page: number; per_page: number; total: number; last_page: number }
  }> {
    const { data } = await api.get('/recipes', { params })
    return data
  },

  async listIngredients(params?: {
    search?: string
    include_all?: boolean
  }): Promise<RecipeIngredientOption[]> {
    const { data } = await api.get<{ data: RecipeIngredientOption[] }>('/recipes/ingredients', { params })
    return data.data
  },

  async show(variantId: number): Promise<ProductVariantRecipeSummary> {
    const { data } = await api.get<{ data: ProductVariantRecipeSummary }>(`/variants/${variantId}/recipe`)
    return data.data
  },

  async upsert(
    variantId: number,
    payload: UpsertProductRecipePayload,
  ): Promise<{ data: ProductVariantRecipeSummary; message: string }> {
    const { data } = await api.put<{ data: ProductVariantRecipeSummary; message: string }>(
      `/variants/${variantId}/recipe`,
      payload,
    )
    return data
  },

  async remove(variantId: number): Promise<{ message: string }> {
    const { data } = await api.delete<{ message: string }>(`/variants/${variantId}/recipe`)
    return data
  },
}
