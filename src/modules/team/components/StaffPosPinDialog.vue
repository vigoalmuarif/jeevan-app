<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { AlertCircle, LockKeyhole } from '@lucide/vue'
import { toast } from 'vue-sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { normalizeError } from '@/lib/errors'
import { staffService } from '../services/staff.service'
import type { StaffItem } from '../types/staff.types'

const props = defineProps<{
  open: boolean
  staff: StaffItem | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  saved: [staff: StaffItem]
}>()

const saving = ref(false)
const generalError = ref('')
const errors = ref<Record<string, string>>({})

const form = reactive({
  enabled: true,
  pin: '',
  clear_pin: false,
})

watch(
  () => [props.open, props.staff] as const,
  ([isOpen, staff]) => {
    if (!isOpen || !staff) return
    form.enabled = staff.has_pos_pin ? Boolean(staff.pos_pin_enabled) : true
    form.pin = ''
    form.clear_pin = false
    generalError.value = ''
    errors.value = {}
  },
)

function sanitizePinInput() {
  form.pin = form.pin.replace(/\D/g, '').slice(0, 6)
}

async function handleSubmit() {
  if (!props.staff) return
  generalError.value = ''
  errors.value = {}

  if (form.enabled && !props.staff.has_pos_pin && form.pin.length !== 6) {
    errors.value.pin = 'PIN harus terdiri dari tepat 6 digit angka.'
    return
  }

  if (form.pin.length > 0 && form.pin.length !== 6) {
    errors.value.pin = 'PIN harus terdiri dari tepat 6 digit angka.'
    return
  }

  saving.value = true
  try {
    const updated = await staffService.updatePosPin(props.staff.id, {
      enabled: form.enabled,
      pin: form.enabled && form.pin.length === 6 ? form.pin : undefined,
      clear_pin: !form.enabled ? form.clear_pin : false,
    })

    toast.success(
      updated.pos_pin_enabled
        ? `PIN POS untuk ${updated.name} berhasil disimpan.`
        : `PIN POS untuk ${updated.name} telah dinonaktifkan.`,
    )
    emit('saved', updated)
    emit('update:open', false)
  } catch (err) {
    const normalized = normalizeError(err)
    if (Object.keys(normalized.errors).length > 0) {
      errors.value = { ...normalized.errors }
    }
    generalError.value = normalized.message ?? 'Gagal memperbarui PIN POS.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="flex flex-col gap-0 overflow-hidden p-0 sm:max-w-md">
      <DialogHeader class="border-b px-6 py-4">
        <div class="flex items-center gap-2.5">
          <div class="flex size-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <LockKeyhole class="size-5" />
          </div>
          <div>
            <DialogTitle class="text-base font-semibold">Pengaturan PIN POS</DialogTitle>
            <DialogDescription class="text-xs">
              Kelola PIN 6 digit untuk <strong>{{ staff?.name }}</strong> ({{ staff?.role?.display_name ?? '-' }}).
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <form class="flex flex-col" novalidate @submit.prevent="handleSubmit">
        <div class="space-y-4 px-6 py-5">
        <Alert v-if="generalError" variant="destructive">
          <AlertCircle class="size-4" />
          <AlertTitle>Gagal Menyimpan PIN</AlertTitle>
          <AlertDescription>{{ generalError }}</AlertDescription>
        </Alert>

        <div class="flex items-center justify-between gap-3 rounded-lg border p-3.5">
          <div>
            <p class="text-sm font-medium">Aktifkan PIN POS</p>
            <p class="text-xs text-muted-foreground">
              Digunakan untuk kunci layar kasir & otorisasi tindakan sensitif POS.
            </p>
          </div>
          <Switch v-model="form.enabled" :disabled="saving" />
        </div>

        <Field v-if="form.enabled" :data-invalid="!!errors.pin">
          <FieldLabel for="staff-pos-pin">
            {{ staff?.has_pos_pin ? 'PIN Baru (Opsional — kosongkan jika tetap)' : 'PIN 6 Digit' }}
            <span v-if="!staff?.has_pos_pin" class="text-destructive">*</span>
          </FieldLabel>
          <Input
            id="staff-pos-pin"
            v-model="form.pin"
            type="password"
            inputmode="numeric"
            maxlength="6"
            placeholder="••••••"
            class="tracking-[0.35em] tabular-nums"
            :disabled="saving"
            @input="sanitizePinInput"
          />
          <FieldError v-if="errors.pin">{{ errors.pin }}</FieldError>
          <p class="text-xs text-muted-foreground">
            Masukkan 6 digit angka (0–9). PIN disimpan dalam bentuk terenkripsi.
          </p>
        </Field>

        <label
          v-else-if="staff?.has_pos_pin"
          class="flex cursor-pointer items-start gap-2.5 rounded-lg border border-dashed p-3 text-sm"
        >
          <Checkbox
            :model-value="form.clear_pin"
            :disabled="saving"
            @update:model-value="form.clear_pin = $event === true"
          />
          <div>
            <p class="font-medium leading-tight">Hapus PIN tersimpan secara permanen</p>
            <p class="mt-0.5 text-xs text-muted-foreground">
              Jika dicentang, staf harus diaturkan PIN baru saat PIN diaktifkan kembali.
            </p>
          </div>
        </label>
        </div>

        <div class="flex items-center justify-end gap-2 border-t bg-muted/20 px-6 py-3.5">
          <Button type="button" variant="outline" :disabled="saving" @click="emit('update:open', false)">
            Batal
          </Button>
          <Button type="submit" :disabled="saving">
            <Spinner v-if="saving" class="mr-2 size-4" />
            Simpan PIN
          </Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
</template>
