<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Check, ListChecks, Split, Users } from '@lucide/vue'
import { toast } from 'vue-sonner'
import { createIdempotencyKey, salesService } from '../../../../services/sales.service'
import type {
  DiningTable,
  PosPaymentMethodOption,
  SalesPaymentMethod,
  SalesTransaction,
} from '../../../../types/sales.types'
import { extractApiError, formatRupiah } from '../../../../utils/format'

const props = defineProps<{
  open: boolean
  table: DiningTable | null
  openTransaction: SalesTransaction | null
  cashierShiftId: number | null
  paymentMethods: PosPaymentMethodOption[]
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (
    e: 'completed',
    payload: {
      paidTransaction: SalesTransaction
      remainingTransaction: SalesTransaction | null
      table: DiningTable
    },
  ): void
}>()

const mode = ref<'by_item' | 'equal'>('by_item')
const selectedItemIds = ref<number[]>([])
const paymentMethod = ref<SalesPaymentMethod>('cash')
const paidAmount = ref<number>(0)

// Split Equally state
const splitCount = ref<number>(2)
const equalPayments = ref<Array<{ payment_method: SalesPaymentMethod; amount: number }>>([])

const submitting = ref(false)
const errorMessage = ref('')

const items = computed(() => props.openTransaction?.items ?? [])
const grandTotal = computed(() => Number(props.openTransaction?.grand_total ?? 0))

const selectedTotal = computed(() =>
  items.value
    .filter((i) => selectedItemIds.value.includes(i.id))
    .reduce((sum, i) => sum + Number(i.total || 0), 0),
)

function rebuildEqualShares(count: number) {
  const safeCount = Math.max(2, Math.min(20, Math.floor(count || 2)))
  const defaultMethod = props.paymentMethods[0]?.value ?? 'cash'
  const total = Math.max(0, Math.round(grandTotal.value))
  const baseShare = Math.floor(total / safeCount)
  const remainder = total - baseShare * safeCount

  const next: Array<{ payment_method: SalesPaymentMethod; amount: number }> = []
  for (let i = 0; i < safeCount; i++) {
    const prevMethod = equalPayments.value[i]?.payment_method ?? defaultMethod
    const share = i === safeCount - 1 ? baseShare + remainder : baseShare
    next.push({ payment_method: prevMethod, amount: share })
  }
  equalPayments.value = next
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      mode.value = items.value.length > 1 ? 'by_item' : 'equal'
      selectedItemIds.value = []
      paymentMethod.value = props.paymentMethods[0]?.value ?? 'cash'
      paidAmount.value = 0
      splitCount.value = Math.max(2, Math.min(20, Number(props.table?.guest_count || 2)))
      rebuildEqualShares(splitCount.value)
      errorMessage.value = ''
    }
  },
)

watch(splitCount, (next) => {
  rebuildEqualShares(next)
})

watch(selectedTotal, (val) => {
  paidAmount.value = val
})

function toggleItem(id: number) {
  if (selectedItemIds.value.includes(id)) {
    selectedItemIds.value = selectedItemIds.value.filter((x) => x !== id)
  } else {
    selectedItemIds.value = [...selectedItemIds.value, id]
  }
}

const equalTotalEntered = computed(() =>
  equalPayments.value.reduce((sum, p) => sum + Number(p.amount || 0), 0),
)

async function handleSubmit() {
  if (!props.table || !props.openTransaction || submitting.value) return
  errorMessage.value = ''

  if (mode.value === 'by_item') {
    if (selectedItemIds.value.length === 0) return
    if (paidAmount.value < selectedTotal.value) {
      errorMessage.value = 'Nominal pembayaran kurang dari subtotal item terpilih.'
      return
    }

    submitting.value = true
    try {
      const res = await salesService.splitTableBill(props.table.id, {
        cashier_shift_id: props.cashierShiftId,
        item_ids: selectedItemIds.value,
        payments: [{ payment_method: paymentMethod.value, amount: paidAmount.value }],
      })
      toast.success(res.message || 'Split bill per item berhasil diproses.')
      emit('completed', {
        paidTransaction: res.data.paid_transaction,
        remainingTransaction: res.data.remaining_transaction,
        table: res.data.table,
      })
      emit('update:open', false)
    } catch (err) {
      errorMessage.value = extractApiError(err, 'Gagal memproses split bill.')
    } finally {
      submitting.value = false
    }
    return
  }

  // Split Equally: settle Open Bill atomically with N equal payment entries
  if (equalTotalEntered.value < grandTotal.value) {
    errorMessage.value = 'Total pembayaran seluruh orang masih kurang dari total tagihan.'
    return
  }

  submitting.value = true
  try {
    const count = equalPayments.value.length
    const res = await salesService.completeHeldTransaction(
      props.openTransaction.id,
      {
        cashier_shift_id: props.cashierShiftId,
        order_type: 'dine_in',
        dining_table_id: props.table.id,
        guest_count: props.table.guest_count ?? count,
        payments: equalPayments.value.map((p, idx) => ({
          payment_method: p.payment_method,
          amount: Number(p.amount || 0),
          reference_number: `Bagi Rata ${idx + 1}/${count}`,
        })),
      },
      createIdempotencyKey(),
    )
    toast.success(res.message || `Tagihan berhasil dibagi rata ${count} orang & dilunasi.`)
    emit('completed', {
      paidTransaction: res.data,
      remainingTransaction: null,
      table: props.table,
    })
    emit('update:open', false)
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Gagal menyelesaikan pembayaran bagi rata.')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-lg p-0 gap-0 overflow-hidden max-h-[88vh] flex flex-col">
      <!-- Header -->
      <DialogHeader class="px-5 py-4 pr-11 border-b bg-muted/20 shrink-0 text-left">
        <DialogTitle class="text-base font-semibold flex items-center gap-2">
          <Split class="w-4 h-4 text-primary" />
          <span>Split Bill — Meja {{ table?.code }}</span>
        </DialogTitle>
        <DialogDescription class="text-xs mt-0.5">
          Pilih pisah per item atau bagi rata total tagihan untuk rombongan.
        </DialogDescription>
      </DialogHeader>

      <!-- Mode Switcher -->
      <div class="px-5 pt-3.5 pb-2 border-b bg-background shrink-0">
        <div class="grid grid-cols-2 gap-1 rounded-xl bg-muted/60 p-1 border border-border/60">
          <button
            type="button"
            class="flex items-center justify-center gap-1.5 rounded-lg py-1.5 px-2 text-xs font-medium transition-all"
            :class="
              mode === 'by_item'
                ? 'bg-background text-foreground shadow-2xs font-semibold'
                : 'text-muted-foreground hover:text-foreground'
            "
            @click="mode = 'by_item'; errorMessage = ''"
          >
            <ListChecks class="w-3.5 h-3.5" />
            <span>Pisah per Item</span>
          </button>
          <button
            type="button"
            class="flex items-center justify-center gap-1.5 rounded-lg py-1.5 px-2 text-xs font-medium transition-all"
            :class="
              mode === 'equal'
                ? 'bg-background text-foreground shadow-2xs font-semibold'
                : 'text-muted-foreground hover:text-foreground'
            "
            @click="mode = 'equal'; errorMessage = ''"
          >
            <Users class="w-3.5 h-3.5" />
            <span>Bagi Rata (Per Orang)</span>
          </button>
        </div>
      </div>

      <!-- Scrollable Body -->
      <div class="flex-1 overflow-y-auto px-5 py-4 space-y-4 min-h-0">
        <div v-if="errorMessage" class="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {{ errorMessage }}
        </div>

        <!-- Mode 1: Split by Item -->
        <template v-if="mode === 'by_item'">
          <div class="space-y-2">
            <button
              v-for="item in items"
              :key="item.id"
              type="button"
              class="w-full flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition"
              :class="
                selectedItemIds.includes(item.id)
                  ? 'border-primary bg-primary/5 ring-1 ring-primary/25'
                  : 'border-border/80 bg-card hover:bg-muted/40'
              "
              @click="toggleItem(item.id)"
            >
              <div class="flex items-center gap-2.5 min-w-0">
                <span
                  class="flex h-4 w-4 shrink-0 items-center justify-center rounded border"
                  :class="
                    selectedItemIds.includes(item.id)
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-muted-foreground/40 bg-background'
                  "
                >
                  <Check v-if="selectedItemIds.includes(item.id)" class="w-3 h-3 stroke-[3]" />
                </span>
                <div class="min-w-0">
                  <p class="text-xs font-semibold truncate">
                    {{ item.quantity }}× {{ item.product_name }}
                  </p>
                  <p v-if="item.modifiers && item.modifiers.length > 0" class="text-[10px] text-muted-foreground truncate">
                    + {{ item.modifiers.map((m) => m.modifier_option_name).join(', ') }}
                  </p>
                </div>
              </div>
              <span class="text-xs font-semibold tabular-nums shrink-0">{{ formatRupiah(item.total) }}</span>
            </button>
          </div>

          <div class="grid grid-cols-2 gap-3 pt-2 border-t">
            <div class="space-y-1.5">
              <Label class="text-xs">Metode Bayar</Label>
              <select
                v-model="paymentMethod"
                class="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
              >
                <option v-for="m in paymentMethods" :key="m.value" :value="m.value">
                  {{ m.label }}
                </option>
              </select>
            </div>
            <div class="space-y-1.5">
              <Label class="text-xs">Nominal Bayar</Label>
              <Input v-model.number="paidAmount" type="number" min="0" class="h-9 text-xs tabular-nums" />
            </div>
          </div>
        </template>

        <!-- Mode 2: Split Equally -->
        <template v-else>
          <div class="rounded-xl border border-border/80 bg-muted/20 p-3.5 space-y-3">
            <div class="flex items-center justify-between gap-2">
              <Label class="text-xs font-semibold">Dibagi Berapa Orang?</Label>
              <div class="flex items-center gap-1">
                <button
                  v-for="n in [2, 3, 4, 5, 6]"
                  :key="n"
                  type="button"
                  class="h-7 w-7 rounded-lg border text-xs font-semibold transition"
                  :class="
                    splitCount === n
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background text-muted-foreground hover:text-foreground'
                  "
                  @click="splitCount = n"
                >
                  {{ n }}
                </button>
                <Input
                  v-model.number="splitCount"
                  type="number"
                  min="2"
                  max="20"
                  class="h-7 w-14 text-xs text-center tabular-nums bg-background"
                />
              </div>
            </div>

            <div class="flex items-center justify-between text-xs pt-2 border-t border-border/60">
              <span class="text-muted-foreground">Total Tagihan Meja</span>
              <span class="font-bold tabular-nums text-foreground">{{ formatRupiah(grandTotal) }}</span>
            </div>
          </div>

          <div class="space-y-2">
            <div
              v-for="(entry, idx) in equalPayments"
              :key="idx"
              class="flex items-center gap-2.5 rounded-xl border border-border/75 bg-card px-3 py-2.5"
            >
              <Badge variant="secondary" class="text-[10px] font-semibold w-18 justify-center shrink-0">
                Orang {{ idx + 1 }}
              </Badge>
              <select
                v-model="entry.payment_method"
                class="h-8 flex-1 rounded-md border border-input bg-background px-2 text-xs"
              >
                <option v-for="m in paymentMethods" :key="m.value" :value="m.value">
                  {{ m.label }}
                </option>
              </select>
              <Input
                v-model.number="entry.amount"
                type="number"
                min="0"
                class="h-8 w-28 text-xs text-right font-semibold tabular-nums bg-background"
              />
            </div>
          </div>
        </template>
      </div>

      <!-- Clean Full-Bleed Footer -->
      <div class="px-5 py-3.5 border-t bg-muted/25 flex items-center justify-between gap-3 shrink-0">
        <div class="text-left">
          <p class="text-[10px] text-muted-foreground uppercase font-semibold">
            {{ mode === 'by_item' ? 'Tagihan Split' : `Per Orang (${equalPayments.length}×)` }}
          </p>
          <p class="text-base font-bold tabular-nums leading-tight">
            {{ mode === 'by_item' ? formatRupiah(selectedTotal) : formatRupiah(equalPayments[0]?.amount ?? 0) }}
          </p>
        </div>
        <div class="flex items-center gap-2">
          <Button variant="outline" size="sm" class="h-8.5 px-4 text-xs bg-background" :disabled="submitting" @click="emit('update:open', false)">
            Batal
          </Button>
          <Button
            size="sm"
            class="h-8.5 px-4 text-xs font-semibold"
            :disabled="submitting || (mode === 'by_item' ? selectedItemIds.length === 0 : equalTotalEntered < grandTotal)"
            @click="handleSubmit"
          >
            {{
              submitting
                ? 'Memproses...'
                : mode === 'by_item'
                  ? `Bayar (${selectedItemIds.length} item)`
                  : `Lunasi Bagi ${equalPayments.length}`
            }}
          </Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
