<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DateRangePicker } from '@/components/ui/date-picker'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import {
  Download01Icon,
  File01Icon,
  RefreshIcon,
  Search01Icon,
  WarehouseIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { extractApiError, formatRupiah } from '@/modules/sales/utils/format'
import { phase2ReportService } from '../services/phase2-report.service'
import type { InventoryValuationReport } from '../types/phase2-report.types'
import { buildReportDatePresets, getCurrentMonthRange } from '../utils/report-date'

const initRange = getCurrentMonthRange()
const dateFrom = ref<string | undefined>(initRange.from)
const dateTo = ref<string | undefined>(initRange.to)
const warehouseFilter = ref<string>('all')
const deadStockDays = ref<string>('30')
const searchQuery = ref('')
const activeTab = ref<'dead_stock' | 'all_items' | 'losses'>('dead_stock')
const datePresets = buildReportDatePresets()

const loading = ref(false)
const exporting = ref<'xlsx' | 'pdf' | null>(null)
const errorMessage = ref<string | null>(null)
const report = ref<InventoryValuationReport | null>(null)

const warehouses = computed(() => report.value?.warehouses ?? [])
const canVal = computed(() => Boolean(report.value?.can_view_value))

function buildFilters() {
  return {
    warehouse_id: warehouseFilter.value !== 'all' ? Number(warehouseFilter.value) : null,
    dead_stock_days: Number(deadStockDays.value),
    date_from: dateFrom.value,
    date_to: dateTo.value,
    search: searchQuery.value.trim() || undefined,
  }
}

async function fetchReport() {
  loading.value = true
  errorMessage.value = null
  try {
    report.value = await phase2ReportService.getInventoryValuation(buildFilters())
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Gagal memuat laporan valuasi persediaan & stok mati.')
    toast.error(errorMessage.value)
  } finally {
    loading.value = false
  }
}

async function handleExport(format: 'xlsx' | 'pdf') {
  exporting.value = format
  try {
    await phase2ReportService.exportInventoryValuation(format, buildFilters())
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

watch([dateFrom, dateTo, warehouseFilter, deadStockDays], () => {
  fetchReport()
})

onMounted(() => {
  fetchReport()
})
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div class="flex items-start gap-3.5">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary/10 text-primary shadow-2xs">
          <HugeiconsIcon :icon="WarehouseIcon" class="size-5" aria-hidden="true" />
        </div>
        <div>
          <h1 class="text-xl font-semibold tracking-tight sm:text-2xl">Valuasi Persediaan &amp; Stok Mati</h1>
          <p class="text-sm text-muted-foreground">
            Nilai aset persediaan per gudang/outlet &amp; kategori, deteksi stok mengendap (dead stock), dan ringkasan stock loss.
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
        <Select v-if="warehouses.length > 1" v-model="warehouseFilter">
          <SelectTrigger class="w-full sm:w-52">
            <SelectValue placeholder="Semua Gudang & Outlet" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Gudang &amp; Outlet</SelectItem>
            <SelectItem v-for="w in warehouses" :key="w.id" :value="String(w.id)">
              {{ w.name }}
            </SelectItem>
          </SelectContent>
        </Select>

        <Select v-model="deadStockDays">
          <SelectTrigger class="w-full sm:w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="30">Stok Mati &ge; 30 Hari</SelectItem>
            <SelectItem value="60">Stok Mati &ge; 60 Hari</SelectItem>
            <SelectItem value="90">Stok Mati &ge; 90 Hari</SelectItem>
            <SelectItem value="180">Stok Mati &ge; 180 Hari</SelectItem>
          </SelectContent>
        </Select>

        <DateRangePicker
          v-model:date-from="dateFrom"
          v-model:date-to="dateTo"
          :presets="datePresets"
          placeholder="Periode Stock Loss"
          class="w-full sm:w-[250px]"
        />

        <div class="relative w-full sm:w-56 sm:ml-auto">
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
            <CardDescription>Total SKU Aktif</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums">
              {{ report.summary.total_sku_count.toLocaleString('id-ID') }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            Total Qty: {{ report.summary.total_quantity.toLocaleString('id-ID') }}
          </CardContent>
        </Card>

        <Card v-if="canVal">
          <CardHeader class="pb-2">
            <CardDescription>Total Nilai Aset Persediaan</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums">
              {{ formatRupiah(report.summary.total_valuation ?? 0) }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            Berdasarkan moving average cost saat ini
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="pb-2">
            <CardDescription>Stok Mati (&ge; {{ report.filters.dead_stock_days }} Hari)</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums text-amber-600">
              {{ report.summary.dead_stock_sku_count.toLocaleString('id-ID') }} SKU
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            {{ canVal ? `Nilai mengendap: ${formatRupiah(report.summary.dead_stock_value ?? 0)}` : 'Tanpa transaksi penjualan keluar' }}
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="pb-2">
            <CardDescription>Stock Loss (Periode Terpilih)</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums text-destructive">
              {{ canVal ? formatRupiah(report.summary.stock_loss_value ?? 0) : `${report.summary.stock_loss_qty.toLocaleString('id-ID')} qty` }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            Opname (-), kedaluwarsa &amp; penyesuaian keluar
          </CardContent>
        </Card>
      </div>

      <!-- Location & Category Valuation -->
      <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle class="text-base">Valuasi per Gudang &amp; Outlet</CardTitle>
          </CardHeader>
          <CardContent class="space-y-3">
            <p v-if="report.by_warehouse.length === 0" class="text-sm text-muted-foreground py-6 text-center">
              Belum ada stok aktif.
            </p>
            <div v-for="w in report.by_warehouse" :key="w.warehouse_id" class="space-y-1">
              <div class="flex items-center justify-between text-xs">
                <span class="font-medium">{{ w.warehouse_name }} ({{ w.sku_count }} SKU)</span>
                <span class="tabular-nums text-muted-foreground">
                  <strong class="text-foreground">{{ canVal ? formatRupiah(w.total_valuation ?? 0) : `${w.total_quantity.toLocaleString('id-ID')} qty` }}</strong>
                  <span v-if="canVal"> ({{ w.share_pct.toFixed(1) }}%)</span>
                </span>
              </div>
              <div class="h-2 w-full rounded-full bg-muted overflow-hidden">
                <div class="h-full rounded-full bg-primary" :style="{ width: `${Math.max(2, w.share_pct)}%` }" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle class="text-base">Valuasi per Kategori</CardTitle>
          </CardHeader>
          <CardContent class="space-y-3">
            <p v-if="report.by_category.length === 0" class="text-sm text-muted-foreground py-6 text-center">
              Belum ada stok aktif.
            </p>
            <div v-for="c in report.by_category" :key="c.category_id" class="space-y-1">
              <div class="flex items-center justify-between text-xs">
                <span class="font-medium">{{ c.category_name }} ({{ c.sku_count }} SKU)</span>
                <span class="tabular-nums text-muted-foreground">
                  <strong class="text-foreground">{{ canVal ? formatRupiah(c.total_valuation ?? 0) : `${c.total_quantity.toLocaleString('id-ID')} qty` }}</strong>
                  <span v-if="canVal"> ({{ c.share_pct.toFixed(1) }}%)</span>
                </span>
              </div>
              <div class="h-2 w-full rounded-full bg-muted overflow-hidden">
                <div class="h-full rounded-full bg-emerald-600" :style="{ width: `${Math.max(2, c.share_pct)}%` }" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <!-- Detail Tabs -->
      <Tabs v-model="activeTab" class="space-y-4">
        <TabsList>
          <TabsTrigger value="dead_stock">Stok Mati ({{ report.dead_stocks.length }})</TabsTrigger>
          <TabsTrigger value="all_items">Semua Stok Aktif ({{ report.items.length }})</TabsTrigger>
          <TabsTrigger value="losses">Rincian Stock Loss ({{ report.stock_losses.length }})</TabsTrigger>
        </TabsList>

        <TabsContent value="dead_stock">
          <Card>
            <CardContent class="p-0 overflow-x-auto">
              <table class="w-full text-sm">
                <thead>
                  <tr class="border-b bg-muted/40 text-xs text-muted-foreground">
                    <th class="px-4 py-3 text-left font-medium">Produk</th>
                    <th class="px-4 py-3 text-left font-medium">Kategori</th>
                    <th class="px-4 py-3 text-left font-medium">Lokasi</th>
                    <th class="px-4 py-3 text-right font-medium">Qty</th>
                    <th v-if="canVal" class="px-4 py-3 text-right font-medium">Avg Cost</th>
                    <th v-if="canVal" class="px-4 py-3 text-right font-medium">Nilai Mengendap</th>
                    <th class="px-4 py-3 text-left font-medium">Mutasi Terakhir</th>
                  </tr>
                </thead>
                <tbody class="divide-y tabular-nums">
                  <tr v-if="report.dead_stocks.length === 0">
                    <td :colspan="canVal ? 7 : 5" class="px-4 py-10 text-center text-muted-foreground">
                      Tidak ada stok mati untuk kriteria &ge; {{ report.filters.dead_stock_days }} hari.
                    </td>
                  </tr>
                  <tr v-for="d in report.dead_stocks" :key="`${d.warehouse_id}-${d.product_variant_id}`" class="hover:bg-muted/30">
                    <td class="px-4 py-2.5">
                      <div class="font-medium">{{ d.product_name }}</div>
                      <div v-if="d.sku" class="text-xs text-muted-foreground">{{ d.sku }}</div>
                    </td>
                    <td class="px-4 py-2.5 text-muted-foreground">{{ d.category_name }}</td>
                    <td class="px-4 py-2.5">{{ d.warehouse_name }}</td>
                    <td class="px-4 py-2.5 text-right">{{ d.quantity.toLocaleString('id-ID') }}</td>
                    <td v-if="canVal" class="px-4 py-2.5 text-right">{{ formatRupiah(d.avg_cost ?? 0) }}</td>
                    <td v-if="canVal" class="px-4 py-2.5 text-right font-semibold text-amber-600">{{ formatRupiah(d.stock_value ?? 0) }}</td>
                    <td class="px-4 py-2.5 text-xs text-muted-foreground">{{ d.last_mutated_at ?? '—' }}</td>
                  </tr>
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="all_items">
          <Card>
            <CardContent class="p-0 overflow-x-auto">
              <table class="w-full text-sm">
                <thead>
                  <tr class="border-b bg-muted/40 text-xs text-muted-foreground">
                    <th class="px-4 py-3 text-left font-medium">Produk</th>
                    <th class="px-4 py-3 text-left font-medium">Lokasi</th>
                    <th class="px-4 py-3 text-left font-medium">Status</th>
                    <th class="px-4 py-3 text-right font-medium">Qty</th>
                    <th v-if="canVal" class="px-4 py-3 text-right font-medium">Avg Cost</th>
                    <th v-if="canVal" class="px-4 py-3 text-right font-medium">Nilai Aset</th>
                  </tr>
                </thead>
                <tbody class="divide-y tabular-nums">
                  <tr v-if="report.items.length === 0">
                    <td :colspan="canVal ? 6 : 4" class="px-4 py-10 text-center text-muted-foreground">Tidak ada stok aktif.</td>
                  </tr>
                  <tr v-for="item in report.items" :key="`${item.warehouse_id}-${item.product_variant_id}`" class="hover:bg-muted/30">
                    <td class="px-4 py-2.5">
                      <div class="font-medium">{{ item.product_name }}</div>
                      <div v-if="item.sku" class="text-xs text-muted-foreground">{{ item.sku }} &bull; {{ item.category_name }}</div>
                    </td>
                    <td class="px-4 py-2.5">{{ item.warehouse_name }}</td>
                    <td class="px-4 py-2.5">
                      <Badge :variant="item.is_dead_stock ? 'destructive' : 'outline'">
                        {{ item.is_dead_stock ? 'Stok Mati' : 'Aktif' }}
                      </Badge>
                    </td>
                    <td class="px-4 py-2.5 text-right">{{ item.quantity.toLocaleString('id-ID') }}</td>
                    <td v-if="canVal" class="px-4 py-2.5 text-right">{{ formatRupiah(item.avg_cost ?? 0) }}</td>
                    <td v-if="canVal" class="px-4 py-2.5 text-right font-semibold">{{ formatRupiah(item.stock_value ?? 0) }}</td>
                  </tr>
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="losses">
          <Card>
            <CardContent class="p-0 overflow-x-auto">
              <table class="w-full text-sm">
                <thead>
                  <tr class="border-b bg-muted/40 text-xs text-muted-foreground">
                    <th class="px-4 py-3 text-left font-medium">Jenis Penyusutan / Stock Loss</th>
                    <th class="px-4 py-3 text-right font-medium">Kejadian</th>
                    <th class="px-4 py-3 text-right font-medium">Total Qty Hilang</th>
                    <th v-if="canVal" class="px-4 py-3 text-right font-medium">Total Nilai Kerugian</th>
                  </tr>
                </thead>
                <tbody class="divide-y tabular-nums">
                  <tr v-if="report.stock_losses.length === 0">
                    <td :colspan="canVal ? 4 : 3" class="px-4 py-10 text-center text-muted-foreground">
                      Tidak ada catatan stock loss pada periode {{ report.period.date_from }} s/d {{ report.period.date_to }}.
                    </td>
                  </tr>
                  <tr v-for="l in report.stock_losses" :key="l.mutation_type" class="hover:bg-muted/30">
                    <td class="px-4 py-2.5 font-medium">{{ l.label }}</td>
                    <td class="px-4 py-2.5 text-right">{{ l.event_count.toLocaleString('id-ID') }}</td>
                    <td class="px-4 py-2.5 text-right">{{ l.loss_qty.toLocaleString('id-ID') }}</td>
                    <td v-if="canVal" class="px-4 py-2.5 text-right font-semibold text-destructive">{{ formatRupiah(l.loss_value ?? 0) }}</td>
                  </tr>
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </template>
  </div>
</template>
