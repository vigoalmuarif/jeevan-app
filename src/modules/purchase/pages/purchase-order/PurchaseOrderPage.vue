<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  Add01Icon,
  Alert02Icon,
  CheckmarkCircleIcon,
  Clock01Icon,
  Coins01Icon,
  File01Icon,
  PackageCheck,
  ShoppingBag01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { toast } from 'vue-sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { DateRangePicker, type DateRangePreset } from '@/components/ui/date-picker'
import { Field, FieldLabel } from '@/components/ui/field'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import { Textarea } from '@/components/ui/textarea'
import DataTable from '@/components/data-table/DataTable.vue'
import DataTablePagination from '@/components/data-table/DataTablePagination.vue'
import DataTableToolbar from '@/components/data-table/DataTableToolbar.vue'
import ServerComboBox from '@/components/server-combobox/ServerComboBox.vue'
import { useCan } from '@/core/composables/useCan'
import { useDataTable } from '@/core/composables/useDataTable'
import { useStockLocationOptions } from '@/core/composables/useStockLocationOptions'
import type { DataTableFilterDef } from '@/core/types/data-table.types'
import { normalizeError, type NormalizedError } from '@/lib/errors'
import { purchaseOrderColumns } from '../../config/purchase-order-columns'
import { purchaseOrderService } from '../../services/purchase-order.service'
import type {
  PurchaseOrder,
  PurchaseOrderListItem,
  PurchaseOrderListParams,
  PurchaseOrderOptions,
  PurchaseOrderSummary,
} from '../../types/purchase-order.types'
import { formatIndonesianDate, toLocalIsoDate } from '../../utils/purchase-format'
import PurchaseOrderDetailDialog from './PurchaseOrderDetailDialog.vue'
import PurchaseOrderFormDialog from './PurchaseOrderFormDialog.vue'

const router = useRouter()
const { can } = useCan()

const options = ref<PurchaseOrderOptions>({
  suppliers: [],
  warehouses: [],
  branches: [],
  settings: {
    default_tax_rate: '11',
    tax_in_cost: false,
    prices_include_tax: false,
    require_po: false,
    separate_approver: false,
  },
})

const optionsLoading = ref(false)
const optionsError = ref<NormalizedError | null>(null)
const optionsFailed = computed(() => optionsError.value !== null)

const statusFilter = ref<string>()
const supplierFilter = ref<string>()
const selectedSupplierLabel = ref<string>()
const warehouseFilter = ref<string>()
const branchFilter = ref<string>()
const dateFromFilter = ref<string>()
const dateToFilter = ref<string>()
const pendingMyApprovalFilter = ref<string>()

const { hasPhysicalWarehouses, locationLabel } = useStockLocationOptions(
  () => options.value.warehouses,
  () => options.value.has_physical_warehouses,
)

const datePresets = computed<DateRangePreset[]>(() => {
  const today = new Date()
  const todayIso = toLocalIsoDate(today)
  const monthStartIso = toLocalIsoDate(new Date(today.getFullYear(), today.getMonth(), 1))
  const d7 = new Date(today)
  d7.setDate(d7.getDate() - 6)
  const d30 = new Date(today)
  d30.setDate(d30.getDate() - 29)

  return [
    { label: 'Hari Ini', from: todayIso, to: todayIso },
    { label: '7 Hari Terakhir', from: toLocalIsoDate(d7), to: todayIso },
    { label: '30 Hari Terakhir', from: toLocalIsoDate(d30), to: todayIso },
    { label: 'Bulan Ini', from: monthStartIso, to: todayIso },
    { label: 'Semua Tanggal', from: null, to: null },
  ]
})

const selectedOrder = ref<PurchaseOrderListItem | PurchaseOrder>()
const detailOrderId = ref<number>()
const detailPreview = ref<PurchaseOrderListItem>()
const showForm = ref(false)
const showDetail = ref(false)

const showConfirm = ref(false)
const confirmAction = ref<'delete' | 'submit' | 'approve' | 'reject' | 'revision' | 'cancel' | 'close'>('delete')
const confirmLoading = ref(false)
const cancelReason = ref('')
const confirmError = ref('')

const filters: DataTableFilterDef[] = [
  {
    id: 'date_from',
    label: 'Dari',
    value: dateFromFilter,
    format: val => formatIndonesianDate(val),
  },
  {
    id: 'date_to',
    label: 'Sampai',
    value: dateToFilter,
    format: val => formatIndonesianDate(val),
  },
  {
    id: 'status',
    label: 'Status',
    value: statusFilter,
    format: (val: unknown) => {
      const map: Record<string, string> = {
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
      return typeof val === 'string' && map[val] ? map[val] : String(val ?? '')
    },
  },
  {
    id: 'supplier_id',
    label: 'Supplier',
    value: supplierFilter,
    format: val =>
      selectedSupplierLabel.value
      ?? options.value.suppliers.find(item => String(item.id) === val)?.name
      ?? val,
  },
  {
    id: 'warehouse_id',
    label: 'Lokasi',
    value: warehouseFilter,
    format: val => options.value.warehouses.find(item => String(item.id) === val)?.name ?? val,
  },
  {
    id: 'branch_id',
    label: 'Cabang',
    value: branchFilter,
    format: val => options.value.branches.find(item => String(item.id) === val)?.name ?? val,
  },
  {
    id: 'pending_my_approval',
    label: 'Persetujuan',
    value: pendingMyApprovalFilter,
    format: () => 'Menunggu Persetujuan Saya',
  },
]

const columns = computed(() =>
  purchaseOrderColumns(
    {
      onShow: row => openDetail(row),
      onEdit: row => {
        selectedOrder.value = row
        showForm.value = true
      },
      onDelete: row => openConfirm('delete', row),
      onSubmit: row => openConfirm('submit', row),
      onApprove: row => openConfirm('approve', row),
      onRequestRevision: row => openConfirm('revision', row),
      onReject: row => openConfirm('reject', row),
      onCancel: row => openConfirm('cancel', row),
      onClose: row => openConfirm('close', row),
      onReceive: row => handleReceive(row),
    },
    { locationLabel: hasPhysicalWarehouses.value ? 'Gudang Tujuan' : 'Outlet Tujuan' },
  ),
)

const { table, refetch, loading, failedFetch, fetchError, total, search, clearFilter, clearAllFilters } = useDataTable({
  endpoint: '/purchase/orders',
  columns,
  filters,
})

const formattedTotal = computed(() => new Intl.NumberFormat('id-ID').format(total.value))
const intFmt = new Intl.NumberFormat('id-ID')
const currencyFmt = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })

const summary = ref<PurchaseOrderSummary | null>(null)
const summaryLoading = ref(false)
let summarySeq = 0
let summaryTimer: ReturnType<typeof setTimeout> | null = null

const activeFilterParams = computed<PurchaseOrderListParams>(() => ({
  search: search.value || undefined,
  status: statusFilter.value || undefined,
  supplier_id: supplierFilter.value || undefined,
  warehouse_id: warehouseFilter.value || undefined,
  branch_id: branchFilter.value || undefined,
  date_from: dateFromFilter.value || undefined,
  date_to: dateToFilter.value || undefined,
  pending_my_approval: pendingMyApprovalFilter.value || undefined,
}))

const isModuleUnavailable = computed(
  () =>
    (optionsError.value?.status === 403 && optionsError.value.errorCode === 'MODULE_NOT_ENTITLED')
    || (fetchError.value?.status === 403 && fetchError.value.errorCode === 'MODULE_NOT_ENTITLED'),
)

const isPermissionDenied = computed(
  () =>
    !isModuleUnavailable.value
    && (optionsError.value?.status === 403 || fetchError.value?.status === 403),
)

const confirmTitle = computed(() => ({
  delete: 'Hapus draft Purchase Order?',
  submit: 'Ajukan Purchase Order?',
  approve: 'Setujui Purchase Order?',
  reject: 'Tolak Purchase Order?',
  revision: 'Minta Revisi Purchase Order?',
  cancel: 'Batalkan Purchase Order?',
  close: 'Tutup Purchase Order?',
}[confirmAction.value]))

const confirmDescription = computed(() => ({
  delete: `Draft ${selectedOrder.value?.document_number} akan dihapus secara permanen.`,
  submit: `Purchase Order ${selectedOrder.value?.document_number} akan diajukan sesuai alur persetujuan yang berlaku.`,
  approve: `Purchase Order ${selectedOrder.value?.document_number} akan disetujui sesuai tahap persetujuan saat ini.`,
  reject: `Purchase Order ${selectedOrder.value?.document_number} akan ditolak (status final). Masukkan alasan penolakan (minimal 3 karakter).`,
  revision: `Purchase Order ${selectedOrder.value?.document_number} akan dikembalikan untuk direvisi. Masukkan catatan revisi (minimal 3 karakter).`,
  cancel: `Purchase Order ${selectedOrder.value?.document_number} akan dibatalkan. Masukkan alasan pembatalan (minimal 3 karakter).`,
  close: `Purchase Order ${selectedOrder.value?.document_number} akan ditutup. Sisa barang yang belum diterima tidak akan ditagihkan lagi.`,
}[confirmAction.value]))

const requiresMandatoryReason = computed(() =>
  ['cancel', 'reject', 'revision'].includes(confirmAction.value),
)

const showsReasonTextarea = computed(() =>
  ['cancel', 'reject', 'revision', 'approve', 'close'].includes(confirmAction.value),
)

async function loadSummary() {
  const seq = ++summarySeq
  summaryLoading.value = true
  try {
    const data = await purchaseOrderService.getSummary(activeFilterParams.value)
    if (seq !== summarySeq) return
    summary.value = data
  } catch {
    if (seq !== summarySeq) return
    summary.value = null
  } finally {
    if (seq === summarySeq) {
      summaryLoading.value = false
    }
  }
}

function scheduleSummaryRefresh() {
  if (summaryTimer) clearTimeout(summaryTimer)
  summaryTimer = setTimeout(() => {
    void loadSummary()
  }, 250)
}

async function refreshAll() {
  await Promise.all([refetch(), loadSummary()])
}

async function loadOptions() {
  optionsLoading.value = true
  optionsError.value = null
  try {
    options.value = await purchaseOrderService.getOptions()
  } catch (error) {
    const normalized = normalizeError(error)
    optionsError.value = normalized
    toast.error(normalized.message)
  } finally {
    optionsLoading.value = false
  }
}

function openConfirm(
  action: 'delete' | 'submit' | 'approve' | 'reject' | 'revision' | 'cancel' | 'close',
  row: PurchaseOrderListItem | PurchaseOrder,
) {
  selectedOrder.value = row
  confirmAction.value = action
  cancelReason.value = ''
  confirmError.value = ''
  showConfirm.value = true
}

function openDetail(row: PurchaseOrderListItem) {
  detailOrderId.value = row.id
  detailPreview.value = row
  showDetail.value = true
}

function openEditFromDetail(order: PurchaseOrder) {
  showDetail.value = false
  selectedOrder.value = order
  showForm.value = true
}

function togglePendingMyApproval() {
  pendingMyApprovalFilter.value = pendingMyApprovalFilter.value === '1' ? undefined : '1'
}

function onSupplierFilterSelect(opt: Record<string, unknown> | null) {
  if (!opt) {
    selectedSupplierLabel.value = undefined
    return
  }
  selectedSupplierLabel.value = typeof opt.name === 'string' ? opt.name : (typeof opt.label === 'string' ? opt.label : undefined)
}

function handleReceive(row: PurchaseOrderListItem | PurchaseOrder) {
  router.push({
    name: 'purchase.goods-receipts.index',
    query: { po_id: String(row.id) },
  })
}

async function executeConfirm() {
  if (confirmLoading.value || !selectedOrder.value) return
  const trimmedReason = cancelReason.value.trim()
  if (requiresMandatoryReason.value && trimmedReason.length < 3) {
    confirmError.value = 'Alasan / catatan minimal 3 karakter.'
    return
  }

  confirmLoading.value = true
  confirmError.value = ''

  try {
    const id = selectedOrder.value.id
    if (confirmAction.value === 'delete') {
      await purchaseOrderService.delete(id)
      toast.success(`Draft PO ${selectedOrder.value.document_number} berhasil dihapus`)
    } else if (confirmAction.value === 'submit') {
      const updated = await purchaseOrderService.submit(id)
      toast.success(
        updated.status === 'pending_approval'
          ? `Purchase Order ${selectedOrder.value.document_number} berhasil diajukan untuk persetujuan`
          : `Purchase Order ${selectedOrder.value.document_number} berhasil disetujui`,
      )
    } else if (confirmAction.value === 'approve') {
      const updated = await purchaseOrderService.approve(id, trimmedReason || undefined)
      toast.success(
        updated.status === 'pending_approval'
          ? `Purchase Order ${selectedOrder.value.document_number} menunggu persetujuan level berikutnya`
          : `Purchase Order ${selectedOrder.value.document_number} berhasil disetujui`,
      )
    } else if (confirmAction.value === 'reject') {
      await purchaseOrderService.reject(id, trimmedReason)
      toast.success(`Purchase Order ${selectedOrder.value.document_number} telah ditolak`)
    } else if (confirmAction.value === 'revision') {
      await purchaseOrderService.requestRevision(id, trimmedReason)
      toast.success(`Permintaan revisi PO ${selectedOrder.value.document_number} berhasil dikirim`)
    } else if (confirmAction.value === 'cancel') {
      await purchaseOrderService.cancel(id, trimmedReason)
      toast.success(`Purchase Order ${selectedOrder.value.document_number} berhasil dibatalkan`)
    } else if (confirmAction.value === 'close') {
      await purchaseOrderService.close(id, trimmedReason || undefined)
      toast.success(`Purchase Order ${selectedOrder.value.document_number} berhasil ditutup`)
    }

    showConfirm.value = false
    showDetail.value = false
    void refreshAll()
  } catch (error) {
    confirmError.value = normalizeError(error).message
  } finally {
    confirmLoading.value = false
  }
}

function onSaved(order: PurchaseOrder) {
  toast.success(`Purchase Order ${order.document_number} berhasil disimpan`)
  void refreshAll()
}

watch(supplierFilter, (nextVal) => {
  if (!nextVal) selectedSupplierLabel.value = undefined
})

watch(
  [search, statusFilter, supplierFilter, warehouseFilter, branchFilter, dateFromFilter, dateToFilter, pendingMyApprovalFilter],
  () => scheduleSummaryRefresh(),
)

onBeforeUnmount(() => {
  if (summaryTimer) {
    clearTimeout(summaryTimer)
    summaryTimer = null
  }
})

onMounted(() => {
  void loadOptions()
  void loadSummary()
})
</script>

<template>
  <main class="flex flex-col gap-6">
    <!-- Header Halaman -->
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div class="flex items-start gap-3">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <HugeiconsIcon :icon="ShoppingBag01Icon" aria-hidden="true" />
        </div>
        <div class="flex flex-col gap-1">
          <h1 class="text-2xl font-semibold tracking-tight">Purchase Order</h1>
          <p class="text-sm text-muted-foreground">
            Kelola pesanan pembelian barang ke supplier sebelum penerimaan di gudang.
          </p>
        </div>
      </div>

      <div class="flex items-center justify-between gap-3 sm:justify-end">
        <p class="text-sm text-muted-foreground tabular-nums" aria-live="polite">
          <span class="font-medium text-foreground">{{ formattedTotal }}</span> pesanan
        </p>
        <Button
          v-if="can('purchase.order.create')"
          :disabled="optionsLoading || optionsFailed || isModuleUnavailable || isPermissionDenied"
          @click="selectedOrder = undefined; showForm = true"
        >
          <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" aria-hidden="true" /> Buat Purchase Order
        </Button>
      </div>
    </header>

    <!-- State: Module Unavailable (403 MODULE_NOT_ENTITLED) -->
    <Alert v-if="isModuleUnavailable" variant="destructive">
      <HugeiconsIcon :icon="Alert02Icon" aria-hidden="true" />
      <AlertTitle>Modul Pembelian Tidak Tersedia</AlertTitle>
      <AlertDescription>
        {{ optionsError?.message || fetchError?.message || 'Paket langganan merchant saat ini belum mengaktifkan modul Pembelian.' }}
      </AlertDescription>
    </Alert>

    <!-- State: Permission Denied (403) -->
    <Alert v-else-if="isPermissionDenied" variant="destructive">
      <HugeiconsIcon :icon="Alert02Icon" aria-hidden="true" />
      <AlertTitle>Akses Ditolak</AlertTitle>
      <AlertDescription>
        {{ optionsError?.message || fetchError?.message || 'Anda tidak memiliki izin untuk mengakses halaman Purchase Order.' }}
      </AlertDescription>
    </Alert>

    <!-- KPI Ringkasan -->
    <section
      v-if="!isModuleUnavailable && !isPermissionDenied"
      aria-label="Ringkasan Purchase Order"
      class="grid grid-cols-2 gap-4 lg:grid-cols-4"
    >
      <div class="flex flex-col gap-2 rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">Total Purchase Order</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-muted/70 text-muted-foreground">
            <HugeiconsIcon :icon="File01Icon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <Skeleton v-if="summaryLoading && !summary" class="h-8 w-20" />
        <p v-else class="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
          {{ summary ? intFmt.format(summary.total_count) : '0' }}
        </p>
        <p class="text-xs text-muted-foreground tabular-nums">
          Draft: {{ summary ? intFmt.format(summary.draft_count) : '0' }} · Revisi: {{ summary ? intFmt.format(summary.revision_requested_count) : '0' }}
        </p>
      </div>

      <div class="flex flex-col gap-2 rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">Menunggu Persetujuan</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <HugeiconsIcon :icon="Clock01Icon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <Skeleton v-if="summaryLoading && !summary" class="h-8 w-20" />
        <p v-else class="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
          {{ summary ? intFmt.format(summary.pending_approval_count) : '0' }}
        </p>
        <p class="text-xs text-muted-foreground">Perlu tinjauan approver</p>
      </div>

      <div class="flex flex-col gap-2 rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">Menunggu Penerimaan</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <HugeiconsIcon :icon="PackageCheck" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <Skeleton v-if="summaryLoading && !summary" class="h-8 w-20" />
        <p v-else class="text-2xl font-semibold tracking-tight text-primary tabular-nums">
          {{ summary ? intFmt.format(summary.open_receiving_count) : '0' }}
        </p>
        <p
          v-if="summary && summary.overdue_count > 0"
          class="text-xs font-medium text-destructive tabular-nums"
        >
          Terlambat: {{ intFmt.format(summary.overdue_count) }} PO melewati estimasi
        </p>
        <p v-else class="text-xs text-muted-foreground">Disetujui / diterima sebagian</p>
      </div>

      <div class="flex flex-col gap-2 rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">Nilai Komitmen PO</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-muted/70 text-muted-foreground">
            <HugeiconsIcon :icon="Coins01Icon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <Skeleton v-if="summaryLoading && !summary" class="h-8 w-32" />
        <p v-else class="truncate text-2xl font-semibold tracking-tight text-foreground tabular-nums">
          {{ summary ? currencyFmt.format(Number(summary.active_amount)) : 'Rp 0' }}
        </p>
        <p class="text-xs text-muted-foreground tabular-nums">
          Diterima penuh: {{ summary ? intFmt.format(summary.received_count) : '0' }} PO
        </p>
      </div>
    </section>

    <!-- Toolbar & Filter -->
    <DataTableToolbar
      v-model:search="search"
      :table="table"
      :filters="filters"
      :on-clear-filter="clearFilter"
      :on-clear-all="clearAllFilters"
      :refresh="refreshAll"
      :loading="loading || optionsLoading"
    >
      <template #filters>
        <DateRangePicker
          v-model:date-from="dateFromFilter"
          v-model:date-to="dateToFilter"
          placeholder="Rentang tanggal"
          :presets="datePresets"
          class="h-8 w-full text-xs md:w-[230px]"
        />

        <!-- Filter Status -->
        <Select v-model="statusFilter">
          <SelectTrigger class="h-8 w-[160px]" aria-label="Filter status">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="pending_approval">Menunggu Persetujuan</SelectItem>
              <SelectItem value="revision_requested">Perlu Revisi</SelectItem>
              <SelectItem value="approved">Disetujui</SelectItem>
              <SelectItem value="rejected">Ditolak</SelectItem>
              <SelectItem value="partially_received">Diterima Sebagian</SelectItem>
              <SelectItem value="received">Diterima Penuh</SelectItem>
              <SelectItem value="closed">Ditutup</SelectItem>
              <SelectItem value="cancelled">Dibatalkan</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>

        <!-- Filter Supplier (Server-side search) -->
        <div class="w-[210px]">
          <ServerComboBox
            :model-value="supplierFilter"
            :fetcher="purchaseOrderService.searchSuppliers"
            value-key="value"
            label-key="label"
            placeholder="Filter supplier"
            search-placeholder="Cari supplier..."
            class="h-8 text-xs"
            @update:model-value="val => { supplierFilter = val ? String(val) : undefined }"
            @select="onSupplierFilterSelect"
          />
        </div>

        <!-- Filter Lokasi (Gudang / Outlet) -->
        <Select v-model="warehouseFilter" :disabled="optionsLoading">
          <SelectTrigger class="h-8 w-[160px]" :aria-label="`Filter ${locationLabel.toLowerCase()}`">
            <SelectValue :placeholder="hasPhysicalWarehouses ? 'Gudang' : 'Outlet'" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem
                v-for="w in options.warehouses"
                :key="w.id"
                :value="String(w.id)"
              >
                {{ w.name }}
              </SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>

        <!-- Filter Cabang -->
        <Select v-if="options.branches.length > 0" v-model="branchFilter" :disabled="optionsLoading">
          <SelectTrigger class="h-8 w-[160px]" aria-label="Filter cabang">
            <SelectValue placeholder="Cabang" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem
                v-for="b in options.branches"
                :key="b.id"
                :value="String(b.id)"
              >
                {{ b.name }}
              </SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>

        <!-- Toggle Menunggu Persetujuan Saya -->
        <Button
          v-if="can('purchase.order.approve')"
          type="button"
          size="sm"
          :variant="pendingMyApprovalFilter === '1' ? 'default' : 'outline'"
          class="h-8"
          @click="togglePendingMyApproval"
        >
          <HugeiconsIcon :icon="CheckmarkCircleIcon" data-icon="inline-start" aria-hidden="true" />
          Perlu Persetujuan Saya
        </Button>
      </template>
    </DataTableToolbar>

    <!-- Error state jika fetch options gagal (non-403) -->
    <Alert v-if="optionsError && optionsError.status !== 403" variant="destructive">
      <HugeiconsIcon :icon="Alert02Icon" aria-hidden="true" />
      <AlertTitle>Gagal memuat opsi data</AlertTitle>
      <AlertDescription class="flex items-center gap-2">
        <span>{{ optionsError.message || 'Tidak dapat memuat daftar gudang atau cabang.' }}</span>
        <Button variant="outline" size="sm" @click="loadOptions">Coba lagi</Button>
      </AlertDescription>
    </Alert>

    <!-- Error state jika fetch tabel gagal (non-403) -->
    <Alert v-if="failedFetch && fetchError?.status !== 403" variant="destructive">
      <HugeiconsIcon :icon="Alert02Icon" aria-hidden="true" />
      <AlertTitle>Gagal memuat daftar Purchase Order</AlertTitle>
      <AlertDescription class="flex items-center gap-2">
        <span>{{ fetchError?.message || 'Terjadi kendala saat mengambil data Purchase Order.' }}</span>
        <Button variant="outline" size="sm" @click="refetch">Coba lagi</Button>
      </AlertDescription>
    </Alert>

    <!-- Data Table -->
    <DataTable :table="table" :loading="loading" empty-text="Belum ada Purchase Order yang cocok." />

    <!-- Pagination -->
    <DataTablePagination :table="table" :total="total" />

    <!-- Form Dialog (Buat/Ubah PO) -->
    <PurchaseOrderFormDialog
      v-model:open="showForm"
      :selected-order="selectedOrder"
      :options="options"
      @saved="onSaved"
    />

    <!-- Detail Dialog (Lazy Load + Skeleton + Stepper) -->
    <PurchaseOrderDetailDialog
      v-model:open="showDetail"
      :order-id="detailOrderId"
      :initial-row="detailPreview"
      :location-label="hasPhysicalWarehouses ? 'Gudang' : 'Outlet'"
      @edit="openEditFromDetail"
      @submit="row => { showDetail = false; openConfirm('submit', row) }"
      @approve="row => { showDetail = false; openConfirm('approve', row) }"
      @reject="row => { showDetail = false; openConfirm('reject', row) }"
      @request-revision="row => { showDetail = false; openConfirm('revision', row) }"
      @cancel="row => { showDetail = false; openConfirm('cancel', row) }"
      @close-order="row => { showDetail = false; openConfirm('close', row) }"
      @receive="row => { showDetail = false; handleReceive(row) }"
    />

    <!-- Dialog Konfirmasi Aksi -->
    <AlertDialog v-model:open="showConfirm">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{{ confirmTitle }}</AlertDialogTitle>
          <AlertDialogDescription>{{ confirmDescription }}</AlertDialogDescription>
        </AlertDialogHeader>

        <Alert v-if="confirmError" variant="destructive">
          <AlertTitle>Gagal memproses</AlertTitle>
          <AlertDescription>{{ confirmError }}</AlertDescription>
        </Alert>

        <!-- Input Alasan / Catatan -->
        <Field
          v-if="showsReasonTextarea"
          :data-invalid="requiresMandatoryReason && cancelReason.trim().length < 3 && !!confirmError"
        >
          <FieldLabel for="cancel-reason">
            {{
              confirmAction === 'revision'
                ? 'Catatan Revisi'
                : confirmAction === 'approve'
                  ? 'Catatan Persetujuan (Opsional)'
                  : confirmAction === 'close'
                    ? 'Alasan Penutupan (Opsional)'
                    : 'Alasan'
            }}
            <span v-if="requiresMandatoryReason" class="text-destructive">*</span>
          </FieldLabel>
          <Textarea
            id="cancel-reason"
            v-model="cancelReason"
            :placeholder="
              confirmAction === 'approve'
                ? 'Tambahkan catatan persetujuan untuk pembuat PO (opsional)...'
                : confirmAction === 'close'
                  ? 'Tambahkan alasan penutupan PO (opsional)...'
                  : 'Tuliskan alasan atau catatan revisi minimal 3 karakter...'
            "
            rows="3"
            :maxlength="confirmAction === 'revision' ? 500 : confirmAction === 'approve' ? 1000 : 255"
            :aria-invalid="requiresMandatoryReason && cancelReason.trim().length < 3 && !!confirmError"
          />
        </Field>

        <AlertDialogFooter>
          <AlertDialogCancel :disabled="confirmLoading">Batal</AlertDialogCancel>
          <Button
            :variant="confirmAction === 'delete' || confirmAction === 'cancel' || confirmAction === 'reject' ? 'destructive' : 'default'"
            :disabled="confirmLoading || (requiresMandatoryReason && cancelReason.trim().length < 3)"
            @click="executeConfirm"
          >
            <Spinner v-if="confirmLoading" data-icon="inline-start" />
            {{ confirmLoading ? 'Memproses...' : 'Ya, Lanjutkan' }}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </main>
</template>
