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
  CreditCardIcon,
  Download01Icon,
  File01Icon,
  RefreshIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { extractApiError, formatRupiah } from '@/modules/sales/utils/format'
import { salesReportService } from '../services/sales-report.service'
import type { PaymentChannelReport } from '../types/sales-report.types'
import { buildReportDatePresets, getCurrentMonthRange } from '../utils/report-date'

const initRange = getCurrentMonthRange()
const dateFrom = ref<string | undefined>(initRange.from)
const dateTo = ref<string | undefined>(initRange.to)
const branchFilter = ref<string>('all')
const datePresets = buildReportDatePresets()

const loading = ref(false)
const exporting = ref<'xlsx' | 'pdf' | null>(null)
const errorMessage = ref<string | null>(null)
const report = ref<PaymentChannelReport | null>(null)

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
    report.value = await salesReportService.getPayments(buildFilters())
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Gagal memuat laporan metode pembayaran & channel.')
    toast.error(errorMessage.value)
  } finally {
    loading.value = false
  }
}

async function handleExport(format: 'xlsx' | 'pdf') {
  exporting.value = format
  try {
    await salesReportService.exportReport('payments', format, buildFilters())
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
          <HugeiconsIcon :icon="CreditCardIcon" class="size-5" aria-hidden="true" />
        </div>
        <div>
          <h1 class="text-xl font-semibold tracking-tight sm:text-2xl">Metode Pembayaran &amp; Channel</h1>
          <p class="text-sm text-muted-foreground">
            Rekonsiliasi penerimaan per metode bayar, potongan MDR/fee, net settlement, serta distribusi channel.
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
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader class="pb-2">
            <CardDescription>Total Bruto Diterima</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums">
              {{ formatRupiah(report.summary.total_received) }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            {{ report.summary.total_payments.toLocaleString('id-ID') }} pembayaran dari {{ report.summary.transaction_count.toLocaleString('id-ID') }} transaksi
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="pb-2">
            <CardDescription>Total Biaya MDR / Fee</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums text-amber-600">
              {{ formatRupiah(report.summary.total_mdr_fee) }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            Potongan QRIS / EDC / Payment Gateway
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="pb-2">
            <CardDescription>Net Settlement</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums text-emerald-600">
              {{ formatRupiah(report.summary.total_net_settlement) }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            Estimasi dana bersih masuk kas &amp; bank
          </CardContent>
        </Card>
      </div>

      <!-- Visual Distribution -->
      <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle class="text-base">Proporsi Metode Pembayaran</CardTitle>
          </CardHeader>
          <CardContent class="space-y-3">
            <p v-if="report.payment_methods.length === 0" class="text-sm text-muted-foreground py-6 text-center">
              Belum ada pembayaran pada periode ini.
            </p>
            <div v-for="m in report.payment_methods" :key="`${m.method_code}-${m.label}`" class="space-y-1">
              <div class="flex items-center justify-between text-xs">
                <span class="font-medium">{{ m.label }}</span>
                <span class="tabular-nums text-muted-foreground">
                  <strong class="text-foreground">{{ formatRupiah(m.gross_amount) }}</strong> ({{ m.share_pct.toFixed(1) }}%)
                </span>
              </div>
              <div class="h-2 w-full rounded-full bg-muted overflow-hidden">
                <div class="h-full rounded-full bg-primary" :style="{ width: `${Math.max(2, m.share_pct)}%` }" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle class="text-base">Proporsi Channel &amp; Tipe Pesanan</CardTitle>
          </CardHeader>
          <CardContent class="space-y-3">
            <p v-if="report.channels.length === 0" class="text-sm text-muted-foreground py-6 text-center">
              Belum ada transaksi pada periode ini.
            </p>
            <div v-for="c in report.channels" :key="`${c.order_type}-${c.sales_channel}`" class="space-y-1">
              <div class="flex items-center justify-between text-xs">
                <span class="font-medium">{{ c.label }}</span>
                <span class="tabular-nums text-muted-foreground">
                  <strong class="text-foreground">{{ formatRupiah(c.gross_sales) }}</strong> ({{ c.share_pct.toFixed(1) }}%)
                </span>
              </div>
              <div class="h-2 w-full rounded-full bg-muted overflow-hidden">
                <div class="h-full rounded-full bg-emerald-600" :style="{ width: `${Math.max(2, c.share_pct)}%` }" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <!-- Payment Reconciliation Table -->
      <Card>
        <CardHeader>
          <CardTitle class="text-base">Rekonsiliasi Metode Pembayaran &amp; MDR</CardTitle>
        </CardHeader>
        <CardContent class="p-0 overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b bg-muted/40 text-xs text-muted-foreground">
                <th class="px-4 py-3 text-left font-medium">Metode Pembayaran</th>
                <th class="px-4 py-3 text-right font-medium">Jml Bayar</th>
                <th class="px-4 py-3 text-right font-medium">Bruto Diterima</th>
                <th class="px-4 py-3 text-right font-medium">Biaya MDR</th>
                <th class="px-4 py-3 text-right font-medium">Net Settlement</th>
                <th class="px-4 py-3 text-right font-medium">Porsi</th>
              </tr>
            </thead>
            <tbody class="divide-y tabular-nums">
              <tr v-if="report.payment_methods.length === 0">
                <td colspan="6" class="px-4 py-10 text-center text-muted-foreground">Belum ada data pembayaran.</td>
              </tr>
              <tr v-for="m in report.payment_methods" :key="`${m.method_code}-${m.label}`" class="hover:bg-muted/30">
                <td class="px-4 py-2.5 font-medium">{{ m.label }}</td>
                <td class="px-4 py-2.5 text-right">{{ m.payment_count.toLocaleString('id-ID') }}</td>
                <td class="px-4 py-2.5 text-right">{{ formatRupiah(m.gross_amount) }}</td>
                <td class="px-4 py-2.5 text-right text-amber-600">{{ formatRupiah(m.mdr_fee_amount) }}</td>
                <td class="px-4 py-2.5 text-right font-semibold text-emerald-600">{{ formatRupiah(m.net_settlement) }}</td>
                <td class="px-4 py-2.5 text-right">{{ m.share_pct.toFixed(1) }}%</td>
              </tr>
            </tbody>
          </table>
        </CardContent>
      </Card>

      <!-- Channel Table -->
      <Card>
        <CardHeader>
          <CardTitle class="text-base">Rincian Channel &amp; Tipe Pesanan</CardTitle>
        </CardHeader>
        <CardContent class="p-0 overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b bg-muted/40 text-xs text-muted-foreground">
                <th class="px-4 py-3 text-left font-medium">Tipe Pesanan</th>
                <th class="px-4 py-3 text-left font-medium">Channel / Price List</th>
                <th class="px-4 py-3 text-right font-medium">Transaksi</th>
                <th class="px-4 py-3 text-right font-medium">Penjualan Kotor</th>
                <th class="px-4 py-3 text-right font-medium">Rata-rata Nota</th>
                <th class="px-4 py-3 text-right font-medium">Porsi</th>
              </tr>
            </thead>
            <tbody class="divide-y tabular-nums">
              <tr v-if="report.channels.length === 0">
                <td colspan="6" class="px-4 py-10 text-center text-muted-foreground">Belum ada data channel.</td>
              </tr>
              <tr v-for="c in report.channels" :key="`${c.order_type}-${c.sales_channel}`" class="hover:bg-muted/30">
                <td class="px-4 py-2.5 font-medium">{{ c.order_type_label }}</td>
                <td class="px-4 py-2.5 text-muted-foreground">{{ c.sales_channel }}</td>
                <td class="px-4 py-2.5 text-right">{{ c.tx_count.toLocaleString('id-ID') }}</td>
                <td class="px-4 py-2.5 text-right font-semibold">{{ formatRupiah(c.gross_sales) }}</td>
                <td class="px-4 py-2.5 text-right">{{ formatRupiah(c.average_order_value) }}</td>
                <td class="px-4 py-2.5 text-right">{{ c.share_pct.toFixed(1) }}%</td>
              </tr>
            </tbody>
          </table>
        </CardContent>
      </Card>
    </template>
  </div>
</template>
