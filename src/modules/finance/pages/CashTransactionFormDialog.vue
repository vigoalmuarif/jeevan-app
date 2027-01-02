<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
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
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import { extractApiError, formatRupiah } from '@/modules/sales/utils/format'
import { cashLedgerService } from '../services/cash-ledger.service'
import { cashCategoryService } from '../services/cash-category.service'
import type { CashBankAccountBalance } from '../types/cash-ledger.types'
import type { CashCategory } from '../types/finance-reporting.types'

const props = defineProps<{
  open: boolean
  mode: 'cash_in' | 'cash_out' | 'sales_settlement'
  accounts: CashBankAccountBalance[]
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'saved'): void
}>()

const submitting = ref(false)
const loadingCategories = ref(false)
const categories = ref<CashCategory[]>([])

const accountId = ref<string>('')
const cashCategoryId = ref<string>('')
const fallbackCategory = ref('')
const amount = ref<number>(0)
const referenceNumber = ref('')
const description = ref('')

const dialogTitle = computed(() => {
  if (props.mode === 'cash_out') return 'Catat Kas Keluar / Biaya'
  if (props.mode === 'sales_settlement') return 'Catat Setoran Penjualan / Shift'
  return 'Catat Kas Masuk'
})

const operationalCategories = computed(() =>
  categories.value.filter((c) => c.affects_profit_loss),
)

const nonOperationalCategories = computed(() =>
  categories.value.filter((c) => !c.affects_profit_loss),
)

const settlementPresets = ['Setoran Shift Kasir', 'Setoran Harian Outlet']

async function loadCategoryOptions() {
  if (props.mode === 'sales_settlement') {
    categories.value = []
    fallbackCategory.value = settlementPresets[0] ?? ''
    cashCategoryId.value = ''
    return
  }

  loadingCategories.value = true
  try {
    const dir = props.mode === 'cash_out' ? 'out' : 'in'
    categories.value = await cashCategoryService.options(dir)
    const first = categories.value[0]
    cashCategoryId.value = first ? String(first.id) : ''
  } catch {
    categories.value = []
  } finally {
    loadingCategories.value = false
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return
    const defaultAcc = props.accounts.find((a) => a.is_default) ?? props.accounts[0]
    accountId.value = defaultAcc ? String(defaultAcc.id) : ''
    amount.value = 0
    referenceNumber.value = ''
    description.value = ''
    loadCategoryOptions()
  },
)

async function handleSubmit() {
  if (!accountId.value) {
    toast.warning('Pilih akun kas/bank terlebih dahulu.')
    return
  }
  if (!amount.value || Number(amount.value) <= 0) {
    toast.warning('Nominal harus lebih dari 0.')
    return
  }
  if (description.value.trim().length < 3) {
    toast.warning('Keterangan wajib diisi minimal 3 karakter.')
    return
  }

  submitting.value = true
  try {
    const selectedCat = categories.value.find((c) => String(c.id) === cashCategoryId.value)
    const res = await cashLedgerService.createManual({
      cash_bank_account_id: Number(accountId.value),
      transaction_type: props.mode,
      cash_category_id: selectedCat ? selectedCat.id : null,
      category: selectedCat ? selectedCat.name : fallbackCategory.value.trim() || null,
      amount: Number(amount.value),
      reference_number: referenceNumber.value.trim() || null,
      description: description.value.trim(),
    })
    toast.success(res.message)
    emit('update:open', false)
    emit('saved')
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal mencatat transaksi kas/bank.'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-[480px] max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden">
      <DialogHeader class="px-6 py-4 pr-10 border-b bg-muted/20 shrink-0">
        <DialogTitle>{{ dialogTitle }}</DialogTitle>
        <DialogDescription>
          Saldo akun kas/bank akan langsung diperbarui secara atomik di buku kas.
        </DialogDescription>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto min-h-0 px-6 py-4 space-y-4">
        <div class="space-y-1.5">
          <Label>Akun Kas / Bank *</Label>
          <Select v-model="accountId">
            <SelectTrigger class="w-full">
              <SelectValue placeholder="Pilih akun kas/bank" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="acc in accounts" :key="acc.id" :value="String(acc.id)">
                {{ acc.name }} (Saldo: {{ formatRupiah(acc.current_balance) }})
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div class="grid gap-3.5 sm:grid-cols-2">
          <div class="min-w-0 space-y-1.5">
            <Label for="cash-amount">Nominal *</Label>
            <MoneyInput id="cash-amount" v-model="amount" placeholder="0" />
          </div>

          <div v-if="mode === 'sales_settlement'" class="min-w-0 space-y-1.5">
            <Label>Kategori</Label>
            <Select v-model="fallbackCategory">
              <SelectTrigger class="w-full">
                <SelectValue placeholder="Pilih kategori" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem v-for="cat in settlementPresets" :key="cat" :value="cat">
                  {{ cat }}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div v-else class="min-w-0 space-y-1.5">
            <Label>Kategori {{ mode === 'cash_out' ? 'Biaya / Kas Keluar' : 'Kas Masuk' }}</Label>
            <Select v-model="cashCategoryId" :disabled="loadingCategories">
              <SelectTrigger class="w-full">
                <SelectValue :placeholder="loadingCategories ? 'Memuat...' : 'Pilih kategori'" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup v-if="operationalCategories.length > 0">
                  <SelectLabel>
                    {{ mode === 'cash_out' ? 'Beban Operasional (Laba Rugi)' : 'Pendapatan Lain (Laba Rugi)' }}
                  </SelectLabel>
                  <SelectItem v-for="cat in operationalCategories" :key="cat.id" :value="String(cat.id)">
                    {{ cat.name }}
                  </SelectItem>
                </SelectGroup>
                <SelectGroup v-if="nonOperationalCategories.length > 0">
                  <SelectLabel>Non-Operasional (Tidak Masuk Laba Rugi)</SelectLabel>
                  <SelectItem v-for="cat in nonOperationalCategories" :key="cat.id" :value="String(cat.id)">
                    {{ cat.name }}
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div class="space-y-1.5">
          <Label for="cash-ref">No. Referensi / Kwitansi (Opsional)</Label>
          <Input id="cash-ref" v-model="referenceNumber" class="w-full" placeholder="Contoh: KW-001 atau No. Bukti Transfer" />
        </div>

        <div class="space-y-1.5">
          <Label for="cash-desc">Keterangan *</Label>
          <Textarea
            id="cash-desc"
            v-model="description"
            rows="3"
            class="w-full"
            placeholder="Jelaskan keperluan kas masuk / keluar secara singkat..."
          />
        </div>
      </div>

      <div class="px-6 py-3.5 border-t bg-muted/25 flex items-center justify-end gap-2 shrink-0">
        <Button variant="outline" :disabled="submitting" @click="emit('update:open', false)">
          Batal
        </Button>
        <Button :disabled="submitting" @click="handleSubmit">
          <Spinner v-if="submitting" class="mr-2 size-4" />
          Simpan Transaksi
        </Button>
      </div>
    </DialogContent>
  </Dialog>
</template>
