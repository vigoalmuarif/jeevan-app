import api from '@/core/api/axios'
import type { PaginatedMeta } from '../types/sales.types'
import type {
  TableReservation,
  TableReservationPayload,
  TableReservationSummary,
  TableWaitlist,
  TableWaitlistPayload,
  TableWaitlistSummary,
} from '../types/reservation.types'

export const reservationService = {
  async listReservations(params?: {
    branch_id?: number
    date?: string
    status?: string
    search?: string
    page?: number
    per_page?: number
  }): Promise<{
    data: TableReservation[]
    meta: PaginatedMeta
    summary: TableReservationSummary
  }> {
    const { data } = await api.get<{
      data: TableReservation[]
      meta: PaginatedMeta
      summary: TableReservationSummary
    }>('/sales/reservations', { params })
    return data
  },

  async createReservation(
    payload: TableReservationPayload,
  ): Promise<{ data: TableReservation; message: string }> {
    const { data } = await api.post<{ data: TableReservation; message: string }>(
      '/sales/reservations',
      payload,
    )
    return data
  },

  async updateReservation(
    id: number,
    payload: Partial<TableReservationPayload>,
  ): Promise<{ data: TableReservation; message: string }> {
    const { data } = await api.patch<{ data: TableReservation; message: string }>(
      `/sales/reservations/${id}`,
      payload,
    )
    return data
  },

  async updateReservationStatus(
    id: number,
    status: 'confirmed' | 'completed' | 'cancelled' | 'no_show',
    reason?: string,
  ): Promise<{ data: TableReservation; message: string }> {
    const { data } = await api.patch<{ data: TableReservation; message: string }>(
      `/sales/reservations/${id}/status`,
      { status, reason },
    )
    return data
  },

  async checkInReservation(
    id: number,
    diningTableId?: number | null,
  ): Promise<{ data: TableReservation; message: string }> {
    const { data } = await api.post<{ data: TableReservation; message: string }>(
      `/sales/reservations/${id}/check-in`,
      diningTableId ? { dining_table_id: diningTableId } : {},
    )
    return data
  },

  async listWaitlists(params?: {
    branch_id?: number
    date?: string
    status?: string
    search?: string
  }): Promise<{
    data: TableWaitlist[]
    summary: TableWaitlistSummary
  }> {
    const { data } = await api.get<{
      data: TableWaitlist[]
      summary: TableWaitlistSummary
    }>('/sales/waitlists', { params })
    return data
  },

  async createWaitlist(
    payload: TableWaitlistPayload,
  ): Promise<{ data: TableWaitlist; message: string }> {
    const { data } = await api.post<{ data: TableWaitlist; message: string }>(
      '/sales/waitlists',
      payload,
    )
    return data
  },

  async updateWaitlist(
    id: number,
    payload: Partial<TableWaitlistPayload>,
  ): Promise<{ data: TableWaitlist; message: string }> {
    const { data } = await api.patch<{ data: TableWaitlist; message: string }>(
      `/sales/waitlists/${id}`,
      payload,
    )
    return data
  },

  async updateWaitlistStatus(
    id: number,
    status: 'notified' | 'cancelled' | 'no_show',
  ): Promise<{ data: TableWaitlist; message: string }> {
    const { data } = await api.patch<{ data: TableWaitlist; message: string }>(
      `/sales/waitlists/${id}/status`,
      { status },
    )
    return data
  },

  async seatWaitlist(
    id: number,
    diningTableId: number,
  ): Promise<{ data: TableWaitlist; message: string }> {
    const { data } = await api.post<{ data: TableWaitlist; message: string }>(
      `/sales/waitlists/${id}/seat`,
      { dining_table_id: diningTableId },
    )
    return data
  },
}
