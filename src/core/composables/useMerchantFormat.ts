import { computed } from 'vue'
import { useMerchantStore } from '@/core/stores/merchant.store'

export type MerchantDateFormat = 'd M Y' | 'd/m/Y' | 'Y-m-d' | 'm/d/Y'
export type MerchantRoundingMode = 'nearest' | 'up' | 'down'

const MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function useMerchantFormat() {
  const merchantStore = useMerchantStore()

  const currency = computed(() => (merchantStore.merchant?.currency || 'IDR').toUpperCase())
  const localeCode = computed(() => (merchantStore.merchant?.locale === 'en' ? 'en-US' : 'id-ID'))
  const timezone = computed(() => merchantStore.merchant?.timezone || 'Asia/Jakarta')
  const dateFormat = computed<MerchantDateFormat>(() => {
    const raw = merchantStore.merchant?.date_format
    if (raw === 'd/m/Y' || raw === 'Y-m-d' || raw === 'm/d/Y' || raw === 'd M Y') {
      return raw
    }
    return 'd M Y'
  })
  const decimalPlaces = computed<0 | 2>(() =>
    merchantStore.merchant?.currency_decimal_places === 2 ? 2 : 0,
  )
  const roundingMode = computed<MerchantRoundingMode>(() => {
    const raw = merchantStore.merchant?.rounding_mode
    if (raw === 'up' || raw === 'down' || raw === 'nearest') return raw
    return 'nearest'
  })
  const fiscalYearStartMonth = computed(() => {
    const m = Number(merchantStore.merchant?.fiscal_year_start_month ?? 1)
    return m >= 1 && m <= 12 ? m : 1
  })

  function roundAmount(value: number, step = 1): number {
    if (!Number.isFinite(value)) return 0
    const safeStep = step > 0 ? step : 1
    const scaled = value / safeStep
    if (roundingMode.value === 'up') return Math.ceil(scaled) * safeStep
    if (roundingMode.value === 'down') return Math.floor(scaled) * safeStep
    return Math.round(scaled) * safeStep
  }

  function formatCurrency(value: number | string | null | undefined): string {
    const num = Number(value ?? 0)
    const safe = Number.isFinite(num) ? num : 0
    return new Intl.NumberFormat(localeCode.value, {
      style: 'currency',
      currency: currency.value,
      minimumFractionDigits: decimalPlaces.value,
      maximumFractionDigits: decimalPlaces.value,
    }).format(safe)
  }

  function getDateParts(date: Date): { day: number; month: number; year: number; hour: number; minute: number } {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone.value,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date)

    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0)
    return {
      day: get('day'),
      month: get('month'),
      year: get('year'),
      hour: get('hour'),
      minute: get('minute'),
    }
  }

  function formatDate(value: string | Date | null | undefined): string {
    if (!value) return '—'
    const parsed = value instanceof Date ? value : new Date(value)
    if (Number.isNaN(parsed.getTime())) return '—'

    const { day, month, year } = getDateParts(parsed)
    const months = localeCode.value.startsWith('en') ? MONTHS_EN : MONTHS_ID

    switch (dateFormat.value) {
      case 'd/m/Y':
        return `${pad2(day)}/${pad2(month)}/${year}`
      case 'Y-m-d':
        return `${year}-${pad2(month)}-${pad2(day)}`
      case 'm/d/Y':
        return `${pad2(month)}/${pad2(day)}/${year}`
      case 'd M Y':
      default:
        return `${pad2(day)} ${months[month - 1] ?? pad2(month)} ${year}`
    }
  }

  function formatDateTime(value: string | Date | null | undefined): string {
    if (!value) return '—'
    const parsed = value instanceof Date ? value : new Date(value)
    if (Number.isNaN(parsed.getTime())) return '—'

    const { hour, minute } = getDateParts(parsed)
    return `${formatDate(parsed)}, ${pad2(hour)}:${pad2(minute)}`
  }

  return {
    currency,
    localeCode,
    timezone,
    dateFormat,
    decimalPlaces,
    roundingMode,
    fiscalYearStartMonth,
    roundAmount,
    formatCurrency,
    formatDate,
    formatDateTime,
  }
}
