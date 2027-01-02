<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { watchDebounced } from '@vueuse/core'
import {
  Add01Icon,
  Alert02Icon,
  ArrowDown01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  CancelCircleIcon,
  CheckIcon,
  CheckmarkCircleIcon,
  Delete03Icon,
  Download01Icon,
  Edit01Icon,
  File01Icon,
  Info,
  MoreHorizontalIcon,
  PackageIcon,
  PrinterIcon,
  Upload01Icon,
  WarehouseIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { openBackendPdf } from '@/core/printing/pdf-download'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { DatePicker } from '@/components/ui/date-picker'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group'
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@/components/ui/number-field'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import {
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { useCan } from '@/core/composables/useCan'
import { normalizeError } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { toast } from 'vue-sonner'
import { OPNAME_COUNT_MODE_META, OPNAME_STATUS_META, OPNAME_TYPE_META } from '../../config/stock-opname-columns'
import { WAREHOUSE_ROLE_META } from '../../config/warehouse-stock-columns'
import { stockOpnameService } from '../../services/stock-opname.service'
import type {
  StockOpnameBatchExpiryStatus,
  StockOpnameDetail,
  StockOpnameExpiredAction,
  StockOpnameItem,
  StockOpnameProductOption,
  StockOpnameSaveCountItemPayload,
  StockOpnameUnitOption,
  StockOpnameVarianceReview,
} from '../../types/stock-opname.types'
import StockOpnameImportDialog from './StockOpnameImportDialog.vue'

interface LocalBatchRow {
  id?: number
  stock_batch_id: number | null
  batch_number: string
  expiry_date: string
  days_until_expiry?: number
  expiry_status?: StockOpnameBatchExpiryStatus
  system_quantity: number | null
  counted_quantity: number
  is_new_batch: boolean
  expired_action: StockOpnameExpiredAction
  writeoff_id: number | null
  notes: string
}

interface LocalItemDraft {
  unit_id: number
  counted_unit_quantity: number
  notes: string
  batches: LocalBatchRow[]
  dirty: boolean
  saving: boolean
}

const route = useRoute()
const router = useRouter()
const { can } = useCan()

const opnameId = computed(() => Number(route.params.id))

const opname = ref<StockOpnameDetail | null>(null)
const loadingDetail = ref(true)
const detailError = ref<{ message: string; status?: number } | null>(null)

const items = ref<StockOpnameItem[]>([])
const itemsLoading = ref(false)
const itemsMeta = ref({ current_page: 1, per_page: 25, total: 0, last_page: 1 })

const itemSearch = ref('')
const countStatusFilter = ref<'all' | 'pending' | 'counted' | 'needs_recount'>('all')
const varianceFilter = ref<'all' | 'with_variance' | 'shortage' | 'surplus' | 'matched'>('all')
const expiryFilter = ref<'all' | 'batch_only' | 'has_expired'>('all')

const drafts = reactive<Record<number, LocalItemDraft>>({})
const expandedBatches = reactive<Record<number, boolean>>({})
const highlightedItemId = ref<number | null>(null)

const barcodeInput = ref('')
const barcodeLoading = ref(false)

const showAddProductDialog = ref(false)
const productSearch = ref('')
const productOptions = ref<StockOpnameProductOption[]>([])
const productSearchLoading = ref(false)
const selectedNewVariantIds = ref<number[]>([])
const addingProducts = ref(false)

const showImportDialog = ref(false)

const varianceReview = ref<StockOpnameVarianceReview | null>(null)
const reviewLoading = ref(false)
const reviewTableTab = ref<'variance' | 'all'>('variance')
const reviewAllItemsLoaded = ref(false)
const selectedRecountIds = ref<number[]>([])
const showRecountDialog = ref(false)
const recountNote = ref('')
const recountLoading = ref(false)

const showSubmitDialog = ref(false)
const submitLoading = ref(false)

const showPostDialog = ref(false)
const postFastTrack = ref(false)
const postLoading = ref(false)

const showCancelDialog = ref(false)
const cancelReason = ref('')
const cancelLoading = ref(false)

const actionLoading = ref(false)

const qtyFmt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })
const currencyFmt = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })
const dateFmt = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })

const canCount = computed(() => can('inventory.opname.count') || can('inventory.opname.create'))
const canApprove = computed(() => can('inventory.opname.approve'))
const canCancel = computed(() => can('inventory.opname.cancel') || can('inventory.opname.approve'))

const isCounting = computed(() => opname.value?.status === 'in_progress')
const isReview = computed(() => opname.value?.status === 'in_review')
const isPosted = computed(() => opname.value?.status === 'posted')
const canCancelSession = computed(
  () => Boolean(opname.value && canCancel.value && ['draft', 'in_progress', 'in_review'].includes(opname.value.status)),
)
const hasOverflowActions = computed(
  () => Boolean(opname.value && (isCounting.value || isReview.value || canCancelSession.value)),
)

const dirtyItemsList = computed(() => items.value.filter(i => drafts[i.id]?.dirty))
const dirtyCount = computed(() => dirtyItemsList.value.length)
const countingColSpan = computed(() => (opname.value?.can_see_system_qty ? 7 : 5))
const reviewAllColSpan = computed(
  () => 4 + (isReview.value && canApprove.value ? 1 : 0) + (varianceReview.value?.can_view_cost ? 1 : 0),
)

const EXPIRY_BADGE_META: Record<StockOpnameBatchExpiryStatus, { label: string; className: string }> = {
  expired: { label: 'Kedaluwarsa', className: 'bg-rose-500/15 text-rose-700 border-rose-400/50 dark:text-rose-300' },
  critical: { label: 'Kritis', className: 'bg-amber-500/15 text-amber-700 border-amber-400/50 dark:text-amber-300' },
  warning: { label: 'Segera Expired', className: 'bg-yellow-500/10 text-yellow-700 border-yellow-400/40 dark:text-yellow-300' },
  safe: { label: 'Aman', className: 'bg-emerald-500/10 text-emerald-700 border-emerald-400/40 dark:text-emerald-300' },
}

function initDraftForItem(item: StockOpnameItem) {
  drafts[item.id] = {
    unit_id: item.unit_id,
    counted_unit_quantity: item.counted_unit_quantity ?? 0,
    notes: item.notes ?? '',
    batches: item.batches.map(b => ({
      id: b.id,
      stock_batch_id: b.stock_batch_id,
      batch_number: b.batch_number ?? '',
      expiry_date: b.expiry_date,
      days_until_expiry: b.days_until_expiry,
      expiry_status: b.expiry_status,
      system_quantity: b.system_quantity,
      counted_quantity: b.counted_quantity ?? 0,
      is_new_batch: b.is_new_batch,
      expired_action: b.expired_action ?? 'keep_expired',
      writeoff_id: b.writeoff_id,
      notes: b.notes ?? '',
    })),
    dirty: false,
    saving: false,
  }
  if (item.is_batch_tracked && expandedBatches[item.id] === undefined) {
    expandedBatches[item.id] = item.count_status !== 'counted'
  }
}

function resetAllDirty() {
  dirtyItemsList.value.forEach(initDraftForItem)
}

function getSelectedUnit(item: StockOpnameItem): StockOpnameUnitOption | undefined {
  const draft = drafts[item.id]
  const unitId = draft?.unit_id ?? item.unit_id
  return item.units.find(u => u.unit_id === unitId) ?? item.units[0]
}

function getSystemQtyInSelectedUnit(item: StockOpnameItem): number {
  const sysBase = Number(item.system_quantity ?? 0)
  const conv = getSelectedUnit(item)?.conversion_value || item.conversion_rate || 1
  return Number((sysBase / conv).toFixed(4))
}

function getLiveVarianceBase(item: StockOpnameItem): number | null {
  if (!opname.value?.can_see_system_qty) return null
  const draft = drafts[item.id]
  if (!draft) return null
  if (item.count_status === 'pending' && !draft.dirty) return null

  const sysBase = Number(item.system_quantity ?? 0)
  if (item.is_batch_tracked) {
    return Number((computeBatchCountedTotal(item.id) - sysBase).toFixed(4))
  }
  const conv = getSelectedUnit(item)?.conversion_value || item.conversion_rate || 1
  const countedBase = Number(draft.counted_unit_quantity ?? 0) * conv
  return Number((countedBase - sysBase).toFixed(4))
}

function getBatchRowVariance(batchRow: LocalBatchRow): number | null {
  if (!opname.value?.can_see_system_qty) return null
  const sys = Number(batchRow.system_quantity ?? 0)
  const counted = Number(batchRow.counted_quantity ?? 0)
  return Number((counted - sys).toFixed(4))
}

function rowSequenceNumber(index: number): number {
  return (itemsMeta.value.current_page - 1) * itemsMeta.value.per_page + index + 1
}

async function loadDetail() {
  if (!opnameId.value) return
  loadingDetail.value = true
  detailError.value = null
  try {
    const detail = await stockOpnameService.show(opnameId.value)
    opname.value = detail
    loadingDetail.value = false

    if (detail.status === 'in_progress') {
      void loadItems(1)
    } else if (detail.status === 'in_review' || detail.status === 'posted') {
      reviewAllItemsLoaded.value = false
      void loadVarianceReview()
    }
  } catch (err) {
    const normalized = normalizeError(err)
    detailError.value = { message: normalized.message, status: normalized.status }
  } finally {
    loadingDetail.value = false
  }
}

async function loadItems(page = itemsMeta.value.current_page) {
  if (!opnameId.value) return
  itemsLoading.value = true
  try {
    const res = await stockOpnameService.getItems(opnameId.value, {
      page,
      per_page: itemsMeta.value.per_page,
      search: itemSearch.value.trim() || undefined,
      count_status: isCounting.value ? countStatusFilter.value : 'all',
      variance_filter: varianceFilter.value,
      expiry_filter: isCounting.value ? expiryFilter.value : 'all',
    })
    items.value = res.data
    itemsMeta.value = res.meta
    res.data.forEach(initDraftForItem)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    itemsLoading.value = false
  }
}

async function loadVarianceReview() {
  if (!opnameId.value) return
  if (!canApprove.value && opname.value?.status !== 'posted') return
  reviewLoading.value = true
  try {
    varianceReview.value = await stockOpnameService.getVarianceReview(opnameId.value)
  } catch {
    // Non-blocking
  } finally {
    reviewLoading.value = false
  }
}

async function handleStartSession() {
  if (!opname.value) return
  actionLoading.value = true
  try {
    opname.value = await stockOpnameService.start(opname.value.id)
    toast.success('Sesi Stock Opname dimulai. Snapshot stok & batch siap dihitung.')
    await loadItems(1)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    actionLoading.value = false
  }
}

async function handleBarcodeScan() {
  const code = barcodeInput.value.trim()
  if (!code || !opname.value) return
  barcodeLoading.value = true
  try {
    const res = await stockOpnameService.barcodeLookup(opname.value.id, code, true)
    barcodeInput.value = ''
    highlightedItemId.value = res.item.id
    if (res.added) {
      toast.success(`${res.item.product_name} ditambahkan ke sesi opname.`)
    }
    const existingIdx = items.value.findIndex(i => i.id === res.item.id)
    if (existingIdx >= 0) {
      items.value[existingIdx] = res.item
    } else {
      items.value.unshift(res.item)
    }
    initDraftForItem(res.item)
    expandedBatches[res.item.id] = true
    if (opname.value) {
      opname.value = await stockOpnameService.show(opname.value.id)
    }
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    barcodeLoading.value = false
  }
}

function markDirty(itemId: number) {
  const draft = drafts[itemId]
  if (draft) {
    draft.dirty = true
  }
}

function onUnitChange(item: StockOpnameItem, newUnitId: string) {
  const draft = drafts[item.id]
  if (!draft) return
  draft.unit_id = Number(newUnitId)
  draft.dirty = true
}

async function matchSystemQtyAndSave(item: StockOpnameItem) {
  const draft = drafts[item.id]
  if (!draft || item.is_batch_tracked || !opname.value?.can_see_system_qty) return
  draft.counted_unit_quantity = getSystemQtyInSelectedUnit(item)
  draft.dirty = true
  await saveItemCount(item)
}

function addNewBatchRow(item: StockOpnameItem) {
  const draft = drafts[item.id]
  if (!draft) return
  const today = new Date().toISOString().slice(0, 10)
  draft.batches.push({
    stock_batch_id: null,
    batch_number: '',
    expiry_date: today,
    system_quantity: 0,
    counted_quantity: 0,
    is_new_batch: true,
    expired_action: 'keep_expired',
    writeoff_id: null,
    notes: '',
  })
  draft.dirty = true
  expandedBatches[item.id] = true
}

function removeNewBatchRow(itemId: number, index: number) {
  const draft = drafts[itemId]
  if (!draft) return
  const row = draft.batches[index]
  if (row && row.is_new_batch) {
    draft.batches.splice(index, 1)
    draft.dirty = true
  }
}

function computeBatchCountedTotal(itemId: number): number {
  const draft = drafts[itemId]
  if (!draft) return 0
  return Number(
    draft.batches.reduce((acc, b) => acc + (Number.isFinite(Number(b.counted_quantity)) ? Number(b.counted_quantity) : 0), 0).toFixed(4),
  )
}

function isBatchExpired(expiryDate: string): boolean {
  if (!expiryDate) return false
  const refDate = opname.value?.opname_date ?? new Date().toISOString().slice(0, 10)
  return expiryDate < refDate
}

async function saveItemCount(item: StockOpnameItem) {
  if (!opname.value) return
  const draft = drafts[item.id]
  if (!draft) return

  if (item.is_batch_tracked) {
    if (draft.batches.length === 0) {
      toast.error('Tambahkan minimal 1 baris batch/kedaluwarsa untuk produk ini.')
      return
    }
    const seenDates = new Set<string>()
    for (const b of draft.batches) {
      if (!b.expiry_date) {
        toast.error('Tanggal kedaluwarsa wajib diisi pada setiap baris batch.')
        return
      }
      if (seenDates.has(b.expiry_date)) {
        toast.error(`Tanggal kedaluwarsa ${b.expiry_date} duplikat pada produk ${item.product_name}.`)
        return
      }
      seenDates.add(b.expiry_date)
    }
  }

  const payload: StockOpnameSaveCountItemPayload = item.is_batch_tracked
    ? {
        id: item.id,
        unit_id: draft.unit_id,
        notes: draft.notes.trim() || null,
        batches: draft.batches.map(b => ({
          id: b.id,
          stock_batch_id: b.stock_batch_id,
          batch_number: b.batch_number.trim() || null,
          expiry_date: b.expiry_date,
          counted_quantity: Number(b.counted_quantity ?? 0),
          expired_action: isBatchExpired(b.expiry_date) ? b.expired_action : 'keep_expired',
          notes: b.notes.trim() || null,
        })),
      }
    : {
        id: item.id,
        unit_id: draft.unit_id,
        counted_unit_quantity: Number(draft.counted_unit_quantity ?? 0),
        notes: draft.notes.trim() || null,
      }

  draft.saving = true
  try {
    const res = await stockOpnameService.saveCounts(opname.value.id, [payload])
    const updated = res.items[0]
    if (updated) {
      const idx = items.value.findIndex(i => i.id === item.id)
      if (idx >= 0) items.value[idx] = updated
      initDraftForItem(updated)
    }
    opname.value = res.opname
    toast.success(`Hitungan ${item.product_name} tersimpan.`)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    const activeDraft = drafts[item.id]
    if (activeDraft) activeDraft.saving = false
  }
}

async function saveAllDirtyRows() {
  if (!opname.value) return
  const dirtyItems = dirtyItemsList.value
  if (dirtyItems.length === 0) return

  const payloads: StockOpnameSaveCountItemPayload[] = []
  for (const item of dirtyItems) {
    const draft = drafts[item.id]
    if (!draft) continue
    if (item.is_batch_tracked) {
      if (draft.batches.length === 0) {
        toast.error(`Produk ${item.product_name} wajib memiliki minimal 1 batch.`)
        return
      }
      payloads.push({
        id: item.id,
        unit_id: draft.unit_id,
        notes: draft.notes.trim() || null,
        batches: draft.batches.map(b => ({
          id: b.id,
          stock_batch_id: b.stock_batch_id,
          batch_number: b.batch_number.trim() || null,
          expiry_date: b.expiry_date,
          counted_quantity: Number(b.counted_quantity ?? 0),
          expired_action: isBatchExpired(b.expiry_date) ? b.expired_action : 'keep_expired',
          notes: b.notes.trim() || null,
        })),
      })
    } else {
      payloads.push({
        id: item.id,
        unit_id: draft.unit_id,
        counted_unit_quantity: Number(draft.counted_unit_quantity ?? 0),
        notes: draft.notes.trim() || null,
      })
    }
  }

  actionLoading.value = true
  try {
    const res = await stockOpnameService.saveCounts(opname.value.id, payloads)
    res.items.forEach((updated) => {
      const idx = items.value.findIndex(i => i.id === updated.id)
      if (idx >= 0) items.value[idx] = updated
      initDraftForItem(updated)
    })
    opname.value = res.opname
    toast.success(`${res.saved_count} item berhasil disimpan.`)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    actionLoading.value = false
  }
}

async function openAddProductModal() {
  showAddProductDialog.value = true
  selectedNewVariantIds.value = []
  productSearch.value = ''
  await fetchAddableProducts()
}

async function fetchAddableProducts() {
  if (!opname.value) return
  productSearchLoading.value = true
  try {
    productOptions.value = await stockOpnameService.searchProductOptions(opname.value.warehouse_id, productSearch.value, 25)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    productSearchLoading.value = false
  }
}

function toggleNewVariant(variantId: number, checked: boolean | 'indeterminate') {
  if (checked === true) {
    if (!selectedNewVariantIds.value.includes(variantId)) selectedNewVariantIds.value.push(variantId)
  } else {
    selectedNewVariantIds.value = selectedNewVariantIds.value.filter(id => id !== variantId)
  }
}

async function handleAddSelectedProducts() {
  if (!opname.value || selectedNewVariantIds.value.length === 0) return
  addingProducts.value = true
  try {
    const res = await stockOpnameService.addItems(opname.value.id, selectedNewVariantIds.value)
    toast.success(`${res.added_count} produk ditambahkan ke daftar hitung.`)
    showAddProductDialog.value = false
    await Promise.all([loadItems(1), loadDetail()])
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    addingProducts.value = false
  }
}

async function handleSubmitReview(mode: 'strict' | 'zero' | 'skip') {
  if (!opname.value) return
  submitLoading.value = true
  try {
    opname.value = await stockOpnameService.submit(opname.value.id, {
      treat_uncounted_as_zero: mode === 'zero',
      skip_uncounted: mode === 'skip',
    })
    showSubmitDialog.value = false
    reviewTableTab.value = 'variance'
    reviewAllItemsLoaded.value = false
    toast.success('Hasil hitung berhasil diajukan untuk review supervisor.')
    await loadVarianceReview()
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    submitLoading.value = false
  }
}

function toggleRecountItem(itemId: number, checked: boolean | 'indeterminate') {
  if (checked === true) {
    if (!selectedRecountIds.value.includes(itemId)) selectedRecountIds.value.push(itemId)
  } else {
    selectedRecountIds.value = selectedRecountIds.value.filter(id => id !== itemId)
  }
}

async function handleConfirmRecount() {
  if (!opname.value || selectedRecountIds.value.length === 0 || !recountNote.value.trim()) {
    toast.error('Pilih item dan isi catatan hitung ulang.')
    return
  }
  recountLoading.value = true
  try {
    opname.value = await stockOpnameService.requestRecount(
      opname.value.id,
      selectedRecountIds.value,
      recountNote.value.trim(),
    )
    showRecountDialog.value = false
    selectedRecountIds.value = []
    recountNote.value = ''
    toast.success('Permintaan hitung ulang dikirim ke sesi hitung.')
    await loadItems(1)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    recountLoading.value = false
  }
}

async function openPostConfirm(fastTrack = false) {
  postFastTrack.value = fastTrack
  if (fastTrack && opname.value && !varianceReview.value) {
    await loadVarianceReview()
  }
  showPostDialog.value = true
}

async function handleConfirmPost() {
  if (!opname.value) return
  postLoading.value = true
  try {
    opname.value = await stockOpnameService.post(opname.value.id, postFastTrack.value)
    showPostDialog.value = false
    toast.success('Stock Opname berhasil diposting permanen ke buku besar stok.')
    await Promise.all([loadItems(1), loadVarianceReview()])
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    postLoading.value = false
  }
}

async function handleConfirmCancel() {
  if (!opname.value || !cancelReason.value.trim()) {
    toast.error('Alasan pembatalan wajib diisi.')
    return
  }
  cancelLoading.value = true
  try {
    opname.value = await stockOpnameService.cancel(opname.value.id, cancelReason.value.trim())
    showCancelDialog.value = false
    toast.success('Sesi Stock Opname berhasil dibatalkan.')
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    cancelLoading.value = false
  }
}

async function handleImported(updatedOpname: StockOpnameDetail) {
  opname.value = updatedOpname
  await loadItems(1)
}

watchDebounced(itemSearch, () => {
  if (isCounting.value || ((isReview.value || isPosted.value) && reviewTableTab.value === 'all')) {
    void loadItems(1)
  }
}, { debounce: 300 })

watchDebounced(productSearch, () => {
  if (showAddProductDialog.value) {
    void fetchAddableProducts()
  }
}, { debounce: 300 })

watch([countStatusFilter, varianceFilter, expiryFilter], () => {
  if (isCounting.value || ((isReview.value || isPosted.value) && reviewTableTab.value === 'all')) {
    void loadItems(1)
  }
})

watch(reviewTableTab, (tab) => {
  if (tab === 'all' && (isReview.value || isPosted.value) && !reviewAllItemsLoaded.value) {
    reviewAllItemsLoaded.value = true
    void loadItems(1)
  }
})

watch(() => route.params.id, () => {
  varianceReview.value = null
  reviewTableTab.value = 'variance'
  reviewAllItemsLoaded.value = false
  selectedRecountIds.value = []
  void loadDetail()
})

onMounted(() => {
  void loadDetail()
})
</script>

<template>
  <TooltipProvider>
    <div class="flex flex-col gap-4">
      <!-- Semantic Workspace Loading Skeleton -->
      <div
        v-if="loadingDetail"
        class="flex flex-col gap-4"
        aria-busy="true"
        aria-label="Memuat lembar kerja stock opname"
      >
        <!-- Skeleton Page Header -->
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div class="flex min-w-0 items-center gap-3">
            <Skeleton class="size-9 shrink-0 rounded-lg" />
            <div class="flex flex-col gap-1.5">
              <div class="flex items-center gap-2">
                <Skeleton class="h-6 w-44" />
                <Skeleton class="h-5 w-24 rounded-full" />
              </div>
              <Skeleton class="h-3.5 w-56" />
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2 pl-12 sm:pl-0">
            <Skeleton class="h-8 w-32 rounded-md" />
            <Skeleton class="h-8 w-36 rounded-md" />
            <Skeleton class="size-8 rounded-md" />
          </div>
        </div>

        <!-- Skeleton Session Overview Card -->
        <Card class="gap-0 overflow-hidden py-0 shadow-xs">
          <div class="grid grid-cols-2 divide-y sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div v-for="idx in 4" :key="idx" class="flex flex-col gap-1.5 px-4 py-3">
              <Skeleton class="h-3 w-20" />
              <Skeleton class="h-4 w-32" />
            </div>
          </div>
          <div class="flex flex-col gap-2 border-t bg-muted/15 px-4 py-3">
            <div class="flex items-center justify-between gap-2">
              <Skeleton class="h-3.5 w-52" />
              <Skeleton class="h-4 w-10" />
            </div>
            <Skeleton class="h-1.5 w-full rounded-full" />
          </div>
        </Card>

        <!-- Skeleton Unified Worksheet Card -->
        <Card class="gap-0 overflow-hidden py-0 shadow-xs">
          <div class="flex flex-col gap-2.5 border-b bg-muted/20 p-3">
            <div class="flex flex-wrap items-center gap-2">
              <Skeleton class="h-8 w-full rounded-md sm:w-64" />
              <Skeleton class="h-8 min-w-48 flex-1 rounded-md" />
              <Skeleton class="h-8 w-32 rounded-md" />
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <Skeleton class="h-8 w-72 rounded-md" />
              <Skeleton class="h-8 w-44 rounded-md" />
            </div>
          </div>

          <Table>
            <TableHeader class="bg-muted/30">
              <TableRow>
                <TableHead class="w-12"><Skeleton class="mx-auto h-3.5 w-5" /></TableHead>
                <TableHead><Skeleton class="h-3.5 w-28" /></TableHead>
                <TableHead class="w-32"><Skeleton class="h-3.5 w-16" /></TableHead>
                <TableHead class="w-28"><Skeleton class="ml-auto h-3.5 w-20" /></TableHead>
                <TableHead class="w-48"><Skeleton class="h-3.5 w-20" /></TableHead>
                <TableHead class="w-28"><Skeleton class="ml-auto h-3.5 w-14" /></TableHead>
                <TableHead class="w-36"><Skeleton class="ml-auto h-3.5 w-20" /></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow v-for="row in 6" :key="row">
                <TableCell><Skeleton class="mx-auto size-4" /></TableCell>
                <TableCell>
                  <div class="flex flex-col gap-1.5">
                    <Skeleton class="h-4 w-48" />
                    <Skeleton class="h-3 w-28" />
                  </div>
                </TableCell>
                <TableCell><Skeleton class="h-8 w-24 rounded-md" /></TableCell>
                <TableCell><Skeleton class="ml-auto h-4 w-16" /></TableCell>
                <TableCell><Skeleton class="h-8 w-44 rounded-md" /></TableCell>
                <TableCell><Skeleton class="ml-auto h-5 w-16 rounded-full" /></TableCell>
                <TableCell><Skeleton class="ml-auto h-8 w-28 rounded-md" /></TableCell>
              </TableRow>
            </TableBody>
          </Table>

          <div class="flex items-center justify-between border-t bg-muted/20 px-4 py-2.5">
            <Skeleton class="h-3.5 w-44" />
            <div class="flex items-center gap-2">
              <Skeleton class="h-8 w-24 rounded-md" />
              <Skeleton class="h-8 w-24 rounded-md" />
            </div>
          </div>
        </Card>
      </div>

      <!-- Error / Permission / Module State -->
      <Alert v-else-if="detailError" variant="destructive">
        <HugeiconsIcon :icon="Alert02Icon" class="size-4" />
        <AlertTitle>
          {{ detailError.status === 403 ? 'Akses Ditolak' : 'Gagal Memuat Sesi Opname' }}
        </AlertTitle>
        <AlertDescription class="flex flex-wrap items-center justify-between gap-3">
          <span>{{ detailError.message }}</span>
          <div class="flex gap-2">
            <Button type="button" size="sm" variant="outline" @click="router.push({ name: 'inventory.stock-opnames.index' })">
              Kembali ke Daftar
            </Button>
            <Button type="button" size="sm" variant="outline" @click="loadDetail">Coba Lagi</Button>
          </div>
        </AlertDescription>
      </Alert>

      <template v-else-if="opname">
        <!-- Clean Page Header -->
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div class="flex min-w-0 items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="icon"
              class="size-9 shrink-0 rounded-lg shadow-2xs"
              aria-label="Kembali ke daftar stock opname"
              @click="router.push({ name: 'inventory.stock-opnames.index' })"
            >
              <HugeiconsIcon :icon="ArrowLeft01Icon" class="size-4" />
            </Button>

            <div class="flex min-w-0 flex-col gap-0.5">
              <div class="flex flex-wrap items-center gap-2">
                <h1 class="truncate text-xl font-semibold tracking-tight tabular-nums">
                  {{ opname.document_number }}
                </h1>
                <Badge variant="outline" :class="OPNAME_STATUS_META[opname.status]?.className">
                  {{ OPNAME_STATUS_META[opname.status]?.label ?? opname.status }}
                </Badge>
              </div>

              <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                <span class="inline-flex items-center gap-1.5">
                  <HugeiconsIcon :icon="WarehouseIcon" class="size-3.5 shrink-0" />
                  <span class="font-medium text-foreground/85">{{ opname.warehouse_name }}</span>
                </span>
                <span class="text-border">·</span>
                <span>{{ WAREHOUSE_ROLE_META[opname.warehouse_role]?.shortLabel }}</span>
                <template v-if="opname.branch_name">
                  <span class="text-border">·</span>
                  <span>{{ opname.branch_name }}</span>
                </template>
              </div>
            </div>
          </div>

          <!-- Context Action Hierarchy -->
          <div class="flex flex-wrap items-center gap-2 pl-12 sm:pl-0">
            <Button
              v-if="opname.status === 'draft' && canCount"
              type="button"
              size="sm"
              :disabled="actionLoading"
              @click="handleStartSession"
            >
              <Spinner v-if="actionLoading" data-icon="inline-start" />
              Mulai Hitung &amp; Ambil Snapshot
            </Button>

            <template v-if="isCounting">
              <Button
                v-if="canCount"
                type="button"
                size="sm"
                :variant="opname.can_fast_track_post ? 'outline' : 'default'"
                @click="showSubmitDialog = true"
              >
                Ajukan Review
              </Button>
              <Button
                v-if="opname.can_fast_track_post"
                type="button"
                size="sm"
                class="bg-emerald-600 text-white hover:bg-emerald-700"
                @click="openPostConfirm(true)"
              >
                Fast-Track Posting
              </Button>
            </template>

            <template v-if="isReview">
              <Button
                v-if="canApprove && selectedRecountIds.length > 0"
                type="button"
                variant="outline"
                size="sm"
                class="border-amber-400/70 text-amber-700 hover:bg-amber-500/10 dark:text-amber-400"
                @click="showRecountDialog = true"
              >
                Minta Recount ({{ selectedRecountIds.length }})
              </Button>
              <Button
                v-if="canApprove"
                type="button"
                size="sm"
                class="bg-emerald-600 text-white hover:bg-emerald-700"
                @click="openPostConfirm(false)"
              >
                <HugeiconsIcon :icon="CheckmarkCircleIcon" data-icon="inline-start" />
                Posting Permanen
              </Button>
            </template>

            <Button
              v-if="opname"
              type="button"
              variant="outline"
              size="sm"
              @click="openBackendPdf(`/stock-opnames/${opname.id}/pdf`, { filename: `${opname.document_number}.pdf` })"
            >
              <HugeiconsIcon :icon="PrinterIcon" data-icon="inline-start" />
              Cetak PDF
            </Button>

            <Button
              v-if="isPosted"
              type="button"
              variant="outline"
              size="sm"
              @click="stockOpnameService.exportVarianceCsv(opname.id, opname.document_number)"
            >
              <HugeiconsIcon :icon="Download01Icon" data-icon="inline-start" />
              Unduh Berita Acara CSV
            </Button>

            <DropdownMenu v-if="hasOverflowActions">
              <DropdownMenuTrigger as-child>
                <Button type="button" variant="outline" size="icon" class="size-8 shrink-0">
                  <HugeiconsIcon :icon="MoreHorizontalIcon" class="size-4" />
                  <span class="sr-only">Aksi lainnya</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" class="w-52">
                <DropdownMenuGroup v-if="isCounting || isReview">
                  <DropdownMenuItem
                    v-if="isCounting"
                    @select="stockOpnameService.exportWorksheetCsv(opname.id, opname.document_number)"
                  >
                    <HugeiconsIcon :icon="Download01Icon" />
                    Export Excel Lembar Kerja (.xlsx)
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    v-if="isCounting && canCount"
                    @select="showImportDialog = true"
                  >
                    <HugeiconsIcon :icon="Upload01Icon" />
                    Import Lembar Kerja (Excel / CSV)
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    v-if="isReview"
                    @select="stockOpnameService.exportVarianceCsv(opname.id, opname.document_number)"
                  >
                    <HugeiconsIcon :icon="Download01Icon" />
                    Export CSV Selisih
                  </DropdownMenuItem>
                </DropdownMenuGroup>

                <DropdownMenuSeparator v-if="(isCounting || isReview) && canCancelSession" />

                <DropdownMenuGroup v-if="canCancelSession">
                  <DropdownMenuItem
                    class="text-destructive focus:text-destructive"
                    @select="showCancelDialog = true"
                  >
                    <HugeiconsIcon :icon="CancelCircleIcon" />
                    Batalkan Sesi
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <!-- Unified Session Overview Card -->
        <Card class="gap-0 overflow-hidden py-0 shadow-xs">
          <!-- Band 1: Sibling Switcher (Etalase vs Gudang dalam 1 Paket Cabang) -->
          <div
            v-if="opname.sibling_opnames.length > 1"
            class="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/30 px-4 py-2.5 text-xs"
          >
            <div class="flex items-center gap-1.5 text-muted-foreground">
              <span>Paket Cabang</span>
              <span class="font-medium text-foreground tabular-nums">{{ opname.session_group_code }}</span>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <Button
                v-for="sib in opname.sibling_opnames"
                :key="sib.id"
                type="button"
                size="sm"
                :variant="sib.id === opname.id ? 'default' : 'outline'"
                class="h-7 gap-1.5 text-xs"
                @click="router.push({ name: 'inventory.stock-opnames.workspace', params: { id: sib.id } })"
              >
                <HugeiconsIcon :icon="WarehouseIcon" data-icon="inline-start" />
                <span>{{ sib.warehouse_name }}</span>
                <Badge
                  variant="secondary"
                  :class="cn('px-1.5 py-0 text-[10px]', sib.id === opname.id && 'bg-primary-foreground/15 text-primary-foreground')"
                >
                  {{ sib.is_system_outlet ? 'Etalase' : 'Gudang' }}
                </Badge>
              </Button>
            </div>
          </div>

          <!-- Band 2: 4-Column Metadata Strip -->
          <div class="grid grid-cols-2 divide-y sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div class="flex flex-col gap-0.5 px-4 py-3">
              <span class="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Tanggal &amp; Tipe
              </span>
              <div class="flex flex-wrap items-center gap-1.5 text-xs font-medium text-foreground tabular-nums">
                <span>{{ dateFmt.format(new Date(opname.opname_date)) }}</span>
                <span class="text-muted-foreground">· {{ OPNAME_TYPE_META[opname.opname_type]?.label }}</span>
              </div>
            </div>

            <div class="flex flex-col gap-0.5 px-4 py-3">
              <span class="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Mode Hitung
              </span>
              <div class="flex flex-wrap items-center gap-1.5 text-xs font-medium text-foreground">
                <span>{{ OPNAME_COUNT_MODE_META[opname.count_mode]?.label }}</span>
                <span
                  v-if="opname.count_mode === 'blind' && isCounting"
                  class="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary"
                >
                  Saldo tersembunyi
                </span>
              </div>
            </div>

            <div class="flex flex-col gap-0.5 px-4 py-3">
              <span class="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Rekonsiliasi
              </span>
              <span class="text-xs font-medium text-foreground">
                {{ opname.reconciliation_mode === 'delta_from_count_time' ? 'Toko Buka (Cut-Off Delta)' : 'Tutup Toko (Absolut)' }}
              </span>
            </div>

            <div class="flex flex-col gap-0.5 px-4 py-3">
              <span class="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Penanggung Jawab
              </span>
              <span class="truncate text-xs font-medium text-foreground">
                {{ opname.assigned_to_name || 'Semua Petugas' }}
              </span>
            </div>
          </div>

          <!-- Band 3: Refined Progress Strip -->
          <div
            v-if="opname.status !== 'draft'"
            class="flex flex-col gap-2 border-t bg-muted/15 px-4 py-3"
          >
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div class="flex flex-wrap items-center gap-2 tabular-nums">
                <span class="text-muted-foreground">Progres Hitung</span>
                <span class="font-semibold text-foreground">
                  {{ opname.progress.counted_items }} / {{ opname.progress.total_items }} produk
                </span>
                <span v-if="opname.progress.batch_tracked_items > 0" class="text-muted-foreground">
                  · {{ opname.progress.batch_tracked_items }} ber-batch
                </span>
                <Badge
                  v-if="opname.progress.recount_items > 0"
                  variant="outline"
                  class="border-amber-400/60 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                >
                  {{ opname.progress.recount_items }} perlu recount
                </Badge>
              </div>
              <span
                :class="cn(
                  'text-sm font-semibold tabular-nums',
                  opname.progress.percent >= 100 ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground',
                )"
              >
                {{ opname.progress.percent }}%
              </span>
            </div>
            <div class="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                :class="cn(
                  'h-full rounded-full transition-all',
                  opname.progress.percent >= 100 ? 'bg-emerald-500' : 'bg-primary',
                )"
                :style="{ width: `${opname.progress.percent}%` }"
              />
            </div>
          </div>
        </Card>

        <!-- Draft Notice -->
        <Card v-if="opname.status === 'draft'">
          <CardContent class="flex flex-col items-center gap-3 py-10 text-center">
            <HugeiconsIcon :icon="File01Icon" class="size-10 text-primary" />
            <div class="flex flex-col gap-1">
              <h2 class="text-base font-semibold">Sesi Masih Berstatus Draft</h2>
              <p class="max-w-lg text-sm text-muted-foreground">
                Klik tombol <span class="font-medium text-foreground">Mulai Hitung &amp; Ambil Snapshot</span> untuk membekukan daftar produk &amp; batch pada lokasi <span class="font-medium text-foreground">{{ opname.warehouse_name }}</span>.
              </p>
            </div>
            <Button v-if="canCount" type="button" :disabled="actionLoading" @click="handleStartSession">
              <Spinner v-if="actionLoading" data-icon="inline-start" />
              Mulai Hitung Sekarang
            </Button>
          </CardContent>
        </Card>

        <!-- Cancelled Notice -->
        <Alert v-else-if="opname.status === 'cancelled'" variant="destructive">
          <HugeiconsIcon :icon="CancelCircleIcon" class="size-4" />
          <AlertTitle>Sesi Stock Opname Dibatalkan</AlertTitle>
          <AlertDescription>Alasan: {{ opname.cancel_reason || 'Tidak ada catatan.' }}</AlertDescription>
        </Alert>

        <!-- Counting Workspace (in_progress) -->
        <Card v-if="isCounting" class="gap-0 overflow-hidden py-0 shadow-xs">
          <!-- Counting Toolbar Section (Pinned above scrollable table) -->
          <div class="flex shrink-0 flex-col gap-3 border-b bg-card px-4 py-3.5">
            <div class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <form class="flex-1 lg:max-w-md" @submit.prevent="handleBarcodeScan">
                <InputGroup>
                  <InputGroupInput
                    v-model="barcodeInput"
                    placeholder="Scan barcode atau ketik SKU lalu tekan Enter..."
                    :disabled="barcodeLoading || !canCount"
                  />
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton
                      type="submit"
                      variant="secondary"
                      size="sm"
                      :disabled="barcodeLoading || !barcodeInput.trim() || !canCount"
                    >
                      <Spinner v-if="barcodeLoading" class="size-3.5" />
                      <span v-else>Scan / Cari</span>
                    </InputGroupButton>
                  </InputGroupAddon>
                </InputGroup>
              </form>

              <div class="flex flex-wrap items-center gap-2">
                <Input
                  v-model="itemSearch"
                  placeholder="Filter nama / SKU..."
                  class="h-9 w-48"
                />
                <Select v-model="expiryFilter">
                  <SelectTrigger class="h-9 w-[175px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="all">Semua Produk</SelectItem>
                      <SelectItem value="batch_only">Ber-Batch / Expired</SelectItem>
                      <SelectItem value="has_expired">Ada Batch Kedaluwarsa</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
                <Button
                  v-if="canCount"
                  type="button"
                  variant="outline"
                  size="sm"
                  class="h-9"
                  @click="openAddProductModal"
                >
                  <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" />
                  Tambah Produk Temuan
                </Button>
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
              <Tabs v-model="countStatusFilter">
                <TabsList>
                  <TabsTrigger value="all">Semua ({{ opname.progress.total_items }})</TabsTrigger>
                  <TabsTrigger value="pending">Belum Dihitung ({{ opname.progress.pending_items }})</TabsTrigger>
                  <TabsTrigger value="needs_recount">Perlu Recount ({{ opname.progress.recount_items }})</TabsTrigger>
                  <TabsTrigger value="counted">Sudah Dihitung ({{ opname.progress.counted_items }})</TabsTrigger>
                </TabsList>
              </Tabs>

              <div v-if="dirtyCount > 0 && canCount" class="flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-1.5">
                <span class="text-xs font-medium text-primary tabular-nums">
                  {{ dirtyCount }} baris belum disimpan
                </span>
                <Button type="button" variant="ghost" size="sm" class="h-7 text-xs" :disabled="actionLoading" @click="resetAllDirty">
                  Reset
                </Button>
                <Button type="button" size="sm" class="h-7 text-xs" :disabled="actionLoading" @click="saveAllDirtyRows">
                  <Spinner v-if="actionLoading" data-icon="inline-start" />
                  Simpan Semua ({{ dirtyCount }})
                </Button>
              </div>
            </div>
          </div>

          <!-- Clean Modern Counting Table (Scrollable Viewport with Sticky Header) -->
          <div class="min-h-0 [&_[data-slot=table-container]]:max-h-[calc(100dvh-21rem)] [&_[data-slot=table-container]]:min-h-[280px] [&_[data-slot=table-container]]:overflow-auto">
              <Table>
                <TableHeader class="sticky top-0 z-10 bg-muted/95 backdrop-blur-xs shadow-[inset_0_-1px_0_0_var(--border)]">
                  <TableRow>
                    <TableHead class="w-12 text-center">#</TableHead>
                    <TableHead class="min-w-[260px]">Produk &amp; SKU</TableHead>
                    <TableHead class="w-36">Satuan</TableHead>
                    <TableHead v-if="opname.can_see_system_qty" class="w-32 text-right">Stok Sistem</TableHead>
                    <TableHead class="min-w-[235px]">Hitung Fisik</TableHead>
                    <TableHead v-if="opname.can_see_system_qty" class="w-32 text-right">Selisih</TableHead>
                    <TableHead class="w-48 text-right">Status &amp; Aksi</TableHead>
                  </TableRow>
                </TableHeader>

                <!-- Skeleton Loading State -->
                <TableBody v-if="itemsLoading">
                  <TableRow v-for="n in 6" :key="`skel-${n}`">
                    <TableCell><Skeleton class="mx-auto size-5" /></TableCell>
                    <TableCell>
                      <div class="flex flex-col gap-1.5">
                        <Skeleton class="h-4 w-48" />
                        <Skeleton class="h-3 w-28" />
                      </div>
                    </TableCell>
                    <TableCell><Skeleton class="h-8 w-24" /></TableCell>
                    <TableCell v-if="opname.can_see_system_qty"><Skeleton class="ml-auto h-4 w-16" /></TableCell>
                    <TableCell><Skeleton class="h-8 w-44" /></TableCell>
                    <TableCell v-if="opname.can_see_system_qty"><Skeleton class="ml-auto h-5 w-16" /></TableCell>
                    <TableCell><Skeleton class="ml-auto h-8 w-32" /></TableCell>
                  </TableRow>
                </TableBody>

                <!-- Empty State -->
                <TableBody v-else-if="items.length === 0">
                  <TableEmpty :colspan="countingColSpan">
                    <div class="flex flex-col items-center gap-2 text-center">
                      <HugeiconsIcon :icon="PackageIcon" class="size-9 text-muted-foreground" />
                      <p class="text-sm font-medium">Tidak ada item pada filter ini</p>
                      <p class="text-xs text-muted-foreground">Scan barcode atau tambah produk temuan bila ada barang fisik di lokasi ini.</p>
                    </div>
                  </TableEmpty>
                </TableBody>

                <!-- Items & Nested Batch Sub-Tables -->
                <TableBody v-else>
                  <template v-for="(item, idx) in items" :key="item.id">
                    <TableRow
                      :class="cn(
                        'transition-colors',
                        highlightedItemId === item.id && 'bg-primary/5',
                        item.count_status === 'needs_recount' && 'bg-amber-500/5',
                        drafts[item.id]?.dirty && 'bg-primary/[0.03]',
                      )"
                    >
                      <!-- # / Expand Trigger -->
                      <TableCell class="text-center align-middle">
                        <Button
                          v-if="item.is_batch_tracked"
                          type="button"
                          variant="ghost"
                          size="icon"
                          class="size-7"
                          :title="expandedBatches[item.id] ? 'Tutup rincian batch' : 'Lihat rincian batch'"
                          @click="expandedBatches[item.id] = !expandedBatches[item.id]"
                        >
                          <HugeiconsIcon :icon="expandedBatches[item.id] ? ArrowDown01Icon : ArrowRight01Icon" class="size-4" />
                        </Button>
                        <span v-else class="text-xs text-muted-foreground tabular-nums">{{ rowSequenceNumber(idx) }}</span>
                      </TableCell>

                      <!-- Produk & SKU -->
                      <TableCell class="align-middle">
                        <div class="flex flex-col gap-1">
                          <div class="flex flex-wrap items-center gap-1.5">
                            <span class="font-medium text-foreground">{{ item.product_name }}</span>
                            <span v-if="item.variant_name" class="text-xs text-muted-foreground">· {{ item.variant_name }}</span>
                            <Badge variant="outline" class="px-1.5 py-0 text-[11px] tabular-nums">{{ item.sku }}</Badge>
                            <Badge v-if="item.is_batch_tracked" variant="secondary" class="px-1.5 py-0 text-[10px]">
                              Batch &amp; Expired ({{ drafts[item.id]?.batches.length ?? item.batches.length }})
                            </Badge>
                          </div>

                          <p v-if="item.recount_note" class="text-xs font-medium text-amber-700">
                            Instruksi Recount: {{ item.recount_note }}
                          </p>
                          <p v-if="item.has_batch_drift && opname.can_see_system_qty" class="text-xs text-destructive tabular-nums">
                            Selisih batch lama (unbatched): {{ qtyFmt.format(item.unbatched_system_quantity ?? 0) }} {{ item.unit_code }}. Hitung per batch untuk sinkronisasi.
                          </p>
                        </div>
                      </TableCell>

                      <!-- Satuan -->
                      <TableCell class="align-middle">
                        <div v-if="!item.is_batch_tracked && item.units.length > 1 && drafts[item.id]" class="flex flex-col gap-0.5">
                          <Select
                            :model-value="String(drafts[item.id]!.unit_id)"
                            :disabled="!canCount"
                            @update:model-value="(v) => onUnitChange(item, String(v))"
                          >
                            <SelectTrigger class="h-8 w-28 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                <SelectItem v-for="u in item.units" :key="u.unit_id" :value="String(u.unit_id)">
                                  {{ u.unit_code || u.unit_name }}
                                </SelectItem>
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                          <span
                            v-if="getSelectedUnit(item) && !getSelectedUnit(item)!.is_base"
                            class="text-[10px] text-muted-foreground tabular-nums"
                          >
                            1 = {{ qtyFmt.format(getSelectedUnit(item)!.conversion_value) }} {{ item.unit_code }}
                          </span>
                        </div>
                        <Badge v-else variant="outline" class="font-normal">
                          {{ item.unit_code || item.unit_name }}
                        </Badge>
                      </TableCell>

                      <!-- Stok Sistem -->
                      <TableCell v-if="opname.can_see_system_qty" class="text-right align-middle tabular-nums">
                        <span class="font-medium text-foreground">
                          {{ qtyFmt.format(item.is_batch_tracked ? (item.system_quantity ?? 0) : getSystemQtyInSelectedUnit(item)) }}
                        </span>
                        <span class="ml-1 text-xs text-muted-foreground">
                          {{ item.is_batch_tracked ? item.unit_code : (getSelectedUnit(item)?.unit_code || item.unit_code) }}
                        </span>
                      </TableCell>

                      <!-- Hitung Fisik -->
                      <TableCell class="align-middle">
                        <div v-if="!item.is_batch_tracked && drafts[item.id]" class="flex items-center gap-1.5">
                          <NumberField
                            :model-value="drafts[item.id]!.counted_unit_quantity"
                            :min="0"
                            :step="1"
                            :disabled="!canCount"
                            :format-options="{ maximumFractionDigits: 4 }"
                            class="w-36"
                            @update:model-value="(v) => { drafts[item.id]!.counted_unit_quantity = Number(v ?? 0); markDirty(item.id) }"
                          >
                            <NumberFieldContent>
                              <NumberFieldDecrement />
                              <NumberFieldInput class="h-8 text-sm tabular-nums" @keydown.enter.prevent="saveItemCount(item)" />
                              <NumberFieldIncrement />
                            </NumberFieldContent>
                          </NumberField>

                          <Tooltip v-if="canCount && opname.can_see_system_qty">
                            <TooltipTrigger as-child>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                class="size-8 shrink-0 text-muted-foreground hover:text-primary"
                                :disabled="drafts[item.id]!.saving"
                                @click="matchSystemQtyAndSave(item)"
                              >
                                <HugeiconsIcon :icon="CheckIcon" class="size-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Samakan dengan stok sistem &amp; simpan</TooltipContent>
                          </Tooltip>
                        </div>

                        <div v-else-if="drafts[item.id]" class="flex items-center gap-2">
                          <span class="text-sm font-semibold tabular-nums">
                            {{ qtyFmt.format(computeBatchCountedTotal(item.id)) }} {{ item.unit_code }}
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            class="h-7 text-xs"
                            @click="expandedBatches[item.id] = !expandedBatches[item.id]"
                          >
                            {{ expandedBatches[item.id] ? 'Tutup Batch' : `Atur Batch (${drafts[item.id]!.batches.length})` }}
                          </Button>
                        </div>
                      </TableCell>

                      <!-- Selisih -->
                      <TableCell v-if="opname.can_see_system_qty" class="text-right align-middle tabular-nums">
                        <template v-if="getLiveVarianceBase(item) !== null">
                          <Badge
                            v-if="getLiveVarianceBase(item) === 0"
                            variant="outline"
                            class="border-emerald-300/60 bg-emerald-500/10 text-emerald-700"
                          >
                            Cocok
                          </Badge>
                          <Badge
                            v-else
                            variant="outline"
                            :class="cn(
                              'tabular-nums',
                              (getLiveVarianceBase(item) ?? 0) < 0
                                ? 'border-rose-300/60 bg-rose-500/10 text-rose-700'
                                : 'border-emerald-300/60 bg-emerald-500/10 text-emerald-700',
                            )"
                          >
                            {{ (getLiveVarianceBase(item) ?? 0) > 0 ? '+' : '' }}{{ qtyFmt.format(getLiveVarianceBase(item) ?? 0) }} {{ item.unit_code }}
                          </Badge>
                        </template>
                        <span v-else class="text-xs text-muted-foreground">—</span>
                      </TableCell>

                      <!-- Status & Aksi -->
                      <TableCell class="text-right align-middle">
                        <div v-if="drafts[item.id]" class="flex items-center justify-end gap-1.5">
                          <Badge
                            v-if="item.count_status === 'needs_recount'"
                            variant="outline"
                            class="border-amber-400/60 bg-amber-500/15 text-[10px] text-amber-700"
                          >
                            Recount
                          </Badge>
                          <Badge
                            v-else-if="item.count_status === 'pending' && !drafts[item.id]!.dirty"
                            variant="outline"
                            class="text-[10px] text-muted-foreground"
                          >
                            Pending
                          </Badge>

                          <!-- Row Note Popover -->
                          <Popover v-if="canCount">
                            <PopoverTrigger as-child>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                class="relative size-8"
                                :title="drafts[item.id]!.notes ? `Catatan: ${drafts[item.id]!.notes}` : 'Tambah catatan baris'"
                              >
                                <HugeiconsIcon :icon="Edit01Icon" class="size-4 text-muted-foreground" />
                                <span
                                  v-if="drafts[item.id]!.notes.trim()"
                                  class="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-primary"
                                />
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent align="end" class="w-72">
                              <div class="flex flex-col gap-2">
                                <p class="text-xs font-semibold">Catatan Item ({{ item.sku }})</p>
                                <Textarea
                                  v-model="drafts[item.id]!.notes"
                                  rows="2"
                                  placeholder="Mis. Kemasan penyok, di rak belakang..."
                                  @input="markDirty(item.id)"
                                />
                              </div>
                            </PopoverContent>
                          </Popover>

                          <Button
                            v-if="canCount"
                            type="button"
                            size="sm"
                            class="h-8 min-w-[84px]"
                            :variant="drafts[item.id]!.dirty ? 'default' : 'outline'"
                            :disabled="drafts[item.id]!.saving"
                            @click="saveItemCount(item)"
                          >
                            <Spinner v-if="drafts[item.id]!.saving" data-icon="inline-start" />
                            <HugeiconsIcon
                              v-else-if="!drafts[item.id]!.dirty && item.count_status === 'counted'"
                              :icon="CheckmarkCircleIcon"
                              data-icon="inline-start"
                              class="text-emerald-600"
                            />
                            {{ drafts[item.id]!.dirty ? 'Simpan' : (item.count_status === 'counted' ? 'Tersimpan' : 'Simpan') }}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>

                    <!-- Expanded Batch & Expiry Nested Sub-Table -->
                    <TableRow
                      v-if="item.is_batch_tracked && expandedBatches[item.id] && drafts[item.id]"
                      class="bg-muted/20 hover:bg-muted/20"
                    >
                      <TableCell :colspan="countingColSpan" class="p-0">
                        <div class="border-l-2 border-primary/50 px-5 py-3.5">
                          <div class="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                            <div class="flex items-center gap-2">
                              <span class="text-xs font-semibold text-foreground">
                                Rincian Batch &amp; Tanggal Kedaluwarsa
                              </span>
                              <Badge variant="outline" class="text-[10px]">Satuan Dasar: {{ item.unit_code }}</Badge>
                            </div>
                            <Button
                              v-if="canCount"
                              type="button"
                              size="sm"
                              variant="outline"
                              class="h-7 text-xs"
                              @click="addNewBatchRow(item)"
                            >
                              <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" />
                              Tambah Batch Temuan
                            </Button>
                          </div>

                          <div class="overflow-x-auto rounded-lg border bg-background">
                            <Table>
                              <TableHeader class="bg-muted/40">
                                <TableRow>
                                  <TableHead class="min-w-[190px]">Tanggal Expired &amp; Status</TableHead>
                                  <TableHead class="w-40">No. Batch</TableHead>
                                  <TableHead v-if="opname.can_see_system_qty" class="w-28 text-right">Stok Sistem</TableHead>
                                  <TableHead class="w-44">Hitung Fisik</TableHead>
                                  <TableHead v-if="opname.can_see_system_qty" class="w-28 text-right">Selisih</TableHead>
                                  <TableHead class="min-w-[210px]">Tindakan Expired / Aksi</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                <TableEmpty v-if="drafts[item.id]!.batches.length === 0" :colspan="opname.can_see_system_qty ? 6 : 4">
                                  <span class="text-xs text-muted-foreground">
                                    Belum ada batch tercatat. Klik <span class="font-medium text-foreground">Tambah Batch Temuan</span> jika ada stok fisik ber-expired.
                                  </span>
                                </TableEmpty>

                                <TableRow v-for="(batchRow, bIdx) in drafts[item.id]!.batches" :key="`${item.id}-b-${bIdx}`">
                                  <TableCell class="align-middle">
                                    <DatePicker
                                      v-if="batchRow.is_new_batch"
                                      v-model="batchRow.expiry_date"
                                      @update:model-value="markDirty(item.id)"
                                    />
                                    <div v-else class="flex flex-wrap items-center gap-1.5">
                                      <span class="text-xs font-medium tabular-nums">{{ dateFmt.format(new Date(batchRow.expiry_date)) }}</span>
                                      <Badge
                                        v-if="batchRow.expiry_status"
                                        variant="outline"
                                        :class="`px-1.5 py-0 text-[10px] ${EXPIRY_BADGE_META[batchRow.expiry_status].className}`"
                                      >
                                        {{ EXPIRY_BADGE_META[batchRow.expiry_status].label }}
                                      </Badge>
                                    </div>
                                  </TableCell>

                                  <TableCell class="align-middle">
                                    <Input
                                      v-if="batchRow.is_new_batch"
                                      v-model="batchRow.batch_number"
                                      placeholder="Opsional"
                                      class="h-8 text-xs"
                                      @input="markDirty(item.id)"
                                    />
                                    <span v-else class="text-xs text-muted-foreground tabular-nums">{{ batchRow.batch_number || '—' }}</span>
                                  </TableCell>

                                  <TableCell v-if="opname.can_see_system_qty" class="text-right align-middle text-xs tabular-nums">
                                    {{ batchRow.is_new_batch ? '0 (Baru)' : qtyFmt.format(batchRow.system_quantity ?? 0) }}
                                  </TableCell>

                                  <TableCell class="align-middle">
                                    <NumberField
                                      :model-value="batchRow.counted_quantity"
                                      :min="0"
                                      :step="1"
                                      :disabled="!canCount"
                                      :format-options="{ maximumFractionDigits: 4 }"
                                      class="w-36"
                                      @update:model-value="(v) => { batchRow.counted_quantity = Number(v ?? 0); markDirty(item.id) }"
                                    >
                                      <NumberFieldContent>
                                        <NumberFieldDecrement />
                                        <NumberFieldInput class="h-8 text-xs tabular-nums" />
                                        <NumberFieldIncrement />
                                      </NumberFieldContent>
                                    </NumberField>
                                  </TableCell>

                                  <TableCell v-if="opname.can_see_system_qty" class="text-right align-middle text-xs font-medium tabular-nums">
                                    <span
                                      :class="cn(
                                        (getBatchRowVariance(batchRow) ?? 0) < 0 && 'text-rose-600',
                                        (getBatchRowVariance(batchRow) ?? 0) > 0 && 'text-emerald-600',
                                        (getBatchRowVariance(batchRow) ?? 0) === 0 && 'text-muted-foreground',
                                      )"
                                    >
                                      {{ (getBatchRowVariance(batchRow) ?? 0) > 0 ? '+' : '' }}{{ qtyFmt.format(getBatchRowVariance(batchRow) ?? 0) }}
                                    </span>
                                  </TableCell>

                                  <TableCell class="align-middle">
                                    <div class="flex items-center justify-between gap-2">
                                      <Select
                                        v-if="isBatchExpired(batchRow.expiry_date) && batchRow.counted_quantity > 0"
                                        v-model="batchRow.expired_action"
                                        :disabled="!canCount"
                                        @update:model-value="markDirty(item.id)"
                                      >
                                        <SelectTrigger class="h-8 text-xs">
                                          <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                          <SelectGroup>
                                            <SelectItem value="keep_expired">Biarkan Tercatat</SelectItem>
                                            <SelectItem value="write_off_on_post">Musnahkan Otomatis saat Posting</SelectItem>
                                          </SelectGroup>
                                        </SelectContent>
                                      </Select>
                                      <span v-else class="text-xs text-muted-foreground">
                                        {{ batchRow.is_new_batch ? 'Temuan batch baru' : 'Batch aktif' }}
                                      </span>

                                      <Button
                                        v-if="batchRow.is_new_batch && canCount"
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        class="size-8 text-destructive hover:text-destructive"
                                        title="Hapus baris batch baru"
                                        @click="removeNewBatchRow(item.id, bIdx)"
                                      >
                                        <HugeiconsIcon :icon="Delete03Icon" class="size-4" />
                                      </Button>
                                    </div>
                                  </TableCell>
                                </TableRow>
                              </TableBody>
                            </Table>
                          </div>
                        </div>
                      </TableCell>
                    </TableRow>
                  </template>
                </TableBody>
              </Table>
            </div>

            <!-- Pagination Footer (Pinned below scrollable table) -->
            <div v-if="itemsMeta.last_page > 1" class="flex shrink-0 items-center justify-between border-t bg-muted/15 px-4 py-3 text-xs">
              <span class="text-muted-foreground tabular-nums">
                Halaman {{ itemsMeta.current_page }} dari {{ itemsMeta.last_page }} (Total {{ itemsMeta.total }} item)
              </span>
              <div class="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  :disabled="itemsMeta.current_page <= 1 || itemsLoading"
                  @click="loadItems(itemsMeta.current_page - 1)"
                >
                  Sebelumnya
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  :disabled="itemsMeta.current_page >= itemsMeta.last_page || itemsLoading"
                  @click="loadItems(itemsMeta.current_page + 1)"
                >
                  Berikutnya
                </Button>
              </div>
            </div>
        </Card>

        <!-- Review & Posted Variance View -->
        <div v-if="isReview || isPosted" class="flex flex-col gap-4">
          <Alert v-if="isPosted" class="border-emerald-300/60 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200">
            <HugeiconsIcon :icon="CheckmarkCircleIcon" class="size-4" />
            <AlertTitle>Dokumen Diposting Permanen</AlertTitle>
            <AlertDescription>
              Diposting pada {{ opname.posted_at ? dateFmt.format(new Date(opname.posted_at)) : '—' }} oleh {{ opname.posted_by_name || 'Sistem' }}. Koreksi lanjutan dilakukan melalui sesi opname atau penyesuaian stok baru.
            </AlertDescription>
          </Alert>

          <div
            v-if="reviewLoading"
            class="flex flex-col gap-4"
            aria-busy="true"
            aria-label="Memuat ringkasan selisih"
          >
            <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Card v-for="idx in 4" :key="idx">
                <CardHeader class="pb-1">
                  <Skeleton class="h-3.5 w-28" />
                  <Skeleton class="mt-1 h-7 w-24" />
                </CardHeader>
                <CardContent class="pt-0">
                  <Skeleton class="h-3 w-20" />
                </CardContent>
              </Card>
            </div>

            <Card class="gap-0 overflow-hidden py-0 shadow-xs">
              <div class="flex items-center justify-between border-b bg-muted/20 px-4 py-3">
                <Skeleton class="h-4 w-48" />
                <Skeleton class="h-8 w-36 rounded-md" />
              </div>
              <Table>
                <TableHeader class="bg-muted/30">
                  <TableRow>
                    <TableHead class="w-12"><Skeleton class="mx-auto size-4" /></TableHead>
                    <TableHead><Skeleton class="h-3.5 w-32" /></TableHead>
                    <TableHead class="w-28"><Skeleton class="ml-auto h-3.5 w-20" /></TableHead>
                    <TableHead class="w-28"><Skeleton class="ml-auto h-3.5 w-20" /></TableHead>
                    <TableHead class="w-28"><Skeleton class="ml-auto h-3.5 w-16" /></TableHead>
                    <TableHead class="w-32"><Skeleton class="ml-auto h-3.5 w-24" /></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow v-for="row in 5" :key="row">
                    <TableCell><Skeleton class="mx-auto size-4" /></TableCell>
                    <TableCell>
                      <div class="flex flex-col gap-1.5">
                        <Skeleton class="h-4 w-44" />
                        <Skeleton class="h-3 w-28" />
                      </div>
                    </TableCell>
                    <TableCell><Skeleton class="ml-auto h-4 w-16" /></TableCell>
                    <TableCell><Skeleton class="ml-auto h-4 w-16" /></TableCell>
                    <TableCell><Skeleton class="ml-auto h-5 w-16 rounded-full" /></TableCell>
                    <TableCell><Skeleton class="ml-auto h-4 w-24" /></TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </Card>
          </div>

          <template v-else-if="varianceReview">
            <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Card>
                <CardHeader class="pb-1">
                  <CardDescription>Item Cocok (Selisih 0)</CardDescription>
                  <CardTitle class="text-xl tabular-nums">
                    {{ varianceReview.summary.matched_items }} / {{ varianceReview.summary.total_items }}
                  </CardTitle>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader class="pb-1">
                  <CardDescription>Kelebihan (Surplus)</CardDescription>
                  <CardTitle class="text-xl text-emerald-600 tabular-nums">
                    +{{ qtyFmt.format(varianceReview.summary.total_surplus_qty) }}
                  </CardTitle>
                </CardHeader>
                <CardContent v-if="varianceReview.can_view_cost && varianceReview.summary.total_surplus_value !== null" class="pt-0 text-xs text-muted-foreground tabular-nums">
                  {{ currencyFmt.format(varianceReview.summary.total_surplus_value) }}
                </CardContent>
              </Card>
              <Card>
                <CardHeader class="pb-1">
                  <CardDescription>Kekurangan (Shortage)</CardDescription>
                  <CardTitle class="text-xl text-rose-600 tabular-nums">
                    -{{ qtyFmt.format(varianceReview.summary.total_shortage_qty) }}
                  </CardTitle>
                </CardHeader>
                <CardContent v-if="varianceReview.can_view_cost && varianceReview.summary.total_shortage_value !== null" class="pt-0 text-xs text-muted-foreground tabular-nums">
                  -{{ currencyFmt.format(varianceReview.summary.total_shortage_value) }}
                </CardContent>
              </Card>
              <Card>
                <CardHeader class="pb-1">
                  <CardDescription>Dampak Nilai Bersih</CardDescription>
                  <CardTitle class="text-xl tabular-nums">
                    {{ varianceReview.can_view_cost && varianceReview.summary.net_variance_value !== null ? currencyFmt.format(varianceReview.summary.net_variance_value) : 'Tersensor' }}
                  </CardTitle>
                </CardHeader>
              </Card>
            </div>

            <Alert v-if="varianceReview.movements_during_count_items.length > 0" class="border-amber-400/60 bg-amber-500/10">
              <HugeiconsIcon :icon="Alert02Icon" class="size-4 text-amber-600" />
              <AlertTitle>Terdeteksi Transaksi Live Selama Opname ({{ varianceReview.movements_during_count_items.length }} item)</AlertTitle>
              <AlertDescription class="flex flex-col gap-1.5 text-xs">
                <p>
                  Mode rekonsiliasi <strong>{{ opname.reconciliation_mode === 'delta_from_count_time' ? 'Cut-Off Delta' : 'Absolut' }}</strong> aktif.
                  {{ opname.reconciliation_mode === 'delta_from_count_time' ? 'Transaksi POS/transfer setelah barang dihitung akan tetap dipertahankan.' : 'Perhatikan bahwa mode absolut akan menimpa saldo live terkini.' }}
                </p>
                <div class="flex flex-wrap gap-2">
                  <Badge
                    v-for="mv in varianceReview.movements_during_count_items.slice(0, 6)"
                    :key="mv.product_variant_id"
                    variant="outline"
                    class="text-[11px] tabular-nums"
                  >
                    {{ mv.product_name }}: mutasi {{ mv.net_movement_during_count > 0 ? '+' : '' }}{{ qtyFmt.format(mv.net_movement_during_count) }} → proyeksi {{ qtyFmt.format(mv.projected_after_post) }}
                  </Badge>
                </div>
              </AlertDescription>
            </Alert>

            <Alert v-if="varianceReview.scheduled_writeoffs.length > 0" class="border-rose-400/60 bg-rose-500/5">
              <HugeiconsIcon :icon="Info" class="size-4 text-rose-600" />
              <AlertTitle>Pemusnahan Otomatis Barang Kedaluwarsa ({{ varianceReview.scheduled_writeoffs.length }} batch)</AlertTitle>
              <AlertDescription class="flex flex-col gap-1.5 text-xs">
                <span>Batch berikut ditandai untuk otomatis dibuatkan dokumen <strong>Expiry Write-Off</strong> terpisah saat posting:</span>
                <div class="flex flex-wrap gap-2">
                  <Badge v-for="wo in varianceReview.scheduled_writeoffs" :key="wo.id" variant="outline" class="text-[11px] tabular-nums">
                    {{ wo.product_name }} (Exp {{ wo.expiry_date }}) · {{ qtyFmt.format(wo.quantity) }}
                  </Badge>
                </div>
              </AlertDescription>
            </Alert>

            <!-- Review & All Items Table -->
            <Card class="gap-0 overflow-hidden py-0 shadow-xs">
              <div class="flex flex-col gap-3 border-b px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <Tabs
                  :model-value="reviewTableTab"
                  @update:model-value="(val) => { reviewTableTab = val === 'all' ? 'all' : 'variance' }"
                >
                  <TabsList>
                    <TabsTrigger value="variance" class="gap-1.5">
                      Berselisih &amp; Rekonsiliasi
                      <Badge variant="secondary" class="px-1.5 py-0 text-[10px] tabular-nums">
                        {{ varianceReview.variance_items.length }}
                      </Badge>
                    </TabsTrigger>
                    <TabsTrigger value="all" class="gap-1.5">
                      Semua Item
                      <Badge variant="secondary" class="px-1.5 py-0 text-[10px] tabular-nums">
                        {{ varianceReview.summary.total_items }}
                      </Badge>
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
                <p v-if="isReview && canApprove" class="text-xs text-muted-foreground">
                  Pilih item bila supervisor meminta hitung ulang sebelum posting.
                </p>
              </div>

              <!-- Search & Variance Filter Toolbar (Tab Semua Item) -->
              <div
                v-if="reviewTableTab === 'all'"
                class="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/20 px-4 py-2.5"
              >
                <Input
                  v-model="itemSearch"
                  placeholder="Cari nama produk atau SKU..."
                  class="h-8 w-full sm:max-w-xs"
                />
                <Select v-model="varianceFilter">
                  <SelectTrigger class="h-8 w-full sm:w-52">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="all">Semua Status Selisih</SelectItem>
                      <SelectItem value="with_variance">Hanya Berselisih</SelectItem>
                      <SelectItem value="matched">Cocok (Selisih 0)</SelectItem>
                      <SelectItem value="surplus">Kelebihan (Surplus)</SelectItem>
                      <SelectItem value="shortage">Kekurangan (Shortage)</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

              <!-- Tab 1: Berselisih & Rekonsiliasi -->
              <div
                v-if="reviewTableTab === 'variance'"
                class="min-h-0 [&_[data-slot=table-container]]:max-h-[calc(100dvh-22rem)] [&_[data-slot=table-container]]:overflow-auto"
              >
                <Table>
                  <TableHeader class="sticky top-0 z-10 bg-muted/95 backdrop-blur-xs shadow-[inset_0_-1px_0_0_var(--border)]">
                    <TableRow>
                      <TableHead v-if="isReview && canApprove" class="w-12 text-center">Pilih</TableHead>
                      <TableHead>Produk</TableHead>
                      <TableHead class="text-right">Sistem</TableHead>
                      <TableHead class="text-right">Fisik</TableHead>
                      <TableHead class="text-right">Selisih</TableHead>
                      <TableHead v-if="varianceReview.can_view_cost" class="text-right">Nilai Dampak</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableEmpty
                      v-if="varianceReview.variance_items.length === 0"
                      :colspan="reviewAllColSpan"
                    >
                      <div class="flex flex-col items-center gap-2.5 py-4">
                        <span class="text-sm text-muted-foreground">
                          Seluruh item fisik cocok 100% dengan stok sistem (0 selisih). Anda tetap dapat memposting dokumen ini sebagai arsip audit resmi.
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          @click="reviewTableTab = 'all'"
                        >
                          Lihat Semua Item ({{ varianceReview.summary.total_items }})
                        </Button>
                      </div>
                    </TableEmpty>
                    <TableRow v-for="vi in varianceReview.variance_items" :key="vi.id">
                      <TableCell v-if="isReview && canApprove" class="text-center">
                        <Checkbox
                          :model-value="selectedRecountIds.includes(vi.id)"
                          @update:model-value="(val) => toggleRecountItem(vi.id, val)"
                        />
                      </TableCell>
                      <TableCell>
                        <div class="flex flex-col gap-0.5">
                          <span class="font-medium">
                            {{ vi.product_name }}
                            <span v-if="vi.variant_name" class="text-xs font-normal text-muted-foreground">· {{ vi.variant_name }}</span>
                          </span>
                          <span class="text-xs text-muted-foreground tabular-nums">{{ vi.sku }}</span>
                        </div>
                      </TableCell>
                      <TableCell class="text-right tabular-nums">{{ qtyFmt.format(vi.system_quantity) }} {{ vi.unit_code }}</TableCell>
                      <TableCell class="text-right tabular-nums">{{ vi.counted_base_quantity !== null ? qtyFmt.format(vi.counted_base_quantity) : '—' }} {{ vi.unit_code }}</TableCell>
                      <TableCell class="text-right tabular-nums">
                        <Badge
                          variant="outline"
                          :class="cn(
                            'tabular-nums',
                            vi.variance_base_quantity < 0 && 'border-rose-300/60 bg-rose-500/10 text-rose-700',
                            vi.variance_base_quantity > 0 && 'border-emerald-300/60 bg-emerald-500/10 text-emerald-700',
                          )"
                        >
                          {{ vi.variance_base_quantity > 0 ? '+' : '' }}{{ qtyFmt.format(vi.variance_base_quantity) }} {{ vi.unit_code }}
                        </Badge>
                      </TableCell>
                      <TableCell v-if="varianceReview.can_view_cost" class="text-right tabular-nums">
                        {{ vi.variance_value !== null ? currencyFmt.format(vi.variance_value) : '—' }}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>

              <!-- Tab 2: Semua Item -->
              <template v-else>
                <div class="min-h-0 [&_[data-slot=table-container]]:max-h-[calc(100dvh-22rem)] [&_[data-slot=table-container]]:overflow-auto">
                  <Table>
                    <TableHeader class="sticky top-0 z-10 bg-muted/95 backdrop-blur-xs shadow-[inset_0_-1px_0_0_var(--border)]">
                      <TableRow>
                        <TableHead v-if="isReview && canApprove" class="w-12 text-center">Pilih</TableHead>
                        <TableHead>Produk</TableHead>
                        <TableHead class="text-right">Sistem</TableHead>
                        <TableHead class="text-right">Fisik</TableHead>
                        <TableHead class="text-right">Selisih</TableHead>
                        <TableHead v-if="varianceReview.can_view_cost" class="text-right">Nilai Dampak</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody v-if="itemsLoading">
                      <TableRow v-for="row in 5" :key="row">
                        <TableCell v-if="isReview && canApprove">
                          <Skeleton class="mx-auto size-4" />
                        </TableCell>
                        <TableCell>
                          <div class="flex flex-col gap-1.5">
                            <Skeleton class="h-4 w-44" />
                            <Skeleton class="h-3 w-28" />
                          </div>
                        </TableCell>
                        <TableCell><Skeleton class="ml-auto h-4 w-16" /></TableCell>
                        <TableCell><Skeleton class="ml-auto h-4 w-16" /></TableCell>
                        <TableCell><Skeleton class="ml-auto h-5 w-16 rounded-full" /></TableCell>
                        <TableCell v-if="varianceReview.can_view_cost">
                          <Skeleton class="ml-auto h-4 w-24" />
                        </TableCell>
                      </TableRow>
                    </TableBody>
                    <TableBody v-else>
                      <TableEmpty v-if="items.length === 0" :colspan="reviewAllColSpan">
                        <span class="text-sm text-muted-foreground">
                          Tidak ada item yang sesuai dengan filter.
                        </span>
                      </TableEmpty>
                      <TableRow v-for="item in items" :key="item.id">
                        <TableCell v-if="isReview && canApprove" class="text-center">
                          <Checkbox
                            :model-value="selectedRecountIds.includes(item.id)"
                            @update:model-value="(val) => toggleRecountItem(item.id, val)"
                          />
                        </TableCell>
                        <TableCell>
                          <div class="flex flex-col gap-0.5">
                            <div class="flex flex-wrap items-center gap-1.5">
                              <span class="font-medium">
                                {{ item.product_name }}
                                <span v-if="item.variant_name" class="text-xs font-normal text-muted-foreground">· {{ item.variant_name }}</span>
                              </span>
                              <Badge v-if="item.is_batch_tracked" variant="outline" class="px-1.5 py-0 text-[10px]">
                                Batch
                              </Badge>
                              <Badge
                                v-if="item.has_batch_drift"
                                variant="outline"
                                class="border-amber-400/60 bg-amber-500/10 px-1.5 py-0 text-[10px] text-amber-700 dark:text-amber-300"
                              >
                                Batch Drift
                              </Badge>
                            </div>
                            <span class="text-xs text-muted-foreground tabular-nums">{{ item.sku }}</span>
                          </div>
                        </TableCell>
                        <TableCell class="text-right tabular-nums">
                          {{ item.system_quantity !== null ? `${qtyFmt.format(item.system_quantity)} ${item.unit_code || item.unit_name}` : '—' }}
                        </TableCell>
                        <TableCell class="text-right tabular-nums">
                          {{ item.counted_base_quantity !== null ? `${qtyFmt.format(item.counted_base_quantity)} ${item.unit_code || item.unit_name}` : '—' }}
                        </TableCell>
                        <TableCell class="text-right tabular-nums">
                          <span v-if="item.variance_base_quantity === null" class="text-muted-foreground">—</span>
                          <Badge
                            v-else-if="item.variance_base_quantity === 0"
                            variant="outline"
                            class="border-emerald-300/50 bg-emerald-500/10 text-emerald-700 tabular-nums dark:text-emerald-300"
                          >
                            Cocok (0)
                          </Badge>
                          <Badge
                            v-else
                            variant="outline"
                            :class="cn(
                              'tabular-nums',
                              item.variance_base_quantity < 0 && 'border-rose-300/60 bg-rose-500/10 text-rose-700 dark:text-rose-300',
                              item.variance_base_quantity > 0 && 'border-emerald-300/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
                            )"
                          >
                            {{ item.variance_base_quantity > 0 ? '+' : '' }}{{ qtyFmt.format(item.variance_base_quantity) }} {{ item.unit_code || item.unit_name }}
                          </Badge>
                        </TableCell>
                        <TableCell v-if="varianceReview.can_view_cost" class="text-right tabular-nums">
                          {{ item.variance_value !== null ? currencyFmt.format(item.variance_value) : '—' }}
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>

                <!-- Pinned Pagination Footer -->
                <div class="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/20 px-4 py-2.5 text-xs text-muted-foreground">
                  <span class="tabular-nums">
                    Halaman {{ itemsMeta.current_page }} dari {{ itemsMeta.last_page }} · {{ itemsMeta.total }} produk
                  </span>
                  <div class="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      class="h-7 gap-1 px-2.5 text-xs"
                      :disabled="itemsMeta.current_page <= 1 || itemsLoading"
                      @click="loadItems(itemsMeta.current_page - 1)"
                    >
                      <HugeiconsIcon :icon="ArrowLeft01Icon" data-icon="inline-start" />
                      Sebelumnya
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      class="h-7 gap-1 px-2.5 text-xs"
                      :disabled="itemsMeta.current_page >= itemsMeta.last_page || itemsLoading"
                      @click="loadItems(itemsMeta.current_page + 1)"
                    >
                      Berikutnya
                      <HugeiconsIcon :icon="ArrowRight01Icon" data-icon="inline-end" />
                    </Button>
                  </div>
                </div>
              </template>
            </Card>
          </template>
        </div>
      </template>

      <!-- Add Discovered Product Dialog -->
      <Dialog v-model:open="showAddProductDialog">
        <DialogContent class="flex max-h-[85dvh] w-[calc(100vw-1.5rem)] max-w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
          <DialogHeader class="shrink-0 border-b bg-muted/20 px-5 py-4 pr-10">
            <DialogTitle class="text-base">Tambah Produk Temuan ke Sesi Opname</DialogTitle>
            <DialogDescription>
              Pilih produk yang ditemukan di lokasi ini namun belum masuk ke daftar snapshot awal.
            </DialogDescription>
          </DialogHeader>
          <div class="shrink-0 border-b px-5 py-3">
            <Input v-model="productSearch" placeholder="Cari nama produk, SKU, atau barcode..." />
          </div>
          <div class="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-5 py-3">
            <div v-if="productSearchLoading" class="flex justify-center py-6">
              <Spinner class="size-5 text-primary" />
            </div>
            <div v-else-if="productOptions.length === 0" class="py-6 text-center text-xs text-muted-foreground">
              Tidak ada produk yang cocok.
            </div>
            <label
              v-for="opt in productOptions"
              :key="opt.product_variant_id"
              class="flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 hover:bg-muted/30"
            >
              <div class="flex min-w-0 items-center gap-2.5">
                <Checkbox
                  :model-value="selectedNewVariantIds.includes(opt.product_variant_id)"
                  @update:model-value="(val) => toggleNewVariant(opt.product_variant_id, val)"
                />
                <div class="min-w-0">
                  <p class="truncate text-sm font-medium">{{ opt.product_name }} <span v-if="opt.variant_name" class="text-xs text-muted-foreground">· {{ opt.variant_name }}</span></p>
                  <p class="text-xs text-muted-foreground tabular-nums">{{ opt.sku }}</p>
                </div>
              </div>
              <span v-if="opname?.can_see_system_qty" class="shrink-0 text-xs text-muted-foreground tabular-nums">
                Sistem: {{ qtyFmt.format(opt.stock_quantity) }}
              </span>
            </label>
          </div>
          <div class="flex shrink-0 items-center justify-between gap-3 border-t bg-muted/25 px-5 py-3.5">
            <Button type="button" variant="outline" @click="showAddProductDialog = false">Batal</Button>
            <Button type="button" :disabled="addingProducts || selectedNewVariantIds.length === 0" @click="handleAddSelectedProducts">
              <Spinner v-if="addingProducts" data-icon="inline-start" />
              Tambahkan ({{ selectedNewVariantIds.length }})
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <!-- Submit Review Dialog -->
      <AlertDialog v-model:open="showSubmitDialog">
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ajukan Hasil Hitung untuk Review?</AlertDialogTitle>
            <AlertDialogDescription>
              <template v-if="opname && (opname.progress.pending_items > 0 || opname.progress.recount_items > 0)">
                Masih ada <strong>{{ opname.progress.pending_items + opname.progress.recount_items }}</strong> item yang belum dihitung. Pilih cara penanganannya:
              </template>
              <template v-else>
                Seluruh {{ opname?.progress.total_items ?? 0 }} item telah dihitung. Sesi akan dikunci dari input dan masuk ke tahap verifikasi supervisor.
              </template>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter class="flex-col gap-2 sm:flex-row">
            <AlertDialogCancel :disabled="submitLoading">Kembali</AlertDialogCancel>
            <template v-if="opname && (opname.progress.pending_items > 0 || opname.progress.recount_items > 0)">
              <Button type="button" variant="outline" :disabled="submitLoading" @click="handleSubmitReview('skip')">
                Lewati Item Belum Dihitung
              </Button>
              <Button type="button" variant="secondary" :disabled="submitLoading" @click="handleSubmitReview('zero')">
                Anggap Nol (0) &amp; Submit
              </Button>
            </template>
            <Button v-else type="button" :disabled="submitLoading" @click="handleSubmitReview('strict')">
              <Spinner v-if="submitLoading" data-icon="inline-start" />
              Submit ke Review
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <!-- Recount Request Dialog -->
      <AlertDialog v-model:open="showRecountDialog">
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Minta Hitung Ulang ({{ selectedRecountIds.length }} item)</AlertDialogTitle>
            <AlertDialogDescription>
              Sesi akan dikembalikan ke tahap Sedang Dihitung hanya untuk item yang dipilih agar petugas melakukan verifikasi ulang.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div class="flex flex-col gap-1.5">
            <label class="text-xs font-medium">Catatan Instruksi untuk Petugas</label>
            <Input v-model="recountNote" placeholder="Contoh: Cek kembali stok di rak atas dan kulkas belakang" />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel :disabled="recountLoading">Batal</AlertDialogCancel>
            <Button type="button" :disabled="recountLoading" @click="handleConfirmRecount">
              <Spinner v-if="recountLoading" data-icon="inline-start" />
              Kirim Permintaan Recount
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <!-- Permanent Post Confirmation Dialog -->
      <AlertDialog v-model:open="showPostDialog">
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Posting Permanen Stock Opname?</AlertDialogTitle>
            <AlertDialogDescription class="flex flex-col gap-2">
              <span>
                Posting akan mencatat mutasi selisih ke buku besar stok serta merekonsiliasi saldo &amp; batch pada lokasi <strong>{{ opname?.warehouse_name }}</strong>.
              </span>
              <span class="font-semibold text-destructive">
                Peringatan: Dokumen Stock Opname yang sudah diposting bersifat FINAL / PERMANEN dan tidak dapat di-void. Kesalahan setelah posting harus dikoreksi melalui opname atau penyesuaian stok baru.
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel :disabled="postLoading">Batal</AlertDialogCancel>
            <Button type="button" class="bg-emerald-600 text-white hover:bg-emerald-700" :disabled="postLoading" @click="handleConfirmPost">
              <Spinner v-if="postLoading" data-icon="inline-start" />
              Ya, Posting Permanen
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <!-- Cancel Dialog -->
      <AlertDialog v-model:open="showCancelDialog">
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Batalkan Sesi Stock Opname?</AlertDialogTitle>
            <AlertDialogDescription>
              Sesi {{ opname?.document_number }} akan dibatalkan tanpa mengubah saldo stok.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div class="flex flex-col gap-1.5">
            <label class="text-xs font-medium">Alasan Pembatalan</label>
            <Input v-model="cancelReason" placeholder="Jelaskan alasan pembatalan..." />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel :disabled="cancelLoading">Kembali</AlertDialogCancel>
            <Button type="button" variant="destructive" :disabled="cancelLoading" @click="handleConfirmCancel">
              <Spinner v-if="cancelLoading" data-icon="inline-start" />
              Ya, Batalkan Sesi
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <!-- CSV Import Dialog -->
      <StockOpnameImportDialog
        v-if="opname"
        v-model:open="showImportDialog"
        :opname-id="opname.id"
        :document-number="opname.document_number"
        @imported="handleImported"
      />
    </div>
  </TooltipProvider>
</template>
