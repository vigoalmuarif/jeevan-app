export type DashboardViewKey = 'sales' | 'inventory' | 'purchase'
export type DashboardPreset = 'today' | '7d' | '30d' | 'this_month' | 'custom'
export type TopProductsSortBy = 'revenue' | 'quantity'

export interface DashboardMerchantMeta {
  id: number
  name: string
  timezone: string
  currency: string
  industry_package_code: string | null
  is_fnb: boolean
  branch_count: number
}

export interface DashboardCapabilities {
  sales: boolean
  sales_profit: boolean
  inventory: boolean
  inventory_value: boolean
  purchase: boolean
  purchase_payable: boolean
  finance: boolean
  fnb_ops: boolean
}

export interface DashboardBranchOption {
  id: number
  code: string
  name: string
  is_main: boolean
}

export interface DashboardWarehouseOption {
  id: number
  code: string
  name: string
  branch_id: number | null
  is_system_outlet: boolean
}

export interface DashboardBootstrapData {
  merchant: DashboardMerchantMeta
  capabilities: DashboardCapabilities
  available_views: DashboardViewKey[]
  default_view: DashboardViewKey | null
  branches: DashboardBranchOption[]
  warehouses: DashboardWarehouseOption[]
}

export interface DashboardPeriodMeta {
  preset: DashboardPreset
  date_from: string
  date_to: string
  previous_date_from: string
  previous_date_to: string
  timezone: string
  granularity: 'hour' | 'day'
}

export interface DashboardFilterParams {
  preset?: DashboardPreset
  date_from?: string
  date_to?: string
  branch_id?: number | null
  warehouse_id?: number | null
  top_products_by?: TopProductsSortBy
  fresh?: boolean
}

// ---------------------------------------------------------------------------
// Sales View
// ---------------------------------------------------------------------------

export interface SalesKpiComparison {
  net_sales_pct: number | null
  gross_profit_pct: number | null
  transaction_count_pct: number | null
  aov_pct: number | null
}

export interface SalesKpis {
  net_sales: number
  gross_sales: number
  returns_total: number
  gross_profit: number | null
  gross_margin_pct: number | null
  transaction_count: number
  voided_count: number
  average_order_value: number
  total_cash_bank_balance: number | null
  open_shifts_count: number
  low_stock_count: number | null
  comparison: SalesKpiComparison
}

export interface FnbOperationsSummary {
  occupied_tables: number
  total_tables: number
  pending_qr_orders: number
  today_reservations: number
}

export interface SalesTrendPoint {
  bucket: string
  label: string
  net_sales: number
  gross_profit: number | null
  transaction_count: number
}

export interface PaymentMethodBreakdownItem {
  key: string
  label: string
  amount: number
  transaction_count: number
  percentage: number
}

export interface PeakHourPoint {
  hour: number
  label: string
  net_sales: number
  transaction_count: number
}

export interface TopProductItem {
  product_id: number
  product_variant_id: number
  product_name: string
  variant_name: string | null
  sku: string | null
  quantity_sold: number
  net_revenue: number
  gross_profit: number | null
}

export interface BranchOrChannelBreakdown {
  mode: 'branches' | 'channels'
  items: Array<{
    key: string
    label: string
    net_sales: number
    transaction_count: number
    percentage: number
  }>
}

export interface RecentTransactionItem {
  id: number
  transaction_number: string
  sold_at: string | null
  branch_name: string
  order_type: string
  order_type_label: string
  status: string
  status_label: string
  grand_total: number
  cashier_name: string
  customer_name: string | null
}

export interface LowStockAlertItem {
  warehouse_id: number
  warehouse_name: string
  is_system_outlet: boolean
  product_variant_id: number
  product_name: string
  variant_name: string | null
  sku: string | null
  quantity: number
  min_quantity: number
  unit_name: string
  status: 'out_of_stock' | 'low_stock'
}

export interface DashboardSalesData {
  period: DashboardPeriodMeta
  kpis: SalesKpis
  fnb_ops: FnbOperationsSummary | null
  charts: {
    sales_trend: SalesTrendPoint[]
    payment_methods: PaymentMethodBreakdownItem[]
    peak_hours: PeakHourPoint[]
    top_products: TopProductItem[]
    branch_or_channel: BranchOrChannelBreakdown
  }
  low_stock_preview: LowStockAlertItem[]
  recent_transactions: RecentTransactionItem[]
}

// ---------------------------------------------------------------------------
// Inventory View
// ---------------------------------------------------------------------------

export interface InventoryKpis {
  active_sku_count: number
  total_stock_quantity: number
  total_stock_value: number | null
  low_stock_count: number
  out_of_stock_count: number
  expiring_batches_count: number
  pending_requests_count: number
  in_transit_transfers_count: number
  active_opnames_count: number
}

export interface StockMovementPoint {
  bucket: string
  label: string
  stock_in: number
  stock_out: number
}

export interface StockHealthSlice {
  key: 'healthy' | 'low' | 'out'
  label: string
  count: number
  percentage: number
}

export interface FastMovingItem {
  product_variant_id: number
  product_name: string
  variant_name: string | null
  sku: string | null
  quantity_out: number
  unit_name: string
}

export interface ExpiringBatchAlertItem {
  id: number
  batch_number: string
  warehouse_id: number
  warehouse_name: string
  product_name: string
  variant_name: string | null
  sku: string | null
  expiry_date: string
  days_remaining: number
  qty_remaining: number
  status: 'expired' | 'expiring_soon'
}

export interface PendingTransferQueueItem {
  id: number
  document_number: string
  from_warehouse_name: string
  to_warehouse_name: string
  status: string
  status_label: string
  transfer_date: string | null
}

export interface PendingStockRequestQueueItem {
  id: number
  document_number: string
  branch_name: string
  destination_warehouse_name: string
  status: string
  status_label: string
  request_date: string | null
}

export interface ActiveOpnameQueueItem {
  id: number
  document_number: string
  warehouse_name: string
  status: string
  status_label: string
  opname_date: string | null
}

export interface DashboardInventoryData {
  period: DashboardPeriodMeta
  kpis: InventoryKpis
  charts: {
    stock_movements: StockMovementPoint[]
    stock_health: StockHealthSlice[]
    fast_moving: FastMovingItem[]
  }
  alerts: {
    low_stocks: LowStockAlertItem[]
    expiring_batches: ExpiringBatchAlertItem[]
  }
  queues: {
    pending_transfers: PendingTransferQueueItem[]
    pending_requests: PendingStockRequestQueueItem[]
    active_opnames: ActiveOpnameQueueItem[]
  }
}

// ---------------------------------------------------------------------------
// Purchase View
// ---------------------------------------------------------------------------

export interface PurchaseKpis {
  total_purchase_amount: number
  previous_purchase_pct: number | null
  open_po_count: number
  open_po_amount: number
  pending_approval_count: number
  outstanding_payable: number | null
  overdue_invoices_count: number | null
}

export interface PurchaseTrendPoint {
  bucket: string
  label: string
  amount: number
  order_count: number
}

export interface PoPipelineSlice {
  key: string
  label: string
  count: number
  amount: number
  percentage: number
}

export interface TopSupplierItem {
  supplier_id: number
  supplier_name: string
  total_amount: number
  order_count: number
}

export interface DueInvoiceQueueItem {
  id: number
  document_number: string
  supplier_name: string
  due_date: string | null
  days_overdue: number
  grand_total: number
  balance_amount: number
  payment_status: string
  payment_status_label: string
}

export interface PendingReceiptQueueItem {
  id: number
  document_number: string
  supplier_name: string
  warehouse_name: string
  status: string
  status_label: string
  order_date: string | null
  expected_date: string | null
  grand_total: number
}

export interface PendingApprovalQueueItem {
  type: 'purchase_request' | 'purchase_order'
  id: number
  document_number: string
  label: string
  date: string | null
  status: string
  status_label: string
  amount: number | null
}

export interface DashboardPurchaseData {
  period: DashboardPeriodMeta
  kpis: PurchaseKpis
  charts: {
    purchase_trend: PurchaseTrendPoint[]
    po_pipeline: PoPipelineSlice[]
    top_suppliers: TopSupplierItem[]
  }
  queues: {
    due_invoices: DueInvoiceQueueItem[]
    pending_receipts: PendingReceiptQueueItem[]
    pending_approvals: PendingApprovalQueueItem[]
  }
}
