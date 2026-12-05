<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { AlertTriangle, CalendarClock, CheckCircle2, Loader2, PackageX, RefreshCw, Search } from '@lucide/vue'
import { toast } from 'vue-sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import ComboboxSelect from '@/components/ui/combobox/ComboboxSelect.vue'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { normalizeError } from '@/lib/errors'
import {
  stockBatchService,
  type StockBatchMonitoringResponse,
  type StockBatchOptions,
} from '../../services/stock-batch.service'

const loading = ref(false)
const warehouseId = ref('')
const statusFilter = ref<'all' | 'expired' | 'expiring_30' | 'expiring_90' | 'safe'>('all')
const search = ref('')
const includeEmpty = ref(false)

const options = ref<StockBatchOptions>({ warehouses: [] })
const data = ref<StockBatchMonitoringResponse>({
  summary: {
    total_batches: 0,
    expired_count: 0,
    expiring_30_count: 0,
    expiring_90_count: 0,
    safe_count: 0,
    expired_value: '0.00',
    expiring_30_value: '0.00',
  },
  items: [],
})

const currency = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})
const qtyFmt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })
const dateFmt = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' })

const warehouseOptions = computed(() => [
  { value: '', label: 'Semua Gudang' },
  ...options.value.warehouses.map(w => ({ value: String(w.id), label: w.name })),
])

const statusTabs: Array<{ key: typeof statusFilter.value; label: string }> = [
  { key: 'all', label: 'Semua' },
  { key: 'expired', label: 'Sudah Expired' },
  { key: 'expiring_30', label: 'Kritis (≤ 30 Hari)' },
  { key: 'expiring_90', label: 'Peringatan (≤ 90 Hari)' },
  { key: 'safe', label: 'Aman (> 90 Hari)' },
]

function statusBadgeClass(status: string): string {
  switch (status) {
    case 'expired':
      return 'border-destructive/40 bg-destructive/10 text-destructive'
    case 'expiring_30':
      return 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
    case 'expiring_90':
      return 'border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300'
    default:
      return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
  }
}

function daysLabel(days: number): string {
  if (days < 0) return `Lewat ${Math.abs(days)} hari`
  if (days === 0) return 'Expired hari ini'
  return `${days} hari lagi`
}

async function fetchMonitoring() {
  loading.value = true
  try {
    data.value = await stockBatchService.monitoring({
      warehouse_id: warehouseId.value ? Number(warehouseId.value) : null,
      status: statusFilter.value,
      search: search.value.trim() || undefined,
      include_empty: includeEmpty.value,
    })
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    loading.value = false
  }
}

async function init() {
  try {
    options.value = await stockBatchService.getOptions()
  } catch (err) {
    toast.error(normalizeError(err).message)
  }
  await fetchMonitoring()
}

watch([warehouseId, statusFilter, includeEmpty], () => {
  void fetchMonitoring()
})

onMounted(init)
</script>

<template>
  <main class="space-y-6">
    <!-- Header -->
    <header class="flex flex-wrap items-start justify-between gap-4">
      <div class="flex items-start gap-3">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <CalendarClock class="size-5" />
        </div>
        <div>
          <h1 class="text-2xl font-bold tracking-tight">Monitoring Batch &amp; Kedaluwarsa</h1>
          <p class="text-sm text-muted-foreground">
            Pantau stok per batch/lot dan tanggal kedaluwarsa di setiap gudang dengan pemotongan otomatis FEFO.
          </p>
        </div>
      </div>

      <Button variant="outline" size="sm" :disabled="loading" @click="fetchMonitoring">
        <RefreshCw class="mr-1.5 size-4" :class="{ 'animate-spin': loading }" />
        Muat Ulang
      </Button>
    </header>

    <!-- 4 KPI Cards -->
    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <button
        type="button"
        class="rounded-xl border bg-card p-4 text-left shadow-xs transition-colors hover:border-destructive/40"
        @click="statusFilter = 'expired'"
      >
        <div class="flex items-center justify-between text-xs text-muted-foreground">
          <span>Sudah Expired</span>
          <PackageX class="size-4 text-destructive" />
        </div>
        <p class="mt-2 text-2xl font-bold text-destructive">{{ data.summary.expired_count }}</p>
        <p class="mt-0.5 text-xs text-muted-foreground">
          Nilai: {{ currency.format(Number(data.summary.expired_value)) }}
        </p>
      </button>

      <button
        type="button"
        class="rounded-xl border bg-card p-4 text-left shadow-xs transition-colors hover:border-amber-500/40"
        @click="statusFilter = 'expiring_30'"
      >
        <div class="flex items-center justify-between text-xs text-muted-foreground">
          <span>Kritis (≤ 30 Hari)</span>
          <AlertTriangle class="size-4 text-amber-600" />
        </div>
        <p class="mt-2 text-2xl font-bold text-amber-600">{{ data.summary.expiring_30_count }}</p>
        <p class="mt-0.5 text-xs text-muted-foreground">
          Nilai: {{ currency.format(Number(data.summary.expiring_30_value)) }}
        </p>
      </button>

      <button
        type="button"
        class="rounded-xl border bg-card p-4 text-left shadow-xs transition-colors hover:border-blue-500/40"
        @click="statusFilter = 'expiring_90'"
      >
        <div class="flex items-center justify-between text-xs text-muted-foreground">
          <span>Peringatan (31–90 Hari)</span>
          <CalendarClock class="size-4 text-blue-600" />
        </div>
        <p class="mt-2 text-2xl font-bold text-blue-600">{{ data.summary.expiring_90_count }}</p>
        <p class="mt-0.5 text-xs text-muted-foreground">Prioritas FEFO berikutnya</p>
      </button>

      <button
        type="button"
        class="rounded-xl border bg-card p-4 text-left shadow-xs transition-colors hover:border-emerald-500/40"
        @click="statusFilter = 'safe'"
      >
        <div class="flex items-center justify-between text-xs text-muted-foreground">
          <span>Stok Aman (&gt; 90 Hari)</span>
          <CheckCircle2 class="size-4 text-emerald-600" />
        </div>
        <p class="mt-2 text-2xl font-bold text-emerald-600">{{ data.summary.safe_count }}</p>
        <p class="mt-0.5 text-xs text-muted-foreground">Total {{ data.summary.total_batches }} batch</p>
      </button>
    </div>

    <!-- Filter Bar -->
    <section class="overflow-hidden rounded-xl border bg-card shadow-xs">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b p-4">
        <div class="flex flex-wrap items-center gap-2">
          <div class="relative w-60">
            <Search class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              v-model="search"
              placeholder="Cari produk, SKU, atau batch..."
              class="pl-9"
              @keyup.enter="fetchMonitoring"
            />
          </div>
          <div class="w-48">
            <ComboboxSelect v-model="warehouseId" :options="warehouseOptions" placeholder="Semua Gudang" />
          </div>
        </div>

        <label class="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
          <Switch v-model="includeEmpty" />
          Tampilkan batch habis (qty = 0)
        </label>
      </div>

      <div class="flex flex-wrap gap-1.5 border-b bg-muted/20 px-4 py-2.5">
        <button
          v-for="tab in statusTabs"
          :key="tab.key"
          type="button"
          class="rounded-lg px-3 py-1 text-xs font-medium transition-colors"
          :class="statusFilter === tab.key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'"
          @click="statusFilter = tab.key"
        >
          {{ tab.label }}
        </button>
      </div>

      <div v-if="loading" class="flex items-center justify-center py-14 text-sm text-muted-foreground">
        <Loader2 class="mr-2 size-5 animate-spin" />
        Memuat data batch stok...
      </div>

      <div v-else-if="data.items.length === 0" class="py-14 text-center text-sm text-muted-foreground">
        Tidak ada batch stok yang cocok dengan filter saat ini.
      </div>

      <div v-else class="overflow-x-auto">
        <table class="w-full text-left text-sm">
          <thead class="border-b bg-muted/30 text-xs text-muted-foreground">
            <tr>
              <th class="px-4 py-3">Produk / SKU</th>
              <th class="px-4 py-3">Gudang</th>
              <th class="px-4 py-3">No. Batch</th>
              <th class="px-4 py-3">Tgl Kedaluwarsa</th>
              <th class="px-4 py-3 text-right">Sisa Qty</th>
              <th class="px-4 py-3 text-right">Nilai Persediaan</th>
              <th class="px-4 py-3 text-center">Status</th>
            </tr>
          </thead>
          <tbody class="divide-y">
            <tr v-for="item in data.items" :key="item.id" class="hover:bg-muted/20">
              <td class="px-4 py-3">
                <p class="font-medium text-foreground">{{ item.product_name }}</p>
                <p class="text-xs text-muted-foreground">
                  {{ item.variant_name ? `${item.variant_name} · ` : '' }}SKU: {{ item.sku }}
                </p>
              </td>
              <td class="px-4 py-3 text-xs">{{ item.warehouse_name }}</td>
              <td class="px-4 py-3 font-mono text-xs">{{ item.batch_number }}</td>
              <td class="px-4 py-3 whitespace-nowrap text-xs font-medium">
                {{ dateFmt.format(new Date(item.expiry_date)) }}
              </td>
              <td class="px-4 py-3 text-right whitespace-nowrap font-semibold">
                {{ qtyFmt.format(Number(item.quantity)) }}
              </td>
              <td class="px-4 py-3 text-right whitespace-nowrap text-xs text-muted-foreground">
                {{ currency.format(Number(item.stock_value)) }}
              </td>
              <td class="px-4 py-3 text-center whitespace-nowrap">
                <Badge variant="outline" :class="statusBadgeClass(item.expiry_status)" class="text-[11px]">
                  {{ daysLabel(item.days_until_expiry) }}
                </Badge>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </main>
</template>
