<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertCircle,
  Banknote,
  Calculator,
  CheckCircle2,
  CreditCard,
  Delete,
  Landmark,
  Plus,
  QrCode,
  Trash2,
  Wallet,
} from '@lucide/vue'
import type {
  PosPaymentMethodOption,
  SalesPaymentMethod,
  SalesPaymentPayload,
} from '../../../types/sales.types'
import { formatRupiah } from '../../../utils/format'
import type { CartTotals } from '../types'

const props = defineProps<{
  open: boolean
  cartTotals: CartTotals
  totalCartQty: number
  paymentMethods: PosPaymentMethodOption[]
  submitting: boolean
  error: string
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'submit', payments: SalesPaymentPayload[]): void
}>()

const payments = ref<SalesPaymentPayload[]>([])
const paymentsContainerRef = ref<HTMLElement | null>(null)
const showNumpad = ref(
  typeof window !== 'undefined' && window.localStorage.getItem('jeevan_pos_numpad') === '1',
)
const activeRowIdx = ref(0)
const numpadReplaceMode = ref(true)

watch(showNumpad, (enabled) => {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem('jeevan_pos_numpad', enabled ? '1' : '0')
  }
})

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) {
      payments.value = []
      return
    }
    activeRowIdx.value = 0
    numpadReplaceMode.value = true
    payments.value = [
      {
        payment_method: 'cash',
        amount: props.cartTotals.grandTotal,
        reference_number: null,
      },
    ]
    void nextTick(() => {
      setTimeout(() => {
        const amountInput = paymentsContainerRef.value?.querySelector<HTMLInputElement>('input[type="number"]')
        if (amountInput) {
          amountInput.focus()
          amountInput.select()
        }
      }, 80)
    })
  },
)

function getPaymentMethodIcon(method: SalesPaymentMethod) {
  switch (method) {
    case 'cash':
      return Banknote
    case 'qris':
      return QrCode
    case 'bank_transfer':
      return Landmark
    case 'ewallet':
      return Wallet
    case 'debit_card':
    case 'credit_card':
    default:
      return CreditCard
  }
}

function isCashPaymentMethod(method: SalesPaymentMethod): boolean {
  const found = props.paymentMethods.find((m) => m.value === method)
  return found ? found.is_cash : method === 'cash'
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

const totalPaidInput = computed(() =>
  roundMoney(payments.value.reduce((sum, p) => sum + Number(p.amount || 0), 0)),
)
const totalNonCashPaid = computed(() =>
  roundMoney(
    payments.value
      .filter((p) => !isCashPaymentMethod(p.payment_method))
      .reduce((sum, p) => sum + Number(p.amount || 0), 0),
  ),
)
const nonCashExceedsTotal = computed(() => totalNonCashPaid.value > props.cartTotals.grandTotal)
const checkoutChange = computed(() => roundMoney(Math.max(0, totalPaidInput.value - props.cartTotals.grandTotal)))
const checkoutRemaining = computed(() => roundMoney(Math.max(0, props.cartTotals.grandTotal - totalPaidInput.value)))

const hasCashPayment = computed(() =>
  payments.value.some((p) => isCashPaymentMethod(p.payment_method)),
)

const activeQuickAmount = computed(() => {
  if (payments.value.length === 1) {
    return Number(payments.value[0]?.amount ?? 0)
  }
  const cashRow = payments.value.find((p) => isCashPaymentMethod(p.payment_method))
  return cashRow ? Number(cashRow.amount ?? 0) : null
})

const quickAmountPresets = computed(() => {
  const total = props.cartTotals.grandTotal
  if (total <= 0) return [20000, 50000, 100000, 200000]

  const candidates = new Set<number>()
  const steps = total < 100000 ? [10000, 50000, 100000] : [10000, 50000, 100000, 500000]
  for (const step of steps) {
    const rounded = Math.ceil(total / step) * step
    if (rounded > total) candidates.add(rounded)
  }
  for (const bill of [20000, 50000, 100000, 200000, 500000]) {
    if (bill > total) candidates.add(bill)
  }

  return Array.from(candidates)
    .sort((a, b) => a - b)
    .slice(0, 5)
})

function formatQuickAmountLabel(amount: number): string {
  if (amount < 1_000_000 && amount % 1000 === 0) {
    return `${amount / 1000}rb`
  }
  return formatRupiah(amount)
}

function selectSingleMethod(method: SalesPaymentMethod) {
  const current = payments.value[0]
  numpadReplaceMode.value = true
  if (payments.value.length === 1 && current) {
    if (current.payment_method === method) return
    const nextIsCash = isCashPaymentMethod(method)
    const nextAmount = nextIsCash
      ? Number(current.amount) >= props.cartTotals.grandTotal
        ? Number(current.amount)
        : props.cartTotals.grandTotal
      : props.cartTotals.grandTotal
    payments.value = [
      {
        payment_method: method,
        amount: nextAmount,
        reference_number: nextIsCash ? null : current.reference_number ?? null,
      },
    ]
  } else {
    payments.value = [
      {
        payment_method: method,
        amount: props.cartTotals.grandTotal,
        reference_number: null,
      },
    ]
  }
}

function addSplitPaymentRow() {
  const remaining = checkoutRemaining.value
  payments.value.push({
    payment_method: 'qris',
    amount: remaining > 0 ? remaining : 0,
    reference_number: null,
  })
  activeRowIdx.value = payments.value.length - 1
  numpadReplaceMode.value = true
}

function removePaymentRow(index: number) {
  if (payments.value.length <= 1) return
  payments.value.splice(index, 1)
  if (activeRowIdx.value >= payments.value.length) {
    activeRowIdx.value = payments.value.length - 1
  }
}

function setExactAmount() {
  numpadReplaceMode.value = true
  if (payments.value.length === 0) {
    payments.value = [
      { payment_method: 'cash', amount: props.cartTotals.grandTotal, reference_number: null },
    ]
    return
  }
  if (payments.value.length === 1) {
    const row = payments.value[0]!
    payments.value = [{ ...row, amount: props.cartTotals.grandTotal }]
    return
  }
  const cashIdx = payments.value.findIndex((p) => isCashPaymentMethod(p.payment_method))
  const idx = cashIdx !== -1 ? cashIdx : payments.value.length - 1
  const otherTotal = payments.value.reduce(
    (sum, p, i) => (i === idx ? sum : sum + Number(p.amount || 0)),
    0,
  )
  const exactForRow = Math.max(0, props.cartTotals.grandTotal - otherTotal)
  payments.value = payments.value.map((p, i) =>
    i === idx ? { ...p, amount: exactForRow } : p,
  )
}

function setQuickAmount(amount: number) {
  numpadReplaceMode.value = true
  if (payments.value.length === 0) {
    payments.value = [{ payment_method: 'cash', amount, reference_number: null }]
    return
  }
  if (payments.value.length === 1) {
    const row = payments.value[0]!
    payments.value = [{ ...row, amount }]
    return
  }
  const cashIdx = payments.value.findIndex((p) => isCashPaymentMethod(p.payment_method))
  const idx = cashIdx !== -1 ? cashIdx : payments.value.length - 1
  payments.value = payments.value.map((p, i) =>
    i === idx ? { ...p, amount } : p,
  )
}

function handlePaymentRowMethodChange(idx: number, val: unknown) {
  const method = String(val) as SalesPaymentMethod
  const row = payments.value[idx]
  if (!row) return
  const nextIsCash = isCashPaymentMethod(method)
  payments.value = payments.value.map((p, i) => {
    if (i !== idx) return p
    const nextAmount =
      payments.value.length === 1 && !nextIsCash
        ? props.cartTotals.grandTotal
        : p.amount
    return {
      ...p,
      payment_method: method,
      amount: nextAmount,
      reference_number: nextIsCash ? null : p.reference_number ?? null,
    }
  })
}

function handlePaymentRowAmountInput(idx: number, val: string | number) {
  const numeric = val === '' ? 0 : Math.max(0, Number(val) || 0)
  const row = payments.value[idx]
  if (!row) return
  row.amount = numeric
}

function getActiveNumpadRowIndex(): number {
  if (payments.value.length === 0) return -1
  if (activeRowIdx.value >= 0 && activeRowIdx.value < payments.value.length) {
    return activeRowIdx.value
  }
  const cashIdx = payments.value.findIndex((p) => isCashPaymentMethod(p.payment_method))
  return cashIdx !== -1 ? cashIdx : payments.value.length - 1
}

function handleNumpadPress(key: string) {
  const idx = getActiveNumpadRowIndex()
  if (idx === -1) return
  const current = Math.max(0, Math.floor(Number(payments.value[idx]?.amount || 0)))
  let next = current

  if (key === 'C') {
    next = 0
    numpadReplaceMode.value = true
  } else if (key === 'BS') {
    next = Math.floor(current / 10)
    numpadReplaceMode.value = next === 0
  } else if (key === '+10000') {
    next = current + 10_000
    numpadReplaceMode.value = false
  } else if (key === '+50000') {
    next = current + 50_000
    numpadReplaceMode.value = false
  } else {
    const baseStr = numpadReplaceMode.value || current === 0 ? '' : String(current)
    const candidate = Number(`${baseStr}${key}`)
    if (!Number.isFinite(candidate) || candidate > 999_999_999_999) return
    next = candidate
    numpadReplaceMode.value = false
  }

  payments.value = payments.value.map((p, i) =>
    i === idx ? { ...p, amount: next } : p,
  )
}

function handleSubmit() {
  if (props.submitting || checkoutRemaining.value > 0 || nonCashExceedsTotal.value) return
  const payload = payments.value
    .filter((p) => Number(p.amount) > 0)
    .map((p) => ({
      payment_method: p.payment_method as SalesPaymentMethod,
      amount: Number(p.amount),
      reference_number: p.reference_number || null,
    }))
  emit('submit', payload)
}

defineExpose({ submitIfReady: handleSubmit })
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent
      class="sm:max-w-[860px] p-0 gap-0 overflow-hidden max-h-[92vh] flex flex-col"
      @pointer-down-outside.prevent
      @interact-outside.prevent
    >
      <DialogHeader class="px-6 pt-5 pb-4 border-b bg-muted/20 space-y-1 shrink-0">
        <DialogTitle class="text-base font-semibold">Pembayaran POS</DialogTitle>
        <DialogDescription class="text-xs">
          Pilih metode pembayaran atau kombinasikan beberapa metode (Split Payment).
        </DialogDescription>
      </DialogHeader>

      <div class="p-6 space-y-4 overflow-y-auto flex-1 min-h-0">
        <div
          v-if="error || nonCashExceedsTotal"
          class="flex items-center gap-2 p-3 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive text-xs font-medium"
        >
          <AlertCircle class="w-4 h-4 shrink-0" />
          <span>
            {{ error || 'Total pembayaran non-tunai tidak boleh melebihi total tagihan.' }}
          </span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-[1fr_280px] gap-6 items-start">
          <!-- LEFT: Quick Controls & Contextual Payment Rows -->
          <div class="space-y-4 min-w-0">
            <!-- Quick Single Method Selector with Icons -->
            <div v-if="payments.length === 1" class="space-y-2">
              <Label class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Metode Pembayaran
              </Label>
              <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <button
                  v-for="m in paymentMethods"
                  :key="m.value"
                  type="button"
                  class="flex items-center justify-center gap-2 h-10 px-3 rounded-lg border text-xs font-medium transition-all active:scale-[0.98]"
                  :class="
                    payments[0]?.payment_method === m.value
                      ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                      : 'border-border bg-background text-foreground hover:bg-muted/60 hover:border-primary/40'
                  "
                  @click="selectSingleMethod(m.value)"
                >
                  <component :is="getPaymentMethodIcon(m.value)" class="w-4 h-4 shrink-0" />
                  <span class="truncate">{{ m.label }}</span>
                </button>
              </div>
            </div>

            <!-- Quick Amount Presets + Virtual Numpad Toggle -->
            <div class="space-y-2">
              <div class="flex items-center justify-between gap-2">
                <Label class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Nominal Cepat
                </Label>
                <button
                  type="button"
                  class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors"
                  :class="
                    showNumpad
                      ? 'border-primary/40 bg-primary/10 text-primary'
                      : 'border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted/60'
                  "
                  @click="showNumpad = !showNumpad"
                >
                  <Calculator class="w-3 h-3" />
                  <span>{{ showNumpad ? 'Sembunyikan Numpad' : 'Numpad Sentuh' }}</span>
                </button>
              </div>
              <div class="flex flex-wrap gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  :variant="checkoutRemaining === 0 && checkoutChange === 0 ? 'default' : 'secondary'"
                  class="h-8 px-3 text-xs font-semibold"
                  @click="setExactAmount"
                >
                  Uang Pas
                </Button>
                <template v-if="hasCashPayment">
                  <Button
                    v-for="preset in quickAmountPresets"
                    :key="preset"
                    type="button"
                    size="sm"
                    :variant="activeQuickAmount === preset ? 'default' : 'outline'"
                    class="h-8 px-3 text-xs tabular-nums"
                    :class="activeQuickAmount === preset ? '' : 'bg-background hover:border-primary/50'"
                    @click="setQuickAmount(preset)"
                  >
                    {{ formatQuickAmountLabel(preset) }}
                  </Button>
                </template>
                <span
                  v-else
                  class="inline-flex items-center text-[11px] text-muted-foreground px-1.5"
                >
                  Pembayaran non-tunai mengikuti nominal tagihan.
                </span>
              </div>

              <!-- Optional Touchscreen Virtual Numpad -->
              <div
                v-if="showNumpad"
                class="rounded-xl border border-border/80 bg-muted/30 p-2 grid grid-cols-4 gap-1.5 select-none"
              >
                <Button type="button" variant="outline" class="h-10 text-sm font-semibold bg-background active:scale-95" @click="handleNumpadPress('7')">7</Button>
                <Button type="button" variant="outline" class="h-10 text-sm font-semibold bg-background active:scale-95" @click="handleNumpadPress('8')">8</Button>
                <Button type="button" variant="outline" class="h-10 text-sm font-semibold bg-background active:scale-95" @click="handleNumpadPress('9')">9</Button>
                <Button type="button" variant="secondary" class="h-10 text-xs font-semibold active:scale-95" title="Hapus 1 digit" @click="handleNumpadPress('BS')">
                  <Delete class="w-4 h-4" />
                </Button>

                <Button type="button" variant="outline" class="h-10 text-sm font-semibold bg-background active:scale-95" @click="handleNumpadPress('4')">4</Button>
                <Button type="button" variant="outline" class="h-10 text-sm font-semibold bg-background active:scale-95" @click="handleNumpadPress('5')">5</Button>
                <Button type="button" variant="outline" class="h-10 text-sm font-semibold bg-background active:scale-95" @click="handleNumpadPress('6')">6</Button>
                <Button type="button" variant="secondary" class="h-10 text-xs font-semibold text-destructive hover:text-destructive active:scale-95" title="Reset ke 0" @click="handleNumpadPress('C')">
                  C
                </Button>

                <Button type="button" variant="outline" class="h-10 text-sm font-semibold bg-background active:scale-95" @click="handleNumpadPress('1')">1</Button>
                <Button type="button" variant="outline" class="h-10 text-sm font-semibold bg-background active:scale-95" @click="handleNumpadPress('2')">2</Button>
                <Button type="button" variant="outline" class="h-10 text-sm font-semibold bg-background active:scale-95" @click="handleNumpadPress('3')">3</Button>
                <Button type="button" variant="outline" class="h-10 text-xs font-semibold bg-background tabular-nums active:scale-95" @click="handleNumpadPress('+10000')">+10rb</Button>

                <Button type="button" variant="outline" class="h-10 text-sm font-semibold bg-background active:scale-95" @click="handleNumpadPress('0')">0</Button>
                <Button type="button" variant="outline" class="h-10 text-sm font-semibold bg-background active:scale-95" @click="handleNumpadPress('00')">00</Button>
                <Button type="button" variant="outline" class="h-10 text-sm font-semibold bg-background active:scale-95" @click="handleNumpadPress('000')">000</Button>
                <Button type="button" variant="outline" class="h-10 text-xs font-semibold bg-background tabular-nums active:scale-95" @click="handleNumpadPress('+50000')">+50rb</Button>
              </div>
            </div>

            <!-- Payment Rows -->
            <div ref="paymentsContainerRef" class="space-y-2.5">
              <Label class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Rincian Pembayaran
              </Label>
              <div
                v-for="(pay, idx) in payments"
                :key="idx"
                class="grid grid-cols-1 sm:grid-cols-12 items-end gap-2.5 rounded-xl border border-border/80 p-3 bg-muted/20"
              >
                <div
                  class="space-y-1"
                  :class="!isCashPaymentMethod(pay.payment_method) ? 'sm:col-span-4' : 'sm:col-span-5'"
                >
                  <Label class="text-[11px] text-muted-foreground">Metode</Label>
                  <Select
                    :model-value="pay.payment_method"
                    @update:model-value="(val) => handlePaymentRowMethodChange(idx, val)"
                  >
                    <SelectTrigger class="h-10 w-full text-xs bg-background">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem v-for="m in paymentMethods" :key="m.value" :value="m.value">
                        {{ m.label }}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div
                  class="space-y-1"
                  :class="
                    !isCashPaymentMethod(pay.payment_method)
                      ? 'sm:col-span-4'
                      : payments.length > 1
                        ? 'sm:col-span-6'
                        : 'sm:col-span-7'
                  "
                >
                  <Label class="text-[11px] text-muted-foreground">Nominal (Rp)</Label>
                  <Input
                    :model-value="pay.amount"
                    type="number"
                    min="0"
                    step="500"
                    class="h-10 w-full text-base font-semibold bg-background tabular-nums"
                    @focus="activeRowIdx = idx; numpadReplaceMode = false"
                    @update:model-value="(val) => handlePaymentRowAmountInput(idx, val)"
                  />
                </div>

                <div
                  v-if="!isCashPaymentMethod(pay.payment_method)"
                  class="space-y-1"
                  :class="payments.length > 1 ? 'sm:col-span-3' : 'sm:col-span-4'"
                >
                  <Label class="text-[11px] text-muted-foreground">Ref (Opsional)</Label>
                  <Input
                    v-model="pay.reference_number"
                    class="h-10 w-full text-xs bg-background"
                    placeholder="No. referensi"
                  />
                </div>

                <div
                  v-if="payments.length > 1"
                  class="sm:col-span-1 flex justify-end"
                >
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    class="h-10 w-9 text-destructive hover:text-destructive hover:bg-destructive/10"
                    title="Hapus metode"
                    @click="removePaymentRow(idx)"
                  >
                    <Trash2 class="w-4 h-4" />
                  </Button>
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                class="w-full h-9 text-xs border-dashed text-muted-foreground hover:text-foreground"
                @click="addSplitPaymentRow"
              >
                <Plus class="w-3.5 h-3.5 mr-1.5" />
                Tambah Metode Bayar (Split Payment)
              </Button>
            </div>
          </div>

          <!-- RIGHT: Unified Modern Receipt Summary Card -->
          <div class="rounded-2xl border bg-muted/25 overflow-hidden shadow-2xs">
            <div class="px-4 py-3 border-b bg-muted/30 flex items-center justify-between">
              <span class="text-xs font-semibold text-foreground">Ringkasan Tagihan</span>
              <Badge variant="secondary" class="text-[10px] tabular-nums">
                {{ totalCartQty }} item
              </Badge>
            </div>

            <div class="p-4 space-y-3">
              <div class="space-y-1.5 text-xs">
                <div class="flex justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <span class="tabular-nums font-medium text-foreground/85">{{ formatRupiah(cartTotals.subtotal) }}</span>
                </div>
                <div v-if="cartTotals.totalDiscount > 0" class="flex justify-between text-emerald-600 dark:text-emerald-400 font-medium">
                  <span>Total Diskon</span>
                  <span class="tabular-nums">-{{ formatRupiah(cartTotals.totalDiscount) }}</span>
                </div>
                <div v-if="cartTotals.taxAmount > 0" class="flex justify-between text-muted-foreground">
                  <span>Pajak</span>
                  <span class="tabular-nums">{{ formatRupiah(cartTotals.taxAmount) }}</span>
                </div>
              </div>

              <div class="border-t border-dashed border-border pt-3 space-y-1">
                <p class="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Total Tagihan</p>
                <p class="text-2xl font-bold text-primary tabular-nums tracking-tight leading-none">
                  {{ formatRupiah(cartTotals.grandTotal) }}
                </p>
              </div>

              <div class="border-t border-border/60 pt-2.5 flex justify-between items-center text-xs">
                <span class="text-muted-foreground">Total Dibayar</span>
                <span class="font-semibold text-sm text-foreground tabular-nums">
                  {{ formatRupiah(totalPaidInput) }}
                </span>
              </div>
            </div>

            <!-- Highlighted Change / Remaining Status Banner -->
            <div
              class="px-4 py-3.5 border-t"
              :class="
                checkoutRemaining > 0
                  ? 'bg-destructive/10 border-destructive/20 text-destructive'
                  : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-400'
              "
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-semibold uppercase tracking-wider">
                  {{ checkoutRemaining > 0 ? 'Kurang Bayar' : 'Kembalian' }}
                </span>
                <span class="text-xl font-bold tabular-nums tracking-tight">
                  {{ formatRupiah(checkoutRemaining > 0 ? checkoutRemaining : checkoutChange) }}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <DialogFooter class="mx-0 mb-0 px-6 py-4 rounded-none border-t bg-muted/30 shrink-0 sm:items-center gap-2.5">
        <Button type="button" variant="outline" class="h-10 px-4" @click="emit('update:open', false)">
          Batal
        </Button>
        <Button
          type="button"
          class="h-10 px-5 font-semibold shadow-xs"
          title="Selesaikan pembayaran (Ctrl+Enter)"
          :disabled="submitting || checkoutRemaining > 0 || nonCashExceedsTotal"
          @click="handleSubmit"
        >
          <CheckCircle2 class="w-4 h-4 mr-2 shrink-0" />
          <span>{{ submitting ? 'Memproses...' : 'Selesaikan Pembayaran' }}</span>
          <kbd class="hidden sm:inline-flex ml-2 rounded bg-primary-foreground/15 px-1.5 py-0.5 text-[10px] font-sans font-medium text-primary-foreground/90">
            Ctrl+↵
          </kbd>
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
