<script setup lang="ts">
import { ref, watch } from 'vue'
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
import { Separator } from '@/components/ui/separator'
import { Loader2, RotateCcw } from '@lucide/vue'
import { salesService } from '../../services/sales.service'
import type { SalesReturn } from '../../types/sales.types'
import { formatDateTime, formatRupiah } from '../../utils/format'

const props = defineProps<{
  open: boolean
  returnId: number | null
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
}>()

const loading = ref(false)
const detail = ref<SalesReturn | null>(null)

watch(
  () => [props.open, props.returnId] as const,
  async ([isOpen, id]) => {
    if (!isOpen || !id) {
      detail.value = null
      return
    }
    loading.value = true
    try {
      detail.value = await salesService.showSalesReturn(id)
    } catch {
      detail.value = null
    } finally {
      loading.value = false
    }
  },
)
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-xl max-h-[85vh] flex flex-col p-0 gap-0 overflow-hidden">
      <DialogHeader class="px-5 pt-5 pb-4 border-b bg-muted/20 shrink-0">
        <DialogTitle class="flex items-center gap-2 text-base font-semibold">
          <RotateCcw class="w-4 h-4 text-primary" />
          Detail Retur Penjualan
        </DialogTitle>
        <DialogDescription v-if="detail" class="text-xs font-mono">
          {{ detail.return_number }} · Ref {{ detail.transaction?.transaction_number }}
        </DialogDescription>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto p-5 min-h-0">
        <div v-if="loading" class="py-10 flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <Loader2 class="w-4 h-4 animate-spin" />
          Memuat detail retur...
        </div>

        <div v-else-if="detail" class="space-y-4 text-xs">
          <div class="grid grid-cols-2 gap-3 rounded-xl border bg-muted/20 p-3.5">
            <div>
              <p class="text-muted-foreground">Status & Tipe</p>
              <div class="flex items-center gap-1.5 mt-1">
                <Badge :variant="detail.status === 'completed' ? 'default' : 'destructive'">
                  {{ detail.status_label }}
                </Badge>
                <Badge variant="outline">
                  {{ detail.return_type_label }}
                </Badge>
              </div>
            </div>
            <div>
              <p class="text-muted-foreground">Metode Penyelesaian</p>
              <p class="font-semibold mt-1">
                {{ detail.settlement_amount === 0 ? 'Impas (Tanpa Aliran Kas)' : detail.refund_method_label }}
              </p>
            </div>
            <div>
              <p class="text-muted-foreground">Cabang & Gudang</p>
              <p class="font-medium mt-0.5">{{ detail.branch?.name }} · {{ detail.warehouse?.name }}</p>
            </div>
            <div>
              <p class="text-muted-foreground">Pelanggan</p>
              <p class="font-medium mt-0.5">{{ detail.customer?.name ?? 'Pelanggan Umum' }}</p>
            </div>
            <div>
              <p class="text-muted-foreground">Tanggal Retur</p>
              <p class="font-medium mt-0.5 tabular-nums">{{ formatDateTime(detail.returned_at) }}</p>
            </div>
            <div>
              <p class="text-muted-foreground">Dibuat Oleh</p>
              <p class="font-medium mt-0.5">{{ detail.creator?.name ?? '-' }}</p>
            </div>
          </div>

          <div class="rounded-lg border p-3 space-y-1">
            <p class="text-muted-foreground font-medium">Alasan Retur</p>
            <p class="text-foreground">{{ detail.reason }}</p>
          </div>

          <div v-if="detail.status === 'voided'" class="rounded-lg border border-destructive/30 bg-destructive/5 p-3 space-y-1">
            <p class="text-destructive font-semibold">Dibatalkan pada {{ formatDateTime(detail.voided_at) }} oleh {{ detail.voider?.name ?? '-' }}</p>
            <p class="text-destructive/90">{{ detail.void_reason }}</p>
          </div>

          <div class="space-y-2">
            <p class="font-semibold text-foreground">Daftar Item Diretur</p>
            <div class="divide-y border rounded-xl overflow-hidden">
              <div
                v-for="item in detail.items ?? []"
                :key="item.id"
                class="p-3 flex items-center justify-between gap-3 bg-card"
              >
                <div class="min-w-0 space-y-0.5">
                  <p class="font-semibold truncate">
                    {{ item.product_name }}
                    <span v-if="item.variant_name" class="font-normal text-muted-foreground">({{ item.variant_name }})</span>
                  </p>
                  <div class="flex items-center gap-2 text-[11px] text-muted-foreground">
                    <span class="tabular-nums">{{ item.quantity }} {{ item.unit_name }}</span>
                    <Badge variant="outline" class="h-4 px-1.5 text-[10px]">
                      {{ item.restock ? 'Dikembalikan ke Stok' : 'Tidak di-Restock' }}
                    </Badge>
                  </div>
                </div>
                <span class="font-semibold tabular-nums shrink-0">{{ formatRupiah(item.total_refund) }}</span>
              </div>
            </div>
          </div>

          <div v-if="detail.return_type === 'exchange' && (detail.exchange_items?.length ?? 0) > 0" class="space-y-2">
            <p class="font-semibold text-foreground">Barang Pengganti (Keluar Stok)</p>
            <div class="divide-y border rounded-xl overflow-hidden">
              <div
                v-for="ex in detail.exchange_items ?? []"
                :key="ex.id"
                class="p-3 flex items-center justify-between gap-3 bg-card"
              >
                <div class="min-w-0 space-y-0.5">
                  <p class="font-semibold truncate">
                    {{ ex.product_name }}
                    <span v-if="ex.variant_name" class="font-normal text-muted-foreground">({{ ex.variant_name }})</span>
                  </p>
                  <p class="text-[11px] text-muted-foreground tabular-nums">
                    {{ ex.quantity }} {{ ex.unit_name }} × {{ formatRupiah(ex.unit_price) }}
                  </p>
                </div>
                <span class="font-semibold tabular-nums shrink-0">{{ formatRupiah(ex.total) }}</span>
              </div>
            </div>
          </div>

          <Separator />

          <div class="space-y-1.5 text-xs">
            <div class="flex justify-between text-muted-foreground">
              <span>Nilai Item Diretur</span>
              <span class="tabular-nums">{{ formatRupiah(detail.total_refund) }}</span>
            </div>
            <div v-if="detail.return_type === 'exchange'" class="flex justify-between text-muted-foreground">
              <span>Nilai Barang Pengganti</span>
              <span class="tabular-nums">{{ formatRupiah(detail.exchange_total) }}</span>
            </div>
            <div v-if="detail.return_fee > 0" class="flex justify-between text-muted-foreground">
              <span>Biaya Retur / Pengiriman (Ditanggung {{ detail.return_fee_bearer_label }})</span>
              <span class="tabular-nums">{{ formatRupiah(detail.return_fee) }}</span>
            </div>
            <div class="flex justify-between text-sm font-bold text-foreground pt-1 border-t">
              <span>
                {{
                  detail.return_type === 'refund'
                    ? 'Total Refund'
                    : detail.settlement_amount === 0
                      ? 'Selisih (Impas)'
                      : detail.settlement_amount > 0
                        ? 'Pelanggan Bayar Tambahan'
                        : 'Kasir Refund Selisih'
                }}
              </span>
              <span class="tabular-nums text-primary">
                {{ formatRupiah(Math.abs(detail.settlement_amount)) }}
              </span>
            </div>
          </div>
        </div>
      </div>

      <DialogFooter class="mx-0 mb-0 px-5 py-3.5 rounded-none border-t bg-muted/30 shrink-0 gap-2">
        <Button variant="outline" class="h-9 px-4" @click="emit('update:open', false)">Tutup</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
