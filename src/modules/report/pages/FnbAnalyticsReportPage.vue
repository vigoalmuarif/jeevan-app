<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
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
  Restaurant01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { extractApiError, formatRupiah } from '@/modules/sales/utils/format'
import { phase2ReportService } from '../services/phase2-report.service'
import type { FnbAnalyticsReport, MenuQuadrant } from '../types/phase2-report.types'
import { buildReportDatePresets, getCurrentMonthRange } from '../utils/report-date'

const initRange = getCurrentMonthRange()
const dateFrom = ref<string | undefined>(initRange.from)
const dateTo = ref<string | undefined>(initRange.to)
const branchFilter = ref<string>('all')
const activeTab = ref<'menu' | 'heatmap' | 'ops'>('menu')
const quadrantFilter = ref<'all' | MenuQuadrant>('all')
const datePresets = buildReportDatePresets()

const loading = ref(false)
const exporting = ref<'xlsx' | 'pdf' | null>(null)
const errorMessage = ref<string | null>(null)
const report = ref<FnbAnalyticsReport | null>(null)

const branches = computed(() => report.value?.branches ?? [])
const canProfit = computed(() => Boolean(report.value?.can_view_profit))

const filteredMenuItems = computed(() => {
  const items = report.value?.menu_engineering.items ?? []
  if (quadrantFilter.value === 'all' || !canProfit.value) return items
  return items.filter((i) => i.quadrant === quadrantFilter.value)
})

const quadrantMeta: Record<MenuQuadrant, { label: string; desc: string; badgeClass: string }> = {
  star: {
    label: 'Stars',
    desc: 'Populer & Margin Tinggi',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
  },
  plowhorse: {
    label: 'Plowhorses',
    desc: 'Populer & Margin Rendah',
    badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-400 border-sky-500/30',
  },
  puzzle: {
    label: 'Puzzles',
    desc: 'Kurang Populer & Margin Tinggi',
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30',
  },
  dog: {
    label: 'Dogs',
    desc: 'Kurang Populer & Margin Rendah',
    badgeClass: 'bg-destructive/15 text-destructive border-destructive/30',
  },
}

function heatCellClass(txCount: number, maxTx: number): string {
  if (txCount <= 0 || maxTx <= 0) return 'bg-muted/40 text-muted-foreground/50'
  const ratio = txCount / maxTx
  if (ratio >= 0.75) return 'bg-primary text-primary-foreground font-semibold'
  if (ratio >= 0.45) return 'bg-primary/65 text-primary-foreground'
  if (ratio >= 0.2) return 'bg-primary/30 text-foreground'
  return 'bg-primary/15 text-foreground'
}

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
    report.value = await phase2ReportService.getFnbAnalytics(buildFilters())
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Gagal memuat laporan Menu Engineering & Analitik F&B.')
    toast.error(errorMessage.value)
  } finally {
    loading.value = false
  }
}

async function handleExport(format: 'xlsx' | 'pdf') {
  exporting.value = format
  try {
    await phase2ReportService.exportFnbAnalytics(format, buildFilters())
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
    <!-- Header -->
    <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div class="flex items-start gap-3.5">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary/10 text-primary shadow-2xs">
          <HugeiconsIcon :icon="Restaurant01Icon" class="size-5" aria-hidden="true" />
        </div>
        <div>
          <h1 class="text-xl font-semibold tracking-tight sm:text-2xl">Menu Engineering &amp; Analitik F&amp;B</h1>
          <p class="text-sm text-muted-foreground">
            Klasifikasi menu BCG (Stars, Plowhorses, Puzzles, Dogs), heatmap Peak Hours, durasi meja, dan SLA Dapur KDS.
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
      <!-- Top KPI Strip -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader class="pb-2">
            <CardDescription>Total Menu Terjual</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums">
              {{ report.menu_engineering.total_qty_sold.toLocaleString('id-ID') }} porsi
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            {{ report.menu_engineering.total_menu_items }} item menu aktif
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="pb-2">
            <CardDescription>Jam &amp; Hari Tersibuk</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums">
              {{ report.peak_hours.peak_hour?.label ?? '—' }}
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            {{ report.peak_hours.peak_day ? `${report.peak_hours.peak_day.day_name} (${report.peak_hours.peak_day.tx_count} trx)` : 'Belum ada transaksi' }}
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="pb-2">
            <CardDescription>Rata-rata Turnover Meja</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums">
              {{ report.table_turnover.avg_turnover_minutes.toFixed(1) }} menit
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            {{ report.table_turnover.dine_in_tx_count }} dine-in &bull; Avg: {{ formatRupiah(report.table_turnover.avg_check) }}
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="pb-2">
            <CardDescription>SLA Dapur KDS (&le; {{ report.kds_sla.sla_target_minutes }}m)</CardDescription>
            <CardTitle class="text-2xl font-sans tracking-tight tabular-nums text-emerald-600">
              {{ report.kds_sla.on_time_rate_pct.toFixed(1) }}%
            </CardTitle>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground">
            Avg Prep: {{ report.kds_sla.avg_prep_minutes.toFixed(1) }}m ({{ report.kds_sla.total_tickets }} tiket)
          </CardContent>
        </Card>
      </div>

      <!-- Main Tabs -->
      <Tabs v-model="activeTab" class="space-y-4">
        <TabsList>
          <TabsTrigger value="menu">Menu Engineering (BCG)</TabsTrigger>
          <TabsTrigger value="heatmap">Peak Hours Heatmap</TabsTrigger>
          <TabsTrigger value="ops">Meja &amp; Stasiun KDS</TabsTrigger>
        </TabsList>

        <!-- Tab 1: BCG Menu Engineering -->
        <TabsContent value="menu" class="space-y-4">
          <div v-if="canProfit && report.menu_engineering.quadrant_counts" class="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <button
              v-for="q in (['star', 'plowhorse', 'puzzle', 'dog'] as MenuQuadrant[])"
              :key="q"
              type="button"
              class="rounded-xl border p-4 text-left transition-all hover:border-primary/50"
              :class="quadrantFilter === q ? 'border-primary bg-primary/5 ring-1 ring-primary/30' : 'bg-card'"
              @click="quadrantFilter = quadrantFilter === q ? 'all' : q"
            >
              <div class="flex items-center justify-between">
                <Badge variant="outline" :class="quadrantMeta[q].badgeClass">{{ quadrantMeta[q].label }}</Badge>
                <span class="text-xl font-bold tabular-nums">{{ report.menu_engineering.quadrant_counts[q] }}</span>
              </div>
              <p class="mt-2 text-xs text-muted-foreground">{{ quadrantMeta[q].desc }}</p>
            </button>
          </div>

          <Card>
            <CardHeader class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle class="text-base">Klasifikasi Performa Menu</CardTitle>
                <CardDescription>
                  Benchmark popularitas: &ge; {{ report.menu_engineering.popularity_benchmark_pct.toFixed(1) }}% mix
                  <span v-if="canProfit && report.menu_engineering.avg_unit_cm !== null">
                    &bull; Rata-rata Margin Kontribusi: {{ formatRupiah(report.menu_engineering.avg_unit_cm) }}/porsi
                  </span>
                </CardDescription>
              </div>
              <Button v-if="quadrantFilter !== 'all'" variant="ghost" size="sm" @click="quadrantFilter = 'all'">
                Tampilkan Semua
              </Button>
            </CardHeader>
            <CardContent class="p-0 overflow-x-auto">
              <table class="w-full text-sm">
                <thead>
                  <tr class="border-b bg-muted/40 text-xs text-muted-foreground">
                    <th class="px-4 py-3 text-left font-medium">Menu</th>
                    <th class="px-4 py-3 text-right font-medium">Qty</th>
                    <th class="px-4 py-3 text-right font-medium">Mix %</th>
                    <th class="px-4 py-3 text-right font-medium">Penjualan Bersih</th>
                    <th v-if="canProfit" class="px-4 py-3 text-right font-medium">CM / Unit</th>
                    <th v-if="canProfit" class="px-4 py-3 text-right font-medium">Total CM</th>
                    <th v-if="canProfit" class="px-4 py-3 text-left font-medium">Kuadran</th>
                    <th v-if="canProfit" class="px-4 py-3 text-left font-medium">Rekomendasi</th>
                  </tr>
                </thead>
                <tbody class="divide-y tabular-nums">
                  <tr v-if="filteredMenuItems.length === 0">
                    <td :colspan="canProfit ? 8 : 4" class="px-4 py-10 text-center text-muted-foreground">
                      Tidak ada menu pada filter ini.
                    </td>
                  </tr>
                  <tr v-for="item in filteredMenuItems" :key="item.product_id" class="hover:bg-muted/30">
                    <td class="px-4 py-2.5">
                      <div class="font-medium">{{ item.product_name }}</div>
                      <div class="text-xs text-muted-foreground">{{ item.category_name }}</div>
                    </td>
                    <td class="px-4 py-2.5 text-right">{{ item.qty_sold.toLocaleString('id-ID') }}</td>
                    <td class="px-4 py-2.5 text-right">{{ item.mix_pct.toFixed(1) }}%</td>
                    <td class="px-4 py-2.5 text-right font-medium">{{ formatRupiah(item.net_sales) }}</td>
                    <td v-if="canProfit" class="px-4 py-2.5 text-right">{{ formatRupiah(item.unit_cm ?? 0) }}</td>
                    <td v-if="canProfit" class="px-4 py-2.5 text-right font-semibold text-emerald-600">{{ formatRupiah(item.cm_total ?? 0) }}</td>
                    <td v-if="canProfit" class="px-4 py-2.5">
                      <Badge v-if="item.quadrant" variant="outline" :class="quadrantMeta[item.quadrant].badgeClass">
                        {{ item.quadrant_label }}
                      </Badge>
                    </td>
                    <td v-if="canProfit" class="px-4 py-2.5 text-xs text-muted-foreground max-w-xs">
                      {{ item.recommendation }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <!-- Tab 2: Peak Hours Heatmap -->
        <TabsContent value="heatmap">
          <Card>
            <CardHeader>
              <CardTitle class="text-base">Heatmap Jam Sibuk (Hari &times; Jam)</CardTitle>
              <CardDescription>
                Intensitas jumlah transaksi selesai berdasarkan zona waktu {{ report.period.timezone }}.
              </CardDescription>
            </CardHeader>
            <CardContent class="overflow-x-auto">
              <table class="w-full border-separate border-spacing-1 text-[11px] tabular-nums">
                <thead>
                  <tr>
                    <th class="w-20 text-left font-medium text-muted-foreground pr-2">Hari</th>
                    <th v-for="h in 24" :key="h" class="min-w-7 text-center font-normal text-muted-foreground">
                      {{ String(h - 1).padStart(2, '0') }}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="day in report.peak_hours.heatmap" :key="day.day_of_week">
                    <td class="font-medium pr-2 whitespace-nowrap">{{ day.day_name }}</td>
                    <td
                      v-for="cell in day.hours"
                      :key="cell.hour"
                      class="h-7 rounded text-center transition-colors"
                      :class="heatCellClass(cell.tx_count, report.peak_hours.max_cell_tx)"
                      :title="`${day.day_name} ${String(cell.hour).padStart(2, '0')}:00 — ${cell.tx_count} trx (${formatRupiah(cell.net_sales)})`"
                    >
                      {{ cell.tx_count > 0 ? cell.tx_count : '' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <!-- Tab 3: Table Turnover & KDS SLA -->
        <TabsContent value="ops" class="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle class="text-base">Performa &amp; Turnover per Meja</CardTitle>
              <CardDescription>Median durasi: {{ report.table_turnover.median_turnover_minutes.toFixed(1) }} menit</CardDescription>
            </CardHeader>
            <CardContent class="p-0 overflow-x-auto">
              <table class="w-full text-sm">
                <thead>
                  <tr class="border-b bg-muted/40 text-xs text-muted-foreground">
                    <th class="px-4 py-3 text-left font-medium">Meja</th>
                    <th class="px-4 py-3 text-right font-medium">Dine-In</th>
                    <th class="px-4 py-3 text-right font-medium">Total Omzet</th>
                    <th class="px-4 py-3 text-right font-medium">Avg Durasi</th>
                  </tr>
                </thead>
                <tbody class="divide-y tabular-nums">
                  <tr v-if="report.table_turnover.by_table.length === 0">
                    <td colspan="4" class="px-4 py-10 text-center text-muted-foreground">Belum ada transaksi dine-in bermeja.</td>
                  </tr>
                  <tr v-for="t in report.table_turnover.by_table" :key="t.table_id" class="hover:bg-muted/30">
                    <td class="px-4 py-2.5 font-medium">{{ t.table_label }}</td>
                    <td class="px-4 py-2.5 text-right">{{ t.tx_count }}</td>
                    <td class="px-4 py-2.5 text-right font-semibold">{{ formatRupiah(t.total_sales) }}</td>
                    <td class="px-4 py-2.5 text-right">{{ t.avg_turnover_minutes.toFixed(1) }} mnt</td>
                  </tr>
                </tbody>
              </table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle class="text-base">Kecepatan &amp; SLA Stasiun Dapur (KDS)</CardTitle>
              <CardDescription>Target SLA: &le; {{ report.kds_sla.sla_target_minutes }} menit dari kirim ke siap</CardDescription>
            </CardHeader>
            <CardContent class="p-0 overflow-x-auto">
              <table class="w-full text-sm">
                <thead>
                  <tr class="border-b bg-muted/40 text-xs text-muted-foreground">
                    <th class="px-4 py-3 text-left font-medium">Stasiun KDS</th>
                    <th class="px-4 py-3 text-right font-medium">Tiket</th>
                    <th class="px-4 py-3 text-right font-medium">Avg Prep</th>
                    <th class="px-4 py-3 text-right font-medium">On-Time SLA</th>
                  </tr>
                </thead>
                <tbody class="divide-y tabular-nums">
                  <tr v-if="report.kds_sla.by_station.length === 0">
                    <td colspan="4" class="px-4 py-10 text-center text-muted-foreground">Belum ada tiket KDS pada periode ini.</td>
                  </tr>
                  <tr v-for="st in report.kds_sla.by_station" :key="st.station_id" class="hover:bg-muted/30">
                    <td class="px-4 py-2.5 font-medium">{{ st.station_name }}</td>
                    <td class="px-4 py-2.5 text-right">{{ st.total_tickets }}</td>
                    <td class="px-4 py-2.5 text-right">{{ st.avg_prep_minutes.toFixed(1) }} mnt</td>
                    <td class="px-4 py-2.5 text-right font-semibold text-emerald-600">{{ st.on_time_rate_pct.toFixed(1) }}%</td>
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
