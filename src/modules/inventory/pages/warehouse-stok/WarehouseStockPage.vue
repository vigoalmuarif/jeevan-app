<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import type { Table } from '@tanstack/vue-table'
import {
  Alert02Icon,
  ArrowDataTransferHorizontalIcon,
  Download04Icon,
  FilterHorizontalIcon,
  Layers01Icon,
  PackageIcon,
  PackageOutOfStockIcon,
  Store01Icon,
  TradeDownIcon,
  Wallet01Icon,
  WarehouseIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import DataTable from '@/components/data-table/DataTable.vue'
import DataTablePagination from '@/components/data-table/DataTablePagination.vue'
import DataTableToolbar from '@/components/data-table/DataTableToolbar.vue'
import { useDataTable } from '@/core/composables/useDataTable'
import { useStockLocationOptions } from '@/core/composables/useStockLocationOptions'
import { useAuthStore } from '@/core/stores/auth.store'
import type { DataTableFilterDef } from '@/core/types/data-table.types'
import type {
  WarehouseStockConsolidatedItem,
  WarehouseStockFilterOptions,
  WarehouseStockListItem,
  WarehouseStockSummary,
} from '@/core/types/warehouse-stock.types'
import { normalizeError } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { toast } from 'vue-sonner'
import { createConsolidatedStockColumns, createWarehouseStockColumns } from '../../config/warehouse-stock-columns'
import { warehouseStockService } from '../../services/warehouse-stock.service'
import QuickRestockDialog from './QuickRestockDialog.vue'
import WarehouseStockDetailDialog from './WarehouseStockDetailDialog.vue'
import WarehouseStockThresholdDialog from './WarehouseStockThresholdDialog.vue'

const route = useRoute()
const authStore = useAuthStore()

function readQueryString(keys: string[]): string | undefined {
  for (const key of keys) {
    const raw = route.query[key]
    const value = Array.isArray(raw) ? raw[0] : raw
    if (typeof value === 'string' && value.trim() !== '') {
      return value.trim()
    }
  }
  return undefined
}

const viewMode = ref<'per_warehouse' | 'consolidated'>('per_warehouse')
const includeUnstocked = ref(false)

const branchFilter = ref<string | undefined>(readQueryString(['filter[branch_id]', 'branch_id']))
const warehouseFilter = ref<string | undefined>(readQueryString(['filter[warehouse_id]', 'warehouse_id']))
const warehouseRoleFilter = ref<string | undefined>(readQueryString(['filter[warehouse_role]', 'warehouse_role']))
const productTypeFilter = ref<string | undefined>(readQueryString(['filter[product_type]', 'product_type']))
const categoryFilter = ref<string | undefined>(readQueryString(['filter[category_id]', 'category_id']))
const stockStatusFilter = ref<string | undefined>(readQueryString(['filter[stock_status]', 'stock_status']))

const filterOptions = ref<WarehouseStockFilterOptions>({ branches: [], warehouses: [], categories: [] })
const optionsLoading = ref(false)
const optionsFailed = ref(false)

const { hasPhysicalWarehouses } = useStockLocationOptions(
  () => filterOptions.value.warehouses,
  () => filterOptions.value.has_physical_warehouses,
)

const summary = ref<WarehouseStockSummary | null>(null)
const summaryLoading = ref(false)
const exporting = ref(false)

const selectedStock = ref<WarehouseStockListItem | null>(null)
const showDetailDialog = ref(false)
const showThresholdDialog = ref(false)
const showQuickRestockDialog = ref(false)

const canViewCost = computed(() =>
  authStore.hasRole('owner')
  || authStore.hasPermission('inventory.report')
  || (summary.value?.can_view_cost ?? false),
)
const canEditThreshold = computed(() =>
  authStore.hasRole('owner') || authStore.hasPermission('inventory.threshold.update'),
)
const canQuickRestock = computed(() =>
  authStore.hasRole('owner')
  || (
    authStore.hasPermission('inventory.transfer.create')
    && authStore.hasPermission('inventory.transfer.ship')
    && authStore.hasPermission('inventory.transfer.receive')
  ),
)

const PRODUCT_TYPE_LABELS: Record<string, string> = {
  product: 'Produk Jadi',
  raw_material: 'Bahan Baku',
  semi_finished: 'Setengah Jadi',
}

const WAREHOUSE_ROLE_LABELS: Record<string, string> = {
  pos_primary: 'Stok Outlet (POS)',
  backroom: 'Gudang Cabang',
  distribution_center: 'Gudang Pusat (DC)',
}

const STOCK_STATUS_LABELS: Record<string, string> = {
  in_stock: 'Aman / Tersedia',
  low_stock: 'Menipis',
  out_of_stock: 'Habis',
  negative: 'Negatif',
  overstock: 'Overstock',
  unstocked: 'Belum Pernah Masuk',
}

const filters: DataTableFilterDef[] = [
  {
    id: 'product_type',
    label: 'Jenis',
    value: productTypeFilter,
    format: value => PRODUCT_TYPE_LABELS[value] ?? value,
  },
  {
    id: 'warehouse_role',
    label: 'Peran Lokasi',
    value: warehouseRoleFilter,
    format: value => WAREHOUSE_ROLE_LABELS[value] ?? value,
  },
  {
    id: 'stock_status',
    label: 'Status',
    value: stockStatusFilter,
    format: value => STOCK_STATUS_LABELS[value] ?? value,
  },
  {
    id: 'category_id',
    label: 'Kategori',
    value: categoryFilter,
    format: value => filterOptions.value.categories?.find(c => String(c.id) === value)?.name ?? value,
  },
  {
    id: 'branch_id',
    label: 'Cabang',
    value: branchFilter,
    format: value => filterOptions.value.branches.find(branch => String(branch.id) === value)?.name ?? value,
  },
  {
    id: 'warehouse_id',
    label: 'Lokasi Gudang',
    value: warehouseFilter,
    format: value => filterOptions.value.warehouses.find(warehouse => String(warehouse.id) === value)?.name ?? value,
  },
]

const advancedFilterCount = computed(() => {
  let count = 0
  if (productTypeFilter.value) count += 1
  if (warehouseRoleFilter.value) count += 1
  if (categoryFilter.value) count += 1
  if (viewMode.value === 'per_warehouse' && includeUnstocked.value) count += 1
  return count
})

function resetAdvancedFilters() {
  productTypeFilter.value = undefined
  warehouseRoleFilter.value = undefined
  categoryFilter.value = undefined
  includeUnstocked.value = false
}

function hasSiblingInBranch(row: WarehouseStockListItem): boolean {
  const rowBranchIds = row.branches?.length
    ? row.branches.map(b => b.id)
    : (row.branch_id !== null ? [row.branch_id] : [])
  if (rowBranchIds.length === 0) return false

  return filterOptions.value.warehouses.some((w) => {
    if (w.id === row.warehouse_id) return false
    const wBranches = w.branch_ids?.length ? w.branch_ids : (w.branch_id !== null ? [w.branch_id] : [])
    return wBranches.some(id => rowBranchIds.includes(id))
  })
}

const hasMultiLocationBranch = computed(() => {
  return filterOptions.value.branches.some((b) => {
    if (branchFilter.value && String(b.id) !== branchFilter.value) return false
    const count = filterOptions.value.warehouses.filter((w) => {
      const ids = w.branch_ids?.length ? w.branch_ids : (w.branch_id !== null ? [w.branch_id] : [])
      return ids.includes(b.id)
    }).length
    return count >= 2
  })
})

function openStandaloneQuickRestock() {
  selectedStock.value = null
  showQuickRestockDialog.value = true
}

const perWarehouseColumns = computed(() => createWarehouseStockColumns({
  canViewCost: canViewCost.value,
  canEditThreshold: canEditThreshold.value,
  canQuickRestock: canQuickRestock.value,
  hasSiblingInBranch,
  onOpenDetail: (item) => {
    selectedStock.value = item
    showDetailDialog.value = true
  },
  onEditThreshold: (item) => {
    selectedStock.value = item
    showThresholdDialog.value = true
  },
  onQuickRestock: (item) => {
    selectedStock.value = item
    showQuickRestockDialog.value = true
  },
}))

const consolidatedColumns = computed(() => createConsolidatedStockColumns({
  canViewCost: canViewCost.value,
  onOpenWarehouseDetail: (warehouseStockId) => {
    selectedStock.value = { id: warehouseStockId } as WarehouseStockListItem
    showDetailDialog.value = true
  },
}))

const {
  table: perWarehouseTable,
  refetch: refetchPerWarehouse,
  loading: perWarehouseLoading,
  total: perWarehouseTotal,
  search,
  clearFilter,
  clearAllFilters,
  failedFetch: perWarehouseFailed,
} = useDataTable<WarehouseStockListItem>({
  endpoint: '/warehouse-stocks',
  columns: perWarehouseColumns,
  initialColumnVisibility: { last_mutated_at: false },
  filters,
  extraParams: computed(() => (includeUnstocked.value ? { include_unstocked: 1 } : {})),
})

const {
  table: consolidatedTable,
  refetch: refetchConsolidated,
  loading: consolidatedLoading,
  total: consolidatedTotal,
  search: consolidatedSearch,
  failedFetch: consolidatedFailed,
} = useDataTable<WarehouseStockConsolidatedItem>({
  endpoint: '/warehouse-stocks/consolidated',
  columns: consolidatedColumns,
  filters,
})

watch(search, (val) => {
  if (consolidatedSearch.value !== val) {
    consolidatedSearch.value = val
  }
})

const activeTable = computed<Table<unknown>>(() =>
  (viewMode.value === 'consolidated' ? consolidatedTable : perWarehouseTable) as Table<unknown>,
)
const activeLoading = computed(() => (viewMode.value === 'consolidated' ? consolidatedLoading.value : perWarehouseLoading.value))
const activeTotal = computed(() => (viewMode.value === 'consolidated' ? consolidatedTotal.value : perWarehouseTotal.value))
const activeFailed = computed(() => (viewMode.value === 'consolidated' ? consolidatedFailed.value : perWarehouseFailed.value))

const visibleWarehouses = computed(() => {
  const list = filterOptions.value.warehouses.filter((warehouse) => {
    if (!branchFilter.value) return true
    const ids = warehouse.branch_ids?.length
      ? warehouse.branch_ids.map(String)
      : (warehouse.branch_id !== null ? [String(warehouse.branch_id)] : [])
    return ids.includes(branchFilter.value)
  })
  return [...new Map(list.map(w => [w.id, w])).values()]
})

const numberFormat = new Intl.NumberFormat('id-ID')
const currencyFormat = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})
const formattedTotal = computed(() => numberFormat.format(activeTotal.value))

function handleBranchChange(value: unknown) {
  const nextBranch = typeof value === 'string' && value !== '' ? value : undefined
  branchFilter.value = nextBranch

  if (warehouseFilter.value && nextBranch) {
    const stillValid = filterOptions.value.warehouses.some((warehouse) => {
      if (String(warehouse.id) !== warehouseFilter.value) return false
      const ids = warehouse.branch_ids?.length
        ? warehouse.branch_ids.map(String)
        : (warehouse.branch_id !== null ? [String(warehouse.branch_id)] : [])
      return ids.includes(nextBranch)
    })
    if (!stillValid) {
      warehouseFilter.value = undefined
    }
  }
}

function handleClearAll() {
  clearAllFilters()
  includeUnstocked.value = false
}

function toggleStatusCard(status?: string) {
  if (!status || stockStatusFilter.value === status) {
    stockStatusFilter.value = undefined
    return
  }
  stockStatusFilter.value = status
}

function currentScopeFilters() {
  return {
    search: search.value || undefined,
    product_type: productTypeFilter.value,
    warehouse_role: warehouseRoleFilter.value,
    category_id: categoryFilter.value,
    branch_id: branchFilter.value,
    warehouse_id: warehouseFilter.value,
    stock_status: stockStatusFilter.value,
  }
}

async function loadSummary() {
  summaryLoading.value = true
  try {
    summary.value = await warehouseStockService.getSummary(currentScopeFilters())
  } catch {
    // Summary bersifat pendukung; jangan blokir daftar utama
  } finally {
    summaryLoading.value = false
  }
}

const refreshStocks = async () => {
  perWarehouseFailed.value = false
  consolidatedFailed.value = false
  await Promise.all([refetchPerWarehouse(), refetchConsolidated(), loadSummary()])
}

const loadFilterOptions = async () => {
  optionsLoading.value = true
  optionsFailed.value = false
  try {
    filterOptions.value = await warehouseStockService.getFilterOptions()
    if (!hasPhysicalWarehouses.value && warehouseRoleFilter.value) {
      warehouseRoleFilter.value = undefined
    }
  } catch (error) {
    optionsFailed.value = true
    toast.error(normalizeError(error).message)
  } finally {
    optionsLoading.value = false
  }
}

async function handleExportCsv() {
  exporting.value = true
  try {
    await warehouseStockService.exportCsv(currentScopeFilters())
    toast.success('Laporan stok berhasil diunduh.')
  } catch (error) {
    toast.error(normalizeError(error).message)
  } finally {
    exporting.value = false
  }
}

function handleDataMutated() {
  void refreshStocks()
}

watch(stockStatusFilter, (status) => {
  if (status === 'unstocked' && !includeUnstocked.value) {
    includeUnstocked.value = true
  }
})

watch(
  [productTypeFilter, warehouseRoleFilter, categoryFilter, branchFilter, warehouseFilter, search],
  () => {
    void loadSummary()
  },
)

onMounted(() => {
  void loadFilterOptions()
  void loadSummary()
})
</script>

<template>
  <main class="flex flex-col gap-6">
    <!-- Page Header -->
    <header class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div class="flex items-start gap-3.5">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary/10 text-primary shadow-2xs">
          <HugeiconsIcon :icon="WarehouseIcon" class="size-5" aria-hidden="true" />
        </div>
        <div class="flex flex-col gap-0.5">
          <h1 class="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Stok Produk
          </h1>
          <p class="text-sm text-muted-foreground">
            Pantau posisi stok outlet, gudang cabang, barang masuk, dan valuasi persediaan secara real-time.
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <!-- Segmented View Mode Switcher -->
        <div
          role="group"
          aria-label="Mode tampilan stok"
          class="inline-flex items-center rounded-lg border bg-muted/50 p-0.5"
        >
          <button
            type="button"
            :class="cn(
              'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-all cursor-pointer',
              viewMode === 'per_warehouse'
                ? 'bg-background text-foreground shadow-2xs'
                : 'text-muted-foreground hover:text-foreground',
            )"
            @click="viewMode = 'per_warehouse'"
          >
            <HugeiconsIcon :icon="Store01Icon" class="size-3.5" aria-hidden="true" />
            <span>Per Lokasi</span>
          </button>
          <button
            type="button"
            :class="cn(
              'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-all cursor-pointer',
              viewMode === 'consolidated'
                ? 'bg-background text-foreground shadow-2xs'
                : 'text-muted-foreground hover:text-foreground',
            )"
            @click="viewMode = 'consolidated'"
          >
            <HugeiconsIcon :icon="Layers01Icon" class="size-3.5" aria-hidden="true" />
            <span>Ringkasan</span>
          </button>
        </div>

        <Button
          variant="outline"
          size="sm"
          class="h-9 gap-1.5"
          :disabled="exporting || activeLoading"
          @click="handleExportCsv"
        >
          <HugeiconsIcon :icon="Download04Icon" class="size-4" aria-hidden="true" />
          <span>{{ exporting ? 'Mengekspor...' : 'Export CSV' }}</span>
        </Button>

        <Button
          v-if="canQuickRestock && hasMultiLocationBranch"
          variant="default"
          size="sm"
          class="h-9 gap-1.5 shadow-2xs"
          @click="openStandaloneQuickRestock"
        >
          <HugeiconsIcon :icon="ArrowDataTransferHorizontalIcon" class="size-4" aria-hidden="true" />
          <span>Isi Ulang Outlet</span>
        </Button>
      </div>
    </header>

    <!-- KPI Summary Strip -->
    <section
      aria-label="Ringkasan kesehatan stok"
      :class="cn('grid gap-3.5 sm:grid-cols-2', canViewCost ? 'xl:grid-cols-5' : 'lg:grid-cols-4')"
    >
      <button
        type="button"
        :class="cn(
          'group flex flex-col justify-between rounded-xl border bg-card p-4 text-left transition-all cursor-pointer hover:border-primary/40 hover:bg-accent/25',
          !stockStatusFilter && 'border-primary/40 ring-1 ring-primary/20',
        )"
        @click="toggleStatusCard(undefined)"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">
            {{ viewMode === 'consolidated' ? 'Total Varian' : 'Total Item Stok' }}
          </span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <HugeiconsIcon :icon="PackageIcon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {{ viewMode === 'consolidated'
              ? formattedTotal
              : (summary ? numberFormat.format(summary.total_records) : (summaryLoading ? '…' : formattedTotal)) }}
          </p>
          <p class="text-[11px] text-muted-foreground">
            Tampilkan semua baris
          </p>
        </div>
      </button>

      <div
        v-if="canViewCost"
        class="flex flex-col justify-between rounded-xl border bg-card p-4 text-left"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Nilai Persediaan</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <HugeiconsIcon :icon="Wallet01Icon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="truncate text-xl font-semibold tracking-tight text-foreground tabular-nums sm:text-2xl">
            {{ summary?.total_stock_value !== null && summary?.total_stock_value !== undefined
              ? currencyFormat.format(summary.total_stock_value)
              : (summaryLoading ? '…' : '—') }}
          </p>
          <p class="text-[11px] text-muted-foreground">
            Valuasi HPP rata-rata
          </p>
        </div>
      </div>

      <button
        type="button"
        :class="cn(
          'group flex flex-col justify-between rounded-xl border bg-card p-4 text-left transition-all cursor-pointer hover:border-amber-500/40 hover:bg-amber-500/5',
          stockStatusFilter === 'low_stock' && 'border-amber-500/60 bg-amber-500/5 ring-1 ring-amber-500/30',
        )"
        @click="toggleStatusCard('low_stock')"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Stok Menipis</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <HugeiconsIcon :icon="TradeDownIcon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="text-2xl font-semibold tracking-tight text-amber-600 tabular-nums dark:text-amber-400">
            {{ summary ? numberFormat.format(summary.low_stock_count) : (summaryLoading ? '…' : '0') }}
          </p>
          <p class="text-[11px] text-muted-foreground">
            Di bawah batas minimum
          </p>
        </div>
      </button>

      <button
        type="button"
        :class="cn(
          'group flex flex-col justify-between rounded-xl border bg-card p-4 text-left transition-all cursor-pointer hover:border-rose-500/40 hover:bg-rose-500/5',
          stockStatusFilter === 'out_of_stock' && 'border-rose-500/60 bg-rose-500/5 ring-1 ring-rose-500/30',
        )"
        @click="toggleStatusCard('out_of_stock')"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Stok Habis</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
            <HugeiconsIcon :icon="PackageOutOfStockIcon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="text-2xl font-semibold tracking-tight text-rose-600 tabular-nums dark:text-rose-400">
            {{ summary ? numberFormat.format(summary.out_of_stock_count) : (summaryLoading ? '…' : '0') }}
          </p>
          <p class="text-[11px] text-muted-foreground">
            Saldo 0 unit di lokasi
          </p>
        </div>
      </button>

      <button
        type="button"
        :class="cn(
          'group flex flex-col justify-between rounded-xl border bg-card p-4 text-left transition-all cursor-pointer hover:border-destructive/40 hover:bg-destructive/5',
          stockStatusFilter === 'negative' && 'border-destructive/60 bg-destructive/5 ring-1 ring-destructive/30',
        )"
        @click="toggleStatusCard('negative')"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Stok Negatif</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
            <HugeiconsIcon :icon="Alert02Icon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="text-2xl font-semibold tracking-tight text-destructive tabular-nums">
            {{ summary ? numberFormat.format(summary.negative_stock_count) : (summaryLoading ? '…' : '0') }}
          </p>
          <p class="text-[11px] text-muted-foreground">
            Perlu rekonsiliasi segera
          </p>
        </div>
      </button>
    </section>

    <!-- Main Data Workspace -->
    <section
      aria-label="Daftar stok produk"
      class="flex flex-col gap-4"
    >
      <DataTableToolbar
        v-model:search="search"
        :table="activeTable"
        :filters="filters"
        :on-clear-filter="clearFilter"
        :on-clear-all="handleClearAll"
        :refresh="refreshStocks"
        :loading="activeLoading || optionsLoading"
      >
        <template #filters>
          <Select
            :model-value="branchFilter"
            :disabled="optionsLoading || optionsFailed"
            @update:model-value="handleBranchChange"
          >
            <SelectTrigger class="h-8 w-[155px]" aria-label="Filter cabang">
              <SelectValue placeholder="Semua cabang" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem v-for="branch in filterOptions.branches" :key="branch.id" :value="String(branch.id)">
                  {{ branch.name }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>

          <Select v-model="warehouseFilter" :disabled="optionsLoading || optionsFailed">
            <SelectTrigger class="h-8 w-[165px]" aria-label="Filter gudang">
              <SelectValue placeholder="Semua lokasi" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem v-for="warehouse in visibleWarehouses" :key="warehouse.id" :value="String(warehouse.id)">
                  {{ warehouse.name }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>

          <Select v-model="stockStatusFilter">
            <SelectTrigger class="h-8 w-[140px]" aria-label="Filter status stok">
              <SelectValue placeholder="Semua status" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="in_stock">Aman / Tersedia</SelectItem>
                <SelectItem value="low_stock">Menipis</SelectItem>
                <SelectItem value="out_of_stock">Habis</SelectItem>
                <SelectItem value="negative">Negatif</SelectItem>
                <SelectItem value="overstock">Overstock</SelectItem>
                <SelectItem value="unstocked">Belum Pernah Masuk</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>

          <!-- Secondary Filters in Popover -->
          <Popover>
            <PopoverTrigger as-child>
              <Button variant="outline" size="sm" class="h-8 gap-1.5">
                <HugeiconsIcon :icon="FilterHorizontalIcon" class="size-3.5" aria-hidden="true" />
                <span>Filter Lanjutan</span>
                <Badge
                  v-if="advancedFilterCount > 0"
                  variant="secondary"
                  class="h-4 min-w-4 rounded-full px-1 text-[10px] tabular-nums"
                >
                  {{ advancedFilterCount }}
                </Badge>
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" class="w-80 p-4">
              <div class="flex flex-col gap-3.5">
                <div class="flex items-center justify-between">
                  <h2 class="text-xs font-semibold text-foreground">Filter Lanjutan</h2>
                  <Button
                    v-if="advancedFilterCount > 0"
                    variant="ghost"
                    size="sm"
                    class="h-6 px-2 text-[11px] text-muted-foreground"
                    @click="resetAdvancedFilters"
                  >
                    Reset
                  </Button>
                </div>

                <div class="flex flex-col gap-3">
                  <div class="flex flex-col gap-1.5">
                    <span class="text-xs font-medium text-muted-foreground">Jenis Item</span>
                    <Select v-model="productTypeFilter">
                      <SelectTrigger class="h-8 w-full" aria-label="Filter jenis item">
                        <SelectValue placeholder="Semua jenis item" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="product">Produk Jadi</SelectItem>
                          <SelectItem value="raw_material">Bahan Baku</SelectItem>
                          <SelectItem value="semi_finished">Setengah Jadi</SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>

                  <div v-if="hasPhysicalWarehouses" class="flex flex-col gap-1.5">
                    <span class="text-xs font-medium text-muted-foreground">Peran Lokasi</span>
                    <Select v-model="warehouseRoleFilter">
                      <SelectTrigger class="h-8 w-full" aria-label="Filter peran lokasi">
                        <SelectValue placeholder="Semua peran lokasi" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="pos_primary">Stok Outlet (POS)</SelectItem>
                          <SelectItem value="backroom">Gudang Cabang</SelectItem>
                          <SelectItem value="distribution_center">Gudang Pusat (DC)</SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>

                  <div
                    v-if="filterOptions.categories && filterOptions.categories.length > 0"
                    class="flex flex-col gap-1.5"
                  >
                    <span class="text-xs font-medium text-muted-foreground">Kategori</span>
                    <Select v-model="categoryFilter" :disabled="optionsLoading || optionsFailed">
                      <SelectTrigger class="h-8 w-full" aria-label="Filter kategori">
                        <SelectValue placeholder="Semua kategori" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem v-for="cat in filterOptions.categories" :key="cat.id" :value="String(cat.id)">
                            {{ cat.name }}
                          </SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <template v-if="viewMode === 'per_warehouse'">
                  <Separator />
                  <label class="flex items-start justify-between gap-3 cursor-pointer">
                    <div class="flex flex-col gap-0.5">
                      <span class="text-xs font-medium text-foreground">Tampilkan produk belum berstok</span>
                      <span class="text-[11px] leading-snug text-muted-foreground">
                        Sertakan produk katalog yang belum pernah memiliki mutasi masuk di lokasi terkait.
                      </span>
                    </div>
                    <Switch v-model="includeUnstocked" class="mt-0.5 shrink-0" />
                  </label>
                </template>
              </div>
            </PopoverContent>
          </Popover>
        </template>
      </DataTableToolbar>

      <Alert v-if="optionsFailed" variant="destructive">
        <HugeiconsIcon :icon="Alert02Icon" class="size-4" aria-hidden="true" />
        <AlertTitle>Filter cabang dan gudang gagal dimuat</AlertTitle>
        <AlertDescription class="flex flex-wrap items-center justify-between gap-3">
          <span>Coba muat ulang pilihan filter.</span>
          <Button variant="outline" size="sm" @click="loadFilterOptions">Coba lagi</Button>
        </AlertDescription>
      </Alert>

      <Alert v-if="activeFailed" variant="destructive">
        <HugeiconsIcon :icon="Alert02Icon" class="size-4" aria-hidden="true" />
        <AlertTitle>Daftar stok gagal dimuat</AlertTitle>
        <AlertDescription class="flex flex-wrap items-center justify-between gap-3">
          <span>Periksa koneksi lalu coba muat ulang data.</span>
          <Button variant="outline" size="sm" @click="refreshStocks">Coba lagi</Button>
        </AlertDescription>
      </Alert>

      <DataTable
        v-if="viewMode === 'per_warehouse'"
        :table="perWarehouseTable"
        :loading="perWarehouseLoading"
        empty-text="Belum ada stok yang cocok dengan pencarian atau filter ini."
      />
      <DataTable
        v-else
        :table="consolidatedTable"
        :loading="consolidatedLoading"
        empty-text="Belum ada ringkasan stok yang cocok dengan pencarian atau filter ini."
      />

      <DataTablePagination :table="activeTable" :total="activeTotal" />
    </section>

    <WarehouseStockDetailDialog
      v-model:open="showDetailDialog"
      :stock-item="selectedStock"
      :can-edit-threshold="canEditThreshold"
      :can-quick-restock="canQuickRestock && !!selectedStock && hasSiblingInBranch(selectedStock)"
      @edit-threshold="(item) => { selectedStock = item; showThresholdDialog = true }"
      @quick-restock="(item) => { selectedStock = item; showQuickRestockDialog = true }"
    />

    <WarehouseStockThresholdDialog
      v-model:open="showThresholdDialog"
      :stock-item="selectedStock"
      @saved="handleDataMutated"
    />

    <QuickRestockDialog
      v-model:open="showQuickRestockDialog"
      :stock-item="selectedStock"
      :all-warehouses="filterOptions.warehouses"
      :branches="filterOptions.branches"
      :default-branch-id="branchFilter"
      @completed="handleDataMutated"
    />
  </main>
</template>
