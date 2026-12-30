<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  CheckmarkCircle01Icon,
  Clock01Icon,
  Copy01Icon,
  Key01Icon,
} from '@hugeicons/core-free-icons'
import { toast } from 'vue-sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { PosDevicePairingResponse } from '../../types/pos-device.types'

const props = defineProps<{
  open: boolean
  pairing: PosDevicePairingResponse | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const copied = ref(false)
const remainingSeconds = ref(0)
let timer: ReturnType<typeof setInterval> | null = null

function updateCountdown() {
  if (!props.pairing?.pairing_code_expires_at) {
    remainingSeconds.value = 0
    return
  }
  const diff = Math.floor(
    (new Date(props.pairing.pairing_code_expires_at).getTime() - Date.now()) / 1000,
  )
  remainingSeconds.value = Math.max(0, diff)
}

const formattedCountdown = computed(() => {
  const mins = Math.floor(remainingSeconds.value / 60)
  const secs = remainingSeconds.value % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
})

const isExpired = computed(() => remainingSeconds.value <= 0)

watch(
  () => [props.open, props.pairing] as const,
  ([isOpen]) => {
    copied.value = false
    if (timer) {
      clearInterval(timer)
      timer = null
    }
    if (isOpen && props.pairing) {
      updateCountdown()
      timer = setInterval(updateCountdown, 1000)
    }
  },
  { immediate: true },
)

onUnmounted(() => {
  if (timer) clearInterval(timer)
})

async function handleCopy() {
  if (!props.pairing?.pairing_code) return
  try {
    await navigator.clipboard.writeText(props.pairing.pairing_code)
    copied.value = true
    toast.success('Kode aktivasi disalin ke clipboard.')
    setTimeout(() => {
      copied.value = false
    }, 2500)
  } catch {
    toast.error('Gagal menyalin kode. Salin secara manual dari layar.')
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-md">
      <DialogHeader class="pr-8">
        <DialogTitle class="flex items-center gap-2">
          <HugeiconsIcon :icon="Key01Icon" class="size-5 text-primary" aria-hidden="true" />
          Kode Aktivasi Perangkat Kasir
        </DialogTitle>
        <DialogDescription>
          Masukkan kode ini sekali pakai pada browser komputer/tablet
          <strong class="text-foreground">{{ pairing?.device.name }}</strong>
          ({{ pairing?.device.code }}) di menu Kasir POS.
        </DialogDescription>
      </DialogHeader>

      <div v-if="pairing" class="flex flex-col gap-4 py-2">
        <div class="flex flex-col items-center gap-3 rounded-xl border bg-muted/40 p-6 text-center">
          <span class="text-xs font-medium text-muted-foreground">
            {{ pairing.device.branch?.name ?? 'Cabang Terikat' }}
          </span>
          <div class="select-all text-3xl font-bold tracking-[0.2em] text-foreground tabular-nums">
            {{ pairing.pairing_code }}
          </div>
          <div class="flex items-center gap-2">
            <Badge :variant="isExpired ? 'destructive' : 'secondary'" class="gap-1 tabular-nums">
              <HugeiconsIcon :icon="Clock01Icon" class="size-3" aria-hidden="true" />
              {{ isExpired ? 'Kode Kedaluwarsa' : `Berlaku ${formattedCountdown}` }}
            </Badge>
          </div>
          <Button type="button" variant="outline" size="sm" :disabled="isExpired" @click="handleCopy">
            <HugeiconsIcon
              :icon="copied ? CheckmarkCircle01Icon : Copy01Icon"
              data-icon="inline-start"
              aria-hidden="true"
            />
            {{ copied ? 'Tersalin' : 'Salin Kode Aktivasi' }}
          </Button>
        </div>

        <ol class="flex flex-col gap-1.5 rounded-lg border bg-background p-3.5 text-xs text-muted-foreground">
          <li>1. Buka aplikasi Jeevan pada perangkat fisik tujuan (PC/Tablet kasir).</li>
          <li>2. Login akun kasir atau Owner, lalu buka menu <strong>Kasir POS</strong>.</li>
          <li>3. Masukkan kode aktivasi di atas untuk mengikat browser tersebut secara permanen.</li>
          <li>4. Kode ini hanya ditampilkan satu kali demi keamanan.</li>
        </ol>
      </div>

      <DialogFooter>
        <Button type="button" @click="emit('update:open', false)">
          Selesai
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
