<script setup lang="ts">
import { computed, ref } from 'vue'
import { useDataTable } from '@/core/composables/useDataTable'
import { useCan } from '@/core/composables/useCan'
import type { DataTableFilterDef } from '@/core/types/data-table.types'
import type { Product } from '@/core/types/product.types'
import { productColumns } from '../../config/product-columns'
import { productService } from '../../services/product.service'
import { normalizeError } from '@/lib/errors'
import { toast } from 'vue-sonner'
import { FlaskConical, Plus } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Spinner } from '@/components/ui/spinner'
import DataTableToolbar from '@/components/data-table/DataTableToolbar.vue'
import DataTable from '@/components/data-table/DataTable.vue'
import DataTablePagination from '@/components/data-table/DataTablePagination.vue'
import ProductDetailDialog from '../product/ProductDetailDialog.vue'
import RawMaterialFormDialog from './RawMaterialFormDialog.vue'

const { can } = useCan()

const statusFilter = ref<string>()
const selectedProduct = ref<Product>()
const selectedProductForDetail = ref<Product>()
const editingProduct = ref<Product | null>(null)
const showFormDialog = ref(false)
const showDetail = ref(false)
const showArchive = ref(false)
const savingArchive = ref(false)

const filters: DataTableFilterDef[] = [
  {
    id: 'is_active',
    label: 'Status',
    value: statusFilter,
    format: (value) => (value === '1' ? 'Aktif' : 'Nonaktif'),
  },
]

const columns = productColumns({
  onDetail: (product) => {
    selectedProductForDetail.value = product
    showDetail.value = true
  },
  onEdit: (product) => {
    if (!can('product.update')) return toast.warning('Anda tidak memiliki akses untuk mengubah bahan baku.')
    editingProduct.value = product
    showFormDialog.value = true
  },
  onDelete: (product) => {
    if (!can('product.delete')) return toast.warning('Anda tidak memiliki akses untuk mengarsipkan bahan baku.')
    selectedProduct.value = product
    showArchive.value = true
  },
})

const { table, refetch, loading, total, search, clearFilter, clearAllFilters, failedFetch } = useDataTable<Product>({
  endpoint: '/products?filter[type]=raw_material',
  columns,
  filters,
})

const formattedTotal = computed(() => new Intl.NumberFormat('id-ID').format(total.value))

function openCreateRawMaterial() {
  if (!can('product.create')) return toast.warning('Anda tidak memiliki akses untuk menambah bahan baku.')
  editingProduct.value = null
  showFormDialog.value = true
}

async function archiveProduct() {
  if (!selectedProduct.value) return
  savingArchive.value = true
  try {
    await productService.delete(selectedProduct.value.id)
    toast.success(`Bahan baku ${selectedProduct.value.name} berhasil diarsipkan.`)
    showArchive.value = false
    selectedProduct.value = undefined
    refetch()
  } catch (error) {
    toast.error(normalizeError(error).message)
  } finally {
    savingArchive.value = false
  }
}
</script>

<template>
  <main class="flex flex-col gap-6">
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div class="flex items-start gap-3">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <FlaskConical class="size-5" aria-hidden="true" />
        </div>
        <div class="flex flex-col gap-1">
          <h1 class="text-2xl font-semibold tracking-tight">Bahan Baku</h1>
          <p class="text-sm text-muted-foreground">
            Kelola bahan penyusun resep, satuan konversi (kg/g, liter/ml), HPP standar, dan stok minimum.
          </p>
        </div>
      </div>

      <div class="flex items-center justify-between gap-3 sm:justify-end">
        <p class="text-sm text-muted-foreground tabular-nums" aria-live="polite">
          <span class="font-medium text-foreground">{{ formattedTotal }}</span> bahan baku
        </p>
        <Button v-if="can('product.create')" @click="openCreateRawMaterial">
          <Plus data-icon="inline-start" />
          <span>Bahan Baku Baru</span>
        </Button>
      </div>
    </header>

    <DataTableToolbar
      v-model:search="search"
      :table="table"
      :filters="filters"
      :on-clear-filter="clearFilter"
      :on-clear-all="clearAllFilters"
      :refresh="refetch"
      :loading="loading"
    >
      <template #filters>
        <Select v-model="statusFilter">
          <SelectTrigger class="h-8 w-[130px]">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="1">Aktif</SelectItem>
              <SelectItem value="0">Nonaktif</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
      </template>
    </DataTableToolbar>

    <div v-if="failedFetch" class="rounded-lg border border-destructive/30 bg-destructive/5 p-5 text-sm">
      <p class="font-medium">Daftar bahan baku gagal dimuat.</p>
      <p class="mt-1 text-muted-foreground">Periksa koneksi atau hak akses, lalu coba lagi.</p>
      <Button class="mt-3" variant="outline" size="sm" @click="refetch">Coba lagi</Button>
    </div>
    <DataTable v-else :table="table" :loading="loading" />
    <DataTablePagination :table="table" :total="total" />

    <RawMaterialFormDialog
      v-model:open="showFormDialog"
      :product="editingProduct"
      @saved="refetch"
    />

    <ProductDetailDialog v-model:open="showDetail" :product="selectedProductForDetail" />

    <AlertDialog v-model:open="showArchive">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Arsipkan bahan baku?</AlertDialogTitle>
          <AlertDialogDescription>
            Bahan baku <span class="font-medium text-foreground">{{ selectedProduct?.name }}</span> akan diarsipkan dan tidak muncul di pilihan resep baru.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="savingArchive">Batal</AlertDialogCancel>
          <Button variant="destructive" :disabled="savingArchive" @click="archiveProduct">
            <Spinner v-if="savingArchive" data-icon="inline-start" />
            <span>Arsipkan</span>
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </main>
</template>
