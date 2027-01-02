import api from '@/core/api/axios'
import type {
  ExcelImportCommitResponse,
  ExcelImportPreviewResponse,
} from './excel-import.types'

function extractFilename(contentDisposition: string | undefined, fallback: string): string {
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

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

function buildFormData(file: File, fields: Record<string, string | number | boolean | undefined | null>): FormData {
  const formData = new FormData()
  formData.append('file', file)
  Object.entries(fields).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return
    formData.append(key, typeof value === 'boolean' ? (value ? '1' : '0') : String(value))
  })
  return formData
}

export const excelImportService = {
  async downloadExcel(url: string, fallbackFilename: string, params?: Record<string, unknown>): Promise<void> {
    const response = await api.get<Blob>(url, {
      params,
      responseType: 'blob',
    })
    const filename = extractFilename(response.headers['content-disposition'], fallbackFilename)
    triggerDownload(response.data, filename)
  },

  async preview(
    url: string,
    file: File,
    fields: Record<string, string | number | boolean | undefined | null> = {},
  ): Promise<{ data: ExcelImportPreviewResponse; message: string }> {
    const { data } = await api.post<{ data: ExcelImportPreviewResponse; message: string }>(
      url,
      buildFormData(file, fields),
    )
    return { data: data.data, message: data.message }
  },

  async commit(
    url: string,
    file: File,
    fields: Record<string, string | number | boolean | undefined | null> = {},
  ): Promise<{ data: ExcelImportCommitResponse; message: string }> {
    const { data } = await api.post<{ data: ExcelImportCommitResponse; message: string }>(
      url,
      buildFormData(file, fields),
    )
    return { data: data.data, message: data.message }
  },
}
