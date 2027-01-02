<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  Download,
  FileText,
  Plus,
  XCircle,
} from '@lucide/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { DateRangePicker, type DateRangePreset } from '@/components/ui/date-picker'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import DataTable from '@/components/data-table/DataTable.vue'
import DataTablePagination from '@/components/data-table/DataTablePagination.vue'
import DataTableToolbar from '@/components/data-table/DataTableToolbar.vue'
import { useCan } from '@/core/composables/useCan'
import { useDataTable } from '@/core/composables/useDataTable'
import type { DataTableFilterDef } from '@/core/types/data-table.types'
import { normalizeError } from '@/lib/errors'
import { toast } from 'vue-sonner'
import { ADJUSTMENT_REASON_META, createStockAdjustmentColumns } from '../../config/stock-adjustment-columns'
import { WAREHOUSE_ROLE_META } from '../../config/warehouse-stock-columns'
import { stockAdjustmentService } from '../../services/stock-adjustment.service'
import type {
  StockAdjustment,
  StockAdjustmentFilterOptions,
  StockAdjustmentListItem,
  StockAdjustmentOptions,
  StockAdjustmentSummary,
} from '../../types/stock-adjustment.types'
import StockAdjustmentDetailDialog from './StockAdjustmentDetailDialog.vue'
import StockAdjustmentFormDialog from './StockAdjustmentFormDialog.vue'
import ExcelImportDialog from '@/components/excel-import/ExcelImportDialog.vue'
import { Upload04Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'

const { can } = useCan()

const dateFromFilter = ref<string>()
const dateToFilter = ref<string>()
const statusFilter = ref<string>()
const reasonFilter = ref<string>()
const branchFilter = ref<string>()
const warehouseRoleFilter = ref<string>()
const warehouseFilter = ref<string>()

const options = ref<StockAdjustmentOptions>({
  branches: [],
  warehouses: [],
  categories: [],
  reasons: [],
  can_view_cost: false,
})
const optionsLoading = ref(false)
const optionsFailed = ref(false)
const exporting = ref(false)

const summary = ref<StockAdjustmentSummary | null>(null)
const summaryLoading = ref(false)

const selectedAdjustment = ref<StockAdjustmentListItem>()
const selectedDetail = ref<StockAdjustment>()
const showForm = ref(false)
const showDetail = ref(false)
const showImportDialog = ref(false)
const showConfirm = ref(false)
const confirmAction = ref<'delete' | 'post' | 'void'>('delete')
const confirmLoading = ref(false)
const voidReason = ref('')

const intFmt = new Intl.NumberFormat('id-ID')
const currencyFmt = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})

function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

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

const filters: DataTableFilterDef[] = [
  { id: 'date_from', label: 'Dari', value: dateFromFilter, format: value => value },
  { id: 'date_to', label: 'Sampai', value: dateToFilter, format: value => value },
  {
    id: 'status',
    label: 'Status',
    value: statusFilter,
    format: value => (({ draft: 'Draft', posted: 'Diposting', voided: 'Dibatalkan' } as Record<string, string>)[value] ?? value),
  },
  {
    id: 'reason',
    label: 'Alasan',
    value: reasonFilter,
    format: value => ADJUSTMENT_REASON_META[value]?.label ?? value,
  },
  {
    id: 'branch_id',
    label: 'Cabang',
    value: branchFilter,
    format: value => options.value.branches.find(item => String(item.id) === value)?.name ?? value,
  },
  {
    id: 'warehouse_role',
    label: 'Peran Lokasi',
    value: warehouseRoleFilter,
    format: value => WAREHOUSE_ROLE_META[value as keyof typeof WAREHOUSE_ROLE_META]?.label ?? value,
  },
  {
    id: 'warehouse_id',
    label: 'Gudang',
    value: warehouseFilter,
    format: value => options.value.warehouses.find(item => String(item.id) === value)?.name ?? value,
  },
]

const columns = computed(() =>
  createStockAdjustmentColumns({
    canViewCost: options.value.can_view_cost,
    onShow: row => void openDetail(row),
    onEdit: row => void startEdit(row),
    onDelete: row => openConfirm('delete', row),
    onPost: row => openConfirm('post', row),
    onVoid: row => openConfirm('void', row),
  }),
)

const { table, refetch, loading, total, search, clearFilter, clearAllFilters, failedFetch } = useDataTable({
  endpoint: '/stock-adjustments',
  columns,
  filters,
})

const visibleWarehouses = computed(() => {
  const matching = options.value.warehouses.filter((warehouse) => {
    if (warehouseRoleFilter.value && warehouse.warehouse_role && warehouse.warehouse_role !== warehouseRoleFilter.value) {
      return false
    }
    if (!branchFilter.value) return true
    const ids = warehouse.branch_ids?.length
      ? warehouse.branch_ids.map(String)
      : (warehouse.branch_id !== null ? [String(warehouse.branch_id)] : [])
    return ids.includes(branchFilter.value)
  })
  return [...new Map(matching.map(warehouse => [warehouse.id, warehouse])).values()]
})

const formattedTotal = computed(() => intFmt.format(total.value))

const confirmTitle = computed(() => ({
  delete: 'Hapus draft penyesuaian?',
  post: 'Posting penyesuaian stok?',
  void: 'Batalkan (void) penyesuaian stok?',
}[confirmAction.value]))

const confirmDescription = computed(() => ({
  delete: `Draft ${selectedAdjustment.value?.document_number} akan dihapus permanen dari daftar draft.`,
  post: `Dokumen ${selectedAdjustment.value?.document_number} akan mengubah saldo stok secara resmi dan terkunci dari pengubahan.`,
  void: `Dokumen ${selectedAdjustment.value?.document_number} akan dibuatkan mutasi pembalik (beserta pemulihan HPP & batch). Dokumen tetap tersimpan untuk jejak audit.`,
}[confirmAction.value]))

function buildActiveFilterParams(): Record<string, string> {
  const params: Record<string, string> = {}
  if (search.value.trim()) params['filter[search]'] = search.value.trim()
  if (dateFromFilter.value) params['filter[date_from]'] = dateFromFilter.value
  if (dateToFilter.value) params['filter[date_to]'] = dateToFilter.value
  if (statusFilter.value) params['filter[status]'] = statusFilter.value
  if (reasonFilter.value) params['filter[reason]'] = reasonFilter.value
  if (branchFilter.value) params['filter[branch_id]'] = branchFilter.value
  if (warehouseRoleFilter.value) params['filter[warehouse_role]'] = warehouseRoleFilter.value
  if (warehouseFilter.value) params['filter[warehouse_id]'] = warehouseFilter.value
  return params
}

async function loadOptions() {
  optionsLoading.value = true
  optionsFailed.value = false
  try {
    const filterOptions: StockAdjustmentFilterOptions = await stockAdjustmentService.getFilterOptions()
    options.value = { ...options.value, ...filterOptions }
  } catch (error) {
    optionsFailed.value = true
    toast.error(normalizeError(error).message)
  } finally {
    optionsLoading.value = false
  }
}

async function loadSummary() {
  summaryLoading.value = true
  try {
    summary.value = await stockAdjustmentService.getSummary(buildActiveFilterParams())
  } catch {
    // Non-blocking
  } finally {
    summaryLoading.value = false
  }
}

async function refreshAll() {
  failedFetch.value = false
  await Promise.all([refetch(), loadSummary()])
}

async function handleExportCsv() {
  exporting.value = true
  try {
    await stockAdjustmentService.exportCsv(buildActiveFilterParams())
    toast.success('Daftar Penyesuaian Stok berhasil diunduh dalam format CSV.')
  } catch (error) {
    toast.error(normalizeError(error).message)
  } finally {
    exporting.value = false
  }
}

function openConfirm(action: 'delete' | 'post' | 'void', row: StockAdjustmentListItem) {
  selectedAdjustment.value = row
  confirmAction.value = action
  voidReason.value = ''
  showConfirm.value = true
}

async function openDetail(row: StockAdjustmentListItem) {
  try {
    selectedDetail.value = await stockAdjustmentService.show(row.id)
    showDetail.value = true
  } catch (error) {
    toast.error(normalizeError(error).message)
  }
}

async function handleConfirm() {
  if (!selectedAdjustment.value) return
  if (confirmAction.value === 'void' && !voidReason.value.trim()) {
    toast.warning('Isi alasan pembatalan terlebih dahulu.')
    return
  }

  confirmLoading.value = true
  try {
    if (confirmAction.value === 'delete') {
      await stockAdjustmentService.delete(selectedAdjustment.value.id)
      toast.success('Draft penyesuaian berhasil dihapus.')
    } else if (confirmAction.value === 'post') {
      await stockAdjustmentService.post(selectedAdjustment.value.id)
      toast.success('Penyesuaian stok berhasil diposting.')
    } else {
      await stockAdjustmentService.void(selectedAdjustment.value.id, voidReason.value.trim())
      toast.success('Penyesuaian stok berhasil dibatalkan.')
    }
    showConfirm.value = false
    showDetail.value = false
    selectedAdjustment.value = undefined
    await refreshAll()
  } catch (error) {
    toast.error(normalizeError(error).message)
  } finally {
    confirmLoading.value = false
  }
}

function startCreate() {
  selectedAdjustment.value = undefined
  showForm.value = true
}

function startEdit(row: StockAdjustmentListItem) {
  selectedAdjustment.value = row
  showForm.value = true
}

async function onSaved(adjustment: StockAdjustment) {
  toast.success(`Draft ${adjustment.document_number} berhasil ${selectedAdjustment.value ? 'diperbarui' : 'dibuat'}.`)
  selectedAdjustment.value = undefined
  await refreshAll()
}

let summaryTimer: ReturnType<typeof setTimeout> | null = null
function scheduleSummaryRefresh() {
  if (summaryTimer) clearTimeout(summaryTimer)
  summaryTimer = setTimeout(() => {
    void loadSummary()
  }, 250)
}

watch(branchFilter, (branchId) => {
  if (warehouseFilter.value && !options.value.warehouses.some((warehouse) => {
    if (String(warehouse.id) !== warehouseFilter.value) return false
    if (!branchId) return true
    const ids = warehouse.branch_ids?.length
      ? warehouse.branch_ids.map(String)
      : (warehouse.branch_id !== null ? [String(warehouse.branch_id)] : [])
    return ids.includes(branchId)
  })) {
    warehouseFilter.value = undefined
  }
})

watch(
  [search, dateFromFilter, dateToFilter, statusFilter, reasonFilter, branchFilter, warehouseRoleFilter, warehouseFilter],
  () => scheduleSummaryRefresh(),
)

onMounted(() => {
  void loadOptions()
  void loadSummary()
})
</script>

<template>
  <main class="flex flex-col gap-6">
    <!-- Header Halaman -->
    <header class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div class="flex items-start gap-3.5">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary/10 text-primary">
          <ClipboardCheck class="size-5" aria-hidden="true" />
        </div>
        <div class="space-y-0.5">
          <h1 class="text-2xl font-semibold tracking-tight text-foreground">Penyesuaian Stok</h1>
          <p class="text-sm text-muted-foreground">
            Kelola Stock Opname (hitung fisik), koreksi stok, dan saldo awal secara tercatat &amp; teraudit.
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2.5">
        <span class="text-xs text-muted-foreground tabular-nums mr-1" aria-live="polite">
          <strong class="font-semibold text-foreground">{{ formattedTotal }}</strong> dokumen
        </span>
        <Button
          variant="outline"
          size="sm"
          class="h-9 gap-1.5"
          :disabled="exporting || loading"
          @click="handleExportCsv"
        >
          <Download class="size-4" />
          {{ exporting ? 'Mengunduh...' : 'Export CSV' }}
        </Button>
        <Button
          v-if="can('inventory.adjustment.create')"
          variant="outline"
          size="sm"
          class="h-9 gap-1.5"
          @click="showImportDialog = true"
        >
          <HugeiconsIcon :icon="Upload04Icon" data-icon="inline-start" />
          Import Excel
        </Button>
        <Button
          v-if="can('inventory.adjustment.create')"
          size="sm"
          class="h-9 gap-1.5"
          :disabled="optionsLoading || optionsFailed"
          @click="startCreate"
        >
          <Plus class="size-4" /> Buat Penyesuaian
        </Button>
      </div>
    </header>

    <!-- 4 Kartu KPI Seragam -->
    <section aria-label="Ringkasan penyesuaian stok" class="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">Total Dokumen</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-muted/70 text-muted-foreground">
            <FileText class="size-4" />
          </span>
        </div>
        <p class="mt-2.5 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
          {{ summary ? intFmt.format(summary.total_documents) : (summaryLoading ? '…' : '0') }}
        </p>
        <p class="mt-1 text-xs text-muted-foreground">Sesuai filter aktif</p>
      </div>

      <div class="rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">Draft Menunggu Posting</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <Clock3 class="size-4" />
          </span>
        </div>
        <p class="mt-2.5 text-2xl font-semibold tracking-tight tabular-nums text-amber-600 dark:text-amber-400">
          {{ summary ? intFmt.format(summary.draft_count) : (summaryLoading ? '…' : '0') }}
        </p>
        <p class="mt-1 text-xs text-muted-foreground">Belum memengaruhi stok</p>
      </div>

      <div class="rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">Diposting</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 class="size-4" />
          </span>
        </div>
        <p class="mt-2.5 text-2xl font-semibold tracking-tight tabular-nums text-emerald-600 dark:text-emerald-400">
          {{ summary ? intFmt.format(summary.posted_count) : (summaryLoading ? '…' : '0') }}
        </p>
        <p v-if="summary?.can_view_cost && summary.net_value_impact !== null" class="mt-1 text-xs text-muted-foreground tabular-nums">
          Net nilai {{ summary.net_value_impact > 0 ? '+' : '' }}{{ currencyFmt.format(summary.net_value_impact) }}
        </p>
        <p v-else class="mt-1 text-xs text-muted-foreground">Tercatat di buku besar</p>
      </div>

      <div class="rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">Dibatalkan (Void)</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
            <XCircle class="size-4" />
          </span>
        </div>
        <p class="mt-2.5 text-2xl font-semibold tracking-tight tabular-nums text-rose-600 dark:text-rose-400">
          {{ summary ? intFmt.format(summary.voided_count) : (summaryLoading ? '…' : '0') }}
        </p>
        <p class="mt-1 text-xs text-muted-foreground">Mutasi telah dibalik</p>
      </div>
    </section>

    <!-- Daftar Dokumen -->
    <section aria-label="Daftar penyesuaian stok" class="flex flex-col gap-4">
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
            class="h-8 w-full md:w-[230px]"
          />

          <Select v-model="statusFilter">
            <SelectTrigger class="h-8 w-full md:w-[140px]" aria-label="Filter status">
              <SelectValue placeholder="Semua status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="posted">Diposting</SelectItem>
              <SelectItem value="voided">Dibatalkan</SelectItem>
            </SelectContent>
          </Select>

          <Select v-model="reasonFilter">
            <SelectTrigger class="h-8 w-full md:w-[175px]" aria-label="Filter alasan">
              <SelectValue placeholder="Semua alasan" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="r in options.reasons" :key="r.value" :value="r.value">
                {{ r.label }}
              </SelectItem>
            </SelectContent>
          </Select>

          <Select v-model="branchFilter" :disabled="optionsLoading || optionsFailed">
            <SelectTrigger class="h-8 w-full md:w-[165px]" aria-label="Filter cabang">
              <SelectValue placeholder="Semua cabang" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="branch in options.branches" :key="branch.id" :value="String(branch.id)">
                {{ branch.name }} ({{ branch.code }})
              </SelectItem>
            </SelectContent>
          </Select>

          <Select v-model="warehouseRoleFilter">
            <SelectTrigger class="h-8 w-full md:w-[170px]" aria-label="Filter peran lokasi">
              <SelectValue placeholder="Semua lokasi" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="pos_primary">Stok Outlet (POS)</SelectItem>
              <SelectItem value="backroom">Gudang Cabang</SelectItem>
              <SelectItem value="distribution_center">Gudang Pusat (DC)</SelectItem>
            </SelectContent>
          </Select>

          <Select v-model="warehouseFilter" :disabled="optionsLoading || optionsFailed">
            <SelectTrigger class="h-8 w-full md:w-[175px]" aria-label="Filter gudang">
              <SelectValue placeholder="Semua gudang" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="warehouse in visibleWarehouses" :key="warehouse.id" :value="String(warehouse.id)">
                {{ warehouse.name }} ({{ warehouse.code }})
              </SelectItem>
            </SelectContent>
          </Select>
        </template>
      </DataTableToolbar>

      <Alert v-if="optionsFailed" variant="destructive">
        <AlertCircle class="size-4" />
        <AlertTitle>Data pilihan gagal dimuat</AlertTitle>
        <AlertDescription class="flex flex-wrap items-center justify-between gap-3">
          <span>Muat ulang daftar cabang dan gudang.</span>
          <Button variant="outline" size="sm" @click="loadOptions">Coba lagi</Button>
        </AlertDescription>
      </Alert>

      <Alert v-if="failedFetch" variant="destructive">
        <AlertCircle class="size-4" />
        <AlertTitle>Daftar penyesuaian gagal dimuat</AlertTitle>
        <AlertDescription class="flex flex-wrap items-center justify-between gap-3">
          <span>Periksa koneksi lalu coba muat ulang data.</span>
          <Button variant="outline" size="sm" @click="refreshAll">Coba lagi</Button>
        </AlertDescription>
      </Alert>

      <DataTable
        :table="table"
        :loading="loading"
        empty-text="Belum ada dokumen penyesuaian stok yang cocok dengan pencarian atau filter ini."
      />
      <DataTablePagination :table="table" :total="total" />
    </section>

    <StockAdjustmentFormDialog
      v-model:open="showForm"
      :selected-adjustment="selectedAdjustment"
      :options="options"
      @saved="onSaved"
    />

    <StockAdjustmentDetailDialog
      v-model:open="showDetail"
      :adjustment="selectedDetail"
      @post="(adj) => openConfirm('post', adj)"
      @void="(adj) => openConfirm('void', adj)"
    />

    <AlertDialog v-model:open="showConfirm">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{{ confirmTitle }}</AlertDialogTitle>
          <AlertDialogDescription>{{ confirmDescription }}</AlertDialogDescription>
        </AlertDialogHeader>
        <label v-if="confirmAction === 'void'" class="flex flex-col gap-2 text-sm font-medium">
          Alasan pembatalan
          <Input
            v-model="voidReason"
            maxlength="255"
            placeholder="Jelaskan alasan pembatalan"
            :disabled="confirmLoading"
          />
        </label>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="confirmLoading">Kembali</AlertDialogCancel>
          <Button
            :variant="confirmAction === 'delete' || confirmAction === 'void' ? 'destructive' : 'default'"
            :disabled="confirmLoading"
            @click="handleConfirm"
          >
            <Spinner v-if="confirmLoading" />
            {{
              confirmLoading
                ? 'Memproses...'
                : confirmAction === 'post'
                  ? 'Ya, posting'
                  : confirmAction === 'void'
                    ? 'Ya, batalkan'
                    : 'Hapus draft'
            }}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <ExcelImportDialog
      v-model:open="showImportDialog"
      title="Import Penyesuaian Stok / Saldo Awal (Excel)"
      description="Unggah daftar saldo awal atau koreksi stok per lokasi/gudang (Outlet OUT-* atau Gudang Fisik). Otomatis menerbitkan dokumen resmi per lokasi."
      template-url="/stock-adjustments/import/template"
      template-filename="template-penyesuaian-stok.xlsx"
      preview-url="/stock-adjustments/import/preview"
      import-url="/stock-adjustments/import"
      :modes="[
        {
          value: 'opening_stock',
          label: 'Saldo Awal (Opening Stock)',
          description: 'Khusus penambahan saldo awal (qty > 0). Memerlukan izin Laporan Stok.',
          disabled: !options.can_view_cost,
        },
        {
          value: 'correction',
          label: 'Koreksi Stok (Tambah / Kurang)',
          description: 'Mendukung penyesuaian positif (+) maupun negatif (-).',
        },
      ]"
      :toggles="[
        {
          key: 'auto_post',
          label: 'Langsung Posting dokumen ke buku besar stok',
          description: 'Jika nonaktif, dokumen dibuat sebagai Draft per lokasi untuk ditinjau terlebih dahulu.',
          defaultValue: false,
          disabled: !can('inventory.adjustment.approve'),
        },
      ]"
      :summary-fields="[
        { key: 'total_rows', label: 'Total Baris' },
        { key: 'valid_items', label: 'Item Valid' },
        { key: 'warehouses_count', label: 'Dokumen Lokasi' },
      ]"
      @imported="() => { refetch(); void loadSummary() }"
    />
  </main>
</template>
