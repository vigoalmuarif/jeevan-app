<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  CancelCircleIcon,
  CheckmarkCircleIcon,
  DeliveryTruck01Icon,
  SentIcon,
  Store01Icon,
  WarehouseIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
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
import { Input } from '@/components/ui/input'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import { stockRequestService } from '../../services/stock-request.service'
import type { StockRequest, StockRequestStatus } from '../../types/stock-request.types'
import { normalizeError } from '@/lib/errors'
import { useCan } from '@/core/composables/useCan'
import { toast } from 'vue-sonner'

const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ requestId?: number }>()
const emit = defineEmits<{ changed: []; edit: [request: StockRequest] }>()

const request = ref<StockRequest>()
const error = ref('')
const loading = ref(false)
const actionLoading = ref(false)

const showRejectDialog = ref(false)
const rejectReason = ref('')

const showCancelDialog = ref(false)
const cancelReason = ref('')

const showTransferDialog = ref(false)
const transferWarehouseId = ref<string>('')
const transferItemsQty = ref<Record<number, number>>({})

const { can } = useCan()

const statusLabels: Record<StockRequestStatus, string> = {
  draft: 'Draft',
  submitted: 'Diajukan',
  approved: 'Disetujui',
  partial_transferred: 'Dikirim Sebagian',
  transferred: 'Selesai Dikirim',
  rejected: 'Ditolak',
  cancelled: 'Dibatalkan',
}

const statusVariants: Record<StockRequestStatus, 'secondary' | 'default' | 'destructive' | 'outline'> = {
  draft: 'secondary',
  submitted: 'outline',
  approved: 'default',
  partial_transferred: 'outline',
  transferred: 'default',
  rejected: 'destructive',
  cancelled: 'destructive',
}

const quantityFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })
const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
const shortDateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' })

watch([open, () => props.requestId], async ([isOpen, id]) => {
  if (isOpen && id) {
    await load(id)
  }
})

async function load(id: number) {
  loading.value = true
  error.value = ''
  try {
    request.value = await stockRequestService.show(id)
  } catch (e) {
    error.value = normalizeError(e).message
  } finally {
    loading.value = false
  }
}

async function handleSubmit() {
  if (!request.value) return
  actionLoading.value = true
  error.value = ''
  try {
    request.value = await stockRequestService.submit(request.value.id)
    toast.success('Permintaan stok berhasil diajukan ke Gudang Pusat.')
    emit('changed')
  } catch (e) {
    error.value = normalizeError(e).message
    toast.error(error.value)
  } finally {
    actionLoading.value = false
  }
}

async function handleApprove() {
  if (!request.value) return
  actionLoading.value = true
  error.value = ''
  try {
    request.value = await stockRequestService.approve(request.value.id)
    toast.success('Permintaan stok berhasil disetujui.')
    emit('changed')
  } catch (e) {
    error.value = normalizeError(e).message
    toast.error(error.value)
  } finally {
    actionLoading.value = false
  }
}

async function handleReject() {
  if (!request.value || !rejectReason.value.trim()) return
  actionLoading.value = true
  error.value = ''
  try {
    request.value = await stockRequestService.reject(request.value.id, rejectReason.value.trim())
    toast.success('Permintaan stok ditolak.')
    showRejectDialog.value = false
    emit('changed')
  } catch (e) {
    error.value = normalizeError(e).message
    toast.error(error.value)
  } finally {
    actionLoading.value = false
  }
}

async function handleCancel() {
  if (!request.value || !cancelReason.value.trim()) return
  actionLoading.value = true
  error.value = ''
  try {
    request.value = await stockRequestService.cancel(request.value.id, cancelReason.value.trim())
    toast.success('Permintaan stok dibatalkan.')
    showCancelDialog.value = false
    emit('changed')
  } catch (e) {
    error.value = normalizeError(e).message
    toast.error(error.value)
  } finally {
    actionLoading.value = false
  }
}

function openTransferModal() {
  if (!request.value) return
  transferWarehouseId.value = request.value.source_warehouse_id
    ? String(request.value.source_warehouse_id)
    : ''
  // Default kuantitas kirim = sisa yang belum dikirim
  const qtyMap: Record<number, number> = {}
  for (const it of request.value.items) {
    const remaining = Number(it.remaining_base_quantity ?? 0)
    qtyMap[it.id!] = remaining > 0 ? remaining : 0
  }
  transferItemsQty.value = qtyMap
  showTransferDialog.value = true
}

async function handleConvertToTransfer() {
  if (!request.value) return
  actionLoading.value = true
  error.value = ''

  const itemsToSend = Object.entries(transferItemsQty.value)
    .filter(([_, qty]) => Number(qty) > 0)
    .map(([itemId, qty]) => ({
      stock_request_item_id: Number(itemId),
      unit_quantity: Number(qty),
    }))

  if (itemsToSend.length === 0) {
    toast.error('Masukkan jumlah barang yang akan dikirim (minimal 1 barang).')
    actionLoading.value = false
    return
  }

  try {
    const res = await stockRequestService.convertToTransfer(request.value.id, {
      from_warehouse_id: transferWarehouseId.value ? Number(transferWarehouseId.value) : undefined,
      items: itemsToSend,
    })
    toast.success(res.message || 'Dokumen pengiriman transfer stok berhasil dibuat!')
    showTransferDialog.value = false
    await load(request.value.id)
    emit('changed')
  } catch (e) {
    error.value = normalizeError(e).message
    toast.error(error.value)
  } finally {
    actionLoading.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      class="h-[94dvh] max-h-[97dvh] w-[calc(100vw-0.5rem)] max-w-[calc(100vw-0.5rem)] gap-0 overflow-hidden p-0 sm:w-[calc(100vw-2rem)] sm:max-w-6xl flex flex-col"
    >
      <DialogHeader class="border-b px-4 py-4 pr-12 sm:px-6 sm:py-5 shrink-0">
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <div
              class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
            >
              <HugeiconsIcon :icon="Store01Icon" class="size-5" />
            </div>
            <div class="flex flex-col gap-1 min-w-0">
              <DialogTitle class="text-lg font-semibold text-foreground">
                Permintaan Stok #{{ request?.document_number }}
              </DialogTitle>
              <DialogDescription class="text-xs text-muted-foreground">
                Detail permohonan pengisian stok barang dari cabang ke gudang penyedia.
              </DialogDescription>
            </div>
          </div>
          <Badge
            v-if="request"
            :variant="statusVariants[request.status] ?? 'outline'"
            class="text-xs"
          >
            {{ statusLabels[request.status] ?? request.status }}
          </Badge>
        </div>
      </DialogHeader>

      <div v-if="loading" class="flex flex-1 items-center justify-center py-12">
        <Spinner class="h-8 w-8 text-primary" />
      </div>

      <div
        v-else-if="request"
        class="min-h-0 flex-1 space-y-6 overflow-y-auto overflow-x-hidden overscroll-y-contain px-4 py-5 pb-10 sm:px-6 text-xs"
      >
        <Alert v-if="error" variant="destructive">
          <AlertTitle>Gagal</AlertTitle>
          <AlertDescription>{{ error }}</AlertDescription>
        </Alert>

        <!-- Banner jika ada alasan tolak / batal -->
        <Alert v-if="request.status === 'rejected'" variant="destructive">
          <AlertTitle>Permintaan Ditolak</AlertTitle>
          <AlertDescription>
            Alasan: {{ request.reject_reason || 'Tidak ada alasan yang dicantumkan.' }}
          </AlertDescription>
        </Alert>

        <Alert v-if="request.status === 'cancelled'" variant="destructive">
          <AlertTitle>Permintaan Dibatalkan</AlertTitle>
          <AlertDescription>
            Alasan: {{ request.cancel_reason || 'Tidak ada alasan yang dicantumkan.' }}
          </AlertDescription>
        </Alert>

        <!-- Informasi Header -->
        <div class="grid grid-cols-2 gap-3 rounded-lg border bg-card p-4 sm:grid-cols-4">
          <div>
            <span class="text-muted-foreground block text-[11px]">Cabang Peminta</span>
            <strong class="text-sm font-semibold text-foreground">{{ request.branch_name }}</strong>
          </div>
          <div>
            <span class="text-muted-foreground block text-[11px]">Gudang Kebutuhan</span>
            <strong class="text-sm font-semibold text-foreground">{{ request.destination_warehouse_name }}</strong>
          </div>
          <div>
            <span class="text-muted-foreground block text-[11px]">Gudang Penyedia</span>
            <strong class="text-sm font-semibold text-foreground">{{ request.source_warehouse_name ?? 'Gudang Pusat / Bebas' }}</strong>
          </div>
          <div>
            <span class="text-muted-foreground block text-[11px]">Tanggal Permintaan</span>
            <strong class="text-sm font-semibold text-foreground">{{ shortDateFormat.format(new Date(request.request_date)) }}</strong>
          </div>

          <div v-if="request.expected_date" class="col-span-2">
            <span class="text-muted-foreground block text-[11px]">Target Dibutuhkan</span>
            <span class="font-medium text-foreground">{{ shortDateFormat.format(new Date(request.expected_date)) }}</span>
          </div>
          <div v-if="request.notes" class="col-span-2">
            <span class="text-muted-foreground block text-[11px]">Catatan</span>
            <span class="text-foreground">{{ request.notes }}</span>
          </div>
        </div>

        <!-- Tabel Barang (Menyatu dengan Card Induk) -->
        <section class="min-w-0 shrink-0 overflow-hidden rounded-xl border bg-card">
          <header class="bg-muted/40 px-4 py-3 border-b">
            <h4 class="font-semibold text-sm text-foreground">Daftar Barang yang Diminta</h4>
          </header>
          <div class="w-full min-w-0 max-w-full overflow-x-auto overflow-y-visible overscroll-x-contain">
            <table class="w-full min-w-[700px] text-xs">
              <thead class="border-b bg-muted/60 text-left font-medium text-muted-foreground">
                <tr>
                  <th class="p-3 w-10 text-center">No.</th>
                  <th class="p-3">Produk / SKU</th>
                  <th class="p-3 w-28">Satuan</th>
                  <th class="p-3 w-28 text-right">Diminta</th>
                  <th class="p-3 w-28 text-right">Disetujui</th>
                  <th class="p-3 w-28 text-right">Terkirim</th>
                  <th class="p-3 w-28 text-right">Sisa</th>
                </tr>
              </thead>
              <tbody class="divide-y">
                <tr v-for="(it, idx) in request.items" :key="it.id" class="hover:bg-muted/10">
                  <td class="p-3 text-center text-muted-foreground">{{ idx + 1 }}</td>
                  <td class="p-3 font-medium">
                    {{ it.product_name }}{{ it.variant_name ? ` / ${it.variant_name}` : '' }}
                    <span class="block text-[10px] text-muted-foreground">SKU: {{ it.sku }}</span>
                  </td>
                  <td class="p-3">
                    <span class="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-foreground">
                      {{ it.unit_name || it.unit_code || '-' }}
                    </span>
                    <span v-if="it.conversion_rate && Number(it.conversion_rate) > 1" class="block text-[10px] text-muted-foreground mt-0.5">
                      1 {{ it.unit_code || it.unit_name }} = {{ quantityFormat.format(Number(it.conversion_rate)) }} Dasar
                    </span>
                  </td>
                  <td class="p-3 text-right font-medium">
                    {{ quantityFormat.format(it.unit_quantity) }}
                    <span class="text-[11px] text-muted-foreground ml-0.5">{{ it.unit_code || it.unit_name || '' }}</span>
                  </td>
                  <td class="p-3 text-right font-medium">
                    <template v-if="it.approved_base_quantity !== null">
                      {{ quantityFormat.format(Number(it.approved_base_quantity)) }}
                      <span class="text-[11px] text-muted-foreground ml-0.5">{{ it.unit_code || it.unit_name || '' }}</span>
                    </template>
                    <span v-else class="text-muted-foreground">-</span>
                  </td>
                  <td class="p-3 text-right text-emerald-600 font-medium">
                    {{ quantityFormat.format(Number(it.transferred_base_quantity)) }}
                    <span class="text-[11px] text-emerald-600/70 ml-0.5">{{ it.unit_code || it.unit_name || '' }}</span>
                  </td>
                  <td class="p-3 text-right font-semibold" :class="Number(it.remaining_base_quantity) > 0 ? 'text-amber-600' : 'text-muted-foreground'">
                    {{ quantityFormat.format(Number(it.remaining_base_quantity ?? 0)) }}
                    <span class="text-[11px] ml-0.5" :class="Number(it.remaining_base_quantity) > 0 ? 'text-amber-600/70' : 'text-muted-foreground'">{{ it.unit_code || it.unit_name || '' }}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- Dokumen Transfer Terkait (Menyatu dengan Card) -->
        <section v-if="request.transfers && request.transfers.length > 0" class="min-w-0 shrink-0 overflow-hidden rounded-xl border bg-card">
          <header class="bg-muted/40 px-4 py-3 border-b">
            <h4 class="font-semibold text-sm text-foreground flex items-center gap-1.5">
              <HugeiconsIcon :icon="DeliveryTruck01Icon" class="h-4 w-4 text-primary" />
              Pengiriman Transfer Terkait
            </h4>
          </header>
          <div class="divide-y text-xs">
            <div
              v-for="trf in request.transfers"
              :key="trf.id"
              class="flex items-center justify-between p-3 hover:bg-muted/30"
            >
              <div>
                <strong class="font-medium text-foreground">Transfer #{{ trf.document_number }}</strong>
                <span class="block text-[11px] text-muted-foreground">
                  Tanggal: {{ shortDateFormat.format(new Date(trf.transfer_date)) }}
                </span>
              </div>
              <Badge variant="outline" class="capitalize">{{ trf.status }}</Badge>
            </div>
          </div>
        </section>

        <!-- Audit Trail -->
        <div class="rounded-lg border bg-muted/20 p-3 text-[11px] text-muted-foreground space-y-1">
          <div v-if="request.creator_name">Dibuat oleh: <strong class="text-foreground">{{ request.creator_name }}</strong></div>
          <div v-if="request.submitted_at">Diajukan pada: <strong class="text-foreground">{{ dateFormat.format(new Date(request.submitted_at)) }}</strong> ({{ request.submitted_by_name ?? 'User' }})</div>
          <div v-if="request.approved_at">Disetujui pada: <strong class="text-foreground">{{ dateFormat.format(new Date(request.approved_at)) }}</strong> ({{ request.approved_by_name ?? 'Supervisor' }})</div>
          <div v-if="request.rejected_at">Ditolak pada: <strong class="text-foreground">{{ dateFormat.format(new Date(request.rejected_at)) }}</strong> ({{ request.rejected_by_name ?? 'Supervisor' }})</div>
          <div v-if="request.cancelled_at">Dibatalkan pada: <strong class="text-foreground">{{ dateFormat.format(new Date(request.cancelled_at)) }}</strong> ({{ request.cancelled_by_name ?? 'User' }})</div>
        </div>
      </div>

      <DialogFooter class="m-0 shrink-0 border-t bg-muted/20 px-4 py-3 sm:px-6 flex items-center justify-between">
        <div class="text-xs text-muted-foreground hidden sm:block">
          Total: <strong class="text-foreground">{{ request?.items?.length ?? 0 }}</strong> barang
        </div>

        <div class="flex items-center gap-2 w-full sm:w-auto justify-end">
          <Button variant="outline" size="sm" @click="open = false">Tutup</Button>

          <!-- Tombol Draft: Ubah & Ajukan -->
          <template v-if="request?.status === 'draft'">
            <Button
              v-if="can('inventory.request.create') || can('inventory.transfer.create')"
              variant="outline"
              size="sm"
              @click="emit('edit', request)"
            >
              Ubah Draft
            </Button>
            <Button
              v-if="can('inventory.request.create') || can('inventory.transfer.create')"
              variant="default"
              size="sm"
              class="gap-1.5"
              :disabled="actionLoading"
              @click="handleSubmit"
            >
              <Spinner v-if="actionLoading" class="h-3.5 w-3.5" />
              <HugeiconsIcon v-else :icon="SentIcon" class="h-3.5 w-3.5" />
              Ajukan Permintaan
            </Button>
          </template>

          <!-- Tombol Submitted: Tolak, Batalkan & Setujui -->
          <template v-if="request?.status === 'submitted'">
            <Button
              variant="outline"
              size="sm"
              class="text-destructive hover:bg-destructive/10"
              @click="showRejectDialog = true"
            >
              Tolak Permintaan
            </Button>
            <Button
              v-if="can('inventory.request.approve') || can('inventory.transfer.approve') || can('owner')"
              variant="default"
              size="sm"
              class="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
              :disabled="actionLoading"
              @click="handleApprove"
            >
              <Spinner v-if="actionLoading" class="h-3.5 w-3.5" />
              <HugeiconsIcon v-else :icon="CheckmarkCircleIcon" class="h-3.5 w-3.5" />
              Setujui Permintaan
            </Button>
          </template>

          <!-- Tombol Approved / PartialTransferred: Kirim Barang (Buat Transfer) -->
          <template v-if="request?.status === 'approved' || request?.status === 'partial_transferred'">
            <Button
              v-if="can('inventory.transfer.create') || can('inventory.request.approve') || can('owner')"
              variant="default"
              size="sm"
              class="gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground"
              :disabled="actionLoading"
              @click="openTransferModal"
            >
              <HugeiconsIcon :icon="DeliveryTruck01Icon" class="h-3.5 w-3.5" />
              Kirim Barang (Buat Transfer)
            </Button>
          </template>
        </div>
      </DialogFooter>
    </DialogContent>
  </Dialog>

  <!-- Dialog Tolak Permintaan -->
  <Dialog v-model:open="showRejectDialog">
    <DialogContent class="max-w-md">
      <DialogHeader>
        <DialogTitle>Tolak Permintaan Stok</DialogTitle>
        <DialogDescription>
          Masukkan alasan penolakan permohonan stok dari cabang ini.
        </DialogDescription>
      </DialogHeader>
      <div class="space-y-3 py-2">
        <Input
          v-model="rejectReason"
          placeholder="Alasan penolakan (misal: stok gudang pusat habis / stok dialokasikan ke pesanan lain)..."
        />
      </div>
      <DialogFooter class="gap-2">
        <Button variant="outline" size="sm" @click="showRejectDialog = false">Batal</Button>
        <Button
          variant="destructive"
          size="sm"
          :disabled="!rejectReason.trim() || actionLoading"
          @click="handleReject"
        >
          <Spinner v-if="actionLoading" class="mr-2 h-3.5 w-3.5" />
          Tolak Permintaan
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>

  <!-- Dialog Konfirmasi Buat Transfer Pengiriman -->
  <Dialog v-model:open="showTransferDialog">
    <DialogContent class="max-w-lg max-h-[92dvh] flex flex-col p-0 overflow-hidden">
      <DialogHeader class="p-4 border-b shrink-0">
        <DialogTitle class="flex items-center gap-2">
          <HugeiconsIcon :icon="DeliveryTruck01Icon" class="h-5 w-5 text-primary" />
          Proses Pengiriman Transfer Stok
        </DialogTitle>
        <DialogDescription>
          Terbitkan dokumen transfer stok untuk mengirim barang ke cabang peminta.
        </DialogDescription>
      </DialogHeader>

      <div v-if="request" class="space-y-3 text-xs p-4 overflow-y-auto overscroll-y-contain flex-1">
        <div class="rounded border bg-muted/30 p-2.5">
          <div>Tujuan: <strong>{{ request.destination_warehouse_name }}</strong> ({{ request.branch_name }})</div>
          <div>Asal: <strong>{{ request.source_warehouse_name ?? 'Gudang Pusat' }}</strong></div>
        </div>

        <div class="font-medium">Kuantitas Barang yang Akan Dikirim:</div>
        <div class="space-y-2">
          <div
            v-for="it in request.items"
            :key="it.id"
            class="flex items-center justify-between gap-2 rounded border p-2"
          >
            <div>
              <div class="font-semibold">{{ it.product_name }}{{ it.variant_name ? ` / ${it.variant_name}` : '' }}</div>
              <div class="text-[11px] text-muted-foreground">
                Sisa disetujui: {{ quantityFormat.format(Number(it.remaining_base_quantity ?? 0)) }} {{ it.unit_name || it.unit_code || '' }}
              </div>
            </div>
            <div class="flex items-center gap-1.5">
              <Input
                v-model="transferItemsQty[it.id!]"
                type="number"
                step="any"
                min="0"
                :max="Number(it.remaining_base_quantity ?? 0)"
                class="h-8 text-xs text-right w-24"
              />
              <span class="text-xs text-muted-foreground shrink-0 w-8">{{ it.unit_code || it.unit_name || '' }}</span>
            </div>
          </div>
        </div>
      </div>

      <DialogFooter class="p-4 border-t bg-muted/20 shrink-0 m-0 flex flex-row items-center justify-end gap-2">
        <Button variant="outline" size="sm" @click="showTransferDialog = false">Batal</Button>
        <Button
          variant="default"
          size="sm"
          :disabled="actionLoading"
          @click="handleConvertToTransfer"
        >
          <Spinner v-if="actionLoading" class="mr-2 h-3.5 w-3.5" />
          Terbitkan Transfer Pengiriman
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

