export type ProductImportMode = 'create_only' | 'upsert_by_sku'

export type ProductImportStatus =
  | 'uploaded'
  | 'validating'
  | 'validated'
  | 'validation_failed'
  | 'queued'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'cancelled'

export interface ProductImportQuotaSummary {
  used: number
  effective_limit: number
  is_unlimited: boolean
  projected_used: number
}

export interface ProductImportOpeningStockDocument {
  id: number
  document_number: string
  warehouse_id: number
  warehouse_code: string | null
  warehouse_name: string
  status: 'draft' | 'posted' | string
  items_count: number
}

export interface ProductImportSummary {
  total_rows: number
  product_rows: number
  additional_unit_rows: number
  special_price_rows: number
  opening_stock_rows?: number
  new_products: number
  updated_products: number
  new_variants: number
  updated_variants: number
  additional_units: number
  special_prices: number
  opening_stock_items?: number
  opening_stock_warehouses?: number
  opening_stock_documents?: ProductImportOpeningStockDocument[]
  branches_targeted: number
  rebuilt_branches?: number
  auto_created_categories: number
  auto_created_brands: number
  errors_count: number
  quota?: ProductImportQuotaSummary
}

export interface ProductImportJob {
  id: number
  uuid: string
  mode: ProductImportMode
  mode_label: string
  status: ProductImportStatus
  status_label: string
  is_in_progress: boolean
  is_terminal: boolean
  can_execute: boolean
  can_cancel: boolean
  original_filename: string
  has_error_report: boolean
  options: {
    auto_create_categories: boolean
    auto_create_brands: boolean
    auto_post_opening_stock?: boolean
  }
  summary: ProductImportSummary | null
  total_rows: number
  processed_rows: number
  failed_rows_count: number
  progress_percentage: number
  failure_message: string | null
  uploaded_by: {
    id: number
    name: string
    email: string
  } | null
  validated_at: string | null
  started_at: string | null
  finished_at: string | null
  created_at: string | null
  updated_at: string | null
}

export interface ProductImportErrorItem {
  id: number
  sheet_name: string
  row_number: number
  column_name: string | null
  identifier: string | null
  message: string
}

export interface PaginatedImportMeta {
  current_page: number
  per_page: number
  total: number
  last_page: number
}

export interface ProductImportListResponse {
  items: ProductImportJob[]
  meta: PaginatedImportMeta
}

export interface ProductImportErrorListResponse {
  items: ProductImportErrorItem[]
  meta: PaginatedImportMeta
}

export interface UploadProductImportPayload {
  file: File
  mode: ProductImportMode
  auto_create_categories: boolean
  auto_create_brands: boolean
  auto_post_opening_stock: boolean
}
