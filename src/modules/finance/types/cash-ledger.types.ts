export type CashTransactionType =
  | 'cash_in'
  | 'cash_out'
  | 'transfer_in'
  | 'transfer_out'
  | 'purchase_payment'
  | 'purchase_refund'
  | 'sales_settlement'
  | 'void_reversal'

export interface CashBankAccountBalance {
  id: number
  code: string
  name: string
  account_type: 'cash' | 'bank' | 'ewallet' | string
  bank_name: string | null
  account_number: string | null
  opening_balance: number
  current_balance: number
  is_default: boolean
  branch_id: number | null
}

export interface CashTransaction {
  id: number
  branch_id: number | null
  cash_bank_account_id: number
  transaction_number: string
  direction: 'in' | 'out'
  transaction_type: CashTransactionType
  transaction_type_label: string
  is_system_managed: boolean
  cash_category_id: number | null
  category: string | null
  cash_category?: {
    id: number
    code: string | null
    name: string
    classification: 'operating_expense' | 'other_income' | 'non_operating'
    classification_label: string
    external_account_code: string | null
  } | null
  amount: number
  balance_before: number
  balance_after: number
  transacted_at: string | null
  reference_type: string | null
  reference_id: number | null
  reference_number: string | null
  transfer_group_code: string | null
  counterparty_account_id: number | null
  description: string | null
  status: 'posted' | 'voided'
  voided_at: string | null
  void_reason: string | null
  created_at: string | null
  account?: { id: number; code: string; name: string; account_type: string } | null
  counterparty_account?: { id: number; code: string; name: string } | null
  branch?: { id: number; name: string } | null
  creator?: { id: number; name: string } | null
  voider?: { id: number; name: string } | null
}

export interface CashLedgerSummary {
  accounts: CashBankAccountBalance[]
  total_balance: number
  cash_balance: number
  bank_balance: number
  period_in: number
  period_out: number
  period_net: number
  posted_count: number
}

export interface StoreCashTransactionPayload {
  cash_bank_account_id: number
  branch_id?: number | null
  transaction_type: 'cash_in' | 'cash_out' | 'sales_settlement'
  cash_category_id?: number | null
  category?: string | null
  amount: number
  transacted_at?: string | null
  reference_number?: string | null
  description: string
}

export interface TransferCashPayload {
  from_account_id: number
  to_account_id: number
  branch_id?: number | null
  amount: number
  transacted_at?: string | null
  description?: string | null
}
