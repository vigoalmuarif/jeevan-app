import type { ReportBranchOption, SalesReportPeriodMeta } from './sales-report.types'

// 1. Discount, Promo & Voucher Audit Report
export interface DiscountBySourceRow {
  source_type: string
  label: string
  usage_count: number
  tx_count: number
  discount_amount: number
  share_pct: number
}

export interface DiscountByNameRow {
  source_type: string
  source_label: string
  name: string
  source_code: string
  usage_count: number
  tx_count: number
  discount_amount: number
  share_pct: number
}

export interface DiscountAuditLogRow {
  id: number
  sold_at: string
  transaction_number: string
  branch_name: string
  source_type: string
  source_label: string
  name: string
  source_code: string
  scope: string
  discount_amount: number
  cashier_name: string
  authorizer_name: string | null
  reason_label: string | null
  reason_note: string | null
}

export interface DiscountReport {
  merchant_name: string
  period: SalesReportPeriodMeta
  filters: {
    branch_id: number | null
    branch_name: string
    source_type: string | null
    search: string
  }
  branches: ReportBranchOption[]
  summary: {
    total_discount_amount: number
    total_usages: number
    affected_transactions: number
    manual_discount_amount: number
    promo_voucher_amount: number
    pin_authorized_count: number
    discount_to_sales_pct: number
  }
  by_source: DiscountBySourceRow[]
  by_name: DiscountByNameRow[]
  logs: DiscountAuditLogRow[]
}

// 2. Shift & Cashier Variance Report
export interface ShiftByCashierRow {
  user_id: number
  cashier_name: string
  shift_count: number
  tx_count: number
  voided_count: number
  total_sales: number
  net_variance: number
  short_count: number
  over_count: number
}

export interface ShiftDetailRow {
  id: number
  branch_name: string
  cashier_name: string
  closed_by_name: string | null
  status: string
  opened_at: string
  closed_at: string | null
  opening_cash: number
  expected_cash: number | null
  actual_cash: number | null
  variance: number | null
  tx_count: number
  voided_count: number
  total_sales: number
  returns_total: number
}

export interface ShiftVarianceReport {
  merchant_name: string
  period: SalesReportPeriodMeta
  filters: {
    branch_id: number | null
    branch_name: string
    search: string
  }
  branches: ReportBranchOption[]
  summary: {
    total_shifts: number
    closed_shifts: number
    open_shifts: number
    total_sales: number
    total_variance: number
    short_shifts_count: number
    over_shifts_count: number
    balanced_shifts_count: number
    total_short_amount: number
    total_over_amount: number
  }
  by_cashier: ShiftByCashierRow[]
  shifts: ShiftDetailRow[]
}

// 3. Inventory Valuation, Dead Stock & Stock Loss Report
export interface ReportWarehouseOption {
  id: number
  code: string
  name: string
  is_system_outlet: boolean
}

export interface ValuationByWarehouseRow {
  warehouse_id: number
  warehouse_name: string
  is_system_outlet: boolean
  sku_count: number
  total_quantity: number
  total_valuation: number | null
  share_pct: number
}

export interface ValuationByCategoryRow {
  category_id: number
  category_name: string
  sku_count: number
  total_quantity: number
  total_valuation: number | null
  share_pct: number
}

export interface StockLossRow {
  mutation_type: string
  label: string
  event_count: number
  loss_qty: number
  loss_value: number | null
}

export interface ValuationItemRow {
  warehouse_id: number
  warehouse_name: string
  product_variant_id: number
  product_name: string
  sku: string
  category_name: string
  quantity: number
  avg_cost: number | null
  stock_value: number | null
  last_mutated_at: string | null
  is_dead_stock: boolean
}

export interface InventoryValuationReport {
  merchant_name: string
  period: {
    date_from: string
    date_to: string
    timezone: string
  }
  filters: {
    warehouse_id: number | null
    warehouse_name: string
    dead_stock_days: number
    search: string
  }
  can_view_value: boolean
  warehouses: ReportWarehouseOption[]
  summary: {
    total_sku_count: number
    total_quantity: number
    total_valuation: number | null
    dead_stock_sku_count: number
    dead_stock_value: number | null
    stock_loss_qty: number
    stock_loss_value: number | null
  }
  by_warehouse: ValuationByWarehouseRow[]
  by_category: ValuationByCategoryRow[]
  stock_losses: StockLossRow[]
  dead_stocks: ValuationItemRow[]
  items: ValuationItemRow[]
}

// 4. Purchase Summary Report per Supplier & Product
export interface PurchaseBySupplierRow {
  supplier_id: number
  supplier_name: string
  invoice_count: number
  gross_purchase: number
  return_total: number
  net_purchase: number
  paid_total: number
  outstanding_balance: number
  share_pct: number
}

export interface PurchaseByProductRow {
  product_variant_id: number
  product_name: string
  sku: string
  invoice_count: number
  qty_purchased: number
  avg_unit_price: number
  min_unit_price: number
  max_unit_price: number
  total_amount: number
  share_pct: number
}

export interface PurchaseSummaryReport {
  merchant_name: string
  period: {
    date_from: string
    date_to: string
    timezone: string
  }
  filters: {
    branch_id: number | null
    branch_name: string
    supplier_id: number | null
    search: string
  }
  branches: ReportBranchOption[]
  suppliers: Array<{ id: number; name: string }>
  summary: {
    invoice_count: number
    supplier_count: number
    gross_purchase: number
    discount_total: number
    tax_total: number
    return_total: number
    net_purchase: number
    paid_total: number
    outstanding_balance: number
  }
  by_supplier: PurchaseBySupplierRow[]
  by_product: PurchaseByProductRow[]
}


// 5. Phase 3 — Menu Engineering & F&B Analytics Report
export type MenuQuadrant = 'star' | 'plowhorse' | 'puzzle' | 'dog'

export interface MenuEngineeringItemRow {
  product_id: number
  product_name: string
  category_name: string
  qty_sold: number
  mix_pct: number
  avg_price: number
  net_sales: number
  avg_cost: number | null
  unit_cm: number | null
  total_cogs: number | null
  cm_total: number | null
  margin_pct: number | null
  quadrant: MenuQuadrant | null
  quadrant_label: string | null
  recommendation: string | null
}

export interface PeakHourRow {
  hour: number
  label: string
  tx_count: number
  net_sales: number
}

export interface PeakHoursHeatmapDay {
  day_of_week: number
  day_name: string
  tx_count: number
  net_sales: number
  hours: Array<{ hour: number; tx_count: number; net_sales: number }>
}

export interface TableTurnoverRow {
  table_id: number
  table_label: string
  tx_count: number
  total_sales: number
  avg_check: number
  avg_turnover_minutes: number
}

export interface KdsStationSlaRow {
  station_id: number
  station_name: string
  total_tickets: number
  completed_tickets: number
  avg_prep_minutes: number
  on_time_rate_pct: number
}

export interface FnbAnalyticsReport {
  merchant_name: string
  period: SalesReportPeriodMeta
  filters: {
    branch_id: number | null
    branch_name: string
    sla_minutes: number
  }
  can_view_profit: boolean
  branches: ReportBranchOption[]
  menu_engineering: {
    total_menu_items: number
    total_qty_sold: number
    avg_unit_cm: number | null
    popularity_benchmark_pct: number
    quadrant_counts: Record<MenuQuadrant, number> | null
    items: MenuEngineeringItemRow[]
  }
  peak_hours: {
    peak_hour: PeakHourRow | null
    peak_day: { day_name: string; tx_count: number; net_sales: number } | null
    max_cell_tx: number
    by_hour: PeakHourRow[]
    heatmap: PeakHoursHeatmapDay[]
  }
  table_turnover: {
    dine_in_tx_count: number
    dine_in_revenue: number
    avg_check: number
    avg_turnover_minutes: number
    median_turnover_minutes: number
    by_table: TableTurnoverRow[]
  }
  kds_sla: {
    sla_target_minutes: number
    total_tickets: number
    completed_tickets: number
    avg_prep_minutes: number
    on_time_rate_pct: number
    by_station: KdsStationSlaRow[]
  }
}
