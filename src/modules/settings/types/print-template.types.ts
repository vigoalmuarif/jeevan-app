export type PrintDocumentType =
  | 'pos_receipt'
  | 'pos_prebill'
  | 'pos_kot'
  | 'pos_invoice'
  | 'sales_return'
  | 'shift_report'
  | 'purchase_request'
  | 'purchase_order'
  | 'goods_receipt'
  | 'purchase_invoice'
  | 'purchase_return'
  | 'purchase_payment'
  | 'stock_request'
  | 'stock_transfer'
  | 'stock_opname'
  | 'stock_card'
  | 'cash_voucher'
  | 'barcode_label'

export type PrintPaperSize =
  | '58mm'
  | '80mm'
  | 'a5_landscape'
  | 'a5_portrait'
  | 'a4_portrait'
  | 'a4_landscape'
  | 'label_33x15'
  | 'label_50x30'
  | 'label_a4_grid'

export type PrintLayoutVariant = 'classic' | 'modern' | 'compact'

export type PrintScopeType = 'branch' | 'warehouse'

export type PrintResolveSource =
  | 'warehouse_assignment'
  | 'branch_assignment'
  | 'merchant_default'
  | 'system_default'

export interface PrintBrandingConfig {
  show_logo: boolean
  logo_url: string | null
  header_lines: string[]
  footer_lines: string[]
  accent_color: string
}

export interface PrintDisplayConfig {
  show_branch_address: boolean
  show_branch_phone: boolean
  show_cashier: boolean
  show_customer: boolean
  show_sku: boolean
  show_price?: boolean
  show_barcode_number?: boolean
  show_discount_detail: boolean
  show_tax_breakdown: boolean
  show_notes: boolean
  show_qr: boolean
  show_watermark: boolean
}

export interface PrintBehaviorConfig {
  auto_print: boolean
  auto_print_kot: boolean
  copies: number
  show_reprint_label: boolean
  open_cash_drawer: boolean
  auto_cut: boolean
}

export type PrintSignatureSource =
  | 'manual'
  | 'document_creator'
  | 'document_approver'
  | 'location_pic'
  | 'blank'

export interface PrintSignatureSlot {
  label: string
  source?: PrintSignatureSource
  name: string | null
  title: string | null
  image_url: string | null
}

export type PrintSignatureInput = string | PrintSignatureSlot

export interface PrintTemplateConfig {
  branding: PrintBrandingConfig
  display: PrintDisplayConfig
  signatures: PrintSignatureInput[]
  behavior: PrintBehaviorConfig
}

export interface PrintTemplatePartialConfig {
  branding?: Partial<PrintBrandingConfig>
  display?: Partial<PrintDisplayConfig>
  signatures?: PrintSignatureInput[]
  behavior?: Partial<PrintBehaviorConfig>
}

export interface PrintTemplateItem {
  id: number
  document_type: PrintDocumentType
  document_type_label: string
  category: string
  name: string
  paper_size: PrintPaperSize
  paper_size_label: string
  layout_variant: PrintLayoutVariant
  layout_variant_label: string
  config: PrintTemplateConfig
  raw_config: PrintTemplatePartialConfig
  is_default: boolean
  is_active: boolean
  assignments_count: number
  created_at: string | null
  updated_at: string | null
}

export interface PrintTemplatePayload {
  document_type?: PrintDocumentType
  name: string
  paper_size: PrintPaperSize
  layout_variant?: PrintLayoutVariant
  config?: PrintTemplatePartialConfig
  is_default?: boolean
  is_active?: boolean
}

export interface PrintTemplateListParams {
  document_type?: PrintDocumentType | ''
  category?: string
  paper_size?: PrintPaperSize | ''
  is_active?: boolean | ''
  search?: string
  page?: number
  per_page?: number
}

export interface PrintTemplateListResponse {
  data: PrintTemplateItem[]
  meta: {
    current_page: number
    per_page: number
    total: number
    last_page: number
  }
}

export interface PrintTemplateAssignmentItem {
  id: number
  document_type: PrintDocumentType
  document_type_label: string
  scope_type: PrintScopeType
  scope_id: number
  scope_name: string | null
  scope_code: string | null
  print_template_id: number
  template_name: string | null
  paper_size: PrintPaperSize | null
  layout_variant: PrintLayoutVariant | null
  overrides: PrintTemplatePartialConfig
  updated_at: string | null
}

export interface PrintAssignmentLocationOption {
  id: number
  code: string | null
  name: string
  is_main?: boolean
  is_active?: boolean
}

export interface PrintAssignmentListResponse {
  items: PrintTemplateAssignmentItem[]
  branches: PrintAssignmentLocationOption[]
  warehouses: PrintAssignmentLocationOption[]
}

export interface UpsertPrintAssignmentPayload {
  document_type: PrintDocumentType
  scope_type: PrintScopeType
  scope_id: number
  print_template_id: number
  overrides?: PrintTemplatePartialConfig
}

export interface ResolvedPrintTemplate {
  document_type: PrintDocumentType
  document_type_label: string
  source: PrintResolveSource
  template_id: number | null
  template_name: string
  assignment_id: number | null
  scope_type: PrintScopeType | null
  scope_id: number | null
  paper_size: PrintPaperSize
  layout_variant: PrintLayoutVariant
  config: PrintTemplateConfig
}

export interface PrintCatalogDocumentType {
  value: PrintDocumentType
  label: string
  category: string
  default_scope_type: PrintScopeType
  default_paper_size: PrintPaperSize
  allowed_paper_sizes: PrintPaperSize[]
  default_config: PrintTemplateConfig
}

export interface PrintCatalogResponse {
  document_types: PrintCatalogDocumentType[]
  paper_sizes: Array<{ value: PrintPaperSize; label: string; is_thermal: boolean }>
  layout_variants: Array<{ value: PrintLayoutVariant; label: string }>
  scope_types: Array<{ value: PrintScopeType; label: string }>
}

export type LocalPrinterMode =
  | 'browser_iframe'
  | 'web_serial'
  | 'web_usb'
  | 'local_bridge'
  | 'manual_preview'

export interface LocalPrinterSettings {
  mode: LocalPrinterMode
  /** 'inherit' follows the resolved branch/merchant template paper_size */
  paper_override: 'inherit' | '80mm' | '58mm' | 'a5_landscape'
  /** 'inherit' follows the resolved branch/merchant template auto_print */
  auto_print_override: 'inherit' | 'always_on' | 'always_off'
  serial_baud_rate: number
  bridge_url: string
  bridge_receipt_printer: string
  bridge_kot_printer: string
  open_cash_drawer_local: boolean
}

export interface LocationDefaultSigner {
  name: string | null
  title: string | null
  image_url: string | null
}

export interface LocationSignerItem {
  scope_type: PrintScopeType
  scope_id: number
  code: string | null
  name: string
  is_main?: boolean
  is_active?: boolean
  default_signer: LocationDefaultSigner | null
}

export interface StaffSignerItem {
  id: number
  name: string
  email: string
  signature_title: string | null
  signature_url: string | null
}

export interface PrintSignersResponse {
  branches: LocationSignerItem[]
  warehouses: LocationSignerItem[]
  staff: StaffSignerItem[]
}
