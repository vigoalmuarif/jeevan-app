<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { Alert02Icon, WarehouseIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import DataTable from '@/components/data-table/DataTable.vue'
import DataTablePagination from '@/components/data-table/DataTablePagination.vue'
import DataTableToolbar from '@/components/data-table/DataTableToolbar.vue'
import { useDataTable } from '@/core/composables/useDataTable'
import type { DataTableFilterDef } from '@/core/types/data-table.types'
import { normalizeError } from '@/lib/errors'
import { toast } from 'vue-sonner'
import { stockMutationColumns } from '../../config/stock-mutation-columns' 
import { stockMutationService } from '../../services/stock-mutation.service' 
import type { StockMutationFilterOptions } from '@/core/types/stock-mutation.types' 

const branchFilter = ref<string>()
const warehouseFilter = ref<string>()
const productTypeFilter = ref<string>()
const mutationTypeFilter = ref<string>()
const filterOptions = ref<StockMutationFilterOptions>({ branches: [], warehouses: [] })
const optionsLoading = ref(false)
const optionsFailed = ref(false)

const MUTATION_TYPE_LABELS: Record<string, string> = {
  recipe_out: 'Pemakaian Bahan Resep',
  recipe_void: 'Pengembalian Bahan Resep',
  sales_out: 'Penjualan POS',
  sales_void: 'Void Penjualan POS',
  purchase_receipt: 'Penerimaan Barang',
  adjustment_in: 'Penyesuaian Masuk',
  adjustment_out: 'Penyesuaian Keluar',
}

const filters: DataTableFilterDef[] = [
  {
    id: 'product_type',
    label: 'Jenis',
    value: productTypeFilter,
    format: value => (value === 'raw_material' ? 'Bahan Baku' : 'Produk Jadi'),
  },
  {
    id: 'mutation_type',
    label: 'Tipe',
    value: mutationTypeFilter,
    format: value => MUTATION_TYPE_LABELS[value] ?? value,
  },
  {
    id: 'branch_id',
    label: 'Cabang',
    value: branchFilter,
    format: value => filterOptions.value.branches.find(branch => String(branch.id) === value)?.name ?? value,
  },
  {
    id: 'warehouse_id',
    label: 'Gudang',
    value: warehouseFilter,
    format: value => filterOptions.value.warehouses.find(warehouse => String(warehouse.id) === value)?.name ?? value,
  },
]

const { table, refetch, loading, total, search, clearFilter, clearAllFilters, failedFetch } = useDataTable({
  endpoint: '/stock-mutations',
  columns: stockMutationColumns,
  filters,
})

const visibleWarehouses = computed(() => {
  const matching = filterOptions.value.warehouses.filter(
    warehouse => !branchFilter.value || String(warehouse.branch_id) === branchFilter.value,
  )
  return [...new Map(matching.map(warehouse => [warehouse.id, warehouse])).values()]
})
const formattedTotal = computed(() => new Intl.NumberFormat('id-ID').format(total.value))

watch(branchFilter, (branchId) => {
  if (warehouseFilter.value && !filterOptions.value.warehouses.some(warehouse =>
    String(warehouse.id) === warehouseFilter.value && (!branchId || String(warehouse.branch_id) === branchId),
  )) {
    warehouseFilter.value = undefined
  }
})

const refreshMutations = async () => {
  failedFetch.value = false
  await refetch()
}

const loadFilterOptions = async () => {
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

onMounted(loadFilterOptions)
</script>

<template>
  <main class="flex flex-col gap-6">
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div class="flex items-start gap-3">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <HugeiconsIcon :icon="WarehouseIcon" aria-hidden="true" />
        </div>
        <div class="flex flex-col gap-1">
          <h1 class="text-2xl font-semibold tracking-tight">Mutasi Stok</h1>
          <p class="text-sm text-muted-foreground">Lihat riwayat perubahan stok produk per cabang dan gudang.</p>
        </div>
      </div>
      <p class="text-sm text-muted-foreground" aria-live="polite">
        <span class="font-medium text-foreground">{{ formattedTotal }}</span> mutasi
      </p>
    </header>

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
          <Select v-model="productTypeFilter">
            <SelectTrigger class="h-8 w-[140px]" aria-label="Filter jenis item">
              <SelectValue placeholder="Semua jenis" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="product">Produk Jadi</SelectItem>
              <SelectItem value="raw_material">Bahan Baku</SelectItem>
            </SelectContent>
          </Select>
          <Select v-model="mutationTypeFilter">
            <SelectTrigger class="h-8 w-[180px]" aria-label="Filter tipe mutasi">
              <SelectValue placeholder="Semua tipe mutasi" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="recipe_out">Pemakaian Bahan Resep</SelectItem>
              <SelectItem value="recipe_void">Pengembalian Bahan Resep</SelectItem>
              <SelectItem value="sales_out">Penjualan POS</SelectItem>
              <SelectItem value="sales_void">Void Penjualan POS</SelectItem>
              <SelectItem value="purchase_receipt">Penerimaan Barang</SelectItem>
              <SelectItem value="adjustment_in">Penyesuaian Masuk</SelectItem>
              <SelectItem value="adjustment_out">Penyesuaian Keluar</SelectItem>
            </SelectContent>
          </Select>
          <Select v-model="branchFilter" :disabled="optionsLoading || optionsFailed">
            <SelectTrigger class="h-8 w-[170px]" aria-label="Filter cabang">
              <SelectValue placeholder="Semua cabang" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="branch in filterOptions.branches" :key="branch.id" :value="String(branch.id)">
                {{ branch.name }} ({{ branch.code }})
              </SelectItem>
            </SelectContent>
          </Select>
          <Select v-model="warehouseFilter" :disabled="optionsLoading || optionsFailed">
            <SelectTrigger class="h-8 w-[170px]" aria-label="Filter gudang">
              <SelectValue placeholder="Semua gudang" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="warehouse in visibleWarehouses" :key="`${warehouse.branch_id}-${warehouse.id}`" :value="String(warehouse.id)">
                {{ warehouse.name }} ({{ warehouse.code }})
              </SelectItem>
            </SelectContent>
          </Select>
        </template>
      </DataTableToolbar>

      <Alert v-if="optionsFailed" variant="destructive">
        <HugeiconsIcon :icon="Alert02Icon" aria-hidden="true" />
        <AlertTitle>Filter cabang dan gudang gagal dimuat</AlertTitle>
        <AlertDescription class="flex flex-wrap items-center justify-between gap-3">
          <span>Coba muat ulang pilihan filter.</span>
          <Button variant="outline" size="sm" @click="loadFilterOptions">Coba lagi</Button>
        </AlertDescription>
      </Alert>

      <Alert v-if="failedFetch" variant="destructive">
        <HugeiconsIcon :icon="Alert02Icon" aria-hidden="true" />
        <AlertTitle>Daftar mutasi gagal dimuat</AlertTitle>
        <AlertDescription class="flex flex-wrap items-center justify-between gap-3">
          <span>Periksa koneksi lalu coba muat ulang data.</span>
          <Button variant="outline" size="sm" @click="refreshMutations">Coba lagi</Button>
        </AlertDescription>
      </Alert>

      <DataTable :table="table" :loading="loading" empty-text="Belum ada mutasi yang cocok dengan pencarian atau filter ini." />
      <DataTablePagination :table="table" :total="total" />
    </section>
  </main>
</template>
