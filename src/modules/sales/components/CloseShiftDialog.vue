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
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Separator } from '@/components/ui/separator'
import { salesService } from '../services/sales.service'
import type { CashierShift, CashierShiftSummary } from '../types/sales.types'
import { extractApiError, formatRupiah } from '../utils/format'

const props = defineProps<{
  open: boolean
  shift: CashierShift | null
  summary: CashierShiftSummary | null
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'closed', payload: { shift: CashierShift; summary: CashierShiftSummary }): void
}>()

const actualCash = ref<number>(0)
const notes = ref('')
const submitting = ref(false)
const errorMessage = ref('')

const expectedCash = computed(() => Number(props.summary?.expected_cash ?? props.shift?.opening_cash ?? 0))
const variance = computed(() => Number(actualCash.value || 0) - expectedCash.value)

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      actualCash.value = expectedCash.value
      notes.value = ''
      errorMessage.value = ''
    }
  },
)

async function handleClose() {
  if (!props.shift) return
  submitting.value = true
  errorMessage.value = ''
  try {
    const res = await salesService.closeShift(props.shift.id, {
      actual_cash: Number(actualCash.value || 0),
      notes: notes.value.trim() || null,
    })
    emit('closed', { shift: res.data, summary: res.summary })
    emit('update:open', false)
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Gagal menutup shift kasir.')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-lg p-0 gap-0 overflow-hidden max-h-[90vh] flex flex-col">
      <DialogHeader class="px-5 pt-5 pb-4 border-b bg-muted/20 space-y-1 shrink-0">
        <DialogTitle class="text-base font-semibold">Tutup Shift Kasir</DialogTitle>
        <DialogDescription v-if="shift" class="text-xs">
          <span class="font-mono font-medium text-foreground">{{ shift.shift_number }}</span>
          <span v-if="shift.branch?.name"> · {{ shift.branch.name }}</span>
        </DialogDescription>
      </DialogHeader>

      <form v-if="shift && summary" class="flex-1 flex flex-col min-h-0" @submit.prevent="handleClose">
        <div class="flex-1 overflow-y-auto p-5 space-y-4 min-h-0">
          <div v-if="errorMessage" class="p-3 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive text-xs font-medium">
            {{ errorMessage }}
          </div>

          <div class="rounded-xl border border-border/80 p-3.5 space-y-2 text-xs bg-muted/25 tabular-nums">
            <div class="flex justify-between">
              <span class="text-muted-foreground">Transaksi Selesai</span>
              <span class="font-semibold text-foreground">{{ summary.completed_transactions }} transaksi</span>
            </div>
            <div class="flex justify-between">
              <span class="text-muted-foreground">Modal Awal</span>
              <span class="font-medium text-foreground">{{ formatRupiah(summary.opening_cash) }}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-muted-foreground">Penjualan Tunai (Netto)</span>
              <span class="font-medium text-foreground">{{ formatRupiah(summary.cash_sales_net) }}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-muted-foreground">Penjualan Non-Tunai</span>
              <span class="font-medium text-foreground">{{ formatRupiah(summary.non_cash_sales) }}</span>
            </div>
            <div class="flex justify-between text-emerald-600 dark:text-emerald-400 font-medium">
              <span>Kas Masuk</span>
              <span>+{{ formatRupiah(summary.total_cash_in) }}</span>
            </div>
            <div class="flex justify-between text-destructive font-medium">
              <span>Kas Keluar</span>
              <span>-{{ formatRupiah(summary.total_cash_out) }}</span>
            </div>
            <Separator class="my-1" />
            <div class="flex justify-between items-baseline font-semibold text-sm pt-0.5">
              <span>Kas Seharusnya (Expected)</span>
              <span class="text-base font-bold text-primary">{{ formatRupiah(expectedCash) }}</span>
            </div>
          </div>

          <!-- Ringkasan Omzet per Channel (Dine-in, Takeaway, GoFood, ShopeeFood, dll.) -->
          <div
            v-if="summary.channel_breakdown && summary.channel_breakdown.length > 0"
            class="rounded-xl border border-border/80 p-3.5 space-y-2 text-xs bg-card tabular-nums"
          >
            <p class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Ringkasan per Channel
            </p>
            <div
              v-for="(ch, idx) in summary.channel_breakdown"
              :key="`${ch.order_type}-${ch.sales_channel ?? idx}`"
              class="flex items-center justify-between gap-2"
            >
              <span class="text-foreground font-medium truncate">
                {{ ch.label }}
                <span class="text-muted-foreground font-normal">({{ ch.count }} trx)</span>
              </span>
              <span class="font-semibold text-foreground shrink-0">{{ formatRupiah(ch.total) }}</span>
            </div>
          </div>

          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <Label for="actual-cash" class="text-xs">Uang Fisik Aktual di Laci (Rp)</Label>
              <button
                v-if="actualCash !== expectedCash"
                type="button"
                class="text-[11px] font-medium text-primary hover:underline"
                @click="actualCash = expectedCash"
              >
                Samakan dengan Expected
              </button>
            </div>
            <Input
              id="actual-cash"
              :model-value="actualCash"
              type="number"
              min="0"
              step="500"
              class="h-10 text-base font-semibold tabular-nums bg-background"
              required
              @update:model-value="(val) => { actualCash = val === '' ? 0 : Math.max(0, Number(val) || 0) }"
            />
            <div
              class="flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-semibold tabular-nums"
              :class="
                variance === 0
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                  : variance > 0
                    ? 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                    : 'border-destructive/30 bg-destructive/10 text-destructive'
              "
            >
              <span>
                {{ variance === 0 ? 'Kas Sesuai (Pas)' : variance > 0 ? 'Selisih Lebih (Surplus)' : 'Selisih Kurang' }}
              </span>
              <span class="text-sm font-bold">
                {{ variance >= 0 ? '+' : '' }}{{ formatRupiah(variance) }}
              </span>
            </div>
          </div>

          <div class="space-y-1.5">
            <Label for="close-notes" class="text-xs">Catatan Tutup Shift</Label>
            <Textarea
              id="close-notes"
              v-model="notes"
              rows="2"
              class="resize-none text-xs bg-background"
              placeholder="Catat keterangan jika ada selisih kas..."
            />
          </div>
        </div>

        <DialogFooter class="mx-0 mb-0 px-5 py-3.5 rounded-none border-t bg-muted/30 shrink-0 gap-2">
          <Button type="button" variant="outline" class="h-9 px-4" @click="emit('update:open', false)">Batal</Button>
          <Button type="submit" variant="destructive" class="h-9 px-4 font-semibold" :disabled="submitting">
            {{ submitting ? 'Menutup...' : 'Konfirmasi Tutup Shift' }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
