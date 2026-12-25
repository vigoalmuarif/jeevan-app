<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  Add01Icon,
  Alert02Icon,
  CheckmarkCircleIcon,
  Clock01Icon,
  Coins01Icon,
  Download01Icon,
  File01Icon,
  PackageCheck,
  ShoppingBag01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { DateRangePicker, type DateRangePreset } from '@/components/ui/date-picker'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import DataTable from '@/components/data-table/DataTable.vue'
import DataTablePagination from '@/components/data-table/DataTablePagination.vue'
import DataTableToolbar from '@/components/data-table/DataTableToolbar.vue'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import { useCan } from '@/core/composables/useCan'
import { useDataTable } from '@/core/composables/useDataTable'
import { useStockLocationOptions } from '@/core/composables/useStockLocationOptions'
import type { DataTableFilterDef } from '@/core/types/data-table.types'
import { normalizeError, type NormalizedError } from '@/lib/errors'
import { toast } from 'vue-sonner'
import { purchaseRequestColumns } from '../../config/purchase-request-columns'
import { purchaseRequestService } from '../../services/purchase-request.service'
import type {
  PurchaseRequest,
  PurchaseRequestListItem,
  PurchaseRequestListParams,
  PurchaseRequestOptions,
  PurchaseRequestSummary,
} from '../../types/purchase-request.types'
import { formatIndonesianDate, formatPurchaseRequestSource, toLocalIsoDate } from '../../utils/purchase-format'
import PurchaseRequestConvertDialog from './PurchaseRequestConvertDialog.vue'
import PurchaseRequestDetailDialog from './PurchaseRequestDetailDialog.vue'
import PurchaseRequestFormDialog from './PurchaseRequestFormDialog.vue'

const { can } = useCan()
const router = useRouter()

const options = ref<PurchaseRequestOptions>({
  warehouses: [],
  branches: [],
  suppliers: [],
  settings: {
    request_enabled: false,
    separate_approver: true,
    prices_include_tax: false,
    default_tax_rate: 11,
  },
})

const optionsLoading = ref(false)
const optionsError = ref<NormalizedError | null>(null)
const optionsLoaded = ref(false)
const statusFilter = ref<string>()
const warehouseFilter = ref<string>()
const branchFilter = ref<string>()
const sourceFilter = ref<string>()
const dateFromFilter = ref<string>()
const dateToFilter = ref<string>()
const pendingMyApprovalFilter = ref<string>()

const { hasPhysicalWarehouses, locationLabel } = useStockLocationOptions(
  () => options.value.warehouses,
  () => options.value.has_physical_warehouses,
)

const isRequestDisabled = computed(() => optionsLoaded.value && !optionsError.value && !options.value.settings.request_enabled)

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

const selectedRequest = ref<PurchaseRequestListItem | PurchaseRequest>()
const detailRequestId = ref<number>()
const detailPreview = ref<PurchaseRequestListItem>()
const showForm = ref(false)
const showDetail = ref(false)
const showConvert = ref(false)
const convertInitialPrId = ref<number>()

const showConfirm = ref(false)
const confirmAction = ref<'delete' | 'submit' | 'approve' | 'reject' | 'revision' | 'cancel' | 'close'>('delete')
const confirmLoading = ref(false)
const confirmReason = ref('')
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
        submitted: 'Diajukan',
        revision_requested: 'Perlu Revisi',
        approved: 'Disetujui',
        rejected: 'Ditolak',
        partially_ordered: 'Dipesan Sebagian',
        ordered: 'Sudah Dipesan',
        closed: 'Ditutup',
        cancelled: 'Dibatalkan',
      }
      return typeof val === 'string' && map[val] ? map[val] : String(val ?? '')
    },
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
    id: 'source',
    label: 'Sumber',
    value: sourceFilter,
    format: val => formatPurchaseRequestSource(typeof val === 'string' ? val : String(val ?? '')),
  },
  {
    id: 'pending_my_approval',
    label: 'Persetujuan',
    value: pendingMyApprovalFilter,
    format: () => 'Menunggu Persetujuan Saya',
  },
]

const columns = computed(() =>
  purchaseRequestColumns(
    {
      onShow: row => void openDetail(row),
      onEdit: row => {
        selectedRequest.value = row
        showForm.value = true
      },
      onDelete: row => openConfirm('delete', row),
      onSubmit: row => openConfirm('submit', row),
      onApprove: row => openConfirm('approve', row),
      onRequestRevision: row => openConfirm('revision', row),
      onReject: row => openConfirm('reject', row),
      onCancel: row => openConfirm('cancel', row),
      onClose: row => openConfirm('close', row),
      onConvert: row => openConvert(row.id),
    },
    { locationLabel: hasPhysicalWarehouses.value ? 'Gudang' : 'Outlet' },
  ),
)

const { table, refetch, loading, failedFetch, fetchError, total, search, clearFilter, clearAllFilters } = useDataTable({
  endpoint: '/purchase-requests',
  columns,
  filters,
})

const formattedTotal = computed(() => new Intl.NumberFormat('id-ID').format(total.value))
const intFmt = new Intl.NumberFormat('id-ID')
const currencyFmt = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })

const summary = ref<PurchaseRequestSummary | null>(null)
const summaryLoading = ref(false)
const exporting = ref(false)
let summarySeq = 0
let summaryTimer: ReturnType<typeof setTimeout> | null = null

const activeFilterParams = computed<PurchaseRequestListParams>(() => ({
  search: search.value || undefined,
  status: statusFilter.value || undefined,
  warehouse_id: warehouseFilter.value || undefined,
  branch_id: branchFilter.value || undefined,
  source: sourceFilter.value || undefined,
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
  delete: 'Hapus draft Purchase Request?',
  submit: 'Ajukan Purchase Request?',
  approve: 'Setujui Purchase Request?',
  reject: 'Tolak Purchase Request?',
  revision: 'Minta Revisi Purchase Request?',
  cancel: 'Batalkan Purchase Request?',
  close: 'Tutup Purchase Request?',
}[confirmAction.value]))

const confirmDescription = computed(() => ({
  delete: `Draft ${selectedRequest.value?.document_number} akan dihapus secara permanen.`,
  submit: `Purchase Request ${selectedRequest.value?.document_number} akan diajukan ke approver untuk disetujui.`,
  approve: `Purchase Request ${selectedRequest.value?.document_number} akan diproses sesuai alur persetujuan yang berlaku.`,
  reject: `Purchase Request ${selectedRequest.value?.document_number} akan ditolak (status final). Masukkan alasan penolakan di bawah.`,
  revision: `Purchase Request ${selectedRequest.value?.document_number} akan dikembalikan untuk direvisi. Masukkan catatan revisi di bawah.`,
  cancel: `Purchase Request ${selectedRequest.value?.document_number} akan dibatalkan. Masukkan alasan pembatalan di bawah.`,
  close: `Purchase Request ${selectedRequest.value?.document_number} akan ditutup. Sisa item yang belum dipesan tidak dapat dijadikan PO lagi.`,
}[confirmAction.value]))

async function loadSummary() {
  const seq = ++summarySeq
  summaryLoading.value = true
  try {
    const data = await purchaseRequestService.getSummary(activeFilterParams.value)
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

async function handleExportCsv() {
  if (exporting.value) return
  exporting.value = true
  try {
    await purchaseRequestService.exportCsv(activeFilterParams.value)
    toast.success('File CSV Purchase Request berhasil diunduh')
  } catch (error) {
    toast.error(normalizeError(error).message)
  } finally {
    exporting.value = false
  }
}

async function loadOptions() {
  optionsLoading.value = true
  optionsError.value = null
  try {
    options.value = await purchaseRequestService.getOptions()
    optionsLoaded.value = true
  } catch (error) {
    const normalized = normalizeError(error)
    optionsError.value = normalized
    toast.error(normalized.message)
  } finally {
    optionsLoading.value = false
  }
}

function openConfirm(action: 'delete' | 'submit' | 'approve' | 'reject' | 'revision' | 'cancel' | 'close', row: PurchaseRequestListItem | PurchaseRequest) {
  selectedRequest.value = row
  confirmAction.value = action
  confirmReason.value = ''
  confirmError.value = ''
  showConfirm.value = true
}

function openDetail(row: PurchaseRequestListItem) {
  detailRequestId.value = row.id
  detailPreview.value = row
  showDetail.value = true
}

function openEditFromDetail(request: PurchaseRequest) {
  showDetail.value = false
  selectedRequest.value = request
  showForm.value = true
}

function openConvert(prId?: number) {
  convertInitialPrId.value = prId
  showConvert.value = true
}

function togglePendingMyApproval() {
  pendingMyApprovalFilter.value = pendingMyApprovalFilter.value === '1' ? undefined : '1'
}

async function executeConfirm() {
  if (!selectedRequest.value) return
  if ((confirmAction.value === 'reject' || confirmAction.value === 'revision' || confirmAction.value === 'cancel') && !confirmReason.value.trim()) {
    confirmError.value = 'Alasan/catatan wajib diisi.'
    return
  }

  confirmLoading.value = true
  confirmError.value = ''

  try {
    const id = selectedRequest.value.id
    if (confirmAction.value === 'delete') {
      await purchaseRequestService.delete(id)
      toast.success(`Draft PR ${selectedRequest.value.document_number} berhasil dihapus`)
    } else if (confirmAction.value === 'submit') {
      await purchaseRequestService.submit(id)
      toast.success(`PR ${selectedRequest.value.document_number} berhasil diajukan`)
    } else if (confirmAction.value === 'approve') {
      const notes = confirmReason.value.trim() || undefined
      const updated = await purchaseRequestService.approve(id, notes)
      toast.success(
        updated.status === 'submitted'
          ? `Tahap persetujuan PR ${selectedRequest.value.document_number} tercatat, menunggu level berikutnya`
          : `PR ${selectedRequest.value.document_number} berhasil disetujui`,
      )
    } else if (confirmAction.value === 'reject') {
      await purchaseRequestService.reject(id, confirmReason.value)
      toast.success(`PR ${selectedRequest.value.document_number} telah ditolak`)
    } else if (confirmAction.value === 'revision') {
      await purchaseRequestService.requestRevision(id, confirmReason.value)
      toast.success(`Permintaan revisi PR ${selectedRequest.value.document_number} berhasil dikirim`)
    } else if (confirmAction.value === 'cancel') {
      await purchaseRequestService.cancel(id, confirmReason.value)
      toast.success(`PR ${selectedRequest.value.document_number} berhasil dibatalkan`)
    } else if (confirmAction.value === 'close') {
      await purchaseRequestService.close(id)
      toast.success(`PR ${selectedRequest.value.document_number} berhasil ditutup`)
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

function onSaved(pr: PurchaseRequest) {
  toast.success(`Purchase Request ${pr.document_number} berhasil disimpan`)
  void refreshAll()
}

watch(
  [search, statusFilter, warehouseFilter, branchFilter, sourceFilter, dateFromFilter, dateToFilter, pendingMyApprovalFilter],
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
          <h1 class="text-2xl font-semibold tracking-tight">Purchase Request</h1>
          <p class="text-sm text-muted-foreground">
            Kelola permintaan pembelian internal sebelum pengadaan ke supplier.
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
        <p class="text-sm text-muted-foreground tabular-nums" aria-live="polite">
          <span class="font-medium text-foreground">{{ formattedTotal }}</span> permintaan
        </p>

        <Button
          v-if="can('purchase.request.view')"
          variant="outline"
          :disabled="exporting || loading || isRequestDisabled || isModuleUnavailable || isPermissionDenied"
          @click="handleExportCsv"
        >
          <Spinner v-if="exporting" data-icon="inline-start" />
          <HugeiconsIcon v-else :icon="Download01Icon" data-icon="inline-start" aria-hidden="true" />
          {{ exporting ? 'Mengunduh...' : 'Export CSV' }}
        </Button>

        <Button
          v-if="can('purchase.request.convert') || can('purchase.order.create')"
          variant="outline"
          :disabled="isRequestDisabled || isModuleUnavailable || isPermissionDenied"
          @click="openConvert()"
        >
          <HugeiconsIcon :icon="PackageCheck" data-icon="inline-start" /> Konversi PR ke PO
        </Button>

        <Button
          v-if="can('purchase.request.create')"
          :disabled="isRequestDisabled || isModuleUnavailable || isPermissionDenied"
          @click="selectedRequest = undefined; showForm = true"
        >
          <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" /> Buat Purchase Request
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
        {{ optionsError?.message || fetchError?.message || 'Anda tidak memiliki izin untuk mengakses halaman Purchase Request.' }}
      </AlertDescription>
    </Alert>

    <!-- Banner jika fitur PR belum diaktifkan di Pengaturan Pembelian -->
    <Alert v-else-if="isRequestDisabled" variant="default">
      <HugeiconsIcon :icon="Alert02Icon" class="text-primary" aria-hidden="true" />
      <AlertTitle>Fitur Purchase Request Belum Diaktifkan</AlertTitle>
      <AlertDescription class="flex flex-wrap items-center justify-between gap-3">
        <span>
          Aktifkan opsi <strong>Purchase Request (PR)</strong> pada menu Pengaturan Pembelian untuk mulai membuat, mengajukan, dan mengonversi permintaan pembelian.
        </span>
        <Button variant="outline" size="sm" @click="router.push({ name: 'settings.index' })">
          Buka Pengaturan Pembelian
        </Button>
      </AlertDescription>
    </Alert>

    <!-- KPI Ringkasan -->
    <section
      v-if="!isModuleUnavailable && !isPermissionDenied"
      aria-label="Ringkasan Purchase Request"
      class="grid grid-cols-2 gap-4 lg:grid-cols-4"
    >
      <div class="flex flex-col gap-2 rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">Total Permintaan</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-muted/70 text-muted-foreground">
            <HugeiconsIcon :icon="File01Icon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <p class="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
          {{ summary ? intFmt.format(summary.total_count) : (summaryLoading ? '…' : '0') }}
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
        <p class="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
          {{ summary ? intFmt.format(summary.submitted_count) : (summaryLoading ? '…' : '0') }}
        </p>
        <p class="text-xs text-muted-foreground">Perlu tinjauan approver</p>
      </div>

      <div class="flex flex-col gap-2 rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">Siap Dipesan</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <HugeiconsIcon :icon="PackageCheck" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <p class="text-2xl font-semibold tracking-tight text-primary tabular-nums">
          {{ summary ? intFmt.format(summary.approved_open_count) : (summaryLoading ? '…' : '0') }}
        </p>
        <p class="text-xs text-muted-foreground">Disetujui / dipesan sebagian</p>
      </div>

      <div class="flex flex-col gap-2 rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">Estimasi Nilai</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-muted/70 text-muted-foreground">
            <HugeiconsIcon :icon="Coins01Icon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <p class="truncate text-2xl font-semibold tracking-tight text-foreground tabular-nums">
          {{ summary ? currencyFmt.format(Number(summary.total_estimated_amount)) : (summaryLoading ? '…' : 'Rp 0') }}
        </p>
        <p class="text-xs text-muted-foreground tabular-nums">
          Sudah dipesan: {{ summary ? intFmt.format(summary.ordered_count) : '0' }} PR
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
              <SelectItem value="submitted">Diajukan</SelectItem>
              <SelectItem value="revision_requested">Perlu Revisi</SelectItem>
              <SelectItem value="approved">Disetujui</SelectItem>
              <SelectItem value="rejected">Ditolak</SelectItem>
              <SelectItem value="partially_ordered">Dipesan Sebagian</SelectItem>
              <SelectItem value="ordered">Sudah Dipesan</SelectItem>
              <SelectItem value="closed">Ditutup</SelectItem>
              <SelectItem value="cancelled">Dibatalkan</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>

        <!-- Filter Lokasi (Gudang / Outlet) -->
        <Select v-model="warehouseFilter">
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
        <Select v-if="options.branches.length > 0" v-model="branchFilter">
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

        <!-- Filter Sumber -->
        <Select v-model="sourceFilter">
          <SelectTrigger class="h-8 w-[160px]" aria-label="Filter sumber">
            <SelectValue placeholder="Sumber" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="manual">Manual</SelectItem>
              <SelectItem value="low_stock">Stok Minimum</SelectItem>
              <SelectItem value="stock_request">Permintaan Stok</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>

        <!-- Toggle Menunggu Persetujuan Saya -->
        <Button
          v-if="can('purchase.request.approve')"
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

    <!-- Error state jika fetch options gagal (500 / network) -->
    <Alert v-if="optionsError && optionsError.status !== 403" variant="destructive">
      <HugeiconsIcon :icon="Alert02Icon" aria-hidden="true" />
      <AlertTitle>Gagal memuat opsi data</AlertTitle>
      <AlertDescription class="flex items-center gap-2">
        <span>{{ optionsError.message || 'Tidak dapat memuat daftar lokasi atau cabang.' }}</span>
        <Button variant="outline" size="sm" @click="loadOptions">Coba lagi</Button>
      </AlertDescription>
    </Alert>

    <!-- Error state jika fetch tabel gagal (500 / network) -->
    <Alert v-if="failedFetch && fetchError?.status !== 403" variant="destructive">
      <HugeiconsIcon :icon="Alert02Icon" aria-hidden="true" />
      <AlertTitle>Gagal memuat daftar Purchase Request</AlertTitle>
      <AlertDescription class="flex items-center gap-2">
        <span>{{ fetchError?.message || 'Terjadi kendala saat mengambil data Purchase Request.' }}</span>
        <Button variant="outline" size="sm" @click="refetch">Coba lagi</Button>
      </AlertDescription>
    </Alert>

    <!-- Data Table -->
    <DataTable :table="table" :loading="loading" empty-text="Belum ada Purchase Request yang cocok." />

    <!-- Pagination -->
    <DataTablePagination :table="table" :total="total" />

    <!-- Form Dialog (Buat/Ubah PR) -->
    <PurchaseRequestFormDialog
      v-model:open="showForm"
      :selected-request="selectedRequest"
      :options="options"
      @saved="onSaved"
    />

    <!-- Detail Dialog -->
    <PurchaseRequestDetailDialog
      v-model:open="showDetail"
      :request-id="detailRequestId"
      :initial-row="detailPreview"
      :location-label="hasPhysicalWarehouses ? 'Gudang' : 'Outlet'"
      @edit="openEditFromDetail"
      @submit="row => { showDetail = false; openConfirm('submit', row) }"
      @approve="row => { showDetail = false; openConfirm('approve', row) }"
      @reject="row => { showDetail = false; openConfirm('reject', row) }"
      @request-revision="row => { showDetail = false; openConfirm('revision', row) }"
      @cancel="row => { showDetail = false; openConfirm('cancel', row) }"
      @close-request="row => { showDetail = false; openConfirm('close', row) }"
      @convert="row => { showDetail = false; openConvert(row.id) }"
    />

    <!-- Convert Dialog -->
    <PurchaseRequestConvertDialog
      v-model:open="showConvert"
      :options="options"
      :initial-pr-id="convertInitialPrId"
      @converted="refreshAll"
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
          v-if="confirmAction === 'reject' || confirmAction === 'revision' || confirmAction === 'cancel' || confirmAction === 'approve'"
          :data-invalid="(confirmAction !== 'approve') && !confirmReason.trim() && !!confirmError"
        >
          <FieldLabel for="confirm-reason">
            {{
              confirmAction === 'revision'
                ? 'Catatan Revisi'
                : confirmAction === 'approve'
                  ? 'Catatan Persetujuan (Opsional)'
                  : 'Alasan'
            }}
            <span v-if="confirmAction !== 'approve'" class="text-destructive">*</span>
          </FieldLabel>
          <Textarea
            id="confirm-reason"
            v-model="confirmReason"
            :placeholder="confirmAction === 'approve' ? 'Tambahkan catatan persetujuan (opsional)...' : 'Tuliskan alasan atau catatan revisi secara jelas...'"
            rows="3"
            :aria-invalid="(confirmAction !== 'approve') && !confirmReason.trim() && !!confirmError"
          />
        </Field>

        <AlertDialogFooter>
          <AlertDialogCancel :disabled="confirmLoading">Batal</AlertDialogCancel>
          <Button
            :variant="confirmAction === 'delete' || confirmAction === 'reject' || confirmAction === 'cancel' ? 'destructive' : 'default'"
            :disabled="confirmLoading || ((confirmAction === 'reject' || confirmAction === 'revision' || confirmAction === 'cancel') && !confirmReason.trim())"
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
