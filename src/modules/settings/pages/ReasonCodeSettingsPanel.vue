<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  Add01Icon,
  Alert02Icon,
  Delete02Icon,
  Edit01Icon,
  LockIcon,
  MoreHorizontalIcon,
  RefreshIcon,
  Search01Icon,
  SparklesIcon,
  Tag01Icon,
} from '@hugeicons/core-free-icons'
import { toast } from 'vue-sonner'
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
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import ComboboxSelect from '@/components/ui/combobox/ComboboxSelect.vue'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useAuthStore } from '@/core/stores/auth.store'
import { normalizeError } from '@/lib/errors'
import ReasonCodeFormDialog from '../components/ReasonCodeFormDialog.vue'
import { reasonCodeService } from '../services/reason-code.service'
import type { ReasonCategory, ReasonCodeItem } from '../types/reason-code.types'

type PanelErrorState =
  | { kind: 'permission_denied'; message: string }
  | { kind: 'module_unavailable'; message: string }
  | { kind: 'recoverable'; message: string }
  | null

const ALL_CATEGORIES = '__all__'

const auth = useAuthStore()
const canUpdate = computed(() => auth.hasRole('owner') || auth.hasPermission('core.setting.update'))

const loading = ref(true)
const seeding = ref(false)
const togglingId = ref<number | null>(null)
const deleting = ref(false)
const errorState = ref<PanelErrorState>(null)

const reasonCodes = ref<ReasonCodeItem[]>([])
const meta = ref({
  current_page: 1,
  per_page: 15,
  total: 0,
  last_page: 1,
})

const search = ref('')
const categoryFilter = ref<ReasonCategory | typeof ALL_CATEGORIES>(ALL_CATEGORIES)
const statusFilter = ref<'all' | 'active' | 'inactive'>('all')
const currentPage = ref(1)

const dialogOpen = ref(false)
const editingReason = ref<ReasonCodeItem | null>(null)

const deleteTarget = ref<ReasonCodeItem | null>(null)
const deleteDialogOpen = computed({
  get: () => deleteTarget.value !== null,
  set: (val: boolean) => {
    if (!val) deleteTarget.value = null
  },
})

const categoryOptions = [
  { value: ALL_CATEGORIES, label: 'Semua Kategori' },
  { value: 'stock_adjustment', label: 'Penyesuaian Stok' },
  { value: 'stock_write_off', label: 'Pemusnahan / Write-Off' },
  { value: 'sales_void', label: 'Void / Batal Penjualan' },
  { value: 'sales_return', label: 'Retur Penjualan' },
  { value: 'purchase_return', label: 'Retur Pembelian' },
  { value: 'discount_override', label: 'Diskon / Override Harga' },
]

const statusOptions = [
  { value: 'all', label: 'Semua Status' },
  { value: 'active', label: 'Aktif' },
  { value: 'inactive', label: 'Nonaktif' },
]

const hasActiveFilters = computed(
  () => search.value.trim() !== '' || categoryFilter.value !== ALL_CATEGORIES || statusFilter.value !== 'all',
)

let searchDebounce: ReturnType<typeof setTimeout> | null = null

async function fetchReasonCodes(page = currentPage.value) {
  loading.value = true
  errorState.value = null
  try {
    const res = await reasonCodeService.list({
      search: search.value,
      category: categoryFilter.value === ALL_CATEGORIES ? '' : categoryFilter.value,
      is_active: statusFilter.value === 'all' ? '' : statusFilter.value === 'active',
      page,
      per_page: 15,
    })
    reasonCodes.value = res.data
    meta.value = res.meta
    currentPage.value = res.meta.current_page
  } catch (err) {
    const normalized = normalizeError(err)
    if (normalized.type === 'forbidden') {
      if (normalized.errorCode === 'MODULE_NOT_ENTITLED') {
        errorState.value = {
          kind: 'module_unavailable',
          message: normalized.message || 'Modul Pengaturan tidak tersedia pada paket aktif.',
        }
      } else {
        errorState.value = {
          kind: 'permission_denied',
          message: normalized.message || 'Anda tidak memiliki izin untuk melihat master alasan operasional.',
        }
      }
    } else {
      errorState.value = {
        kind: 'recoverable',
        message: normalized.message || 'Gagal memuat master alasan operasional.',
      }
    }
  } finally {
    loading.value = false
  }
}

watch(search, () => {
  if (searchDebounce) clearTimeout(searchDebounce)
  searchDebounce = setTimeout(() => {
    currentPage.value = 1
    void fetchReasonCodes(1)
  }, 300)
})

watch([categoryFilter, statusFilter], () => {
  currentPage.value = 1
  void fetchReasonCodes(1)
})

function openCreateDialog() {
  editingReason.value = null
  dialogOpen.value = true
}

function openEditDialog(item: ReasonCodeItem) {
  editingReason.value = item
  dialogOpen.value = true
}

async function handleSeedDefaults() {
  seeding.value = true
  try {
    await reasonCodeService.seedDefaults()
    toast.success('Preset alasan operasional standar berhasil dimuat.')
    await fetchReasonCodes(1)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    seeding.value = false
  }
}

async function handleToggleActive(item: ReasonCodeItem, nextActive: boolean) {
  togglingId.value = item.id
  try {
    await reasonCodeService.update(item.id, { is_active: nextActive })
    toast.success(`Alasan "${item.name}" ${nextActive ? 'diaktifkan' : 'dinonaktifkan'}.`)
    await fetchReasonCodes(currentPage.value)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    togglingId.value = null
  }
}

async function confirmDelete() {
  if (!deleteTarget.value) return
  deleting.value = true
  try {
    await reasonCodeService.remove(deleteTarget.value.id)
    toast.success(`Alasan "${deleteTarget.value.name}" berhasil dihapus.`)
    deleteTarget.value = null
    const nextPage = reasonCodes.value.length === 1 && currentPage.value > 1 ? currentPage.value - 1 : currentPage.value
    await fetchReasonCodes(nextPage)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    deleting.value = false
  }
}

onMounted(() => {
  void fetchReasonCodes(1)
})

onBeforeUnmount(() => {
  if (searchDebounce) clearTimeout(searchDebounce)
})
</script>

<template>
  <Card>
    <CardHeader class="flex flex-col gap-3 border-b md:flex-row md:items-center md:justify-between md:gap-4">
      <div class="flex min-w-0 flex-1 flex-col gap-1">
        <CardTitle class="flex items-center gap-2 text-base">
          <HugeiconsIcon :icon="Tag01Icon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
          Master Alasan Operasional
        </CardTitle>
        <CardDescription>
          Standarisasi kode alasan untuk penyesuaian stok, pemusnahan batch, void POS, retur penjualan/pembelian, dan diskon khusus.
        </CardDescription>
      </div>

      <div v-if="canUpdate && !errorState" class="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
        <Button
          type="button"
          variant="outline"
          size="sm"
          class="h-8 whitespace-nowrap"
          :disabled="seeding || loading"
          @click="handleSeedDefaults"
        >
          <Spinner v-if="seeding" class="size-4" />
          <HugeiconsIcon v-else :icon="SparklesIcon" class="size-4" aria-hidden="true" />
          Muat Preset Default
        </Button>
        <Button type="button" size="sm" class="h-8 whitespace-nowrap" @click="openCreateDialog">
          <HugeiconsIcon :icon="Add01Icon" class="size-4" aria-hidden="true" />
          Tambah Alasan
        </Button>
      </div>
    </CardHeader>

    <CardContent class="flex flex-col gap-4 pt-5">
      <!-- State 4 & 5 & 6: Error / Forbidden / Module Unavailable -->
      <div
        v-if="errorState"
        class="flex flex-col items-center justify-center rounded-xl border border-dashed p-10 text-center"
      >
        <div class="mb-3 rounded-full bg-muted p-3">
          <HugeiconsIcon
            :icon="errorState.kind === 'recoverable' ? Alert02Icon : LockIcon"
            class="size-6 text-muted-foreground"
            aria-hidden="true"
          />
        </div>
        <h3 class="text-base font-semibold">
          {{
            errorState.kind === 'module_unavailable'
              ? 'Modul Tidak Tersedia'
              : errorState.kind === 'permission_denied'
                ? 'Akses Ditolak'
                : 'Gagal Memuat Alasan Operasional'
          }}
        </h3>
        <p class="mt-1 max-w-md text-sm text-muted-foreground">
          {{ errorState.message }}
        </p>
        <Button
          v-if="errorState.kind === 'recoverable'"
          type="button"
          variant="outline"
          size="sm"
          class="mt-4"
          @click="fetchReasonCodes(currentPage)"
        >
          <HugeiconsIcon :icon="RefreshIcon" class="size-4" aria-hidden="true" />
          Coba Lagi
        </Button>
      </div>

      <template v-else>
        <!-- Filters -->
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div class="relative w-full sm:max-w-xs">
            <HugeiconsIcon
              :icon="Search01Icon"
              class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              v-model="search"
              placeholder="Cari kode atau nama alasan..."
              class="pl-9"
            />
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <div class="w-56">
              <ComboboxSelect
                :model-value="categoryFilter"
                :options="categoryOptions"
                placeholder="Kategori"
                search-placeholder="Cari kategori..."
                @update:model-value="(val) => { categoryFilter = String(val) as ReasonCategory | typeof ALL_CATEGORIES }"
              />
            </div>
            <div class="w-40">
              <ComboboxSelect
                :model-value="statusFilter"
                :options="statusOptions"
                placeholder="Status"
                @update:model-value="(val) => { statusFilter = String(val) as 'all' | 'active' | 'inactive' }"
              />
            </div>
          </div>
        </div>

        <!-- State 1: Loading -->
        <div v-if="loading" class="flex flex-col gap-2.5 rounded-lg border p-4">
          <Skeleton v-for="i in 5" :key="i" class="h-11 w-full" />
        </div>

        <!-- State 2: Empty -->
        <div
          v-else-if="reasonCodes.length === 0"
          class="flex flex-col items-center justify-center rounded-xl border border-dashed p-10 text-center"
        >
          <div class="mb-3 rounded-full bg-primary/10 p-3 text-primary">
            <HugeiconsIcon :icon="Tag01Icon" class="size-6" aria-hidden="true" />
          </div>
          <h3 class="text-base font-semibold">
            {{ hasActiveFilters ? 'Tidak ada alasan yang sesuai filter' : 'Belum ada master alasan operasional' }}
          </h3>
          <p class="mt-1 max-w-md text-sm text-muted-foreground">
            {{
              hasActiveFilters
                ? 'Coba ubah kata kunci pencarian atau reset filter kategori/status.'
                : 'Muat preset standar lintas modul (Penyesuaian Stok, Pemusnahan, Void POS, Retur, Diskon) atau buat kode alasan khusus.'
            }}
          </p>
          <div v-if="canUpdate" class="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Button
              v-if="hasActiveFilters"
              type="button"
              variant="outline"
              size="sm"
              @click="search = ''; categoryFilter = ALL_CATEGORIES; statusFilter = 'all'"
            >
              Reset Filter
            </Button>
            <template v-else>
              <Button
                type="button"
                variant="outline"
                size="sm"
                :disabled="seeding"
                @click="handleSeedDefaults"
              >
                <Spinner v-if="seeding" class="size-4" />
                <HugeiconsIcon v-else :icon="SparklesIcon" class="size-4" aria-hidden="true" />
                Muat Preset Default
              </Button>
              <Button type="button" size="sm" @click="openCreateDialog">
                <HugeiconsIcon :icon="Add01Icon" class="size-4" aria-hidden="true" />
                Tambah Alasan
              </Button>
            </template>
          </div>
        </div>

        <!-- Table -->
        <div v-else class="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Kode</TableHead>
                <TableHead>Nama Alasan</TableHead>
                <TableHead>Kategori</TableHead>
                <TableHead>Kontrol Audit</TableHead>
                <TableHead>Status</TableHead>
                <TableHead v-if="canUpdate" class="w-16 text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow v-for="item in reasonCodes" :key="item.id">
                <TableCell class="font-medium tabular-nums">
                  {{ item.code }}
                </TableCell>
                <TableCell>
                  <div class="font-medium">{{ item.name }}</div>
                  <p v-if="item.description" class="text-xs text-muted-foreground line-clamp-1">
                    {{ item.description }}
                  </p>
                </TableCell>
                <TableCell>
                  <Badge variant="outline">{{ item.category_label }}</Badge>
                </TableCell>
                <TableCell>
                  <div class="flex flex-wrap gap-1">
                    <Badge v-if="item.requires_note" variant="secondary">Wajib Catatan</Badge>
                    <Badge v-if="item.requires_approval" variant="destructive">Perlu Approval</Badge>
                    <Badge v-if="item.affects_inventory" variant="outline">Berdampak Stok</Badge>
                    <span
                      v-if="!item.requires_note && !item.requires_approval && !item.affects_inventory"
                      class="text-xs text-muted-foreground"
                    >
                      Standar
                    </span>
                  </div>
                </TableCell>
                <TableCell>
                  <Switch
                    v-if="canUpdate"
                    :model-value="item.is_active"
                    :disabled="togglingId === item.id"
                    @update:model-value="(val) => handleToggleActive(item, Boolean(val))"
                  />
                  <Badge v-else :variant="item.is_active ? 'default' : 'secondary'">
                    {{ item.is_active ? 'Aktif' : 'Nonaktif' }}
                  </Badge>
                </TableCell>
                <TableCell v-if="canUpdate" class="text-right">
                  <DropdownMenu>
                    <DropdownMenuTrigger as-child>
                      <Button type="button" variant="ghost" size="icon" class="size-8">
                        <HugeiconsIcon :icon="MoreHorizontalIcon" class="size-4" aria-hidden="true" />
                        <span class="sr-only">Aksi alasan operasional</span>
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" class="w-48">
                      <DropdownMenuGroup>
                        <DropdownMenuItem @click="openEditDialog(item)">
                          <HugeiconsIcon :icon="Edit01Icon" class="mr-2 size-4" aria-hidden="true" />
                          Ubah Alasan
                        </DropdownMenuItem>
                      </DropdownMenuGroup>
                      <DropdownMenuSeparator />
                      <DropdownMenuGroup>
                        <DropdownMenuItem
                          class="text-destructive focus:text-destructive"
                          @click="deleteTarget = item"
                        >
                          <HugeiconsIcon :icon="Delete02Icon" class="mr-2 size-4" aria-hidden="true" />
                          Hapus Alasan
                        </DropdownMenuItem>
                      </DropdownMenuGroup>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>

        <!-- Pagination -->
        <div
          v-if="meta.last_page > 1"
          class="flex items-center justify-between pt-2 text-xs text-muted-foreground"
        >
          <span class="tabular-nums">
            Halaman {{ meta.current_page }} dari {{ meta.last_page }} ({{ meta.total }} alasan)
          </span>
          <div class="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              :disabled="meta.current_page <= 1 || loading"
              @click="fetchReasonCodes(meta.current_page - 1)"
            >
              Sebelumnya
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              :disabled="meta.current_page >= meta.last_page || loading"
              @click="fetchReasonCodes(meta.current_page + 1)"
            >
              Berikutnya
            </Button>
          </div>
        </div>
      </template>
    </CardContent>
  </Card>

  <ReasonCodeFormDialog
    :open="dialogOpen"
    :editing-reason="editingReason"
    @update:open="dialogOpen = $event"
    @saved="fetchReasonCodes(currentPage)"
  />

  <AlertDialog v-model:open="deleteDialogOpen">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Hapus Alasan Operasional?</AlertDialogTitle>
        <AlertDialogDescription>
          Alasan <strong>{{ deleteTarget?.name }}</strong> ({{ deleteTarget?.code }}) akan dihapus dari daftar pilihan aktif.
          Riwayat transaksi yang pernah mencatat alasan ini tetap aman.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel :disabled="deleting">Batal</AlertDialogCancel>
        <AlertDialogAction
          class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          :disabled="deleting"
          @click.prevent="confirmDelete"
        >
          <Spinner v-if="deleting" class="mr-2 size-4" />
          Hapus Alasan
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
