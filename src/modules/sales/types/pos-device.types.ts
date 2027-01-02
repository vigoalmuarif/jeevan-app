import type { AuthPosDevice } from '@/core/types/auth.types'

export type PosDeviceStatus = 'pending' | 'active' | 'suspended' | 'revoked'

export interface PosDeviceFingerprintMeta {
  os_family?: string
  browser_family?: string
  device_type?: string
}

export interface PosDeviceEventItem {
  id: number
  event_type: string
  ip_address: string | null
  user_agent: string | null
  metadata: Record<string, unknown> | null
  user: { id: number; name: string } | null
  created_at: string | null
}

export interface PosDeviceItem {
  id: number
  code: string
  name: string
  status: PosDeviceStatus
  status_label: string
  branch_id: number
  branch: { id: number; name: string; code?: string | null } | null
  token_prefix: string | null
  is_bound: boolean
  has_active_pairing_code: boolean
  pairing_code_expires_at: string | null
  device_fingerprint_meta: PosDeviceFingerprintMeta | null
  last_user_agent: string | null
  last_ip_address: string | null
  last_seen_at: string | null
  active_user: { id: number; name: string; username?: string | null } | null
  activated_at: string | null
  activated_by_user: { id: number; name: string } | null
  revoked_at: string | null
  revoked_by_user: { id: number; name: string } | null
  revoke_reason: string | null
  notes: string | null
  customer_display?: {
    id: number
    name: string
    status: string
    paired_at: string | null
    last_seen_at: string | null
    device_meta: PosDeviceFingerprintMeta | null
  } | null
  events?: PosDeviceEventItem[]
  created_at: string | null
  updated_at: string | null
}

export interface PosDeviceQuotaSummary {
  used: number
  base_limit: number
  extra_limit: number
  limit: number
  remaining: number | null
  is_unlimited: boolean
  is_exceeded: boolean
}

export interface PosDeviceListParams {
  search?: string
  branch_id?: number | string
  status?: PosDeviceStatus | ''
  exclude_revoked?: boolean
  page?: number
  per_page?: number
}

export interface PosDeviceListResponse {
  data: PosDeviceItem[]
  meta: {
    current_page: number
    per_page: number
    total: number
    last_page: number
    quota: PosDeviceQuotaSummary
    current_device: AuthPosDevice
  }
}

export interface PosDeviceCurrentResponse {
  current_device: AuthPosDevice
  quota: PosDeviceQuotaSummary
}

export interface CreatePosDevicePayload {
  branch_id: number
  name: string
  code?: string | null
  notes?: string | null
}

export interface UpdatePosDevicePayload {
  branch_id?: number
  name?: string
  notes?: string | null
}

export interface PosDevicePairingResponse {
  device: PosDeviceItem
  pairing_code: string
  pairing_code_expires_at: string
}

export interface PosDeviceActivateResponse {
  device: PosDeviceItem
  current_device: AuthPosDevice
}
