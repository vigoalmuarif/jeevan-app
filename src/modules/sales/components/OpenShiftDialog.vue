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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { salesService } from '../services/sales.service'
import type { CashierShift, CashierShiftSummary, PosBranchOption } from '../types/sales.types'
import { extractApiError } from '../utils/format'

const props = defineProps<{
  open: boolean
  branches: PosBranchOption[]
  defaultBranchId: number | null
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

const OPENING_CASH_PRESETS = [0, 100_000, 200_000, 300_000, 500_000] as const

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
    <DialogContent class="sm:max-w-md p-0 gap-0 overflow-hidden">
      <DialogHeader class="px-5 pt-5 pb-4 border-b bg-muted/20 space-y-1">
        <DialogTitle class="text-base font-semibold">Buka Shift Kasir</DialogTitle>
        <DialogDescription class="text-xs">
          Masukkan modal awal uang tunai di laci kasir sebelum memulai transaksi POS.
        </DialogDescription>
      </DialogHeader>

      <form class="flex flex-col" @submit.prevent="handleSubmit">
        <div class="p-5 space-y-4">
          <div v-if="errorMessage" class="p-3 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive text-xs font-medium">
            {{ errorMessage }}
          </div>

          <div class="space-y-1.5">
            <Label class="text-xs">Cabang</Label>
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
          </div>

          <div class="space-y-2">
            <Label for="opening-cash" class="text-xs">Modal Awal Kas (Rp)</Label>
            <Input
              id="opening-cash"
              :model-value="openingCash"
              type="number"
              min="0"
              step="1000"
              class="h-10 text-base font-semibold tabular-nums bg-background"
              required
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
          </div>

          <div class="space-y-1.5">
            <Label for="shift-notes" class="text-xs">Catatan (Opsional)</Label>
            <Textarea
              id="shift-notes"
              v-model="notes"
              rows="2"
              class="resize-none text-xs bg-background"
              placeholder="Contoh: Shift Pagi"
            />
          </div>
        </div>

        <DialogFooter class="mx-0 mb-0 px-5 py-3.5 rounded-none border-t bg-muted/30 gap-2">
          <Button type="button" variant="outline" class="h-9 px-4" @click="emit('update:open', false)">Batal</Button>
          <Button type="submit" class="h-9 px-4 font-semibold" :disabled="submitting">
            {{ submitting ? 'Membuka...' : 'Buka Shift' }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
