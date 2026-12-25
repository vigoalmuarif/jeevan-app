import type { WarehouseRole } from './warehouse-stock.types'

export interface StockMutationBranchInfo {
  id: number
  name: string
  code: string
  is_primary: boolean
}

export interface StockMutationBatchInfo {
  stock_batch_id: number
  batch_number: string
  expiry_date: string | null
  quantity: number
}

export interface StockMutationListItem {
  id: number
  product_id: number
  product_name: string
  product_type: 'product' | 'raw_material' | 'semi_finished' | string
  is_product_deleted: boolean
  product_variant_id: number
  variant_name: string | null
  sku: string
  branch_id: number | null
  branch_name: string | null
  branches: StockMutationBranchInfo[]
  warehouse_id: number
  warehouse_name: string
  warehouse_code: string | null
  warehouse_type: string
  warehouse_role: WarehouseRole
  is_warehouse_deleted: boolean
  mutation_type: string
  mutation_type_label: string
  direction: 'in' | 'out'
  quantity: number
  quantity_before: number
  quantity_after: number
  base_unit_name: string
  base_unit_code: string
  can_view_cost: boolean
  unit_cost: number | null
  total_cost: number | null
  avg_cost_after: number | null
  reference_type: string | null
  reference_id: number | null
  reference_number: string | null
  notes: string | null
  actor_name: string | null
  batches: StockMutationBatchInfo[]
  mutated_at: string
}

export interface StockMutationTypeOption {
  value: string
  label: string
  group: string
}

export interface StockMutationFilterOptions {
  branches: Array<{ id: number; name: string; code: string }>
  warehouses: Array<{
    id: number
    name: string
    code: string
    type?: string
    warehouse_role?: WarehouseRole
    branch_id: number | null
    branch_ids?: number[]
    primary_branch_ids?: number[]
  }>
  mutation_types: StockMutationTypeOption[]
  can_view_cost: boolean
  merchant_timezone: string
}

export interface StockMutationSummary {
  total_mutations: number
  in_count: number
  out_count: number
  total_in_qty: number
  total_out_qty: number
  net_qty: number
  can_view_cost: boolean
  total_in_value: number | null
  total_out_value: number | null
  net_value: number | null
}

export interface StockMutationVariantOption {
  product_variant_id: number
  product_id: number
  product_name: string
  product_type: string
  variant_name: string | null
  sku: string
  base_unit_name: string
  base_unit_code: string
  current_quantity: number | null
}

export interface StockCardRow {
  id: number
  mutated_at: string
  mutation_type: string
  mutation_type_label: string
  direction: 'in' | 'out'
  in_qty: number
  out_qty: number
  quantity: number
  quantity_before: number
  quantity_after: number
  can_view_cost: boolean
  unit_cost: number | null
  total_cost: number | null
  avg_cost_after: number | null
  balance_value: number | null
  reference_type: string | null
  reference_id: number | null
  reference_number: string | null
  notes: string | null
  actor_name: string | null
  batches: StockMutationBatchInfo[]
}

export interface StockCardResponse {
  warehouse: {
    id: number
    name: string
    code: string | null
    type: string
    warehouse_role: WarehouseRole
    branches: StockMutationBranchInfo[]
    is_deleted: boolean
  }
  product: {
    product_id: number
    product_variant_id: number
    product_name: string
    product_type: string
    variant_name: string | null
    sku: string
    base_unit_name: string
    base_unit_code: string
    is_deleted: boolean
  }
  period: {
    date_from: string | null
    date_to: string | null
    timezone: string
  }
  can_view_cost: boolean
  opening: {
    quantity: number
    avg_cost: number | null
    value: number | null
  }
  summary: {
    total_mutations: number
    in_count: number
    out_count: number
    total_in_qty: number
    total_out_qty: number
    net_qty: number
    total_in_value: number | null
    total_out_value: number | null
    net_value: number | null
  }
  closing: {
    quantity: number
    avg_cost: number | null
    value: number | null
  }
  integrity: {
    has_drift: boolean
    ledger_latest_qty: number
    current_stock_qty: number
    drift_qty: number
  }
  items: StockCardRow[]
  meta: {
    current_page: number
    per_page: number
    total: number
    last_page: number
  }
}
