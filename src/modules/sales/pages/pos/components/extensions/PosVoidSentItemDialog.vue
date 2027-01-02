<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { AlertTriangle, Lock, ShieldCheck } from '@lucide/vue'
import { reasonCodeService } from '@/modules/settings/services/reason-code.service'
import type { ReasonCodeItem } from '@/modules/settings/types/reason-code.types'
import { formatRupiah } from '../../../../utils/format'

export type SentItemVoidReasonCode =
  | 'wrong_input'
  | 'guest_cancelled'
  | 'out_of_stock'
  | 'kitchen_issue'
  | 'other'

export interface ReducedSentItemSummary {
  name: string
  reducedQty: number
  unitPrice: number
}

const props = defineProps<{
  open: boolean
  items: ReducedSentItemSummary[]
  submitting?: boolean
  error?: string
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  confirm: [payload: { void_reason_code: SentItemVoidReasonCode; void_reason_note: string; supervisor_pin: string }]
}>()

const REASON_OPTIONS: Array<{ code: SentItemVoidReasonCode; label: string; desc: string }> = [
  { code: 'wrong_input', label: 'Salah Input Kasir', desc: 'Salah pilih menu / qty' },
  { code: 'guest_cancelled', label: 'Tamu Batal', desc: 'Permintaan pembatalan tamu' },
  { code: 'out_of_stock', label: 'Bahan Habis', desc: 'Stok dapur tidak mencukupi' },
  { code: 'kitchen_issue', label: 'Kendala Dapur', desc: 'Pesanan terlalu lama / gagal' },
  { code: 'other', label: 'Alasan Lainnya', desc: 'Tulis keterangan di bawah' },
]

const reasonCode = ref<SentItemVoidReasonCode>('wrong_input')
const reasonNote = ref('')
const supervisorPin = ref('')
const masterVoidReasons = ref<ReasonCodeItem[]>([])

async function loadMasterVoidReasons() {
  if (masterVoidReasons.value.length > 0) return
  try {
    masterVoidReasons.value = await reasonCodeService.options('sales_void')
  } catch {
    masterVoidReasons.value = []
  }
}

function applyMasterVoidReason(item: ReasonCodeItem) {
  reasonNote.value = `[${item.code}] ${item.name}`
}

const totalVoidAmount = computed(() =>
  props.items.reduce((sum, item) => sum + item.reducedQty * item.unitPrice, 0),
)

const canSubmit = computed(() => {
  if (!reasonCode.value) return false
  if (reasonCode.value === 'other' && reasonNote.value.trim().length < 3) return false
  return true
})

watch(
  () => props.open,
  (open) => {
    if (!open) return
    void loadMasterVoidReasons()
    reasonCode.value = 'wrong_input'
    reasonNote.value = ''
    supervisorPin.value = ''
  },
)

function handleSubmit() {
  if (!canSubmit.value || props.submitting) return
  emit('confirm', {
    void_reason_code: reasonCode.value,
    void_reason_note: reasonNote.value.trim(),
    supervisor_pin: supervisorPin.value.trim(),
  })
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-lg max-h-[88vh] flex flex-col p-0 gap-0 overflow-hidden">
      <!-- Header -->
      <DialogHeader class="px-5 py-4 pr-11 border-b bg-muted/20 shrink-0 text-left">
        <div class="flex items-start gap-3">
          <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <ShieldCheck class="w-4.5 h-4.5" />
          </div>
          <div class="min-w-0">
            <DialogTitle class="text-sm font-semibold tracking-tight text-foreground">
              Otorisasi Pembatalan Item Dapur
            </DialogTitle>
            <DialogDescription class="text-xs mt-0.5 leading-relaxed">
              Item berikut sudah dikirim ke dapur (KDS). Pilih alasan pembatalan dan masukkan PIN Supervisor untuk mencatat audit.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <!-- Scrollable Body -->
      <form id="void-sent-item-form" class="flex-1 overflow-y-auto min-h-0 px-5 py-4 space-y-4" @submit.prevent="handleSubmit">
        <div
          v-if="error"
          class="flex items-start gap-2 rounded-xl border border-destructive/35 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive"
        >
          <AlertTriangle class="w-4 h-4 shrink-0 mt-0.5" />
          <span>{{ error }}</span>
        </div>

        <!-- Affected Sent Items -->
        <div class="rounded-xl border border-border/80 bg-muted/20 p-3 space-y-2">
          <div class="flex items-center justify-between text-[11px]">
            <span class="font-semibold uppercase tracking-wider text-muted-foreground">Item Dibatalkan / Dikurangi</span>
            <Badge variant="destructive" class="h-4.5 px-1.5 text-[10px] tabular-nums">
              -{{ formatRupiah(totalVoidAmount) }}
            </Badge>
          </div>
          <div class="divide-y divide-border/60">
            <div
              v-for="(item, idx) in items"
              :key="idx"
              class="flex items-center justify-between gap-2 py-1.5 text-xs first:pt-0 last:pb-0"
            >
              <span class="font-medium text-foreground truncate">
                {{ item.name }}
                <span class="text-rose-600 dark:text-rose-400 font-semibold tabular-nums">(-{{ item.reducedQty }}×)</span>
              </span>
              <span class="text-muted-foreground tabular-nums shrink-0">
                {{ formatRupiah(item.reducedQty * item.unitPrice) }}
              </span>
            </div>
          </div>
        </div>

        <!-- Void Reason Pills -->
        <div class="space-y-2">
          <Label class="text-xs font-semibold">Alasan Pembatalan *</Label>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              v-for="opt in REASON_OPTIONS"
              :key="opt.code"
              type="button"
              class="rounded-xl border px-3 py-2 text-left transition-all"
              :class="
                reasonCode === opt.code
                  ? 'border-primary bg-primary/6 ring-1 ring-primary/25'
                  : 'border-border/80 bg-background hover:bg-muted/40'
              "
              @click="reasonCode = opt.code"
            >
              <p class="text-xs font-semibold text-foreground leading-tight">{{ opt.label }}</p>
              <p class="text-[10px] text-muted-foreground mt-0.5">{{ opt.desc }}</p>
            </button>
          </div>
        </div>

        <!-- Optional Note -->
        <div class="space-y-1.5">
          <Label for="void-item-note" class="text-xs font-semibold">
            Catatan Tambahan {{ reasonCode === 'other' ? '*' : '(Opsional)' }}
          </Label>
          <div v-if="masterVoidReasons.length > 0" class="flex flex-wrap gap-1.5 pb-0.5">
            <Button
              v-for="rc in masterVoidReasons"
              :key="rc.id"
              type="button"
              variant="outline"
              size="sm"
              class="h-6 rounded-full px-2 text-[11px]"
              @click="applyMasterVoidReason(rc)"
            >
              {{ rc.name }}
            </Button>
          </div>
          <Input
            id="void-item-note"
            v-model="reasonNote"
            placeholder="Misal: Tamu ganti ke menu lain..."
            maxlength="255"
            class="h-9 text-xs bg-background"
          />
        </div>

        <!-- Supervisor PIN -->
        <div class="space-y-1.5">
          <Label for="void-supervisor-pin" class="text-xs font-semibold flex items-center gap-1.5">
            <Lock class="w-3.5 h-3.5 text-muted-foreground" />
            <span>PIN Supervisor / Manager (6 Digit)</span>
          </Label>
          <Input
            id="void-supervisor-pin"
            v-model="supervisorPin"
            type="password"
            inputmode="numeric"
            maxlength="6"
            autocomplete="one-time-code"
            placeholder="••••••"
            class="h-10 text-base tracking-[0.35em] tabular-nums bg-background"
          />
          <p class="text-[11px] text-muted-foreground">
            Diperlukan jika Owner/Supervisor telah mengaktifkan PIN POS. Setiap pembatalan otomatis dicatat di log audit.
          </p>
        </div>
      </form>

      <!-- Clean Full-Bleed Footer -->
      <div class="px-5 py-3.5 border-t bg-muted/25 flex items-center justify-end gap-2 shrink-0">
        <Button
          type="button"
          variant="outline"
          size="sm"
          class="h-8.5 px-4 text-xs bg-background"
          :disabled="submitting"
          @click="emit('update:open', false)"
        >
          Batal
        </Button>
        <Button
          type="submit"
          form="void-sent-item-form"
          variant="destructive"
          size="sm"
          class="h-8.5 px-4 text-xs font-semibold"
          :disabled="!canSubmit || submitting"
        >
          {{ submitting ? 'Memverifikasi...' : 'Konfirmasi & Update Dapur' }}
        </Button>
      </div>
    </DialogContent>
  </Dialog>
</template>
