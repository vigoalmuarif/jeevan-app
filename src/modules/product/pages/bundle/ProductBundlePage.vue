<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { isAxiosError } from 'axios'
import { toast } from 'vue-sonner'
import { useCan } from '@/core/composables/useCan'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  Add01Icon,
  AlertCircleIcon,
  Delete02Icon,
  Edit02Icon,
  PackageIcon,
  RefreshIcon,
  Search01Icon,
} from '@hugeicons/core-free-icons'
import { bundleService } from '../../services/bundle.service'
import type { BundleType, ProductBundle } from '../../types/bundle.types'
import ProductBundleFormDialog from './ProductBundleFormDialog.vue'

const { can } = useCan()
const canCreate = computed(() => can('product.create'))
const canUpdate = computed(() => can('product.update'))
const canDelete = computed(() => can('product.delete'))

const bundles = ref<ProductBundle[]>([])
const loading = ref(true)
const errorState = ref<'none' | 'permission' | 'module' | 'server'>('none')
const errorMessage = ref('')

const search = ref('')
const bundleTypeFilter = ref<'all' | BundleType>('all')
const statusFilter = ref<'all' | 'active' | 'inactive'>('all')
const currentPage = ref(1)
const lastPage = ref(1)
const totalItems = ref(0)

const formOpen = ref(false)
const editingBundle = ref<ProductBundle | null>(null)
const deleteOpen = ref(false)
const deletingBundle = ref<ProductBundle | null>(null)
const deleting = ref(false)

function formatRupiah(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value)
}

async function fetchBundles(page = 1) {
  loading.value = true
  errorState.value = 'none'
  errorMessage.value = ''

  try {
    const res = await bundleService.list({
      search: search.value.trim() || undefined,
      bundle_type: bundleTypeFilter.value === 'all' ? undefined : bundleTypeFilter.value,
      is_active:
        statusFilter.value === 'all'
          ? undefined
          : statusFilter.value === 'active',
      page,
      per_page: 24,
    })
    bundles.value = res.data
    currentPage.value = res.meta.current_page
    lastPage.value = res.meta.last_page
    totalItems.value = res.meta.total
  } catch (err) {
    if (isAxiosError(err) && err.response?.status === 403) {
      const code = err.response.data?.error?.code
      errorState.value = code === 'MODULE_NOT_ENTITLED' ? 'module' : 'permission'
      errorMessage.value =
        err.response.data?.error?.message ||
        (errorState.value === 'module'
          ? 'Modul tidak aktif pada paket langganan toko Anda.'
          : 'Anda tidak memiliki izin untuk melihat daftar paket & combo.')
    } else {
      errorState.value = 'server'
      errorMessage.value = 'Gagal memuat daftar paket & combo. Silakan coba lagi.'
    }
  } finally {
    loading.value = false
  }
}

let searchTimer: ReturnType<typeof setTimeout> | null = null
watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => void fetchBundles(1), 250)
})

watch([bundleTypeFilter, statusFilter], () => {
  void fetchBundles(1)
})

function openCreate() {
  editingBundle.value = null
  formOpen.value = true
}

function openEdit(bundle: ProductBundle) {
  editingBundle.value = bundle
  formOpen.value = true
}

function requestDelete(bundle: ProductBundle) {
  deletingBundle.value = bundle
  deleteOpen.value = true
}

async function confirmDelete() {
  if (!deletingBundle.value) return
  deleting.value = true
  try {
    const res = await bundleService.remove(deletingBundle.value.id)
    toast.success(res.message || 'Paket produk berhasil dihapus.')
    await fetchBundles(currentPage.value)
  } catch {
    toast.error('Gagal menghapus paket produk.')
  } finally {
    deleting.value = false
    deleteOpen.value = false
    deletingBundle.value = null
  }
}

onMounted(() => {
  void fetchBundles(1)
})
</script>

<template>
  <main class="space-y-6 p-4 sm:p-6">
    <!-- Header -->
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-xl font-bold tracking-tight text-foreground">Paket &amp; Combo</h1>
        <p class="text-xs text-muted-foreground mt-0.5">
          Buat paket bundling isi tetap (mis. Paket Lebaran, Paket Sarapan) atau paket pilihan / combo dengan pemotongan stok komponen otomatis.
        </p>
      </div>
      <Button v-if="canCreate" size="sm" class="gap-1.5" @click="openCreate">
        <HugeiconsIcon :icon="Add01Icon" :size="16" />
        Buat Paket Baru
      </Button>
    </div>

    <!-- Filter Bar -->
    <div class="flex flex-wrap items-center gap-3">
      <div class="relative flex-1 min-w-[220px] max-w-sm">
        <HugeiconsIcon
          :icon="Search01Icon"
          :size="16"
          class="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
        />
        <Input
          v-model="search"
          placeholder="Cari nama paket atau SKU..."
          class="pl-9 h-9 text-sm bg-card"
        />
      </div>

      <Select v-model="bundleTypeFilter">
        <SelectTrigger class="w-[180px] h-9 text-sm bg-card">
          <SelectValue placeholder="Semua Jenis Paket" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Semua Jenis Paket</SelectItem>
          <SelectItem value="fixed">Paket Tetap</SelectItem>
          <SelectItem value="configurable">Paket Pilihan (Combo)</SelectItem>
        </SelectContent>
      </Select>

      <Select v-model="statusFilter">
        <SelectTrigger class="w-[150px] h-9 text-sm bg-card">
          <SelectValue placeholder="Semua Status" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Semua Status</SelectItem>
          <SelectItem value="active">Aktif</SelectItem>
          <SelectItem value="inactive">Nonaktif</SelectItem>
        </SelectContent>
      </Select>
    </div>

    <!-- Loading Skeleton -->
    <div v-if="loading" class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      <Skeleton v-for="n in 6" :key="n" class="h-52 rounded-2xl" />
    </div>

    <!-- Permission / Module / Server Error States -->
    <div
      v-else-if="errorState !== 'none'"
      class="flex flex-col items-center justify-center rounded-2xl border border-dashed bg-muted/20 py-14 px-6 text-center"
    >
      <div class="h-12 w-12 rounded-2xl bg-destructive/10 text-destructive flex items-center justify-center mb-3">
        <HugeiconsIcon :icon="AlertCircleIcon" :size="24" />
      </div>
      <h3 class="text-sm font-semibold text-foreground">
        {{
          errorState === 'module'
            ? 'Modul Tidak Tersedia'
            : errorState === 'permission'
              ? 'Akses Ditolak'
              : 'Gagal Memuat Data'
        }}
      </h3>
      <p class="text-xs text-muted-foreground max-w-md mt-1">{{ errorMessage }}</p>
      <Button
        v-if="errorState === 'server'"
        variant="outline"
        size="sm"
        class="mt-4 gap-1.5"
        @click="fetchBundles(currentPage)"
      >
        <HugeiconsIcon :icon="RefreshIcon" :size="15" />
        Coba Lagi
      </Button>
    </div>

    <!-- Empty State -->
    <div
      v-else-if="bundles.length === 0"
      class="flex flex-col items-center justify-center rounded-2xl border border-dashed bg-muted/20 py-14 px-6 text-center"
    >
      <div class="h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-3">
        <HugeiconsIcon :icon="PackageIcon" :size="24" />
      </div>
      <h3 class="text-sm font-semibold text-foreground">Belum ada Paket &amp; Combo</h3>
      <p class="text-xs text-muted-foreground max-w-sm mt-1">
        Satukan beberapa produk menjadi paket hemat atau combo pilihan yang langsung tampil di Kasir POS.
      </p>
      <Button v-if="canCreate" size="sm" class="mt-4 gap-1.5" @click="openCreate">
        <HugeiconsIcon :icon="Add01Icon" :size="16" />
        Buat Paket Pertama
      </Button>
    </div>

    <!-- Bundle Cards Grid -->
    <div v-else class="space-y-4">
      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        <Card
          v-for="bundle in bundles"
          :key="bundle.id"
          class="rounded-2xl border-border/80 shadow-xs hover:border-border transition-colors flex flex-col"
        >
          <CardHeader class="pb-2.5">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <CardTitle class="text-sm font-semibold truncate">{{ bundle.name }}</CardTitle>
                <p class="text-xs text-muted-foreground mt-0.5 tabular-nums">
                  SKU: {{ bundle.sku || '-' }}
                </p>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <Badge :variant="bundle.bundle_type === 'fixed' ? 'secondary' : 'outline'" class="text-[11px]">
                  {{ bundle.bundle_type === 'fixed' ? 'Paket Tetap' : 'Combo Pilihan' }}
                </Badge>
                <Badge :variant="bundle.is_active ? 'default' : 'secondary'" class="text-[11px]">
                  {{ bundle.is_active ? 'Aktif' : 'Nonaktif' }}
                </Badge>
              </div>
            </div>
          </CardHeader>

          <CardContent class="flex-1 flex flex-col justify-between gap-3 pt-0">
            <div class="space-y-2.5">
              <!-- Price Summary -->
              <div class="rounded-xl bg-muted/40 px-3 py-2 flex items-center justify-between gap-2">
                <div>
                  <p class="text-[11px] text-muted-foreground">
                    {{
                      bundle.pricing_mode === 'fixed_price'
                        ? 'Harga Paket Tetap'
                        : bundle.discount_type === 'percentage'
                          ? `Total Komponen - ${bundle.discount_value}%`
                          : `Total Komponen - ${formatRupiah(bundle.discount_value)}`
                    }}
                  </p>
                  <p class="text-base font-bold text-foreground tabular-nums">
                    {{ formatRupiah(bundle.estimated_bundle_price) }}
                  </p>
                </div>
                <div v-if="bundle.estimated_normal_price > bundle.estimated_bundle_price" class="text-right">
                  <p class="text-[11px] text-muted-foreground line-through tabular-nums">
                    {{ formatRupiah(bundle.estimated_normal_price) }}
                  </p>
                  <p class="text-[11px] font-medium text-emerald-600 tabular-nums">
                    Hemat {{ formatRupiah(bundle.estimated_normal_price - bundle.estimated_bundle_price) }}
                  </p>
                </div>
              </div>

              <!-- Components Preview -->
              <div v-if="bundle.bundle_type === 'fixed'" class="space-y-1">
                <p class="text-[11px] font-medium text-muted-foreground">
                  Isi Paket ({{ bundle.fixed_items.length }} item):
                </p>
                <ul class="space-y-1 text-xs text-foreground">
                  <li
                    v-for="item in bundle.fixed_items.slice(0, 4)"
                    :key="item.id"
                    class="flex items-center justify-between gap-2"
                  >
                    <span class="truncate">
                      {{ item.quantity }}× {{ item.product_name }}
                      <span v-if="item.variant_name" class="text-muted-foreground">({{ item.variant_name }})</span>
                    </span>
                    <span class="text-[11px] text-muted-foreground shrink-0">{{ item.unit_name }}</span>
                  </li>
                  <li v-if="bundle.fixed_items.length > 4" class="text-[11px] text-muted-foreground">
                    +{{ bundle.fixed_items.length - 4 }} item lainnya
                  </li>
                </ul>
              </div>

              <div v-else class="space-y-1">
                <p class="text-[11px] font-medium text-muted-foreground">
                  Grup Pilihan ({{ bundle.groups.length }} grup):
                </p>
                <ul class="space-y-1 text-xs text-foreground">
                  <li
                    v-for="grp in bundle.groups.slice(0, 3)"
                    :key="grp.id"
                    class="flex items-center justify-between gap-2"
                  >
                    <span class="truncate font-medium">{{ grp.name }}</span>
                    <span class="text-[11px] text-muted-foreground shrink-0 tabular-nums">
                      Pilih {{ grp.min_select }}–{{ grp.max_select }} ({{ grp.options.length }} opsi)
                    </span>
                  </li>
                  <li v-if="bundle.groups.length > 3" class="text-[11px] text-muted-foreground">
                    +{{ bundle.groups.length - 3 }} grup lainnya
                  </li>
                </ul>
              </div>
            </div>

            <!-- Actions -->
            <div class="flex items-center justify-between pt-2 border-t border-border/60">
              <span class="text-[11px] text-muted-foreground tabular-nums">
                {{ bundle.branch_ids.length }} cabang aktif
              </span>
              <div class="flex items-center gap-1.5">
                <Button
                  v-if="canUpdate"
                  variant="outline"
                  size="sm"
                  class="h-8 px-2.5 text-xs gap-1"
                  @click="openEdit(bundle)"
                >
                  <HugeiconsIcon :icon="Edit02Icon" :size="14" />
                  Ubah
                </Button>
                <Button
                  v-if="canDelete"
                  variant="ghost"
                  size="sm"
                  class="h-8 px-2 text-destructive hover:text-destructive hover:bg-destructive/10"
                  @click="requestDelete(bundle)"
                >
                  <HugeiconsIcon :icon="Delete02Icon" :size="14" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <!-- Simple Pagination -->
      <div v-if="lastPage > 1" class="flex items-center justify-between pt-2">
        <p class="text-xs text-muted-foreground tabular-nums">
          Total {{ totalItems }} paket · Halaman {{ currentPage }} dari {{ lastPage }}
        </p>
        <div class="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            class="h-8 text-xs"
            :disabled="currentPage <= 1"
            @click="fetchBundles(currentPage - 1)"
          >
            Sebelumnya
          </Button>
          <Button
            variant="outline"
            size="sm"
            class="h-8 text-xs"
            :disabled="currentPage >= lastPage"
            @click="fetchBundles(currentPage + 1)"
          >
            Berikutnya
          </Button>
        </div>
      </div>
    </div>

    <!-- Form Dialog -->
    <ProductBundleFormDialog
      v-model:open="formOpen"
      :bundle="editingBundle"
      @saved="fetchBundles(currentPage)"
    />

    <!-- Delete Confirmation -->
    <AlertDialog v-model:open="deleteOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus Paket Produk?</AlertDialogTitle>
          <AlertDialogDescription>
            Paket <strong>{{ deletingBundle?.name }}</strong> akan dinonaktifkan dan dihapus dari katalog Kasir POS. Transaksi sebelumnya tetap tersimpan aman.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="deleting">Batal</AlertDialogCancel>
          <AlertDialogAction
            class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            :disabled="deleting"
            @click="confirmDelete"
          >
            {{ deleting ? 'Menghapus...' : 'Hapus Paket' }}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </main>
</template>
