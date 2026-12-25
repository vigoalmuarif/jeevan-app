<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { Add01Icon, Delete03Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import ComboboxSelect from '@/components/ui/combobox/ComboboxSelect.vue'
import { DatePicker } from '@/components/ui/date-picker'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Input } from '@/components/ui/input'
import MoneyInput from '@/components/ui/input-group/MoneyInput.vue'
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@/components/ui/number-field'
import { Textarea } from '@/components/ui/textarea'
import ServerComboBox from '@/components/server-combobox/ServerComboBox.vue'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import { useStockLocationOptions } from '@/core/composables/useStockLocationOptions'
import { useMerchantStore } from '@/core/stores/merchant.store'
import { normalizeError } from '@/lib/errors'
import type { ComboboxFetcher } from '@/core/composables/useComboBox'
import { toast } from 'vue-sonner'
import { goodsReceiptService } from '../../services/goods-receipt.service'
import { purchaseOrderService } from '../../services/purchase-order.service'
import {
  calculatePurchaseDocument,
  multiplyQtyByConversion,
  toLocalIsoDate,
} from '../../utils/purchase-format'
import type {
  GoodsReceipt,
  GoodsReceiptItemPayload,
  GoodsReceiptListItem,
  GoodsReceiptOptions,
  GoodsReceiptPayload,
  GoodsReceiptProductOption,
} from '../../types/goods-receipt.types'
import type { PurchaseOrder } from '../../types/purchase-order.types'

const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  selectedReceipt?: GoodsReceiptListItem
  options: GoodsReceiptOptions
  initialPurchaseOrderId?: string
}>()
const emit = defineEmits<{ saved: [receipt: GoodsReceipt] }>()

type DraftBatch = {
  batch_number: string
  expiry_date: string | null
  unit_quantity: number | string
}

type DraftItem = {
  uid: number
  selection: string | null
  purchase_order_item_id: number | null
  po_ordered_unit_quantity: number | null
  po_received_unit_quantity: number | null
  po_remaining_unit_quantity: number | null
  po_unit_code: string | null
  product_variant_id: number | null
  unit_id: number | null
  unit_quantity: number | string
  unit_price: number | string
  discount_type: 'percent' | 'amount' | ''
  discount_value: number | string
  tax_rate: number | string
  notes: string
  track_expiry: boolean
  batches: DraftBatch[]
}

type Draft = {
  purchase_order_id: string
  supplier_id: string
  warehouse_id: string
  receipt_date: string | null
  delivery_note_number: string
  is_tax_inclusive: boolean
  discount_type: 'percent' | 'amount' | ''
  discount_value: number | string
  landed_cost_amount: number | string
  landed_cost_allocation_method: 'value' | 'quantity' | 'equal'
  landed_cost_notes: string
  notes: string
  items: DraftItem[]
}

let nextRowUid = 1
let fetchRequestSeq = 0

const emptyItem = (): DraftItem => ({
  uid: nextRowUid++,
  selection: '',
  purchase_order_item_id: null,
  po_ordered_unit_quantity: null,
  po_received_unit_quantity: null,
  po_remaining_unit_quantity: null,
  po_unit_code: null,
  product_variant_id: null,
  unit_id: null,
  unit_quantity: '',
  unit_price: 0,
  discount_type: '',
  discount_value: 0,
  tax_rate: '',
  notes: '',
  track_expiry: false,
  batches: [],
})

function addBatchRow(item: DraftItem) {
  const allocated = item.batches.reduce((sum, b) => sum + (Number(b.unit_quantity) || 0), 0)
  const totalQty = Number(item.unit_quantity) || 0
  const remaining = Math.max(0, Math.round((totalQty - allocated) * 10000) / 10000)
  item.batches.push({
    batch_number: '',
    expiry_date: null,
    unit_quantity: remaining > 0 ? remaining : '',
  })
}

function removeBatchRow(item: DraftItem, bIdx: number) {
  item.batches.splice(bIdx, 1)
}

function batchQtyTotal(item: DraftItem): number {
  return Math.round(item.batches.reduce((sum, b) => sum + (Number(b.unit_quantity) || 0), 0) * 10000) / 10000
}

const initialDraft = (): Draft => ({
  purchase_order_id: '',
  supplier_id: '',
  warehouse_id: '',
  receipt_date: toLocalIsoDate(),
  delivery_note_number: '',
  is_tax_inclusive: Boolean(props.options.settings?.prices_include_tax),
  discount_type: '',
  discount_value: 0,
  landed_cost_amount: 0,
  landed_cost_allocation_method: 'value',
  landed_cost_notes: '',
  notes: '',
  items: [emptyItem()],
})

const form = reactive<Draft>(initialDraft())
const selectedProductOptions = reactive<Record<string, GoodsReceiptProductOption>>({})
const loading = ref(false)
const loadingFetch = ref(false)
const loadingFetchError = ref(false)
const errors = ref<Record<string, string>>({})
const generalError = ref('')

const isEdit = computed(() => !!props.selectedReceipt)
const receiptMode = ref<'po' | 'direct'>('po')
const isPoLinked = computed(() => receiptMode.value === 'po' && Boolean(form.purchase_order_id))

const currencyFormat = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })
const numberFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })

type SelectedPurchaseOrderMeta = {
  id: number
  value: string
  document_number: string
  order_date: string
  supplier_name?: string
  label: string
}

type SupplierComboOption = {
  id: number
  name?: string
  code?: string | null
  value: string
  label: string
}

const selectedPurchaseOrderMeta = ref<SelectedPurchaseOrderMeta | null>(null)
const selectedPurchaseOrder = computed(() => selectedPurchaseOrderMeta.value)
const selectedSupplierOption = ref<SupplierComboOption | null>(null)

function onSupplierSelect(option: SupplierComboOption | null) {
  selectedSupplierOption.value = option
  form.supplier_id = option ? String(option.id) : ''
}

function setReceiptMode(mode: 'po' | 'direct') {
  if (isEdit.value || loading.value || receiptMode.value === mode) return
  if (mode === 'direct' && props.options.settings?.require_po) return
  fetchRequestSeq += 1
  loadingFetch.value = false
  receiptMode.value = mode
  resetForm()
}

const merchantStore = useMerchantStore()
const {
  hasPhysicalWarehouses,
  locationLabel,
  resolveDefaultLocationId,
} = useStockLocationOptions(
  () => props.options.warehouses,
  () => props.options.has_physical_warehouses,
)

const warehouseOptions = computed(() => props.options.warehouses.map(warehouse => ({
  value: String(warehouse.id),
  label: `${warehouse.name}${warehouse.code ? ` (${warehouse.code})` : ''}`,
  group: hasPhysicalWarehouses.value
    ? (warehouse.is_system_outlet ? 'Outlet' : 'Gudang')
    : undefined,
})))

const discountOptions = [
  { value: 'none', label: 'Tanpa diskon' },
  { value: 'percent', label: 'Persentase (%)' },
  { value: 'amount', label: 'Nominal (Rp)' },
]

const itemDiscountOptions = [
  { value: 'none', label: '—' },
  { value: 'percent', label: '%' },
  { value: 'amount', label: 'Rp' },
]

const landedCostMethodOptions = [
  { value: 'value', label: 'Proporsional Nilai (Rp)' },
  { value: 'quantity', label: 'Proporsional Kuantitas' },
  { value: 'equal', label: 'Bagi Rata per Item' },
]

const fetchProductUnits: ComboboxFetcher = (search, params, requestOptions) =>
  goodsReceiptService.searchProductUnits(search, {
    ...params,
    supplier_id: form.supplier_id || undefined,
  }, requestOptions)

function setHeaderDiscountType(value: unknown) {
  const next = value === 'percent' || value === 'amount' ? value : ''
  if (form.discount_type !== next) {
    form.discount_type = next
    form.discount_value = 0
  }
}

function setItemDiscountType(item: DraftItem, value: unknown) {
  const next = value === 'percent' || value === 'amount' ? value : ''
  if (item.discount_type !== next) {
    item.discount_type = next
    item.discount_value = 0
  }
}

function findOption(selection: string | null) {
  return selection ? selectedProductOptions[selection] : undefined
}

function isOutsideSupplierCatalog(item: DraftItem): boolean {
  if (isPoLinked.value || !form.supplier_id || !item.selection) return false
  const ids = findOption(item.selection)?.catalog_supplier_ids ?? []
  return ids.length > 0 && !ids.includes(Number(form.supplier_id))
}

function unitOptions(item: DraftItem) {
  return (findOption(item.selection)?.units ?? []).map(unit => ({
    value: String(unit.unit_id),
    label: `${unit.unit_name} (${unit.unit_code})`,
  }))
}

function setSelectedOption(item: DraftItem, option: GoodsReceiptProductOption | null) {
  if (!option) {
    const preservedUid = item.uid
    Object.assign(item, emptyItem(), { uid: preservedUid })
    return
  }
  item.selection = String(option.product_variant_id)
  selectedProductOptions[item.selection] = option
  item.product_variant_id = option.product_variant_id
  const baseUnit = option.units.find(unit => unit.is_base) ?? option.units[0]
  item.unit_id = baseUnit?.unit_id ?? null
  item.unit_price = Number(baseUnit?.suggested_unit_price ?? baseUnit?.unit_cost) || 0
  item.tax_rate = option.tax_rate === null || option.tax_rate === undefined ? '' : Number(option.tax_rate)
  item.track_expiry = Boolean(option.track_expiry)
}

watch(() => form.supplier_id, (supplierId, previousSupplierId) => {
  if (
    !loadingFetch.value &&
    !isPoLinked.value &&
    previousSupplierId &&
    supplierId &&
    supplierId !== previousSupplierId &&
    form.items.some(item => item.product_variant_id !== null)
  ) {
    toast.info('Supplier diganti. Pastikan harga beli setiap item sudah sesuai dengan supplier baru.')
  }
})

function setSelectedUnit(item: DraftItem, value: unknown) {
  const unitId = Number(value)
  item.unit_id = Number.isFinite(unitId) && unitId > 0 ? unitId : null
  const selectedUnit = findOption(item.selection)?.units.find(unit => unit.unit_id === item.unit_id)
  if (selectedUnit) item.unit_price = Number(selectedUnit.suggested_unit_price ?? selectedUnit.unit_cost) || 0
}

function baseQuantity(item: DraftItem) {
  const conversionRate = findOption(item.selection)?.units
    .find(unit => unit.unit_id === item.unit_id)?.conversion_rate
  return multiplyQtyByConversion(item.unit_quantity, conversionRate)
}

function resetForm() {
  Object.assign(form, initialDraft())
  Object.keys(selectedProductOptions).forEach(key => delete selectedProductOptions[key])
  selectedPurchaseOrderMeta.value = null
  selectedSupplierOption.value = null
  errors.value = {}
  generalError.value = ''
  loadingFetchError.value = false
}

function addItem() {
  form.items.push(emptyItem())
}

function removeItem(index: number) {
  if (form.items.length > 1) form.items.splice(index, 1)
}

const defaultTaxRate = computed(() => {
  const parsed = Number(props.options.settings?.default_tax_rate ?? 11)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 11
})

const summary = computed(() =>
  calculatePurchaseDocument(
    {
      discount_type: form.discount_type,
      discount_value: form.discount_value,
      is_tax_inclusive: form.is_tax_inclusive,
    },
    form.items.map(item => ({
      unit_quantity: item.unit_quantity,
      unit_price: item.unit_price,
      discount_type: item.discount_type,
      discount_value: item.discount_value,
      tax_rate: item.tax_rate === '' ? defaultTaxRate.value : item.tax_rate,
    })),
  ),
)

function itemError(index: number): string {
  const prefix = `items.${index}.`
  const direct = errors.value[`${prefix}unit_quantity`]
    ?? errors.value[`${prefix}unit_price`]
    ?? errors.value[`${prefix}unit_id`]
    ?? errors.value[`${prefix}product_variant_id`]
    ?? errors.value[`${prefix}discount_value`]
    ?? errors.value[`${prefix}tax_rate`]
    ?? errors.value[`${prefix}notes`]
  if (direct) return direct
  const nestedKey = Object.keys(errors.value).find(k => k.startsWith(prefix))
  return nestedKey ? (errors.value[nestedKey] ?? '') : ''
}

async function fetchReceipt() {
  if (!props.selectedReceipt) return
  const seq = ++fetchRequestSeq
  loadingFetch.value = true
  loadingFetchError.value = false
  generalError.value = ''
  errors.value = {}
  Object.keys(selectedProductOptions).forEach(key => delete selectedProductOptions[key])
  try {
    const receipt = await goodsReceiptService.show(props.selectedReceipt.id)
    if (seq !== fetchRequestSeq || !open.value) return

    const items = receipt.items.map((item): DraftItem => {
      const selection = String(item.product_variant_id)
      const fallbackUnit = {
        unit_id: item.unit_id,
        unit_name: item.unit_name ?? 'Satuan tidak tersedia',
        unit_code: item.unit_code ?? '',
        conversion_rate: item.conversion_rate,
        is_base: Number(item.conversion_rate) === 1,
        unit_cost: item.unit_cost,
      }
      const resolvedUnits = item.available_units && item.available_units.length > 0
        ? item.available_units
        : [fallbackUnit]

      const option: GoodsReceiptProductOption = {
        selection,
        label: `${item.product_name ?? 'Produk tidak tersedia'}${item.variant_name ? ` / ${item.variant_name}` : ''} · SKU ${item.sku ?? '-'}`,
        product_id: 0,
        product_name: item.product_name ?? 'Produk tidak tersedia',
        product_variant_id: item.product_variant_id,
        variant_name: item.variant_name,
        sku: item.sku ?? '',
        units: resolvedUnits,
        tax_rate: Number(item.tax_rate),
        track_expiry: Boolean(item.track_expiry),
      }
      selectedProductOptions[selection] = option
      return {
        uid: nextRowUid++,
        selection,
        purchase_order_item_id: item.purchase_order_item_id ?? null,
        po_ordered_unit_quantity: item.po_ordered_unit_quantity !== null && item.po_ordered_unit_quantity !== undefined ? Number(item.po_ordered_unit_quantity) : null,
        po_received_unit_quantity: item.po_received_unit_quantity !== null && item.po_received_unit_quantity !== undefined ? Number(item.po_received_unit_quantity) : null,
        po_remaining_unit_quantity: item.po_remaining_unit_quantity !== null && item.po_remaining_unit_quantity !== undefined ? Number(item.po_remaining_unit_quantity) : null,
        po_unit_code: item.po_unit_code ?? item.unit_code ?? null,
        product_variant_id: item.product_variant_id,
        unit_id: item.unit_id,
        unit_quantity: Number(item.unit_quantity),
        unit_price: Number(item.unit_price),
        discount_type: item.discount_type ?? '',
        discount_value: Number(item.discount_value),
        tax_rate: Number(item.tax_rate),
        notes: item.notes ?? '',
        track_expiry: Boolean(item.track_expiry),
        batches: (item.batches ?? []).map(b => ({
          batch_number: b.batch_number ?? '',
          expiry_date: b.expiry_date ?? null,
          unit_quantity: Number(b.unit_quantity),
        })),
      }
    })
    Object.assign(form, {
      purchase_order_id: receipt.purchase_order_id ? String(receipt.purchase_order_id) : '',
      supplier_id: String(receipt.supplier_id),
      warehouse_id: String(receipt.warehouse_id),
      receipt_date: receipt.receipt_date.slice(0, 10),
      delivery_note_number: receipt.delivery_note_number ?? '',
      is_tax_inclusive: receipt.is_tax_inclusive,
      discount_type: receipt.discount_type ?? '',
      discount_value: Number(receipt.discount_value),
      landed_cost_amount: Number(receipt.landed_cost_amount ?? 0),
      landed_cost_allocation_method: receipt.landed_cost_allocation_method ?? 'value',
      landed_cost_notes: receipt.landed_cost_notes ?? '',
      notes: receipt.notes ?? '',
      items: items.length > 0 ? items : [emptyItem()],
    })
    selectedPurchaseOrderMeta.value = receipt.purchase_order
      ? {
          id: receipt.purchase_order.id,
          value: String(receipt.purchase_order.id),
          document_number: receipt.purchase_order.document_number,
          order_date: receipt.purchase_order.order_date,
          supplier_name: receipt.supplier_name ?? undefined,
          label: `${receipt.purchase_order.document_number}${receipt.supplier_name ? ` · ${receipt.supplier_name}` : ''} (${receipt.purchase_order.order_date})`,
        }
      : null
    selectedSupplierOption.value = receipt.supplier_id
      ? {
          id: receipt.supplier_id,
          value: String(receipt.supplier_id),
          label: receipt.supplier_name || `Supplier #${receipt.supplier_id}`,
        }
      : null
    receiptMode.value = receipt.purchase_order_id ? 'po' : 'direct'
  } catch (error) {
    if (seq !== fetchRequestSeq || !open.value) return
    generalError.value = normalizeError(error).message
    loadingFetchError.value = true
  } finally {
    if (seq === fetchRequestSeq) {
      loadingFetch.value = false
    }
  }
}

function clearSelectedPurchaseOrder() {
  fetchRequestSeq += 1
  form.purchase_order_id = ''
  selectedPurchaseOrderMeta.value = null
  for (const item of form.items) {
    item.purchase_order_item_id = null
    item.po_ordered_unit_quantity = null
    item.po_received_unit_quantity = null
    item.po_remaining_unit_quantity = null
    item.po_unit_code = null
  }
}

function applyPurchaseOrder(po: PurchaseOrder) {
  form.purchase_order_id = String(po.id)
  selectedPurchaseOrderMeta.value = {
    id: po.id,
    value: String(po.id),
    document_number: po.document_number,
    order_date: po.order_date,
    supplier_name: po.supplier_name,
    label: `${po.document_number}${po.supplier_name ? ` · ${po.supplier_name}` : ''} (${po.order_date})`,
  }
  form.supplier_id = String(po.supplier_id)
  selectedSupplierOption.value = {
    id: po.supplier_id,
    value: String(po.supplier_id),
    label: po.supplier_name
      ? (po.supplier_code ? `${po.supplier_name} (${po.supplier_code})` : po.supplier_name)
      : `Supplier #${po.supplier_id}`,
  }
  form.warehouse_id = String(po.warehouse_id)
  form.is_tax_inclusive = po.is_tax_inclusive
  form.discount_type = po.discount_type ?? ''
  form.discount_value = Number(po.discount_value) || 0

  const openItems = po.items.filter(item => Number(item.remaining_base_quantity) > 0)
  if (openItems.length === 0) {
    form.items = [emptyItem()]
    toast.warning(`Seluruh item pada ${po.document_number} sudah diterima penuh.`)
    return
  }

  form.items = openItems.map((item): DraftItem => {
    const selection = String(item.product_variant_id)
    const fallbackUnit = {
      unit_id: item.unit_id,
      unit_name: item.unit_name ?? '',
      unit_code: item.unit_code ?? '',
      conversion_rate: item.conversion_rate,
      is_base: Number(item.conversion_rate) === 1,
      unit_cost: item.unit_price,
    }
    const resolvedUnits = item.available_units && item.available_units.length > 0
      ? item.available_units
      : [fallbackUnit]

    const option: GoodsReceiptProductOption = {
      selection,
      label: `${item.product_name ?? 'Produk'}${item.variant_name ? ` / ${item.variant_name}` : ''} · SKU ${item.sku ?? '-'}`,
      product_id: 0,
      product_name: item.product_name ?? '',
      product_variant_id: item.product_variant_id,
      variant_name: item.variant_name ?? null,
      sku: item.sku ?? '',
      units: resolvedUnits,
      tax_rate: Number(item.tax_rate),
      track_expiry: Boolean(item.track_expiry),
    }
    selectedProductOptions[selection] = option

    const discountType: 'percent' | 'amount' | '' =
      item.discount_type === 'percent' || item.discount_type === 'amount'
        ? item.discount_type
        : ''

    return {
      uid: nextRowUid++,
      selection,
      purchase_order_item_id: item.id,
      po_ordered_unit_quantity: Number(item.unit_quantity),
      po_received_unit_quantity: Math.max(0, Number(item.unit_quantity) - Number(item.remaining_unit_quantity)),
      po_remaining_unit_quantity: Number(item.remaining_unit_quantity),
      po_unit_code: item.unit_code ?? null,
      product_variant_id: item.product_variant_id,
      unit_id: item.unit_id,
      unit_quantity: Number(item.remaining_unit_quantity),
      unit_price: Number(item.unit_price),
      discount_type: discountType,
      discount_value: Number(item.discount_value),
      tax_rate: Number(item.tax_rate),
      notes: item.notes ?? '',
      track_expiry: Boolean(item.track_expiry),
      batches: [],
    }
  })
}

function onSelectPurchaseOrderOption(option: PurchaseOrder | null) {
  if (!option) {
    clearSelectedPurchaseOrder()
    return
  }
  fetchRequestSeq += 1
  loadingFetch.value = false
  loadingFetchError.value = false
  generalError.value = ''
  applyPurchaseOrder(option)
}

async function onSelectPurchaseOrder(value: unknown) {
  const orderId = value === 'none' || value === null || value === undefined ? '' : String(value)
  if (!orderId) {
    clearSelectedPurchaseOrder()
    return
  }

  const seq = ++fetchRequestSeq
  loadingFetch.value = true
  loadingFetchError.value = false
  generalError.value = ''
  try {
    const po = await purchaseOrderService.getReceivableById(Number(orderId))
    if (seq !== fetchRequestSeq || !open.value) return
    if (!po) {
      toast.error('Purchase Order tidak tersedia untuk diterima atau Anda tidak memiliki akses.')
      clearSelectedPurchaseOrder()
      return
    }

    applyPurchaseOrder(po)
  } catch (err) {
    if (seq !== fetchRequestSeq || !open.value) return
    toast.error(normalizeError(err).message)
  } finally {
    if (seq === fetchRequestSeq) {
      loadingFetch.value = false
    }
  }
}

watch(open, async isOpen => {
  if (!isOpen) {
    fetchRequestSeq += 1
    loadingFetch.value = false
    resetForm()
    return
  }
  resetForm()
  if (props.selectedReceipt) {
    await fetchReceipt()
  } else if (props.initialPurchaseOrderId) {
    receiptMode.value = 'po'
    await onSelectPurchaseOrder(props.initialPurchaseOrderId)
  } else {
    receiptMode.value = props.options.settings?.require_po
      || props.options.has_receivable_orders
      || (props.options.orders?.length ?? 0) > 0
      ? 'po'
      : 'direct'
    if (receiptMode.value === 'direct') {
      const defaultLocationId = resolveDefaultLocationId(merchantStore.activeBranch?.id)
      if (defaultLocationId) {
        form.warehouse_id = defaultLocationId
      }
    }
  }
})

function validateForm(): boolean {
  const validationErrors: Record<string, string> = {}
  if (receiptMode.value === 'po' && !form.purchase_order_id) {
    validationErrors.purchase_order_id = 'Pilih Purchase Order sumber terlebih dahulu.'
  }
  if (!form.supplier_id) validationErrors.supplier_id = 'Supplier wajib dipilih.'
  if (!form.warehouse_id) validationErrors.warehouse_id = 'Gudang tujuan wajib dipilih.'
  if (!form.receipt_date) {
    validationErrors.receipt_date = 'Tanggal penerimaan wajib diisi.'
  } else if (
    selectedPurchaseOrder.value?.order_date &&
    form.receipt_date < selectedPurchaseOrder.value.order_date.slice(0, 10)
  ) {
    validationErrors.receipt_date = 'Tanggal penerimaan tidak boleh lebih awal dari tanggal Purchase Order.'
  }
  if (form.discount_type === 'percent' && Number(form.discount_value) > 100) {
    validationErrors.discount_value = 'Diskon persentase tidak boleh melebihi 100%.'
  } else if (summary.value.headerDiscountExceedsBasis) {
    validationErrors.discount_value = 'Diskon dokumen tidak boleh melebihi subtotal setelah diskon item.'
  }

  form.items.forEach((item, index) => {
    const prefix = `items.${index}`
    if (!item.product_variant_id) validationErrors[`${prefix}.product_variant_id`] = 'Produk wajib dipilih.'
    if (!item.unit_id) validationErrors[`${prefix}.unit_id`] = 'Satuan wajib dipilih.'
    const qty = Number(item.unit_quantity)
    if (!Number.isFinite(qty) || qty <= 0) validationErrors[`${prefix}.unit_quantity`] = 'Jumlah harus lebih dari 0.'
    const price = Number(item.unit_price)
    if (!Number.isFinite(price) || price < 0) validationErrors[`${prefix}.unit_price`] = 'Harga satuan tidak boleh negatif.'
    if (item.discount_type === 'percent' && Number(item.discount_value) > 100) {
      validationErrors[`${prefix}.discount_value`] = 'Diskon persentase tidak boleh melebihi 100%.'
    } else if (summary.value.lines[index]?.discountExceedsGross) {
      validationErrors[`${prefix}.discount_value`] = 'Diskon item tidak boleh melebihi nilai bruto item.'
    }
    if (item.track_expiry) {
      if (item.batches.length === 0 || item.batches.some(b => !b.expiry_date)) {
        validationErrors[`${prefix}.batches`] = 'Produk ini wajib mencatat batch beserta tanggal kedaluwarsanya.'
      }
    }
    if (item.batches.length > 0) {
      if (item.batches.some(b => !Number.isFinite(Number(b.unit_quantity)) || Number(b.unit_quantity) <= 0)) {
        validationErrors[`${prefix}.batches`] = 'Setiap kuantitas batch harus lebih besar dari 0.'
      } else if (
        form.receipt_date &&
        item.batches.some(b => b.expiry_date && b.expiry_date < form.receipt_date!)
      ) {
        validationErrors[`${prefix}.batches`] = 'Tanggal kedaluwarsa batch tidak boleh lebih awal dari tanggal penerimaan.'
      } else if (Math.abs(batchQtyTotal(item) - qty) > 0.0001) {
        validationErrors[`${prefix}.batches`] = `Total qty batch (${batchQtyTotal(item)}) harus sama dengan qty diterima (${qty}).`
      }
    }
  })

  errors.value = validationErrors
  if (Object.keys(validationErrors).length > 0) {
    generalError.value = 'Periksa kembali data yang ditandai sebelum menyimpan.'
    return false
  }
  return true
}

async function handleSubmit() {
  errors.value = {}
  generalError.value = ''
  if (!validateForm()) return

  const selectedWarehouse = props.options.warehouses.find(w => String(w.id) === form.warehouse_id)

  const payload: GoodsReceiptPayload = {
    purchase_order_id: form.purchase_order_id ? Number(form.purchase_order_id) : null,
    supplier_id: Number(form.supplier_id),
    warehouse_id: Number(form.warehouse_id),
    branch_id: selectedWarehouse?.branch_id ?? null,
    receipt_date: form.receipt_date!,
    delivery_note_number: form.delivery_note_number.trim() || null,
    is_tax_inclusive: form.is_tax_inclusive,
    discount_type: form.discount_type || null,
    discount_value: form.discount_type ? Number(form.discount_value) || 0 : 0,
    landed_cost_amount: Number(form.landed_cost_amount) || 0,
    landed_cost_allocation_method: form.landed_cost_allocation_method || 'value',
    landed_cost_notes: form.landed_cost_notes.trim() || null,
    notes: form.notes.trim() || null,
    items: form.items.map(item => ({
      purchase_order_item_id: form.purchase_order_id && item.purchase_order_item_id ? Number(item.purchase_order_item_id) : null,
      product_variant_id: Number(item.product_variant_id),
      unit_id: Number(item.unit_id),
      unit_quantity: Number(item.unit_quantity),
      unit_price: Number(item.unit_price) || 0,
      discount_type: item.discount_type || null,
      discount_value: item.discount_type ? Number(item.discount_value) || 0 : 0,
      tax_rate: item.tax_rate === '' ? null : Number(item.tax_rate),
      notes: item.notes.trim() || null,
      batches: item.batches.length > 0
        ? item.batches.map(b => ({
            batch_number: b.batch_number.trim() || null,
            expiry_date: b.expiry_date || null,
            unit_quantity: Number(b.unit_quantity) || 0,
          }))
        : undefined,
    } satisfies GoodsReceiptItemPayload)),
  }
  loading.value = true
  try {
    const receipt = isEdit.value && props.selectedReceipt
      ? await goodsReceiptService.update(props.selectedReceipt.id, payload)
      : await goodsReceiptService.store(payload)
    emit('saved', receipt)
    open.value = false
    resetForm()
  } catch (error) {
    const normalized = normalizeError(error)
    errors.value = normalized.errors
    generalError.value = normalized.errors.document || normalized.message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      class="flex h-[94dvh] max-h-[97dvh] w-[calc(100vw-0.5rem)] max-w-[calc(100vw-0.5rem)] flex-col gap-0 overflow-hidden p-0 sm:w-[calc(100vw-2rem)] sm:max-w-[calc(100vw-1.5rem)] lg:max-w-8xl"
      @interact-outside.prevent
    >
      <DialogHeader class="shrink-0 border-b bg-muted/20 px-4 py-4 pr-12 sm:px-6 sm:py-5">
        <DialogTitle>{{ isEdit ? `Ubah Draft Penerimaan ${selectedReceipt?.document_number ?? ''}` : 'Buat Penerimaan Barang' }}</DialogTitle>
        <DialogDescription>Catat penerimaan dari supplier. Stok dan HPP baru berubah setelah dokumen diposting.</DialogDescription>
      </DialogHeader>

      <div v-if="loadingFetch" class="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div class="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-4 py-12 text-muted-foreground sm:px-6">
          <Spinner class="size-8" />
          <p class="text-sm">Memuat data penerimaan barang...</p>
        </div>
        <div class="flex shrink-0 items-center justify-end gap-2 border-t bg-muted/25 px-4 py-3.5 sm:px-6">
          <Button type="button" variant="outline" @click="open = false">Batal</Button>
          <Button type="button" disabled>
            <Spinner data-icon="inline-start" /> Simpan Draft
          </Button>
        </div>
      </div>

      <div v-else-if="loadingFetchError" class="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-5 sm:px-6">
          <Alert variant="destructive">
            <AlertTitle>Gagal memuat draft penerimaan</AlertTitle>
            <AlertDescription>{{ generalError }}</AlertDescription>
          </Alert>
          <div>
            <Button variant="outline" @click="fetchReceipt">Coba lagi</Button>
          </div>
        </div>
        <div class="flex shrink-0 items-center justify-end gap-2 border-t bg-muted/25 px-4 py-3.5 sm:px-6">
          <Button type="button" variant="outline" @click="open = false">Tutup</Button>
        </div>
      </div>

      <form v-else class="flex min-h-0 flex-1 flex-col overflow-hidden" novalidate @submit.prevent="handleSubmit">
        <div class="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-6">
          <Alert v-if="generalError" variant="destructive">
            <AlertTitle>Penerimaan belum tersimpan</AlertTitle>
            <AlertDescription>{{ generalError }}</AlertDescription>
          </Alert>
          <Alert v-if="selectedPurchaseOrder" class="border-primary/30 bg-primary/5">
            <AlertTitle>Penerimaan berasal dari Purchase Order</AlertTitle>
            <AlertDescription class="flex flex-wrap items-center gap-2">
              <span>Referensi PO:</span>
              <Badge variant="outline">{{ selectedPurchaseOrder.document_number }}</Badge>
              <span class="text-xs text-muted-foreground">· Supplier dan produk mengikuti PO sumber.</span>
            </AlertDescription>
          </Alert>

          <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <!-- Pemilih Mode Sumber Penerimaan (hanya tampil saat Buat Baru & merchant tidak mewajibkan PO) -->
            <div
              v-if="!isEdit && !options.settings?.require_po"
              class="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-4"
            >
              <span class="text-xs font-medium text-muted-foreground">Sumber Penerimaan</span>
              <Tabs
                :model-value="receiptMode"
                class="w-full max-w-lg"
                @update:model-value="val => setReceiptMode(val as 'po' | 'direct')"
              >
                <TabsList class="grid h-auto! w-full grid-cols-2 items-center gap-1 rounded-lg border border-border/80 bg-muted/60 p-1">
                  <TabsTrigger
                    value="po"
                    :disabled="loading"
                    class="w-full items-center justify-center rounded-md border-0 px-3 py-1.5 text-center text-xs font-medium text-muted-foreground hover:text-foreground data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-xs dark:data-[state=active]:bg-primary dark:data-[state=active]:text-primary-foreground"
                  >
                    Dari Purchase Order
                  </TabsTrigger>
                  <TabsTrigger
                    value="direct"
                    :disabled="loading"
                    class="w-full items-center justify-center rounded-md border-0 px-3 py-1.5 text-center text-xs font-medium text-muted-foreground hover:text-foreground data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-xs dark:data-[state=active]:bg-primary dark:data-[state=active]:text-primary-foreground"
                  >
                    Penerimaan Langsung (Tanpa PO)
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            <Field
              v-if="receiptMode === 'po'"
              class="gap-1.5 sm:col-span-2 lg:col-span-4"
              :data-invalid="!!errors.purchase_order_id"
            >
              <FieldLabel for="gr-po" required>
                Purchase Order (PO) Sumber
                <span v-if="options.settings?.require_po" class="text-xs font-semibold text-destructive">
                  · Wajib sesuai pengaturan merchant
                </span>
                <span v-else class="text-xs font-normal text-muted-foreground">
                  · Otomatis mengisi supplier, gudang &amp; sisa barang
                </span>
              </FieldLabel>
              <ServerComboBox
                :model-value="form.purchase_order_id"
                :fetcher="purchaseOrderService.searchReceivable"
                value-key="value"
                label-key="label"
                :initial-option="selectedPurchaseOrderMeta"
                placeholder="Pilih nomor Purchase Order..."
                search-placeholder="Cari nomor PO atau supplier..."
                empty-text="Tidak ada PO terbuka yang siap diterima."
                :disabled="loading || isEdit"
                :aria-invalid="!!errors.purchase_order_id"
                @select="onSelectPurchaseOrderOption($event as PurchaseOrder | null)"
              />
              <FieldError v-if="errors.purchase_order_id">{{ errors.purchase_order_id }}</FieldError>
            </Field>

            <Field class="gap-1.5" :data-invalid="!!errors.supplier_id">
              <FieldLabel for="gr-supplier" required>Supplier</FieldLabel>
              <ServerComboBox
                :model-value="form.supplier_id"
                :fetcher="purchaseOrderService.searchSuppliers"
                value-key="value"
                label-key="label"
                :initial-option="selectedSupplierOption"
                placeholder="Pilih supplier"
                search-placeholder="Cari supplier..."
                :disabled="loading || isPoLinked"
                :aria-invalid="!!errors.supplier_id"
                @select="opt => onSupplierSelect(opt as SupplierComboOption | null)"
              />
              <FieldError v-if="errors.supplier_id">{{ errors.supplier_id }}</FieldError>
            </Field>

            <Field class="gap-1.5" :data-invalid="!!errors.warehouse_id">
              <FieldLabel for="gr-warehouse" required>{{ hasPhysicalWarehouses ? 'Lokasi / Gudang Tujuan' : 'Outlet Tujuan' }}</FieldLabel>
              <ComboboxSelect
                v-model="form.warehouse_id"
                :options="warehouseOptions"
                :placeholder="`Pilih ${locationLabel.toLowerCase()}`"
                :search-placeholder="`Cari ${locationLabel.toLowerCase()}...`"
                :disabled="loading || isPoLinked"
                :aria-invalid="!!errors.warehouse_id"
              />
              <FieldError v-if="errors.warehouse_id">{{ errors.warehouse_id }}</FieldError>
            </Field>

            <Field class="gap-1.5" :data-invalid="!!errors.receipt_date">
              <FieldLabel for="gr-date" required>Tanggal Penerimaan</FieldLabel>
              <DatePicker
                v-model="form.receipt_date"
                placeholder="Pilih tanggal penerimaan"
                :disabled="loading"
                :aria-invalid="!!errors.receipt_date"
              />
              <FieldError v-if="errors.receipt_date">{{ errors.receipt_date }}</FieldError>
            </Field>

            <Field class="gap-1.5" :data-invalid="!!errors.delivery_note_number">
              <FieldLabel for="gr-delivery-note">Nomor Surat Jalan</FieldLabel>
              <Input id="gr-delivery-note" v-model="form.delivery_note_number" maxlength="50" placeholder="Opsional" :disabled="loading" />
              <FieldError v-if="errors.delivery_note_number">{{ errors.delivery_note_number }}</FieldError>
            </Field>

            <Field class="gap-1.5 sm:col-span-2" :data-invalid="!!errors.discount_value">
              <FieldLabel for="gr-discount-type">Diskon Dokumen</FieldLabel>
              <div class="flex gap-2">
                <ComboboxSelect
                  :model-value="form.discount_type || 'none'"
                  :options="discountOptions"
                  placeholder="Tanpa diskon"
                  search-placeholder="Cari jenis diskon..."
                  class="w-40 shrink-0"
                  :disabled="loading"
                  @update:model-value="setHeaderDiscountType"
                />
                <MoneyInput
                  v-if="form.discount_type === 'amount'"
                  v-model="form.discount_value"
                  class="max-w-56 text-right"
                  :disabled="loading"
                />
                <NumberField
                  v-else-if="form.discount_type === 'percent'"
                  class="w-36"
                  :model-value="form.discount_value === '' ? undefined : Number(form.discount_value)"
                  :min="0"
                  :max="100"
                  :step="1"
                  :format-options="{ maximumFractionDigits: 2 }"
                  locale="id-ID"
                  :disabled="loading"
                  @update:model-value="val => form.discount_value = val === undefined || Number.isNaN(val) ? 0 : val"
                >
                  <NumberFieldContent>
                    <NumberFieldDecrement />
                    <NumberFieldInput placeholder="0" class="tabular-nums" />
                    <NumberFieldIncrement />
                  </NumberFieldContent>
                </NumberField>
              </div>
              <FieldError v-if="errors.discount_value">{{ errors.discount_value }}</FieldError>
            </Field>

            <Field orientation="horizontal" class="items-center self-end pb-2 sm:col-span-2">
              <Checkbox id="gr_is_tax_inclusive" v-model="form.is_tax_inclusive" :disabled="loading" />
              <FieldLabel for="gr_is_tax_inclusive" class="cursor-pointer font-normal">
                Harga Satuan Termasuk Pajak (Inklusif)
              </FieldLabel>
            </Field>

            <Field class="gap-1.5 sm:col-span-2 lg:col-span-4" :data-invalid="!!errors.notes">
              <FieldLabel for="gr-notes">Catatan</FieldLabel>
              <Textarea id="gr-notes" v-model="form.notes" rows="2" placeholder="Catatan penerimaan (opsional)" :disabled="loading" />
              <FieldError v-if="errors.notes">{{ errors.notes }}</FieldError>
            </Field>
          </div>

          <section class="overflow-hidden rounded-xl border">
            <div class="flex flex-wrap items-center justify-between gap-3 bg-primary/5 px-4 py-3">
              <div>
                <h3 class="text-sm font-semibold">Item Penerimaan</h3>
                <p class="text-xs text-muted-foreground">Pajak kosong mengikuti tarif produk atau default merchant.</p>
              </div>
              <Button type="button" variant="outline" size="sm" :disabled="loading || isPoLinked" @click="addItem">
                <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" /> Tambah item
              </Button>
            </div>

            <!-- Mobile layout -->
            <div class="space-y-3 p-3 xl:hidden">
              <article v-for="(item, index) in form.items" :key="item.uid" class="min-w-0 space-y-3 rounded-lg border bg-background p-3">
                <div class="flex items-center justify-between gap-2">
                  <p class="text-sm font-semibold">Item {{ index + 1 }}</p>
                  <Button type="button" variant="ghost" size="icon" :disabled="loading || form.items.length === 1" :aria-label="`Hapus item ${index + 1}`" @click="removeItem(index)">
                    <HugeiconsIcon :icon="Delete03Icon" />
                  </Button>
                </div>
                <Field class="min-w-0">
                  <FieldLabel>Produk / Varian</FieldLabel>
                  <ServerComboBox
                    :key="`m-${item.uid}-${form.supplier_id || 'all'}`"
                    v-model="item.selection"
                    :fetcher="fetchProductUnits"
                    value-key="selection"
                    label-key="label"
                    placeholder="Pilih produk dan varian"
                    search-placeholder="Cari produk, SKU, atau satuan..."
                    empty-text="Produk tidak ditemukan."
                    :disabled="loading || isPoLinked"
                    :initial-option="findOption(item.selection)"
                    @select="setSelectedOption(item, $event as GoodsReceiptProductOption | null)"
                  >
                    <template #option="{ option }">
                      <div class="flex min-w-0 flex-col">
                        <span class="truncate font-medium">{{ option.product_name }}{{ option.variant_name ? ` / ${option.variant_name}` : '' }}</span>
                        <span class="truncate text-xs text-muted-foreground">SKU {{ option.sku }}</span>
                      </div>
                    </template>
                  </ServerComboBox>
                  <p v-if="isOutsideSupplierCatalog(item)" class="mt-1 text-[11px] text-destructive">
                    Produk ini tidak terdaftar di katalog supplier terpilih.
                  </p>
                </Field>
                <div class="grid min-w-0 gap-3 sm:grid-cols-2">
                  <Field class="min-w-0">
                    <FieldLabel>Satuan</FieldLabel>
                    <ComboboxSelect
                      :model-value="item.unit_id === null ? '' : String(item.unit_id)"
                      :options="unitOptions(item)"
                      placeholder="Pilih satuan"
                      search-placeholder="Cari satuan..."
                      :disabled="loading || !findOption(item.selection)?.units.length"
                      @update:model-value="setSelectedUnit(item, $event)"
                    />
                  </Field>
                  <Field class="min-w-0">
                    <FieldLabel>Jumlah</FieldLabel>
                    <NumberField
                      :model-value="item.unit_quantity === '' ? undefined : Number(item.unit_quantity)"
                      :min="0"
                      :step="1"
                      :format-options="{ maximumFractionDigits: 4 }"
                      locale="id-ID"
                      :disabled="loading"
                      @update:model-value="val => item.unit_quantity = val === undefined || Number.isNaN(val) ? '' : val"
                    >
                      <NumberFieldContent>
                        <NumberFieldDecrement />
                        <NumberFieldInput placeholder="0" class="tabular-nums" />
                        <NumberFieldIncrement />
                      </NumberFieldContent>
                    </NumberField>
                  </Field>
                  <Field class="min-w-0 sm:col-span-2">
                    <FieldLabel>Harga Satuan</FieldLabel>
                    <MoneyInput v-model="item.unit_price" class="w-full min-w-0 text-right" placeholder="0" :disabled="loading" />
                  </Field>
                  <p v-if="item.unit_id && Number(item.unit_quantity) > 0" class="text-xs text-muted-foreground tabular-nums sm:col-span-2">
                    Jumlah stok: {{ numberFormat.format(baseQuantity(item)) }} satuan dasar
                  </p>
                  <p
                    v-if="isPoLinked && item.po_ordered_unit_quantity !== null"
                    class="text-xs text-muted-foreground tabular-nums sm:col-span-2"
                  >
                    PO: dipesan {{ numberFormat.format(item.po_ordered_unit_quantity) }}
                    <template v-if="item.po_received_unit_quantity !== null">
                      · diterima {{ numberFormat.format(item.po_received_unit_quantity) }}
                    </template>
                    <template v-if="item.po_remaining_unit_quantity !== null">
                      · sisa {{ numberFormat.format(item.po_remaining_unit_quantity) }}
                    </template>
                    {{ item.po_unit_code ? ` ${item.po_unit_code}` : '' }}
                  </p>
                  <Field class="min-w-0">
                    <FieldLabel>Diskon</FieldLabel>
                    <div class="flex min-w-0 gap-1">
                      <ComboboxSelect
                        :model-value="item.discount_type || 'none'"
                        :options="itemDiscountOptions"
                        placeholder="—"
                        search-placeholder="Cari diskon..."
                        class="w-20 shrink-0"
                        :disabled="loading"
                        @update:model-value="setItemDiscountType(item, $event)"
                      />
                      <MoneyInput v-if="item.discount_type === 'amount'" v-model="item.discount_value" class="min-w-0 text-right" :disabled="loading" />
                      <NumberField
                        v-else-if="item.discount_type === 'percent'"
                        class="w-28"
                        :model-value="item.discount_value === '' ? undefined : Number(item.discount_value)"
                        :min="0"
                        :max="100"
                        :step="1"
                        :format-options="{ maximumFractionDigits: 2 }"
                        locale="id-ID"
                        :disabled="loading"
                        @update:model-value="val => item.discount_value = val === undefined || Number.isNaN(val) ? 0 : val"
                      >
                        <NumberFieldContent>
                          <NumberFieldDecrement />
                          <NumberFieldInput placeholder="0" class="tabular-nums" />
                          <NumberFieldIncrement />
                        </NumberFieldContent>
                      </NumberField>
                    </div>
                  </Field>
                  <Field class="min-w-0">
                    <FieldLabel>Pajak %</FieldLabel>
                    <NumberField
                      :model-value="item.tax_rate === '' ? undefined : Number(item.tax_rate)"
                      :min="0"
                      :max="100"
                      :step="1"
                      :format-options="{ maximumFractionDigits: 2 }"
                      locale="id-ID"
                      :disabled="loading"
                      @update:model-value="val => item.tax_rate = val === undefined || Number.isNaN(val) ? '' : val"
                    >
                      <NumberFieldContent>
                        <NumberFieldDecrement />
                        <NumberFieldInput placeholder="Default" class="tabular-nums" />
                        <NumberFieldIncrement />
                      </NumberFieldContent>
                    </NumberField>
                  </Field>
                  <Field class="min-w-0 sm:col-span-2">
                    <FieldLabel>Catatan</FieldLabel>
                    <Input v-model="item.notes" maxlength="255" placeholder="Opsional" :disabled="loading" />
                  </Field>
                </div>
                <p v-if="itemError(index)" class="text-xs text-destructive">{{ itemError(index) }}</p>

                <!-- Split Batch / Expiry (Mobile) -->
                <div class="space-y-2 rounded-lg border border-dashed bg-muted/20 p-2.5">
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="text-xs font-medium text-muted-foreground">Batch &amp; Expiry (Opsional · Bisa Multi-Expiry)</span>
                      <Badge v-if="item.track_expiry" variant="outline" class="text-[10px]">Wajib Batch &amp; Expiry</Badge>
                    </div>
                    <Button type="button" variant="outline" size="sm" class="h-7 text-xs" :disabled="loading" @click="addBatchRow(item)">
                      + Split Batch
                    </Button>
                  </div>
                  <div v-for="(batch, bIdx) in item.batches" :key="bIdx" class="grid grid-cols-1 items-center gap-2 sm:grid-cols-3">
                    <Input v-model="batch.batch_number" placeholder="No. Batch (kosong = otomatis)" class="h-8 text-xs" :disabled="loading" />
                    <DatePicker v-model="batch.expiry_date" placeholder="Tgl kedaluwarsa" clearable :disabled="loading" />
                    <div class="flex items-center gap-1">
                      <NumberField
                        class="flex-1"
                        :model-value="batch.unit_quantity === '' ? undefined : Number(batch.unit_quantity)"
                        :min="0"
                        :step="1"
                        :format-options="{ maximumFractionDigits: 4 }"
                        locale="id-ID"
                        :disabled="loading"
                        @update:model-value="val => batch.unit_quantity = val === undefined || Number.isNaN(val) ? '' : val"
                      >
                        <NumberFieldContent>
                          <NumberFieldDecrement />
                          <NumberFieldInput placeholder="Qty" class="tabular-nums" />
                          <NumberFieldIncrement />
                        </NumberFieldContent>
                      </NumberField>
                      <Button type="button" variant="ghost" size="icon" class="size-8 shrink-0 text-destructive" :disabled="loading" @click="removeBatchRow(item, bIdx)">
                        <HugeiconsIcon :icon="Delete03Icon" class="size-3.5" />
                      </Button>
                    </div>
                  </div>
                  <p v-if="item.batches.length > 0 && Math.abs(batchQtyTotal(item) - (Number(item.unit_quantity) || 0)) > 0.0001" class="text-[11px] text-destructive tabular-nums">
                    Total qty batch ({{ batchQtyTotal(item) }}) harus sama dengan qty diterima ({{ Number(item.unit_quantity) || 0 }}).
                  </p>
                </div>
              </article>
            </div>

            <!-- Desktop layout -->
            <div class="hidden overflow-x-auto xl:block">
              <table class="w-full min-w-[1170px] text-sm">
                <thead class="bg-muted/40 text-left text-xs text-muted-foreground">
                  <tr>
                    <th class="p-2.5">Produk / Varian</th>
                    <th class="p-2.5">Satuan</th>
                    <th class="p-2.5 text-center">Jumlah</th>
                    <th class="w-52 min-w-52 p-2.5 text-right">Harga Satuan</th>
                    <th class="p-2.5">Diskon</th>
                    <th class="p-2.5 text-center">Pajak %</th>
                    <th class="p-2.5">Catatan</th>
                    <th class="w-10 p-2"></th>
                  </tr>
                </thead>
                <tbody class="divide-y">
                  <template v-for="(item, index) in form.items" :key="item.uid">
                    <tr class="align-top">
                      <td class="min-w-64 p-2">
                        <ServerComboBox
                          :key="`d-${item.uid}-${form.supplier_id || 'all'}`"
                          v-model="item.selection"
                          :fetcher="fetchProductUnits"
                          value-key="selection"
                          label-key="label"
                          placeholder="Pilih produk dan varian"
                          search-placeholder="Cari produk, SKU, atau satuan..."
                          empty-text="Produk tidak ditemukan."
                          :disabled="loading || isPoLinked"
                          :initial-option="findOption(item.selection)"
                          @select="setSelectedOption(item, $event as GoodsReceiptProductOption | null)"
                        >
                          <template #option="{ option }">
                            <div class="flex min-w-0 flex-col">
                              <span class="font-medium">{{ option.product_name }}{{ option.variant_name ? ` / ${option.variant_name}` : '' }}</span>
                              <span class="text-xs text-muted-foreground">SKU {{ option.sku }}</span>
                            </div>
                          </template>
                        </ServerComboBox>
                        <p v-if="isOutsideSupplierCatalog(item)" class="mt-1 text-[11px] text-destructive">
                          Produk ini tidak terdaftar di katalog supplier terpilih.
                        </p>
                        <p
                          v-if="isPoLinked && item.po_ordered_unit_quantity !== null"
                          class="mt-1 text-[11px] text-muted-foreground tabular-nums"
                        >
                          PO: dipesan {{ numberFormat.format(item.po_ordered_unit_quantity) }}
                          <template v-if="item.po_received_unit_quantity !== null">
                            · diterima {{ numberFormat.format(item.po_received_unit_quantity) }}
                          </template>
                          <template v-if="item.po_remaining_unit_quantity !== null">
                            · sisa {{ numberFormat.format(item.po_remaining_unit_quantity) }}
                          </template>
                          {{ item.po_unit_code ? ` ${item.po_unit_code}` : '' }}
                        </p>
                        <FieldError v-if="itemError(index)">{{ itemError(index) }}</FieldError>
                      </td>
                      <td class="min-w-36 p-2">
                        <ComboboxSelect
                          :model-value="item.unit_id === null ? '' : String(item.unit_id)"
                          :options="unitOptions(item)"
                          placeholder="Pilih satuan"
                          search-placeholder="Cari satuan..."
                          :disabled="loading || !findOption(item.selection)?.units.length"
                          @update:model-value="setSelectedUnit(item, $event)"
                        />
                        <p v-if="findOption(item.selection) && item.unit_id" class="mt-1 text-[11px] text-muted-foreground tabular-nums">
                          = {{ numberFormat.format(baseQuantity(item)) }} satuan dasar
                        </p>
                      </td>
                      <td class="w-32 p-2">
                        <NumberField
                          :model-value="item.unit_quantity === '' ? undefined : Number(item.unit_quantity)"
                          :min="0"
                          :step="1"
                          :format-options="{ maximumFractionDigits: 4 }"
                          locale="id-ID"
                          :disabled="loading"
                          @update:model-value="val => item.unit_quantity = val === undefined || Number.isNaN(val) ? '' : val"
                        >
                          <NumberFieldContent>
                            <NumberFieldDecrement />
                            <NumberFieldInput placeholder="0" class="tabular-nums" />
                            <NumberFieldIncrement />
                          </NumberFieldContent>
                        </NumberField>
                      </td>
                      <td class="w-52 min-w-52 p-2">
                        <MoneyInput v-model="item.unit_price" class="w-full text-right" placeholder="0" :disabled="loading" />
                      </td>
                      <td class="w-48 p-2">
                        <div class="flex items-center gap-1">
                          <ComboboxSelect
                            :model-value="item.discount_type || 'none'"
                            :options="itemDiscountOptions"
                            placeholder="—"
                            search-placeholder="Cari diskon..."
                            class="w-18 shrink-0"
                            :disabled="loading"
                            @update:model-value="setItemDiscountType(item, $event)"
                          />
                          <MoneyInput
                            v-if="item.discount_type === 'amount'"
                            v-model="item.discount_value"
                            class="min-w-0 text-right"
                            :disabled="loading"
                          />
                          <NumberField
                            v-else-if="item.discount_type === 'percent'"
                            class="w-28"
                            :model-value="item.discount_value === '' ? undefined : Number(item.discount_value)"
                            :min="0"
                            :max="100"
                            :step="1"
                            :format-options="{ maximumFractionDigits: 2 }"
                            locale="id-ID"
                            :disabled="loading"
                            @update:model-value="val => item.discount_value = val === undefined || Number.isNaN(val) ? 0 : val"
                          >
                            <NumberFieldContent>
                              <NumberFieldDecrement />
                              <NumberFieldInput placeholder="0" class="tabular-nums" />
                              <NumberFieldIncrement />
                            </NumberFieldContent>
                          </NumberField>
                        </div>
                      </td>
                      <td class="w-28 p-2">
                        <NumberField
                          :model-value="item.tax_rate === '' ? undefined : Number(item.tax_rate)"
                          :min="0"
                          :max="100"
                          :step="1"
                          :format-options="{ maximumFractionDigits: 2 }"
                          locale="id-ID"
                          :disabled="loading"
                          @update:model-value="val => item.tax_rate = val === undefined || Number.isNaN(val) ? '' : val"
                        >
                          <NumberFieldContent>
                            <NumberFieldDecrement />
                            <NumberFieldInput placeholder="Default" class="tabular-nums" />
                            <NumberFieldIncrement />
                          </NumberFieldContent>
                        </NumberField>
                      </td>
                      <td class="w-40 p-2">
                        <Input v-model="item.notes" maxlength="255" placeholder="Opsional" :disabled="loading" />
                      </td>
                      <td class="p-2 text-center">
                        <Button type="button" variant="ghost" size="icon" class="size-8 text-destructive hover:bg-destructive/10" :disabled="loading || form.items.length === 1" :aria-label="`Hapus item ${index + 1}`" @click="removeItem(index)">
                          <HugeiconsIcon :icon="Delete03Icon" />
                        </Button>
                      </td>
                    </tr>
                    <!-- Sub-row Split Batch / Expiry (Desktop) -->
                    <tr class="bg-muted/15">
                      <td colspan="8" class="px-3 py-2">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                          <div class="flex flex-wrap items-center gap-2">
                            <span class="text-xs text-muted-foreground">
                              Batch &amp; Expiry
                              <span v-if="item.batches.length === 0" class="italic">(opsional — klik untuk catat atau pecah multi-expiry)</span>
                            </span>
                            <Badge v-if="item.track_expiry" variant="outline" class="text-[10px]">Wajib Batch &amp; Expiry</Badge>
                          </div>
                          <Button type="button" variant="outline" size="sm" class="h-7 text-xs" :disabled="loading" @click="addBatchRow(item)">
                            + {{ item.batches.length === 0 ? 'Catat Batch / Expiry' : 'Split Batch' }}
                          </Button>
                        </div>
                        <div v-if="item.batches.length > 0" class="mt-2 space-y-1.5">
                          <div v-for="(batch, bIdx) in item.batches" :key="bIdx" class="flex flex-wrap items-center gap-2">
                            <Input v-model="batch.batch_number" placeholder="No. Batch (kosong = otomatis)" class="h-8 w-56 text-xs" :disabled="loading" />
                            <div class="w-48">
                              <DatePicker v-model="batch.expiry_date" placeholder="Tgl kedaluwarsa" clearable :disabled="loading" />
                            </div>
                            <NumberField
                              class="w-32"
                              :model-value="batch.unit_quantity === '' ? undefined : Number(batch.unit_quantity)"
                              :min="0"
                              :step="1"
                              :format-options="{ maximumFractionDigits: 4 }"
                              locale="id-ID"
                              :disabled="loading"
                              @update:model-value="val => batch.unit_quantity = val === undefined || Number.isNaN(val) ? '' : val"
                            >
                              <NumberFieldContent>
                                <NumberFieldDecrement />
                                <NumberFieldInput placeholder="Qty batch" class="tabular-nums" />
                                <NumberFieldIncrement />
                              </NumberFieldContent>
                            </NumberField>
                            <Button type="button" variant="ghost" size="icon" class="size-8 text-destructive" :disabled="loading" @click="removeBatchRow(item, bIdx)">
                              <HugeiconsIcon :icon="Delete03Icon" class="size-3.5" />
                            </Button>
                          </div>
                          <p v-if="Math.abs(batchQtyTotal(item) - (Number(item.unit_quantity) || 0)) > 0.0001" class="text-xs text-destructive tabular-nums">
                            Total qty batch ({{ batchQtyTotal(item) }}) harus sama dengan qty diterima ({{ Number(item.unit_quantity) || 0 }}).
                          </p>
                        </div>
                      </td>
                    </tr>
                  </template>
                </tbody>
              </table>
            </div>
            <p v-if="errors.items" class="px-4 pb-3 text-sm text-destructive">{{ errors.items }}</p>
          </section>

          <section class="space-y-3 rounded-xl border p-4">
            <div>
              <h4 class="text-sm font-semibold">Biaya Tambahan / Landed Cost (Opsional)</h4>
              <p class="text-xs text-muted-foreground">
                Ongkir, bongkar muat, atau bea masuk akan dialokasikan otomatis ke HPP barang tanpa mengubah total tagihan supplier.
              </p>
            </div>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field :data-invalid="!!errors.landed_cost_amount">
                <FieldLabel>Total Biaya Tambahan (Rp)</FieldLabel>
                <MoneyInput v-model="form.landed_cost_amount" class="text-right" placeholder="0" :disabled="loading" />
                <FieldError v-if="errors.landed_cost_amount">{{ errors.landed_cost_amount }}</FieldError>
              </Field>
              <Field>
                <FieldLabel>Metode Alokasi HPP</FieldLabel>
                <ComboboxSelect
                  v-model="form.landed_cost_allocation_method"
                  :options="landedCostMethodOptions"
                  placeholder="Pilih metode"
                  :disabled="loading"
                />
              </Field>
              <Field>
                <FieldLabel>Keterangan Biaya</FieldLabel>
                <Input v-model="form.landed_cost_notes" maxlength="255" placeholder="Mis. Ongkir ekspedisi kargo" :disabled="loading" />
              </Field>
            </div>
          </section>

          <section class="ml-auto grid w-full max-w-lg gap-2 rounded-xl border bg-muted/20 p-4 text-sm tabular-nums">
            <div class="flex justify-between">
              <span class="text-muted-foreground">{{ summary.itemDiscount > 0 ? 'Subtotal Bruto' : 'Subtotal Item' }}</span>
              <span>{{ currencyFormat.format(summary.gross) }}</span>
            </div>
            <div v-if="summary.itemDiscount > 0" class="flex justify-between text-destructive">
              <span>Diskon Per Item</span>
              <span>-{{ currencyFormat.format(summary.itemDiscount) }}</span>
            </div>
            <div v-if="summary.discount > 0" class="flex justify-between text-destructive">
              <span>Diskon Dokumen</span>
              <span>-{{ currencyFormat.format(summary.discount) }}</span>
            </div>
            <div class="flex justify-between"><span class="text-muted-foreground">Pajak (PPN){{ form.is_tax_inclusive ? ' (Inklusif)' : '' }}</span><span>{{ currencyFormat.format(summary.tax) }}</span></div>
            <div class="flex justify-between border-t pt-2 text-base font-semibold">
              <span>Total Tagihan Supplier (estimasi)</span>
              <span class="text-primary">{{ currencyFormat.format(summary.total) }}</span>
            </div>
            <div v-if="Number(form.landed_cost_amount) > 0" class="flex justify-between border-t pt-2 text-xs text-muted-foreground">
              <span>Memo HPP: Landed Cost (di luar tagihan supplier)</span>
              <span class="font-medium text-foreground">+{{ currencyFormat.format(Number(form.landed_cost_amount)) }}</span>
            </div>
            <p class="text-xs text-muted-foreground">Total final dihitung ulang oleh server dari master produk dan setting pajak.</p>
          </section>
        </div>

        <div class="flex shrink-0 items-center justify-end gap-2 border-t bg-muted/25 px-4 py-3.5 sm:px-6">
          <Button type="button" variant="outline" :disabled="loading" @click="open = false">Batal</Button>
          <Button type="submit" :disabled="loading || loadingFetch || loadingFetchError">
            <Spinner v-if="loading" data-icon="inline-start" />{{ loading ? 'Menyimpan...' : isEdit ? 'Simpan Perubahan' : 'Simpan Draft' }}
          </Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
</template>
