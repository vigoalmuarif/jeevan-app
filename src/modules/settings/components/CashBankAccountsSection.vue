<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  Add01Icon,
  BankIcon,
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
import CashBankAccountFormDialog from './CashBankAccountFormDialog.vue'
import SettingsPanelState, { type SettingsStateKind } from './SettingsPanelState.vue'
import { cashBankAccountService } from '../services/cash-bank-account.service'
import type { CashBankAccountItem, CashBankAccountType } from '../types/payment-master.types'

type PanelErrorState = { kind: Exclude<SettingsStateKind, 'empty'>; message: string } | null

const ALL_OPTION = '__all__'

const auth = useAuthStore()
const canUpdate = computed(() => auth.hasRole('owner') || auth.hasPermission('core.setting.update'))

const loading = ref(true)
const seeding = ref(false)
const togglingId = ref<number | null>(null)
const errorState = ref<PanelErrorState>(null)
const accounts = ref<CashBankAccountItem[]>([])
const meta = ref({ current_page: 1, per_page: 15, total: 0, last_page: 1 })
const search = ref('')
const typeFilter = ref<CashBankAccountType | typeof ALL_OPTION>(ALL_OPTION)
const statusFilter = ref<'all' | 'active' | 'inactive'>('all')
const currentPage = ref(1)
const dialogOpen = ref(false)
const editingAccount = ref<CashBankAccountItem | null>(null)
const deleteTarget = ref<CashBankAccountItem | null>(null)
const deleting = ref(false)

const deleteDialogOpen = computed({
  get: () => deleteTarget.value !== null,
  set: (val: boolean) => {
    if (!val) deleteTarget.value = null
  },
})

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

const hasFilters = computed(
  () => search.value.trim() !== '' || typeFilter.value !== ALL_OPTION || statusFilter.value !== 'all',
)

const currencyFormat = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})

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
      message: normalized.message || 'Anda tidak memiliki izin untuk melihat akun kas & bank.',
    }
  }
  return {
    kind: 'recoverable',
    message: normalized.message || 'Gagal memuat akun kas & bank.',
  }
}

async function fetchAccounts(page = currentPage.value) {
  loading.value = true
  errorState.value = null
  try {
    const res = await cashBankAccountService.list({
      search: search.value,
      account_type: typeFilter.value === ALL_OPTION ? '' : typeFilter.value,
      is_active: statusFilter.value === 'all' ? '' : statusFilter.value === 'active',
      page,
      per_page: 15,
    })
    accounts.value = res.data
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
    void fetchAccounts(1)
  }, 300)
})

watch([typeFilter, statusFilter], () => {
  currentPage.value = 1
  void fetchAccounts(1)
})

async function handleSeedDefaults() {
  seeding.value = true
  try {
    await cashBankAccountService.seedDefaults()
    toast.success('Preset akun kas & bank standar berhasil dimuat.')
    await fetchAccounts(1)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    seeding.value = false
  }
}

async function handleToggleActive(item: CashBankAccountItem, nextActive: boolean) {
  togglingId.value = item.id
  try {
    await cashBankAccountService.update(item.id, { is_active: nextActive })
    toast.success(`Akun "${item.name}" ${nextActive ? 'diaktifkan' : 'dinonaktifkan'}.`)
    await fetchAccounts(currentPage.value)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    togglingId.value = null
  }
}

async function handleSetDefault(item: CashBankAccountItem) {
  togglingId.value = item.id
  try {
    await cashBankAccountService.setDefault(item.id)
    toast.success(`"${item.name}" ditetapkan sebagai akun default.`)
    await fetchAccounts(currentPage.value)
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
    await cashBankAccountService.remove(deleteTarget.value.id)
    toast.success(`Akun "${deleteTarget.value.name}" berhasil dihapus.`)
    deleteTarget.value = null
    const nextPage = accounts.value.length === 1 && currentPage.value > 1 ? currentPage.value - 1 : currentPage.value
    await fetchAccounts(nextPage)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    deleting.value = false
  }
}

onMounted(() => {
  void fetchAccounts(1)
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
    @retry="fetchAccounts(currentPage)"
  />

  <Card v-else>
    <CardHeader class="flex flex-col gap-3 border-b md:flex-row md:items-center md:justify-between md:gap-4">
      <div class="flex min-w-0 flex-1 flex-col gap-1">
        <CardTitle class="flex items-center gap-2 text-base">
          <HugeiconsIcon :icon="BankIcon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
          Akun Kas &amp; Bank
        </CardTitle>
        <CardDescription>
          Kelola kas laci cabang, rekening bank operasional, dan dompet digital merchant.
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
          @click="editingAccount = null; dialogOpen = true"
        >
          <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" aria-hidden="true" />
          Tambah Akun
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
          <Input v-model="search" placeholder="Cari kode, nama, atau no. rekening..." class="pl-9" />
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="w-44">
            <ComboboxSelect
              :model-value="typeFilter"
              :options="accountTypeOptions"
              placeholder="Jenis Akun"
              @update:model-value="(val) => { typeFilter = String(val) as CashBankAccountType | typeof ALL_OPTION }"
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
        <Skeleton v-for="i in 3" :key="i" class="h-11 w-full" />
      </div>

      <SettingsPanelState
        v-else-if="accounts.length === 0"
        kind="empty"
        :title="hasFilters ? 'Tidak ada akun yang sesuai filter' : 'Belum ada akun kas & bank'"
        :message="
          hasFilters
            ? 'Coba ubah kata kunci pencarian atau reset filter.'
            : 'Muat preset standar (Kas Utama & Rekening Bank Utama) atau tambah akun baru.'
        "
      >
        <template v-if="canUpdate">
          <Button
            v-if="hasFilters"
            type="button"
            variant="outline"
            size="sm"
            @click="search = ''; typeFilter = ALL_OPTION; statusFilter = 'all'"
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
            <Button type="button" size="sm" @click="editingAccount = null; dialogOpen = true">
              <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" aria-hidden="true" />
              Tambah Akun
            </Button>
          </template>
        </template>
      </SettingsPanelState>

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
                  :disabled="togglingId === acc.id"
                  @update:model-value="(val) => handleToggleActive(acc, Boolean(val))"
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
                    <DropdownMenuGroup>
                      <DropdownMenuItem @click="editingAccount = acc; dialogOpen = true">
                        <HugeiconsIcon :icon="Edit01Icon" class="mr-2 size-4" aria-hidden="true" />
                        Ubah Akun
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        v-if="acc.is_active && !acc.is_default"
                        @click="handleSetDefault(acc)"
                      >
                        <HugeiconsIcon :icon="StarIcon" class="mr-2 size-4" aria-hidden="true" />
                        Jadikan Default
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                    <DropdownMenuGroup>
                      <DropdownMenuItem
                        class="text-destructive focus:text-destructive"
                        @click="deleteTarget = acc"
                      >
                        <HugeiconsIcon :icon="Delete02Icon" class="mr-2 size-4" aria-hidden="true" />
                        Hapus Akun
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
          Halaman {{ meta.current_page }} dari {{ meta.last_page }} ({{ meta.total }} akun)
        </span>
        <div class="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            :disabled="meta.current_page <= 1 || loading"
            @click="fetchAccounts(meta.current_page - 1)"
          >
            Sebelumnya
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            :disabled="meta.current_page >= meta.last_page || loading"
            @click="fetchAccounts(meta.current_page + 1)"
          >
            Berikutnya
          </Button>
        </div>
      </div>
    </CardContent>
  </Card>

  <CashBankAccountFormDialog
    :open="dialogOpen"
    :editing-account="editingAccount"
    @update:open="dialogOpen = $event"
    @saved="fetchAccounts(currentPage)"
  />

  <AlertDialog v-model:open="deleteDialogOpen">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Hapus Akun Kas &amp; Bank?</AlertDialogTitle>
        <AlertDialogDescription>
          Akun <strong>{{ deleteTarget?.name }}</strong> ({{ deleteTarget?.code }}) akan dihapus.
          Penghapusan ditolak apabila masih terhubung ke metode pembayaran aktif.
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
          Hapus Akun
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
