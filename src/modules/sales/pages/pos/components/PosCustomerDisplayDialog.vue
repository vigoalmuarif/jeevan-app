<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import QRCode from 'qrcode'
import { toast } from 'vue-sonner'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  CheckmarkCircle02Icon,
  ComputerIcon,
  Copy01Icon,
  LinkSquare02Icon,
  Refresh01Icon,
  Tablet01Icon,
  Unlink01Icon,
  Wifi01Icon,
  WifiDisconnected01Icon,
} from '@hugeicons/core-free-icons'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { customerDisplayService } from '../../../services/customer-display.service'
import type {
  CustomerDisplayPairingCodeResponse,
  CustomerDisplayStatus,
} from '../../../types/customer-display.types'
import { extractApiError } from '../../../utils/format'

const open = defineModel<boolean>('open', { default: false })

const props = defineProps<{
  status: CustomerDisplayStatus | null
  loadingStatus?: boolean
  deviceName?: string | null
  isDeviceRegistered?: boolean
}>()

const emit = defineEmits<{
  (e: 'open-local'): void
  (e: 'refresh-status'): void
}>()

const generating = ref(false)
const unbinding = ref(false)
const pairingData = ref<CustomerDisplayPairingCodeResponse | null>(null)
const qrDataUrl = ref<string>('')
const copied = ref(false)
const remainingSeconds = ref(0)

let countdownTimer: ReturnType<typeof setInterval> | null = null
let statusPollTimer: ReturnType<typeof setInterval> | null = null

const formattedCountdown = computed(() => {
  const mins = Math.floor(remainingSeconds.value / 60)
  const secs = remainingSeconds.value % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
})

function stopTimers() {
  if (countdownTimer) {
    clearInterval(countdownTimer)
    countdownTimer = null
  }
  if (statusPollTimer) {
    clearInterval(statusPollTimer)
    statusPollTimer = null
  }
}

async function generateCode() {
  if (!props.isDeviceRegistered) {
    toast.error('Perangkat kasir harus terdaftar terlebih dahulu untuk menghubungkan tablet customer.')
    return
  }

  generating.value = true
  try {
    const res = await customerDisplayService.generatePairingCode()
    pairingData.value = res

    const fullPairingUrl = res.pairing_url.startsWith('http')
      ? res.pairing_url
      : `${window.location.origin}${res.pairing_url}`

    qrDataUrl.value = await QRCode.toDataURL(fullPairingUrl, {
      width: 220,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    })

    const expiresAtMs = new Date(res.expires_at).getTime()
    remainingSeconds.value = Math.max(0, Math.floor((expiresAtMs - Date.now()) / 1000))

    stopTimers()
    countdownTimer = setInterval(() => {
      if (remainingSeconds.value > 0) {
        remainingSeconds.value -= 1
      } else {
        stopTimers()
      }
    }, 1000)

    // Auto-poll status setiap 3 detik saat menunggu tablet scan QR
    statusPollTimer = setInterval(() => {
      emit('refresh-status')
    }, 3000)
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal membuat kode pairing layar customer.'))
  } finally {
    generating.value = false
  }
}

async function handleCopyCode() {
  if (!pairingData.value?.pairing_code) return
  try {
    await navigator.clipboard.writeText(pairingData.value.pairing_code)
    copied.value = true
    toast.success('Kode pairing disalin.')
    setTimeout(() => {
      copied.value = false
    }, 2000)
  } catch {
    toast.error('Gagal menyalin kode.')
  }
}

async function handleUnbind() {
  unbinding.value = true
  try {
    await customerDisplayService.unbind()
    pairingData.value = null
    qrDataUrl.value = ''
    stopTimers()
    toast.success('Tablet customer berhasil diputuskan.')
    emit('refresh-status')
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal memutuskan tablet customer.'))
  } finally {
    unbinding.value = false
  }
}

watch(
  () => props.status?.is_paired,
  (paired) => {
    if (paired && pairingData.value) {
      pairingData.value = null
      qrDataUrl.value = ''
      stopTimers()
      toast.success('Tablet customer berhasil terhubung!')
    }
  },
)

watch(open, (isOpen) => {
  if (isOpen) {
    emit('refresh-status')
  } else {
    stopTimers()
  }
})

onUnmounted(() => {
  stopTimers()
})
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-[540px] p-0 gap-0 overflow-hidden">
      <DialogHeader class="px-6 py-4 pr-10 border-b border-border/80 bg-muted/30">
        <div class="flex items-center gap-2.5">
          <div class="h-9 w-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <HugeiconsIcon :icon="ComputerIcon" :size="18" />
          </div>
          <div>
            <DialogTitle class="text-base">Layar Customer (Customer Display)</DialogTitle>
            <DialogDescription class="text-xs">
              Tampilkan daftar belanja & total secara real-time di monitor kedua atau tablet terpisah
              <span v-if="deviceName">untuk {{ deviceName }}</span>.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <div class="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
        <!-- Mode 1: Dual Screen (1 PC) -->
        <div class="rounded-xl border border-border bg-card p-4 space-y-3">
          <div class="flex items-start justify-between gap-3">
            <div class="space-y-1">
              <div class="flex items-center gap-2">
                <HugeiconsIcon :icon="ComputerIcon" :size="16" class="text-primary" />
                <h3 class="text-sm font-semibold">Mode Dual Screen (1 PC)</h3>
                <Badge variant="secondary" class="text-[10px] h-4 px-1.5">Instan · 0 ms</Badge>
              </div>
              <p class="text-xs text-muted-foreground leading-relaxed">
                Buka jendela layar customer di browser ini lalu geser ke monitor kedua (HDMI/USB) dan tekan tombol layar penuh.
              </p>
            </div>
          </div>
          <Button size="sm" variant="outline" class="w-full justify-center gap-2" @click="emit('open-local')">
            <HugeiconsIcon :icon="LinkSquare02Icon" :size="15" />
            Buka Jendela Layar Kedua
          </Button>
        </div>

        <Separator />

        <!-- Mode 2: Separate Tablet (WebSocket / Reverb) -->
        <div class="rounded-xl border border-border bg-card p-4 space-y-4">
          <div class="flex items-start justify-between gap-3">
            <div class="space-y-1">
              <div class="flex items-center gap-2">
                <HugeiconsIcon :icon="Tablet01Icon" :size="16" class="text-primary" />
                <h3 class="text-sm font-semibold">Mode Tablet Terpisah</h3>
                <Badge
                  v-if="status?.is_paired"
                  variant="outline"
                  class="text-[10px] h-4 px-1.5 border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 gap-1"
                >
                  <HugeiconsIcon :icon="Wifi01Icon" :size="11" />
                  Terhubung
                </Badge>
                <Badge v-else variant="secondary" class="text-[10px] h-4 px-1.5 gap-1">
                  <HugeiconsIcon :icon="WifiDisconnected01Icon" :size="11" />
                  Belum Terhubung
                </Badge>
              </div>
              <p class="text-xs text-muted-foreground leading-relaxed">
                Pasangkan 1 tablet/layar khusus ke terminal kasir ini. Aman saat ganti shift kasir dan tidak tercampur dengan kasir lain.
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              class="h-7 w-7 shrink-0"
              :disabled="loadingStatus"
              title="Muat ulang status"
              @click="emit('refresh-status')"
            >
              <HugeiconsIcon :icon="Refresh01Icon" :size="14" :class="{ 'animate-spin': loadingStatus }" />
            </Button>
          </div>

          <!-- Paired State -->
          <div
            v-if="status?.is_paired"
            class="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3.5 flex items-center justify-between gap-3"
          >
            <div class="space-y-0.5 min-w-0">
              <p class="text-xs font-semibold text-foreground truncate">
                {{ status.name || 'Tablet Customer Aktif' }}
              </p>
              <p class="text-[11px] text-muted-foreground">
                {{
                  status.device_meta?.os_family
                    ? `${status.device_meta.os_family.toUpperCase()} · ${status.device_meta.browser_family ?? 'browser'}`
                    : 'Siap menerima pembaruan keranjang secara real-time'
                }}
              </p>
            </div>
            <Button
              size="sm"
              variant="destructive"
              class="h-8 text-xs shrink-0 gap-1.5"
              :disabled="unbinding"
              @click="handleUnbind"
            >
              <HugeiconsIcon :icon="unbinding ? Refresh01Icon : Unlink01Icon" :size="14" :class="{ 'animate-spin': unbinding }" />
              Putuskan
            </Button>
          </div>

          <!-- Pairing QR / Code Display -->
          <div v-else-if="pairingData" class="rounded-xl border border-dashed border-primary/40 bg-primary/5 p-4 space-y-4">
            <div class="flex flex-col sm:flex-row items-center gap-4">
              <div
                v-if="qrDataUrl"
                class="rounded-xl bg-white p-2 border border-border shadow-xs shrink-0"
              >
                <img :src="qrDataUrl" alt="QR Pairing Layar Customer" class="w-36 h-36" />
              </div>

              <div class="flex-1 space-y-3 text-center sm:text-left">
                <div class="space-y-1">
                  <p class="text-xs text-muted-foreground">
                    Pindai QR di samping atau buka <span class="font-medium text-foreground">/customer-display</span> di tablet lalu masukkan kode:
                  </p>
                  <div class="flex items-center justify-center sm:justify-start gap-2 pt-1">
                    <span class="text-2xl font-bold tracking-[0.2em] text-foreground tabular-nums">
                      {{ pairingData.pairing_code }}
                    </span>
                    <Button size="icon" variant="outline" class="h-8 w-8" @click="handleCopyCode">
                      <HugeiconsIcon v-if="copied" :icon="CheckmarkCircle02Icon" :size="15" class="text-emerald-600" />
                      <HugeiconsIcon v-else :icon="Copy01Icon" :size="15" />
                    </Button>
                  </div>
                </div>

                <div class="flex items-center justify-center sm:justify-start gap-2 text-xs text-muted-foreground tabular-nums">
                  <span v-if="remainingSeconds > 0">
                    Berlaku {{ formattedCountdown }}
                  </span>
                  <span v-else class="text-destructive font-medium">
                    Kode kedaluwarsa
                  </span>
                  <span>·</span>
                  <button
                    type="button"
                    class="text-primary hover:underline font-medium"
                    :disabled="generating"
                    @click="generateCode"
                  >
                    Buat kode baru
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- Generate Pairing Button -->
          <Button
            v-else
            size="sm"
            class="w-full justify-center gap-2"
            :disabled="generating || !isDeviceRegistered"
            @click="generateCode"
          >
            <HugeiconsIcon :icon="generating ? Refresh01Icon : Tablet01Icon" :size="15" :class="{ 'animate-spin': generating }" />
            {{ generating ? 'Membuat Kode Pairing...' : 'Buat Kode & QR Pairing Tablet' }}
          </Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
