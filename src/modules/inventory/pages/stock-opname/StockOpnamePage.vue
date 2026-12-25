<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  Add01Icon,
  Alert02Icon,
  CancelCircleIcon,
  CheckmarkCircleIcon,
  Edit01Icon,
  File01Icon,
  WarehouseIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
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
import {
  createStockOpnameColumns,
  OPNAME_COUNT_MODE_META,
  OPNAME_STATUS_META,
  OPNAME_TYPE_META,
} from '../../config/stock-opname-columns'
import { WAREHOUSE_ROLE_META } from '../../config/warehouse-stock-columns'
import { stockOpnameService } from '../../services/stock-opname.service'
import type {
  StockOpnameDetail,
  StockOpnameListItem,
  StockOpnameOptions,
  StockOpnameSummary,
} from '../../types/stock-opname.types'
import StockOpnameCreateDialog from './StockOpnameCreateDialog.vue'

const router = useRouter()
const { can } = useCan()

const dateFromFilter = ref<string>()
const dateToFilter = ref<string>()
const statusFilter = ref<string>()
const typeFilter = ref<string>()
const countModeFilter = ref<string>()
const branchFilter = ref<string>()
const warehouseRoleFilter = ref<string>()
const warehouseFilter = ref<string>()

const options = ref<StockOpnameOptions>({
  branches: [],
  warehouses: [],
  categories: [],
  assignees: [],
  opname_types: [],
  count_modes: [],
  reconciliation_modes: [],
  can_view_cost: false,
  can_approve: false,
})
const optionsLoading = ref(false)
const optionsFailed = ref(false)

const summary = ref<StockOpnameSummary | null>(null)
const showCreateDialog = ref(false)

const selectedItem = ref<StockOpnameListItem | null>(null)
const showConfirm = ref(false)
const confirmAction = ref<'delete' | 'cancel'>('delete')
const confirmLoading = ref(false)
const cancelReason = ref('')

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
  { id: 'date_from', label: 'Dari', value: dateFromFilter, format: v => v },
  { id: 'date_to', label: 'Sampai', value: dateToFilter, format: v => v },
  {
    id: 'status',
    label: 'Status',
    value: statusFilter,
    format: v => OPNAME_STATUS_META[v as keyof typeof OPNAME_STATUS_META]?.label ?? v,
  },
  {
    id: 'opname_type',
    label: 'Tipe',
    value: typeFilter,
    format: v => OPNAME_TYPE_META[v as keyof typeof OPNAME_TYPE_META]?.label ?? v,
  },
  {
    id: 'count_mode',
    label: 'Mode',
    value: countModeFilter,
    format: v => OPNAME_COUNT_MODE_META[v as keyof typeof OPNAME_COUNT_MODE_META]?.label ?? v,
  },
  {
    id: 'branch_id',
    label: 'Cabang',
    value: branchFilter,
    format: v => options.value.branches.find(b => String(b.id) === v)?.name ?? v,
  },
  {
    id: 'warehouse_role',
    label: 'Peran Lokasi',
    value: warehouseRoleFilter,
    format: v => WAREHOUSE_ROLE_META[v as keyof typeof WAREHOUSE_ROLE_META]?.label ?? v,
  },
  {
    id: 'warehouse_id',
    label: 'Lokasi',
    value: warehouseFilter,
    format: v => options.value.warehouses.find(w => String(w.id) === v)?.name ?? v,
  },
]

const columns = computed(() =>
  createStockOpnameColumns({
    canViewCost: options.value.can_view_cost,
    canDeleteDraft: can('inventory.opname.create'),
    canCancel: can('inventory.opname.cancel') || can('inventory.opname.approve'),
    onOpenWorkspace: item => openWorkspace(item.id),
    onDeleteDraft: item => openConfirm('delete', item),
    onCancel: item => openConfirm('cancel', item),
  }),
)

const { table, refetch, loading, total, search, clearFilter, clearAllFilters, failedFetch } = useDataTable({
  endpoint: '/stock-opnames',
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
  return [...new Map(matching.map(w => [w.id, w])).values()]
})

function buildActiveFilterParams(): Record<string, string> {
  const params: Record<string, string> = {}
  if (search.value.trim()) params['filter[search]'] = search.value.trim()
  if (dateFromFilter.value) params['filter[date_from]'] = dateFromFilter.value
  if (dateToFilter.value) params['filter[date_to]'] = dateToFilter.value
  if (statusFilter.value) params['filter[status]'] = statusFilter.value
  if (typeFilter.value) params['filter[opname_type]'] = typeFilter.value
  if (countModeFilter.value) params['filter[count_mode]'] = countModeFilter.value
  if (branchFilter.value) params['filter[branch_id]'] = branchFilter.value
  if (warehouseRoleFilter.value) params['filter[warehouse_role]'] = warehouseRoleFilter.value
  if (warehouseFilter.value) params['filter[warehouse_id]'] = warehouseFilter.value
  return params
}

async function loadOptions() {
  optionsLoading.value = true
  optionsFailed.value = false
  try {
    options.value = await stockOpnameService.getOptions()
  } catch (err) {
    optionsFailed.value = true
    toast.error(normalizeError(err).message)
  } finally {
    optionsLoading.value = false
  }
}

async function loadSummary() {
  try {
    summary.value = await stockOpnameService.getSummary(buildActiveFilterParams())
  } catch {
    // non-blocking
  }
}

async function refreshAll() {
  failedFetch.value = false
  await Promise.all([refetch(), loadSummary()])
}

function openWorkspace(id: number) {
  void router.push({ name: 'inventory.stock-opnames.workspace', params: { id } })
}

function handleCreated(primary: StockOpnameDetail) {
  void refreshAll()
  openWorkspace(primary.id)
}

function openConfirm(action: 'delete' | 'cancel', item: StockOpnameListItem) {
  selectedItem.value = item
  confirmAction.value = action
  cancelReason.value = ''
  showConfirm.value = true
}

async function runConfirm() {
  if (!selectedItem.value) return
  if (confirmAction.value === 'cancel' && !cancelReason.value.trim()) {
    toast.error('Alasan pembatalan wajib diisi.')
    return
  }

  confirmLoading.value = true
  try {
    if (confirmAction.value === 'delete') {
      await stockOpnameService.delete(selectedItem.value.id)
      toast.success(`Draft ${selectedItem.value.document_number} berhasil dihapus.`)
    } else {
      await stockOpnameService.cancel(selectedItem.value.id, cancelReason.value.trim())
      toast.success(`Sesi ${selectedItem.value.document_number} berhasil dibatalkan.`)
    }
    showConfirm.value = false
    await refreshAll()
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    confirmLoading.value = false
  }
}

watch([search, dateFromFilter, dateToFilter, statusFilter, typeFilter, countModeFilter, branchFilter, warehouseRoleFilter, warehouseFilter], () => {
  void loadSummary()
})

onMounted(() => {
  void loadOptions()
  void loadSummary()
})
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 class="text-2xl font-bold tracking-tight">Stock Opname</h1>
        <p class="text-sm text-muted-foreground">
          Hitung fisik stok per lokasi (Etalase Outlet, Gudang Cabang, Gudang Pusat) lengkap dengan pelacakan batch &amp; kedaluwarsa.
        </p>
      </div>
      <div class="flex items-center gap-2">
        <Button
          v-if="can('inventory.opname.create')"
          type="button"
          class="gap-1.5"
          :disabled="optionsLoading"
          @click="showCreateDialog = true"
        >
          <HugeiconsIcon :icon="Add01Icon" class="size-4" />
          Buat Stock Opname
        </Button>
      </div>
    </div>

    <Alert v-if="optionsFailed" variant="destructive">
      <HugeiconsIcon :icon="Alert02Icon" class="size-4" />
      <AlertTitle>Gagal memuat opsi lokasi &amp; konfigurasi</AlertTitle>
      <AlertDescription class="flex items-center justify-between gap-3">
        <span>Pastikan koneksi atau izin modul Inventori aktif lalu muat ulang.</span>
        <Button type="button" size="sm" variant="outline" @click="loadOptions">Coba Lagi</Button>
      </AlertDescription>
    </Alert>

    <!-- KPI Cards -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div class="rounded-xl border bg-card p-3.5 shadow-xs">
        <div class="flex items-center justify-between text-xs text-muted-foreground">
          <span>Total Dokumen</span>
          <HugeiconsIcon :icon="File01Icon" class="size-4 text-muted-foreground" />
        </div>
        <p class="mt-1.5 text-xl font-bold tabular-nums">{{ intFmt.format(summary?.total_documents ?? total) }}</p>
        <p class="text-[11px] text-muted-foreground mt-0.5">
          {{ intFmt.format(summary?.draft_count ?? 0) }} draft
        </p>
      </div>

      <div class="rounded-xl border bg-card p-3.5 shadow-xs">
        <div class="flex items-center justify-between text-xs text-muted-foreground">
          <span>Sedang Dihitung</span>
          <HugeiconsIcon :icon="Edit01Icon" class="size-4 text-sky-600" />
        </div>
        <p class="mt-1.5 text-xl font-bold tabular-nums text-sky-600 dark:text-sky-400">
          {{ intFmt.format(summary?.in_progress_count ?? 0) }}
        </p>
        <p class="text-[11px] text-muted-foreground mt-0.5">Sesi aktif di lapangan</p>
      </div>

      <div class="rounded-xl border bg-card p-3.5 shadow-xs">
        <div class="flex items-center justify-between text-xs text-muted-foreground">
          <span>Menunggu Review</span>
          <HugeiconsIcon :icon="WarehouseIcon" class="size-4 text-amber-600" />
        </div>
        <p class="mt-1.5 text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
          {{ intFmt.format(summary?.in_review_count ?? 0) }}
        </p>
        <p class="text-[11px] text-muted-foreground mt-0.5">Perlu verifikasi supervisor</p>
      </div>

      <div class="rounded-xl border bg-card p-3.5 shadow-xs">
        <div class="flex items-center justify-between text-xs text-muted-foreground">
          <span>{{ summary?.can_view_cost ? 'Diposting & Dampak Nilai' : 'Sesi Diposting' }}</span>
          <HugeiconsIcon :icon="CheckmarkCircleIcon" class="size-4 text-emerald-600" />
        </div>
        <p class="mt-1.5 text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
          {{ intFmt.format(summary?.posted_count ?? 0) }}
        </p>
        <p v-if="summary?.can_view_cost && summary.net_variance_value !== null" class="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
          Net: {{ currencyFmt.format(summary.net_variance_value) }}
        </p>
        <p v-else class="text-[11px] text-muted-foreground mt-0.5">Tercatat permanen di buku besar</p>
      </div>
    </div>

    <!-- Filter Bar & Table -->
    <div class="rounded-xl border bg-card shadow-xs">
      <div class="p-4 border-b space-y-3">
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
              class="h-9 w-full md:w-[230px]"
            />

            <Select :model-value="statusFilter ?? '__all__'" @update:model-value="statusFilter = $event === '__all__' ? undefined : String($event)">
              <SelectTrigger class="w-[155px] h-9">
                <SelectValue placeholder="Semua Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">Semua Status</SelectItem>
                <SelectItem v-for="(meta, key) in OPNAME_STATUS_META" :key="key" :value="key">
                  {{ meta.label }}
                </SelectItem>
              </SelectContent>
            </Select>

            <Select :model-value="warehouseRoleFilter ?? '__all__'" @update:model-value="warehouseRoleFilter = $event === '__all__' ? undefined : String($event)">
              <SelectTrigger class="w-[175px] h-9">
                <SelectValue placeholder="Etalase / Gudang" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">Semua Peran Lokasi</SelectItem>
                <SelectItem v-for="(meta, key) in WAREHOUSE_ROLE_META" :key="key" :value="key">
                  {{ meta.label }}
                </SelectItem>
              </SelectContent>
            </Select>

            <Select v-if="options.branches.length > 0" :model-value="branchFilter ?? '__all__'" @update:model-value="branchFilter = $event === '__all__' ? undefined : String($event)">
              <SelectTrigger class="w-[160px] h-9">
                <SelectValue placeholder="Semua Cabang" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">Semua Cabang</SelectItem>
                <SelectItem v-for="b in options.branches" :key="b.id" :value="String(b.id)">
                  {{ b.name }}
                </SelectItem>
              </SelectContent>
            </Select>

            <Select :model-value="warehouseFilter ?? '__all__'" @update:model-value="warehouseFilter = $event === '__all__' ? undefined : String($event)">
              <SelectTrigger class="w-[175px] h-9">
                <SelectValue placeholder="Semua Lokasi" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">Semua Lokasi</SelectItem>
                <SelectItem v-for="w in visibleWarehouses" :key="w.id" :value="String(w.id)">
                  {{ w.name }}
                </SelectItem>
              </SelectContent>
            </Select>
          </template>
        </DataTableToolbar>
      </div>

      <div v-if="failedFetch" class="p-8 text-center space-y-3">
        <HugeiconsIcon :icon="Alert02Icon" class="size-8 text-destructive mx-auto" />
        <p class="text-sm font-medium">Gagal memuat data Stock Opname.</p>
        <Button type="button" variant="outline" size="sm" @click="refreshAll">Muat Ulang</Button>
      </div>

      <DataTable
        v-else
        :table="table"
        :loading="loading"
        empty-text="Belum ada sesi Stock Opname. Buat sesi baru untuk menghitung stok fisik pada Etalase Outlet maupun Gudang."
      />

      <div class="p-3 border-t">
        <DataTablePagination :table="table" :total="total" />
      </div>
    </div>

    <StockOpnameCreateDialog
      v-model:open="showCreateDialog"
      :options="options"
      @created="handleCreated"
    />

    <AlertDialog v-model:open="showConfirm">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {{ confirmAction === 'delete' ? 'Hapus Draft Stock Opname?' : 'Batalkan Sesi Stock Opname?' }}
          </AlertDialogTitle>
          <AlertDialogDescription>
            <template v-if="confirmAction === 'delete'">
              Draft <span class="font-medium">{{ selectedItem?.document_number }}</span> akan dihapus permanen.
            </template>
            <template v-else>
              Sesi <span class="font-medium">{{ selectedItem?.document_number }}</span> akan dibatalkan tanpa mengubah saldo stok.
            </template>
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div v-if="confirmAction === 'cancel'" class="space-y-1.5">
          <label class="text-xs font-medium">Alasan Pembatalan</label>
          <Input v-model="cancelReason" placeholder="Contoh: Salah pilih lokasi atau jadwal ditunda" />
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel :disabled="confirmLoading">Tutup</AlertDialogCancel>
          <Button
            type="button"
            :variant="confirmAction === 'delete' ? 'destructive' : 'default'"
            :disabled="confirmLoading"
            @click="runConfirm"
          >
            <Spinner v-if="confirmLoading" class="mr-2 size-4" />
            <HugeiconsIcon v-else :icon="CancelCircleIcon" class="mr-1.5 size-4" />
            {{ confirmAction === 'delete' ? 'Hapus Draft' : 'Ya, Batalkan' }}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
