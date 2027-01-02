<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import QRCode from 'qrcode'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  CheckmarkCircle02Icon,
  Clock01Icon,
  ComputerIcon,
  CreditCardAcceptIcon,
  FullScreenIcon,
  MinimizeScreenIcon,
  ShoppingBag01Icon,
  SparklesIcon,
  Tag01Icon,
  Wifi01Icon,
  WifiDisconnected01Icon,
} from '@hugeicons/core-free-icons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import MerchantLogo from '@/components/MerchantLogo.vue'
import PoweredByJeevan from '@/components/PoweredByJeevan.vue'
import { formatRupiah } from '../../utils/format'
import { customerDisplayService } from '../../services/customer-display.service'
import { createCustomerDisplayEcho } from '@/core/realtime/echo'
import type Echo from 'laravel-echo'
import {
  CFD_LOCAL_CHANNEL_NAME,
  type CfdLocalMessage,
} from '../pos/composables/useCustomerDisplayPublisher'
import type {
  CustomerDisplayPayload,
  PublicCustomerDisplaySession,
} from '../../types/customer-display.types'

const route = useRoute()

const isLocalMode = computed(() => route.query.mode === 'local')
const connectionState = ref<'connecting' | 'connected' | 'reconnecting' | 'unpaired'>('connecting')
const session = ref<PublicCustomerDisplaySession | null>(null)
const payload = ref<CustomerDisplayPayload | null>(null)
const lastAddedKey = ref<string | null>(null)
const itemsContainerRef = ref<HTMLElement | null>(null)

// Pairing state (for separate tablet mode)
const pairingCodeInput = ref(
  typeof route.query.code === 'string' ? route.query.code.toUpperCase() : '',
)
const pairingSubmitting = ref(false)
const pairingError = ref('')

// Clock, fullscreen, QRIS, idle banner slider & wake lock
const now = ref(new Date())
const isFullscreen = ref(false)
const qrisDataUrl = ref<string>('')
const activeBannerIndex = ref(0)
let clockTimer: ReturnType<typeof setInterval> | null = null
let bannerTimer: ReturnType<typeof setInterval> | null = null
let localChannel: BroadcastChannel | null = null
let echoInstance: Echo<'reverb'> | null = null
let activeChannelName: string | null = null
let fallbackPollTimer: ReturnType<typeof setInterval> | null = null
let wakeLock: { release: () => Promise<void> } | null = null
let highlightTimer: ReturnType<typeof setTimeout> | null = null

const formattedTime = computed(() =>
  now.value.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
)
const formattedDate = computed(() =>
  now.value.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }),
)

const displayState = computed(() => payload.value?.state ?? 'idle')
const outlet = computed(() => payload.value?.outlet ?? session.value?.outlet ?? null)
const displayConfig = computed(() => payload.value?.config ?? null)
const welcomeMessage = computed(() => displayConfig.value?.welcome_message?.trim() || 'Selamat Datang')
const thankYouMessage = computed(() => displayConfig.value?.thank_you_message?.trim() || 'Terima Kasih!')
const idleBanners = computed(() =>
  (displayConfig.value?.idle_banners ?? []).filter((url) => typeof url === 'string' && url.trim().length > 0),
)
const activeBannerUrl = computed(() => {
  if (idleBanners.value.length === 0) return null
  return idleBanners.value[activeBannerIndex.value % idleBanners.value.length] ?? null
})
const showQrisCard = computed(() =>
  Boolean(
    displayState.value === 'payment' &&
      payload.value?.payment?.is_qris &&
      (qrisDataUrl.value || payload.value?.payment?.qris_image_url),
  ),
)

watch(
  () => payload.value?.payment?.qris_payload,
  async (qrisText) => {
    if (!qrisText || !qrisText.trim()) {
      qrisDataUrl.value = ''
      return
    }
    try {
      qrisDataUrl.value = await QRCode.toDataURL(qrisText.trim(), {
        width: 240,
        margin: 1,
        color: { dark: '#0f172a', light: '#ffffff' },
      })
    } catch {
      qrisDataUrl.value = ''
    }
  },
  { immediate: true },
)

watch(
  [idleBanners, () => displayConfig.value?.banner_interval_seconds],
  () => {
    if (bannerTimer) {
      clearInterval(bannerTimer)
      bannerTimer = null
    }
    activeBannerIndex.value = 0
    if (idleBanners.value.length > 1) {
      const intervalMs = Math.min(30, Math.max(3, Number(displayConfig.value?.banner_interval_seconds ?? 6))) * 1000
      bannerTimer = setInterval(() => {
        activeBannerIndex.value = (activeBannerIndex.value + 1) % idleBanners.value.length
      }, intervalMs)
    }
  },
  { immediate: true },
)

const orderTypeLabel = computed(() => {
  const t = payload.value?.order?.order_type
  if (t === 'dine_in') return 'Dine In'
  if (t === 'takeaway') return 'Takeaway'
  if (t === 'delivery') return 'Delivery'
  return null
})

function formatQty(qty: number): string {
  return Number.isInteger(qty) ? String(qty) : qty.toFixed(2).replace(/\.?0+$/, '')
}

function applyIncomingPayload(next: CustomerDisplayPayload) {
  const prevKeys = new Set((payload.value?.order?.items ?? []).map((i) => `${i.key}:${i.quantity}`))
  const changedItem = [...(next.order?.items ?? [])]
    .reverse()
    .find((i) => !prevKeys.has(`${i.key}:${i.quantity}`))

  payload.value = next

  if (changedItem) {
    lastAddedKey.value = changedItem.key
    if (highlightTimer) clearTimeout(highlightTimer)
    highlightTimer = setTimeout(() => {
      lastAddedKey.value = null
    }, 1500)

    void nextTick(() => {
      if (itemsContainerRef.value) {
        itemsContainerRef.value.scrollTo({
          top: itemsContainerRef.value.scrollHeight,
          behavior: 'smooth',
        })
      }
    })
  }
}

async function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen()
      isFullscreen.value = true
    } else {
      await document.exitFullscreen()
      isFullscreen.value = false
    }
  } catch {
    // Abaikan jika diblokir browser
  }
}

async function requestWakeLock() {
  try {
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> }
    }
    if (nav.wakeLock) {
      wakeLock = await nav.wakeLock.request('screen')
    }
  } catch {
    // Wake Lock opsional
  }
}

function handleFullscreenChange() {
  isFullscreen.value = Boolean(document.fullscreenElement)
}

function initLocalMode() {
  connectionState.value = 'connecting'
  if (typeof BroadcastChannel === 'undefined') {
    connectionState.value = 'reconnecting'
    return
  }

  localChannel = new BroadcastChannel(CFD_LOCAL_CHANNEL_NAME)
  localChannel.onmessage = (event: MessageEvent<CfdLocalMessage>) => {
    if (event.data?.type === 'PAYLOAD' && event.data.payload) {
      connectionState.value = 'connected'
      applyIncomingPayload(event.data.payload)
    }
  }

  connectionState.value = 'connected'
  localChannel.postMessage({ type: 'REQUEST_SYNC' } satisfies CfdLocalMessage)
}

async function fetchRemoteSession() {
  try {
    const data = await customerDisplayService.getPublicSession()
    session.value = data
    if (!data.paired) {
      connectionState.value = 'unpaired'
      payload.value = null
      return false
    }
    connectionState.value = 'connected'
    if (data.snapshot) {
      applyIncomingPayload(data.snapshot)
    }
    return true
  } catch {
    connectionState.value = 'reconnecting'
    return false
  }
}

async function handlePairSubmit() {
  const code = pairingCodeInput.value.trim().toUpperCase()
  if (code.length < 6) {
    pairingError.value = 'Masukkan kode pairing yang valid dari kasir.'
    return
  }

  pairingSubmitting.value = true
  pairingError.value = ''
  try {
    const data = await customerDisplayService.pairPublic(code)
    session.value = data
    connectionState.value = 'connected'
    if (data.snapshot) {
      applyIncomingPayload(data.snapshot)
    }
    startRemoteRealtime()
  } catch (err: unknown) {
    const axiosErr = err as { response?: { data?: { message?: string } } }
    pairingError.value =
      axiosErr?.response?.data?.message || 'Kode pairing tidak valid atau sudah kedaluwarsa.'
  } finally {
    pairingSubmitting.value = false
  }
}

function teardownRemoteRealtime() {
  if (fallbackPollTimer) {
    clearInterval(fallbackPollTimer)
    fallbackPollTimer = null
  }
  if (echoInstance) {
    if (activeChannelName) {
      echoInstance.leave(activeChannelName)
    }
    echoInstance.disconnect()
    echoInstance = null
  }
  activeChannelName = null
}

function startFallbackPolling(intervalMs = 2500) {
  if (fallbackPollTimer) clearInterval(fallbackPollTimer)
  fallbackPollTimer = setInterval(() => {
    if (!document.hidden && connectionState.value !== 'unpaired') {
      void fetchRemoteSession()
    }
  }, intervalMs)
}

function startRemoteRealtime() {
  teardownRemoteRealtime()

  const channelName = session.value?.channel_name
  if (!channelName) return

  const echo = createCustomerDisplayEcho()
  if (!echo) {
    startFallbackPolling(2000)
    return
  }

  echoInstance = echo
  activeChannelName = channelName

  const pusherConnector = echo.connector as unknown as {
    pusher?: {
      connection?: {
        bind: (event: string, cb: () => void) => void
      }
    }
  }

  pusherConnector?.pusher?.connection?.bind('connected', () => {
    connectionState.value = 'connected'
    if (fallbackPollTimer) {
      clearInterval(fallbackPollTimer)
      fallbackPollTimer = null
    }
    void fetchRemoteSession()
  })

  pusherConnector?.pusher?.connection?.bind('unavailable', () => {
    if (connectionState.value !== 'unpaired') {
      connectionState.value = 'reconnecting'
      startFallbackPolling(3000)
    }
  })

  pusherConnector?.pusher?.connection?.bind('disconnected', () => {
    if (connectionState.value !== 'unpaired') {
      connectionState.value = 'reconnecting'
      startFallbackPolling(3000)
    }
  })

  echo
    .private(channelName)
    .listen('.customer-display.updated', (event: { type?: string; payload?: CustomerDisplayPayload | null }) => {
      if (event?.type === 'disconnected') {
        teardownRemoteRealtime()
        session.value = null
        payload.value = null
        connectionState.value = 'unpaired'
        return
      }
      if (event?.type === 'snapshot' && event.payload) {
        connectionState.value = 'connected'
        applyIncomingPayload(event.payload)
      }
    })
}

async function initRemoteMode() {
  const paired = await fetchRemoteSession()
  if (paired) {
    startRemoteRealtime()
  } else if (pairingCodeInput.value.trim().length >= 6) {
    await handlePairSubmit()
  }
}

watch(
  () => isLocalMode.value,
  () => {
    localChannel?.close()
    localChannel = null
    teardownRemoteRealtime()
    if (isLocalMode.value) {
      initLocalMode()
    } else {
      void initRemoteMode()
    }
  },
)

onMounted(() => {
  clockTimer = setInterval(() => {
    now.value = new Date()
  }, 1000)
  document.addEventListener('fullscreenchange', handleFullscreenChange)
  void requestWakeLock()

  if (isLocalMode.value) {
    initLocalMode()
  } else {
    void initRemoteMode()
  }
})

onUnmounted(() => {
  if (clockTimer) clearInterval(clockTimer)
  if (bannerTimer) clearInterval(bannerTimer)
  teardownRemoteRealtime()
  if (highlightTimer) clearTimeout(highlightTimer)
  localChannel?.close()
  void wakeLock?.release().catch(() => {})
  document.removeEventListener('fullscreenchange', handleFullscreenChange)
})
</script>

<template>
  <div class="h-screen w-screen overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-50 font-sans tracking-tight flex flex-col select-none">
    <!-- ZONA 1: Slim Sticky Header (48px agar ruang vertikal untuk item maksimal di Portrait) -->
    <header class="h-12 shrink-0 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-slate-900/95 backdrop-blur px-4 flex items-center justify-between gap-2">
      <div class="flex items-center gap-2.5 min-w-0">
        <MerchantLogo
          :src="outlet?.logo_url"
          :name="outlet?.merchant_name"
          size="sm"
        />
        <div class="min-w-0 flex items-baseline gap-1.5">
          <p class="text-sm font-semibold truncate">
            {{ outlet?.merchant_name || 'Layar Pelanggan' }}
          </p>
          <span v-if="outlet?.branch_name" class="text-xs text-muted-foreground truncate hidden sm:inline">
            · {{ outlet.branch_name }}
          </span>
          <span v-if="outlet?.device_name" class="text-xs text-muted-foreground truncate hidden md:inline">
            ({{ outlet.device_name }})
          </span>
        </div>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <div class="flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
          <HugeiconsIcon :icon="Clock01Icon" :size="14" />
          <span>{{ formattedTime }}</span>
        </div>

        <Badge
          variant="outline"
          class="gap-1 text-[11px] font-medium px-2 py-0.5 h-6"
          :class="{
            'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400': connectionState === 'connected',
            'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400': connectionState === 'connecting' || connectionState === 'reconnecting',
            'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300': connectionState === 'unpaired',
          }"
        >
          <HugeiconsIcon :icon="connectionState === 'connected' ? Wifi01Icon : WifiDisconnected01Icon" :size="12" />
          <span class="hidden sm:inline">
            {{
              connectionState === 'connected'
                ? isLocalMode
                  ? 'Lokal'
                  : 'Live'
                : connectionState === 'unpaired'
                  ? 'Belum Terhubung'
                  : 'Menyambungkan'
            }}
          </span>
        </Badge>

        <Button
          variant="ghost"
          size="icon"
          class="h-7 w-7 text-muted-foreground"
          :title="isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'"
          @click="toggleFullscreen"
        >
          <HugeiconsIcon :icon="isFullscreen ? MinimizeScreenIcon : FullScreenIcon" :size="16" />
        </Button>
      </div>
    </header>

    <!-- STATE 0: Unpaired Tablet Screen -->
    <main
      v-if="!isLocalMode && connectionState === 'unpaired'"
      class="flex-1 flex flex-col items-center justify-between p-5"
    >
      <div class="flex-1 w-full flex items-center justify-center">
        <div class="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-sm space-y-5">
          <div class="flex flex-col items-center text-center space-y-2.5">
            <div class="h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
              <HugeiconsIcon :icon="ComputerIcon" :size="24" />
            </div>
            <div class="space-y-1">
              <h1 class="text-lg font-bold">Hubungkan Layar Customer</h1>
              <p class="text-xs text-muted-foreground leading-relaxed">
                Buka menu <span class="font-medium text-foreground">Layar Customer</span> di POS Kasir, lalu masukkan kode pairing 8 karakter atau pindai QR Code.
              </p>
            </div>
          </div>

          <form class="space-y-3.5" @submit.prevent="handlePairSubmit">
            <div class="space-y-1.5">
              <label class="text-xs font-medium text-muted-foreground">Kode Pairing</label>
              <Input
                v-model="pairingCodeInput"
                placeholder="Contoh: A7K9M2P4"
                maxlength="12"
                class="h-11 text-center text-base font-semibold uppercase tracking-[0.2em] tabular-nums"
                :disabled="pairingSubmitting"
              />
              <p v-if="pairingError" class="text-xs text-destructive">
                {{ pairingError }}
              </p>
            </div>

            <Button type="submit" class="w-full h-10 text-sm font-semibold" :disabled="pairingSubmitting">
              {{ pairingSubmitting ? 'Menghubungkan...' : 'Hubungkan ke Kasir' }}
            </Button>
          </form>
        </div>
      </div>

      <PoweredByJeevan variant="subtle" class="pt-4 pb-1" />
    </main>

    <!-- STATE 1: Idle / Standby (mendukung Banner Promo Slider di Portrait & Landscape) -->
    <main
      v-else-if="displayState === 'idle'"
      class="flex-1 flex flex-col items-center justify-center p-5 sm:p-8 text-center relative overflow-hidden gap-6"
    >
      <div class="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(59,130,246,0.08),_transparent_55%)] pointer-events-none" />

      <!-- Optional Promo Banner Slider -->
      <div
        v-if="activeBannerUrl"
        class="relative z-10 w-full max-w-2xl flex-1 min-h-0 flex flex-col items-center justify-center gap-3"
      >
        <div class="w-full h-full max-h-[62vh] rounded-3xl overflow-hidden border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex items-center justify-center">
          <img
            :src="activeBannerUrl"
            alt="Promo Toko"
            class="w-full h-full object-cover"
          />
        </div>
        <div v-if="idleBanners.length > 1" class="flex items-center gap-1.5">
          <span
            v-for="(_, idx) in idleBanners"
            :key="idx"
            class="h-1.5 rounded-full transition-all duration-300"
            :class="idx === activeBannerIndex ? 'w-6 bg-primary' : 'w-1.5 bg-slate-300 dark:bg-slate-700'"
          />
        </div>
      </div>

      <div class="relative z-10 max-w-md space-y-3" :class="activeBannerUrl ? 'shrink-0 pb-2' : 'space-y-5'">
        <MerchantLogo
          v-if="!activeBannerUrl"
          :src="outlet?.logo_url"
          :name="outlet?.merchant_name"
          size="xl"
          class="mx-auto shadow-sm"
        />

        <div class="space-y-1">
          <p class="text-xs font-semibold uppercase tracking-widest text-primary">
            {{ welcomeMessage }}
          </p>
          <h1
            class="font-bold tracking-tight"
            :class="activeBannerUrl ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'"
          >
            {{ outlet?.merchant_name || 'Siap Melayani Anda' }}
          </h1>
          <p v-if="outlet?.branch_name" class="text-sm sm:text-base text-muted-foreground">
            {{ outlet.branch_name }}
          </p>
        </div>

        <div v-if="!activeBannerUrl" class="pt-3 flex flex-col items-center gap-1">
          <p class="text-5xl font-bold tabular-nums text-slate-800 dark:text-slate-100">
            {{ formattedTime }}
          </p>
          <p class="text-sm text-muted-foreground">
            {{ formattedDate }}
          </p>
        </div>
      </div>

      <PoweredByJeevan variant="subtle" class="absolute bottom-4 inset-x-0 z-10" />
    </main>

    <!-- STATE 4: Completed / Thank You -->
    <main
      v-else-if="displayState === 'completed' && payload?.completed"
      class="flex-1 flex items-center justify-center p-5"
    >
      <div class="w-full max-w-md rounded-3xl border border-emerald-500/20 bg-white dark:bg-slate-900 p-7 shadow-lg text-center space-y-5">
        <div class="mx-auto h-16 w-16 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
          <HugeiconsIcon :icon="CheckmarkCircle02Icon" :size="36" />
        </div>

        <div class="space-y-1">
          <h1 class="text-2xl sm:text-3xl font-bold">{{ thankYouMessage }}</h1>
          <p class="text-xs sm:text-sm text-muted-foreground tabular-nums">
            Pembayaran diterima · {{ payload.completed.transaction_number }}
          </p>
        </div>

        <div class="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-4 space-y-2.5 text-left">
          <div class="flex items-center justify-between text-sm">
            <span class="text-muted-foreground">Total Belanja</span>
            <span class="font-semibold tabular-nums">
              {{ formatRupiah(payload.completed.grand_total) }}
            </span>
          </div>
          <div class="flex items-center justify-between text-sm">
            <span class="text-muted-foreground">
              Dibayar
              <span v-if="payload.completed.payment_summary">
                ({{ payload.completed.payment_summary }})
              </span>
            </span>
            <span class="font-semibold tabular-nums">
              {{ formatRupiah(payload.completed.paid_amount) }}
            </span>
          </div>
          <Separator />
          <div class="flex items-center justify-between pt-0.5">
            <span class="text-base font-semibold">Kembalian</span>
            <span class="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {{ formatRupiah(payload.completed.change_amount) }}
            </span>
          </div>
        </div>

        <p class="text-xs text-muted-foreground">
          Sampai jumpa kembali di {{ outlet?.merchant_name || 'toko kami' }}
        </p>

        <PoweredByJeevan variant="subtle" class="pt-2" />
      </div>
    </main>

    <!-- STATE 2 & 3: Portrait-First High-Density Ledger (otomatis split-screen di Landscape xl+) -->
    <main v-else-if="payload" class="flex-1 flex flex-col xl:flex-row min-h-0 overflow-hidden">
      <!-- ZONA 2: High-Density Scrollable Item Ledger (menampung 10-14+ item di layar Portrait) -->
      <section class="flex-1 xl:w-[64%] flex flex-col min-h-0 bg-white dark:bg-slate-900 xl:border-r border-slate-200 dark:border-slate-800">
        <!-- Context Bar + Sticky Column Header -->
        <div class="px-4 py-2 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 flex items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2 min-w-0">
            <HugeiconsIcon :icon="ShoppingBag01Icon" :size="16" class="text-primary shrink-0" />
            <span class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Daftar Belanja
            </span>
            <Badge variant="secondary" class="h-5 px-1.5 text-[11px] font-semibold tabular-nums">
              {{ payload.order.summary.item_count }} item
            </Badge>
          </div>

          <div class="flex items-center gap-1.5 shrink-0">
            <Badge v-if="orderTypeLabel" variant="outline" class="h-5 px-1.5 text-[11px]">
              {{ orderTypeLabel }}
            </Badge>
            <Badge v-if="payload.order.table_name" variant="outline" class="h-5 px-1.5 text-[11px]">
              {{ payload.order.table_name }}
            </Badge>
            <Badge v-if="payload.order.customer_name" variant="secondary" class="h-5 px-1.5 text-[11px] max-w-[140px] truncate">
              {{ payload.order.customer_name }}
            </Badge>
          </div>
        </div>

        <!-- Compact Ledger Rows -->
        <div
          ref="itemsContainerRef"
          class="flex-1 overflow-y-auto min-h-0 divide-y divide-slate-200/70 dark:divide-slate-800/80"
        >
          <div
            v-for="item in payload.order.items"
            :key="item.key"
            class="px-4 py-2.5 flex items-start gap-3 transition-colors duration-300"
            :class="
              lastAddedKey === item.key
                ? 'bg-primary/8 dark:bg-primary/15'
                : 'bg-transparent'
            "
          >
            <!-- Compact Qty Pill -->
            <div class="min-w-[2.5rem] h-7 px-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 flex items-center justify-center text-xs font-bold tabular-nums shrink-0 mt-0.5">
              {{ formatQty(item.quantity) }}×
            </div>

            <!-- Item Name & Optional Secondary Line -->
            <div class="flex-1 min-w-0">
              <div class="flex items-baseline gap-1.5 flex-wrap">
                <span class="text-sm sm:text-[15px] font-semibold text-foreground leading-snug">
                  {{ item.name }}
                </span>
                <span v-if="item.variant_name" class="text-xs text-muted-foreground">
                  · {{ item.variant_name }}
                </span>
              </div>

              <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 text-xs text-muted-foreground tabular-nums">
                <span>@ {{ formatRupiah(item.unit_price) }}/{{ item.unit_name }}</span>
                <span v-if="item.modifiers.length > 0" class="text-slate-600 dark:text-slate-300">
                  · +{{ item.modifiers.join(', ') }}
                </span>
                <span v-if="item.bundle_items.length > 0" class="text-slate-600 dark:text-slate-300">
                  · Isi: {{ item.bundle_items.join(', ') }}
                </span>
                <span v-if="item.notes" class="italic">
                  · "{{ item.notes }}"
                </span>
              </div>
            </div>

            <!-- Line Total Right-Aligned -->
            <div class="text-right shrink-0 pl-2">
              <p class="text-sm sm:text-[15px] font-bold text-foreground tabular-nums leading-snug">
                {{ formatRupiah(item.line_total) }}
              </p>
              <p
                v-if="item.discount_amount > 0"
                class="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 tabular-nums"
              >
                -{{ formatRupiah(item.discount_amount) }}
              </p>
            </div>
          </div>
        </div>
      </section>

      <!-- ZONA 3: Sticky Compact Summary & Grand Total Dock (Portrait Bottom / Landscape Right) -->
      <aside class="xl:w-[36%] shrink-0 border-t xl:border-t-0 border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 xl:p-6 flex flex-col justify-between gap-3 shadow-[0_-4px_16px_rgba(15,23,42,0.04)] xl:shadow-none">
        <div class="space-y-2.5">
          <!-- Payment Callout + Live Method / QRIS / Change Preview -->
          <div
            v-if="displayState === 'payment'"
            class="rounded-xl border border-primary/30 bg-primary/10 px-3.5 py-2.5 space-y-2.5"
          >
            <div class="flex items-center justify-between gap-2.5">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="h-8 w-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                  <HugeiconsIcon :icon="CreditCardAcceptIcon" :size="18" />
                </div>
                <div class="min-w-0">
                  <p class="text-xs sm:text-sm font-bold text-primary leading-tight truncate">
                    {{ payload.payment?.method_name ? `Bayar · ${payload.payment.method_name}` : 'Menunggu Pembayaran' }}
                  </p>
                  <p class="text-[11px] text-muted-foreground truncate">
                    {{ showQrisCard ? 'Pindai QRIS di bawah ini untuk membayar' : 'Silakan selesaikan pembayaran di kasir.' }}
                  </p>
                </div>
              </div>

              <div
                v-if="(payload.payment?.paid_amount ?? 0) > 0"
                class="text-right shrink-0 tabular-nums"
              >
                <p class="text-[11px] text-muted-foreground">
                  Dibayar: <strong class="text-foreground">{{ formatRupiah(payload.payment?.paid_amount ?? 0) }}</strong>
                </p>
                <p
                  v-if="(payload.payment?.change_amount ?? 0) > 0"
                  class="text-xs font-bold text-emerald-600 dark:text-emerald-400"
                >
                  Kembali: {{ formatRupiah(payload.payment?.change_amount ?? 0) }}
                </p>
              </div>
            </div>

            <!-- QRIS Scan Card (hanya saat metode QRIS & payload/gambar QRIS tersedia) -->
            <div
              v-if="showQrisCard"
              class="rounded-xl bg-white p-3 flex flex-col items-center gap-1.5 border border-slate-200 shadow-xs"
            >
              <img
                :src="qrisDataUrl || payload.payment?.qris_image_url || ''"
                alt="QRIS Pembayaran"
                class="w-40 h-40 sm:w-44 sm:h-44 object-contain"
              />
              <p class="text-[11px] font-semibold text-slate-700">
                Scan QRIS · {{ formatRupiah(payload.order.summary.grand_total) }}
              </p>
            </div>
          </div>

          <!-- Compact Breakdown Grid -->
          <div class="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 space-y-1.5 text-xs sm:text-sm">
            <div class="flex items-center justify-between">
              <span class="text-muted-foreground">Subtotal</span>
              <span class="font-medium tabular-nums">
                {{ formatRupiah(payload.order.summary.subtotal) }}
              </span>
            </div>

            <div
              v-if="payload.order.summary.total_discount > 0"
              class="flex items-center justify-between text-emerald-600 dark:text-emerald-400"
            >
              <span class="inline-flex items-center gap-1">
                <HugeiconsIcon :icon="Tag01Icon" :size="13" />
                <span>Diskon & Promo</span>
              </span>
              <span class="font-semibold tabular-nums">
                -{{ formatRupiah(payload.order.summary.total_discount) }}
              </span>
            </div>

            <!-- Compact Promo Chips (hemat ruang vertikal di Portrait) -->
            <div
              v-if="payload.order.applied_promos.length > 0"
              class="flex flex-wrap gap-1 pt-0.5"
            >
              <span
                v-for="(promo, idx) in payload.order.applied_promos"
                :key="idx"
                class="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 px-1.5 py-0.5 text-[11px] tabular-nums"
              >
                <HugeiconsIcon :icon="SparklesIcon" :size="11" />
                <span class="truncate max-w-[160px]">{{ promo.name }}</span>
                <span class="font-semibold">-{{ formatRupiah(promo.amount) }}</span>
              </span>
            </div>

            <div
              v-if="payload.order.summary.service_charge > 0 || payload.order.summary.tax_amount > 0"
              class="flex items-center justify-between gap-3 pt-0.5 text-xs text-muted-foreground"
            >
              <span v-if="payload.order.summary.service_charge > 0" class="tabular-nums">
                Service: <strong class="font-medium text-foreground">{{ formatRupiah(payload.order.summary.service_charge) }}</strong>
              </span>
              <span v-if="payload.order.summary.tax_amount > 0" class="tabular-nums ml-auto">
                Pajak: <strong class="font-medium text-foreground">{{ formatRupiah(payload.order.summary.tax_amount) }}</strong>
              </span>
            </div>
          </div>
        </div>

        <!-- High-Contrast Grand Total Bar -->
        <div class="space-y-2.5">
          <div class="rounded-2xl bg-slate-900 text-white dark:bg-primary dark:text-primary-foreground px-4 py-3.5 xl:p-6 shadow-md flex xl:flex-col items-baseline xl:items-stretch justify-between gap-2">
            <div class="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-0.5">
              <span class="text-xs uppercase tracking-widest opacity-80 font-medium">Total Bayar</span>
              <span v-if="payload.order.voucher_code" class="text-[11px] opacity-80">
                Voucher: {{ payload.order.voucher_code }}
              </span>
            </div>
            <p class="text-3xl sm:text-4xl xl:text-5xl font-bold tabular-nums tracking-tight">
              {{ formatRupiah(payload.order.summary.grand_total) }}
            </p>
          </div>
          <PoweredByJeevan variant="subtle" class="pt-0.5" />
        </div>
      </aside>
    </main>
  </div>
</template>
