import { toast } from 'vue-sonner'
import api from '@/core/api/axios'

export interface OpenBackendPdfOptions {
  download?: boolean
  filename?: string
}

/**
 * Fetch an authenticated PDF stream from jeevan-api and either open it in a new tab
 * or trigger a direct file download.
 */
export async function openBackendPdf(
  endpoint: string,
  options: OpenBackendPdfOptions = {},
): Promise<void> {
  try {
    const response = await api.get<Blob>(endpoint, {
      params: options.download ? { download: 1 } : undefined,
      responseType: 'blob',
    })

    const blob = new Blob([response.data], { type: 'application/pdf' })
    const url = window.URL.createObjectURL(blob)

    if (options.download) {
      const link = document.createElement('a')
      link.href = url
      link.download = options.filename || 'dokumen.pdf'
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.setTimeout(() => window.URL.revokeObjectURL(url), 5000)
    } else {
      const opened = window.open(url, '_blank', 'noopener,noreferrer')
      if (!opened) {
        const link = document.createElement('a')
        link.href = url
        link.download = options.filename || 'dokumen.pdf'
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
      }
      window.setTimeout(() => window.URL.revokeObjectURL(url), 60000)
    }
  } catch (err: unknown) {
    const axiosErr = err as { response?: { status?: number } }
    if (axiosErr.response?.status === 403) {
      toast.error('Anda tidak memiliki izin untuk mencetak dokumen ini.')
    } else if (axiosErr.response?.status === 404) {
      toast.error('Dokumen tidak ditemukan.')
    } else {
      toast.error('Gagal mengunduh PDF dokumen.')
    }
  }
}
