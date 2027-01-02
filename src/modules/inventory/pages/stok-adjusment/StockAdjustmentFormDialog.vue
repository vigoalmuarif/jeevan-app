<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { AlertCircle, Boxes, Plus, Trash2 } from '@lucide/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DatePicker } from '@/components/ui/date-picker'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import ServerComboBox from '@/components/server-combobox/ServerComboBox.vue'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import { useStockLocationOptions } from '@/core/composables/useStockLocationOptions'
import { useMerchantStore } from '@/core/stores/merchant.store'
import { normalizeError } from '@/lib/errors'
import type { ComboboxFetcher } from '@/core/composables/useComboBox'
import { toast } from 'vue-sonner'
import { WAREHOUSE_ROLE_META } from '../../config/warehouse-stock-columns'
import { reasonCodeService } from '@/modules/settings/services/reason-code.service'
import type { ReasonCodeItem } from '@/modules/settings/types/reason-code.types'
import { stockAdjustmentService } from '../../services/stock-adjustment.service'
import type {
  StockAdjustment,
  StockAdjustmentListItem,
  StockAdjustmentMode,
  StockAdjustmentOptions,
  StockAdjustmentPayload,
  StockAdjustmentProductOption,
  StockAdjustmentUnitOption,
} from '../../types/stock-adjustment.types'

const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  selectedAdjustment?: StockAdjustmentListItem
  options: StockAdjustmentOptions
}>()
const emit = defineEmits<{ saved: [adjustment: StockAdjustment] }>()

interface DraftItem {
  selection: string | number
  product_variant_id: number | null
  product_option: StockAdjustmentProductOption | null
  units: StockAdjustmentUnitOption[]
  stock_quantity: number
  unit_id: number | null
  direction: 'increase' | 'decrease'
  unit_quantity: string
  counted_quantity: string
  unit_cost: string
  batch_number: string
  expiry_date: string | null
  notes: string
}

interface DraftForm {
  branch_id: string
  warehouse_id: string
  adjustment_date: string
  reason: string
  adjustment_mode: StockAdjustmentMode
  notes: string
  items: DraftItem[]
}

const DECREASE_ONLY = ['damaged', 'expired', 'lost']
const INCREASE_ONLY = ['opening_stock', 'found']

function todayIso(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const emptyItem = (defaultDirection: 'increase' | 'decrease' = 'increase'): DraftItem => ({
  selection: '',
  product_variant_id: null,
  product_option: null,
  units: [],
  stock_quantity: 0,
  unit_id: null,
  direction: defaultDirection,
  unit_quantity: '',
  counted_quantity: '',
  unit_cost: '',
  batch_number: '',
  expiry_date: null,
  notes: '',
})

const initialForm = (): DraftForm => ({
  branch_id: '__all__',
  warehouse_id: '',
  adjustment_date: todayIso(),
  reason: 'stock_opname',
  adjustment_mode: 'opname',
  notes: '',
  items: [emptyItem()],
})

const form = reactive<DraftForm>(initialForm())
const loading = ref(false)
const loadingFetch = ref(false)
const loadingFetchError = ref(false)
const loadingSnapshot = ref(false)
const errors = ref<Record<string, string>>({})
const generalError = ref('')

const isEdit = computed(() => Boolean(props.selectedAdjustment))
const canViewCost = computed(() => Boolean(props.options.can_view_cost))
const isOpname = computed(() => form.adjustment_mode === 'opname')
const isOpeningStock = computed(() => form.reason === 'opening_stock')
const lockedDirection = computed<'increase' | 'decrease' | null>(() => {
  if (DECREASE_ONLY.includes(form.reason)) return 'decrease'
  if (INCREASE_ONLY.includes(form.reason)) return 'increase'
  return null
})

const creatableReasons = computed(() =>
  props.options.reasons.filter(r => r.allowed_for_create || r.value === form.reason),
)

const visibleWarehouses = computed(() => {
  const matching = props.options.warehouses.filter((warehouse) => {
    if (!form.branch_id || form.branch_id === '__all__') return true
    if (form.branch_id === '__dc__') {
      return !warehouse.branch_ids?.length && warehouse.branch_id === null
    }
    const ids = warehouse.branch_ids?.length
      ? warehouse.branch_ids.map(String)
      : (warehouse.branch_id !== null ? [String(warehouse.branch_id)] : [])
    return ids.includes(form.branch_id)
  })
  return [...new Map(matching.map(w => [w.id, w])).values()]
})

const hasDcWarehouses = computed(() =>
  props.options.warehouses.some(w => !w.branch_ids?.length && w.branch_id === null),
)

const merchantStore = useMerchantStore()
const {
  hasPhysicalWarehouses,
  outletLocations,
  physicalWarehouses,
  locationLabel,
  resolveDefaultLocationId,
} = useStockLocationOptions(
  () => visibleWarehouses.value,
  () => props.options.has_physical_warehouses,
)

const quantityFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })

function resetForm() {
  Object.assign(form, initialForm())
  errors.value = {}
  generalError.value = ''
  loading.value = false
  loadingFetch.value = false
  loadingFetchError.value = false
  loadingSnapshot.value = false
}

const searchProductOptions: ComboboxFetcher = async (search, _params, requestOptions) => {
  if (!form.warehouse_id) return []
  return stockAdjustmentService.searchProductOptions(
    search,
    {
      warehouse_id: Number(form.warehouse_id),
      reason: form.reason,
      per_page: 20,
    },
    requestOptions,
  )
}

function selectedUnitOption(item: DraftItem) {
  return item.units.find(u => u.unit_id === item.unit_id)
}

function stockInSelectedUnit(item: DraftItem): number {
  const rate = Number(selectedUnitOption(item)?.conversion_rate ?? 1)
  return rate > 0 ? item.stock_quantity / rate : item.stock_quantity
}

function effectiveSignedUnitQty(item: DraftItem): number {
  if (isOpname.value) {
    if (item.counted_quantity === '') return 0
    const counted = Number(item.counted_quantity)
    if (!Number.isFinite(counted)) return 0
    return Number((counted - stockInSelectedUnit(item)).toFixed(4))
  }

  const raw = Number(item.unit_quantity)
  if (!Number.isFinite(raw) || raw <= 0) return 0
  const dir = lockedDirection.value ?? item.direction
  return dir === 'decrease' ? -Math.abs(raw) : Math.abs(raw)
}

function resultingStockInUnit(item: DraftItem): number {
  if (isOpname.value) {
    if (item.counted_quantity === '') return stockInSelectedUnit(item)
    const counted = Number(item.counted_quantity)
    return Number.isFinite(counted) ? counted : stockInSelectedUnit(item)
  }
  return Number((stockInSelectedUnit(item) + effectiveSignedUnitQty(item)).toFixed(4))
}

function isIncomingItem(item: DraftItem): boolean {
  return effectiveSignedUnitQty(item) > 0
}

function isDuplicateItem(index: number): boolean {
  const variantId = form.items[index]?.product_variant_id
  return (
    variantId !== null
    && variantId !== undefined
    && form.items.some((it, i) => i !== index && it.product_variant_id === variantId)
  )
}

const opnameChangedCount = computed(() => {
  if (!isOpname.value) return form.items.filter(i => i.product_variant_id !== null).length
  return form.items.filter(i => i.product_variant_id !== null && Math.abs(effectiveSignedUnitQty(i)) > 0.00005).length
})

function onProductSelected(item: DraftItem, option: StockAdjustmentProductOption | null) {
  if (!option) {
    Object.assign(item, emptyItem(lockedDirection.value ?? 'increase'))
    return
  }
  item.product_variant_id = option.product_variant_id
  item.selection = option.product_variant_id
  item.product_option = option
  item.units = option.units
  item.stock_quantity = Number(option.stock_quantity)
  const baseUnit = item.units.find(u => u.is_base) ?? item.units[0]
  item.unit_id = baseUnit?.unit_id ?? null
  item.unit_cost = baseUnit?.unit_cost !== null && baseUnit?.unit_cost !== undefined
    ? String(baseUnit.unit_cost)
    : ''
  if (isOpname.value) {
    item.counted_quantity = String(stockInSelectedUnit(item))
  }
  if (lockedDirection.value) {
    item.direction = lockedDirection.value
  }
}

function onUnitChanged(item: DraftItem, rawValue: unknown) {
  const unitId = Number(rawValue)
  item.unit_id = Number.isFinite(unitId) && unitId > 0 ? unitId : null
  const unit = selectedUnitOption(item)
  item.unit_cost = unit?.unit_cost !== null && unit?.unit_cost !== undefined ? String(unit.unit_cost) : ''
  if (isOpname.value && item.product_variant_id) {
    item.counted_quantity = String(Number(stockInSelectedUnit(item).toFixed(4)))
  }
}

function addItem() {
  form.items.push(emptyItem(lockedDirection.value ?? 'increase'))
}

function removeItem(index: number) {
  if (form.items.length > 1) {
    form.items.splice(index, 1)
  } else {
    Object.assign(form.items[0]!, emptyItem(lockedDirection.value ?? 'increase'))
  }
}

async function loadWarehouseSnapshot() {
  if (!form.warehouse_id) {
    toast.warning('Pilih gudang terlebih dahulu.')
    return
  }

  loadingSnapshot.value = true
  generalError.value = ''
  try {
    const snapshot = await stockAdjustmentService.getWarehouseSnapshot({
      warehouse_id: Number(form.warehouse_id),
      limit: 150,
    })

    if (snapshot.length === 0) {
      toast.info('Belum ada item berstok di gudang ini. Anda tetap bisa menambahkan item secara manual.')
      return
    }

    form.items = snapshot.map((opt) => {
      const baseUnit = opt.units.find(u => u.is_base) ?? opt.units[0]
      const rate = Number(baseUnit?.conversion_rate ?? 1)
      const stockInUnit = rate > 0 ? Number((opt.stock_quantity / rate).toFixed(4)) : opt.stock_quantity
      return {
        selection: opt.product_variant_id,
        product_variant_id: opt.product_variant_id,
        product_option: opt,
        units: opt.units,
        stock_quantity: Number(opt.stock_quantity),
        unit_id: baseUnit?.unit_id ?? null,
        direction: 'increase',
        unit_quantity: '',
        counted_quantity: String(stockInUnit),
        unit_cost: baseUnit?.unit_cost !== null && baseUnit?.unit_cost !== undefined ? String(baseUnit.unit_cost) : '',
        batch_number: '',
        expiry_date: null,
        notes: '',
      }
    })

    toast.success(`${snapshot.length} item stok berhasil dimuat. Masukkan angka Stok Fisik yang berbeda untuk dihitung selisihnya.`)
  } catch (error) {
    toast.error(normalizeError(error).message)
  } finally {
    loadingSnapshot.value = false
  }
}

function itemError(index: number): string {
  return (
    errors.value[`items.${index}.product_variant_id`]
    ?? errors.value[`items.${index}.counted_quantity`]
    ?? errors.value[`items.${index}.unit_quantity`]
    ?? errors.value[`items.${index}.unit_id`]
    ?? errors.value[`items.${index}.unit_cost`]
    ?? ''
  )
}

async function fetchAdjustmentForEdit() {
  if (!props.selectedAdjustment) return
  loadingFetch.value = true
  loadingFetchError.value = false
  try {
    // 0 N+1 HTTP calls: endpoint show() sudah menyertakan units[] dan current_stock_quantity!
    const adjustment: StockAdjustment = await stockAdjustmentService.show(props.selectedAdjustment.id)
    const mode: StockAdjustmentMode = adjustment.adjustment_mode ?? (adjustment.reason === 'stock_opname' ? 'opname' : 'delta')

    const items: DraftItem[] = adjustment.items.map((item) => {
      const units = item.units ?? []
      const label = `${item.product_name ?? ''}${item.variant_name ? ` / ${item.variant_name}` : ''} · ${item.sku ?? ''}`
      const stockQty = Number(item.current_stock_quantity ?? item.system_quantity ?? 0)
      const option: StockAdjustmentProductOption = {
        product_variant_id: item.product_variant_id,
        product_id: item.product_id ?? 0,
        product_name: item.product_name ?? '',
        product_type: item.product_type ?? 'product',
        variant_name: item.variant_name ?? null,
        sku: item.sku ?? '',
        label,
        stock_quantity: stockQty,
        avg_cost: null,
        can_view_cost: canViewCost.value,
        units,
      }

      return {
        selection: item.product_variant_id,
        product_variant_id: item.product_variant_id,
        product_option: option,
        units,
        stock_quantity: stockQty,
        unit_id: item.unit_id,
        direction: Number(item.unit_quantity) < 0 ? 'decrease' : 'increase',
        unit_quantity: String(Math.abs(Number(item.unit_quantity))),
        counted_quantity: item.counted_quantity !== null && item.counted_quantity !== undefined
          ? String(item.counted_quantity)
          : '',
        unit_cost: item.unit_cost !== null && item.unit_cost !== undefined ? String(item.unit_cost) : '',
        batch_number: item.batch_number ?? '',
        expiry_date: item.expiry_date ?? null,
        notes: item.notes ?? '',
      }
    })

    Object.assign(form, {
      branch_id: '__all__',
      warehouse_id: String(adjustment.warehouse_id),
      adjustment_date: String(adjustment.adjustment_date).slice(0, 10),
      reason: adjustment.reason,
      adjustment_mode: mode,
      notes: adjustment.notes ?? '',
      items: items.length > 0 ? items : [emptyItem()],
    })
  } catch (error) {
    generalError.value = normalizeError(error).message
    loadingFetchError.value = true
  } finally {
    loadingFetch.value = false
  }
}

const masterAdjustmentReasons = ref<ReasonCodeItem[]>([])

async function loadMasterAdjustmentReasons() {
  if (masterAdjustmentReasons.value.length > 0) return
  try {
    masterAdjustmentReasons.value = await reasonCodeService.options('stock_adjustment')
  } catch {
    masterAdjustmentReasons.value = []
  }
}

function applyMasterAdjustmentReason(item: ReasonCodeItem) {
  form.notes = `[${item.code}] ${item.name}`
}

watch(open, async (isOpen) => {
  if (!isOpen) return
  void loadMasterAdjustmentReasons()
  resetForm()
  if (props.selectedAdjustment) {
    await fetchAdjustmentForEdit()
  } else {
    const defaultLocationId = resolveDefaultLocationId(merchantStore.activeBranch?.id)
    if (defaultLocationId) {
      form.warehouse_id = defaultLocationId
    }
  }
})

watch(() => form.reason, (newReason) => {
  if (newReason === 'stock_opname') {
    form.adjustment_mode = 'opname'
  } else {
    form.adjustment_mode = 'delta'
  }

  if (DECREASE_ONLY.includes(newReason)) {
    for (const item of form.items) item.direction = 'decrease'
  } else if (INCREASE_ONLY.includes(newReason)) {
    for (const item of form.items) item.direction = 'increase'
  }
})

watch(() => form.branch_id, () => {
  if (
    form.warehouse_id
    && !visibleWarehouses.value.some(w => String(w.id) === form.warehouse_id)
  ) {
    form.warehouse_id = ''
  }
})

watch(
  () => form.warehouse_id,
  (warehouseId, previousWarehouseId) => {
    if (!previousWarehouseId || warehouseId === previousWarehouseId) return
    form.items = [emptyItem(lockedDirection.value ?? 'increase')]
  },
)

async function handleSubmit() {
  errors.value = {}
  generalError.value = ''

  if (!form.warehouse_id) {
    generalError.value = 'Pilih gudang atau lokasi terlebih dahulu.'
    return
  }

  if (form.items.some((_, index) => isDuplicateItem(index))) {
    generalError.value = 'Produk/varian yang sama tidak boleh ditambahkan lebih dari satu kali.'
    return
  }

  // Pada mode Opname, otomatis hanya kirim item yang benar-benar memiliki selisih (!= 0)
  const activeItems = isOpname.value
    ? form.items.filter(item => item.product_variant_id !== null && Math.abs(effectiveSignedUnitQty(item)) > 0.00005)
    : form.items.filter(item => item.product_variant_id !== null)

  if (activeItems.length === 0) {
    generalError.value = isOpname.value
      ? 'Minimal satu item harus memiliki selisih antara Stok Fisik dan Stok Sistem.'
      : 'Lengkapi minimal satu item produk beserta satuan dan jumlah penyesuaiannya.'
    return
  }

  const payloadItems = activeItems.map((item) => {
    const signedQty = effectiveSignedUnitQty(item)
    const costVal = canViewCost.value && item.unit_cost !== '' && !Number.isNaN(Number(item.unit_cost))
      ? Number(item.unit_cost)
      : null

    return {
      product_variant_id: Number(item.product_variant_id),
      unit_id: Number(item.unit_id),
      unit_quantity: signedQty,
      counted_quantity: isOpname.value ? Number(item.counted_quantity) : null,
      unit_cost: signedQty > 0 ? costVal : null,
      batch_number: signedQty > 0 && item.batch_number.trim() ? item.batch_number.trim() : null,
      expiry_date: signedQty > 0 && item.expiry_date ? item.expiry_date : null,
      notes: item.notes.trim() || null,
    }
  })

  if (payloadItems.some(it => !it.product_variant_id || !it.unit_id || !it.unit_quantity)) {
    generalError.value = 'Pastikan setiap item memiliki produk, satuan, dan jumlah lebih dari nol.'
    return
  }

  if (isOpeningStock.value && payloadItems.some(it => (it.unit_quantity ?? 0) <= 0 || it.unit_cost === null || it.unit_cost < 0)) {
    generalError.value = 'Saldo awal wajib memiliki jumlah positif dan biaya masuk per satuan.'
    return
  }

  const payload: StockAdjustmentPayload = {
    warehouse_id: Number(form.warehouse_id),
    adjustment_date: form.adjustment_date,
    reason: form.reason,
    adjustment_mode: form.adjustment_mode,
    notes: form.notes.trim() || null,
    items: payloadItems,
  }

  loading.value = true
  try {
    const saved = isEdit.value && props.selectedAdjustment
      ? await stockAdjustmentService.update(props.selectedAdjustment.id, payload)
      : await stockAdjustmentService.store(payload)
    emit('saved', saved)
    open.value = false
    resetForm()
  } catch (error) {
    const normalized = normalizeError(error)
    if (normalized.status === 422) {
      errors.value = normalized.errors
      generalError.value = normalized.message
    } else {
      generalError.value = normalized.message
    }
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      class="max-h-[92dvh] w-[calc(100vw-1.5rem)] max-w-[calc(100vw-1.5rem)] sm:max-w-[calc(100vw-2rem)] lg:max-w-6xl flex flex-col gap-0 p-0 overflow-hidden"
      @interact-outside.prevent
    >
      <DialogHeader class="border-b border-border/60 px-6 py-5 pr-12">
        <div class="flex items-center justify-between gap-3 flex-wrap">
          <div class="space-y-0.5">
            <DialogTitle class="text-lg font-semibold tracking-tight">
              {{ isEdit ? `Ubah Draft ${selectedAdjustment?.document_number}` : 'Buat Penyesuaian Stok' }}
            </DialogTitle>
            <DialogDescription class="text-xs text-muted-foreground">
              {{
                isOpname
                  ? 'Mode Stock Opname: masukkan angka Stok Fisik terhitung, sistem akan menghitung selisih otomatis.'
                  : 'Mode Koreksi: catat penambahan atau pengurangan stok untuk satu gudang (termasuk Gudang Pusat DC).'
              }}
            </DialogDescription>
          </div>
          <Badge variant="secondary" class="rounded-full text-xs font-medium px-2.5">Draft</Badge>
        </div>
      </DialogHeader>

      <form class="flex min-h-0 flex-1 flex-col overflow-hidden" @submit.prevent="handleSubmit">
        <div class="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          <Alert v-if="generalError" variant="destructive">
            <AlertCircle class="size-4" />
            <AlertTitle>Penyesuaian belum tersimpan</AlertTitle>
            <AlertDescription class="flex flex-wrap items-center justify-between gap-3">
              <span>{{ generalError }}</span>
              <Button v-if="loadingFetchError" type="button" variant="outline" size="sm" @click="fetchAdjustmentForEdit">
                Coba lagi
              </Button>
            </AlertDescription>
          </Alert>

          <div v-if="loadingFetch" class="flex min-h-52 items-center justify-center gap-3 text-sm text-muted-foreground" role="status">
            <Spinner /> Memuat draft penyesuaian...
          </div>

          <template v-else-if="!loadingFetchError">
            <!-- Bagian 1: Header Dokumen -->
            <section class="rounded-xl border border-border/70 bg-muted/15 p-4 sm:p-5 space-y-4">
              <div class="space-y-0.5">
                <h3 class="text-sm font-semibold text-foreground">Informasi Dokumen</h3>
                <p class="text-xs text-muted-foreground">Tentukan lokasi stok, alasan penyesuaian, dan tanggal dokumen.</p>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Field class="gap-1.5">
                  <FieldLabel>Filter Cabang <span class="font-normal text-muted-foreground">(opsional)</span></FieldLabel>
                  <Select v-model="form.branch_id" :disabled="loading">
                    <SelectTrigger class="h-9 w-full">
                      <SelectValue placeholder="Semua cabang & DC" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__all__">{{ hasPhysicalWarehouses ? 'Semua Cabang & Gudang Pusat' : 'Semua Cabang' }}</SelectItem>
                      <SelectItem v-if="hasPhysicalWarehouses && hasDcWarehouses" value="__dc__">Hanya Gudang Pusat (DC)</SelectItem>
                      <SelectItem v-for="branch in options.branches" :key="branch.id" :value="String(branch.id)">
                        {{ branch.name }} ({{ branch.code }})
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </Field>

                <Field class="gap-1.5" :data-invalid="!!errors.warehouse_id">
                  <FieldLabel required>{{ hasPhysicalWarehouses ? 'Lokasi Stok / Gudang' : 'Outlet' }}</FieldLabel>
                  <Select v-model="form.warehouse_id" :disabled="loading">
                    <SelectTrigger class="h-9 w-full" aria-label="Pilih lokasi stok">
                      <SelectValue :placeholder="`Pilih ${locationLabel.toLowerCase()}...`" />
                    </SelectTrigger>
                    <SelectContent>
                      <template v-if="hasPhysicalWarehouses">
                        <SelectGroup v-if="outletLocations.length > 0">
                          <SelectLabel>Outlet</SelectLabel>
                          <SelectItem v-for="w in outletLocations" :key="w.id" :value="String(w.id)" class="pl-3.5">
                            {{ w.name }} ({{ w.code }})
                          </SelectItem>
                        </SelectGroup>
                        <SelectSeparator v-if="outletLocations.length > 0 && physicalWarehouses.length > 0" class="my-1" />
                        <SelectGroup v-if="physicalWarehouses.length > 0">
                          <SelectLabel>Gudang</SelectLabel>
                          <SelectItem v-for="w in physicalWarehouses" :key="w.id" :value="String(w.id)" class="pl-3.5">
                            {{ w.name }} ({{ w.code }})
                            <template v-if="w.warehouse_role">
                              — {{ WAREHOUSE_ROLE_META[w.warehouse_role]?.shortLabel }}
                            </template>
                          </SelectItem>
                        </SelectGroup>
                      </template>
                      <template v-else>
                        <SelectItem v-for="w in visibleWarehouses" :key="w.id" :value="String(w.id)">
                          {{ w.name }} ({{ w.code }})
                        </SelectItem>
                      </template>
                    </SelectContent>
                  </Select>
                  <FieldError v-if="errors.warehouse_id">{{ errors.warehouse_id }}</FieldError>
                </Field>

                <Field class="gap-1.5" :data-invalid="!!errors.reason">
                  <FieldLabel required>Alasan Penyesuaian</FieldLabel>
                  <Select v-model="form.reason" :disabled="loading">
                    <SelectTrigger class="h-9 w-full" aria-label="Pilih alasan">
                      <SelectValue placeholder="Pilih alasan..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem v-for="r in creatableReasons" :key="r.value" :value="r.value">
                        {{ r.label }}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <FieldError v-if="errors.reason">{{ errors.reason }}</FieldError>
                </Field>

                <Field class="gap-1.5" :data-invalid="!!errors.adjustment_date">
                  <FieldLabel required>Tanggal</FieldLabel>
                  <DatePicker
                    :model-value="form.adjustment_date"
                    placeholder="Pilih tanggal"
                    :disabled="loading"
                    class="h-9 w-full"
                    @update:model-value="(val) => { if (val) form.adjustment_date = val }"
                  />
                  <FieldError v-if="errors.adjustment_date">{{ errors.adjustment_date }}</FieldError>
                </Field>

                <Field class="gap-1.5 sm:col-span-2 lg:col-span-4">
                  <FieldLabel>Catatan Dokumen <span class="font-normal text-muted-foreground">(opsional)</span></FieldLabel>
                  <div v-if="masterAdjustmentReasons.length > 0" class="flex flex-wrap gap-1.5 pb-0.5">
                    <Button
                      v-for="rc in masterAdjustmentReasons"
                      :key="rc.id"
                      type="button"
                      variant="outline"
                      size="sm"
                      class="h-6 rounded-full px-2 text-[11px]"
                      :disabled="loading"
                      @click="applyMasterAdjustmentReason(rc)"
                    >
                      {{ rc.name }}
                    </Button>
                  </div>
                  <Textarea
                    v-model="form.notes"
                    rows="2"
                    class="min-h-16 w-full resize-y"
                    placeholder="Contoh: Stock opname akhir bulan, penyesuaian stok gudang cabang..."
                    :disabled="loading"
                  />
                </Field>
              </div>
            </section>

            <!-- Bagian 2: Daftar Item -->
            <section class="rounded-xl border border-border/70 bg-card overflow-hidden">
              <div class="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 bg-muted/20 px-4 py-3.5 sm:px-5">
                <div class="space-y-0.5">
                  <h3 class="text-sm font-semibold text-foreground">
                    Daftar Item ({{ isOpname ? `${opnameChangedCount} berselisih dari ${form.items.length}` : `${form.items.length} item` }})
                  </h3>
                  <p class="text-xs text-muted-foreground">
                    Mendukung Produk Jadi, Barang Setengah Jadi, dan Bahan Baku (cari via nama, SKU, atau barcode).
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <Button
                    v-if="isOpname"
                    type="button"
                    variant="outline"
                    size="sm"
                    class="h-8 gap-1.5 text-xs"
                    :disabled="loading || loadingSnapshot || !form.warehouse_id"
                    @click="loadWarehouseSnapshot"
                  >
                    <Spinner v-if="loadingSnapshot" class="size-3.5" />
                    <Boxes v-else class="size-3.5" />
                    Muat Semua Stok Gudang
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    class="h-8 gap-1.5 text-xs"
                    :disabled="loading || !form.warehouse_id"
                    @click="addItem"
                  >
                    <Plus class="size-3.5" /> Tambah Item
                  </Button>
                </div>
              </div>

              <div class="divide-y divide-border/60">
                <article
                  v-for="(item, index) in form.items"
                  :key="index"
                  class="p-4 sm:p-5 space-y-3.5"
                >
                  <div class="flex items-start justify-between gap-3">
                    <div class="flex-1 min-w-0 grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
                      <!-- Produk / Varian -->
                      <Field
                        class="gap-1.5 lg:col-span-5"
                        :data-invalid="!!itemError(index) || isDuplicateItem(index)"
                      >
                        <FieldLabel required>Produk / Bahan #{{ index + 1 }}</FieldLabel>
                        <ServerComboBox
                          :key="`${form.warehouse_id}-${form.reason}-${index}`"
                          :id="`adjustment-product-${index}`"
                          v-model="item.selection"
                          :fetcher="searchProductOptions"
                          value-key="product_variant_id"
                          label-key="label"
                          :initial-option="item.product_option"
                          :disabled="loading || !form.warehouse_id"
                          placeholder="Cari nama produk, SKU, atau barcode..."
                          search-placeholder="Ketik nama, SKU, atau barcode..."
                          empty-text="Produk tidak ditemukan."
                          @select="onProductSelected(item, $event)"
                        />
                        <FieldError v-if="itemError(index)">{{ itemError(index) }}</FieldError>
                        <p v-if="isDuplicateItem(index)" class="text-xs text-destructive">
                          Produk/varian sudah dipilih pada baris lain.
                        </p>
                      </Field>

                      <!-- Satuan -->
                      <Field v-if="item.product_variant_id" class="gap-1.5 lg:col-span-2">
                        <FieldLabel required>Satuan</FieldLabel>
                        <Select
                          :model-value="item.unit_id ? String(item.unit_id) : ''"
                          :disabled="loading"
                          @update:model-value="onUnitChanged(item, $event)"
                        >
                          <SelectTrigger class="h-9 w-full">
                            <SelectValue placeholder="Satuan" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem v-for="u in item.units" :key="u.unit_id" :value="String(u.unit_id)">
                              {{ u.unit_code }} ({{ quantityFormat.format(u.conversion_rate) }})
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </Field>

                      <!-- MODE OPNAME: Stok Sistem + Input Stok Fisik -->
                      <template v-if="item.product_variant_id && isOpname">
                        <Field class="gap-1.5 lg:col-span-2">
                          <FieldLabel>Stok Sistem</FieldLabel>
                          <div class="flex h-9 items-center justify-between rounded-md border border-border/60 bg-muted/30 px-3 text-sm tabular-nums text-muted-foreground">
                            <span>{{ quantityFormat.format(stockInSelectedUnit(item)) }}</span>
                            <span class="text-xs">{{ selectedUnitOption(item)?.unit_code }}</span>
                          </div>
                        </Field>

                        <Field class="gap-1.5 lg:col-span-3">
                          <FieldLabel required>Stok Fisik Terhitung</FieldLabel>
                          <div class="flex items-center gap-2">
                            <Input
                              v-model="item.counted_quantity"
                              type="number"
                              min="0"
                              step="any"
                              placeholder="0"
                              class="h-9 w-full tabular-nums"
                              :disabled="loading"
                            />
                            <Badge
                              variant="outline"
                              class="shrink-0 rounded-full text-xs font-medium tabular-nums px-2.5 py-1"
                              :class="
                                effectiveSignedUnitQty(item) > 0
                                  ? 'bg-emerald-500/10 text-emerald-700 border-emerald-500/25 dark:text-emerald-300'
                                  : effectiveSignedUnitQty(item) < 0
                                    ? 'bg-rose-500/10 text-rose-700 border-rose-500/25 dark:text-rose-300'
                                    : 'bg-muted text-muted-foreground border-border/80'
                              "
                            >
                              {{
                                effectiveSignedUnitQty(item) === 0
                                  ? 'Cocok'
                                  : `${effectiveSignedUnitQty(item) > 0 ? '+' : ''}${quantityFormat.format(effectiveSignedUnitQty(item))}`
                              }}
                            </Badge>
                          </div>
                        </Field>
                      </template>

                      <!-- MODE KOREKSI / DELTA: Arah + Jumlah -->
                      <template v-else-if="item.product_variant_id">
                        <Field class="gap-1.5 lg:col-span-2">
                          <FieldLabel required>Arah</FieldLabel>
                          <Select
                            v-if="!lockedDirection"
                            v-model="item.direction"
                            :disabled="loading"
                          >
                            <SelectTrigger class="h-9 w-full">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="increase">Tambah (+)</SelectItem>
                              <SelectItem value="decrease">Kurangi (−)</SelectItem>
                            </SelectContent>
                          </Select>
                          <div
                            v-else
                            class="flex h-9 items-center rounded-md border border-border/60 bg-muted/30 px-3 text-xs font-medium"
                            :class="lockedDirection === 'increase' ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'"
                          >
                            {{ lockedDirection === 'increase' ? 'Tambah (+)' : 'Kurangi (−)' }}
                          </div>
                        </Field>

                        <Field class="gap-1.5 lg:col-span-3">
                          <FieldLabel required>Jumlah (bisa desimal)</FieldLabel>
                          <Input
                            v-model="item.unit_quantity"
                            type="number"
                            min="0.0001"
                            step="any"
                            placeholder="Contoh: 5 atau 0.5"
                            class="h-9 w-full tabular-nums"
                            :disabled="loading"
                          />
                          <p class="text-[11px] text-muted-foreground tabular-nums">
                            Stok {{ quantityFormat.format(stockInSelectedUnit(item)) }} →
                            <strong :class="resultingStockInUnit(item) < 0 ? 'text-destructive' : 'text-foreground'">
                              {{ quantityFormat.format(resultingStockInUnit(item)) }} {{ selectedUnitOption(item)?.unit_code }}
                            </strong>
                          </p>
                        </Field>
                      </template>
                    </div>

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      class="mt-6 size-8 shrink-0 text-muted-foreground hover:text-destructive"
                      :disabled="loading"
                      aria-label="Hapus item"
                      @click="removeItem(index)"
                    >
                      <Trash2 class="size-4" />
                    </Button>
                  </div>

                  <!-- Baris Tambahan: HPP (jika berwenang & masuk), Batch/Expiry (jika masuk), Catatan Item -->
                  <div v-if="item.product_variant_id" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 pt-1">
                    <Field v-if="canViewCost && isIncomingItem(item)" class="gap-1.5 lg:col-span-3">
                      <FieldLabel :required="isOpeningStock">
                        Biaya Masuk / {{ selectedUnitOption(item)?.unit_code || 'Satuan' }}
                      </FieldLabel>
                      <Input
                        v-model="item.unit_cost"
                        type="number"
                        min="0"
                        step="any"
                        placeholder="Kosong = HPP berjalan"
                        class="h-9 w-full tabular-nums"
                        :required="isOpeningStock"
                        :disabled="loading"
                      />
                    </Field>

                    <Field v-if="isIncomingItem(item)" class="gap-1.5 lg:col-span-3">
                      <FieldLabel>No. Batch <span class="font-normal text-muted-foreground">(opsional)</span></FieldLabel>
                      <Input
                        v-model="item.batch_number"
                        maxlength="80"
                        placeholder="Contoh: LOT-2026-01"
                        class="h-9 w-full"
                        :disabled="loading"
                      />
                    </Field>

                    <Field v-if="isIncomingItem(item)" class="gap-1.5 lg:col-span-3">
                      <FieldLabel>Kedaluwarsa <span class="font-normal text-muted-foreground">(opsional)</span></FieldLabel>
                      <DatePicker
                        v-model="item.expiry_date"
                        placeholder="Pilih tanggal"
                        clearable
                        :disabled="loading"
                        class="h-9 w-full"
                      />
                    </Field>

                    <Field
                      class="gap-1.5"
                      :class="isIncomingItem(item) ? (canViewCost ? 'lg:col-span-3' : 'lg:col-span-6') : 'lg:col-span-12'"
                    >
                      <FieldLabel>Catatan Item <span class="font-normal text-muted-foreground">(opsional)</span></FieldLabel>
                      <Input
                        v-model="item.notes"
                        maxlength="255"
                        placeholder="Keterangan singkat item ini..."
                        class="h-9 w-full"
                        :disabled="loading"
                      />
                    </Field>
                  </div>
                </article>
              </div>
            </section>
          </template>
        </div>

        <DialogFooter class="mx-0 mb-0 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-border/60 bg-muted/20 px-6 py-4">
          <p class="text-xs text-muted-foreground">
            Dokumen disimpan sebagai <strong>Draft</strong>; stok baru berubah setelah di-<strong>Posting</strong>.
          </p>
          <div class="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" :disabled="loading" @click="open = false">
              Batal
            </Button>
            <Button type="submit" size="sm" :disabled="loading || loadingFetch || loadingFetchError">
              <Spinner v-if="loading" class="mr-1.5 size-3.5" />
              {{ loading ? 'Menyimpan...' : (isEdit ? 'Simpan Perubahan' : 'Simpan Draft') }}
            </Button>
          </div>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
