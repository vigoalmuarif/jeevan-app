import api from '@/core/api/axios'
import type {
  CashierShift,
  CashierShiftMovement,
  CashierShiftSummary,
  CashMovementType,
  CompleteHeldTransactionPayload,
  DiningArea,
  DiningTable,
  DiningTableShape,
  DiningTableStatus,
  KdsHistoryResponse,
  KitchenStation,
  KitchenTicket,
  KitchenTicketStatus,
  LastClosedShiftReference,
  PaginatedMeta,
  PosCatalogResponse,
  PosConfig,
  PosCustomerOption,
  PosOptions,
  PosSoldOutMenuItem,
  QueueBoardResponse,
  ReturnableTransaction,
  SalesChannelSummaryItem,
  SalesDiscountType,
  SalesPaymentPayload,
  SalesReturn,
  SalesTransaction,
  SalesTransactionItemPayload,
  SalesTransactionSummary,
  StoreSalesReturnPayload,
  StoreSalesTransactionPayload,
  TableMapResponse,
  UpdateBranchPosSettingPayload,
} from '../types/sales.types'

export function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `pos-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

export const salesService = {
  async getPosOptions(branchId?: number | null): Promise<PosOptions> {
    const { data } = await api.get<{ data: PosOptions }>('/sales/pos/options', {
      params: branchId ? { branch_id: branchId } : undefined,
    })
    return data.data
  },

  async getSoldOutMenu(params: {
    branch_id: number
    search?: string
    only_sold_out?: boolean
  }): Promise<PosSoldOutMenuItem[]> {
    const { data } = await api.get<{ data: PosSoldOutMenuItem[] }>('/sales/pos/sold-out', {
      params,
    })
    return data.data ?? []
  },

  async toggleSoldOut(payload: {
    branch_id: number
    product_variant_id: number
    is_sold_out: boolean
    reason?: string | null
  }): Promise<{
    data: { branch_id: number; product_variant_id: number; is_sold_out: boolean; sold_out_date: string | null }
    message?: string
  }> {
    const { data } = await api.post('/sales/pos/sold-out/toggle', payload)
    return data
  },

  async updateBranchPosSettings(
    branchId: number,
    payload: UpdateBranchPosSettingPayload,
  ): Promise<{ data: PosConfig; message: string }> {
    const { data } = await api.put<{ data: PosConfig; message: string }>(
      `/sales/pos/settings/${branchId}`,
      payload,
    )
    return data
  },

  async getPosCatalog(
    params: {
      branch_id: number
      search?: string
      barcode?: string
      category_id?: number | null
      price_list_id?: number | null
      order_type?: string
      per_page?: number
      page?: number
    },
    signal?: AbortSignal,
  ): Promise<PosCatalogResponse> {
    const { data } = await api.get<PosCatalogResponse>('/sales/pos/catalog', { params, signal })
    return data
  },

  async getPosStocks(
    params: {
      branch_id: number
      variant_ids: number[]
    },
    signal?: AbortSignal,
  ): Promise<Record<string, number>> {
    const { data } = await api.get<{ data: Record<string, number> }>('/sales/pos/stocks', { params, signal })
    return data.data
  },

  async searchPosCustomers(
    params?: {
      search?: string
      limit?: number
    },
    signal?: AbortSignal,
  ): Promise<PosCustomerOption[]> {
    const { data } = await api.get<{ data: PosCustomerOption[] }>('/sales/pos/customers', { params, signal })
    return data.data
  },

  async resolvePrice(payload: {
    product_variant_unit_id: number
    quantity: number
    branch_id?: number | null
    price_list_id?: number | null
  }): Promise<{ price: number; pricing_mode: string; source: string }> {
    const { data } = await api.post<{ data: { price: number; pricing_mode: string; source: string } }>(
      '/sales/pos/resolve-price',
      payload,
    )
    return data.data
  },

  async resolvePricesBatch(payload: {
    branch_id?: number | null
    price_list_id?: number | null
    items: Array<{ product_variant_unit_id: number; quantity: number }>
  }): Promise<Array<{ index: number; product_variant_unit_id: number; quantity: number; price: number; pricing_mode: string; source: string }>> {
    const { data } = await api.post<{
      data: Array<{ index: number; product_variant_unit_id: number; quantity: number; price: number; pricing_mode: string; source: string }>
    }>('/sales/pos/resolve-prices', payload)
    return data.data
  },

  // Cashier Shifts
  async listShifts(params?: {
    branch_id?: number | null
    status?: string
    search?: string
    date_from?: string
    date_to?: string
    page?: number
    per_page?: number
  }): Promise<{ data: CashierShift[]; meta: PaginatedMeta }> {
    const { data } = await api.get<{ data: CashierShift[]; meta: PaginatedMeta }>('/sales/shifts', { params })
    return data
  },

  async getActiveShift(branchId?: number | null): Promise<{
    data: CashierShift | null
    summary: CashierShiftSummary | null
    last_closed_shift?: LastClosedShiftReference | null
  }> {
    const { data } = await api.get<{
      data: CashierShift | null
      summary: CashierShiftSummary | null
      last_closed_shift?: LastClosedShiftReference | null
    }>(
      '/sales/shifts/active',
      { params: branchId ? { branch_id: branchId } : undefined },
    )
    return data
  },

  async openShift(payload: {
    branch_id: number
    opening_cash: number
    notes?: string | null
  }): Promise<{ data: CashierShift; summary: CashierShiftSummary; message: string }> {
    const { data } = await api.post<{ data: CashierShift; summary: CashierShiftSummary; message: string }>(
      '/sales/shifts/open',
      payload,
    )
    return data
  },

  async showShift(id: number): Promise<{ data: CashierShift; summary: CashierShiftSummary }> {
    const { data } = await api.get<{ data: CashierShift; summary: CashierShiftSummary }>(`/sales/shifts/${id}`)
    return data
  },

  async addShiftMovement(
    shiftId: number,
    payload: { type: CashMovementType; amount: number; reason: string },
  ): Promise<{ data: CashierShiftMovement; message: string }> {
    const { data } = await api.post<{ data: CashierShiftMovement; message: string }>(
      `/sales/shifts/${shiftId}/movements`,
      payload,
    )
    return data
  },

  async closeShift(
    shiftId: number,
    payload: { actual_cash: number; notes?: string | null },
  ): Promise<{ data: CashierShift; summary: CashierShiftSummary; message: string }> {
    const { data } = await api.post<{ data: CashierShift; summary: CashierShiftSummary; message: string }>(
      `/sales/shifts/${shiftId}/close`,
      payload,
    )
    return data
  },

  // Sales Transactions
  async listTransactions(params?: {
    branch_id?: number | null
    cashier_shift_id?: number | null
    status?: string
    order_type?: string
    sales_channel?: string
    payment_method?: string
    search?: string
    date_from?: string
    date_to?: string
    page?: number
    per_page?: number
  }): Promise<{
    data: SalesTransaction[]
    meta: PaginatedMeta
    summary?: SalesTransactionSummary
    channel_summary?: SalesChannelSummaryItem[]
  }> {
    const { data } = await api.get<{
      data: SalesTransaction[]
      meta: PaginatedMeta
      summary?: SalesTransactionSummary
      channel_summary?: SalesChannelSummaryItem[]
    }>('/sales/transactions', {
      params,
    })
    return data
  },

  async listHeldTransactions(branchId?: number | null): Promise<SalesTransaction[]> {
    const { data } = await api.get<{ data: SalesTransaction[] }>('/sales/transactions/held', {
      params: branchId ? { branch_id: branchId } : undefined,
    })
    return data.data
  },

  async showTransaction(id: number): Promise<SalesTransaction> {
    const { data } = await api.get<{ data: SalesTransaction }>(`/sales/transactions/${id}`)
    return data.data
  },

  async createTransaction(
    payload: StoreSalesTransactionPayload,
    idempotencyKey?: string,
  ): Promise<{ data: SalesTransaction; message: string }> {
    const key = idempotencyKey ?? createIdempotencyKey()
    const { data } = await api.post<{ data: SalesTransaction; message: string }>(
      '/sales/transactions',
      payload,
      { headers: { 'Idempotency-Key': key } },
    )
    return data
  },

  async completeHeldTransaction(
    id: number,
    payload: CompleteHeldTransactionPayload,
    idempotencyKey?: string,
  ): Promise<{ data: SalesTransaction; message: string }> {
    const key = idempotencyKey ?? createIdempotencyKey()
    const { data } = await api.post<{ data: SalesTransaction; message: string }>(
      `/sales/transactions/${id}/complete`,
      payload,
      { headers: { 'Idempotency-Key': key } },
    )
    return data
  },

  async deleteHeldTransaction(id: number): Promise<void> {
    await api.delete(`/sales/transactions/${id}`)
  },

  async voidTransaction(id: number, reason: string): Promise<{ data: SalesTransaction; message: string }> {
    const { data } = await api.post<{ data: SalesTransaction; message: string }>(
      `/sales/transactions/${id}/void`,
      { reason },
    )
    return data
  },

  // POS Security PIN
  async updatePosPin(payload: {
    enabled: boolean
    pin?: string
    pin_confirmation?: string
    current_pin?: string
    current_password?: string
  }): Promise<{ data: { pos_pin_enabled: boolean; has_pos_pin: boolean }; message: string }> {
    const { data } = await api.put<{
      data: { pos_pin_enabled: boolean; has_pos_pin: boolean }
      message: string
    }>('/sales/pos/pin', payload)
    return data
  },

  async verifyPosPin(pin: string): Promise<{ data: { verified: boolean }; message: string }> {
    const { data } = await api.post<{ data: { verified: boolean }; message: string }>(
      '/sales/pos/pin/verify',
      { pin },
    )
    return data
  },

  async lockPosPin(): Promise<void> {
    await api.post('/sales/pos/pin/lock')
  },

  async unlockPosPinWithPassword(payload: {
    password: string
    disable_pin?: boolean
  }): Promise<{
    data: { verified: boolean; pos_pin_enabled: boolean; has_pos_pin: boolean }
    message: string
  }> {
    const { data } = await api.post<{
      data: { verified: boolean; pos_pin_enabled: boolean; has_pos_pin: boolean }
      message: string
    }>('/sales/pos/pin/unlock-with-password', payload)
    return data
  },

  // Sales Returns
  async getReturnableTransactions(
    params?: { search?: string; branch_id?: number | null; limit?: number },
    signal?: AbortSignal,
  ): Promise<ReturnableTransaction[]> {
    const { data } = await api.get<{ data: ReturnableTransaction[] }>(
      '/sales/returns/returnable-transactions',
      { params, signal },
    )
    return data.data
  },

  async searchExchangeProducts(
    params: {
      branch_id: number
      search?: string
      per_page?: number
    },
    signal?: AbortSignal,
  ): Promise<PosCatalogResponse> {
    const { data } = await api.get<PosCatalogResponse>('/sales/returns/exchange-products', {
      params,
      signal,
    })
    return data
  },

  async showSalesReturn(id: number): Promise<SalesReturn> {
    const { data } = await api.get<{ data: SalesReturn }>(`/sales/returns/${id}`)
    return data.data
  },

  async createSalesReturn(
    payload: StoreSalesReturnPayload,
  ): Promise<{ data: SalesReturn; message: string }> {
    const { data } = await api.post<{ data: SalesReturn; message: string }>(
      '/sales/returns',
      payload,
    )
    return data
  },

  async voidSalesReturn(
    id: number,
    reason: string,
  ): Promise<{ data: SalesReturn; message: string }> {
    const { data } = await api.post<{ data: SalesReturn; message: string }>(
      `/sales/returns/${id}/void`,
      { reason },
    )
    return data
  },

  // Table Management & Open Bill (module: table_management)
  async getTables(branchId: number): Promise<TableMapResponse> {
    const { data } = await api.get<{ data: TableMapResponse }>('/sales/tables', {
      params: { branch_id: branchId },
    })
    return data.data
  },

  async createTableArea(payload: {
    branch_id: number
    name: string
    sort_order?: number
  }): Promise<{ data: DiningArea; message: string }> {
    const { data } = await api.post<{ data: DiningArea; message: string }>('/sales/table-areas', payload)
    return data
  },

  async deleteTableArea(areaId: number): Promise<{ message: string }> {
    const { data } = await api.delete<{ message: string }>(`/sales/table-areas/${areaId}`)
    return data
  },

  async createTable(payload: {
    branch_id: number
    dining_area_id?: number | null
    code: string
    name: string
    capacity?: number
    shape?: DiningTableShape
    is_active?: boolean
  }): Promise<{ data: DiningTable; message: string }> {
    const { data } = await api.post<{ data: DiningTable; message: string }>('/sales/tables', payload)
    return data
  },

  async updateTable(
    tableId: number,
    payload: {
      dining_area_id?: number | null
      code?: string
      name?: string
      capacity?: number
      shape?: DiningTableShape
      is_active?: boolean
    },
  ): Promise<{ data: DiningTable; message: string }> {
    const { data } = await api.patch<{ data: DiningTable; message: string }>(`/sales/tables/${tableId}`, payload)
    return data
  },

  async updateTableStatus(
    tableId: number,
    status: DiningTableStatus,
  ): Promise<{ data: DiningTable; message: string }> {
    const { data } = await api.patch<{ data: DiningTable; message: string }>(`/sales/tables/${tableId}/status`, {
      status,
    })
    return data
  },

  async deleteTable(tableId: number): Promise<{ message: string }> {
    const { data } = await api.delete<{ message: string }>(`/sales/tables/${tableId}`)
    return data
  },

  async saveTableOrder(
    tableId: number,
    payload: {
      cashier_shift_id?: number | null
      customer_id?: number | null
      guest_count?: number
      discount_type?: SalesDiscountType
      discount_value?: number
      notes?: string | null
      void_reason_code?: string | null
      void_reason_note?: string | null
      supervisor_pin?: string | null
      items: SalesTransactionItemPayload[]
    },
  ): Promise<{ data: { table: DiningTable; transaction: SalesTransaction }; message: string }> {
    const { data } = await api.post<{
      data: { table: DiningTable; transaction: SalesTransaction }
      message: string
    }>(`/sales/tables/${tableId}/order`, payload)
    return data
  },

  async fireTableCourse(
    tableId: number,
    courseNumber?: number | null,
  ): Promise<{
    data: { table: DiningTable; transaction: SalesTransaction; fired_count: number }
    message: string
  }> {
    const { data } = await api.post(`/sales/tables/${tableId}/fire-course`, {
      course_number: courseNumber ?? null,
    })
    return data
  },

  async moveTable(
    fromTableId: number,
    targetTableId: number,
  ): Promise<{
    data: { from_table: DiningTable; to_table: DiningTable; kds_tickets_updated?: number }
    message: string
  }> {
    const { data } = await api.post<{
      data: { from_table: DiningTable; to_table: DiningTable; kds_tickets_updated?: number }
      message: string
    }>(`/sales/tables/${fromTableId}/move`, { target_table_id: targetTableId })
    return data
  },

  async mergeTables(
    sourceTableId: number,
    targetTableId: number,
  ): Promise<{
    data: { source_table: DiningTable; target_table: DiningTable; transaction: SalesTransaction }
    message: string
  }> {
    const { data } = await api.post<{
      data: { source_table: DiningTable; target_table: DiningTable; transaction: SalesTransaction }
      message: string
    }>(`/sales/tables/${sourceTableId}/merge`, { target_table_id: targetTableId })
    return data
  },

  async splitTableBill(
    tableId: number,
    payload: {
      cashier_shift_id?: number | null
      customer_id?: number | null
      item_ids: number[]
      payments: SalesPaymentPayload[]
    },
    idempotencyKey?: string,
  ): Promise<{
    data: {
      paid_transaction: SalesTransaction
      remaining_transaction: SalesTransaction | null
      table: DiningTable
    }
    message: string
  }> {
    const key = idempotencyKey ?? createIdempotencyKey()
    const { data } = await api.post<{
      data: {
        paid_transaction: SalesTransaction
        remaining_transaction: SalesTransaction | null
        table: DiningTable
      }
      message: string
    }>(`/sales/tables/${tableId}/split`, payload, { headers: { 'Idempotency-Key': key } })
    return data
  },

  // Kitchen Display System (module: kitchen_display)
  async getKdsStations(branchId: number): Promise<KitchenStation[]> {
    const { data } = await api.get<{ data: KitchenStation[] }>('/sales/kds/stations', {
      params: { branch_id: branchId },
    })
    return data.data
  },

  async createKdsStation(payload: {
    branch_id: number
    code: string
    name: string
    is_default?: boolean
    category_ids?: number[]
  }): Promise<{ data: KitchenStation; message: string }> {
    const { data } = await api.post<{ data: KitchenStation; message: string }>('/sales/kds/stations', payload)
    return data
  },

  async updateKdsStation(
    stationId: number,
    payload: {
      code?: string
      name?: string
      is_default?: boolean
      is_active?: boolean
      category_ids?: number[]
    },
  ): Promise<{ data: KitchenStation; message: string }> {
    const { data } = await api.patch<{ data: KitchenStation; message: string }>(
      `/sales/kds/stations/${stationId}`,
      payload,
    )
    return data
  },

  async deleteKdsStation(stationId: number): Promise<{ message: string }> {
    const { data } = await api.delete<{ message: string }>(`/sales/kds/stations/${stationId}`)
    return data
  },

  async getKdsTickets(params: {
    branch_id: number
    station_id?: number | null
    status?: KitchenTicketStatus | ''
  }): Promise<KitchenTicket[]> {
    const { data } = await api.get<{ data: KitchenTicket[] }>('/sales/kds/tickets', {
      params: {
        branch_id: params.branch_id,
        station_id: params.station_id || undefined,
        status: params.status || undefined,
      },
    })
    return data.data
  },

  async getKdsHistory(params: {
    branch_id: number
    station_id?: number | null
    window_minutes?: number
    include_voided?: boolean
    limit?: number
  }): Promise<KdsHistoryResponse> {
    const { data } = await api.get<{ data: KdsHistoryResponse }>('/sales/kds/history', {
      params: {
        branch_id: params.branch_id,
        station_id: params.station_id || undefined,
        window_minutes: params.window_minutes,
        include_voided: params.include_voided ? 1 : undefined,
        limit: params.limit,
      },
    })
    return data.data
  },

  async updateKdsTicketStatus(
    ticketId: number,
    status: 'pending' | 'preparing' | 'ready' | 'served',
  ): Promise<{ data: KitchenTicket; message: string }> {
    const { data } = await api.patch<{ data: KitchenTicket; message: string }>(
      `/sales/kds/tickets/${ticketId}/status`,
      { status },
    )
    return data
  },

  async recallKdsTicket(
    ticketId: number,
    status: 'ready' | 'preparing' = 'ready',
  ): Promise<{ data: KitchenTicket; message: string }> {
    const { data } = await api.post<{ data: KitchenTicket; message: string }>(
      `/sales/kds/tickets/${ticketId}/recall`,
      { status },
    )
    return data
  },

  async getKdsQueueBoard(params: {
    branch_id: number
    limit?: number
  }): Promise<QueueBoardResponse> {
    const { data } = await api.get<{ data: QueueBoardResponse }>('/sales/kds/queue-board', {
      params: {
        branch_id: params.branch_id,
        limit: params.limit,
      },
    })
    return data.data
  },
}
