<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useColorMode } from '@vueuse/core'
import { useLoadingStore } from '@/core/stores/loading.store'
import { useMerchantStore } from '@/core/stores/merchant.store'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Ban,
  Building2,
  CheckCheck,
  History,
  LayoutGrid,
  ListChecks,
  Maximize2,
  Minimize2,
  Monitor,
  Moon,
  RefreshCw,
  Settings2,
  Sun,
  Timer,
  Volume2,
  VolumeX,
} from '@lucide/vue'
import { toast } from 'vue-sonner'
import { salesService } from '../../services/sales.service'
import Quick86Dialog from '../../components/Quick86Dialog.vue'
import KdsTicketCard from './components/KdsTicketCard.vue'
import KdsHistoryDialog from './components/KdsHistoryDialog.vue'
import KdsStationDialog from './components/KdsStationDialog.vue'
import MerchantLogo from '@/components/MerchantLogo.vue'
import PoweredByJeevan from '@/components/PoweredByJeevan.vue'
import type {
  KdsHistoryMetrics,
  KitchenStation,
  KitchenTicket,
  PosBranchOption,
  PosCategoryOption,
  SalesOrderType,
} from '../../types/sales.types'
import { extractApiError } from '../../utils/format'

const router = useRouter()
const loadingStore = useLoadingStore()
const merchantStore = useMerchantStore()
const colorMode = useColorMode({ disableTransition: false })
const isDarkMode = computed(() => colorMode.value === 'dark')

const loading = ref(true)
const refreshing = ref(false)
const branches = ref<PosBranchOption[]>([])
const categories = ref<PosCategoryOption[]>([])
const selectedBranchId = ref<number | null>(null)
const stations = ref<KitchenStation[]>([])
const selectedStationId = ref<number | null>(null)
const statusFilter = ref<'all' | 'pending' | 'preparing' | 'ready'>('all')
const orderTypeFilter = ref<'all' | SalesOrderType>('all')
const tickets = ref<KitchenTicket[]>([])
const metrics = ref<KdsHistoryMetrics>({
  served_today_count: 0,
  avg_prep_minutes: null,
  on_time_rate: null,
})

const autoRefresh = ref(true)
const soundEnabled = ref(true)
const compactMode = ref(false)
const showAllDaySummary = ref(false)
const isFullscreen = ref(false)
const nowTick = ref(Date.now())
const updatingTicketId = ref<number | null>(null)

// Dialog states
const stationDialogOpen = ref(false)
const historyDialogOpen = ref(false)
const quick86DialogOpen = ref(false)

// Track previously seen ticket IDs for gentle incoming chime
const seenTicketIds = ref<Set<number>>(new Set())
const hasInitializedTickets = ref(false)

let pollTimer: ReturnType<typeof setInterval> | null = null
let clockTimer: ReturnType<typeof setInterval> | null = null

const liveClock = computed(() => {
  return new Date(nowTick.value).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  })
})

const counts = computed(() => ({
  all: tickets.value.length,
  pending: tickets.value.filter((t) => t.status === 'pending').length,
  preparing: tickets.value.filter((t) => t.status === 'preparing').length,
  ready: tickets.value.filter((t) => t.status === 'ready').length,
}))

const filteredTickets = computed(() => {
  return tickets.value.filter((t) => {
    if (statusFilter.value !== 'all' && t.status !== statusFilter.value) return false
    if (orderTypeFilter.value !== 'all' && t.order_type !== orderTypeFilter.value) return false
    return true
  })
})

// All-Day Summary: aggregate active item quantities across pending + preparing tickets
const allDaySummary = computed(() => {
  const map = new Map<string, { name: string; variant: string | null; qty: number }>()
  for (const ticket of tickets.value) {
    if (ticket.status === 'ready' || ticket.status === 'served' || ticket.status === 'voided') continue
    for (const item of ticket.items) {
      if (item.status === 'voided') continue
      const key = `${item.item_name}||${item.variant_name ?? ''}`
      const existing = map.get(key)
      if (existing) {
        existing.qty = Math.round((existing.qty + item.quantity) * 100) / 100
      } else {
        map.set(key, {
          name: item.item_name,
          variant: item.variant_name,
          qty: item.quantity,
        })
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name))
})

function playNewTicketChime() {
  if (!soundEnabled.value || typeof window === 'undefined') return
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const playNote = (freq: number, startOffset: number, duration: number) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset)
      gain.gain.setValueAtTime(0.001, ctx.currentTime + startOffset)
      gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + startOffset + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffset + duration)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(ctx.currentTime + startOffset)
      osc.stop(ctx.currentTime + startOffset + duration)
    }
    playNote(660, 0, 0.18)
    playNote(880, 0.14, 0.28)
    setTimeout(() => void ctx.close(), 600)
  } catch {
    // Ignore autoplay restriction silently
  }
}

function syncTicketNotifications(newList: KitchenTicket[]) {
  if (!hasInitializedTickets.value) {
    seenTicketIds.value = new Set(newList.map((t) => t.id))
    hasInitializedTickets.value = true
    return
  }
  let hasIncoming = false
  for (const tk of newList) {
    if (!seenTicketIds.value.has(tk.id) && tk.status === 'pending') {
      hasIncoming = true
    }
    seenTicketIds.value.add(tk.id)
  }
  if (hasIncoming) {
    playNewTicketChime()
  }
}

async function loadMetricsOnly() {
  if (!selectedBranchId.value) return
  try {
    const res = await salesService.getKdsHistory({
      branch_id: selectedBranchId.value,
      station_id: selectedStationId.value,
      window_minutes: 60,
      limit: 1,
    })
    metrics.value = res.metrics
  } catch {
    // Non-critical metric refresh
  }
}

async function loadStationsAndTickets(silent = false) {
  if (!selectedBranchId.value) return
  if (silent) {
    refreshing.value = true
  } else {
    loading.value = true
    hasInitializedTickets.value = false
  }
  try {
    const [stList, tkList] = await Promise.all([
      salesService.getKdsStations(selectedBranchId.value),
      salesService.getKdsTickets({
        branch_id: selectedBranchId.value,
        station_id: selectedStationId.value,
      }),
    ])
    stations.value = stList
    tickets.value = tkList
    syncTicketNotifications(tkList)
    void loadMetricsOnly()
  } catch (err) {
    if (!silent) toast.error(extractApiError(err, 'Gagal memuat Kitchen Display.'))
  } finally {
    loading.value = false
    refreshing.value = false
  }
}

async function loadTicketsOnly(silent = false) {
  if (!selectedBranchId.value) return
  if (silent) refreshing.value = true
  try {
    const tkList = await salesService.getKdsTickets({
      branch_id: selectedBranchId.value,
      station_id: selectedStationId.value,
    })
    tickets.value = tkList
    syncTicketNotifications(tkList)
  } catch (err) {
    if (!silent) toast.error(extractApiError(err, 'Gagal memuat tiket dapur.'))
  } finally {
    refreshing.value = false
  }
}

async function handleQuickRecall(ticket: KitchenTicket) {
  try {
    await salesService.recallKdsTicket(ticket.id, 'ready')
    toast.success(`Tiket ${ticket.queue_number || ticket.ticket_number} dikembalikan ke papan KDS.`)
    await loadTicketsOnly(true)
    void loadMetricsOnly()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal melakukan recall tiket.'))
  }
}

async function handleAdvance(ticket: KitchenTicket) {
  const nextStatus: 'preparing' | 'ready' | 'served' =
    ticket.status === 'pending' ? 'preparing' : ticket.status === 'preparing' ? 'ready' : 'served'
  updatingTicketId.value = ticket.id
  try {
    await salesService.updateKdsTicketStatus(ticket.id, nextStatus)
    await loadTicketsOnly(true)
    if (nextStatus === 'served') {
      void loadMetricsOnly()
      const label = ticket.queue_number || ticket.ticket_number
      toast.success(`Tiket ${label} selesai disajikan`, {
        description: 'Salah tekan? Klik Undo untuk mengembalikan ke papan KDS.',
        duration: 6000,
        action: {
          label: 'Undo / Recall',
          onClick: () => {
            void handleQuickRecall(ticket)
          },
        },
      })
    }
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal memperbarui status tiket.'))
  } finally {
    updatingTicketId.value = null
  }
}

async function handleStepBack(ticket: KitchenTicket, target: 'pending' | 'preparing') {
  updatingTicketId.value = ticket.id
  try {
    await salesService.updateKdsTicketStatus(ticket.id, target)
    await loadTicketsOnly(true)
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal mengembalikan status tiket.'))
  } finally {
    updatingTicketId.value = null
  }
}

function openQueueDisplay() {
  const route = router.resolve({
    name: 'sales.queue_display',
    query: selectedBranchId.value ? { branch_id: String(selectedBranchId.value) } : undefined,
  })
  window.open(route.href, '_blank', 'noopener,noreferrer')
}

async function toggleFullscreen() {
  if (typeof document === 'undefined') return
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen()
      isFullscreen.value = true
    } else {
      await document.exitFullscreen()
      isFullscreen.value = false
    }
  } catch {
    // Ignore if browser rejects fullscreen
  }
}

function handleFullscreenChange() {
  isFullscreen.value = Boolean(document.fullscreenElement)
}

watch(selectedBranchId, () => {
  selectedStationId.value = null
  void loadStationsAndTickets()
})

watch(selectedStationId, () => {
  void loadTicketsOnly()
  void loadMetricsOnly()
})

onMounted(async () => {
  loadingStore.hide()
  document.addEventListener('fullscreenchange', handleFullscreenChange)
  try {
    const opts = await salesService.getPosOptions()
    branches.value = opts.branches
    categories.value = opts.categories
    if (opts.branches.length > 0) {
      selectedBranchId.value = opts.branches[0]!.id
    } else {
      loading.value = false
    }
  } catch {
    loading.value = false
  }

  pollTimer = setInterval(() => {
    if (autoRefresh.value && !document.hidden && selectedBranchId.value) {
      void loadTicketsOnly(true)
    }
  }, 8000)

  clockTimer = setInterval(() => {
    nowTick.value = Date.now()
  }, 1000)
})

onUnmounted(() => {
  document.removeEventListener('fullscreenchange', handleFullscreenChange)
  if (pollTimer) clearInterval(pollTimer)
  if (clockTimer) clearInterval(clockTimer)
})
</script>

<template>
  <div class="relative h-screen w-screen flex flex-col bg-zinc-100/80 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-hidden select-none">
    <!-- Clean 3-Zone Header -->
    <header class="h-16 px-5 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md flex items-center justify-between gap-4 shrink-0 z-10">
      <!-- Left: Brand, Badge & Branch Selector -->
      <div class="flex items-center gap-3 min-w-0">
        <div class="flex items-center gap-2.5 min-w-0">
          <MerchantLogo
            :src="merchantStore.merchant?.logo"
            :name="merchantStore.merchant?.name"
            size="md"
            class="rounded-xl"
          />
          <div class="flex flex-col justify-center min-w-0">
            <h1 class="text-[15px] font-semibold tracking-tight leading-tight text-zinc-950 dark:text-zinc-50 truncate max-w-[180px] sm:max-w-[240px]">
              {{ merchantStore.merchant?.name || 'Kitchen Display' }}
            </h1>
            <div class="flex items-center gap-1.5 mt-0.5 text-[11px] font-medium leading-none text-zinc-500 dark:text-zinc-400">
              <span>Kitchen Display</span>
              <span class="text-zinc-300 dark:text-zinc-700" aria-hidden="true">·</span>
              <span class="tabular-nums">{{ liveClock }}</span>
            </div>
          </div>
        </div>

        <div class="h-6 w-px bg-zinc-200 dark:bg-zinc-800 hidden md:block mx-1" />

        <Select
          v-if="branches.length > 0"
          :model-value="selectedBranchId ? String(selectedBranchId) : ''"
          @update:model-value="(val) => (selectedBranchId = Number(val))"
        >
          <SelectTrigger class="h-9 w-[160px] sm:w-[185px] rounded-xl text-xs font-medium bg-zinc-100/80 dark:bg-zinc-800/80 border-0 shadow-none focus:ring-1 focus:ring-primary/30">
            <Building2 class="w-3.5 h-3.5 mr-1.5 text-zinc-500 shrink-0" />
            <SelectValue placeholder="Pilih Cabang" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="b in branches" :key="b.id" :value="String(b.id)">
              {{ b.name }}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      <!-- Center: Segmented Status Filter -->
      <nav
        aria-label="Filter status tiket"
        class="hidden xl:inline-flex items-center gap-1 rounded-xl bg-zinc-100 dark:bg-zinc-800/80 p-1"
      >
        <button
          type="button"
          class="rounded-lg px-3 py-1.5 text-xs font-medium transition-all flex items-center gap-1.5"
          :class="
            statusFilter === 'all'
              ? 'bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-50 shadow-2xs'
              : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
          "
          @click="statusFilter = 'all'"
        >
          <span>Semua</span>
          <span class="tabular-nums text-[11px] opacity-70">{{ counts.all }}</span>
        </button>

        <button
          type="button"
          class="rounded-lg px-3 py-1.5 text-xs font-medium transition-all flex items-center gap-1.5"
          :class="
            statusFilter === 'pending'
              ? 'bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-50 shadow-2xs'
              : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
          "
          @click="statusFilter = 'pending'"
        >
          <span class="h-1.5 w-1.5 rounded-full bg-zinc-400" />
          <span>Antri</span>
          <span class="tabular-nums text-[11px] opacity-70">{{ counts.pending }}</span>
        </button>

        <button
          type="button"
          class="rounded-lg px-3 py-1.5 text-xs font-medium transition-all flex items-center gap-1.5"
          :class="
            statusFilter === 'preparing'
              ? 'bg-white dark:bg-zinc-900 text-amber-700 dark:text-amber-300 shadow-2xs'
              : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
          "
          @click="statusFilter = 'preparing'"
        >
          <span class="h-1.5 w-1.5 rounded-full bg-amber-500" />
          <span>Dimasak</span>
          <span class="tabular-nums text-[11px] opacity-70">{{ counts.preparing }}</span>
        </button>

        <button
          type="button"
          class="rounded-lg px-3 py-1.5 text-xs font-medium transition-all flex items-center gap-1.5"
          :class="
            statusFilter === 'ready'
              ? 'bg-white dark:bg-zinc-900 text-emerald-700 dark:text-emerald-300 shadow-2xs'
              : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
          "
          @click="statusFilter = 'ready'"
        >
          <span class="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          <span>Siap Saji</span>
          <span class="tabular-nums text-[11px] opacity-70">{{ counts.ready }}</span>
        </button>
      </nav>

      <!-- Right: Key Actions + Calm Utility Icons -->
      <div class="flex items-center gap-2 shrink-0">
        <Button
          variant="ghost"
          size="sm"
          class="h-9 rounded-xl text-xs font-medium gap-1.5 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 hidden md:inline-flex"
          title="Buka Layar Antrian Pelanggan di tab baru"
          @click="openQueueDisplay"
        >
          <Monitor class="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <span class="hidden lg:inline">Antrian</span>
        </Button>

        <Button
          variant="ghost"
          size="sm"
          class="h-9 rounded-xl text-xs font-medium gap-1.5 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          title="Riwayat & Recall Tiket"
          @click="historyDialogOpen = true"
        >
          <History class="w-4 h-4 text-zinc-500" />
          <span class="hidden lg:inline">Riwayat</span>
        </Button>

        <Button
          variant="ghost"
          size="sm"
          class="h-9 rounded-xl text-xs font-medium gap-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10"
          title="Tandai Menu Habis (Quick 86)"
          @click="quick86DialogOpen = true"
        >
          <Ban class="w-4 h-4" />
          <span class="hidden lg:inline">Menu 86</span>
        </Button>

        <div class="h-5 w-px bg-zinc-200 dark:bg-zinc-800 mx-0.5" />

        <div class="flex items-center gap-0.5">
          <Button
            variant="ghost"
            size="icon"
            class="h-9 w-9 rounded-xl text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
            title="Kelola Station Dapur"
            @click="stationDialogOpen = true"
          >
            <Settings2 class="w-4 h-4" />
          </Button>

          <Button
            variant="ghost"
            size="icon"
            class="h-9 w-9 rounded-xl text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
            :title="soundEnabled ? 'Matikan suara notifikasi' : 'Aktifkan suara notifikasi'"
            @click="soundEnabled = !soundEnabled"
          >
            <Volume2 v-if="soundEnabled" class="w-4 h-4 text-primary" />
            <VolumeX v-else class="w-4 h-4" />
          </Button>

          <Button
            variant="ghost"
            size="icon"
            class="h-9 w-9 rounded-xl text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
            title="Muat ulang tiket"
            @click="loadTicketsOnly(true)"
          >
            <RefreshCw class="w-4 h-4" :class="{ 'animate-spin': refreshing }" />
          </Button>

          <Button
            variant="ghost"
            size="icon"
            class="h-9 w-9 rounded-xl text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hidden sm:inline-flex"
            :title="isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'"
            @click="toggleFullscreen"
          >
            <Minimize2 v-if="isFullscreen" class="w-4 h-4" />
            <Maximize2 v-else class="w-4 h-4" />
          </Button>

          <Button
            variant="ghost"
            size="icon"
            class="h-9 w-9 rounded-xl text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
            title="Ubah Tema"
            @click="colorMode = isDarkMode ? 'light' : 'dark'"
          >
            <Sun v-if="isDarkMode" class="w-4 h-4" />
            <Moon v-else class="w-4 h-4" />
          </Button>
        </div>
      </div>
    </header>

    <!-- Airy Secondary Filter Bar -->
    <div class="px-5 py-2.5 border-b border-zinc-200/70 dark:border-zinc-800/70 bg-white/70 dark:bg-zinc-900/60 flex flex-wrap items-center justify-between gap-3 shrink-0">
      <!-- Left: Station Tabs & Order Type -->
      <div class="flex flex-wrap items-center gap-3">
        <div class="inline-flex items-center gap-1 rounded-xl bg-zinc-100/90 dark:bg-zinc-800/70 p-1">
          <button
            type="button"
            class="rounded-lg px-3 py-1 text-xs font-medium transition-all"
            :class="
              selectedStationId === null
                ? 'bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-50 shadow-2xs'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
            "
            @click="selectedStationId = null"
          >
            Semua Station
          </button>
          <button
            v-for="st in stations"
            :key="st.id"
            type="button"
            class="rounded-lg px-3 py-1 text-xs font-medium transition-all"
            :class="
              selectedStationId === st.id
                ? 'bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-50 shadow-2xs'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
            "
            @click="selectedStationId = st.id"
          >
            {{ st.name }}
          </button>
        </div>

        <div class="inline-flex items-center gap-0.5 text-xs">
          <button
            v-for="opt in [
              { value: 'all', label: 'Semua' },
              { value: 'dine_in', label: 'Dine-in' },
              { value: 'takeaway', label: 'Takeaway' },
              { value: 'delivery', label: 'Delivery' },
            ]"
            :key="opt.value"
            type="button"
            class="rounded-lg px-2.5 py-1 font-medium transition-colors"
            :class="
              orderTypeFilter === opt.value
                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            "
            @click="orderTypeFilter = opt.value as 'all' | SalesOrderType"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <!-- Right: Prep Metric, All-Day Summary & Density -->
      <div class="flex items-center gap-2.5">
        <div
          v-if="metrics.avg_prep_minutes !== null"
          class="hidden sm:inline-flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 pr-1"
        >
          <Timer class="w-3.5 h-3.5 text-primary" />
          <span>Rata-rata masak</span>
          <span class="font-semibold text-zinc-800 dark:text-zinc-200 tabular-nums">
            {{ metrics.avg_prep_minutes }} mnt
          </span>
        </div>

        <Button
          type="button"
          :variant="showAllDaySummary ? 'default' : 'outline'"
          size="sm"
          class="h-8 rounded-xl text-xs font-medium gap-1.5 border-zinc-200 dark:border-zinc-700 shadow-none"
          @click="showAllDaySummary = !showAllDaySummary"
        >
          <ListChecks class="w-3.5 h-3.5" />
          <span>Rekap Menu</span>
          <span
            v-if="allDaySummary.length > 0"
            class="rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums leading-none"
            :class="
              showAllDaySummary
                ? 'bg-white/20 text-white'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200'
            "
          >
            {{ allDaySummary.length }}
          </span>
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          class="h-8 rounded-xl text-xs font-medium gap-1.5 text-zinc-600 dark:text-zinc-300 hidden sm:inline-flex"
          :title="compactMode ? 'Ubah ke tampilan lega' : 'Ubah ke tampilan padat'"
          @click="compactMode = !compactMode"
        >
          <LayoutGrid class="w-3.5 h-3.5" />
          <span>{{ compactMode ? 'Padat' : 'Lega' }}</span>
        </Button>
      </div>
    </div>

    <!-- Main Workspace -->
    <div class="flex-1 flex min-h-0 overflow-hidden">
      <!-- Ticket Board -->
      <main class="flex-1 overflow-y-auto p-5 min-h-0">
        <!-- Loading Skeleton -->
        <div
          v-if="loading"
          class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5"
        >
          <div
            v-for="n in 4"
            :key="n"
            class="h-64 rounded-2xl bg-white/70 dark:bg-zinc-900/70 ring-1 ring-black/[0.04] dark:ring-white/[0.06] animate-pulse"
          />
        </div>

        <!-- Empty State -->
        <div
          v-else-if="filteredTickets.length === 0"
          class="h-full flex flex-col items-center justify-center text-center gap-4 px-4"
        >
          <div class="h-14 w-14 rounded-2xl bg-white dark:bg-zinc-900 ring-1 ring-black/[0.06] dark:ring-white/[0.08] shadow-xs flex items-center justify-center text-emerald-600 dark:text-emerald-400">
            <CheckCheck class="w-7 h-7" />
          </div>
          <div class="space-y-1">
            <p class="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              {{ tickets.length === 0 ? 'Semua pesanan sudah selesai' : 'Tidak ada tiket pada filter ini' }}
            </p>
            <p class="text-sm text-zinc-500 dark:text-zinc-400 max-w-sm">
              {{
                tickets.length === 0
                  ? 'Pesanan baru dari Kasir POS atau Open Bill meja akan muncul otomatis di sini.'
                  : 'Coba ubah filter status, station, atau tipe pesanan di bagian atas.'
              }}
            </p>
          </div>
          <div class="flex items-center gap-2 pt-1">
            <Button
              v-if="statusFilter !== 'all' || orderTypeFilter !== 'all'"
              variant="outline"
              size="sm"
              class="h-9 rounded-xl text-xs font-medium"
              @click="statusFilter = 'all'; orderTypeFilter = 'all'"
            >
              Reset Filter
            </Button>
            <Button
              variant="outline"
              size="sm"
              class="h-9 rounded-xl text-xs font-medium gap-1.5 bg-white dark:bg-zinc-900"
              @click="historyDialogOpen = true"
            >
              <History class="w-3.5 h-3.5" />
              Riwayat & Recall
            </Button>
          </div>
        </div>

        <!-- Active Ticket Grid -->
        <div
          v-else
          class="grid items-start"
          :class="
            compactMode
              ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3.5'
              : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5'
          "
        >
          <KdsTicketCard
            v-for="ticket in filteredTickets"
            :key="ticket.id"
            :ticket="ticket"
            :now-tick="nowTick"
            :busy="updatingTicketId === ticket.id"
            :compact="compactMode"
            @advance="handleAdvance"
            @step-back="handleStepBack"
          />
        </div>
      </main>

      <!-- Collapsible All-Day Summary Panel -->
      <aside
        v-if="showAllDaySummary"
        class="w-72 border-l border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-900 flex flex-col shrink-0 overflow-hidden"
      >
        <div class="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
          <p class="text-sm font-semibold text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
            <ListChecks class="w-4 h-4 text-primary" />
            Rekap Menu Aktif
          </p>
          <p class="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Total porsi yang sedang antri & dimasak
          </p>
        </div>

        <div class="flex-1 overflow-y-auto p-4 space-y-2">
          <p
            v-if="allDaySummary.length === 0"
            class="py-10 text-center text-xs text-zinc-500 dark:text-zinc-400"
          >
            Belum ada porsi yang sedang dimasak.
          </p>
          <div
            v-for="row in allDaySummary"
            :key="`${row.name}-${row.variant ?? ''}`"
            class="flex items-center justify-between gap-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 px-3.5 py-2.5"
          >
            <div class="min-w-0">
              <p class="text-[13px] font-medium text-zinc-900 dark:text-zinc-100 truncate">
                {{ row.name }}
              </p>
              <p v-if="row.variant" class="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                {{ row.variant }}
              </p>
            </div>
            <span class="inline-flex h-7 min-w-9 items-center justify-center rounded-lg bg-primary/10 text-primary text-xs font-bold tabular-nums px-2 shrink-0">
              {{ row.qty }}×
            </span>
          </div>
        </div>
      </aside>
    </div>

    <!-- Floating Quiet Attribution Pill -->
    <PoweredByJeevan
      variant="pill"
      class="pointer-events-none absolute bottom-4 z-20 transition-[right] duration-200"
      :class="showAllDaySummary ? 'right-[308px]' : 'right-5'"
    />

    <!-- Modular Dialogs -->
    <KdsStationDialog
      v-model:open="stationDialogOpen"
      :branch-id="selectedBranchId"
      :stations="stations"
      :categories="categories"
      @changed="loadStationsAndTickets(true)"
    />

    <KdsHistoryDialog
      v-model:open="historyDialogOpen"
      :branch-id="selectedBranchId"
      :station-id="selectedStationId"
      @recalled="loadTicketsOnly(true); loadMetricsOnly()"
    />

    <Quick86Dialog
      v-model:open="quick86DialogOpen"
      :branch-id="selectedBranchId"
    />
  </div>
</template>
