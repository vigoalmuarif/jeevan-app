<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Download,
  Printer,
  RefreshCw,
  Search,
  Wallet,
} from '@lucide/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DateRangePicker, type DateRangePreset } from '@/components/ui/date-picker'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type {
  StockCardResponse,
  StockMutationFilterOptions,
  StockMutationVariantOption,
} from '@/core/types/stock-mutation.types'
import { normalizeError } from '@/lib/errors'
import { toast } from 'vue-sonner'
import { getMutationTypeMeta } from '../../config/mutation-type-meta'
import { WAREHOUSE_ROLE_META } from '../../config/warehouse-stock-columns'
import { stockMutationService } from '../../services/stock-mutation.service'

const props = defineProps<{
  filterOptions: StockMutationFilterOptions
  optionsLoading?: boolean
  initialWarehouseId?: number | null
  initialVariantId?: number | null
  initialDateFrom?: string | null
  initialDateTo?: string | null
}>()

const qtyFmt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })
const currencyFmt = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})
const dateOnlyFmt = new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
const timeOnlyFmt = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' })

function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function getDefaultMonthStart(): string {
  const now = new Date()
  return toLocalIsoDate(new Date(now.getFullYear(), now.getMonth(), 1))
}

function getTodayIso(): string {
  return toLocalIsoDate(new Date())
}

const datePresets = computed<DateRangePreset[]>(() => {
  const today = new Date()
  const todayIso = toLocalIsoDate(today)
  const monthStartIso = getDefaultMonthStart()
  const d7 = new Date(today)
  d7.setDate(d7.getDate() - 6)
  const d30 = new Date(today)
  d30.setDate(d30.getDate() - 29)
  const d90 = new Date(today)
  d90.setDate(d90.getDate() - 89)

  return [
    { label: 'Hari Ini', from: todayIso, to: todayIso },
    { label: '7 Hari Terakhir', from: toLocalIsoDate(d7), to: todayIso },
    { label: '30 Hari Terakhir', from: toLocalIsoDate(d30), to: todayIso },
    { label: 'Bulan Ini', from: monthStartIso, to: todayIso },
    { label: '90 Hari Terakhir', from: toLocalIsoDate(d90), to: todayIso },
    { label: 'Semua Periode', from: null, to: null },
  ]
})

const selectedWarehouseId = ref<string>(props.initialWarehouseId ? String(props.initialWarehouseId) : '')
const selectedVariantId = ref<number | null>(props.initialVariantId ?? null)
const selectedVariantLabel = ref<string>('')
const dateFrom = ref<string | undefined>(props.initialDateFrom ?? getDefaultMonthStart())
const dateTo = ref<string | undefined>(props.initialDateTo ?? getTodayIso())
const page = ref(1)
const perPage = ref(50)

const variantPickerOpen = ref(false)
const variantSearch = ref('')
const variantOptions = ref<StockMutationVariantOption[]>([])
const variantLoading = ref(false)
let variantSearchTimer: ReturnType<typeof setTimeout> | null = null

const loading = ref(false)
const exporting = ref(false)
const errorMessage = ref<string | null>(null)
const card = ref<StockCardResponse | null>(null)

const uniqueWarehouses = computed(() => {
  return [...new Map(props.filterOptions.warehouses.map(w => [w.id, w])).values()]
})

const baseUnit = computed(() => card.value?.product.base_unit_code || card.value?.product.base_unit_name || '')
const canLoadCard = computed(() => Boolean(selectedWarehouseId.value && selectedVariantId.value))
const warehouseRoleMeta = computed(() => {
  const role = card.value?.warehouse.warehouse_role ?? 'backroom'
  return WAREHOUSE_ROLE_META[role] ?? WAREHOUSE_ROLE_META.backroom
})
const warehouseBranchesText = computed(() => {
  const branches = card.value?.warehouse.branches ?? []
  return branches.length > 0 ? branches.map(b => b.name).join(', ') : 'Gudang Pusat (DC)'
})

function formatDateParts(iso?: string | null): { date: string; time: string } {
  if (!iso) return { date: '—', time: '' }
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return { date: iso, time: '' }
  return {
    date: dateOnlyFmt.format(parsed),
    time: timeOnlyFmt.format(parsed),
  }
}

async function fetchVariantOptions(searchTerm = '') {
  variantLoading.value = true
  try {
    variantOptions.value = await stockMutationService.getVariantOptions({
      search: searchTerm.trim() || undefined,
      warehouse_id: selectedWarehouseId.value ? Number(selectedWarehouseId.value) : undefined,
      limit: 30,
    })
    if (selectedVariantId.value && !selectedVariantLabel.value) {
      const found = variantOptions.value.find(v => v.product_variant_id === selectedVariantId.value)
      if (found) {
        selectedVariantLabel.value = `${found.product_name}${found.variant_name ? ` — ${found.variant_name}` : ''} (${found.sku})`
      }
    }
  } catch (error) {
    toast.error(normalizeError(error).message)
  } finally {
    variantLoading.value = false
  }
}

function scheduleVariantSearch(term: string) {
  if (variantSearchTimer) clearTimeout(variantSearchTimer)
  variantSearchTimer = setTimeout(() => {
    void fetchVariantOptions(term)
  }, 250)
}

function selectVariant(option: StockMutationVariantOption) {
  selectedVariantId.value = option.product_variant_id
  selectedVariantLabel.value = `${option.product_name}${option.variant_name ? ` — ${option.variant_name}` : ''} (${option.sku})`
  variantPickerOpen.value = false
  page.value = 1
  void loadStockCard()
}

async function loadStockCard() {
  if (!selectedWarehouseId.value || !selectedVariantId.value) {
    card.value = null
    return
  }

  loading.value = true
  errorMessage.value = null
  try {
    const result = await stockMutationService.getStockCard({
      warehouse_id: Number(selectedWarehouseId.value),
      product_variant_id: selectedVariantId.value,
      date_from: dateFrom.value || null,
      date_to: dateTo.value || null,
      page: page.value,
      per_page: perPage.value,
    })
    card.value = result
    selectedVariantLabel.value = `${result.product.product_name}${result.product.variant_name ? ` — ${result.product.variant_name}` : ''} (${result.product.sku})`
  } catch (error) {
    errorMessage.value = normalizeError(error).message
  } finally {
    loading.value = false
  }
}

function handleDateRangeChange() {
  page.value = 1
  if (canLoadCard.value) {
    void loadStockCard()
  }
}

async function handleExportCsv() {
  if (!selectedWarehouseId.value || !selectedVariantId.value) return
  exporting.value = true
  try {
    await stockMutationService.exportStockCardCsv({
      warehouse_id: Number(selectedWarehouseId.value),
      product_variant_id: selectedVariantId.value,
      date_from: dateFrom.value || null,
      date_to: dateTo.value || null,
    })
    toast.success('Kartu Stok berhasil diunduh dalam format CSV.')
  } catch (error) {
    toast.error(normalizeError(error).message)
  } finally {
    exporting.value = false
  }
}

function handlePrint() {
  window.print()
}

function goToPage(target: number) {
  if (!card.value) return
  if (target < 1 || target > card.value.meta.last_page) return
  page.value = target
  void loadStockCard()
}

watch(variantSearch, term => scheduleVariantSearch(term))

watch(variantPickerOpen, (isOpen) => {
  if (isOpen) {
    void fetchVariantOptions(variantSearch.value)
  }
})

watch(selectedWarehouseId, () => {
  page.value = 1
  if (canLoadCard.value) {
    void loadStockCard()
  }
})

watch(
  [() => props.initialWarehouseId, () => props.initialVariantId, () => props.initialDateFrom, () => props.initialDateTo],
  ([whId, varId, from, to]) => {
    let changed = false
    if (whId && String(whId) !== selectedWarehouseId.value) {
      selectedWarehouseId.value = String(whId)
      changed = true
    }
    if (varId && varId !== selectedVariantId.value) {
      selectedVariantId.value = varId
      selectedVariantLabel.value = ''
      changed = true
    }
    if (from !== undefined && from !== null && from !== dateFrom.value) {
      dateFrom.value = from
      changed = true
    }
    if (to !== undefined && to !== null && to !== dateTo.value) {
      dateTo.value = to
      changed = true
    }
    if (changed && selectedWarehouseId.value && selectedVariantId.value) {
      page.value = 1
      void loadStockCard()
    }
  },
)

onMounted(() => {
  if (canLoadCard.value) {
    void loadStockCard()
  }
})

defineExpose({
  openFor(warehouseId: number, productVariantId: number, variantLabel?: string) {
    selectedWarehouseId.value = String(warehouseId)
    selectedVariantId.value = productVariantId
    selectedVariantLabel.value = variantLabel ?? ''
    page.value = 1
    void loadStockCard()
  },
})
</script>

<template>
  <div class="flex flex-col gap-5">
    <!-- Panel Filter Selektor Kartu Stok -->
    <div class="rounded-xl border border-border/70 bg-card p-5 shadow-2xs space-y-4 print:hidden">
      <div class="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
        <!-- Pilih Gudang (Full Automatic Width) -->
        <div class="md:col-span-4 space-y-1.5">
          <label class="text-xs font-medium text-muted-foreground">Gudang / Lokasi</label>
          <Select v-model="selectedWarehouseId" :disabled="optionsLoading">
            <SelectTrigger class="h-9 w-full" aria-label="Pilih gudang untuk kartu stok">
              <SelectValue placeholder="Pilih gudang atau lokasi..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="w in uniqueWarehouses" :key="w.id" :value="String(w.id)">
                {{ w.name }} ({{ w.code }})
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <!-- Pilih Produk / Varian -->
        <div class="md:col-span-4 space-y-1.5">
          <label class="text-xs font-medium text-muted-foreground">Produk / Varian</label>
          <Popover v-model:open="variantPickerOpen">
            <PopoverTrigger as-child>
              <Button
                variant="outline"
                role="combobox"
                class="h-9 w-full justify-between font-normal text-left"
                :class="!selectedVariantLabel && 'text-muted-foreground'"
              >
                <span class="truncate">
                  {{ selectedVariantLabel || 'Cari & pilih produk atau SKU...' }}
                </span>
                <ChevronsUpDown class="ml-2 size-4 shrink-0 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent class="w-[360px] p-0 overflow-hidden" align="start">
              <div class="flex items-center gap-2 px-3 py-2.5 border-b border-border/60">
                <Search class="size-4 text-muted-foreground shrink-0" />
                <Input
                  v-model="variantSearch"
                  placeholder="Ketik nama produk, SKU, atau barcode..."
                  class="h-7 border-0 p-0 shadow-none focus-visible:ring-0 text-sm"
                />
              </div>
              <div class="max-h-64 overflow-y-auto p-1.5 space-y-0.5">
                <div v-if="variantLoading" class="py-8 text-center text-xs text-muted-foreground">
                  Memuat daftar produk...
                </div>
                <div v-else-if="variantOptions.length === 0" class="py-8 text-center text-xs text-muted-foreground">
                  Produk tidak ditemukan.
                </div>
                <button
                  v-for="opt in variantOptions"
                  v-else
                  :key="opt.product_variant_id"
                  type="button"
                  class="w-full rounded-lg px-2.5 py-2 text-left transition-colors flex items-center justify-between gap-2 cursor-pointer"
                  :class="
                    opt.product_variant_id === selectedVariantId
                      ? 'bg-primary/10 text-primary'
                      : 'hover:bg-accent'
                  "
                  @click="selectVariant(opt)"
                >
                  <div class="min-w-0 flex items-center gap-2">
                    <Check
                      class="size-3.5 shrink-0 transition-opacity"
                      :class="opt.product_variant_id === selectedVariantId ? 'opacity-100' : 'opacity-0'"
                    />
                    <div class="min-w-0">
                      <p class="truncate text-sm font-medium">
                        {{ opt.product_name }}
                        <span v-if="opt.variant_name" class="font-normal text-muted-foreground">· {{ opt.variant_name }}</span>
                      </p>
                      <p class="text-xs text-muted-foreground tabular-nums">{{ opt.sku }}</p>
                    </div>
                  </div>
                  <span
                    v-if="opt.current_quantity !== null"
                    class="shrink-0 text-xs font-medium text-muted-foreground tabular-nums"
                  >
                    {{ qtyFmt.format(opt.current_quantity) }} {{ opt.base_unit_code }}
                  </span>
                </button>
              </div>
            </PopoverContent>
          </Popover>
        </div>

        <!-- Rentang Tanggal (shadcn-vue DateRangePicker) -->
        <div class="md:col-span-4 space-y-1.5">
          <label class="text-xs font-medium text-muted-foreground">Periode Tanggal</label>
          <DateRangePicker
            v-model:date-from="dateFrom"
            v-model:date-to="dateTo"
            placeholder="Semua periode"
            :presets="datePresets"
            align="end"
            class="h-9 w-full"
            @change="handleDateRangeChange"
          />
        </div>
      </div>

      <!-- Baris Aksi Kartu Stok -->
      <div class="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border/60">
        <p class="text-xs text-muted-foreground">
          Menampilkan saldo awal, rincian mutasi kronologis, dan saldo akhir per item.
        </p>
        <div class="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            class="h-8 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
            :disabled="!canLoadCard || loading"
            @click="() => { page = 1; loadStockCard() }"
          >
            <RefreshCw class="size-3.5" :class="loading ? 'animate-spin' : ''" />
            Muat Ulang
          </Button>
          <Button
            variant="outline"
            size="sm"
            class="h-8 gap-1.5 text-xs"
            :disabled="!card || exporting"
            @click="handleExportCsv"
          >
            <Download class="size-3.5" />
            {{ exporting ? 'Mengunduh...' : 'Export CSV' }}
          </Button>
          <Button
            variant="outline"
            size="sm"
            class="h-8 gap-1.5 text-xs"
            :disabled="!card"
            @click="handlePrint"
          >
            <Printer class="size-3.5" /> Cetak
          </Button>
        </div>
      </div>
    </div>

    <!-- Empty Prompt -->
    <div
      v-if="!canLoadCard"
      class="rounded-xl border border-dashed border-border/80 bg-card/50 py-16 px-6 text-center flex flex-col items-center gap-3"
    >
      <div class="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <BookOpen class="size-5" />
      </div>
      <div class="space-y-1 max-w-md">
        <h3 class="text-base font-semibold tracking-tight text-foreground">Pilih Gudang &amp; Produk</h3>
        <p class="text-sm text-muted-foreground leading-relaxed">
          Pilih lokasi gudang dan produk di atas untuk meninjau Kartu Stok lengkap dengan Saldo Awal, pergerakan Masuk/Keluar kronologis, jejak batch, dan Saldo Akhir.
        </p>
      </div>
    </div>

    <!-- Loading Skeleton -->
    <div v-else-if="loading && !card" class="space-y-4">
      <Skeleton class="h-20 w-full rounded-xl" />
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Skeleton v-for="i in 4" :key="i" class="h-28 w-full rounded-xl" />
      </div>
      <Skeleton class="h-72 w-full rounded-xl" />
    </div>

    <!-- Error State -->
    <Alert v-else-if="errorMessage" variant="destructive">
      <AlertCircle class="size-4" />
      <AlertTitle>Gagal memuat Kartu Stok</AlertTitle>
      <AlertDescription class="flex items-center justify-between gap-2">
        <span>{{ errorMessage }}</span>
        <Button variant="outline" size="sm" @click="loadStockCard">Coba lagi</Button>
      </AlertDescription>
    </Alert>

    <!-- Konten Kartu Stok -->
    <template v-else-if="card">
      <!-- Header Identitas Item & Gudang -->
      <div class="rounded-xl border border-border/70 bg-card px-5 py-4 shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div class="space-y-1">
          <div class="flex items-center gap-2 flex-wrap">
            <h2 class="text-lg font-semibold tracking-tight text-foreground">{{ card.product.product_name }}</h2>
            <Badge v-if="card.product.variant_name" variant="secondary" class="rounded-full text-xs font-medium">
              {{ card.product.variant_name }}
            </Badge>
            <Badge v-if="card.product.is_deleted" variant="outline" class="rounded-full text-xs text-muted-foreground">
              Produk Arsip
            </Badge>
          </div>
          <div class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span class="tabular-nums">{{ card.product.sku }}</span>
            <span class="text-border">•</span>
            <span class="font-medium text-foreground">{{ card.warehouse.name }}</span>
            <Badge variant="outline" class="rounded-full text-[10px] px-2 py-0 font-medium" :class="warehouseRoleMeta.className">
              {{ warehouseRoleMeta.label }}
            </Badge>
            <span class="text-border">•</span>
            <span>{{ warehouseBranchesText }}</span>
          </div>
        </div>
        <div class="text-xs text-muted-foreground sm:text-right space-y-0.5 tabular-nums">
          <p class="font-medium text-foreground">
            Periode {{ card.period.date_from || 'Awal' }} – {{ card.period.date_to || 'Sekarang' }}
          </p>
          <p>{{ card.period.timezone }} · Satuan {{ baseUnit || 'Unit' }}</p>
        </div>
      </div>

      <!-- Peringatan Drift Integritas -->
      <Alert v-if="card.integrity.has_drift" variant="destructive">
        <AlertTriangle class="size-4" />
        <AlertTitle>Terdeteksi Selisih Integritas Buku Besar Stok</AlertTitle>
        <AlertDescription class="text-xs leading-relaxed">
          Saldo mutasi terakhir di buku besar (<strong>{{ qtyFmt.format(card.integrity.ledger_latest_qty) }} {{ baseUnit }}</strong>)
          berbeda dengan saldo berjalan pada posisi stok (<strong>{{ qtyFmt.format(card.integrity.current_stock_qty) }} {{ baseUnit }}</strong>;
          selisih <strong>{{ card.integrity.drift_qty > 0 ? '+' : '' }}{{ qtyFmt.format(card.integrity.drift_qty) }}</strong>).
          Segera lakukan audit rekonsiliasi.
        </AlertDescription>
      </Alert>

      <!-- 4 KPI Kartu Stok -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium text-muted-foreground">Saldo Awal Periode</span>
            <span class="flex size-8 items-center justify-center rounded-lg bg-muted/70 text-muted-foreground">
              <Wallet class="size-4" />
            </span>
          </div>
          <p class="mt-2.5 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {{ qtyFmt.format(card.opening.quantity) }}
            <span class="text-xs font-normal text-muted-foreground ml-1">{{ baseUnit }}</span>
          </p>
          <p v-if="card.can_view_cost && card.opening.value !== null" class="mt-1 text-xs text-muted-foreground tabular-nums">
            Nilai {{ currencyFmt.format(card.opening.value) }}
          </p>
          <p v-else class="mt-1 text-xs text-muted-foreground">Posisi sebelum periode</p>
        </div>

        <div class="rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium text-muted-foreground">Total Masuk ({{ card.summary.in_count }}x)</span>
            <span class="flex size-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <ArrowDownLeft class="size-4" />
            </span>
          </div>
          <p class="mt-2.5 text-2xl font-semibold tracking-tight tabular-nums text-emerald-600 dark:text-emerald-400">
            +{{ qtyFmt.format(card.summary.total_in_qty) }}
            <span class="text-xs font-normal text-muted-foreground ml-1">{{ baseUnit }}</span>
          </p>
          <p v-if="card.can_view_cost && card.summary.total_in_value !== null" class="mt-1 text-xs text-muted-foreground tabular-nums">
            Nilai +{{ currencyFmt.format(card.summary.total_in_value) }}
          </p>
          <p v-else class="mt-1 text-xs text-muted-foreground">Penambahan dalam periode</p>
        </div>

        <div class="rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium text-muted-foreground">Total Keluar ({{ card.summary.out_count }}x)</span>
            <span class="flex size-8 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
              <ArrowUpRight class="size-4" />
            </span>
          </div>
          <p class="mt-2.5 text-2xl font-semibold tracking-tight tabular-nums text-rose-600 dark:text-rose-400">
            -{{ qtyFmt.format(card.summary.total_out_qty) }}
            <span class="text-xs font-normal text-muted-foreground ml-1">{{ baseUnit }}</span>
          </p>
          <p v-if="card.can_view_cost && card.summary.total_out_value !== null" class="mt-1 text-xs text-muted-foreground tabular-nums">
            Nilai -{{ currencyFmt.format(card.summary.total_out_value) }}
          </p>
          <p v-else class="mt-1 text-xs text-muted-foreground">Pengurangan dalam periode</p>
        </div>

        <div class="rounded-xl border border-border/70 bg-card p-4 shadow-2xs">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium text-muted-foreground">Saldo Akhir Periode</span>
            <span class="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <BookOpen class="size-4" />
            </span>
          </div>
          <p class="mt-2.5 text-2xl font-semibold tracking-tight tabular-nums text-primary">
            {{ qtyFmt.format(card.closing.quantity) }}
            <span class="text-xs font-normal text-muted-foreground ml-1">{{ baseUnit }}</span>
          </p>
          <p v-if="card.can_view_cost && card.closing.value !== null" class="mt-1 text-xs text-muted-foreground tabular-nums">
            Nilai {{ currencyFmt.format(card.closing.value) }}
          </p>
          <p v-else class="mt-1 text-xs text-muted-foreground">Saldo penutup periode</p>
        </div>
      </div>

      <!-- Tabel Kronologis Kartu Stok -->
      <div class="rounded-xl border border-border/70 bg-card shadow-2xs overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow class="bg-muted/30 hover:bg-muted/30">
              <TableHead class="text-xs font-medium whitespace-nowrap py-3">Waktu</TableHead>
              <TableHead class="text-xs font-medium py-3">Aktivitas &amp; Referensi</TableHead>
              <TableHead class="text-xs font-medium py-3">Batch / Lot</TableHead>
              <TableHead class="text-xs font-medium text-right whitespace-nowrap py-3">Masuk</TableHead>
              <TableHead class="text-xs font-medium text-right whitespace-nowrap py-3">Keluar</TableHead>
              <TableHead class="text-xs font-medium text-right whitespace-nowrap py-3">Saldo</TableHead>
              <template v-if="card.can_view_cost">
                <TableHead class="text-xs font-medium text-right whitespace-nowrap py-3">HPP / Unit</TableHead>
                <TableHead class="text-xs font-medium text-right whitespace-nowrap py-3">Nilai Mutasi</TableHead>
                <TableHead class="text-xs font-medium text-right whitespace-nowrap py-3">Nilai Saldo</TableHead>
              </template>
              <TableHead class="text-xs font-medium whitespace-nowrap py-3">Petugas</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <!-- Baris Saldo Awal -->
            <TableRow v-if="card.meta.current_page === 1" class="bg-muted/25 hover:bg-muted/25">
              <TableCell class="py-3 text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                {{ card.period.date_from || 'Awal' }}
              </TableCell>
              <TableCell colspan="2" class="py-3 text-xs font-semibold uppercase tracking-wide text-foreground">
                Saldo Awal Periode
              </TableCell>
              <TableCell class="py-3 text-right text-sm text-muted-foreground tabular-nums">—</TableCell>
              <TableCell class="py-3 text-right text-sm text-muted-foreground tabular-nums">—</TableCell>
              <TableCell class="py-3 text-right text-sm font-semibold text-foreground tabular-nums whitespace-nowrap">
                {{ qtyFmt.format(card.opening.quantity) }}
                <span class="text-xs font-normal text-muted-foreground ml-1">{{ baseUnit }}</span>
              </TableCell>
              <template v-if="card.can_view_cost">
                <TableCell class="py-3 text-right text-sm text-muted-foreground tabular-nums whitespace-nowrap">
                  {{ card.opening.avg_cost !== null ? currencyFmt.format(card.opening.avg_cost) : '—' }}
                </TableCell>
                <TableCell class="py-3 text-right text-sm text-muted-foreground tabular-nums">—</TableCell>
                <TableCell class="py-3 text-right text-sm font-semibold text-foreground tabular-nums whitespace-nowrap">
                  {{ card.opening.value !== null ? currencyFmt.format(card.opening.value) : '—' }}
                </TableCell>
              </template>
              <TableCell class="py-3 text-xs text-muted-foreground">—</TableCell>
            </TableRow>

            <!-- Baris Mutasi Kronologis -->
            <TableRow v-for="row in card.items" :key="row.id" class="hover:bg-muted/20 transition-colors">
              <TableCell class="py-3 whitespace-nowrap tabular-nums">
                <div class="flex flex-col leading-tight">
                  <span class="text-sm font-medium text-foreground">{{ formatDateParts(row.mutated_at).date }}</span>
                  <span class="text-xs text-muted-foreground mt-0.5">{{ formatDateParts(row.mutated_at).time }}</span>
                </div>
              </TableCell>
              <TableCell class="py-3">
                <div class="flex flex-col gap-1">
                  <div class="flex items-center gap-2 flex-wrap">
                    <Badge
                      variant="outline"
                      class="rounded-full text-[11px] font-medium px-2.5 py-0.5"
                      :class="getMutationTypeMeta(row.mutation_type).badgeClass"
                    >
                      {{ row.mutation_type_label }}
                    </Badge>
                    <span v-if="row.reference_number" class="text-sm font-medium text-foreground tabular-nums">
                      {{ row.reference_number }}
                    </span>
                  </div>
                  <p v-if="row.notes" class="text-xs text-muted-foreground line-clamp-1" :title="row.notes">
                    {{ row.notes }}
                  </p>
                </div>
              </TableCell>
              <TableCell class="py-3">
                <div v-if="row.batches.length > 0" class="flex flex-wrap gap-1">
                  <Badge
                    v-for="b in row.batches"
                    :key="`${row.id}-${b.stock_batch_id}`"
                    variant="secondary"
                    class="rounded-full text-[11px] font-normal px-2 py-0.5 tabular-nums"
                  >
                    {{ b.batch_number || '—' }} ({{ b.quantity > 0 ? '+' : '' }}{{ qtyFmt.format(b.quantity) }})
                  </Badge>
                </div>
                <span v-else class="text-xs text-muted-foreground">—</span>
              </TableCell>
              <TableCell class="py-3 text-right text-sm tabular-nums whitespace-nowrap">
                <span v-if="row.in_qty > 0" class="font-semibold text-emerald-600 dark:text-emerald-400">
                  +{{ qtyFmt.format(row.in_qty) }}
                </span>
                <span v-else class="text-muted-foreground">—</span>
              </TableCell>
              <TableCell class="py-3 text-right text-sm tabular-nums whitespace-nowrap">
                <span v-if="row.out_qty > 0" class="font-semibold text-rose-600 dark:text-rose-400">
                  -{{ qtyFmt.format(row.out_qty) }}
                </span>
                <span v-else class="text-muted-foreground">—</span>
              </TableCell>
              <TableCell class="py-3 text-right text-sm font-semibold tabular-nums whitespace-nowrap text-foreground">
                {{ qtyFmt.format(row.quantity_after) }}
              </TableCell>
              <template v-if="card.can_view_cost">
                <TableCell class="py-3 text-right text-sm tabular-nums whitespace-nowrap text-muted-foreground">
                  {{ row.unit_cost !== null ? currencyFmt.format(row.unit_cost) : '—' }}
                </TableCell>
                <TableCell
                  class="py-3 text-right text-sm tabular-nums whitespace-nowrap font-medium"
                  :class="(row.total_cost ?? 0) >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'"
                >
                  {{ row.total_cost !== null ? `${row.total_cost > 0 ? '+' : ''}${currencyFmt.format(row.total_cost)}` : '—' }}
                </TableCell>
                <TableCell class="py-3 text-right text-sm tabular-nums whitespace-nowrap font-medium text-foreground">
                  {{ row.balance_value !== null ? currencyFmt.format(row.balance_value) : '—' }}
                </TableCell>
              </template>
              <TableCell class="py-3 whitespace-nowrap text-sm text-muted-foreground">
                {{ row.actor_name || 'Sistem' }}
              </TableCell>
            </TableRow>

            <TableRow v-if="card.items.length === 0">
              <TableCell :colspan="card.can_view_cost ? 10 : 7" class="h-20 text-center text-sm text-muted-foreground">
                Tidak ada pergerakan mutasi pada rentang tanggal ini.
              </TableCell>
            </TableRow>

            <!-- Baris Saldo Akhir -->
            <TableRow
              v-if="card.meta.current_page === card.meta.last_page"
              class="bg-primary/[0.04] hover:bg-primary/[0.04] border-t-2 border-border"
            >
              <TableCell class="py-3.5 text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                {{ card.period.date_to || 'Sekarang' }}
              </TableCell>
              <TableCell colspan="2" class="py-3.5 text-xs font-semibold uppercase tracking-wide text-primary">
                Saldo Akhir Periode ({{ card.summary.total_mutations }} mutasi)
              </TableCell>
              <TableCell class="py-3.5 text-right text-sm font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                +{{ qtyFmt.format(card.summary.total_in_qty) }}
              </TableCell>
              <TableCell class="py-3.5 text-right text-sm font-semibold text-rose-600 dark:text-rose-400 tabular-nums whitespace-nowrap">
                -{{ qtyFmt.format(card.summary.total_out_qty) }}
              </TableCell>
              <TableCell class="py-3.5 text-right text-sm font-semibold text-primary tabular-nums whitespace-nowrap">
                {{ qtyFmt.format(card.closing.quantity) }}
                <span class="text-xs font-normal text-muted-foreground ml-1">{{ baseUnit }}</span>
              </TableCell>
              <template v-if="card.can_view_cost">
                <TableCell class="py-3.5 text-right text-sm text-muted-foreground tabular-nums whitespace-nowrap">
                  {{ card.closing.avg_cost !== null ? currencyFmt.format(card.closing.avg_cost) : '—' }}
                </TableCell>
                <TableCell class="py-3.5 text-right text-sm font-semibold tabular-nums whitespace-nowrap">
                  {{ card.summary.net_value !== null ? `${card.summary.net_value > 0 ? '+' : ''}${currencyFmt.format(card.summary.net_value)}` : '—' }}
                </TableCell>
                <TableCell class="py-3.5 text-right text-sm font-semibold text-primary tabular-nums whitespace-nowrap">
                  {{ card.closing.value !== null ? currencyFmt.format(card.closing.value) : '—' }}
                </TableCell>
              </template>
              <TableCell />
            </TableRow>
          </TableBody>
        </Table>
      </div>

      <!-- Pagination Kartu Stok -->
      <div
        v-if="card.meta.last_page > 1"
        class="flex items-center justify-between text-xs text-muted-foreground print:hidden"
      >
        <span class="tabular-nums">
          Halaman {{ card.meta.current_page }} dari {{ card.meta.last_page }} · Total {{ card.meta.total }} mutasi
        </span>
        <div class="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            class="h-8 gap-1 text-xs"
            :disabled="card.meta.current_page <= 1 || loading"
            @click="goToPage(card.meta.current_page - 1)"
          >
            <ChevronLeft class="size-3.5" /> Sebelumnya
          </Button>
          <Button
            variant="outline"
            size="sm"
            class="h-8 gap-1 text-xs"
            :disabled="card.meta.current_page >= card.meta.last_page || loading"
            @click="goToPage(card.meta.current_page + 1)"
          >
            Berikutnya <ChevronRight class="size-3.5" />
          </Button>
        </div>
      </div>
    </template>
  </div>
</template>
