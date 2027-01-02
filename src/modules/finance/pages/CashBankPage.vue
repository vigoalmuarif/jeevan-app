<script setup lang="ts">
import { computed, ref } from 'vue'
import { toast } from 'vue-sonner'
import { useDataTable } from '@/core/composables/useDataTable'
import type { DataTableFilterDef } from '@/core/types/data-table.types'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { DateRangePicker, type DateRangePreset } from '@/components/ui/date-picker'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import DataTableToolbar from '@/components/data-table/DataTableToolbar.vue'
import DataTable from '@/components/data-table/DataTable.vue'
import DataTablePagination from '@/components/data-table/DataTablePagination.vue'
import {
  Add01Icon,
  ArrowDataTransferHorizontalIcon,
  ArrowDown01Icon,
  ArrowDownLeft01Icon,
  ArrowUpRight01Icon,
  BankIcon,
  Building02Icon,
  Download01Icon,
  MoneyBag02Icon,
  Wallet01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { cn } from '@/lib/utils'
import { extractApiError, formatRupiah } from '@/modules/sales/utils/format'
import { cashLedgerColumns } from '../config/cash-ledger-columns'
import { openBackendPdf } from '@/core/printing/pdf-download'
import { cashLedgerService } from '../services/cash-ledger.service'
import type { CashLedgerSummary, CashTransaction } from '../types/cash-ledger.types'
import CashTransactionFormDialog from './CashTransactionFormDialog.vue'
import CashTransferDialog from './CashTransferDialog.vue'

function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function getCurrentMonthRange(): { from: string; to: string } {
  const today = new Date()
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1)
  return {
    from: toLocalIsoDate(monthStart),
    to: toLocalIsoDate(today),
  }
}

const initialRange = getCurrentMonthRange()
const dateFromFilter = ref<string | undefined>(initialRange.from)
const dateToFilter = ref<string | undefined>(initialRange.to)
const accountFilter = ref<string>()
const directionFilter = ref<string>()
const typeFilter = ref<string>()
const statusFilter = ref<string>()

const summary = ref<CashLedgerSummary | null>(null)
const exporting = ref(false)

// Dialogs
const showTxDialog = ref(false)
const txDialogMode = ref<'cash_in' | 'cash_out' | 'sales_settlement'>('cash_in')
const showTransferDialog = ref(false)

const showVoidDialog = ref(false)
const voidTarget = ref<CashTransaction | null>(null)
const voidReason = ref('')
const voiding = ref(false)

const shortDateFmt = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

function formatDateChip(value: string): string {
  const parsed = new Date(`${value}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return value
  return shortDateFmt.format(parsed)
}

const datePresets = computed<DateRangePreset[]>(() => {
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

const accounts = computed(() => summary.value?.accounts ?? [])

const columns = cashLedgerColumns({
  onPrint: (row) => {
    void openBackendPdf(`/cash-transactions/${row.id}/pdf`, {
      filename: `${row.transaction_number || `CASH-${row.id}`}.pdf`,
    })
  },
  onVoid: (row) => {
    voidTarget.value = row
    voidReason.value = ''
    showVoidDialog.value = true
  },
})

const filters: DataTableFilterDef[] = [
  { id: 'date_from', label: 'Dari', value: dateFromFilter, format: (v) => formatDateChip(String(v)) },
  { id: 'date_to', label: 'Sampai', value: dateToFilter, format: (v) => formatDateChip(String(v)) },
  {
    id: 'cash_bank_account_id',
    label: 'Akun',
    value: accountFilter,
    format: (v) => accounts.value.find((a) => String(a.id) === String(v))?.name ?? String(v),
  },
  {
    id: 'direction',
    label: 'Arah',
    value: directionFilter,
    format: (v) => (v === 'in' ? 'Kas Masuk' : 'Kas Keluar'),
  },
  { id: 'transaction_type', label: 'Jenis', value: typeFilter },
  {
    id: 'status',
    label: 'Status',
    value: statusFilter,
    format: (v) => (v === 'voided' ? 'Void' : 'Posted'),
  },
]

const { table, refetch, loading, search, clearFilter, clearAllFilters } =
  useDataTable<CashTransaction>({
    endpoint: '/cash-transactions',
    columns,
    filters,
    onResponse: (res) => {
      summary.value = res.summary && typeof res.summary === 'object'
        ? (res.summary as CashLedgerSummary)
        : null
    },
  })

function openManualDialog(mode: 'cash_in' | 'cash_out' | 'sales_settlement') {
  if (accounts.value.length === 0) {
    toast.warning('Belum ada akun kas/bank aktif. Tambahkan di Pengaturan → Pembayaran & Kas.')
    return
  }
  txDialogMode.value = mode
  showTxDialog.value = true
}

function openTransferDialog() {
  if (accounts.value.length < 2) {
    toast.warning('Minimal dibutuhkan 2 akun kas/bank aktif untuk melakukan transfer antar akun.')
    return
  }
  showTransferDialog.value = true
}

function toggleAccountCard(id: number) {
  const strId = String(id)
  accountFilter.value = accountFilter.value === strId ? undefined : strId
}

async function handleConfirmVoid() {
  if (!voidTarget.value || voidReason.value.trim().length < 3) {
    toast.warning('Alasan pembatalan wajib diisi minimal 3 karakter.')
    return
  }

  voiding.value = true
  try {
    const res = await cashLedgerService.voidTransaction(voidTarget.value.id, voidReason.value.trim())
    toast.success(res.message)
    showVoidDialog.value = false
    refetch()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal membatalkan transaksi kas/bank.'))
  } finally {
    voiding.value = false
  }
}

async function handleExportCsv() {
  exporting.value = true
  try {
    await cashLedgerService.exportCsv({
      search: search.value,
      cash_bank_account_id: accountFilter.value,
      direction: directionFilter.value,
      transaction_type: typeFilter.value,
      status: statusFilter.value,
      date_from: dateFromFilter.value,
      date_to: dateToFilter.value,
    })
    toast.success('Buku kas & bank CSV berhasil diunduh.')
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal mengekspor CSV buku kas & bank.'))
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <main class="flex flex-col gap-6">
    <!-- Header -->
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div class="flex items-start gap-3.5">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary/10 text-primary shadow-2xs">
          <HugeiconsIcon :icon="BankIcon" class="size-5" aria-hidden="true" />
        </div>
        <div class="flex flex-col gap-0.5">
          <h1 class="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Kas &amp; Bank
          </h1>
          <p class="text-sm text-muted-foreground">
            Buku kas terpusat untuk memantau saldo akun kas/bank, kas masuk &amp; keluar operasional, transfer antar akun, serta mutasi otomatis pembelian.
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2 sm:justify-end">
        <Button variant="outline" :disabled="exporting" @click="handleExportCsv">
          <Spinner v-if="exporting" class="mr-1.5 size-4" />
          <HugeiconsIcon v-else :icon="Download01Icon" data-icon="inline-start" />
          Ekspor CSV
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger as-child>
            <Button>
              <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" />
              Transaksi Baru
              <HugeiconsIcon :icon="ArrowDown01Icon" data-icon="inline-end" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" class="w-56">
            <DropdownMenuItem @select="openManualDialog('cash_in')">
              <HugeiconsIcon :icon="ArrowDownLeft01Icon" class="mr-2 size-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              Kas Masuk
            </DropdownMenuItem>
            <DropdownMenuItem @select="openManualDialog('cash_out')">
              <HugeiconsIcon :icon="ArrowUpRight01Icon" class="mr-2 size-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
              Kas Keluar
            </DropdownMenuItem>
            <DropdownMenuItem @select="openManualDialog('sales_settlement')">
              <HugeiconsIcon :icon="MoneyBag02Icon" class="mr-2 size-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              Setoran Penjualan / Shift
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem @select="openTransferDialog">
              <HugeiconsIcon :icon="ArrowDataTransferHorizontalIcon" class="mr-2 size-4 text-primary" aria-hidden="true" />
              Transfer Antar Akun
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>

    <!-- KPI Cards -->
    <section aria-label="Ringkasan arus kas" class="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
      <div class="flex flex-col justify-between rounded-xl border bg-card p-4">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Total Saldo Kas &amp; Bank</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <HugeiconsIcon :icon="Wallet01Icon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="truncate text-xl font-semibold tracking-tight text-foreground tabular-nums sm:text-2xl">
            {{ formatRupiah(summary?.total_balance ?? 0) }}
          </p>
          <p class="text-[11px] text-muted-foreground tabular-nums">
            Kas {{ formatRupiah(summary?.cash_balance ?? 0) }} · Bank {{ formatRupiah(summary?.bank_balance ?? 0) }}
          </p>
        </div>
      </div>

      <button
        type="button"
        :class="cn(
          'flex flex-col justify-between rounded-xl border bg-card p-4 text-left transition-all cursor-pointer hover:border-emerald-500/40',
          directionFilter === 'in' && 'border-emerald-500/60 bg-emerald-500/5 ring-1 ring-emerald-500/30',
        )"
        @click="directionFilter = directionFilter === 'in' ? undefined : 'in'"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Total Kas Masuk (Periode)</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <HugeiconsIcon :icon="ArrowDownLeft01Icon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="truncate text-xl font-semibold tracking-tight text-emerald-600 dark:text-emerald-400 tabular-nums sm:text-2xl">
            +{{ formatRupiah(summary?.period_in ?? 0) }}
          </p>
          <p class="text-[11px] text-muted-foreground">Klik untuk filter kas masuk</p>
        </div>
      </button>

      <button
        type="button"
        :class="cn(
          'flex flex-col justify-between rounded-xl border bg-card p-4 text-left transition-all cursor-pointer hover:border-rose-500/40',
          directionFilter === 'out' && 'border-rose-500/60 bg-rose-500/5 ring-1 ring-rose-500/30',
        )"
        @click="directionFilter = directionFilter === 'out' ? undefined : 'out'"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Total Kas Keluar (Periode)</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
            <HugeiconsIcon :icon="ArrowUpRight01Icon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="truncate text-xl font-semibold tracking-tight text-rose-600 dark:text-rose-400 tabular-nums sm:text-2xl">
            -{{ formatRupiah(summary?.period_out ?? 0) }}
          </p>
          <p class="text-[11px] text-muted-foreground">Klik untuk filter kas keluar</p>
        </div>
      </button>

      <div class="flex flex-col justify-between rounded-xl border bg-card p-4">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Arus Kas Bersih (Net)</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
            <HugeiconsIcon :icon="MoneyBag02Icon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p
            class="truncate text-xl font-semibold tracking-tight tabular-nums sm:text-2xl"
            :class="(summary?.period_net ?? 0) >= 0 ? 'text-foreground' : 'text-rose-600 dark:text-rose-400'"
          >
            {{ formatRupiah(summary?.period_net ?? 0) }}
          </p>
          <p class="text-[11px] text-muted-foreground tabular-nums">
            {{ summary?.posted_count ?? 0 }} mutasi posted pada periode
          </p>
        </div>
      </div>
    </section>

    <!-- Account Balance Cards -->
    <section v-if="accounts.length > 0" aria-label="Saldo per akun kas dan bank" class="space-y-2">
      <h2 class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Saldo Akun Aktif (Klik untuk filter buku kas)
      </h2>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          v-for="acc in accounts"
          :key="acc.id"
          type="button"
          :class="cn(
            'flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 text-left transition-all cursor-pointer hover:border-primary/40',
            accountFilter === String(acc.id) && 'border-primary bg-primary/5 ring-1 ring-primary/30',
          )"
          @click="toggleAccountCard(acc.id)"
        >
          <div class="min-w-0">
            <div class="flex items-center gap-1.5">
              <HugeiconsIcon v-if="acc.account_type === 'bank'" :icon="Building02Icon" class="size-3.5 text-sky-600 shrink-0" aria-hidden="true" />
              <HugeiconsIcon v-else :icon="Wallet01Icon" class="size-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
              <span class="truncate text-xs font-semibold text-foreground">{{ acc.name }}</span>
            </div>
            <p class="mt-0.5 truncate text-[11px] text-muted-foreground tabular-nums">
              {{ acc.account_number || acc.code }}
            </p>
          </div>
          <span class="shrink-0 text-sm font-semibold text-foreground tabular-nums">
            {{ formatRupiah(acc.current_balance) }}
          </span>
        </button>
      </div>
    </section>

    <!-- Ledger Table -->
    <section aria-label="Daftar mutasi kas dan bank" class="flex flex-col gap-4">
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
          <DateRangePicker
            v-model:date-from="dateFromFilter"
            v-model:date-to="dateToFilter"
            :presets="datePresets"
            placeholder="Rentang tanggal"
            class="h-8 w-full md:w-[235px]"
          />

          <Select
            :model-value="accountFilter ?? 'all'"
            @update:model-value="(val) => (accountFilter = val === 'all' ? undefined : String(val))"
          >
            <SelectTrigger class="h-8 w-[175px]">
              <SelectValue placeholder="Semua Akun" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">Semua Akun</SelectItem>
                <SelectItem v-for="acc in accounts" :key="acc.id" :value="String(acc.id)">
                  {{ acc.name }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>

          <Select
            :model-value="typeFilter ?? 'all'"
            @update:model-value="(val) => (typeFilter = val === 'all' ? undefined : String(val))"
          >
            <SelectTrigger class="h-8 w-[180px]">
              <SelectValue placeholder="Semua Jenis" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">Semua Jenis</SelectItem>
                <SelectItem value="cash_in">Kas Masuk</SelectItem>
                <SelectItem value="cash_out">Kas Keluar</SelectItem>
                <SelectItem value="sales_settlement">Setoran Penjualan</SelectItem>
                <SelectItem value="transfer_in">Transfer Masuk</SelectItem>
                <SelectItem value="transfer_out">Transfer Keluar</SelectItem>
                <SelectItem value="purchase_payment">Pembayaran Pembelian</SelectItem>
                <SelectItem value="purchase_refund">Refund Retur Pembelian</SelectItem>
                <SelectItem value="void_reversal">Pembalikan (Void)</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </template>
      </DataTableToolbar>

      <DataTable :table="table" :loading="loading" />
      <DataTablePagination :table="table" />
    </section>

    <!-- Modals -->
    <CashTransactionFormDialog
      v-model:open="showTxDialog"
      :mode="txDialogMode"
      :accounts="accounts"
      @saved="refetch"
    />

    <CashTransferDialog
      v-model:open="showTransferDialog"
      :accounts="accounts"
      @saved="refetch"
    />

    <!-- Void Confirmation Dialog -->
    <Dialog v-model:open="showVoidDialog">
      <DialogContent class="sm:max-w-[420px] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader class="px-6 py-4 pr-10 border-b bg-muted/20 shrink-0">
          <DialogTitle>Void Transaksi {{ voidTarget?.transaction_number }}</DialogTitle>
          <DialogDescription>
            Saldo akun akan otomatis dikembalikan dengan menerbitkan jurnal pembalik.
            <template v-if="voidTarget?.transfer_group_code">
              Kedua sisi transfer ({{ voidTarget.transfer_group_code }}) akan ikut dibatalkan.
            </template>
          </DialogDescription>
        </DialogHeader>
        <div class="px-6 py-4 space-y-2">
          <Label for="cash-void-reason">Alasan Pembatalan *</Label>
          <Textarea
            id="cash-void-reason"
            v-model="voidReason"
            rows="3"
            class="w-full"
            placeholder="Contoh: Salah nominal atau salah pilih akun..."
          />
        </div>
        <div class="px-6 py-3.5 border-t bg-muted/25 flex items-center justify-end gap-2 shrink-0">
          <Button variant="outline" :disabled="voiding" @click="showVoidDialog = false">Batal</Button>
          <Button variant="destructive" :disabled="voiding" @click="handleConfirmVoid">
            <Spinner v-if="voiding" class="mr-2 size-4" />
            Konfirmasi Void
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  </main>
</template>
