export type GoodsReceiptStatus = 'draft' | 'posted' | 'voided'

export interface GoodsReceiptListItem {
  id: number
  document_number: string
  delivery_note_number?: string | null
  receipt_date: string
  purchase_order_id?: number | null
  purchase_order_number?: string | null
  purchase_invoice_id?: number | null
  purchase_invoice_number?: string | null
  is_invoiced?: boolean
  supplier_id: number
  supplier_name: string | null
  warehouse_id: number
  warehouse_name: string | null
  status: GoodsReceiptStatus
  items_count: number
  grand_total: number | string
  created_at: string
}

export interface GoodsReceiptItemBatch {
  id?: number
  batch_number: string
  expiry_date: string | null
  unit_quantity: number | string
  base_quantity?: number | string
  notes?: string | null
}

export interface GoodsReceiptItem {
  id?: number
  purchase_order_item_id?: number | null
  po_ordered_unit_quantity?: number | string | null
  po_received_unit_quantity?: number | string | null
  po_remaining_unit_quantity?: number | string | null
  po_unit_code?: string | null
  po_unit_price?: number | string | null
  product_variant_id: number
  product_name: string | null
  variant_name: string | null
  sku: string | null
  unit_id: number
  unit_name: string | null
  unit_code: string | null
  unit_quantity: number | string
  conversion_rate: number | string
  base_quantity: number | string
  returned_quantity?: number | string
  net_quantity?: number | string
  unit_price: number | string
  allocated_discount_amount?: number | string
  discount_type: 'percent' | 'amount' | null
  discount_value: number | string
  discount_amount: number | string
  tax_rate: number | string
  tax_amount: number | string
  line_total: number | string
  allocated_landed_cost?: number | string
  unit_cost: number | string
  notes: string | null
  track_expiry?: boolean
  available_units?: GoodsReceiptProductUnit[]
  batches?: GoodsReceiptItemBatch[]
}

export interface GoodsReceiptReturnItemSummary {
  id: number
  goods_receipt_item_id?: number
  product_name: string | null
  variant_name: string | null
  sku: string | null
  unit_name: string | null
  unit_code: string | null
  unit_quantity: number | string
  unit_price: number | string
  allocated_discount_amount?: number | string
  line_total: number | string
  reason?: string | null
}

export interface GoodsReceiptReturnSummary {
  id: number
  document_number: string
  return_date: string
  status: string
  settlement_method: string
  reason_code: string
  grand_total: number | string
  items?: GoodsReceiptReturnItemSummary[]
}

export interface GoodsReceipt extends GoodsReceiptListItem {
  purchase_order_id: number | null
  purchase_order: {
    id: number
    document_number: string
    order_date: string
  } | null
  branch_id?: number | null
  branch_name?: string | null
  delivery_note_number: string | null
  is_tax_inclusive: boolean
  tax_in_cost: boolean
  items_subtotal: number | string
  discount_type: 'percent' | 'amount' | null
  discount_value: number | string
  discount_amount: number | string
  tax_amount: number | string
  landed_cost_amount?: number | string
  landed_cost_allocation_method?: 'value' | 'quantity' | 'equal'
  landed_cost_notes?: string | null
  notes: string | null
  posted_at: string | null
  posted_by_name?: string | null
  voided_at: string | null
  voided_by_name?: string | null
  void_reason: string | null
  created_by_name?: string | null
  updated_by_name?: string | null
  updated_at: string
  has_returns?: boolean
  total_returned_quantity?: number | string
  remaining_returnable_quantity?: number | string
  returns?: GoodsReceiptReturnSummary[]
  items: GoodsReceiptItem[]
}

export interface GoodsReceiptProductUnit {
  unit_id: number
  unit_name: string
  unit_code: string
  conversion_rate: number | string
  is_base: boolean
  unit_cost: number | string
  suggested_unit_price?: number | string
  price_source?: 'contract' | 'last_purchase' | 'master_cost'
}

export interface SupplierCatalogInfo {
  supplier_sku: string | null
  contract_price: number | null
  last_purchase_price: number | null
  last_purchased_at: string | null
  min_order_qty: number | null
  lead_time_days: number | null
  is_preferred: boolean
}

export interface GoodsReceiptProductOption {
  [key: string]: unknown
  selection: string
  label: string
  product_id: number
  product_name: string
  product_variant_id: number
  variant_name: string | null
  sku: string
  supplier_catalog?: SupplierCatalogInfo | null
  units: GoodsReceiptProductUnit[]
  tax_rate: number | string | null
  track_expiry?: boolean
  catalog_supplier_ids?: number[]
}

export interface GoodsReceiptOptions {
  suppliers: Array<{ id: number; name: string; code: string | null }>
  suppliers_has_more?: boolean
  warehouses: Array<{
    id: number
    name: string
    code: string | null
    type?: string
    is_system_outlet?: boolean
    branch_id?: number | null
  }>
  has_physical_warehouses?: boolean
  has_receivable_orders?: boolean
  orders?: Array<{ id: number; document_number: string; supplier_id: number; warehouse_id: number; order_date: string }>
  settings?: {
    require_po?: boolean
    default_tax_rate?: string
    prices_include_tax?: boolean
    tax_in_cost?: boolean
  }
}

export interface GoodsReceiptItemBatchPayload {
  batch_number?: string | null
  expiry_date?: string | null
  unit_quantity: number
  notes?: string | null
}

export interface GoodsReceiptItemPayload {
  product_variant_id: number
  unit_id: number
  unit_quantity: number
  unit_price: number
  discount_type: 'percent' | 'amount' | null
  discount_value: number
  tax_rate: number | null
  notes: string | null
  purchase_order_item_id?: number | null
  batches?: GoodsReceiptItemBatchPayload[]
}

export interface GoodsReceiptPayload {
  purchase_order_id?: number | null
  supplier_id: number
  warehouse_id: number
  receipt_date: string
  branch_id?: number | null
  branch_name?: string | null
  delivery_note_number: string | null
  is_tax_inclusive: boolean
  discount_type: 'percent' | 'amount' | null
  discount_value: number
  landed_cost_amount?: number
  landed_cost_allocation_method?: 'value' | 'quantity' | 'equal'
  landed_cost_notes?: string | null
  notes: string | null
  items: GoodsReceiptItemPayload[]
}

export interface GoodsReceiptSummary {
  total_count: number
  draft_count: number
  posted_count: number
  voided_count: number
  unbilled_count: number
  invoiced_count: number
  posted_amount: string
  unbilled_amount: string
}

export interface GoodsReceiptListParams {
  search?: string
  status?: string
  invoiced?: string
  supplier_id?: string
  warehouse_id?: string
  branch_id?: string
  receipt_date_from?: string
  receipt_date_to?: string
}
