<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  CheckCircle2,
  Clock3,
  Download,
  FileText,
  PackageCheck,
  Plus,
  Store,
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
import { Button } from '@/components/ui/button'
import { DateRangePicker, type DateRangePreset } from '@/components/ui/date-picker'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import DataTable from '@/components/data-table/DataTable.vue'
import DataTablePagination from '@/components/data-table/DataTablePagination.vue'
import DataTableToolbar from '@/components/data-table/DataTableToolbar.vue'
import { useCan } from '@/core/composables/useCan'
import { useDataTable } from '@/core/composables/useDataTable'
import type { DataTableFilterDef } from '@/core/types/data-table.types'
import { normalizeError } from '@/lib/errors'
import { toast } from 'vue-sonner'
import { STOCK_REQUEST_STATUS_META, stockRequestColumns } from '../../config/stock-request-columns'
import { stockRequestService } from '../../services/stock-request.service'
import type {
  StockRequest,
  StockRequestListItem,
  StockRequestOptions,
  StockRequestStatus,
  StockRequestSummary,
} from '../../types/stock-request.types'
import StockRequestDetailDialog from './StockRequestDetailDialog.vue'
import StockRequestFormDialog from './StockRequestFormDialog.vue'

const { can } = useCan()

const options = ref<StockRequestOptions>({
  warehouses: [],
  source_warehouses: [],
  branches: [],
  branch_warehouses: [],
  features: {
    can_convert_to_purchase_request: false,
    can_view_cost: false,
  },
})
const optionsLoading = ref(false)
const exporting = ref(false)

const summary = ref<StockRequestSummary | null>(null)
const summaryLoading = ref(false)

const showForm = ref(false)
const showDetail = ref(false)
const showDeleteDialog = ref(false)
const deleting = ref(false)
const selected = ref<StockRequestListItem>()
const deleteTarget = ref<StockRequestListItem | null>(null)
const detailId = ref<number>()

const dateFromFilter = ref<string>()
const dateToFilter = ref<string>()
const branchFilter = ref<string>()
const warehouseFilter = ref<string>()
const statusFilter = ref<string>()

const intFmt = new Intl.NumberFormat('id-ID')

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
  { id: 'date_from', label: 'Dari', value: dateFromFilter, format: v => v },
  { id: 'date_to', label: 'Sampai', value: dateToFilter, format: v => v },
  {
    id: 'branch_id',
    label: 'Cabang',
    value: branchFilter,
    format: v => options.value.branches.find(b => String(b.id) === v)?.name ?? v,
  },
  {
    id: 'destination_warehouse_id',
    label: 'Gudang Tujuan',
    value: warehouseFilter,
    format: v => options.value.warehouses.find(w => String(w.id) === v)?.name ?? v,
  },
  {
    id: 'status',
    label: 'Status',
    value: statusFilter,
    format: v => STOCK_REQUEST_STATUS_META[v as StockRequestStatus]?.label ?? v,
  },
]

const columns = stockRequestColumns({
  onShow: openDetail,
  onEdit: (row) => {
    selected.value = row
    showForm.value = true
  },
  onDelete: (row) => {
    deleteTarget.value = row
    showDeleteDialog.value = true
  },
})

const { table, refetch, loading, total, search, clearFilter, clearAllFilters } = useDataTable({
  endpoint: '/stock-requests',
  columns,
  filters,
})

const formattedTotal = computed(() => intFmt.format(total.value))

const visibleWarehouses = computed(() => {
  if (!branchFilter.value) return options.value.warehouses
  const bId = Number(branchFilter.value)
  const allowedIds = new Set(
    options.value.branch_warehouses
      .filter(bw => Number(bw.branch_id) === bId)
      .map(bw => Number(bw.warehouse_id)),
  )
  return options.value.warehouses.filter(w => allowedIds.has(Number(w.id)))
})

function buildActiveFilterParams(): Record<string, string> {
  const params: Record<string, string> = {}
  if (search.value.trim()) params['filter[search]'] = search.value.trim()
  if (dateFromFilter.value) params['filter[date_from]'] = dateFromFilter.value
  if (dateToFilter.value) params['filter[date_to]'] = dateToFilter.value
  if (branchFilter.value) params['filter[branch_id]'] = branchFilter.value
  if (warehouseFilter.value) params['filter[destination_warehouse_id]'] = warehouseFilter.value
  if (statusFilter.value) params['filter[status]'] = statusFilter.value
  return params
}

async function loadOptions() {
  optionsLoading.value = true
  try {
    options.value = await stockRequestService.getOptions()
  } catch (e) {
    toast.error(normalizeError(e).message)
  } finally {
    optionsLoading.value = false
  }
}

async function loadSummary() {
  summaryLoading.value = true
  try {
    summary.value = await stockRequestService.getSummary(buildActiveFilterParams())
  } catch {
    // Non-blocking KPI refresh
  } finally {
    summaryLoading.value = false
  }
}

async function refreshAll() {
  await Promise.all([refetch(), loadSummary()])
}

async function handleExportCsv() {
  exporting.value = true
  try {
    await stockRequestService.exportCsv(buildActiveFilterParams())
    toast.success('Daftar permintaan stok berhasil diunduh (CSV).')
  } catch (e) {
    toast.error(normalizeError(e).message)
  } finally {
    exporting.value = false
  }
}

function openCreate() {
  selected.value = undefined
  showForm.value = true
}

function openDetail(row: StockRequestListItem) {
  detailId.value = row.id
  showDetail.value = true
}

function handleEditFromDetail(req: StockRequest) {
  showDetail.value = false
  selected.value = req
  showForm.value = true
}

async function confirmDeleteDraft() {
  if (!deleteTarget.value) return
  deleting.value = true
  try {
    await stockRequestService.delete(deleteTarget.value.id)
    toast.success(`Draft ${deleteTarget.value.document_number} berhasil dihapus.`)
    showDeleteDialog.value = false
    deleteTarget.value = null
    await refreshAll()
  } catch (e) {
    toast.error(normalizeError(e).message)
  } finally {
    deleting.value = false
  }
}

function onSaved(_request: StockRequest) {
  showForm.value = false
  void refreshAll()
}

let summaryTimer: ReturnType<typeof setTimeout> | null = null
function scheduleSummaryRefresh() {
  if (summaryTimer) clearTimeout(summaryTimer)
  summaryTimer = setTimeout(() => {
    void loadSummary()
  }, 250)
}

watch(branchFilter, () => {
  if (warehouseFilter.value && !visibleWarehouses.value.some(w => String(w.id) === warehouseFilter.value)) {
    warehouseFilter.value = undefined
  }
})

watch(
  [search, dateFromFilter, dateToFilter, branchFilter, warehouseFilter, statusFilter],
  () => scheduleSummaryRefresh(),
)

onMounted(() => {
  void loadOptions()
  void loadSummary()
})
</script>

<template>
  <main class="flex flex-col gap-6">
    <header class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div class="flex items-start gap-3.5">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary/10 text-primary">
          <Store class="size-5" aria-hidden="true" />
        </div>
        <div class="space-y-0.5">
          <h1 class="text-2xl font-semibold tracking-tight text-foreground">Permintaan Stok</h1>
          <p class="text-sm text-muted-foreground">
            Kelola permohonan pasokan stok dari Gudang Cabang atau Outlet ke Gudang Pusat maupun antar-cabang.
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2.5">
        <span class="mr-1 text-xs text-muted-foreground tabular-nums" aria-live="polite">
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
          v-if="can('inventory.request.create') || can('inventory.transfer.create')"
          size="sm"
          class="h-9 gap-1.5"
          :disabled="optionsLoading"
          @click="openCreate"
        >
          <Plus class="size-4" />
          Buat Permintaan
        </Button>
      </div>
    </header>

    <!-- 4 KPI Cards Seragam -->
    <section aria-label="Ringkasan permintaan stok" class="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <div class="rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">Total Permintaan</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-muted/70 text-muted-foreground">
            <FileText class="size-4" />
          </span>
        </div>
        <p class="mt-2.5 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
          {{ summary ? intFmt.format(summary.total_count) : (summaryLoading ? '…' : '0') }}
        </p>
        <p class="mt-1 text-xs text-muted-foreground">Sesuai filter aktif</p>
      </div>

      <div class="rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">Menunggu Persetujuan</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <Clock3 class="size-4" />
          </span>
        </div>
        <p class="mt-2.5 text-2xl font-semibold tracking-tight text-amber-600 tabular-nums dark:text-amber-400">
          {{ summary ? intFmt.format(summary.submitted_count) : (summaryLoading ? '…' : '0') }}
        </p>
        <p class="mt-1 text-xs text-muted-foreground">Perlu tinjauan approver</p>
      </div>

      <div class="rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">Siap Diproses</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
            <PackageCheck class="size-4" />
          </span>
        </div>
        <p class="mt-2.5 text-2xl font-semibold tracking-tight text-blue-600 tabular-nums dark:text-blue-400">
          {{ summary ? intFmt.format(summary.in_progress_count) : (summaryLoading ? '…' : '0') }}
        </p>
        <p class="mt-1 text-xs text-muted-foreground">Disetujui / proses sebagian</p>
      </div>

      <div class="rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">Selesai Dipenuhi</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 class="size-4" />
          </span>
        </div>
        <p class="mt-2.5 text-2xl font-semibold tracking-tight text-emerald-600 tabular-nums dark:text-emerald-400">
          {{ summary ? intFmt.format(summary.completed_count) : (summaryLoading ? '…' : '0') }}
        </p>
        <p class="mt-1 text-xs text-muted-foreground">Telah diterbitkan transfer / PR</p>
      </div>
    </section>

    <section aria-label="Daftar permintaan stok" class="flex flex-col gap-4">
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

          <Select v-model="branchFilter">
            <SelectTrigger class="h-8 w-full md:w-[170px]" aria-label="Filter cabang">
              <SelectValue placeholder="Semua cabang" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="b in options.branches"
                :key="b.id"
                :value="String(b.id)"
              >
                {{ b.name }}
              </SelectItem>
            </SelectContent>
          </Select>

          <Select v-model="warehouseFilter">
            <SelectTrigger class="h-8 w-full md:w-[180px]" aria-label="Filter gudang tujuan">
              <SelectValue placeholder="Semua gudang tujuan" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="w in visibleWarehouses"
                :key="w.id"
                :value="String(w.id)"
              >
                {{ w.name }}
              </SelectItem>
            </SelectContent>
          </Select>

          <Select v-model="statusFilter">
            <SelectTrigger class="h-8 w-full md:w-[170px]" aria-label="Filter status">
              <SelectValue placeholder="Semua status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="submitted">Menunggu Persetujuan</SelectItem>
              <SelectItem value="approved">Disetujui</SelectItem>
              <SelectItem value="partial_transferred">Diproses Sebagian</SelectItem>
              <SelectItem value="transferred">Selesai Dipenuhi</SelectItem>
              <SelectItem value="rejected">Ditolak</SelectItem>
              <SelectItem value="cancelled">Dibatalkan</SelectItem>
            </SelectContent>
          </Select>
        </template>
      </DataTableToolbar>

      <DataTable
        :table="table"
        :loading="loading"
        empty-text="Belum ada data permintaan stok."
      />

      <DataTablePagination :table="table" :total="total" />
    </section>

    <StockRequestFormDialog
      v-model:open="showForm"
      :selected-request="selected"
      :options="options"
      @saved="onSaved"
    />

    <StockRequestDetailDialog
      v-model:open="showDetail"
      :request-id="detailId"
      :options="options"
      @changed="refreshAll"
      @edit="handleEditFromDetail"
    />

    <AlertDialog v-model:open="showDeleteDialog">
      <AlertDialogContent class="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus draft permintaan stok?</AlertDialogTitle>
          <AlertDialogDescription>
            Draft <strong class="text-foreground">{{ deleteTarget?.document_number }}</strong> akan dihapus permanen dan tidak dapat dipulihkan.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="deleting">Batal</AlertDialogCancel>
          <Button variant="destructive" :disabled="deleting" @click="confirmDeleteDraft">
            {{ deleting ? 'Menghapus...' : 'Hapus Draft' }}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </main>
</template>
