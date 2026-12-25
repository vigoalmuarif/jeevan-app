import type { BranchInfo } from "./branch.types"
import type { MerchantInfo } from "./merchant.types"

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