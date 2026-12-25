export type CashBankAccountType = 'cash' | 'bank' | 'ewallet'

export type PaymentMethodCategory =
  | 'cash'
  | 'qris'
  | 'bank_transfer'
  | 'debit_card'
  | 'credit_card'
  | 'ewallet'
  | 'giro'
  | 'other'

export type PaymentMethodScope = 'sales' | 'purchase' | 'both'
export type PaymentMethodDefaultTarget = 'sales' | 'purchase'

export interface CashBankAccountItem {
  id: number
  branch_id: number | null
  branch?: {
    id: number
    name: string
    code: string | null
  } | null
  code: string
  name: string
  account_type: CashBankAccountType
  account_type_label: string
  bank_name: string | null
  account_number: string | null
  account_holder: string | null
  currency: string
  opening_balance: number
  is_default: boolean
  is_active: boolean
  description: string | null
  sort_order: number
  payment_methods_count?: number
  created_at?: string | null
  updated_at?: string | null
}

export interface CashBankAccountPayload {
  code: string
  name: string
  account_type: CashBankAccountType
  branch_id?: number | null
  bank_name?: string | null
  account_number?: string | null
  account_holder?: string | null
  currency?: string
  opening_balance?: number
  is_default?: boolean
  is_active?: boolean
  description?: string | null
  sort_order?: number
}

export interface CashBankAccountListParams {
  search?: string
  account_type?: CashBankAccountType | ''
  branch_id?: number | ''
  is_active?: boolean | ''
  page?: number
  per_page?: number
}

export interface CashBankAccountListResponse {
  data: CashBankAccountItem[]
  meta: {
    current_page: number
    per_page: number
    total: number
    last_page: number
  }
}

export interface PaymentMethodItem {
  id: number
  cash_bank_account_id: number | null
  cash_bank_account?: {
    id: number
    code: string
    name: string
    account_type: CashBankAccountType
  } | null
  code: string
  name: string
  category: PaymentMethodCategory
  category_label: string
  scope: PaymentMethodScope
  scope_label: string
  mdr_rate: number
  fixed_fee: number
  requires_reference: boolean
  is_cash: boolean
  is_default_sales: boolean
  is_default_purchase: boolean
  is_active: boolean
  description: string | null
  sort_order: number
  created_at?: string | null
  updated_at?: string | null
}

export interface PaymentMethodPayload {
  code: string
  name: string
  category: PaymentMethodCategory
  scope: PaymentMethodScope
  cash_bank_account_id?: number | null
  mdr_rate?: number
  fixed_fee?: number
  requires_reference?: boolean
  is_default_sales?: boolean
  is_default_purchase?: boolean
  is_active?: boolean
  description?: string | null
  sort_order?: number
}

export interface PaymentMethodListParams {
  search?: string
  category?: PaymentMethodCategory | ''
  scope?: PaymentMethodScope | ''
  is_active?: boolean | ''
  page?: number
  per_page?: number
}

export interface PaymentMethodListResponse {
  data: PaymentMethodItem[]
  meta: {
    current_page: number
    per_page: number
    total: number
    last_page: number
  }
}
