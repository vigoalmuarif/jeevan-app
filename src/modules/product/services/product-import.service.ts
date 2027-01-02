import api from '@/core/api/axios'
import type {
  ProductImportErrorListResponse,
  ProductImportJob,
  ProductImportListResponse,
  UploadProductImportPayload,
} from '../types/product-import.types'

function extractDownloadFilename(contentDisposition: string | undefined, fallback: string): string {
  if (!contentDisposition) return fallback
  const utf8Match = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i)
  if (utf8Match?.[1]) {
    return decodeURIComponent(utf8Match[1])
  }
  const plainMatch = contentDisposition.match(/filename="?([^";]+)"?/i)
  if (plainMatch?.[1]) {
    return plainMatch[1]
  }
  return fallback
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export const productImportService = {
  async downloadTemplate(): Promise<void> {
    const response = await api.get<Blob>('/products/imports/template', {
      responseType: 'blob',
    })
    const filename = extractDownloadFilename(
      response.headers['content-disposition'],
      'template-import-produk.xlsx',
    )
    triggerBlobDownload(response.data, filename)
  },

  async exportCatalog(params?: {
    type?: string
    is_active?: string | number | boolean
    can_be_sold?: string | number | boolean
    brand_id?: number
    category_id?: number
    search?: string
  }): Promise<void> {
    const response = await api.get<Blob>('/products/imports/export', {
      params,
      responseType: 'blob',
    })
    const filename = extractDownloadFilename(
      response.headers['content-disposition'],
      'katalog-produk.xlsx',
    )
    triggerBlobDownload(response.data, filename)
  },

  async list(params?: { page?: number; per_page?: number }): Promise<ProductImportListResponse> {
    const { data } = await api.get<{ data: ProductImportListResponse }>('/products/imports', { params })
    return data.data
  },

  async upload(payload: UploadProductImportPayload): Promise<{ data: ProductImportJob; message: string }> {
    const formData = new FormData()
    formData.append('file', payload.file)
    formData.append('mode', payload.mode)
    formData.append('auto_create_categories', payload.auto_create_categories ? '1' : '0')
    formData.append('auto_create_brands', payload.auto_create_brands ? '1' : '0')
    formData.append('auto_post_opening_stock', payload.auto_post_opening_stock ? '1' : '0')

    const { data } = await api.post<{ data: ProductImportJob; message: string }>('/products/imports', formData)
    return {
      data: data.data,
      message: data.message,
    }
  },

  async show(importJobId: number): Promise<ProductImportJob> {
    const { data } = await api.get<{ data: ProductImportJob }>(`/products/imports/${importJobId}`)
    return data.data
  },

  async listErrors(
    importJobId: number,
    params?: { page?: number; per_page?: number; sheet_name?: string },
  ): Promise<ProductImportErrorListResponse> {
    const { data } = await api.get<{ data: ProductImportErrorListResponse }>(
      `/products/imports/${importJobId}/errors`,
      { params },
    )
    return data.data
  },

  async downloadErrorReport(importJobId: number, fallbackName?: string): Promise<void> {
    const response = await api.get<Blob>(`/products/imports/${importJobId}/error-report`, {
      responseType: 'blob',
    })
    const filename = extractDownloadFilename(
      response.headers['content-disposition'],
      fallbackName ?? `laporan-error-import-${importJobId}.xlsx`,
    )
    triggerBlobDownload(response.data, filename)
  },

  async execute(importJobId: number): Promise<{ data: ProductImportJob; message: string }> {
    const { data } = await api.post<{ data: ProductImportJob; message: string }>(
      `/products/imports/${importJobId}/execute`,
    )
    return {
      data: data.data,
      message: data.message,
    }
  },

  async cancel(importJobId: number): Promise<ProductImportJob> {
    const { data } = await api.delete<{ data: ProductImportJob }>(`/products/imports/${importJobId}`)
    return data.data
  },
}
