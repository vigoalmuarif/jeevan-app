<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import QRCode from 'qrcode'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import { Copy, ExternalLink, Printer, QrCode, RefreshCw } from '@lucide/vue'
import { qrOrderService } from '../../services/qr-order.service'
import type { DiningTable } from '../../types/sales.types'
import type { TableQrInfo } from '../../types/qr-order.types'
import { extractApiError } from '../../utils/format'

const props = defineProps<{
  open: boolean
  table: DiningTable | null
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
}>()

const loading = ref(false)
const actionLoading = ref(false)
const qrInfo = ref<TableQrInfo | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)

const fullQrUrl = computed(() => {
  if (!qrInfo.value) return ''
  return `${window.location.origin}${qrInfo.value.qr_path}`
})

async function renderQrCanvas() {
  await nextTick()
  if (!canvasRef.value || !fullQrUrl.value) return
  await QRCode.toCanvas(canvasRef.value, fullQrUrl.value, {
    width: 220,
    margin: 2,
    color: { dark: '#0f172a', light: '#ffffff' },
  })
}

async function loadQr() {
  if (!props.table) return
  loading.value = true
  try {
    qrInfo.value = await qrOrderService.getTableQr(props.table.id)
    await renderQrCanvas()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal memuat QR meja.'))
  } finally {
    loading.value = false
  }
}

async function handleRegenerate() {
  if (!props.table) return
  actionLoading.value = true
  try {
    const res = await qrOrderService.regenerateTableQr(props.table.id)
    qrInfo.value = res.data
    toast.success(res.message)
    await renderQrCanvas()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal memperbarui token QR meja.'))
  } finally {
    actionLoading.value = false
  }
}

async function handleToggle() {
  if (!props.table || !qrInfo.value) return
  actionLoading.value = true
  try {
    const res = await qrOrderService.toggleTableQr(props.table.id, !qrInfo.value.qr_enabled)
    qrInfo.value = res.data
    toast.success(res.message)
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal mengubah status QR meja.'))
  } finally {
    actionLoading.value = false
  }
}

async function handleCopy() {
  if (!fullQrUrl.value) return
  await navigator.clipboard.writeText(fullQrUrl.value)
  toast.success('Link QR meja berhasil disalin.')
}

function handlePrint() {
  if (!canvasRef.value || !qrInfo.value) return
  const dataUrl = canvasRef.value.toDataURL('image/png')
  const win = window.open('', '_blank', 'width=420,height=560')
  if (!win) return
  win.document.write(`
    <html>
      <head>
        <title>QR Meja ${qrInfo.value.code}</title>
        <style>
          body { font-family: Inter, system-ui, sans-serif; display:flex; align-items:center; justify-content:center; min-height:100vh; margin:0; }
          .card { border:2px solid #e2e8f0; border-radius:20px; padding:28px 24px; text-align:center; width:280px; }
          h1 { margin:0 0 4px; font-size:22px; }
          p { margin:0 0 16px; color:#64748b; font-size:13px; }
          img { width:220px; height:220px; }
          .hint { margin-top:14px; font-size:12px; color:#334155; font-weight:600; }
        </style>
      </head>
      <body>
        <div class="card">
          <h1>Meja ${qrInfo.value.code}</h1>
          <p>${qrInfo.value.name}</p>
          <img src="${dataUrl}" />
          <div class="hint">Scan untuk melihat menu &amp; pesan langsung</div>
        </div>
        <script>window.onload = () => { window.print(); }<\/script>
      </body>
    </html>
  `)
  win.document.close()
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      void loadQr()
    }
  },
)
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-[440px] max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden">
      <DialogHeader class="px-6 py-4 border-b shrink-0">
        <DialogTitle class="flex items-center gap-2">
          <QrCode class="size-4 text-primary" />
          <span>QR Self-Order · Meja {{ table?.code }}</span>
        </DialogTitle>
        <DialogDescription>
          Cetak dan tempelkan QR ini di meja agar tamu dapat melihat menu digital dan memesan langsung.
        </DialogDescription>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto px-6 py-5">
        <div v-if="loading" class="flex flex-col items-center justify-center py-10 gap-2 text-muted-foreground">
          <Spinner class="size-6" />
          <span class="text-xs">Memuat QR Meja...</span>
        </div>

        <div v-else-if="qrInfo" class="flex flex-col items-center gap-4">
          <div class="flex items-center gap-2">
            <Badge
              variant="outline"
              :class="qrInfo.qr_enabled
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300'"
            >
              {{ qrInfo.qr_enabled ? 'QR Aktif' : 'QR Nonaktif' }}
            </Badge>
            <Button variant="ghost" size="sm" class="h-7 text-xs" :disabled="actionLoading" @click="handleToggle">
              {{ qrInfo.qr_enabled ? 'Nonaktifkan' : 'Aktifkan' }}
            </Button>
          </div>

          <div class="rounded-2xl border bg-white p-3 shadow-xs">
            <canvas ref="canvasRef" />
          </div>

          <div class="w-full rounded-xl border bg-muted/40 px-3 py-2 text-center text-xs text-muted-foreground break-all">
            {{ fullQrUrl }}
          </div>

          <div class="flex w-full flex-wrap items-center justify-center gap-2">
            <Button variant="outline" size="sm" class="gap-1.5 text-xs" @click="handleCopy">
              <Copy class="size-3.5" />
              Salin Link
            </Button>
            <Button variant="outline" size="sm" class="gap-1.5 text-xs" as="a" :href="fullQrUrl" target="_blank">
              <ExternalLink class="size-3.5" />
              Buka Menu
            </Button>
            <Button variant="outline" size="sm" class="gap-1.5 text-xs" @click="handlePrint">
              <Printer class="size-3.5" />
              Cetak Tent Card
            </Button>
          </div>
        </div>
      </div>

      <DialogFooter class="mx-0 mb-0 px-6 py-4 border-t shrink-0 bg-muted/40 sm:justify-between">
        <Button
          variant="ghost"
          size="sm"
          class="gap-1.5 text-xs text-amber-700 hover:text-amber-800 dark:text-amber-400"
          :disabled="actionLoading || loading"
          @click="handleRegenerate"
        >
          <RefreshCw class="size-3.5" :class="{ 'animate-spin': actionLoading }" />
          Rotasi Token QR
        </Button>
        <Button variant="outline" @click="emit('update:open', false)">Tutup</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
