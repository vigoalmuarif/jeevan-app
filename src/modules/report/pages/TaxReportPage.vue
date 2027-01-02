<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { DateRangePicker } from '@/components/ui/date-picker'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import {
  Download01Icon,
  File01Icon,
  ReceiptDollarIcon,
  RefreshIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { extractApiError, formatRupiah } from '@/modules/sales/utils/format'
import { salesReportService } from '../services/sales-report.service'
import type { TaxReport } from '../types/sales-report.types'
import { buildReportDatePresets, getCurrentMonthRange } from '../utils/report-date'

const initRange = getCurrentMonthRange()
const dateFrom = ref<string | undefined>(initRange.from)
const dateTo = ref<string | undefined>(initRange.to)
const branchFilter = ref<string>('all')
const datePresets = buildReportDatePresets()

const loading = ref(false)
const exporting = ref<'xlsx' | 'pdf' | null>(null)
const errorMessage = ref<string | null>(null)
const report = ref<TaxReport | null>(null)

const branches = computed(() => report.value?.branches ?? [])

function buildFilters() {
  return {
    date_from: dateFrom.value,
    date_to: dateTo.value,
    branch_id: branchFilter.value !== 'all' ? Number(branchFilter.value) : null,
  }
}

async function fetchReport() {
  loading.value = true
  errorMessage.value = null
  try {
    report.value = await salesReportService.getTaxes(buildFilters())
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Gagal memuat laporan pajak & service charge.')
    toast.error(errorMessage.value)
  } finally {
    loading.value = false
  }
}

async function handleExport(format: 'xlsx' | 'pdf') {
  exporting.value = format
  try {
    await salesReportService.exportReport('taxes', format, buildFilters())
    toast.success(`Laporan berhasil diekspor ke ${format.toUpperCase()}.`)
  } catch (err) {
    toast.error(extractApiError(err, `Gagal mengekspor laporan ke ${format.toUpperCase()}.`))
  } finally {
    exporting.value = null
  }
}

watch([dateFrom, dateTo, branchFilter], () => {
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
          <HugeiconsIcon :icon="ReceiptDollarIcon" class="size-5" aria-hidden="true" />
        </div>
        <div>
          <h1 class="text-xl font-semibold tracking-tight sm:text-2xl">Laporan Pajak &amp; Service Charge</h1>
          <p class="text-sm text-muted-foreground">
            Rekap DPP, PPN/PB1 terkumpul per tarif, koreksi pajak retur penjualan, dan service charge.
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
            <CardDescription>DPP (Dasar Pengenaan Pajak)</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums">
              {{ formatRupiah(report.summary.taxable_base) }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            Bebas Pajak: {{ formatRupiah(report.summary.non_taxable_sales) }}
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="pb-2">
            <CardDescription>Pajak Terkumpul</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums">
              {{ formatRupiah(report.summary.tax_collected) }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-destructive">
            Koreksi Retur: -{{ formatRupiah(report.summary.return_tax_reversed) }}
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="pb-2">
            <CardDescription>Pajak Bersih Disetor</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums text-primary">
              {{ formatRupiah(report.summary.net_tax_payable) }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            Dari {{ report.summary.transaction_count.toLocaleString('id-ID') }} transaksi selesai
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="pb-2">
            <CardDescription>Service Charge</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums">
              {{ formatRupiah(report.summary.service_charge_total) }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            Penjualan Inkl. Pajak: {{ formatRupiah(report.summary.gross_sales_incl_tax) }}
          </CardContent>
        </Card>
      </div>

      <!-- By Tax Rate -->
      <Card>
        <CardHeader>
          <CardTitle class="text-base">Rekap per Tarif Pajak</CardTitle>
        </CardHeader>
        <CardContent class="p-0 overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b bg-muted/40 text-xs text-muted-foreground">
                <th class="px-4 py-3 text-left font-medium">Tarif Pajak</th>
                <th class="px-4 py-3 text-right font-medium">Baris Item</th>
                <th class="px-4 py-3 text-right font-medium">DPP / Dasar Pajak</th>
                <th class="px-4 py-3 text-right font-medium">Total Pajak</th>
              </tr>
            </thead>
            <tbody class="divide-y tabular-nums">
              <tr v-if="report.by_rate.length === 0">
                <td colspan="4" class="px-4 py-10 text-center text-muted-foreground">Tidak ada data tarif pajak.</td>
              </tr>
              <tr v-for="r in report.by_rate" :key="r.tax_rate" class="hover:bg-muted/30">
                <td class="px-4 py-2.5 font-medium">{{ r.label }}</td>
                <td class="px-4 py-2.5 text-right">{{ r.line_count.toLocaleString('id-ID') }}</td>
                <td class="px-4 py-2.5 text-right">{{ formatRupiah(r.taxable_base) }}</td>
                <td class="px-4 py-2.5 text-right font-semibold">{{ formatRupiah(r.tax_amount) }}</td>
              </tr>
            </tbody>
          </table>
        </CardContent>
      </Card>

      <!-- Daily Tax Table -->
      <Card>
        <CardHeader>
          <CardTitle class="text-base">Rincian Pajak Harian</CardTitle>
        </CardHeader>
        <CardContent class="p-0 overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b bg-muted/40 text-xs text-muted-foreground">
                <th class="px-4 py-3 text-left font-medium">Tanggal</th>
                <th class="px-4 py-3 text-right font-medium">Trx</th>
                <th class="px-4 py-3 text-right font-medium">DPP</th>
                <th class="px-4 py-3 text-right font-medium">Pajak Terkumpul</th>
                <th class="px-4 py-3 text-right font-medium">Koreksi Retur</th>
                <th class="px-4 py-3 text-right font-medium">Pajak Bersih</th>
                <th class="px-4 py-3 text-right font-medium">Service Charge</th>
              </tr>
            </thead>
            <tbody class="divide-y tabular-nums">
              <tr v-if="report.daily.length === 0">
                <td colspan="7" class="px-4 py-10 text-center text-muted-foreground">Tidak ada transaksi pada periode ini.</td>
              </tr>
              <tr v-for="d in report.daily" :key="d.date" class="hover:bg-muted/30">
                <td class="px-4 py-2.5 font-medium">{{ d.date }}</td>
                <td class="px-4 py-2.5 text-right">{{ d.tx_count.toLocaleString('id-ID') }}</td>
                <td class="px-4 py-2.5 text-right">{{ formatRupiah(d.taxable_base) }}</td>
                <td class="px-4 py-2.5 text-right">{{ formatRupiah(d.tax_collected) }}</td>
                <td class="px-4 py-2.5 text-right text-destructive">{{ formatRupiah(d.return_tax_reversed) }}</td>
                <td class="px-4 py-2.5 text-right font-semibold">{{ formatRupiah(d.net_tax_payable) }}</td>
                <td class="px-4 py-2.5 text-right">{{ formatRupiah(d.service_charge_amount) }}</td>
              </tr>
            </tbody>
            <tfoot v-if="report.daily.length > 0" class="border-t bg-muted/50 font-semibold tabular-nums">
              <tr>
                <td class="px-4 py-3">TOTAL</td>
                <td class="px-4 py-3 text-right">{{ report.summary.transaction_count.toLocaleString('id-ID') }}</td>
                <td class="px-4 py-3 text-right">{{ formatRupiah(report.summary.taxable_base) }}</td>
                <td class="px-4 py-3 text-right">{{ formatRupiah(report.summary.tax_collected) }}</td>
                <td class="px-4 py-3 text-right text-destructive">{{ formatRupiah(report.summary.return_tax_reversed) }}</td>
                <td class="px-4 py-3 text-right">{{ formatRupiah(report.summary.net_tax_payable) }}</td>
                <td class="px-4 py-3 text-right">{{ formatRupiah(report.summary.service_charge_total) }}</td>
              </tr>
            </tfoot>
          </table>
        </CardContent>
      </Card>
    </template>
  </div>
</template>
