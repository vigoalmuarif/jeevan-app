<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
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
  BellRing,
  Bike,
  Building2,
  ChefHat,
  Maximize2,
  Minimize2,
  Moon,
  ShoppingBag,
  Sun,
  UtensilsCrossed,
  Volume2,
  VolumeX,
} from '@lucide/vue'
import { salesService } from '../../services/sales.service'
import type { PosBranchOption, QueueBoardEntry } from '../../types/sales.types'
import MerchantLogo from '@/components/MerchantLogo.vue'
import PoweredByJeevan from '@/components/PoweredByJeevan.vue'

const route = useRoute()
const loadingStore = useLoadingStore()
const merchantStore = useMerchantStore()
const colorMode = useColorMode({ disableTransition: false })
const isDarkMode = computed(() => colorMode.value === 'dark')

const loading = ref(true)
const branches = ref<PosBranchOption[]>([])
const selectedBranchId = ref<number | null>(null)
const branchName = ref<string | null>(null)
const preparing = ref<QueueBoardEntry[]>([])
const ready = ref<QueueBoardEntry[]>([])

const soundEnabled = ref(true)
const isFullscreen = ref(false)
const nowTick = ref(Date.now())

const seenReadyKeys = ref<Set<string>>(new Set())
const initializedBoard = ref(false)

let pollTimer: ReturnType<typeof setInterval> | null = null
let clockTimer: ReturnType<typeof setInterval> | null = null

const liveTime = computed(() =>
  new Date(nowTick.value).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  }),
)

const liveDate = computed(() =>
  new Date(nowTick.value).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }),
)

const heroReady = computed<QueueBoardEntry | null>(() => ready.value[0] ?? null)
const otherReady = computed<QueueBoardEntry[]>(() => ready.value.slice(1))

function entryKey(entry: QueueBoardEntry): string {
  return `${entry.display_number}:${entry.ticket_number}`
}

function orderSubtitle(entry: QueueBoardEntry): string {
  if (entry.sales_channel) {
    return entry.channel_order_ref
      ? `${entry.sales_channel} · ${entry.channel_order_ref}`
      : entry.sales_channel
  }
  if (entry.table_code) return `Meja ${entry.table_code}`
  if (entry.order_type === 'takeaway') return 'Takeaway'
  if (entry.order_type === 'delivery') return 'Delivery'
  return 'Dine-in'
}

function playReadyChime() {
  if (!soundEnabled.value || typeof window === 'undefined') return
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const playTone = (freq: number, startOffset: number, duration: number) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset)
      gain.gain.setValueAtTime(0.001, ctx.currentTime + startOffset)
      gain.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + startOffset + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffset + duration)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(ctx.currentTime + startOffset)
      osc.stop(ctx.currentTime + startOffset + duration)
    }
    playTone(784, 0, 0.25)
    playTone(1046.5, 0.2, 0.45)
    setTimeout(() => void ctx.close(), 850)
  } catch {
    // Ignore autoplay restriction silently
  }
}

async function fetchQueueBoard(silent = false) {
  if (!selectedBranchId.value) return
  if (!silent) loading.value = true
  try {
    const res = await salesService.getKdsQueueBoard({
      branch_id: selectedBranchId.value,
      limit: 24,
    })
    branchName.value = res.branch_name
    preparing.value = res.preparing
    ready.value = res.ready

    if (!initializedBoard.value) {
      seenReadyKeys.value = new Set(res.ready.map(entryKey))
      initializedBoard.value = true
    } else {
      let hasNewReady = false
      for (const item of res.ready) {
        const key = entryKey(item)
        if (!seenReadyKeys.value.has(key)) {
          hasNewReady = true
        }
        seenReadyKeys.value.add(key)
      }
      if (hasNewReady) playReadyChime()
    }
  } catch {
    // Keep last visible state on transient polling error
  } finally {
    loading.value = false
  }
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
    // Ignore if rejected
  }
}

function handleFullscreenChange() {
  isFullscreen.value = Boolean(document.fullscreenElement)
}

watch(selectedBranchId, () => {
  initializedBoard.value = false
  void fetchQueueBoard()
})

onMounted(async () => {
  loadingStore.hide()
  document.addEventListener('fullscreenchange', handleFullscreenChange)
  try {
    const opts = await salesService.getPosOptions()
    branches.value = opts.branches
    const qBranch = Number(route.query.branch_id)
    if (qBranch && opts.branches.some((b) => b.id === qBranch)) {
      selectedBranchId.value = qBranch
    } else if (opts.branches.length > 0) {
      selectedBranchId.value = opts.branches[0]!.id
    } else {
      loading.value = false
    }
  } catch {
    loading.value = false
  }

  pollTimer = setInterval(() => {
    if (!document.hidden && selectedBranchId.value) {
      void fetchQueueBoard(true)
    }
  }, 5000)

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
  <div class="relative h-screen w-screen flex flex-col bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-hidden select-none">
    <!-- Minimalist Hospitality Header -->
    <header class="h-18 px-8 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-900 flex items-center justify-between gap-4 shrink-0">
      <div class="flex items-center gap-3.5 min-w-0">
        <MerchantLogo
          :src="merchantStore.merchant?.logo"
          :name="merchantStore.merchant?.name"
          size="lg"
        />
        <div class="flex flex-col justify-center min-w-0">
          <h1 class="text-lg font-semibold tracking-tight leading-tight text-zinc-950 dark:text-zinc-50 truncate">
            {{ merchantStore.merchant?.name || branchName || 'Antrian Pesanan' }}
          </h1>
          <p class="text-xs font-medium leading-none text-zinc-500 dark:text-zinc-400 mt-1">
            Antrian Pesanan
          </p>
        </div>
      </div>

      <div class="flex items-center gap-3 shrink-0">
        <Select
          v-if="branches.length > 1"
          :model-value="selectedBranchId ? String(selectedBranchId) : ''"
          @update:model-value="(val) => (selectedBranchId = Number(val))"
        >
          <SelectTrigger class="h-9 w-[175px] rounded-xl text-xs font-medium bg-zinc-100 dark:bg-zinc-800 border-0 shadow-none">
            <Building2 class="w-3.5 h-3.5 mr-1.5 text-zinc-500" />
            <SelectValue placeholder="Pilih Cabang" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="b in branches" :key="b.id" :value="String(b.id)">
              {{ b.name }}
            </SelectItem>
          </SelectContent>
        </Select>

        <div class="flex flex-col items-end px-2 leading-none">
          <span class="text-xl sm:text-2xl font-bold tabular-nums tracking-tight text-zinc-900 dark:text-zinc-100">
            {{ liveTime }}
          </span>
          <span class="text-[11px] text-zinc-500 dark:text-zinc-400 capitalize mt-1">
            {{ liveDate }}
          </span>
        </div>

        <div class="flex items-center gap-0.5">
          <Button
            variant="ghost"
            size="icon"
            class="h-9 w-9 rounded-xl text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
            :title="soundEnabled ? 'Matikan suara panggilan' : 'Aktifkan suara panggilan'"
            @click="soundEnabled = !soundEnabled"
          >
            <Volume2 v-if="soundEnabled" class="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <VolumeX v-else class="w-4 h-4" />
          </Button>

          <Button
            variant="ghost"
            size="icon"
            class="h-9 w-9 rounded-xl text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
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

    <!-- Split-Screen Queue Board -->
    <main class="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-hidden">
      <!-- LEFT COLUMN (42%): SEDANG DISIAPKAN -->
      <section class="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-100/60 dark:bg-zinc-950 flex flex-col min-h-0 overflow-hidden">
        <div class="px-8 py-5 flex items-center justify-between shrink-0">
          <div class="flex items-center gap-2.5">
            <span class="h-2.5 w-2.5 rounded-full bg-amber-500" />
            <h2 class="text-base font-semibold tracking-tight text-zinc-800 dark:text-zinc-200">
              Sedang Disiapkan
            </h2>
          </div>
          <span class="rounded-full bg-zinc-200/80 dark:bg-zinc-800 px-3 py-0.5 text-sm font-semibold tabular-nums text-zinc-700 dark:text-zinc-300">
            {{ preparing.length }}
          </span>
        </div>

        <div class="flex-1 overflow-y-auto px-8 pb-8">
          <div
            v-if="!loading && preparing.length === 0"
            class="h-full flex flex-col items-center justify-center text-center text-zinc-400 dark:text-zinc-500 gap-3"
          >
            <ChefHat class="w-11 h-11 opacity-40" />
            <p class="text-sm font-medium">Tidak ada pesanan yang sedang diproses</p>
          </div>

          <div v-else class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 gap-4">
            <div
              v-for="item in preparing"
              :key="entryKey(item)"
              class="rounded-2xl bg-white dark:bg-zinc-900 ring-1 ring-black/[0.05] dark:ring-white/[0.07] shadow-2xs p-5 flex flex-col items-center justify-center text-center gap-1.5"
            >
              <span class="text-3xl font-bold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50">
                {{ item.display_number }}
              </span>
              <span class="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 dark:text-zinc-400 truncate max-w-full">
                <UtensilsCrossed v-if="item.table_code" class="w-3 h-3 shrink-0" />
                <Bike v-else-if="item.order_type === 'delivery'" class="w-3 h-3 shrink-0" />
                <ShoppingBag v-else class="w-3 h-3 shrink-0" />
                <span class="truncate">{{ orderSubtitle(item) }}</span>
              </span>
            </div>
          </div>
        </div>
      </section>

      <!-- RIGHT COLUMN (58%): SIAP DIAMBIL -->
      <section class="lg:col-span-7 bg-white dark:bg-zinc-900/40 flex flex-col min-h-0 overflow-hidden">
        <div class="px-8 py-5 flex items-center justify-between shrink-0">
          <div class="flex items-center gap-2.5">
            <span class="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            <h2 class="text-base font-semibold tracking-tight text-emerald-700 dark:text-emerald-400">
              Siap Diambil
            </h2>
          </div>
          <span class="rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-3 py-0.5 text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
            {{ ready.length }}
          </span>
        </div>

        <div class="flex-1 overflow-y-auto px-8 pb-8 flex flex-col gap-6">
          <div
            v-if="!loading && ready.length === 0"
            class="h-full flex flex-col items-center justify-center text-center text-zinc-400 dark:text-zinc-500 gap-3"
          >
            <BellRing class="w-12 h-12 opacity-30" />
            <p class="text-base font-semibold text-zinc-700 dark:text-zinc-300">
              Menunggu pesanan siap diambil
            </p>
            <p class="text-sm max-w-sm">
              Nomor antrian Anda akan muncul di sini segera setelah pesanan selesai disiapkan.
            </p>
          </div>

          <template v-else-if="heroReady">
            <!-- Hero Spotlight -->
            <div class="rounded-3xl bg-emerald-50/80 dark:bg-emerald-500/10 ring-1 ring-emerald-500/20 p-8 sm:p-10 flex flex-col items-center justify-center text-center gap-4">
              <span class="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 text-white px-4 py-1 text-xs font-semibold tracking-wide">
                <BellRing class="w-3.5 h-3.5" />
                Silakan Ambil Pesanan Anda
              </span>

              <div class="text-6xl sm:text-7xl xl:text-8xl font-bold tracking-tight tabular-nums text-emerald-700 dark:text-emerald-300 leading-none">
                {{ heroReady.display_number }}
              </div>

              <div class="inline-flex items-center gap-2 rounded-full bg-white dark:bg-zinc-900 ring-1 ring-black/[0.06] dark:ring-white/[0.08] px-4 py-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-200 shadow-2xs">
                <UtensilsCrossed v-if="heroReady.table_code" class="w-4 h-4 text-emerald-600" />
                <Bike v-else-if="heroReady.order_type === 'delivery'" class="w-4 h-4 text-emerald-600" />
                <ShoppingBag v-else class="w-4 h-4 text-emerald-600" />
                <span>{{ orderSubtitle(heroReady) }}</span>
              </div>
            </div>

            <!-- Other Ready Orders -->
            <div v-if="otherReady.length > 0" class="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <div
                v-for="item in otherReady"
                :key="entryKey(item)"
                class="rounded-2xl bg-emerald-50/40 dark:bg-emerald-500/5 ring-1 ring-emerald-500/20 p-5 flex flex-col items-center justify-center text-center gap-1.5"
              >
                <span class="text-3xl sm:text-4xl font-bold tracking-tight tabular-nums text-emerald-700 dark:text-emerald-300">
                  {{ item.display_number }}
                </span>
                <span class="text-xs font-medium text-zinc-500 dark:text-zinc-400 truncate max-w-full">
                  {{ orderSubtitle(item) }}
                </span>
              </div>
            </div>
          </template>
        </div>
      </section>
    </main>

    <!-- Floating Quiet Attribution Pill -->
    <PoweredByJeevan
      variant="pill"
      class="pointer-events-none absolute bottom-4 right-6 z-20"
    />
  </div>
</template>
