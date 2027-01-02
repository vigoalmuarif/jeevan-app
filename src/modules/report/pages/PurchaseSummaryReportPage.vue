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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DateRangePicker } from '@/components/ui/date-picker'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import {
  Download01Icon,
  File01Icon,
  RefreshIcon,
  Search01Icon,
  ShoppingBag02Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { extractApiError, formatRupiah } from '@/modules/sales/utils/format'
import { phase2ReportService } from '../services/phase2-report.service'
import type { PurchaseSummaryReport } from '../types/phase2-report.types'
import { buildReportDatePresets, getCurrentMonthRange } from '../utils/report-date'

const initRange = getCurrentMonthRange()
const dateFrom = ref<string | undefined>(initRange.from)
const dateTo = ref<string | undefined>(initRange.to)
const branchFilter = ref<string>('all')
const supplierFilter = ref<string>('all')
const searchQuery = ref('')
const activeTab = ref<'supplier' | 'product'>('supplier')
const datePresets = buildReportDatePresets()

const loading = ref(false)
const exporting = ref<'xlsx' | 'pdf' | null>(null)
const errorMessage = ref<string | null>(null)
const report = ref<PurchaseSummaryReport | null>(null)

const branches = computed(() => report.value?.branches ?? [])
const suppliers = computed(() => report.value?.suppliers ?? [])

function buildFilters() {
  return {
    date_from: dateFrom.value,
    date_to: dateTo.value,
    branch_id: branchFilter.value !== 'all' ? Number(branchFilter.value) : null,
    supplier_id: supplierFilter.value !== 'all' ? Number(supplierFilter.value) : null,
    search: searchQuery.value.trim() || undefined,
  }
}

async function fetchReport() {
  loading.value = true
  errorMessage.value = null
  try {
    report.value = await phase2ReportService.getPurchaseSummary(buildFilters())
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Gagal memuat laporan rekap pembelian.')
    toast.error(errorMessage.value)
  } finally {
    loading.value = false
  }
}

async function handleExport(format: 'xlsx' | 'pdf') {
  exporting.value = format
  try {
    await phase2ReportService.exportPurchaseSummary(format, buildFilters())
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

watch([dateFrom, dateTo, branchFilter, supplierFilter], () => {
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
          <HugeiconsIcon :icon="ShoppingBag02Icon" class="size-5" aria-hidden="true" />
        </div>
        <div>
          <h1 class="text-xl font-semibold tracking-tight sm:text-2xl">Rekap Pembelian Supplier &amp; Produk</h1>
          <p class="text-sm text-muted-foreground">
            Ringkasan faktur pembelian, retur pembelian, status pelunasan, dan rentang harga beli per supplier serta produk.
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
          <SelectTrigger class="w-full sm:w-48">
            <SelectValue placeholder="Semua Cabang" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Cabang</SelectItem>
            <SelectItem v-for="b in branches" :key="b.id" :value="String(b.id)">
              {{ b.name }}
            </SelectItem>
          </SelectContent>
        </Select>

        <Select v-if="suppliers.length > 0" v-model="supplierFilter">
          <SelectTrigger class="w-full sm:w-52">
            <SelectValue placeholder="Semua Supplier" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Supplier</SelectItem>
            <SelectItem v-for="s in suppliers" :key="s.id" :value="String(s.id)">
              {{ s.name }}
            </SelectItem>
          </SelectContent>
        </Select>

        <div class="relative w-full sm:w-56 sm:ml-auto">
          <HugeiconsIcon
            :icon="Search01Icon"
            :size="15"
            class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <Input v-model="searchQuery" placeholder="Cari supplier, produk, SKU..." class="pl-8" />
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
            <CardDescription>Pembelian Bersih</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums">
              {{ formatRupiah(report.summary.net_purchase) }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            Kotor: {{ formatRupiah(report.summary.gross_purchase) }}
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="pb-2">
            <CardDescription>Retur Pembelian</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums text-amber-600">
              {{ formatRupiah(report.summary.return_total) }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            {{ report.summary.invoice_count }} faktur &bull; {{ report.summary.supplier_count }} supplier
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="pb-2">
            <CardDescription>Sudah Dibayar</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums text-emerald-600">
              {{ formatRupiah(report.summary.paid_total) }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            Pajak Masukan: {{ formatRupiah(report.summary.tax_total) }}
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="pb-2">
            <CardDescription>Sisa Hutang Periode</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums text-destructive">
              {{ formatRupiah(report.summary.outstanding_balance) }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            Tagihan belum lunas pada periode terpilih
          </CardContent>
        </Card>
      </div>

      <!-- Tabs: Per Supplier vs Per Produk -->
      <Tabs v-model="activeTab" class="space-y-4">
        <TabsList>
          <TabsTrigger value="supplier">Per Supplier ({{ report.by_supplier.length }})</TabsTrigger>
          <TabsTrigger value="product">Per Produk ({{ report.by_product.length }})</TabsTrigger>
        </TabsList>

        <TabsContent value="supplier">
          <Card>
            <CardContent class="p-0 overflow-x-auto">
              <table class="w-full text-sm">
                <thead>
                  <tr class="border-b bg-muted/40 text-xs text-muted-foreground">
                    <th class="px-4 py-3 text-left font-medium">Supplier</th>
                    <th class="px-4 py-3 text-right font-medium">Faktur</th>
                    <th class="px-4 py-3 text-right font-medium">Kotor</th>
                    <th class="px-4 py-3 text-right font-medium">Retur</th>
                    <th class="px-4 py-3 text-right font-medium">Bersih</th>
                    <th class="px-4 py-3 text-right font-medium">Dibayar</th>
                    <th class="px-4 py-3 text-right font-medium">Sisa Hutang</th>
                    <th class="px-4 py-3 text-right font-medium">Porsi</th>
                  </tr>
                </thead>
                <tbody class="divide-y tabular-nums">
                  <tr v-if="report.by_supplier.length === 0">
                    <td colspan="8" class="px-4 py-10 text-center text-muted-foreground">Tidak ada faktur pembelian pada periode ini.</td>
                  </tr>
                  <tr v-for="s in report.by_supplier" :key="s.supplier_id" class="hover:bg-muted/30">
                    <td class="px-4 py-2.5 font-medium">{{ s.supplier_name }}</td>
                    <td class="px-4 py-2.5 text-right">{{ s.invoice_count }}</td>
                    <td class="px-4 py-2.5 text-right">{{ formatRupiah(s.gross_purchase) }}</td>
                    <td class="px-4 py-2.5 text-right text-amber-600">{{ formatRupiah(s.return_total) }}</td>
                    <td class="px-4 py-2.5 text-right font-semibold">{{ formatRupiah(s.net_purchase) }}</td>
                    <td class="px-4 py-2.5 text-right text-emerald-600">{{ formatRupiah(s.paid_total) }}</td>
                    <td class="px-4 py-2.5 text-right text-destructive">{{ formatRupiah(s.outstanding_balance) }}</td>
                    <td class="px-4 py-2.5 text-right">{{ s.share_pct.toFixed(1) }}%</td>
                  </tr>
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="product">
          <Card>
            <CardContent class="p-0 overflow-x-auto">
              <table class="w-full text-sm">
                <thead>
                  <tr class="border-b bg-muted/40 text-xs text-muted-foreground">
                    <th class="px-4 py-3 text-left font-medium">Produk</th>
                    <th class="px-4 py-3 text-right font-medium">Faktur</th>
                    <th class="px-4 py-3 text-right font-medium">Qty Dibeli</th>
                    <th class="px-4 py-3 text-right font-medium">Harga Rata-rata</th>
                    <th class="px-4 py-3 text-right font-medium">Min – Max Harga</th>
                    <th class="px-4 py-3 text-right font-medium">Total Pembelian</th>
                    <th class="px-4 py-3 text-right font-medium">Porsi</th>
                  </tr>
                </thead>
                <tbody class="divide-y tabular-nums">
                  <tr v-if="report.by_product.length === 0">
                    <td colspan="7" class="px-4 py-10 text-center text-muted-foreground">Tidak ada item pembelian pada periode ini.</td>
                  </tr>
                  <tr v-for="p in report.by_product" :key="`${p.product_variant_id}-${p.product_name}`" class="hover:bg-muted/30">
                    <td class="px-4 py-2.5">
                      <div class="font-medium">{{ p.product_name }}</div>
                      <div v-if="p.sku" class="text-xs text-muted-foreground">{{ p.sku }}</div>
                    </td>
                    <td class="px-4 py-2.5 text-right">{{ p.invoice_count }}</td>
                    <td class="px-4 py-2.5 text-right">{{ p.qty_purchased.toLocaleString('id-ID') }}</td>
                    <td class="px-4 py-2.5 text-right">{{ formatRupiah(p.avg_unit_price) }}</td>
                    <td class="px-4 py-2.5 text-right text-xs text-muted-foreground whitespace-nowrap">
                      {{ formatRupiah(p.min_unit_price) }} – {{ formatRupiah(p.max_unit_price) }}
                    </td>
                    <td class="px-4 py-2.5 text-right font-semibold">{{ formatRupiah(p.total_amount) }}</td>
                    <td class="px-4 py-2.5 text-right">{{ p.share_pct.toFixed(1) }}%</td>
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
