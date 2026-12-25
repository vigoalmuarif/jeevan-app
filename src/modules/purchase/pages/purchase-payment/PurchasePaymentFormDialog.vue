<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Alert02Icon, CreditCardIcon, Wallet01Icon } from '@hugeicons/core-free-icons'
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import { normalizeError } from '@/lib/errors'
import { purchasePaymentService } from '../../services/purchase-payment.service'
import { supplierCreditService } from '../../services/supplier-credit.service'
import { cashBankAccountService } from '@/modules/settings/services/cash-bank-account.service'
import { paymentMethodService } from '@/modules/settings/services/payment-method.service'
import type { CashBankAccountItem, PaymentMethodItem } from '@/modules/settings/types/payment-master.types'
import type { PayablePurchaseInvoice, PurchasePayment, PurchasePaymentMethod, PurchasePaymentPayload } from '../../types/purchase-payment.types'
import type { PurchaseInvoiceSupplier } from '../../types/purchase-invoice.types'

const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  suppliers: PurchaseInvoiceSupplier[]
  initialSupplierId?: number
  initialInvoiceId?: number
}>()
const emit = defineEmits<{ saved: [payment: PurchasePayment] }>()

const staticPaymentMethods: Array<{ value: PurchasePaymentMethod; label: string }> = [
  { value: 'cash', label: 'Tunai' },
  { value: 'transfer', label: 'Transfer Bank' },
  { value: 'giro', label: 'Giro / Cek' },
  { value: 'supplier_credit', label: 'Saldo Kredit / Deposit Supplier' },
  { value: 'other', label: 'Lainnya' },
]

const masterMethods = ref<PaymentMethodItem[]>([])
const masterAccounts = ref<CashBankAccountItem[]>([])

function mapCategoryToPurchaseEnum(category: string): PurchasePaymentMethod {
  if (category === 'cash') return 'cash'
  if (category === 'bank_transfer') return 'transfer'
  if (category === 'giro') return 'giro'
  return 'other'
}

const methodSelectOptions = computed<Array<{ key: string; label: string; enumValue: PurchasePaymentMethod; masterId: number | null; accountId: number | null }>>(() => {
  if (masterMethods.value.length > 0) {
    return [
      ...masterMethods.value.map(m => ({
        key: `master:${m.id}`,
        label: m.name,
        enumValue: mapCategoryToPurchaseEnum(m.category),
        masterId: m.id,
        accountId: m.cash_bank_account_id ?? null,
      })),
      {
        key: 'enum:supplier_credit',
        label: 'Saldo Kredit / Deposit Supplier',
        enumValue: 'supplier_credit',
        masterId: null,
        accountId: null,
      },
    ]
  }
  return staticPaymentMethods.map(m => ({
    key: `enum:${m.value}`,
    label: m.label,
    enumValue: m.value,
    masterId: null,
    accountId: null,
  }))
})

const NONE_ACCOUNT = '__none__'

const accountOptions = computed(() => [
  { value: NONE_ACCOUNT, label: 'Otomatis / Tidak Dipilih' },
  ...masterAccounts.value.map(a => ({
    value: String(a.id),
    label: `${a.name} (${a.code})`,
  })),
])

const supplierOptions = computed(() => props.suppliers.map(supplier => ({
  value: String(supplier.id),
  label: `${supplier.name}${supplier.code ? ` (${supplier.code})` : ''}`,
})))

function round4(value: number): number {
  return Math.round(value * 10000) / 10000
}

function currentLocalDate(): string {
  const date = new Date()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

let invoicesRequestSeq = 0

const form = ref({
  supplier_id: '',
  payment_date: currentLocalDate() as string | null,
  payment_method: 'transfer' as PurchasePaymentMethod,
  payment_method_id: null as number | null,
  cash_bank_account_id: NONE_ACCOUNT as string,
  method_select_key: 'enum:transfer' as string,
  amount: '' as number | string,
  reference_number: '',
  notes: '',
})
const payableInvoices = ref<PayablePurchaseInvoice[]>([])
const supplierCreditBalance = ref<number>(0)
const selectedInvoiceIds = ref<number[]>([])
const loadingInvoices = ref(false)
const loading = ref(false)
const loadFailed = ref(false)
const errors = ref<Record<string, string>>({})
const generalError = ref('')

const currencyFormat = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })
const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' })

function formatDateOnly(value: string | null | undefined): string {
  if (!value) return '—'
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(parsed.getTime()) ? value : dateFormat.format(parsed)
}

const selectedInvoices = computed(() => payableInvoices.value.filter(invoice => selectedInvoiceIds.value.includes(invoice.id)))
const selectedMaximum = computed(() => round4(
  selectedInvoices.value.reduce((sum, invoice) => sum + Number(invoice.balance_amount), 0),
))
const allSelected = computed(() =>
  payableInvoices.value.length > 0 && selectedInvoiceIds.value.length === payableInvoices.value.length,
)

const allocations = computed(() => {
  let remaining = round4(Number(form.value.amount) || 0)
  if (!Number.isFinite(remaining) || remaining <= 0) return []
  const rows: Array<{ purchase_invoice_id: number; amount: number }> = []
  for (const invoice of payableInvoices.value) {
    if (!selectedInvoiceIds.value.includes(invoice.id) || remaining <= 0) continue
    const balance = round4(Number(invoice.balance_amount))
    const amount = round4(Math.min(balance, remaining))
    if (amount > 0) rows.push({ purchase_invoice_id: invoice.id, amount })
    remaining = round4(remaining - amount)
  }
  return rows
})

const allocatedTotal = computed(() => round4(
  allocations.value.reduce((sum, allocation) => sum + allocation.amount, 0),
))
const undistributedAmount = computed(() => {
  const diff = round4((Number(form.value.amount) || 0) - allocatedTotal.value)
  return diff > 0.0001 ? diff : 0
})
const exceedsCreditBalance = computed(() =>
  form.value.payment_method === 'supplier_credit'
  && (Number(form.value.amount) || 0) > round4(supplierCreditBalance.value) + 0.0001,
)

function applyDefaultMethodSelection() {
  const preferred =
    masterMethods.value.find(m => m.is_default_purchase) ??
    masterMethods.value.find(m => m.category === 'bank_transfer') ??
    masterMethods.value[0]

  if (preferred) {
    form.value.method_select_key = `master:${preferred.id}`
    form.value.payment_method_id = preferred.id
    form.value.payment_method = mapCategoryToPurchaseEnum(preferred.category)
    form.value.cash_bank_account_id = preferred.cash_bank_account_id ? String(preferred.cash_bank_account_id) : NONE_ACCOUNT
  } else {
    form.value.method_select_key = 'enum:transfer'
    form.value.payment_method_id = null
    form.value.payment_method = 'transfer'
    form.value.cash_bank_account_id = NONE_ACCOUNT
  }
}

function resetForm() {
  invoicesRequestSeq += 1
  form.value = {
    supplier_id: props.initialSupplierId ? String(props.initialSupplierId) : '',
    payment_date: currentLocalDate(),
    payment_method: 'transfer',
    payment_method_id: null,
    cash_bank_account_id: NONE_ACCOUNT,
    method_select_key: 'enum:transfer',
    amount: '',
    reference_number: '',
    notes: '',
  }
  applyDefaultMethodSelection()
  payableInvoices.value = []
  supplierCreditBalance.value = 0
  selectedInvoiceIds.value = []
  loadingInvoices.value = false
  loadFailed.value = false
  errors.value = {}
  generalError.value = ''
}

async function loadPayableInvoices() {
  if (!form.value.supplier_id) {
    payableInvoices.value = []
    supplierCreditBalance.value = 0
    selectedInvoiceIds.value = []
    return
  }
  const seq = ++invoicesRequestSeq
  const supplierId = Number(form.value.supplier_id)
  loadingInvoices.value = true
  loadFailed.value = false
  generalError.value = ''
  selectedInvoiceIds.value = []
  supplierCreditBalance.value = 0
  form.value.amount = ''
  try {
    const [invoices, creditDetail] = await Promise.all([
      purchasePaymentService.getPayableInvoices(supplierId),
      supplierCreditService.getSupplierDetail(supplierId).catch(() => null),
    ])
    if (seq !== invoicesRequestSeq || !open.value) return
    payableInvoices.value = invoices
    supplierCreditBalance.value = creditDetail ? round4(Number(creditDetail.balance) || 0) : 0
    const preferredInvoice = props.initialInvoiceId
      ? payableInvoices.value.find(invoice => invoice.id === props.initialInvoiceId)
      : undefined
    selectedInvoiceIds.value = preferredInvoice
      ? [preferredInvoice.id]
      : payableInvoices.value.map(invoice => invoice.id)
    if (preferredInvoice) form.value.amount = round4(Number(preferredInvoice.balance_amount))
  } catch (error) {
    if (seq !== invoicesRequestSeq || !open.value) return
    loadFailed.value = true
    generalError.value = normalizeError(error).message
  } finally {
    if (seq === invoicesRequestSeq) {
      loadingInvoices.value = false
    }
  }
}

async function loadPaymentMasterOptions() {
  const [methodsRes, accountsRes] = await Promise.all([
    paymentMethodService.options('purchase').catch(() => [] as PaymentMethodItem[]),
    cashBankAccountService.options().catch(() => [] as CashBankAccountItem[]),
  ])
  masterMethods.value = methodsRes
  masterAccounts.value = accountsRes
  applyDefaultMethodSelection()
}

watch(open, async isOpen => {
  if (!isOpen) return
  resetForm()
  await loadPaymentMasterOptions()
  if (form.value.supplier_id) await loadPayableInvoices()
})

async function handleSupplierChange(value: string | number | null) {
  form.value.supplier_id = value === null ? '' : String(value)
  supplierCreditBalance.value = 0
  if (!form.value.supplier_id) {
    invoicesRequestSeq += 1
    payableInvoices.value = []
    selectedInvoiceIds.value = []
    form.value.amount = ''
    return
  }
  errors.value = {}
  await loadPayableInvoices()
}

function toggleInvoice(invoiceId: number, checked: boolean | 'indeterminate') {
  const isChecked = checked === true
  selectedInvoiceIds.value = isChecked
    ? [...new Set([...selectedInvoiceIds.value, invoiceId])]
    : selectedInvoiceIds.value.filter(id => id !== invoiceId)
}

function toggleAllInvoices() {
  if (allSelected.value) {
    selectedInvoiceIds.value = []
  } else {
    selectedInvoiceIds.value = payableInvoices.value.map(invoice => invoice.id)
  }
}

function fillFullAmount() {
  if (selectedMaximum.value <= 0) return
  if (form.value.payment_method === 'supplier_credit') {
    form.value.amount = round4(Math.min(selectedMaximum.value, supplierCreditBalance.value))
  } else {
    form.value.amount = selectedMaximum.value
  }
}

function setPaymentMethod(val: unknown) {
  const key = String(val)
  const valid = methodSelectOptions.value.find(m => m.key === key)
  if (!valid) return
  form.value.method_select_key = valid.key
  form.value.payment_method = valid.enumValue
  form.value.payment_method_id = valid.masterId
  if (valid.enumValue === 'supplier_credit') {
    form.value.cash_bank_account_id = NONE_ACCOUNT
  } else if (valid.accountId) {
    form.value.cash_bank_account_id = String(valid.accountId)
  }
}

function errorFor(field: string) {
  return errors.value[field] ?? ''
}

async function submit() {
  errors.value = {}
  generalError.value = ''
  if (!form.value.supplier_id) {
    errors.value.supplier_id = 'Pilih supplier terlebih dahulu.'
    return
  }
  if (!form.value.payment_date) {
    errors.value.payment_date = 'Tanggal pembayaran wajib diisi.'
    return
  }
  const amount = round4(Number(form.value.amount) || 0)
  if (!Number.isFinite(amount) || amount <= 0) {
    errors.value.amount = 'Masukkan nominal pembayaran lebih dari 0.'
    return
  }
  if (!allocations.value.length) {
    errors.value.amount = 'Nominal pembayaran tidak dapat dialokasikan. Pilih faktur yang akan dibayar.'
    return
  }
  if (undistributedAmount.value > 0) {
    errors.value.amount = 'Nominal pembayaran melebihi sisa hutang faktur yang dipilih.'
    return
  }
  if (exceedsCreditBalance.value) {
    errors.value.amount = `Nominal melebihi saldo kredit supplier tersedia (${currencyFormat.format(supplierCreditBalance.value)}).`
    return
  }

  const payload: PurchasePaymentPayload = {
    supplier_id: Number(form.value.supplier_id),
    payment_date: form.value.payment_date,
    payment_method: form.value.payment_method,
    ...(form.value.payment_method_id ? { payment_method_id: form.value.payment_method_id } : {}),
    ...(form.value.payment_method !== 'supplier_credit' && form.value.cash_bank_account_id !== NONE_ACCOUNT
      ? { cash_bank_account_id: Number(form.value.cash_bank_account_id) }
      : {}),
    reference_number: form.value.reference_number.trim() || null,
    notes: form.value.notes.trim() || null,
    amount: allocatedTotal.value,
    allocations: allocations.value,
  }

  loading.value = true
  try {
    const payment = await purchasePaymentService.create(payload)
    emit('saved', payment)
    open.value = false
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
      class="flex h-[94dvh] max-h-[97dvh] w-[calc(100vw-0.5rem)] max-w-[calc(100vw-0.5rem)] flex-col gap-0 overflow-hidden p-0 sm:w-[calc(100vw-2rem)] sm:max-w-3xl"
      @interact-outside.prevent
    >
      <DialogHeader class="shrink-0 border-b bg-muted/20 px-4 py-4 pr-12 sm:px-6">
        <div class="flex items-center gap-3">
          <div class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <HugeiconsIcon :icon="CreditCardIcon" aria-hidden="true" />
          </div>
          <div class="min-w-0">
            <DialogTitle>Pembayaran Supplier</DialogTitle>
            <DialogDescription>Pembayaran langsung diposting. Nominal dialokasikan otomatis secara FIFO berdasarkan jatuh tempo terdekat.</DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <div class="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-6">
        <Alert v-if="generalError" variant="destructive">
          <HugeiconsIcon :icon="Alert02Icon" aria-hidden="true" />
          <AlertTitle>{{ loadFailed ? 'Faktur terutang gagal dimuat' : 'Pembayaran belum tersimpan' }}</AlertTitle>
          <AlertDescription class="flex flex-wrap items-center justify-between gap-3">
            <span>{{ generalError }}</span>
            <Button v-if="loadFailed && form.supplier_id" type="button" variant="outline" size="sm" @click="loadPayableInvoices">Coba lagi</Button>
          </AlertDescription>
        </Alert>

        <div class="grid items-start gap-4 sm:grid-cols-2">
          <Field :data-invalid="!!errorFor('supplier_id')" class="sm:col-span-2">
            <FieldLabel required>Supplier</FieldLabel>
            <ComboboxSelect
              v-model="form.supplier_id"
              :options="supplierOptions"
              placeholder="Pilih supplier"
              search-placeholder="Cari supplier..."
              empty-text="Supplier tidak ditemukan."
              :disabled="loading || loadingInvoices"
              :aria-invalid="!!errorFor('supplier_id')"
              @update:model-value="handleSupplierChange"
            />
            <FieldError v-if="errorFor('supplier_id')">{{ errorFor('supplier_id') }}</FieldError>
          </Field>

          <Field :data-invalid="!!errorFor('payment_date')">
            <FieldLabel for="payment-date" required>Tanggal Pembayaran</FieldLabel>
            <DatePicker
              v-model="form.payment_date"
              placeholder="Pilih tanggal pembayaran"
              :disabled="loading"
              :aria-invalid="!!errorFor('payment_date')"
            />
            <FieldError v-if="errorFor('payment_date')">{{ errorFor('payment_date') }}</FieldError>
          </Field>

          <Field :data-invalid="!!errorFor('payment_method') || !!errorFor('payment_method_id')">
            <FieldLabel required>Metode Pembayaran</FieldLabel>
            <Select
              :model-value="form.method_select_key"
              :disabled="loading"
              @update:model-value="setPaymentMethod"
            >
              <SelectTrigger class="w-full" :aria-invalid="!!errorFor('payment_method') || !!errorFor('payment_method_id')">
                <SelectValue placeholder="Pilih metode pembayaran" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="method in methodSelectOptions"
                  :key="method.key"
                  :value="method.key"
                >
                  {{ method.label }}
                </SelectItem>
              </SelectContent>
            </Select>
            <FieldError v-if="errorFor('payment_method') || errorFor('payment_method_id')">
              {{ errorFor('payment_method') || errorFor('payment_method_id') }}
            </FieldError>
          </Field>

          <Field
            v-if="form.payment_method !== 'supplier_credit' && masterAccounts.length > 0"
            :data-invalid="!!errorFor('cash_bank_account_id')"
            class="sm:col-span-2"
          >
            <FieldLabel>Akun Kas / Bank Sumber Dana</FieldLabel>
            <ComboboxSelect
              :model-value="form.cash_bank_account_id"
              :options="accountOptions"
              placeholder="Pilih akun kas/bank (opsional)"
              :disabled="loading"
              @update:model-value="(val) => { form.cash_bank_account_id = String(val) }"
            />
            <FieldError v-if="errorFor('cash_bank_account_id')">{{ errorFor('cash_bank_account_id') }}</FieldError>
          </Field>

          <!-- Info Saldo Kredit / Deposit Supplier -->
          <div
            v-if="form.supplier_id && (form.payment_method === 'supplier_credit' || supplierCreditBalance > 0)"
            class="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs sm:col-span-2"
            :class="exceedsCreditBalance
              ? 'border-destructive/50 bg-destructive/5 text-destructive'
              : 'border-primary/30 bg-primary/5 text-foreground'"
          >
            <div class="flex items-center gap-2">
              <HugeiconsIcon :icon="Wallet01Icon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
              <span>Saldo Kredit / Deposit Supplier Tersedia:</span>
            </div>
            <span class="font-semibold tabular-nums">{{ currencyFormat.format(supplierCreditBalance) }}</span>
          </div>

          <Field :data-invalid="!!errorFor('amount') || exceedsCreditBalance" class="sm:col-span-2">
            <div class="flex items-center justify-between gap-2">
              <FieldLabel for="payment-amount" required>Nominal Pembayaran</FieldLabel>
              <Button
                v-if="selectedMaximum > 0"
                type="button"
                variant="link"
                size="sm"
                class="h-auto p-0 text-xs"
                :disabled="loading || loadingInvoices || (form.payment_method === 'supplier_credit' && supplierCreditBalance <= 0)"
                @click="fillFullAmount"
              >
                Bayar Penuh ({{ currencyFormat.format(form.payment_method === 'supplier_credit' ? Math.min(selectedMaximum, supplierCreditBalance) : selectedMaximum) }})
              </Button>
            </div>
            <MoneyInput
              v-model="form.amount"
              class="w-full text-right"
              placeholder="Masukkan nominal pembayaran"
              :disabled="loading || loadingInvoices || selectedInvoiceIds.length === 0"
            />
            <FieldError v-if="errorFor('amount')">{{ errorFor('amount') }}</FieldError>
            <p v-else-if="exceedsCreditBalance" class="text-xs text-destructive">
              Nominal melebihi saldo kredit supplier tersedia ({{ currencyFormat.format(supplierCreditBalance) }}).
            </p>
            <p class="text-xs text-muted-foreground tabular-nums">
              Maksimal untuk faktur terpilih: <strong class="text-foreground">{{ currencyFormat.format(selectedMaximum) }}</strong>. Alokasi dilakukan FIFO berdasarkan jatuh tempo.
            </p>
          </Field>

          <Field :data-invalid="!!errorFor('reference_number')">
            <FieldLabel for="payment-reference">No. Referensi (Opsional)</FieldLabel>
            <Input
              id="payment-reference"
              v-model="form.reference_number"
              maxlength="50"
              placeholder="No. transfer / giro"
              :disabled="loading"
              :aria-invalid="!!errorFor('reference_number')"
            />
            <FieldError v-if="errorFor('reference_number')">{{ errorFor('reference_number') }}</FieldError>
          </Field>

          <Field :data-invalid="!!errorFor('notes')">
            <FieldLabel for="payment-notes">Catatan (Opsional)</FieldLabel>
            <Input
              id="payment-notes"
              v-model="form.notes"
              maxlength="1000"
              placeholder="Catatan pembayaran"
              :disabled="loading"
              :aria-invalid="!!errorFor('notes')"
            />
            <FieldError v-if="errorFor('notes')">{{ errorFor('notes') }}</FieldError>
          </Field>
        </div>

        <section class="overflow-hidden rounded-xl border">
          <div class="flex flex-wrap items-center justify-between gap-2 bg-primary/5 px-4 py-3">
            <div>
              <h3 class="text-sm font-semibold">Faktur Terutang</h3>
              <p class="text-xs text-muted-foreground">Pilih faktur yang akan menerima alokasi pembayaran.</p>
            </div>
            <div class="flex items-center gap-2">
              <Button
                v-if="payableInvoices.length > 0"
                type="button"
                variant="ghost"
                size="sm"
                class="h-7 px-2 text-xs"
                :disabled="loading"
                @click="toggleAllInvoices"
              >
                {{ allSelected ? 'Kosongkan' : 'Pilih Semua' }}
              </Button>
              <Badge variant="secondary" class="tabular-nums">{{ selectedInvoiceIds.length }} dipilih</Badge>
            </div>
          </div>
          <div v-if="loadingInvoices" class="flex min-h-32 items-center justify-center gap-2 text-sm text-muted-foreground">
            <Spinner /> Memuat faktur terutang...
          </div>
          <div v-else-if="!form.supplier_id" class="p-7 text-center text-sm text-muted-foreground">
            Pilih supplier untuk melihat faktur yang belum lunas.
          </div>
          <div v-else-if="payableInvoices.length === 0" class="p-7 text-center text-sm text-muted-foreground">
            Supplier ini tidak memiliki faktur posted dengan sisa hutang.
          </div>
          <div v-else class="max-h-64 divide-y overflow-y-auto">
            <div
              v-for="invoice in payableInvoices"
              :key="invoice.id"
              class="flex cursor-pointer items-start gap-3 px-4 py-3 transition-colors hover:bg-muted/30"
              :class="selectedInvoiceIds.includes(invoice.id) && 'bg-primary/[0.04]'"
              @click="toggleInvoice(invoice.id, !selectedInvoiceIds.includes(invoice.id))"
            >
              <Checkbox
                class="mt-0.5"
                :model-value="selectedInvoiceIds.includes(invoice.id)"
                :disabled="loading"
                @click.stop
                @update:model-value="checked => toggleInvoice(invoice.id, checked)"
              />
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="font-medium">{{ invoice.document_number }} <span class="font-normal text-muted-foreground">· {{ invoice.supplier_invoice_number }}</span></span>
                  <span class="font-medium tabular-nums">{{ currencyFormat.format(Number(invoice.balance_amount)) }}</span>
                </div>
                <div class="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground tabular-nums">
                  <span>Jatuh tempo: {{ formatDateOnly(invoice.due_date) }}</span>
                  <Badge v-if="invoice.is_overdue" variant="destructive" class="h-5">Terlambat</Badge>
                  <span>Sudah dibayar {{ currencyFormat.format(Number(invoice.paid_amount)) }}</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section v-if="allocations.length" class="space-y-2 rounded-xl border bg-muted/20 p-4">
          <div class="flex items-center justify-between gap-3">
            <h3 class="text-sm font-semibold">Pratinjau Alokasi FIFO</h3>
            <span class="text-sm font-semibold text-primary tabular-nums">{{ currencyFormat.format(allocatedTotal) }}</span>
          </div>
          <div v-for="allocation in allocations" :key="allocation.purchase_invoice_id" class="flex justify-between gap-3 text-sm tabular-nums">
            <span class="min-w-0 truncate text-muted-foreground">{{ payableInvoices.find(invoice => invoice.id === allocation.purchase_invoice_id)?.document_number }}</span>
            <span>{{ currencyFormat.format(allocation.amount) }}</span>
          </div>
          <p v-if="undistributedAmount > 0" class="border-t pt-2 text-sm text-destructive tabular-nums">
            Sisa {{ currencyFormat.format(undistributedAmount) }} tidak dapat dialokasikan karena melebihi saldo faktur terpilih.
          </p>
        </section>

        <Alert>
          <HugeiconsIcon :icon="Alert02Icon" aria-hidden="true" />
          <AlertTitle>Pembayaran bersifat final</AlertTitle>
          <AlertDescription>Pembayaran akan langsung dicatat dan tidak dapat diedit atau dihapus. Kesalahan dikoreksi dengan membatalkan pembayaran.</AlertDescription>
        </Alert>
      </div>

      <div class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t bg-muted/25 px-4 py-3.5 sm:px-6">
        <Button type="button" variant="outline" :disabled="loading" @click="open = false">Batal</Button>
        <Button
          type="button"
          :disabled="loading || loadingInvoices || loadFailed || !allocations.length || undistributedAmount > 0 || exceedsCreditBalance"
          @click="submit"
        >
          <Spinner v-if="loading" data-icon="inline-start" />
          {{ loading ? 'Menyimpan...' : 'Simpan Pembayaran' }}
        </Button>
      </div>
    </DialogContent>
  </Dialog>
</template>
