<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Loader2, ShieldCheck } from '@lucide/vue'
import { salesService } from '../../../services/sales.service'
import { extractApiError } from '../../../utils/format'

const props = defineProps<{
  open: boolean
  posPinEnabled: boolean
  hasPosPin: boolean
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'updated', payload: { pos_pin_enabled: boolean; has_pos_pin: boolean }): void
}>()

const targetEnabled = ref(false)
const wantsChangePin = ref(false)
const authMethod = ref<'pin' | 'password'>('pin')
const currentPin = ref('')
const currentPassword = ref('')
const newPin = ref('')
const confirmPin = ref('')
const submitting = ref(false)
const errorMessage = ref('')

function resetForm() {
  targetEnabled.value = props.posPinEnabled
  wantsChangePin.value = props.posPinEnabled
  authMethod.value = 'pin'
  currentPin.value = ''
  currentPassword.value = ''
  newPin.value = ''
  confirmPin.value = ''
  errorMessage.value = ''
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      resetForm()
    }
  },
)

const needsNewPin = computed(() => {
  if (!targetEnabled.value) return false
  if (!props.hasPosPin) return true
  return wantsChangePin.value
})

const needsCurrentAuth = computed(() => {
  // Menonaktifkan PIN yang sedang aktif wajib verifikasi
  if (props.posPinEnabled && !targetEnabled.value) return true
  // Mengubah PIN lama wajib verifikasi
  if (targetEnabled.value && props.hasPosPin && wantsChangePin.value) return true
  return false
})

const hasChanges = computed(() => {
  if (targetEnabled.value !== props.posPinEnabled) return true
  if (targetEnabled.value && needsNewPin.value) return true
  return false
})

function sanitizeDigits(val: string): string {
  return val.replace(/\D/g, '').slice(0, 6)
}

async function handleSubmit() {
  if (submitting.value) return
  errorMessage.value = ''

  if (needsCurrentAuth.value) {
    if (authMethod.value === 'pin' && currentPin.value.length !== 6) {
      errorMessage.value = 'Masukkan PIN saat ini (6 digit angka).'
      return
    }
    if (authMethod.value === 'password' && !currentPassword.value.trim()) {
      errorMessage.value = 'Masukkan password akun Anda untuk konfirmasi.'
      return
    }
  }

  if (needsNewPin.value) {
    if (newPin.value.length !== 6) {
      errorMessage.value = 'PIN baru harus terdiri dari tepat 6 digit angka.'
      return
    }
    if (newPin.value !== confirmPin.value) {
      errorMessage.value = 'Konfirmasi PIN baru tidak cocok.'
      return
    }
  }

  submitting.value = true
  try {
    const res = await salesService.updatePosPin({
      enabled: targetEnabled.value,
      pin: needsNewPin.value ? newPin.value : undefined,
      pin_confirmation: needsNewPin.value ? confirmPin.value : undefined,
      current_pin: needsCurrentAuth.value && authMethod.value === 'pin' ? currentPin.value : undefined,
      current_password:
        needsCurrentAuth.value && authMethod.value === 'password' ? currentPassword.value : undefined,
    })

    emit('updated', res.data)
    toast.success(res.message || 'Pengaturan PIN POS berhasil disimpan.')
    emit('update:open', false)
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Gagal menyimpan pengaturan PIN POS.')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2 text-base">
          <ShieldCheck class="h-4 w-4 text-primary" />
          Keamanan PIN Kasir POS
        </DialogTitle>
        <DialogDescription class="text-xs">
          Saat aktif, halaman Kasir POS akan meminta PIN 6 digit setiap kali dibuka dan terkunci otomatis setelah 10 menit tanpa aktivitas.
        </DialogDescription>
      </DialogHeader>

      <form class="space-y-4 pt-1" @submit.prevent="handleSubmit">
        <!-- Toggle Enable/Disable -->
        <div class="flex items-center justify-between gap-3 rounded-lg border bg-muted/30 p-3">
          <div class="space-y-0.5">
            <Label for="pos-pin-toggle" class="text-xs font-semibold cursor-pointer">
              Aktifkan Kunci PIN POS
            </Label>
            <p class="text-[11px] text-muted-foreground">
              {{ targetEnabled ? 'Auto-lock 10 menit & kunci saat masuk POS aktif' : 'Halaman kasir POS tidak dikunci dengan PIN' }}
            </p>
          </div>
          <Switch id="pos-pin-toggle" v-model="targetEnabled" :disabled="submitting" />
        </div>

        <!-- Option to change PIN when re-enabling an existing PIN -->
        <div
          v-if="targetEnabled && hasPosPin && !posPinEnabled"
          class="flex items-center justify-between rounded-md border border-dashed px-3 py-2 text-xs"
        >
          <span class="text-muted-foreground">Anda sudah memiliki PIN tersimpan.</span>
          <Button
            type="button"
            variant="link"
            size="sm"
            class="h-auto p-0 text-xs"
            @click="wantsChangePin = !wantsChangePin"
          >
            {{ wantsChangePin ? 'Pakai PIN Lama' : 'Ganti PIN Baru' }}
          </Button>
        </div>

        <!-- Current Credential Verification -->
        <div v-if="needsCurrentAuth" class="space-y-2 rounded-lg border p-3">
          <div class="flex items-center justify-between">
            <Label class="text-xs font-medium">
              {{ authMethod === 'pin' ? 'Konfirmasi PIN Saat Ini' : 'Konfirmasi Password Akun' }}
            </Label>
            <Button
              type="button"
              variant="link"
              size="sm"
              class="h-auto p-0 text-[11px]"
              :disabled="submitting"
              @click="authMethod = authMethod === 'pin' ? 'password' : 'pin'"
            >
              {{ authMethod === 'pin' ? 'Pakai Password Akun' : 'Pakai PIN Saat Ini' }}
            </Button>
          </div>

          <Input
            v-if="authMethod === 'pin'"
            :model-value="currentPin"
            type="password"
            inputmode="numeric"
            maxlength="6"
            placeholder="Masukkan 6 digit PIN saat ini"
            autocomplete="off"
            :disabled="submitting"
            @update:model-value="currentPin = sanitizeDigits(String($event ?? ''))"
          />
          <Input
            v-else
            v-model="currentPassword"
            type="password"
            placeholder="Masukkan password login akun Anda"
            autocomplete="current-password"
            :disabled="submitting"
          />
        </div>

        <!-- New PIN Inputs -->
        <div v-if="needsNewPin" class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="space-y-1.5">
            <Label for="pos-pin-new" class="text-xs">PIN Baru (6 Digit)</Label>
            <Input
              id="pos-pin-new"
              :model-value="newPin"
              type="password"
              inputmode="numeric"
              maxlength="6"
              placeholder="••••••"
              autocomplete="new-password"
              :disabled="submitting"
              @update:model-value="newPin = sanitizeDigits(String($event ?? ''))"
            />
          </div>
          <div class="space-y-1.5">
            <Label for="pos-pin-confirm" class="text-xs">Konfirmasi PIN</Label>
            <Input
              id="pos-pin-confirm"
              :model-value="confirmPin"
              type="password"
              inputmode="numeric"
              maxlength="6"
              placeholder="••••••"
              autocomplete="new-password"
              :disabled="submitting"
              @update:model-value="confirmPin = sanitizeDigits(String($event ?? ''))"
            />
          </div>
        </div>

        <p v-if="errorMessage" class="text-xs text-destructive">
          {{ errorMessage }}
        </p>

        <DialogFooter class="gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            :disabled="submitting"
            @click="emit('update:open', false)"
          >
            Batal
          </Button>
          <Button type="submit" size="sm" :disabled="submitting || !hasChanges">
            <Loader2 v-if="submitting" class="h-3.5 w-3.5 mr-1.5 animate-spin" />
            Simpan Pengaturan
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
