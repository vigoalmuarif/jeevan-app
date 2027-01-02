<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { openBackendPdf } from '@/core/printing/pdf-download'
import {
  ArrowRight,
  Ban,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Printer,
  Send,
  Trash2,
} from '@lucide/vue'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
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
import { Label } from '@/components/ui/label'
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@/components/ui/number-field'
import { Textarea } from '@/components/ui/textarea'
import { useCan } from '@/core/composables/useCan'
import { normalizeError } from '@/lib/errors'
import { toast } from 'vue-sonner'
import { STOCK_TRANSFER_STATUS_META } from '../../config/stock-transfer-columns'
import { stockTransferService } from '../../services/stock-transfer.service'
import type { StockTransfer, StockTransferItem } from '../../types/stock-transfer.types'

const props = defineProps<{
  open: boolean
  transferId?: number
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  changed: []
  edit: [transferId: number]
}>()

const router = useRouter()
const { can } = useCan()

const loading = ref(false)
const acting = ref(false)
const transfer = ref<StockTransfer | null>(null)

const receiveUnitsMap = ref<Record<number, number>>({})
const receiveNotes = ref('')

const showShipConfirm = ref(false)
const showDeleteConfirm = ref(false)
const showCancelDialog = ref(false)
const cancelReason = ref('')

const qtyFmt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })
const moneyFmt = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 2,
})
const dateFmt = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
})
const dateTimeFmt = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

function formatDate(raw?: string | null): string {
  if (!raw) return '-'
  const d = new Date(raw)
  return Number.isNaN(d.getTime()) ? raw : dateFmt.format(d)
}

function formatDateTime(raw?: string | null): string {
  if (!raw) return '-'
  const d = new Date(raw)
  return Number.isNaN(d.getTime()) ? raw : dateTimeFmt.format(d)
}

function escapeHtml(text: unknown): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const canEditTransfer = computed(
  () => transfer.value?.can_edit ?? (transfer.value?.status === 'draft' && can('inventory.transfer.create')),
)

const canDeleteTransfer = computed(
  () => transfer.value?.can_delete ?? (transfer.value?.status === 'draft' && can('inventory.transfer.create')),
)

const canShipTransfer = computed(
  () => transfer.value?.can_ship ?? (transfer.value?.status === 'draft' && can('inventory.transfer.ship')),
)

const canReceiveMode = computed(
  () => transfer.value?.can_receive ?? (transfer.value?.status === 'shipped' && can('inventory.transfer.receive')),
)

const canCancelTransfer = computed(
  () =>
    transfer.value?.can_cancel ??
    (Boolean(transfer.value && (transfer.value.status === 'draft' || transfer.value.status === 'shipped')) &&
      can('inventory.transfer.cancel')),
)

const statusMeta = computed(() => {
  if (!transfer.value) return null
  return STOCK_TRANSFER_STATUS_META[transfer.value.status] ?? {
    label: transfer.value.status,
    variant: 'secondary' as const,
    badgeClass: 'border-border bg-muted text-muted-foreground',
  }
})

const hasAnyReceiveVariance = computed(() => {
  if (!transfer.value) return false
  return transfer.value.items.some((item) => {
    const shipped = Number(item.unit_quantity)
    const entered = Number(receiveUnitsMap.value[item.id] ?? shipped)
    return Math.abs(shipped - entered) > 0.0001
  })
})

const hasRecordedVariance = computed(() => {
  if (!transfer.value) return false
  return transfer.value.items.some(item => Number(item.variance_base_quantity ?? 0) > 0.0001)
})

function initReceiveMap(data: StockTransfer) {
  const map: Record<number, number> = {}
  for (const item of data.items) {
    map[item.id] = Number(item.unit_quantity)
  }
  receiveUnitsMap.value = map
  receiveNotes.value = ''
}

function fillFullShippedQuantities() {
  if (!transfer.value) return
  initReceiveMap(transfer.value)
}

async function loadDetail(id: number) {
  loading.value = true
  try {
    const data = await stockTransferService.show(id)
    transfer.value = data
    initReceiveMap(data)
  } catch (err) {
    toast.error(normalizeError(err).message || 'Gagal memuat detail transfer stok.')
    emit('update:open', false)
  } finally {
    loading.value = false
  }
}

watch(
  () => [props.open, props.transferId] as const,
  ([isOpen, id]) => {
    if (!isOpen) {
      showShipConfirm.value = false
      showDeleteConfirm.value = false
      showCancelDialog.value = false
      cancelReason.value = ''
      return
    }
    if (id) {
      void loadDetail(id)
    }
  },
  { immediate: true },
)

async function handleShip() {
  if (!transfer.value) return
  acting.value = true
  try {
    const updated = await stockTransferService.ship(transfer.value.id)
    transfer.value = updated
    initReceiveMap(updated)
    showShipConfirm.value = false
    toast.success('Transfer stok berhasil dikirim dan stok gudang asal dikurangi.')
    emit('changed')
  } catch (err) {
    toast.error(normalizeError(err).message || 'Gagal mengirim transfer stok.')
  } finally {
    acting.value = false
  }
}

async function handleReceive() {
  if (!transfer.value) return
  if (hasAnyReceiveVariance.value && !receiveNotes.value.trim()) {
    toast.error('Catatan penerimaan wajib diisi bila jumlah diterima berbeda dari yang dikirim.')
    return
  }

  acting.value = true
  try {
    const receivedUnits: Record<number, string> = {}
    for (const item of transfer.value.items) {
      const val = receiveUnitsMap.value[item.id] ?? Number(item.unit_quantity)
      receivedUnits[item.id] = String(val)
    }

    const updated = await stockTransferService.receive(transfer.value.id, {
      received_units: receivedUnits,
      receive_notes: receiveNotes.value.trim() || null,
    })
    transfer.value = updated
    toast.success('Transfer stok berhasil diterima di gudang tujuan.')
    emit('changed')
  } catch (err) {
    toast.error(normalizeError(err).message || 'Gagal memproses penerimaan barang.')
  } finally {
    acting.value = false
  }
}

async function handleCancel() {
  if (!transfer.value) return
  if (cancelReason.value.trim().length < 3) {
    toast.error('Alasan pembatalan wajib diisi minimal 3 karakter.')
    return
  }

  acting.value = true
  try {
    const updated = await stockTransferService.cancel(transfer.value.id, cancelReason.value.trim())
    transfer.value = updated
    showCancelDialog.value = false
    cancelReason.value = ''
    toast.success('Transfer stok berhasil dibatalkan.')
    emit('changed')
  } catch (err) {
    toast.error(normalizeError(err).message || 'Gagal membatalkan transfer stok.')
  } finally {
    acting.value = false
  }
}

async function handleDelete() {
  if (!transfer.value) return
  acting.value = true
  try {
    await stockTransferService.destroy(transfer.value.id)
    showDeleteConfirm.value = false
    toast.success('Draft transfer stok berhasil dihapus.')
    emit('update:open', false)
    emit('changed')
  } catch (err) {
    toast.error(normalizeError(err).message || 'Gagal menghapus draft transfer stok.')
  } finally {
    acting.value = false
  }
}

function goToStockRequest() {
  if (!transfer.value?.stock_request_id) return
  emit('update:open', false)
  void router.push({
    path: '/inventory/stock-requests',
    query: { highlight: String(transfer.value.stock_request_id) },
  })
}

function formatLineQty(val: string | number | null | undefined, code?: string | null): string {
  if (val === null || val === undefined || val === '') return '-'
  const num = Number(val)
  if (Number.isNaN(num)) return '-'
  return `${qtyFmt.format(num)}${code ? ` ${code}` : ''}`
}

function getItemDisplayName(item: StockTransferItem): string {
  const variant = item.variant_name ? ` / ${item.variant_name}` : ''
  return `${item.product_name ?? 'Produk'}${variant}`
}

function printSuratJalanPdf() {
  const doc = transfer.value
  if (!doc) return
  void openBackendPdf(`/stock-transfers/${doc.id}/pdf`, {
    filename: `${doc.document_number}.pdf`,
  })
}

// Legacy browser print fallback retained for reference
void printSuratJalan
function printSuratJalan() {
  const doc = transfer.value
  if (!doc) return

  const win = window.open('', '_blank', 'width=900,height=700')
  if (!win) {
    toast.error('Pop-up diblokir browser. Izinkan pop-up untuk mencetak Surat Jalan.')
    return
  }

  const rowsHtml = doc.items
    .map((item, i) => {
      const shippedText = formatLineQty(item.unit_quantity, item.unit_code)
      const receivedText = doc.status === 'received'
        ? formatLineQty(item.received_unit_quantity ?? item.unit_quantity, item.unit_code)
        : '_____________'

      return `
        <tr>
          <td style="text-align:center;">${i + 1}</td>
          <td>
            <div style="font-weight:600;">${escapeHtml(getItemDisplayName(item))}</div>
            <div style="font-size:11px;color:#555;">SKU: ${escapeHtml(item.sku || '-')}</div>
          </td>
          <td style="text-align:right;font-variant-numeric:tabular-nums;">${escapeHtml(shippedText)}</td>
          <td style="text-align:right;font-variant-numeric:tabular-nums;">${escapeHtml(receivedText)}</td>
          <td>${escapeHtml(item.notes || '-')}</td>
        </tr>
      `
    })
    .join('')

  const statusText = STOCK_TRANSFER_STATUS_META[doc.status]?.label ?? doc.status

  const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Surat Jalan - ${escapeHtml(doc.document_number)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; color: #111; margin: 28px; font-size: 13px; line-height: 1.45; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #111; padding-bottom: 12px; margin-bottom: 18px; }
    .title { font-size: 20px; font-weight: 700; letter-spacing: -0.01em; margin: 0; }
    .sub { font-size: 12px; color: #555; margin-top: 2px; }
    .meta-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px 24px; margin-bottom: 18px; }
    .meta-box { border: 1px solid #ddd; border-radius: 6px; padding: 10px 12px; }
    .meta-label { font-size: 11px; color: #666; text-transform: uppercase; letter-spacing: 0.04em; }
    .meta-value { font-weight: 600; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { border: 1px solid #d4d4d8; padding: 8px 10px; vertical-align: top; }
    th { background: #f4f4f5; text-align: left; font-size: 12px; font-weight: 600; }
    .notes { margin-top: 14px; padding: 10px 12px; border: 1px solid #e4e4e7; border-radius: 6px; background: #fafafa; }
    .signatures { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 40px; text-align: center; }
    .sig-line { margin-top: 56px; border-top: 1px solid #333; padding-top: 6px; font-weight: 600; }
    @media print { body { margin: 12mm; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1 class="title">SURAT JALAN TRANSFER STOK</h1>
      <div class="sub">No. Dokumen: <strong>${escapeHtml(doc.document_number)}</strong></div>
    </div>
    <div style="text-align:right;">
      <div><strong>Status:</strong> ${escapeHtml(statusText)}</div>
      <div><strong>Tanggal:</strong> ${escapeHtml(formatDate(doc.transfer_date))}</div>
      ${doc.stock_request_number ? `<div><strong>Ref. Permintaan:</strong> ${escapeHtml(doc.stock_request_number)}</div>` : ''}
    </div>
  </div>

  <div class="meta-grid">
    <div class="meta-box">
      <div class="meta-label">Gudang Asal (Pengirim)</div>
      <div class="meta-value">${escapeHtml(doc.from_warehouse_name)}</div>
      <div class="sub">${escapeHtml(doc.from_warehouse_role_label || '')}</div>
    </div>
    <div class="meta-box">
      <div class="meta-label">Gudang Tujuan (Penerima)</div>
      <div class="meta-value">${escapeHtml(doc.to_warehouse_name)}</div>
      <div class="sub">${escapeHtml(doc.to_warehouse_role_label || '')}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width:42px;text-align:center;">No</th>
        <th>Produk / Varian</th>
        <th style="width:140px;text-align:right;">Qty Dikirim</th>
        <th style="width:140px;text-align:right;">Qty Diterima</th>
        <th style="width:180px;">Catatan Item</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>

  ${doc.notes || doc.receive_notes ? `
    <div class="notes">
      ${doc.notes ? `<div><strong>Catatan Pengiriman:</strong> ${escapeHtml(doc.notes)}</div>` : ''}
      ${doc.receive_notes ? `<div style="margin-top:4px;"><strong>Catatan Penerimaan:</strong> ${escapeHtml(doc.receive_notes)}</div>` : ''}
    </div>
  ` : ''}

  <div class="signatures">
    <div>
      <div>Dibuat Oleh</div>
      <div class="sig-line">${escapeHtml(doc.created_by_name || '( ........................ )')}</div>
    </div>
    <div>
      <div>Dikirim / Diserahkan</div>
      <div class="sig-line">${escapeHtml(doc.shipped_by_name || '( ........................ )')}</div>
    </div>
    <div>
      <div>Diterima Gudang Tujuan</div>
      <div class="sig-line">${escapeHtml(doc.received_by_name || '( ........................ )')}</div>
    </div>
  </div>
</body>
</html>`

  win.document.open()
  win.document.write(html)
  win.document.close()
  win.focus()
  win.print()
}
</script>

<template>
  <Dialog :open="open" @update:open="val => emit('update:open', val)">
    <DialogContent class="sm:max-w-5xl max-h-[92vh] flex flex-col p-0 overflow-hidden">
      <DialogHeader class="px-6 pt-6 pb-4 border-b border-border/60 shrink-0">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pr-8">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <DialogTitle class="tabular-nums">
                {{ transfer?.document_number || 'Detail Transfer Stok' }}
              </DialogTitle>
              <Badge
                v-if="statusMeta"
                :variant="statusMeta.variant"
                :class="statusMeta.badgeClass"
              >
                {{ statusMeta.label }}
              </Badge>
              <Badge
                v-if="hasRecordedVariance"
                variant="outline"
                class="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
              >
                Ada Selisih Penerimaan
              </Badge>
            </div>
            <DialogDescription>
              Rincian pengiriman, stok gudang terkait, verifikasi penerimaan, dan riwayat dokumen.
            </DialogDescription>
          </div>

          <Button
            v-if="transfer"
            type="button"
            variant="outline"
            size="sm"
            @click="printSuratJalanPdf"
          >
            <Printer class="mr-2 size-4" />
            Cetak PDF Surat Jalan
          </Button>
        </div>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        <div v-if="loading" class="py-12 text-center text-sm text-muted-foreground">
          Memuat detail transfer stok...
        </div>

        <template v-else-if="transfer">
          <!-- Route & Metadata Cards -->
          <div class="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div class="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-2 md:col-span-2">
              <div class="text-xs font-medium text-muted-foreground">Rute Perpindahan Stok</div>
              <div class="flex flex-wrap items-center gap-3">
                <div>
                  <div class="text-sm font-semibold text-foreground">{{ transfer.from_warehouse_name }}</div>
                  <div v-if="transfer.from_warehouse_role_label" class="text-xs text-muted-foreground">
                    {{ transfer.from_warehouse_role_label }}
                  </div>
                </div>
                <ArrowRight class="size-4 text-muted-foreground shrink-0" />
                <div>
                  <div class="text-sm font-semibold text-foreground">{{ transfer.to_warehouse_name }}</div>
                  <div v-if="transfer.to_warehouse_role_label" class="text-xs text-muted-foreground">
                    {{ transfer.to_warehouse_role_label }}
                  </div>
                </div>
              </div>
              <div class="pt-1 flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground">
                <span class="tabular-nums">Tanggal Transfer: <strong class="text-foreground">{{ formatDate(transfer.transfer_date) }}</strong></span>
                <button
                  v-if="transfer.stock_request_number"
                  type="button"
                  class="inline-flex items-center gap-1 text-primary hover:underline tabular-nums"
                  @click="goToStockRequest"
                >
                  Sumber: {{ transfer.stock_request_number }}
                  <ExternalLink class="size-3" />
                </button>
              </div>
            </div>

            <div class="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-1.5 text-xs">
              <div class="font-medium text-muted-foreground mb-1">Jejak Audit</div>
              <div class="flex justify-between gap-2">
                <span class="text-muted-foreground">Dibuat:</span>
                <span class="font-medium text-foreground text-right">{{ transfer.created_by_name || '-' }}</span>
              </div>
              <div v-if="transfer.shipped_at" class="flex justify-between gap-2">
                <span class="text-muted-foreground">Dikirim:</span>
                <span class="font-medium text-foreground text-right tabular-nums">
                  {{ transfer.shipped_by_name || '-' }} · {{ formatDateTime(transfer.shipped_at) }}
                </span>
              </div>
              <div v-if="transfer.received_at" class="flex justify-between gap-2">
                <span class="text-muted-foreground">Diterima:</span>
                <span class="font-medium text-foreground text-right tabular-nums">
                  {{ transfer.received_by_name || '-' }} · {{ formatDateTime(transfer.received_at) }}
                </span>
              </div>
              <div v-if="transfer.cancelled_at" class="flex justify-between gap-2">
                <span class="text-muted-foreground">Dibatalkan:</span>
                <span class="font-medium text-destructive text-right tabular-nums">
                  {{ transfer.cancelled_by_name || '-' }} · {{ formatDateTime(transfer.cancelled_at) }}
                </span>
              </div>
            </div>
          </div>

          <!-- Notes & Cancel Reason -->
          <div
            v-if="transfer.notes || transfer.receive_notes || transfer.cancel_reason"
            class="rounded-lg border border-border/70 bg-card p-3.5 space-y-1.5 text-sm"
          >
            <div v-if="transfer.notes">
              <span class="font-medium text-muted-foreground">Catatan Transfer: </span>
              <span class="text-foreground">{{ transfer.notes }}</span>
            </div>
            <div v-if="transfer.receive_notes">
              <span class="font-medium text-muted-foreground">Catatan Penerimaan: </span>
              <span class="text-foreground">{{ transfer.receive_notes }}</span>
            </div>
            <div v-if="transfer.cancel_reason">
              <span class="font-medium text-destructive">Alasan Pembatalan: </span>
              <span class="text-destructive">{{ transfer.cancel_reason }}</span>
            </div>
          </div>

          <!-- Items Table -->
          <div class="space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 class="text-sm font-semibold text-foreground">
                Rincian Barang ({{ transfer.items.length }} item)
              </h3>
              <Button
                v-if="canReceiveMode"
                type="button"
                variant="outline"
                size="sm"
                @click="fillFullShippedQuantities"
              >
                Isi Sesuai Jumlah Dikirim
              </Button>
            </div>

            <div class="overflow-x-auto rounded-lg border border-border/70">
              <table class="w-full text-sm">
                <thead class="bg-muted/50 text-xs text-muted-foreground">
                  <tr class="border-b border-border/60">
                    <th class="px-3 py-2.5 text-left font-medium">Produk / Varian</th>
                    <th class="px-3 py-2.5 text-right font-medium">Stok Asal → Tujuan</th>
                    <th class="px-3 py-2.5 text-right font-medium">Qty Dikirim</th>
                    <th class="px-3 py-2.5 text-right font-medium">
                      {{ canReceiveMode ? 'Qty Diterima (Verifikasi)' : 'Qty Diterima' }}
                    </th>
                    <th v-if="transfer.status === 'received'" class="px-3 py-2.5 text-right font-medium">Selisih</th>
                    <th v-if="transfer.can_view_cost" class="px-3 py-2.5 text-right font-medium">HPP Satuan Dasar</th>
                    <th class="px-3 py-2.5 text-left font-medium">Catatan</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-border/50">
                  <tr v-for="item in transfer.items" :key="item.id" class="align-top">
                    <td class="px-3 py-2.5">
                      <div class="font-medium text-foreground">{{ getItemDisplayName(item) }}</div>
                      <div class="text-xs text-muted-foreground tabular-nums">SKU: {{ item.sku || '-' }}</div>
                    </td>

                    <td class="px-3 py-2.5 text-right text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                      <span>{{ qtyFmt.format(item.source_stock_quantity ?? 0) }}</span>
                      <span class="mx-1">→</span>
                      <span>{{ qtyFmt.format(item.destination_stock_quantity ?? 0) }}</span>
                      <span class="ml-1">{{ item.base_unit_code || item.unit_code || '' }}</span>
                    </td>

                    <td class="px-3 py-2.5 text-right font-medium text-foreground tabular-nums whitespace-nowrap">
                      <div>{{ formatLineQty(item.unit_quantity, item.unit_code) }}</div>
                      <div
                        v-if="Number(item.conversion_rate || 1) !== 1"
                        class="text-xs font-normal text-muted-foreground tabular-nums"
                      >
                        = {{ formatLineQty(item.base_quantity, item.base_unit_code) }}
                      </div>
                    </td>

                    <td class="px-3 py-2.5 text-right tabular-nums">
                      <template v-if="canReceiveMode">
                        <div class="ml-auto w-[170px]">
                          <NumberField
                            v-model="receiveUnitsMap[item.id]"
                            :min="0"
                            :max="Number(item.unit_quantity)"
                            :step="1"
                            :step-snapping="false"
                            :format-options="{ maximumFractionDigits: 4 }"
                            locale="id-ID"
                          >
                            <NumberFieldContent>
                              <NumberFieldDecrement />
                              <NumberFieldInput class="tabular-nums" />
                              <NumberFieldIncrement />
                            </NumberFieldContent>
                          </NumberField>
                          <div class="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                            <span>{{ item.unit_code }}</span>
                            <span
                              v-if="Math.abs(Number(item.unit_quantity) - Number(receiveUnitsMap[item.id] ?? item.unit_quantity)) > 0.0001"
                              class="text-amber-600 dark:text-amber-400 font-medium"
                            >
                              Selisih: {{ qtyFmt.format(Number(item.unit_quantity) - Number(receiveUnitsMap[item.id] ?? item.unit_quantity)) }}
                            </span>
                          </div>
                        </div>
                      </template>
                      <template v-else>
                        <span v-if="transfer.status === 'received'" class="font-medium text-foreground">
                          {{ formatLineQty(item.received_unit_quantity ?? item.unit_quantity, item.unit_code) }}
                        </span>
                        <span v-else class="text-muted-foreground">-</span>
                      </template>
                    </td>

                    <td v-if="transfer.status === 'received'" class="px-3 py-2.5 text-right tabular-nums">
                      <Badge
                        v-if="Number(item.variance_unit_quantity ?? 0) > 0.0001"
                        variant="outline"
                        class="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 tabular-nums"
                      >
                        -{{ formatLineQty(item.variance_unit_quantity, item.unit_code) }}
                      </Badge>
                      <span v-else class="text-xs text-muted-foreground">0</span>
                    </td>

                    <td v-if="transfer.can_view_cost" class="px-3 py-2.5 text-right tabular-nums whitespace-nowrap">
                      <span v-if="item.unit_cost !== null && item.unit_cost !== undefined">
                        {{ moneyFmt.format(item.unit_cost) }}
                      </span>
                      <span v-else class="text-xs text-muted-foreground">Menunggu kirim</span>
                    </td>

                    <td class="px-3 py-2.5 text-xs text-muted-foreground">
                      {{ item.notes || '-' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- Receive Notes input -->
            <div v-if="canReceiveMode" class="space-y-1.5 pt-1">
              <Label>
                Catatan Penerimaan
                <span v-if="hasAnyReceiveVariance" class="text-destructive">* (Wajib diisi karena ada selisih jumlah)</span>
                <span v-else class="text-xs text-muted-foreground font-normal">(Opsional)</span>
              </Label>
              <Textarea
                v-model="receiveNotes"
                rows="2"
                placeholder="Mis. Barang diterima lengkap atau jelaskan penyebab selisih (rusak/hilang di perjalanan)..."
              />
            </div>
          </div>
        </template>
      </div>

      <DialogFooter class="px-6 py-4 mx-0 mb-0 border-t border-border/60 bg-muted/20 flex-wrap justify-between gap-2 shrink-0">
        <div class="flex flex-wrap items-center gap-2">
          <Button
            v-if="canDeleteTransfer"
            type="button"
            variant="outline"
            class="text-destructive hover:text-destructive"
            :disabled="acting"
            @click="showDeleteConfirm = true"
          >
            <Trash2 class="mr-1.5 size-4" />
            Hapus Draft
          </Button>
          <Button
            v-if="canCancelTransfer"
            type="button"
            variant="outline"
            class="text-destructive hover:text-destructive"
            :disabled="acting"
            @click="showCancelDialog = true"
          >
            <Ban class="mr-1.5 size-4" />
            Batalkan Transfer
          </Button>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            :disabled="acting"
            @click="emit('update:open', false)"
          >
            Tutup
          </Button>

          <Button
            v-if="canEditTransfer"
            type="button"
            variant="outline"
            :disabled="acting"
            @click="emit('edit', transfer!.id)"
          >
            <Edit3 class="mr-1.5 size-4" />
            Ubah Draft
          </Button>

          <Button
            v-if="canShipTransfer"
            type="button"
            :disabled="acting"
            @click="showShipConfirm = true"
          >
            <Send class="mr-1.5 size-4" />
            Kirim Barang
          </Button>

          <Button
            v-if="canReceiveMode"
            type="button"
            :disabled="acting"
            @click="handleReceive"
          >
            <CheckCircle2 class="mr-1.5 size-4" />
            {{ acting ? 'Memproses...' : 'Konfirmasi Terima Barang' }}
          </Button>
        </div>
      </DialogFooter>
    </DialogContent>

    <!-- Confirm Ship AlertDialog -->
    <AlertDialog v-model:open="showShipConfirm">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Kirim Transfer Stok Sekarang?</AlertDialogTitle>
          <AlertDialogDescription>
            Stok di <span class="font-semibold text-foreground">{{ transfer?.from_warehouse_name }}</span> akan langsung dikurangi dan HPP saat ini akan dikunci sebagai nilai pindah stok hingga diterima oleh <span class="font-semibold text-foreground">{{ transfer?.to_warehouse_name }}</span>.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="acting">Batal</AlertDialogCancel>
          <Button :disabled="acting" @click="handleShip">
            {{ acting ? 'Mengirim...' : 'Ya, Kirim Sekarang' }}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <!-- Confirm Delete AlertDialog -->
    <AlertDialog v-model:open="showDeleteConfirm">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus Draft Transfer Stok?</AlertDialogTitle>
          <AlertDialogDescription>
            Draft <span class="font-semibold text-foreground">{{ transfer?.document_number }}</span> akan dihapus.
            <template v-if="transfer?.stock_request_number">
              Kuota pemenuhan pada Permintaan Stok <span class="font-semibold text-foreground">{{ transfer.stock_request_number }}</span> akan dikembalikan otomatis.
            </template>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="acting">Batal</AlertDialogCancel>
          <Button variant="destructive" :disabled="acting" @click="handleDelete">
            {{ acting ? 'Menghapus...' : 'Ya, Hapus Draft' }}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <!-- Cancel Reason Dialog -->
    <Dialog v-model:open="showCancelDialog">
      <DialogContent class="sm:max-w-md p-0 overflow-hidden">
        <DialogHeader class="px-6 pt-6 pb-4 border-b border-border/60">
          <DialogTitle>Batalkan Transfer Stok</DialogTitle>
          <DialogDescription>
            <template v-if="transfer?.status === 'shipped'">
              Transfer ini sedang dalam pengiriman. Pembatalan akan mengembalikan stok beserta HPP ke {{ transfer.from_warehouse_name }}.
            </template>
            <template v-else>
              Berikan alasan pembatalan draft transfer {{ transfer?.document_number }}.
            </template>
          </DialogDescription>
        </DialogHeader>
        <div class="px-6 py-4 space-y-2">
          <Label>Alasan Pembatalan *</Label>
          <Textarea
            v-model="cancelReason"
            rows="3"
            placeholder="Mis. Salah gudang tujuan atau pengiriman dibatalkan..."
          />
        </div>
        <DialogFooter class="px-6 py-4 mx-0 mb-0 border-t border-border/60 bg-muted/20">
          <Button type="button" variant="outline" :disabled="acting" @click="showCancelDialog = false">
            Tutup
          </Button>
          <Button type="button" variant="destructive" :disabled="acting" @click="handleCancel">
            {{ acting ? 'Membatalkan...' : 'Konfirmasi Batalkan' }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </Dialog>
</template>
