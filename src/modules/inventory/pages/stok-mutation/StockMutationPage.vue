<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { FlexRender } from '@tanstack/vue-table'
import {
  Activity,
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  History,
  Inbox,
  Scale,
} from '@lucide/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { DateRangePicker, type DateRangePreset } from '@/components/ui/date-picker'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import DataTablePagination from '@/components/data-table/DataTablePagination.vue'
import DataTableToolbar from '@/components/data-table/DataTableToolbar.vue'
import { useDataTable } from '@/core/composables/useDataTable'
import type { DataTableFilterDef } from '@/core/types/data-table.types'
import type {
  StockMutationFilterOptions,
  StockMutationListItem,
  StockMutationSummary,
} from '@/core/types/stock-mutation.types'
import { normalizeError } from '@/lib/errors'
import { toast } from 'vue-sonner'
import { formatMutationType } from '../../config/mutation-type-meta'
import { createStockMutationColumns } from '../../config/stock-mutation-columns'
import { WAREHOUSE_ROLE_META } from '../../config/warehouse-stock-columns'
import { stockMutationService } from '../../services/stock-mutation.service'
import StockMutationDetailDialog from './StockMutationDetailDialog.vue'

const router = useRouter()

// Filters untuk Log Mutasi Stok
const branchFilter = ref<string>()
const warehouseRoleFilter = ref<string>()
const warehouseFilter = ref<string>()
const productTypeFilter = ref<string>()
const mutationTypeFilter = ref<string>()
const directionFilter = ref<string>()
const dateFromFilter = ref<string>()
const dateToFilter = ref<string>()

const filterOptions = ref<StockMutationFilterOptions>({
  branches: [],
  warehouses: [],
  mutation_types: [],
  can_view_cost: false,
  merchant_timezone: 'Asia/Jakarta',
})
const optionsLoading = ref(false)
const optionsFailed = ref(false)
const exporting = ref(false)

const summaryLoading = ref(false)
const summary = ref<StockMutationSummary | null>(null)

const detailOpen = ref(false)
const selectedMutation = ref<StockMutationListItem | null>(null)

const qtyFmt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })
const intFmt = new Intl.NumberFormat('id-ID')
const currencyFmt = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})

const PRODUCT_TYPE_LABELS: Record<string, string> = {
  product: 'Produk Jadi',
  semi_finished: 'Barang Setengah Jadi',
  raw_material: 'Bahan Baku',
}

const DIRECTION_LABELS: Record<string, string> = {
  in: 'Masuk (+)',
  out: 'Keluar (-)',
}

function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const logDatePresets = computed<DateRangePreset[]>(() => {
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
  {
    id: 'date_from',
    label: 'Dari',
    value: dateFromFilter,
    format: value => value,
  },
  {
    id: 'date_to',
    label: 'Sampai',
    value: dateToFilter,
    format: value => value,
  },
  {
    id: 'direction',
    label: 'Arah',
    value: directionFilter,
    format: value => DIRECTION_LABELS[value] ?? value,
  },
  {
    id: 'mutation_type',
    label: 'Aktivitas',
    value: mutationTypeFilter,
    format: value => formatMutationType(value),
  },
  {
    id: 'product_type',
    label: 'Jenis',
    value: productTypeFilter,
    format: value => PRODUCT_TYPE_LABELS[value] ?? value,
  },
  {
    id: 'branch_id',
    label: 'Cabang',
    value: branchFilter,
    format: value => filterOptions.value.branches.find(branch => String(branch.id) === value)?.name ?? value,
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
    format: value => filterOptions.value.warehouses.find(warehouse => String(warehouse.id) === value)?.name ?? value,
  },
]

const columns = computed(() =>
  createStockMutationColumns({
    canViewCost: filterOptions.value.can_view_cost,
    onOpenDetail: (row) => {
      selectedMutation.value = row
      detailOpen.value = true
    },
    onOpenStockCard: (row) => {
      jumpToStockCard(row)
    },
  }),
)

const { table, refetch, loading, total, search, clearFilter, clearAllFilters, failedFetch } = useDataTable({
  endpoint: '/stock-mutations',
  columns,
  filters,
})

const groupedMutationTypes = computed(() => {
  const groups = new Map<string, Array<{ value: string; label: string }>>()
  for (const opt of filterOptions.value.mutation_types) {
    const existing = groups.get(opt.group) ?? []
    existing.push({ value: opt.value, label: opt.label })
    groups.set(opt.group, existing)
  }
  return [...groups.entries()].map(([group, items]) => ({ group, items }))
})

const visibleWarehouses = computed(() => {
  const matching = filterOptions.value.warehouses.filter((warehouse) => {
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

function buildActiveFilterParams(): Record<string, string> {
  const params: Record<string, string> = {}
  if (search.value.trim()) params['filter[search]'] = search.value.trim()
  if (branchFilter.value) params['filter[branch_id]'] = branchFilter.value
  if (warehouseRoleFilter.value) params['filter[warehouse_role]'] = warehouseRoleFilter.value
  if (warehouseFilter.value) params['filter[warehouse_id]'] = warehouseFilter.value
  if (productTypeFilter.value) params['filter[product_type]'] = productTypeFilter.value
  if (mutationTypeFilter.value) params['filter[mutation_type]'] = mutationTypeFilter.value
  if (directionFilter.value) params['filter[direction]'] = directionFilter.value
  if (dateFromFilter.value) params['filter[date_from]'] = dateFromFilter.value
  if (dateToFilter.value) params['filter[date_to]'] = dateToFilter.value
  return params
}

async function loadSummary() {
  summaryLoading.value = true
  try {
    summary.value = await stockMutationService.getSummary(buildActiveFilterParams())
  } catch {
    // Non-blocking
  } finally {
    summaryLoading.value = false
  }
}

async function loadFilterOptions() {
  optionsLoading.value = true
  optionsFailed.value = false
  try {
    filterOptions.value = await stockMutationService.getFilterOptions()
  } catch (error) {
    optionsFailed.value = true
    toast.error(normalizeError(error).message)
  } finally {
    optionsLoading.value = false
  }
}

async function refreshMutations() {
  failedFetch.value = false
  await Promise.all([refetch(), loadSummary()])
}

async function handleExportLogCsv() {
  exporting.value = true
  try {
    await stockMutationService.exportCsv(buildActiveFilterParams())
    toast.success('Log Mutasi Stok berhasil diunduh dalam format CSV.')
  } catch (error) {
    toast.error(normalizeError(error).message)
  } finally {
    exporting.value = false
  }
}

function jumpToStockCard(item: StockMutationListItem) {
  void router.push({
    name: 'inventory.stock-card.index',
    query: {
      warehouse_id: String(item.warehouse_id),
      product_variant_id: String(item.product_variant_id),
    },
  })
}

let summaryTimer: ReturnType<typeof setTimeout> | null = null
function scheduleSummaryRefresh() {
  if (summaryTimer) clearTimeout(summaryTimer)
  summaryTimer = setTimeout(() => {
    void loadSummary()
  }, 250)
}

watch(branchFilter, (branchId) => {
  if (warehouseFilter.value && !filterOptions.value.warehouses.some((warehouse) => {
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
  [
    search,
    branchFilter,
    warehouseRoleFilter,
    warehouseFilter,
    productTypeFilter,
    mutationTypeFilter,
    directionFilter,
    dateFromFilter,
    dateToFilter,
  ],
  () => {
    scheduleSummaryRefresh()
  },
)

onMounted(() => {
  void loadFilterOptions()
  void loadSummary()
})
</script>

<template>
  <main class="flex flex-col gap-6">
    <!-- Header Halaman -->
    <header class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div class="flex items-start gap-3.5">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary/10 text-primary">
          <History class="size-5" aria-hidden="true" />
        </div>
        <div class="space-y-0.5">
          <h1 class="text-2xl font-semibold tracking-tight text-foreground">Mutasi Stok</h1>
          <p class="text-sm text-muted-foreground">
            Riwayat seluruh pergerakan masuk dan keluar stok produk lintas cabang dan gudang.
          </p>
        </div>
      </div>

      <div class="flex items-center gap-3">
        <span class="text-xs text-muted-foreground tabular-nums" aria-live="polite">
          <strong class="font-semibold text-foreground">{{ formattedTotal }}</strong> catatan
        </span>
        <Button
          variant="outline"
          size="sm"
          class="h-9 gap-1.5"
          :disabled="exporting || loading"
          @click="handleExportLogCsv"
        >
          <Download class="size-4" />
          {{ exporting ? 'Mengunduh...' : 'Export CSV' }}
        </Button>
      </div>
    </header>

    <!-- KPI Summary Strip -->
    <section aria-label="Ringkasan mutasi stok" class="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">Total Mutasi</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-muted/70 text-muted-foreground">
            <Activity class="size-4" />
          </span>
        </div>
        <p class="mt-2.5 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
          {{ summary ? intFmt.format(summary.total_mutations) : (summaryLoading ? '…' : '0') }}
        </p>
        <p class="mt-1 text-xs text-muted-foreground tabular-nums">
          {{ summary ? `${intFmt.format(summary.in_count)} masuk · ${intFmt.format(summary.out_count)} keluar` : 'Sesuai filter aktif' }}
        </p>
      </div>

      <div class="rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">Total Qty Masuk</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <ArrowDownLeft class="size-4" />
          </span>
        </div>
        <p class="mt-2.5 text-2xl font-semibold tracking-tight tabular-nums text-emerald-600 dark:text-emerald-400">
          +{{ summary ? qtyFmt.format(summary.total_in_qty) : (summaryLoading ? '…' : '0') }}
        </p>
        <p v-if="summary?.can_view_cost && summary.total_in_value !== null" class="mt-1 text-xs text-muted-foreground tabular-nums">
          Nilai +{{ currencyFmt.format(summary.total_in_value) }}
        </p>
        <p v-else class="mt-1 text-xs text-muted-foreground">Total unit bertambah</p>
      </div>

      <div class="rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">Total Qty Keluar</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
            <ArrowUpRight class="size-4" />
          </span>
        </div>
        <p class="mt-2.5 text-2xl font-semibold tracking-tight tabular-nums text-rose-600 dark:text-rose-400">
          -{{ summary ? qtyFmt.format(summary.total_out_qty) : (summaryLoading ? '…' : '0') }}
        </p>
        <p v-if="summary?.can_view_cost && summary.total_out_value !== null" class="mt-1 text-xs text-muted-foreground tabular-nums">
          Nilai -{{ currencyFmt.format(summary.total_out_value) }}
        </p>
        <p v-else class="mt-1 text-xs text-muted-foreground">Total unit berkurang</p>
      </div>

      <div class="rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">Net Perubahan</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Scale class="size-4" />
          </span>
        </div>
        <p
          class="mt-2.5 text-2xl font-semibold tracking-tight tabular-nums"
          :class="(summary?.net_qty ?? 0) >= 0 ? 'text-primary' : 'text-rose-600 dark:text-rose-400'"
        >
          {{ summary ? `${summary.net_qty > 0 ? '+' : ''}${qtyFmt.format(summary.net_qty)}` : (summaryLoading ? '…' : '0') }}
        </p>
        <p v-if="summary?.can_view_cost && summary.net_value !== null" class="mt-1 text-xs text-muted-foreground tabular-nums">
          Nilai {{ summary.net_value > 0 ? '+' : '' }}{{ currencyFmt.format(summary.net_value) }}
        </p>
        <p v-else class="mt-1 text-xs text-muted-foreground">Selisih Masuk − Keluar</p>
      </div>
    </section>

    <!-- Area Data Table -->
    <section aria-label="Daftar mutasi stok" class="flex flex-col gap-4">
      <DataTableToolbar
        v-model:search="search"
        :table="table"
        :filters="filters"
        :on-clear-filter="clearFilter"
        :on-clear-all="clearAllFilters"
        :refresh="refreshMutations"
        :loading="loading || optionsLoading"
      >
        <template #filters>
          <DateRangePicker
            v-model:date-from="dateFromFilter"
            v-model:date-to="dateToFilter"
            placeholder="Rentang tanggal"
            :presets="logDatePresets"
            class="h-8 w-full md:w-[230px]"
          />

          <Select v-model="directionFilter">
            <SelectTrigger class="h-8 w-full md:w-[130px]" aria-label="Filter arah mutasi">
              <SelectValue placeholder="Semua arah" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="in">Masuk (+)</SelectItem>
              <SelectItem value="out">Keluar (-)</SelectItem>
            </SelectContent>
          </Select>

          <Select v-model="mutationTypeFilter">
            <SelectTrigger class="h-8 w-full md:w-[190px]" aria-label="Filter tipe mutasi">
              <SelectValue placeholder="Semua aktivitas" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup v-for="grp in groupedMutationTypes" :key="grp.group">
                <SelectLabel class="text-[11px] text-muted-foreground">{{ grp.group }}</SelectLabel>
                <SelectItem v-for="opt in grp.items" :key="opt.value" :value="opt.value">
                  {{ opt.label }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>

          <Select v-model="productTypeFilter">
            <SelectTrigger class="h-8 w-full md:w-[155px]" aria-label="Filter jenis item">
              <SelectValue placeholder="Semua jenis" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="product">Produk Jadi</SelectItem>
              <SelectItem value="semi_finished">Barang Setengah Jadi</SelectItem>
              <SelectItem value="raw_material">Bahan Baku</SelectItem>
            </SelectContent>
          </Select>

          <Select v-model="branchFilter" :disabled="optionsLoading || optionsFailed">
            <SelectTrigger class="h-8 w-full md:w-[165px]" aria-label="Filter cabang">
              <SelectValue placeholder="Semua cabang" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="branch in filterOptions.branches" :key="branch.id" :value="String(branch.id)">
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
        <AlertTitle>Filter cabang dan gudang gagal dimuat</AlertTitle>
        <AlertDescription class="flex flex-wrap items-center justify-between gap-3">
          <span>Coba muat ulang pilihan filter.</span>
          <Button variant="outline" size="sm" @click="loadFilterOptions">Coba lagi</Button>
        </AlertDescription>
      </Alert>

      <Alert v-if="failedFetch" variant="destructive">
        <AlertCircle class="size-4" />
        <AlertTitle>Daftar mutasi gagal dimuat</AlertTitle>
        <AlertDescription class="flex flex-wrap items-center justify-between gap-3">
          <span>Periksa koneksi lalu coba muat ulang data.</span>
          <Button variant="outline" size="sm" @click="refreshMutations">Coba lagi</Button>
        </AlertDescription>
      </Alert>

      <!-- Tabel Mutasi Stok Clean & Modern -->
      <div class="w-full min-w-0 overflow-hidden rounded-xl border border-border/70 bg-card shadow-2xs">
        <div class="overflow-x-auto">
          <Table class="w-full">
            <TableHeader>
              <TableRow
                v-for="headerGroup in table.getHeaderGroups()"
                :key="headerGroup.id"
                class="border-b border-border/70 bg-muted/35 hover:bg-muted/35"
              >
                <TableHead
                  v-for="header in headerGroup.headers"
                  :key="header.id"
                  class="h-11 px-4 whitespace-nowrap"
                  :class="header.column.columnDef.meta?.align === 'right'
                    ? 'text-right'
                    : header.column.columnDef.meta?.align === 'center'
                      ? 'text-center'
                      : 'text-left'"
                >
                  <FlexRender
                    v-if="!header.isPlaceholder"
                    :render="header.column.columnDef.header"
                    :props="header.getContext()"
                  />
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody class="divide-y divide-border/50">
              <template v-if="loading">
                <TableRow v-for="i in 6" :key="`skeleton-${i}`" class="hover:bg-transparent">
                  <TableCell v-for="col in table.getVisibleLeafColumns()" :key="col.id" class="px-4 py-3.5">
                    <Skeleton class="h-4 w-full rounded-md" />
                  </TableCell>
                </TableRow>
              </template>

              <template v-else-if="table.getRowModel().rows.length > 0">
                <TableRow
                  v-for="row in table.getRowModel().rows"
                  :key="row.id"
                  class="hover:bg-muted/30 transition-colors"
                >
                  <TableCell
                    v-for="cell in row.getVisibleCells()"
                    :key="cell.id"
                    class="px-4 py-3.5 align-middle"
                  >
                    <FlexRender
                      :render="cell.column.columnDef.cell"
                      :props="cell.getContext()"
                    />
                  </TableCell>
                </TableRow>
              </template>

              <TableRow v-else class="hover:bg-transparent">
                <TableCell :colspan="table.getVisibleLeafColumns().length" class="py-16 text-center">
                  <div class="flex flex-col items-center gap-2">
                    <div class="flex size-11 items-center justify-center rounded-2xl bg-muted/60 text-muted-foreground">
                      <Inbox class="size-5" />
                    </div>
                    <p class="text-sm font-medium text-foreground">Belum ada catatan mutasi stok</p>
                    <p class="text-xs text-muted-foreground max-w-sm">
                      Belum ada mutasi yang cocok dengan pencarian atau filter periode yang dipilih.
                    </p>
                  </div>
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </div>

      <DataTablePagination :table="table" :total="total" />
    </section>

    <!-- Dialog Detail Mutasi -->
    <StockMutationDetailDialog
      v-model:open="detailOpen"
      :mutation-item="selectedMutation"
      @open-stock-card="jumpToStockCard"
    />
  </main>
</template>
