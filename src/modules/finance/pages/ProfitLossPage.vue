<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { DateRangePicker, type DateRangePreset } from '@/components/ui/date-picker'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import {
  ArrowDownLeft01Icon,
  ArrowUpRight01Icon,
  Download01Icon,
  MoneyBag02Icon,
  RefreshIcon,
  Wallet01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { extractApiError, formatRupiah } from '@/modules/sales/utils/format'
import { profitLossService } from '../services/profit-loss.service'
import type { ProfitLossReport } from '../types/finance-reporting.types'

function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function getCurrentMonthRange(): { from: string; to: string } {
  const today = new Date()
  const start = new Date(today.getFullYear(), today.getMonth(), 1)
  return { from: toLocalIsoDate(start), to: toLocalIsoDate(today) }
}

const init = getCurrentMonthRange()
const dateFrom = ref<string | undefined>(init.from)
const dateTo = ref<string | undefined>(init.to)
const branchFilter = ref<string>('all')
const includeInventoryLoss = ref(true)

const datePresets: DateRangePreset[] = (() => {
  const today = new Date()
  const prevMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1)
  const prevMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0)
  const yearStart = new Date(today.getFullYear(), 0, 1)
  const last30 = new Date(today)
  last30.setDate(today.getDate() - 29)
  return [
    { label: 'Bulan Ini', from: init.from, to: init.to },
    { label: 'Bulan Lalu', from: toLocalIsoDate(prevMonthStart), to: toLocalIsoDate(prevMonthEnd) },
    { label: '30 Hari Terakhir', from: toLocalIsoDate(last30), to: toLocalIsoDate(today) },
    { label: 'Tahun Ini', from: toLocalIsoDate(yearStart), to: toLocalIsoDate(today) },
  ]
})()

const loading = ref(false)
const exporting = ref(false)
const errorMessage = ref<string | null>(null)
const report = ref<ProfitLossReport | null>(null)

const branches = computed(() => report.value?.branches ?? [])

function formatDelta(val: number | null | undefined): string {
  if (val === null || val === undefined) return '—'
  const sign = val > 0 ? '+' : ''
  return `${sign}${val.toFixed(1)}%`
}

async function fetchReport() {
  loading.value = true
  errorMessage.value = null
  try {
    report.value = await profitLossService.fetch({
      date_from: dateFrom.value,
      date_to: dateTo.value,
      branch_id: branchFilter.value !== 'all' ? Number(branchFilter.value) : null,
      include_inventory_loss: includeInventoryLoss.value,
    })
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Gagal memuat laporan Laba Rugi.')
    toast.error(errorMessage.value)
  } finally {
    loading.value = false
  }
}

async function handleExport() {
  exporting.value = true
  try {
    await profitLossService.exportCsv({
      date_from: dateFrom.value,
      date_to: dateTo.value,
      branch_id: branchFilter.value !== 'all' ? Number(branchFilter.value) : null,
      include_inventory_loss: includeInventoryLoss.value,
    })
    toast.success('Laporan Laba Rugi berhasil diekspor ke CSV.')
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal mengekspor laporan Laba Rugi.'))
  } finally {
    exporting.value = false
  }
}

watch([dateFrom, dateTo, branchFilter, includeInventoryLoss], () => {
  fetchReport()
})

onMounted(() => {
  fetchReport()
})
</script>

<template>
  <main class="flex flex-col gap-6">
    <!-- Header -->
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div class="flex items-start gap-3.5">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary/10 text-primary shadow-2xs">
          <HugeiconsIcon :icon="Wallet01Icon" class="size-5" aria-hidden="true" />
        </div>
        <div class="flex flex-col gap-0.5">
          <h1 class="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Laporan Laba Rugi
          </h1>
          <p class="text-sm text-muted-foreground">
            Ringkasan pendapatan pra-pajak, HPP, beban operasional, dan laba bersih per periode &amp; cabang.
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <Button variant="outline" :disabled="loading" @click="fetchReport">
          <HugeiconsIcon :icon="RefreshIcon" data-icon="inline-start" />
          Muat Ulang
        </Button>
        <Button variant="outline" :disabled="exporting || loading" @click="handleExport">
          <Spinner v-if="exporting" class="mr-1.5 size-4" />
          <HugeiconsIcon v-else :icon="Download01Icon" data-icon="inline-start" />
          Ekspor CSV
        </Button>
      </div>
    </header>

    <!-- Filter Bar -->
    <section class="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3.5">
      <DateRangePicker
        v-model:date-from="dateFrom"
        v-model:date-to="dateTo"
        :presets="datePresets"
        placeholder="Pilih rentang tanggal"
        class="w-full sm:w-[250px]"
      />

      <Select v-if="branches.length > 1" v-model="branchFilter">
        <SelectTrigger class="h-9 w-[210px]">
          <SelectValue placeholder="Semua Cabang" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Semua Cabang</SelectItem>
          <SelectItem v-for="b in branches" :key="b.id" :value="String(b.id)">
            {{ b.name }}
          </SelectItem>
        </SelectContent>
      </Select>

      <div class="ml-auto flex items-center gap-2">
        <Switch id="pl-inv-loss" v-model="includeInventoryLoss" />
        <Label for="pl-inv-loss" class="text-xs font-medium cursor-pointer">
          Sertakan Selisih Stok &amp; Kedaluwarsa
        </Label>
      </div>
    </section>

    <!-- Error State -->
    <div v-if="errorMessage && !loading" class="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-center space-y-3">
      <p class="text-sm font-medium text-destructive">{{ errorMessage }}</p>
      <Button variant="outline" size="sm" @click="fetchReport">Coba Lagi</Button>
    </div>

    <!-- Loading State -->
    <div v-else-if="loading && !report" class="flex items-center justify-center py-16 text-sm text-muted-foreground">
      <Spinner class="mr-2 size-5" /> Menghitung Laporan Laba Rugi...
    </div>

    <template v-else-if="report">
      <!-- KPI Cards -->
      <section class="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div class="flex flex-col justify-between rounded-xl border bg-card p-4">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-medium text-muted-foreground">Penjualan Bersih (Pra-Pajak)</span>
            <span class="flex size-8 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
              <HugeiconsIcon :icon="ArrowDownLeft01Icon" class="size-4" aria-hidden="true" />
            </span>
          </div>
          <p class="mt-2.5 text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">
            {{ formatRupiah(report.summary.net_sales) }}
          </p>
          <div class="mt-1.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>{{ report.revenue.transaction_count }} transaksi selesai</span>
            <Badge variant="outline" class="text-[11px] tabular-nums">
              {{ formatDelta(report.summary.comparison.net_sales_pct) }}
            </Badge>
          </div>
        </div>

        <div class="flex flex-col justify-between rounded-xl border bg-card p-4">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-medium text-muted-foreground">Laba Kotor (Gross Profit)</span>
            <span class="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <HugeiconsIcon :icon="MoneyBag02Icon" class="size-4" aria-hidden="true" />
            </span>
          </div>
          <p class="mt-2.5 text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">
            {{ formatRupiah(report.gross_profit) }}
          </p>
          <div class="mt-1.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>HPP: {{ formatRupiah(report.cogs.net_cogs) }}</span>
            <Badge variant="secondary" class="text-[11px] tabular-nums">
              Margin {{ report.gross_margin_pct.toFixed(1) }}%
            </Badge>
          </div>
        </div>

        <div class="flex flex-col justify-between rounded-xl border bg-card p-4">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-medium text-muted-foreground">Total Beban &amp; Selisih</span>
            <span class="flex size-8 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
              <HugeiconsIcon :icon="ArrowUpRight01Icon" class="size-4" aria-hidden="true" />
            </span>
          </div>
          <p class="mt-2.5 text-xl font-semibold tracking-tight text-rose-600 dark:text-rose-400 tabular-nums sm:text-2xl">
            {{ formatRupiah(report.summary.total_expenses) }}
          </p>
          <div class="mt-1.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span class="truncate">
              Operasional {{ formatRupiah(report.operating_expenses.total) }}
              <span v-if="report.inventory_losses.total > 0">
                · Stok {{ formatRupiah(report.inventory_losses.total) }}
              </span>
            </span>
            <Badge variant="outline" class="text-[11px] tabular-nums shrink-0">
              {{ formatDelta(report.summary.comparison.operating_expenses_pct) }}
            </Badge>
          </div>
        </div>

        <div class="flex flex-col justify-between rounded-xl border bg-card p-4">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-medium text-muted-foreground">Laba Bersih (Net Profit)</span>
            <span
              class="flex size-8 items-center justify-center rounded-lg"
              :class="report.net_profit >= 0 ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'"
            >
              <HugeiconsIcon :icon="Wallet01Icon" class="size-4" aria-hidden="true" />
            </span>
          </div>
          <p
            class="mt-2.5 text-xl font-semibold tracking-tight tabular-nums sm:text-2xl"
            :class="report.net_profit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'"
          >
            {{ formatRupiah(report.net_profit) }}
          </p>
          <div class="mt-1.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>vs lalu: {{ formatDelta(report.summary.comparison.net_profit_pct) }}</span>
            <Badge
              :variant="report.net_profit >= 0 ? 'default' : 'destructive'"
              class="text-[11px] tabular-nums"
            >
              Margin {{ report.net_margin_pct.toFixed(1) }}%
            </Badge>
          </div>
        </div>
      </section>

      <!-- Laporan Laba Rugi Berjenjang -->
      <section class="rounded-xl border bg-card overflow-hidden">
        <div class="border-b bg-muted/20 px-5 py-3.5 flex items-center justify-between">
          <div>
            <h2 class="text-sm font-semibold">Rincian Laporan Laba Rugi</h2>
            <p class="text-xs text-muted-foreground">
              Periode {{ report.period.date_from }} s/d {{ report.period.date_to }} ({{ report.period.days }} hari)
            </p>
          </div>
          <Badge variant="outline" class="text-xs font-sans tracking-tight">IDR</Badge>
        </div>

        <div class="divide-y text-sm">
          <!-- Pendapatan -->
          <div class="p-4 space-y-2">
            <p class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Pendapatan Penjualan</p>
            <div class="flex justify-between">
              <span>Penjualan Kotor (Pra-Pajak)</span>
              <span class="tabular-nums">{{ formatRupiah(report.revenue.gross_sales_excl_tax) }}</span>
            </div>
            <div v-if="report.revenue.returns_net > 0" class="flex justify-between text-rose-600 dark:text-rose-400">
              <span>Retur Penjualan Bersih</span>
              <span class="tabular-nums">-{{ formatRupiah(report.revenue.returns_net) }}</span>
            </div>
            <div class="flex justify-between border-t pt-2 font-semibold">
              <span>Total Penjualan Bersih</span>
              <span class="tabular-nums">{{ formatRupiah(report.revenue.net_sales) }}</span>
            </div>
          </div>

          <!-- HPP -->
          <div class="p-4 space-y-2">
            <p class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Harga Pokok Penjualan (HPP / COGS)</p>
            <div class="flex justify-between">
              <span>HPP Barang Terjual</span>
              <span class="tabular-nums">{{ formatRupiah(report.cogs.sales_cogs) }}</span>
            </div>
            <div v-if="report.cogs.returns_cogs_reversed > 0" class="flex justify-between text-emerald-600 dark:text-emerald-400">
              <span>Pembalikan HPP Retur</span>
              <span class="tabular-nums">-{{ formatRupiah(report.cogs.returns_cogs_reversed) }}</span>
            </div>
            <div class="flex justify-between border-t pt-2 font-semibold">
              <span>Total HPP Bersih</span>
              <span class="tabular-nums">-{{ formatRupiah(report.cogs.net_cogs) }}</span>
            </div>
          </div>

          <!-- Laba Kotor -->
          <div class="bg-muted/20 px-4 py-3 flex justify-between font-semibold">
            <span>Laba Kotor (Gross Profit · {{ report.gross_margin_pct.toFixed(1) }}%)</span>
            <span class="tabular-nums">{{ formatRupiah(report.gross_profit) }}</span>
          </div>

          <!-- Pendapatan Lain-lain -->
          <div v-if="report.other_income.items.length > 0" class="p-4 space-y-2">
            <p class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Pendapatan Lain-lain</p>
            <div
              v-for="(item, idx) in report.other_income.items"
              :key="`inc-${idx}`"
              class="flex justify-between"
            >
              <span>
                {{ item.category_name }}
                <span v-if="item.external_account_code" class="ml-1.5 text-xs font-sans tracking-tight tabular-nums text-muted-foreground">
                  [{{ item.external_account_code }}]
                </span>
              </span>
              <span class="tabular-nums text-emerald-600 dark:text-emerald-400">
                +{{ formatRupiah(item.total) }}
              </span>
            </div>
            <div class="flex justify-between border-t pt-2 font-semibold">
              <span>Total Pendapatan Lain-lain</span>
              <span class="tabular-nums text-emerald-600 dark:text-emerald-400">
                +{{ formatRupiah(report.other_income.total) }}
              </span>
            </div>
          </div>

          <!-- Beban Operasional -->
          <div class="p-4 space-y-2">
            <p class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Beban Operasional</p>
            <p v-if="report.operating_expenses.items.length === 0" class="text-xs text-muted-foreground">
              Belum ada catatan beban operasional pada periode ini.
            </p>
            <div
              v-for="(item, idx) in report.operating_expenses.items"
              :key="`exp-${idx}`"
              class="flex justify-between"
            >
              <span>
                {{ item.category_name }}
                <span v-if="item.external_account_code" class="ml-1.5 text-xs font-sans tracking-tight tabular-nums text-muted-foreground">
                  [{{ item.external_account_code }}]
                </span>
                <span class="ml-1 text-xs text-muted-foreground">({{ item.transaction_count }}x)</span>
              </span>
              <span class="tabular-nums text-rose-600 dark:text-rose-400">
                -{{ formatRupiah(item.total) }}
              </span>
            </div>
            <div class="flex justify-between border-t pt-2 font-semibold">
              <span>Total Beban Operasional</span>
              <span class="tabular-nums text-rose-600 dark:text-rose-400">
                -{{ formatRupiah(report.operating_expenses.total) }}
              </span>
            </div>
          </div>

          <!-- Selisih Stok -->
          <div v-if="report.filters.include_inventory_loss && report.inventory_losses.items.length > 0" class="p-4 space-y-2">
            <p class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Beban Selisih Stok &amp; Kedaluwarsa</p>
            <div
              v-for="item in report.inventory_losses.items"
              :key="item.mutation_type"
              class="flex justify-between"
            >
              <span>{{ item.label }}</span>
              <span class="tabular-nums text-rose-600 dark:text-rose-400">
                -{{ formatRupiah(item.total) }}
              </span>
            </div>
            <div class="flex justify-between border-t pt-2 font-semibold">
              <span>Total Selisih Stok</span>
              <span class="tabular-nums text-rose-600 dark:text-rose-400">
                -{{ formatRupiah(report.inventory_losses.total) }}
              </span>
            </div>
          </div>

          <!-- Laba Bersih -->
          <div class="bg-primary/5 px-4 py-4 flex justify-between text-base font-bold">
            <span>Laba Bersih (Net Profit · {{ report.net_margin_pct.toFixed(1) }}%)</span>
            <span
              class="tabular-nums"
              :class="report.net_profit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'"
            >
              {{ formatRupiah(report.net_profit) }}
            </span>
          </div>
        </div>
      </section>

      <!-- Catatan Pajak & Non-Operasional -->
      <section class="grid gap-3.5 sm:grid-cols-2">
        <div class="rounded-xl border bg-card p-4 space-y-1.5">
          <h3 class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Informasi Pajak Penjualan (Tidak Masuk Laba)
          </h3>
          <div class="flex items-center justify-between text-sm">
            <span>PPN / PB1 Terkumpul (Titipan Negara)</span>
            <span class="font-semibold tabular-nums">{{ formatRupiah(report.revenue.tax_collected) }}</span>
          </div>
        </div>

        <div class="rounded-xl border bg-card p-4 space-y-1.5">
          <h3 class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Arus Kas Non-Operasional (Tidak Masuk Laba)
          </h3>
          <div class="flex items-center justify-between text-sm">
            <span>Kas Masuk Non-Operasional (Modal / Pinjaman)</span>
            <span class="font-medium tabular-nums">{{ formatRupiah(report.non_operating_cash.total_in) }}</span>
          </div>
          <div class="flex items-center justify-between text-sm">
            <span>Kas Keluar Non-Operasional (Prive / Aset / Cicilan)</span>
            <span class="font-medium tabular-nums">{{ formatRupiah(report.non_operating_cash.total_out) }}</span>
          </div>
        </div>
      </section>

      <!-- Breakdown Per Cabang -->
      <section v-if="report.branch_breakdown.length > 0" class="rounded-xl border bg-card overflow-hidden">
        <div class="border-b bg-muted/20 px-5 py-3">
          <h2 class="text-sm font-semibold">Perbandingan Laba Rugi per Cabang</h2>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="border-b bg-muted/15 text-xs text-muted-foreground">
              <tr>
                <th class="px-4 py-2.5 text-left font-medium">Cabang</th>
                <th class="px-4 py-2.5 text-right font-medium">Penjualan Bersih</th>
                <th class="px-4 py-2.5 text-right font-medium">HPP</th>
                <th class="px-4 py-2.5 text-right font-medium">Laba Kotor</th>
                <th class="px-4 py-2.5 text-right font-medium">Beban &amp; Stok</th>
                <th class="px-4 py-2.5 text-right font-medium">Laba Bersih</th>
              </tr>
            </thead>
            <tbody class="divide-y">
              <tr v-for="(row, idx) in report.branch_breakdown" :key="idx">
                <td class="px-4 py-2.5 font-medium">{{ row.branch_name }}</td>
                <td class="px-4 py-2.5 text-right tabular-nums">{{ formatRupiah(row.net_sales) }}</td>
                <td class="px-4 py-2.5 text-right tabular-nums">{{ formatRupiah(row.net_cogs) }}</td>
                <td class="px-4 py-2.5 text-right tabular-nums">{{ formatRupiah(row.gross_profit) }}</td>
                <td class="px-4 py-2.5 text-right tabular-nums text-rose-600 dark:text-rose-400">
                  {{ formatRupiah(row.operating_expenses + row.inventory_losses) }}
                </td>
                <td
                  class="px-4 py-2.5 text-right font-semibold tabular-nums"
                  :class="row.net_profit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'"
                >
                  {{ formatRupiah(row.net_profit) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </main>
</template>
