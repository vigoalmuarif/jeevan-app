<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Delete, KeyRound, Loader2, Lock, LogOut, ShieldAlert } from '@lucide/vue'
import { salesService } from '../../../services/sales.service'
import { extractApiError } from '../../../utils/format'
import type { PosLockReason } from '../composables/usePosLock'

const props = defineProps<{
  open: boolean
  reason: PosLockReason
  userName: string
  userRole: string
  userAvatar?: string | null
  userInitials: string
}>()

const emit = defineEmits<{
  (e: 'unlocked', payload?: { pos_pin_enabled?: boolean; has_pos_pin?: boolean }): void
  (e: 'logout'): void
}>()

const mode = ref<'pin' | 'password'>('pin')
const pin = ref('')
const password = ref('')
const disablePinOnUnlock = ref(false)
const submitting = ref(false)
const errorMessage = ref('')
const shakeActive = ref(false)
const passwordInputRef = ref<HTMLInputElement | null>(null)
const overlayElRef = ref<HTMLElement | null>(null)
const tamperRenderKey = ref(0)
let domTamperObserver: MutationObserver | null = null
let isRemountingOverlay = false

const reasonText = computed(() => {
  if (props.reason === 'idle') {
    return 'Layar POS terkunci otomatis karena tidak ada aktivitas selama 10 menit.'
  }
  if (props.reason === 'manual') {
    return 'Layar POS sedang dikunci. Masukkan PIN untuk melanjutkan transaksi.'
  }
  return 'Masukkan PIN 6 digit Anda untuk mulai mengakses halaman Kasir POS.'
})

function triggerShake() {
  shakeActive.value = false
  requestAnimationFrame(() => {
    shakeActive.value = true
    setTimeout(() => {
      shakeActive.value = false
    }, 350)
  })
}

function resetState() {
  mode.value = 'pin'
  pin.value = ''
  password.value = ''
  disablePinOnUnlock.value = false
  errorMessage.value = ''
  submitting.value = false
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      resetState()
    }
  },
)

watch(mode, async (nextMode) => {
  errorMessage.value = ''
  if (nextMode === 'password') {
    await nextTick()
    passwordInputRef.value?.focus()
  }
})

function appendDigit(digit: string) {
  if (!props.open || mode.value !== 'pin' || submitting.value) return
  if (pin.value.length >= 6) return
  errorMessage.value = ''
  pin.value += digit
  if (pin.value.length === 6) {
    void submitPin()
  }
}

function backspaceDigit() {
  if (submitting.value || pin.value.length === 0) return
  errorMessage.value = ''
  pin.value = pin.value.slice(0, -1)
}

function clearPin() {
  if (submitting.value) return
  errorMessage.value = ''
  pin.value = ''
}

async function submitPin() {
  if (submitting.value || pin.value.length !== 6) return
  submitting.value = true
  errorMessage.value = ''
  try {
    await salesService.verifyPosPin(pin.value)
    resetState()
    emit('unlocked')
  } catch (err: unknown) {
    const status = (err as { response?: { status?: number } })?.response?.status
    if (status === 429) {
      errorMessage.value = 'Terlalu banyak percobaan PIN salah. Tunggu 1 menit atau buka dengan Password Akun.'
    } else {
      errorMessage.value = extractApiError(err, 'PIN yang Anda masukkan salah.')
    }
    pin.value = ''
    triggerShake()
  } finally {
    submitting.value = false
  }
}

async function submitPasswordUnlock() {
  if (submitting.value || !password.value.trim()) return
  submitting.value = true
  errorMessage.value = ''
  try {
    const res = await salesService.unlockPosPinWithPassword({
      password: password.value,
      disable_pin: disablePinOnUnlock.value,
    })
    resetState()
    emit('unlocked', {
      pos_pin_enabled: res.data.pos_pin_enabled,
      has_pos_pin: res.data.has_pos_pin,
    })
  } catch (err: unknown) {
    const status = (err as { response?: { status?: number } })?.response?.status
    if (status === 429) {
      errorMessage.value = 'Terlalu banyak percobaan gagal. Silakan tunggu 1 menit.'
    } else {
      errorMessage.value = extractApiError(err, 'Password akun yang Anda masukkan salah.')
    }
  } finally {
    submitting.value = false
  }
}

function handleKeydown(e: KeyboardEvent) {
  if (!props.open || mode.value !== 'pin' || submitting.value) return
  if (e.ctrlKey || e.metaKey || e.altKey) return

  if (/^[0-9]$/.test(e.key)) {
    e.preventDefault()
    appendDigit(e.key)
    return
  }
  if (e.key === 'Backspace') {
    e.preventDefault()
    backspaceDigit()
    return
  }
  if (e.key === 'Escape') {
    e.preventDefault()
    clearPin()
    return
  }
  if (e.key === 'Enter' && pin.value.length === 6) {
    e.preventDefault()
    void submitPin()
  }
}

function checkOverlayIntegrity() {
  if (!props.open || isRemountingOverlay) return
  const el = overlayElRef.value
  const card = el?.querySelector('[data-pos-lock-card]')
  const style = el && document.body.contains(el) ? window.getComputedStyle(el) : null
  const isHidden =
    !el ||
    !document.body.contains(el) ||
    !card ||
    el.hasAttribute('hidden') ||
    style?.display === 'none' ||
    style?.visibility === 'hidden' ||
    Number(style?.opacity ?? '1') < 0.5

  if (isHidden) {
    isRemountingOverlay = true
    tamperRenderKey.value++
    void nextTick(() => {
      isRemountingOverlay = false
    })
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)

  // Anti-tamper: jika overlay dihapus/disembunyikan lewat Inspect Element saat masih terkunci,
  // langsung remount <Teleport> (selain penegakan 423 Locked dari server).
  if (typeof MutationObserver !== 'undefined') {
    domTamperObserver = new MutationObserver(() => {
      checkOverlayIntegrity()
    })
    domTamperObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style', 'class', 'hidden'],
    })
  }
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
  domTamperObserver?.disconnect()
  domTamperObserver = null
})
</script>

<template>
  <Teleport v-if="open" :key="tamperRenderKey" to="body">
    <div
      ref="overlayElRef"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Layar Kunci Kasir POS"
    >
      <div data-pos-lock-card class="w-full max-w-sm rounded-2xl border bg-card p-6 shadow-2xl">
        <!-- Header & Kasir Identity -->
        <div class="flex flex-col items-center text-center">
          <div class="relative mb-3">
            <Avatar class="h-14 w-14 border-2 border-primary/20">
              <AvatarImage v-if="userAvatar" :src="userAvatar" :alt="userName" />
              <AvatarFallback class="text-base font-bold bg-primary/10 text-primary">
                {{ userInitials }}
              </AvatarFallback>
            </Avatar>
            <div class="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground shadow">
              <Lock class="h-3.5 w-3.5" />
            </div>
          </div>

          <div class="flex items-center gap-2">
            <h2 class="text-base font-semibold text-foreground">{{ userName }}</h2>
            <Badge variant="secondary" class="h-4 px-1.5 text-[10px] capitalize">{{ userRole }}</Badge>
          </div>
          <p class="mt-1.5 text-xs text-muted-foreground leading-relaxed">
            {{ reasonText }}
          </p>
        </div>

        <!-- PIN Mode -->
        <div v-if="mode === 'pin'" class="mt-6">
          <!-- 6-Digit PIN Dots -->
          <div
            class="flex items-center justify-center gap-3 py-2"
            :class="{ 'animate-pos-shake': shakeActive }"
          >
            <div
              v-for="idx in 6"
              :key="idx"
              class="flex h-10 w-10 items-center justify-center rounded-lg border-2 transition-all"
              :class="
                idx <= pin.length
                  ? 'border-primary bg-primary/10'
                  : 'border-border bg-muted/40'
              "
            >
              <span
                class="h-2.5 w-2.5 rounded-full transition-transform duration-150"
                :class="idx <= pin.length ? 'bg-primary scale-100' : 'bg-transparent scale-0'"
              />
            </div>
          </div>

          <!-- Error / Loading Status -->
          <div class="min-h-6 mt-2 text-center">
            <p v-if="submitting" class="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 class="h-3.5 w-3.5 animate-spin" />
              Memverifikasi PIN...
            </p>
            <p v-else-if="errorMessage" class="inline-flex items-center gap-1 text-xs text-destructive">
              <ShieldAlert class="h-3.5 w-3.5 shrink-0" />
              <span>{{ errorMessage }}</span>
            </p>
          </div>

          <!-- Touch Keypad -->
          <div class="mt-4 grid grid-cols-3 gap-2.5">
            <Button
              v-for="digit in ['1', '2', '3', '4', '5', '6', '7', '8', '9']"
              :key="digit"
              type="button"
              variant="outline"
              class="h-12 text-lg font-semibold tabular-nums"
              :disabled="submitting"
              @click="appendDigit(digit)"
            >
              {{ digit }}
            </Button>
            <Button
              type="button"
              variant="ghost"
              class="h-12 text-xs font-medium text-muted-foreground"
              :disabled="submitting || pin.length === 0"
              @click="clearPin"
            >
              Bersihkan
            </Button>
            <Button
              type="button"
              variant="outline"
              class="h-12 text-lg font-semibold tabular-nums"
              :disabled="submitting"
              @click="appendDigit('0')"
            >
              0
            </Button>
            <Button
              type="button"
              variant="ghost"
              class="h-12 text-muted-foreground"
              :disabled="submitting || pin.length === 0"
              aria-label="Hapus satu digit"
              @click="backspaceDigit"
            >
              <Delete class="h-5 w-5" />
            </Button>
          </div>

          <div class="mt-5 flex items-center justify-between border-t pt-4">
            <Button
              type="button"
              variant="link"
              size="sm"
              class="h-auto px-0 text-xs text-muted-foreground hover:text-foreground"
              :disabled="submitting"
              @click="mode = 'password'"
            >
              <KeyRound class="h-3.5 w-3.5 mr-1.5" />
              Lupa PIN?
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              class="h-8 text-xs text-destructive hover:text-destructive"
              :disabled="submitting"
              @click="emit('logout')"
            >
              <LogOut class="h-3.5 w-3.5 mr-1.5" />
              Keluar
            </Button>
          </div>
        </div>

        <!-- Password Fallback Mode -->
        <form v-else class="mt-6 space-y-4" @submit.prevent="submitPasswordUnlock">
          <div class="space-y-1.5">
            <Label for="pos-unlock-password" class="text-xs">Password Akun</Label>
            <Input
              id="pos-unlock-password"
              ref="passwordInputRef"
              v-model="password"
              type="password"
              placeholder="Masukkan password login akun Anda"
              autocomplete="current-password"
              :disabled="submitting"
            />
          </div>

          <div class="flex items-start gap-2">
            <Checkbox
              id="pos-unlock-disable-pin"
              v-model="disablePinOnUnlock"
              :disabled="submitting"
            />
            <Label
              for="pos-unlock-disable-pin"
              class="text-xs font-normal text-muted-foreground leading-snug cursor-pointer"
            >
              Sekalian nonaktifkan & reset PIN POS setelah layar terbuka
            </Label>
          </div>

          <p v-if="errorMessage" class="flex items-center gap-1.5 text-xs text-destructive">
            <ShieldAlert class="h-3.5 w-3.5 shrink-0" />
            <span>{{ errorMessage }}</span>
          </p>

          <Button type="submit" class="w-full" :disabled="submitting || !password.trim()">
            <Loader2 v-if="submitting" class="h-4 w-4 mr-2 animate-spin" />
            Buka Kunci dengan Password
          </Button>

          <div class="flex items-center justify-between border-t pt-3">
            <Button
              type="button"
              variant="link"
              size="sm"
              class="h-auto px-0 text-xs text-muted-foreground hover:text-foreground"
              :disabled="submitting"
              @click="mode = 'pin'"
            >
              Kembali ke Input PIN
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              class="h-8 text-xs text-destructive hover:text-destructive"
              :disabled="submitting"
              @click="emit('logout')"
            >
              <LogOut class="h-3.5 w-3.5 mr-1.5" />
              Keluar
            </Button>
          </div>
        </form>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
@keyframes pos-shake {
  0%, 100% {
    transform: translateX(0);
  }
  20%, 60% {
    transform: translateX(-6px);
  }
  40%, 80% {
    transform: translateX(6px);
  }
}

.animate-pos-shake {
  animation: pos-shake 0.35s ease-in-out;
}
</style>
