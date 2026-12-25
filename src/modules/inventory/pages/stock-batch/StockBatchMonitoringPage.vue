<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { watchDebounced } from '@vueuse/core'
import axios from 'axios'
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Loader2,
  PackageX,
  RefreshCw,
  Search,
  Trash2,
} from '@lucide/vue'
import { toast } from 'vue-sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { useAuthStore } from '@/core/stores/auth.store'
import { normalizeError } from '@/lib/errors'
import { WAREHOUSE_ROLE_META } from '../../config/warehouse-stock-columns'
import {
  stockBatchService,
  type StockBatchItem,
  type StockBatchMonitoringResponse,
  type StockBatchOptions,
} from '../../services/stock-batch.service'
import StockBatchDetailDialog from './StockBatchDetailDialog.vue'
import StockBatchWriteOffDialog from './StockBatchWriteOffDialog.vue'

const authStore = useAuthStore()

const loading = ref(false)
const exporting = ref(false)
const branchId = ref<string>('all')
const warehouseRole = ref<string>('all')
const warehouseId = ref<string>('all')
const statusFilter = ref<'all' | 'expired' | 'expiring_30' | 'expiring_90' | 'safe'>('all')
const sortBy = ref<string>('expiry_date')
const search = ref('')
const includeEmpty = ref(false)
const page = ref(1)
const perPage = ref(20)

const selectedBatch = ref<StockBatchItem | null>(null)
const showDetailDialog = ref(false)
const showWriteOffDialog = ref(false)

let activeController: AbortController | null = null
let requestSeq = 0

const options = ref<StockBatchOptions>({
  branches: [],
  warehouses: [],
  thresholds: { critical_days: 30, warning_days: 90 },
})

const data = ref<StockBatchMonitoringResponse>({
  summary: {
    total_batches: 0,
    expired_count: 0,
    expiring_30_count: 0,
    expiring_90_count: 0,
    safe_count: 0,
    expired_value: null,
    expiring_30_value: null,
    can_view_cost: false,
    critical_days: 30,
    warning_days: 90,
  },
  items: [],
  meta: {
    current_page: 1,
    per_page: 20,
    total: 0,
    last_page: 1,
  },
})

const canViewCost = computed(() =>
  authStore.hasRole('owner')
  || authStore.hasPermission('inventory.report')
  || data.value.summary.can_view_cost,
)

const canWriteOff = computed(() =>
  authStore.hasRole('owner') || authStore.hasPermission('inventory.adjustment.approve'),
)

const currency = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})
const qtyFmt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })
const dateFmt = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' })

const criticalDays = computed(() => data.value.summary.critical_days || options.value.thresholds.critical_days || 30)
const warningDays = computed(() => data.value.summary.warning_days || options.value.thresholds.warning_days || 90)

const visibleWarehouses = computed(() => {
  return options.value.warehouses.filter((w) => {
    if (branchId.value !== 'all') {
      const bIds = w.branch_ids?.length ? w.branch_ids.map(String) : (w.branch_id !== null ? [String(w.branch_id)] : [])
      if (!bIds.includes(branchId.value)) return false
    }
    if (warehouseRole.value !== 'all' && w.warehouse_role !== warehouseRole.value) {
      return false
    }
    return true
  })
})

const statusTabs = computed<Array<{ key: typeof statusFilter.value; label: string }>>(() => [
  { key: 'all', label: 'Semua' },
  { key: 'expired', label: 'Sudah Expired' },
  { key: 'expiring_30', label: `Kritis (≤ ${criticalDays.value} Hari)` },
  { key: 'expiring_90', label: `Peringatan (≤ ${warningDays.value} Hari)` },
  { key: 'safe', label: `Aman (> ${warningDays.value} Hari)` },
])

function formatLocalDate(isoDate?: string | null): string {
  if (!isoDate) return '—'
  const parts = isoDate.slice(0, 10).split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate
  return dateFmt.format(new Date(parts[0]!, parts[1]! - 1, parts[2]!))
}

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

function currentQueryParams() {
  return {
    branch_id: branchId.value !== 'all' ? Number(branchId.value) : null,
    warehouse_id: warehouseId.value !== 'all' ? Number(warehouseId.value) : null,
    warehouse_role: warehouseRole.value !== 'all' ? warehouseRole.value : undefined,
    status: statusFilter.value,
    search: search.value.trim() || undefined,
    include_empty: includeEmpty.value,
    sort: sortBy.value,
    page: page.value,
    per_page: perPage.value,
  }
}

async function fetchMonitoring() {
  if (activeController) {
    activeController.abort()
  }
  const controller = new AbortController()
  activeController = controller
  const seq = ++requestSeq

  loading.value = true
  try {
    const response = await stockBatchService.monitoring(currentQueryParams(), controller.signal)
    if (seq !== requestSeq) return
    data.value = response
  } catch (err) {
    if (axios.isCancel(err) || (err as { name?: string })?.name === 'CanceledError' || seq !== requestSeq) {
      return
    }
    toast.error(normalizeError(err).message)
  } finally {
    if (seq === requestSeq) {
      loading.value = false
    }
  }
}

function handleBranchChange(val: unknown) {
  branchId.value = typeof val === 'string' && val !== '' ? val : 'all'
  if (warehouseId.value !== 'all' && !visibleWarehouses.value.some(w => String(w.id) === warehouseId.value)) {
    warehouseId.value = 'all'
  }
  page.value = 1
  void fetchMonitoring()
}

function handleRoleChange(val: unknown) {
  warehouseRole.value = typeof val === 'string' && val !== '' ? val : 'all'
  if (warehouseId.value !== 'all' && !visibleWarehouses.value.some(w => String(w.id) === warehouseId.value)) {
    warehouseId.value = 'all'
  }
  page.value = 1
  void fetchMonitoring()
}

function handleWarehouseChange(val: unknown) {
  warehouseId.value = typeof val === 'string' && val !== '' ? val : 'all'
  page.value = 1
  void fetchMonitoring()
}

function openDetail(item: StockBatchItem) {
  selectedBatch.value = item
  showDetailDialog.value = true
}

function openWriteOff(item: StockBatchItem) {
  selectedBatch.value = item
  showWriteOffDialog.value = true
}

async function handleExportCsv() {
  exporting.value = true
  try {
    await stockBatchService.exportCsv(currentQueryParams())
    toast.success('Laporan batch & kedaluwarsa berhasil diunduh.')
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    exporting.value = false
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

watch([statusFilter, includeEmpty, sortBy], () => {
  page.value = 1
  void fetchMonitoring()
})

watchDebounced(search, () => {
  page.value = 1
  void fetchMonitoring()
}, { debounce: 350 })

watch(page, () => {
  void fetchMonitoring()
})

onMounted(init)
onUnmounted(() => {
  activeController?.abort()
})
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
          <h1 class="text-2xl font-bold tracking-tight">Batch &amp; Kedaluwarsa</h1>
          <p class="text-sm text-muted-foreground">
            Pantau stok per lot/batch, traceability FEFO, selisih stok, dan pemusnahan barang kedaluwarsa di setiap lokasi.
          </p>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <Button variant="outline" size="sm" :disabled="exporting || loading" @click="handleExportCsv">
          <Download class="mr-1.5 size-4" />
          {{ exporting ? 'Mengekspor...' : 'Export CSV' }}
        </Button>
        <Button variant="outline" size="sm" :disabled="loading" @click="fetchMonitoring">
          <RefreshCw class="mr-1.5 size-4" :class="{ 'animate-spin': loading }" />
          Muat Ulang
        </Button>
      </div>
    </header>

    <!-- 4 KPI Cards -->
    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <button
        type="button"
        class="rounded-xl border bg-card p-4 text-left shadow-xs transition-colors hover:border-destructive/50"
        :class="statusFilter === 'expired' ? 'ring-1 ring-destructive border-destructive bg-destructive/5' : ''"
        @click="statusFilter = statusFilter === 'expired' ? 'all' : 'expired'"
      >
        <div class="flex items-center justify-between text-xs text-muted-foreground">
          <span>Sudah Expired</span>
          <PackageX class="size-4 text-destructive" />
        </div>
        <p class="mt-2 text-2xl font-bold tabular-nums text-destructive">{{ data.summary.expired_count }}</p>
        <p v-if="canViewCost && data.summary.expired_value !== null" class="mt-0.5 text-xs text-muted-foreground">
          Nilai: {{ currency.format(Number(data.summary.expired_value)) }}
        </p>
        <p v-else class="mt-0.5 text-xs text-muted-foreground">Perlu pemusnahan (write-off)</p>
      </button>

      <button
        type="button"
        class="rounded-xl border bg-card p-4 text-left shadow-xs transition-colors hover:border-amber-500/50"
        :class="statusFilter === 'expiring_30' ? 'ring-1 ring-amber-500 border-amber-500 bg-amber-500/5' : ''"
        @click="statusFilter = statusFilter === 'expiring_30' ? 'all' : 'expiring_30'"
      >
        <div class="flex items-center justify-between text-xs text-muted-foreground">
          <span>Kritis (≤ {{ criticalDays }} Hari)</span>
          <AlertTriangle class="size-4 text-amber-600" />
        </div>
        <p class="mt-2 text-2xl font-bold tabular-nums text-amber-600">{{ data.summary.expiring_30_count }}</p>
        <p v-if="canViewCost && data.summary.expiring_30_value !== null" class="mt-0.5 text-xs text-muted-foreground">
          Nilai: {{ currency.format(Number(data.summary.expiring_30_value)) }}
        </p>
        <p v-else class="mt-0.5 text-xs text-muted-foreground">Prioritas keluar FEFO utama</p>
      </button>

      <button
        type="button"
        class="rounded-xl border bg-card p-4 text-left shadow-xs transition-colors hover:border-blue-500/50"
        :class="statusFilter === 'expiring_90' ? 'ring-1 ring-blue-500 border-blue-500 bg-blue-500/5' : ''"
        @click="statusFilter = statusFilter === 'expiring_90' ? 'all' : 'expiring_90'"
      >
        <div class="flex items-center justify-between text-xs text-muted-foreground">
          <span>Peringatan ({{ criticalDays + 1 }}–{{ warningDays }} Hari)</span>
          <CalendarClock class="size-4 text-blue-600" />
        </div>
        <p class="mt-2 text-2xl font-bold tabular-nums text-blue-600">{{ data.summary.expiring_90_count }}</p>
        <p class="mt-0.5 text-xs text-muted-foreground">Prioritas FEFO berikutnya</p>
      </button>

      <button
        type="button"
        class="rounded-xl border bg-card p-4 text-left shadow-xs transition-colors hover:border-emerald-500/50"
        :class="statusFilter === 'safe' ? 'ring-1 ring-emerald-500 border-emerald-500 bg-emerald-500/5' : ''"
        @click="statusFilter = statusFilter === 'safe' ? 'all' : 'safe'"
      >
        <div class="flex items-center justify-between text-xs text-muted-foreground">
          <span>Stok Aman (&gt; {{ warningDays }} Hari)</span>
          <CheckCircle2 class="size-4 text-emerald-600" />
        </div>
        <p class="mt-2 text-2xl font-bold tabular-nums text-emerald-600">{{ data.summary.safe_count }}</p>
        <p class="mt-0.5 text-xs text-muted-foreground">Total {{ data.summary.total_batches }} batch</p>
      </button>
    </div>

    <!-- Filter Bar & Table -->
    <section class="overflow-hidden rounded-xl border bg-card shadow-xs">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b p-4">
        <div class="flex flex-wrap items-center gap-2">
          <div class="relative w-60">
            <Search class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              v-model="search"
              placeholder="Cari produk, SKU, barcode, batch..."
              class="h-9 pl-9"
            />
          </div>

          <Select :model-value="branchId" @update:model-value="handleBranchChange">
            <SelectTrigger class="h-9 w-[160px]" aria-label="Filter cabang">
              <SelectValue placeholder="Semua Cabang" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Cabang</SelectItem>
              <SelectItem v-for="b in options.branches" :key="b.id" :value="String(b.id)">
                {{ b.name }} ({{ b.code }})
              </SelectItem>
            </SelectContent>
          </Select>

          <Select :model-value="warehouseRole" @update:model-value="handleRoleChange">
            <SelectTrigger class="h-9 w-[165px]" aria-label="Filter peran lokasi">
              <SelectValue placeholder="Semua Peran" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Peran</SelectItem>
              <SelectItem value="pos_primary">Stok Outlet (POS)</SelectItem>
              <SelectItem value="backroom">Gudang Cabang</SelectItem>
              <SelectItem value="distribution_center">Gudang Pusat (DC)</SelectItem>
            </SelectContent>
          </Select>

          <Select :model-value="warehouseId" @update:model-value="handleWarehouseChange">
            <SelectTrigger class="h-9 w-[175px]" aria-label="Filter lokasi gudang">
              <SelectValue placeholder="Semua Lokasi" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Lokasi</SelectItem>
              <SelectItem v-for="w in visibleWarehouses" :key="w.id" :value="String(w.id)">
                {{ w.name }} ({{ w.code }})
              </SelectItem>
            </SelectContent>
          </Select>

          <Select v-model="sortBy">
            <SelectTrigger class="h-9 w-[165px]" aria-label="Urutkan batch">
              <SelectValue placeholder="Urutkan" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="expiry_date">Terdekat Expired</SelectItem>
              <SelectItem value="-expiry_date">Terlama Expired</SelectItem>
              <SelectItem value="product_name">Produk (A–Z)</SelectItem>
              <SelectItem value="-qty_remaining">Sisa Qty Terbanyak</SelectItem>
              <SelectItem v-if="canViewCost" value="-stock_value">Nilai Tertinggi</SelectItem>
            </SelectContent>
          </Select>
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
              <th class="px-4 py-3">Lokasi &amp; Peran</th>
              <th class="px-4 py-3">No. Batch</th>
              <th class="px-4 py-3">Tgl Kedaluwarsa</th>
              <th class="px-4 py-3 text-right">Sisa Qty</th>
              <th v-if="canViewCost" class="px-4 py-3 text-right">Nilai Persediaan</th>
              <th class="px-4 py-3 text-center">Status</th>
              <th class="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody class="divide-y">
            <tr v-for="item in data.items" :key="item.id" class="hover:bg-muted/20">
              <td class="px-4 py-3">
                <button
                  type="button"
                  class="text-left font-medium text-foreground hover:text-primary hover:underline cursor-pointer"
                  @click="openDetail(item)"
                >
                  {{ item.product_name }}
                </button>
                <p class="text-xs text-muted-foreground">
                  {{ item.variant_name ? `${item.variant_name} · ` : '' }}SKU: <span class="font-mono">{{ item.sku }}</span>
                </p>
              </td>
              <td class="px-4 py-3 text-xs">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="font-medium text-foreground">{{ item.warehouse_name }}</span>
                  <Badge
                    variant="outline"
                    class="text-[10px] px-1.5 py-0 whitespace-nowrap"
                    :class="(WAREHOUSE_ROLE_META[item.warehouse_role] ?? WAREHOUSE_ROLE_META.backroom).className"
                  >
                    {{ (WAREHOUSE_ROLE_META[item.warehouse_role] ?? WAREHOUSE_ROLE_META.backroom).label }}
                  </Badge>
                </div>
                <p class="text-[11px] text-muted-foreground mt-0.5">
                  {{ item.branches?.length ? item.branches.map(b => b.name).join(', ') : 'Gudang Pusat / Independen' }}
                </p>
              </td>
              <td class="px-4 py-3 font-mono text-xs">{{ item.batch_number }}</td>
              <td class="px-4 py-3 whitespace-nowrap text-xs font-medium">
                {{ formatLocalDate(item.expiry_date) }}
              </td>
              <td class="px-4 py-3 text-right whitespace-nowrap">
                <div class="flex items-center justify-end gap-1.5">
                  <span class="font-mono font-semibold tabular-nums">
                    {{ qtyFmt.format(Number(item.quantity)) }}
                  </span>
                  <span class="text-xs text-muted-foreground">{{ item.base_unit_code || item.base_unit_name }}</span>
                  <Badge
                    v-if="item.has_drift"
                    variant="outline"
                    class="border-destructive/40 bg-destructive/10 text-destructive text-[10px] px-1.5 py-0"
                    :title="`Total batch (${qtyFmt.format(item.variant_batches_total)}) berbeda dari On Hand gudang (${qtyFmt.format(item.warehouse_on_hand)})`"
                  >
                    Selisih
                  </Badge>
                </div>
              </td>
              <td v-if="canViewCost" class="px-4 py-3 text-right whitespace-nowrap font-mono text-xs text-muted-foreground">
                {{ item.stock_value !== null ? currency.format(Number(item.stock_value)) : '—' }}
              </td>
              <td class="px-4 py-3 text-center whitespace-nowrap">
                <Badge variant="outline" :class="statusBadgeClass(item.expiry_status)" class="text-[11px]">
                  {{ daysLabel(item.days_until_expiry) }}
                </Badge>
              </td>
              <td class="px-4 py-3 text-right whitespace-nowrap">
                <div class="flex items-center justify-end gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    class="size-8"
                    title="Lihat detail & riwayat traceability lot"
                    @click="openDetail(item)"
                  >
                    <Eye class="size-4" />
                  </Button>
                  <Button
                    v-if="canWriteOff && Number(item.quantity) > 0"
                    variant="ghost"
                    size="icon"
                    class="size-8 text-destructive hover:text-destructive"
                    title="Musnahkan batch (Expiry Write-Off)"
                    @click="openWriteOff(item)"
                  >
                    <Trash2 class="size-4" />
                  </Button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Pagination Footer -->
      <div
        v-if="data.meta.total > 0"
        class="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/15 px-4 py-3 text-xs text-muted-foreground"
      >
        <span>
          Menampilkan <strong>{{ data.items.length }}</strong> dari <strong>{{ data.meta.total }}</strong> batch
          (Halaman {{ data.meta.current_page }} / {{ data.meta.last_page }})
        </span>
        <div class="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            class="h-8 px-2.5 text-xs"
            :disabled="loading || data.meta.current_page <= 1"
            @click="page = Math.max(1, page - 1)"
          >
            <ChevronLeft class="size-3.5 mr-1" /> Sebelumnya
          </Button>
          <Button
            variant="outline"
            size="sm"
            class="h-8 px-2.5 text-xs"
            :disabled="loading || data.meta.current_page >= data.meta.last_page"
            @click="page = Math.min(data.meta.last_page, page + 1)"
          >
            Berikutnya <ChevronRight class="size-3.5 ml-1" />
          </Button>
        </div>
      </div>
    </section>

    <StockBatchDetailDialog
      v-model:open="showDetailDialog"
      :batch-item="selectedBatch"
      :can-write-off="canWriteOff"
      @write-off="openWriteOff"
    />

    <StockBatchWriteOffDialog
      v-model:open="showWriteOffDialog"
      :batch-item="selectedBatch"
      @completed="fetchMonitoring"
    />
  </main>
</template>
