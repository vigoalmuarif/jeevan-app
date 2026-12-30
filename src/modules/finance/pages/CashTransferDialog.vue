<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { MoneyInput } from '@/components/ui/input-group'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import Spinner from '@/components/ui/spinner/Spinner.vue'
import { extractApiError, formatRupiah } from '@/modules/sales/utils/format'
import { cashLedgerService } from '../services/cash-ledger.service'
import type { CashBankAccountBalance } from '../types/cash-ledger.types'

const props = defineProps<{
  open: boolean
  accounts: CashBankAccountBalance[]
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'saved'): void
}>()

const submitting = ref(false)
const fromAccountId = ref<string>('')
const toAccountId = ref<string>('')
const amount = ref<number>(0)
const description = ref('')

const fromAccount = computed(() =>
  props.accounts.find((a) => String(a.id) === fromAccountId.value) ?? null,
)
const toAccount = computed(() =>
  props.accounts.find((a) => String(a.id) === toAccountId.value) ?? null,
)

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return
    fromAccountId.value = props.accounts[0] ? String(props.accounts[0].id) : ''
    toAccountId.value = props.accounts[1] ? String(props.accounts[1].id) : ''
    amount.value = 0
    description.value = ''
  },
)

async function handleSubmit() {
  if (!fromAccountId.value || !toAccountId.value) {
    toast.warning('Pilih akun asal dan akun tujuan.')
    return
  }
  if (fromAccountId.value === toAccountId.value) {
    toast.warning('Akun tujuan tidak boleh sama dengan akun asal.')
    return
  }
  if (!amount.value || Number(amount.value) <= 0) {
    toast.warning('Nominal transfer harus lebih dari 0.')
    return
  }

  submitting.value = true
  try {
    const res = await cashLedgerService.transfer({
      from_account_id: Number(fromAccountId.value),
      to_account_id: Number(toAccountId.value),
      amount: Number(amount.value),
      description: description.value.trim() || null,
    })
    toast.success(`${res.message} (${res.data.transfer_group_code})`)
    emit('update:open', false)
    emit('saved')
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal memproses transfer antar akun.'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-[480px] max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden">
      <DialogHeader class="px-6 py-4 pr-10 border-b bg-muted/20 shrink-0">
        <DialogTitle>Transfer Antar Akun Kas &amp; Bank</DialogTitle>
        <DialogDescription>
          Pindahkan saldo dari satu akun kas/bank ke akun lain dalam satu transaksi atomik.
        </DialogDescription>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto min-h-0 px-6 py-4 space-y-4">
        <div class="grid gap-3.5 sm:grid-cols-2">
          <div class="min-w-0 space-y-1.5">
            <Label>Dari Akun *</Label>
            <Select v-model="fromAccountId">
              <SelectTrigger class="w-full">
                <SelectValue placeholder="Pilih akun asal" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem v-for="acc in accounts" :key="acc.id" :value="String(acc.id)">
                  {{ acc.name }}
                </SelectItem>
              </SelectContent>
            </Select>
            <p v-if="fromAccount" class="text-[11px] text-muted-foreground tabular-nums">
              Saldo saat ini: {{ formatRupiah(fromAccount.current_balance) }}
            </p>
          </div>

          <div class="min-w-0 space-y-1.5">
            <Label>Ke Akun *</Label>
            <Select v-model="toAccountId">
              <SelectTrigger class="w-full">
                <SelectValue placeholder="Pilih akun tujuan" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem v-for="acc in accounts" :key="acc.id" :value="String(acc.id)">
                  {{ acc.name }}
                </SelectItem>
              </SelectContent>
            </Select>
            <p v-if="toAccount" class="text-[11px] text-muted-foreground tabular-nums">
              Saldo saat ini: {{ formatRupiah(toAccount.current_balance) }}
            </p>
          </div>
        </div>

        <div class="space-y-1.5">
          <Label for="trf-amount">Nominal Transfer *</Label>
          <MoneyInput id="trf-amount" v-model="amount" placeholder="0" />
        </div>

        <div class="space-y-1.5">
          <Label for="trf-desc">Catatan Transfer (Opsional)</Label>
          <Textarea
            id="trf-desc"
            v-model="description"
            rows="2"
            class="w-full"
            placeholder="Contoh: Setoran tunai penjualan harian ke rekening BCA"
          />
        </div>
      </div>

      <div class="px-6 py-3.5 border-t bg-muted/25 flex items-center justify-end gap-2 shrink-0">
        <Button variant="outline" :disabled="submitting" @click="emit('update:open', false)">
          Batal
        </Button>
        <Button :disabled="submitting" @click="handleSubmit">
          <Spinner v-if="submitting" class="mr-2 size-4" />
          Proses Transfer
        </Button>
      </div>
    </DialogContent>
  </Dialog>
</template>
