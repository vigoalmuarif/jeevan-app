<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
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
  Download01Icon,
  File01Icon,
  PackageIcon,
  RefreshIcon,
  Search01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { extractApiError, formatRupiah } from '@/modules/sales/utils/format'
import { salesReportService } from '../services/sales-report.service'
import type { ItemSalesReport } from '../types/sales-report.types'
import { buildReportDatePresets, getCurrentMonthRange } from '../utils/report-date'

const initRange = getCurrentMonthRange()
const dateFrom = ref<string | undefined>(initRange.from)
const dateTo = ref<string | undefined>(initRange.to)
const branchFilter = ref<string>('all')
const groupBy = ref<'product' | 'variant' | 'category'>('product')
const searchQuery = ref('')
const datePresets = buildReportDatePresets()

const loading = ref(false)
const exporting = ref<'xlsx' | 'pdf' | null>(null)
const errorMessage = ref<string | null>(null)
const report = ref<ItemSalesReport | null>(null)

const branches = computed(() => report.value?.branches ?? [])
const canProfit = computed(() => Boolean(report.value?.can_view_profit))

const maxTopNet = computed(() => {
  const items = report.value?.top_items ?? []
  return Math.max(1, ...items.map((i) => i.net_sales))
})

function buildFilters() {
  return {
    date_from: dateFrom.value,
    date_to: dateTo.value,
    branch_id: branchFilter.value !== 'all' ? Number(branchFilter.value) : null,
    group_by: groupBy.value,
    search: searchQuery.value.trim() || undefined,
  }
}

async function fetchReport() {
  loading.value = true
  errorMessage.value = null
  try {
    report.value = await salesReportService.getItems(buildFilters())
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Gagal memuat laporan penjualan per produk.')
    toast.error(errorMessage.value)
  } finally {
    loading.value = false
  }
}

async function handleExport(format: 'xlsx' | 'pdf') {
  exporting.value = format
  try {
    await salesReportService.exportReport('items', format, buildFilters())
    toast.success(`Laporan berhasil diekspor ke ${format.toUpperCase()}.`)
  } catch (err) {
    toast.error(extractApiError(err, `Gagal mengekspor laporan ke ${format.toUpperCase()}.`))
  } finally {
    exporting.value = null
  }
}

let searchTimer: ReturnType<typeof setTimeout> | null = null
watch(searchQuery, () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => fetchReport(), 350)
})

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
          <HugeiconsIcon :icon="PackageIcon" class="size-5" aria-hidden="true" />
        </div>
        <div>
          <h1 class="text-xl font-semibold tracking-tight sm:text-2xl">Penjualan per Produk &amp; Kategori</h1>
          <p class="text-sm text-muted-foreground">
            Performa qty terjual, kontribusi omzet, alokasi diskon nota, HPP, dan margin kotor.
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

        <Tabs v-model="groupBy">
          <TabsList>
            <TabsTrigger value="product">Produk</TabsTrigger>
            <TabsTrigger value="variant">Varian</TabsTrigger>
            <TabsTrigger value="category">Kategori</TabsTrigger>
          </TabsList>
        </Tabs>

        <div class="relative w-full sm:w-60 sm:ml-auto">
          <HugeiconsIcon
            :icon="Search01Icon"
            :size="15"
            class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <Input v-model="searchQuery" placeholder="Cari produk, SKU, kategori..." class="pl-8" />
        </div>
      </CardContent>
    </Card>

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
            <CardDescription>Total Qty Terjual</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums">
              {{ report.summary.total_qty_sold.toLocaleString('id-ID') }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            Dari {{ report.summary.total_items_count.toLocaleString('id-ID') }} {{ groupBy === 'category' ? 'kategori' : 'item' }}
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="pb-2">
            <CardDescription>Penjualan Bersih (Pra-Pajak)</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums">
              {{ formatRupiah(report.summary.net_sales) }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            Total Diskon: {{ formatRupiah(report.summary.total_discount) }}
          </CardContent>
        </Card>

        <Card v-if="canProfit">
          <CardHeader class="pb-2">
            <CardDescription>Total HPP / COGS</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums">
              {{ formatRupiah(report.summary.total_cogs ?? 0) }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            Harga pokok produk terjual
          </CardContent>
        </Card>

        <Card v-if="canProfit">
          <CardHeader class="pb-2">
            <CardDescription>Est. Laba Kotor</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums text-emerald-600">
              {{ formatRupiah(report.summary.gross_profit ?? 0) }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            Margin rata-rata: {{ (report.summary.gross_margin_pct ?? 0).toFixed(1) }}%
          </CardContent>
        </Card>
      </div>

      <!-- Top 10 Horizontal Bar -->
      <Card v-if="report.top_items.length > 0">
        <CardHeader>
          <CardTitle class="text-base">Top {{ report.top_items.length }} Kontributor Omzet</CardTitle>
          <CardDescription>Berdasarkan penjualan bersih pra-pajak pada periode terpilih</CardDescription>
        </CardHeader>
        <CardContent class="space-y-3">
          <div v-for="item in report.top_items" :key="`${item.id}-${item.sku}`" class="space-y-1">
            <div class="flex items-center justify-between text-xs">
              <span class="font-medium truncate pr-4">{{ item.label }}</span>
              <span class="tabular-nums text-muted-foreground shrink-0">
                <strong class="text-foreground">{{ formatRupiah(item.net_sales) }}</strong>
                ({{ item.revenue_share_pct.toFixed(1) }}%)
              </span>
            </div>
            <div class="h-2 w-full rounded-full bg-muted overflow-hidden">
              <div
                class="h-full rounded-full bg-primary transition-all"
                :style="{ width: `${Math.max(2, Math.min(100, (item.net_sales / maxTopNet) * 100))}%` }"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <!-- Detail Table -->
      <Card>
        <CardHeader>
          <CardTitle class="text-base">Rincian Penjualan</CardTitle>
        </CardHeader>
        <CardContent class="p-0 overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b bg-muted/40 text-xs text-muted-foreground">
                <th class="px-4 py-3 text-left font-medium">Nama</th>
                <th class="px-4 py-3 text-left font-medium">Kategori</th>
                <th class="px-4 py-3 text-right font-medium">Qty</th>
                <th class="px-4 py-3 text-right font-medium">Kotor</th>
                <th class="px-4 py-3 text-right font-medium">Total Diskon</th>
                <th class="px-4 py-3 text-right font-medium">Bersih</th>
                <th class="px-4 py-3 text-right font-medium">Porsi</th>
                <th v-if="canProfit" class="px-4 py-3 text-right font-medium">HPP</th>
                <th v-if="canProfit" class="px-4 py-3 text-right font-medium">Laba Kotor</th>
                <th v-if="canProfit" class="px-4 py-3 text-right font-medium">Margin</th>
              </tr>
            </thead>
            <tbody class="divide-y tabular-nums">
              <tr v-if="report.rows.length === 0">
                <td :colspan="canProfit ? 10 : 7" class="px-4 py-12 text-center text-muted-foreground">
                  Tidak ada data penjualan untuk filter ini.
                </td>
              </tr>
              <tr v-for="row in report.rows" :key="`${row.id}-${row.sku}-${row.label}`" class="hover:bg-muted/30">
                <td class="px-4 py-2.5">
                  <div class="font-medium">{{ row.label }}</div>
                  <div v-if="row.sku" class="text-xs text-muted-foreground">{{ row.sku }}</div>
                </td>
                <td class="px-4 py-2.5 text-muted-foreground">{{ row.category_name }}</td>
                <td class="px-4 py-2.5 text-right">{{ row.qty_sold.toLocaleString('id-ID') }}</td>
                <td class="px-4 py-2.5 text-right">{{ formatRupiah(row.gross_sales) }}</td>
                <td class="px-4 py-2.5 text-right text-amber-600">{{ formatRupiah(row.total_discount) }}</td>
                <td class="px-4 py-2.5 text-right font-semibold">{{ formatRupiah(row.net_sales) }}</td>
                <td class="px-4 py-2.5 text-right">{{ row.revenue_share_pct.toFixed(1) }}%</td>
                <td v-if="canProfit" class="px-4 py-2.5 text-right">{{ formatRupiah(row.total_cogs ?? 0) }}</td>
                <td v-if="canProfit" class="px-4 py-2.5 text-right font-semibold text-emerald-600">
                  {{ formatRupiah(row.gross_profit ?? 0) }}
                </td>
                <td v-if="canProfit" class="px-4 py-2.5 text-right">{{ (row.gross_margin_pct ?? 0).toFixed(1) }}%</td>
              </tr>
            </tbody>
          </table>
        </CardContent>
      </Card>
    </template>
  </div>
</template>
