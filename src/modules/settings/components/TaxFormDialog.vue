<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Alert02Icon, PercentIcon } from '@hugeicons/core-free-icons'
import { toast } from 'vue-sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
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
import { taxService } from '../services/tax.service'
import type { TaxItem, TaxPayload, TaxScope, TaxType } from '../types/tax.types'

const props = defineProps<{
  open: boolean
  editingTax: TaxItem | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  saved: [tax: TaxItem]
}>()

const saving = ref(false)
const generalError = ref('')
const errors = ref<Record<string, string>>({})

const form = reactive<{
  code: string
  name: string
  rate: number
  type: TaxType
  scope: TaxScope
  is_default_sales: boolean
  is_default_purchase: boolean
  is_active: boolean
  description: string
  sort_order: number
}>({
  code: '',
  name: '',
  rate: 11,
  type: 'exclusive',
  scope: 'both',
  is_default_sales: false,
  is_default_purchase: false,
  is_active: true,
  description: '',
  sort_order: 0,
})

const isEdit = computed(() => props.editingTax !== null)

const typeOptions = [
  { value: 'exclusive', label: 'Eksklusif (Ditambahkan ke Harga)' },
  { value: 'inclusive', label: 'Inklusif (Sudah Termasuk Harga)' },
] as const

const scopeOptions = [
  { value: 'both', label: 'Penjualan & Pembelian' },
  { value: 'sales', label: 'Penjualan (POS) Saja' },
  { value: 'purchase', label: 'Pembelian Saja' },
] as const

const canBeDefaultSales = computed(
  () => form.is_active && (form.scope === 'sales' || form.scope === 'both'),
)
const canBeDefaultPurchase = computed(
  () => form.is_active && (form.scope === 'purchase' || form.scope === 'both'),
)

watch(
  () => [props.open, props.editingTax] as const,
  ([isOpen, item]) => {
    if (!isOpen) return
    generalError.value = ''
    errors.value = {}
    if (item) {
      form.code = item.code
      form.name = item.name
      form.rate = Number(item.rate)
      form.type = item.type
      form.scope = item.scope
      form.is_default_sales = Boolean(item.is_default_sales)
      form.is_default_purchase = Boolean(item.is_default_purchase)
      form.is_active = Boolean(item.is_active)
      form.description = item.description ?? ''
      form.sort_order = Number(item.sort_order ?? 0)
    } else {
      form.code = ''
      form.name = ''
      form.rate = 11
      form.type = 'exclusive'
      form.scope = 'both'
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
    next.code = 'Kode pajak wajib diisi.'
  } else if (!/^[A-Z0-9_-]+$/.test(code)) {
    next.code = 'Kode hanya boleh huruf kapital, angka, (-), atau (_).'
  }
  if (!form.name.trim()) {
    next.name = 'Nama pajak wajib diisi.'
  }
  if (!Number.isFinite(form.rate) || form.rate < 0 || form.rate > 100) {
    next.rate = 'Tarif pajak harus antara 0% sampai 100%.'
  }
  errors.value = next
  return Object.keys(next).length === 0
}

async function handleSubmit() {
  generalError.value = ''
  if (!validateClient()) return

  saving.value = true
  errors.value = {}

  const payload: TaxPayload = {
    code: form.code.trim().toUpperCase(),
    name: form.name.trim(),
    rate: Number(form.rate),
    type: form.type,
    scope: form.scope,
    is_default_sales: canBeDefaultSales.value ? form.is_default_sales : false,
    is_default_purchase: canBeDefaultPurchase.value ? form.is_default_purchase : false,
    is_active: form.is_active,
    description: form.description.trim() || null,
    sort_order: Math.max(0, Math.round(Number(form.sort_order) || 0)),
  }

  try {
    const saved = props.editingTax
      ? await taxService.update(props.editingTax.id, payload)
      : await taxService.create(payload)
    toast.success(isEdit.value ? 'Master pajak berhasil diperbarui.' : 'Master pajak berhasil ditambahkan.')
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
    <DialogContent class="sm:max-w-xl p-0 gap-0 overflow-hidden flex flex-col max-h-[90vh]">
      <DialogHeader class="px-5 py-4 pr-12 border-b bg-muted/20 shrink-0">
        <div class="flex items-center gap-3">
          <div class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <HugeiconsIcon :icon="PercentIcon" class="size-5" aria-hidden="true" />
          </div>
          <div class="min-w-0">
            <DialogTitle>{{ isEdit ? 'Ubah Master Pajak' : 'Tambah Master Pajak' }}</DialogTitle>
            <DialogDescription>
              Definisikan tarif pajak untuk transaksi penjualan (POS) maupun pembelian.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <form class="flex min-h-0 flex-1 flex-col overflow-hidden" @submit.prevent="handleSubmit">
        <div class="flex-1 overflow-y-auto min-h-0 px-5 py-4 space-y-4">
          <Alert v-if="generalError" variant="destructive">
            <HugeiconsIcon :icon="Alert02Icon" class="size-4" aria-hidden="true" />
            <AlertTitle>Pajak belum tersimpan</AlertTitle>
            <AlertDescription>{{ generalError }}</AlertDescription>
          </Alert>

          <div class="grid gap-4 sm:grid-cols-2">
            <Field :data-invalid="!!errors.code">
              <FieldLabel for="tax-code" required>Kode Pajak</FieldLabel>
              <Input
                id="tax-code"
                v-model="form.code"
                placeholder="Contoh: PPN-11"
                maxlength="32"
                class="uppercase tabular-nums"
                :disabled="saving"
                :aria-invalid="!!errors.code"
                @input="form.code = form.code.toUpperCase()"
              />
              <FieldError v-if="errors.code">{{ errors.code }}</FieldError>
            </Field>

            <Field :data-invalid="!!errors.name">
              <FieldLabel for="tax-name" required>Nama Pajak</FieldLabel>
              <Input
                id="tax-name"
                v-model="form.name"
                placeholder="Contoh: PPN 11%"
                maxlength="100"
                :disabled="saving"
                :aria-invalid="!!errors.name"
              />
              <FieldError v-if="errors.name">{{ errors.name }}</FieldError>
            </Field>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <Field :data-invalid="!!errors.rate">
              <FieldLabel for="tax-rate-input" required>Tarif Pajak (%)</FieldLabel>
              <NumberField
                id="tax-rate-input"
                :model-value="form.rate"
                :min="0"
                :max="100"
                :step="0.5"
                :format-options="{ maximumFractionDigits: 2 }"
                locale="id-ID"
                :disabled="saving"
                @update:model-value="(val) => { form.rate = val === undefined || Number.isNaN(val) ? 0 : val }"
              >
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput
                    class="px-10 tabular-nums"
                    placeholder="11"
                    :aria-invalid="!!errors.rate"
                  />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
              <FieldError v-if="errors.rate">{{ errors.rate }}</FieldError>
            </Field>

            <Field :data-invalid="!!errors.sort_order">
              <FieldLabel for="tax-sort-order">Urutan Tampil</FieldLabel>
              <NumberField
                id="tax-sort-order"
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
            <Field :data-invalid="!!errors.type">
              <FieldLabel required>Tipe Perhitungan</FieldLabel>
              <Select
                :model-value="form.type"
                :disabled="saving"
                @update:model-value="(val) => { form.type = String(val) as TaxType }"
              >
                <SelectTrigger class="w-full" :aria-invalid="!!errors.type">
                  <SelectValue placeholder="Pilih tipe..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="opt in typeOptions" :key="opt.value" :value="opt.value">
                    {{ opt.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
              <FieldDescription>
                Inklusif berarti pajak sudah masuk di harga jual item.
              </FieldDescription>
              <FieldError v-if="errors.type">{{ errors.type }}</FieldError>
            </Field>

            <Field :data-invalid="!!errors.scope">
              <FieldLabel required>Berlaku Untuk</FieldLabel>
              <Select
                :model-value="form.scope"
                :disabled="saving"
                @update:model-value="(val) => { form.scope = String(val) as TaxScope }"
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

          <Field :data-invalid="!!errors.description">
            <FieldLabel for="tax-desc" optional>Keterangan</FieldLabel>
            <Textarea
              id="tax-desc"
              v-model="form.description"
              rows="2"
              maxlength="255"
              placeholder="Catatan penggunaan tarif pajak ini..."
              :disabled="saving"
              :aria-invalid="!!errors.description"
            />
            <FieldError v-if="errors.description">{{ errors.description }}</FieldError>
          </Field>

          <div class="space-y-3 rounded-lg border bg-muted/25 p-3.5">
            <div class="flex items-center justify-between gap-4">
              <div class="space-y-0.5">
                <p class="text-sm font-medium">Status Aktif</p>
                <p class="text-xs text-muted-foreground">Pajak nonaktif tidak muncul di pilihan produk &amp; transaksi.</p>
              </div>
              <Switch v-model="form.is_active" :disabled="saving" />
            </div>

            <div class="flex items-center justify-between gap-4">
              <div class="space-y-0.5">
                <p class="text-sm font-medium">Default Penjualan (POS)</p>
                <p class="text-xs text-muted-foreground">Menjadi rekomendasi utama untuk produk/penjualan.</p>
              </div>
              <Switch v-model="form.is_default_sales" :disabled="saving || !canBeDefaultSales" />
            </div>

            <div class="flex items-center justify-between gap-4">
              <div class="space-y-0.5">
                <p class="text-sm font-medium">Default Pembelian (PO/GR)</p>
                <p class="text-xs text-muted-foreground">Otomatis menyelaraskan tarif pajak default pada Pengaturan Pembelian.</p>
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
            {{ isEdit ? 'Simpan Perubahan' : 'Simpan Pajak' }}
          </Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
</template>
