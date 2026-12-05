<script setup lang="ts">
import { ref, watch } from 'vue'
import { Loader2, RefreshCw } from '@lucide/vue'
import { toast } from 'vue-sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { normalizeError } from '@/lib/errors'
import {
  purchaseApAgingService,
  type SupplierStatement,
} from '../../services/purchase-ap-aging.service'

const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  supplierId?: number
  supplierName?: string
}>()

const loading = ref(false)
const statement = ref<SupplierStatement | null>(null)
const dateFrom = ref('')
const dateTo = ref('')

const currencyFormat = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})
const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' })

async function fetchStatement() {
  if (!props.supplierId) return
  loading.value = true
  try {
    statement.value = await purchaseApAgingService.getSupplierStatement(props.supplierId, {
      date_from: dateFrom.value || undefined,
      date_to: dateTo.value || undefined,
    })
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    loading.value = false
  }
}

watch(
  () => [open.value, props.supplierId] as const,
  ([isOpen, sid]) => {
    if (isOpen && sid) {
      fetchStatement()
    }
  },
)
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="flex h-[90dvh] max-h-[94dvh] w-[calc(100vw-1rem)] max-w-5xl flex-col gap-0 overflow-hidden p-0">
      <DialogHeader class="border-b px-6 py-4">
        <DialogTitle>Kartu Hutang — {{ statement?.supplier.name ?? supplierName }}</DialogTitle>
        <DialogDescription>
          Mutasi kronologis faktur pembelian, pembayaran, dan potongan retur (Debit Note).
        </DialogDescription>
      </DialogHeader>

      <div class="flex flex-wrap items-end justify-between gap-3 border-b bg-muted/20 px-6 py-3">
        <div class="flex flex-wrap items-end gap-3">
          <div>
            <label class="mb-1 block text-xs text-muted-foreground">Dari Tanggal</label>
            <Input v-model="dateFrom" type="date" class="h-8 w-40 text-xs" />
          </div>
          <div>
            <label class="mb-1 block text-xs text-muted-foreground">Sampai Tanggal</label>
            <Input v-model="dateTo" type="date" class="h-8 w-40 text-xs" />
          </div>
          <Button size="sm" variant="outline" :disabled="loading" @click="fetchStatement">
            <RefreshCw class="mr-1.5 size-3.5" :class="{ 'animate-spin': loading }" />
            Terapkan
          </Button>
        </div>

        <div v-if="statement" class="flex flex-wrap gap-4 text-xs">
          <div>
            <span class="text-muted-foreground">Saldo Awal: </span>
            <span class="font-semibold">{{ currencyFormat.format(Number(statement.opening_balance)) }}</span>
          </div>
          <div>
            <span class="text-muted-foreground">Saldo Akhir: </span>
            <span class="font-bold text-primary">{{ currencyFormat.format(Number(statement.closing_balance)) }}</span>
          </div>
        </div>
      </div>

      <div class="min-h-0 flex-1 overflow-auto p-6">
        <div v-if="loading" class="flex items-center justify-center py-12 text-muted-foreground">
          <Loader2 class="mr-2 size-5 animate-spin" />
          Memuat kartu hutang...
        </div>

        <div v-else-if="statement" class="overflow-x-auto rounded-lg border">
          <table class="w-full min-w-[780px] text-sm">
            <thead class="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th class="p-3">Tanggal</th>
                <th class="p-3">No. Dokumen</th>
                <th class="p-3">Tipe</th>
                <th class="p-3">Keterangan</th>
                <th class="p-3 text-right">Faktur (+Hutang)</th>
                <th class="p-3 text-right">Bayar / Retur (-)</th>
                <th class="p-3 text-right">Saldo Berjalan</th>
              </tr>
            </thead>
            <tbody class="divide-y">
              <tr v-if="statement.entries.length === 0">
                <td colspan="7" class="p-8 text-center text-muted-foreground">
                  Tidak ada mutasi hutang pada periode ini.
                </td>
              </tr>
              <tr v-for="entry in statement.entries" :key="`${entry.type}-${entry.id}`" class="hover:bg-muted/20">
                <td class="whitespace-nowrap p-3">{{ dateFormat.format(new Date(entry.date)) }}</td>
                <td class="p-3 font-medium">{{ entry.document_number }}</td>
                <td class="p-3">
                  <Badge
                    :variant="entry.type === 'invoice' ? 'secondary' : entry.type === 'debit_note' ? 'outline' : 'default'"
                    class="text-[11px]"
                  >
                    {{ entry.type === 'invoice' ? 'Faktur' : entry.type === 'debit_note' ? 'Debit Note' : 'Pembayaran' }}
                  </Badge>
                </td>
                <td class="p-3 text-xs text-muted-foreground">{{ entry.description }}</td>
                <td class="p-3 text-right font-medium">
                  {{ Number(entry.credit) > 0 ? currencyFormat.format(Number(entry.credit)) : '—' }}
                </td>
                <td class="p-3 text-right font-medium text-emerald-600 dark:text-emerald-400">
                  {{ Number(entry.debit) > 0 ? currencyFormat.format(Number(entry.debit)) : '—' }}
                </td>
                <td class="p-3 text-right font-semibold">
                  {{ currencyFormat.format(Number(entry.running_balance)) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <DialogFooter class="border-t px-6 py-3">
        <Button variant="outline" @click="open = false">Tutup</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
