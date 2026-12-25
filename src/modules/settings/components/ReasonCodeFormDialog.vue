<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Alert02Icon, Tag01Icon } from '@hugeicons/core-free-icons'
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
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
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
import { reasonCodeService } from '../services/reason-code.service'
import type { ReasonCategory, ReasonCodeItem, ReasonCodePayload } from '../types/reason-code.types'

const props = defineProps<{
  open: boolean
  editingReason: ReasonCodeItem | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  saved: [reason: ReasonCodeItem]
}>()

const saving = ref(false)
const generalError = ref('')
const errors = ref<Record<string, string>>({})

const form = reactive<{
  code: string
  name: string
  category: ReasonCategory
  requires_note: boolean
  requires_approval: boolean
  affects_inventory: boolean
  is_active: boolean
  description: string
  sort_order: number
}>({
  code: '',
  name: '',
  category: 'stock_adjustment',
  requires_note: false,
  requires_approval: false,
  affects_inventory: true,
  is_active: true,
  description: '',
  sort_order: 0,
})

const isEdit = computed(() => props.editingReason !== null)

const categoryOptions = [
  { value: 'stock_adjustment', label: 'Penyesuaian Stok' },
  { value: 'stock_write_off', label: 'Pemusnahan / Write-Off' },
  { value: 'sales_void', label: 'Void / Batal Penjualan' },
  { value: 'sales_return', label: 'Retur Penjualan' },
  { value: 'purchase_return', label: 'Retur Pembelian' },
  { value: 'discount_override', label: 'Diskon / Override Harga' },
] as const

function defaultAffectsInventory(category: ReasonCategory): boolean {
  return (
    category === 'stock_adjustment' ||
    category === 'stock_write_off' ||
    category === 'sales_return' ||
    category === 'purchase_return'
  )
}

watch(
  () => [props.open, props.editingReason] as const,
  ([isOpen, item]) => {
    if (!isOpen) return
    generalError.value = ''
    errors.value = {}
    if (item) {
      form.code = item.code
      form.name = item.name
      form.category = item.category
      form.requires_note = Boolean(item.requires_note)
      form.requires_approval = Boolean(item.requires_approval)
      form.affects_inventory = Boolean(item.affects_inventory)
      form.is_active = Boolean(item.is_active)
      form.description = item.description ?? ''
      form.sort_order = Number(item.sort_order ?? 0)
    } else {
      form.code = ''
      form.name = ''
      form.category = 'stock_adjustment'
      form.requires_note = false
      form.requires_approval = false
      form.affects_inventory = true
      form.is_active = true
      form.description = ''
      form.sort_order = 0
    }
  },
  { immediate: true },
)

function handleCategoryChange(val: unknown) {
  const next = String(val) as ReasonCategory
  form.category = next
  if (!isEdit.value) {
    form.affects_inventory = defaultAffectsInventory(next)
  }
}

function validateClient(): boolean {
  const next: Record<string, string> = {}
  const code = form.code.trim().toUpperCase()
  if (!code) {
    next.code = 'Kode alasan wajib diisi.'
  } else if (!/^[A-Z0-9_-]+$/.test(code)) {
    next.code = 'Kode hanya boleh huruf kapital, angka, (-), atau (_).'
  }
  if (!form.name.trim()) {
    next.name = 'Nama alasan wajib diisi.'
  }
  errors.value = next
  return Object.keys(next).length === 0
}

async function handleSubmit() {
  generalError.value = ''
  if (!validateClient()) return

  saving.value = true
  errors.value = {}

  const payload: ReasonCodePayload = {
    code: form.code.trim().toUpperCase(),
    name: form.name.trim(),
    category: form.category,
    requires_note: form.requires_note,
    requires_approval: form.requires_approval,
    affects_inventory: form.affects_inventory,
    is_active: form.is_active,
    description: form.description.trim() || null,
    sort_order: Math.max(0, Math.round(Number(form.sort_order) || 0)),
  }

  try {
    const saved = props.editingReason
      ? await reasonCodeService.update(props.editingReason.id, payload)
      : await reasonCodeService.create(payload)
    toast.success(isEdit.value ? 'Alasan operasional berhasil diperbarui.' : 'Alasan operasional berhasil ditambahkan.')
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
            <HugeiconsIcon :icon="Tag01Icon" class="size-5" aria-hidden="true" />
          </div>
          <div class="min-w-0">
            <DialogTitle>{{ isEdit ? 'Ubah Alasan Operasional' : 'Tambah Alasan Operasional' }}</DialogTitle>
            <DialogDescription>
              Standarisasi kode alasan untuk audit penyesuaian stok, pemusnahan, void POS, retur, maupun override diskon.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <form class="flex min-h-0 flex-1 flex-col overflow-hidden" @submit.prevent="handleSubmit">
        <div class="flex-1 overflow-y-auto min-h-0 px-5 py-4 space-y-4">
          <Alert v-if="generalError" variant="destructive">
            <HugeiconsIcon :icon="Alert02Icon" class="size-4" aria-hidden="true" />
            <AlertTitle>Alasan operasional belum tersimpan</AlertTitle>
            <AlertDescription>{{ generalError }}</AlertDescription>
          </Alert>

          <div class="grid gap-4 sm:grid-cols-2">
            <Field :data-invalid="!!errors.code">
              <FieldLabel for="rc-code" required>Kode Alasan</FieldLabel>
              <Input
                id="rc-code"
                v-model="form.code"
                placeholder="Contoh: ADJ-DAMAGED"
                maxlength="32"
                class="uppercase tabular-nums"
                :disabled="saving"
                :aria-invalid="!!errors.code"
                @input="form.code = form.code.toUpperCase()"
              />
              <FieldError v-if="errors.code">{{ errors.code }}</FieldError>
            </Field>

            <Field :data-invalid="!!errors.name">
              <FieldLabel for="rc-name" required>Nama Alasan</FieldLabel>
              <Input
                id="rc-name"
                v-model="form.name"
                placeholder="Contoh: Barang Rusak / Cacat Fisik"
                maxlength="120"
                :disabled="saving"
                :aria-invalid="!!errors.name"
              />
              <FieldError v-if="errors.name">{{ errors.name }}</FieldError>
            </Field>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <Field :data-invalid="!!errors.category">
              <FieldLabel required>Kategori Operasional</FieldLabel>
              <Select
                :model-value="form.category"
                :disabled="saving"
                @update:model-value="handleCategoryChange"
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

            <Field :data-invalid="!!errors.sort_order">
              <FieldLabel for="rc-sort-order">Urutan Tampil</FieldLabel>
              <NumberField
                id="rc-sort-order"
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
            <FieldLabel for="rc-desc" optional>Keterangan</FieldLabel>
            <Textarea
              id="rc-desc"
              v-model="form.description"
              rows="2"
              maxlength="255"
              placeholder="Panduan kapan kode alasan ini digunakan oleh staf..."
              :disabled="saving"
              :aria-invalid="!!errors.description"
            />
            <FieldError v-if="errors.description">{{ errors.description }}</FieldError>
          </Field>

          <div class="space-y-3 rounded-lg border bg-muted/25 p-3.5">
            <div class="flex items-center justify-between gap-4">
              <div class="space-y-0.5">
                <p class="text-sm font-medium">Wajib Isi Catatan Tambahan</p>
                <p class="text-xs text-muted-foreground">Staf diwajibkan menuliskan keterangan kronologi saat memilih alasan ini.</p>
              </div>
              <Switch v-model="form.requires_note" :disabled="saving" />
            </div>

            <div class="flex items-center justify-between gap-4">
              <div class="space-y-0.5">
                <p class="text-sm font-medium">Memerlukan Approval / PIN Supervisor</p>
                <p class="text-xs text-muted-foreground">Penanda kontrol untuk alasan berisiko tinggi (mis. susut/hilang, kompensasi).</p>
              </div>
              <Switch v-model="form.requires_approval" :disabled="saving" />
            </div>

            <div class="flex items-center justify-between gap-4">
              <div class="space-y-0.5">
                <p class="text-sm font-medium">Berdampak pada Inventori / Stok</p>
                <p class="text-xs text-muted-foreground">Mengelompokkan alasan ini pada laporan audit selisih dan penyusutan stok.</p>
              </div>
              <Switch v-model="form.affects_inventory" :disabled="saving" />
            </div>

            <div class="flex items-center justify-between gap-4">
              <div class="space-y-0.5">
                <p class="text-sm font-medium">Status Aktif</p>
                <p class="text-xs text-muted-foreground">Alasan nonaktif tidak muncul di dropdown form operasional.</p>
              </div>
              <Switch v-model="form.is_active" :disabled="saving" />
            </div>
          </div>
        </div>

        <div class="px-5 py-3.5 border-t bg-muted/25 flex items-center justify-between gap-3 shrink-0">
          <Button type="button" variant="outline" class="h-9" :disabled="saving" @click="emit('update:open', false)">
            Batal
          </Button>
          <Button type="submit" class="h-9" :disabled="saving">
            <Spinner v-if="saving" class="mr-2 size-4" />
            {{ isEdit ? 'Simpan Perubahan' : 'Simpan Alasan' }}
          </Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
</template>
