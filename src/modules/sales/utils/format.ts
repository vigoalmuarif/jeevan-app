export function formatRupiah(amount: number | null | undefined): string {
  const num = Number(amount ?? 0)
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Number.isFinite(num) ? num : 0)
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '-'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export function extractApiError(error: unknown, fallback = 'Terjadi kesalahan pada server.'): string {
  const err = error as {
    response?: {
      data?: {
        message?: string
        error?: { message?: string }
        errors?: Record<string, string[]>
      }
    }
  }
  const errors = err?.response?.data?.errors
  if (errors) {
    const firstKey = Object.keys(errors)[0]
    if (firstKey && errors[firstKey]?.[0]) {
      return errors[firstKey][0]
    }
  }
  return err?.response?.data?.error?.message || err?.response?.data?.message || fallback
}
