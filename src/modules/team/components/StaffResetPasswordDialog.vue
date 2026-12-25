<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { AlertCircle, KeyRound } from '@lucide/vue'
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
import { Spinner } from '@/components/ui/spinner'
import { normalizeError } from '@/lib/errors'
import { staffService } from '../services/staff.service'
import type { StaffItem } from '../types/staff.types'

const props = defineProps<{
  open: boolean
  staff: StaffItem | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  done: []
}>()

const saving = ref(false)
const generalError = ref('')
const errors = ref<Record<string, string>>({})

const form = reactive({
  password: '',
  password_confirmation: '',
})

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return
    form.password = ''
    form.password_confirmation = ''
    generalError.value = ''
    errors.value = {}
  },
)

async function handleSubmit() {
  if (!props.staff) return
  generalError.value = ''
  errors.value = {}
  saving.value = true

  try {
    await staffService.resetPassword(props.staff.id, {
      password: form.password,
      password_confirmation: form.password_confirmation,
    })
    toast.success(`Password untuk ${props.staff.name} berhasil direset.`)
    emit('done')
    emit('update:open', false)
  } catch (err) {
    const normalized = normalizeError(err)
    if (Object.keys(normalized.errors).length > 0) {
      errors.value = { ...normalized.errors }
    }
    generalError.value = normalized.message ?? 'Gagal mereset password.'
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
          <div class="flex size-9 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <KeyRound class="size-5" />
          </div>
          <div>
            <DialogTitle class="text-base font-semibold">Reset Password Staf</DialogTitle>
            <DialogDescription class="text-xs">
              Atur password baru untuk <strong>{{ staff?.name }}</strong> ({{ staff?.email }}).
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <form class="flex flex-col" novalidate @submit.prevent="handleSubmit">
        <div class="space-y-4 px-6 py-5">
        <Alert v-if="generalError" variant="destructive">
          <AlertCircle class="size-4" />
          <AlertTitle>Gagal Reset Password</AlertTitle>
          <AlertDescription>{{ generalError }}</AlertDescription>
        </Alert>

        <Field :data-invalid="!!errors.password">
          <FieldLabel for="reset-pwd">Password Baru <span class="text-destructive">*</span></FieldLabel>
          <Input
            id="reset-pwd"
            v-model="form.password"
            type="password"
            placeholder="Minimal 8 karakter"
            required
            :disabled="saving"
          />
          <FieldError v-if="errors.password">{{ errors.password }}</FieldError>
        </Field>

        <Field :data-invalid="!!errors.password_confirmation">
          <FieldLabel for="reset-pwd-confirm">Konfirmasi Password <span class="text-destructive">*</span></FieldLabel>
          <Input
            id="reset-pwd-confirm"
            v-model="form.password_confirmation"
            type="password"
            placeholder="Ulangi password baru"
            required
            :disabled="saving"
          />
          <FieldError v-if="errors.password_confirmation">{{ errors.password_confirmation }}</FieldError>
        </Field>
        </div>

        <div class="flex items-center justify-end gap-2 border-t bg-muted/20 px-6 py-3.5">
          <Button type="button" variant="outline" :disabled="saving" @click="emit('update:open', false)">
            Batal
          </Button>
          <Button type="submit" :disabled="saving">
            <Spinner v-if="saving" class="mr-2 size-4" />
            Simpan Password
          </Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
</template>
