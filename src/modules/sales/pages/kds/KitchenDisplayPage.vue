<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useColorMode } from '@vueuse/core'
import { useLoadingStore } from '@/core/stores/loading.store'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  ArrowLeft,
  Ban,
  BellRing,
  Bike,
  Building2,
  CheckCheck,
  ChefHat,
  Clock,
  Flame,
  Moon,
  Plus,
  RefreshCw,
  Settings2,
  Sun,
  Trash2,
  UtensilsCrossed,
} from '@lucide/vue'
import { toast } from 'vue-sonner'
import { salesService } from '../../services/sales.service'
import Quick86Dialog from '../../components/Quick86Dialog.vue'
import type {
  KitchenStation,
  KitchenTicket,
  PosBranchOption,
  PosCategoryOption,
} from '../../types/sales.types'
import { extractApiError } from '../../utils/format'

const router = useRouter()
const loadingStore = useLoadingStore()
const colorMode = useColorMode({ disableTransition: false })
const isDarkMode = computed(() => colorMode.value === 'dark')

const loading = ref(true)
const refreshing = ref(false)
const branches = ref<PosBranchOption[]>([])
const categories = ref<PosCategoryOption[]>([])
const selectedBranchId = ref<number | null>(null)
const stations = ref<KitchenStation[]>([])
const selectedStationId = ref<number | null>(null)
const tickets = ref<KitchenTicket[]>([])
const autoRefresh = ref(true)
const nowTick = ref(Date.now())
const updatingTicketId = ref<number | null>(null)

// Station management dialog
const stationDialogOpen = ref(false)
const quick86DialogOpen = ref(false)
const stationCode = ref('')
const stationName = ref('')
const stationIsDefault = ref(false)
const stationCategoryIds = ref<number[]>([])
const stationSubmitting = ref(false)

let pollTimer: ReturnType<typeof setInterval> | null = null
let clockTimer: ReturnType<typeof setInterval> | null = null

const counts = computed(() => ({
  pending: tickets.value.filter((t) => t.status === 'pending').length,
  preparing: tickets.value.filter((t) => t.status === 'preparing').length,
  ready: tickets.value.filter((t) => t.status === 'ready').length,
}))

function waitMinutes(sentAt: string | null): number {
  if (!sentAt) return 0
  const diff = Math.max(0, nowTick.value - new Date(sentAt).getTime())
  return Math.floor(diff / 60000)
}

function waitLabel(sentAt: string | null): string {
  const mins = waitMinutes(sentAt)
  if (mins < 1) return 'Baru masuk'
  return `${mins} mnt`
}

function headerTone(ticket: KitchenTicket): string {
  if (ticket.status === 'ready') {
    return 'bg-emerald-500/15 border-emerald-500/40 text-emerald-800 dark:text-emerald-300'
  }
  const mins = waitMinutes(ticket.sent_at)
  if (mins >= 20) {
    return 'bg-rose-500/15 border-rose-500/45 text-rose-800 dark:text-rose-300'
  }
  if (mins >= 10 || ticket.status === 'preparing') {
    return 'bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-300'
  }
  return 'bg-primary/10 border-primary/30 text-primary'
}

function nextActionFor(ticket: KitchenTicket): {
  status: 'preparing' | 'ready' | 'served'
  label: string
  variant: 'default' | 'secondary' | 'outline'
} {
  if (ticket.status === 'pending') {
    return { status: 'preparing', label: 'Mulai Masak', variant: 'default' }
  }
  if (ticket.status === 'preparing') {
    return { status: 'ready', label: 'Tandai Siap Saji', variant: 'default' }
  }
  return { status: 'served', label: 'Selesai / Diantar', variant: 'secondary' }
}

async function loadStationsAndTickets(silent = false) {
  if (!selectedBranchId.value) return
  if (silent) {
    refreshing.value = true
  } else {
    loading.value = true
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
    tickets.value = await salesService.getKdsTickets({
      branch_id: selectedBranchId.value,
      station_id: selectedStationId.value,
    })
  } catch (err) {
    if (!silent) toast.error(extractApiError(err, 'Gagal memuat tiket dapur.'))
  } finally {
    refreshing.value = false
  }
}

async function handleAdvance(ticket: KitchenTicket) {
  const next = nextActionFor(ticket)
  updatingTicketId.value = ticket.id
  try {
    await salesService.updateKdsTicketStatus(ticket.id, next.status)
    await loadTicketsOnly(true)
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal memperbarui status tiket.'))
  } finally {
    updatingTicketId.value = null
  }
}

function toggleStationCategory(catId: number) {
  if (stationCategoryIds.value.includes(catId)) {
    stationCategoryIds.value = stationCategoryIds.value.filter((id) => id !== catId)
  } else {
    stationCategoryIds.value = [...stationCategoryIds.value, catId]
  }
}

async function handleCreateStation() {
  if (!selectedBranchId.value || !stationCode.value.trim() || !stationName.value.trim()) return
  stationSubmitting.value = true
  try {
    const res = await salesService.createKdsStation({
      branch_id: selectedBranchId.value,
      code: stationCode.value.trim(),
      name: stationName.value.trim(),
      is_default: stationIsDefault.value,
      category_ids: stationCategoryIds.value,
    })
    toast.success(res.message || 'Station ditambahkan.')
    stationCode.value = ''
    stationName.value = ''
    stationIsDefault.value = false
    stationCategoryIds.value = []
    await loadStationsAndTickets(true)
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal menambah station.'))
  } finally {
    stationSubmitting.value = false
  }
}

async function handleDeleteStation(station: KitchenStation) {
  try {
    await salesService.deleteKdsStation(station.id)
    if (selectedStationId.value === station.id) selectedStationId.value = null
    toast.success(`Station ${station.name} dihapus.`)
    await loadStationsAndTickets(true)
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal menghapus station.'))
  }
}

watch(selectedBranchId, () => {
  selectedStationId.value = null
  void loadStationsAndTickets()
})

watch(selectedStationId, () => {
  void loadTicketsOnly()
})

onMounted(async () => {
  loadingStore.hide()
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
  }, 10000)

  clockTimer = setInterval(() => {
    nowTick.value = Date.now()
  }, 30000)
})

onUnmounted(() => {
  if (pollTimer) clearInterval(pollTimer)
  if (clockTimer) clearInterval(clockTimer)
})
</script>

<template>
  <div class="h-screen w-screen flex flex-col bg-muted/30 dark:bg-background overflow-hidden">
    <!-- Top Bar -->
    <header class="h-14 px-4 border-b bg-card flex items-center justify-between gap-3 shrink-0 shadow-2xs">
      <div class="flex items-center gap-3 min-w-0">
        <Button variant="ghost" size="icon" class="h-8 w-8 shrink-0" title="Kembali ke Dashboard" @click="router.push({ name: 'dashboard' })">
          <ArrowLeft class="w-4 h-4" />
        </Button>
        <div class="flex items-center gap-2 min-w-0">
          <div class="h-8 w-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <ChefHat class="w-4 h-4" />
          </div>
          <div class="min-w-0">
            <h1 class="text-sm font-bold leading-none truncate">Kitchen Display System (KDS)</h1>
            <p class="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-2">
              <span>{{ counts.pending }} antri</span>
              <span>·</span>
              <span>{{ counts.preparing }} dimasak</span>
              <span>·</span>
              <span class="text-emerald-600 dark:text-emerald-400 font-medium">{{ counts.ready }} siap saji</span>
            </p>
          </div>
        </div>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <Select
          v-if="branches.length > 0"
          :model-value="selectedBranchId ? String(selectedBranchId) : ''"
          @update:model-value="(val) => (selectedBranchId = Number(val))"
        >
          <SelectTrigger class="h-8 w-[180px] text-xs bg-background">
            <Building2 class="w-3.5 h-3.5 mr-1 text-muted-foreground" />
            <SelectValue placeholder="Pilih Cabang" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="b in branches" :key="b.id" :value="String(b.id)">
              {{ b.name }}
            </SelectItem>
          </SelectContent>
        </Select>

        <Button
          variant="outline"
          size="sm"
          class="h-8 text-xs gap-1.5 border-rose-500/35 text-rose-700 dark:text-rose-300 hover:bg-rose-500/10"
          @click="quick86DialogOpen = true"
        >
          <Ban class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">Menu Habis (86)</span>
        </Button>

        <Button variant="outline" size="sm" class="h-8 text-xs gap-1.5" @click="stationDialogOpen = true">
          <Settings2 class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">Station</span>
        </Button>

        <Button variant="outline" size="icon" class="h-8 w-8" title="Muat ulang tiket" @click="loadTicketsOnly(true)">
          <RefreshCw class="w-3.5 h-3.5" :class="{ 'animate-spin': refreshing }" />
        </Button>

        <Button
          variant="ghost"
          size="icon"
          class="h-8 w-8"
          @click="colorMode = isDarkMode ? 'light' : 'dark'"
        >
          <Sun v-if="isDarkMode" class="w-4 h-4" />
          <Moon v-else class="w-4 h-4" />
        </Button>
      </div>
    </header>

    <!-- Station Filter Bar -->
    <div class="px-4 py-2.5 border-b bg-card/60 flex flex-wrap items-center justify-between gap-2 shrink-0">
      <div class="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          class="rounded-full border px-3 py-1 text-xs font-medium transition"
          :class="
            selectedStationId === null
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-border bg-background text-muted-foreground hover:text-foreground'
          "
          @click="selectedStationId = null"
        >
          Semua Station
        </button>
        <button
          v-for="st in stations"
          :key="st.id"
          type="button"
          class="rounded-full border px-3 py-1 text-xs font-medium transition"
          :class="
            selectedStationId === st.id
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-border bg-background text-muted-foreground hover:text-foreground'
          "
          @click="selectedStationId = st.id"
        >
          {{ st.name }}
        </button>
      </div>

      <div class="flex items-center gap-2 text-xs text-muted-foreground">
        <Switch id="kds-autorefresh" v-model="autoRefresh" />
        <Label for="kds-autorefresh" class="text-xs cursor-pointer">Auto-refresh (10 dtk)</Label>
      </div>
    </div>

    <!-- Ticket Board -->
    <main class="flex-1 overflow-y-auto p-4 min-h-0">
      <div
        v-if="!loading && tickets.length === 0"
        class="h-full flex flex-col items-center justify-center text-center text-muted-foreground gap-3"
      >
        <div class="h-14 w-14 rounded-2xl bg-muted flex items-center justify-center">
          <CheckCheck class="w-7 h-7 opacity-50" />
        </div>
        <div>
          <p class="text-sm font-semibold text-foreground">Semua pesanan sudah beres!</p>
          <p class="text-xs mt-0.5">Pesanan baru dari Kasir POS / Open Bill meja akan muncul otomatis di sini.</p>
        </div>
      </div>

      <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 items-start">
        <div
          v-for="ticket in tickets"
          :key="ticket.id"
          class="rounded-2xl border bg-card shadow-xs overflow-hidden flex flex-col"
        >
          <!-- Ticket Header -->
          <div class="px-4 py-3 border-b space-y-1.5" :class="headerTone(ticket)">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="font-mono text-lg font-black leading-none">
                  {{ ticket.queue_number || ticket.ticket_number }}
                </span>
                <Badge v-if="ticket.table_code" variant="outline" class="h-5 px-1.5 text-[10px] font-bold bg-background/80">
                  <UtensilsCrossed class="w-2.5 h-2.5 mr-1" />
                  {{ ticket.table_code }}
                </Badge>
                <Badge
                  v-if="ticket.course_number && ticket.course_number > 1"
                  variant="outline"
                  class="h-5 px-1.5 text-[10px] font-bold bg-background/90 border-foreground/25"
                >
                  {{ ticket.course_number === 2 ? 'C2 · Utama' : 'C3 · Penutup' }}
                </Badge>
                <Badge
                  v-if="ticket.sales_channel"
                  variant="outline"
                  class="h-5 px-1.5 text-[10px] font-bold bg-background/90 border-foreground/25"
                >
                  <Bike class="w-2.5 h-2.5 mr-1" />
                  {{ ticket.sales_channel }}
                </Badge>
              </div>
              <span class="inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums">
                <Clock class="w-3 h-3" />
                {{ waitLabel(ticket.sent_at) }}
              </span>
            </div>

            <div class="flex items-center justify-between gap-2 text-[11px]">
              <span class="uppercase font-bold tracking-wide truncate">
                {{ ticket.order_type === 'dine_in' ? 'Dine-in' : ticket.order_type === 'takeaway' ? 'Takeaway' : ticket.order_type === 'delivery' ? 'Delivery' : ticket.order_type }}
                <span v-if="ticket.station"> · {{ ticket.station.name }}</span>
              </span>
              <span
                v-if="ticket.channel_order_ref"
                class="font-mono font-bold bg-background/85 px-1.5 py-0.5 rounded text-[10px] shrink-0"
              >
                {{ ticket.channel_order_ref }}
              </span>
              <span v-else-if="ticket.customer_name" class="truncate opacity-85">{{ ticket.customer_name }}</span>
            </div>
          </div>

          <!-- Items -->
          <div class="p-4 space-y-2.5 flex-1">
            <div
              v-for="item in ticket.items"
              :key="item.id"
              class="space-y-1 pb-2 border-b border-dashed last:border-b-0 last:pb-0"
            >
              <div class="flex items-start gap-2 text-sm font-semibold leading-snug">
                <span class="inline-flex h-5 min-w-6 items-center justify-center rounded bg-muted px-1.5 font-mono text-xs font-bold tabular-nums shrink-0">
                  {{ item.quantity }}×
                </span>
                <span class="text-foreground">
                  {{ item.item_name }}
                  <span v-if="item.variant_name" class="text-muted-foreground font-normal">({{ item.variant_name }})</span>
                </span>
              </div>
              <div v-if="item.modifiers.length > 0" class="pl-8 flex flex-wrap gap-1">
                <span
                  v-for="(mod, idx) in item.modifiers"
                  :key="idx"
                  class="inline-flex rounded bg-muted/70 px-1.5 py-0.5 text-[11px] font-medium text-foreground/85"
                >
                  + {{ mod.name }}
                </span>
              </div>
              <p v-if="item.notes" class="ml-8 rounded bg-amber-500/12 border border-amber-500/30 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                NOTE: {{ item.notes }}
              </p>
            </div>

            <p v-if="ticket.notes" class="rounded-lg bg-muted/60 px-2.5 py-1.5 text-xs font-medium text-foreground">
              Catatan Order: {{ ticket.notes }}
            </p>
          </div>

          <!-- Action Footer -->
          <div class="px-4 py-3 border-t bg-muted/20">
            <Button
              type="button"
              :variant="nextActionFor(ticket).variant"
              class="w-full h-9 text-xs font-semibold gap-1.5"
              :disabled="updatingTicketId === ticket.id"
              @click="handleAdvance(ticket)"
            >
              <Flame v-if="ticket.status === 'pending'" class="w-3.5 h-3.5" />
              <BellRing v-else-if="ticket.status === 'preparing'" class="w-3.5 h-3.5" />
              <CheckCheck v-else class="w-3.5 h-3.5" />
              {{ nextActionFor(ticket).label }}
            </Button>
          </div>
        </div>
      </div>
    </main>

    <!-- Station Setup Dialog -->
    <Dialog v-model:open="stationDialogOpen">
      <DialogContent class="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle class="text-base">Kelola Station Dapur / Bar</DialogTitle>
          <DialogDescription class="text-xs">
            Arahkan kategori produk tertentu ke station spesifik (misal Makanan → Dapur, Minuman → Bar).
          </DialogDescription>
        </DialogHeader>

        <div class="space-y-4 py-2 max-h-[60vh] overflow-y-auto">
          <div v-if="stations.length > 0" class="space-y-2">
            <p class="text-xs font-semibold">Station Aktif</p>
            <div
              v-for="st in stations"
              :key="st.id"
              class="flex items-center justify-between gap-2 rounded-xl border bg-muted/20 px-3 py-2 text-xs"
            >
              <div>
                <p class="font-semibold">
                  {{ st.name }} <span class="font-mono text-muted-foreground">({{ st.code }})</span>
                  <Badge v-if="st.is_default" variant="secondary" class="ml-1.5 h-4 text-[9px]">Default</Badge>
                </p>
                <p class="text-[11px] text-muted-foreground">{{ st.category_ids.length }} kategori terhubung</p>
              </div>
              <Button variant="ghost" size="icon" class="h-7 w-7 text-muted-foreground hover:text-destructive" @click="handleDeleteStation(st)">
                <Trash2 class="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>

          <div class="space-y-3 rounded-xl border p-3.5 bg-card">
            <p class="text-xs font-semibold">Tambah Station Baru</p>
            <div class="grid grid-cols-2 gap-2.5">
              <div class="space-y-1">
                <Label class="text-[11px]">Kode</Label>
                <Input v-model="stationCode" placeholder="KITCHEN / BAR" class="h-8 text-xs font-mono uppercase" />
              </div>
              <div class="space-y-1">
                <Label class="text-[11px]">Nama Station</Label>
                <Input v-model="stationName" placeholder="Dapur Makanan" class="h-8 text-xs" />
              </div>
            </div>
            <div class="flex items-center gap-2">
              <Switch id="st-default" v-model="stationIsDefault" />
              <Label for="st-default" class="text-xs cursor-pointer">Jadikan station default (fallback)</Label>
            </div>
            <div v-if="categories.length > 0" class="space-y-1.5">
              <Label class="text-[11px]">Kategori Produk yang Diarahkan</Label>
              <div class="flex flex-wrap gap-1.5">
                <button
                  v-for="cat in categories"
                  :key="cat.id"
                  type="button"
                  class="rounded-full border px-2.5 py-0.5 text-[11px] transition"
                  :class="
                    stationCategoryIds.includes(cat.id)
                      ? 'border-primary bg-primary text-primary-foreground font-medium'
                      : 'border-border bg-background text-muted-foreground hover:text-foreground'
                  "
                  @click="toggleStationCategory(cat.id)"
                >
                  {{ cat.name }}
                </button>
              </div>
            </div>
            <Button size="sm" class="h-8 text-xs gap-1" :disabled="stationSubmitting || !stationCode.trim() || !stationName.trim()" @click="handleCreateStation">
              <Plus class="w-3.5 h-3.5" />
              Tambah Station
            </Button>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" size="sm" @click="stationDialogOpen = false">Tutup</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <!-- Quick 86 Dialog -->
    <Quick86Dialog
      v-model:open="quick86DialogOpen"
      :branch-id="selectedBranchId"
    />
  </div>
</template>
