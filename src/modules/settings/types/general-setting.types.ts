export type GeneralDateFormat = 'd/m/Y' | 'd M Y' | 'Y-m-d' | 'm/d/Y'
export type GeneralRoundingMode = 'nearest' | 'up' | 'down'

export interface GeneralSettingData {
  name: string
  legal_name: string | null
  tax_number: string | null
  email: string
  phone: string | null
  website: string | null
  address: string | null
  postal_code: string | null
  timezone: string
  currency: string
  locale: 'id' | 'en'
  date_format: GeneralDateFormat
  fiscal_year_start_month: number
  currency_decimal_places: 0 | 2
  rounding_mode: GeneralRoundingMode
}

export type GeneralSettingPayload = Partial<GeneralSettingData>

export type DocumentSeriesModule = 'sales' | 'purchase' | 'inventory'
export type DocumentSeriesDateFormat = 'Ymd' | 'Ym' | 'Y' | 'none'
export type DocumentSeriesResetPeriod = 'daily' | 'monthly' | 'yearly' | 'never'
export type DocumentSeriesSeparator = '-' | '/' | ''

export interface DocumentNumberSeriesItem {
  id: number
  document_type: string
  module: DocumentSeriesModule
  module_label: string
  name: string
  prefix: string
  separator: DocumentSeriesSeparator
  date_format: DocumentSeriesDateFormat
  reset_period: DocumentSeriesResetPeriod
  padding_length: number
  next_number: number
  is_active: boolean
  preview_number: string
  updated_at: string | null
}

export interface DocumentNumberSeriesPayload {
  prefix?: string
  separator?: DocumentSeriesSeparator
  date_format?: DocumentSeriesDateFormat
  reset_period?: DocumentSeriesResetPeriod
  padding_length?: number
  next_number?: number
  is_active?: boolean
}
