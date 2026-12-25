<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Alert02Icon, WarehouseIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { AlertTriangle, ArrowRightLeft, Boxes, Download, Layers, PackageX, Store, TrendingDown, Wallet } from '@lucide/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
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

// Sinkronkan search antara kedua mode tampilan
watch(search, (val) => {
  if (consolidatedSearch.value !== val) {
    consolidatedSearch.value = val
  }
})

const activeTable = computed(() => (viewMode.value === 'consolidated' ? consolidatedTable : perWarehouseTable))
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
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div class="flex items-start gap-3">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <HugeiconsIcon :icon="WarehouseIcon" aria-hidden="true" />
        </div>
        <div class="flex flex-col gap-1">
          <h1 class="text-2xl font-semibold tracking-tight">Stok Produk</h1>
          <p class="text-sm text-muted-foreground">
            Pantau saldo Stok Outlet (POS), Gudang Cabang, Gudang Pusat (DC), barang in-transit, PO terbuka, dan batas reorder.
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2.5">
        <Button
          v-if="canQuickRestock && hasMultiLocationBranch"
          variant="default"
          size="sm"
          class="h-8 gap-1.5"
          @click="openStandaloneQuickRestock"
        >
          <ArrowRightLeft class="size-3.5" /> Isi Ulang Outlet
        </Button>

        <div class="inline-flex items-center rounded-lg border bg-muted/40 p-0.5">
          <Button
            :variant="viewMode === 'per_warehouse' ? 'default' : 'ghost'"
            size="sm"
            class="h-7 px-2.5 text-xs gap-1.5"
            @click="viewMode = 'per_warehouse'"
          >
            <Store class="size-3.5" /> Per Lokasi
          </Button>
          <Button
            :variant="viewMode === 'consolidated' ? 'default' : 'ghost'"
            size="sm"
            class="h-7 px-2.5 text-xs gap-1.5"
            @click="viewMode = 'consolidated'"
          >
            <Layers class="size-3.5" /> Ringkasan Produk
          </Button>
        </div>

        <Button
          variant="outline"
          size="sm"
          class="h-8 gap-1.5"
          :disabled="exporting || activeLoading"
          @click="handleExportCsv"
        >
          <Download class="size-3.5" />
          {{ exporting ? 'Mengekspor...' : 'Export CSV' }}
        </Button>
      </div>
    </header>

    <!-- KPI Summary Cards -->
    <section
      aria-label="Ringkasan kesehatan stok"
      class="grid gap-3 sm:grid-cols-2"
      :class="canViewCost ? 'lg:grid-cols-5' : 'lg:grid-cols-4'"
    >
      <button
        type="button"
        class="rounded-xl border bg-card p-4 text-left transition hover:border-primary/50"
        :class="!stockStatusFilter ? 'ring-1 ring-primary/40 border-primary/50' : ''"
        @click="toggleStatusCard(undefined)"
      >
        <div class="flex items-center justify-between text-xs text-muted-foreground">
          <span>{{ viewMode === 'consolidated' ? 'Total Varian' : 'Total Baris Stok' }}</span>
          <Boxes class="size-4 text-primary" />
        </div>
        <p class="mt-2 text-2xl font-bold tabular-nums">
          {{ viewMode === 'consolidated'
            ? formattedTotal
            : (summary ? numberFormat.format(summary.total_records) : (summaryLoading ? '…' : formattedTotal)) }}
        </p>
        <p class="mt-0.5 text-[11px] text-muted-foreground">Klik untuk tampilkan semua</p>
      </button>

      <div
        v-if="canViewCost"
        class="rounded-xl border bg-card p-4 text-left"
      >
        <div class="flex items-center justify-between text-xs text-muted-foreground">
          <span>Total Nilai Persediaan</span>
          <Wallet class="size-4 text-emerald-600" />
        </div>
        <p class="mt-2 text-xl font-bold tabular-nums text-foreground truncate">
          {{ summary?.total_stock_value !== null && summary?.total_stock_value !== undefined
            ? currencyFormat.format(summary.total_stock_value)
            : (summaryLoading ? '…' : '—') }}
        </p>
        <p class="mt-0.5 text-[11px] text-muted-foreground">Valuasi HPP Moving Average</p>
      </div>

      <button
        type="button"
        class="rounded-xl border bg-card p-4 text-left transition hover:border-amber-400/70"
        :class="stockStatusFilter === 'low_stock' ? 'ring-1 ring-amber-500 border-amber-500 bg-amber-500/5' : ''"
        @click="toggleStatusCard('low_stock')"
      >
        <div class="flex items-center justify-between text-xs text-muted-foreground">
          <span>Stok Menipis</span>
          <TrendingDown class="size-4 text-amber-600" />
        </div>
        <p class="mt-2 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
          {{ summary ? numberFormat.format(summary.low_stock_count) : (summaryLoading ? '…' : '0') }}
        </p>
        <p class="mt-0.5 text-[11px] text-muted-foreground">Di bawah batas minimum</p>
      </button>

      <button
        type="button"
        class="rounded-xl border bg-card p-4 text-left transition hover:border-rose-400/70"
        :class="stockStatusFilter === 'out_of_stock' ? 'ring-1 ring-rose-500 border-rose-500 bg-rose-500/5' : ''"
        @click="toggleStatusCard('out_of_stock')"
      >
        <div class="flex items-center justify-between text-xs text-muted-foreground">
          <span>Stok Habis</span>
          <PackageX class="size-4 text-rose-600" />
        </div>
        <p class="mt-2 text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
          {{ summary ? numberFormat.format(summary.out_of_stock_count) : (summaryLoading ? '…' : '0') }}
        </p>
        <p class="mt-0.5 text-[11px] text-muted-foreground">Saldo 0 unit di lokasi</p>
      </button>

      <button
        type="button"
        class="rounded-xl border bg-card p-4 text-left transition hover:border-destructive/70"
        :class="stockStatusFilter === 'negative' ? 'ring-1 ring-destructive border-destructive bg-destructive/5' : ''"
        @click="toggleStatusCard('negative')"
      >
        <div class="flex items-center justify-between text-xs text-muted-foreground">
          <span>Stok Negatif</span>
          <AlertTriangle class="size-4 text-destructive" />
        </div>
        <p class="mt-2 text-2xl font-bold tabular-nums text-destructive">
          {{ summary ? numberFormat.format(summary.negative_stock_count) : (summaryLoading ? '…' : '0') }}
        </p>
        <p class="mt-0.5 text-[11px] text-muted-foreground">Perlu rekonsiliasi segera</p>
      </button>
    </section>

    <section aria-label="Daftar stok produk" class="flex flex-col gap-4">
      <DataTableToolbar
        v-model:search="search"
        :table="activeTable"
        :filters="filters"
        :on-clear-filter="clearFilter"
        :on-clear-all="clearAllFilters"
        :refresh="refreshStocks"
        :loading="activeLoading || optionsLoading"
      >
        <template #filters>
          <Select v-model="productTypeFilter">
            <SelectTrigger class="h-8 w-[140px]" aria-label="Filter jenis item">
              <SelectValue placeholder="Semua jenis" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="product">Produk Jadi</SelectItem>
              <SelectItem value="raw_material">Bahan Baku</SelectItem>
              <SelectItem value="semi_finished">Setengah Jadi</SelectItem>
            </SelectContent>
          </Select>

          <Select v-if="hasPhysicalWarehouses" v-model="warehouseRoleFilter">
            <SelectTrigger class="h-8 w-[165px]" aria-label="Filter peran lokasi">
              <SelectValue placeholder="Semua peran lokasi" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="pos_primary">Stok Outlet (POS)</SelectItem>
              <SelectItem value="backroom">Gudang Cabang</SelectItem>
              <SelectItem value="distribution_center">Gudang Pusat (DC)</SelectItem>
            </SelectContent>
          </Select>

          <Select v-model="stockStatusFilter">
            <SelectTrigger class="h-8 w-[140px]" aria-label="Filter status stok">
              <SelectValue placeholder="Semua status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="in_stock">Aman / Tersedia</SelectItem>
              <SelectItem value="low_stock">Menipis</SelectItem>
              <SelectItem value="out_of_stock">Habis</SelectItem>
              <SelectItem value="negative">Negatif</SelectItem>
              <SelectItem value="overstock">Overstock</SelectItem>
              <SelectItem value="unstocked">Belum Pernah Masuk</SelectItem>
            </SelectContent>
          </Select>

          <Select
            v-if="filterOptions.categories && filterOptions.categories.length > 0"
            v-model="categoryFilter"
            :disabled="optionsLoading || optionsFailed"
          >
            <SelectTrigger class="h-8 w-[155px]" aria-label="Filter kategori">
              <SelectValue placeholder="Semua kategori" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="cat in filterOptions.categories" :key="cat.id" :value="String(cat.id)">
                {{ cat.name }}
              </SelectItem>
            </SelectContent>
          </Select>

          <Select
            :model-value="branchFilter"
            :disabled="optionsLoading || optionsFailed"
            @update:model-value="handleBranchChange"
          >
            <SelectTrigger class="h-8 w-[160px]" aria-label="Filter cabang">
              <SelectValue placeholder="Semua cabang" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="branch in filterOptions.branches" :key="branch.id" :value="String(branch.id)">
                {{ branch.name }} ({{ branch.code }})
              </SelectItem>
            </SelectContent>
          </Select>

          <Select v-model="warehouseFilter" :disabled="optionsLoading || optionsFailed">
            <SelectTrigger class="h-8 w-[175px]" aria-label="Filter gudang">
              <SelectValue placeholder="Semua lokasi" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="warehouse in visibleWarehouses" :key="warehouse.id" :value="String(warehouse.id)">
                {{ warehouse.name }} ({{ warehouse.code }})
              </SelectItem>
            </SelectContent>
          </Select>
        </template>
      </DataTableToolbar>

      <div
        v-if="viewMode === 'per_warehouse'"
        class="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/25 px-3.5 py-2 text-xs text-muted-foreground"
      >
        <label class="flex items-center gap-2.5 cursor-pointer text-foreground font-medium">
          <Switch v-model="includeUnstocked" />
          <span>Tampilkan produk katalog belum berstok</span>
        </label>
        <span>
          Menampilkan produk yang sudah di-assign ke cabang/lokasi namun belum pernah memiliki mutasi masuk (tanpa membuat baris kosong di database).
        </span>
      </div>

      <Alert v-if="optionsFailed" variant="destructive">
        <HugeiconsIcon :icon="Alert02Icon" aria-hidden="true" />
        <AlertTitle>Filter cabang dan gudang gagal dimuat</AlertTitle>
        <AlertDescription class="flex flex-wrap items-center justify-between gap-3">
          <span>Coba muat ulang pilihan filter.</span>
          <Button variant="outline" size="sm" @click="loadFilterOptions">Coba lagi</Button>
        </AlertDescription>
      </Alert>

      <Alert v-if="activeFailed" variant="destructive">
        <HugeiconsIcon :icon="Alert02Icon" aria-hidden="true" />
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
