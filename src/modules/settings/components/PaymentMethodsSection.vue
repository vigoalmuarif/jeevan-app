<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  Add01Icon,
  CreditCardIcon,
  Delete02Icon,
  Edit01Icon,
  MoreHorizontalIcon,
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
import PaymentMethodFormDialog from './PaymentMethodFormDialog.vue'
import SettingsPanelState, { type SettingsStateKind } from './SettingsPanelState.vue'
import { paymentMethodService } from '../services/payment-method.service'
import type {
  PaymentMethodDefaultTarget,
  PaymentMethodItem,
  PaymentMethodScope,
} from '../types/payment-master.types'

type PanelErrorState = { kind: Exclude<SettingsStateKind, 'empty'>; message: string } | null

const ALL_OPTION = '__all__'

const auth = useAuthStore()
const canUpdate = computed(() => auth.hasRole('owner') || auth.hasPermission('core.setting.update'))

const loading = ref(true)
const seeding = ref(false)
const togglingId = ref<number | null>(null)
const errorState = ref<PanelErrorState>(null)
const methods = ref<PaymentMethodItem[]>([])
const meta = ref({ current_page: 1, per_page: 15, total: 0, last_page: 1 })
const search = ref('')
const scopeFilter = ref<PaymentMethodScope | typeof ALL_OPTION>(ALL_OPTION)
const statusFilter = ref<'all' | 'active' | 'inactive'>('all')
const currentPage = ref(1)
const dialogOpen = ref(false)
const editingMethod = ref<PaymentMethodItem | null>(null)
const deleteTarget = ref<PaymentMethodItem | null>(null)
const deleting = ref(false)

const deleteDialogOpen = computed({
  get: () => deleteTarget.value !== null,
  set: (val: boolean) => {
    if (!val) deleteTarget.value = null
  },
})

const scopeOptions = [
  { value: ALL_OPTION, label: 'Semua Cakupan' },
  { value: 'both', label: 'Penjualan & Pembelian' },
  { value: 'sales', label: 'Penjualan Saja' },
  { value: 'purchase', label: 'Pembelian Saja' },
]

const statusOptions = [
  { value: 'all', label: 'Semua Status' },
  { value: 'active', label: 'Aktif' },
  { value: 'inactive', label: 'Nonaktif' },
]

const hasFilters = computed(
  () => search.value.trim() !== '' || scopeFilter.value !== ALL_OPTION || statusFilter.value !== 'all',
)

const currencyFormat = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})

function formatRate(rate: number): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: rate % 1 === 0 ? 0 : 1,
    maximumFractionDigits: 2,
  }).format(rate)
}

function mapErrorState(err: unknown): PanelErrorState {
  const normalized = normalizeError(err)
  if (normalized.type === 'forbidden') {
    if (normalized.errorCode === 'MODULE_NOT_ENTITLED') {
      return {
        kind: 'module_unavailable',
        message: normalized.message || 'Modul Pengaturan tidak tersedia pada paket aktif.',
      }
    }
    return {
      kind: 'permission_denied',
      message: normalized.message || 'Anda tidak memiliki izin untuk melihat metode pembayaran.',
    }
  }
  return {
    kind: 'recoverable',
    message: normalized.message || 'Gagal memuat metode pembayaran.',
  }
}

async function fetchMethods(page = currentPage.value) {
  loading.value = true
  errorState.value = null
  try {
    const res = await paymentMethodService.list({
      search: search.value,
      scope: scopeFilter.value === ALL_OPTION ? '' : scopeFilter.value,
      is_active: statusFilter.value === 'all' ? '' : statusFilter.value === 'active',
      page,
      per_page: 15,
    })
    methods.value = res.data
    meta.value = res.meta
    currentPage.value = res.meta.current_page
  } catch (err) {
    errorState.value = mapErrorState(err)
  } finally {
    loading.value = false
  }
}

let searchTimer: ReturnType<typeof setTimeout> | null = null
watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    currentPage.value = 1
    void fetchMethods(1)
  }, 300)
})

watch([scopeFilter, statusFilter], () => {
  currentPage.value = 1
  void fetchMethods(1)
})

async function handleSeedDefaults() {
  seeding.value = true
  try {
    await paymentMethodService.seedDefaults()
    toast.success('Preset metode pembayaran & akun standar berhasil dimuat.')
    await fetchMethods(1)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    seeding.value = false
  }
}

async function handleToggleActive(item: PaymentMethodItem, nextActive: boolean) {
  togglingId.value = item.id
  try {
    await paymentMethodService.update(item.id, { is_active: nextActive })
    toast.success(`Metode "${item.name}" ${nextActive ? 'diaktifkan' : 'dinonaktifkan'}.`)
    await fetchMethods(currentPage.value)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    togglingId.value = null
  }
}

async function handleSetDefault(item: PaymentMethodItem, target: PaymentMethodDefaultTarget) {
  togglingId.value = item.id
  try {
    await paymentMethodService.setDefault(item.id, target)
    toast.success(
      `"${item.name}" ditetapkan sebagai default ${target === 'sales' ? 'Penjualan' : 'Pembelian'}.`,
    )
    await fetchMethods(currentPage.value)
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
    await paymentMethodService.remove(deleteTarget.value.id)
    toast.success(`Metode "${deleteTarget.value.name}" berhasil dihapus.`)
    deleteTarget.value = null
    const nextPage = methods.value.length === 1 && currentPage.value > 1 ? currentPage.value - 1 : currentPage.value
    await fetchMethods(nextPage)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    deleting.value = false
  }
}

onMounted(() => {
  void fetchMethods(1)
})

onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer)
})
</script>

<template>
  <SettingsPanelState
    v-if="errorState"
    :kind="errorState.kind"
    :message="errorState.message"
    @retry="fetchMethods(currentPage)"
  />

  <Card v-else>
    <CardHeader class="flex flex-col gap-3 border-b md:flex-row md:items-center md:justify-between md:gap-4">
      <div class="flex min-w-0 flex-1 flex-col gap-1">
        <CardTitle class="flex items-center gap-2 text-base">
          <HugeiconsIcon :icon="CreditCardIcon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
          Metode Pembayaran
        </CardTitle>
        <CardDescription>
          Kelola kanal pembayaran (Tunai, QRIS, EDC, Transfer) beserta akun kas/bank tujuan dan biaya MDR.
        </CardDescription>
      </div>

      <div v-if="canUpdate" class="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
        <Button
          type="button"
          variant="outline"
          size="sm"
          :disabled="seeding || loading"
          @click="handleSeedDefaults"
        >
          <Spinner v-if="seeding" data-icon="inline-start" />
          <HugeiconsIcon v-else :icon="SparklesIcon" data-icon="inline-start" aria-hidden="true" />
          Muat Preset Default
        </Button>
        <Button
          type="button"
          size="sm"
          @click="editingMethod = null; dialogOpen = true"
        >
          <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" aria-hidden="true" />
          Tambah Metode
        </Button>
      </div>
    </CardHeader>

    <CardContent class="flex flex-col gap-4 pt-5">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div class="relative w-full sm:max-w-xs">
          <HugeiconsIcon
            :icon="Search01Icon"
            class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input v-model="search" placeholder="Cari kode atau nama metode..." class="pl-9" />
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="w-48">
            <ComboboxSelect
              :model-value="scopeFilter"
              :options="scopeOptions"
              placeholder="Cakupan"
              @update:model-value="(val) => { scopeFilter = String(val) as PaymentMethodScope | typeof ALL_OPTION }"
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

      <div v-if="loading" class="flex flex-col gap-2.5 rounded-lg border p-4">
        <Skeleton v-for="i in 4" :key="i" class="h-11 w-full" />
      </div>

      <SettingsPanelState
        v-else-if="methods.length === 0"
        kind="empty"
        :title="hasFilters ? 'Tidak ada metode yang sesuai filter' : 'Belum ada metode pembayaran'"
        :message="
          hasFilters
            ? 'Coba ubah kata kunci pencarian atau reset filter.'
            : 'Muat preset standar (Tunai, QRIS, Transfer Bank, Kartu Debit, E-Wallet) atau tambah kanal pembayaran khusus.'
        "
      >
        <template v-if="canUpdate">
          <Button
            v-if="hasFilters"
            type="button"
            variant="outline"
            size="sm"
            @click="search = ''; scopeFilter = ALL_OPTION; statusFilter = 'all'"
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
              <Spinner v-if="seeding" data-icon="inline-start" />
              <HugeiconsIcon v-else :icon="SparklesIcon" data-icon="inline-start" aria-hidden="true" />
              Muat Preset Default
            </Button>
            <Button type="button" size="sm" @click="editingMethod = null; dialogOpen = true">
              <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" aria-hidden="true" />
              Tambah Metode
            </Button>
          </template>
        </template>
      </SettingsPanelState>

      <div v-else class="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kode</TableHead>
              <TableHead>Metode Pembayaran</TableHead>
              <TableHead>Kategori</TableHead>
              <TableHead>Akun Tujuan</TableHead>
              <TableHead class="text-right">MDR / Biaya</TableHead>
              <TableHead>Cakupan</TableHead>
              <TableHead>Default</TableHead>
              <TableHead>Status</TableHead>
              <TableHead v-if="canUpdate" class="w-16 text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow v-for="item in methods" :key="item.id">
              <TableCell class="font-medium tabular-nums">{{ item.code }}</TableCell>
              <TableCell>
                <div class="font-medium">{{ item.name }}</div>
                <p v-if="item.requires_reference" class="text-[11px] text-muted-foreground">
                  Wajib nomor referensi
                </p>
              </TableCell>
              <TableCell>
                <Badge variant="outline">{{ item.category_label }}</Badge>
              </TableCell>
              <TableCell>
                <span v-if="item.cash_bank_account" class="text-sm">
                  {{ item.cash_bank_account.name }}
                </span>
                <span v-else class="text-xs text-muted-foreground">—</span>
              </TableCell>
              <TableCell class="text-right text-sm tabular-nums">
                <span v-if="item.mdr_rate > 0 || item.fixed_fee > 0">
                  <template v-if="item.mdr_rate > 0">{{ formatRate(item.mdr_rate) }}%</template>
                  <template v-if="item.mdr_rate > 0 && item.fixed_fee > 0"> + </template>
                  <template v-if="item.fixed_fee > 0">{{ currencyFormat.format(item.fixed_fee) }}</template>
                </span>
                <span v-else class="text-xs text-muted-foreground">Gratis</span>
              </TableCell>
              <TableCell>
                <span class="text-sm text-muted-foreground">{{ item.scope_label }}</span>
              </TableCell>
              <TableCell>
                <div class="flex flex-wrap gap-1">
                  <Badge v-if="item.is_default_sales" variant="default">Default Jual</Badge>
                  <Badge v-if="item.is_default_purchase" variant="secondary">Default Beli</Badge>
                  <span v-if="!item.is_default_sales && !item.is_default_purchase" class="text-xs text-muted-foreground">—</span>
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
                      <span class="sr-only">Aksi metode pembayaran</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" class="w-52">
                    <DropdownMenuGroup>
                      <DropdownMenuItem @click="editingMethod = item; dialogOpen = true">
                        <HugeiconsIcon :icon="Edit01Icon" class="mr-2 size-4" aria-hidden="true" />
                        Ubah Metode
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
                        Hapus Metode
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>

      <div
        v-if="meta.last_page > 1"
        class="flex items-center justify-between pt-2 text-xs text-muted-foreground"
      >
        <span class="tabular-nums">
          Halaman {{ meta.current_page }} dari {{ meta.last_page }} ({{ meta.total }} metode)
        </span>
        <div class="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            :disabled="meta.current_page <= 1 || loading"
            @click="fetchMethods(meta.current_page - 1)"
          >
            Sebelumnya
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            :disabled="meta.current_page >= meta.last_page || loading"
            @click="fetchMethods(meta.current_page + 1)"
          >
            Berikutnya
          </Button>
        </div>
      </div>
    </CardContent>
  </Card>

  <PaymentMethodFormDialog
    :open="dialogOpen"
    :editing-method="editingMethod"
    @update:open="dialogOpen = $event"
    @saved="fetchMethods(currentPage)"
  />

  <AlertDialog v-model:open="deleteDialogOpen">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Hapus Metode Pembayaran?</AlertDialogTitle>
        <AlertDialogDescription>
          Metode <strong>{{ deleteTarget?.name }}</strong> ({{ deleteTarget?.code }}) akan dihapus.
          Histori transaksi lama tetap tersimpan aman.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel :disabled="deleting">Batal</AlertDialogCancel>
        <AlertDialogAction
          class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          :disabled="deleting"
          @click.prevent="confirmDelete"
        >
          <Spinner v-if="deleting" data-icon="inline-start" />
          Hapus Metode
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
