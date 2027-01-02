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
import { DateRangePicker } from '@/components/ui/date-picker'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import {
  Download01Icon,
  File01Icon,
  RefreshIcon,
  Search01Icon,
  UserCheck01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { extractApiError, formatRupiah } from '@/modules/sales/utils/format'
import { phase2ReportService } from '../services/phase2-report.service'
import type { ShiftVarianceReport } from '../types/phase2-report.types'
import { buildReportDatePresets, getCurrentMonthRange } from '../utils/report-date'

const initRange = getCurrentMonthRange()
const dateFrom = ref<string | undefined>(initRange.from)
const dateTo = ref<string | undefined>(initRange.to)
const branchFilter = ref<string>('all')
const searchQuery = ref('')
const datePresets = buildReportDatePresets()

const loading = ref(false)
const exporting = ref<'xlsx' | 'pdf' | null>(null)
const errorMessage = ref<string | null>(null)
const report = ref<ShiftVarianceReport | null>(null)

const branches = computed(() => report.value?.branches ?? [])

function buildFilters() {
  return {
    date_from: dateFrom.value,
    date_to: dateTo.value,
    branch_id: branchFilter.value !== 'all' ? Number(branchFilter.value) : null,
    search: searchQuery.value.trim() || undefined,
  }
}

async function fetchReport() {
  loading.value = true
  errorMessage.value = null
  try {
    report.value = await phase2ReportService.getShifts(buildFilters())
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Gagal memuat laporan rekap shift & selisih kasir.')
    toast.error(errorMessage.value)
  } finally {
    loading.value = false
  }
}

async function handleExport(format: 'xlsx' | 'pdf') {
  exporting.value = format
  try {
    await phase2ReportService.exportShifts(format, buildFilters())
    toast.success(`Laporan berhasil diekspor ke ${format.toUpperCase()}.`)
  } catch (err) {
    toast.error(extractApiError(err, `Gagal mengekspor laporan ke ${format.toUpperCase()}.`))
  } finally {
    exporting.value = null
  }
}

function varianceClass(val: number | null): string {
  if (val === null || Math.abs(val) <= 0.01) return 'text-muted-foreground'
  return val < 0 ? 'text-destructive font-semibold' : 'text-emerald-600 font-semibold'
}

let searchTimer: ReturnType<typeof setTimeout> | null = null
watch(searchQuery, () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => fetchReport(), 350)
})

watch([dateFrom, dateTo, branchFilter], () => {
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
          <HugeiconsIcon :icon="UserCheck01Icon" class="size-5" aria-hidden="true" />
        </div>
        <div>
          <h1 class="text-xl font-semibold tracking-tight sm:text-2xl">Rekap Shift &amp; Selisih Kasir</h1>
          <p class="text-sm text-muted-foreground">
            Evaluasi performa omzet per kasir dan pemantauan selisih kas laci (short / over) pada setiap penutupan shift.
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

        <div class="relative w-full sm:w-60 sm:ml-auto">
          <HugeiconsIcon
            :icon="Search01Icon"
            :size="15"
            class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <Input v-model="searchQuery" placeholder="Cari nama kasir atau cabang..." class="pl-8" />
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
            <CardDescription>Total Shift</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums">
              {{ report.summary.total_shifts.toLocaleString('id-ID') }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            Tutup: {{ report.summary.closed_shifts }} &bull; Aktif: {{ report.summary.open_shifts }}
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="pb-2">
            <CardDescription>Total Omzet Shift</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums">
              {{ formatRupiah(report.summary.total_sales) }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            Pas: {{ report.summary.balanced_shifts_count }} shift
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="pb-2">
            <CardDescription>Total Kekurangan (Short)</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums text-destructive">
              {{ formatRupiah(report.summary.total_short_amount) }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            Terjadi pada {{ report.summary.short_shifts_count }} shift
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="pb-2">
            <CardDescription>Akumulasi Selisih Bersih</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums" :class="varianceClass(report.summary.total_variance)">
              {{ formatRupiah(report.summary.total_variance) }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            Lebih (Over): {{ formatRupiah(report.summary.total_over_amount) }} ({{ report.summary.over_shifts_count }} shift)
          </CardContent>
        </Card>
      </div>

      <!-- Per Cashier Summary -->
      <Card>
        <CardHeader>
          <CardTitle class="text-base">Performa &amp; Selisih per Kasir</CardTitle>
        </CardHeader>
        <CardContent class="p-0 overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b bg-muted/40 text-xs text-muted-foreground">
                <th class="px-4 py-3 text-left font-medium">Kasir</th>
                <th class="px-4 py-3 text-right font-medium">Shift</th>
                <th class="px-4 py-3 text-right font-medium">Trx Selesai</th>
                <th class="px-4 py-3 text-right font-medium">Void</th>
                <th class="px-4 py-3 text-right font-medium">Total Omzet</th>
                <th class="px-4 py-3 text-right font-medium">Akumulasi Selisih</th>
                <th class="px-4 py-3 text-right font-medium">Short / Over</th>
              </tr>
            </thead>
            <tbody class="divide-y tabular-nums">
              <tr v-if="report.by_cashier.length === 0">
                <td colspan="7" class="px-4 py-10 text-center text-muted-foreground">Belum ada data kasir pada periode ini.</td>
              </tr>
              <tr v-for="c in report.by_cashier" :key="c.user_id" class="hover:bg-muted/30">
                <td class="px-4 py-2.5 font-medium">{{ c.cashier_name }}</td>
                <td class="px-4 py-2.5 text-right">{{ c.shift_count }}</td>
                <td class="px-4 py-2.5 text-right">{{ c.tx_count.toLocaleString('id-ID') }}</td>
                <td class="px-4 py-2.5 text-right">{{ c.voided_count }}</td>
                <td class="px-4 py-2.5 text-right font-semibold">{{ formatRupiah(c.total_sales) }}</td>
                <td class="px-4 py-2.5 text-right" :class="varianceClass(c.net_variance)">{{ formatRupiah(c.net_variance) }}</td>
                <td class="px-4 py-2.5 text-right">{{ c.short_count }} / {{ c.over_count }}</td>
              </tr>
            </tbody>
          </table>
        </CardContent>
      </Card>

      <!-- Shift Details -->
      <Card>
        <CardHeader>
          <CardTitle class="text-base">Rincian Shift Kasir</CardTitle>
        </CardHeader>
        <CardContent class="p-0 overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b bg-muted/40 text-xs text-muted-foreground">
                <th class="px-4 py-3 text-left font-medium">Cabang &amp; Kasir</th>
                <th class="px-4 py-3 text-left font-medium">Status</th>
                <th class="px-4 py-3 text-left font-medium">Buka – Tutup</th>
                <th class="px-4 py-3 text-right font-medium">Trx</th>
                <th class="px-4 py-3 text-right font-medium">Omzet</th>
                <th class="px-4 py-3 text-right font-medium">Kas Ekspektasi</th>
                <th class="px-4 py-3 text-right font-medium">Kas Aktual</th>
                <th class="px-4 py-3 text-right font-medium">Selisih</th>
              </tr>
            </thead>
            <tbody class="divide-y tabular-nums">
              <tr v-if="report.shifts.length === 0">
                <td colspan="8" class="px-4 py-10 text-center text-muted-foreground">Belum ada shift pada periode ini.</td>
              </tr>
              <tr v-for="s in report.shifts" :key="s.id" class="hover:bg-muted/30">
                <td class="px-4 py-2.5">
                  <div class="font-medium">{{ s.cashier_name }}</div>
                  <div class="text-xs text-muted-foreground">{{ s.branch_name }}</div>
                </td>
                <td class="px-4 py-2.5">
                  <Badge :variant="s.status === 'closed' ? 'outline' : 'secondary'">
                    {{ s.status === 'closed' ? 'Tutup' : 'Aktif' }}
                  </Badge>
                </td>
                <td class="px-4 py-2.5 text-xs text-muted-foreground whitespace-nowrap">
                  {{ s.opened_at }} – {{ s.closed_at ?? 'Sekarang' }}
                </td>
                <td class="px-4 py-2.5 text-right">{{ s.tx_count }}</td>
                <td class="px-4 py-2.5 text-right font-semibold">{{ formatRupiah(s.total_sales) }}</td>
                <td class="px-4 py-2.5 text-right">{{ s.expected_cash !== null ? formatRupiah(s.expected_cash) : '—' }}</td>
                <td class="px-4 py-2.5 text-right">{{ s.actual_cash !== null ? formatRupiah(s.actual_cash) : '—' }}</td>
                <td class="px-4 py-2.5 text-right" :class="varianceClass(s.variance)">
                  {{ s.variance !== null ? formatRupiah(s.variance) : '—' }}
                </td>
              </tr>
            </tbody>
          </table>
        </CardContent>
      </Card>
    </template>
  </div>
</template>
