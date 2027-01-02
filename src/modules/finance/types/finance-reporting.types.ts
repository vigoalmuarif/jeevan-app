export type CashCategoryClassification = 'operating_expense' | 'other_income' | 'non_operating'

export interface CashCategory {
  id: number
  code: string | null
  name: string
  direction: 'in' | 'out'
  classification: CashCategoryClassification
  classification_label: string
  affects_profit_loss: boolean
  external_account_code: string | null
  description: string | null
  is_system: boolean
  is_active: boolean
  sort_order: number
  created_at: string | null
}

export interface UpsertCashCategoryPayload {
  code?: string | null
  name: string
  direction: 'in' | 'out'
  classification: CashCategoryClassification
  external_account_code?: string | null
  description?: string | null
  is_active?: boolean
  sort_order?: number
}

export interface ProfitLossCategoryItem {
  cash_category_id: number | null
  category_name: string
  external_account_code: string | null
  total: number
  transaction_count: number
}

export interface ProfitLossInventoryLossItem {
  mutation_type: string
  label: string
  total: number
}

export interface ProfitLossBranchRow {
  branch_id: number | null
  branch_name: string
  net_sales: number
  net_cogs: number
  gross_profit: number
  other_income: number
  operating_expenses: number
  inventory_losses: number
  net_profit: number
}

export interface ProfitLossReport {
  period: {
    date_from: string
    date_to: string
    prev_date_from: string
    prev_date_to: string
    days: number
    timezone: string
  }
  filters: {
    branch_id: number | null
    include_inventory_loss: boolean
  }
  branches: Array<{ id: number; code: string; name: string; is_main: boolean }>
  summary: {
    net_sales: number
    gross_profit: number
    gross_margin_pct: number
    other_income_total: number
    operating_expenses_total: number
    inventory_loss_total: number
    total_expenses: number
    net_profit: number
    net_margin_pct: number
    tax_collected: number
    comparison: {
      net_sales_pct: number | null
      gross_profit_pct: number | null
      operating_expenses_pct: number | null
      net_profit_pct: number | null
    }
  }
  revenue: {
    subtotal: number
    discounts_total: number
    service_charge_total: number
    gross_sales_excl_tax: number
    returns_net: number
    net_sales: number
    tax_collected: number
    transaction_count: number
  }
  cogs: {
    sales_cogs: number
    returns_cogs_reversed: number
    net_cogs: number
  }
  gross_profit: number
  gross_margin_pct: number
  other_income: {
    total: number
    items: ProfitLossCategoryItem[]
  }
  operating_expenses: {
    total: number
    items: ProfitLossCategoryItem[]
  }
  inventory_losses: {
    total: number
    items: ProfitLossInventoryLossItem[]
  }
  net_profit: number
  net_margin_pct: number
  non_operating_cash: {
    total_in: number
    total_out: number
    items: Array<ProfitLossCategoryItem & { direction: 'in' | 'out' }>
  }
  branch_breakdown: ProfitLossBranchRow[]
}

export type AccountingExportPreset = 'generic' | 'accurate' | 'mekari_jurnal'
export type AccountingExportDataset = 'sales_daily' | 'sales_detail' | 'purchases' | 'expenses_cash'

export interface AccountingExportPreview {
  preset: AccountingExportPreset
  preset_label: string
  dataset: AccountingExportDataset
  period: {
    date_from: string
    date_to: string
    timezone: string
  }
  branch_id: number | null
  branches: Array<{ id: number; code: string; name: string; is_main: boolean }>
  source_row_count: number
  csv_row_count: number
  total_amount: number
  warnings: string[]
  previous_export: {
    id: number
    date_from: string
    date_to: string
    exported_at: string
    filename: string
  } | null
  sample_headers: string[]
  sample_rows: string[][]
}

export interface AccountingExportLogItem {
  id: number
  preset: AccountingExportPreset
  preset_label: string
  dataset: AccountingExportDataset
  date_from: string
  date_to: string
  row_count: number
  total_amount: number
  filename: string
  branch_name: string
  exported_by_name: string
  exported_at: string | null
}
