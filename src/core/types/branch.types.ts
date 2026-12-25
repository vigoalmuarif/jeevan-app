import type { WarehouseInfo } from "./warehouse.types"
import type { Wilayah } from "./wilayah.types"

export interface BranchInfo {
  id: number
  merchant_id: number
  name: string
  slug: string
  code: string
  email?: string | null
  phone?: string | null
  logo?: string | null
  is_main: boolean
  is_active: boolean
  region_id?: number | null
  primary_warehouse_id?: number | null
  pos_stock_source?: 'outlet' | 'warehouse'
  region?: {
    id: number
    name: string
    code: string
    type: string
  } | null
  address?: {
    street?: string
    postal_code?: string
    village?: Wilayah
    district?: Wilayah
    regency?: Wilayah
    province?: Wilayah
  }
  warehouses_count?: number
  physical_warehouses_count?: number
  main_warehouse?: WarehouseInfo
  warehouses?: WarehouseInfo[]
  metadata?: unknown
  created_at?: string
  updated_at?: string
}

export interface BranchStorePayload {
  name: string
  code: string
  email?: string | null
  phone?: string | null
  address?: string | null
  village_code?: string | number | null
  district_code?: string | number | null
  regency_code?: string | number | null
  province_code?: string | number | null
  postal_code?: string | null
  receipt_header?: string | null
  receipt_footer?: string | null
  is_active: boolean
  is_main: boolean
  region_id: number | null
  warehouse_ids?: number[]
  primary_warehouse_id?: number | null
}

export interface BranchPayload {
  name: string
  code: string
  email?: string | null
  phone?: string | null
  address?: string | null
  village_code?: string | number | null
  district_code?: string | number | null
  regency_code?: string | number | null
  province_code?: string | number | null
  postal_code?: string | null
  receipt_header?: string | null
  receipt_footer?: string | null
  is_main: boolean
  is_active: boolean
  region_id: number | null
  warehouse_ids: number[]
  primary_warehouse_id?: number | null
}

export interface BranchEditResponse {
  id: number
  name: string
  code: string
  slug: string
  email?: string | null
  phone?: string | null
  postal_code?: string | null
  receipt_header?: string | null
  receipt_footer?: string | null
  is_main: boolean
  is_active: boolean
  region_id?: number | null
  primary_warehouse_id?: number | null
  address?: {
    street?: string
    postal_code?: string
    village?: Wilayah
    district?: Wilayah
    regency?: Wilayah
    province?: Wilayah
  }
  region?: {
    id: number
    name: string
    code: string
    type: string
  } | null
  warehouses?: WarehouseInfo[]
}

export interface BranchOperational {
  id: number
  name: string
  slug: string
  code: string
  is_main: boolean
  is_active: boolean
  email?: string | null
  phone?: string | null
  receipt_header?: string | null
  receipt_footer?: string | null
  address: {
    street?: string | null
    postal_code?: string | null
    village?: string | null
    district?: string | null
    regency?: string | null
    province?: string | null
  }
  region: {
    id: number
    name: string
    code: string
    type: string
  } | null
  main_warehouse: {
    id: number
    name: string
    code: string
    type?: string
    is_system_outlet?: boolean
  } | null
  pos_stock_source?: 'outlet' | 'warehouse'
  total_warehouses: number
  physical_warehouses_count?: number
  total_users: number
  created_at?: string
  updated_at?: string
}

export interface BranchUser {
  id: number
  name: string
  username: string
  email?: string | null
  phone?: string | null
  is_active: boolean
  roles: string[]
}

export interface BranchWarehouse {
  id: number
  code: string
  name: string
  type: string
  is_system_outlet?: boolean
  is_primary: boolean
  is_active: boolean
  regions?: { id: number; name: string; code: string }[]
}

export interface BranchResources {
  users: BranchUser[]
  warehouses: BranchWarehouse[]
}

export interface BranchSnapshot {
  today_transactions: number
  today_revenue: number
  month_transactions: number
  month_revenue: number
}

export interface BranchCombobox {
  id: number
  name: string
  code: string
  region_id?: number | null
}

export type BranchDetailTab = 'profile' | 'operational' | 'resources' | 'snapshot'
