<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { CurveType } from '@unovis/ts'
import { VisArea, VisAxis, VisLine, VisXYContainer } from '@unovis/vue'
import { type ChartConfig, ChartContainer, ChartCrosshair, ChartTooltip } from '@/components/ui/chart'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DateRangePicker } from '@/components/ui/date-picker'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import {
  Analytics01Icon,
  Download01Icon,
  File01Icon,
  RefreshIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { extractApiError, formatRupiah } from '@/modules/sales/utils/format'
import { buildChartTooltipHtml, formatCompactAxis } from '@/modules/dashboard/utils/chart-format'
import { salesReportService } from '../services/sales-report.service'
import type { SalesSummaryReport, SalesSummarySeriesRow } from '../types/sales-report.types'
import { buildReportDatePresets, getCurrentMonthRange } from '../utils/report-date'

const initRange = getCurrentMonthRange()
const dateFrom = ref<string | undefined>(initRange.from)
const dateTo = ref<string | undefined>(initRange.to)
const branchFilter = ref<string>('all')
const groupBy = ref<'day' | 'month'>('day')
const datePresets = buildReportDatePresets()

const loading = ref(false)
const exporting = ref<'xlsx' | 'pdf' | null>(null)
const errorMessage = ref<string | null>(null)
const report = ref<SalesSummaryReport | null>(null)

const branches = computed(() => report.value?.branches ?? [])
const canProfit = computed(() => Boolean(report.value?.can_view_profit))

interface IndexedSeries extends SalesSummarySeriesRow {
  index: number
  profitValue: number
}

const chartData = computed<IndexedSeries[]>(() =>
  (report.value?.series ?? []).map((row, index) => ({
    ...row,
    index,
    profitValue: row.gross_profit ?? 0,
  })),
)

const hasChartActivity = computed(() =>
  chartData.value.some((d) => d.net_sales > 0 || d.tx_count > 0),
)

const chartConfig = computed<ChartConfig>(() => {
  const cfg: ChartConfig = {
    net_sales: { label: 'Penjualan Bersih', color: 'var(--chart-1)' },
  }
  if (canProfit.value) {
    cfg.profitValue = { label: 'Est. Laba Kotor', color: 'var(--chart-2)' }
  }
  return cfg
})

const xAccessor = (d: IndexedSeries) => d.index
const yAccessors = computed(() =>
  canProfit.value
    ? [(d: IndexedSeries) => d.net_sales, (d: IndexedSeries) => d.profitValue]
    : [(d: IndexedSeries) => d.net_sales],
)

function tooltipTemplate(d: IndexedSeries): string {
  const items = [
    { label: 'Penjualan Bersih', value: formatRupiah(d.net_sales), color: 'var(--chart-1)' },
    { label: 'Transaksi', value: `${d.tx_count} trx`, color: 'var(--muted-foreground)' },
  ]
  if (canProfit.value && d.gross_profit !== null) {
    items.push({ label: 'Est. Laba Kotor', value: formatRupiah(d.gross_profit), color: 'var(--chart-2)' })
  }
  return buildChartTooltipHtml(d.period, items)
}

function formatDelta(val: number | null | undefined): string {
  if (val === null || val === undefined) return '—'
  return `${val > 0 ? '+' : ''}${val.toFixed(1)}%`
}

function buildFilters() {
  return {
    date_from: dateFrom.value,
    date_to: dateTo.value,
    branch_id: branchFilter.value !== 'all' ? Number(branchFilter.value) : null,
    group_by: groupBy.value,
  }
}

async function fetchReport() {
  loading.value = true
  errorMessage.value = null
  try {
    report.value = await salesReportService.getSummary(buildFilters())
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Gagal memuat laporan ringkasan penjualan.')
    toast.error(errorMessage.value)
  } finally {
    loading.value = false
  }
}

async function handleExport(format: 'xlsx' | 'pdf') {
  exporting.value = format
  try {
    await salesReportService.exportReport('summary', format, buildFilters())
    toast.success(`Laporan berhasil diekspor ke ${format.toUpperCase()}.`)
  } catch (err) {
    toast.error(extractApiError(err, `Gagal mengekspor laporan ke ${format.toUpperCase()}.`))
  } finally {
    exporting.value = null
  }
}

watch([dateFrom, dateTo, branchFilter, groupBy], () => {
  fetchReport()
})

onMounted(() => {
  fetchReport()
})
</script>

<template>
  <div class="space-y-6">
    <!-- Top Header -->
    <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div class="flex items-start gap-3.5">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary/10 text-primary shadow-2xs">
          <HugeiconsIcon :icon="Analytics01Icon" class="size-5" aria-hidden="true" />
        </div>
        <div>
          <h1 class="text-xl font-semibold tracking-tight sm:text-2xl">Laporan Ringkasan Penjualan</h1>
          <p class="text-sm text-muted-foreground">
            Rekap omzet, diskon, retur, pajak, dan estimasi laba kotor per periode serta cabang.
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" :disabled="loading" @click="fetchReport">
          <HugeiconsIcon :icon="RefreshIcon" :size="15" class="mr-1.5" />
          Muat Ulang
        </Button>
        <Button variant="outline" size="sm" :disabled="loading || exporting !== null" @click="handleExport('xlsx')">
          <HugeiconsIcon :icon="Download01Icon" :size="15" class="mr-1.5" />
          {{ exporting === 'xlsx' ? 'Menyiapkan...' : 'Excel (.xlsx)' }}
        </Button>
        <Button size="sm" :disabled="loading || exporting !== null" @click="handleExport('pdf')">
          <HugeiconsIcon :icon="File01Icon" :size="15" class="mr-1.5" />
          {{ exporting === 'pdf' ? 'Menyiapkan...' : 'Cetak / PDF' }}
        </Button>
      </div>
    </div>

    <!-- Filters -->
    <Card>
      <CardContent class="flex flex-wrap items-center gap-3 pt-4">
        <DateRangePicker
          v-model:date-from="dateFrom"
          v-model:date-to="dateTo"
          :presets="datePresets"
          placeholder="Pilih rentang tanggal"
          class="w-full sm:w-[260px]"
        />

        <Select v-if="branches.length > 1" v-model="branchFilter">
          <SelectTrigger class="w-full sm:w-52">
            <SelectValue placeholder="Semua Cabang" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Cabang</SelectItem>
            <SelectItem v-for="b in branches" :key="b.id" :value="String(b.id)">
              {{ b.name }}
            </SelectItem>
          </SelectContent>
        </Select>
      </CardContent>
    </Card>

    <!-- Loading / Error -->
    <div v-if="loading && !report" class="flex items-center justify-center py-20">
      <Spinner class="h-7 w-7" />
    </div>

    <div v-else-if="errorMessage && !report" class="rounded-xl border border-destructive/40 bg-destructive/5 p-6 text-center">
      <p class="text-sm font-medium text-destructive">{{ errorMessage }}</p>
      <Button variant="outline" size="sm" class="mt-3" @click="fetchReport">Coba Lagi</Button>
    </div>

    <template v-else-if="report">
      <!-- KPI Cards -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader class="pb-2">
            <CardDescription>Penjualan Bersih</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums">
              {{ formatRupiah(report.summary.net_sales) }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground flex items-center justify-between">
            <span>Kotor: {{ formatRupiah(report.summary.gross_sales) }}</span>
            <span class="font-medium tabular-nums">{{ formatDelta(report.summary.comparison.net_sales_pct) }}</span>
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="pb-2">
            <CardDescription>Transaksi Selesai</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums">
              {{ report.summary.transaction_count.toLocaleString('id-ID') }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground flex items-center justify-between">
            <span>Rata-rata: {{ formatRupiah(report.summary.average_order_value) }}</span>
            <span class="font-medium tabular-nums">{{ formatDelta(report.summary.comparison.transaction_count_pct) }}</span>
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="pb-2">
            <CardDescription>Total Diskon &amp; Retur</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums">
              {{ formatRupiah(report.summary.discount_total) }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground flex items-center justify-between">
            <span>Retur: {{ formatRupiah(report.summary.returns_total) }}</span>
            <span>Void: {{ report.summary.voided_count }} trx</span>
          </CardContent>
        </Card>

        <Card v-if="canProfit">
          <CardHeader class="pb-2">
            <CardDescription>Est. Laba Kotor</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums">
              {{ formatRupiah(report.summary.gross_profit ?? 0) }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground flex items-center justify-between">
            <span>Margin: {{ (report.summary.gross_margin_pct ?? 0).toFixed(1) }}%</span>
            <span class="font-medium tabular-nums">{{ formatDelta(report.summary.comparison.gross_profit_pct) }}</span>
          </CardContent>
        </Card>

        <Card v-else>
          <CardHeader class="pb-2">
            <CardDescription>Pajak &amp; Service Charge</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums">
              {{ formatRupiah(report.summary.tax_total) }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            Service Charge: {{ formatRupiah(report.summary.service_charge_total) }}
          </CardContent>
        </Card>
      </div>

      <!-- Trend Chart -->
      <Card>
        <CardHeader class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle class="text-base">Grafik Tren Penjualan</CardTitle>
            <CardDescription>
              Pengelompokan {{ groupBy === 'month' ? 'bulanan' : 'harian' }} untuk periode {{ report.period.date_from }} s/d {{ report.period.date_to }} ({{ report.period.timezone }})
            </CardDescription>
          </div>
          <Tabs v-model="groupBy" class="shrink-0">
            <TabsList>
              <TabsTrigger value="day">Harian</TabsTrigger>
              <TabsTrigger value="month">Bulanan</TabsTrigger>
            </TabsList>
          </Tabs>
        </CardHeader>
        <CardContent>
          <div v-if="!hasChartActivity" class="flex h-56 items-center justify-center text-sm text-muted-foreground">
            Belum ada aktivitas penjualan pada rentang periode ini.
          </div>
          <ChartContainer v-else :config="chartConfig" class="h-64 w-full">
            <VisXYContainer :data="chartData" :margin="{ top: 10, right: 12, bottom: 24, left: 48 }">
              <VisArea :x="xAccessor" :y="yAccessors" :curve-type="CurveType.MonotoneX" :opacity="0.16" />
              <VisLine :x="xAccessor" :y="yAccessors" :curve-type="CurveType.MonotoneX" />
              <VisAxis
                type="x"
                :tick-format="(idx: number) => chartData[Math.round(idx)]?.label ?? ''"
                :num-ticks="Math.min(10, chartData.length)"
              />
              <VisAxis type="y" :tick-format="(v: number) => formatCompactAxis(v)" />
              <ChartCrosshair :template="tooltipTemplate" />
              <ChartTooltip />
            </VisXYContainer>
          </ChartContainer>
        </CardContent>
      </Card>

      <!-- Series Table -->
      <Card>
        <CardHeader>
          <CardTitle class="text-base">Rincian Penjualan per {{ groupBy === 'month' ? 'Bulan' : 'Hari' }}</CardTitle>
        </CardHeader>
        <CardContent class="p-0 overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b bg-muted/40 text-xs text-muted-foreground">
                <th class="px-4 py-3 text-left font-medium">Periode</th>
                <th class="px-4 py-3 text-right font-medium">Trx</th>
                <th class="px-4 py-3 text-right font-medium">Kotor</th>
                <th class="px-4 py-3 text-right font-medium">Diskon</th>
                <th class="px-4 py-3 text-right font-medium">Retur</th>
                <th class="px-4 py-3 text-right font-medium">Pajak</th>
                <th class="px-4 py-3 text-right font-medium">Bersih</th>
                <th v-if="canProfit" class="px-4 py-3 text-right font-medium">HPP</th>
                <th v-if="canProfit" class="px-4 py-3 text-right font-medium">Laba Kotor</th>
              </tr>
            </thead>
            <tbody class="divide-y tabular-nums">
              <tr v-for="row in report.series" :key="row.period" class="hover:bg-muted/30">
                <td class="px-4 py-2.5 font-medium">{{ row.period }}</td>
                <td class="px-4 py-2.5 text-right">{{ row.tx_count.toLocaleString('id-ID') }}</td>
                <td class="px-4 py-2.5 text-right">{{ formatRupiah(row.gross_sales) }}</td>
                <td class="px-4 py-2.5 text-right text-amber-600">{{ formatRupiah(row.discount_total) }}</td>
                <td class="px-4 py-2.5 text-right text-destructive">{{ formatRupiah(row.returns_total) }}</td>
                <td class="px-4 py-2.5 text-right">{{ formatRupiah(row.tax_total) }}</td>
                <td class="px-4 py-2.5 text-right font-semibold">{{ formatRupiah(row.net_sales) }}</td>
                <td v-if="canProfit" class="px-4 py-2.5 text-right">{{ formatRupiah(row.total_cogs ?? 0) }}</td>
                <td v-if="canProfit" class="px-4 py-2.5 text-right font-semibold text-emerald-600">
                  {{ formatRupiah(row.gross_profit ?? 0) }}
                </td>
              </tr>
            </tbody>
            <tfoot class="border-t bg-muted/50 font-semibold tabular-nums">
              <tr>
                <td class="px-4 py-3">TOTAL</td>
                <td class="px-4 py-3 text-right">{{ report.summary.transaction_count.toLocaleString('id-ID') }}</td>
                <td class="px-4 py-3 text-right">{{ formatRupiah(report.summary.gross_sales) }}</td>
                <td class="px-4 py-3 text-right">{{ formatRupiah(report.summary.discount_total) }}</td>
                <td class="px-4 py-3 text-right">{{ formatRupiah(report.summary.returns_total) }}</td>
                <td class="px-4 py-3 text-right">{{ formatRupiah(report.summary.tax_total) }}</td>
                <td class="px-4 py-3 text-right">{{ formatRupiah(report.summary.net_sales) }}</td>
                <td v-if="canProfit" class="px-4 py-3 text-right">{{ formatRupiah(report.summary.total_cogs ?? 0) }}</td>
                <td v-if="canProfit" class="px-4 py-3 text-right text-emerald-600">
                  {{ formatRupiah(report.summary.gross_profit ?? 0) }}
                </td>
              </tr>
            </tfoot>
          </table>
        </CardContent>
      </Card>

      <!-- Branch Breakdown (multi-branch) -->
      <Card v-if="report.branch_breakdown.length > 0">
        <CardHeader>
          <CardTitle class="text-base">Performa per Cabang</CardTitle>
        </CardHeader>
        <CardContent class="p-0 overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b bg-muted/40 text-xs text-muted-foreground">
                <th class="px-4 py-3 text-left font-medium">Cabang</th>
                <th class="px-4 py-3 text-right font-medium">Trx</th>
                <th class="px-4 py-3 text-right font-medium">Penjualan Bersih</th>
                <th class="px-4 py-3 text-right font-medium">Rata-rata Nota</th>
                <th v-if="canProfit" class="px-4 py-3 text-right font-medium">Laba Kotor</th>
                <th v-if="canProfit" class="px-4 py-3 text-right font-medium">Margin</th>
              </tr>
            </thead>
            <tbody class="divide-y tabular-nums">
              <tr v-for="b in report.branch_breakdown" :key="b.branch_id" class="hover:bg-muted/30">
                <td class="px-4 py-2.5 font-medium">{{ b.branch_name }}</td>
                <td class="px-4 py-2.5 text-right">{{ b.tx_count.toLocaleString('id-ID') }}</td>
                <td class="px-4 py-2.5 text-right font-semibold">{{ formatRupiah(b.net_sales) }}</td>
                <td class="px-4 py-2.5 text-right">{{ formatRupiah(b.average_order_value) }}</td>
                <td v-if="canProfit" class="px-4 py-2.5 text-right text-emerald-600">{{ formatRupiah(b.gross_profit ?? 0) }}</td>
                <td v-if="canProfit" class="px-4 py-2.5 text-right">{{ (b.gross_margin_pct ?? 0).toFixed(1) }}%</td>
              </tr>
            </tbody>
          </table>
        </CardContent>
      </Card>
    </template>
  </div>
</template>
