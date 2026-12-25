<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { AlertTriangle, Trash2 } from '@lucide/vue'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { normalizeError } from '@/lib/errors'
import { toast } from 'vue-sonner'
import { reasonCodeService } from '@/modules/settings/services/reason-code.service'
import type { ReasonCodeItem } from '@/modules/settings/types/reason-code.types'
import { stockBatchService, type StockBatchItem } from '../../services/stock-batch.service'

const open = defineModel<boolean>('open', { default: false })

const props = defineProps<{
  batchItem?: StockBatchItem | null
}>()

const emit = defineEmits<{
  completed: []
}>()

const NONE_REASON = '__none__'
const quantity = ref<number>(0)
const selectedReasonCode = ref<string>(NONE_REASON)
const reasonOptions = ref<ReasonCodeItem[]>([])
const note = ref('')
const referenceNo = ref('')
const submitting = ref(false)
const errorMessage = ref('')

async function loadReasonOptions() {
  if (reasonOptions.value.length > 0) return
  try {
    reasonOptions.value = await reasonCodeService.options('stock_write_off')
  } catch {
    reasonOptions.value = []
  }
}

function handleReasonSelect(val: unknown) {
  const code = String(val)
  selectedReasonCode.value = code
  if (code === NONE_REASON) return
  const matched = reasonOptions.value.find(r => r.code === code)
  if (!matched) return
  const batchSuffix = props.batchItem ? ` — Batch ${props.batchItem.batch_number}` : ''
  note.value = `[${matched.code}] ${matched.name}${batchSuffix}`
}

const qtyFmt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })
const maxQty = computed(() => Number(props.batchItem?.quantity ?? 0))
const baseUnit = computed(() => props.batchItem?.base_unit_code || props.batchItem?.base_unit_name || 'unit')

watch(
  [open, () => props.batchItem],
  ([isOpen, item]) => {
    if (isOpen && item) {
      void loadReasonOptions()
      quantity.value = Number(item.quantity) || 0
      selectedReasonCode.value = NONE_REASON
      note.value = item.expiry_status === 'expired'
        ? `Pemusnahan stok kedaluwarsa batch ${item.batch_number} (exp ${item.expiry_date})`
        : ''
      referenceNo.value = ''
      errorMessage.value = ''
    }
  },
  { immediate: true },
)

async function handleSubmit() {
  if (!props.batchItem) return

  const qty = Number(quantity.value)
  if (Number.isNaN(qty) || qty <= 0) {
    errorMessage.value = 'Jumlah pemusnahan harus lebih besar dari 0.'
    return
  }
  if (qty > maxQty.value) {
    errorMessage.value = `Jumlah pemusnahan tidak boleh melebihi sisa batch (${qtyFmt.format(maxQty.value)} ${baseUnit.value}).`
    return
  }
  if (note.value.trim().length < 3) {
    errorMessage.value = 'Alasan pemusnahan wajib diisi minimal 3 karakter.'
    return
  }

  submitting.value = true
  errorMessage.value = ''
  try {
    const result = await stockBatchService.writeOff(props.batchItem.id, {
      quantity: qty,
      note: note.value.trim(),
      reference_no: referenceNo.value.trim() || null,
    })
    toast.success(`Pemusnahan batch berhasil dicatat (${result.reference_no}).`)
    open.value = false
    emit('completed')
  } catch (error) {
    const normalized = normalizeError(error)
    errorMessage.value = normalized.message
    toast.error(normalized.message)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2 text-destructive">
          <Trash2 class="size-4" />
          Musnahkan Batch (Expiry Write-Off)
        </DialogTitle>
        <DialogDescription v-if="batchItem" class="text-xs">
          <strong>{{ batchItem.product_name }}</strong>
          <span v-if="batchItem.variant_name"> · {{ batchItem.variant_name }}</span>
          — Batch <span class="font-mono">{{ batchItem.batch_number }}</span>
          di <strong>{{ batchItem.warehouse_name }}</strong>
        </DialogDescription>
      </DialogHeader>

      <form class="space-y-4" @submit.prevent="handleSubmit">
        <Alert variant="destructive" class="py-2.5">
          <AlertTriangle class="size-4" />
          <AlertDescription class="text-xs">
            Aksi ini akan mengurangi saldo batch spesifik sekaligus memotong saldo stok gudang secara permanen dan mencatat mutasi <strong>Pemusnahan Kedaluwarsa</strong>.
          </AlertDescription>
        </Alert>

        <div class="grid grid-cols-2 gap-3">
          <Field>
            <FieldLabel for="writeoff-qty">Jumlah Dimusnahkan ({{ baseUnit }})</FieldLabel>
            <Input
              id="writeoff-qty"
              v-model.number="quantity"
              type="number"
              min="0.0001"
              :max="maxQty"
              step="any"
              required
            />
            <p class="text-[11px] text-muted-foreground">
              Maksimal sisa batch: {{ qtyFmt.format(maxQty) }} {{ baseUnit }}
            </p>
          </Field>

          <Field>
            <FieldLabel for="writeoff-ref">No. Berita Acara (opsional)</FieldLabel>
            <Input
              id="writeoff-ref"
              v-model="referenceNo"
              placeholder="Otomatis WOF-..."
              maxlength="100"
            />
          </Field>
        </div>

        <Field v-if="reasonOptions.length > 0">
          <FieldLabel optional>Kode Alasan Standar</FieldLabel>
          <Select :model-value="selectedReasonCode" :disabled="submitting" @update:model-value="handleReasonSelect">
            <SelectTrigger class="w-full">
              <SelectValue placeholder="Pilih alasan standar..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem :value="NONE_REASON">Tulis alasan manual</SelectItem>
              <SelectItem v-for="rc in reasonOptions" :key="rc.id" :value="rc.code">
                [{{ rc.code }}] {{ rc.name }}
              </SelectItem>
            </SelectContent>
          </Select>
        </Field>

        <Field>
          <FieldLabel for="writeoff-note" required>Alasan / Catatan Pemusnahan</FieldLabel>
          <Textarea
            id="writeoff-note"
            v-model="note"
            rows="3"
            placeholder="Jelaskan kondisi barang dan prosedur pemusnahan untuk audit..."
            required
          />
        </Field>

        <FieldError v-if="errorMessage">{{ errorMessage }}</FieldError>

        <DialogFooter class="pt-1">
          <Button type="button" variant="outline" size="sm" :disabled="submitting" @click="open = false">
            Batal
          </Button>
          <Button type="submit" variant="destructive" size="sm" :disabled="submitting">
            {{ submitting ? 'Memproses...' : 'Konfirmasi Pemusnahan' }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
