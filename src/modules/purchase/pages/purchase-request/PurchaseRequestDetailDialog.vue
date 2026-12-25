<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  Alert02Icon,
  Calendar02Icon,
  CancelCircleIcon,
  CheckmarkCircleIcon,
  DeliveryTruck01Icon,
  Edit01Icon,
  File01Icon,
  PackageCheck,
  RefreshIcon,
  SentIcon,
  ShoppingBag01Icon,
  UnavailableIcon,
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
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useCan } from '@/core/composables/useCan'
import { normalizeError } from '@/lib/errors'
import PurchaseAttachmentsPanel from '../../components/PurchaseAttachmentsPanel.vue'
import PurchasePdfActions from '../../components/PurchasePdfActions.vue'
import PurchaseRequestAuditStepper from '../../components/PurchaseRequestAuditStepper.vue'
import { purchaseRequestService } from '../../services/purchase-request.service'
import type { PurchaseRequest, PurchaseRequestListItem } from '../../types/purchase-request.types'
import {
  formatIndonesianDate,
  formatPurchaseRequestSource,
} from '../../utils/purchase-format'

const open = defineModel<boolean>('open', { default: false })
const props = withDefaults(defineProps<{
  requestId?: number
  initialRow?: PurchaseRequestListItem
  locationLabel?: string
}>(), {
  locationLabel: 'Gudang',
})

const emit = defineEmits<{
  edit: [request: PurchaseRequest]
  submit: [request: PurchaseRequest]
  approve: [request: PurchaseRequest]
  reject: [request: PurchaseRequest]
  requestRevision: [request: PurchaseRequest]
  cancel: [request: PurchaseRequest]
  closeRequest: [request: PurchaseRequest]
  convert: [request: PurchaseRequest]
}>()

const { can } = useCan()
const detail = ref<PurchaseRequest | null>(null)
const loading = ref(false)
const fetchError = ref<string | null>(null)
const activeTab = ref<'items' | 'attachments'>('items')
let fetchSeq = 0

async function fetchDetail() {
  if (!props.requestId) return
  const seq = ++fetchSeq
  loading.value = true
  fetchError.value = null
  try {
    const loaded = await purchaseRequestService.show(props.requestId)
    if (seq !== fetchSeq) return
    detail.value = loaded
  } catch (err) {
    if (seq !== fetchSeq) return
    fetchError.value = normalizeError(err).message || 'Gagal memuat rincian Purchase Request.'
  } finally {
    if (seq === fetchSeq) {
      loading.value = false
    }
  }
}

watch(
  [open, () => props.requestId],
  ([isOpen, nextId]) => {
    if (isOpen && nextId) {
      activeTab.value = 'items'
      if (detail.value?.id !== nextId) {
        detail.value = null
      }
      void fetchDetail()
    } else if (!isOpen) {
      ++fetchSeq
      detail.value = null
      fetchError.value = null
      loading.value = false
      activeTab.value = 'items'
    }
  },
  { immediate: true },
)

const currencyFormat = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })
const quantityFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })

const statusLabels: Record<string, string> = {
  draft: 'Draft',
  submitted: 'Diajukan',
  revision_requested: 'Perlu Revisi',
  approved: 'Disetujui',
  rejected: 'Ditolak',
  partially_ordered: 'Dipesan Sebagian',
  ordered: 'Sudah Dipesan',
  closed: 'Ditutup',
  cancelled: 'Dibatalkan',
}

const statusVariants: Record<string, 'secondary' | 'default' | 'destructive' | 'outline'> = {
  draft: 'secondary',
  submitted: 'outline',
  revision_requested: 'outline',
  approved: 'default',
  rejected: 'destructive',
  partially_ordered: 'outline',
  ordered: 'default',
  closed: 'secondary',
  cancelled: 'destructive',
}

const headerDocNumber = computed(() => detail.value?.document_number || props.initialRow?.document_number || '')
const statusLabel = computed(() => (detail.value ? statusLabels[detail.value.status] ?? detail.value.status : ''))
const statusIcon = computed(() => {
  switch (detail.value?.status) {
    case 'approved':
    case 'ordered':
      return CheckmarkCircleIcon
    case 'rejected':
    case 'cancelled':
      return CancelCircleIcon
    case 'closed':
      return UnavailableIcon
    case 'submitted':
      return SentIcon
    default:
      return Alert02Icon
  }
})
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="flex max-h-[90vh] w-[calc(100vw-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-7xl">
      <DialogHeader class="shrink-0 border-b bg-muted/20 px-6 py-4 pr-12 text-left">
        <div class="flex items-center gap-3">
          <div class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <HugeiconsIcon :icon="ShoppingBag01Icon" aria-hidden="true" />
          </div>
          <div class="flex min-w-0 flex-col gap-1">
            <DialogTitle v-if="headerDocNumber" class="truncate tabular-nums">
              Purchase Request {{ headerDocNumber }}
            </DialogTitle>
            <DialogTitle v-else class="flex items-center">
              <Skeleton class="h-5 w-52" />
            </DialogTitle>
            <DialogDescription>Rincian permintaan pembelian barang internal.</DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <div class="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        <!-- State: Loading (Semantic Skeleton) -->
        <div
          v-if="loading && !detail"
          class="flex flex-col gap-5"
          aria-busy="true"
          aria-label="Memuat rincian Purchase Request"
        >
          <!-- Skeleton Stepper Audit & Persetujuan -->
          <section class="overflow-hidden rounded-xl border bg-card">
            <header class="flex items-center gap-2 border-b bg-muted/20 px-4 py-2.5">
              <Skeleton class="size-4 rounded-sm" />
              <Skeleton class="h-4 w-44" />
            </header>
            <div class="grid grid-cols-2 gap-4 p-4 sm:grid-cols-4">
              <div v-for="idx in 4" :key="idx" class="flex flex-col items-center gap-2">
                <Skeleton class="size-8 rounded-full" />
                <Skeleton class="h-3.5 w-20" />
                <Skeleton class="h-3 w-28" />
                <Skeleton class="h-3 w-24" />
              </div>
            </div>
          </section>

          <!-- Skeleton Informasi Header -->
          <div class="grid grid-cols-2 gap-x-4 gap-y-4 rounded-lg border bg-muted/10 p-3 sm:grid-cols-3 sm:gap-x-5 sm:p-4">
            <div v-for="idx in 7" :key="idx" class="flex items-center gap-3">
              <Skeleton class="size-6 shrink-0 rounded-md" />
              <div class="flex min-w-0 flex-1 flex-col gap-1.5">
                <Skeleton class="h-3 w-24" />
                <Skeleton class="h-4 w-32" />
              </div>
            </div>
          </div>

          <!-- Skeleton Tabs & Tabel Item -->
          <div class="flex flex-col gap-3">
            <div class="flex items-center gap-2">
              <Skeleton class="h-8 w-32 rounded-md" />
              <Skeleton class="h-8 w-24 rounded-md" />
            </div>
            <div class="overflow-hidden rounded-lg border">
              <div class="grid grid-cols-6 gap-3 border-b bg-muted/40 p-3">
                <Skeleton class="col-span-2 h-3.5 w-32" />
                <Skeleton class="h-3.5 w-16 justify-self-end" />
                <Skeleton class="h-3.5 w-16 justify-self-end" />
                <Skeleton class="h-3.5 w-20 justify-self-end" />
                <Skeleton class="h-3.5 w-24" />
              </div>
              <div class="divide-y">
                <div v-for="rowIdx in 3" :key="rowIdx" class="grid grid-cols-6 items-center gap-3 p-3">
                  <div class="col-span-2 flex flex-col gap-1.5">
                    <Skeleton class="h-4 w-44" />
                    <Skeleton class="h-3 w-28" />
                  </div>
                  <Skeleton class="h-4 w-14 justify-self-end" />
                  <Skeleton class="h-4 w-16 justify-self-end" />
                  <Skeleton class="h-4 w-20 justify-self-end" />
                  <Skeleton class="h-4 w-28" />
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- State: Error -->
        <Alert v-else-if="fetchError && !detail" variant="destructive">
          <HugeiconsIcon :icon="Alert02Icon" aria-hidden="true" />
          <AlertTitle>Gagal Memuat Detail Purchase Request</AlertTitle>
          <AlertDescription class="flex flex-wrap items-center gap-3">
            <span>{{ fetchError }}</span>
            <Button variant="outline" size="sm" @click="fetchDetail">
              <HugeiconsIcon :icon="RefreshIcon" data-icon="inline-start" aria-hidden="true" />
              Coba lagi
            </Button>
          </AlertDescription>
        </Alert>

        <!-- State: Loaded -->
        <div v-else-if="detail" class="flex flex-col gap-5">
          <!-- Stepper Jejak Audit & Persetujuan -->
          <PurchaseRequestAuditStepper :request="detail" />

          <!-- Informasi Header -->
          <div class="grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg border bg-muted/10 p-3 sm:grid-cols-3 sm:gap-x-5 sm:gap-y-4 sm:p-4">
            <div class="flex min-w-0 items-center gap-3">
              <HugeiconsIcon :icon="statusIcon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
              <div class="min-w-0">
                <p class="text-xs text-muted-foreground">Status</p>
                <Badge :variant="statusVariants[detail.status] ?? 'secondary'" class="mt-1">{{ statusLabel }}</Badge>
              </div>
            </div>

            <div class="flex min-w-0 items-center gap-3">
              <HugeiconsIcon :icon="Calendar02Icon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
              <div class="min-w-0">
                <p class="text-xs text-muted-foreground">Tanggal Permintaan</p>
                <p class="truncate text-sm font-medium tabular-nums">{{ formatIndonesianDate(detail.request_date) }}</p>
              </div>
            </div>

            <div class="flex min-w-0 items-center gap-3">
              <HugeiconsIcon :icon="Calendar02Icon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
              <div class="min-w-0">
                <p class="text-xs text-muted-foreground">Tanggal Dibutuhkan</p>
                <p class="truncate text-sm font-medium tabular-nums">
                  {{ formatIndonesianDate(detail.required_date) }}
                </p>
              </div>
            </div>

            <div class="flex min-w-0 items-center gap-3">
              <HugeiconsIcon :icon="WarehouseIcon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
              <div class="min-w-0">
                <p class="text-xs text-muted-foreground">{{ locationLabel }} Kebutuhan</p>
                <p class="truncate text-sm font-medium" :title="detail.warehouse_name ?? ''">{{ detail.warehouse_name || '—' }}</p>
              </div>
            </div>

            <div class="flex min-w-0 items-center gap-3">
              <HugeiconsIcon :icon="WarehouseIcon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
              <div class="min-w-0">
                <p class="text-xs text-muted-foreground">Cabang Peminta</p>
                <p class="truncate text-sm font-medium">{{ detail.branch_name || '—' }}</p>
              </div>
            </div>

            <div class="flex min-w-0 items-center gap-3">
              <HugeiconsIcon :icon="DeliveryTruck01Icon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
              <div class="min-w-0">
                <p class="text-xs text-muted-foreground">Sumber Permintaan</p>
                <div class="flex flex-wrap items-center gap-1.5">
                  <p class="text-sm font-medium">{{ formatPurchaseRequestSource(detail.source) }}</p>
                  <Badge v-if="detail.stock_request_number" variant="secondary" class="text-[11px] tabular-nums">
                    {{ detail.stock_request_number }}
                  </Badge>
                </div>
              </div>
            </div>

            <div class="flex min-w-0 items-center gap-3">
              <HugeiconsIcon :icon="File01Icon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
              <div class="min-w-0">
                <p class="text-xs text-muted-foreground">Estimasi Total</p>
                <p class="truncate text-sm font-semibold text-foreground tabular-nums">
                  {{ Number(detail.estimated_total ?? 0) > 0 ? currencyFormat.format(Number(detail.estimated_total)) : '—' }}
                </p>
              </div>
            </div>

            <div v-if="detail.reject_reason" class="col-span-full flex min-w-0 items-start gap-3 border-t pt-3">
              <HugeiconsIcon :icon="CancelCircleIcon" class="mt-0.5 size-6 shrink-0 text-destructive" aria-hidden="true" />
              <div class="min-w-0">
                <p class="text-xs text-muted-foreground">Alasan Penolakan</p>
                <p class="text-sm font-medium text-destructive">{{ detail.reject_reason }}</p>
              </div>
            </div>

            <div v-if="detail.cancel_reason" class="col-span-full flex min-w-0 items-start gap-3 border-t pt-3">
              <HugeiconsIcon :icon="CancelCircleIcon" class="mt-0.5 size-6 shrink-0 text-destructive" aria-hidden="true" />
              <div class="min-w-0">
                <p class="text-xs text-muted-foreground">Alasan Pembatalan</p>
                <p class="text-sm font-medium text-destructive">{{ detail.cancel_reason }}</p>
              </div>
            </div>

            <div v-if="detail.notes" class="col-span-full flex min-w-0 items-start gap-3 border-t pt-3">
              <HugeiconsIcon :icon="File01Icon" class="mt-0.5 size-6 shrink-0 text-primary" aria-hidden="true" />
              <div class="min-w-0">
                <p class="text-xs text-muted-foreground">Catatan</p>
                <p class="whitespace-pre-wrap text-sm text-foreground">{{ detail.notes }}</p>
              </div>
            </div>
          </div>

          <!-- Tabel Item & Lampiran -->
          <Tabs v-model="activeTab" class="flex flex-col gap-3">
            <TabsList>
              <TabsTrigger value="items">Daftar Item ({{ detail.items.length }})</TabsTrigger>
              <TabsTrigger value="attachments">Lampiran</TabsTrigger>
            </TabsList>

            <TabsContent value="items" class="mt-0 flex flex-col gap-2">
              <div class="overflow-x-auto rounded-lg border">
                <table class="w-full text-left text-sm">
                  <thead class="border-b bg-muted/40 text-xs text-muted-foreground">
                    <tr>
                      <th class="p-3">Produk / Varian</th>
                      <th class="p-3 text-right">Stok Saat PR</th>
                      <th class="p-3 text-right">Diminta</th>
                      <th class="p-3 text-right">Sudah Dipesan</th>
                      <th class="p-3 text-right">Sisa Dipesan</th>
                      <th class="p-3 text-right">Estimasi Harga</th>
                      <th class="p-3">Supplier Usulan</th>
                      <th class="p-3">PO Terkait</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y">
                    <tr v-for="item in detail.items" :key="item.id" class="hover:bg-muted/20">
                      <td class="p-3">
                        <p class="font-medium text-foreground">{{ item.product_name }}</p>
                        <p class="text-xs text-muted-foreground tabular-nums">
                          {{ item.variant_name ? `${item.variant_name} · ` : '' }}SKU: {{ item.sku }}
                        </p>
                        <p v-if="item.notes" class="mt-0.5 text-xs italic text-muted-foreground">{{ item.notes }}</p>
                      </td>
                      <td class="p-3 text-right whitespace-nowrap text-muted-foreground tabular-nums">
                        {{ item.on_hand_base_quantity !== null ? `${quantityFormat.format(Number(item.on_hand_base_quantity))} (dasar)` : '—' }}
                      </td>
                      <td class="p-3 text-right whitespace-nowrap tabular-nums">
                        {{ quantityFormat.format(Number(item.unit_quantity)) }} {{ item.unit_code }}
                        <span v-if="Number(item.conversion_rate) !== 1" class="block text-[11px] text-muted-foreground">
                          ({{ quantityFormat.format(Number(item.base_quantity)) }} dasar)
                        </span>
                      </td>
                      <td class="p-3 text-right whitespace-nowrap tabular-nums">
                        <span :class="Number(item.ordered_base_quantity) > 0 ? 'font-medium text-primary' : 'text-muted-foreground'">
                          {{ quantityFormat.format(Number(item.ordered_base_quantity)) }} (dasar)
                        </span>
                      </td>
                      <td class="p-3 text-right whitespace-nowrap tabular-nums">
                        <span :class="Number(item.remaining_base_quantity) > 0 ? 'font-medium text-foreground' : 'text-muted-foreground'">
                          {{ quantityFormat.format(Number(item.remaining_base_quantity)) }} (dasar)
                        </span>
                      </td>
                      <td class="p-3 text-right whitespace-nowrap tabular-nums">
                        {{ item.estimated_unit_price ? currencyFormat.format(Number(item.estimated_unit_price)) : '—' }}
                      </td>
                      <td class="p-3 whitespace-nowrap">
                        {{ item.suggested_supplier_name || '—' }}
                      </td>
                      <td class="p-3">
                        <div v-if="item.orders && item.orders.length > 0" class="flex flex-col gap-1">
                          <span
                            v-for="(ord, ordIdx) in item.orders"
                            :key="`${ord.order_id}-${ordIdx}`"
                            class="inline-flex items-center gap-1 text-xs"
                          >
                            <Badge variant="outline" class="text-[10px] tabular-nums">
                              {{ ord.document_number }}
                            </Badge>
                            <span class="text-muted-foreground tabular-nums">({{ quantityFormat.format(Number(ord.base_quantity)) }})</span>
                          </span>
                        </div>
                        <span v-else class="text-xs text-muted-foreground">—</span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </TabsContent>

            <TabsContent value="attachments" class="mt-0">
              <PurchaseAttachmentsPanel
                document-type="purchase_request"
                :document-id="detail.id"
                :can-upload="can('purchase.request.create') || can('purchase.request.update')"
                :can-delete="can('purchase.request.update') || can('purchase.request.delete')"
                title="Lampiran Dokumen PR"
                placeholder="Label (mis. Penawaran / Memo)"
              />
            </TabsContent>
          </Tabs>
        </div>
      </div>

      <div class="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t bg-muted/25 px-6 py-3.5">
        <Button variant="outline" @click="open = false">Tutup</Button>

        <div v-if="loading && !detail" class="flex items-center gap-2">
          <Skeleton class="h-8 w-20 rounded-md" />
          <Skeleton class="h-8 w-28 rounded-md" />
        </div>

        <div v-else-if="detail" class="flex flex-wrap items-center gap-2">
          <PurchasePdfActions
            type="request"
            :document-id="detail.id"
            :document-number="detail.document_number"
          />

          <!-- Draft / Perlu Revisi: Edit & Submit buttons -->
          <Button
            v-if="(detail.status === 'draft' || detail.status === 'revision_requested') && can('purchase.request.update')"
            variant="outline"
            @click="emit('edit', detail)"
          >
            <HugeiconsIcon :icon="Edit01Icon" data-icon="inline-start" aria-hidden="true" />
            {{ detail.status === 'revision_requested' ? 'Revisi PR' : 'Ubah Draft' }}
          </Button>

          <Button
            v-if="(detail.status === 'draft' || detail.status === 'revision_requested') && (can('purchase.request.submit') || can('purchase.request.create') || can('purchase.request.update'))"
            @click="emit('submit', detail)"
          >
            <HugeiconsIcon :icon="SentIcon" data-icon="inline-start" aria-hidden="true" />
            {{ detail.status === 'revision_requested' ? 'Ajukan Ulang' : 'Ajukan (Submit)' }}
          </Button>

          <!-- Submitted: Approve button -->
          <Button
            v-if="detail.status === 'submitted' && can('purchase.request.approve') && detail.can_current_user_approve !== false"
            @click="emit('approve', detail)"
          >
            <HugeiconsIcon :icon="CheckmarkCircleIcon" data-icon="inline-start" aria-hidden="true" />
            Setujui{{ detail.current_approval_step ? ` (Lv.${detail.current_approval_step.level})` : ' (Approve)' }}
          </Button>

          <!-- Submitted: Request Revision button -->
          <Button
            v-if="detail.status === 'submitted' && (can('purchase.request.approve') || can('purchase.request.reject')) && detail.can_current_user_approve !== false"
            variant="outline"
            @click="emit('requestRevision', detail)"
          >
            Minta Revisi
          </Button>

          <!-- Submitted: Reject button -->
          <Button
            v-if="detail.status === 'submitted' && (can('purchase.request.approve') || can('purchase.request.reject')) && detail.can_current_user_approve !== false"
            variant="destructive"
            @click="emit('reject', detail)"
          >
            <HugeiconsIcon :icon="CancelCircleIcon" data-icon="inline-start" aria-hidden="true" />
            Tolak
          </Button>

          <!-- Approved or Partially Ordered: Convert to PO shortcut -->
          <Button
            v-if="(detail.status === 'approved' || detail.status === 'partially_ordered') && (can('purchase.request.convert') || can('purchase.order.create'))"
            @click="emit('convert', detail)"
          >
            <HugeiconsIcon :icon="PackageCheck" data-icon="inline-start" aria-hidden="true" />
            Buat PO dari PR Ini
          </Button>

          <!-- Approved or Partially Ordered: Tutup PR -->
          <Button
            v-if="(detail.status === 'approved' || detail.status === 'partially_ordered') && can('purchase.request.close')"
            variant="outline"
            @click="emit('closeRequest', detail)"
          >
            <HugeiconsIcon :icon="UnavailableIcon" data-icon="inline-start" aria-hidden="true" />
            Tutup PR
          </Button>

          <!-- Draft, Submitted, RevisionRequested, or Approved without orders: Batalkan -->
          <Button
            v-if="(detail.status === 'draft' || detail.status === 'submitted' || detail.status === 'revision_requested' || detail.status === 'approved') && can('purchase.request.cancel')"
            variant="destructive"
            @click="emit('cancel', detail)"
          >
            <HugeiconsIcon :icon="CancelCircleIcon" data-icon="inline-start" aria-hidden="true" />
            Batalkan PR
          </Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
