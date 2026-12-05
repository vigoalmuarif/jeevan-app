<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { History, Loader2, Plus, RefreshCw, Wallet } from '@lucide/vue'
import { toast } from 'vue-sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import ComboboxSelect from '@/components/ui/combobox/ComboboxSelect.vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import MoneyInput from '@/components/ui/input-group/MoneyInput.vue'
import { Textarea } from '@/components/ui/textarea'
import { useCan } from '@/core/composables/useCan'
import { normalizeError } from '@/lib/errors'
import { purchaseOrderService } from '../../services/purchase-order.service'
import {
  supplierCreditService,
  type SupplierCreditBalanceRow,
  type SupplierCreditDetail,
} from '../../services/supplier-credit.service'

const { can } = useCan()
const loading = ref(false)
const balances = ref<SupplierCreditBalanceRow[]>([])
const suppliers = ref<Array<{ id: number; name: string; code: string | null }>>([])

const dpOpen = ref(false)
const savingDp = ref(false)
const dpForm = reactive({
  supplier_id: '',
  payment_date: new Date().toISOString().slice(0, 10),
  payment_method: 'transfer' as 'cash' | 'transfer' | 'giro' | 'other',
  amount: '' as number | string,
  reference_number: '',
  notes: '',
})

const historyOpen = ref(false)
const loadingHistory = ref(false)
const detail = ref<SupplierCreditDetail | null>(null)

const currencyFormat = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})
const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' })

const totalBalance = computed(() =>
  balances.value.reduce((sum, r) => sum + Number(r.balance), 0),
)
const activeSupplierCount = computed(() =>
  balances.value.filter(r => Number(r.balance) > 0).length,
)
const supplierOptions = computed(() =>
  suppliers.value.map(s => ({
    value: String(s.id),
    label: `${s.name}${s.code ? ` (${s.code})` : ''}`,
  })),
)
const paymentMethodOptions = [
  { value: 'transfer', label: 'Transfer Bank' },
  { value: 'cash', label: 'Tunai' },
  { value: 'giro', label: 'Giro / Cek' },
  { value: 'other', label: 'Lainnya' },
]

const mutationLabels: Record<string, string> = {
  purchase_return_credit: 'Retur Pembelian (+)',
  purchase_return_credit_void: 'Void Retur (-)',
  down_payment: 'Uang Muka / DP (+)',
  down_payment_void: 'Void DP (-)',
  payment_usage: 'Dipakai Bayar Faktur (-)',
  payment_usage_void: 'Void Pembayaran (+)',
}

async function fetchData() {
  loading.value = true
  try {
    const [balRows, options] = await Promise.all([
      supplierCreditService.listBalances(),
      purchaseOrderService.getOptions(),
    ])
    balances.value = balRows
    suppliers.value = options.suppliers
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    loading.value = false
  }
}

function openDpDialog(supplierId?: number) {
  Object.assign(dpForm, {
    supplier_id: supplierId ? String(supplierId) : '',
    payment_date: new Date().toISOString().slice(0, 10),
    payment_method: 'transfer',
    amount: '',
    reference_number: '',
    notes: '',
  })
  dpOpen.value = true
}

async function handleSaveDp() {
  const sid = Number(dpForm.supplier_id)
  const amount = Number(dpForm.amount) || 0
  if (!sid || amount <= 0) {
    toast.warning('Pilih supplier dan masukkan nominal uang muka lebih dari 0.')
    return
  }
  savingDp.value = true
  try {
    await supplierCreditService.recordDownPayment(sid, {
      payment_date: dpForm.payment_date,
      payment_method: dpForm.payment_method,
      amount,
      reference_number: dpForm.reference_number.trim() || null,
      notes: dpForm.notes.trim() || null,
    })
    toast.success('Uang muka / deposit supplier berhasil dicatat.')
    dpOpen.value = false
    await fetchData()
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    savingDp.value = false
  }
}

async function openHistory(supplierId: number) {
  historyOpen.value = true
  loadingHistory.value = true
  detail.value = null
  try {
    detail.value = await supplierCreditService.getSupplierDetail(supplierId)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    loadingHistory.value = false
  }
}

onMounted(fetchData)
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold tracking-tight">Saldo Kredit &amp; Uang Muka (DP) Supplier</h1>
        <p class="text-sm text-muted-foreground">
          Kelola saldo deposit supplier hasil retur maupun uang muka (DP) yang dapat dipakai untuk melunasi faktur pembelian.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <Button variant="outline" :disabled="loading" @click="fetchData">
          <RefreshCw class="mr-1.5 size-4" :class="{ 'animate-spin': loading }" />
          Muat Ulang
        </Button>
        <Button v-if="can('purchase.payment.create')" @click="openDpDialog()">
          <Plus class="mr-1.5 size-4" />
          Catat Uang Muka (DP)
        </Button>
      </div>
    </div>

    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div class="rounded-xl border bg-card p-4 shadow-sm">
        <div class="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <Wallet class="size-4 text-primary" />
          Total Saldo Kredit / Deposit Aktif
        </div>
        <p class="mt-1 text-2xl font-bold text-primary">{{ currencyFormat.format(totalBalance) }}</p>
      </div>
      <div class="rounded-xl border bg-card p-4 shadow-sm">
        <p class="text-xs font-medium text-muted-foreground">Supplier Memiliki Saldo</p>
        <p class="mt-1 text-2xl font-bold">{{ activeSupplierCount }} Supplier</p>
      </div>
    </div>

    <div class="rounded-xl border bg-card shadow-sm">
      <div v-if="loading" class="flex items-center justify-center py-14 text-muted-foreground">
        <Loader2 class="mr-2 size-5 animate-spin" />
        Memuat saldo kredit supplier...
      </div>

      <div v-else class="overflow-x-auto">
        <table class="w-full min-w-[700px] text-sm">
          <thead class="bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              <th class="p-3.5">Supplier</th>
              <th class="p-3.5">Mutasi Terakhir</th>
              <th class="p-3.5 text-right">Saldo Kredit Tersedia</th>
              <th class="p-3.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody class="divide-y">
            <tr v-if="balances.length === 0">
              <td colspan="4" class="p-10 text-center text-muted-foreground">
                Belum ada saldo kredit atau uang muka supplier.
              </td>
            </tr>
            <tr v-for="row in balances" :key="row.supplier_id" class="hover:bg-muted/20">
              <td class="p-3.5">
                <div class="font-medium">{{ row.supplier_name }}</div>
                <div v-if="row.supplier_code" class="text-xs text-muted-foreground">{{ row.supplier_code }}</div>
              </td>
              <td class="p-3.5 text-xs text-muted-foreground">
                {{ row.last_mutated_at ? dateFormat.format(new Date(row.last_mutated_at)) : '—' }}
              </td>
              <td class="p-3.5 text-right font-bold text-primary">
                {{ currencyFormat.format(Number(row.balance)) }}
              </td>
              <td class="p-3.5 text-right">
                <div class="flex justify-end gap-2">
                  <Button size="sm" variant="outline" @click="openHistory(row.supplier_id)">
                    <History class="mr-1.5 size-3.5" />
                    Riwayat Mutasi
                  </Button>
                  <Button v-if="can('purchase.payment.create')" size="sm" variant="secondary" @click="openDpDialog(row.supplier_id)">
                    + DP
                  </Button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Dialog Catat DP -->
    <Dialog v-model:open="dpOpen">
      <DialogContent class="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Catat Uang Muka (DP) / Deposit Supplier</DialogTitle>
          <DialogDescription>
            Nominal akan masuk ke saldo kredit supplier dan dapat dipilih sebagai metode pembayaran faktur pembelian.
          </DialogDescription>
        </DialogHeader>
        <div class="space-y-4 py-2">
          <Field>
            <FieldLabel required>Supplier</FieldLabel>
            <ComboboxSelect v-model="dpForm.supplier_id" :options="supplierOptions" placeholder="Pilih supplier..." />
          </Field>
          <div class="grid gap-3 sm:grid-cols-2">
            <Field>
              <FieldLabel required>Tanggal Bayar DP</FieldLabel>
              <Input v-model="dpForm.payment_date" type="date" />
            </Field>
            <Field>
              <FieldLabel required>Metode Bayar</FieldLabel>
              <ComboboxSelect v-model="dpForm.payment_method" :options="paymentMethodOptions" placeholder="Pilih metode" />
            </Field>
          </div>
          <div class="grid gap-3 sm:grid-cols-2">
            <Field>
              <FieldLabel required>Nominal (Rp)</FieldLabel>
              <MoneyInput v-model="dpForm.amount" placeholder="0" />
            </Field>
            <Field>
              <FieldLabel>No. Referensi (Opsional)</FieldLabel>
              <Input v-model="dpForm.reference_number" maxlength="50" placeholder="No. transfer / giro" />
            </Field>
          </div>
          <Field>
            <FieldLabel>Catatan (Opsional)</FieldLabel>
            <Textarea v-model="dpForm.notes" rows="2" placeholder="Keterangan uang muka / PO terkait" />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" :disabled="savingDp" @click="dpOpen = false">Batal</Button>
          <Button :disabled="savingDp" @click="handleSaveDp">
            <Loader2 v-if="savingDp" class="mr-1.5 size-4 animate-spin" />
            Simpan DP
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- Dialog Riwayat Mutasi -->
    <Dialog v-model:open="historyOpen">
      <DialogContent class="flex max-h-[90dvh] w-[calc(100vw-1rem)] max-w-4xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader class="border-b px-6 py-4">
          <DialogTitle>Riwayat Mutasi Saldo — {{ detail?.supplier.name ?? 'Supplier' }}</DialogTitle>
          <DialogDescription v-if="detail">
            Saldo tersedia saat ini: <strong>{{ currencyFormat.format(Number(detail.balance)) }}</strong>
          </DialogDescription>
        </DialogHeader>
        <div class="min-h-0 flex-1 overflow-auto p-6">
          <div v-if="loadingHistory" class="flex items-center justify-center py-10 text-muted-foreground">
            <Loader2 class="mr-2 size-5 animate-spin" /> Memuat mutasi...
          </div>
          <div v-else-if="detail" class="overflow-x-auto rounded-lg border">
            <table class="w-full min-w-[680px] text-xs">
              <thead class="bg-muted/50 text-left text-muted-foreground">
                <tr>
                  <th class="p-3">Tanggal</th>
                  <th class="p-3">Jenis Mutasi</th>
                  <th class="p-3">Referensi</th>
                  <th class="p-3 text-right">Mutasi</th>
                  <th class="p-3 text-right">Saldo Akhir</th>
                  <th class="p-3">Catatan</th>
                </tr>
              </thead>
              <tbody class="divide-y">
                <tr v-if="detail.mutations.length === 0">
                  <td colspan="6" class="p-6 text-center text-muted-foreground">Belum ada mutasi.</td>
                </tr>
                <tr v-for="m in detail.mutations" :key="m.id">
                  <td class="whitespace-nowrap p-3">{{ m.mutated_at ? dateFormat.format(new Date(m.mutated_at)) : '—' }}</td>
                  <td class="p-3">
                    <Badge :variant="Number(m.amount) >= 0 ? 'default' : 'secondary'">
                      {{ mutationLabels[m.mutation_type] ?? m.mutation_type }}
                    </Badge>
                  </td>
                  <td class="p-3 font-mono">{{ m.reference_number || '—' }}</td>
                  <td class="p-3 text-right font-semibold" :class="Number(m.amount) >= 0 ? 'text-emerald-600' : 'text-destructive'">
                    {{ Number(m.amount) >= 0 ? '+' : '' }}{{ currencyFormat.format(Number(m.amount)) }}
                  </td>
                  <td class="p-3 text-right font-semibold">{{ currencyFormat.format(Number(m.balance_after)) }}</td>
                  <td class="p-3 text-muted-foreground">{{ m.notes || '—' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <DialogFooter class="border-t px-6 py-3">
          <Button variant="outline" @click="historyOpen = false">Tutup</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
