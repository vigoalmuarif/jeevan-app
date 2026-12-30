export interface StaffRoleInfo {
  id: number
  name: string
  display_name: string
  description?: string | null
  is_default: boolean
}

export interface StaffRoleOption {
  id: number
  name: string
  display_name: string
  description?: string | null
  is_default: boolean
  can_use_pos: boolean
}

export interface StaffBranchRef {
  id: number
  name: string
  code?: string | null
}

export interface StaffWarehouseRef {
  id: number
  name: string
  code?: string | null
  type?: string
  is_system_outlet?: boolean
}

export interface StaffItem {
  id: number
  name: string
  username: string
  email: string
  phone?: string | null
  avatar?: string | null
  is_active: boolean
  is_all_branches: boolean
  pos_pin_enabled: boolean
  has_pos_pin: boolean
  can_use_pos: boolean
  pos_pin_updated_at?: string | null
  role: StaffRoleInfo | null
  branches: StaffBranchRef[]
  warehouses: StaffWarehouseRef[]
  has_active_session?: boolean
  active_session_started_at?: string | null
  active_session_ip?: string | null
  last_login_at?: string | null
  created_at?: string | null
  updated_at?: string | null
}

export interface StaffQuotaSummary {
  used: number
  limit: number
  remaining: number | null
  is_unlimited: boolean
}

export interface StaffListParams {
  search?: string
  role?: string
  is_active?: boolean | ''
  branch_id?: number | ''
  page?: number
  per_page?: number
}

export interface StaffListResponse {
  data: StaffItem[]
  meta: {
    current_page: number
    per_page: number
    total: number
    last_page: number
    quota: StaffQuotaSummary
  }
}

export interface CreateStaffPayload {
  name: string
  username: string
  email: string
  phone?: string | null
  password: string
  password_confirmation: string
  role: string
  is_active: boolean
  is_all_branches: boolean
  branch_ids?: number[]
  warehouse_ids?: number[]
}

export interface UpdateStaffPayload {
  name: string
  username?: string
  email?: string
  phone?: string | null
  role: string
  is_active: boolean
  is_all_branches: boolean
  branch_ids?: number[]
  warehouse_ids?: number[]
}

export interface ResetStaffPasswordPayload {
  password: string
  password_confirmation: string
}

export interface UpdateStaffPosPinPayload {
  enabled: boolean
  pin?: string | null
  clear_pin?: boolean
}
