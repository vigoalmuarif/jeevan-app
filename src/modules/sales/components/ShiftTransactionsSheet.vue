<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Printer, ReceiptText, RefreshCw, Search, X } from '@lucide/vue'
import { salesService } from '../services/sales.service'
import type { SalesTransaction } from '../types/sales.types'
import { extractApiError, formatDateTime, formatRupiah } from '../utils/format'

const props = defineProps<{
  open: boolean
  shiftId: number | null
  shiftNumber?: string | null
  branchId: number | null
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'select-receipt', transaction: SalesTransaction): void
}>()

const loading = ref(false)
const openingReceiptId = ref<number | null>(null)
const transactions = ref<SalesTransaction[]>([])
const searchQuery = ref('')
const errorMessage = ref('')

const filteredTransactions = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return transactions.value
  return transactions.value.filter(
    (tx) =>
      tx.transaction_number.toLowerCase().includes(q) ||
      (tx.customer?.name?.toLowerCase().includes(q) ?? false),
  )
})

const completedTotal = computed(() =>
  transactions.value
    .filter((tx) => tx.status === 'completed')
    .reduce((sum, tx) => sum + Number(tx.grand_total || 0), 0),
)

async function loadTransactions() {
  if (!props.shiftId) return
  loading.value = true
  errorMessage.value = ''
  try {
    const res = await salesService.listTransactions({
      cashier_shift_id: props.shiftId,
      branch_id: props.branchId ?? undefined,
      per_page: 30,
    })
    transactions.value = res.data
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Gagal memuat riwayat transaksi shift.')
  } finally {
    loading.value = false
  }
}

async function openReceipt(tx: SalesTransaction) {
  openingReceiptId.value = tx.id
  try {
    const full = await salesService.showTransaction(tx.id)
    emit('select-receipt', full)
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal memuat detail struk transaksi.'))
  } finally {
    openingReceiptId.value = null
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) loadTransactions()
  },
)
</script>

<template>
  <Sheet :open="open" @update:open="emit('update:open', $event)">
    <SheetContent side="right" class="w-full sm:max-w-md flex flex-col p-0 gap-0">
      <SheetHeader class="p-4 pr-12 border-b bg-muted/20 space-y-2.5 shrink-0">
        <div class="space-y-1">
          <div class="flex items-center justify-between gap-2">
            <SheetTitle class="flex items-center gap-2 text-base font-semibold">
              <ReceiptText class="w-4 h-4 text-primary" />
              Transaksi Shift Ini
            </SheetTitle>
            <Button
              variant="ghost"
              size="icon"
              class="h-7 w-7"
              :disabled="loading"
              title="Muat ulang"
              @click="loadTransactions"
            >
              <RefreshCw class="w-3.5 h-3.5" :class="{ 'animate-spin': loading }" />
            </Button>
          </div>
          <SheetDescription class="text-xs">
            Shift
            <span v-if="shiftNumber" class="font-mono font-medium text-foreground">{{ shiftNumber }}</span>
            <span v-if="!loading && transactions.length > 0" class="tabular-nums">
              · {{ transactions.length }} transaksi ({{ formatRupiah(completedTotal) }})
            </span>
          </SheetDescription>
        </div>

        <div class="relative">
          <Search class="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            v-model="searchQuery"
            placeholder="Cari no. transaksi atau pelanggan..."
            class="h-8 pl-8 pr-7 text-xs bg-background"
          />
          <button
            v-if="searchQuery"
            type="button"
            class="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-muted text-muted-foreground"
            @click="searchQuery = ''"
          >
            <X class="w-3 h-3" />
          </button>
        </div>
      </SheetHeader>

      <div class="flex-1 overflow-y-auto p-4 space-y-2.5 bg-muted/25 dark:bg-muted/15">
        <div v-if="errorMessage" class="p-3 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive text-xs">
          {{ errorMessage }}
        </div>

        <div v-if="loading" class="space-y-2.5">
          <div v-for="n in 5" :key="n" class="h-20 rounded-xl border bg-card animate-pulse" />
        </div>

        <div
          v-else-if="filteredTransactions.length === 0"
          class="py-12 flex flex-col items-center justify-center text-center gap-2 text-muted-foreground"
        >
          <ReceiptText class="w-8 h-8 opacity-30" />
          <p class="text-sm font-medium text-foreground">
            {{ searchQuery.trim() ? 'Transaksi tidak ditemukan' : 'Belum ada transaksi' }}
          </p>
          <p class="text-xs max-w-[240px]">
            {{
              searchQuery.trim()
                ? 'Coba ubah kata kunci nomor transaksi atau nama pelanggan.'
                : 'Transaksi yang selesai pada shift ini akan muncul di sini.'
            }}
          </p>
        </div>

        <template v-else>
          <div
            v-for="tx in filteredTransactions"
            :key="tx.id"
            class="rounded-xl border border-border/80 bg-card p-3 space-y-2 shadow-2xs hover:border-border transition"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <span class="font-mono text-xs font-semibold truncate">{{ tx.transaction_number }}</span>
                  <Badge
                    :variant="tx.status === 'completed' ? 'default' : 'destructive'"
                    class="h-4 px-1.5 text-[10px]"
                  >
                    {{ tx.status_label }}
                  </Badge>
                </div>
                <p class="text-[11px] text-muted-foreground mt-0.5">
                  {{ formatDateTime(tx.sold_at || tx.created_at) }}
                  <span v-if="tx.customer"> · {{ tx.customer.name }}</span>
                </p>
              </div>
              <span class="font-bold text-sm text-primary tabular-nums shrink-0">
                {{ formatRupiah(tx.grand_total) }}
              </span>
            </div>

            <Separator />

            <div class="flex items-center justify-between gap-2 text-[11px]">
              <div class="flex flex-wrap items-center gap-1 text-muted-foreground">
                <Badge
                  v-for="pay in tx.payments || []"
                  :key="pay.id"
                  variant="secondary"
                  class="h-5 px-1.5 text-[10px] font-normal"
                >
                  {{ pay.payment_method_label }}
                </Badge>
                <span v-if="tx.items_count" class="ml-1">{{ tx.items_count }} item</span>
              </div>
              <Button
                size="sm"
                variant="outline"
                class="h-7 px-2.5 text-xs"
                :disabled="openingReceiptId === tx.id"
                @click="openReceipt(tx)"
              >
                <Printer class="w-3 h-3 mr-1" />
                {{ openingReceiptId === tx.id ? 'Memuat...' : 'Struk' }}
              </Button>
            </div>
          </div>
        </template>
      </div>
    </SheetContent>
  </Sheet>
</template>
