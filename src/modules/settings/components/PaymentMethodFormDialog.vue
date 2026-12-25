<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Alert02Icon, CreditCardIcon } from '@hugeicons/core-free-icons'
import { toast } from 'vue-sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import ComboboxSelect from '@/components/ui/combobox/ComboboxSelect.vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import MoneyInput from '@/components/ui/input-group/MoneyInput.vue'
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@/components/ui/number-field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { normalizeError } from '@/lib/errors'
import { cashBankAccountService } from '../services/cash-bank-account.service'
import { paymentMethodService } from '../services/payment-method.service'
import type {
  CashBankAccountItem,
  PaymentMethodCategory,
  PaymentMethodItem,
  PaymentMethodPayload,
  PaymentMethodScope,
} from '../types/payment-master.types'

const NONE_ACCOUNT = '__none__'

const props = defineProps<{
  open: boolean
  editingMethod: PaymentMethodItem | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  saved: [method: PaymentMethodItem]
}>()

const saving = ref(false)
const generalError = ref('')
const errors = ref<Record<string, string>>({})
const accounts = ref<CashBankAccountItem[]>([])

const form = reactive<{
  code: string
  name: string
  category: PaymentMethodCategory
  scope: PaymentMethodScope
  cash_bank_account_id: string
  mdr_rate: number
  fixed_fee: number | ''
  requires_reference: boolean
  is_default_sales: boolean
  is_default_purchase: boolean
  is_active: boolean
  description: string
  sort_order: number
}>({
  code: '',
  name: '',
  category: 'qris',
  scope: 'both',
  cash_bank_account_id: NONE_ACCOUNT,
  mdr_rate: 0,
  fixed_fee: 0,
  requires_reference: false,
  is_default_sales: false,
  is_default_purchase: false,
  is_active: true,
  description: '',
  sort_order: 0,
})

const isEdit = computed(() => props.editingMethod !== null)

const categoryOptions = [
  { value: 'cash', label: 'Tunai' },
  { value: 'qris', label: 'QRIS' },
  { value: 'bank_transfer', label: 'Transfer Bank' },
  { value: 'debit_card', label: 'Kartu Debit / EDC' },
  { value: 'credit_card', label: 'Kartu Kredit / EDC' },
  { value: 'ewallet', label: 'E-Wallet' },
  { value: 'giro', label: 'Giro / Cek' },
  { value: 'other', label: 'Lainnya' },
] as const

const scopeOptions = [
  { value: 'both', label: 'Penjualan & Pembelian' },
  { value: 'sales', label: 'Penjualan (POS) Saja' },
  { value: 'purchase', label: 'Pembelian Saja' },
] as const

const accountOptions = computed(() => [
  { value: NONE_ACCOUNT, label: 'Belum ditautkan ke akun' },
  ...accounts.value.map((a) => ({
    value: String(a.id),
    label: `${a.name} (${a.code})`,
  })),
])

const canBeDefaultSales = computed(
  () => form.is_active && (form.scope === 'sales' || form.scope === 'both'),
)
const canBeDefaultPurchase = computed(
  () => form.is_active && (form.scope === 'purchase' || form.scope === 'both'),
)

async function loadAccounts() {
  try {
    accounts.value = await cashBankAccountService.options()
  } catch {
    accounts.value = []
  }
}

watch(
  () => [props.open, props.editingMethod] as const,
  ([isOpen, item]) => {
    if (!isOpen) return
    generalError.value = ''
    errors.value = {}
    void loadAccounts()
    if (item) {
      form.code = item.code
      form.name = item.name
      form.category = item.category
      form.scope = item.scope
      form.cash_bank_account_id = item.cash_bank_account_id ? String(item.cash_bank_account_id) : NONE_ACCOUNT
      form.mdr_rate = Number(item.mdr_rate ?? 0)
      form.fixed_fee = Number(item.fixed_fee ?? 0)
      form.requires_reference = Boolean(item.requires_reference)
      form.is_default_sales = Boolean(item.is_default_sales)
      form.is_default_purchase = Boolean(item.is_default_purchase)
      form.is_active = Boolean(item.is_active)
      form.description = item.description ?? ''
      form.sort_order = Number(item.sort_order ?? 0)
    } else {
      form.code = ''
      form.name = ''
      form.category = 'qris'
      form.scope = 'both'
      form.cash_bank_account_id = NONE_ACCOUNT
      form.mdr_rate = 0
      form.fixed_fee = 0
      form.requires_reference = false
      form.is_default_sales = false
      form.is_default_purchase = false
      form.is_active = true
      form.description = ''
      form.sort_order = 0
    }
  },
  { immediate: true },
)

watch(
  () => [form.is_active, form.scope] as const,
  () => {
    if (!canBeDefaultSales.value) form.is_default_sales = false
    if (!canBeDefaultPurchase.value) form.is_default_purchase = false
  },
)

function validateClient(): boolean {
  const next: Record<string, string> = {}
  const code = form.code.trim().toUpperCase()
  if (!code) {
    next.code = 'Kode metode wajib diisi.'
  } else if (!/^[A-Z0-9_-]+$/.test(code)) {
    next.code = 'Kode hanya boleh huruf kapital, angka, (-), atau (_).'
  }
  if (!form.name.trim()) {
    next.name = 'Nama metode wajib diisi.'
  }
  if (!Number.isFinite(form.mdr_rate) || form.mdr_rate < 0 || form.mdr_rate > 100) {
    next.mdr_rate = 'Biaya MDR harus antara 0% sampai 100%.'
  }
  const fee = form.fixed_fee === '' ? 0 : Number(form.fixed_fee)
  if (!Number.isFinite(fee) || fee < 0) {
    next.fixed_fee = 'Biaya tetap tidak boleh negatif.'
  }
  errors.value = next
  return Object.keys(next).length === 0
}

async function handleSubmit() {
  generalError.value = ''
  if (!validateClient()) return
  saving.value = true
  errors.value = {}

  const payload: PaymentMethodPayload = {
    code: form.code.trim().toUpperCase(),
    name: form.name.trim(),
    category: form.category,
    scope: form.scope,
    cash_bank_account_id: form.cash_bank_account_id !== NONE_ACCOUNT ? Number(form.cash_bank_account_id) : null,
    mdr_rate: Number(form.mdr_rate) || 0,
    fixed_fee: form.fixed_fee === '' ? 0 : Number(form.fixed_fee),
    requires_reference: form.requires_reference,
    is_default_sales: canBeDefaultSales.value ? form.is_default_sales : false,
    is_default_purchase: canBeDefaultPurchase.value ? form.is_default_purchase : false,
    is_active: form.is_active,
    description: form.description.trim() || null,
    sort_order: Math.max(0, Math.round(Number(form.sort_order) || 0)),
  }

  try {
    const saved = props.editingMethod
      ? await paymentMethodService.update(props.editingMethod.id, payload)
      : await paymentMethodService.create(payload)
    toast.success(isEdit.value ? 'Metode pembayaran berhasil diperbarui.' : 'Metode pembayaran berhasil ditambahkan.')
    emit('saved', saved)
    emit('update:open', false)
  } catch (err) {
    const normalized = normalizeError(err)
    if (normalized.type === 'validation') {
      errors.value = normalized.errors
    }
    generalError.value = normalized.message
    toast.error(normalized.message)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-2xl p-0 gap-0 overflow-hidden flex flex-col max-h-[90vh]">
      <DialogHeader class="px-5 py-4 pr-12 border-b bg-muted/20 shrink-0">
        <div class="flex items-center gap-3">
          <div class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <HugeiconsIcon :icon="CreditCardIcon" class="size-5" aria-hidden="true" />
          </div>
          <div class="min-w-0">
            <DialogTitle>{{ isEdit ? 'Ubah Metode Pembayaran' : 'Tambah Metode Pembayaran' }}</DialogTitle>
            <DialogDescription>
              Buat metode pembayaran spesifik seperti QRIS BCA, EDC Mandiri, atau Transfer BNI beserta akun tujuan dan biaya MDR.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <form class="flex min-h-0 flex-1 flex-col overflow-hidden" @submit.prevent="handleSubmit">
        <div class="flex-1 overflow-y-auto min-h-0 px-5 py-4 space-y-4">
          <Alert v-if="generalError" variant="destructive">
            <HugeiconsIcon :icon="Alert02Icon" class="size-4" aria-hidden="true" />
            <AlertTitle>Metode pembayaran belum tersimpan</AlertTitle>
            <AlertDescription>{{ generalError }}</AlertDescription>
          </Alert>

          <div class="grid gap-4 sm:grid-cols-2">
            <Field :data-invalid="!!errors.code">
              <FieldLabel for="pm-code" required>Kode Metode</FieldLabel>
              <Input
                id="pm-code"
                v-model="form.code"
                placeholder="Contoh: QRIS-BCA"
                maxlength="32"
                class="uppercase tabular-nums"
                :disabled="saving"
                :aria-invalid="!!errors.code"
                @input="form.code = form.code.toUpperCase()"
              />
              <FieldError v-if="errors.code">{{ errors.code }}</FieldError>
            </Field>

            <Field :data-invalid="!!errors.name">
              <FieldLabel for="pm-name" required>Nama Metode</FieldLabel>
              <Input
                id="pm-name"
                v-model="form.name"
                placeholder="Contoh: QRIS BCA"
                maxlength="100"
                :disabled="saving"
                :aria-invalid="!!errors.name"
              />
              <FieldError v-if="errors.name">{{ errors.name }}</FieldError>
            </Field>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <Field :data-invalid="!!errors.category">
              <FieldLabel required>Kategori</FieldLabel>
              <Select
                :model-value="form.category"
                :disabled="saving"
                @update:model-value="(val) => { form.category = String(val) as PaymentMethodCategory }"
              >
                <SelectTrigger class="w-full" :aria-invalid="!!errors.category">
                  <SelectValue placeholder="Pilih kategori..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="opt in categoryOptions" :key="opt.value" :value="opt.value">
                    {{ opt.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
              <FieldError v-if="errors.category">{{ errors.category }}</FieldError>
            </Field>

            <Field :data-invalid="!!errors.scope">
              <FieldLabel required>Berlaku Untuk</FieldLabel>
              <Select
                :model-value="form.scope"
                :disabled="saving"
                @update:model-value="(val) => { form.scope = String(val) as PaymentMethodScope }"
              >
                <SelectTrigger class="w-full" :aria-invalid="!!errors.scope">
                  <SelectValue placeholder="Pilih cakupan..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="opt in scopeOptions" :key="opt.value" :value="opt.value">
                    {{ opt.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
              <FieldError v-if="errors.scope">{{ errors.scope }}</FieldError>
            </Field>
          </div>

          <div class="grid items-start gap-4 sm:grid-cols-3">
            <Field :data-invalid="!!errors.cash_bank_account_id" class="sm:col-span-2">
              <FieldLabel optional>Akun Kas / Bank Terhubung</FieldLabel>
              <ComboboxSelect
                :model-value="form.cash_bank_account_id"
                :options="accountOptions"
                placeholder="Pilih akun kas/bank..."
                search-placeholder="Cari akun kas/bank..."
                :disabled="saving"
                :aria-invalid="!!errors.cash_bank_account_id"
                @update:model-value="(val) => { form.cash_bank_account_id = String(val) }"
              />
              <FieldDescription>
                Dana transaksi dari metode ini diarahkan ke akun kas/bank terpilih.
              </FieldDescription>
              <FieldError v-if="errors.cash_bank_account_id">{{ errors.cash_bank_account_id }}</FieldError>
            </Field>

            <Field :data-invalid="!!errors.sort_order">
              <FieldLabel for="pm-sort-order">Urutan Tampil</FieldLabel>
              <NumberField
                id="pm-sort-order"
                :model-value="form.sort_order"
                :min="0"
                :max="9999"
                :step="1"
                locale="id-ID"
                :disabled="saving"
                @update:model-value="(val) => { form.sort_order = val === undefined || Number.isNaN(val) ? 0 : val }"
              >
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput
                    class="px-10 tabular-nums"
                    placeholder="0"
                    :aria-invalid="!!errors.sort_order"
                  />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
              <FieldError v-if="errors.sort_order">{{ errors.sort_order }}</FieldError>
            </Field>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <Field :data-invalid="!!errors.mdr_rate">
              <FieldLabel for="pm-mdr">Biaya MDR (%)</FieldLabel>
              <NumberField
                id="pm-mdr"
                :model-value="form.mdr_rate"
                :min="0"
                :max="100"
                :step="0.05"
                :format-options="{ maximumFractionDigits: 2 }"
                locale="id-ID"
                :disabled="saving"
                @update:model-value="(val) => { form.mdr_rate = val === undefined || Number.isNaN(val) ? 0 : val }"
              >
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput
                    class="px-10 tabular-nums"
                    placeholder="0"
                    :aria-invalid="!!errors.mdr_rate"
                  />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
              <FieldError v-if="errors.mdr_rate">{{ errors.mdr_rate }}</FieldError>
            </Field>

            <Field :data-invalid="!!errors.fixed_fee">
              <FieldLabel for="pm-fee">Biaya Tetap (IDR)</FieldLabel>
              <MoneyInput
                id="pm-fee"
                v-model="form.fixed_fee"
                placeholder="0"
                :disabled="saving"
                :aria-invalid="!!errors.fixed_fee"
              />
              <FieldError v-if="errors.fixed_fee">{{ errors.fixed_fee }}</FieldError>
            </Field>
          </div>

          <Field :data-invalid="!!errors.description">
            <FieldLabel for="pm-desc" optional>Keterangan</FieldLabel>
            <Textarea
              id="pm-desc"
              v-model="form.description"
              rows="2"
              maxlength="255"
              placeholder="Catatan penggunaan metode pembayaran..."
              :disabled="saving"
              :aria-invalid="!!errors.description"
            />
            <FieldError v-if="errors.description">{{ errors.description }}</FieldError>
          </Field>

          <div class="space-y-3 rounded-lg border bg-muted/25 p-3.5">
            <div class="flex items-center justify-between gap-4">
              <div class="space-y-0.5">
                <p class="text-sm font-medium">Wajib Nomor Referensi</p>
                <p class="text-xs text-muted-foreground">Kasir/admin dianjurkan mengisi nomor approval, trace EDC, atau referensi transfer.</p>
              </div>
              <Switch v-model="form.requires_reference" :disabled="saving" />
            </div>

            <div class="flex items-center justify-between gap-4">
              <div class="space-y-0.5">
                <p class="text-sm font-medium">Status Aktif</p>
                <p class="text-xs text-muted-foreground">Metode nonaktif tidak ditampilkan di POS dan form pembayaran.</p>
              </div>
              <Switch v-model="form.is_active" :disabled="saving" />
            </div>

            <div class="flex items-center justify-between gap-4">
              <div class="space-y-0.5">
                <p class="text-sm font-medium">Default Penjualan (POS)</p>
                <p class="text-xs text-muted-foreground">Terpilih otomatis saat membuka dialog pembayaran kasir POS.</p>
              </div>
              <Switch v-model="form.is_default_sales" :disabled="saving || !canBeDefaultSales" />
            </div>

            <div class="flex items-center justify-between gap-4">
              <div class="space-y-0.5">
                <p class="text-sm font-medium">Default Pembelian</p>
                <p class="text-xs text-muted-foreground">Terpilih otomatis pada form pembayaran faktur supplier.</p>
              </div>
              <Switch v-model="form.is_default_purchase" :disabled="saving || !canBeDefaultPurchase" />
            </div>
          </div>
        </div>

        <div class="px-5 py-3.5 border-t bg-muted/25 flex items-center justify-between gap-3 shrink-0">
          <Button type="button" variant="outline" class="h-9" :disabled="saving" @click="emit('update:open', false)">
            Batal
          </Button>
          <Button type="submit" class="h-9" :disabled="saving">
            <Spinner v-if="saving" class="mr-2 size-4" />
            {{ isEdit ? 'Simpan Perubahan' : 'Simpan Metode' }}
          </Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
</template>
