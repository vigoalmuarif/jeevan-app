<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  Add01Icon,
  Alert02Icon,
  BankIcon,
  CreditCardIcon,
  Delete02Icon,
  Edit01Icon,
  LockIcon,
  MoreHorizontalIcon,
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
import CashBankAccountFormDialog from '../components/CashBankAccountFormDialog.vue'
import PaymentMethodFormDialog from '../components/PaymentMethodFormDialog.vue'
import { cashBankAccountService } from '../services/cash-bank-account.service'
import { paymentMethodService } from '../services/payment-method.service'
import type {
  CashBankAccountItem,
  CashBankAccountType,
  PaymentMethodDefaultTarget,
  PaymentMethodItem,
  PaymentMethodScope,
} from '../types/payment-master.types'

type SectionKey = 'methods' | 'accounts'

type PanelErrorState =
  | { kind: 'permission_denied'; message: string }
  | { kind: 'module_unavailable'; message: string }
  | { kind: 'recoverable'; message: string }
  | null

const auth = useAuthStore()
const canUpdate = computed(() => auth.hasRole('owner') || auth.hasPermission('core.setting.update'))

const activeSection = ref<SectionKey>('methods')

const navItems: Array<{
  key: SectionKey
  label: string
  description: string
  icon: typeof CreditCardIcon
}> = [
  {
    key: 'methods',
    label: 'Metode Pembayaran',
    description: 'QRIS, EDC, Transfer, MDR',
    icon: CreditCardIcon,
  },
  {
    key: 'accounts',
    label: 'Akun Kas & Bank',
    description: 'Kas laci, rekening & e-wallet',
    icon: BankIcon,
  },
]

const ALL_OPTION = '__all__'

// Methods state
const methodsLoading = ref(true)
const methodsSeeding = ref(false)
const methodsTogglingId = ref<number | null>(null)
const methodsError = ref<PanelErrorState>(null)
const methods = ref<PaymentMethodItem[]>([])
const methodsMeta = ref({ current_page: 1, per_page: 15, total: 0, last_page: 1 })
const methodSearch = ref('')
const methodScopeFilter = ref<PaymentMethodScope | typeof ALL_OPTION>(ALL_OPTION)
const methodStatusFilter = ref<'all' | 'active' | 'inactive'>('all')
const methodPage = ref(1)
const methodDialogOpen = ref(false)
const editingMethod = ref<PaymentMethodItem | null>(null)
const deleteMethodTarget = ref<PaymentMethodItem | null>(null)
const deletingMethod = ref(false)
const deleteMethodDialogOpen = computed({
  get: () => deleteMethodTarget.value !== null,
  set: (val: boolean) => {
    if (!val) deleteMethodTarget.value = null
  },
})

// Accounts state
const accountsLoading = ref(true)
const accountsSeeding = ref(false)
const accountsTogglingId = ref<number | null>(null)
const accountsError = ref<PanelErrorState>(null)
const accounts = ref<CashBankAccountItem[]>([])
const accountsMeta = ref({ current_page: 1, per_page: 15, total: 0, last_page: 1 })
const accountSearch = ref('')
const accountTypeFilter = ref<CashBankAccountType | typeof ALL_OPTION>(ALL_OPTION)
const accountStatusFilter = ref<'all' | 'active' | 'inactive'>('all')
const accountPage = ref(1)
const accountDialogOpen = ref(false)
const editingAccount = ref<CashBankAccountItem | null>(null)
const deleteAccountTarget = ref<CashBankAccountItem | null>(null)
const deletingAccount = ref(false)
const deleteAccountDialogOpen = computed({
  get: () => deleteAccountTarget.value !== null,
  set: (val: boolean) => {
    if (!val) deleteAccountTarget.value = null
  },
})

const scopeOptions = [
  { value: ALL_OPTION, label: 'Semua Cakupan' },
  { value: 'both', label: 'Penjualan & Pembelian' },
  { value: 'sales', label: 'Penjualan Saja' },
  { value: 'purchase', label: 'Pembelian Saja' },
]

const accountTypeOptions = [
  { value: ALL_OPTION, label: 'Semua Jenis' },
  { value: 'cash', label: 'Kas Tunai' },
  { value: 'bank', label: 'Rekening Bank' },
  { value: 'ewallet', label: 'E-Wallet' },
]

const statusOptions = [
  { value: 'all', label: 'Semua Status' },
  { value: 'active', label: 'Aktif' },
  { value: 'inactive', label: 'Nonaktif' },
]

const hasMethodFilters = computed(
  () => methodSearch.value.trim() !== '' || methodScopeFilter.value !== ALL_OPTION || methodStatusFilter.value !== 'all',
)
const hasAccountFilters = computed(
  () => accountSearch.value.trim() !== '' || accountTypeFilter.value !== ALL_OPTION || accountStatusFilter.value !== 'all',
)

const currencyFormat = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})

function mapErrorState(err: unknown, fallback: string): PanelErrorState {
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
      message: normalized.message || 'Anda tidak memiliki izin untuk mengakses pengaturan ini.',
    }
  }
  return {
    kind: 'recoverable',
    message: normalized.message || fallback,
  }
}

async function fetchMethods(page = methodPage.value) {
  methodsLoading.value = true
  methodsError.value = null
  try {
    const res = await paymentMethodService.list({
      search: methodSearch.value,
      scope: methodScopeFilter.value === ALL_OPTION ? '' : methodScopeFilter.value,
      is_active: methodStatusFilter.value === 'all' ? '' : methodStatusFilter.value === 'active',
      page,
      per_page: 15,
    })
    methods.value = res.data
    methodsMeta.value = res.meta
    methodPage.value = res.meta.current_page
  } catch (err) {
    methodsError.value = mapErrorState(err, 'Gagal memuat metode pembayaran.')
  } finally {
    methodsLoading.value = false
  }
}

async function fetchAccounts(page = accountPage.value) {
  accountsLoading.value = true
  accountsError.value = null
  try {
    const res = await cashBankAccountService.list({
      search: accountSearch.value,
      account_type: accountTypeFilter.value === ALL_OPTION ? '' : accountTypeFilter.value,
      is_active: accountStatusFilter.value === 'all' ? '' : accountStatusFilter.value === 'active',
      page,
      per_page: 15,
    })
    accounts.value = res.data
    accountsMeta.value = res.meta
    accountPage.value = res.meta.current_page
  } catch (err) {
    accountsError.value = mapErrorState(err, 'Gagal memuat akun kas & bank.')
  } finally {
    accountsLoading.value = false
  }
}

let methodSearchTimer: ReturnType<typeof setTimeout> | null = null
watch(methodSearch, () => {
  if (methodSearchTimer) clearTimeout(methodSearchTimer)
  methodSearchTimer = setTimeout(() => {
    methodPage.value = 1
    void fetchMethods(1)
  }, 300)
})
watch([methodScopeFilter, methodStatusFilter], () => {
  methodPage.value = 1
  void fetchMethods(1)
})

let accountSearchTimer: ReturnType<typeof setTimeout> | null = null
watch(accountSearch, () => {
  if (accountSearchTimer) clearTimeout(accountSearchTimer)
  accountSearchTimer = setTimeout(() => {
    accountPage.value = 1
    void fetchAccounts(1)
  }, 300)
})
watch([accountTypeFilter, accountStatusFilter], () => {
  accountPage.value = 1
  void fetchAccounts(1)
})

async function handleSeedMethods() {
  methodsSeeding.value = true
  try {
    await paymentMethodService.seedDefaults()
    toast.success('Preset metode pembayaran & akun standar berhasil dimuat.')
    await Promise.all([fetchMethods(1), fetchAccounts(1)])
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    methodsSeeding.value = false
  }
}

async function handleSeedAccounts() {
  accountsSeeding.value = true
  try {
    await cashBankAccountService.seedDefaults()
    toast.success('Preset akun kas & bank standar berhasil dimuat.')
    await fetchAccounts(1)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    accountsSeeding.value = false
  }
}

async function handleToggleMethodActive(item: PaymentMethodItem, nextActive: boolean) {
  methodsTogglingId.value = item.id
  try {
    await paymentMethodService.update(item.id, { is_active: nextActive })
    toast.success(`Metode "${item.name}" ${nextActive ? 'diaktifkan' : 'dinonaktifkan'}.`)
    await fetchMethods(methodPage.value)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    methodsTogglingId.value = null
  }
}

async function handleSetMethodDefault(item: PaymentMethodItem, target: PaymentMethodDefaultTarget) {
  methodsTogglingId.value = item.id
  try {
    await paymentMethodService.setDefault(item.id, target)
    toast.success(
      `"${item.name}" ditetapkan sebagai default ${target === 'sales' ? 'Penjualan' : 'Pembelian'}.`,
    )
    await fetchMethods(methodPage.value)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    methodsTogglingId.value = null
  }
}

async function confirmDeleteMethod() {
  if (!deleteMethodTarget.value) return
  deletingMethod.value = true
  try {
    await paymentMethodService.remove(deleteMethodTarget.value.id)
    toast.success(`Metode "${deleteMethodTarget.value.name}" berhasil dihapus.`)
    deleteMethodTarget.value = null
    const nextPage = methods.value.length === 1 && methodPage.value > 1 ? methodPage.value - 1 : methodPage.value
    await Promise.all([fetchMethods(nextPage), fetchAccounts(accountPage.value)])
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    deletingMethod.value = false
  }
}

async function handleToggleAccountActive(item: CashBankAccountItem, nextActive: boolean) {
  accountsTogglingId.value = item.id
  try {
    await cashBankAccountService.update(item.id, { is_active: nextActive })
    toast.success(`Akun "${item.name}" ${nextActive ? 'diaktifkan' : 'dinonaktifkan'}.`)
    await fetchAccounts(accountPage.value)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    accountsTogglingId.value = null
  }
}

async function handleSetAccountDefault(item: CashBankAccountItem) {
  accountsTogglingId.value = item.id
  try {
    await cashBankAccountService.setDefault(item.id)
    toast.success(`"${item.name}" ditetapkan sebagai akun default.`)
    await fetchAccounts(accountPage.value)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    accountsTogglingId.value = null
  }
}

async function confirmDeleteAccount() {
  if (!deleteAccountTarget.value) return
  deletingAccount.value = true
  try {
    await cashBankAccountService.remove(deleteAccountTarget.value.id)
    toast.success(`Akun "${deleteAccountTarget.value.name}" berhasil dihapus.`)
    deleteAccountTarget.value = null
    const nextPage = accounts.value.length === 1 && accountPage.value > 1 ? accountPage.value - 1 : accountPage.value
    await fetchAccounts(nextPage)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    deletingAccount.value = false
  }
}

function formatRate(rate: number): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: rate % 1 === 0 ? 0 : 1,
    maximumFractionDigits: 2,
  }).format(rate)
}

onMounted(() => {
  void Promise.all([fetchMethods(1), fetchAccounts(1)])
})
</script>

<template>
  <div class="grid items-start gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
    <nav aria-label="Kategori Pengaturan Pembayaran" class="flex gap-1.5 overflow-x-auto pb-1 lg:sticky lg:top-4 lg:flex-col lg:overflow-visible lg:pb-0">
      <button
        v-for="item in navItems"
        :key="item.key"
        type="button"
        class="group flex shrink-0 items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all lg:w-full"
        :class="
          activeSection === item.key
            ? 'border-primary/25 bg-primary/5 text-foreground shadow-xs'
            : 'border-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground'
        "
        @click="activeSection = item.key"
      >
        <div
          class="flex size-8 shrink-0 items-center justify-center rounded-lg border transition-colors"
          :class="
            activeSection === item.key
              ? 'border-primary/20 bg-primary/10 text-primary'
              : 'border-border bg-background text-muted-foreground'
          "
        >
          <HugeiconsIcon :icon="item.icon" class="size-4" aria-hidden="true" />
        </div>
        <div class="min-w-0">
          <div class="truncate text-sm font-medium">{{ item.label }}</div>
          <div class="truncate text-[11px] text-muted-foreground">{{ item.description }}</div>
        </div>
      </button>
    </nav>

    <!-- Section 1: Metode Pembayaran -->
    <Card v-if="activeSection === 'methods'">
      <CardHeader class="flex flex-col gap-3 border-b md:flex-row md:items-center md:justify-between md:gap-4">
        <div class="min-w-0 flex-1 space-y-1">
          <CardTitle class="flex items-center gap-2 text-lg">
            <HugeiconsIcon :icon="CreditCardIcon" class="size-5 shrink-0 text-primary" aria-hidden="true" />
            Metode Pembayaran
          </CardTitle>
          <CardDescription>
            Kelola kanal pembayaran (Tunai, QRIS BCA, EDC Mandiri, Transfer) beserta akun kas/bank tujuan dan biaya MDR.
          </CardDescription>
        </div>

        <div v-if="canUpdate && !methodsError" class="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
          <Button
            type="button"
            variant="outline"
            size="sm"
            class="h-8 whitespace-nowrap"
            :disabled="methodsSeeding || methodsLoading"
            @click="handleSeedMethods"
          >
            <Spinner v-if="methodsSeeding" class="size-4" />
            <HugeiconsIcon v-else :icon="SparklesIcon" class="size-4" aria-hidden="true" />
            Muat Preset Default
          </Button>
          <Button
            type="button"
            size="sm"
            class="h-8 whitespace-nowrap"
            @click="editingMethod = null; methodDialogOpen = true"
          >
            <HugeiconsIcon :icon="Add01Icon" class="size-4" aria-hidden="true" />
            Tambah Metode
          </Button>
        </div>
      </CardHeader>

      <CardContent class="space-y-4">
        <div
          v-if="methodsError"
          class="flex flex-col items-center justify-center rounded-xl border border-dashed p-10 text-center"
        >
          <div class="mb-3 rounded-full bg-muted p-3">
            <HugeiconsIcon
              :icon="methodsError.kind === 'recoverable' ? Alert02Icon : LockIcon"
              class="size-6 text-muted-foreground"
              aria-hidden="true"
            />
          </div>
          <h3 class="text-base font-semibold">
            {{
              methodsError.kind === 'module_unavailable'
                ? 'Modul Tidak Tersedia'
                : methodsError.kind === 'permission_denied'
                  ? 'Akses Ditolak'
                  : 'Gagal Memuat Metode Pembayaran'
            }}
          </h3>
          <p class="mt-1 max-w-md text-sm text-muted-foreground">{{ methodsError.message }}</p>
          <Button
            v-if="methodsError.kind === 'recoverable'"
            type="button"
            variant="outline"
            size="sm"
            class="mt-4"
            @click="fetchMethods(methodPage)"
          >
            <HugeiconsIcon :icon="RefreshIcon" class="mr-1.5 size-4" aria-hidden="true" />
            Coba Lagi
          </Button>
        </div>

        <template v-else>
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div class="relative w-full sm:max-w-xs">
              <HugeiconsIcon
                :icon="Search01Icon"
                class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input v-model="methodSearch" placeholder="Cari kode atau nama metode..." class="pl-9" />
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <div class="w-48">
                <ComboboxSelect
                  :model-value="methodScopeFilter"
                  :options="scopeOptions"
                  placeholder="Cakupan"
                  @update:model-value="(val) => { methodScopeFilter = String(val) as PaymentMethodScope | typeof ALL_OPTION }"
                />
              </div>
              <div class="w-40">
                <ComboboxSelect
                  :model-value="methodStatusFilter"
                  :options="statusOptions"
                  placeholder="Status"
                  @update:model-value="(val) => { methodStatusFilter = String(val) as 'all' | 'active' | 'inactive' }"
                />
              </div>
            </div>
          </div>

          <div v-if="methodsLoading" class="space-y-2.5 rounded-lg border p-4">
            <Skeleton v-for="i in 4" :key="i" class="h-11 w-full" />
          </div>

          <div
            v-else-if="methods.length === 0"
            class="flex flex-col items-center justify-center rounded-xl border border-dashed p-10 text-center"
          >
            <div class="mb-3 rounded-full bg-primary/10 p-3 text-primary">
              <HugeiconsIcon :icon="CreditCardIcon" class="size-6" aria-hidden="true" />
            </div>
            <h3 class="text-base font-semibold">
              {{ hasMethodFilters ? 'Tidak ada metode yang sesuai filter' : 'Belum ada metode pembayaran' }}
            </h3>
            <p class="mt-1 max-w-md text-sm text-muted-foreground">
              {{
                hasMethodFilters
                  ? 'Coba ubah kata kunci pencarian atau reset filter.'
                  : 'Muat preset standar (Tunai, QRIS, Transfer Bank, Kartu Debit, E-Wallet) atau tambah kanal pembayaran khusus.'
              }}
            </p>
            <div v-if="canUpdate" class="mt-4 flex flex-wrap items-center justify-center gap-2">
              <Button
                v-if="hasMethodFilters"
                type="button"
                variant="outline"
                size="sm"
                @click="methodSearch = ''; methodScopeFilter = ALL_OPTION; methodStatusFilter = 'all'"
              >
                Reset Filter
              </Button>
              <template v-else>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  :disabled="methodsSeeding"
                  @click="handleSeedMethods"
                >
                  <Spinner v-if="methodsSeeding" class="mr-2 size-4" />
                  <HugeiconsIcon v-else :icon="SparklesIcon" class="mr-1.5 size-4" aria-hidden="true" />
                  Muat Preset Default
                </Button>
                <Button type="button" size="sm" @click="editingMethod = null; methodDialogOpen = true">
                  <HugeiconsIcon :icon="Add01Icon" class="mr-1.5 size-4" aria-hidden="true" />
                  Tambah Metode
                </Button>
              </template>
            </div>
          </div>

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
                      :disabled="methodsTogglingId === item.id"
                      @update:model-value="(val) => handleToggleMethodActive(item, Boolean(val))"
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
                        <DropdownMenuItem @click="editingMethod = item; methodDialogOpen = true">
                          <HugeiconsIcon :icon="Edit01Icon" class="mr-2 size-4" aria-hidden="true" />
                          Ubah Metode
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          v-if="item.is_active && (item.scope === 'sales' || item.scope === 'both') && !item.is_default_sales"
                          @click="handleSetMethodDefault(item, 'sales')"
                        >
                          <HugeiconsIcon :icon="StarIcon" class="mr-2 size-4" aria-hidden="true" />
                          Jadikan Default Penjualan
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          v-if="item.is_active && (item.scope === 'purchase' || item.scope === 'both') && !item.is_default_purchase"
                          @click="handleSetMethodDefault(item, 'purchase')"
                        >
                          <HugeiconsIcon :icon="StarIcon" class="mr-2 size-4" aria-hidden="true" />
                          Jadikan Default Pembelian
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          class="text-destructive focus:text-destructive"
                          @click="deleteMethodTarget = item"
                        >
                          <HugeiconsIcon :icon="Delete02Icon" class="mr-2 size-4" aria-hidden="true" />
                          Hapus Metode
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>

          <div
            v-if="methodsMeta.last_page > 1"
            class="flex items-center justify-between pt-2 text-xs text-muted-foreground"
          >
            <span class="tabular-nums">
              Halaman {{ methodsMeta.current_page }} dari {{ methodsMeta.last_page }} ({{ methodsMeta.total }} metode)
            </span>
            <div class="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                :disabled="methodsMeta.current_page <= 1 || methodsLoading"
                @click="fetchMethods(methodsMeta.current_page - 1)"
              >
                Sebelumnya
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                :disabled="methodsMeta.current_page >= methodsMeta.last_page || methodsLoading"
                @click="fetchMethods(methodsMeta.current_page + 1)"
              >
                Berikutnya
              </Button>
            </div>
          </div>
        </template>
      </CardContent>
    </Card>

    <!-- Section 2: Akun Kas & Bank -->
    <Card v-else>
      <CardHeader class="flex flex-col gap-3 border-b md:flex-row md:items-center md:justify-between md:gap-4">
        <div class="min-w-0 flex-1 space-y-1">
          <CardTitle class="flex items-center gap-2 text-lg">
            <HugeiconsIcon :icon="BankIcon" class="size-5 shrink-0 text-primary" aria-hidden="true" />
            Akun Kas &amp; Bank
          </CardTitle>
          <CardDescription>
            Kelola kas laci cabang, rekening bank operasional, dan dompet digital merchant.
          </CardDescription>
        </div>

        <div v-if="canUpdate && !accountsError" class="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
          <Button
            type="button"
            variant="outline"
            size="sm"
            class="h-8 whitespace-nowrap"
            :disabled="accountsSeeding || accountsLoading"
            @click="handleSeedAccounts"
          >
            <Spinner v-if="accountsSeeding" class="size-4" />
            <HugeiconsIcon v-else :icon="SparklesIcon" class="size-4" aria-hidden="true" />
            Muat Preset Default
          </Button>
          <Button
            type="button"
            size="sm"
            class="h-8 whitespace-nowrap"
            @click="editingAccount = null; accountDialogOpen = true"
          >
            <HugeiconsIcon :icon="Add01Icon" class="size-4" aria-hidden="true" />
            Tambah Akun
          </Button>
        </div>
      </CardHeader>

      <CardContent class="space-y-4">
        <div
          v-if="accountsError"
          class="flex flex-col items-center justify-center rounded-xl border border-dashed p-10 text-center"
        >
          <div class="mb-3 rounded-full bg-muted p-3">
            <HugeiconsIcon
              :icon="accountsError.kind === 'recoverable' ? Alert02Icon : LockIcon"
              class="size-6 text-muted-foreground"
              aria-hidden="true"
            />
          </div>
          <h3 class="text-base font-semibold">
            {{
              accountsError.kind === 'module_unavailable'
                ? 'Modul Tidak Tersedia'
                : accountsError.kind === 'permission_denied'
                  ? 'Akses Ditolak'
                  : 'Gagal Memuat Akun Kas & Bank'
            }}
          </h3>
          <p class="mt-1 max-w-md text-sm text-muted-foreground">{{ accountsError.message }}</p>
          <Button
            v-if="accountsError.kind === 'recoverable'"
            type="button"
            variant="outline"
            size="sm"
            class="mt-4"
            @click="fetchAccounts(accountPage)"
          >
            <HugeiconsIcon :icon="RefreshIcon" class="mr-1.5 size-4" aria-hidden="true" />
            Coba Lagi
          </Button>
        </div>

        <template v-else>
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div class="relative w-full sm:max-w-xs">
              <HugeiconsIcon
                :icon="Search01Icon"
                class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input v-model="accountSearch" placeholder="Cari kode, nama, atau no. rekening..." class="pl-9" />
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <div class="w-44">
                <ComboboxSelect
                  :model-value="accountTypeFilter"
                  :options="accountTypeOptions"
                  placeholder="Jenis Akun"
                  @update:model-value="(val) => { accountTypeFilter = String(val) as CashBankAccountType | typeof ALL_OPTION }"
                />
              </div>
              <div class="w-40">
                <ComboboxSelect
                  :model-value="accountStatusFilter"
                  :options="statusOptions"
                  placeholder="Status"
                  @update:model-value="(val) => { accountStatusFilter = String(val) as 'all' | 'active' | 'inactive' }"
                />
              </div>
            </div>
          </div>

          <div v-if="accountsLoading" class="space-y-2.5 rounded-lg border p-4">
            <Skeleton v-for="i in 3" :key="i" class="h-11 w-full" />
          </div>

          <div
            v-else-if="accounts.length === 0"
            class="flex flex-col items-center justify-center rounded-xl border border-dashed p-10 text-center"
          >
            <div class="mb-3 rounded-full bg-primary/10 p-3 text-primary">
              <HugeiconsIcon :icon="BankIcon" class="size-6" aria-hidden="true" />
            </div>
            <h3 class="text-base font-semibold">
              {{ hasAccountFilters ? 'Tidak ada akun yang sesuai filter' : 'Belum ada akun kas & bank' }}
            </h3>
            <p class="mt-1 max-w-md text-sm text-muted-foreground">
              {{
                hasAccountFilters
                  ? 'Coba ubah kata kunci pencarian atau reset filter.'
                  : 'Muat preset standar (Kas Utama & Rekening Bank Utama) atau tambah akun baru.'
              }}
            </p>
            <div v-if="canUpdate" class="mt-4 flex flex-wrap items-center justify-center gap-2">
              <Button
                v-if="hasAccountFilters"
                type="button"
                variant="outline"
                size="sm"
                @click="accountSearch = ''; accountTypeFilter = ALL_OPTION; accountStatusFilter = 'all'"
              >
                Reset Filter
              </Button>
              <template v-else>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  :disabled="accountsSeeding"
                  @click="handleSeedAccounts"
                >
                  <Spinner v-if="accountsSeeding" class="mr-2 size-4" />
                  <HugeiconsIcon v-else :icon="SparklesIcon" class="mr-1.5 size-4" aria-hidden="true" />
                  Muat Preset Default
                </Button>
                <Button type="button" size="sm" @click="editingAccount = null; accountDialogOpen = true">
                  <HugeiconsIcon :icon="Add01Icon" class="mr-1.5 size-4" aria-hidden="true" />
                  Tambah Akun
                </Button>
              </template>
            </div>
          </div>

          <div v-else class="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kode</TableHead>
                  <TableHead>Nama Akun</TableHead>
                  <TableHead>Jenis</TableHead>
                  <TableHead>Cabang</TableHead>
                  <TableHead class="text-right">Saldo Awal</TableHead>
                  <TableHead class="text-right">Metode</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead v-if="canUpdate" class="w-16 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow v-for="acc in accounts" :key="acc.id">
                  <TableCell class="font-medium tabular-nums">{{ acc.code }}</TableCell>
                  <TableCell>
                    <div class="flex items-center gap-2 font-medium">
                      <span>{{ acc.name }}</span>
                      <Badge v-if="acc.is_default" variant="default">Default</Badge>
                    </div>
                    <p v-if="acc.bank_name || acc.account_number" class="text-xs text-muted-foreground tabular-nums">
                      {{ [acc.bank_name, acc.account_number].filter(Boolean).join(' · ') }}
                    </p>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{{ acc.account_type_label }}</Badge>
                  </TableCell>
                  <TableCell>
                    <span class="text-sm text-muted-foreground">
                      {{ acc.branch ? acc.branch.name : 'Semua Cabang' }}
                    </span>
                  </TableCell>
                  <TableCell class="text-right tabular-nums">
                    {{ currencyFormat.format(acc.opening_balance) }}
                  </TableCell>
                  <TableCell class="text-right tabular-nums text-muted-foreground">
                    {{ acc.payment_methods_count ?? 0 }}
                  </TableCell>
                  <TableCell>
                    <Switch
                      v-if="canUpdate"
                      :model-value="acc.is_active"
                      :disabled="accountsTogglingId === acc.id"
                      @update:model-value="(val) => handleToggleAccountActive(acc, Boolean(val))"
                    />
                    <Badge v-else :variant="acc.is_active ? 'default' : 'secondary'">
                      {{ acc.is_active ? 'Aktif' : 'Nonaktif' }}
                    </Badge>
                  </TableCell>
                  <TableCell v-if="canUpdate" class="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger as-child>
                        <Button type="button" variant="ghost" size="icon" class="size-8">
                          <HugeiconsIcon :icon="MoreHorizontalIcon" class="size-4" aria-hidden="true" />
                          <span class="sr-only">Aksi akun kas/bank</span>
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" class="w-48">
                        <DropdownMenuItem @click="editingAccount = acc; accountDialogOpen = true">
                          <HugeiconsIcon :icon="Edit01Icon" class="mr-2 size-4" aria-hidden="true" />
                          Ubah Akun
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          v-if="acc.is_active && !acc.is_default"
                          @click="handleSetAccountDefault(acc)"
                        >
                          <HugeiconsIcon :icon="StarIcon" class="mr-2 size-4" aria-hidden="true" />
                          Jadikan Default
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          class="text-destructive focus:text-destructive"
                          @click="deleteAccountTarget = acc"
                        >
                          <HugeiconsIcon :icon="Delete02Icon" class="mr-2 size-4" aria-hidden="true" />
                          Hapus Akun
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>

          <div
            v-if="accountsMeta.last_page > 1"
            class="flex items-center justify-between pt-2 text-xs text-muted-foreground"
          >
            <span class="tabular-nums">
              Halaman {{ accountsMeta.current_page }} dari {{ accountsMeta.last_page }} ({{ accountsMeta.total }} akun)
            </span>
            <div class="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                :disabled="accountsMeta.current_page <= 1 || accountsLoading"
                @click="fetchAccounts(accountsMeta.current_page - 1)"
              >
                Sebelumnya
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                :disabled="accountsMeta.current_page >= accountsMeta.last_page || accountsLoading"
                @click="fetchAccounts(accountsMeta.current_page + 1)"
              >
                Berikutnya
              </Button>
            </div>
          </div>
        </template>
      </CardContent>
    </Card>
  </div>

  <PaymentMethodFormDialog
    :open="methodDialogOpen"
    :editing-method="editingMethod"
    @update:open="methodDialogOpen = $event"
    @saved="fetchMethods(methodPage); fetchAccounts(accountPage)"
  />

  <CashBankAccountFormDialog
    :open="accountDialogOpen"
    :editing-account="editingAccount"
    @update:open="accountDialogOpen = $event"
    @saved="fetchAccounts(accountPage)"
  />

  <AlertDialog v-model:open="deleteMethodDialogOpen">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Hapus Metode Pembayaran?</AlertDialogTitle>
        <AlertDialogDescription>
          Metode <strong>{{ deleteMethodTarget?.name }}</strong> ({{ deleteMethodTarget?.code }}) akan dihapus.
          Histori transaksi lama tetap tersimpan aman.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel :disabled="deletingMethod">Batal</AlertDialogCancel>
        <AlertDialogAction
          class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          :disabled="deletingMethod"
          @click.prevent="confirmDeleteMethod"
        >
          <Spinner v-if="deletingMethod" class="mr-2 size-4" />
          Hapus Metode
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>

  <AlertDialog v-model:open="deleteAccountDialogOpen">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Hapus Akun Kas &amp; Bank?</AlertDialogTitle>
        <AlertDialogDescription>
          Akun <strong>{{ deleteAccountTarget?.name }}</strong> ({{ deleteAccountTarget?.code }}) akan dihapus.
          Penghapusan ditolak apabila masih terhubung ke metode pembayaran aktif.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel :disabled="deletingAccount">Batal</AlertDialogCancel>
        <AlertDialogAction
          class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          :disabled="deletingAccount"
          @click.prevent="confirmDeleteAccount"
        >
          <Spinner v-if="deletingAccount" class="mr-2 size-4" />
          Hapus Akun
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
