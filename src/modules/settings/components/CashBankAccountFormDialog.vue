<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Alert02Icon, BankIcon } from '@hugeicons/core-free-icons'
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
import type { BranchCombobox } from '@/core/types/branch.types'
import { normalizeError } from '@/lib/errors'
import { branchService } from '@/modules/operational/services/branch.service'
import { cashBankAccountService } from '../services/cash-bank-account.service'
import type {
  CashBankAccountItem,
  CashBankAccountPayload,
  CashBankAccountType,
} from '../types/payment-master.types'

const NONE_BRANCH = '__none__'

const props = defineProps<{
  open: boolean
  editingAccount: CashBankAccountItem | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  saved: [account: CashBankAccountItem]
}>()

const saving = ref(false)
const generalError = ref('')
const errors = ref<Record<string, string>>({})
const branches = ref<BranchCombobox[]>([])

const form = reactive<{
  code: string
  name: string
  account_type: CashBankAccountType
  branch_id: string
  bank_name: string
  account_number: string
  account_holder: string
  opening_balance: number | ''
  is_default: boolean
  is_active: boolean
  description: string
  sort_order: number
}>({
  code: '',
  name: '',
  account_type: 'bank',
  branch_id: NONE_BRANCH,
  bank_name: '',
  account_number: '',
  account_holder: '',
  opening_balance: 0,
  is_default: false,
  is_active: true,
  description: '',
  sort_order: 0,
})

const isEdit = computed(() => props.editingAccount !== null)

const accountTypeOptions = [
  { value: 'cash', label: 'Kas Tunai' },
  { value: 'bank', label: 'Rekening Bank' },
  { value: 'ewallet', label: 'Dompet Digital / E-Wallet' },
] as const

const branchOptions = computed(() => [
  { value: NONE_BRANCH, label: 'Semua Cabang (Global)' },
  ...branches.value.map((b) => ({
    value: String(b.id),
    label: b.code ? `${b.name} (${b.code})` : b.name,
  })),
])

async function loadBranches() {
  if (branches.value.length > 0) return
  try {
    const res = await branchService.combobox()
    branches.value = res.data ?? []
  } catch {
    branches.value = []
  }
}

watch(
  () => [props.open, props.editingAccount] as const,
  ([isOpen, item]) => {
    if (!isOpen) return
    generalError.value = ''
    errors.value = {}
    void loadBranches()
    if (item) {
      form.code = item.code
      form.name = item.name
      form.account_type = item.account_type
      form.branch_id = item.branch_id ? String(item.branch_id) : NONE_BRANCH
      form.bank_name = item.bank_name ?? ''
      form.account_number = item.account_number ?? ''
      form.account_holder = item.account_holder ?? ''
      form.opening_balance = Number(item.opening_balance ?? 0)
      form.is_default = Boolean(item.is_default)
      form.is_active = Boolean(item.is_active)
      form.description = item.description ?? ''
      form.sort_order = Number(item.sort_order ?? 0)
    } else {
      form.code = ''
      form.name = ''
      form.account_type = 'bank'
      form.branch_id = NONE_BRANCH
      form.bank_name = ''
      form.account_number = ''
      form.account_holder = ''
      form.opening_balance = 0
      form.is_default = false
      form.is_active = true
      form.description = ''
      form.sort_order = 0
    }
  },
  { immediate: true },
)

watch(
  () => form.is_active,
  (active) => {
    if (!active) form.is_default = false
  },
)

function validateClient(): boolean {
  const next: Record<string, string> = {}
  const code = form.code.trim().toUpperCase()
  if (!code) {
    next.code = 'Kode akun wajib diisi.'
  } else if (!/^[A-Z0-9_-]+$/.test(code)) {
    next.code = 'Kode hanya boleh huruf kapital, angka, (-), atau (_).'
  }
  if (!form.name.trim()) {
    next.name = 'Nama akun wajib diisi.'
  }
  const balance = form.opening_balance === '' ? 0 : Number(form.opening_balance)
  if (!Number.isFinite(balance) || balance < 0) {
    next.opening_balance = 'Saldo awal tidak boleh negatif.'
  }
  errors.value = next
  return Object.keys(next).length === 0
}

async function handleSubmit() {
  generalError.value = ''
  if (!validateClient()) return
  saving.value = true
  errors.value = {}

  const isCash = form.account_type === 'cash'
  const payload: CashBankAccountPayload = {
    code: form.code.trim().toUpperCase(),
    name: form.name.trim(),
    account_type: form.account_type,
    branch_id: form.branch_id !== NONE_BRANCH ? Number(form.branch_id) : null,
    bank_name: isCash ? null : (form.bank_name.trim() || null),
    account_number: isCash ? null : (form.account_number.trim() || null),
    account_holder: isCash ? null : (form.account_holder.trim() || null),
    opening_balance: form.opening_balance === '' ? 0 : Number(form.opening_balance),
    is_default: form.is_active ? form.is_default : false,
    is_active: form.is_active,
    description: form.description.trim() || null,
    sort_order: Math.max(0, Math.round(Number(form.sort_order) || 0)),
  }

  try {
    const saved = props.editingAccount
      ? await cashBankAccountService.update(props.editingAccount.id, payload)
      : await cashBankAccountService.create(payload)
    toast.success(isEdit.value ? 'Akun kas/bank berhasil diperbarui.' : 'Akun kas/bank berhasil ditambahkan.')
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
            <HugeiconsIcon :icon="BankIcon" class="size-5" aria-hidden="true" />
          </div>
          <div class="min-w-0">
            <DialogTitle>{{ isEdit ? 'Ubah Akun Kas & Bank' : 'Tambah Akun Kas & Bank' }}</DialogTitle>
            <DialogDescription>
              Catat akun kas laci, rekening bank, atau dompet digital untuk menerima dan melakukan pembayaran.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <form class="flex min-h-0 flex-1 flex-col overflow-hidden" @submit.prevent="handleSubmit">
        <div class="flex-1 overflow-y-auto min-h-0 px-5 py-4 space-y-4">
          <Alert v-if="generalError" variant="destructive">
            <HugeiconsIcon :icon="Alert02Icon" class="size-4" aria-hidden="true" />
            <AlertTitle>Akun kas &amp; bank belum tersimpan</AlertTitle>
            <AlertDescription>{{ generalError }}</AlertDescription>
          </Alert>

          <div class="grid gap-4 sm:grid-cols-2">
            <Field :data-invalid="!!errors.code">
              <FieldLabel for="acc-code" required>Kode Akun</FieldLabel>
              <Input
                id="acc-code"
                v-model="form.code"
                placeholder="Contoh: BCA-OPS"
                maxlength="32"
                class="uppercase tabular-nums"
                :disabled="saving"
                :aria-invalid="!!errors.code"
                @input="form.code = form.code.toUpperCase()"
              />
              <FieldError v-if="errors.code">{{ errors.code }}</FieldError>
            </Field>

            <Field :data-invalid="!!errors.name">
              <FieldLabel for="acc-name" required>Nama Akun</FieldLabel>
              <Input
                id="acc-name"
                v-model="form.name"
                placeholder="Contoh: BCA Operasional"
                maxlength="120"
                :disabled="saving"
                :aria-invalid="!!errors.name"
              />
              <FieldError v-if="errors.name">{{ errors.name }}</FieldError>
            </Field>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <Field :data-invalid="!!errors.account_type">
              <FieldLabel required>Jenis Akun</FieldLabel>
              <Select
                :model-value="form.account_type"
                :disabled="saving"
                @update:model-value="(val) => { form.account_type = String(val) as CashBankAccountType }"
              >
                <SelectTrigger class="w-full" :aria-invalid="!!errors.account_type">
                  <SelectValue placeholder="Pilih jenis akun..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="opt in accountTypeOptions" :key="opt.value" :value="opt.value">
                    {{ opt.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
              <FieldError v-if="errors.account_type">{{ errors.account_type }}</FieldError>
            </Field>

            <Field :data-invalid="!!errors.branch_id">
              <FieldLabel optional>Cabang</FieldLabel>
              <ComboboxSelect
                :model-value="form.branch_id"
                :options="branchOptions"
                placeholder="Semua Cabang (Global)"
                search-placeholder="Cari cabang..."
                :disabled="saving"
                :aria-invalid="!!errors.branch_id"
                @update:model-value="(val) => { form.branch_id = String(val) }"
              />
              <FieldError v-if="errors.branch_id">{{ errors.branch_id }}</FieldError>
            </Field>
          </div>

          <div v-if="form.account_type !== 'cash'" class="grid gap-4 rounded-lg border bg-muted/15 p-3.5 sm:grid-cols-2">
            <Field :data-invalid="!!errors.bank_name">
              <FieldLabel for="acc-bank-name">Nama Bank / Penyedia</FieldLabel>
              <Input
                id="acc-bank-name"
                v-model="form.bank_name"
                placeholder="BCA / Mandiri / GoPay"
                maxlength="80"
                :disabled="saving"
                :aria-invalid="!!errors.bank_name"
              />
              <FieldError v-if="errors.bank_name">{{ errors.bank_name }}</FieldError>
            </Field>

            <Field :data-invalid="!!errors.account_number">
              <FieldLabel for="acc-number">No. Rekening / ID</FieldLabel>
              <Input
                id="acc-number"
                v-model="form.account_number"
                placeholder="1234567890"
                maxlength="60"
                class="tabular-nums"
                :disabled="saving"
                :aria-invalid="!!errors.account_number"
              />
              <FieldError v-if="errors.account_number">{{ errors.account_number }}</FieldError>
            </Field>

            <Field :data-invalid="!!errors.account_holder" class="sm:col-span-2">
              <FieldLabel for="acc-holder">Atas Nama</FieldLabel>
              <Input
                id="acc-holder"
                v-model="form.account_holder"
                placeholder="Nama pemilik rekening"
                maxlength="120"
                :disabled="saving"
                :aria-invalid="!!errors.account_holder"
              />
              <FieldError v-if="errors.account_holder">{{ errors.account_holder }}</FieldError>
            </Field>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <Field :data-invalid="!!errors.opening_balance">
              <FieldLabel for="acc-opening-balance">Saldo Awal (IDR)</FieldLabel>
              <MoneyInput
                id="acc-opening-balance"
                v-model="form.opening_balance"
                placeholder="0"
                :disabled="saving"
                :aria-invalid="!!errors.opening_balance"
              />
              <FieldError v-if="errors.opening_balance">{{ errors.opening_balance }}</FieldError>
            </Field>

            <Field :data-invalid="!!errors.sort_order">
              <FieldLabel for="acc-sort-order">Urutan Tampil</FieldLabel>
              <NumberField
                id="acc-sort-order"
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

          <Field :data-invalid="!!errors.description">
            <FieldLabel for="acc-desc" optional>Keterangan</FieldLabel>
            <Textarea
              id="acc-desc"
              v-model="form.description"
              rows="2"
              maxlength="255"
              placeholder="Catatan penggunaan akun..."
              :disabled="saving"
              :aria-invalid="!!errors.description"
            />
            <FieldError v-if="errors.description">{{ errors.description }}</FieldError>
          </Field>

          <div class="space-y-3 rounded-lg border bg-muted/25 p-3.5">
            <div class="flex items-center justify-between gap-4">
              <div class="space-y-0.5">
                <p class="text-sm font-medium">Status Aktif</p>
                <p class="text-xs text-muted-foreground">Akun nonaktif tidak dapat dipilih pada metode pembayaran atau transaksi baru.</p>
              </div>
              <Switch v-model="form.is_active" :disabled="saving" />
            </div>

            <div class="flex items-center justify-between gap-4">
              <div class="space-y-0.5">
                <p class="text-sm font-medium">Jadikan Akun Default</p>
                <p class="text-xs text-muted-foreground">Dipilih otomatis saat tidak ada akun khusus yang ditetapkan.</p>
              </div>
              <Switch v-model="form.is_default" :disabled="saving || !form.is_active" />
            </div>
          </div>
        </div>

        <div class="px-5 py-3.5 border-t bg-muted/25 flex items-center justify-between gap-3 shrink-0">
          <Button type="button" variant="outline" class="h-9" :disabled="saving" @click="emit('update:open', false)">
            Batal
          </Button>
          <Button type="submit" class="h-9" :disabled="saving">
            <Spinner v-if="saving" class="mr-2 size-4" />
            {{ isEdit ? 'Simpan Perubahan' : 'Simpan Akun' }}
          </Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
</template>
