<script setup lang="ts">
import { ref, watch } from 'vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  Alert02Icon,
  ComputerIcon,
  SecurityCheckIcon,
} from '@hugeicons/core-free-icons'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { normalizeError } from '@/lib/errors'
import { posDeviceService } from '../../services/pos-device.service'
import type { PosDeviceItem } from '../../types/pos-device.types'

const props = defineProps<{
  open: boolean
  deviceId: number | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const loading = ref(false)
const errorMessage = ref('')
const detail = ref<PosDeviceItem | null>(null)

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function eventLabel(type: string): { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' } {
  switch (type) {
    case 'created':
      return { label: 'Slot Dibuat', variant: 'secondary' }
    case 'pairing_generated':
      return { label: 'Kode Aktivasi Baru', variant: 'outline' }
    case 'activated':
      return { label: 'Perangkat Diaktivasi', variant: 'default' }
    case 'quick_registered':
      return { label: 'Aktivasi Langsung', variant: 'default' }
    case 'unbound':
      return { label: 'Perangkat Direset / Unbind', variant: 'outline' }
    case 'suspended':
      return { label: 'Ditangguhkan', variant: 'destructive' }
    case 'resumed':
      return { label: 'Diaktifkan Kembali', variant: 'default' }
    case 'revoked':
      return { label: 'Dicabut Permanen', variant: 'destructive' }
    case 'anomaly_detected':
      return { label: 'Anomali OS/Browser', variant: 'destructive' }
    case 'clone_suspected':
      return { label: 'Indikasi Kloning Cookie', variant: 'destructive' }
    default:
      return { label: type, variant: 'secondary' }
  }
}

async function fetchDetail() {
  if (!props.deviceId) return
  loading.value = true
  errorMessage.value = ''
  try {
    detail.value = await posDeviceService.show(props.deviceId)
  } catch (err) {
    errorMessage.value = normalizeError(err).message
  } finally {
    loading.value = false
  }
}

watch(
  () => [props.open, props.deviceId] as const,
  ([isOpen, id]) => {
    if (isOpen && id) {
      void fetchDetail()
    }
  },
  { immediate: true },
)
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
      <DialogHeader class="shrink-0 border-b bg-muted/20 px-5 py-4 pr-10">
        <DialogTitle class="flex items-center gap-2">
          <HugeiconsIcon :icon="SecurityCheckIcon" class="size-5 text-primary" aria-hidden="true" />
          Detail &amp; Audit Keamanan Perangkat
        </DialogTitle>
        <DialogDescription>
          Informasi sidik lingkungan, sesi terakhir, dan riwayat keamanan perangkat kasir.
        </DialogDescription>
      </DialogHeader>

      <div class="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <div v-if="loading" class="flex flex-col gap-3">
          <Skeleton class="h-24 w-full rounded-lg" />
          <Skeleton class="h-44 w-full rounded-lg" />
        </div>

        <Alert v-else-if="errorMessage" variant="destructive">
          <HugeiconsIcon :icon="Alert02Icon" class="size-4" aria-hidden="true" />
          <AlertTitle>Gagal memuat detail perangkat</AlertTitle>
          <AlertDescription class="flex items-center justify-between gap-2">
            <span>{{ errorMessage }}</span>
            <Button size="sm" variant="outline" @click="fetchDetail">Coba Lagi</Button>
          </AlertDescription>
        </Alert>

        <div v-else-if="detail" class="flex flex-col gap-5">
          <div class="grid gap-3 rounded-xl border bg-muted/25 p-4 text-xs sm:grid-cols-2">
            <div class="flex flex-col gap-1">
              <span class="text-muted-foreground">Nama &amp; Kode</span>
              <div class="flex items-center gap-2 font-semibold text-foreground">
                <HugeiconsIcon :icon="ComputerIcon" class="size-4 text-primary" aria-hidden="true" />
                <span>{{ detail.name }}</span>
                <Badge variant="outline" class="tabular-nums">{{ detail.code }}</Badge>
              </div>
            </div>
            <div class="flex flex-col gap-1">
              <span class="text-muted-foreground">Cabang Terikat</span>
              <span class="font-medium text-foreground">{{ detail.branch?.name ?? '—' }}</span>
            </div>
            <div class="flex flex-col gap-1">
              <span class="text-muted-foreground">Lingkungan Terdaftar (OS / Browser)</span>
              <span class="font-medium capitalize text-foreground">
                {{
                  detail.device_fingerprint_meta
                    ? `${detail.device_fingerprint_meta.os_family ?? '-'} · ${detail.device_fingerprint_meta.browser_family ?? '-'} (${detail.device_fingerprint_meta.device_type ?? '-'})`
                    : 'Belum terikat ke browser'
                }}
              </span>
            </div>
            <div class="flex flex-col gap-1">
              <span class="text-muted-foreground">IP Terakhir &amp; Aktivitas</span>
              <span class="font-medium text-foreground tabular-nums">
                {{ detail.last_ip_address ?? '—' }} · {{ formatDateTime(detail.last_seen_at) }}
              </span>
            </div>
            <div class="flex flex-col gap-1">
              <span class="text-muted-foreground">Kasir Terakhir Aktif</span>
              <span class="font-medium text-foreground">{{ detail.active_user?.name ?? '—' }}</span>
            </div>
            <div class="flex flex-col gap-1">
              <span class="text-muted-foreground">Prefix Token (Audit)</span>
              <span class="font-medium text-foreground tabular-nums">
                {{ detail.token_prefix ? `${detail.token_prefix}••••••••` : 'Belum ada token' }}
              </span>
            </div>
          </div>

          <div class="flex flex-col gap-2.5">
            <h3 class="text-sm font-semibold text-foreground">Riwayat Aktivitas &amp; Keamanan (30 Terbaru)</h3>
            <div
              v-if="!detail.events || detail.events.length === 0"
              class="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground"
            >
              Belum ada catatan aktivitas untuk perangkat ini.
            </div>
            <div v-else class="flex flex-col divide-y rounded-lg border">
              <div
                v-for="ev in detail.events"
                :key="ev.id"
                class="flex flex-wrap items-start justify-between gap-2 px-3.5 py-2.5 text-xs"
              >
                <div class="flex flex-col gap-1">
                  <div class="flex items-center gap-2">
                    <Badge :variant="eventLabel(ev.event_type).variant" class="text-[10px]">
                      {{ eventLabel(ev.event_type).label }}
                    </Badge>
                    <span v-if="ev.user" class="font-medium text-foreground">{{ ev.user.name }}</span>
                  </div>
                  <span v-if="ev.ip_address" class="text-[11px] text-muted-foreground tabular-nums">
                    IP: {{ ev.ip_address }}
                  </span>
                </div>
                <span class="text-[11px] text-muted-foreground tabular-nums">
                  {{ formatDateTime(ev.created_at) }}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="flex shrink-0 items-center justify-end border-t bg-muted/25 px-5 py-3.5">
        <Button type="button" variant="outline" @click="emit('update:open', false)">Tutup</Button>
      </div>
    </DialogContent>
  </Dialog>
</template>
