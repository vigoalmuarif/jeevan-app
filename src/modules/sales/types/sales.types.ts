import type { AuthPosDevice } from '@/core/types/auth.types'
import type { VoucherFeedback } from './voucher.types'

export type CashierShiftStatus = 'open' | 'closed'
export type CashMovementType = 'cash_in' | 'cash_out'
export type SalesTransactionStatus = 'held' | 'completed' | 'voided'
export type SalesOrderType = 'retail' | 'dine_in' | 'takeaway' | 'delivery'
export type DiningTableShape = 'square' | 'round' | 'rectangle'
export type DiningTableStatus = 'available' | 'occupied' | 'reserved' | 'cleaning'
export type KitchenTicketStatus = 'pending' | 'preparing' | 'ready' | 'served' | 'voided'
export type SalesDiscountType = 'none' | 'fixed' | 'percentage'
export type SalesPaymentMethod =
  | 'cash'
  | 'qris'
  | 'bank_transfer'
  | 'debit_card'
  | 'credit_card'
  | 'ewallet'

export interface PosBranchOption {
  id: number
  name: string
  primary_warehouse_id: number | null
  is_main: boolean
}

export interface PosCategoryOption {
  id: number
  name: string
}

export interface PosCustomerOption {
  id: number
  code: string | null
  name: string
  phone: string | null
}

export interface PosPaymentMethodOption {
  id?: number
  code?: string
  value: SalesPaymentMethod
  label: string
  is_cash: boolean
  category?: string
  cash_bank_account_id?: number | null
  cash_bank_account_name?: string | null
  mdr_rate?: number
  fixed_fee?: number
  requires_reference?: boolean
  is_default_sales?: boolean
}

export type PosUiMode = 'grid' | 'list'
export type PosPrintTemplate = 'thermal_80mm' | 'thermal_58mm' | 'invoice_a5'
export type PosPaymentFlow = 'pay_first' | 'pay_later' | 'flexible'

export interface PosPriceListOption {
  id: number
  code: string | null
  name: string
  default_markup_percent?: number | null
}

export interface PosChannelPriceLists {
  dine_in?: number | null
  takeaway?: number | null
  delivery?: number | null
}

export interface PosDeliveryChannel {
  code: string
  name: string
  price_list_id: number | null
}

export interface PosDiscountPolicy {
  allow_manual_ad_hoc_discount: boolean
  max_cashier_discount_percent: number | null
  max_cashier_discount_amount: number | null
  require_reason_for_manual_discount: boolean
}

export type DiscountScope = 'item' | 'order' | 'both'
export type TransactionDiscountSource =
  | 'manual_ad_hoc'
  | 'manual_preset'
  | 'promotion'
  | 'voucher'
  | 'bundle'

export interface SalesDiscount {
  id: number
  code: string
  name: string
  description: string | null
  scope: DiscountScope
  scope_label: string
  discount_type: 'percentage' | 'fixed'
  discount_type_label: string
  discount_value: number
  max_discount_amount: number | null
  min_order_amount: number | null
  requires_pin: boolean
  requires_reason: boolean
  branch_ids: number[] | null
  order_types: SalesOrderType[] | null
  is_active: boolean
  sort_order: number
  created_at: string | null
  updated_at: string | null
}

export interface SalesDiscountPayload {
  code: string
  name: string
  description?: string | null
  scope: DiscountScope
  discount_type: 'percentage' | 'fixed'
  discount_value: number
  max_discount_amount?: number | null
  min_order_amount?: number | null
  requires_pin?: boolean
  requires_reason?: boolean
  branch_ids?: number[] | null
  order_types?: SalesOrderType[] | null
  is_active?: boolean
  sort_order?: number
}

export interface PosDiscountReasonOption {
  id: number
  code: string
  name: string
  requires_note: boolean
  requires_approval: boolean
}

export interface PosDiscountOptionsResponse {
  discounts: SalesDiscount[]
  reasons: PosDiscountReasonOption[]
}

export interface SalesTransactionAppliedDiscount {
  id?: number
  sales_transaction_item_id?: number | null
  line_index?: number | null
  source_type: TransactionDiscountSource
  source_label?: string
  source_id: number | null
  source_code: string | null
  name: string
  scope: 'item' | 'order'
  discount_type: SalesDiscountType
  discount_value: number
  discount_amount: number
  reason_code_id?: number | null
  reason_code?: { id: number; code: string; name: string } | null
  reason_note?: string | null
  authorized_by?: number | null
  authorizer?: { id: number; name: string } | null
  metadata?: Record<string, unknown> | null
}

export interface PricingEvaluatePayload {
  branch_id: number
  customer_id?: number | null
  price_list_id?: number | null
  order_type?: SalesOrderType
  order_discount_id?: number | null
  voucher_code?: string | null
  discount_type?: SalesDiscountType
  discount_value?: number
  discount_reason_code_id?: number | null
  discount_reason_note?: string | null
  items: Array<{
    product_variant_unit_id: number
    quantity: number
    sales_discount_id?: number | null
    discount_type?: SalesDiscountType
    discount_value?: number
    modifiers?: SalesTransactionItemModifierPayload[]
    bundle_selections?: SalesTransactionItemBundleSelectionPayload[]
  }>
}

export interface PricingEvaluateResponse {
  subtotal: number
  item_discount_amount: number
  order_discount_id: number | null
  order_discount_type: SalesDiscountType
  order_discount_value: number
  order_discount_amount: number
  promo_discount_amount?: number
  voucher_discount_amount?: number
  voucher_feedback?: VoucherFeedback | null
  total_discount_amount: number
  service_charge_rate: number
  service_charge_amount: number
  tax_amount: number
  grand_total: number
  requires_supervisor_pin: boolean
  requires_discount_reason: boolean
  policy_warnings: string[]
  promo_hints?: string[]
  lines: Array<{
    line_index: number
    product_variant_unit_id: number
    quantity: number
    unit_price: number
    modifiers_total: number
    sales_discount_id: number | null
    discount_type: SalesDiscountType
    discount_value: number
    promo_discount_amount?: number
    discount_amount: number
    order_discount_allocated: number
    tax_rate: number
    tax_amount: number
    subtotal: number
    total: number
    bundle_id?: number | null
    bundle_components?: SalesTransactionItemComponent[]
  }>
  applied_discounts: SalesTransactionAppliedDiscount[]
}

export interface PosCapabilities {
  barcode_fast_scan: boolean
  multi_unit: boolean
  decimal_qty: boolean
  item_notes: boolean
  order_type: boolean
  modifiers: boolean
  service_charge: boolean
  table_management: boolean
  kitchen_display: boolean
  material_calculator: boolean
  delivery_order: boolean
  salesman: boolean
  credit_sale: boolean
  require_customer: boolean
}

export interface PosCustomerDisplayConfig {
  welcome_message?: string | null
  thank_you_message?: string | null
  completed_display_seconds?: number
  qris_payload?: string | null
  qris_image_url?: string | null
  idle_banners?: string[]
  banner_interval_seconds?: number
}

export interface PosConfig {
  branch_id: number | null
  industry_preset: string
  default_ui_mode: PosUiMode
  print_template: PosPrintTemplate
  service_charge_rate: number
  enabled_order_types?: SalesOrderType[]
  payment_flow?: PosPaymentFlow
  auto_cleaning_after_payment?: boolean
  enable_kitchen_display?: boolean
  kitchen_display_entitled?: boolean
  channel_price_lists?: PosChannelPriceLists
  delivery_channels?: PosDeliveryChannel[]
  discount_policy?: PosDiscountPolicy
  customer_display?: PosCustomerDisplayConfig
  has_branch_override: boolean
  capabilities: PosCapabilities
}

export interface UpdateBranchPosSettingPayload {
  default_ui_mode?: PosUiMode | null
  print_template?: PosPrintTemplate | null
  service_charge_rate?: number | null
  allow_decimal_qty?: boolean | null
  enable_item_notes?: boolean | null
  barcode_fast_scan?: boolean | null
  require_customer?: boolean | null
  enabled_order_types?: SalesOrderType[] | null
  payment_flow?: PosPaymentFlow | null
  auto_cleaning_after_payment?: boolean | null
  enable_kitchen_display?: boolean | null
  channel_price_lists?: PosChannelPriceLists | null
  delivery_channels?: PosDeliveryChannel[] | null
  discount_policy?: PosDiscountPolicy | null
  customer_display?: PosCustomerDisplayConfig | null
  extra_config?: Record<string, unknown> | null
}

export interface PosOrderTypeOption {
  value: SalesOrderType
  label: string
  applies_service_charge: boolean
}

export interface PosModifierOption {
  id: number
  name: string
  price_adjustment: number
  is_default: boolean
}

export interface PosModifierGroup {
  id: number
  name: string
  selection_type: 'single' | 'multiple'
  is_required: boolean
  min_select: number
  max_select: number | null
  options: PosModifierOption[]
}

export interface PosOptions {
  branches: PosBranchOption[]
  categories: PosCategoryOption[]
  customers: PosCustomerOption[]
  payment_methods: PosPaymentMethodOption[]
  order_types?: PosOrderTypeOption[]
  price_lists?: PosPriceListOption[]
  pos_config?: PosConfig
  branch_pos_configs?: Record<number, PosConfig>
  current_device?: AuthPosDevice
}

export interface PosCatalogUnit {
  product_variant_unit_id: number
  unit_id: number
  unit_name: string
  unit_code: string | null
  conversion_value: number
  is_base: boolean
  barcode: string | null
  default_price: number
  resolved_price: number
  pricing_source: string
}

export interface PosBundleComponentItem {
  id: number
  product_bundle_group_id: number | null
  product_id: number
  product_variant_id: number
  product_variant_unit_id: number
  product_name: string
  variant_name: string | null
  sku: string | null
  unit_name: string
  unit_code: string | null
  conversion_value: number
  quantity: number
  upcharge_amount: number
  is_default: boolean
  track_stock: boolean
  on_hand_stock: number
  is_sold_out: boolean
  resolved_price: number
}

export interface PosBundleGroup {
  id: number
  name: string
  min_select: number
  max_select: number
  sort_order: number
  options: PosBundleComponentItem[]
}

export interface PosCatalogBundle {
  id: number
  bundle_type: 'fixed' | 'configurable'
  pricing_mode: 'fixed_price' | 'sum_minus_discount'
  discount_type: 'percentage' | 'fixed' | null
  discount_value: number
  available_stock: number | null
  estimated_price: number | null
  fixed_items: PosBundleComponentItem[]
  groups: PosBundleGroup[]
}

export interface PosCatalogItem {
  product_id: number
  product_variant_id: number
  product_name: string
  variant_name: string | null
  sku: string | null
  track_stock: boolean
  send_to_kitchen?: boolean
  has_recipe?: boolean
  is_sold_out?: boolean
  is_taxable: boolean
  tax_id?: number | null
  tax_name?: string | null
  tax_type?: 'exclusive' | 'inclusive'
  tax_rate: number
  on_hand_stock: number
  available_stock?: number | null
  image_url: string | null
  categories: PosCategoryOption[]
  units: PosCatalogUnit[]
  modifier_groups?: PosModifierGroup[]
  bundle?: PosCatalogBundle | null
}

export interface PosSoldOutMenuItem {
  product_variant_id: number
  product_id: number
  product_name: string
  variant_name: string | null
  sku: string | null
  track_stock: boolean
  is_sold_out: boolean
  sold_out_date: string | null
  reason: string | null
}

export interface PosCatalogResponse {
  branch: {
    branch_id: number
    branch_name: string
    warehouse_id: number
    warehouse_name: string
  }
  data: PosCatalogItem[]
  meta: {
    current_page: number
    per_page: number
    total: number
    last_page: number
  }
}

export interface CashierShiftMovement {
  id: number
  cashier_shift_id: number
  type: CashMovementType
  type_label: string
  amount: number
  reason: string
  creator?: { id: number; name: string } | null
  created_at: string | null
}

export interface CashierShift {
  id: number
  shift_number: string
  status: CashierShiftStatus
  status_label: string
  branch_id: number
  branch?: { id: number; name: string; address?: string | null; phone?: string | null } | null
  user_id: number
  user?: { id: number; name: string } | null
  closed_by_user?: { id: number; name: string } | null
  opening_cash: number
  expected_cash: number | null
  actual_cash: number | null
  variance: number | null
  opened_at: string | null
  closed_at: string | null
  notes: string | null
  movements?: CashierShiftMovement[]
  created_at: string | null
}

export interface CashierShiftPaymentBreakdown {
  payment_method: SalesPaymentMethod
  label: string
  count: number
  gross_amount: number
  net_amount: number
}

export interface SalesChannelSummaryItem {
  order_type: SalesOrderType
  sales_channel: string | null
  label: string
  count: number
  total: number
}

export interface SalesTransactionSummary {
  total_transactions: number
  completed_count: number
  voided_count: number
  total_sales: number
  average_transaction: number
  total_discount: number
  voided_amount: number
}

export interface CashierShiftSummary {
  completed_transactions: number
  voided_transactions: number
  gross_sales: number
  total_discount: number
  total_service_charge?: number
  total_tax: number
  net_sales: number
  total_cogs: number
  gross_profit: number
  opening_cash: number
  cash_sales_net: number
  non_cash_sales: number
  total_cash_in: number
  total_cash_out: number
  cash_refunds?: number
  cash_exchange_in?: number
  expected_cash: number
  payment_breakdown: CashierShiftPaymentBreakdown[]
  channel_breakdown?: SalesChannelSummaryItem[]
}

export interface LastClosedShiftReference {
  id: number
  shift_number: string
  branch_id: number
  actual_cash: number | null
  expected_cash: number | null
  closed_at: string | null
  cashier_name: string | null
}

export interface SalesTransactionItemModifier {
  id: number
  modifier_group_id: number | null
  modifier_option_id: number | null
  modifier_group_name: string
  modifier_option_name: string
  price_adjustment: number
  quantity: number
  subtotal: number
}

export interface SalesTransactionItemComponent {
  id?: number
  product_bundle_group_id: number | null
  product_bundle_item_id: number | null
  group_name: string | null
  product_id: number
  product_variant_id: number
  product_variant_unit_id: number
  product_name: string
  variant_name: string | null
  unit_name: string
  conversion_value: number
  quantity: number
  base_quantity: number
  upcharge_amount: number
  unit_cost?: number
  total_cogs?: number
}

export interface SalesTransactionItem {
  id: number
  product_id: number
  product_variant_id: number
  product_variant_unit_id: number
  product_name: string
  variant_name: string | null
  sku: string | null
  unit_name: string
  unit_code: string | null
  conversion_value: number
  quantity: number
  base_quantity: number
  unit_price: number
  modifiers_total?: number
  unit_cost: number
  total_cogs: number
  discount_type: SalesDiscountType
  discount_value: number
  discount_amount: number
  order_discount_allocated?: number
  tax_rate: number
  tax_amount: number
  subtotal: number
  total: number
  notes: string | null
  course_number?: number
  is_held_for_kitchen?: boolean
  send_to_kitchen?: boolean
  sent_to_kitchen_qty?: number
  modifiers?: SalesTransactionItemModifier[]
  components?: SalesTransactionItemComponent[]
}

export interface SalesPayment {
  id: number
  payment_method: SalesPaymentMethod
  payment_method_label: string
  amount: number
  reference_number: string | null
  paid_at: string | null
}

export interface SalesTransaction {
  id: number
  transaction_number: string
  status: SalesTransactionStatus
  status_label: string
  order_type?: SalesOrderType
  order_type_label?: string
  price_list_id?: number | null
  sales_channel?: string | null
  channel_order_ref?: string | null
  price_list?: { id: number; code: string | null; name: string } | null
  queue_number?: string | null
  dining_table_id?: number | null
  guest_count?: number | null
  dining_table?: { id: number; code: string; name: string } | null
  branch_id: number
  branch?: { id: number; name: string; address?: string | null; phone?: string | null } | null
  warehouse_id: number
  warehouse?: { id: number; name: string } | null
  cashier_shift_id: number | null
  cashier_shift?: { id: number; shift_number: string } | null
  customer_id: number | null
  customer?: PosCustomerOption | null
  subtotal: number
  discount_type: SalesDiscountType
  discount_value: number
  discount_amount: number
  service_charge_rate?: number
  service_charge_amount?: number
  tax_amount: number
  grand_total: number
  paid_amount: number
  change_amount: number
  total_cogs: number
  gross_profit: number
  hold_label: string | null
  notes: string | null
  sold_at: string | null
  voided_at: string | null
  void_reason: string | null
  creator?: { id: number; name: string } | null
  voider?: { id: number; name: string } | null
  items_count?: number
  items?: SalesTransactionItem[]
  payments?: SalesPayment[]
  applied_discounts?: SalesTransactionAppliedDiscount[]
  created_at: string | null
}

export interface SalesTransactionItemModifierPayload {
  modifier_option_id: number
  quantity?: number
}

export interface SalesTransactionItemBundleSelectionPayload {
  product_bundle_group_id: number
  product_bundle_item_id: number
}

export interface SalesTransactionItemPayload {
  product_variant_unit_id: number
  quantity: number
  unit_price?: number
  sales_discount_id?: number | null
  discount_type?: SalesDiscountType
  discount_value?: number
  notes?: string | null
  course_number?: number
  is_held_for_kitchen?: boolean
  send_to_kitchen?: boolean
  modifiers?: SalesTransactionItemModifierPayload[]
  bundle_selections?: SalesTransactionItemBundleSelectionPayload[]
}

export interface SalesPaymentPayload {
  payment_method_id?: number | null
  payment_method: SalesPaymentMethod
  amount: number
  reference_number?: string | null
}

export interface StoreSalesTransactionPayload {
  branch_id: number
  cashier_shift_id?: number | null
  customer_id?: number | null
  status?: 'completed' | 'held'
  order_type?: SalesOrderType
  price_list_id?: number | null
  sales_channel?: string | null
  channel_order_ref?: string | null
  dining_table_id?: number | null
  guest_count?: number | null
  order_discount_id?: number | null
  voucher_code?: string | null
  discount_type?: SalesDiscountType
  discount_value?: number
  discount_reason_code_id?: number | null
  discount_reason_note?: string | null
  supervisor_pin?: string | null
  hold_label?: string | null
  notes?: string | null
  items: SalesTransactionItemPayload[]
  payments?: SalesPaymentPayload[]
}

export interface CompleteHeldTransactionPayload {
  cashier_shift_id?: number | null
  customer_id?: number | null
  order_type?: SalesOrderType
  price_list_id?: number | null
  sales_channel?: string | null
  channel_order_ref?: string | null
  dining_table_id?: number | null
  guest_count?: number | null
  order_discount_id?: number | null
  voucher_code?: string | null
  discount_type?: SalesDiscountType
  discount_value?: number
  discount_reason_code_id?: number | null
  discount_reason_note?: string | null
  supervisor_pin?: string | null
  notes?: string | null
  items?: SalesTransactionItemPayload[]
  payments: SalesPaymentPayload[]
}

export interface PaginatedMeta {
  current_page: number
  per_page: number
  total: number
  last_page: number
}

export type SalesReturnStatus = 'completed' | 'voided'
export type SalesReturnType = 'refund' | 'exchange'
export type ReturnFeeBearer = 'customer' | 'merchant'

export interface SalesReturnSummary {
  total_returns: number
  completed_count: number
  voided_count: number
  refund_count: number
  exchange_count: number
  total_refund: number
  total_exchange: number
  voided_amount: number
}

export interface SalesReturnExchangeItem {
  id: number
  product_id: number
  product_variant_id: number
  product_variant_unit_id: number
  product_name: string
  variant_name: string | null
  sku: string | null
  unit_name: string
  unit_code: string | null
  conversion_value: number
  quantity: number
  base_quantity: number
  unit_price: number
  unit_cost: number
  total_cogs: number
  subtotal: number
  total: number
  notes: string | null
}

export interface SalesReturnItem {
  id: number
  sales_transaction_item_id: number
  product_id: number
  product_variant_id: number
  product_variant_unit_id: number
  product_name: string
  variant_name: string | null
  sku: string | null
  unit_name: string
  unit_code: string | null
  conversion_value: number
  quantity: number
  base_quantity: number
  unit_price: number
  unit_cost: number
  total_cogs: number
  discount_amount: number
  service_charge_rate?: number
  service_charge_amount?: number
  tax_amount: number
  subtotal: number
  total_refund: number
  restock: boolean
  notes: string | null
}

export interface SalesReturn {
  id: number
  return_number: string
  status: SalesReturnStatus
  status_label: string
  return_type: SalesReturnType
  return_type_label: string
  refund_method: SalesPaymentMethod
  refund_method_label: string
  reason: string
  branch_id: number
  branch?: { id: number; name: string; address?: string | null; phone?: string | null } | null
  warehouse_id: number
  warehouse?: { id: number; name: string } | null
  sales_transaction_id: number
  transaction?: {
    id: number
    transaction_number: string
    grand_total: number
    sold_at: string | null
  } | null
  cashier_shift_id: number | null
  cashier_shift?: { id: number; shift_number: string } | null
  customer_id: number | null
  customer?: PosCustomerOption | null
  subtotal: number
  discount_amount: number
  service_charge_rate?: number
  service_charge_amount?: number
  tax_amount: number
  total_refund: number
  exchange_total: number
  return_fee: number
  return_fee_bearer: ReturnFeeBearer
  return_fee_bearer_label: string
  settlement_amount: number
  total_cogs_reversed: number
  total_cogs_exchange: number
  items_count?: number
  exchange_items_count?: number
  returned_at: string | null
  voided_at: string | null
  void_reason: string | null
  creator?: { id: number; name: string } | null
  voider?: { id: number; name: string } | null
  items?: SalesReturnItem[]
  exchange_items?: SalesReturnExchangeItem[]
  created_at: string | null
}

export interface ReturnableTransactionItem {
  sales_transaction_item_id: number
  product_id: number
  product_variant_id: number
  product_variant_unit_id: number
  product_name: string
  variant_name: string | null
  sku: string | null
  unit_name: string
  unit_code: string | null
  original_quantity: number
  returned_quantity: number
  remaining_quantity: number
  unit_price: number
  refundable_unit_amount: number
  track_stock: boolean
}

export interface ReturnableTransaction {
  id: number
  transaction_number: string
  branch_id: number
  branch_name: string | null
  warehouse_id: number
  warehouse_name: string | null
  customer_id: number | null
  customer_name: string
  grand_total: number
  sold_at: string | null
  items: ReturnableTransactionItem[]
}

export interface DiningArea {
  id: number
  branch_id: number
  name: string
  sort_order: number
  is_active: boolean
}

export interface DiningTableActiveTx {
  id: number
  transaction_number: string
  queue_number: string | null
  grand_total: number
  items_count: number | null
  customer_name: string | null
  created_at: string | null
}

export interface DiningTableKdsSummary {
  pending: number
  preparing: number
  ready: number
  total_active: number
}

export interface DiningTableUpcomingReservation {
  id: number
  reservation_code: string
  guest_name: string
  guest_count: number
  reserved_at: string
  status: string
}

export interface DiningTable {
  id: number
  branch_id: number
  dining_area_id: number | null
  area_name: string | null
  code: string
  name: string
  capacity: number
  shape: DiningTableShape
  status: DiningTableStatus
  active_transaction_id: number | null
  guest_count: number | null
  sort_order: number
  is_active: boolean
  active_transaction: DiningTableActiveTx | null
  kds_summary?: DiningTableKdsSummary | null
  upcoming_reservation?: DiningTableUpcomingReservation | null
}

export interface TableMapResponse {
  areas: DiningArea[]
  tables: DiningTable[]
}

export interface KitchenStation {
  id: number
  branch_id: number
  code: string
  name: string
  sort_order: number
  is_default: boolean
  is_active: boolean
  category_ids: number[]
}

export interface KitchenTicketItem {
  id: number
  product_id: number
  item_name: string
  variant_name: string | null
  unit_name: string | null
  quantity: number
  modifiers: Array<{ name: string; quantity: number }>
  notes: string | null
  status: KitchenTicketStatus
}

export interface KitchenTicket {
  id: number
  branch_id: number
  sales_transaction_id: number
  kitchen_station_id: number | null
  station: { id: number; code: string; name: string } | null
  ticket_number: string
  order_type: SalesOrderType
  course_number?: number
  batch_number?: number
  sales_channel?: string | null
  channel_order_ref?: string | null
  queue_number: string | null
  table_code: string | null
  table_name: string | null
  customer_name: string | null
  status: KitchenTicketStatus
  notes: string | null
  sent_at: string | null
  started_at: string | null
  ready_at: string | null
  served_at: string | null
  items: KitchenTicketItem[]
}

export interface KdsHistoryMetrics {
  served_today_count: number
  avg_prep_minutes: number | null
  on_time_rate: number | null
}

export interface KdsHistoryResponse {
  tickets: KitchenTicket[]
  metrics: KdsHistoryMetrics
}

export interface QueueBoardEntry {
  display_number: string
  queue_number: string | null
  ticket_number: string
  order_type: SalesOrderType
  table_code: string | null
  sales_channel: string | null
  channel_order_ref: string | null
  sent_at: string | null
  ready_at: string | null
  updated_at: string | null
}

export interface QueueBoardResponse {
  branch_id: number
  branch_name: string | null
  preparing: QueueBoardEntry[]
  ready: QueueBoardEntry[]
  server_time: string
}

export interface StoreSalesReturnPayload {
  sales_transaction_id: number
  cashier_shift_id?: number | null
  return_type: SalesReturnType
  refund_method: SalesPaymentMethod
  return_fee?: number
  return_fee_bearer?: ReturnFeeBearer
  reason: string
  items: Array<{
    sales_transaction_item_id: number
    quantity: number
    restock: boolean
    notes?: string | null
  }>
  exchange_items?: Array<{
    product_variant_unit_id: number
    quantity: number
    unit_price?: number
    notes?: string | null
  }>
}
