import api from '@/core/api/axios'

export type ApprovalDocumentType = 'purchase_order' | 'purchase_request'

export type ApprovalStepStatus =
  | 'waiting'
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'revision_requested'
  | 'superseded'

export interface PurchaseApprovalStep {
  id: number
  cycle: number
  level: number
  label: string
  role_id: number | null
  role_name: string | null
  user_id: number | null
  user_name: string | null
  status: ApprovalStepStatus
  acted_by: number | null
  acted_by_name: string | null
  acted_at: string | null
  notes: string | null
}

export interface CurrentApprovalStep {
  id: number
  cycle: number
  level: number
  label: string
  role_id: number | null
  role_name: string | null
  user_id: number | null
  user_name: string | null
}

export interface PurchaseApprovalRule {
  id: number
  document_type: ApprovalDocumentType
  branch_id: number | null
  branch_name: string | null
  level: number
  name: string
  min_amount: number | null
  max_amount: number | null
  role_id: number | null
  role_name: string | null
  user_id: number | null
  user_name: string | null
  is_active: boolean
}

export interface PurchaseApprovalRulePayload {
  document_type: ApprovalDocumentType
  branch_id?: number | null
  level: number
  name: string
  min_amount?: number | null
  max_amount?: number | null
  role_id?: number | null
  user_id?: number | null
  is_active?: boolean
}

export interface PurchaseApprovalRuleOptions {
  document_types: Array<{ value: ApprovalDocumentType; label: string }>
  roles: Array<{ id: number; name: string }>
  users: Array<{ id: number; name: string; email: string }>
  branches: Array<{ id: number; name: string }>
}

export const purchaseApprovalRuleService = {
  async getOptions(): Promise<PurchaseApprovalRuleOptions> {
    const { data } = await api.get<{ data: PurchaseApprovalRuleOptions }>('/purchase/approval-rules/options')
    return data.data
  },

  async list(documentType?: ApprovalDocumentType): Promise<PurchaseApprovalRule[]> {
    const { data } = await api.get<{ data: PurchaseApprovalRule[] }>('/purchase/approval-rules', {
      params: documentType ? { document_type: documentType } : undefined,
    })
    return data.data
  },

  async create(payload: PurchaseApprovalRulePayload): Promise<PurchaseApprovalRule> {
    const { data } = await api.post<{ data: PurchaseApprovalRule }>('/purchase/approval-rules', payload)
    return data.data
  },

  async update(id: number, payload: PurchaseApprovalRulePayload): Promise<PurchaseApprovalRule> {
    const { data } = await api.put<{ data: PurchaseApprovalRule }>(`/purchase/approval-rules/${id}`, payload)
    return data.data
  },

  async remove(id: number): Promise<void> {
    await api.delete(`/purchase/approval-rules/${id}`)
  },
}
