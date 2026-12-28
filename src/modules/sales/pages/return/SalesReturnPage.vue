<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { toast } from 'vue-sonner'
import { useDataTable } from '@/core/composables/useDataTable'
import { useCan } from '@/core/composables/useCan'
import type { DataTableFilterDef } from '@/core/types/data-table.types'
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
import { Button } from '@/components/ui/button'
import { DateRangePicker, type DateRangePreset } from '@/components/ui/date-picker'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import DataTableToolbar from '@/components/data-table/DataTableToolbar.vue'
import DataTable from '@/components/data-table/DataTable.vue'
import DataTablePagination from '@/components/data-table/DataTablePagination.vue'
import {
  Add01Icon,
  ArrowDataTransferHorizontalIcon,
  CancelCircleIcon,
  RotateClockwiseIcon,
  Wallet01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { cn } from '@/lib/utils'
import { salesReturnColumns } from '../../config/sales-return-columns'
import { salesService } from '../../services/sales.service'
import type {
  PosBranchOption,
  PosPaymentMethodOption,
  SalesReturn,
  SalesReturnSummary,
} from '../../types/sales.types'
import { extractApiError, formatRupiah } from '../../utils/format'
import SalesReturnFormDialog from './SalesReturnFormDialog.vue'
import SalesReturnDetailDialog from './SalesReturnDetailDialog.vue'

const { can } = useCan()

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
const statusFilter = ref<string>()
const returnTypeFilter = ref<string>()
const branchFilter = ref<string>()
const refundMethodFilter = ref<string>()

const summary = ref<SalesReturnSummary | null>(null)
const branches = ref<PosBranchOption[]>([])
const paymentMethods = ref<PosPaymentMethodOption[]>([
  { value: 'cash', label: 'Tunai', is_cash: true },
  { value: 'qris', label: 'QRIS', is_cash: false },
  { value: 'bank_transfer', label: 'Transfer Bank', is_cash: false },
  { value: 'debit_card', label: 'Kartu Debit', is_cash: false },
  { value: 'credit_card', label: 'Kartu Kredit', is_cash: false },
  { value: 'ewallet', label: 'E-Wallet', is_cash: false },
])

const showFormDialog = ref(false)
const showDetailDialog = ref(false)
const selectedDetailId = ref<number | null>(null)
const showVoidDialog = ref(false)
const selectedVoidReturn = ref<SalesReturn | null>(null)
const voidReason = ref('')
const voidLoading = ref(false)

const intFmt = new Intl.NumberFormat('id-ID')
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

const canCreateReturn = computed(() => can('sales.pos.access') || can('sales.void'))

function toggleStatusCard(status?: 'completed' | 'voided') {
  if (!status || statusFilter.value === status) {
    statusFilter.value = undefined
    return
  }
  statusFilter.value = status
}

function toggleExchangeCard() {
  if (returnTypeFilter.value === 'exchange') {
    returnTypeFilter.value = undefined
    return
  }
  returnTypeFilter.value = 'exchange'
}

const columns = salesReturnColumns({
  onDetail: (record) => {
    selectedDetailId.value = record.id
    showDetailDialog.value = true
  },
  onVoid: (record) => {
    if (!can('sales.void')) {
      toast.warning('Anda tidak memiliki izin untuk membatalkan retur penjualan.')
      return
    }
    selectedVoidReturn.value = record
    voidReason.value = ''
    showVoidDialog.value = true
  },
})

const filters: DataTableFilterDef[] = [
  {
    id: 'date_from',
    label: 'Dari',
    value: dateFromFilter,
    format: (v) => formatDateChip(String(v)),
  },
  {
    id: 'date_to',
    label: 'Sampai',
    value: dateToFilter,
    format: (v) => formatDateChip(String(v)),
  },
  {
    id: 'return_type',
    label: 'Tipe',
    value: returnTypeFilter,
    format: (v) => (v === 'exchange' ? 'Tukar Barang' : 'Refund Dana'),
  },
  {
    id: 'status',
    label: 'Status',
    value: statusFilter,
    format: (v) => (v === 'completed' ? 'Selesai' : 'Dibatalkan'),
  },
  {
    id: 'branch_id',
    label: 'Cabang',
    value: branchFilter,
    format: (v) => branches.value.find((b) => String(b.id) === String(v))?.name ?? String(v),
  },
  {
    id: 'refund_method',
    label: 'Refund',
    value: refundMethodFilter,
    format: (v) => paymentMethods.value.find((m) => m.value === v)?.label ?? String(v),
  },
]

const { table, refetch, loading, total, search, clearFilter, clearAllFilters } =
  useDataTable<SalesReturn>({
    endpoint: '/sales/returns',
    columns,
    filters,
    onResponse: (res) => {
      summary.value = res.summary && typeof res.summary === 'object'
        ? (res.summary as SalesReturnSummary)
        : null
    },
  })

const formattedTotal = computed(() => intFmt.format(total.value))

async function loadOptions() {
  try {
    const opts = await salesService.getPosOptions()
    branches.value = opts.branches
    if (opts.payment_methods.length > 0) {
      paymentMethods.value = opts.payment_methods
    }
  } catch {
    // fallback ke default payment methods
  }
}

async function handleConfirmVoid() {
  if (!selectedVoidReturn.value || voidReason.value.trim().length < 3) {
    toast.warning('Alasan pembatalan wajib diisi minimal 3 karakter.')
    return
  }

  voidLoading.value = true
  try {
    const res = await salesService.voidSalesReturn(selectedVoidReturn.value.id, voidReason.value.trim())
    toast.success(res.message || 'Retur penjualan berhasil dibatalkan.')
    showVoidDialog.value = false
    selectedVoidReturn.value = null
    voidReason.value = ''
    refetch()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal membatalkan retur penjualan.'))
  } finally {
    voidLoading.value = false
  }
}

onMounted(() => {
  void loadOptions()
})
</script>

<template>
  <main class="flex flex-col gap-6">
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div class="flex items-start gap-3.5">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary/10 text-primary shadow-2xs">
          <HugeiconsIcon :icon="RotateClockwiseIcon" class="size-5" aria-hidden="true" />
        </div>
        <div class="flex flex-col gap-0.5">
          <h1 class="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Retur Penjualan
          </h1>
          <p class="text-sm text-muted-foreground">
            Kelola pengembalian barang dari pelanggan, restock otomatis ke gudang, dan pengembalian dana (refund).
          </p>
        </div>
      </div>
      <div class="flex items-center justify-between gap-3 sm:justify-end">
        <p class="text-sm text-muted-foreground tabular-nums" aria-live="polite">
          <span class="font-medium text-foreground">{{ formattedTotal }}</span> retur
        </p>
        <Button v-if="canCreateReturn" @click="showFormDialog = true">
          <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" />
          Retur Baru
        </Button>
      </div>
    </header>

    <!-- KPI Summary Cards -->
    <section
      aria-label="Ringkasan retur penjualan"
      class="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
    >
      <button
        type="button"
        :class="cn(
          'group flex flex-col justify-between rounded-xl border bg-card p-4 text-left transition-all cursor-pointer hover:border-amber-500/40 hover:bg-amber-500/5',
          statusFilter === 'completed' && 'border-amber-500/60 bg-amber-500/5 ring-1 ring-amber-500/30',
        )"
        @click="toggleStatusCard('completed')"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Total Nilai Refund</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <HugeiconsIcon :icon="Wallet01Icon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="truncate text-xl font-semibold tracking-tight text-foreground tabular-nums sm:text-2xl">
            {{ summary ? formatRupiah(summary.total_refund) : (loading ? '…' : formatRupiah(0)) }}
          </p>
          <p class="text-[11px] text-muted-foreground tabular-nums">
            {{ intFmt.format(summary?.completed_count ?? 0) }} retur selesai
          </p>
        </div>
      </button>

      <button
        type="button"
        :class="cn(
          'group flex flex-col justify-between rounded-xl border bg-card p-4 text-left transition-all cursor-pointer hover:border-primary/40 hover:bg-accent/25',
          !statusFilter && !returnTypeFilter && 'border-primary/40 ring-1 ring-primary/20',
        )"
        @click="() => { statusFilter = undefined; returnTypeFilter = undefined }"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Total Retur</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <HugeiconsIcon :icon="RotateClockwiseIcon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {{ summary ? intFmt.format(summary.total_returns) : (loading ? '…' : formattedTotal) }}
          </p>
          <p class="text-[11px] text-muted-foreground tabular-nums">
            {{ intFmt.format(summary?.refund_count ?? 0) }} refund dana
          </p>
        </div>
      </button>

      <button
        type="button"
        :class="cn(
          'group flex flex-col justify-between rounded-xl border bg-card p-4 text-left transition-all cursor-pointer hover:border-sky-500/40 hover:bg-sky-500/5',
          returnTypeFilter === 'exchange' && 'border-sky-500/60 bg-sky-500/5 ring-1 ring-sky-500/30',
        )"
        @click="toggleExchangeCard"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Tukar Barang</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
            <HugeiconsIcon :icon="ArrowDataTransferHorizontalIcon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {{ summary ? intFmt.format(summary.exchange_count) : (loading ? '…' : '0') }}
          </p>
          <p class="text-[11px] text-muted-foreground tabular-nums">
            Nilai tukar {{ formatRupiah(summary?.total_exchange ?? 0) }}
          </p>
        </div>
      </button>

      <button
        type="button"
        :class="cn(
          'group flex flex-col justify-between rounded-xl border bg-card p-4 text-left transition-all cursor-pointer hover:border-rose-500/40 hover:bg-rose-500/5',
          statusFilter === 'voided' && 'border-rose-500/60 bg-rose-500/5 ring-1 ring-rose-500/30',
        )"
        @click="toggleStatusCard('voided')"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Dibatalkan (Void)</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
            <HugeiconsIcon :icon="CancelCircleIcon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="text-2xl font-semibold tracking-tight text-rose-600 tabular-nums dark:text-rose-400">
            {{ summary ? intFmt.format(summary.voided_count) : (loading ? '…' : '0') }}
          </p>
          <p class="text-[11px] text-muted-foreground tabular-nums">
            Senilai {{ formatRupiah(summary?.voided_amount ?? 0) }}
          </p>
        </div>
      </button>
    </section>

    <section aria-label="Daftar retur penjualan" class="flex flex-col gap-4">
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
            placeholder="Rentang tanggal"
            :presets="datePresets"
            class="h-8 w-full md:w-[235px]"
          />

          <Select v-model="returnTypeFilter">
            <SelectTrigger class="h-8 w-[140px]">
              <SelectValue placeholder="Tipe Retur" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="refund">Refund Dana</SelectItem>
                <SelectItem value="exchange">Tukar Barang</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>

          <Select v-model="statusFilter">
            <SelectTrigger class="h-8 w-[130px]">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="completed">Selesai</SelectItem>
                <SelectItem value="voided">Dibatalkan</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>

          <Select v-if="branches.length > 0" v-model="branchFilter">
            <SelectTrigger class="h-8 w-[155px]">
              <SelectValue placeholder="Cabang" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem v-for="b in branches" :key="b.id" :value="String(b.id)">
                  {{ b.name }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>

          <Select v-model="refundMethodFilter">
            <SelectTrigger class="h-8 w-[145px]">
              <SelectValue placeholder="Metode Refund" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem v-for="m in paymentMethods" :key="m.value" :value="m.value">
                  {{ m.label }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </template>
      </DataTableToolbar>

      <DataTable :table="table" :loading="loading" />
      <DataTablePagination :table="table" :total="total" />
    </section>

    <SalesReturnFormDialog
      v-model:open="showFormDialog"
      :payment-methods="paymentMethods"
      @created="refetch()"
    />

    <SalesReturnDetailDialog
      v-model:open="showDetailDialog"
      :return-id="selectedDetailId"
    />

    <AlertDialog v-model:open="showVoidDialog">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Batalkan Retur Penjualan?</AlertDialogTitle>
          <AlertDialogDescription>
            Retur
            <span class="font-semibold text-foreground tabular-nums">{{ selectedVoidReturn?.return_number }}</span>
            senilai
            <span class="font-semibold text-foreground tabular-nums">{{ formatRupiah(selectedVoidReturn?.total_refund ?? 0) }}</span>
            akan dibatalkan dan mutasi stok restock sebelumnya akan dibalikkan.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div class="flex flex-col gap-1.5 py-1">
          <Label for="void-return-reason" class="text-xs">Alasan Pembatalan</Label>
          <Textarea
            id="void-return-reason"
            v-model="voidReason"
            rows="2"
            placeholder="Masukkan alasan pembatalan retur..."
            :disabled="voidLoading"
          />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="voidLoading">Batal</AlertDialogCancel>
          <Button
            variant="destructive"
            :disabled="voidLoading || voidReason.trim().length < 3"
            @click="handleConfirmVoid"
          >
            <Spinner v-if="voidLoading" class="mr-1.5" />
            Ya, Batalkan Retur
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </main>
</template>
