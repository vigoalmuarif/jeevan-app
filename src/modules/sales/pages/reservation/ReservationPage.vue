<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs'
import {
  Bell,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  UserCheck,
  Users,
  XCircle,
} from '@lucide/vue'
import { salesService } from '../../services/sales.service'
import { reservationService } from '../../services/reservation.service'
import type { DiningTable, PosBranchOption } from '../../types/sales.types'
import type {
  TableReservation,
  TableReservationSummary,
  TableWaitlist,
  TableWaitlistSummary,
} from '../../types/reservation.types'
import { extractApiError, formatRupiah } from '../../utils/format'
import ReservationFormDialog from './ReservationFormDialog.vue'
import WaitlistFormDialog from './WaitlistFormDialog.vue'
import SeatGuestDialog from './SeatGuestDialog.vue'

function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const activeTab = ref<'reservations' | 'waitlist'>('reservations')
const branches = ref<PosBranchOption[]>([])
const selectedBranchId = ref<number | null>(null)
const selectedDate = ref<string>(toLocalIsoDate(new Date()))
const statusFilter = ref<string>('all')
const searchQuery = ref('')

const loading = ref(true)
const tables = ref<DiningTable[]>([])
const reservations = ref<TableReservation[]>([])
const reservationSummary = ref<TableReservationSummary | null>(null)
const waitlists = ref<TableWaitlist[]>([])
const waitlistSummary = ref<TableWaitlistSummary | null>(null)

// Dialogs
const showReservationForm = ref(false)
const editingReservation = ref<TableReservation | null>(null)
const showWaitlistForm = ref(false)

const showSeatDialog = ref(false)
const seatMode = ref<'reservation' | 'waitlist'>('reservation')
const seatTargetReservation = ref<TableReservation | null>(null)
const seatTargetWaitlist = ref<TableWaitlist | null>(null)
const seatSubmitting = ref(false)

const intFmt = new Intl.NumberFormat('id-ID')

function formatTime(iso: string | null): string {
  if (!iso) return '-'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '-'
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
}

function waitingMinutesSince(iso: string | null): number {
  if (!iso) return 0
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 0
  return Math.max(0, Math.round((Date.now() - d.getTime()) / 60000))
}

function reservationBadgeClass(status: string): string {
  switch (status) {
    case 'confirmed':
      return 'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300'
    case 'pending':
      return 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
    case 'seated':
      return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
    case 'completed':
      return 'border-border bg-muted text-muted-foreground'
    case 'no_show':
      return 'border-orange-500/35 bg-orange-500/10 text-orange-700 dark:text-orange-300'
    case 'cancelled':
      return 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300'
    default:
      return 'border-border bg-muted text-muted-foreground'
  }
}

function waitlistBadgeClass(status: string): string {
  switch (status) {
    case 'waiting':
      return 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
    case 'notified':
      return 'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300'
    case 'seated':
      return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
    default:
      return 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300'
  }
}

const activeWaitlistCount = computed(
  () => (waitlistSummary.value?.waiting_count ?? 0) + (waitlistSummary.value?.notified_count ?? 0),
)

async function fetchAll() {
  if (!selectedBranchId.value) return
  loading.value = true
  try {
    const [tableRes, rsvRes, wlRes] = await Promise.all([
      salesService.getTables(selectedBranchId.value),
      reservationService.listReservations({
        branch_id: selectedBranchId.value,
        date: selectedDate.value,
        status: statusFilter.value === 'all' ? undefined : statusFilter.value,
        search: searchQuery.value.trim() || undefined,
      }),
      reservationService.listWaitlists({
        branch_id: selectedBranchId.value,
        date: selectedDate.value,
        search: searchQuery.value.trim() || undefined,
      }),
    ])
    tables.value = tableRes.tables
    reservations.value = rsvRes.data
    reservationSummary.value = rsvRes.summary
    waitlists.value = wlRes.data
    waitlistSummary.value = wlRes.summary
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal memuat data reservasi & waiting list.'))
  } finally {
    loading.value = false
  }
}

function openCreateReservation() {
  editingReservation.value = null
  showReservationForm.value = true
}

function openEditReservation(rsv: TableReservation) {
  editingReservation.value = rsv
  showReservationForm.value = true
}

function openCheckInReservation(rsv: TableReservation) {
  seatMode.value = 'reservation'
  seatTargetReservation.value = rsv
  seatTargetWaitlist.value = null
  showSeatDialog.value = true
}

function openSeatWaitlist(wl: TableWaitlist) {
  seatMode.value = 'waitlist'
  seatTargetWaitlist.value = wl
  seatTargetReservation.value = null
  showSeatDialog.value = true
}

async function handleConfirmSeat(tableId: number) {
  seatSubmitting.value = true
  try {
    if (seatMode.value === 'reservation' && seatTargetReservation.value) {
      const res = await reservationService.checkInReservation(seatTargetReservation.value.id, tableId)
      toast.success(res.message)
    } else if (seatMode.value === 'waitlist' && seatTargetWaitlist.value) {
      const res = await reservationService.seatWaitlist(seatTargetWaitlist.value.id, tableId)
      toast.success(res.message)
    }
    showSeatDialog.value = false
    await fetchAll()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal memproses check-in meja.'))
  } finally {
    seatSubmitting.value = false
  }
}

async function handleReservationStatus(
  rsv: TableReservation,
  status: 'confirmed' | 'completed' | 'cancelled' | 'no_show',
) {
  try {
    const res = await reservationService.updateReservationStatus(rsv.id, status)
    toast.success(res.message)
    await fetchAll()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal memperbarui status reservasi.'))
  }
}

async function handleWaitlistStatus(
  wl: TableWaitlist,
  status: 'notified' | 'cancelled' | 'no_show',
) {
  try {
    const res = await reservationService.updateWaitlistStatus(wl.id, status)
    toast.success(res.message)
    await fetchAll()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal memperbarui status waiting list.'))
  }
}

let searchTimer: ReturnType<typeof setTimeout> | null = null
watch(searchQuery, () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    void fetchAll()
  }, 300)
})

watch([selectedBranchId, selectedDate, statusFilter], () => {
  void fetchAll()
})

onMounted(async () => {
  try {
    const opts = await salesService.getPosOptions()
    branches.value = opts.branches
    if (opts.branches.length > 0) {
      selectedBranchId.value = opts.branches[0]!.id
    } else {
      loading.value = false
    }
  } catch {
    loading.value = false
  }
})
</script>

<template>
  <main class="flex flex-col gap-6">
    <!-- Header -->
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div class="flex items-start gap-3.5">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl border border-sky-500/20 bg-sky-500/10 text-sky-600 dark:text-sky-400 shadow-2xs">
          <CalendarClock class="size-5" aria-hidden="true" />
        </div>
        <div class="flex flex-col gap-0.5">
          <h1 class="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Reservasi Meja &amp; Waiting List
          </h1>
          <p class="text-sm text-muted-foreground">
            Kelola booking meja dengan deteksi bentrok jadwal, antrian daftar tunggu walk-in, dan check-in 1-klik ke peta meja.
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <Select
          v-if="branches.length > 0"
          :model-value="selectedBranchId ? String(selectedBranchId) : ''"
          @update:model-value="(val) => (selectedBranchId = Number(val))"
        >
          <SelectTrigger class="h-9 w-[185px] bg-card text-xs">
            <Building2 class="size-3.5 mr-1.5 text-muted-foreground shrink-0" />
            <SelectValue placeholder="Pilih Cabang" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="b in branches" :key="b.id" :value="String(b.id)">
              {{ b.name }}
            </SelectItem>
          </SelectContent>
        </Select>

        <Input
          v-model="selectedDate"
          type="date"
          class="h-9 w-[150px] bg-card text-xs tabular-nums"
        />

        <Button variant="outline" size="sm" class="h-9 gap-1.5" @click="showWaitlistForm = true">
          <Clock class="size-4" />
          Waiting List
        </Button>

        <Button size="sm" class="h-9 gap-1.5" @click="openCreateReservation">
          <Plus class="size-4" />
          Buat Reservasi
        </Button>
      </div>
    </header>

    <!-- KPI Cards -->
    <section aria-label="Ringkasan reservasi dan waiting list" class="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
      <div class="flex flex-col justify-between rounded-xl border bg-card p-4">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Reservasi Terjadwal</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
            <CalendarClock class="size-4" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {{ intFmt.format((reservationSummary?.pending_count ?? 0) + (reservationSummary?.confirmed_count ?? 0)) }}
          </p>
          <p class="text-[11px] text-muted-foreground tabular-nums">
            {{ intFmt.format(reservationSummary?.confirmed_count ?? 0) }} terkonfirmasi · {{ intFmt.format(reservationSummary?.pending_count ?? 0) }} menunggu
          </p>
        </div>
      </div>

      <div class="flex flex-col justify-between rounded-xl border bg-card p-4">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Total Tamu (Pax) Aktif</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Users class="size-4" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {{ intFmt.format(reservationSummary?.total_active_guests ?? 0) }} pax
          </p>
          <p class="text-[11px] text-muted-foreground tabular-nums">
            Dari total {{ intFmt.format(reservationSummary?.total ?? 0) }} reservasi tanggal ini
          </p>
        </div>
      </div>

      <div class="flex flex-col justify-between rounded-xl border bg-card p-4">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Sudah Check-in</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <UserCheck class="size-4" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {{ intFmt.format((reservationSummary?.seated_count ?? 0) + (reservationSummary?.completed_count ?? 0)) }}
          </p>
          <p class="text-[11px] text-muted-foreground tabular-nums">
            {{ intFmt.format(reservationSummary?.no_show_count ?? 0) }} no-show · {{ intFmt.format(reservationSummary?.cancelled_count ?? 0) }} batal
          </p>
        </div>
      </div>

      <button
        type="button"
        class="flex flex-col justify-between rounded-xl border bg-card p-4 text-left transition-all cursor-pointer hover:border-amber-500/40 hover:bg-amber-500/5"
        @click="activeTab = 'waitlist'"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Antrian Waiting List Aktif</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <Clock class="size-4" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {{ intFmt.format(activeWaitlistCount) }} antrian
          </p>
          <p class="text-[11px] text-muted-foreground tabular-nums">
            {{ intFmt.format(waitlistSummary?.active_waiting_guests ?? 0) }} tamu menunggu · {{ intFmt.format(waitlistSummary?.seated_count ?? 0) }} sudah duduk
          </p>
        </div>
      </button>
    </section>

    <!-- Tabs & Toolbar -->
    <Tabs v-model="activeTab" class="flex flex-col gap-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <TabsList>
          <TabsTrigger value="reservations" class="gap-1.5">
            Reservasi Meja
            <Badge variant="secondary" class="h-5 px-1.5 text-[11px] tabular-nums">
              {{ reservationSummary?.total ?? reservations.length }}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="waitlist" class="gap-1.5">
            Waiting List
            <Badge variant="secondary" class="h-5 px-1.5 text-[11px] tabular-nums">
              {{ activeWaitlistCount }}
            </Badge>
          </TabsTrigger>
        </TabsList>

        <div class="flex flex-wrap items-center gap-2">
          <div class="relative w-[240px]">
            <Search class="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
            <Input
              v-model="searchQuery"
              placeholder="Cari nama, kode, atau HP..."
              class="h-9 pl-8 text-xs"
            />
          </div>

          <Select v-if="activeTab === 'reservations'" v-model="statusFilter">
            <SelectTrigger class="h-9 w-[165px] text-xs">
              <SelectValue placeholder="Semua Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Status</SelectItem>
              <SelectItem value="pending">Menunggu Konfirmasi</SelectItem>
              <SelectItem value="confirmed">Terkonfirmasi</SelectItem>
              <SelectItem value="seated">Sudah Duduk</SelectItem>
              <SelectItem value="completed">Selesai</SelectItem>
              <SelectItem value="cancelled">Dibatalkan</SelectItem>
              <SelectItem value="no_show">No-Show</SelectItem>
            </SelectContent>
          </Select>

          <Button variant="outline" size="icon" class="h-9 w-9" :disabled="loading" @click="fetchAll">
            <RefreshCw class="size-4" :class="{ 'animate-spin': loading }" />
          </Button>
        </div>
      </div>

      <!-- Tab 1: Reservations -->
      <TabsContent value="reservations" class="mt-0">
        <div v-if="loading" class="space-y-2.5">
          <Skeleton v-for="n in 4" :key="n" class="h-20 rounded-xl" />
        </div>

        <div
          v-else-if="reservations.length === 0"
          class="flex flex-col items-center justify-center rounded-2xl border border-dashed bg-muted/20 py-14 px-6 text-center"
        >
          <CalendarClock class="size-10 text-muted-foreground/60 mb-3" />
          <h3 class="text-sm font-semibold text-foreground">Belum ada reservasi pada tanggal ini</h3>
          <p class="text-xs text-muted-foreground mt-1 max-w-sm">
            Tambahkan booking meja untuk tamu yang memesan via WhatsApp, telepon, atau walk-in.
          </p>
          <Button size="sm" class="mt-4 gap-1.5" @click="openCreateReservation">
            <Plus class="size-4" />
            Buat Reservasi Pertama
          </Button>
        </div>

        <div v-else class="flex flex-col gap-2.5">
          <div
            v-for="rsv in reservations"
            :key="rsv.id"
            class="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div class="flex items-start gap-4 min-w-0">
              <div class="flex flex-col items-center justify-center rounded-lg border bg-muted/40 px-3 py-2 text-center shrink-0">
                <span class="text-sm font-semibold tracking-tight text-foreground tabular-nums">
                  {{ formatTime(rsv.reserved_at) }}
                </span>
                <span class="text-[10px] text-muted-foreground tabular-nums">
                  {{ rsv.duration_minutes }} mnt
                </span>
              </div>

              <div class="min-w-0 space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-sm font-semibold text-foreground">{{ rsv.guest_name }}</span>
                  <Badge variant="outline" class="text-[11px]" :class="reservationBadgeClass(rsv.status)">
                    {{ rsv.status_label }}
                  </Badge>
                  <span class="text-xs text-muted-foreground tabular-nums">{{ rsv.reservation_code }}</span>
                </div>

                <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span class="inline-flex items-center gap-1 tabular-nums">
                    <Users class="size-3.5" />
                    {{ rsv.guest_count }} pax
                  </span>
                  <span v-if="rsv.guest_phone" class="inline-flex items-center gap-1 tabular-nums">
                    <Phone class="size-3.5" />
                    {{ rsv.guest_phone }}
                  </span>
                  <span v-if="rsv.dining_table" class="font-medium text-foreground">
                    Meja {{ rsv.dining_table.code }}{{ rsv.dining_table.area_name ? ` (${rsv.dining_table.area_name})` : '' }}
                  </span>
                  <span v-else class="italic">Meja belum ditentukan</span>
                  <span v-if="rsv.deposit_amount > 0" class="tabular-nums text-emerald-700 dark:text-emerald-400">
                    DP {{ formatRupiah(rsv.deposit_amount) }} ({{ rsv.deposit_status }})
                  </span>
                </div>

                <p v-if="rsv.notes" class="text-xs text-muted-foreground truncate">
                  Catatan: {{ rsv.notes }}
                </p>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-1.5 shrink-0">
              <Button
                v-if="rsv.status === 'pending'"
                variant="outline"
                size="sm"
                class="h-8 gap-1 text-xs"
                @click="handleReservationStatus(rsv, 'confirmed')"
              >
                <CheckCircle2 class="size-3.5" />
                Konfirmasi
              </Button>

              <Button
                v-if="rsv.status === 'pending' || rsv.status === 'confirmed'"
                size="sm"
                class="h-8 gap-1 text-xs"
                @click="openCheckInReservation(rsv)"
              >
                <UserCheck class="size-3.5" />
                Check-in
              </Button>

              <Button
                v-if="rsv.status === 'seated'"
                variant="outline"
                size="sm"
                class="h-8 gap-1 text-xs"
                @click="handleReservationStatus(rsv, 'completed')"
              >
                <CheckCircle2 class="size-3.5" />
                Selesai
              </Button>

              <Button
                v-if="rsv.status === 'pending' || rsv.status === 'confirmed'"
                variant="ghost"
                size="icon"
                class="h-8 w-8"
                title="Ubah reservasi"
                @click="openEditReservation(rsv)"
              >
                <Pencil class="size-3.5" />
              </Button>

              <Button
                v-if="rsv.status === 'pending' || rsv.status === 'confirmed'"
                variant="ghost"
                size="sm"
                class="h-8 text-xs text-orange-600 hover:text-orange-700"
                @click="handleReservationStatus(rsv, 'no_show')"
              >
                No-Show
              </Button>

              <Button
                v-if="rsv.status === 'pending' || rsv.status === 'confirmed'"
                variant="ghost"
                size="icon"
                class="h-8 w-8 text-muted-foreground hover:text-destructive"
                title="Batalkan reservasi"
                @click="handleReservationStatus(rsv, 'cancelled')"
              >
                <XCircle class="size-4" />
              </Button>
            </div>
          </div>
        </div>
      </TabsContent>

      <!-- Tab 2: Waiting List -->
      <TabsContent value="waitlist" class="mt-0">
        <div v-if="loading" class="space-y-2.5">
          <Skeleton v-for="n in 3" :key="n" class="h-20 rounded-xl" />
        </div>

        <div
          v-else-if="waitlists.length === 0"
          class="flex flex-col items-center justify-center rounded-2xl border border-dashed bg-muted/20 py-14 px-6 text-center"
        >
          <Clock class="size-10 text-muted-foreground/60 mb-3" />
          <h3 class="text-sm font-semibold text-foreground">Daftar tunggu masih kosong</h3>
          <p class="text-xs text-muted-foreground mt-1 max-w-sm">
            Saat seluruh meja penuh, catat tamu walk-in di sini agar antrian teratur dan dapat langsung didudukkan saat meja tersedia.
          </p>
          <Button size="sm" variant="outline" class="mt-4 gap-1.5" @click="showWaitlistForm = true">
            <Plus class="size-4" />
            Tambah ke Waiting List
          </Button>
        </div>

        <div v-else class="flex flex-col gap-2.5">
          <div
            v-for="wl in waitlists"
            :key="wl.id"
            class="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div class="flex items-start gap-4 min-w-0">
              <div class="flex flex-col items-center justify-center rounded-lg border bg-amber-500/10 px-3 py-2 text-center shrink-0">
                <span class="text-sm font-bold tracking-tight text-amber-700 dark:text-amber-300 tabular-nums">
                  {{ wl.queue_number }}
                </span>
                <span class="text-[10px] text-muted-foreground tabular-nums">
                  {{ wl.guest_count }} pax
                </span>
              </div>

              <div class="min-w-0 space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-sm font-semibold text-foreground">{{ wl.guest_name }}</span>
                  <Badge variant="outline" class="text-[11px]" :class="waitlistBadgeClass(wl.status)">
                    {{ wl.status_label }}
                  </Badge>
                </div>

                <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span v-if="wl.guest_phone" class="inline-flex items-center gap-1 tabular-nums">
                    <Phone class="size-3.5" />
                    {{ wl.guest_phone }}
                  </span>
                  <span v-if="wl.status === 'waiting' || wl.status === 'notified'" class="tabular-nums">
                    Menunggu {{ waitingMinutesSince(wl.created_at) }} menit
                    <template v-if="wl.estimated_wait_minutes"> (est. {{ wl.estimated_wait_minutes }} mnt)</template>
                  </span>
                  <span v-if="wl.dining_table" class="font-medium text-foreground">
                    Meja {{ wl.dining_table.code }}
                  </span>
                </div>

                <p v-if="wl.notes" class="text-xs text-muted-foreground truncate">
                  Catatan: {{ wl.notes }}
                </p>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-1.5 shrink-0">
              <Button
                v-if="wl.status === 'waiting'"
                variant="outline"
                size="sm"
                class="h-8 gap-1 text-xs"
                @click="handleWaitlistStatus(wl, 'notified')"
              >
                <Bell class="size-3.5" />
                Panggil
              </Button>

              <Button
                v-if="wl.status === 'waiting' || wl.status === 'notified'"
                size="sm"
                class="h-8 gap-1 text-xs"
                @click="openSeatWaitlist(wl)"
              >
                <UserCheck class="size-3.5" />
                Dudukkan
              </Button>

              <Button
                v-if="wl.status === 'waiting' || wl.status === 'notified'"
                variant="ghost"
                size="sm"
                class="h-8 text-xs text-orange-600 hover:text-orange-700"
                @click="handleWaitlistStatus(wl, 'no_show')"
              >
                No-Show
              </Button>

              <Button
                v-if="wl.status === 'waiting' || wl.status === 'notified'"
                variant="ghost"
                size="icon"
                class="h-8 w-8 text-muted-foreground hover:text-destructive"
                title="Batalkan antrian"
                @click="handleWaitlistStatus(wl, 'cancelled')"
              >
                <XCircle class="size-4" />
              </Button>
            </div>
          </div>
        </div>
      </TabsContent>
    </Tabs>

    <!-- Modals -->
    <ReservationFormDialog
      v-model:open="showReservationForm"
      :branch-id="selectedBranchId"
      :tables="tables"
      :default-date="selectedDate"
      :editing="editingReservation"
      @saved="fetchAll"
    />

    <WaitlistFormDialog
      v-model:open="showWaitlistForm"
      :branch-id="selectedBranchId"
      @saved="fetchAll"
    />

    <SeatGuestDialog
      v-model:open="showSeatDialog"
      :title="seatMode === 'reservation' ? 'Check-in Reservasi ke Meja' : 'Dudukkan Tamu Waiting List'"
      :guest-name="seatMode === 'reservation' ? (seatTargetReservation?.guest_name ?? '') : (seatTargetWaitlist?.guest_name ?? '')"
      :guest-count="seatMode === 'reservation' ? (seatTargetReservation?.guest_count ?? 1) : (seatTargetWaitlist?.guest_count ?? 1)"
      :default-table-id="seatMode === 'reservation' ? seatTargetReservation?.dining_table_id : null"
      :tables="tables"
      :loading="seatSubmitting"
      @confirm="handleConfirmSeat"
    />
  </main>
</template>
