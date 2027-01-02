<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import {
  CheckmarkCircle02Icon,
  Edit01Icon,
  PrinterIcon,
  SentIcon,
  ShoppingCart01Icon,
  Store01Icon,
  TruckDeliveryIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { openBackendPdf } from '@/core/printing/pdf-download'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DatePicker } from '@/components/ui/date-picker'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import { useCan } from '@/core/composables/useCan'
import { normalizeError } from '@/lib/errors'
import { toast } from 'vue-sonner'
import { STOCK_REQUEST_STATUS_META } from '../../config/stock-request-columns'
import { stockRequestService } from '../../services/stock-request.service'
import type {
  StockRequest,
  StockRequestOptions,
  StockRequestStatus,
} from '../../types/stock-request.types'

const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  requestId?: number
  options?: StockRequestOptions
}>()
const emit = defineEmits<{
  changed: []
  edit: [req: StockRequest]
}>()

const { can } = useCan()
const detail = ref<StockRequest | null>(null)
const loading = ref(false)
const actionLoading = ref(false)

// Inline partial approval quantities (unit-based)
const approvalQuantities = reactive<Record<number, number | string>>({})

// Modals
const showRejectModal = ref(false)
const rejectReason = ref('')

const showCancelModal = ref(false)
const cancelReason = ref('')

const showTransferModal = ref(false)
const transferFromWarehouseId = ref<string>('')
const transferDate = ref<string>(new Date().toISOString().slice(0, 10))
const transferNotes = ref('')
const transferItemsQty = reactive<Record<number, number>>({})

const showPrModal = ref(false)
const prWarehouseId = ref<string>('')
const prRequiredDate = ref<string | null>(null)
const prNotes = ref('')
const prItemsQty = reactive<Record<number, number>>({})

const qtyFmt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })
const dateFmt = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' })
const dateTimeFmt = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' })

const warehousePool = computed(() =>
  props.options?.source_warehouses?.length
    ? props.options.source_warehouses
    : (props.options?.warehouses ?? []),
)

const transferSourceWarehouseOptions = computed(() => {
  const destId = detail.value?.destination_warehouse_id
  const accessible = props.options?.accessible_source_warehouse_ids
  return warehousePool.value.filter((w) => {
    if (w.id === destId) return false
    if (Array.isArray(accessible)) {
      return accessible.includes(w.id)
    }
    return true
  })
})

const prTargetWarehouseOptions = computed(() => warehousePool.value)

const canEditRequest = computed(
  () => detail.value?.can_edit ?? (detail.value?.status === 'draft' && (can('inventory.request.create') || can('inventory.transfer.create'))),
)
const canSubmitRequest = computed(
  () => detail.value?.can_submit ?? (detail.value?.status === 'draft' && (can('inventory.request.create') || can('inventory.transfer.create'))),
)
const canApprove = computed(
  () => detail.value?.can_approve ?? (detail.value?.status === 'submitted' && (can('inventory.request.approve') || can('inventory.transfer.approve'))),
)
const canReject = computed(
  () => detail.value?.can_reject ?? (detail.value?.status === 'submitted' && (can('inventory.request.approve') || can('inventory.transfer.approve'))),
)
const canCancel = computed(
  () =>
    detail.value?.can_cancel ??
    (Boolean(detail.value && (detail.value.status === 'draft' || detail.value.status === 'submitted')) &&
      (can('inventory.request.cancel') || can('inventory.transfer.cancel') || can('inventory.request.create'))),
)
const canCreateTransfer = computed(
  () =>
    detail.value?.can_convert_to_transfer ??
    (can('inventory.request.approve') || can('inventory.transfer.create') || can('inventory.transfer.ship')),
)
const canCreatePr = computed(
  () =>
    detail.value?.can_create_purchase_request ??
    (Boolean(detail.value?.can_convert_to_purchase_request) &&
      (can('inventory.request.approve') || can('purchase.request.create'))),
)

const statusBadge = computed(() => {
  const st = detail.value?.status as StockRequestStatus | undefined
  if (!st) return null
  return STOCK_REQUEST_STATUS_META[st] ?? { label: st, badgeClass: '' }
})

const hasRemainingToFulfill = computed(() => {
  if (!detail.value?.items?.length) return false
  return detail.value.items.some(it => (it.remaining_unit_quantity ?? 0) > 0.0001)
})

function formatDate(d?: string | null) {
  if (!d) return '-'
  const parsed = new Date(d)
  return Number.isNaN(parsed.getTime()) ? d : dateFmt.format(parsed)
}

function formatDateTime(d?: string | null) {
  if (!d) return '-'
  const parsed = new Date(d)
  return Number.isNaN(parsed.getTime()) ? d : dateTimeFmt.format(parsed)
}

function syncApprovalDefaults(req: StockRequest) {
  for (const key of Object.keys(approvalQuantities)) {
    delete approvalQuantities[Number(key)]
  }
  for (const it of req.items) {
    if (it.id) {
      approvalQuantities[it.id] = it.approved_unit_quantity ?? it.unit_quantity
    }
  }
}

async function fetchDetail() {
  if (!props.requestId) return
  loading.value = true
  try {
    const req = await stockRequestService.show(props.requestId)
    detail.value = req
    syncApprovalDefaults(req)
  } catch (err) {
    toast.error(normalizeError(err).message || 'Gagal memuat detail permohonan.')
    open.value = false
  } finally {
    loading.value = false
  }
}

watch(
  [open, () => props.requestId],
  ([isOpen]) => {
    if (isOpen && props.requestId) {
      void fetchDetail()
    } else if (!isOpen) {
      detail.value = null
    }
  },
  { immediate: true },
)

async function handleSubmit() {
  if (!detail.value) return
  actionLoading.value = true
  try {
    detail.value = await stockRequestService.submit(detail.value.id)
    toast.success('Permohonan stok berhasil diajukan untuk persetujuan.')
    emit('changed')
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    actionLoading.value = false
  }
}

async function handleApprove() {
  if (!detail.value) return
  actionLoading.value = true
  try {
    const approvedItems = detail.value.items
      .filter(it => it.id)
      .map(it => ({
        item_id: it.id!,
        approved_unit_quantity: Math.max(0, Number(approvalQuantities[it.id!] ?? it.unit_quantity)),
      }))

    detail.value = await stockRequestService.approve(detail.value.id, approvedItems)
    toast.success('Permohonan stok berhasil disetujui.')
    emit('changed')
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    actionLoading.value = false
  }
}

function openRejectModal() {
  rejectReason.value = ''
  showRejectModal.value = true
}

async function handleReject() {
  if (!detail.value) return
  if (!rejectReason.value.trim()) {
    toast.error('Alasan penolakan wajib diisi.')
    return
  }
  actionLoading.value = true
  try {
    detail.value = await stockRequestService.reject(detail.value.id, rejectReason.value.trim())
    toast.success('Permohonan stok telah ditolak.')
    showRejectModal.value = false
    emit('changed')
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    actionLoading.value = false
  }
}

function openCancelModal() {
  cancelReason.value = ''
  showCancelModal.value = true
}

async function handleCancel() {
  if (!detail.value) return
  if (!cancelReason.value.trim()) {
    toast.error('Alasan pembatalan wajib diisi.')
    return
  }
  actionLoading.value = true
  try {
    detail.value = await stockRequestService.cancel(detail.value.id, cancelReason.value.trim())
    toast.success('Permohonan stok telah dibatalkan.')
    showCancelModal.value = false
    emit('changed')
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    actionLoading.value = false
  }
}

function openTransferModal() {
  if (!detail.value) return
  transferFromWarehouseId.value = detail.value.source_warehouse_id
    ? String(detail.value.source_warehouse_id)
    : ''
  transferDate.value = new Date().toISOString().slice(0, 10)
  transferNotes.value = `Pengiriman sesuai permintaan ${detail.value.document_number}`

  for (const key of Object.keys(transferItemsQty)) {
    delete transferItemsQty[Number(key)]
  }
  for (const it of detail.value.items) {
    if (it.id && (it.remaining_unit_quantity ?? 0) > 0.0001) {
      transferItemsQty[it.id] = Number(it.remaining_unit_quantity ?? 0)
    }
  }
  showTransferModal.value = true
}

async function handleConvertToTransfer() {
  if (!detail.value) return
  if (!transferFromWarehouseId.value) {
    toast.error('Pilih gudang pengirim terlebih dahulu.')
    return
  }

  const itemsPayload = detail.value.items
    .filter(it => it.id && (transferItemsQty[it.id] ?? 0) > 0)
    .map(it => ({
      stock_request_item_id: it.id!,
      unit_quantity: Number(transferItemsQty[it.id!]),
    }))

  if (itemsPayload.length === 0) {
    toast.error('Minimal 1 barang dengan jumlah kirim lebih dari 0.')
    return
  }

  actionLoading.value = true
  try {
    const res = await stockRequestService.convertToTransfer(detail.value.id, {
      from_warehouse_id: Number(transferFromWarehouseId.value),
      transfer_date: transferDate.value,
      notes: transferNotes.value,
      items: itemsPayload,
    })
    toast.success(res.message || `Transfer ${res.data.document_number} berhasil diterbitkan.`)
    showTransferModal.value = false
    await fetchDetail()
    emit('changed')
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    actionLoading.value = false
  }
}

function openPrModal() {
  if (!detail.value) return
  prWarehouseId.value = String(
    detail.value.source_warehouse_id || detail.value.destination_warehouse_id,
  )
  prRequiredDate.value = detail.value.expected_date ? detail.value.expected_date.slice(0, 10) : null
  prNotes.value = `Kebutuhan pengadaan dari permintaan ${detail.value.document_number}`

  for (const key of Object.keys(prItemsQty)) {
    delete prItemsQty[Number(key)]
  }
  for (const it of detail.value.items) {
    if (it.id && (it.remaining_unit_quantity ?? 0) > 0.0001) {
      prItemsQty[it.id] = Number(it.remaining_unit_quantity ?? 0)
    }
  }
  showPrModal.value = true
}

async function handleConvertToPr() {
  if (!detail.value) return
  if (!prWarehouseId.value) {
    toast.error('Pilih gudang tujuan Purchase Request terlebih dahulu.')
    return
  }

  const itemsPayload = detail.value.items
    .filter(it => it.id && (prItemsQty[it.id] ?? 0) > 0)
    .map(it => ({
      stock_request_item_id: it.id!,
      unit_quantity: Number(prItemsQty[it.id!]),
    }))

  if (itemsPayload.length === 0) {
    toast.error('Minimal 1 barang dengan jumlah pengadaan lebih dari 0.')
    return
  }

  actionLoading.value = true
  try {
    const res = await stockRequestService.convertToPurchaseRequest(detail.value.id, {
      warehouse_id: Number(prWarehouseId.value),
      required_date: prRequiredDate.value || null,
      notes: prNotes.value || null,
      items: itemsPayload,
    })
    toast.success(res.message || `Purchase Request ${res.data.document_number} berhasil dibuat.`)
    showPrModal.value = false
    await fetchDetail()
    emit('changed')
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    actionLoading.value = false
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function printRequestPdf() {
  if (!detail.value) return
  void openBackendPdf(`/stock-requests/${detail.value.id}/pdf`, {
    filename: `${detail.value.document_number}.pdf`,
  })
}

// Legacy browser print fallback retained for reference
void printSlip
function printSlip() {
  if (!detail.value) return
  const d = detail.value
  const printWin = window.open('', '_blank', 'width=900,height=700')
  if (!printWin) {
    toast.error('Pop-up browser diblokir. Izinkan pop-up untuk mencetak slip.')
    return
  }

  const rowsHtml = d.items
    .map((it, idx) => {
      const prod = `${escapeHtml(it.product_name ?? '')}${it.variant_name ? ` — ${escapeHtml(it.variant_name)}` : ''}`
      const sku = escapeHtml(it.sku ?? '-')
      const reqQty = `${qtyFmt.format(it.unit_quantity)} ${escapeHtml(it.unit_code ?? '')}`
      const apprQty = it.approved_unit_quantity !== null && it.approved_unit_quantity !== undefined
        ? `${qtyFmt.format(it.approved_unit_quantity)} ${escapeHtml(it.unit_code ?? '')}`
        : '-'
      const remQty = `${qtyFmt.format(it.remaining_unit_quantity ?? 0)} ${escapeHtml(it.unit_code ?? '')}`
      return `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td><div><strong>${prod}</strong></div><div style="color:#64748b;font-size:11px;">SKU: ${sku}</div></td>
          <td style="text-align:right;">${reqQty}</td>
          <td style="text-align:right;">${apprQty}</td>
          <td style="text-align:right;">${remQty}</td>
          <td>${escapeHtml(it.notes ?? '-')}</td>
        </tr>
      `
    })
    .join('')

  const html = `<!doctype html>
  <html lang="id">
    <head>
      <meta charset="utf-8" />
      <title>Slip Permintaan Stok - ${escapeHtml(d.document_number)}</title>
      <style>
        body { font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; color: #0f172a; margin: 28px; font-size: 13px; }
        .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #e2e8f0; padding-bottom: 14px; margin-bottom: 18px; }
        .title { font-size: 20px; font-weight: 700; margin: 0 0 4px 0; }
        .meta-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 18px; background: #f8fafc; padding: 12px; border: 1px solid #e2e8f0; border-radius: 8px; }
        .meta-label { font-size: 11px; color: #64748b; text-transform: uppercase; letter-spacing: .03em; }
        .meta-val { font-weight: 600; margin-top: 2px; }
        table { width: 100%; border-collapse: collapse; margin-top: 8px; }
        th, td { border: 1px solid #e2e8f0; padding: 8px 10px; vertical-align: top; }
        th { background: #f1f5f9; text-align: left; font-size: 11px; text-transform: uppercase; color: #475569; }
        .sign-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 40px; text-align: center; }
        .sign-box { padding-top: 48px; border-top: 1px solid #cbd5e1; font-size: 12px; color: #475569; }
        @media print { body { margin: 12px; } }
      </style>
    </head>
    <body>
      <div class="header">
        <div>
          <h1 class="title">SLIP PERMINTAAN STOK</h1>
          <div style="color:#475569;">No. Dokumen: <strong>${escapeHtml(d.document_number)}</strong></div>
        </div>
        <div style="text-align:right;">
          <div>Status: <strong>${escapeHtml(statusBadge.value?.label ?? d.status)}</strong></div>
          <div style="color:#64748b;font-size:12px;">Tanggal: ${escapeHtml(formatDate(d.request_date))}</div>
        </div>
      </div>
      <div class="meta-grid">
        <div><div class="meta-label">Cabang Peminta</div><div class="meta-val">${escapeHtml(d.branch_name)}</div></div>
        <div><div class="meta-label">Gudang Tujuan</div><div class="meta-val">${escapeHtml(d.destination_warehouse_name)}</div></div>
        <div><div class="meta-label">Gudang Penyedia</div><div class="meta-val">${escapeHtml(d.source_warehouse_name || 'Ditentukan Nanti')}</div></div>
        <div><div class="meta-label">Target Butuh</div><div class="meta-val">${escapeHtml(formatDate(d.expected_date))}</div></div>
      </div>
      <table>
        <thead>
          <tr>
            <th style="width:40px;text-align:center;">No</th>
            <th>Produk / Varian</th>
            <th style="text-align:right;">Diminta</th>
            <th style="text-align:right;">Disetujui</th>
            <th style="text-align:right;">Sisa</th>
            <th>Catatan</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      ${d.notes ? `<p style="margin-top:14px;color:#475569;"><strong>Catatan:</strong> ${escapeHtml(d.notes)}</p>` : ''}
      <div class="sign-grid">
        <div><div class="sign-box">Dibuat Oleh<br/>(${escapeHtml(d.creator_name || '...................')} )</div></div>
        <div><div class="sign-box">Disetujui Oleh<br/>(${escapeHtml(d.approved_by_name || '...................')} )</div></div>
        <div><div class="sign-box">Pengirim / Gudang<br/>(................... )</div></div>
      </div>
    </body>
  </html>`

  printWin.document.open()
  printWin.document.write(html)
  printWin.document.close()
  printWin.focus()
  setTimeout(() => printWin.print(), 250)
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      class="flex max-h-[92dvh] w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] flex-col gap-0 overflow-hidden p-0 sm:w-[calc(100vw-2rem)] sm:max-w-5xl"
    >
      <DialogHeader class="shrink-0 border-b px-6 py-4 pr-12">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <div class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <HugeiconsIcon :icon="Store01Icon" class="size-5" />
            </div>
            <div>
              <DialogTitle class="flex items-center gap-2.5 text-lg font-semibold tabular-nums">
                <span>{{ detail?.document_number ?? 'Memuat Dokumen...' }}</span>
                <Badge
                  v-if="statusBadge"
                  variant="outline"
                  :class="statusBadge.badgeClass"
                >
                  {{ statusBadge.label }}
                </Badge>
              </DialogTitle>
              <DialogDescription class="text-xs text-muted-foreground">
                Rincian permintaan pengisian stok dan status pemenuhannya.
              </DialogDescription>
            </div>
          </div>

          <Button
            v-if="detail"
            type="button"
            variant="outline"
            size="sm"
            class="h-8 gap-1.5 text-xs"
            @click="printRequestPdf"
          >
            <HugeiconsIcon :icon="PrinterIcon" class="size-3.5" />
            Cetak PDF
          </Button>
        </div>
      </DialogHeader>

      <div v-if="loading" class="flex flex-1 items-center justify-center py-16">
        <Spinner class="size-8 text-primary" />
      </div>

      <div v-else-if="detail" class="flex-1 space-y-5 overflow-y-auto px-6 py-5">
        <!-- Info Header -->
        <div class="grid grid-cols-1 gap-4 rounded-xl border border-border/70 bg-muted/20 p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <span class="text-muted-foreground">Cabang Peminta</span>
            <p class="mt-0.5 text-sm font-medium text-foreground">{{ detail.branch_name }}</p>
          </div>
          <div>
            <span class="text-muted-foreground">Gudang Tujuan</span>
            <p class="mt-0.5 text-sm font-medium text-foreground">{{ detail.destination_warehouse_name }}</p>
          </div>
          <div>
            <span class="text-muted-foreground">Gudang Penyedia</span>
            <p class="mt-0.5 text-sm font-medium text-foreground">
              {{ detail.source_warehouse_name ?? 'Pusat / Ditentukan Saat Kirim' }}
            </p>
          </div>
          <div>
            <span class="text-muted-foreground">Tanggal &amp; Target Butuh</span>
            <p class="mt-0.5 text-sm font-medium text-foreground tabular-nums">
              {{ formatDate(detail.request_date) }}
              <span v-if="detail.expected_date" class="font-normal text-muted-foreground">
                → {{ formatDate(detail.expected_date) }}
              </span>
            </p>
          </div>
        </div>

        <Alert v-if="detail.status === 'rejected' && detail.reject_reason" variant="destructive">
          <AlertDescription class="text-xs">
            <strong>Alasan Penolakan:</strong> {{ detail.reject_reason }}
          </AlertDescription>
        </Alert>

        <Alert v-if="detail.status === 'cancelled' && detail.cancel_reason" variant="destructive">
          <AlertDescription class="text-xs">
            <strong>Alasan Pembatalan:</strong> {{ detail.cancel_reason }}
          </AlertDescription>
        </Alert>

        <div
          v-if="detail.status === 'submitted' && canApprove"
          class="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300"
        >
          Mode Tinjauan Approver: Anda dapat menyesuaikan kolom <strong>Disetujui</strong> per baris (persetujuan parsial) sebelum menekan tombol <strong>Setujui Permintaan</strong>.
        </div>

        <!-- Daftar Barang -->
        <section class="overflow-hidden rounded-xl border border-border/70 bg-card">
          <div class="border-b bg-muted/30 px-4 py-3 text-sm font-semibold text-foreground">
            Daftar Barang Diminta ({{ detail.items.length }} item)
          </div>
          <div class="overflow-x-auto">
            <table class="w-full min-w-[720px] text-left text-xs">
              <thead class="border-b bg-muted/40 text-muted-foreground">
                <tr>
                  <th class="px-3 py-2.5">Produk / Varian</th>
                  <th class="px-3 py-2.5 text-right">Diminta</th>
                  <th class="px-3 py-2.5 text-right">Disetujui</th>
                  <th class="px-3 py-2.5 text-right">Dipenuhi (Transfer / PR)</th>
                  <th class="px-3 py-2.5 text-right">Sisa</th>
                  <th class="px-3 py-2.5">Catatan</th>
                </tr>
              </thead>
              <tbody class="divide-y">
                <tr v-for="it in detail.items" :key="it.id ?? it.product_variant_id" class="hover:bg-muted/10">
                  <td class="px-3 py-2.5">
                    <div class="font-medium text-foreground">
                      {{ it.product_name }}
                      <span v-if="it.variant_name" class="text-muted-foreground">— {{ it.variant_name }}</span>
                    </div>
                    <div class="text-[11px] text-muted-foreground tabular-nums">
                      SKU: {{ it.sku }}
                      <span v-if="(it.conversion_rate ?? 1) !== 1">
                        · 1 {{ it.unit_code }} = {{ qtyFmt.format(it.conversion_rate ?? 1) }} {{ it.base_unit_code }}
                      </span>
                    </div>
                  </td>

                  <td class="px-3 py-2.5 text-right tabular-nums">
                    <div class="font-medium text-foreground">
                      {{ qtyFmt.format(it.unit_quantity) }} {{ it.unit_code }}
                    </div>
                    <div v-if="(it.conversion_rate ?? 1) !== 1" class="text-[11px] text-muted-foreground">
                      ({{ qtyFmt.format(it.base_quantity ?? 0) }} {{ it.base_unit_code }})
                    </div>
                  </td>

                  <td class="px-3 py-2.5 text-right tabular-nums">
                    <template v-if="detail.status === 'submitted' && canApprove && it.id">
                      <div class="ml-auto flex w-28 items-center justify-end gap-1.5">
                        <Input
                          v-model.number="approvalQuantities[it.id]"
                          type="number"
                          step="any"
                          min="0"
                          :max="it.unit_quantity"
                          class="h-8 w-20 text-right text-xs tabular-nums"
                        />
                        <span class="text-[11px] text-muted-foreground">{{ it.unit_code }}</span>
                      </div>
                    </template>
                    <template v-else-if="it.approved_unit_quantity !== null && it.approved_unit_quantity !== undefined">
                      <span class="font-medium text-emerald-700 dark:text-emerald-400">
                        {{ qtyFmt.format(it.approved_unit_quantity) }} {{ it.unit_code }}
                      </span>
                    </template>
                    <span v-else class="text-muted-foreground">Menunggu</span>
                  </td>

                  <td class="px-3 py-2.5 text-right tabular-nums">
                    <div>
                      {{ qtyFmt.format(it.transferred_unit_quantity ?? 0) }} {{ it.unit_code }}
                      <span class="text-[11px] text-muted-foreground">Transfer</span>
                    </div>
                    <div v-if="(it.procured_unit_quantity ?? 0) > 0" class="text-[11px] text-blue-600 dark:text-blue-400">
                      + {{ qtyFmt.format(it.procured_unit_quantity ?? 0) }} {{ it.unit_code }} PR
                    </div>
                  </td>

                  <td class="px-3 py-2.5 text-right font-semibold tabular-nums">
                    <span :class="(it.remaining_unit_quantity ?? 0) > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'">
                      {{ qtyFmt.format(it.remaining_unit_quantity ?? 0) }} {{ it.unit_code }}
                    </span>
                  </td>

                  <td class="px-3 py-2.5 text-muted-foreground">{{ it.notes ?? '-' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- Riwayat Dokumen Terkait -->
        <div
          v-if="(detail.transfers && detail.transfers.length > 0) || (detail.purchase_requests && detail.purchase_requests.length > 0)"
          class="grid grid-cols-1 gap-4 md:grid-cols-2"
        >
          <section v-if="detail.transfers && detail.transfers.length > 0" class="rounded-xl border border-border/70 bg-card p-4">
            <h4 class="mb-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Transfer Pengiriman Terkait
            </h4>
            <div class="space-y-2">
              <div
                v-for="tr in detail.transfers"
                :key="tr.id"
                class="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
              >
                <div>
                  <span class="font-semibold text-foreground tabular-nums">{{ tr.document_number }}</span>
                  <span class="ml-2 text-muted-foreground tabular-nums">({{ formatDate(tr.transfer_date) }})</span>
                </div>
                <Badge variant="outline" class="text-[11px]">{{ tr.status }}</Badge>
              </div>
            </div>
          </section>

          <section v-if="detail.purchase_requests && detail.purchase_requests.length > 0" class="rounded-xl border border-border/70 bg-card p-4">
            <h4 class="mb-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Purchase Request Terkait
            </h4>
            <div class="space-y-2">
              <div
                v-for="pr in detail.purchase_requests"
                :key="pr.id"
                class="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
              >
                <div>
                  <span class="font-semibold text-foreground tabular-nums">{{ pr.document_number }}</span>
                  <span class="ml-2 text-muted-foreground tabular-nums">({{ formatDate(pr.request_date) }})</span>
                </div>
                <Badge variant="outline" class="text-[11px]">{{ pr.status }}</Badge>
              </div>
            </div>
          </section>
        </div>

        <div v-if="detail.notes" class="rounded-xl border border-border/70 bg-muted/15 p-3.5 text-xs text-muted-foreground">
          <strong class="text-foreground">Catatan Permintaan:</strong> {{ detail.notes }}
        </div>

        <!-- Audit Trail -->
        <div class="grid grid-cols-1 gap-2 border-t pt-3 text-[11px] text-muted-foreground sm:grid-cols-3">
          <div>Dibuat oleh <strong class="text-foreground">{{ detail.creator_name ?? '-' }}</strong> · {{ formatDateTime(detail.created_at) }}</div>
          <div v-if="detail.submitted_at">Diajukan oleh <strong class="text-foreground">{{ detail.submitted_by_name ?? '-' }}</strong> · {{ formatDateTime(detail.submitted_at) }}</div>
          <div v-if="detail.approved_at">Disetujui oleh <strong class="text-foreground">{{ detail.approved_by_name ?? '-' }}</strong> · {{ formatDateTime(detail.approved_at) }}</div>
          <div v-if="detail.rejected_at">Ditolak oleh <strong class="text-foreground">{{ detail.rejected_by_name ?? '-' }}</strong> · {{ formatDateTime(detail.rejected_at) }}</div>
          <div v-if="detail.cancelled_at">Dibatalkan oleh <strong class="text-foreground">{{ detail.cancelled_by_name ?? '-' }}</strong> · {{ formatDateTime(detail.cancelled_at) }}</div>
        </div>
      </div>

      <DialogFooter
        v-if="detail"
        class="mx-0 mb-0 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t bg-muted/20 px-6 py-4"
      >
        <div class="flex flex-wrap items-center gap-2">
          <Button
            v-if="canEditRequest"
            type="button"
            variant="outline"
            :disabled="actionLoading"
            @click="emit('edit', detail)"
          >
            <HugeiconsIcon :icon="Edit01Icon" class="mr-1.5 size-4" />
            Ubah Draft
          </Button>
          <Button
            v-if="canSubmitRequest"
            type="button"
            :disabled="actionLoading"
            @click="handleSubmit"
          >
            <HugeiconsIcon :icon="SentIcon" class="mr-1.5 size-4" />
            Ajukan Permintaan
          </Button>

          <Button
            v-if="canCancel"
            type="button"
            variant="outline"
            class="text-destructive hover:bg-destructive/10"
            :disabled="actionLoading"
            @click="openCancelModal"
          >
            Batalkan Permintaan
          </Button>

          <Button
            v-if="canReject"
            type="button"
            variant="destructive"
            :disabled="actionLoading"
            @click="openRejectModal"
          >
            Tolak
          </Button>
          <Button
            v-if="canApprove"
            type="button"
            class="bg-emerald-600 text-white hover:bg-emerald-700"
            :disabled="actionLoading"
            @click="handleApprove"
          >
            <HugeiconsIcon :icon="CheckmarkCircle02Icon" class="mr-1.5 size-4" />
            Setujui Permintaan
          </Button>

          <Button
            v-if="(detail.status === 'approved' || detail.status === 'partial_transferred') && hasRemainingToFulfill && canCreateTransfer"
            type="button"
            :disabled="actionLoading"
            @click="openTransferModal"
          >
            <HugeiconsIcon :icon="TruckDeliveryIcon" class="mr-1.5 size-4" />
            Terbitkan Transfer
          </Button>

          <Button
            v-if="(detail.status === 'approved' || detail.status === 'partial_transferred') && hasRemainingToFulfill && canCreatePr"
            type="button"
            variant="outline"
            :disabled="actionLoading"
            @click="openPrModal"
          >
            <HugeiconsIcon :icon="ShoppingCart01Icon" class="mr-1.5 size-4" />
            Ajukan ke Purchase Request
          </Button>
        </div>

        <Button type="button" variant="outline" @click="open = false">Tutup</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>

  <!-- Modal Tolak -->
  <Dialog v-model:open="showRejectModal">
    <DialogContent class="gap-0 overflow-hidden p-0 sm:max-w-md">
      <DialogHeader class="border-b px-6 py-4">
        <DialogTitle>Tolak Permintaan Stok</DialogTitle>
        <DialogDescription class="text-xs">
          Berikan alasan penolakan yang jelas untuk cabang peminta.
        </DialogDescription>
      </DialogHeader>
      <div class="px-6 py-4">
        <Textarea v-model="rejectReason" placeholder="Alasan penolakan..." rows="3" class="text-xs" />
      </div>
      <DialogFooter class="mx-0 mb-0 border-t bg-muted/20 px-6 py-4">
        <Button variant="outline" :disabled="actionLoading" @click="showRejectModal = false">Batal</Button>
        <Button variant="destructive" :disabled="actionLoading" @click="handleReject">Tolak Permintaan</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>

  <!-- Modal Batalkan -->
  <Dialog v-model:open="showCancelModal">
    <DialogContent class="gap-0 overflow-hidden p-0 sm:max-w-md">
      <DialogHeader class="border-b px-6 py-4">
        <DialogTitle>Batalkan Permintaan Stok</DialogTitle>
        <DialogDescription class="text-xs">
          Cantumkan alasan pembatalan dokumen {{ detail?.document_number }}.
        </DialogDescription>
      </DialogHeader>
      <div class="px-6 py-4">
        <Textarea v-model="cancelReason" placeholder="Alasan pembatalan..." rows="3" class="text-xs" />
      </div>
      <DialogFooter class="mx-0 mb-0 border-t bg-muted/20 px-6 py-4">
        <Button variant="outline" :disabled="actionLoading" @click="showCancelModal = false">Kembali</Button>
        <Button variant="destructive" :disabled="actionLoading" @click="handleCancel">Batalkan Dokumen</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>

  <!-- Modal Terbitkan Transfer Pengiriman -->
  <Dialog v-model:open="showTransferModal">
    <DialogContent class="flex max-h-[88dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
      <DialogHeader class="shrink-0 border-b px-6 py-4">
        <DialogTitle>Terbitkan Transfer Pengiriman</DialogTitle>
        <DialogDescription class="text-xs">
          Tentukan gudang pengirim dan kuantitas dalam satuan permintaan yang akan dikirim ke cabang.
        </DialogDescription>
      </DialogHeader>

      <div v-if="detail" class="flex-1 space-y-4 overflow-y-auto px-6 py-4 text-xs">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel required>Gudang Pengirim (Asal)</FieldLabel>
            <Select v-model="transferFromWarehouseId">
              <SelectTrigger class="h-9 w-full text-xs">
                <SelectValue placeholder="Pilih gudang pengirim..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="w in transferSourceWarehouseOptions"
                  :key="w.id"
                  :value="String(w.id)"
                >
                  {{ w.name }}{{ w.role_label ? ` — ${w.role_label}` : '' }}
                </SelectItem>
              </SelectContent>
            </Select>
          </Field>

          <Field>
            <FieldLabel required>Tanggal Kirim</FieldLabel>
            <DatePicker
              :model-value="transferDate"
              class="h-9 w-full text-xs"
              @update:model-value="v => transferDate = v || new Date().toISOString().slice(0, 10)"
            />
          </Field>
        </div>

        <div class="overflow-hidden rounded-lg border">
          <table class="w-full text-left">
            <thead class="border-b bg-muted/40 text-[11px] font-medium text-muted-foreground">
              <tr>
                <th class="px-3 py-2">Produk</th>
                <th class="px-3 py-2 text-right">Sisa Disetujui</th>
                <th class="px-3 py-2 text-right">Jumlah Kirim</th>
              </tr>
            </thead>
            <tbody class="divide-y">
              <template v-for="it in detail.items" :key="it.id">
                <tr v-if="it.id && (it.remaining_unit_quantity ?? 0) > 0.0001">
                  <td class="px-3 py-2">
                    <div class="font-medium text-foreground">{{ it.product_name }}</div>
                    <div class="text-[11px] text-muted-foreground tabular-nums">{{ it.sku }}</div>
                  </td>
                  <td class="px-3 py-2 text-right text-muted-foreground tabular-nums">
                    {{ qtyFmt.format(it.remaining_unit_quantity ?? 0) }} {{ it.unit_code }}
                  </td>
                  <td class="px-3 py-2 text-right">
                    <div class="ml-auto flex w-32 items-center justify-end gap-1.5">
                      <Input
                        v-model.number="transferItemsQty[it.id]"
                        type="number"
                        step="any"
                        min="0"
                        :max="it.remaining_unit_quantity"
                        class="h-8 w-20 text-right text-xs tabular-nums"
                      />
                      <span class="text-[11px] text-muted-foreground">{{ it.unit_code }}</span>
                    </div>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>

        <Field>
          <FieldLabel>Catatan Pengiriman</FieldLabel>
          <Textarea v-model="transferNotes" rows="2" class="text-xs" />
        </Field>
      </div>

      <DialogFooter class="mx-0 mb-0 shrink-0 border-t bg-muted/20 px-6 py-4">
        <Button variant="outline" :disabled="actionLoading" @click="showTransferModal = false">Batal</Button>
        <Button :disabled="actionLoading || !transferFromWarehouseId" @click="handleConvertToTransfer">
          <Spinner v-if="actionLoading" class="mr-2 size-4" />
          Buat Draft Transfer
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>

  <!-- Modal Eskalasi ke Purchase Request -->
  <Dialog v-model:open="showPrModal">
    <DialogContent class="flex max-h-[88dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
      <DialogHeader class="shrink-0 border-b px-6 py-4">
        <DialogTitle>Ajukan ke Purchase Request</DialogTitle>
        <DialogDescription class="text-xs">
          Terbitkan Purchase Request (Draft) untuk sisa barang yang perlu dibeli dari supplier.
        </DialogDescription>
      </DialogHeader>

      <div v-if="detail" class="flex-1 space-y-4 overflow-y-auto px-6 py-4 text-xs">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel required>Gudang Tujuan Pengadaan</FieldLabel>
            <Select v-model="prWarehouseId">
              <SelectTrigger class="h-9 w-full text-xs">
                <SelectValue placeholder="Pilih gudang penerima PR..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="w in prTargetWarehouseOptions"
                  :key="w.id"
                  :value="String(w.id)"
                >
                  {{ w.name }}{{ w.role_label ? ` — ${w.role_label}` : '' }}
                </SelectItem>
              </SelectContent>
            </Select>
          </Field>

          <Field>
            <FieldLabel>Tanggal Dibutuhkan</FieldLabel>
            <DatePicker
              v-model="prRequiredDate"
              clearable
              placeholder="Opsional"
              class="h-9 w-full text-xs"
            />
          </Field>
        </div>

        <div class="overflow-hidden rounded-lg border">
          <table class="w-full text-left">
            <thead class="border-b bg-muted/40 text-[11px] font-medium text-muted-foreground">
              <tr>
                <th class="px-3 py-2">Produk</th>
                <th class="px-3 py-2 text-right">Sisa Permintaan</th>
                <th class="px-3 py-2 text-right">Jumlah Diajukan PR</th>
              </tr>
            </thead>
            <tbody class="divide-y">
              <template v-for="it in detail.items" :key="it.id">
                <tr v-if="it.id && (it.remaining_unit_quantity ?? 0) > 0.0001">
                  <td class="px-3 py-2">
                    <div class="font-medium text-foreground">{{ it.product_name }}</div>
                    <div class="text-[11px] text-muted-foreground tabular-nums">{{ it.sku }}</div>
                  </td>
                  <td class="px-3 py-2 text-right text-muted-foreground tabular-nums">
                    {{ qtyFmt.format(it.remaining_unit_quantity ?? 0) }} {{ it.unit_code }}
                  </td>
                  <td class="px-3 py-2 text-right">
                    <div class="ml-auto flex w-32 items-center justify-end gap-1.5">
                      <Input
                        v-model.number="prItemsQty[it.id]"
                        type="number"
                        step="any"
                        min="0"
                        :max="it.remaining_unit_quantity"
                        class="h-8 w-20 text-right text-xs tabular-nums"
                      />
                      <span class="text-[11px] text-muted-foreground">{{ it.unit_code }}</span>
                    </div>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>

        <Field>
          <FieldLabel>Catatan Purchase Request</FieldLabel>
          <Textarea v-model="prNotes" rows="2" class="text-xs" />
        </Field>
      </div>

      <DialogFooter class="mx-0 mb-0 shrink-0 border-t bg-muted/20 px-6 py-4">
        <Button variant="outline" :disabled="actionLoading" @click="showPrModal = false">Batal</Button>
        <Button :disabled="actionLoading || !prWarehouseId" @click="handleConvertToPr">
          <Spinner v-if="actionLoading" class="mr-2 size-4" />
          Buat Draft Purchase Request
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
