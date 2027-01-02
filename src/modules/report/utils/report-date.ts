import type { DateRangePreset } from '@/components/ui/date-picker'

export function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function getCurrentMonthRange(): { from: string; to: string } {
  const today = new Date()
  const start = new Date(today.getFullYear(), today.getMonth(), 1)
  return { from: toLocalIsoDate(start), to: toLocalIsoDate(today) }
}

export function buildReportDatePresets(): DateRangePreset[] {
  const today = new Date()
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1)
  const prevMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1)
  const prevMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0)
  const last7 = new Date(today)
  last7.setDate(today.getDate() - 6)
  const last30 = new Date(today)
  last30.setDate(today.getDate() - 29)
  const yearStart = new Date(today.getFullYear(), 0, 1)

  return [
    { label: 'Hari Ini', from: toLocalIsoDate(today), to: toLocalIsoDate(today) },
    { label: '7 Hari Terakhir', from: toLocalIsoDate(last7), to: toLocalIsoDate(today) },
    { label: 'Bulan Ini', from: toLocalIsoDate(monthStart), to: toLocalIsoDate(today) },
    { label: 'Bulan Lalu', from: toLocalIsoDate(prevMonthStart), to: toLocalIsoDate(prevMonthEnd) },
    { label: '30 Hari Terakhir', from: toLocalIsoDate(last30), to: toLocalIsoDate(today) },
    { label: 'Tahun Ini', from: toLocalIsoDate(yearStart), to: toLocalIsoDate(today) },
  ]
}
