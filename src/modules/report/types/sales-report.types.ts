export interface ReportBranchOption {
  id: number
  code: string
  name: string
  is_main: boolean
}

export interface SalesReportPeriodMeta {
  date_from: string
  date_to: string
  prev_date_from: string
  prev_date_to: string
  days: number
  timezone: string
}

export interface SalesReportOptions {
  merchant_name: string
  timezone: string
  currency: string
  can_view_profit: boolean
  branches: ReportBranchOption[]
}

export interface SalesReportBaseFilters {
  date_from?: string
  date_to?: string
  branch_id?: number | null
  group_by?: 'day' | 'month' | 'product' | 'variant' | 'category'
  search?: string
}

export interface SalesSummarySeriesRow {
  period: string
  label: string
  tx_count: number
  gross_sales: number
  discount_total: number
  returns_total: number
  tax_total: number
  service_charge_total: number
  net_sales: number
  total_cogs: number | null
  gross_profit: number | null
}

export interface SalesSummaryBranchRow {
  branch_id: number
  branch_name: string
  tx_count: number
  gross_sales: number
  discount_total: number
  returns_total: number
  net_sales: number
  tax_total: number
  total_cogs: number | null
  gross_profit: number | null
  gross_margin_pct: number | null
  average_order_value: number
}

export interface SalesSummaryReport {
  merchant_name: string
  period: SalesReportPeriodMeta
  filters: {
    branch_id: number | null
    branch_name: string
    group_by: 'day' | 'month'
  }
  can_view_profit: boolean
  branches: ReportBranchOption[]
  summary: {
    gross_sales: number
    subtotal: number
    discount_total: number
    service_charge_total: number
    tax_total: number
    returns_total: number
    net_sales: number
    net_sales_excl_tax: number
    total_cogs: number | null
    gross_profit: number | null
    gross_margin_pct: number | null
    transaction_count: number
    voided_count: number
    average_order_value: number
    comparison: {
      net_sales_pct: number | null
      gross_profit_pct: number | null
      transaction_count_pct: number | null
      aov_pct: number | null
    }
  }
  series: SalesSummarySeriesRow[]
  branch_breakdown: SalesSummaryBranchRow[]
}

export interface ItemSalesRow {
  id: number
  label: string
  sku: string
  category_name: string
  qty_sold: number
  tx_count: number
  gross_sales: number
  item_discount: number
  order_discount_allocated: number
  total_discount: number
  tax_amount: number
  net_sales: number
  total_cogs: number | null
  gross_profit: number | null
  gross_margin_pct: number | null
  revenue_share_pct: number
}

export interface ItemSalesReport {
  merchant_name: string
  period: SalesReportPeriodMeta
  filters: {
    branch_id: number | null
    branch_name: string
    group_by: 'product' | 'variant' | 'category'
    search: string
  }
  can_view_profit: boolean
  branches: ReportBranchOption[]
  summary: {
    total_items_count: number
    total_qty_sold: number
    gross_sales: number
    total_discount: number
    net_sales: number
    total_cogs: number | null
    gross_profit: number | null
    gross_margin_pct: number | null
  }
  top_items: ItemSalesRow[]
  rows: ItemSalesRow[]
}

export interface PaymentMethodReportRow {
  method_code: string
  label: string
  payment_count: number
  tx_count: number
  gross_amount: number
  mdr_fee_amount: number
  net_settlement: number
  share_pct: number
}

export interface SalesChannelReportRow {
  order_type: string
  order_type_label: string
  sales_channel: string
  label: string
  tx_count: number
  gross_sales: number
  average_order_value: number
  share_pct: number
}

export interface PaymentChannelReport {
  merchant_name: string
  period: SalesReportPeriodMeta
  filters: {
    branch_id: number | null
    branch_name: string
  }
  branches: ReportBranchOption[]
  summary: {
    total_received: number
    total_mdr_fee: number
    total_net_settlement: number
    total_payments: number
    transaction_count: number
  }
  payment_methods: PaymentMethodReportRow[]
  channels: SalesChannelReportRow[]
}

export interface TaxByRateRow {
  tax_rate: number
  label: string
  line_count: number
  taxable_base: number
  tax_amount: number
}

export interface TaxDailyRow {
  date: string
  tx_count: number
  gross_sales: number
  taxable_base: number
  tax_collected: number
  return_tax_reversed: number
  net_tax_payable: number
  service_charge_amount: number
}

export interface TaxReport {
  merchant_name: string
  period: SalesReportPeriodMeta
  filters: {
    branch_id: number | null
    branch_name: string
  }
  branches: ReportBranchOption[]
  summary: {
    taxable_base: number
    non_taxable_sales: number
    tax_collected: number
    return_tax_reversed: number
    net_tax_payable: number
    service_charge_total: number
    gross_sales_incl_tax: number
    transaction_count: number
  }
  by_rate: TaxByRateRow[]
  daily: TaxDailyRow[]
}
