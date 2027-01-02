<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Spinner } from '@/components/ui/spinner'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { MoneyInput } from '@/components/ui/input-group'
import { History } from '@lucide/vue'
import { salesService } from '../services/sales.service'
import type {
  CashierShift,
  CashierShiftSummary,
  LastClosedShiftReference,
  PosBranchOption,
} from '../types/sales.types'
import { extractApiError, formatRupiah } from '../utils/format'

const props = defineProps<{
  open: boolean
  branches: PosBranchOption[]
  defaultBranchId: number | null
  lastClosedShift?: LastClosedShiftReference | null
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'opened', payload: { shift: CashierShift; summary: CashierShiftSummary }): void
}>()

const branchId = ref<number | null>(props.defaultBranchId)
const openingCash = ref<number>(0)
const notes = ref('')
const submitting = ref(false)
const errorMessage = ref('')
const fetchedLastClosedShift = ref<LastClosedShiftReference | null>(null)

const OPENING_CASH_PRESETS = [0, 100_000, 200_000, 300_000, 500_000] as const

const activeLastClosedShift = computed<LastClosedShiftReference | null>(() => {
  if (!branchId.value) return null
  if (props.lastClosedShift && props.lastClosedShift.branch_id === branchId.value) {
    return props.lastClosedShift
  }
  if (fetchedLastClosedShift.value && fetchedLastClosedShift.value.branch_id === branchId.value) {
    return fetchedLastClosedShift.value
  }
  return null
})

const previousClosingCash = computed<number | null>(() => {
  const refShift = activeLastClosedShift.value
  if (!refShift) return null
  const val = refShift.actual_cash ?? refShift.expected_cash
  return val !== null && Number.isFinite(val) ? Math.max(0, val) : null
})

const branchSelectValue = computed({
  get: () => (branchId.value ? String(branchId.value) : ''),
  set: (val: string) => {
    branchId.value = val ? Number(val) : null
  },
})

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      branchId.value = props.defaultBranchId ?? props.branches[0]?.id ?? null
      openingCash.value = 0
      notes.value = ''
      errorMessage.value = ''
    }
  },
)

watch(branchId, async (nextBranchId) => {
  if (!props.open || !nextBranchId) return
  if (props.lastClosedShift && props.lastClosedShift.branch_id === nextBranchId) {
    fetchedLastClosedShift.value = props.lastClosedShift
    return
  }
  try {
    const res = await salesService.getActiveShift(nextBranchId)
    fetchedLastClosedShift.value = res.last_closed_shift ?? null
  } catch {
    fetchedLastClosedShift.value = null
  }
})

function applyPreviousShiftCash() {
  if (previousClosingCash.value === null) return
  openingCash.value = previousClosingCash.value
}

async function handleSubmit() {
  if (!branchId.value) {
    errorMessage.value = 'Silakan pilih cabang terlebih dahulu.'
    return
  }

  submitting.value = true
  errorMessage.value = ''
  try {
    const res = await salesService.openShift({
      branch_id: branchId.value,
      opening_cash: Number(openingCash.value || 0),
      notes: notes.value.trim() || null,
    })
    emit('opened', { shift: res.data, summary: res.summary })
    emit('update:open', false)
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Gagal membuka shift kasir.')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent
      class="sm:max-w-md p-0 gap-0 overflow-hidden"
      @pointer-down-outside.prevent
      @interact-outside.prevent
    >
      <DialogHeader class="px-5 pt-5 pb-4 border-b bg-muted/20 space-y-1">
        <DialogTitle class="text-base font-semibold">Buka Shift Kasir</DialogTitle>
        <DialogDescription class="text-xs">
          Hitung uang fisik di laci kasir lalu masukkan sebagai modal awal shift.
        </DialogDescription>
      </DialogHeader>

      <form class="flex flex-col" @submit.prevent="handleSubmit">
        <div class="p-5 space-y-4">
          <div v-if="errorMessage" class="p-3 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive text-xs font-medium">
            {{ errorMessage }}
          </div>

          <FieldGroup class="gap-4">
            <Field class="gap-1.5">
              <FieldLabel class="text-xs">Cabang</FieldLabel>
              <Select v-model="branchSelectValue">
                <SelectTrigger class="w-full h-10 bg-background">
                  <SelectValue placeholder="Pilih Cabang" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="branch in branches" :key="branch.id" :value="String(branch.id)">
                    {{ branch.name }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </Field>

            <!-- Referensi Sisa Kas Shift Sebelumnya -->
            <div
              v-if="activeLastClosedShift && previousClosingCash !== null"
              class="rounded-xl border border-primary/25 bg-primary/5 p-3 space-y-2"
            >
              <div class="flex items-center justify-between gap-2">
                <div class="min-w-0">
                  <p class="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
                    <History class="w-3.5 h-3.5 text-primary shrink-0" />
                    <span class="truncate">
                      Sisa kas shift sebelumnya ({{ activeLastClosedShift.shift_number }}<template v-if="activeLastClosedShift.cashier_name"> · {{ activeLastClosedShift.cashier_name }}</template>)
                    </span>
                  </p>
                  <p class="text-sm font-bold text-foreground tabular-nums mt-0.5">
                    {{ formatRupiah(previousClosingCash) }}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  :variant="openingCash === previousClosingCash ? 'default' : 'outline'"
                  class="h-8 px-3 text-xs font-medium shrink-0"
                  @click="applyPreviousShiftCash"
                >
                  Gunakan
                </Button>
              </div>
              <p class="text-[11px] text-muted-foreground leading-snug">
                Tetap hitung ulang uang fisik di laci sebelum konfirmasi modal awal.
              </p>
            </div>

            <Field class="gap-2">
              <FieldLabel for="opening-cash" class="text-xs">Modal Awal Kas</FieldLabel>
              <MoneyInput
                :model-value="openingCash"
                class="h-10 bg-background"
                input-class="text-base font-semibold"
                placeholder="0"
                @update:model-value="(val) => { openingCash = val === '' ? 0 : Math.max(0, Number(val) || 0) }"
              />
              <div class="flex flex-wrap gap-1.5">
                <Button
                  v-for="preset in OPENING_CASH_PRESETS"
                  :key="preset"
                  type="button"
                  size="sm"
                  :variant="openingCash === preset ? 'default' : 'outline'"
                  class="h-7 px-2.5 text-[11px] tabular-nums"
                  @click="openingCash = preset"
                >
                  {{ preset === 0 ? 'Rp 0' : `${preset / 1000}rb` }}
                </Button>
              </div>
            </Field>

            <Field class="gap-1.5">
              <FieldLabel for="shift-notes" class="text-xs">Catatan (Opsional)</FieldLabel>
              <Textarea
                id="shift-notes"
                v-model="notes"
                rows="2"
                class="resize-none text-xs bg-background"
                placeholder="Contoh: Shift Siang / Serah terima dari Shift Pagi"
              />
            </Field>
          </FieldGroup>
        </div>

        <DialogFooter class="mx-0 mb-0 px-5 py-3.5 rounded-none border-t bg-muted/30 gap-2">
          <Button type="button" variant="outline" class="h-9 px-4" @click="emit('update:open', false)">Batal</Button>
          <Button type="submit" class="h-9 px-4 font-semibold" :disabled="submitting">
            <Spinner v-if="submitting" data-icon="inline-start" />
            <span>{{ submitting ? 'Membuka...' : 'Buka Shift' }}</span>
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
