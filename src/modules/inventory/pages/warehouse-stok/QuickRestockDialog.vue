<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowRightLeft } from '@lucide/vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@/components/ui/number-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import ServerComboBox from '@/components/server-combobox/ServerComboBox.vue'
import type { ComboboxFetcher } from '@/core/composables/useComboBox'
import type {
  WarehouseStockListItem,
  WarehouseStockOptionWarehouse,
  WarehouseStockUnitConversion,
} from '@/core/types/warehouse-stock.types'
import { normalizeError } from '@/lib/errors'
import { toast } from 'vue-sonner'
import { WAREHOUSE_ROLE_META } from '../../config/warehouse-stock-columns'
import { stockTransferService } from '../../services/stock-transfer.service'
import { warehouseStockService } from '../../services/warehouse-stock.service'
import type { StockTransferProductOption } from '../../types/stock-transfer.types'

const open = defineModel<boolean>('open', { default: false })

const props = defineProps<{
  stockItem?: WarehouseStockListItem | null
  allWarehouses: WarehouseStockOptionWarehouse[]
  branches?: Array<{ id: number; name: string; code: string }>
  defaultBranchId?: string
}>()

const emit = defineEmits<{
  completed: []
}>()

const selectedBranchId = ref<string>('')
const fromWarehouseId = ref<string>('')
const toWarehouseId = ref<string>('')
const selectedVariantSelection = ref<string | number | null>(null)
const selectedProductOption = ref<StockTransferProductOption | null>(null)
const selectedUnitId = ref<string>('')
const unitQuantity = ref<number | undefined>(1)
const notes = ref('')
const units = ref<WarehouseStockUnitConversion[]>([])
const loadingUnits = ref(false)
const submitting = ref(false)
const errorMessage = ref('')

const qtyFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })

const isStandaloneMode = computed(() => !props.stockItem)

function warehouseBranchIds(wh: WarehouseStockOptionWarehouse): number[] {
  return wh.branch_ids?.length ? wh.branch_ids : (wh.branch_id !== null ? [wh.branch_id] : [])
}

const multiLocationBranches = computed(() => {
  const allBranches = props.branches ?? []
  return allBranches.filter((b) => {
    const count = props.allWarehouses.filter(w => warehouseBranchIds(w).includes(b.id)).length
    return count >= 2
  })
})

const itemBranchIds = computed(() => {
  if (props.stockItem) {
    const item = props.stockItem
    if (item.branches?.length) return item.branches.map(b => b.id)
    return item.branch_id !== null ? [item.branch_id] : []
  }
  return selectedBranchId.value ? [Number(selectedBranchId.value)] : []
})

// Hanya lokasi yang berbagi cabang yang sama
const branchWarehouses = computed(() => {
  const bIds = itemBranchIds.value
  if (bIds.length === 0) return []
  return props.allWarehouses.filter(w => warehouseBranchIds(w).some(id => bIds.includes(id)))
})

const activeVariantId = computed(() =>
  props.stockItem?.product_variant_id ?? selectedProductOption.value?.product_variant_id ?? null,
)

const selectedUnit = computed(() => units.value.find(u => String(u.unit_id) === selectedUnitId.value) ?? null)
const baseUnitLabel = computed(() => {
  if (props.stockItem) {
    return props.stockItem.base_unit_code || props.stockItem.base_unit_name || 'unit'
  }
  const baseUnit = units.value.find(u => u.is_base) ?? units.value[0]
  return baseUnit?.unit_code || baseUnit?.unit_name || 'unit'
})

const estimatedBaseQty = computed(() => {
  const q = Number(unitQuantity.value) || 0
  const conv = selectedUnit.value?.conversion_value ?? 1
  return Math.round(q * conv * 10000) / 10000
})

function roleLabel(wh: WarehouseStockOptionWarehouse): string {
  const role = wh.warehouse_role ?? 'backroom'
  return WAREHOUSE_ROLE_META[role]?.label ?? 'Gudang Cabang'
}

function swapDirection() {
  const prevFrom = fromWarehouseId.value
  fromWarehouseId.value = toWarehouseId.value
  toWarehouseId.value = prevFrom
  if (isStandaloneMode.value) {
    selectedVariantSelection.value = null
    selectedProductOption.value = null
    units.value = []
    selectedUnitId.value = ''
  }
}

function applyDefaultPairForBranch(branchWarehousesList: WarehouseStockOptionWarehouse[]) {
  if (branchWarehousesList.length < 2) {
    fromWarehouseId.value = ''
    toWarehouseId.value = ''
    return
  }
  const pos = branchWarehousesList.find(w => w.warehouse_role === 'pos_primary') ?? branchWarehousesList[0]
  const backroom = branchWarehousesList.find(w => w.id !== pos?.id && w.warehouse_role === 'backroom')
    ?? branchWarehousesList.find(w => w.id !== pos?.id)
  fromWarehouseId.value = backroom ? String(backroom.id) : ''
  toWarehouseId.value = pos ? String(pos.id) : ''
}

const searchProductOptions: ComboboxFetcher = (search, params, options) => {
  if (!fromWarehouseId.value) return Promise.resolve([])
  return stockTransferService.searchProductOptions(
    search,
    {
      ...params,
      warehouse_id: Number(fromWarehouseId.value),
      destination_warehouse_id: toWarehouseId.value ? Number(toWarehouseId.value) : undefined,
    },
    options,
  )
}

function onProductSelected(opt: StockTransferProductOption | null) {
  selectedProductOption.value = opt
  if (!opt) {
    units.value = []
    selectedUnitId.value = ''
    return
  }

  units.value = (opt.units ?? []).map(u => ({
    unit_id: u.unit_id,
    unit_name: u.unit_name,
    unit_code: u.unit_code,
    conversion_value: Number(u.conversion_rate) || 1,
    is_base: Boolean(u.is_base),
    barcode: null,
    converted_quantity: 0,
  }))
  const base = units.value.find(u => u.is_base) ?? units.value[0]
  selectedUnitId.value = base ? String(base.unit_id) : ''
  if (!unitQuantity.value || unitQuantity.value <= 0) {
    unitQuantity.value = 1
  }
}

async function initForm() {
  errorMessage.value = ''
  notes.value = ''
  unitQuantity.value = 1
  selectedVariantSelection.value = null
  selectedProductOption.value = null

  const item = props.stockItem
  if (!item) {
    // Mode standalone (dari tombol header Isi Ulang Outlet)
    const eligible = multiLocationBranches.value
    const preferred = props.defaultBranchId && eligible.some(b => String(b.id) === props.defaultBranchId)
      ? props.defaultBranchId
      : (eligible[0] ? String(eligible[0].id) : '')
    selectedBranchId.value = preferred
    applyDefaultPairForBranch(branchWarehouses.value)
    units.value = []
    selectedUnitId.value = ''
    return
  }

  const siblings = branchWarehouses.value
  const currentId = String(item.warehouse_id)
  const other = siblings.find(w => String(w.id) !== currentId)

  // Default cerdas: jika dibuka dari Stok Outlet (POS) -> isi dari Gudang Cabang ke Outlet.
  // Jika dibuka dari Gudang Cabang -> kirim dari Gudang Cabang ke Stok Outlet (POS).
  if (item.warehouse_role === 'pos_primary') {
    const backroom = siblings.find(w => String(w.id) !== currentId && w.warehouse_role === 'backroom') ?? other
    fromWarehouseId.value = backroom ? String(backroom.id) : ''
    toWarehouseId.value = currentId
  } else {
    const outletPos = siblings.find(w => String(w.id) !== currentId && w.warehouse_role === 'pos_primary') ?? other
    fromWarehouseId.value = currentId
    toWarehouseId.value = outletPos ? String(outletPos.id) : ''
  }

  loadingUnits.value = true
  try {
    if (item.id === null) {
      units.value = []
      selectedUnitId.value = ''
      return
    }
    const detail = await warehouseStockService.getDetail(item.id)
    units.value = detail.unit_conversions
    const base = detail.unit_conversions.find(u => u.is_base) ?? detail.unit_conversions[0]
    selectedUnitId.value = base ? String(base.unit_id) : ''
  } catch {
    units.value = []
    selectedUnitId.value = ''
  } finally {
    loadingUnits.value = false
  }
}

watch(selectedBranchId, () => {
  if (!open.value || !isStandaloneMode.value) return
  selectedVariantSelection.value = null
  selectedProductOption.value = null
  units.value = []
  selectedUnitId.value = ''
  applyDefaultPairForBranch(branchWarehouses.value)
})

watch(
  [open, () => props.stockItem?.id],
  ([isOpen]) => {
    if (isOpen) {
      void initForm()
    }
  },
  { immediate: true },
)

async function handleSubmit() {
  if (!activeVariantId.value) {
    errorMessage.value = 'Pilih produk yang akan dipindahkan terlebih dahulu.'
    return
  }
  if (!fromWarehouseId.value || !toWarehouseId.value) {
    errorMessage.value = 'Pilih lokasi asal dan lokasi tujuan dalam cabang yang sama.'
    return
  }
  if (fromWarehouseId.value === toWarehouseId.value) {
    errorMessage.value = 'Lokasi tujuan harus berbeda dari lokasi asal.'
    return
  }
  const qty = Number(unitQuantity.value)
  if (Number.isNaN(qty) || qty <= 0) {
    errorMessage.value = 'Jumlah isi ulang harus lebih besar dari 0.'
    return
  }

  submitting.value = true
  errorMessage.value = ''
  try {
    const result = await warehouseStockService.quickRestock({
      from_warehouse_id: Number(fromWarehouseId.value),
      to_warehouse_id: Number(toWarehouseId.value),
      product_variant_id: activeVariantId.value,
      unit_id: selectedUnitId.value ? Number(selectedUnitId.value) : null,
      unit_quantity: qty,
      notes: notes.value.trim() || null,
    })
    toast.success(`Isi ulang outlet berhasil dicatat (${result.document_number}).`)
    open.value = false
    emit('completed')
  } catch (error) {
    const normalized = normalizeError(error)
    errorMessage.value = normalized.message
    toast.error(normalized.message)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
      <DialogHeader class="shrink-0 border-b px-6 py-4 pr-12">
        <DialogTitle class="flex items-center gap-2 text-base font-semibold">
          <ArrowRightLeft class="size-4 text-primary" />
          Isi Ulang Outlet (Dalam Cabang)
        </DialogTitle>
        <DialogDescription v-if="stockItem" class="text-xs">
          <strong>{{ stockItem.product_name }}</strong>
          <span v-if="stockItem.variant_name"> · {{ stockItem.variant_name }}</span>
          <span class="tabular-nums"> ({{ stockItem.sku }})</span>
        </DialogDescription>
        <DialogDescription v-else class="text-xs">
          Pindahkan stok cepat 1-langkah dari Gudang Cabang ke Stok Outlet (POS) dalam cabang yang sama.
        </DialogDescription>
      </DialogHeader>

      <form class="flex min-h-0 flex-1 flex-col overflow-hidden" @submit.prevent="handleSubmit">
        <div class="flex-1 space-y-4 overflow-y-auto px-6 py-4">
          <Field v-if="isStandaloneMode">
            <FieldLabel required>Cabang</FieldLabel>
            <Select v-model="selectedBranchId">
              <SelectTrigger class="h-9 w-full text-xs">
                <SelectValue placeholder="Pilih cabang..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem v-for="b in multiLocationBranches" :key="b.id" :value="String(b.id)">
                  {{ b.name }}{{ b.code ? ` (${b.code})` : '' }}
                </SelectItem>
              </SelectContent>
            </Select>
          </Field>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
            <Field>
              <FieldLabel required>Dari Lokasi (Asal)</FieldLabel>
              <Select v-model="fromWarehouseId">
                <SelectTrigger class="h-9 w-full text-xs">
                  <SelectValue placeholder="Pilih asal" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="w in branchWarehouses" :key="w.id" :value="String(w.id)">
                    {{ w.name }} — {{ roleLabel(w) }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </Field>

            <Button
              type="button"
              variant="outline"
              size="icon"
              class="size-9 shrink-0"
              title="Tukar arah asal & tujuan"
              @click="swapDirection"
            >
              <ArrowRightLeft class="size-4" />
            </Button>

            <Field>
              <FieldLabel required>Ke Lokasi (Tujuan)</FieldLabel>
              <Select v-model="toWarehouseId">
                <SelectTrigger class="h-9 w-full text-xs">
                  <SelectValue placeholder="Pilih tujuan" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="w in branchWarehouses" :key="w.id" :value="String(w.id)">
                    {{ w.name }} — {{ roleLabel(w) }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </div>

          <Field v-if="isStandaloneMode">
            <FieldLabel required>Produk / Varian</FieldLabel>
            <ServerComboBox
              :key="`qr-prod-${fromWarehouseId}-${toWarehouseId}`"
              v-model="selectedVariantSelection"
              :fetcher="searchProductOptions"
              value-key="product_variant_id"
              label-key="label"
              :disabled="!fromWarehouseId"
              class="w-full"
              placeholder="Cari nama produk atau SKU di lokasi asal..."
              search-placeholder="Ketik nama produk atau SKU..."
              @select="(opt) => onProductSelected(opt as StockTransferProductOption | null)"
            />
            <div v-if="selectedProductOption" class="mt-1 flex flex-wrap gap-2 text-[11px] text-muted-foreground tabular-nums">
              <span>
                Stok Asal: <strong class="text-foreground">{{ qtyFormat.format(Number(selectedProductOption.source_stock_quantity ?? 0)) }}</strong>
              </span>
              <span v-if="selectedProductOption.destination_stock_quantity !== null">
                · Stok Tujuan: <strong class="text-foreground">{{ qtyFormat.format(Number(selectedProductOption.destination_stock_quantity ?? 0)) }}</strong>
              </span>
            </div>
          </Field>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field>
              <FieldLabel required>Satuan</FieldLabel>
              <Select v-if="units.length > 0" v-model="selectedUnitId" :disabled="loadingUnits || !activeVariantId">
                <SelectTrigger class="h-9 w-full text-xs">
                  <SelectValue placeholder="Pilih satuan" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="u in units" :key="u.unit_id" :value="String(u.unit_id)">
                    {{ u.unit_name }} ({{ u.unit_code }})
                    <span v-if="!u.is_base"> · {{ qtyFormat.format(u.conversion_value) }} {{ baseUnitLabel }}</span>
                  </SelectItem>
                </SelectContent>
              </Select>
              <Input v-else :model-value="baseUnitLabel" class="h-9 text-xs" disabled />
            </Field>

            <Field>
              <FieldLabel required for="quick-restock-qty">Jumlah</FieldLabel>
              <NumberField
                id="quick-restock-qty"
                :model-value="unitQuantity"
                :min="0.0001"
                :step="1"
                :step-snapping="false"
                :format-options="{ maximumFractionDigits: 4 }"
                locale="id-ID"
                :disabled="!activeVariantId"
                class="w-full"
                @update:model-value="(val) => { unitQuantity = val === undefined || Number.isNaN(val) ? undefined : val }"
              >
                <NumberFieldContent class="bg-background">
                  <NumberFieldDecrement />
                  <NumberFieldInput placeholder="0" class="h-9 text-xs font-medium tabular-nums" />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
            </Field>
          </div>

          <div class="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2 text-xs">
            <span class="text-muted-foreground">Total dipindahkan (satuan dasar):</span>
            <Badge variant="secondary" class="tabular-nums">
              {{ qtyFormat.format(estimatedBaseQty) }} {{ baseUnitLabel }}
            </Badge>
          </div>

          <Field>
            <FieldLabel for="quick-restock-notes">Catatan (opsional)</FieldLabel>
            <Input
              id="quick-restock-notes"
              v-model="notes"
              placeholder="Mis. Isi ulang stok outlet dari gudang cabang shift pagi"
              maxlength="255"
              class="h-9 text-xs"
            />
          </Field>

          <p class="text-[11px] leading-relaxed text-muted-foreground">
            Perpindahan 1-langkah ini langsung mencatat dokumen <strong>Transfer Stok (Diterima)</strong> beserta mutasi keluar &amp; masuk dengan HPP Moving Average terbawa otomatis. Untuk pengiriman antar-cabang atau dari Gudang Pusat, gunakan <strong>Permintaan Stok</strong> / <strong>Transfer Stok</strong>.
          </p>

          <FieldError v-if="errorMessage">{{ errorMessage }}</FieldError>
        </div>

        <DialogFooter class="mx-0 mb-0 shrink-0 border-t bg-muted/20 px-6 py-4">
          <Button type="button" variant="outline" size="sm" :disabled="submitting" @click="open = false">
            Batal
          </Button>
          <Button type="submit" size="sm" :disabled="submitting || branchWarehouses.length < 2 || !activeVariantId">
            {{ submitting ? 'Memproses...' : 'Pindahkan Sekarang' }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
