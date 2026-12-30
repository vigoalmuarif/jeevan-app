<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { toast } from 'vue-sonner'
import { useDataTable } from '@/core/composables/useDataTable'
import type { DataTableFilterDef } from '@/core/types/data-table.types'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { DateRangePicker, type DateRangePreset } from '@/components/ui/date-picker'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import DataTableToolbar from '@/components/data-table/DataTableToolbar.vue'
import DataTable from '@/components/data-table/DataTable.vue'
import DataTablePagination from '@/components/data-table/DataTablePagination.vue'
import {
  Alert02Icon,
  Download01Icon,
  Shield01Icon,
  UserWarning01Icon,
  Wallet01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { cn } from '@/lib/utils'
import { kitchenVoidColumns } from '../../config/kitchen-void-columns'
import { kitchenVoidService } from '../../services/kitchen-void.service'
import type {
  KitchenVoidFilterOptions,
  KitchenVoidLog,
  KitchenVoidSummary,
} from '../../types/kitchen-void.types'
import { extractApiError, formatRupiah } from '../../utils/format'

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
const branchFilter = ref<string>()
const reasonFilter = ref<string>()
const requesterFilter = ref<string>()
const authorizerFilter = ref<string>()

const summary = ref<KitchenVoidSummary | null>(null)
const options = ref<KitchenVoidFilterOptions>({
  branches: [],
  reasons: [
    { value: 'wrong_input', label: 'Salah Input Kasir' },
    { value: 'guest_cancelled', label: 'Tamu Membatalkan' },
    { value: 'out_of_stock', label: 'Bahan / Menu Habis' },
    { value: 'kitchen_issue', label: 'Kendala Dapur / Kualitas' },
    { value: 'other', label: 'Lainnya' },
  ],
  requesters: [],
  authorizers: [],
})
const exporting = ref(false)

const intFmt = new Intl.NumberFormat('id-ID')
const qtyFmt = new Intl.NumberFormat('id-ID', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})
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

const columns = kitchenVoidColumns()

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
    format: (v) => options.value.branches.find((b) => String(b.id) === String(v))?.name ?? String(v),
  },
  {
    id: 'reason_code',
    label: 'Alasan',
    value: reasonFilter,
    format: (v) => options.value.reasons.find((r) => r.value === String(v))?.label ?? String(v),
  },
  {
    id: 'requested_by',
    label: 'Kasir',
    value: requesterFilter,
    format: (v) => options.value.requesters.find((u) => String(u.id) === String(v))?.name ?? String(v),
  },
  {
    id: 'authorized_by',
    label: 'Supervisor',
    value: authorizerFilter,
    format: (v) => options.value.authorizers.find((u) => String(u.id) === String(v))?.name ?? String(v),
  },
]

const { table, refetch, loading, total, search, clearFilter, clearAllFilters } =
  useDataTable<KitchenVoidLog>({
    endpoint: '/sales/reports/kitchen-voids',
    columns,
    filters,
    onResponse: (res) => {
      summary.value = res.summary && typeof res.summary === 'object'
        ? (res.summary as KitchenVoidSummary)
        : null
    },
  })

const formattedTotal = computed(() => intFmt.format(total.value))

function toggleReasonChip(code: string) {
  reasonFilter.value = reasonFilter.value === code ? undefined : code
}

function toggleTopRequesterCard() {
  const topId = summary.value?.top_requester?.id
  if (!topId) return
  const strId = String(topId)
  requesterFilter.value = requesterFilter.value === strId ? undefined : strId
}

async function loadOptions() {
  try {
    options.value = await kitchenVoidService.getOptions()
  } catch {
    // fallback ke default reasons
  }
}

async function handleExportCsv() {
  exporting.value = true
  try {
    await kitchenVoidService.exportCsv({
      search: search.value,
      branch_id: branchFilter.value,
      reason_code: reasonFilter.value,
      requested_by: requesterFilter.value,
      authorized_by: authorizerFilter.value,
      date_from: dateFromFilter.value,
      date_to: dateToFilter.value,
    })
    toast.success('Laporan CSV berhasil diunduh.')
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal mengekspor laporan CSV.'))
  } finally {
    exporting.value = false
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
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl border border-rose-500/20 bg-rose-500/10 text-rose-600 dark:text-rose-400 shadow-2xs">
          <HugeiconsIcon :icon="Shield01Icon" class="size-5" aria-hidden="true" />
        </div>
        <div class="flex flex-col gap-0.5">
          <h1 class="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Audit Void Item Dapur
          </h1>
          <p class="text-sm text-muted-foreground">
            Pantau pembatalan item yang sudah dikirim ke dapur (KDS), otorisasi PIN supervisor, dan deteksi anomali anti-fraud.
          </p>
        </div>
      </div>
      <div class="flex items-center justify-between gap-3 sm:justify-end">
        <p class="text-sm text-muted-foreground tabular-nums" aria-live="polite">
          <span class="font-medium text-foreground">{{ formattedTotal }}</span> catatan void
        </p>
        <Button variant="outline" :disabled="exporting" @click="handleExportCsv">
          <Spinner v-if="exporting" class="mr-1.5 size-4" />
          <HugeiconsIcon v-else :icon="Download01Icon" data-icon="inline-start" />
          Ekspor CSV
        </Button>
      </div>
    </header>

    <!-- KPI Summary Cards -->
    <section
      aria-label="Ringkasan audit void item dapur"
      class="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
    >
      <div class="flex flex-col justify-between rounded-xl border bg-card p-4">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Total Nominal Void</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
            <HugeiconsIcon :icon="Wallet01Icon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="truncate text-xl font-semibold tracking-tight text-foreground tabular-nums sm:text-2xl">
            {{ summary ? formatRupiah(summary.total_voided_amount) : (loading ? '…' : formatRupiah(0)) }}
          </p>
          <p class="text-[11px] text-muted-foreground tabular-nums">
            {{ intFmt.format(summary?.unique_transactions_count ?? 0) }} transaksi terdampak
          </p>
        </div>
      </div>

      <div class="flex flex-col justify-between rounded-xl border bg-card p-4">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Total Kejadian & Qty Void</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <HugeiconsIcon :icon="Alert02Icon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="truncate text-xl font-semibold tracking-tight text-foreground tabular-nums sm:text-2xl">
            {{ summary ? `${intFmt.format(summary.total_logs)} log` : (loading ? '…' : '0 log') }}
          </p>
          <p class="text-[11px] text-muted-foreground tabular-nums">
            Total {{ qtyFmt.format(summary?.total_voided_qty ?? 0) }} porsi / item dibatalkan
          </p>
        </div>
      </div>

      <button
        type="button"
        :disabled="!summary?.top_reason"
        :class="cn(
          'group flex flex-col justify-between rounded-xl border bg-card p-4 text-left transition-all',
          summary?.top_reason && 'cursor-pointer hover:border-blue-500/40 hover:bg-blue-500/5',
          summary?.top_reason && reasonFilter === summary.top_reason.code && 'border-blue-500/60 bg-blue-500/5 ring-1 ring-blue-500/30',
        )"
        @click="summary?.top_reason && toggleReasonChip(summary.top_reason.code)"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Alasan Terbanyak</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
            <HugeiconsIcon :icon="Shield01Icon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="truncate text-base font-semibold tracking-tight text-foreground sm:text-lg">
            {{ summary?.top_reason?.label ?? (loading ? '…' : 'Belum ada data') }}
          </p>
          <p class="text-[11px] text-muted-foreground tabular-nums">
            <template v-if="summary?.top_reason">
              {{ intFmt.format(summary.top_reason.count) }}× · {{ formatRupiah(summary.top_reason.total_amount) }}
            </template>
            <template v-else>
              Tidak ada catatan void
            </template>
          </p>
        </div>
      </button>

      <button
        type="button"
        :disabled="!summary?.top_requester"
        :class="cn(
          'group flex flex-col justify-between rounded-xl border bg-card p-4 text-left transition-all',
          summary?.top_requester && 'cursor-pointer hover:border-orange-500/40 hover:bg-orange-500/5',
          summary?.top_requester && requesterFilter === String(summary.top_requester.id) && 'border-orange-500/60 bg-orange-500/5 ring-1 ring-orange-500/30',
        )"
        @click="toggleTopRequesterCard"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Kasir Void Tertinggi</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-orange-500/10 text-orange-600 dark:text-orange-400">
            <HugeiconsIcon :icon="UserWarning01Icon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="truncate text-base font-semibold tracking-tight text-foreground sm:text-lg">
            {{ summary?.top_requester?.name ?? (loading ? '…' : 'Belum ada data') }}
          </p>
          <p class="text-[11px] text-muted-foreground tabular-nums">
            <template v-if="summary?.top_requester">
              {{ intFmt.format(summary.top_requester.count) }}× · {{ formatRupiah(summary.top_requester.total_amount) }}
            </template>
            <template v-else>
              Tidak ada catatan void
            </template>
          </p>
        </div>
      </button>
    </section>

    <!-- Breakdown Alasan Void (Quick Filter Chips) -->
    <section
      v-if="summary && summary.reason_breakdown.length > 0"
      aria-label="Rincian alasan void"
      class="flex flex-wrap items-center gap-2"
    >
      <span class="text-xs font-medium text-muted-foreground">Rincian Alasan:</span>
      <button
        v-for="item in summary.reason_breakdown"
        :key="item.code"
        type="button"
        class="cursor-pointer"
        @click="toggleReasonChip(item.code)"
      >
        <Badge
          :variant="reasonFilter === item.code ? 'default' : 'outline'"
          class="gap-1.5 px-2.5 py-1 text-xs font-normal tabular-nums transition-colors"
        >
          <span class="font-medium">{{ item.label }}</span>
          <span class="opacity-80">{{ intFmt.format(item.count) }}×</span>
          <span class="opacity-70">({{ formatRupiah(item.total_amount) }})</span>
        </Badge>
      </button>
    </section>

    <!-- Table & Filters -->
    <section aria-label="Daftar audit void item dapur" class="flex flex-col gap-4">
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
            :model-value="branchFilter ?? 'all'"
            @update:model-value="(val) => (branchFilter = val === 'all' ? undefined : String(val))"
          >
            <SelectTrigger class="h-8 w-[165px]">
              <SelectValue placeholder="Semua Cabang" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">Semua Cabang</SelectItem>
                <SelectItem
                  v-for="b in options.branches"
                  :key="b.id"
                  :value="String(b.id)"
                >
                  {{ b.name }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>

          <Select
            :model-value="reasonFilter ?? 'all'"
            @update:model-value="(val) => (reasonFilter = val === 'all' ? undefined : String(val))"
          >
            <SelectTrigger class="h-8 w-[175px]">
              <SelectValue placeholder="Semua Alasan" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">Semua Alasan</SelectItem>
                <SelectItem
                  v-for="r in options.reasons"
                  :key="r.value"
                  :value="r.value"
                >
                  {{ r.label }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>

          <Select
            v-if="options.requesters.length > 0"
            :model-value="requesterFilter ?? 'all'"
            @update:model-value="(val) => (requesterFilter = val === 'all' ? undefined : String(val))"
          >
            <SelectTrigger class="h-8 w-[160px]">
              <SelectValue placeholder="Semua Kasir" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">Semua Kasir</SelectItem>
                <SelectItem
                  v-for="u in options.requesters"
                  :key="u.id"
                  :value="String(u.id)"
                >
                  {{ u.name }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>

          <Select
            v-if="options.authorizers.length > 0"
            :model-value="authorizerFilter ?? 'all'"
            @update:model-value="(val) => (authorizerFilter = val === 'all' ? undefined : String(val))"
          >
            <SelectTrigger class="h-8 w-[170px]">
              <SelectValue placeholder="Semua Supervisor" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">Semua Supervisor</SelectItem>
                <SelectItem
                  v-for="u in options.authorizers"
                  :key="u.id"
                  :value="String(u.id)"
                >
                  {{ u.name }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </template>
      </DataTableToolbar>

      <DataTable :table="table" :loading="loading" />

      <DataTablePagination :table="table" />
    </section>
  </main>
</template>
