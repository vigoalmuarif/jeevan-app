<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import {
  ArrowRightLeft,
  CheckCircle2,
  ChefHat,
  Combine,
  LogOut,
  Minus,
  Plus,
  RefreshCw,
  Sparkles,
  Users,
  UtensilsCrossed,
} from '@lucide/vue'
import { toast } from 'vue-sonner'
import { salesService } from '../../../../services/sales.service'
import type { DiningArea, DiningTable, DiningTableStatus } from '../../../../types/sales.types'
import { extractApiError, formatRupiah } from '../../../../utils/format'

const props = defineProps<{
  open: boolean
  branchId: number | null
  selectedTableId: number | null
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'select-table', table: DiningTable): void
  (e: 'open-table-bill', table: DiningTable): void
  (e: 'table-moved', payload: { fromTable: DiningTable; toTable: DiningTable }): void
}>()

const loading = ref(false)
const areas = ref<DiningArea[]>([])
const tables = ref<DiningTable[]>([])
const activeAreaId = ref<number | 'all'>('all')
const actionMode = ref<'select' | 'move' | 'merge'>('select')
const actionSourceTable = ref<DiningTable | null>(null)
const processing = ref(false)
const guestCount = ref<number>(2)

const filteredTables = computed(() => {
  const activeOnly = tables.value.filter((t) => t.is_active)
  if (activeAreaId.value === 'all') return activeOnly
  return activeOnly.filter((t) => t.dining_area_id === activeAreaId.value)
})

const stats = computed(() => {
  const active = tables.value.filter((t) => t.is_active)
  return {
    available: active.filter((t) => t.status === 'available').length,
    occupied: active.filter((t) => t.status === 'occupied').length,
    cleaning: active.filter((t) => t.status === 'cleaning').length,
  }
})

async function fetchTables() {
  if (!props.branchId) return
  loading.value = true
  try {
    const res = await salesService.getTables(props.branchId)
    areas.value = res.areas
    tables.value = res.tables
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal memuat denah meja.'))
  } finally {
    loading.value = false
  }
}

watch(
  () => [props.open, props.branchId],
  ([isOpen]) => {
    if (isOpen && props.branchId) {
      actionMode.value = 'select'
      actionSourceTable.value = null
      void fetchTables()
    }
  },
  { immediate: true },
)

function adjustGuestCount(delta: number) {
  guestCount.value = Math.max(1, Math.min(30, guestCount.value + delta))
}

function isPayFirstOccupied(table: DiningTable): boolean {
  return table.status === 'occupied' && !table.active_transaction_id
}

function isOpenBillOccupied(table: DiningTable): boolean {
  return table.status === 'occupied' && Boolean(table.active_transaction_id)
}

function statusBadgeLabel(table: DiningTable): string {
  if (isOpenBillOccupied(table)) return 'Open Bill'
  if (isPayFirstOccupied(table)) return 'Terisi · Lunas'
  if (table.status === 'cleaning') return 'Dibersihkan'
  if (table.status === 'reserved') return 'Dipesan'
  return 'Tersedia'
}

function cardColorClasses(table: DiningTable): string {
  if (isOpenBillOccupied(table)) {
    return 'border-amber-500/45 bg-amber-500/8 hover:bg-amber-500/12'
  }
  if (isPayFirstOccupied(table)) {
    return 'border-sky-500/45 bg-sky-500/8 hover:bg-sky-500/12'
  }
  if (table.status === 'cleaning') {
    return 'border-purple-500/40 bg-purple-500/8 hover:bg-purple-500/12'
  }
  if (table.status === 'reserved') {
    return 'border-indigo-500/40 bg-indigo-500/8 hover:bg-indigo-500/12'
  }
  return 'border-emerald-500/35 bg-emerald-500/5 hover:bg-emerald-500/10'
}

function statusBadgeClasses(table: DiningTable): string {
  if (isOpenBillOccupied(table)) {
    return 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300'
  }
  if (isPayFirstOccupied(table)) {
    return 'border-sky-500/40 bg-sky-500/15 text-sky-800 dark:text-sky-300'
  }
  if (table.status === 'cleaning') {
    return 'border-purple-500/40 bg-purple-500/15 text-purple-800 dark:text-purple-300'
  }
  if (table.status === 'reserved') {
    return 'border-indigo-500/40 bg-indigo-500/15 text-indigo-800 dark:text-indigo-300'
  }
  return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
}

function kdsBadgeText(table: DiningTable): string | null {
  const kds = table.kds_summary
  if (!kds || kds.total_active <= 0) return null
  const parts: string[] = []
  if (kds.ready > 0) parts.push(`${kds.ready} Siap`)
  if (kds.preparing > 0) parts.push(`${kds.preparing} Masak`)
  if (kds.pending > 0) parts.push(`${kds.pending} Antri`)
  return parts.join(' · ')
}

function kdsBadgeClasses(table: DiningTable): string {
  const kds = table.kds_summary
  if (!kds) return ''
  if (kds.ready > 0) {
    return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
  }
  if (kds.preparing > 0) {
    return 'border-sky-500/40 bg-sky-500/15 text-sky-800 dark:text-sky-300'
  }
  return 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300'
}

async function handleTableClick(table: DiningTable) {
  if (processing.value) return

  if (actionMode.value === 'move' && actionSourceTable.value) {
    if (table.status !== 'available' || table.id === actionSourceTable.value.id) return
    processing.value = true
    try {
      const res = await salesService.moveTable(actionSourceTable.value.id, table.id)
      const kdsNote =
        res.data.kds_tickets_updated && res.data.kds_tickets_updated > 0
          ? ` (${res.data.kds_tickets_updated} tiket KDS diperbarui)`
          : ''
      toast.success(`Meja ${actionSourceTable.value.code} dipindahkan ke ${table.code}${kdsNote}.`)
      emit('table-moved', {
        fromTable: res.data.from_table,
        toTable: res.data.to_table,
      })
      actionMode.value = 'select'
      actionSourceTable.value = null
      await fetchTables()
    } catch (err) {
      toast.error(extractApiError(err, 'Gagal memindahkan meja.'))
    } finally {
      processing.value = false
    }
    return
  }

  if (actionMode.value === 'merge' && actionSourceTable.value) {
    if (!isOpenBillOccupied(table) || table.id === actionSourceTable.value.id) return
    processing.value = true
    try {
      const res = await salesService.mergeTables(actionSourceTable.value.id, table.id)
      toast.success(res.message || `Bill digabungkan ke Meja ${table.code}.`)
      actionMode.value = 'select'
      actionSourceTable.value = null
      await fetchTables()
    } catch (err) {
      toast.error(extractApiError(err, 'Gagal menggabungkan meja.'))
    } finally {
      processing.value = false
    }
    return
  }

  if (table.status === 'cleaning') {
    toast.info(`Meja ${table.code} sedang dibersihkan. Klik "Selesai Bersih" jika sudah siap.`)
    return
  }

  if (isOpenBillOccupied(table)) {
    emit('open-table-bill', table)
    emit('update:open', false)
    return
  }

  // Available, Reserved, or Pay-First Occupied (Repeat Order on same table)
  emit('select-table', {
    ...table,
    guest_count: table.status === 'occupied' ? (table.guest_count ?? guestCount.value) : guestCount.value,
  })
  emit('update:open', false)
}

async function handleQuickStatus(table: DiningTable, nextStatus: DiningTableStatus, successMsg: string) {
  if (processing.value) return
  processing.value = true
  try {
    await salesService.updateTableStatus(table.id, nextStatus)
    toast.success(successMsg)
    await fetchTables()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal memperbarui status meja.'))
  } finally {
    processing.value = false
  }
}

function startMove(table: DiningTable) {
  actionSourceTable.value = table
  actionMode.value = 'move'
}

function startMerge(table: DiningTable) {
  actionSourceTable.value = table
  actionMode.value = 'merge'
}

function cancelAction() {
  actionMode.value = 'select'
  actionSourceTable.value = null
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-3xl p-0 gap-0 overflow-hidden max-h-[88vh] flex flex-col">
      <DialogHeader class="px-5 pt-5 pb-4 pr-12 border-b bg-muted/20 shrink-0">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <DialogTitle class="text-base font-semibold flex items-center gap-2">
              <UtensilsCrossed class="w-4 h-4 text-primary" />
              <span>Denah Meja &amp; Open Bill</span>
            </DialogTitle>
            <DialogDescription class="text-xs mt-0.5">
              {{ stats.available }} tersedia · {{ stats.occupied }} terisi
              <template v-if="stats.cleaning > 0"> · {{ stats.cleaning }} dibersihkan</template>
            </DialogDescription>
          </div>

          <div class="flex items-center gap-2">
            <!-- Pax Stepper (for seating new guests) -->
            <div
              v-if="actionMode === 'select'"
              class="inline-flex items-center gap-1 rounded-lg border border-border/80 bg-background px-2 py-1"
              title="Jumlah tamu (Pax) untuk meja baru"
            >
              <Users class="w-3.5 h-3.5 text-muted-foreground mr-0.5" />
              <span class="text-[11px] font-medium text-muted-foreground">Pax</span>
              <button
                type="button"
                class="flex h-5 w-5 items-center justify-center rounded hover:bg-muted text-foreground disabled:opacity-40"
                :disabled="guestCount <= 1"
                @click="adjustGuestCount(-1)"
              >
                <Minus class="w-3 h-3" />
              </button>
              <span class="w-5 text-center text-xs font-semibold tabular-nums">{{ guestCount }}</span>
              <button
                type="button"
                class="flex h-5 w-5 items-center justify-center rounded hover:bg-muted text-foreground disabled:opacity-40"
                :disabled="guestCount >= 30"
                @click="adjustGuestCount(1)"
              >
                <Plus class="w-3 h-3" />
              </button>
            </div>

            <Button variant="outline" size="sm" class="h-8 text-xs gap-1.5" :disabled="loading" @click="fetchTables">
              <RefreshCw class="w-3.5 h-3.5" :class="{ 'animate-spin': loading }" />
              Refresh
            </Button>
          </div>
        </div>

        <!-- Action Mode Banner -->
        <div
          v-if="actionMode !== 'select' && actionSourceTable"
          class="mt-3 flex items-center justify-between gap-2 rounded-xl border border-primary/40 bg-primary/10 px-3 py-2 text-xs text-primary"
        >
          <span class="font-medium">
            <template v-if="actionMode === 'move'">
              Pindah Meja <strong>{{ actionSourceTable.code }}</strong>: pilih meja <strong>Tersedia</strong> tujuan (tiket KDS aktif otomatis ikut berpindah).
            </template>
            <template v-else>
              Gabung Meja <strong>{{ actionSourceTable.code }}</strong>: pilih meja <strong>Open Bill</strong> tujuan.
            </template>
          </span>
          <Button size="sm" variant="ghost" class="h-6 px-2 text-xs shrink-0" @click="cancelAction">
            Batal
          </Button>
        </div>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto p-5 space-y-4 min-h-0">
        <!-- Area Tabs -->
        <div v-if="areas.length > 0" class="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            class="rounded-full border px-3 py-1 text-xs font-medium transition"
            :class="
              activeAreaId === 'all'
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-card text-muted-foreground hover:text-foreground'
            "
            @click="activeAreaId = 'all'"
          >
            Semua
          </button>
          <button
            v-for="area in areas"
            :key="area.id"
            type="button"
            class="rounded-full border px-3 py-1 text-xs font-medium transition"
            :class="
              activeAreaId === area.id
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-card text-muted-foreground hover:text-foreground'
            "
            @click="activeAreaId = area.id"
          >
            {{ area.name }}
          </button>
        </div>

        <div v-if="loading" class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          <Skeleton v-for="n in 8" :key="n" class="h-32 rounded-2xl" />
        </div>

        <div
          v-else-if="filteredTables.length === 0"
          class="rounded-2xl border border-dashed py-12 text-center text-xs text-muted-foreground"
        >
          Belum ada meja aktif pada cabang ini. Tambahkan meja melalui menu Penjualan → Denah &amp; Meja.
        </div>

        <div v-else class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          <div
            v-for="table in filteredTables"
            :key="table.id"
            class="group relative flex flex-col justify-between rounded-2xl border p-3.5 transition-all cursor-pointer"
            :class="[
              selectedTableId === table.id ? 'ring-2 ring-primary' : '',
              cardColorClasses(table),
              actionMode === 'move' && table.status !== 'available' ? 'opacity-40 cursor-not-allowed' : '',
              actionMode === 'merge' && (!isOpenBillOccupied(table) || table.id === actionSourceTable?.id)
                ? 'opacity-40 cursor-not-allowed'
                : '',
            ]"
            @click="handleTableClick(table)"
          >
            <div class="flex items-start justify-between gap-1.5">
              <div class="min-w-0">
                <p class="text-sm font-bold text-foreground truncate tabular-nums">{{ table.code }}</p>
                <p class="text-[11px] text-muted-foreground truncate">{{ table.name }}</p>
              </div>
              <Badge
                variant="outline"
                class="h-4 px-1.5 text-[9px] font-semibold shrink-0"
                :class="statusBadgeClasses(table)"
              >
                {{ statusBadgeLabel(table) }}
              </Badge>
            </div>

            <div class="mt-2.5 space-y-1 text-[11px]">
              <div class="flex items-center gap-1 text-muted-foreground">
                <Users class="w-3 h-3 shrink-0" />
                <span>
                  {{
                    table.status === 'occupied' && table.guest_count
                      ? `${table.guest_count}/${table.capacity} pax`
                      : `${table.capacity} kursi`
                  }}
                </span>
              </div>

              <p v-if="table.active_transaction" class="font-bold text-foreground tabular-nums text-xs">
                {{ formatRupiah(table.active_transaction.grand_total) }}
              </p>
              <p v-else-if="isPayFirstOccupied(table)" class="text-[10px] text-sky-700 dark:text-sky-300 font-medium">
                Klik untuk tambah pesanan
              </p>

              <!-- Upcoming Reservation Pill -->
              <div v-if="table.upcoming_reservation" class="pt-0.5">
                <span
                  class="inline-flex max-w-full items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300 tabular-nums"
                  :title="`${table.upcoming_reservation.reservation_code} — ${table.upcoming_reservation.guest_name} (${table.upcoming_reservation.guest_count} pax)`"
                >
                  <span class="truncate">
                    RSV {{ new Date(table.upcoming_reservation.reserved_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) }} · {{ table.upcoming_reservation.guest_count }} pax
                  </span>
                </span>
              </div>

              <!-- Live KDS Status Pill -->
              <div v-if="kdsBadgeText(table)" class="pt-0.5">
                <span
                  class="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold"
                  :class="kdsBadgeClasses(table)"
                >
                  <ChefHat class="w-3 h-3 shrink-0" />
                  <span class="truncate">{{ kdsBadgeText(table) }}</span>
                </span>
              </div>
            </div>

            <!-- Quick Actions Footer -->
            <!-- 1. Open Bill Occupied: Move & Merge -->
            <div
              v-if="actionMode === 'select' && isOpenBillOccupied(table)"
              class="mt-2.5 pt-2 border-t border-amber-500/20 flex items-center gap-1"
              @click.stop
            >
              <Button
                type="button"
                variant="ghost"
                size="sm"
                class="h-6 flex-1 px-1.5 text-[10px] gap-1"
                title="Pindahkan ke meja kosong"
                :disabled="processing"
                @click="startMove(table)"
              >
                <ArrowRightLeft class="w-3 h-3" />
                Pindah
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                class="h-6 flex-1 px-1.5 text-[10px] gap-1"
                title="Gabungkan dengan meja Open Bill lain"
                :disabled="processing"
                @click="startMerge(table)"
              >
                <Combine class="w-3 h-3" />
                Gabung
              </Button>
            </div>

            <!-- 2. Pay-First Occupied (Paid): Move & Clear Table -->
            <div
              v-else-if="actionMode === 'select' && isPayFirstOccupied(table)"
              class="mt-2.5 pt-2 border-t border-sky-500/20 flex items-center gap-1"
              @click.stop
            >
              <Button
                type="button"
                variant="ghost"
                size="sm"
                class="h-6 flex-1 px-1.5 text-[10px] gap-1"
                title="Pindahkan tamu & tiket KDS ke meja kosong"
                :disabled="processing"
                @click="startMove(table)"
              >
                <ArrowRightLeft class="w-3 h-3" />
                Pindah
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                class="h-6 flex-1 px-1.5 text-[10px] gap-1 text-muted-foreground hover:text-foreground"
                title="Tamu sudah selesai, kosongkan meja"
                :disabled="processing"
                @click="handleQuickStatus(table, 'available', `Meja ${table.code} dikosongkan dan siap digunakan.`)"
              >
                <LogOut class="w-3 h-3" />
                Kosongkan
              </Button>
            </div>

            <!-- 3. Cleaning Table: Mark Ready -->
            <div
              v-else-if="actionMode === 'select' && table.status === 'cleaning'"
              class="mt-2.5 pt-2 border-t border-purple-500/20 flex items-center"
              @click.stop
            >
              <Button
                type="button"
                variant="ghost"
                size="sm"
                class="h-6 w-full px-2 text-[10px] gap-1 text-purple-800 dark:text-purple-300 hover:bg-purple-500/15"
                :disabled="processing"
                @click="handleQuickStatus(table, 'available', `Meja ${table.code} selesai dibersihkan dan tersedia.`)"
              >
                <Sparkles class="w-3 h-3" />
                <CheckCircle2 class="w-3 h-3 hidden" />
                Selesai Bersih
              </Button>
            </div>
          </div>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
