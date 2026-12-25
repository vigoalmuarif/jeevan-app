<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  Alert02Icon,
  DeliveryTruck01Icon,
  PackageCheck,
  ShoppingBag01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import ComboboxSelect from '@/components/ui/combobox/ComboboxSelect.vue'
import { DatePicker } from '@/components/ui/date-picker'
import { Field, FieldLabel } from '@/components/ui/field'
import ServerComboBox from '@/components/server-combobox/ServerComboBox.vue'
import type { ComboboxFetcher } from '@/core/composables/useComboBox'
import { useStockLocationOptions } from '@/core/composables/useStockLocationOptions'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { MoneyInput } from '@/components/ui/input-group'
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@/components/ui/number-field'
import { Separator } from '@/components/ui/separator'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import { normalizeError } from '@/lib/errors'
import { toast } from 'vue-sonner'
import { purchaseRequestService } from '../../services/purchase-request.service'
import type {
  ApprovedItemSupplierCatalog,
  ApprovedPurchaseRequestItem,
  ConvertOrderGroupPayload,
  ConvertPurchaseRequestPayload,
  PurchaseRequestOptions,
} from '../../types/purchase-request.types'
import type { ApprovedItemsFilter } from '../../services/purchase-request.service'
import {
  calculateTaxBreakdown,
  formatIndonesianDate,
  multiplyMoneyHalfUp,
  toLocalIsoDate,
} from '../../utils/purchase-format'

const router = useRouter()
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  options: PurchaseRequestOptions
  initialPrId?: number
}>()
const emit = defineEmits<{ converted: [] }>()

const { hasPhysicalWarehouses, locationLabel } = useStockLocationOptions(
  () => props.options.warehouses,
  () => props.options.has_physical_warehouses,
)

const loading = ref(false)
const itemsLoading = ref(false)
const hasMoreItems = ref(false)
const approvedItems = ref<ApprovedPurchaseRequestItem[]>([])
const itemCatalog = reactive<Record<number, ApprovedPurchaseRequestItem>>({})
const filters = reactive<ApprovedItemsFilter>({
  purchase_request_id: null,
  warehouse_id: null,
  branch_id: null,
  product_variant_id: null,
})

type PriceSource = 'contract' | 'last_purchase' | 'pr_estimate' | 'manual'

type ItemFormState = {
  selected: boolean
  unit_quantity: number | string
  supplier_id: number | null
  unit_price: number | string
  price_source: PriceSource
}

const itemStates = reactive<Record<number, ItemFormState>>({})
const orderDate = ref<string | null>(toLocalIsoDate())
const expectedDate = ref<string | null>(null)
const isTaxInclusive = ref<boolean>(props.options.settings.prices_include_tax ?? false)
const generalError = ref('')
const validationErrorMessages = ref<string[]>([])

let loadSequence = 0
let suppressFilterWatch = false

const currencyFormat = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })
const quantityFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })

const activeSupplierIdSet = computed(() => new Set(props.options.suppliers.map(s => s.id)))

function findSupplierCatalog(item: ApprovedPurchaseRequestItem, supplierId: number | null): ApprovedItemSupplierCatalog | null {
  if (!supplierId || !item.supplier_catalogs?.length) return null
  return item.supplier_catalogs.find(c => c.supplier_id === supplierId) ?? null
}

function resolveCatalogPrice(
  item: ApprovedPurchaseRequestItem,
  supplierId: number | null,
): { price: number; source: PriceSource } {
  const catalog = findSupplierCatalog(item, supplierId)
  if (catalog && catalog.contract_price !== null && catalog.contract_price > 0) {
    return { price: multiplyMoneyHalfUp(item.conversion_rate, catalog.contract_price), source: 'contract' }
  }
  if (catalog && catalog.last_purchase_price !== null && catalog.last_purchase_price > 0) {
    return { price: multiplyMoneyHalfUp(item.conversion_rate, catalog.last_purchase_price), source: 'last_purchase' }
  }
  return { price: Number(item.estimated_unit_price) || 0, source: 'pr_estimate' }
}

function priceSourceLabel(source: PriceSource | undefined): string {
  switch (source) {
    case 'contract': return 'Harga kontrak'
    case 'last_purchase': return 'Beli terakhir'
    case 'pr_estimate': return 'Estimasi PR'
    default: return ''
  }
}

function moqWarning(item: ApprovedPurchaseRequestItem): string | null {
  const state = itemStates[item.purchase_request_item_id]
  if (!state?.selected || !state.supplier_id) return null
  const catalog = findSupplierCatalog(item, state.supplier_id)
  if (!catalog || !catalog.min_order_qty || catalog.min_order_qty <= 0) return null
  const conv = Number(item.conversion_rate) || 1
  const orderedBase = (Number(state.unit_quantity) || 0) * conv
  if (orderedBase > 0 && orderedBase + 0.0001 < catalog.min_order_qty) {
    return `Di bawah MOQ supplier (min. ${quantityFormat.format(catalog.min_order_qty)} dasar)`
  }
  return null
}

function priceWarning(item: ApprovedPurchaseRequestItem): string | null {
  const state = itemStates[item.purchase_request_item_id]
  if (!state?.selected) return null
  const current = Number(state.unit_price)
  if (!Number.isFinite(current) || current === 0) {
    return 'Harga beli Rp 0 — pastikan sudah sesuai'
  }
  const estimated = Number(item.estimated_unit_price)
  if (Number.isFinite(estimated) && estimated > 0 && current > estimated) {
    const pct = Math.round(((current - estimated) / estimated) * 100)
    return pct > 0 ? `+${pct}% di atas estimasi PR` : 'Di atas estimasi PR'
  }
  return null
}

const supplierOptions = computed(() => props.options.suppliers.map(supplier => ({
  value: String(supplier.id),
  label: supplier.code ? `${supplier.name} (${supplier.code})` : supplier.name,
})))

function supplierOptionsForItem(item: ApprovedPurchaseRequestItem) {
  const catalogs = item.supplier_catalogs ?? []
  if (catalogs.length === 0) {
    return supplierOptions.value
  }
  const catalogMap = new Map(catalogs.map(c => [c.supplier_id, c]))
  return props.options.suppliers
    .filter(s => catalogMap.has(s.id))
    .map(s => {
      const cat = catalogMap.get(s.id)
      const baseLabel = s.code ? `${s.name} (${s.code})` : s.name
      return {
        value: String(s.id),
        label: cat?.is_preferred ? `${baseLabel} · Utama` : baseLabel,
      }
    })
}

const hasActiveFilters = computed(() =>
  Boolean(
    filters.purchase_request_id ||
    filters.warehouse_id ||
    filters.branch_id ||
    filters.product_variant_id,
  ),
)

const initialPrOption = computed(() => {
  if (!filters.purchase_request_id) return null
  const match = Object.values(itemCatalog).find(
    item => item.purchase_request_id === filters.purchase_request_id && item.document_number,
  )
  return match ? { id: match.purchase_request_id, label: match.document_number } : null
})

function maxUnitQuantity(item: ApprovedPurchaseRequestItem): number {
  const conv = Number(item.conversion_rate) || 1
  const rawMax = Number(item.remaining_base_quantity) / conv
  return Math.floor(rawMax * 10000) / 10000
}

function resolveInitialSupplierId(item: ApprovedPurchaseRequestItem): number | null {
  const activeSet = activeSupplierIdSet.value
  const catalogs = item.supplier_catalogs ?? []
  const allowedSet = catalogs.length > 0 ? new Set(catalogs.map(c => c.supplier_id)) : null

  const candidates = [item.suggested_supplier_id, item.preferred_supplier_id]
  for (const cand of candidates) {
    if (cand && activeSet.has(cand) && (!allowedSet || allowedSet.has(cand))) {
      return cand
    }
  }
  if (catalogs.length > 0) {
    const firstActive = catalogs.find(c => activeSet.has(c.supplier_id))
    return firstActive?.supplier_id ?? null
  }
  return null
}

async function loadApprovedItems() {
  const seq = ++loadSequence
  itemsLoading.value = true
  generalError.value = ''
  validationErrorMessages.value = []
  try {
    const res = await purchaseRequestService.getApprovedItemsWithMeta(filters)
    if (seq !== loadSequence) return
    const rows = res.data
    hasMoreItems.value = Boolean(res.meta?.has_more)
    approvedItems.value = rows
    for (const item of rows) {
      itemCatalog[item.purchase_request_item_id] = item
      if (!itemStates[item.purchase_request_item_id]) {
        const maxUnitQty = maxUnitQuantity(item)
        const initialSupplierId = resolveInitialSupplierId(item)
        const resolved = resolveCatalogPrice(item, initialSupplierId)
        itemStates[item.purchase_request_item_id] = {
          selected: props.initialPrId ? item.purchase_request_id === props.initialPrId : false,
          unit_quantity: maxUnitQty,
          supplier_id: initialSupplierId,
          unit_price: resolved.price,
          price_source: resolved.source,
        }
      }
    }
  } catch (error) {
    if (seq !== loadSequence) return
    generalError.value = normalizeError(error).message
  } finally {
    if (seq === loadSequence) {
      itemsLoading.value = false
    }
  }
}

const filterFetchers: {
  purchase_request_id: ComboboxFetcher
  warehouse_id: ComboboxFetcher
  branch_id: ComboboxFetcher
  product_variant_id: ComboboxFetcher
} = {
  purchase_request_id: (search, params, requestOptions) => purchaseRequestService.searchApprovedItemFilterOptions(
    search, { ...params, type: 'purchase_request' }, requestOptions,
  ),
  warehouse_id: (search, params, requestOptions) => purchaseRequestService.searchApprovedItemFilterOptions(
    search, { ...params, type: 'warehouse' }, requestOptions,
  ),
  branch_id: (search, params, requestOptions) => purchaseRequestService.searchApprovedItemFilterOptions(
    search, { ...params, type: 'branch' }, requestOptions,
  ),
  product_variant_id: (search, params, requestOptions) => purchaseRequestService.searchApprovedItemFilterOptions(
    search, { ...params, type: 'item' }, requestOptions,
  ),
}

function clearFilters() {
  filters.purchase_request_id = null
  filters.warehouse_id = null
  filters.branch_id = null
  filters.product_variant_id = null
}

function resetItemStates() {
  for (const itemId of Object.keys(itemStates)) {
    delete itemStates[Number(itemId)]
  }
  for (const itemId of Object.keys(itemCatalog)) {
    delete itemCatalog[Number(itemId)]
  }
}

watch(open, isOpen => {
  if (isOpen) {
    suppressFilterWatch = true
    resetItemStates()
    clearFilters()
    hasMoreItems.value = false
    orderDate.value = toLocalIsoDate()
    expectedDate.value = null
    isTaxInclusive.value = props.options.settings.prices_include_tax ?? false
    validationErrorMessages.value = []
    if (props.initialPrId) {
      filters.purchase_request_id = props.initialPrId
    }
    suppressFilterWatch = false
    void loadApprovedItems()
  } else {
    loadSequence += 1
    generalError.value = ''
    validationErrorMessages.value = []
  }
})

watch(filters, () => {
  if (open.value && !suppressFilterWatch) {
    void loadApprovedItems()
  }
})

const selectedEntries = computed(() => {
  const entries: Array<{ item: ApprovedPurchaseRequestItem; state: ItemFormState }> = []
  for (const item of Object.values(itemCatalog)) {
    const state = itemStates[item.purchase_request_item_id]
    if (state?.selected) {
      entries.push({ item, state })
    }
  }
  return entries
})

const missingSupplierCount = computed(() =>
  selectedEntries.value.filter(entry => !entry.state.supplier_id).length,
)

function calculateLineTotals(item: ApprovedPurchaseRequestItem, state: ItemFormState) {
  const rate = item.tax_rate ?? props.options.settings.default_tax_rate ?? 0
  return calculateTaxBreakdown(state.unit_quantity, state.unit_price, rate, isTaxInclusive.value)
}

const totalEstimatedPO = computed(() => {
  const totalCents = previewGroups.value.reduce(
    (sum, group) => sum + Math.round(group.grand_total * 100),
    0,
  )
  return totalCents / 100
})

// Grup berdasarkan (supplier_id, warehouse_id, branch_id) agar atribusi cabang PO tidak tercampur
const previewGroups = computed(() => {
  const groups: Record<string, {
    supplier_id: number
    supplier_name: string
    warehouse_id: number
    warehouse_name: string
    branch_id: number | null
    branch_name: string | null
    subtotal_cents: number
    tax_cents: number
    grand_cents: number
    subtotal: number
    tax_total: number
    grand_total: number
    items: Array<{
      item: ApprovedPurchaseRequestItem
      state: ItemFormState
    }>
  }> = {}

  for (const { item, state } of selectedEntries.value) {
    if (!state.supplier_id) continue

    const key = `${state.supplier_id}_${item.warehouse_id}_${item.branch_id ?? 'none'}`
    if (!groups[key]) {
      const supplier = props.options.suppliers.find(s => s.id === state.supplier_id)
      groups[key] = {
        supplier_id: state.supplier_id,
        supplier_name: supplier?.name ?? `Supplier #${state.supplier_id}`,
        warehouse_id: item.warehouse_id,
        warehouse_name: item.warehouse_name ?? `${locationLabel.value} #${item.warehouse_id}`,
        branch_id: item.branch_id,
        branch_name: item.branch_name,
        subtotal_cents: 0,
        tax_cents: 0,
        grand_cents: 0,
        subtotal: 0,
        tax_total: 0,
        grand_total: 0,
        items: [],
      }
    }
    const calc = calculateLineTotals(item, state)
    groups[key].subtotal_cents += Math.round(calc.basis * 100)
    groups[key].tax_cents += Math.round(calc.tax * 100)
    groups[key].grand_cents += Math.round(calc.total * 100)
    groups[key].subtotal = groups[key].subtotal_cents / 100
    groups[key].tax_total = groups[key].tax_cents / 100
    groups[key].grand_total = groups[key].grand_cents / 100
    groups[key].items.push({ item, state })
  }

  return Object.values(groups)
})

const displayedItems = computed(() => {
  const visibleIds = new Set(approvedItems.value.map(item => item.purchase_request_item_id))
  const retainedSelectedItems = Object.values(itemCatalog).filter(item => (
    !visibleIds.has(item.purchase_request_item_id)
    && itemStates[item.purchase_request_item_id]?.selected === true
  ))

  return [...approvedItems.value, ...retainedSelectedItems]
})

const selectedCount = computed(() => selectedEntries.value.length)

const allVisibleSelected = computed(() =>
  displayedItems.value.length > 0 &&
  displayedItems.value.every(item => itemStates[item.purchase_request_item_id]?.selected === true),
)

function toggleSelectAll(checked: boolean) {
  if (!checked) {
    for (const state of Object.values(itemStates)) {
      state.selected = false
    }
    return
  }
  for (const item of displayedItems.value) {
    const state = itemStates[item.purchase_request_item_id]
    if (state) {
      state.selected = true
    }
  }
}

function setItemSelected(itemId: number, checked: boolean | 'indeterminate') {
  const state = itemStates[itemId]
  if (state) state.selected = checked === true
}

function setItemQuantity(itemId: number, val: number | undefined) {
  const state = itemStates[itemId]
  if (!state) return
  state.unit_quantity = val === undefined || Number.isNaN(val) ? '' : val
}

function setItemSupplier(itemId: number, val: unknown) {
  const state = itemStates[itemId]
  if (!state) return
  const nextSupplierId = val ? Number(val) : null
  state.supplier_id = nextSupplierId

  const item = itemCatalog[itemId]
  if (item && nextSupplierId) {
    const resolved = resolveCatalogPrice(item, nextSupplierId)
    if (resolved.source === 'contract' || resolved.source === 'last_purchase') {
      state.unit_price = resolved.price
      state.price_source = resolved.source
    }
  }
}

function setItemPrice(itemId: number, val: number | '') {
  const state = itemStates[itemId]
  if (!state) return
  state.unit_price = val
  state.price_source = 'manual'
}

async function handleConvert() {
  if (selectedEntries.value.length === 0) {
    toast.error('Pilih minimal satu item untuk dijadikan Purchase Order.')
    return
  }

  if (!orderDate.value) {
    toast.error('Tanggal PO wajib diisi.')
    return
  }
  if (expectedDate.value && expectedDate.value < orderDate.value) {
    toast.error('Tanggal estimasi tiba tidak boleh lebih awal dari tanggal PO.')
    return
  }

  // Validasi seluruh item yang dicentang (bukan hanya yang masuk previewGroups)
  for (const entry of selectedEntries.value) {
    if (!entry.state.supplier_id) {
      toast.error(`Pilih supplier untuk item ${entry.item.product_name}`)
      return
    }
    const qty = Number(entry.state.unit_quantity)
    const maxQty = maxUnitQuantity(entry.item)
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.error(`Kuantitas untuk item ${entry.item.product_name} harus lebih besar dari 0`)
      return
    }
    if (qty > maxQty + 0.0001) {
      toast.error(`Kuantitas untuk item ${entry.item.product_name} melebihi sisa permintaan (${quantityFormat.format(maxQty)} ${entry.item.unit_code})`)
      return
    }
    if (entry.state.unit_price === '' || !Number.isFinite(Number(entry.state.unit_price)) || Number(entry.state.unit_price) < 0) {
      toast.error(`Harga beli untuk item ${entry.item.product_name} wajib diisi dengan angka tidak negatif`)
      return
    }
  }

  loading.value = true
  generalError.value = ''
  validationErrorMessages.value = []

  const payload: ConvertPurchaseRequestPayload = {
    groups: previewGroups.value.map((group): ConvertOrderGroupPayload => ({
      supplier_id: group.supplier_id,
      warehouse_id: group.warehouse_id,
      branch_id: group.branch_id,
      order_date: orderDate.value!,
      expected_date: expectedDate.value || null,
      is_tax_inclusive: isTaxInclusive.value,
      items: group.items.map(entry => ({
        purchase_request_item_id: entry.item.purchase_request_item_id,
        unit_id: entry.item.unit_id,
        unit_quantity: Number(Number(entry.state.unit_quantity).toFixed(4)),
        unit_price: Number(entry.state.unit_price),
      })),
    })),
  }

  try {
    const res = await purchaseRequestService.convertToOrders(payload)
    const docNumbers = (res.data ?? []).map(po => po.document_number).filter(Boolean)
    const summaryMsg = docNumbers.length > 0
      ? `Draft PO terbentuk: ${docNumbers.join(', ')}`
      : (res.message || 'Purchase Order berhasil dibuat!')
    toast.success(summaryMsg, {
      action: {
        label: 'Lihat PO',
        onClick: () => {
          void router.push({ name: 'purchase.orders.index' })
        },
      },
    })
    emit('converted')
    open.value = false
  } catch (error) {
    const normalized = normalizeError(error)
    generalError.value = normalized.message
    const detailMsgs = Object.values(normalized.errors).filter(Boolean)
    validationErrorMessages.value = Array.from(new Set(detailMsgs))
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="flex max-h-[90vh] w-[calc(100vw-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-6xl">
      <!-- Sticky Full-Bleed Header -->
      <DialogHeader class="shrink-0 border-b bg-muted/20 px-6 py-4 pr-12 text-left">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex min-w-0 items-center gap-3">
            <div class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <HugeiconsIcon :icon="PackageCheck" aria-hidden="true" />
            </div>
            <div class="flex min-w-0 flex-col gap-0.5">
              <DialogTitle class="text-base font-semibold tracking-tight">
                Konversi Purchase Request ke Purchase Order
              </DialogTitle>
              <DialogDescription class="text-xs">
                Pilih item disetujui, atur kuantitas, supplier, dan harga beli — sistem otomatis mengelompokkan draft PO per supplier.
              </DialogDescription>
            </div>
          </div>
          <Badge variant="secondary" class="shrink-0 font-normal">
            Pajak: {{ isTaxInclusive ? 'Inklusif' : 'Eksklusif' }}
          </Badge>
        </div>
      </DialogHeader>

      <!-- Scrollable Body -->
      <div class="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        <div class="flex flex-col gap-5">
          <Alert v-if="generalError" variant="destructive">
            <HugeiconsIcon :icon="Alert02Icon" aria-hidden="true" />
            <AlertTitle>Terjadi kesalahan</AlertTitle>
            <AlertDescription class="flex flex-col gap-1">
              <span>{{ generalError }}</span>
              <ul v-if="validationErrorMessages.length > 0" class="list-disc pl-4 text-xs">
                <li v-for="msg in validationErrorMessages" :key="msg">{{ msg }}</li>
              </ul>
            </AlertDescription>
          </Alert>

          <Alert v-if="missingSupplierCount > 0" variant="destructive">
            <HugeiconsIcon :icon="Alert02Icon" aria-hidden="true" />
            <AlertTitle>Supplier Belum Dipilih</AlertTitle>
            <AlertDescription>
              {{ missingSupplierCount }} item yang dicentang belum memiliki supplier. Pilih supplier terlebih dahulu agar seluruh item terpilih dapat dibuatkan PO.
            </AlertDescription>
          </Alert>

          <Alert v-if="hasMoreItems" variant="default">
            <HugeiconsIcon :icon="Alert02Icon" aria-hidden="true" />
            <AlertTitle>Daftar Item Dibatasi</AlertTitle>
            <AlertDescription>
              Menampilkan 200 item disetujui pertama. Gunakan filter No. PR, {{ locationLabel.toLowerCase() }}, cabang, atau produk di bawah untuk mempersempit hasil.
            </AlertDescription>
          </Alert>

          <!-- Pengaturan Tanggal PO -->
          <div class="grid grid-cols-1 gap-4 rounded-xl border border-border/80 bg-card p-4 shadow-2xs sm:grid-cols-2 lg:grid-cols-4">
            <Field>
              <FieldLabel required class="text-xs">Tanggal PO</FieldLabel>
              <DatePicker
                v-model="orderDate"
                placeholder="Pilih tanggal PO"
              />
            </Field>
            <Field>
              <FieldLabel class="text-xs">Estimasi Tiba (Opsional)</FieldLabel>
              <DatePicker
                v-model="expectedDate"
                placeholder="Pilih estimasi tiba"
                :min-date="orderDate || undefined"
                clearable
              />
            </Field>
            <div class="flex flex-col justify-end gap-2 sm:col-span-2">
              <div class="flex items-center gap-2">
                <Checkbox
                  id="convert_is_tax_inclusive"
                  v-model="isTaxInclusive"
                />
                <FieldLabel for="convert_is_tax_inclusive" class="cursor-pointer text-xs font-normal">
                  Harga Beli Termasuk Pajak (Inklusif)
                </FieldLabel>
              </div>
              <div class="flex h-8 w-full items-center gap-2 rounded-lg border border-primary/20 bg-primary/[0.06] px-3 text-xs text-muted-foreground">
                <span class="size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                <span>
                  Draft PO otomatis dikelompokkan per <strong class="font-medium text-foreground">Supplier &amp; {{ hasPhysicalWarehouses ? 'Gudang' : 'Outlet' }}</strong>. Diskon &amp; pajak khusus dapat disesuaikan di Draft PO.
                </span>
              </div>
            </div>
          </div>

          <!-- Tabel & Filter Item PR -->
          <section class="overflow-hidden rounded-xl border border-border/80 bg-card shadow-2xs">
            <header class="flex flex-col gap-3 border-b bg-muted/35 p-3.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <span class="text-xs font-semibold text-foreground">Item Disetujui</span>
                  <Separator orientation="vertical" class="h-3.5" />
                  <Button type="button" variant="outline" size="xs" :disabled="itemsLoading || displayedItems.length === 0" @click="toggleSelectAll(true)">
                    Pilih Semua
                  </Button>
                  <Button type="button" variant="ghost" size="xs" :disabled="itemsLoading || selectedCount === 0" @click="toggleSelectAll(false)">
                    Batal Pilih
                  </Button>
                </div>
                <div class="flex items-center gap-3 text-xs">
                  <Button
                    v-if="hasActiveFilters"
                    type="button"
                    variant="link"
                    size="xs"
                    class="h-auto p-0"
                    @click="clearFilters"
                  >
                    Reset filter
                  </Button>
                  <span class="text-muted-foreground tabular-nums">
                    <strong class="font-semibold text-foreground">{{ selectedCount }}</strong> dari {{ displayedItems.length }} item dipilih
                  </span>
                </div>
              </div>

              <!-- 4 Filter dalam 1 baris sejajar -->
              <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                <ServerComboBox
                  v-model="filters.purchase_request_id"
                  :fetcher="filterFetchers.purchase_request_id"
                  :initial-option="initialPrOption"
                  value-key="id"
                  label-key="label"
                  placeholder="Semua No. PR"
                  search-placeholder="Cari No. PR..."
                  empty-text="No. PR tidak ditemukan."
                  @update:model-value="value => filters.purchase_request_id = value ? Number(value) : null"
                />
                <ServerComboBox
                  v-model="filters.warehouse_id"
                  :fetcher="filterFetchers.warehouse_id"
                  value-key="id"
                  label-key="label"
                  :placeholder="hasPhysicalWarehouses ? 'Semua gudang' : 'Semua outlet'"
                  :search-placeholder="`Cari ${locationLabel.toLowerCase()}...`"
                  :empty-text="`${locationLabel} tidak ditemukan.`"
                  @update:model-value="value => filters.warehouse_id = value ? Number(value) : null"
                />
                <ServerComboBox
                  v-model="filters.branch_id"
                  :fetcher="filterFetchers.branch_id"
                  value-key="id"
                  label-key="label"
                  placeholder="Semua cabang"
                  search-placeholder="Cari cabang..."
                  empty-text="Cabang tidak ditemukan."
                  @update:model-value="value => filters.branch_id = value ? Number(value) : null"
                />
                <ServerComboBox
                  v-model="filters.product_variant_id"
                  :fetcher="filterFetchers.product_variant_id"
                  value-key="id"
                  label-key="label"
                  placeholder="Semua produk / SKU"
                  search-placeholder="Cari produk atau SKU..."
                  empty-text="Produk tidak ditemukan."
                  @update:model-value="value => filters.product_variant_id = value ? Number(value) : null"
                />
              </div>
            </header>

            <div v-if="itemsLoading" class="flex min-h-56 items-center justify-center bg-muted/5">
              <div class="flex flex-col items-center gap-2 text-muted-foreground">
                <Spinner class="size-7" />
                <span class="text-xs">Memuat item Purchase Request...</span>
              </div>
            </div>

            <div v-else-if="displayedItems.length === 0" class="flex flex-col items-center justify-center py-14 text-center text-muted-foreground">
              <HugeiconsIcon :icon="ShoppingBag01Icon" class="mb-2.5 size-10 opacity-35" aria-hidden="true" />
              <p class="text-sm font-medium text-foreground">Tidak ada item Purchase Request yang siap dipesan</p>
              <p class="mt-0.5 text-xs">Pastikan Purchase Request sudah disetujui dan masih memiliki sisa kuantitas.</p>
            </div>

            <div v-else class="max-h-[46vh] overflow-x-auto overflow-y-auto overscroll-contain">
              <table class="w-full min-w-[1040px] border-collapse text-left text-sm">
                <thead class="sticky top-0 z-10 border-b bg-muted/95 text-xs font-medium text-muted-foreground backdrop-blur-xs">
                  <tr>
                    <th class="w-11 px-3 py-2.5 text-center">
                      <Checkbox
                        :model-value="allVisibleSelected"
                        aria-label="Pilih semua item"
                        @update:model-value="checked => toggleSelectAll(checked === true)"
                      />
                    </th>
                    <th class="px-3 py-2.5">Dokumen PR</th>
                    <th class="px-3 py-2.5">Produk / Varian</th>
                    <th class="px-3 py-2.5 text-right">Sisa PR</th>
                    <th class="w-52 px-3 py-2.5">Qty Pesan</th>
                    <th class="w-56 px-3 py-2.5">Supplier</th>
                    <th class="w-44 px-3 py-2.5 text-right">Harga Beli</th>
                  </tr>
                </thead>
                <tbody class="divide-y">
                  <tr
                    v-for="item in displayedItems"
                    :key="item.purchase_request_item_id"
                    class="transition-colors"
                    :class="itemStates[item.purchase_request_item_id]?.selected ? 'bg-primary/[0.04]' : 'hover:bg-muted/20'"
                  >
                    <td class="px-3 py-3 text-center align-middle">
                      <Checkbox
                        :model-value="itemStates[item.purchase_request_item_id]?.selected === true"
                        :aria-label="`Pilih ${item.product_name}`"
                        @update:model-value="checked => setItemSelected(item.purchase_request_item_id, checked)"
                      />
                    </td>
                    <td class="px-3 py-3 align-middle whitespace-nowrap">
                      <p class="text-xs font-semibold text-foreground tabular-nums">{{ item.document_number }}</p>
                      <p class="text-[11px] text-muted-foreground">{{ item.warehouse_name }}</p>
                      <p
                        v-if="item.required_date"
                        class="text-[11px] text-muted-foreground tabular-nums"
                      >
                        Butuh: {{ formatIndonesianDate(item.required_date) }}
                      </p>
                    </td>
                    <td class="px-3 py-3 align-middle">
                      <p class="text-sm font-medium leading-snug text-foreground">{{ item.product_name }}</p>
                      <p class="text-xs text-muted-foreground tabular-nums">
                        {{ item.variant_name ? `${item.variant_name} · ` : '' }}SKU {{ item.sku }}
                      </p>
                    </td>
                    <td class="px-3 py-3 text-right align-middle whitespace-nowrap">
                      <p class="text-xs font-semibold text-foreground tabular-nums">
                        {{ quantityFormat.format(maxUnitQuantity(item)) }} {{ item.unit_code || 'unit' }}
                      </p>
                      <p
                        v-if="Number(item.conversion_rate) > 1"
                        class="text-[11px] text-muted-foreground tabular-nums"
                      >
                        {{ quantityFormat.format(Number(item.remaining_base_quantity)) }} dasar
                      </p>
                    </td>
                    <td class="px-3 py-3 align-middle">
                      <div class="flex items-center gap-1.5">
                        <NumberField
                          class="w-full min-w-[116px] flex-1"
                          :model-value="
                            itemStates[item.purchase_request_item_id]?.unit_quantity === ''
                              ? undefined
                              : Number(itemStates[item.purchase_request_item_id]?.unit_quantity ?? 0)
                          "
                          :min="0"
                          :max="maxUnitQuantity(item)"
                          :step="1"
                          :format-options="{ maximumFractionDigits: 4 }"
                          locale="id-ID"
                          :disabled="!itemStates[item.purchase_request_item_id]?.selected"
                          @update:model-value="val => setItemQuantity(item.purchase_request_item_id, val)"
                        >
                          <NumberFieldContent>
                            <NumberFieldDecrement />
                            <NumberFieldInput placeholder="0" class="tabular-nums" />
                            <NumberFieldIncrement />
                          </NumberFieldContent>
                        </NumberField>
                        <span
                          class="inline-flex h-8 shrink-0 items-center rounded-lg border border-border/70 bg-muted/40 px-2 text-xs font-medium text-muted-foreground select-none"
                          :class="!itemStates[item.purchase_request_item_id]?.selected && 'opacity-50'"
                        >
                          {{ item.unit_code || 'unit' }}
                        </span>
                      </div>
                      <p
                        v-if="moqWarning(item)"
                        class="mt-1 text-[11px] text-destructive"
                      >
                        {{ moqWarning(item) }}
                      </p>
                    </td>
                    <td class="px-3 py-3 align-middle">
                      <ComboboxSelect
                        :model-value="itemStates[item.purchase_request_item_id]?.supplier_id ? String(itemStates[item.purchase_request_item_id]?.supplier_id) : ''"
                        :options="supplierOptionsForItem(item)"
                        placeholder="Pilih supplier"
                        search-placeholder="Cari supplier..."
                        :disabled="!itemStates[item.purchase_request_item_id]?.selected"
                        @update:model-value="val => setItemSupplier(item.purchase_request_item_id, val)"
                      />
                    </td>
                    <td class="px-3 py-3 text-right align-middle">
                      <MoneyInput
                        :model-value="itemStates[item.purchase_request_item_id]?.unit_price ?? 0"
                        class="text-right"
                        placeholder="0"
                        :disabled="!itemStates[item.purchase_request_item_id]?.selected"
                        @update:model-value="val => setItemPrice(item.purchase_request_item_id, val)"
                      />
                      <p
                        v-if="priceSourceLabel(itemStates[item.purchase_request_item_id]?.price_source)"
                        class="mt-1 text-[11px] text-muted-foreground"
                      >
                        {{ priceSourceLabel(itemStates[item.purchase_request_item_id]?.price_source) }}
                      </p>
                      <p
                        v-if="priceWarning(item)"
                        class="mt-0.5 text-[11px] text-destructive"
                      >
                        {{ priceWarning(item) }}
                      </p>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <!-- Preview Purchase Order yang akan dibuat -->
          <section v-if="previewGroups.length > 0" class="flex flex-col gap-3 rounded-xl border border-primary/20 bg-primary/[0.04] p-4">
            <div class="flex items-center justify-between gap-2">
              <h4 class="flex items-center gap-2 text-sm font-semibold text-foreground">
                <HugeiconsIcon :icon="ShoppingBag01Icon" class="size-4 text-primary" aria-hidden="true" />
                Rencana Dokumen Purchase Order
              </h4>
              <Badge variant="secondary" class="tabular-nums">
                {{ previewGroups.length }} Dokumen PO
              </Badge>
            </div>
            <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div
                v-for="(grp, idx) in previewGroups"
                :key="idx"
                class="flex flex-col justify-between overflow-hidden rounded-xl border border-border/80 bg-card text-xs text-card-foreground shadow-2xs"
              >
                <div class="flex items-center justify-between gap-2 border-b bg-muted/35 px-3.5 py-2.5">
                  <span class="flex items-center gap-1.5 font-semibold text-foreground">
                    <HugeiconsIcon :icon="DeliveryTruck01Icon" class="size-3.5 text-primary" aria-hidden="true" />
                    {{ grp.supplier_name }}
                  </span>
                  <div class="flex items-center gap-1">
                    <Badge variant="outline" class="bg-card text-[11px] font-normal">{{ grp.warehouse_name }}</Badge>
                    <Badge v-if="grp.branch_name" variant="secondary" class="text-[11px] font-normal">{{ grp.branch_name }}</Badge>
                  </div>
                </div>
                <div class="flex flex-1 flex-col gap-1.5 px-3.5 py-2.5 text-muted-foreground">
                  <div
                    v-for="entry in grp.items"
                    :key="entry.item.purchase_request_item_id"
                    class="flex items-center justify-between gap-3"
                  >
                    <span class="truncate text-foreground/90">{{ entry.item.product_name }}</span>
                    <span class="shrink-0 tabular-nums">
                      {{ quantityFormat.format(Number(entry.state.unit_quantity) || 0) }} {{ entry.item.unit_code }} × {{ currencyFormat.format(Number(entry.state.unit_price) || 0) }}
                    </span>
                  </div>
                </div>
                <div class="flex flex-col gap-1 border-t bg-muted/20 px-3.5 py-2">
                  <div
                    v-if="grp.tax_total > 0"
                    class="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums"
                  >
                    <span>Pajak (PPN){{ isTaxInclusive ? ' (Inklusif)' : '' }}</span>
                    <span>{{ currencyFormat.format(Math.round(grp.tax_total)) }}</span>
                  </div>
                  <div class="flex items-center justify-between">
                    <span class="text-muted-foreground">Estimasi Total PO</span>
                    <span class="text-sm font-semibold text-primary tabular-nums">
                      {{ currencyFormat.format(Math.round(grp.grand_total)) }}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

      <!-- Sticky Full-Bleed Footer -->
      <div class="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t bg-muted/25 px-6 py-3.5">
        <div class="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
          <span>
            <strong class="font-semibold text-foreground">{{ selectedCount }}</strong> item
          </span>
          <span>·</span>
          <span>
            <strong class="font-semibold text-foreground">{{ previewGroups.length }}</strong> PO
          </span>
          <span>·</span>
          <span>
            Total: <strong class="text-sm font-semibold text-foreground">{{ currencyFormat.format(totalEstimatedPO) }}</strong>
          </span>
        </div>
        <div class="flex items-center gap-2">
          <Button type="button" variant="outline" :disabled="loading" @click="open = false">
            Batal
          </Button>
          <Button
            type="button"
            :disabled="loading || selectedCount === 0 || missingSupplierCount > 0"
            @click="handleConvert"
          >
            <Spinner v-if="loading" data-icon="inline-start" />
            {{ loading ? 'Membuat PO...' : `Buat ${previewGroups.length} Purchase Order` }}
          </Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
