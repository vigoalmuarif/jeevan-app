export interface AuthUser {
  id: number
  name: string
  username: string
  email: string
  phone: string | null
  avatar: string
  pos_pin_enabled?: boolean
  has_pos_pin?: boolean
}

export interface AuthMerchant {
  id: number
  industry_package_code: string
  name: string
  logo: string
  timezone?: string
  currency?: string
  locale?: 'id' | 'en' | string
  date_format?: 'd M Y' | 'd/m/Y' | 'Y-m-d' | 'm/d/Y' | string
  fiscal_year_start_month?: number
  currency_decimal_places?: 0 | 2
  rounding_mode?: 'nearest' | 'up' | 'down'
}

export interface AuthBranch {
  id: number
  code: string
  name: string
}

// AuthSubscription alias
export type AuthSubscription = AuthSubrcription

export interface AuthSubrcription {
  name: string | null
  plan_code?: string | null
  status: string | null
  access_mode?: 'full' | 'grace_period' | 'read_only'
  is_trial?: boolean
  is_in_grace_period?: boolean
  is_read_only?: boolean
  days_remaining?: number | null
  current_period_start: string | null
  current_period_end: string | null
  grace_period_ends_at?: string | null
}

export interface AuthPosDevice {
  is_registered: boolean
  status: string
  error_code: string | null
  message: string | null
  enforcement_enabled: boolean
  id: number | null
  code: string | null
  name: string | null
  branch_id: number | null
  branch_name: string | null
}

export interface SessionCheckResponse {
  authenticated: boolean
  user_id: number
  pos_device: AuthPosDevice
}

export interface SessionResponse {
  needs_setup_wizard: boolean
  user: AuthUser
  merchant: AuthMerchant
  active_branch: AuthBranch
  industry_name: string
  is_all_branches: boolean
  subscription: AuthSubrcription
  roles: string[]
  permissions: string[]
  modules: string[]
  pos_device?: AuthPosDevice
}

export interface LoginPayload {
  username: string // email atau username
  password: string
}

export interface RegisterPayload {
  name: string
  phone: string
  email: string
  username: string
  password: string
  password_confirmation: string
}

export interface IndustryPackage {
  code: string
  name: string
}

export interface ApiValidationError {
  message: string
  errors: Record<string, string[]>
}