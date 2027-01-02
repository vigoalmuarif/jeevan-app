<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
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
import { Download01Icon, FileExportIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { cn } from '@/lib/utils'
import { extractApiError, formatRupiah } from '@/modules/sales/utils/format'
import { accountingExportService } from '../services/accounting-export.service'
import type {
  AccountingExportDataset,
  AccountingExportLogItem,
  AccountingExportPreset,
  AccountingExportPreview,
} from '../types/finance-reporting.types'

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

const presetCards: Array<{ value: AccountingExportPreset; title: string; subtitle: string; badge: string }> = [
  {
    value: 'generic',
    title: 'Standar Excel (Umum)',
    subtitle: 'Tabel rapi berkolom lengkap untuk Excel, Google Sheets, atau akuntan umum.',
    badge: 'Universal',
  },
  {
    value: 'accurate',
    title: 'Accurate Online',
    subtitle: 'Format Jurnal Umum (DD/MM/YYYY, Kode Akun, Debit/Kredit seimbang) siap impor.',
    badge: 'Impor Jurnal',
  },
  {
    value: 'mekari_jurnal',
    title: 'Mekari Jurnal',
    subtitle: 'Format *TransactionDate, *TransactionNo, *AccountCode, Debit/Credit siap impor.',
    badge: 'Impor Jurnal',
  },
]

const datasetOptions: Array<{ value: AccountingExportDataset; label: string }> = [
  { value: 'sales_daily', label: 'Rekap Penjualan Harian (Direkomendasikan)' },
  { value: 'sales_detail', label: 'Detail Nota Penjualan' },
  { value: 'purchases', label: 'Faktur Pembelian (Posted)' },
  { value: 'expenses_cash', label: 'Mutasi Kas & Biaya Operasional' },
]

const init = getCurrentMonthRange()
const preset = ref<AccountingExportPreset>('accurate')
const dataset = ref<AccountingExportDataset>('sales_daily')
const dateFrom = ref<string | undefined>(init.from)
const dateTo = ref<string | undefined>(init.to)
const branchFilter = ref<string>('all')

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

const loadingPreview = ref(false)
const downloading = ref(false)
const preview = ref<AccountingExportPreview | null>(null)
const history = ref<AccountingExportLogItem[]>([])

async function loadPreview() {
  loadingPreview.value = true
  try {
    preview.value = await accountingExportService.preview({
      preset: preset.value,
      dataset: dataset.value,
      date_from: dateFrom.value,
      date_to: dateTo.value,
      branch_id: branchFilter.value !== 'all' ? Number(branchFilter.value) : null,
    })
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal memuat preview export akuntansi.'))
  } finally {
    loadingPreview.value = false
  }
}

async function loadHistory() {
  try {
    history.value = await accountingExportService.history(15)
  } catch {
    history.value = []
  }
}

async function handleDownload() {
  downloading.value = true
  try {
    await accountingExportService.download({
      preset: preset.value,
      dataset: dataset.value,
      date_from: dateFrom.value,
      date_to: dateTo.value,
      branch_id: branchFilter.value !== 'all' ? Number(branchFilter.value) : null,
    })
    toast.success('File CSV akuntansi berhasil diunduh.')
    await Promise.all([loadHistory(), loadPreview()])
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal mengunduh file CSV akuntansi.'))
  } finally {
    downloading.value = false
  }
}

watch([preset, dataset, dateFrom, dateTo, branchFilter], () => {
  loadPreview()
})

onMounted(() => {
  loadPreview()
  loadHistory()
})
</script>

<template>
  <main class="flex flex-col gap-6">
    <!-- Header -->
    <header class="flex items-start gap-3.5">
      <div class="flex size-11 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary/10 text-primary shadow-2xs">
        <HugeiconsIcon :icon="FileExportIcon" class="size-5" aria-hidden="true" />
      </div>
      <div class="flex flex-col gap-0.5">
        <h1 class="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          Export Akuntansi (CSV)
        </h1>
        <p class="text-sm text-muted-foreground">
          Ekspor data penjualan, pembelian, dan biaya operasional dalam format siap impor ke Excel, Accurate Online, atau Mekari Jurnal.
        </p>
      </div>
    </header>

    <!-- Preset Selector -->
    <section class="grid gap-3.5 md:grid-cols-3">
      <button
        v-for="card in presetCards"
        :key="card.value"
        type="button"
        :class="cn(
          'flex flex-col items-start gap-1.5 rounded-xl border p-4 text-left transition-colors',
          preset === card.value
            ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
            : 'bg-card hover:bg-muted/30',
        )"
        @click="preset = card.value"
      >
        <div class="flex w-full items-center justify-between gap-2">
          <span class="font-semibold text-sm text-foreground">{{ card.title }}</span>
          <Badge :variant="preset === card.value ? 'default' : 'outline'" class="text-[11px]">
            {{ card.badge }}
          </Badge>
        </div>
        <p class="text-xs text-muted-foreground leading-relaxed">
          {{ card.subtitle }}
        </p>
      </button>
    </section>

    <!-- Filters & Action -->
    <section class="rounded-xl border bg-card p-4 space-y-4">
      <div class="grid gap-3.5 md:grid-cols-3">
        <div class="space-y-1.5">
          <Label>Jenis Data (Dataset)</Label>
          <Select v-model="dataset">
            <SelectTrigger class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="opt in datasetOptions" :key="opt.value" :value="opt.value">
                {{ opt.label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div class="space-y-1.5">
          <Label>Periode Transaksi</Label>
          <DateRangePicker
            v-model:date-from="dateFrom"
            v-model:date-to="dateTo"
            :presets="datePresets"
            placeholder="Pilih rentang tanggal"
            class="w-full"
          />
        </div>

        <div class="space-y-1.5">
          <Label>Cabang</Label>
          <Select v-model="branchFilter">
            <SelectTrigger class="w-full">
              <SelectValue placeholder="Semua Cabang" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Cabang</SelectItem>
              <SelectItem v-for="b in (preview?.branches ?? [])" :key="b.id" :value="String(b.id)">
                {{ b.name }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <!-- Preview Summary -->
      <div v-if="loadingPreview" class="flex items-center gap-2 py-4 text-sm text-muted-foreground">
        <Spinner class="size-4" /> Menghitung preview export...
      </div>

      <div v-else-if="preview" class="space-y-3 border-t pt-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-4 text-sm">
            <div>
              <span class="text-xs text-muted-foreground block">Data Sumber</span>
              <span class="font-semibold tabular-nums">{{ preview.source_row_count }} record</span>
            </div>
            <div>
              <span class="text-xs text-muted-foreground block">Baris CSV</span>
              <span class="font-semibold tabular-nums">{{ preview.csv_row_count }} baris</span>
            </div>
            <div>
              <span class="text-xs text-muted-foreground block">Total Nilai</span>
              <span class="font-semibold tabular-nums">{{ formatRupiah(preview.total_amount) }}</span>
            </div>
          </div>

          <Button :disabled="downloading || preview.csv_row_count === 0" @click="handleDownload">
            <Spinner v-if="downloading" class="mr-1.5 size-4" />
            <HugeiconsIcon v-else :icon="Download01Icon" data-icon="inline-start" />
            Unduh CSV ({{ preview.preset_label }})
          </Button>
        </div>

        <!-- Warnings -->
        <div
          v-for="(warn, idx) in preview.warnings"
          :key="idx"
          class="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200"
        >
          {{ warn }}
        </div>

        <!-- Sample Table -->
        <div v-if="preview.sample_rows.length > 0" class="overflow-x-auto rounded-lg border">
          <table class="w-full text-xs">
            <thead class="border-b bg-muted/25 text-muted-foreground">
              <tr>
                <th
                  v-for="(h, idx) in preview.sample_headers"
                  :key="idx"
                  class="px-3 py-2 text-left font-medium whitespace-nowrap"
                >
                  {{ h }}
                </th>
              </tr>
            </thead>
            <tbody class="divide-y">
              <tr v-for="(row, rIdx) in preview.sample_rows" :key="rIdx">
                <td
                  v-for="(cell, cIdx) in row"
                  :key="cIdx"
                  class="px-3 py-2 whitespace-nowrap font-sans tracking-tight tabular-nums"
                >
                  {{ cell }}
                </td>
              </tr>
            </tbody>
          </table>
          <div class="border-t bg-muted/15 px-3 py-1.5 text-[11px] text-muted-foreground">
            Menampilkan maksimal 5 baris contoh pertama dari {{ preview.csv_row_count }} baris CSV.
          </div>
        </div>

        <div v-else class="rounded-lg border border-dashed p-5 text-center text-xs text-muted-foreground">
          Tidak ada data transaksi pada rentang tanggal &amp; cabang yang dipilih.
        </div>
      </div>
    </section>

    <!-- Riwayat Export -->
    <section class="rounded-xl border bg-card overflow-hidden">
      <div class="border-b bg-muted/20 px-5 py-3">
        <h2 class="text-sm font-semibold">Riwayat Export Terakhir</h2>
      </div>
      <div v-if="history.length === 0" class="p-6 text-center text-xs text-muted-foreground">
        Belum ada riwayat export akuntansi.
      </div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-xs">
          <thead class="border-b bg-muted/15 text-muted-foreground">
            <tr>
              <th class="px-4 py-2.5 text-left font-medium">Waktu Export</th>
              <th class="px-4 py-2.5 text-left font-medium">Format</th>
              <th class="px-4 py-2.5 text-left font-medium">Dataset</th>
              <th class="px-4 py-2.5 text-left font-medium">Periode</th>
              <th class="px-4 py-2.5 text-left font-medium">Cabang</th>
              <th class="px-4 py-2.5 text-right font-medium">Baris</th>
              <th class="px-4 py-2.5 text-right font-medium">Total Nilai</th>
              <th class="px-4 py-2.5 text-left font-medium">Oleh</th>
            </tr>
          </thead>
          <tbody class="divide-y">
            <tr v-for="log in history" :key="log.id">
              <td class="px-4 py-2.5 whitespace-nowrap">
                {{ log.exported_at ? new Date(log.exported_at).toLocaleString('id-ID') : '-' }}
              </td>
              <td class="px-4 py-2.5 whitespace-nowrap font-medium">{{ log.preset_label }}</td>
              <td class="px-4 py-2.5 whitespace-nowrap font-sans tracking-tight">{{ log.dataset }}</td>
              <td class="px-4 py-2.5 whitespace-nowrap">{{ log.date_from }} s/d {{ log.date_to }}</td>
              <td class="px-4 py-2.5 whitespace-nowrap">{{ log.branch_name }}</td>
              <td class="px-4 py-2.5 text-right tabular-nums">{{ log.row_count }}</td>
              <td class="px-4 py-2.5 text-right tabular-nums">{{ formatRupiah(log.total_amount) }}</td>
              <td class="px-4 py-2.5 whitespace-nowrap">{{ log.exported_by_name }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </main>
</template>
