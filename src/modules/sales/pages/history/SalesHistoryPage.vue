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
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DateRangePicker, type DateRangePreset } from '@/components/ui/date-picker'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import DataTableToolbar from '@/components/data-table/DataTableToolbar.vue'
import DataTable from '@/components/data-table/DataTable.vue'
import DataTablePagination from '@/components/data-table/DataTablePagination.vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  CancelCircleIcon,
  TransactionHistoryIcon,
  Wallet01Icon,
  Wallet02Icon,
} from '@hugeicons/core-free-icons'
import { cn } from '@/lib/utils'
import { salesHistoryColumns } from '../../config/sales-history-columns'
import { salesService } from '../../services/sales.service'
import ReceiptDialog from '../../components/ReceiptDialog.vue'
import type {
  PosBranchOption,
  SalesChannelSummaryItem,
  SalesTransaction,
  SalesTransactionSummary,
} from '../../types/sales.types'
import { extractApiError, formatRupiah } from '../../utils/format'

const { can } = useCan()

function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function getLast7DaysRange(): { from: string; to: string } {
  const today = new Date()
  const start = new Date(today)
  start.setDate(start.getDate() - 6)
  return {
    from: toLocalIsoDate(start),
    to: toLocalIsoDate(today),
  }
}

const initialRange = getLast7DaysRange()

const dateFromFilter = ref<string | undefined>(initialRange.from)
const dateToFilter = ref<string | undefined>(initialRange.to)
const branchFilter = ref<string>()
const statusFilter = ref<string>()
const orderTypeFilter = ref<string>()
const salesChannelFilter = ref<string>()

const branches = ref<PosBranchOption[]>([])
const configuredDeliveryChannels = ref<string[]>([])
const summary = ref<SalesTransactionSummary | null>(null)
const channelSummary = ref<SalesChannelSummaryItem[]>([])

const selectedTx = ref<SalesTransaction | null>(null)
const receiptOpen = ref(false)

const voidOpen = ref(false)
const voidTarget = ref<SalesTransaction | null>(null)
const voidReason = ref('')
const voidSubmitting = ref(false)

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

const orderTypeLabels: Record<string, string> = {
  dine_in: 'Dine-in',
  takeaway: 'Takeaway',
  delivery: 'Delivery',
  retail: 'Reguler',
}

const availableSalesChannels = computed(() => {
  const set = new Set<string>(configuredDeliveryChannels.value)
  for (const item of channelSummary.value) {
    if (item.sales_channel) set.add(item.sales_channel)
  }
  return Array.from(set).sort()
})

function toggleStatusCard(status?: 'completed' | 'voided') {
  if (!status || statusFilter.value === status) {
    statusFilter.value = undefined
    return
  }
  statusFilter.value = status
}

function isChannelCardActive(item: SalesChannelSummaryItem): boolean {
  if (item.sales_channel) {
    return orderTypeFilter.value === item.order_type && salesChannelFilter.value === item.sales_channel
  }
  return orderTypeFilter.value === item.order_type && !salesChannelFilter.value
}

function toggleChannelCard(item: SalesChannelSummaryItem) {
  if (isChannelCardActive(item)) {
    orderTypeFilter.value = undefined
    salesChannelFilter.value = undefined
    return
  }
  orderTypeFilter.value = item.order_type
  salesChannelFilter.value = item.sales_channel ?? undefined
}

async function openDetail(tx: SalesTransaction) {
  try {
    selectedTx.value = await salesService.showTransaction(tx.id)
    receiptOpen.value = true
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal memuat detail transaksi.'))
  }
}

function promptVoid(tx: SalesTransaction) {
  if (!can('sales.void')) {
    toast.warning('Anda tidak memiliki izin untuk membatalkan transaksi penjualan.')
    return
  }
  receiptOpen.value = false
  voidTarget.value = tx
  voidReason.value = ''
  voidOpen.value = true
}

const columns = salesHistoryColumns({
  onDetail: (tx) => void openDetail(tx),
  onVoid: (tx) => promptVoid(tx),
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
    id: 'branch_id',
    label: 'Cabang',
    value: branchFilter,
    format: (v) => branches.value.find((b) => String(b.id) === String(v))?.name ?? String(v),
  },
  {
    id: 'status',
    label: 'Status',
    value: statusFilter,
    format: (v) => (v === 'completed' ? 'Selesai' : 'Dibatalkan'),
  },
  {
    id: 'order_type',
    label: 'Tipe Order',
    value: orderTypeFilter,
    format: (v) => orderTypeLabels[String(v)] ?? String(v),
  },
  {
    id: 'sales_channel',
    label: 'Platform',
    value: salesChannelFilter,
    format: (v) => String(v),
  },
]

const { table, refetch, loading, total, search, clearFilter, clearAllFilters } =
  useDataTable<SalesTransaction>({
    endpoint: '/sales/transactions',
    columns,
    filters,
    onResponse: (res) => {
      summary.value = res.summary && typeof res.summary === 'object'
        ? (res.summary as SalesTransactionSummary)
        : null
      channelSummary.value = Array.isArray(res.channel_summary)
        ? (res.channel_summary as SalesChannelSummaryItem[])
        : []
    },
  })

const formattedTotal = computed(() => intFmt.format(total.value))

async function loadOptions() {
  try {
    const opts = await salesService.getPosOptions()
    branches.value = opts.branches
    const names = new Set<string>()
    for (const cfg of Object.values(opts.branch_pos_configs ?? {})) {
      for (const ch of cfg.delivery_channels ?? []) {
        if (ch.name) names.add(ch.name)
      }
    }
    configuredDeliveryChannels.value = Array.from(names)
  } catch {
    // non-fatal
  }
}

async function confirmVoid() {
  if (!voidTarget.value) return
  if (voidReason.value.trim().length < 3) {
    toast.warning('Alasan pembatalan wajib diisi minimal 3 karakter.')
    return
  }

  voidSubmitting.value = true
  try {
    await salesService.voidTransaction(voidTarget.value.id, voidReason.value.trim())
    toast.success(`Transaksi ${voidTarget.value.transaction_number} berhasil dibatalkan.`)
    voidOpen.value = false
    voidTarget.value = null
    voidReason.value = ''
    refetch()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal membatalkan transaksi.'))
  } finally {
    voidSubmitting.value = false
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
          <HugeiconsIcon :icon="TransactionHistoryIcon" class="size-5" aria-hidden="true" />
        </div>
        <div class="flex flex-col gap-0.5">
          <h1 class="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Riwayat Penjualan
          </h1>
          <p class="text-sm text-muted-foreground">
            Daftar transaksi POS selesai dan dibatalkan, lengkap dengan cetak ulang struk dan ringkasan per channel.
          </p>
        </div>
      </div>
      <div class="flex items-center justify-between gap-3 sm:justify-end">
        <p class="text-sm text-muted-foreground tabular-nums" aria-live="polite">
          <span class="font-medium text-foreground">{{ formattedTotal }}</span> transaksi
        </p>
      </div>
    </header>

    <!-- KPI Summary Cards -->
    <section
      aria-label="Ringkasan transaksi penjualan"
      class="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
    >
      <button
        type="button"
        :class="cn(
          'group flex flex-col justify-between rounded-xl border bg-card p-4 text-left transition-all cursor-pointer hover:border-emerald-500/40 hover:bg-emerald-500/5',
          statusFilter === 'completed' && 'border-emerald-500/60 bg-emerald-500/5 ring-1 ring-emerald-500/30',
        )"
        @click="toggleStatusCard('completed')"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Total Omzet</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <HugeiconsIcon :icon="Wallet01Icon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="truncate text-xl font-semibold tracking-tight text-foreground tabular-nums sm:text-2xl">
            {{ summary ? formatRupiah(summary.total_sales) : (loading ? '…' : formatRupiah(0)) }}
          </p>
          <p class="text-[11px] text-muted-foreground tabular-nums">
            {{ intFmt.format(summary?.completed_count ?? 0) }} transaksi selesai
          </p>
        </div>
      </button>

      <button
        type="button"
        :class="cn(
          'group flex flex-col justify-between rounded-xl border bg-card p-4 text-left transition-all cursor-pointer hover:border-primary/40 hover:bg-accent/25',
          !statusFilter && 'border-primary/40 ring-1 ring-primary/20',
        )"
        @click="toggleStatusCard(undefined)"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Total Transaksi</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <HugeiconsIcon :icon="TransactionHistoryIcon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {{ summary ? intFmt.format(summary.total_transactions) : (loading ? '…' : formattedTotal) }}
          </p>
          <p class="text-[11px] text-muted-foreground">
            Tampilkan semua status
          </p>
        </div>
      </button>

      <div class="flex flex-col justify-between rounded-xl border bg-card p-4 text-left">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Rata-rata Transaksi</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
            <HugeiconsIcon :icon="Wallet02Icon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="truncate text-xl font-semibold tracking-tight text-foreground tabular-nums sm:text-2xl">
            {{ summary ? formatRupiah(summary.average_transaction) : (loading ? '…' : formatRupiah(0)) }}
          </p>
          <p class="text-[11px] text-muted-foreground tabular-nums">
            Total diskon {{ formatRupiah(summary?.total_discount ?? 0) }}
          </p>
        </div>
      </div>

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

    <!-- Ringkasan Omzet per Channel (Klik untuk filter cepat) -->
    <div v-if="channelSummary.length > 0" class="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
      <button
        v-for="(item, idx) in channelSummary"
        :key="`${item.order_type}-${item.sales_channel ?? idx}`"
        type="button"
        class="rounded-xl border p-3 text-left transition-all cursor-pointer"
        :class="
          isChannelCardActive(item)
            ? 'border-primary bg-primary/[0.06] ring-1 ring-primary/25 shadow-2xs'
            : 'border-border/80 bg-card hover:border-border hover:bg-muted/30'
        "
        @click="toggleChannelCard(item)"
      >
        <div class="flex items-center justify-between gap-1">
          <span class="truncate text-[11px] font-semibold text-muted-foreground">{{ item.label }}</span>
          <Badge variant="secondary" class="h-4 shrink-0 px-1.5 text-[10px] tabular-nums">
            {{ item.count }} trx
          </Badge>
        </div>
        <p class="mt-1 text-sm font-bold tracking-tight text-foreground tabular-nums">
          {{ formatRupiah(item.total) }}
        </p>
      </button>
    </div>

    <section aria-label="Daftar transaksi penjualan" class="flex flex-col gap-4">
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

          <Select v-model="orderTypeFilter">
            <SelectTrigger class="h-8 w-[140px]">
              <SelectValue placeholder="Tipe Order" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="dine_in">Dine-in</SelectItem>
                <SelectItem value="takeaway">Takeaway</SelectItem>
                <SelectItem value="delivery">Delivery</SelectItem>
                <SelectItem value="retail">Reguler</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>

          <Select v-if="availableSalesChannels.length > 0" v-model="salesChannelFilter">
            <SelectTrigger class="h-8 w-[140px]">
              <SelectValue placeholder="Platform" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem v-for="ch in availableSalesChannels" :key="ch" :value="ch">
                  {{ ch }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </template>
      </DataTableToolbar>

      <DataTable :table="table" :loading="loading" />
      <DataTablePagination :table="table" :total="total" />
    </section>

    <ReceiptDialog
      v-model:open="receiptOpen"
      :transaction="selectedTx"
      :allow-void="can('sales.void')"
      @void="promptVoid"
    />

    <AlertDialog v-model:open="voidOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Batalkan (Void) Transaksi?</AlertDialogTitle>
          <AlertDialogDescription>
            Stok produk dari transaksi
            <span class="font-semibold text-foreground tabular-nums">{{ voidTarget?.transaction_number }}</span>
            senilai
            <span class="font-semibold text-foreground tabular-nums">{{ formatRupiah(voidTarget?.grand_total ?? 0) }}</span>
            akan dikembalikan ke gudang.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div class="flex flex-col gap-1.5 py-1">
          <Label for="void-reason" class="text-xs">Alasan Pembatalan</Label>
          <Textarea
            id="void-reason"
            v-model="voidReason"
            rows="2"
            placeholder="Contoh: Pelanggan membatalkan pesanan / salah input item"
            :disabled="voidSubmitting"
          />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="voidSubmitting">Batal</AlertDialogCancel>
          <Button
            variant="destructive"
            :disabled="voidSubmitting || voidReason.trim().length < 3"
            @click="confirmVoid"
          >
            <Spinner v-if="voidSubmitting" class="mr-1.5" />
            Ya, Batalkan Transaksi
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </main>
</template>
