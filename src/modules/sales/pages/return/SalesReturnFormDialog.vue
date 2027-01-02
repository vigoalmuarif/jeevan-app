<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import axios from 'axios'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { ArrowLeftRight, Banknote, Loader2, Plus, RotateCcw, Search, Trash2 } from '@lucide/vue'
import { reasonCodeService } from '@/modules/settings/services/reason-code.service'
import type { ReasonCodeItem } from '@/modules/settings/types/reason-code.types'
import { salesService } from '../../services/sales.service'
import type {
  PosCatalogItem,
  PosPaymentMethodOption,
  ReturnableTransaction,
  ReturnFeeBearer,
  SalesPaymentMethod,
  SalesReturn,
  SalesReturnType,
} from '../../types/sales.types'
import { extractApiError, formatDateTime, formatRupiah } from '../../utils/format'

const props = defineProps<{
  open: boolean
  paymentMethods: PosPaymentMethodOption[]
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'created', record: SalesReturn): void
}>()

interface DraftReturnLine {
  sales_transaction_item_id: number
  product_variant_unit_id: number
  product_name: string
  variant_name: string | null
  unit_name: string
  remaining_quantity: number
  refundable_unit_amount: number
  track_stock: boolean
  selected: boolean
  quantity: number
  restock: boolean
}

interface DraftExchangeLine {
  product_variant_unit_id: number
  product_name: string
  variant_name: string | null
  unit_name: string
  quantity: number
  unit_price: number
}

const searchQuery = ref('')
const loadingTx = ref(false)
const transactions = ref<ReturnableTransaction[]>([])
const selectedTx = ref<ReturnableTransaction | null>(null)
const returnType = ref<SalesReturnType>('refund')
const draftLines = ref<DraftReturnLine[]>([])
const exchangeLines = ref<DraftExchangeLine[]>([])
const catalogQuery = ref('')
const loadingCatalog = ref(false)
const catalogResults = ref<PosCatalogItem[]>([])
const catalogSearched = ref(false)
const refundMethod = ref<SalesPaymentMethod>('cash')
const returnFee = ref<number>(0)
const returnFeeBearer = ref<ReturnFeeBearer>('customer')
const reason = ref('')
const masterReturnReasons = ref<ReasonCodeItem[]>([])
const submitting = ref(false)
const errorMessage = ref('')

async function loadMasterReturnReasons() {
  if (masterReturnReasons.value.length > 0) return
  try {
    masterReturnReasons.value = await reasonCodeService.options('sales_return')
  } catch {
    masterReturnReasons.value = []
  }
}

function applyMasterReturnReason(item: ReasonCodeItem) {
  reason.value = `[${item.code}] ${item.name}`
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) void loadMasterReturnReasons()
  },
)

let searchTimer: ReturnType<typeof setTimeout> | null = null
let catalogSearchTimer: ReturnType<typeof setTimeout> | null = null
let abortController: AbortController | null = null
let catalogAbortController: AbortController | null = null

async function loadReturnableTransactions(q = '') {
  abortController?.abort()
  abortController = new AbortController()
  loadingTx.value = true
  try {
    transactions.value = await salesService.getReturnableTransactions(
      { search: q.trim() || undefined, limit: 20 },
      abortController.signal,
    )
  } catch (err) {
    if (!axios.isCancel(err)) {
      errorMessage.value = extractApiError(err, 'Gagal memuat daftar transaksi.')
    }
  } finally {
    loadingTx.value = false
  }
}

async function searchReplacementCatalog(q: string) {
  if (!selectedTx.value) return
  const trimmed = q.trim()
  if (!trimmed) {
    catalogResults.value = []
    catalogSearched.value = false
    return
  }
  catalogAbortController?.abort()
  catalogAbortController = new AbortController()
  loadingCatalog.value = true
  catalogSearched.value = false
  try {
    const res = await salesService.searchExchangeProducts(
      {
        branch_id: selectedTx.value.branch_id,
        search: trimmed,
        per_page: 10,
      },
      catalogAbortController.signal,
    )
    catalogResults.value = res.data
    catalogSearched.value = true
  } catch (err) {
    if (!axios.isCancel(err)) {
      catalogResults.value = []
      errorMessage.value = extractApiError(err, 'Gagal mencari produk pengganti.')
    }
  } finally {
    loadingCatalog.value = false
  }
}

function selectTransaction(tx: ReturnableTransaction) {
  selectedTx.value = tx
  errorMessage.value = ''
  exchangeLines.value = []
  catalogQuery.value = ''
  catalogResults.value = []
  draftLines.value = tx.items.map((item) => ({
    sales_transaction_item_id: item.sales_transaction_item_id,
    product_variant_unit_id: item.product_variant_unit_id,
    product_name: item.product_name,
    variant_name: item.variant_name,
    unit_name: item.unit_name,
    remaining_quantity: item.remaining_quantity,
    refundable_unit_amount: item.refundable_unit_amount,
    track_stock: item.track_stock,
    selected: true,
    quantity: item.remaining_quantity,
    restock: item.track_stock,
  }))
}

function copyReturnedItemsAsExchange() {
  const chosen = selectedLines.value
  if (chosen.length === 0) {
    toast.warning('Pilih item yang diretur terlebih dahulu.')
    return
  }
  exchangeLines.value = chosen.map((l) => ({
    product_variant_unit_id: l.product_variant_unit_id,
    product_name: l.product_name,
    variant_name: l.variant_name,
    unit_name: l.unit_name,
    quantity: l.quantity,
    unit_price: l.refundable_unit_amount,
  }))
}

function addCatalogItemToExchange(item: PosCatalogItem) {
  const unit = item.units[0]
  if (!unit) return
  const existing = exchangeLines.value.find(
    (l) => l.product_variant_unit_id === unit.product_variant_unit_id,
  )
  if (existing) {
    existing.quantity = Number((existing.quantity + 1).toFixed(4))
  } else {
    exchangeLines.value.push({
      product_variant_unit_id: unit.product_variant_unit_id,
      product_name: item.product_name,
      variant_name: item.variant_name,
      unit_name: unit.unit_name,
      quantity: 1,
      unit_price: unit.resolved_price,
    })
  }
  catalogQuery.value = ''
  catalogResults.value = []
  catalogSearched.value = false
}

function removeExchangeLine(vuId: number) {
  exchangeLines.value = exchangeLines.value.filter((l) => l.product_variant_unit_id !== vuId)
}

function resetForm() {
  searchQuery.value = ''
  selectedTx.value = null
  returnType.value = 'refund'
  draftLines.value = []
  exchangeLines.value = []
  catalogQuery.value = ''
  catalogResults.value = []
  catalogSearched.value = false
  refundMethod.value = 'cash'
  returnFee.value = 0
  returnFeeBearer.value = 'customer'
  reason.value = ''
  errorMessage.value = ''
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      resetForm()
      void loadReturnableTransactions('')
    } else {
      abortController?.abort()
      catalogAbortController?.abort()
      if (searchTimer) clearTimeout(searchTimer)
      if (catalogSearchTimer) clearTimeout(catalogSearchTimer)
    }
  },
)

watch(searchQuery, (q) => {
  if (!props.open) return
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    void loadReturnableTransactions(q)
  }, 300)
})

watch(catalogQuery, (q) => {
  if (!props.open || !selectedTx.value) return
  if (catalogSearchTimer) clearTimeout(catalogSearchTimer)
  catalogSearchTimer = setTimeout(() => {
    void searchReplacementCatalog(q)
  }, 250)
})

const selectedLines = computed(() =>
  draftLines.value.filter((l) => l.selected && Number(l.quantity) > 0),
)

const estimatedReturnTotal = computed(() =>
  Math.round(
    selectedLines.value.reduce(
      (sum, l) => sum + Number(l.quantity || 0) * Number(l.refundable_unit_amount || 0),
      0,
    ) * 100,
  ) / 100,
)

const estimatedExchangeTotal = computed(() =>
  Math.round(
    exchangeLines.value.reduce(
      (sum, l) => sum + Number(l.quantity || 0) * Number(l.unit_price || 0),
      0,
    ) * 100,
  ) / 100,
)

// Negatif = kasir keluarkan uang (refund / biaya ditanggung toko), Positif = pelanggan bayar tambahan, 0 = impas
const settlementAmount = computed(() => {
  const base =
    returnType.value === 'refund'
      ? -estimatedReturnTotal.value
      : Math.round((estimatedExchangeTotal.value - estimatedReturnTotal.value) * 100) / 100
  const fee = Math.max(0, Number(returnFee.value || 0))
  const feeImpact = fee > 0 ? (returnFeeBearer.value === 'customer' ? fee : -fee) : 0
  return Math.round((base + feeImpact) * 100) / 100
})

function clampQuantity(line: DraftReturnLine, raw: string | number) {
  const num = Number(raw)
  if (!Number.isFinite(num) || num <= 0) {
    line.quantity = 0
    return
  }
  line.quantity = Math.min(line.remaining_quantity, Number(num.toFixed(4)))
}

function updateExchangeQty(line: DraftExchangeLine, raw: string | number) {
  const num = Number(raw)
  line.quantity = Number.isFinite(num) && num > 0 ? Number(num.toFixed(4)) : 1
}

async function handleSubmit() {
  if (submitting.value || !selectedTx.value) return
  errorMessage.value = ''

  if (selectedLines.value.length === 0) {
    errorMessage.value = 'Pilih minimal satu item dengan qty retur lebih dari 0.'
    return
  }

  if (returnType.value === 'exchange' && exchangeLines.value.length === 0) {
    errorMessage.value = 'Pilih minimal satu barang pengganti untuk retur tukar barang.'
    return
  }

  if (reason.value.trim().length < 3) {
    errorMessage.value = 'Alasan retur wajib diisi minimal 3 karakter.'
    return
  }

  submitting.value = true
  try {
    const res = await salesService.createSalesReturn({
      sales_transaction_id: selectedTx.value.id,
      return_type: returnType.value,
      refund_method: refundMethod.value,
      return_fee: Math.max(0, Number(returnFee.value || 0)),
      return_fee_bearer: returnFeeBearer.value,
      reason: reason.value.trim(),
      items: selectedLines.value.map((l) => ({
        sales_transaction_item_id: l.sales_transaction_item_id,
        quantity: l.quantity,
        restock: l.restock,
      })),
      exchange_items:
        returnType.value === 'exchange'
          ? exchangeLines.value.map((ex) => ({
              product_variant_unit_id: ex.product_variant_unit_id,
              quantity: ex.quantity,
              unit_price: ex.unit_price,
            }))
          : undefined,
    })
    toast.success(res.message || 'Retur penjualan berhasil dicatat.')
    emit('created', res.data)
    emit('update:open', false)
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Gagal menyimpan retur penjualan.')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-2xl max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden">
      <DialogHeader class="px-5 pt-5 pb-4 border-b bg-muted/20 shrink-0">
        <DialogTitle class="flex items-center gap-2 text-base font-semibold">
          <RotateCcw class="w-4 h-4 text-primary" />
          Buat Retur Penjualan
        </DialogTitle>
        <DialogDescription class="text-xs">
          Pilih transaksi penjualan selesai, tentukan item retur, lalu pilih pengembalian dana (Refund) atau Tukar Barang.
        </DialogDescription>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto p-5 space-y-5 min-h-0">
        <!-- Step 1: Pilih Transaksi -->
        <div v-if="!selectedTx" class="space-y-3">
          <div class="relative">
            <Search class="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              v-model="searchQuery"
              placeholder="Cari nomor transaksi POS atau nama pelanggan..."
              class="pl-9 h-9 text-sm"
            />
          </div>

          <div v-if="loadingTx" class="py-10 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 class="w-4 h-4 animate-spin" />
            Memuat transaksi yang dapat diretur...
          </div>

          <div v-else-if="transactions.length === 0" class="py-10 text-center text-sm text-muted-foreground border rounded-lg border-dashed">
            Tidak ditemukan transaksi selesai yang masih memiliki sisa item untuk diretur.
          </div>

          <div v-else class="space-y-2 max-h-[340px] overflow-y-auto pr-1">
            <button
              v-for="tx in transactions"
              :key="tx.id"
              type="button"
              class="w-full text-left border rounded-xl p-3.5 hover:border-primary/60 hover:bg-muted/30 transition-colors flex items-center justify-between gap-3"
              @click="selectTransaction(tx)"
            >
              <div class="min-w-0 space-y-0.5">
                <div class="flex items-center gap-2">
                  <span class="font-mono text-xs font-semibold text-foreground">{{ tx.transaction_number }}</span>
                  <Badge variant="secondary" class="h-4 px-1.5 text-[10px]">
                    {{ tx.items.length }} item tersisa
                  </Badge>
                </div>
                <p class="text-xs text-muted-foreground truncate">
                  {{ tx.branch_name || '-' }} · {{ tx.customer_name }} · {{ formatDateTime(tx.sold_at) }}
                </p>
              </div>
              <span class="font-semibold text-sm tabular-nums shrink-0">{{ formatRupiah(tx.grand_total) }}</span>
            </button>
          </div>
        </div>

        <!-- Step 2: Detail Retur & Opsi Tukar Barang -->
        <template v-else>
          <div class="flex items-center justify-between gap-3 rounded-xl border bg-muted/30 px-4 py-3">
            <div class="space-y-0.5">
              <p class="text-xs text-muted-foreground">Transaksi Referensi</p>
              <p class="font-mono text-sm font-semibold">{{ selectedTx.transaction_number }}</p>
              <p class="text-[11px] text-muted-foreground">
                {{ selectedTx.branch_name }} · {{ selectedTx.customer_name }} · {{ formatDateTime(selectedTx.sold_at) }}
              </p>
            </div>
            <Button variant="outline" size="sm" class="h-8 text-xs" @click="selectedTx = null">
              Ganti Transaksi
            </Button>
          </div>

          <!-- Tipe Retur Selector -->
          <div class="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              class="flex items-center gap-2.5 rounded-xl border p-3 text-left transition-colors"
              :class="
                returnType === 'refund'
                  ? 'border-primary bg-primary/5 text-foreground'
                  : 'border-border hover:bg-muted/40 text-muted-foreground'
              "
              @click="returnType = 'refund'"
            >
              <Banknote class="w-4 h-4 shrink-0" :class="returnType === 'refund' ? 'text-primary' : ''" />
              <div>
                <p class="text-xs font-semibold">Refund Dana</p>
                <p class="text-[11px] text-muted-foreground">Kembalikan uang ke pelanggan</p>
              </div>
            </button>
            <button
              type="button"
              class="flex items-center gap-2.5 rounded-xl border p-3 text-left transition-colors"
              :class="
                returnType === 'exchange'
                  ? 'border-primary bg-primary/5 text-foreground'
                  : 'border-border hover:bg-muted/40 text-muted-foreground'
              "
              @click="returnType = 'exchange'"
            >
              <ArrowLeftRight class="w-4 h-4 shrink-0" :class="returnType === 'exchange' ? 'text-primary' : ''" />
              <div>
                <p class="text-xs font-semibold">Tukar Barang</p>
                <p class="text-[11px] text-muted-foreground">Ganti unit sama atau produk lain</p>
              </div>
            </button>
          </div>

          <!-- Item yang Diretur -->
          <div class="space-y-2">
            <Label class="text-xs font-semibold">1. Pilih Item yang Dikembalikan Pelanggan</Label>
            <div class="divide-y border rounded-xl overflow-hidden">
              <div
                v-for="line in draftLines"
                :key="line.sales_transaction_item_id"
                class="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card"
                :class="{ 'opacity-60': !line.selected }"
              >
                <div class="flex items-start gap-2.5 min-w-0">
                  <Checkbox v-model="line.selected" class="mt-0.5" />
                  <div class="min-w-0">
                    <p class="text-xs font-semibold truncate">
                      {{ line.product_name }}
                      <span v-if="line.variant_name" class="font-normal text-muted-foreground">({{ line.variant_name }})</span>
                    </p>
                    <p class="text-[11px] text-muted-foreground tabular-nums">
                      Sisa: {{ line.remaining_quantity }} {{ line.unit_name }} · {{ formatRupiah(line.refundable_unit_amount) }} / {{ line.unit_name }}
                    </p>
                  </div>
                </div>

                <div class="flex items-center gap-3 shrink-0 pl-6 sm:pl-0">
                  <div class="flex items-center gap-1.5">
                    <Label class="text-[11px] text-muted-foreground">Qty</Label>
                    <Input
                      :model-value="line.quantity"
                      type="number"
                      step="any"
                      min="0"
                      :max="line.remaining_quantity"
                      class="h-8 w-20 text-xs tabular-nums"
                      :disabled="!line.selected || submitting"
                      @update:model-value="clampQuantity(line, $event)"
                    />
                  </div>
                  <label class="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer select-none">
                    <Checkbox
                      v-model="line.restock"
                      :disabled="!line.selected || !line.track_stock || submitting"
                    />
                    <span>Restock</span>
                  </label>
                </div>
              </div>
            </div>
          </div>

          <!-- Barang Pengganti (khusus mode Tukar Barang) -->
          <div v-if="returnType === 'exchange'" class="space-y-2.5 rounded-xl border border-blue-500/25 bg-blue-500/5 p-3.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <Label class="text-xs font-semibold">2. Barang Pengganti untuk Pelanggan</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                class="h-7 text-[11px] bg-background"
                :disabled="selectedLines.length === 0 || submitting"
                @click="copyReturnedItemsAsExchange"
              >
                <ArrowLeftRight class="w-3 h-3 mr-1" />
                Ganti dengan Barang yang Sama
              </Button>
            </div>

            <!-- Cari produk pengganti dari katalog cabang -->
            <div class="space-y-1">
              <div class="relative">
                <Search class="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  v-model="catalogQuery"
                  placeholder="Atau cari produk pengganti lain di cabang ini (nama / SKU)..."
                  class="pl-8 h-8 text-xs bg-background"
                  :disabled="submitting"
                />
              </div>
              <div
                v-if="loadingCatalog || catalogResults.length > 0 || (catalogSearched && catalogQuery.trim().length > 0)"
                class="rounded-lg border bg-popover shadow-md max-h-44 overflow-y-auto divide-y"
              >
                <div v-if="loadingCatalog" class="p-2.5 text-xs text-muted-foreground flex items-center gap-1.5">
                  <Loader2 class="w-3.5 h-3.5 animate-spin" />
                  Mencari produk...
                </div>
                <div
                  v-else-if="catalogResults.length === 0"
                  class="p-3 text-center text-xs text-muted-foreground"
                >
                  Produk "{{ catalogQuery.trim() }}" tidak ditemukan pada cabang ini.
                </div>
                <button
                  v-for="item in catalogResults"
                  :key="item.product_variant_id"
                  type="button"
                  class="w-full px-3 py-2 text-left text-xs hover:bg-muted flex items-center justify-between gap-2"
                  @click="addCatalogItemToExchange(item)"
                >
                  <div class="min-w-0">
                    <p class="font-medium truncate">
                      {{ item.product_name }}
                      <span v-if="item.variant_name" class="text-muted-foreground">({{ item.variant_name }})</span>
                    </p>
                    <p class="text-[11px] text-muted-foreground tabular-nums">
                      Stok: {{ item.on_hand_stock }} · {{ item.units[0]?.unit_name ?? 'Pcs' }}
                    </p>
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0">
                    <span class="font-semibold tabular-nums">{{ formatRupiah(item.units[0]?.resolved_price ?? 0) }}</span>
                    <Plus class="w-3.5 h-3.5 text-primary" />
                  </div>
                </button>
              </div>
            </div>

            <div v-if="exchangeLines.length === 0" class="py-4 text-center text-xs text-muted-foreground border rounded-lg border-dashed bg-background/60">
              Belum ada barang pengganti. Klik <strong>Ganti dengan Barang yang Sama</strong> atau cari produk di atas.
            </div>

            <div v-else class="divide-y border rounded-lg overflow-hidden bg-background">
              <div
                v-for="ex in exchangeLines"
                :key="ex.product_variant_unit_id"
                class="p-2.5 flex items-center justify-between gap-3"
              >
                <div class="min-w-0">
                  <p class="text-xs font-semibold truncate">
                    {{ ex.product_name }}
                    <span v-if="ex.variant_name" class="font-normal text-muted-foreground">({{ ex.variant_name }})</span>
                  </p>
                  <p class="text-[11px] text-muted-foreground tabular-nums">
                    {{ formatRupiah(ex.unit_price) }} / {{ ex.unit_name }}
                  </p>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <Input
                    :model-value="ex.quantity"
                    type="number"
                    step="any"
                    min="0.01"
                    class="h-7 w-18 text-xs tabular-nums"
                    :disabled="submitting"
                    @update:model-value="updateExchangeQty(ex, $event)"
                  />
                  <span class="text-xs font-semibold tabular-nums min-w-[78px] text-right">
                    {{ formatRupiah(ex.quantity * ex.unit_price) }}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    class="h-7 w-7 text-destructive hover:text-destructive"
                    :disabled="submitting"
                    @click="removeExchangeLine(ex.product_variant_unit_id)"
                  >
                    <Trash2 class="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          </div>

          <!-- Biaya Retur / Pengiriman (Opsional) -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border bg-muted/20 p-3.5">
            <div class="space-y-1.5">
              <Label for="sales-return-fee" class="text-xs">Biaya Retur / Pengiriman (Opsional)</Label>
              <Input
                id="sales-return-fee"
                :model-value="returnFee"
                type="number"
                min="0"
                step="1000"
                placeholder="0"
                class="h-9 text-xs tabular-nums bg-background"
                :disabled="submitting"
                @update:model-value="returnFee = Math.max(0, Number($event || 0))"
              />
            </div>
            <div class="space-y-1.5">
              <Label class="text-xs">Beban Biaya Ditanggung Oleh</Label>
              <Select v-model="returnFeeBearer" :disabled="submitting">
                <SelectTrigger class="h-9 w-full text-xs bg-background">
                  <SelectValue placeholder="Pilih penanggung" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="customer">Pelanggan (dipotong / dibayar pelanggan)</SelectItem>
                  <SelectItem value="merchant">Toko (ditanggung / dibayar toko)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <!-- Ringkasan & Metode Settlement -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div class="space-y-1.5">
              <Label class="text-xs">
                {{
                  settlementAmount > 0
                    ? 'Metode Bayar Tambahan'
                    : settlementAmount < 0
                      ? 'Metode Pengembalian Dana (Refund)'
                      : 'Metode Penyelesaian'
                }}
              </Label>
              <Select v-model="refundMethod" :disabled="submitting || settlementAmount === 0">
                <SelectTrigger class="h-9 w-full text-xs">
                  <SelectValue placeholder="Pilih metode" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="m in paymentMethods" :key="m.value" :value="m.value">
                    {{ m.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
              <p v-if="settlementAmount === 0" class="text-[11px] text-muted-foreground">
                Nilai tukar barang impas (Rp 0), kas laci shift tidak berubah.
              </p>
              <p v-else-if="refundMethod === 'cash' && settlementAmount < 0" class="text-[11px] text-muted-foreground">
                Refund tunai otomatis mengurangi estimasi kas laci shift aktif Anda.
              </p>
              <p v-else-if="refundMethod === 'cash' && settlementAmount > 0" class="text-[11px] text-muted-foreground">
                Tambahan bayar tunai otomatis menambah estimasi kas laci shift aktif Anda.
              </p>
            </div>

            <div class="rounded-xl border bg-primary/5 border-primary/20 p-3 flex flex-col justify-center space-y-1">
              <div class="flex justify-between text-[11px] text-muted-foreground">
                <span>Nilai Retur ({{ selectedLines.length }} item)</span>
                <span class="tabular-nums">{{ formatRupiah(estimatedReturnTotal) }}</span>
              </div>
              <div v-if="returnType === 'exchange'" class="flex justify-between text-[11px] text-muted-foreground">
                <span>Nilai Pengganti</span>
                <span class="tabular-nums">{{ formatRupiah(estimatedExchangeTotal) }}</span>
              </div>
              <div v-if="returnFee > 0" class="flex justify-between text-[11px] text-muted-foreground">
                <span>Biaya Retur ({{ returnFeeBearer === 'customer' ? 'Pelanggan' : 'Toko' }})</span>
                <span class="tabular-nums">{{ formatRupiah(returnFee) }}</span>
              </div>
              <div class="pt-1 border-t border-primary/15 flex items-baseline justify-between gap-2">
                <span class="text-xs font-medium">
                  {{
                    settlementAmount === 0
                      ? 'Impas'
                      : settlementAmount > 0
                        ? 'Pelanggan Bayar'
                        : 'Kasir Keluarkan'
                  }}
                </span>
                <span
                  class="text-lg font-bold tabular-nums"
                  :class="
                    settlementAmount > 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : settlementAmount < 0
                        ? 'text-primary'
                        : 'text-foreground'
                  "
                >
                  {{ formatRupiah(Math.abs(settlementAmount)) }}
                </span>
              </div>
            </div>
          </div>

          <div class="space-y-1.5">
            <Label for="sales-return-reason" class="text-xs">Alasan Retur</Label>
            <div v-if="masterReturnReasons.length > 0" class="flex flex-wrap gap-1.5 pb-0.5">
              <Button
                v-for="rc in masterReturnReasons"
                :key="rc.id"
                type="button"
                variant="outline"
                size="sm"
                class="h-6 rounded-full px-2 text-[11px]"
                :disabled="submitting"
                @click="applyMasterReturnReason(rc)"
              >
                {{ rc.name }}
              </Button>
            </div>
            <Textarea
              id="sales-return-reason"
              v-model="reason"
              rows="2"
              placeholder="Contoh: Barang cacat kemasan / pelanggan tukar ukuran"
              :disabled="submitting"
            />
          </div>
        </template>

        <p v-if="errorMessage" class="text-xs text-destructive">
          {{ errorMessage }}
        </p>
      </div>

      <DialogFooter class="mx-0 mb-0 px-5 py-3.5 rounded-none border-t bg-muted/30 shrink-0 gap-2">
        <Button variant="outline" class="h-9 px-4" :disabled="submitting" @click="emit('update:open', false)">
          Batal
        </Button>
        <Button
          class="h-9 px-4 font-semibold"
          :disabled="
            submitting ||
            !selectedTx ||
            selectedLines.length === 0 ||
            (returnType === 'exchange' && exchangeLines.length === 0)
          "
          @click="handleSubmit"
        >
          <Loader2 v-if="submitting" class="w-3.5 h-3.5 mr-1.5 animate-spin" />
          {{ returnType === 'exchange' ? 'Simpan Tukar Barang' : `Simpan Refund (${formatRupiah(estimatedReturnTotal)})` }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
