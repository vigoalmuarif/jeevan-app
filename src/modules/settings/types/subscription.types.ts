export type BillingCycle = 'monthly' | 'yearly'
export type SubscriptionStatus = 'trial' | 'active' | 'past_due' | 'cancelled'
export type SubscriptionRequestType =
  | 'plan_change'
  | 'addon_purchase'
  | 'addon_deactivate'
  | 'package_subscribe'
  | 'package_unsubscribe'
export type SubscriptionRequestStatus = 'pending' | 'applied' | 'rejected' | 'cancelled'
export type ModuleEntitlementSource = 'plan' | 'package' | 'addon' | 'override' | null

export interface PriceEntry {
  price: number
  currency: string
}

export interface SubscriptionPlanSummary {
  id: number
  code: string
  name: string
  description: string | null
  sort_order: number
}

export interface ActiveSubscriptionInfo {
  id: number
  status: SubscriptionStatus
  access_mode: 'full' | 'grace_period' | 'read_only'
  billing_cycle: BillingCycle
  base_price_snapshot: number
  current_catalog_price: number | null
  is_grandfathered: boolean
  currency: string
  current_period_start: string | null
  current_period_end: string | null
  grace_period_ends_at: string | null
  days_remaining: number | null
  is_trial: boolean
  is_expired: boolean
  is_in_grace_period: boolean
  is_read_only: boolean
  plan: SubscriptionPlanSummary | null
}

export interface BillingSummary {
  plan_price: number
  packages: Array<{
    package_code: string
    package_name: string
    price: number
  }>
  addons: Array<{
    addon_code: string
    addon_name: string
    quantity: number
    price_per_unit: number
    subtotal: number
  }>
  total: number
}

export interface UsageMetricItem {
  key: string
  label: string
  used: number
  base_limit: number
  extra_limit: number
  effective_limit: number
  is_unlimited: boolean
  percentage: number
  is_exceeded: boolean
}

export interface ActiveIndustryPackageItem {
  id: number
  code: string
  name: string
  description: string | null
  billing_cycle: BillingCycle | null
  price_snapshot: number
  currency: string
  activated_at: string | null
}

export interface ActiveAddonItem {
  id: number
  code: string
  name: string
  type: 'per_unit' | 'bundle' | 'module'
  target_limit_key: string | null
  bundle_quantity: number | null
  quantity: number
  billing_cycle: BillingCycle | null
  price_snapshot: number
  subtotal: number
  currency: string
  activated_at: string | null
}

export interface SubscriptionOverviewData {
  subscription: ActiveSubscriptionInfo | null
  billing_summary: BillingSummary
  usage: UsageMetricItem[]
  active_industry_packages: ActiveIndustryPackageItem[]
  active_addons: ActiveAddonItem[]
  modules_summary: {
    entitled_count: number
    total_count: number
  }
  pending_requests_count: number
}

export interface CatalogModuleRef {
  id: number
  code: string
  name: string
  category?: string
}

export interface CatalogPlanItem {
  id: number
  code: string
  name: string
  description: string | null
  sort_order: number
  prices: {
    monthly: PriceEntry | null
    yearly: PriceEntry | null
  }
  limits: Record<string, number>
  modules: CatalogModuleRef[]
}

export interface CatalogIndustryPackageItem {
  id: number
  code: string
  name: string
  description: string | null
  prices: {
    monthly: PriceEntry | null
    yearly: PriceEntry | null
  }
  modules: CatalogModuleRef[]
}

export interface CatalogAddonItem {
  id: number
  code: string
  name: string
  description: string | null
  type: 'per_unit' | 'bundle' | 'module'
  target_limit_key: string | null
  bundle_quantity: number | null
  module: CatalogModuleRef | null
  prices: {
    monthly: PriceEntry | null
    yearly: PriceEntry | null
  }
}

export interface SubscriptionCatalogData {
  plans: CatalogPlanItem[]
  industry_packages: CatalogIndustryPackageItem[]
  addons: CatalogAddonItem[]
}

export interface ModuleEntitlementItem {
  id: number
  code: string
  name: string
  category: string
  description: string | null
  is_entitled: boolean
  source: ModuleEntitlementSource
  activated_at: string | null
}

export interface OverageWarningItem {
  key: string
  label: string
  used: number
  target_limit: number
  severity: 'warning' | 'info'
}

export interface SubscriptionChangeRequestItem {
  id: number
  request_type: SubscriptionRequestType
  change_type: 'upgrade' | 'downgrade' | null
  billing_cycle: BillingCycle | null
  status: SubscriptionRequestStatus
  quantity: number | null
  estimated_price: number | null
  currency: string
  notes: string | null
  overage_warnings: OverageWarningItem[]
  rejection_reason: string | null
  effective_at: string | null
  applied_at: string | null
  reviewed_at: string | null
  created_at: string | null
  from_plan: { id: number; code: string; name: string } | null
  to_plan: { id: number; code: string; name: string } | null
  addon: { id: number; code: string; name: string; type: string } | null
  industry_package: { id: number; code: string; name: string } | null
  requested_by: { id: number; name: string } | null
}

export interface RequestPlanChangePayload {
  plan_id: number
  billing_cycle: BillingCycle
  notes?: string | null
}

export interface RequestAddonChangePayload {
  action: 'addon_purchase' | 'addon_deactivate'
  addon_id: number
  quantity?: number
  billing_cycle: BillingCycle
  notes?: string | null
}

export interface RequestIndustryPackageChangePayload {
  action: 'package_subscribe' | 'package_unsubscribe'
  industry_package_id: number
  billing_cycle: BillingCycle
  notes?: string | null
}
