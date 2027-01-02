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
  DiscountTag02Icon,
  Download01Icon,
  File01Icon,
  RefreshIcon,
  Search01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { extractApiError, formatRupiah } from '@/modules/sales/utils/format'
import { phase2ReportService } from '../services/phase2-report.service'
import type { DiscountReport } from '../types/phase2-report.types'
import { buildReportDatePresets, getCurrentMonthRange } from '../utils/report-date'

const initRange = getCurrentMonthRange()
const dateFrom = ref<string | undefined>(initRange.from)
const dateTo = ref<string | undefined>(initRange.to)
const branchFilter = ref<string>('all')
const sourceFilter = ref<string>('all')
const searchQuery = ref('')
const activeTab = ref<'summary' | 'logs'>('summary')
const datePresets = buildReportDatePresets()

const loading = ref(false)
const exporting = ref<'xlsx' | 'pdf' | null>(null)
const errorMessage = ref<string | null>(null)
const report = ref<DiscountReport | null>(null)

const branches = computed(() => report.value?.branches ?? [])

function buildFilters() {
  return {
    date_from: dateFrom.value,
    date_to: dateTo.value,
    branch_id: branchFilter.value !== 'all' ? Number(branchFilter.value) : null,
    source_type: sourceFilter.value !== 'all' ? sourceFilter.value : null,
    search: searchQuery.value.trim() || undefined,
  }
}

async function fetchReport() {
  loading.value = true
  errorMessage.value = null
  try {
    report.value = await phase2ReportService.getDiscounts(buildFilters())
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Gagal memuat laporan diskon, promo & voucher.')
    toast.error(errorMessage.value)
  } finally {
    loading.value = false
  }
}

async function handleExport(format: 'xlsx' | 'pdf') {
  exporting.value = format
  try {
    await phase2ReportService.exportDiscounts(format, buildFilters())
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

watch([dateFrom, dateTo, branchFilter, sourceFilter], () => {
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
          <HugeiconsIcon :icon="DiscountTag02Icon" class="size-5" aria-hidden="true" />
        </div>
        <div>
          <h1 class="text-xl font-semibold tracking-tight sm:text-2xl">Laporan Diskon, Promo &amp; Voucher</h1>
          <p class="text-sm text-muted-foreground">
            Audit seluruh potongan transaksi, efektivitas promo/voucher, otorisasi PIN supervisor, dan alasan override.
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

        <Select v-model="sourceFilter">
          <SelectTrigger class="w-full sm:w-48">
            <SelectValue placeholder="Semua Sumber" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Sumber</SelectItem>
            <SelectItem value="manual_ad_hoc">Diskon Manual</SelectItem>
            <SelectItem value="manual_preset">Preset Diskon</SelectItem>
            <SelectItem value="promotion">Promo Otomatis</SelectItem>
            <SelectItem value="voucher">Voucher / Kupon</SelectItem>
            <SelectItem value="bundle">Paket / Combo</SelectItem>
          </SelectContent>
        </Select>

        <div class="relative w-full sm:w-60 sm:ml-auto">
          <HugeiconsIcon
            :icon="Search01Icon"
            :size="15"
            class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <Input v-model="searchQuery" placeholder="Cari promo, kode, kasir, nota..." class="pl-8" />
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
            <CardDescription>Total Potongan</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums text-amber-600">
              {{ formatRupiah(report.summary.total_discount_amount) }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            {{ report.summary.discount_to_sales_pct.toFixed(1) }}% dari penjualan sebelum diskon
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="pb-2">
            <CardDescription>Diskon Manual &amp; Preset</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums">
              {{ formatRupiah(report.summary.manual_discount_amount) }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            Otorisasi PIN Supervisor: {{ report.summary.pin_authorized_count }} kali
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="pb-2">
            <CardDescription>Promo Otomatis &amp; Voucher</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums">
              {{ formatRupiah(report.summary.promo_voucher_amount) }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            {{ report.summary.total_usages.toLocaleString('id-ID') }} pemakaian potongan
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="pb-2">
            <CardDescription>Transaksi Terdampak</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums">
              {{ report.summary.affected_transactions.toLocaleString('id-ID') }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            Nota selesai yang mendapat potongan
          </CardContent>
        </Card>
      </div>

      <!-- Source Distribution -->
      <Card v-if="report.by_source.length > 0">
        <CardHeader>
          <CardTitle class="text-base">Proporsi Sumber Potongan</CardTitle>
        </CardHeader>
        <CardContent class="space-y-3">
          <div v-for="s in report.by_source" :key="s.source_type" class="space-y-1">
            <div class="flex items-center justify-between text-xs">
              <span class="font-medium">{{ s.label }} ({{ s.usage_count }}x)</span>
              <span class="tabular-nums text-muted-foreground">
                <strong class="text-foreground">{{ formatRupiah(s.discount_amount) }}</strong> ({{ s.share_pct.toFixed(1) }}%)
              </span>
            </div>
            <div class="h-2 w-full rounded-full bg-muted overflow-hidden">
              <div class="h-full rounded-full bg-amber-500" :style="{ width: `${Math.max(2, s.share_pct)}%` }" />
            </div>
          </div>
        </CardContent>
      </Card>

      <!-- Tabs: Ringkasan vs Log Audit -->
      <Tabs v-model="activeTab" class="space-y-4">
        <TabsList>
          <TabsTrigger value="summary">Ringkasan per Promo / Diskon ({{ report.by_name.length }})</TabsTrigger>
          <TabsTrigger value="logs">Log Audit Detail ({{ report.logs.length }})</TabsTrigger>
        </TabsList>

        <TabsContent value="summary">
          <Card>
            <CardContent class="p-0 overflow-x-auto">
              <table class="w-full text-sm">
                <thead>
                  <tr class="border-b bg-muted/40 text-xs text-muted-foreground">
                    <th class="px-4 py-3 text-left font-medium">Sumber</th>
                    <th class="px-4 py-3 text-left font-medium">Nama Diskon / Promo</th>
                    <th class="px-4 py-3 text-left font-medium">Kode</th>
                    <th class="px-4 py-3 text-right font-medium">Pemakaian</th>
                    <th class="px-4 py-3 text-right font-medium">Transaksi</th>
                    <th class="px-4 py-3 text-right font-medium">Total Potongan</th>
                    <th class="px-4 py-3 text-right font-medium">Porsi</th>
                  </tr>
                </thead>
                <tbody class="divide-y tabular-nums">
                  <tr v-if="report.by_name.length === 0">
                    <td colspan="7" class="px-4 py-10 text-center text-muted-foreground">Tidak ada data diskon pada periode ini.</td>
                  </tr>
                  <tr v-for="row in report.by_name" :key="`${row.source_type}-${row.name}-${row.source_code}`" class="hover:bg-muted/30">
                    <td class="px-4 py-2.5"><Badge variant="outline">{{ row.source_label }}</Badge></td>
                    <td class="px-4 py-2.5 font-medium">{{ row.name }}</td>
                    <td class="px-4 py-2.5 text-muted-foreground">{{ row.source_code || '—' }}</td>
                    <td class="px-4 py-2.5 text-right">{{ row.usage_count.toLocaleString('id-ID') }}</td>
                    <td class="px-4 py-2.5 text-right">{{ row.tx_count.toLocaleString('id-ID') }}</td>
                    <td class="px-4 py-2.5 text-right font-semibold text-amber-600">{{ formatRupiah(row.discount_amount) }}</td>
                    <td class="px-4 py-2.5 text-right">{{ row.share_pct.toFixed(1) }}%</td>
                  </tr>
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="logs">
          <Card>
            <CardContent class="p-0 overflow-x-auto">
              <table class="w-full text-sm">
                <thead>
                  <tr class="border-b bg-muted/40 text-xs text-muted-foreground">
                    <th class="px-4 py-3 text-left font-medium">Waktu</th>
                    <th class="px-4 py-3 text-left font-medium">No. Nota</th>
                    <th class="px-4 py-3 text-left font-medium">Sumber &amp; Nama</th>
                    <th class="px-4 py-3 text-right font-medium">Potongan</th>
                    <th class="px-4 py-3 text-left font-medium">Kasir</th>
                    <th class="px-4 py-3 text-left font-medium">Otorisasi PIN</th>
                    <th class="px-4 py-3 text-left font-medium">Alasan</th>
                  </tr>
                </thead>
                <tbody class="divide-y tabular-nums">
                  <tr v-if="report.logs.length === 0">
                    <td colspan="7" class="px-4 py-10 text-center text-muted-foreground">Tidak ada log audit pada periode ini.</td>
                  </tr>
                  <tr v-for="log in report.logs" :key="log.id" class="hover:bg-muted/30">
                    <td class="px-4 py-2.5 whitespace-nowrap text-muted-foreground">{{ log.sold_at }}</td>
                    <td class="px-4 py-2.5 font-medium whitespace-nowrap">{{ log.transaction_number }}</td>
                    <td class="px-4 py-2.5">
                      <div class="font-medium">{{ log.name }}</div>
                      <div class="text-xs text-muted-foreground">{{ log.source_label }}<span v-if="log.source_code"> &bull; {{ log.source_code }}</span></div>
                    </td>
                    <td class="px-4 py-2.5 text-right font-semibold text-amber-600">{{ formatRupiah(log.discount_amount) }}</td>
                    <td class="px-4 py-2.5">{{ log.cashier_name }}</td>
                    <td class="px-4 py-2.5">
                      <Badge v-if="log.authorizer_name" variant="secondary">{{ log.authorizer_name }}</Badge>
                      <span v-else class="text-muted-foreground">—</span>
                    </td>
                    <td class="px-4 py-2.5 text-xs text-muted-foreground">
                      {{ [log.reason_label, log.reason_note].filter(Boolean).join(' — ') || '—' }}
                    </td>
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
