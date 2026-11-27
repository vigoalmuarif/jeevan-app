<script setup lang="ts">
import { ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ArrowDownLeft, ArrowUpRight } from '@lucide/vue'
import { salesService } from '../services/sales.service'
import type { CashMovementType } from '../types/sales.types'
import { extractApiError } from '../utils/format'

const props = defineProps<{
  open: boolean
  shiftId: number | null
  shiftNumber?: string | null
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'recorded'): void
}>()

const movementType = ref<CashMovementType>('cash_in')
const amount = ref<number>(0)
const reason = ref('')
const submitting = ref(false)
const errorMessage = ref('')

function resetForm() {
  movementType.value = 'cash_in'
  amount.value = 0
  reason.value = ''
  errorMessage.value = ''
}

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) resetForm()
  },
)

async function handleSubmit() {
  if (submitting.value || !props.shiftId) return
  if (!amount.value || amount.value <= 0) {
    errorMessage.value = 'Nominal kas harus lebih besar dari 0.'
    return
  }
  if (!reason.value.trim()) {
    errorMessage.value = 'Keterangan / alasan wajib diisi.'
    return
  }

  submitting.value = true
  errorMessage.value = ''
  try {
    const res = await salesService.addShiftMovement(props.shiftId, {
      type: movementType.value,
      amount: Number(amount.value),
      reason: reason.value.trim(),
    })
    toast.success(
      res.message ||
        (movementType.value === 'cash_in'
          ? 'Kas masuk berhasil dicatat.'
          : 'Kas keluar berhasil dicatat.'),
    )
    emit('recorded')
    emit('update:open', false)
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Gagal mencatat mutasi kas.')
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
        <DialogTitle class="text-base font-semibold">Mutasi Kas Laci</DialogTitle>
        <DialogDescription class="text-xs">
          Catat kas masuk atau kas keluar pada shift
          <span v-if="shiftNumber" class="font-mono font-medium text-foreground">{{ shiftNumber }}</span>.
        </DialogDescription>
      </DialogHeader>

      <div class="p-5 space-y-4">
        <div v-if="errorMessage" class="p-3 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive text-xs font-medium">
          {{ errorMessage }}
        </div>

        <Tabs v-model="movementType" class="w-full">
          <TabsList class="grid w-full grid-cols-2">
            <TabsTrigger value="cash_in" class="gap-1.5 text-xs">
              <ArrowDownLeft class="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Kas Masuk
            </TabsTrigger>
            <TabsTrigger value="cash_out" class="gap-1.5 text-xs">
              <ArrowUpRight class="w-3.5 h-3.5 text-destructive" />
              Kas Keluar
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div class="space-y-1.5">
          <Label for="cash-movement-amount" class="text-xs">Nominal (Rp)</Label>
          <Input
            id="cash-movement-amount"
            :model-value="amount"
            type="number"
            min="0"
            step="1000"
            class="h-10 text-base font-semibold tabular-nums bg-background"
            placeholder="Contoh: 50000"
            @update:model-value="(val) => { amount = val === '' ? 0 : Math.max(0, Number(val) || 0) }"
          />
        </div>

        <div class="space-y-1.5">
          <Label for="cash-movement-reason" class="text-xs">Keterangan / Alasan</Label>
          <Textarea
            id="cash-movement-reason"
            v-model="reason"
            rows="2"
            class="resize-none text-xs bg-background"
            :placeholder="
              movementType === 'cash_in'
                ? 'Contoh: Tambah uang kembalian / receh'
                : 'Contoh: Beli es batu / perlengkapan operasional'
            "
          />
        </div>
      </div>

      <DialogFooter class="mx-0 mb-0 px-5 py-3.5 rounded-none border-t bg-muted/30 gap-2">
        <Button variant="outline" class="h-9 px-4" :disabled="submitting" @click="emit('update:open', false)">
          Batal
        </Button>
        <Button
          :variant="movementType === 'cash_out' ? 'destructive' : 'default'"
          class="h-9 px-4 font-semibold"
          :disabled="submitting || !amount || amount <= 0 || !reason.trim()"
          @click="handleSubmit"
        >
          {{ submitting ? 'Menyimpan...' : movementType === 'cash_in' ? 'Simpan Kas Masuk' : 'Simpan Kas Keluar' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
