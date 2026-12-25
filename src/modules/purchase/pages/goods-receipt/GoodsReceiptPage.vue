<script setup lang="ts">
import axios from 'axios'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Add01Icon,
  Alert02Icon,
  Clock01Icon,
  Coins01Icon,
  File01Icon,
  PackageCheck,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { DateRangePicker, type DateRangePreset } from '@/components/ui/date-picker'
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import DataTable from '@/components/data-table/DataTable.vue'
import DataTablePagination from '@/components/data-table/DataTablePagination.vue'
import DataTableToolbar from '@/components/data-table/DataTableToolbar.vue'
import ServerComboBox from '@/components/server-combobox/ServerComboBox.vue'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import { useCan } from '@/core/composables/useCan'
import { useDataTable } from '@/core/composables/useDataTable'
import type { DataTableFilterDef } from '@/core/types/data-table.types'
import { normalizeError, type NormalizedError } from '@/lib/errors'
import { toast } from 'vue-sonner'
import { goodsReceiptColumns } from '../../config/goods-receipt-columns'
import { goodsReceiptService } from '../../services/goods-receipt.service'
import { purchaseOrderService } from '../../services/purchase-order.service'
import type {
  GoodsReceipt,
  GoodsReceiptListItem,
  GoodsReceiptListParams,
  GoodsReceiptOptions,
  GoodsReceiptSummary,
} from '../../types/goods-receipt.types'
import { formatIndonesianDate, toLocalIsoDate } from '../../utils/purchase-format'
import GoodsReceiptDetailDialog from './GoodsReceiptDetailDialog.vue'
import GoodsReceiptFormDialog from './GoodsReceiptFormDialog.vue'

const route = useRoute()
const router = useRouter()
const { can } = useCan()
const options = ref<GoodsReceiptOptions>({ suppliers: [], warehouses: [] })
const optionsLoading = ref(false)
const optionsFailed = ref(false)
const optionsError = ref<NormalizedError | null>(null)
const statusFilter = ref<string>()
const invoicedFilter = ref<string>()
const supplierFilter = ref<string>()
const selectedSupplierLabel = ref<string>()
const warehouseFilter = ref<string>()
const dateFromFilter = ref<string>()
const dateToFilter = ref<string>()
const selectedReceipt = ref<GoodsReceiptListItem>()
const detailReceiptId = ref<number>()
const detailPreview = ref<GoodsReceiptListItem>()
const initialPurchaseOrderId = ref<string>()
const showForm = ref(false)
const showDetail = ref(false)
const showConfirm = ref(false)
const confirmAction = ref<'delete' | 'post' | 'void'>('delete')
const confirmLoading = ref(false)
const voidReason = ref('')

const filters: DataTableFilterDef[] = [
  { id: 'receipt_date_from', label: 'Dari', value: dateFromFilter, format: value => formatIndonesianDate(value) },
  { id: 'receipt_date_to', label: 'Sampai', value: dateToFilter, format: value => formatIndonesianDate(value) },
  { id: 'status', label: 'Status', value: statusFilter, format: value => ({ draft: 'Draft', posted: 'Diposting', voided: 'Dibatalkan' } as Record<string, string>)[String(value ?? '')] ?? String(value ?? '') },
  { id: 'invoiced', label: 'Faktur', value: invoicedFilter, format: value => value === '1' ? 'Sudah difakturkan' : 'Belum difakturkan' },
  {
    id: 'supplier_id',
    label: 'Supplier',
    value: supplierFilter,
    format: value =>
      selectedSupplierLabel.value
      ?? options.value.suppliers.find(item => String(item.id) === value)?.name
      ?? value,
  },
  { id: 'warehouse_id', label: 'Gudang', value: warehouseFilter, format: value => options.value.warehouses.find(item => String(item.id) === value)?.name ?? value },
]

const columns = goodsReceiptColumns({
  onShow: row => void openDetail(row),
  onEdit: row => {
    initialPurchaseOrderId.value = undefined
    selectedReceipt.value = row
    showForm.value = true
  },
  onDelete: row => openConfirm('delete', row),
  onPost: row => openConfirm('post', row),
  onVoid: row => openConfirm('void', row),
})
const { table, refetch, loading, total, search, clearFilter, clearAllFilters, failedFetch, fetchError } = useDataTable({
  endpoint: '/goods-receipts',
  columns,
  filters,
})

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
const formattedTotal = computed(() => new Intl.NumberFormat('id-ID').format(total.value))
const intFmt = new Intl.NumberFormat('id-ID')
const currencyFmt = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })

const summary = ref<GoodsReceiptSummary | null>(null)
const summaryLoading = ref(false)
let summarySeq = 0
let summaryTimer: ReturnType<typeof setTimeout> | null = null
let summaryAbortController: AbortController | null = null

const activeFilterParams = computed<GoodsReceiptListParams>(() => ({
  search: search.value || undefined,
  status: statusFilter.value || undefined,
  invoiced: invoicedFilter.value || undefined,
  supplier_id: supplierFilter.value || undefined,
  warehouse_id: warehouseFilter.value || undefined,
  receipt_date_from: dateFromFilter.value || undefined,
  receipt_date_to: dateToFilter.value || undefined,
}))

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

async function loadSummary() {
  if (summaryAbortController) {
    summaryAbortController.abort()
  }
  const controller = new AbortController()
  summaryAbortController = controller
  const seq = ++summarySeq
  summaryLoading.value = true
  try {
    const data = await goodsReceiptService.getSummary(activeFilterParams.value, {
      signal: controller.signal,
    })
    if (seq !== summarySeq) return
    summary.value = data
  } catch (error) {
    if (axios.isCancel(error) || seq !== summarySeq) return
    summary.value = null
  } finally {
    if (seq === summarySeq) {
      summaryLoading.value = false
      summaryAbortController = null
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
const confirmTitle = computed(() => ({
  delete: 'Hapus draft penerimaan?',
  post: 'Posting penerimaan barang?',
  void: 'Batalkan penerimaan?',
}[confirmAction.value]))
const confirmDescription = computed(() => ({
  delete: `Draft ${selectedReceipt.value?.document_number} akan dihapus.`,
  post: `Penerimaan ${selectedReceipt.value?.document_number} akan menambah stok dan mengunci dokumen.`,
  void: `Penerimaan ${selectedReceipt.value?.document_number} akan dibalik melalui mutasi stok. Dokumen tetap tersimpan untuk audit.`,
}[confirmAction.value]))

async function loadOptions() {
  optionsLoading.value = true
  optionsFailed.value = false
  optionsError.value = null
  try {
    options.value = await goodsReceiptService.getOptions()
  } catch (error) {
    const normalized = normalizeError(error)
    optionsFailed.value = true
    optionsError.value = normalized
    if (normalized.status !== 403) {
      toast.error(normalized.message)
    }
  } finally {
    optionsLoading.value = false
  }
}

function openConfirm(action: 'delete' | 'post' | 'void', row: GoodsReceiptListItem) {
  selectedReceipt.value = row
  confirmAction.value = action
  voidReason.value = ''
  showConfirm.value = true
}

function openDetail(row: GoodsReceiptListItem) {
  detailReceiptId.value = row.id
  detailPreview.value = row
  showDetail.value = true
}

function handleCreateReturn(receipt: GoodsReceipt) {
  showDetail.value = false
  router.push({
    name: 'purchase.returns.index',
    query: { create_receipt_id: String(receipt.id) },
  })
}

function handleCreateInvoice(receipt: GoodsReceipt) {
  showDetail.value = false
  router.push({
    name: 'purchase.invoices.index',
    query: {
      create_receipt_id: String(receipt.id),
      supplier_id: String(receipt.supplier_id),
    },
  })
}

async function handleConfirm() {
  if (!selectedReceipt.value) return
  if (confirmAction.value === 'void' && voidReason.value.trim().length < 3) {
    toast.warning('Alasan pembatalan minimal 3 karakter.')
    return
  }
  confirmLoading.value = true
  try {
    if (confirmAction.value === 'delete') {
      await goodsReceiptService.delete(selectedReceipt.value.id)
      toast.success('Draft penerimaan berhasil dihapus.')
    } else if (confirmAction.value === 'post') {
      await goodsReceiptService.post(selectedReceipt.value.id)
      toast.success('Penerimaan berhasil diposting.')
    } else {
      await goodsReceiptService.void(selectedReceipt.value.id, voidReason.value.trim())
      toast.success('Penerimaan berhasil dibatalkan.')
    }
    showConfirm.value = false
    showDetail.value = false
    selectedReceipt.value = undefined
    await refreshAll()
  } catch (error) {
    toast.error(normalizeError(error).message)
  } finally {
    confirmLoading.value = false
  }
}

function startCreate() {
  initialPurchaseOrderId.value = undefined
  selectedReceipt.value = undefined
  showForm.value = true
}

async function onSaved(receipt: GoodsReceipt) {
  toast.success(`Draft ${receipt.document_number} berhasil ${selectedReceipt.value ? 'diperbarui' : 'dibuat'}.`)
  initialPurchaseOrderId.value = undefined
  selectedReceipt.value = undefined
  await refreshAll()
}

function consumePoQuery(poIdParam: unknown) {
  if (!poIdParam) return
  initialPurchaseOrderId.value = String(poIdParam)
  selectedReceipt.value = undefined
  showForm.value = true
  const { po_id: _removed, ...restQuery } = route.query
  void router.replace({ query: restQuery })
}

watch(showForm, isOpen => {
  if (!isOpen) {
    initialPurchaseOrderId.value = undefined
  }
})

watch(() => route.query.po_id, poId => {
  if (poId) consumePoQuery(poId)
})

function onSupplierFilterSelect(opt: Record<string, unknown> | null) {
  if (!opt) {
    selectedSupplierLabel.value = undefined
    return
  }
  selectedSupplierLabel.value = typeof opt.name === 'string'
    ? opt.name
    : (typeof opt.label === 'string' ? opt.label : undefined)
}

watch(supplierFilter, nextVal => {
  if (!nextVal) selectedSupplierLabel.value = undefined
})

watch(
  [search, statusFilter, invoicedFilter, supplierFilter, warehouseFilter, dateFromFilter, dateToFilter],
  () => scheduleSummaryRefresh(),
)

onBeforeUnmount(() => {
  if (summaryTimer) {
    clearTimeout(summaryTimer)
    summaryTimer = null
  }
  if (summaryAbortController) {
    summaryAbortController.abort()
    summaryAbortController = null
  }
})

onMounted(async () => {
  void loadSummary()
  await loadOptions()
  if (route.query.po_id) {
    consumePoQuery(route.query.po_id)
  }
})
</script>

<template>
  <main class="flex flex-col gap-6">
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div class="flex items-start gap-3">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <HugeiconsIcon :icon="PackageCheck" aria-hidden="true" />
        </div>
        <div><h1 class="text-2xl font-semibold tracking-tight">Penerimaan Barang</h1><p class="mt-1 text-sm text-muted-foreground">Catat penerimaan supplier. Stok dan HPP berubah saat dokumen diposting.</p></div>
      </div>
      <div class="flex items-center justify-between gap-3 sm:justify-end">
        <p class="text-sm text-muted-foreground tabular-nums"><span class="font-medium text-foreground">{{ formattedTotal }}</span> dokumen</p>
        <Button v-if="can('purchase.receipt.create')" :disabled="optionsLoading || optionsFailed || isModuleUnavailable || isPermissionDenied" @click="startCreate"><HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" /> Penerimaan Baru</Button>
      </div>
    </header>

    <Alert v-if="isModuleUnavailable" variant="destructive">
      <HugeiconsIcon :icon="Alert02Icon" aria-hidden="true" />
      <AlertTitle>Modul Pembelian Tidak Tersedia</AlertTitle>
      <AlertDescription>
        {{ optionsError?.message || fetchError?.message || 'Paket langganan merchant saat ini belum mengaktifkan modul Pembelian.' }}
      </AlertDescription>
    </Alert>

    <Alert v-else-if="isPermissionDenied" variant="destructive">
      <HugeiconsIcon :icon="Alert02Icon" aria-hidden="true" />
      <AlertTitle>Akses Ditolak</AlertTitle>
      <AlertDescription>
        {{ optionsError?.message || fetchError?.message || 'Anda tidak memiliki izin untuk mengakses halaman Penerimaan Barang.' }}
      </AlertDescription>
    </Alert>

    <!-- KPI Ringkasan -->
    <section
      v-if="!isModuleUnavailable && !isPermissionDenied"
      aria-label="Ringkasan Penerimaan Barang"
      class="grid grid-cols-2 gap-4 lg:grid-cols-4"
    >
      <div class="flex flex-col gap-2 rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">Total Penerimaan</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-muted/70 text-muted-foreground">
            <HugeiconsIcon :icon="File01Icon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <Skeleton v-if="summaryLoading && !summary" class="h-8 w-20" />
        <p v-else class="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
          {{ summary ? intFmt.format(summary.total_count) : '0' }}
        </p>
        <p class="text-xs text-muted-foreground tabular-nums">
          Diposting: {{ summary ? intFmt.format(summary.posted_count) : '0' }} · Void: {{ summary ? intFmt.format(summary.voided_count) : '0' }}
        </p>
      </div>

      <div class="flex flex-col gap-2 rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">Draft Menunggu Posting</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <HugeiconsIcon :icon="Clock01Icon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <Skeleton v-if="summaryLoading && !summary" class="h-8 w-20" />
        <p v-else class="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
          {{ summary ? intFmt.format(summary.draft_count) : '0' }}
        </p>
        <p class="text-xs text-muted-foreground">Belum memengaruhi stok gudang</p>
      </div>

      <div class="flex flex-col gap-2 rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">Belum Difakturkan</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <HugeiconsIcon :icon="PackageCheck" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <Skeleton v-if="summaryLoading && !summary" class="h-8 w-20" />
        <p v-else class="text-2xl font-semibold tracking-tight text-primary tabular-nums">
          {{ summary ? intFmt.format(summary.unbilled_count) : '0' }}
        </p>
        <p class="truncate text-xs text-muted-foreground tabular-nums">
          Unbilled: {{ summary ? currencyFmt.format(Number(summary.unbilled_amount)) : 'Rp 0' }}
        </p>
      </div>

      <div class="flex flex-col gap-2 rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">Nilai Penerimaan Diposting</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-muted/70 text-muted-foreground">
            <HugeiconsIcon :icon="Coins01Icon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <Skeleton v-if="summaryLoading && !summary" class="h-8 w-32" />
        <p v-else class="truncate text-2xl font-semibold tracking-tight text-foreground tabular-nums">
          {{ summary ? currencyFmt.format(Number(summary.posted_amount)) : 'Rp 0' }}
        </p>
        <p class="text-xs text-muted-foreground tabular-nums">
          Sudah difakturkan: {{ summary ? intFmt.format(summary.invoiced_count) : '0' }} dokumen
        </p>
      </div>
    </section>

    <template v-if="!isModuleUnavailable && !isPermissionDenied">
      <DataTableToolbar v-model:search="search" :table="table" :filters="filters" :on-clear-filter="clearFilter" :on-clear-all="clearAllFilters" :refresh="refreshAll" :loading="loading || optionsLoading">
        <template #filters>
          <DateRangePicker
            v-model:date-from="dateFromFilter"
            v-model:date-to="dateToFilter"
            placeholder="Rentang tanggal"
            :presets="datePresets"
            class="h-8 w-full text-xs md:w-[230px]"
          />
          <Select v-model="statusFilter"><SelectTrigger class="h-8 w-[145px]" aria-label="Filter status"><SelectValue placeholder="Semua status" /></SelectTrigger><SelectContent><SelectItem value="draft">Draft</SelectItem><SelectItem value="posted">Diposting</SelectItem><SelectItem value="voided">Dibatalkan</SelectItem></SelectContent></Select>
          <Select v-model="invoicedFilter"><SelectTrigger class="h-8 w-[165px]" aria-label="Filter status faktur"><SelectValue placeholder="Semua faktur" /></SelectTrigger><SelectContent><SelectItem value="0">Belum difakturkan</SelectItem><SelectItem value="1">Sudah difakturkan</SelectItem></SelectContent></Select>
          <div class="w-[210px]">
            <ServerComboBox
              :model-value="supplierFilter"
              :fetcher="purchaseOrderService.searchSuppliers"
              value-key="value"
              label-key="label"
              placeholder="Semua supplier"
              search-placeholder="Cari supplier..."
              class="h-8 text-xs"
              @update:model-value="val => { supplierFilter = val ? String(val) : undefined }"
              @select="onSupplierFilterSelect"
            />
          </div>
          <Select v-model="warehouseFilter" :disabled="optionsLoading || optionsFailed"><SelectTrigger class="h-8 w-[160px]" aria-label="Filter gudang"><SelectValue placeholder="Semua gudang" /></SelectTrigger><SelectContent><SelectItem v-for="warehouse in options.warehouses" :key="warehouse.id" :value="String(warehouse.id)">{{ warehouse.name }}</SelectItem></SelectContent></Select>
        </template>
      </DataTableToolbar>

      <Alert v-if="optionsFailed && optionsError?.status !== 403" variant="destructive">
        <HugeiconsIcon :icon="Alert02Icon" aria-hidden="true" /><AlertTitle>Data pilihan gagal dimuat</AlertTitle>
        <AlertDescription class="flex flex-wrap items-center justify-between gap-3"><span>{{ optionsError?.message || 'Muat ulang supplier, gudang, dan daftar produk.' }}</span><Button variant="outline" size="sm" @click="loadOptions">Coba lagi</Button></AlertDescription>
      </Alert>
      <Alert v-if="failedFetch && fetchError?.status !== 403" variant="destructive">
        <HugeiconsIcon :icon="Alert02Icon" aria-hidden="true" /><AlertTitle>Daftar penerimaan gagal dimuat</AlertTitle>
        <AlertDescription class="flex flex-wrap items-center justify-between gap-3"><span>{{ fetchError?.message || 'Periksa koneksi atau hak akses, lalu coba lagi.' }}</span><Button variant="outline" size="sm" @click="refetch">Coba lagi</Button></AlertDescription>
      </Alert>

      <DataTable :table="table" :loading="loading" empty-text="Belum ada penerimaan barang yang cocok dengan pencarian atau filter ini." />
      <DataTablePagination :table="table" :total="total" />
    </template>

    <GoodsReceiptFormDialog
      v-model:open="showForm"
      :selected-receipt="selectedReceipt"
      :options="options"
      :initial-purchase-order-id="initialPurchaseOrderId"
      @saved="onSaved"
    />
    <GoodsReceiptDetailDialog
      v-model:open="showDetail"
      :receipt-id="detailReceiptId"
      :initial-row="detailPreview"
      @post="row => { showDetail = false; openConfirm('post', row) }"
      @void="row => { showDetail = false; openConfirm('void', row) }"
      @create-return="handleCreateReturn"
      @create-invoice="handleCreateInvoice"
    />

    <AlertDialog v-model:open="showConfirm">
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{{ confirmTitle }}</AlertDialogTitle><AlertDialogDescription>{{ confirmDescription }}</AlertDialogDescription></AlertDialogHeader>
        <label v-if="confirmAction === 'void'" class="flex flex-col gap-2 text-sm font-medium">Alasan pembatalan<Input v-model="voidReason" maxlength="255" placeholder="Jelaskan alasan pembatalan (minimal 3 karakter)" :disabled="confirmLoading" /></label>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="confirmLoading">Kembali</AlertDialogCancel>
          <Button :variant="confirmAction === 'delete' || confirmAction === 'void' ? 'destructive' : 'default'" :disabled="confirmLoading || (confirmAction === 'void' && voidReason.trim().length < 3)" @click="handleConfirm">
            <Spinner v-if="confirmLoading" />{{ confirmLoading ? 'Memproses...' : confirmAction === 'post' ? 'Ya, posting' : confirmAction === 'void' ? 'Ya, batalkan' : 'Hapus draft' }}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </main>
</template>
