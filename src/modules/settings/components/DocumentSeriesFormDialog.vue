<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Alert02Icon, File02Icon } from '@hugeicons/core-free-icons'
import { toast } from 'vue-sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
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
import { normalizeError } from '@/lib/errors'
import { generalSettingService } from '../services/general-setting.service'
import type {
  DocumentNumberSeriesItem,
  DocumentNumberSeriesPayload,
  DocumentSeriesDateFormat,
  DocumentSeriesResetPeriod,
  DocumentSeriesSeparator,
} from '../types/general-setting.types'

const SEP_NONE = '__none__'

const props = defineProps<{
  open: boolean
  editingSeries: DocumentNumberSeriesItem | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  saved: [series: DocumentNumberSeriesItem]
}>()

const saving = ref(false)
const generalError = ref('')
const errors = ref<Record<string, string>>({})

const form = reactive<{
  prefix: string
  separator: string
  date_format: DocumentSeriesDateFormat
  reset_period: DocumentSeriesResetPeriod
  padding_length: number
  next_number: number
  is_active: boolean
}>({
  prefix: '',
  separator: '-',
  date_format: 'Ymd',
  reset_period: 'daily',
  padding_length: 6,
  next_number: 1,
  is_active: true,
})

const separatorOptions = [
  { value: '-', label: 'Tanda Hubung (-)' },
  { value: '/', label: 'Garis Miring (/)' },
  { value: SEP_NONE, label: 'Tanpa Pemisah' },
] as const

const dateFormatOptions = [
  { value: 'Ymd', label: 'YYYYMMDD (Harian — mis. 20261215)' },
  { value: 'Ym', label: 'YYYYMM (Bulanan — mis. 202612)' },
  { value: 'Y', label: 'YYYY (Tahunan — mis. 2026)' },
  { value: 'none', label: 'Tanpa Tanggal' },
] as const

const resetPeriodOptions = [
  { value: 'daily', label: 'Reset Setiap Hari' },
  { value: 'monthly', label: 'Reset Setiap Bulan' },
  { value: 'yearly', label: 'Reset Setiap Tahun' },
  { value: 'never', label: 'Tidak Pernah Reset (Berlanjut)' },
] as const

const livePreview = computed(() => {
  const now = new Date()
  const y = String(now.getFullYear())
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')

  const sep = form.separator === SEP_NONE ? '' : form.separator
  const prefix = (form.prefix.trim().toUpperCase() || 'DOC')
  const datePart =
    form.date_format === 'Ymd'
      ? `${y}${m}${d}`
      : form.date_format === 'Ym'
        ? `${y}${m}`
        : form.date_format === 'Y'
          ? y
          : ''

  const pad = Math.min(8, Math.max(3, Math.round(Number(form.padding_length) || 6)))
  const seq = Math.max(1, Math.round(Number(form.next_number) || 1))
  const seqStr = String(seq).padStart(pad, '0')

  if (!datePart) {
    return `${prefix}${sep}${seqStr}`
  }

  return `${prefix}${sep}${datePart}${sep}${seqStr}`
})

watch(
  () => [props.open, props.editingSeries] as const,
  ([isOpen, item]) => {
    if (!isOpen || !item) return
    generalError.value = ''
    errors.value = {}
    form.prefix = item.prefix
    form.separator = item.separator === '' ? SEP_NONE : item.separator
    form.date_format = item.date_format
    form.reset_period = item.reset_period
    form.padding_length = Number(item.padding_length ?? 6)
    form.next_number = Number(item.next_number ?? 1)
    form.is_active = Boolean(item.is_active)
  },
  { immediate: true },
)

function validateClient(): boolean {
  const next: Record<string, string> = {}
  const prefix = form.prefix.trim().toUpperCase()
  if (!prefix) {
    next.prefix = 'Prefix dokumen wajib diisi.'
  } else if (!/^[A-Z0-9_-]+$/.test(prefix)) {
    next.prefix = 'Prefix hanya boleh huruf kapital, angka, (-), atau (_).'
  }
  if (!Number.isFinite(form.padding_length) || form.padding_length < 3 || form.padding_length > 8) {
    next.padding_length = 'Panjang digit urutan harus antara 3 sampai 8.'
  }
  if (!Number.isFinite(form.next_number) || form.next_number < 1) {
    next.next_number = 'Nomor awal minimal 1.'
  }
  errors.value = next
  return Object.keys(next).length === 0
}

async function handleSubmit() {
  if (!props.editingSeries) return
  generalError.value = ''
  if (!validateClient()) return

  saving.value = true
  errors.value = {}

  const payload: DocumentNumberSeriesPayload = {
    prefix: form.prefix.trim().toUpperCase(),
    separator: (form.separator === SEP_NONE ? '' : form.separator) as DocumentSeriesSeparator,
    date_format: form.date_format,
    reset_period: form.reset_period,
    padding_length: Math.min(8, Math.max(3, Math.round(Number(form.padding_length) || 6))),
    next_number: Math.max(1, Math.round(Number(form.next_number) || 1)),
    is_active: form.is_active,
  }

  try {
    const saved = await generalSettingService.updateDocumentSeries(props.editingSeries.id, payload)
    toast.success(`Format penomoran "${saved.name}" berhasil diperbarui.`)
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
            <HugeiconsIcon :icon="File02Icon" class="size-5" aria-hidden="true" />
          </div>
          <div class="min-w-0">
            <DialogTitle>Ubah Format Penomoran</DialogTitle>
            <DialogDescription>
              {{ editingSeries?.name }} ({{ editingSeries?.module_label }})
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <form class="flex min-h-0 flex-1 flex-col overflow-hidden" @submit.prevent="handleSubmit">
        <div class="flex-1 overflow-y-auto min-h-0 px-5 py-4 space-y-4">
          <Alert v-if="generalError" variant="destructive">
            <HugeiconsIcon :icon="Alert02Icon" class="size-4" aria-hidden="true" />
            <AlertTitle>Format penomoran belum tersimpan</AlertTitle>
            <AlertDescription>{{ generalError }}</AlertDescription>
          </Alert>

          <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-primary/5 px-4 py-3">
            <div>
              <p class="text-xs font-medium text-muted-foreground">Pratinjau Nomor Dokumen</p>
              <p class="mt-0.5 text-base font-semibold tracking-tight tabular-nums text-foreground">
                {{ livePreview }}
              </p>
            </div>
            <Badge variant="outline">{{ editingSeries?.module_label }}</Badge>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <Field :data-invalid="!!errors.prefix">
              <FieldLabel for="ds-prefix" required>Prefix Dokumen</FieldLabel>
              <Input
                id="ds-prefix"
                v-model="form.prefix"
                placeholder="Contoh: PO"
                maxlength="16"
                class="uppercase tabular-nums"
                :disabled="saving"
                :aria-invalid="!!errors.prefix"
                @input="form.prefix = form.prefix.toUpperCase()"
              />
              <FieldError v-if="errors.prefix">{{ errors.prefix }}</FieldError>
            </Field>

            <Field :data-invalid="!!errors.separator">
              <FieldLabel required>Pemisah (Separator)</FieldLabel>
              <Select
                :model-value="form.separator"
                :disabled="saving"
                @update:model-value="(val) => { form.separator = String(val) }"
              >
                <SelectTrigger class="w-full" :aria-invalid="!!errors.separator">
                  <SelectValue placeholder="Pilih pemisah..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="opt in separatorOptions" :key="opt.value" :value="opt.value">
                    {{ opt.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
              <FieldError v-if="errors.separator">{{ errors.separator }}</FieldError>
            </Field>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <Field :data-invalid="!!errors.date_format">
              <FieldLabel required>Format Tanggal</FieldLabel>
              <Select
                :model-value="form.date_format"
                :disabled="saving"
                @update:model-value="(val) => { form.date_format = String(val) as DocumentSeriesDateFormat }"
              >
                <SelectTrigger class="w-full" :aria-invalid="!!errors.date_format">
                  <SelectValue placeholder="Pilih format tanggal..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="opt in dateFormatOptions" :key="opt.value" :value="opt.value">
                    {{ opt.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
              <FieldError v-if="errors.date_format">{{ errors.date_format }}</FieldError>
            </Field>

            <Field :data-invalid="!!errors.reset_period">
              <FieldLabel required>Periode Reset Nomor</FieldLabel>
              <Select
                :model-value="form.reset_period"
                :disabled="saving"
                @update:model-value="(val) => { form.reset_period = String(val) as DocumentSeriesResetPeriod }"
              >
                <SelectTrigger class="w-full" :aria-invalid="!!errors.reset_period">
                  <SelectValue placeholder="Pilih periode reset..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="opt in resetPeriodOptions" :key="opt.value" :value="opt.value">
                    {{ opt.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
              <FieldError v-if="errors.reset_period">{{ errors.reset_period }}</FieldError>
            </Field>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <Field :data-invalid="!!errors.padding_length">
              <FieldLabel for="ds-padding" required>Jumlah Digit Urutan</FieldLabel>
              <NumberField
                id="ds-padding"
                :model-value="form.padding_length"
                :min="3"
                :max="8"
                :step="1"
                locale="id-ID"
                :disabled="saving"
                @update:model-value="(val) => { form.padding_length = val === undefined || Number.isNaN(val) ? 6 : val }"
              >
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput
                    class="px-10 tabular-nums"
                    placeholder="6"
                    :aria-invalid="!!errors.padding_length"
                  />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
              <FieldDescription>Antara 3 s/d 8 digit (mis. 6 = 000001).</FieldDescription>
              <FieldError v-if="errors.padding_length">{{ errors.padding_length }}</FieldError>
            </Field>

            <Field :data-invalid="!!errors.next_number">
              <FieldLabel for="ds-next-number" required>Nomor Urut Awal Minimal</FieldLabel>
              <NumberField
                id="ds-next-number"
                :model-value="form.next_number"
                :min="1"
                :max="99999999"
                :step="1"
                locale="id-ID"
                :disabled="saving"
                @update:model-value="(val) => { form.next_number = val === undefined || Number.isNaN(val) ? 1 : val }"
              >
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput
                    class="px-10 tabular-nums"
                    placeholder="1"
                    :aria-invalid="!!errors.next_number"
                  />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
              <FieldDescription>Berguna saat migrasi agar nomor melanjutkan urutan lama.</FieldDescription>
              <FieldError v-if="errors.next_number">{{ errors.next_number }}</FieldError>
            </Field>
          </div>

          <div class="rounded-lg border bg-muted/25 p-3.5">
            <div class="flex items-center justify-between gap-4">
              <div class="space-y-0.5">
                <p class="text-sm font-medium">Aktifkan Format Kustom</p>
                <p class="text-xs text-muted-foreground">Jika nonaktif, sistem otomatis menggunakan format standar bawaan (PREFIX-YYYYMMDD-000001).</p>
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
            Simpan Format
          </Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
</template>
