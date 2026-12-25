import api from '@/core/api/axios'

export type PurchaseAttachmentDocumentType =
  | 'purchase_request'
  | 'purchase_order'
  | 'goods_receipt'
  | 'purchase_invoice'
  | 'purchase_payment'
  | 'purchase_return'

export interface PurchaseAttachment {
  id: number
  document_type: PurchaseAttachmentDocumentType
  document_id: number
  label: string | null
  original_name: string
  mime_type: string
  size_bytes: number
  uploaded_by: number | null
  created_at: string
}

export const purchaseAttachmentService = {
  async list(documentType: PurchaseAttachmentDocumentType, documentId: number) {
    const { data } = await api.get<{ data: PurchaseAttachment[] }>('/purchase/attachments', {
      params: { document_type: documentType, document_id: documentId },
    })
    return data.data
  },

  async upload(
    documentType: PurchaseAttachmentDocumentType,
    documentId: number,
    file: File,
    label?: string,
  ) {
    const formData = new FormData()
    formData.append('document_type', documentType)
    formData.append('document_id', String(documentId))
    formData.append('file', file)
    if (label?.trim()) {
      formData.append('label', label.trim())
    }

    const { data } = await api.post<{ data: PurchaseAttachment }>('/purchase/attachments', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return data.data
  },

  async download(attachment: PurchaseAttachment) {
    const response = await api.get(`/purchase/attachments/${attachment.id}/download`, {
      responseType: 'blob',
    })
    const blob = new Blob([response.data], { type: attachment.mime_type })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = attachment.original_name
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
  },

  async remove(attachmentId: number) {
    return api.delete(`/purchase/attachments/${attachmentId}`)
  },
}
