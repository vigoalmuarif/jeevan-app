<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { Alert02Icon, CheckmarkCircleIcon, Delete03Icon, File01Icon, Info } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import ComboboxSelect from '@/components/ui/combobox/ComboboxSelect.vue'
import { DatePicker } from '@/components/ui/date-picker'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import MoneyInput from '@/components/ui/input-group/MoneyInput.vue'
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@/components/ui/number-field'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { normalizeError } from '@/lib/errors'
import { goodsReceiptService } from '../../services/goods-receipt.service'
import { purchaseInvoiceService } from '../../services/purchase-invoice.service'
import type {
  PurchaseInvoice,
  PurchaseInvoiceListItem,
  PurchaseInvoicePayload,
  PurchaseInvoiceReceiptOption,
  PurchaseInvoiceSupplier,
} from '../../types/purchase-invoice.types'

const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  selectedInvoice?: PurchaseInvoiceListItem
  suppliers: PurchaseInvoiceSupplier[]
  initialReceiptId?: number
  initialSupplierId?: number
}>()
const emit = defineEmits<{ saved: [invoice: PurchaseInvoice] }>()

type InvoiceDraft = {
  supplier_id: string
  supplier_invoice_number: string
  tax_invoice_number: string
  tax_invoice_date: string | null
  withholding_tax_type: 'none' | 'pph_23' | 'pph_21' | 'pph_4_2' | 'other'
  withholding_tax_rate: number | string
  invoice_date: string | null
  due_date: string | null
  rounding_amount: number | string
  notes: string
}

type OverrideRow = {
  goods_receipt_item_id: number
  goods_receipt_number: string
  product_label: string
  unit_quantity: number
  unit_name: string
  receipt_unit_price: number
  unit_price: number | string
  is_tax_inclusive: boolean
  tax_rate: number
  discount_amount: number
  allocated_discount_amount: number
  gr_subtotal: number
  gr_tax_amount: number
}

type ExpenseRow = {
  uid: number
  description: string
  expense_category: string
  unit_quantity: number | string
  unit_price: number | string
  tax_rate: number | string
}

const withholdingTaxOptions = [
  { value: 'none', label: 'Tanpa Potongan PPh' },
  { value: 'pph_23', label: 'PPh Pasal 23 (Jasa / Sewa)' },
  { value: 'pph_21', label: 'PPh Pasal 21' },
  { value: 'pph_4_2', label: 'PPh Pasal 4(2) Final' },
  { value: 'other', label: 'PPh Lainnya' },
]

const expenseCategoryOptions = [
  { value: 'service', label: 'Jasa / Konsultan' },
  { value: 'shipping', label: 'Ekspedisi / Ongkir' },
  { value: 'utilities', label: 'Listrik / Air / Internet' },
  { value: 'rent', label: 'Sewa Tempat / Alat' },
  { value: 'maintenance', label: 'Perawatan & Perbaikan' },
  { value: 'other', label: 'Biaya Operasional Lainnya' },
]

let nextExpenseUid = 1
let receiptsRequestSeq = 0
let detailRequestSeq = 0
let overridesRequestSeq = 0

function currentLocalDate(): string {
  const date = new Date()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function emptyExpenseRow(): ExpenseRow {
  return {
    uid: nextExpenseUid++,
    description: '',
    expense_category: 'service',
    unit_quantity: 1,
    unit_price: 0,
    tax_rate: 0,
  }
}

const initialDraft = (): InvoiceDraft => ({
  supplier_id: '',
  supplier_invoice_number: '',
  tax_invoice_number: '',
  tax_invoice_date: null,
  withholding_tax_type: 'none',
  withholding_tax_rate: 0,
  invoice_date: currentLocalDate(),
  due_date: null,
  rounding_amount: 0,
  notes: '',
})

const form = ref<InvoiceDraft>(initialDraft())
const invoiceType = ref<'goods' | 'expense'>('goods')
const expenseItems = ref<ExpenseRow[]>([emptyExpenseRow()])
const currentInvoice = ref<PurchaseInvoice>()
const invoiceableReceipts = ref<PurchaseInvoiceReceiptOption[]>([])
const selectedReceiptMap = reactive<Record<number, PurchaseInvoiceReceiptOption>>({})
const selectedReceiptIds = ref<number[]>([])
const receiptSearch = ref('')
const receiptPage = ref(1)
const receiptHasMore = ref(false)
const receiptTotal = ref(0)
const loadingMoreReceipts = ref(false)
const overrideRows = ref<OverrideRow[]>([])
const loadingOverrides = ref(false)
const overrideWarning = ref('')
const step = ref<1 | 2>(1)
const loading = ref(false)
const loadingDetail = ref(false)
const detailLoadFailed = ref(false)
const loadingReceipts = ref(false)
const receiptLoadFailed = ref(false)
const errors = ref<Record<string, string>>({})
const generalError = ref('')

const isEdit = computed(() => !!props.selectedInvoice)
const activeInvoiceType = computed<'goods' | 'expense'>(() =>
  isEdit.value ? (currentInvoice.value?.invoice_type ?? 'goods') : invoiceType.value,
)

const currencyFormat = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})
const quantityFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })
const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' })

function formatDateOnly(value: string | null | undefined): string {
  if (!value) return '—'
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(parsed.getTime()) ? value : dateFormat.format(parsed)
}

const selectedReceipts = computed(() =>
  selectedReceiptIds.value
    .map(id => selectedReceiptMap[id] ?? invoiceableReceipts.value.find(r => r.id === id))
    .filter((receipt): receipt is PurchaseInvoiceReceiptOption => Boolean(receipt)),
)

const supplierOptions = computed(() => props.suppliers.map(supplier => ({
  value: String(supplier.id),
  label: `${supplier.name}${supplier.code ? ` (${supplier.code})` : ''}`,
})))

function calcOverrideLine(row: OverrideRow) {
  const invoicedPrice = row.unit_price === '' ? row.receipt_unit_price : (Number(row.unit_price) || 0)
  if (Math.abs(invoicedPrice - row.receipt_unit_price) <= 0.00001) {
    return {
      subtotal: row.gr_subtotal,
      tax: row.gr_tax_amount,
      variance: 0,
      variancePct: 0,
    }
  }
  const grossNew = row.unit_quantity * invoicedPrice
  const divisor = 1 + (row.tax_rate / 100)
  const grossEx = row.is_tax_inclusive ? (grossNew / divisor) : grossNew
  const subtotal = Math.max(0, grossEx - row.discount_amount - row.allocated_discount_amount)
  const tax = subtotal * (row.tax_rate / 100)
  const variance = subtotal - row.gr_subtotal
  const variancePct = row.gr_subtotal > 0 ? Math.round((variance / row.gr_subtotal) * 1000) / 10 : 0
  return {
    subtotal,
    tax,
    variance,
    variancePct,
  }
}

const totals = computed(() => {
  let subtotal = 0
  let discount = 0
  let tax = 0
  let varianceTotal = 0

  if (isEdit.value) {
    subtotal = Number(currentInvoice.value?.items_subtotal ?? 0)
    discount = Number(currentInvoice.value?.discount_amount ?? 0)
    tax = Number(currentInvoice.value?.tax_amount ?? 0)
    varianceTotal = Number(currentInvoice.value?.price_variance_total ?? 0)
  } else if (invoiceType.value === 'expense') {
    for (const it of expenseItems.value) {
      const lineSub = (Number(it.unit_quantity) || 0) * (Number(it.unit_price) || 0)
      subtotal += lineSub
      tax += lineSub * ((Number(it.tax_rate) || 0) / 100)
    }
  } else if (overrideRows.value.length > 0) {
    for (const row of overrideRows.value) {
      const calc = calcOverrideLine(row)
      subtotal += calc.subtotal + row.allocated_discount_amount
      discount += row.allocated_discount_amount
      tax += calc.tax
      varianceTotal += calc.variance
    }
  } else {
    subtotal = selectedReceipts.value.reduce((sum, receipt) => sum + Number(receipt.items_subtotal), 0)
    discount = selectedReceipts.value.reduce((sum, receipt) => sum + Number(receipt.discount_amount), 0)
    tax = selectedReceipts.value.reduce((sum, receipt) => sum + Number(receipt.tax_amount), 0)
  }

  const rounding = Number(form.value.rounding_amount) || 0
  const dpp = Math.max(0, subtotal - discount)
  const whtRate = form.value.withholding_tax_type !== 'none'
    ? Math.max(0, Number(form.value.withholding_tax_rate) || 0)
    : 0
  const unchangedEditWht = isEdit.value
    && currentInvoice.value
    && form.value.withholding_tax_type === (currentInvoice.value.withholding_tax_type ?? 'none')
    && Math.abs(whtRate - Number(currentInvoice.value.withholding_tax_rate ?? 0)) <= 0.0001
  const whtAmount = unchangedEditWht
    ? Number(currentInvoice.value?.withholding_tax_amount ?? 0)
    : Math.round(dpp * (whtRate / 100))
  const grand = subtotal - discount + tax + rounding - whtAmount

  return { subtotal, discount, tax, rounding, whtAmount, varianceTotal, grand }
})

const formattedSelectedCount = computed(() => isEdit.value
  ? (currentInvoice.value?.receipts.length ?? 0)
  : selectedReceiptIds.value.length)

function addExpenseItem() {
  expenseItems.value.push(emptyExpenseRow())
}

function removeExpenseItem(idx: number) {
  if (expenseItems.value.length > 1) expenseItems.value.splice(idx, 1)
}

function setInvoiceType(next: 'goods' | 'expense') {
  if (isEdit.value || loading.value || invoiceType.value === next) return
  invoiceType.value = next
  errors.value = {}
  generalError.value = ''
  receiptLoadFailed.value = false
  overrideRows.value = []
  overrideWarning.value = ''
  if (next === 'goods' && form.value.supplier_id) {
    void loadInvoiceableReceipts()
  }
}

function setWithholdingType(val: unknown) {
  const next = (val === 'pph_23' || val === 'pph_21' || val === 'pph_4_2' || val === 'other') ? val : 'none'
  form.value.withholding_tax_type = next
  if (next === 'none') {
    form.value.withholding_tax_rate = 0
  }
}

function resetForm() {
  if (receiptSearchTimer) {
    clearTimeout(receiptSearchTimer)
    receiptSearchTimer = null
  }
  form.value = initialDraft()
  invoiceType.value = 'goods'
  expenseItems.value = [emptyExpenseRow()]
  currentInvoice.value = undefined
  invoiceableReceipts.value = []
  Object.keys(selectedReceiptMap).forEach(key => delete selectedReceiptMap[Number(key)])
  selectedReceiptIds.value = []
  receiptSearch.value = ''
  receiptPage.value = 1
  receiptHasMore.value = false
  receiptTotal.value = 0
  loadingMoreReceipts.value = false
  overrideRows.value = []
  loadingOverrides.value = false
  overrideWarning.value = ''
  step.value = 1
  errors.value = {}
  generalError.value = ''
  receiptLoadFailed.value = false
  detailLoadFailed.value = false
}

function errorFor(key: string) {
  return errors.value[key] ?? ''
}

let receiptSearchTimer: ReturnType<typeof setTimeout> | null = null

async function loadInvoiceableReceipts(preselectReceiptId?: number, resetPage: boolean = true) {
  if (!form.value.supplier_id || invoiceType.value !== 'goods') {
    invoiceableReceipts.value = []
    selectedReceiptIds.value = []
    receiptPage.value = 1
    receiptHasMore.value = false
    receiptTotal.value = 0
    return
  }
  const targetPage = resetPage ? 1 : receiptPage.value + 1
  const seq = ++receiptsRequestSeq
  if (resetPage) {
    loadingReceipts.value = true
  } else {
    loadingMoreReceipts.value = true
  }
  receiptLoadFailed.value = false
  generalError.value = ''
  try {
    const result = await purchaseInvoiceService.getInvoiceableReceiptsPage(Number(form.value.supplier_id), {
      search: receiptSearch.value || undefined,
      page: targetPage,
      per_page: 30,
    })
    if (seq !== receiptsRequestSeq || !open.value) return

    const rows = result.data
    if (resetPage) {
      invoiceableReceipts.value = rows
    } else {
      const existingIds = new Set(invoiceableReceipts.value.map(r => r.id))
      invoiceableReceipts.value = [
        ...invoiceableReceipts.value,
        ...rows.filter(r => !existingIds.has(r.id)),
      ]
    }
    for (const row of rows) {
      if (selectedReceiptIds.value.includes(row.id) || row.id === preselectReceiptId) {
        selectedReceiptMap[row.id] = row
      }
    }
    receiptPage.value = result.meta.current_page
    receiptHasMore.value = result.meta.current_page < result.meta.last_page
    receiptTotal.value = result.meta.total

    if (preselectReceiptId && rows.some(r => r.id === preselectReceiptId)) {
      selectedReceiptIds.value = [preselectReceiptId]
    }
  } catch (error) {
    if (seq !== receiptsRequestSeq || !open.value) return
    receiptLoadFailed.value = true
    generalError.value = normalizeError(error).message
  } finally {
    if (seq === receiptsRequestSeq) {
      loadingReceipts.value = false
      loadingMoreReceipts.value = false
    }
  }
}

watch(receiptSearch, () => {
  if (isEdit.value || invoiceType.value !== 'goods' || !form.value.supplier_id) return
  if (receiptSearchTimer) clearTimeout(receiptSearchTimer)
  receiptSearchTimer = setTimeout(() => {
    void loadInvoiceableReceipts(undefined, true)
  }, 250)
})

onBeforeUnmount(() => {
  if (receiptSearchTimer) {
    clearTimeout(receiptSearchTimer)
    receiptSearchTimer = null
  }
})

async function loadInvoice() {
  if (!props.selectedInvoice) return
  const seq = ++detailRequestSeq
  loadingDetail.value = true
  detailLoadFailed.value = false
  generalError.value = ''
  errors.value = {}
  try {
    const invoice = await purchaseInvoiceService.show(props.selectedInvoice.id)
    if (seq !== detailRequestSeq || !open.value) return
    currentInvoice.value = invoice
    form.value = {
      supplier_id: String(invoice.supplier_id),
      supplier_invoice_number: invoice.supplier_invoice_number,
      tax_invoice_number: invoice.tax_invoice_number ?? '',
      tax_invoice_date: invoice.tax_invoice_date ? String(invoice.tax_invoice_date).slice(0, 10) : null,
      withholding_tax_type: (invoice.withholding_tax_type as InvoiceDraft['withholding_tax_type']) ?? 'none',
      withholding_tax_rate: Number(invoice.withholding_tax_rate ?? 0),
      invoice_date: String(invoice.invoice_date).slice(0, 10),
      due_date: invoice.due_date ? String(invoice.due_date).slice(0, 10) : null,
      rounding_amount: Number(invoice.rounding_amount),
      notes: invoice.notes ?? '',
    }
    step.value = 2
  } catch (error) {
    if (seq !== detailRequestSeq || !open.value) return
    detailLoadFailed.value = true
    generalError.value = normalizeError(error).message
  } finally {
    if (seq === detailRequestSeq) {
      loadingDetail.value = false
    }
  }
}

let suppressSupplierWatch = false

watch(open, async isOpen => {
  if (!isOpen) {
    receiptsRequestSeq += 1
    detailRequestSeq += 1
    overridesRequestSeq += 1
    loadingDetail.value = false
    loadingReceipts.value = false
    loadingOverrides.value = false
    resetForm()
    return
  }
  resetForm()
  if (props.selectedInvoice) {
    await loadInvoice()
  } else if (props.initialReceiptId && props.initialSupplierId) {
    suppressSupplierWatch = true
    invoiceType.value = 'goods'
    form.value.supplier_id = String(props.initialSupplierId)
    suppressSupplierWatch = false
    await loadInvoiceableReceipts(props.initialReceiptId)
  }
})

watch(() => form.value.supplier_id, async (supplierId, previousSupplierId) => {
  if (suppressSupplierWatch || isEdit.value || invoiceType.value !== 'goods') return
  if (!supplierId || supplierId === previousSupplierId) return
  if (previousSupplierId) {
    selectedReceiptIds.value = []
    Object.keys(selectedReceiptMap).forEach(key => delete selectedReceiptMap[Number(key)])
  }
  receiptSearch.value = ''
  await loadInvoiceableReceipts(undefined, true)
})

function toggleReceipt(receiptId: number, checked: boolean | 'indeterminate') {
  const isChecked = checked === true
  if (isChecked) {
    const found = invoiceableReceipts.value.find(r => r.id === receiptId)
    if (found) selectedReceiptMap[receiptId] = found
  } else {
    delete selectedReceiptMap[receiptId]
  }
  selectedReceiptIds.value = isChecked
    ? [...new Set([...selectedReceiptIds.value, receiptId])]
    : selectedReceiptIds.value.filter(id => id !== receiptId)
}

async function continueToDetails() {
  errors.value = {}
  generalError.value = ''
  overrideWarning.value = ''
  if (!form.value.supplier_id) {
    errors.value.supplier_id = 'Pilih supplier terlebih dahulu.'
    return
  }
  if (invoiceType.value === 'expense') {
    const validExpenses = expenseItems.value.filter(it => it.description.trim() !== '' && Number(it.unit_quantity) > 0)
    if (validExpenses.length === 0) {
      generalError.value = 'Isi minimal satu baris deskripsi biaya/jasa dengan kuantitas > 0.'
      return
    }
    overrideRows.value = []
    step.value = 2
    return
  }
  if (selectedReceiptIds.value.length === 0) {
    generalError.value = 'Pilih minimal satu penerimaan barang yang siap difakturkan.'
    return
  }
  step.value = 2
  const seq = ++overridesRequestSeq

  // Gunakan item yang sudah dikirim langsung oleh GET /purchase/goods-receipts/invoiceable (0 HTTP request tambahan).
  // Fallback ke goodsReceiptService.show(id) hanya jika GR tertentu tidak menyertakan items.
  const selectedMap = new Map(selectedReceipts.value.map(r => [r.id, r]))
  const missingIds = selectedReceiptIds.value.filter(id => !selectedMap.get(id)?.items)

  if (missingIds.length === 0) {
    const rows: OverrideRow[] = []
    for (const id of selectedReceiptIds.value) {
      const gr = selectedMap.get(id)
      if (!gr?.items) continue
      for (const item of gr.items) {
        rows.push({
          goods_receipt_item_id: item.id,
          goods_receipt_number: gr.document_number,
          product_label: `${item.product_name ?? 'Produk'}${item.variant_name ? ` / ${item.variant_name}` : ''}`,
          unit_quantity: Number(item.unit_quantity),
          unit_name: item.unit_name ?? '',
          receipt_unit_price: Number(item.unit_price),
          unit_price: Number(item.unit_price),
          is_tax_inclusive: Boolean(gr.is_tax_inclusive),
          tax_rate: Number(item.tax_rate) || 0,
          discount_amount: Number(item.discount_amount) || 0,
          allocated_discount_amount: Number(item.allocated_discount_amount) || 0,
          gr_subtotal: Number(item.subtotal ?? Math.max(0, Number(item.line_total) - Number(item.tax_amount))),
          gr_tax_amount: Number(item.tax_amount) || 0,
        })
      }
    }
    overrideRows.value = rows
    return
  }

  loadingOverrides.value = true
  try {
    const details = await Promise.all(selectedReceiptIds.value.map(id => goodsReceiptService.show(id)))
    if (seq !== overridesRequestSeq || !open.value || step.value !== 2) return
    const rows: OverrideRow[] = []
    for (const gr of details) {
      for (const item of gr.items) {
        if (!item.id) continue
        rows.push({
          goods_receipt_item_id: item.id,
          goods_receipt_number: gr.document_number,
          product_label: `${item.product_name ?? 'Produk'}${item.variant_name ? ` / ${item.variant_name}` : ''}`,
          unit_quantity: Number(item.unit_quantity),
          unit_name: item.unit_name ?? '',
          receipt_unit_price: Number(item.unit_price),
          unit_price: Number(item.unit_price),
          is_tax_inclusive: Boolean(gr.is_tax_inclusive),
          tax_rate: Number(item.tax_rate) || 0,
          discount_amount: Number(item.discount_amount) || 0,
          allocated_discount_amount: Number(item.allocated_discount_amount) || 0,
          gr_subtotal: Math.max(0, Number(item.line_total) - Number(item.tax_amount)),
          gr_tax_amount: Number(item.tax_amount) || 0,
        })
      }
    }
    overrideRows.value = rows
  } catch (err) {
    if (seq !== overridesRequestSeq || !open.value) return
    overrideRows.value = []
    overrideWarning.value = `Rincian 3-Way Matching tidak dapat dimuat (${normalizeError(err).message}). Faktur tetap dapat disimpan menggunakan harga asli penerimaan barang.`
  } finally {
    if (seq === overridesRequestSeq) {
      loadingOverrides.value = false
    }
  }
}

function backToReceipts() {
  if (isEdit.value) return
  overridesRequestSeq += 1
  loadingOverrides.value = false
  errors.value = {}
  generalError.value = ''
  step.value = 1
}

async function submit() {
  errors.value = {}
  generalError.value = ''
  if (!form.value.supplier_invoice_number.trim()) {
    errors.value.supplier_invoice_number = 'Nomor faktur supplier wajib diisi.'
    return
  }
  if (!form.value.invoice_date) {
    errors.value.invoice_date = 'Tanggal faktur wajib diisi.'
    return
  }
  if (form.value.due_date && form.value.due_date < form.value.invoice_date) {
    errors.value.due_date = 'Jatuh tempo tidak boleh sebelum tanggal faktur.'
    return
  }
  if (form.value.withholding_tax_type !== 'none') {
    const rate = Number(form.value.withholding_tax_rate)
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      errors.value.withholding_tax_rate = 'Tarif PPh harus berada di antara 0 dan 100%.'
      return
    }
  }
  if (totals.value.grand < 0) {
    errors.value.rounding_amount = 'Pembulatan atau potongan PPh tidak boleh membuat total faktur negatif.'
    return
  }

  const itemPriceOverrides = overrideRows.value
    .filter(row => row.unit_price !== '' && Math.abs((Number(row.unit_price) || 0) - row.receipt_unit_price) > 0.00001)
    .map(row => ({
      goods_receipt_item_id: row.goods_receipt_item_id,
      unit_price: Math.max(0, Number(row.unit_price) || 0),
    }))

  const payload: PurchaseInvoicePayload = {
    supplier_invoice_number: form.value.supplier_invoice_number.trim(),
    tax_invoice_number: form.value.tax_invoice_number.trim() || null,
    tax_invoice_date: form.value.tax_invoice_date || null,
    withholding_tax_type: form.value.withholding_tax_type === 'none' ? null : form.value.withholding_tax_type,
    withholding_tax_rate: form.value.withholding_tax_type === 'none' ? 0 : (Number(form.value.withholding_tax_rate) || 0),
    invoice_date: form.value.invoice_date,
    due_date: form.value.due_date || null,
    rounding_amount: Number(form.value.rounding_amount) || 0,
    notes: form.value.notes.trim() || null,
    ...(!isEdit.value
      ? {
          invoice_type: invoiceType.value,
          supplier_id: Number(form.value.supplier_id),
          ...(invoiceType.value === 'expense'
            ? {
                expense_items: expenseItems.value
                  .filter(it => it.description.trim() !== '' && Number(it.unit_quantity) > 0)
                  .map(it => ({
                    description: it.description.trim(),
                    expense_category: it.expense_category || 'other',
                    unit_quantity: Number(it.unit_quantity),
                    unit_price: Number(it.unit_price) || 0,
                    tax_rate: Number(it.tax_rate) || 0,
                  })),
              }
            : {
                goods_receipt_ids: selectedReceiptIds.value,
                ...(itemPriceOverrides.length > 0 ? { item_price_overrides: itemPriceOverrides } : {}),
              }),
        }
      : {}),
  }

  loading.value = true
  try {
    const invoice = isEdit.value && props.selectedInvoice
      ? await purchaseInvoiceService.update(props.selectedInvoice.id, payload)
      : await purchaseInvoiceService.create(payload)
    emit('saved', invoice)
    open.value = false
  } catch (error) {
    const normalized = normalizeError(error)
    errors.value = normalized.errors
    generalError.value = normalized.message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      class="flex h-[94dvh] max-h-[97dvh] w-[calc(100vw-0.5rem)] max-w-[calc(100vw-0.5rem)] flex-col gap-0 overflow-hidden p-0 sm:w-[calc(100vw-2rem)] sm:max-w-6xl"
      @interact-outside.prevent
    >
      <DialogHeader class="shrink-0 border-b bg-muted/20 px-4 py-4 pr-12 sm:px-6">
        <div class="flex items-center gap-3">
          <div class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <HugeiconsIcon :icon="File01Icon" aria-hidden="true" />
          </div>
          <div class="min-w-0">
            <DialogTitle>{{ isEdit ? `Ubah Draft Faktur ${selectedInvoice?.document_number ?? ''}` : 'Faktur Pembelian Baru' }}</DialogTitle>
            <DialogDescription>
              {{ isEdit ? 'Perbarui informasi faktur. Penerimaan / rincian biaya yang ditagih tidak dapat diubah.' : 'Pilih sumber tagihan (penerimaan barang atau biaya non-stok), lalu lengkapi data faktur.' }}
            </DialogDescription>
          </div>
        </div>
        <div v-if="!isEdit" class="flex items-center gap-2 pt-2 text-xs">
          <Badge :variant="step === 1 ? 'default' : 'secondary'">
            {{ invoiceType === 'expense' ? '1. Rincian Biaya' : '1. Penerimaan' }}
          </Badge>
          <span class="h-px w-6 bg-border" />
          <Badge :variant="step === 2 ? 'default' : 'secondary'">2. Data Faktur</Badge>
        </div>
      </DialogHeader>

      <div v-if="loadingDetail" class="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div class="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-4 py-12 text-muted-foreground sm:px-6">
          <Spinner class="size-8" />
          <p class="text-sm">Memuat detail faktur pembelian...</p>
        </div>
        <div class="flex shrink-0 items-center justify-end gap-2 border-t bg-muted/25 px-4 py-3.5 sm:px-6">
          <Button type="button" variant="outline" @click="open = false">Batal</Button>
          <Button type="button" disabled><Spinner data-icon="inline-start" /> Simpan Perubahan</Button>
        </div>
      </div>

      <div v-else-if="detailLoadFailed" class="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-5 sm:px-6">
          <Alert variant="destructive">
            <HugeiconsIcon :icon="Alert02Icon" aria-hidden="true" />
            <AlertTitle>Gagal memuat faktur</AlertTitle>
            <AlertDescription>{{ generalError }}</AlertDescription>
          </Alert>
          <div>
            <Button type="button" variant="outline" @click="loadInvoice">Coba lagi</Button>
          </div>
        </div>
        <div class="flex shrink-0 items-center justify-end gap-2 border-t bg-muted/25 px-4 py-3.5 sm:px-6">
          <Button type="button" variant="outline" @click="open = false">Tutup</Button>
        </div>
      </div>

      <div v-else class="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-6">
        <Alert v-if="generalError" variant="destructive">
          <HugeiconsIcon :icon="Alert02Icon" aria-hidden="true" />
          <AlertTitle>{{ receiptLoadFailed ? 'Penerimaan gagal dimuat' : 'Faktur belum tersimpan' }}</AlertTitle>
          <AlertDescription class="flex flex-wrap items-center justify-between gap-3">
            <span>{{ generalError }}</span>
            <Button
              v-if="receiptLoadFailed && invoiceType === 'goods' && form.supplier_id"
              type="button"
              variant="outline"
              size="sm"
              @click="loadInvoiceableReceipts()"
            >
              Coba lagi
            </Button>
          </AlertDescription>
        </Alert>

        <template v-if="step === 1 && !isEdit">
          <!-- Mode Jenis Faktur: Barang (dari GR) vs Biaya / Jasa (Non-Stok) -->
          <div class="flex flex-col gap-1.5">
            <span class="text-xs font-medium text-muted-foreground">Jenis Faktur Pembelian</span>
            <Tabs
              :model-value="invoiceType"
              class="w-full max-w-lg"
              @update:model-value="val => setInvoiceType(val as 'goods' | 'expense')"
            >
              <TabsList class="grid h-auto! w-full grid-cols-2 items-center gap-1 rounded-lg border border-border/80 bg-muted/60 p-1">
                <TabsTrigger
                  value="goods"
                  :disabled="loading"
                  class="w-full items-center justify-center rounded-md border-0 px-3 py-1.5 text-center text-xs font-medium text-muted-foreground hover:text-foreground data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-xs dark:data-[state=active]:bg-primary dark:data-[state=active]:text-primary-foreground"
                >
                  Faktur Barang (dari GR)
                </TabsTrigger>
                <TabsTrigger
                  value="expense"
                  :disabled="loading"
                  class="w-full items-center justify-center rounded-md border-0 px-3 py-1.5 text-center text-xs font-medium text-muted-foreground hover:text-foreground data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-xs dark:data-[state=active]:bg-primary dark:data-[state=active]:text-primary-foreground"
                >
                  Faktur Biaya / Jasa (Non-Stok)
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <Field :data-invalid="!!errorFor('supplier_id')">
            <FieldLabel for="invoice-supplier" required>Supplier / Vendor</FieldLabel>
            <ComboboxSelect
              v-model="form.supplier_id"
              :options="supplierOptions"
              placeholder="Pilih supplier"
              search-placeholder="Cari supplier..."
              empty-text="Supplier tidak ditemukan."
              :disabled="loading || loadingReceipts"
              :aria-invalid="!!errorFor('supplier_id')"
            />
            <FieldError v-if="errorFor('supplier_id')">{{ errorFor('supplier_id') }}</FieldError>
          </Field>

          <!-- Mode Non-Stok / Expense Bill -->
          <section v-if="invoiceType === 'expense'" class="overflow-hidden rounded-xl border">
            <div class="flex flex-wrap items-center justify-between gap-2 bg-primary/5 px-4 py-3">
              <div>
                <h3 class="text-sm font-semibold">Rincian Biaya / Jasa Non-Stok</h3>
                <p class="text-xs text-muted-foreground">Tagihan jasa, ekspedisi, listrik, sewa, dll. Tidak memengaruhi stok gudang.</p>
              </div>
              <Button type="button" variant="outline" size="sm" @click="addExpenseItem">+ Tambah Baris</Button>
            </div>
            <div class="divide-y px-4 py-3">
              <div
                v-for="(exp, eIdx) in expenseItems"
                :key="exp.uid"
                class="grid items-start gap-2.5 py-3 first:pt-0 last:pb-0 sm:grid-cols-12"
              >
                <Field class="gap-1.5 sm:col-span-4" :data-invalid="!!errorFor(`expense_items.${eIdx}.description`)">
                  <FieldLabel class="text-xs leading-5" required>Deskripsi Biaya / Jasa</FieldLabel>
                  <Input v-model="exp.description" placeholder="Contoh: Jasa Kirim Ekspedisi" maxlength="255" :disabled="loading" />
                  <FieldError v-if="errorFor(`expense_items.${eIdx}.description`)">{{ errorFor(`expense_items.${eIdx}.description`) }}</FieldError>
                </Field>
                <Field class="gap-1.5 sm:col-span-2">
                  <FieldLabel class="text-xs leading-5">Kategori</FieldLabel>
                  <Select v-model="exp.expense_category" :disabled="loading">
                    <SelectTrigger class="w-full">
                      <SelectValue placeholder="Kategori" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem
                        v-for="opt in expenseCategoryOptions"
                        :key="opt.value"
                        :value="opt.value"
                      >
                        {{ opt.label }}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field class="gap-1.5 sm:col-span-2" :data-invalid="!!errorFor(`expense_items.${eIdx}.unit_quantity`)">
                  <FieldLabel class="text-xs leading-5">Qty</FieldLabel>
                  <NumberField
                    :model-value="exp.unit_quantity === '' ? undefined : Number(exp.unit_quantity)"
                    :min="0"
                    :step="1"
                    :format-options="{ maximumFractionDigits: 4 }"
                    locale="id-ID"
                    :disabled="loading"
                    @update:model-value="val => exp.unit_quantity = val === undefined || Number.isNaN(val) ? '' : val"
                  >
                    <NumberFieldContent>
                      <NumberFieldDecrement />
                      <NumberFieldInput placeholder="1" class="tabular-nums" />
                      <NumberFieldIncrement />
                    </NumberFieldContent>
                  </NumberField>
                  <FieldError v-if="errorFor(`expense_items.${eIdx}.unit_quantity`)">{{ errorFor(`expense_items.${eIdx}.unit_quantity`) }}</FieldError>
                </Field>
                <Field class="gap-1.5 sm:col-span-2" :data-invalid="!!errorFor(`expense_items.${eIdx}.unit_price`)">
                  <FieldLabel class="text-xs leading-5">Harga</FieldLabel>
                  <MoneyInput v-model="exp.unit_price" class="text-right" placeholder="0" :disabled="loading" />
                  <FieldError v-if="errorFor(`expense_items.${eIdx}.unit_price`)">{{ errorFor(`expense_items.${eIdx}.unit_price`) }}</FieldError>
                </Field>
                <Field class="gap-1.5 sm:col-span-1">
                  <FieldLabel class="text-xs leading-5">PPN%</FieldLabel>
                  <NumberField
                    :model-value="exp.tax_rate === '' ? undefined : Number(exp.tax_rate)"
                    :min="0"
                    :max="100"
                    :step="1"
                    :format-options="{ maximumFractionDigits: 2 }"
                    locale="id-ID"
                    :disabled="loading"
                    @update:model-value="val => exp.tax_rate = val === undefined || Number.isNaN(val) ? 0 : val"
                  >
                    <NumberFieldContent>
                      <NumberFieldInput placeholder="0" class="tabular-nums" />
                    </NumberFieldContent>
                  </NumberField>
                </Field>
                <div class="flex flex-col items-end gap-1.5 sm:col-span-1">
                  <span class="hidden text-xs leading-5 select-none sm:block" aria-hidden="true">&nbsp;</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    class="size-8 text-destructive hover:bg-destructive/10"
                    :disabled="loading || expenseItems.length === 1"
                    :aria-label="`Hapus baris biaya ${eIdx + 1}`"
                    @click="removeExpenseItem(eIdx)"
                  >
                    <HugeiconsIcon :icon="Delete03Icon" class="size-4" />
                  </Button>
                </div>
              </div>
            </div>
          </section>

          <section v-else class="overflow-hidden rounded-xl border">
            <div class="flex flex-wrap items-center justify-between gap-2 bg-primary/5 px-4 py-3">
              <div>
                <h3 class="text-sm font-semibold">Penerimaan Siap Difakturkan</h3>
                <p class="text-xs text-muted-foreground">Hanya penerimaan posted yang belum ditautkan ke faktur.</p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <Input
                  v-if="form.supplier_id"
                  v-model="receiptSearch"
                  placeholder="Cari no. GR / surat jalan..."
                  class="h-8 w-52 bg-background text-xs"
                  :disabled="loading"
                />
                <Badge variant="secondary" class="tabular-nums">{{ selectedReceiptIds.length }} dipilih</Badge>
              </div>
            </div>
            <div v-if="loadingReceipts" class="flex min-h-36 items-center justify-center gap-2 text-sm text-muted-foreground">
              <Spinner /> Memuat penerimaan...
            </div>
            <div v-else-if="!form.supplier_id" class="p-8 text-center text-sm text-muted-foreground">
              Pilih supplier untuk melihat penerimaan yang siap difakturkan.
            </div>
            <div v-else-if="invoiceableReceipts.length === 0" class="p-8 text-center text-sm text-muted-foreground">
              {{ receiptSearch.trim() ? 'Tidak ada penerimaan yang cocok dengan pencarian.' : 'Tidak ada penerimaan posted yang belum difakturkan untuk supplier ini.' }}
            </div>
            <div v-else class="max-h-72 divide-y overflow-y-auto">
              <div
                v-for="receipt in invoiceableReceipts"
                :key="receipt.id"
                class="flex cursor-pointer items-start gap-3 px-4 py-3 transition-colors hover:bg-muted/30"
                :class="selectedReceiptIds.includes(receipt.id) && 'bg-primary/[0.04]'"
                @click="toggleReceipt(receipt.id, !selectedReceiptIds.includes(receipt.id))"
              >
                <Checkbox
                  class="mt-0.5"
                  :model-value="selectedReceiptIds.includes(receipt.id)"
                  :disabled="loading"
                  @click.stop
                  @update:model-value="checked => toggleReceipt(receipt.id, checked)"
                />
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="font-medium">{{ receipt.document_number }}</span>
                    <span class="font-medium tabular-nums">{{ currencyFormat.format(Number(receipt.grand_total)) }}</span>
                  </div>
                  <div class="mt-1 flex flex-wrap gap-x-3 text-xs text-muted-foreground tabular-nums">
                    <span>{{ formatDateOnly(receipt.receipt_date) }}</span>
                    <span v-if="receipt.warehouse_name">Gudang: {{ receipt.warehouse_name }}</span>
                    <span v-if="receipt.delivery_note_number">Surat jalan: {{ receipt.delivery_note_number }}</span>
                  </div>
                </div>
              </div>
              <div v-if="receiptHasMore" class="flex items-center justify-between bg-muted/20 px-4 py-2.5 text-xs text-muted-foreground">
                <span class="tabular-nums">Menampilkan {{ invoiceableReceipts.length }} dari {{ receiptTotal }} GR</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  class="h-7 text-xs"
                  :disabled="loadingMoreReceipts"
                  @click="loadInvoiceableReceipts(undefined, false)"
                >
                  <Spinner v-if="loadingMoreReceipts" data-icon="inline-start" />
                  Muat lebih banyak
                </Button>
              </div>
            </div>
          </section>
        </template>

        <template v-else-if="step === 2">
          <Alert v-if="isEdit && currentInvoice" variant="default">
            <HugeiconsIcon :icon="CheckmarkCircleIcon" aria-hidden="true" />
            <AlertTitle>{{ currentInvoice.supplier_name }}</AlertTitle>
            <AlertDescription v-if="activeInvoiceType === 'expense'">
              Faktur Biaya / Jasa (Non-Stok) · {{ currentInvoice.items.length }} rincian biaya.
            </AlertDescription>
            <AlertDescription v-else>
              {{ formattedSelectedCount }} penerimaan ditagihkan:
              {{ currentInvoice.receipts.map(receipt => receipt.document_number).join(', ') }}
            </AlertDescription>
          </Alert>
          <div v-else class="rounded-lg border bg-muted/20 p-3 text-sm">
            <p class="font-medium">Supplier: {{ suppliers.find(supplier => String(supplier.id) === form.supplier_id)?.name }}</p>
            <p class="mt-1 text-xs text-muted-foreground">
              {{ activeInvoiceType === 'expense'
                ? `${expenseItems.filter(it => it.description.trim() !== '').length} baris biaya/jasa non-stok`
                : `${formattedSelectedCount} penerimaan barang dipilih` }}
            </p>
          </div>

          <div class="grid items-start gap-4 sm:grid-cols-2">
            <Field :data-invalid="!!errorFor('supplier_invoice_number')">
              <FieldLabel for="supplier-invoice-number" required>Nomor Faktur Supplier</FieldLabel>
              <Input
                id="supplier-invoice-number"
                v-model="form.supplier_invoice_number"
                maxlength="50"
                placeholder="Nomor pada faktur supplier"
                :disabled="loading"
                :aria-invalid="!!errorFor('supplier_invoice_number')"
              />
              <FieldError v-if="errorFor('supplier_invoice_number')">{{ errorFor('supplier_invoice_number') }}</FieldError>
            </Field>

            <Field :data-invalid="!!errorFor('invoice_date')">
              <FieldLabel for="supplier-invoice-date" required>Tanggal Faktur</FieldLabel>
              <DatePicker
                v-model="form.invoice_date"
                placeholder="Pilih tanggal faktur"
                :disabled="loading"
                :aria-invalid="!!errorFor('invoice_date')"
              />
              <FieldError v-if="errorFor('invoice_date')">{{ errorFor('invoice_date') }}</FieldError>
            </Field>

            <Field :data-invalid="!!errorFor('due_date')">
              <FieldLabel for="supplier-invoice-due-date">Jatuh Tempo (Opsional)</FieldLabel>
              <DatePicker
                v-model="form.due_date"
                placeholder="Pilih jatuh tempo"
                :min-date="form.invoice_date || undefined"
                clearable
                :disabled="loading"
                :aria-invalid="!!errorFor('due_date')"
              />
              <FieldError v-if="errorFor('due_date')">{{ errorFor('due_date') }}</FieldError>
              <p class="text-xs text-muted-foreground">Kosongkan untuk mengikuti tempo pembayaran supplier.</p>
            </Field>

            <Field :data-invalid="!!errorFor('rounding_amount')">
              <div class="flex items-center gap-1.5">
                <FieldLabel for="supplier-invoice-rounding">Pembulatan / Selisih (Rp)</FieldLabel>
                <Popover>
                  <PopoverTrigger as-child>
                    <button
                      type="button"
                      class="inline-flex size-4 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground"
                      aria-label="Info pembulatan / selisih"
                    >
                      <HugeiconsIcon :icon="Info" class="size-3.5" aria-hidden="true" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent class="w-72 space-y-1.5 p-3 text-xs">
                    <p class="font-semibold text-foreground">Cara Pakai Pembulatan / Selisih</p>
                    <p class="leading-relaxed text-muted-foreground">
                      Gunakan untuk menyamakan selisih koma/rupiah kecil antara hitungan sistem dan angka akhir pada kertas faktur supplier.
                    </p>
                    <p class="leading-relaxed text-muted-foreground">
                      Isi <strong class="text-foreground">positif (+)</strong> jika nota supplier lebih besar, atau <strong class="text-foreground">negatif (−)</strong> jika lebih kecil.
                    </p>
                  </PopoverContent>
                </Popover>
              </div>
              <NumberField
                :model-value="form.rounding_amount === '' ? undefined : Number(form.rounding_amount)"
                :step="1"
                :format-options="{ maximumFractionDigits: 2 }"
                locale="id-ID"
                :disabled="loading"
                @update:model-value="val => form.rounding_amount = val === undefined || Number.isNaN(val) ? 0 : val"
              >
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput placeholder="0" class="tabular-nums" :aria-invalid="!!errorFor('rounding_amount')" />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
              <FieldError v-if="errorFor('rounding_amount')">{{ errorFor('rounding_amount') }}</FieldError>
              <p class="text-xs text-muted-foreground">Boleh positif atau negatif.</p>
            </Field>

            <Field class="sm:col-span-2" :data-invalid="!!errorFor('notes')">
              <FieldLabel for="supplier-invoice-notes">Catatan (Opsional)</FieldLabel>
              <Textarea id="supplier-invoice-notes" v-model="form.notes" rows="2" maxlength="1000" placeholder="Catatan internal faktur" :disabled="loading" />
              <FieldError v-if="errorFor('notes')">{{ errorFor('notes') }}</FieldError>
            </Field>
          </div>

          <!-- Pajak B2B: NSFP & Potongan PPh (Opsional) -->
          <section class="space-y-3 rounded-xl border p-4">
            <div>
              <h4 class="text-sm font-semibold">Pajak B2B: Faktur Pajak (NSFP) &amp; Potongan PPh (Opsional)</h4>
              <p class="text-xs text-muted-foreground">
                Potongan PPh (mis. PPh 23 2%) dihitung dari DPP dan otomatis mengurangi sisa hutang bersih ke supplier.
              </p>
            </div>
            <div class="grid items-start gap-3 sm:grid-cols-2">
              <Field :data-invalid="!!errorFor('tax_invoice_number')">
                <FieldLabel>No. Seri Faktur Pajak (NSFP)</FieldLabel>
                <Input v-model="form.tax_invoice_number" maxlength="50" placeholder="010.001-26.12345678" :disabled="loading" />
                <FieldError v-if="errorFor('tax_invoice_number')">{{ errorFor('tax_invoice_number') }}</FieldError>
              </Field>
              <Field :data-invalid="!!errorFor('tax_invoice_date')">
                <FieldLabel>Tanggal Faktur Pajak</FieldLabel>
                <DatePicker v-model="form.tax_invoice_date" placeholder="Pilih tanggal NSFP" clearable :disabled="loading" />
                <FieldError v-if="errorFor('tax_invoice_date')">{{ errorFor('tax_invoice_date') }}</FieldError>
              </Field>
              <Field :data-invalid="!!errorFor('withholding_tax_type')">
                <FieldLabel>Jenis Potongan PPh</FieldLabel>
                <Select
                  :model-value="form.withholding_tax_type"
                  :disabled="loading"
                  @update:model-value="setWithholdingType"
                >
                  <SelectTrigger class="w-full" :aria-invalid="!!errorFor('withholding_tax_type')">
                    <SelectValue placeholder="Tanpa Potongan PPh" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem
                      v-for="opt in withholdingTaxOptions"
                      :key="opt.value"
                      :value="opt.value"
                    >
                      {{ opt.label }}
                    </SelectItem>
                  </SelectContent>
                </Select>
                <FieldError v-if="errorFor('withholding_tax_type')">{{ errorFor('withholding_tax_type') }}</FieldError>
              </Field>
              <Field :data-invalid="!!errorFor('withholding_tax_rate')">
                <FieldLabel>Tarif PPh (% dari DPP)</FieldLabel>
                <NumberField
                  :model-value="form.withholding_tax_rate === '' ? undefined : Number(form.withholding_tax_rate)"
                  :min="0"
                  :max="100"
                  :step="0.5"
                  :format-options="{ maximumFractionDigits: 2 }"
                  locale="id-ID"
                  :disabled="loading || form.withholding_tax_type === 'none'"
                  @update:model-value="val => form.withholding_tax_rate = val === undefined || Number.isNaN(val) ? 0 : val"
                >
                  <NumberFieldContent>
                    <NumberFieldDecrement />
                    <NumberFieldInput placeholder="0" class="tabular-nums" :aria-invalid="!!errorFor('withholding_tax_rate')" />
                    <NumberFieldIncrement />
                  </NumberFieldContent>
                </NumberField>
                <FieldError v-if="errorFor('withholding_tax_rate')">{{ errorFor('withholding_tax_rate') }}</FieldError>
              </Field>
            </div>
          </section>

          <Alert v-if="overrideWarning" class="border-amber-500/30 bg-amber-500/5 text-foreground">
            <AlertTitle>Info 3-Way Matching</AlertTitle>
            <AlertDescription class="text-xs text-muted-foreground">{{ overrideWarning }}</AlertDescription>
          </Alert>

          <!-- 3-Way Matching: Koreksi Harga Item vs GR (Khusus Faktur Barang Baru) -->
          <section v-if="!isEdit && invoiceType === 'goods' && (loadingOverrides || overrideRows.length > 0)" class="space-y-3 rounded-xl border p-4">
            <div>
              <h4 class="text-sm font-semibold">3-Way Matching: Verifikasi Harga Faktur vs Penerimaan (GR)</h4>
              <p class="text-xs text-muted-foreground">
                Ubah harga satuan hanya bila harga di faktur supplier berbeda dari saat penerimaan barang (selisih dicatat sebagai Price Variance).
              </p>
            </div>
            <div v-if="loadingOverrides" class="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground">
              <Spinner /> Memuat rincian item penerimaan...
            </div>
            <div v-else class="overflow-x-auto rounded-lg border">
              <table class="w-full min-w-[640px] text-xs">
                <thead class="bg-muted/50 text-left text-muted-foreground">
                  <tr>
                    <th class="p-2.5">GR / Produk</th>
                    <th class="p-2.5 text-right">Qty</th>
                    <th class="p-2.5 text-right">Harga GR</th>
                    <th class="w-44 p-2.5 text-right">Harga Faktur</th>
                    <th class="p-2.5 text-right">
                      <span class="inline-flex items-center justify-end gap-1">
                        <span>Selisih</span>
                        <Popover>
                          <PopoverTrigger as-child>
                            <button
                              type="button"
                              class="inline-flex size-4 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground"
                              aria-label="Info perhitungan selisih harga"
                            >
                              <HugeiconsIcon :icon="Info" class="size-3.5" aria-hidden="true" />
                            </button>
                          </PopoverTrigger>
                          <PopoverContent align="end" class="w-80 space-y-2 p-3 text-left text-xs font-normal normal-case">
                            <p class="font-semibold text-foreground">Perhitungan Selisih Harga (3-Way Matching)</p>
                            <p class="leading-relaxed text-muted-foreground">
                              Dihitung otomatis dari <strong class="text-foreground">Subtotal Baru − Subtotal GR</strong> (sebelum PPN). Jika GR inklusif pajak, harga faktur dikonversi ke basis sebelum PPN terlebih dahulu.
                            </p>
                            <ul class="space-y-1 text-muted-foreground">
                              <li><span class="font-medium text-amber-600 dark:text-amber-400">Positif (+)</span>: Harga faktur lebih mahal dari GR.</li>
                              <li><span class="font-medium text-emerald-600 dark:text-emerald-400">Negatif (−)</span>: Harga faktur lebih murah dari GR.</li>
                            </ul>
                            <p class="border-t pt-1.5 text-[11px] text-muted-foreground">
                              Selisih hanya memengaruhi nilai hutang faktur, tidak mengubah stok/HPP fisik yang sudah masuk saat GR.
                            </p>
                          </PopoverContent>
                        </Popover>
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody class="divide-y">
                  <tr v-for="row in overrideRows" :key="row.goods_receipt_item_id">
                    <td class="p-2.5">
                      <div class="font-medium">{{ row.product_label }}</div>
                      <div class="text-[11px] text-muted-foreground">{{ row.goods_receipt_number }}</div>
                    </td>
                    <td class="p-2.5 text-right tabular-nums">{{ quantityFormat.format(row.unit_quantity) }} {{ row.unit_name }}</td>
                    <td class="p-2.5 text-right tabular-nums">{{ currencyFormat.format(row.receipt_unit_price) }}</td>
                    <td class="p-2.5">
                      <MoneyInput v-model="row.unit_price" class="text-right" placeholder="0" :disabled="loading" />
                    </td>
                    <td class="p-2.5 text-right font-medium tabular-nums">
                      <template v-if="Math.abs(calcOverrideLine(row).variance) > 0.01">
                        <span
                          :class="calcOverrideLine(row).variance > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'"
                        >
                          {{ calcOverrideLine(row).variance > 0 ? '+' : '' }}{{ currencyFormat.format(Math.round(calcOverrideLine(row).variance)) }}
                        </span>
                        <span
                          v-if="calcOverrideLine(row).variancePct !== 0"
                          class="block text-[10px] font-normal text-muted-foreground"
                        >
                          ({{ calcOverrideLine(row).variancePct > 0 ? '+' : '' }}{{ calcOverrideLine(row).variancePct }}%)
                        </span>
                      </template>
                      <span v-else class="text-muted-foreground">—</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section class="ml-auto grid w-full max-w-md gap-2 rounded-xl border bg-muted/20 p-4 text-sm tabular-nums">
            <div class="flex justify-between">
              <span class="text-muted-foreground">{{ activeInvoiceType === 'expense' ? 'Subtotal biaya' : 'Subtotal penerimaan' }}</span>
              <span>{{ currencyFormat.format(Math.round(totals.subtotal)) }}</span>
            </div>
            <div v-if="totals.discount > 0" class="flex justify-between text-destructive">
              <span>Diskon dokumen</span>
              <span>-{{ currencyFormat.format(Math.round(totals.discount)) }}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-muted-foreground">Pajak (PPN)</span>
              <span>{{ currencyFormat.format(Math.round(totals.tax)) }}</span>
            </div>
            <div v-if="Math.abs(totals.varianceTotal) > 0.01" class="flex justify-between text-amber-700 dark:text-amber-400">
              <span>Selisih Harga (3-Way Matching)</span>
              <span>{{ totals.varianceTotal > 0 ? '+' : '' }}{{ currencyFormat.format(Math.round(totals.varianceTotal)) }}</span>
            </div>
            <div v-if="totals.whtAmount > 0" class="flex justify-between text-amber-700 dark:text-amber-400">
              <span>Potongan PPh</span>
              <span>-{{ currencyFormat.format(Math.round(totals.whtAmount)) }}</span>
            </div>
            <div v-if="totals.rounding !== 0" class="flex justify-between">
              <span class="text-muted-foreground">Pembulatan</span>
              <span>{{ currencyFormat.format(Math.round(totals.rounding)) }}</span>
            </div>
            <div class="flex justify-between border-t pt-2 text-base font-semibold">
              <span>Total Faktur (Net Payable)</span>
              <span class="text-primary">{{ currencyFormat.format(Math.round(totals.grand)) }}</span>
            </div>
            <p class="text-xs text-muted-foreground">Total final dihitung ulang oleh server saat disimpan.</p>
          </section>
        </template>
      </div>

      <div class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t bg-muted/25 px-4 py-3.5 sm:px-6">
        <Button type="button" variant="outline" :disabled="loading" @click="open = false">Batal</Button>
        <div class="flex items-center gap-2">
          <Button v-if="step === 2 && !isEdit" type="button" variant="outline" :disabled="loading" @click="backToReceipts">
            {{ invoiceType === 'expense' ? 'Kembali ke Rincian Biaya' : 'Kembali ke Penerimaan' }}
          </Button>
          <Button
            v-if="step === 1 && !isEdit"
            type="button"
            :disabled="loading || (invoiceType === 'goods' && (loadingReceipts || receiptLoadFailed))"
            @click="continueToDetails"
          >
            Lanjutkan
          </Button>
          <Button
            v-else-if="step === 2"
            type="button"
            :disabled="loading || loadingDetail || (isEdit && !currentInvoice)"
            @click="submit"
          >
            <Spinner v-if="loading" data-icon="inline-start" />
            {{ loading ? 'Menyimpan...' : isEdit ? 'Simpan Perubahan' : 'Simpan Draft Faktur' }}
          </Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
