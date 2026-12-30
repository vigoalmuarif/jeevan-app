export type TableReservationStatus =
  | 'pending'
  | 'confirmed'
  | 'seated'
  | 'completed'
  | 'cancelled'
  | 'no_show'

export type ReservationDepositStatus = 'none' | 'unpaid' | 'paid' | 'refunded' | 'forfeited'

export type TableWaitlistStatus = 'waiting' | 'notified' | 'seated' | 'cancelled' | 'no_show'

export interface TableReservation {
  id: number
  branch_id: number
  dining_table_id: number | null
  customer_id: number | null
  reservation_code: string
  guest_name: string
  guest_phone: string | null
  guest_email: string | null
  guest_count: number
  reserved_at: string
  duration_minutes: number
  ends_at: string
  status: TableReservationStatus
  status_label: string
  deposit_amount: number
  deposit_status: ReservationDepositStatus
  notes: string | null
  sales_transaction_id: number | null
  seated_at: string | null
  cancelled_at: string | null
  cancellation_reason: string | null
  created_at: string | null
  branch?: { id: number; name: string } | null
  dining_table?: {
    id: number
    code: string
    name: string
    capacity: number
    status: string
    area_name?: string | null
  } | null
  customer?: { id: number; name: string; phone: string | null } | null
  creator?: { id: number; name: string } | null
}

export interface TableReservationSummary {
  total: number
  pending_count: number
  confirmed_count: number
  seated_count: number
  completed_count: number
  cancelled_count: number
  no_show_count: number
  total_active_guests: number
}

export interface TableReservationPayload {
  branch_id: number
  dining_table_id?: number | null
  customer_id?: number | null
  guest_name: string
  guest_phone?: string | null
  guest_email?: string | null
  guest_count: number
  reserved_at: string
  duration_minutes?: number
  status?: 'pending' | 'confirmed'
  deposit_amount?: number
  deposit_status?: ReservationDepositStatus
  notes?: string | null
}

export interface TableWaitlist {
  id: number
  branch_id: number
  dining_table_id: number | null
  customer_id: number | null
  queue_number: string
  guest_name: string
  guest_phone: string | null
  guest_count: number
  estimated_wait_minutes: number | null
  status: TableWaitlistStatus
  status_label: string
  notes: string | null
  notified_at: string | null
  seated_at: string | null
  cancelled_at: string | null
  created_at: string | null
  branch?: { id: number; name: string } | null
  dining_table?: {
    id: number
    code: string
    name: string
    capacity: number
  } | null
  customer?: { id: number; name: string; phone: string | null } | null
  creator?: { id: number; name: string } | null
}

export interface TableWaitlistSummary {
  total: number
  waiting_count: number
  notified_count: number
  seated_count: number
  cancelled_count: number
  no_show_count: number
  active_waiting_guests: number
}

export interface TableWaitlistPayload {
  branch_id: number
  customer_id?: number | null
  guest_name: string
  guest_phone?: string | null
  guest_count: number
  estimated_wait_minutes?: number | null
  notes?: string | null
}
