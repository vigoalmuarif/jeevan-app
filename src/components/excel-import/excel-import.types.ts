export interface ExcelImportErrorRow {
  sheet_name: string
  row_number: number
  column_name: string | null
  identifier: string | null
  message: string
}

export interface ExcelImportPreviewResponse {
  valid: boolean
  summary: Record<string, number | string | boolean | null | undefined>
  errors: ExcelImportErrorRow[]
  errors_total: number
}

export interface ExcelImportCommitResponse {
  summary: Record<string, unknown>
}

export interface ExcelImportModeOption {
  value: string
  label: string
  description: string
  disabled?: boolean
}

export interface ExcelImportToggleOption {
  key: string
  label: string
  description?: string
  defaultValue?: boolean
  disabled?: boolean
}

export interface ExcelImportSummaryField {
  key: string
  label: string
}
