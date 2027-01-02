import api from '@/core/api/axios'
import type {
  PrintAssignmentListResponse,
  PrintCatalogResponse,
  PrintDocumentType,
  PrintScopeType,
  PrintSignersResponse,
  PrintTemplateAssignmentItem,
  PrintTemplateItem,
  PrintTemplateListParams,
  PrintTemplateListResponse,
  PrintTemplatePayload,
  ResolvedPrintTemplate,
  UpsertPrintAssignmentPayload,
} from '../types/print-template.types'

export const printTemplateService = {
  async catalog(): Promise<PrintCatalogResponse> {
    const { data } = await api.get<{ data: PrintCatalogResponse }>('/print-templates/catalog')
    return data.data
  },

  async resolve(params: {
    document_type: PrintDocumentType
    branch_id?: number | null
    warehouse_id?: number | null
  }): Promise<ResolvedPrintTemplate> {
    const query: Record<string, string | number> = {
      document_type: params.document_type,
    }
    if (params.branch_id) query.branch_id = params.branch_id
    if (params.warehouse_id) query.warehouse_id = params.warehouse_id

    const { data } = await api.get<{ data: ResolvedPrintTemplate }>('/print-templates/resolve', {
      params: query,
    })
    return data.data
  },

  async resolveBatch(params: {
    document_types: PrintDocumentType[]
    branch_id?: number | null
    warehouse_id?: number | null
  }): Promise<Record<string, ResolvedPrintTemplate>> {
    const query: Record<string, string | number | string[]> = {
      document_types: params.document_types,
    }
    if (params.branch_id) query.branch_id = params.branch_id
    if (params.warehouse_id) query.warehouse_id = params.warehouse_id

    const { data } = await api.get<{ data: Record<string, ResolvedPrintTemplate> }>(
      '/print-templates/resolve',
      { params: query },
    )
    return data.data ?? {}
  },

  async list(params: PrintTemplateListParams = {}): Promise<PrintTemplateListResponse> {
    const query: Record<string, string | number | boolean> = {}
    if (params.document_type) query.document_type = params.document_type
    if (params.category) query.category = params.category
    if (params.paper_size) query.paper_size = params.paper_size
    if (params.is_active !== '' && params.is_active !== undefined) {
      query.is_active = params.is_active ? 1 : 0
    }
    if (params.search && params.search.trim() !== '') {
      query.search = params.search.trim()
    }
    if (params.page) query.page = params.page
    if (params.per_page) query.per_page = params.per_page

    const { data } = await api.get<{
      data: PrintTemplateItem[]
      meta: PrintTemplateListResponse['meta']
    }>('/print-templates', { params: query })

    return {
      data: data.data ?? [],
      meta: data.meta ?? {
        current_page: 1,
        per_page: 25,
        total: 0,
        last_page: 1,
      },
    }
  },

  async show(id: number): Promise<PrintTemplateItem> {
    const { data } = await api.get<{ data: PrintTemplateItem }>(`/print-templates/${id}`)
    return data.data
  },

  async create(payload: PrintTemplatePayload): Promise<PrintTemplateItem> {
    const { data } = await api.post<{ data: PrintTemplateItem }>('/print-templates', payload)
    return data.data
  },

  async update(id: number, payload: Partial<PrintTemplatePayload>): Promise<PrintTemplateItem> {
    const { data } = await api.patch<{ data: PrintTemplateItem }>(`/print-templates/${id}`, payload)
    return data.data
  },

  async duplicate(id: number, name?: string): Promise<PrintTemplateItem> {
    const { data } = await api.post<{ data: PrintTemplateItem }>(`/print-templates/${id}/duplicate`, {
      name: name || undefined,
    })
    return data.data
  },

  async setDefault(id: number): Promise<PrintTemplateItem> {
    const { data } = await api.post<{ data: PrintTemplateItem }>(`/print-templates/${id}/set-default`)
    return data.data
  },

  async remove(id: number): Promise<void> {
    await api.delete(`/print-templates/${id}`)
  },

  async seedDefaults(): Promise<PrintTemplateItem[]> {
    const { data } = await api.post<{ data: PrintTemplateItem[] }>('/print-templates/seed-defaults')
    return data.data ?? []
  },

  async listAssignments(params?: {
    document_type?: PrintDocumentType | ''
    scope_type?: PrintScopeType | ''
    scope_id?: number | null
  }): Promise<PrintAssignmentListResponse> {
    const query: Record<string, string | number> = {}
    if (params?.document_type) query.document_type = params.document_type
    if (params?.scope_type) query.scope_type = params.scope_type
    if (params?.scope_id) query.scope_id = params.scope_id

    const { data } = await api.get<{ data: PrintAssignmentListResponse }>(
      '/print-templates/assignments',
      { params: query },
    )
    return data.data ?? { items: [], branches: [], warehouses: [] }
  },

  async upsertAssignment(
    payload: UpsertPrintAssignmentPayload,
  ): Promise<PrintTemplateAssignmentItem> {
    const { data } = await api.put<{ data: PrintTemplateAssignmentItem }>(
      '/print-templates/assignments',
      payload,
    )
    return data.data
  },

  async removeAssignment(id: number): Promise<void> {
    await api.delete(`/print-templates/assignments/${id}`)
  },

  async uploadLogo(file: File): Promise<{ path: string; url: string }> {
    const formData = new FormData()
    formData.append('logo', file)
    const { data } = await api.post<{ data: { path: string; url: string } }>(
      '/print-templates/logo',
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      },
    )
    return data.data
  },

  async listSigners(): Promise<PrintSignersResponse> {
    const { data } = await api.get<{ data: PrintSignersResponse }>('/print-templates/signers')
    return data.data ?? { branches: [], warehouses: [], staff: [] }
  },

  async updateLocationSigner(payload: {
    scope_type: PrintScopeType
    scope_id: number
    name?: string | null
    title?: string | null
    image_url?: string | null
  }): Promise<void> {
    await api.put('/print-templates/signers/location', payload)
  },

  async updateStaffSignature(
    userId: number,
    payload: {
      signature_title?: string | null
      signatureFile?: File | null
      remove_signature?: boolean
    },
  ): Promise<{ id: number; name: string; signature_title: string | null; signature_url: string | null }> {
    const formData = new FormData()
    if (payload.signature_title !== undefined) {
      formData.append('signature_title', payload.signature_title ?? '')
    }
    if (payload.signatureFile) {
      formData.append('signature', payload.signatureFile)
    }
    if (payload.remove_signature) {
      formData.append('remove_signature', '1')
    }
    const { data } = await api.post<{
      data: { id: number; name: string; signature_title: string | null; signature_url: string | null }
    }>(`/print-templates/signers/staff/${userId}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return data.data
  },
}
