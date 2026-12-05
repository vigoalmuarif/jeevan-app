<script setup lang="ts">
import { ref, watch } from 'vue'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  CheckCircle2,
  Clock,
  Flame,
  History,
  RefreshCw,
  RotateCcw,
  Timer,
  TrendingUp,
  UtensilsCrossed,
} from '@lucide/vue'
import { toast } from 'vue-sonner'
import { salesService } from '../../../services/sales.service'
import type { KdsHistoryMetrics, KitchenTicket } from '../../../types/sales.types'
import { extractApiError } from '../../../utils/format'

const props = defineProps<{
  open: boolean
  branchId: number | null
  stationId: number | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  recalled: [ticket: KitchenTicket]
}>()

const loading = ref(false)
const recallingId = ref<number | null>(null)
const windowMinutes = ref<number>(60)
const includeVoided = ref(false)
const tickets = ref<KitchenTicket[]>([])
const metrics = ref<KdsHistoryMetrics>({
  served_today_count: 0,
  avg_prep_minutes: null,
  on_time_rate: null,
})

const windowOptions = [
  { value: 30, label: '30 Menit' },
  { value: 60, label: '1 Jam' },
  { value: 180, label: '3 Jam' },
  { value: 0, label: 'Hari Ini' },
]

async function fetchHistory() {
  if (!props.branchId) return
  loading.value = true
  try {
    const res = await salesService.getKdsHistory({
      branch_id: props.branchId,
      station_id: props.stationId,
      window_minutes: windowMinutes.value,
      include_voided: includeVoided.value,
      limit: 60,
    })
    tickets.value = res.tickets
    metrics.value = res.metrics
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal memuat riwayat tiket KDS.'))
  } finally {
    loading.value = false
  }
}

async function handleRecall(ticket: KitchenTicket, targetStatus: 'ready' | 'preparing') {
  recallingId.value = ticket.id
  try {
    const res = await salesService.recallKdsTicket(ticket.id, targetStatus)
    toast.success(
      res.message ||
        `Tiket ${ticket.queue_number || ticket.ticket_number} dikembalikan ke ${targetStatus === 'ready' ? 'Siap Saji' : 'Dimasak'}.`,
    )
    emit('recalled', res.data)
    await fetchHistory()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal mengembalikan tiket.'))
  } finally {
    recallingId.value = null
  }
}

function formatTime(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
}

function prepDurationLabel(ticket: KitchenTicket): string | null {
  if (!ticket.sent_at) return null
  const finish = ticket.ready_at || ticket.served_at
  if (!finish) return null
  const mins = Math.max(0, Math.round((new Date(finish).getTime() - new Date(ticket.sent_at).getTime()) / 60000))
  return `${mins} mnt`
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) void fetchHistory()
  },
)

watch([windowMinutes, includeVoided], () => {
  if (props.open) void fetchHistory()
})
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-2xl p-0 gap-0 overflow-hidden flex flex-col max-h-[88vh]">
      <!-- Header -->
      <DialogHeader class="px-6 py-4 pr-11 border-b bg-zinc-50/60 dark:bg-zinc-900/60 shrink-0">
        <div class="flex items-center gap-3">
          <div class="h-9 w-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <History class="w-4.5 h-4.5" />
          </div>
          <div class="min-w-0">
            <DialogTitle class="text-base font-semibold tracking-tight leading-tight">
              Riwayat Tiket & Recall
            </DialogTitle>
            <DialogDescription class="text-xs mt-0.5">
              Kembalikan tiket yang tidak sengaja diselesaikan ke papan aktif KDS.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <!-- KPI Metrics Strip + Filter Bar -->
      <div class="px-6 py-4 border-b bg-background space-y-3.5 shrink-0">
        <div class="grid grid-cols-3 gap-3">
          <div class="rounded-xl bg-zinc-50 dark:bg-zinc-900/80 ring-1 ring-black/[0.05] dark:ring-white/[0.07] px-3.5 py-2.5">
            <p class="text-xs text-muted-foreground flex items-center gap-1.5">
              <CheckCircle2 class="w-3.5 h-3.5 text-emerald-500" />
              Selesai Hari Ini
            </p>
            <p class="text-xl font-bold tracking-tight tabular-nums mt-1 text-foreground">
              {{ metrics.served_today_count }}
            </p>
          </div>
          <div class="rounded-xl bg-zinc-50 dark:bg-zinc-900/80 ring-1 ring-black/[0.05] dark:ring-white/[0.07] px-3.5 py-2.5">
            <p class="text-xs text-muted-foreground flex items-center gap-1.5">
              <Timer class="w-3.5 h-3.5 text-primary" />
              Rata-rata Masak
            </p>
            <p class="text-xl font-bold tracking-tight tabular-nums mt-1 text-foreground">
              {{ metrics.avg_prep_minutes !== null ? `${metrics.avg_prep_minutes} mnt` : '—' }}
            </p>
          </div>
          <div class="rounded-xl bg-zinc-50 dark:bg-zinc-900/80 ring-1 ring-black/[0.05] dark:ring-white/[0.07] px-3.5 py-2.5">
            <p class="text-xs text-muted-foreground flex items-center gap-1.5">
              <TrendingUp class="w-3.5 h-3.5 text-amber-500" />
              Tepat Waktu (≤15m)
            </p>
            <p class="text-xl font-bold tracking-tight tabular-nums mt-1 text-foreground">
              {{ metrics.on_time_rate !== null ? `${metrics.on_time_rate}%` : '—' }}
            </p>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="inline-flex items-center rounded-xl bg-zinc-100 dark:bg-zinc-800/80 p-1">
            <button
              v-for="opt in windowOptions"
              :key="opt.value"
              type="button"
              class="rounded-lg px-3 py-1 text-xs font-medium transition-all"
              :class="
                windowMinutes === opt.value
                  ? 'bg-white dark:bg-zinc-900 text-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              "
              @click="windowMinutes = opt.value"
            >
              {{ opt.label }}
            </button>
          </div>

          <div class="flex items-center gap-3">
            <div class="flex items-center gap-2">
              <Switch id="kds-history-voided" v-model="includeVoided" />
              <Label for="kds-history-voided" class="text-xs text-muted-foreground cursor-pointer">
                Sertakan Dibatalkan
              </Label>
            </div>
            <Button variant="ghost" size="icon" class="h-8 w-8 rounded-lg" :disabled="loading" @click="fetchHistory">
              <RefreshCw class="w-3.5 h-3.5" :class="{ 'animate-spin': loading }" />
            </Button>
          </div>
        </div>
      </div>

      <!-- Scrollable Ticket List -->
      <div class="flex-1 overflow-y-auto min-h-0 px-6 py-4 space-y-2.5">
        <div v-if="loading && tickets.length === 0" class="py-12 text-center text-xs text-muted-foreground">
          Memuat riwayat tiket...
        </div>

        <div
          v-else-if="tickets.length === 0"
          class="py-12 flex flex-col items-center justify-center text-center text-muted-foreground gap-2"
        >
          <History class="w-8 h-8 opacity-30" />
          <p class="text-sm font-semibold text-foreground">Belum ada riwayat tiket</p>
          <p class="text-xs max-w-xs">
            Tiket yang sudah selesai disajikan akan muncul di sini dan dapat di-recall kapan saja.
          </p>
        </div>

        <div
          v-for="tk in tickets"
          :key="tk.id"
          class="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40"
          :class="{ 'opacity-60': tk.status === 'voided' }"
        >
          <div class="space-y-1.5 min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-sm font-bold tracking-tight tabular-nums text-foreground">
                {{ tk.queue_number || tk.ticket_number }}
              </span>
              <span
                v-if="tk.table_code"
                class="inline-flex items-center gap-1 rounded-md bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 text-[11px] font-semibold text-foreground"
              >
                <UtensilsCrossed class="w-3 h-3" />
                Meja {{ tk.table_code }}
              </span>
              <span
                v-if="tk.status === 'voided'"
                class="inline-flex items-center rounded-md bg-rose-50 dark:bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300"
              >
                Dibatalkan
              </span>
              <span
                v-else
                class="inline-flex items-center rounded-md bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-300"
              >
                Selesai {{ formatTime(tk.served_at) }}
              </span>
              <span
                v-if="prepDurationLabel(tk) && tk.status !== 'voided'"
                class="inline-flex items-center gap-1 text-xs tabular-nums text-muted-foreground"
              >
                <Clock class="w-3 h-3" />
                {{ prepDurationLabel(tk) }}
              </span>
              <span v-if="tk.station" class="text-xs text-muted-foreground">
                • {{ tk.station.name }}
              </span>
            </div>

            <div class="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span v-for="item in tk.items" :key="item.id" class="inline-flex items-center gap-1">
                <span class="font-semibold tabular-nums text-foreground">{{ item.quantity }}×</span>
                <span>{{ item.item_name }}</span>
              </span>
            </div>
          </div>

          <div v-if="tk.status === 'served'" class="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              class="h-8 rounded-lg text-xs font-medium gap-1.5"
              :disabled="recallingId === tk.id"
              @click="handleRecall(tk, 'preparing')"
            >
              <Flame class="w-3.5 h-3.5 text-amber-500" />
              Masak Ulang
            </Button>
            <Button
              type="button"
              size="sm"
              class="h-8 rounded-lg text-xs font-medium gap-1.5"
              :disabled="recallingId === tk.id"
              @click="handleRecall(tk, 'ready')"
            >
              <RotateCcw class="w-3.5 h-3.5" />
              Recall Siap
            </Button>
          </div>
        </div>
      </div>

      <!-- Full-Bleed Footer -->
      <div class="px-6 py-3.5 border-t bg-zinc-50/60 dark:bg-zinc-900/60 flex items-center justify-between gap-3 shrink-0">
        <p class="text-xs text-muted-foreground tabular-nums">
          Menampilkan {{ tickets.length }} tiket terakhir
        </p>
        <Button variant="outline" size="sm" class="h-8 rounded-lg text-xs font-medium" @click="emit('update:open', false)">
          Tutup
        </Button>
      </div>
    </DialogContent>
  </Dialog>
</template>
