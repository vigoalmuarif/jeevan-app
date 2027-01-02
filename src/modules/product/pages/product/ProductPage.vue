<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useDataTable } from '@/core/composables/useDataTable'
import { useCan } from '@/core/composables/useCan'
import type { DataTableFilterDef } from '@/core/types/data-table.types'
import type { Product } from '@/core/types/product.types'
import { productColumns } from '../../config/product-columns'
import { productService } from '../../services/product.service'
import { productImportService } from '../../services/product-import.service'
import { normalizeError } from '@/lib/errors'
import { toast } from 'vue-sonner'
import { Add01Icon, Download04Icon, PackageIcon, Upload04Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import DataTableToolbar from '@/components/data-table/DataTableToolbar.vue'
import DataTable from '@/components/data-table/DataTable.vue'
import DataTablePagination from '@/components/data-table/DataTablePagination.vue'
import ProductDetailDialog from './ProductDetailDialog.vue'

const { can } = useCan()
const router = useRouter()
const typeFilter = ref<string>()
const canBeSoldFilter = ref<string>()
const statusFilter = ref<string>()
const selectedProduct = ref<Product>()
const selectedProductForDetail = ref<Product>()
const showDetail = ref(false)
const showArchive = ref(false)
const savingArchive = ref(false)
const exportingCatalog = ref(false)
const filters: DataTableFilterDef[] = [
  { id: 'type', label: 'Jenis', value: typeFilter, format: (value) => value === 'service' ? 'Jasa' : value === 'raw_material' ? 'Bahan baku' : 'Produk jadi' },
  { id: 'can_be_sold', label: 'Peruntukan', value: canBeSoldFilter, format: (value) => value === '0' ? 'Internal' : 'Dijual' },
  { id: 'is_active', label: 'Status', value: statusFilter, format: (value) => value === '1' ? 'Aktif' : 'Nonaktif' },
]

const columns = productColumns({
  onDetail: (product) => {
    selectedProductForDetail.value = product
    showDetail.value = true
  },
  onEdit: (product) => {
    if (!can('product.update')) return toast.warning('Anda tidak memiliki akses untuk mengubah produk.')
    router.push({ name: 'products.edit', params: { productId: product.id } })
  },
  onDelete: (product) => {
    if (!can('product.delete')) return toast.warning('Anda tidak memiliki akses untuk mengarsipkan produk.')
    selectedProduct.value = product
    showArchive.value = true
  },
})

const { table, refetch, loading, total, search, clearFilter, clearAllFilters, failedFetch } = useDataTable<Product>({
  endpoint: '/products', columns, filters,
})
const formattedTotal = computed(() => new Intl.NumberFormat('id-ID').format(total.value))
const hasActiveFilters = computed(() => Boolean(search.value?.trim() || typeFilter.value || canBeSoldFilter.value || statusFilter.value))
const isEmptyCatalog = computed(() => !loading.value && !failedFetch.value && total.value === 0 && !hasActiveFilters.value)

function openCreate() {
  if (!can('product.create')) return toast.warning('Anda tidak memiliki akses untuk menambah produk.')
  router.push({ name: 'products.create' })
}
function openImport() {
  if (!can('product.create')) return toast.warning('Anda tidak memiliki akses untuk mengimpor produk.')
  router.push({ name: 'products.import' })
}
async function handleExportCatalog() {
  if (!can('product.view')) return toast.warning('Anda tidak memiliki akses untuk mengekspor katalog produk.')
  exportingCatalog.value = true
  try {
    await productImportService.exportCatalog({
      type: typeFilter.value || undefined,
      can_be_sold: canBeSoldFilter.value || undefined,
      is_active: statusFilter.value || undefined,
      search: search.value || undefined,
    })
    toast.success('Katalog produk berhasil diekspor ke Excel.')
  } catch (error) {
    toast.error(normalizeError(error).message)
  } finally {
    exportingCatalog.value = false
  }
}
async function archiveProduct() {
  if (!selectedProduct.value) return
  savingArchive.value = true
  try {
    await productService.delete(selectedProduct.value.id)
    toast.success(`Produk ${selectedProduct.value.name} berhasil diarsipkan.`)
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
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><HugeiconsIcon :icon="PackageIcon" aria-hidden="true" /></div>
        <div class="flex flex-col gap-1"><h1 class="text-2xl font-semibold tracking-tight">Produk</h1><p class="text-sm text-muted-foreground">Kelola katalog, varian, satuan, harga referensi, dan pajak produk.</p></div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
        <p class="text-sm text-muted-foreground" aria-live="polite"><span class="font-medium text-foreground">{{ formattedTotal }}</span> produk</p>
        <Button v-if="can('product.view')" variant="outline" :disabled="exportingCatalog" @click="handleExportCatalog">
          <Spinner v-if="exportingCatalog" data-icon="inline-start" />
          <HugeiconsIcon v-else :icon="Download04Icon" data-icon="inline-start" />
          {{ exportingCatalog ? 'Mengekspor…' : 'Export Excel' }}
        </Button>
        <Button v-if="can('product.create')" variant="outline" @click="openImport"><HugeiconsIcon :icon="Upload04Icon" data-icon="inline-start" />Import Excel</Button>
        <Button v-if="can('product.create')" @click="openCreate"><HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" />Produk Baru</Button>
      </div>
    </header>

    <DataTableToolbar v-model:search="search" :table="table" :filters="filters" :on-clear-filter="clearFilter" :on-clear-all="clearAllFilters" :refresh="refetch" :loading="loading">
      <template #filters>
        <Select v-model="typeFilter"><SelectTrigger class="h-8 w-[145px]"><SelectValue placeholder="Jenis" /></SelectTrigger><SelectContent><SelectItem value="product">Produk jadi</SelectItem><SelectItem value="raw_material">Bahan baku</SelectItem><SelectItem value="service">Jasa</SelectItem></SelectContent></Select>
        <Select v-model="canBeSoldFilter"><SelectTrigger class="h-8 w-[130px]"><SelectValue placeholder="Peruntukan" /></SelectTrigger><SelectContent><SelectItem value="1">Dijual</SelectItem><SelectItem value="0">Internal</SelectItem></SelectContent></Select>
        <Select v-model="statusFilter"><SelectTrigger class="h-8 w-[130px]"><SelectValue placeholder="Status" /></SelectTrigger><SelectContent><SelectItem value="1">Aktif</SelectItem><SelectItem value="0">Nonaktif</SelectItem></SelectContent></Select>
      </template>
    </DataTableToolbar>

    <div v-if="failedFetch" class="rounded-lg border border-destructive/30 bg-destructive/5 p-5 text-sm"><p class="font-medium">Daftar produk gagal dimuat.</p><p class="mt-1 text-muted-foreground">Periksa koneksi atau hak akses, lalu coba lagi.</p><Button class="mt-3" variant="outline" size="sm" @click="refetch">Coba lagi</Button></div>
    <div v-else-if="isEmptyCatalog" class="flex flex-col items-center justify-center gap-4 rounded-xl border border-dashed bg-card px-6 py-14 text-center">
      <div class="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <HugeiconsIcon :icon="PackageIcon" aria-hidden="true" />
      </div>
      <div class="flex max-w-md flex-col gap-1.5">
        <h2 class="text-lg font-semibold tracking-tight">Katalog Produk Masih Kosong</h2>
        <p class="text-sm text-muted-foreground">
          Mulai dengan mengimpor ribuan produk, varian, satuan konversi, harga khusus, alokasi cabang, dan stok awal sekaligus lewat Excel, atau tambahkan produk satu per satu.
        </p>
      </div>
      <div v-if="can('product.create')" class="flex flex-wrap items-center justify-center gap-2.5 pt-1">
        <Button @click="openImport">
          <HugeiconsIcon :icon="Upload04Icon" data-icon="inline-start" />
          Import dari Excel
        </Button>
        <Button variant="outline" @click="openCreate">
          <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" />
          Tambah Produk Manual
        </Button>
      </div>
    </div>
    <DataTable v-else :table="table" :loading="loading" />
    <DataTablePagination v-if="!isEmptyCatalog" :table="table" :total="total" />

    <AlertDialog v-model:open="showArchive"><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Arsipkan produk?</AlertDialogTitle><AlertDialogDescription>Produk <span class="font-semibold text-foreground">{{ selectedProduct?.name }}</span> akan dinonaktifkan dan tidak muncul dalam pilihan produk aktif.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel :disabled="savingArchive">Batal</AlertDialogCancel><Button variant="destructive" :disabled="savingArchive" @click="archiveProduct"><Spinner v-if="savingArchive" />{{ savingArchive ? 'Mengarsipkan…' : 'Arsipkan Produk' }}</Button></AlertDialogFooter></AlertDialogContent></AlertDialog>

    <ProductDetailDialog
      v-model:open="showDetail"
      :selected-product="selectedProductForDetail"
      @edit="(prod) => {
        if (!can('product.update')) return toast.warning('Anda tidak memiliki akses untuk mengubah produk.')
        router.push({ name: 'products.edit', params: { productId: prod.id } })
      }"
      @delete="(prod) => {
        if (!can('product.delete')) return toast.warning('Anda tidak memiliki akses untuk mengarsipkan produk.')
        selectedProduct = prod
        showArchive = true
      }"
    />
  </main>
</template>
