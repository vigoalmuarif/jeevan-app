<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  Alert02Icon,
  Calendar02Icon,
  CancelCircleIcon,
  CheckmarkCircleIcon,
  CreditCardIcon,
  DeliveryTruck01Icon,
  Edit01Icon,
  File01Icon,
  PackageCheck,
  RefreshIcon,
  RotateClockwiseIcon,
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
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs'
import { useCan } from '@/core/composables/useCan'
import { normalizeError } from '@/lib/errors'
import PurchaseAttachmentsPanel from '../../components/PurchaseAttachmentsPanel.vue'
import PurchaseOrderAuditStepper from '../../components/PurchaseOrderAuditStepper.vue'
import PurchasePdfActions from '../../components/PurchasePdfActions.vue'
import { purchaseOrderService } from '../../services/purchase-order.service'
import type { PurchaseOrder, PurchaseOrderListItem } from '../../types/purchase-order.types'
import { formatIndonesianDate, sumScaledMoney } from '../../utils/purchase-format'

const open = defineModel<boolean>('open', { default: false })
const props = withDefaults(defineProps<{
  orderId?: number
  initialRow?: PurchaseOrderListItem
  locationLabel?: string
}>(), {
  locationLabel: 'Gudang',
})

const emit = defineEmits<{
  edit: [order: PurchaseOrder]
  submit: [order: PurchaseOrder]
  approve: [order: PurchaseOrder]
  reject: [order: PurchaseOrder]
  requestRevision: [order: PurchaseOrder]
  cancel: [order: PurchaseOrder]
  closeOrder: [order: PurchaseOrder]
  receive: [order: PurchaseOrder]
}>()

const { can } = useCan()
const detail = ref<PurchaseOrder | null>(null)
const loading = ref(false)
const fetchError = ref<string | null>(null)
const activeTab = ref<'items' | 'receipts' | 'attachments'>('items')
let fetchSeq = 0

async function fetchDetail() {
  if (!props.orderId) return
  const seq = ++fetchSeq
  loading.value = true
  fetchError.value = null
  try {
    const loaded = await purchaseOrderService.show(props.orderId)
    if (seq !== fetchSeq) return
    detail.value = loaded
  } catch (err) {
    if (seq !== fetchSeq) return
    fetchError.value = normalizeError(err).message || 'Gagal memuat rincian Purchase Order.'
  } finally {
    if (seq === fetchSeq) {
      loading.value = false
    }
  }
}

watch(
  [open, () => props.orderId],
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

const grStatusLabels: Record<string, string> = {
  draft: 'Draft',
  posted: 'Diposting',
  voided: 'Dibatalkan',
}

const currencyFormat = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})
const quantityFormat = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 4,
})

const statusLabels: Record<string, string> = {
  draft: 'Draft',
  pending_approval: 'Menunggu Persetujuan',
  revision_requested: 'Perlu Revisi',
  approved: 'Disetujui',
  rejected: 'Ditolak',
  partially_received: 'Diterima Sebagian',
  received: 'Diterima Penuh',
  closed: 'Ditutup',
  cancelled: 'Dibatalkan',
}

const statusVariants: Record<string, 'secondary' | 'default' | 'destructive' | 'outline'> = {
  draft: 'secondary',
  pending_approval: 'outline',
  revision_requested: 'outline',
  approved: 'default',
  rejected: 'destructive',
  partially_received: 'outline',
  received: 'default',
  closed: 'secondary',
  cancelled: 'destructive',
}

const headerDocNumber = computed(() => detail.value?.document_number || props.initialRow?.document_number || '')
const statusLabel = computed(() => (detail.value ? (statusLabels[detail.value.status] ?? detail.value.status) : ''))

const itemDiscountTotal = computed(() =>
  sumScaledMoney((detail.value?.items ?? []).map(item => item.discount_amount)),
)
const grossSubtotal = computed(() =>
  sumScaledMoney([detail.value?.items_subtotal, itemDiscountTotal.value]),
)

const canManageAttachments = computed(() => {
  if (!detail.value || !can('purchase.order.update')) return false
  return !['cancelled', 'rejected', 'closed'].includes(detail.value.status)
})

const statusIcon = computed(() => {
  switch (detail.value?.status) {
    case 'approved':
    case 'received':
      return CheckmarkCircleIcon
    case 'rejected':
    case 'cancelled':
      return CancelCircleIcon
    case 'closed':
      return UnavailableIcon
    case 'partially_received':
      return PackageCheck
    default:
      return Alert02Icon
  }
})
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      class="flex h-[94dvh] max-h-[97dvh] w-[calc(100vw-0.5rem)] max-w-[calc(100vw-0.5rem)] flex-col gap-0 overflow-hidden p-0 sm:w-[calc(100vw-2rem)] sm:max-w-6xl"
    >
      <DialogHeader class="shrink-0 border-b bg-muted/20 px-4 py-4 pr-12 sm:px-6 sm:py-5">
        <div class="flex items-center gap-3">
          <div class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <HugeiconsIcon :icon="ShoppingBag01Icon" aria-hidden="true" />
          </div>
          <div class="flex min-w-0 flex-col gap-1">
            <DialogTitle v-if="headerDocNumber" class="truncate tabular-nums">
              Purchase Order {{ headerDocNumber }}
            </DialogTitle>
            <DialogTitle v-else class="flex items-center">
              <Skeleton class="h-5 w-52" />
            </DialogTitle>
            <DialogDescription>
              Detail komitmen pesanan ke supplier dan status pemenuhan barang.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <div class="min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        <!-- State: Loading (Semantic Skeleton) -->
        <div
          v-if="loading && !detail"
          class="flex flex-col gap-5"
          aria-busy="true"
          aria-label="Memuat rincian Purchase Order"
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

          <!-- Skeleton Informasi Purchase Order -->
          <section class="overflow-hidden rounded-xl border">
            <header class="flex flex-col gap-1.5 border-b bg-muted/20 px-4 py-3">
              <Skeleton class="h-4 w-44" />
              <Skeleton class="h-3 w-72 max-w-full" />
            </header>
            <div class="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
              <div v-for="idx in 7" :key="idx" class="flex items-center gap-3">
                <Skeleton class="size-6 shrink-0 rounded-md" />
                <div class="flex min-w-0 flex-1 flex-col gap-1.5">
                  <Skeleton class="h-3 w-24" />
                  <Skeleton class="h-4 w-36" />
                </div>
              </div>
            </div>
          </section>

          <!-- Skeleton Tabs & Tabel Item -->
          <div class="flex flex-col gap-3">
            <div class="flex items-center gap-2">
              <Skeleton class="h-8 w-28 rounded-md" />
              <Skeleton class="h-8 w-36 rounded-md" />
              <Skeleton class="h-8 w-24 rounded-md" />
            </div>
            <div class="overflow-hidden rounded-xl border">
              <div class="border-b bg-muted/20 px-4 py-3 flex flex-col gap-1.5">
                <Skeleton class="h-4 w-56" />
                <Skeleton class="h-3 w-80 max-w-full" />
              </div>
              <div class="grid grid-cols-8 gap-3 border-b bg-muted/40 p-3">
                <Skeleton class="col-span-2 h-3.5 w-32" />
                <Skeleton class="h-3.5 w-14 justify-self-end" />
                <Skeleton class="h-3.5 w-16 justify-self-end" />
                <Skeleton class="h-3.5 w-16 justify-self-end" />
                <Skeleton class="h-3.5 w-20 justify-self-end" />
                <Skeleton class="h-3.5 w-12 justify-self-end" />
                <Skeleton class="h-3.5 w-20 justify-self-end" />
              </div>
              <div class="divide-y">
                <div v-for="rowIdx in 3" :key="rowIdx" class="grid grid-cols-8 items-center gap-3 p-3">
                  <div class="col-span-2 flex flex-col gap-1.5">
                    <Skeleton class="h-4 w-44" />
                    <Skeleton class="h-3 w-28" />
                  </div>
                  <Skeleton class="h-4 w-14 justify-self-end" />
                  <Skeleton class="h-4 w-14 justify-self-end" />
                  <Skeleton class="h-4 w-14 justify-self-end" />
                  <Skeleton class="h-4 w-20 justify-self-end" />
                  <Skeleton class="h-4 w-12 justify-self-end" />
                  <Skeleton class="h-4 w-24 justify-self-end" />
                </div>
              </div>
            </div>
            <div class="flex justify-end">
              <div class="flex w-full max-w-xs flex-col gap-2 rounded-lg border bg-muted/20 p-3">
                <div class="flex justify-between">
                  <Skeleton class="h-3.5 w-24" />
                  <Skeleton class="h-3.5 w-24" />
                </div>
                <div class="flex justify-between">
                  <Skeleton class="h-3.5 w-16" />
                  <Skeleton class="h-3.5 w-20" />
                </div>
                <div class="flex justify-between border-t pt-2">
                  <Skeleton class="h-4 w-32" />
                  <Skeleton class="h-4 w-28" />
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- State: Error -->
        <Alert v-else-if="fetchError && !detail" variant="destructive">
          <HugeiconsIcon :icon="Alert02Icon" aria-hidden="true" />
          <AlertTitle>Gagal Memuat Detail Purchase Order</AlertTitle>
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
          <!-- Banner Pembatalan / Penolakan -->
          <Alert
            v-if="detail.status === 'cancelled' || detail.status === 'rejected'"
            variant="destructive"
          >
            <HugeiconsIcon :icon="CancelCircleIcon" aria-hidden="true" />
            <AlertTitle>
              {{ detail.status === 'rejected' ? 'Purchase Order Ditolak' : 'Purchase Order Dibatalkan' }}
            </AlertTitle>
            <AlertDescription v-if="detail.reject_reason || detail.cancel_reason">
              Alasan: {{ detail.reject_reason || detail.cancel_reason }}
            </AlertDescription>
          </Alert>

          <!-- Stepper Jejak Audit & Persetujuan -->
          <PurchaseOrderAuditStepper :order="detail" />

          <!-- Banner Retur Pembelian jika ada barang yang diretur dari penerimaan PO ini -->
          <Alert v-if="detail.has_returns" variant="default">
            <HugeiconsIcon :icon="RotateClockwiseIcon" class="text-primary" aria-hidden="true" />
            <AlertTitle>Fulfillment Terpengaruh Retur</AlertTitle>
            <AlertDescription>
              Terdapat <strong>{{ quantityFormat.format(Number(detail.total_returned_items)) }}</strong> barang yang telah diretur ke supplier dari penerimaan PO ini.
            </AlertDescription>
          </Alert>

          <!-- Header Dokumen -->
          <section class="overflow-hidden rounded-xl border">
            <header class="bg-primary/5 px-4 py-3">
              <h3 class="text-sm font-semibold">Informasi Purchase Order</h3>
              <p class="text-xs text-muted-foreground">
                Ringkasan status, supplier, lokasi tujuan, jadwal pengiriman, dan ketentuan pembayaran.
              </p>
            </header>
            <div class="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
              <div class="flex min-w-0 items-center gap-3">
                <HugeiconsIcon :icon="statusIcon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
                <div class="min-w-0">
                  <p class="text-xs text-muted-foreground">Status Dokumen</p>
                  <Badge :variant="statusVariants[detail.status] ?? 'outline'" class="mt-1">
                    {{ statusLabel }}
                  </Badge>
                </div>
              </div>

              <div class="flex min-w-0 items-center gap-3">
                <HugeiconsIcon :icon="Calendar02Icon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
                <div class="min-w-0">
                  <p class="text-xs text-muted-foreground">Tanggal Pesanan</p>
                  <p class="truncate text-sm font-medium tabular-nums">
                    {{ formatIndonesianDate(detail.order_date) }}
                  </p>
                </div>
              </div>

              <div class="flex min-w-0 items-center gap-3">
                <HugeiconsIcon :icon="Calendar02Icon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
                <div class="min-w-0">
                  <p class="text-xs text-muted-foreground">Ekspektasi Pengiriman</p>
                  <p class="truncate text-sm font-medium tabular-nums">
                    {{ formatIndonesianDate(detail.expected_date) }}
                  </p>
                </div>
              </div>

              <div class="flex min-w-0 items-center gap-3">
                <HugeiconsIcon :icon="DeliveryTruck01Icon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
                <div class="min-w-0">
                  <p class="text-xs text-muted-foreground">Supplier</p>
                  <p class="truncate text-sm font-medium" :title="detail.supplier_name">
                    {{ detail.supplier_name || '—' }}
                  </p>
                </div>
              </div>

              <div class="flex min-w-0 items-center gap-3">
                <HugeiconsIcon :icon="WarehouseIcon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
                <div class="min-w-0">
                  <p class="text-xs text-muted-foreground">{{ locationLabel }} Tujuan</p>
                  <p class="truncate text-sm font-medium" :title="detail.warehouse_name">
                    {{ detail.warehouse_name || '—' }}
                  </p>
                </div>
              </div>

              <div class="flex min-w-0 items-center gap-3">
                <HugeiconsIcon :icon="WarehouseIcon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
                <div class="min-w-0">
                  <p class="text-xs text-muted-foreground">Cabang</p>
                  <p class="truncate text-sm font-medium">
                    {{ detail.branch_name || '—' }}
                  </p>
                </div>
              </div>

              <div class="flex min-w-0 items-center gap-3">
                <HugeiconsIcon :icon="CreditCardIcon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
                <div class="min-w-0">
                  <p class="text-xs text-muted-foreground">Syarat Pembayaran</p>
                  <p class="text-sm font-medium">
                    {{ detail.payment_term_days > 0 ? `Tempo ${detail.payment_term_days} hari` : 'Tunai / Cash' }}
                  </p>
                </div>
              </div>

              <div
                v-if="detail.close_reason"
                class="col-span-full flex min-w-0 items-start gap-3 border-t pt-3"
              >
                <HugeiconsIcon :icon="UnavailableIcon" class="mt-0.5 size-6 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div class="min-w-0">
                  <p class="text-xs text-muted-foreground">Alasan Penutupan PO</p>
                  <p class="text-sm text-foreground">{{ detail.close_reason }}</p>
                </div>
              </div>

              <div
                v-if="detail.notes"
                class="col-span-full flex min-w-0 items-start gap-3 border-t pt-3"
              >
                <HugeiconsIcon :icon="File01Icon" class="mt-0.5 size-6 shrink-0 text-primary" aria-hidden="true" />
                <div class="min-w-0">
                  <p class="text-xs text-muted-foreground">Catatan</p>
                  <p class="whitespace-pre-wrap text-sm text-foreground">
                    {{ detail.notes }}
                  </p>
                </div>
              </div>

              <div
                v-if="detail.purchase_requests?.length"
                class="col-span-full flex min-w-0 items-start gap-3 border-t pt-3"
              >
                <HugeiconsIcon :icon="File01Icon" class="mt-0.5 size-6 shrink-0 text-primary" aria-hidden="true" />
                <div class="min-w-0">
                  <p class="text-xs text-muted-foreground">Sumber Purchase Request</p>
                  <div class="mt-1 flex flex-wrap items-center gap-1.5">
                    <Badge
                      v-for="request in detail.purchase_requests"
                      :key="request.id"
                      variant="outline"
                    >
                      {{ request.document_number }}
                    </Badge>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <Tabs v-model="activeTab" class="flex min-w-0 flex-col gap-3">
            <TabsList class="w-full justify-start sm:w-fit">
              <TabsTrigger value="items">Item Produk ({{ detail.items.length }})</TabsTrigger>
              <TabsTrigger value="receipts">
                Riwayat Penerimaan
                <Badge
                  v-if="detail.goods_receipts?.length"
                  variant="secondary"
                  class="ml-1.5 px-1.5 py-0 text-[10px]"
                >
                  {{ detail.goods_receipts.length }}
                </Badge>
              </TabsTrigger>
              <TabsTrigger value="attachments">Lampiran</TabsTrigger>
            </TabsList>

            <!-- Tabel Item -->
            <TabsContent value="items" class="mt-0 flex min-w-0 flex-col gap-4">
              <section class="overflow-hidden rounded-xl border">
                <header class="bg-primary/5 px-4 py-3">
                  <h3 class="text-sm font-semibold">Daftar Barang Pesanan &amp; Status Pemenuhan</h3>
                  <p class="text-xs text-muted-foreground">
                    Rincian kuantitas dipesan, riwayat penerimaan, mutasi retur, dan sisa yang belum dipenuhi.
                  </p>
                </header>
                <div class="overflow-x-auto">
                  <table class="w-full min-w-[950px] text-left text-sm">
                    <thead class="border-b bg-muted/40 text-xs text-muted-foreground">
                      <tr>
                        <th class="p-3">Produk / Varian</th>
                        <th class="p-3 text-right">Dipesan</th>
                        <th class="p-3 text-right">Diterima &amp; Retur</th>
                        <th class="p-3 text-right">Sisa Pesanan</th>
                        <th class="p-3 text-right">Harga Satuan</th>
                        <th class="p-3 text-right">Diskon</th>
                        <th class="p-3 text-right">Pajak</th>
                        <th class="p-3 text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y">
                      <tr v-for="item in detail.items" :key="item.id" class="hover:bg-muted/20">
                        <td class="p-3">
                          <p class="font-medium text-foreground">{{ item.product_name }}</p>
                          <p class="text-xs text-muted-foreground">
                            {{ item.variant_name ? `${item.variant_name} · ` : '' }}SKU: {{ item.sku }}
                          </p>
                          <p v-if="item.notes" class="mt-0.5 text-xs italic text-muted-foreground">
                            {{ item.notes }}
                          </p>
                        </td>
                        <td class="p-3 text-right whitespace-nowrap tabular-nums">
                          <span class="font-medium text-foreground">
                            {{ quantityFormat.format(Number(item.unit_quantity)) }}
                          </span>
                          <span class="ml-1 text-xs text-muted-foreground">{{ item.unit_code }}</span>
                        </td>

                        <!-- Kolom Diterima & Retur -->
                        <td class="p-3 text-right whitespace-nowrap tabular-nums">
                          <template v-if="Number(item.returned_unit_quantity) > 0">
                            <div class="font-medium text-foreground">
                              {{
                                quantityFormat.format(
                                  Number(
                                    item.received_unit_quantity
                                      ?? Number(item.received_base_quantity) / (Number(item.conversion_rate) || 1),
                                  ),
                                )
                              }}
                              {{ item.unit_code }} (masuk)
                            </div>
                            <div class="mt-0.5 flex items-center justify-end gap-1.5 text-xs">
                              <Badge variant="outline" class="px-1 py-0 text-[10px] text-destructive">
                                -{{ quantityFormat.format(Number(item.returned_unit_quantity)) }} {{ item.unit_code }} retur
                              </Badge>
                              <span class="font-semibold text-primary">
                                = {{ quantityFormat.format(Number(item.net_received_unit_quantity)) }} {{ item.unit_code }} bersih
                              </span>
                            </div>
                          </template>
                          <template v-else>
                            <span :class="Number(item.received_base_quantity) > 0 ? 'font-medium text-primary' : 'text-muted-foreground'">
                              {{
                                quantityFormat.format(
                                  Number(
                                    item.received_unit_quantity
                                      ?? Number(item.received_base_quantity) / (Number(item.conversion_rate) || 1),
                                  ),
                                )
                              }}
                              {{ item.unit_code }}
                            </span>
                          </template>
                        </td>

                        <!-- Kolom Sisa Pesanan -->
                        <td class="p-3 text-right whitespace-nowrap tabular-nums">
                          <span :class="Number(item.remaining_base_quantity) > 0 ? 'font-medium text-foreground' : 'text-muted-foreground'">
                            {{ quantityFormat.format(Number(item.remaining_unit_quantity)) }} {{ item.unit_code }}
                          </span>
                        </td>
                        <td class="p-3 text-right whitespace-nowrap tabular-nums">
                          {{ currencyFormat.format(Number(item.unit_price)) }}
                        </td>
                        <td class="p-3 text-right whitespace-nowrap text-muted-foreground tabular-nums">
                          {{ Number(item.discount_amount) > 0 ? currencyFormat.format(Number(item.discount_amount)) : '—' }}
                        </td>
                        <td class="p-3 text-right whitespace-nowrap text-muted-foreground tabular-nums">
                          {{ Number(item.tax_rate) > 0 ? `${item.tax_rate}%` : '—' }}
                        </td>
                        <td class="p-3 text-right whitespace-nowrap font-medium tabular-nums">
                          {{ currencyFormat.format(Number(item.line_total)) }}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              <!-- Ringkasan Biaya -->
              <div class="flex justify-end">
                <div class="flex w-full max-w-xs flex-col gap-1.5 rounded-lg border bg-muted/20 p-3 text-sm tabular-nums">
                  <div class="flex justify-between text-muted-foreground">
                    <span>{{ itemDiscountTotal > 0 ? 'Subtotal Bruto:' : 'Subtotal Item:' }}</span>
                    <span>{{ currencyFormat.format(grossSubtotal) }}</span>
                  </div>
                  <div v-if="itemDiscountTotal > 0" class="flex justify-between text-destructive">
                    <span>Diskon Per Item:</span>
                    <span>-{{ currencyFormat.format(itemDiscountTotal) }}</span>
                  </div>
                  <div v-if="Number(detail.discount_amount) > 0" class="flex justify-between text-destructive">
                    <span>Diskon Dokumen:</span>
                    <span>-{{ currencyFormat.format(Number(detail.discount_amount)) }}</span>
                  </div>
                  <div v-if="Number(detail.tax_amount) > 0" class="flex justify-between text-muted-foreground">
                    <span>Pajak:</span>
                    <span>{{ currencyFormat.format(Number(detail.tax_amount)) }}</span>
                  </div>
                  <div class="flex justify-between border-t pt-1.5 font-semibold text-foreground">
                    <span>Total Tagihan Pesanan:</span>
                    <span class="text-primary">{{ currencyFormat.format(Number(detail.grand_total)) }}</span>
                  </div>
                </div>
              </div>
            </TabsContent>

            <!-- Riwayat Penerimaan -->
            <TabsContent value="receipts" class="mt-0 flex min-w-0 flex-col gap-3">
              <div v-if="detail.goods_receipts?.length" class="flex flex-col gap-3">
                <h4 class="flex items-center gap-2 text-sm font-semibold">
                  <HugeiconsIcon :icon="PackageCheck" class="size-4 text-primary" aria-hidden="true" />
                  Riwayat Penerimaan Barang ({{ detail.goods_receipts.length }})
                </h4>
                <div class="divide-y rounded-lg border text-sm">
                  <div
                    v-for="gr in detail.goods_receipts"
                    :key="gr.id"
                    class="flex items-center justify-between p-3 hover:bg-muted/10"
                  >
                    <div>
                      <span class="font-medium text-foreground">{{ gr.document_number }}</span>
                      <span class="ml-2 text-xs text-muted-foreground tabular-nums">
                        Tanggal: {{ formatIndonesianDate(gr.receipt_date) }}
                      </span>
                    </div>
                    <div class="flex items-center gap-2">
                      <Badge v-if="gr.has_returns" variant="outline" class="text-xs text-destructive">
                        <HugeiconsIcon :icon="RotateClockwiseIcon" class="mr-1 size-3" aria-hidden="true" />
                        Terdapat Retur
                      </Badge>
                      <Badge variant="outline">{{ grStatusLabels[gr.status] ?? gr.status }}</Badge>
                    </div>
                  </div>
                </div>
              </div>
              <div
                v-else
                class="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-8 text-center text-muted-foreground"
              >
                <div class="flex size-10 items-center justify-center rounded-full bg-muted/60">
                  <HugeiconsIcon :icon="PackageCheck" class="size-5" aria-hidden="true" />
                </div>
                <p class="text-sm font-medium text-foreground">Belum ada penerimaan barang</p>
                <p class="max-w-xs text-xs text-muted-foreground">
                  Penerimaan barang dari supplier untuk PO ini akan tercatat otomatis di sini.
                </p>
              </div>
            </TabsContent>

            <!-- Lampiran Dokumen PO -->
            <TabsContent value="attachments" class="mt-0 min-w-0">
              <PurchaseAttachmentsPanel
                document-type="purchase_order"
                :document-id="detail.id"
                :can-upload="canManageAttachments"
                :can-delete="canManageAttachments"
                title="Lampiran Purchase Order"
                placeholder="Contoh: Penawaran harga vendor, proforma invoice..."
              />
            </TabsContent>
          </Tabs>
        </div>
      </div>

      <div class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t bg-muted/25 px-4 py-3.5 sm:px-6">
        <Button variant="outline" @click="open = false">Tutup</Button>

        <div v-if="detail" class="flex flex-wrap items-center gap-2">
          <PurchasePdfActions
            type="order"
            :document-id="detail.id"
            :document-number="detail.document_number"
          />

          <!-- Draft / Perlu Revisi: Ubah & Ajukan PO -->
          <template v-if="detail.status === 'draft' || detail.status === 'revision_requested'">
            <Button
              v-if="can('purchase.order.update')"
              variant="outline"
              @click="emit('edit', detail)"
            >
              <HugeiconsIcon :icon="Edit01Icon" data-icon="inline-start" aria-hidden="true" />
              {{ detail.status === 'revision_requested' ? 'Revisi PO' : 'Ubah Draft' }}
            </Button>
            <Button
              v-if="can('purchase.order.create') || can('purchase.order.update') || can('purchase.order.approve')"
              @click="emit('submit', detail)"
            >
              <HugeiconsIcon :icon="CheckmarkCircleIcon" data-icon="inline-start" aria-hidden="true" />
              {{ detail.status === 'revision_requested' ? 'Ajukan Ulang' : 'Ajukan PO' }}
            </Button>
          </template>

          <!-- Pending Approval: Setujui Level Ini, Minta Revisi, Tolak -->
          <template v-if="detail.status === 'pending_approval' && can('purchase.order.approve') && detail.can_current_user_approve !== false">
            <Button @click="emit('approve', detail)">
              <HugeiconsIcon :icon="CheckmarkCircleIcon" data-icon="inline-start" aria-hidden="true" />
              Setujui{{ detail.current_approval_step ? ` (Lv.${detail.current_approval_step.level})` : '' }}
            </Button>
            <Button variant="outline" @click="emit('requestRevision', detail)">
              <HugeiconsIcon :icon="RotateClockwiseIcon" data-icon="inline-start" aria-hidden="true" />
              Minta Revisi
            </Button>
            <Button variant="destructive" @click="emit('reject', detail)">
              <HugeiconsIcon :icon="CancelCircleIcon" data-icon="inline-start" aria-hidden="true" />
              Tolak
            </Button>
          </template>

          <!-- Approved / Partially Received: Terima Barang & Tutup PO -->
          <Button
            v-if="
              (detail.status === 'approved' || detail.status === 'partially_received')
              && can('purchase.receipt.create')
              && can('purchase.receipt.view')
            "
            @click="emit('receive', detail)"
          >
            <HugeiconsIcon :icon="PackageCheck" data-icon="inline-start" aria-hidden="true" />
            Terima Barang
          </Button>

          <Button
            v-if="
              (detail.status === 'approved' || detail.status === 'partially_received')
              && can('purchase.order.close')
            "
            variant="outline"
            @click="emit('closeOrder', detail)"
          >
            <HugeiconsIcon :icon="UnavailableIcon" data-icon="inline-start" aria-hidden="true" />
            Tutup PO
          </Button>

          <!-- Cancel -->
          <Button
            v-if="
              (detail.status === 'draft'
                || detail.status === 'pending_approval'
                || detail.status === 'revision_requested'
                || detail.status === 'approved')
              && can('purchase.order.cancel')
            "
            variant="destructive"
            @click="emit('cancel', detail)"
          >
            <HugeiconsIcon :icon="CancelCircleIcon" data-icon="inline-start" aria-hidden="true" />
            Batalkan PO
          </Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
