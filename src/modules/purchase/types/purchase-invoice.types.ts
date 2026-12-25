export type PurchaseInvoiceStatus = 'draft' | 'posted' | 'voided'
export type PurchaseInvoicePaymentStatus = 'unpaid' | 'partial' | 'paid'

export interface PurchaseInvoiceListItem {
  id: number
  document_number: string
  invoice_type?: 'goods' | 'expense'
  supplier_invoice_number: string
  supplier_id: number
  supplier_name: string
  invoice_date: string
  due_date: string | null
  status: PurchaseInvoiceStatus
  payment_status: PurchaseInvoicePaymentStatus
  matching_status?: 'matched' | 'variance_within_tolerance' | 'variance_exceeded'
  price_variance_total?: number | string
  grand_total: number | string
  paid_amount: number | string
  balance_amount: number | string
  is_overdue: boolean
  created_at: string
}

export interface PurchaseInvoiceReceiptItemOption {
  id: number
  product_name: string | null
  variant_name: string | null
  unit_name: string | null
  unit_quantity: number | string
  unit_price: number | string
  tax_rate: number | string
  tax_amount: number | string
  discount_amount: number | string
  allocated_discount_amount: number | string
  subtotal: number | string
  line_total: number | string
}

export interface PurchaseInvoiceReceiptOption {
  id: number
  document_number: string
  receipt_date: string
  delivery_note_number: string | null
  warehouse_name: string | null
  is_tax_inclusive?: boolean
  items_subtotal: number | string
  discount_amount: number | string
  tax_amount: number | string
  grand_total: number | string
  items?: PurchaseInvoiceReceiptItemOption[]
}

export interface PurchaseInvoiceReceipt {
  id: number
  document_number: string
  receipt_date: string
}

export interface PurchaseInvoiceItem {
  id: number
  goods_receipt_id: number | null
  goods_receipt_number: string | null
  receipt_date: string | null
  product_name: string | null
  variant_name: string | null
  sku: string | null
  unit_name: string | null
  description?: string | null
  expense_category?: string | null
  unit_quantity: number | string
  unit_price: number | string
  receipt_unit_price?: number | string | null
  price_variance_amount?: number | string
  discount_amount: number | string
  allocated_discount_amount: number | string
  tax_rate: number | string
  tax_amount: number | string
  subtotal: number | string
  line_total: number | string
}

export interface PurchaseInvoicePayment {
  id: number
  document_number: string
  payment_date: string
  payment_method: string
  reference_number: string | null
  status: string
  amount: number | string
}

export interface PurchaseInvoiceReturnItem {
  id: number
  purchase_return_id: number
  goods_receipt_item_id: number
  product_variant_id: number
  product_name: string
  variant_name: string | null
  sku: string
  unit_name: string
  unit_quantity: number | string
  unit_price: number | string
  subtotal: number | string
  tax_amount: number | string
  line_total: number | string
  reason?: string | null
}

export interface PurchaseInvoiceReturn {
  id: number
  document_number: string
  return_date: string
  status: 'draft' | 'posted' | 'voided'
  settlement_method: 'invoice_deduction' | 'cash_refund' | 'credit_balance'
  reason_code: string
  grand_total: number | string
  goods_receipt_id: number
  goods_receipt_number?: string | null
  purchase_payment_id?: number | null
  payment_document_number?: string | null
  deducted_amount?: number | string | null
  items?: PurchaseInvoiceReturnItem[]
}

export interface PurchaseInvoice extends PurchaseInvoiceListItem {
  branch_id: number | null
  tax_invoice_number?: string | null
  tax_invoice_date?: string | null
  withholding_tax_type?: 'pph_23' | 'pph_21' | 'pph_4_2' | 'other' | null
  withholding_tax_rate?: number | string
  withholding_tax_amount?: number | string
  is_overdue: boolean
  items_subtotal: number | string
  discount_amount: number | string
  tax_amount: number | string
  rounding_amount: number | string
  price_variance_total?: number | string
  matching_status?: 'matched' | 'variance_within_tolerance' | 'variance_exceeded'
  notes: string | null
  posted_at: string | null
  posted_by_name?: string | null
  voided_at: string | null
  voided_by_name?: string | null
  void_reason: string | null
  created_by_name?: string | null
  updated_by_name?: string | null
  updated_at: string
  receipts: PurchaseInvoiceReceipt[]
  items: PurchaseInvoiceItem[]
  payments: PurchaseInvoicePayment[]
  returns: PurchaseInvoiceReturn[]
}

export interface PurchaseInvoiceExpenseItemPayload {
  description: string
  expense_category?: string | null
  unit_quantity: number
  unit_price: number
  tax_rate?: number | null
}

export interface PurchaseInvoicePayload {
  invoice_type?: 'goods' | 'expense'
  supplier_id?: number
  supplier_invoice_number: string
  tax_invoice_number?: string | null
  tax_invoice_date?: string | null
  withholding_tax_type?: 'pph_23' | 'pph_21' | 'pph_4_2' | 'other' | null
  withholding_tax_rate?: number | string | null
  withholding_tax_amount?: number | string | null
  invoice_date: string
  due_date: string | null
  rounding_amount: number
  notes: string | null
  goods_receipt_ids?: number[]
  expense_items?: PurchaseInvoiceExpenseItemPayload[]
  item_price_overrides?: Array<{
    goods_receipt_item_id: number
    unit_price: number | string
  }>
}

export interface PurchaseInvoiceSupplier {
  id: number
  name: string
  code: string | null
}
