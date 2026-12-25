export interface PermissionItem {
  id: number
  name: string
  display_name: string
  description?: string | null
  group: string
  is_custom: boolean
}

export interface PermissionGroup {
  group: string
  label: string
  permissions: PermissionItem[]
}

export interface RoleItem {
  id: number
  name: string
  display_name: string
  description?: string | null
  is_default: boolean
  is_owner: boolean
  can_use_pos: boolean
  users_count: number | null
  permissions_count: number | null
  permissions?: PermissionItem[]
  created_at?: string | null
  updated_at?: string | null
}

export interface CreateRolePayload {
  name: string
  display_name: string
  description?: string | null
  permissions: string[]
}

export interface UpdateRolePayload {
  name?: string
  display_name: string
  description?: string | null
  permissions: string[]
}
