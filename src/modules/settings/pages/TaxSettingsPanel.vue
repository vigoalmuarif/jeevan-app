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
  PercentIcon,
  RefreshIcon,
  Search01Icon,
  SparklesIcon,
  StarIcon,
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
import TaxFormDialog from '../components/TaxFormDialog.vue'
import { taxService } from '../services/tax.service'
import type { TaxDefaultTarget, TaxItem, TaxScope } from '../types/tax.types'

type PanelErrorState =
  | { kind: 'permission_denied'; message: string }
  | { kind: 'module_unavailable'; message: string }
  | { kind: 'recoverable'; message: string }
  | null

const auth = useAuthStore()
const canUpdate = computed(() => auth.hasRole('owner') || auth.hasPermission('core.setting.update'))

const loading = ref(true)
const seeding = ref(false)
const togglingId = ref<number | null>(null)
const deleting = ref(false)
const errorState = ref<PanelErrorState>(null)

const taxes = ref<TaxItem[]>([])
const meta = ref({
  current_page: 1,
  per_page: 15,
  total: 0,
  last_page: 1,
})

const ALL_SCOPES = '__all__'

const search = ref('')
const scopeFilter = ref<TaxScope | typeof ALL_SCOPES>(ALL_SCOPES)
const statusFilter = ref<'all' | 'active' | 'inactive'>('all')
const currentPage = ref(1)

const dialogOpen = ref(false)
const editingTax = ref<TaxItem | null>(null)

const deleteTarget = ref<TaxItem | null>(null)
const deleteDialogOpen = computed({
  get: () => deleteTarget.value !== null,
  set: (val: boolean) => {
    if (!val) deleteTarget.value = null
  },
})

const scopeOptions = [
  { value: ALL_SCOPES, label: 'Semua Cakupan' },
  { value: 'both', label: 'Penjualan & Pembelian' },
  { value: 'sales', label: 'Penjualan Saja' },
  { value: 'purchase', label: 'Pembelian Saja' },
]

const statusOptions = [
  { value: 'all', label: 'Semua Status' },
  { value: 'active', label: 'Aktif' },
  { value: 'inactive', label: 'Nonaktif' },
]

const hasActiveFilters = computed(
  () => search.value.trim() !== '' || scopeFilter.value !== ALL_SCOPES || statusFilter.value !== 'all',
)

let searchDebounce: ReturnType<typeof setTimeout> | null = null

async function fetchTaxes(page = currentPage.value) {
  loading.value = true
  errorState.value = null
  try {
    const res = await taxService.list({
      search: search.value,
      scope: scopeFilter.value === ALL_SCOPES ? '' : scopeFilter.value,
      is_active: statusFilter.value === 'all' ? '' : statusFilter.value === 'active',
      page,
      per_page: 15,
    })
    taxes.value = res.data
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
          message: normalized.message || 'Anda tidak memiliki izin untuk melihat master pajak.',
        }
      }
    } else {
      errorState.value = {
        kind: 'recoverable',
        message: normalized.message || 'Gagal memuat master pajak.',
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
    void fetchTaxes(1)
  }, 300)
})

watch([scopeFilter, statusFilter], () => {
  currentPage.value = 1
  void fetchTaxes(1)
})

function openCreateDialog() {
  editingTax.value = null
  dialogOpen.value = true
}

function openEditDialog(item: TaxItem) {
  editingTax.value = item
  dialogOpen.value = true
}

function formatRate(rate: number): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: rate % 1 === 0 ? 0 : 1,
    maximumFractionDigits: 2,
  }).format(rate)
}

async function handleSeedDefaults() {
  seeding.value = true
  try {
    await taxService.seedDefaults()
    toast.success('Preset pajak standar berhasil dimuat.')
    await fetchTaxes(1)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    seeding.value = false
  }
}

async function handleToggleActive(item: TaxItem, nextActive: boolean) {
  togglingId.value = item.id
  try {
    await taxService.update(item.id, { is_active: nextActive })
    toast.success(`Pajak "${item.name}" ${nextActive ? 'diaktifkan' : 'dinonaktifkan'}.`)
    await fetchTaxes(currentPage.value)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    togglingId.value = null
  }
}

async function handleSetDefault(item: TaxItem, target: TaxDefaultTarget) {
  togglingId.value = item.id
  try {
    await taxService.setDefault(item.id, target)
    toast.success(
      `"${item.name}" ditetapkan sebagai default ${target === 'sales' ? 'Penjualan' : 'Pembelian'}.`,
    )
    await fetchTaxes(currentPage.value)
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
    await taxService.remove(deleteTarget.value.id)
    toast.success(`Pajak "${deleteTarget.value.name}" berhasil dihapus.`)
    deleteTarget.value = null
    const nextPage = taxes.value.length === 1 && currentPage.value > 1 ? currentPage.value - 1 : currentPage.value
    await fetchTaxes(nextPage)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    deleting.value = false
  }
}

onMounted(() => {
  void fetchTaxes(1)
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
          <HugeiconsIcon :icon="PercentIcon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
          Master Pajak
        </CardTitle>
        <CardDescription>
          Kelola tarif PPN, PB1, dan kategori bebas pajak untuk produk, POS, serta pembelian.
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
          Tambah Pajak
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
                : 'Gagal Memuat Data Pajak'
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
          @click="fetchTaxes(currentPage)"
        >
          <HugeiconsIcon :icon="RefreshIcon" class="mr-1.5 size-4" aria-hidden="true" />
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
              placeholder="Cari kode atau nama pajak..."
              class="pl-9"
            />
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <div class="w-48">
              <ComboboxSelect
                :model-value="scopeFilter"
                :options="scopeOptions"
                placeholder="Cakupan"
                @update:model-value="(val) => { scopeFilter = String(val) as TaxScope | typeof ALL_SCOPES }"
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
          <Skeleton v-for="i in 4" :key="i" class="h-11 w-full" />
        </div>

        <!-- State 2: Empty -->
        <div
          v-else-if="taxes.length === 0"
          class="flex flex-col items-center justify-center rounded-xl border border-dashed p-10 text-center"
        >
          <div class="mb-3 rounded-full bg-primary/10 p-3 text-primary">
            <HugeiconsIcon :icon="PercentIcon" class="size-6" aria-hidden="true" />
          </div>
          <h3 class="text-base font-semibold">
            {{ hasActiveFilters ? 'Tidak ada pajak yang sesuai filter' : 'Belum ada master pajak' }}
          </h3>
          <p class="mt-1 max-w-md text-sm text-muted-foreground">
            {{
              hasActiveFilters
                ? 'Coba ubah kata kunci pencarian atau reset filter cakupan/status.'
                : 'Muat preset pajak standar Indonesia (PPN 11%, PB1 10%, Bebas Pajak) atau tambah tarif pajak khusus sesuai kebutuhan usaha Anda.'
            }}
          </p>
          <div v-if="canUpdate" class="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Button
              v-if="hasActiveFilters"
              type="button"
              variant="outline"
              size="sm"
              @click="search = ''; scopeFilter = ALL_SCOPES; statusFilter = 'all'"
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
                <Spinner v-if="seeding" class="mr-2 size-4" />
                <HugeiconsIcon v-else :icon="SparklesIcon" class="mr-1.5 size-4" aria-hidden="true" />
                Muat Preset Default
              </Button>
              <Button type="button" size="sm" @click="openCreateDialog">
                <HugeiconsIcon :icon="Add01Icon" class="mr-1.5 size-4" aria-hidden="true" />
                Tambah Pajak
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
                <TableHead>Nama Pajak</TableHead>
                <TableHead class="text-right">Tarif</TableHead>
                <TableHead>Tipe</TableHead>
                <TableHead>Cakupan</TableHead>
                <TableHead>Default</TableHead>
                <TableHead class="text-right">Produk</TableHead>
                <TableHead>Status</TableHead>
                <TableHead v-if="canUpdate" class="w-16 text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow v-for="item in taxes" :key="item.id">
                <TableCell class="font-medium tabular-nums">
                  {{ item.code }}
                </TableCell>
                <TableCell>
                  <div class="font-medium">{{ item.name }}</div>
                  <p v-if="item.description" class="text-xs text-muted-foreground line-clamp-1">
                    {{ item.description }}
                  </p>
                </TableCell>
                <TableCell class="text-right font-semibold tabular-nums">
                  {{ formatRate(item.rate) }}%
                </TableCell>
                <TableCell>
                  <Badge :variant="item.type === 'inclusive' ? 'secondary' : 'outline'">
                    {{ item.type === 'inclusive' ? 'Inklusif' : 'Eksklusif' }}
                  </Badge>
                </TableCell>
                <TableCell>
                  <span class="text-sm text-muted-foreground">{{ item.scope_label }}</span>
                </TableCell>
                <TableCell>
                  <div class="flex flex-wrap gap-1">
                    <Badge v-if="item.is_default_sales" variant="default">
                      Default Jual
                    </Badge>
                    <Badge v-if="item.is_default_purchase" variant="secondary">
                      Default Beli
                    </Badge>
                    <span
                      v-if="!item.is_default_sales && !item.is_default_purchase"
                      class="text-xs text-muted-foreground"
                    >
                      —
                    </span>
                  </div>
                </TableCell>
                <TableCell class="text-right tabular-nums text-muted-foreground">
                  {{ item.products_count ?? 0 }}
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
                        <span class="sr-only">Menu aksi pajak</span>
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" class="w-52">
                      <DropdownMenuGroup>
                        <DropdownMenuItem @click="openEditDialog(item)">
                          <HugeiconsIcon :icon="Edit01Icon" class="mr-2 size-4" aria-hidden="true" />
                          Ubah Pajak
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          v-if="item.is_active && (item.scope === 'sales' || item.scope === 'both') && !item.is_default_sales"
                          @click="handleSetDefault(item, 'sales')"
                        >
                          <HugeiconsIcon :icon="StarIcon" class="mr-2 size-4" aria-hidden="true" />
                          Jadikan Default Penjualan
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          v-if="item.is_active && (item.scope === 'purchase' || item.scope === 'both') && !item.is_default_purchase"
                          @click="handleSetDefault(item, 'purchase')"
                        >
                          <HugeiconsIcon :icon="StarIcon" class="mr-2 size-4" aria-hidden="true" />
                          Jadikan Default Pembelian
                        </DropdownMenuItem>
                      </DropdownMenuGroup>
                      <DropdownMenuSeparator />
                      <DropdownMenuGroup>
                        <DropdownMenuItem
                          class="text-destructive focus:text-destructive"
                          @click="deleteTarget = item"
                        >
                          <HugeiconsIcon :icon="Delete02Icon" class="mr-2 size-4" aria-hidden="true" />
                          Hapus Pajak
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
            Halaman {{ meta.current_page }} dari {{ meta.last_page }} ({{ meta.total }} pajak)
          </span>
          <div class="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              :disabled="meta.current_page <= 1 || loading"
              @click="fetchTaxes(meta.current_page - 1)"
            >
              Sebelumnya
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              :disabled="meta.current_page >= meta.last_page || loading"
              @click="fetchTaxes(meta.current_page + 1)"
            >
              Berikutnya
            </Button>
          </div>
        </div>
      </template>
    </CardContent>
  </Card>

  <TaxFormDialog
    :open="dialogOpen"
    :editing-tax="editingTax"
    @update:open="dialogOpen = $event"
    @saved="fetchTaxes(currentPage)"
  />

  <AlertDialog v-model:open="deleteDialogOpen">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Hapus Master Pajak?</AlertDialogTitle>
        <AlertDialogDescription>
          Pajak <strong>{{ deleteTarget?.name }}</strong> ({{ deleteTarget?.code }}) akan dihapus.
          Penghapusan akan ditolak apabila pajak masih digunakan oleh produk aktif.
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
          Hapus Pajak
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
