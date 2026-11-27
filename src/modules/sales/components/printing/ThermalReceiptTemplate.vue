<script setup lang="ts">
import { Separator } from '@/components/ui/separator'
import type { SalesTransaction } from '../../types/sales.types'
import { formatDateTime, formatRupiah } from '../../utils/format'

defineProps<{
  transaction: SalesTransaction
  paperWidth: '80mm' | '58mm'
}>()
</script>

<template>
  <div
    id="pos-receipt-printable"
    :data-paper-width="paperWidth"
    data-print-template="thermal"
    class="mx-auto w-full space-y-3 font-mono bg-card p-4 rounded-xl border border-border/80 shadow-xs transition-all print:bg-white print:text-black print:border-none print:rounded-none print:shadow-none"
    :class="paperWidth === '58mm' ? 'max-w-[240px] text-[11px] p-3' : 'text-xs'"
  >
    <div class="text-center space-y-0.5">
      <div
        v-if="transaction.status === 'held'"
        class="mb-1.5 rounded-md border border-dashed border-amber-500/60 bg-amber-500/10 py-1 px-2 text-center print:border-black print:bg-white"
      >
        <p class="text-[11px] font-black tracking-wider uppercase text-amber-800 dark:text-amber-300 print:text-black">
          *** PRE-BILL / CEK TAGIHAN ***
        </p>
        <p class="text-[9px] font-semibold uppercase text-muted-foreground print:text-black">
          Bukan Bukti Pembayaran
        </p>
      </div>
      <p class="font-bold text-sm uppercase">{{ transaction.branch?.name || 'Jeevan POS' }}</p>
      <p v-if="transaction.queue_number" class="text-base font-black tracking-wider">
        ANTRIAN: {{ transaction.queue_number }}
      </p>
      <p
        v-if="transaction.order_type && transaction.order_type !== 'retail'"
        class="text-[11px] font-bold uppercase tracking-wide"
      >
        [ {{ transaction.order_type_label || transaction.order_type }}<span v-if="transaction.sales_channel"> · {{ transaction.sales_channel }}</span><span v-if="transaction.channel_order_ref"> ({{ transaction.channel_order_ref }})</span><span v-if="transaction.dining_table"> · MEJA {{ transaction.dining_table.code }}</span> ]
      </p>
      <p class="text-muted-foreground print:text-black">{{ transaction.transaction_number }}</p>
      <p class="text-muted-foreground print:text-black">{{ formatDateTime(transaction.sold_at || transaction.created_at) }}</p>
      <p v-if="transaction.creator">Kasir: {{ transaction.creator.name }}</p>
      <p v-if="transaction.customer">Pelanggan: {{ transaction.customer.name }}</p>
    </div>

    <Separator class="print:border-dashed print:border-black/40" />

    <div class="space-y-2">
      <div v-for="item in transaction.items || []" :key="item.id" class="space-y-0.5">
        <div class="flex justify-between gap-2 font-medium">
          <span>{{ item.product_name }} <span v-if="item.variant_name">({{ item.variant_name }})</span></span>
          <span class="shrink-0 tabular-nums">{{ formatRupiah(item.total) }}</span>
        </div>
        <div class="flex justify-between text-[11px] text-muted-foreground print:text-black">
          <span>{{ item.quantity }} {{ item.unit_name }} × {{ formatRupiah(item.unit_price + (item.modifiers_total || 0)) }}</span>
          <span v-if="item.discount_amount > 0" class="text-emerald-600 dark:text-emerald-400 print:text-black">
            Diskon -{{ formatRupiah(item.discount_amount) }}
          </span>
        </div>
        <div
          v-if="item.modifiers && item.modifiers.length > 0"
          class="pl-2 space-y-0.5 text-[10px] text-muted-foreground print:text-black"
        >
          <div v-for="mod in item.modifiers" :key="mod.id" class="flex justify-between gap-2">
            <span>+ {{ mod.modifier_option_name }}</span>
            <span v-if="mod.subtotal > 0" class="tabular-nums">+{{ formatRupiah(mod.subtotal) }}</span>
          </div>
        </div>
        <p v-if="item.notes" class="text-[10px] italic text-muted-foreground print:text-black pl-2">
          * {{ item.notes }}
        </p>
      </div>
    </div>

    <Separator class="print:border-dashed print:border-black/40" />

    <div class="space-y-1">
      <div class="flex justify-between">
        <span>Subtotal</span>
        <span class="tabular-nums">{{ formatRupiah(transaction.subtotal) }}</span>
      </div>
      <div v-if="transaction.discount_amount > 0" class="flex justify-between text-emerald-600 dark:text-emerald-400 print:text-black">
        <span>Total Diskon</span>
        <span class="tabular-nums">-{{ formatRupiah(transaction.discount_amount) }}</span>
      </div>
      <div v-if="(transaction.service_charge_amount || 0) > 0" class="flex justify-between">
        <span>Service Charge ({{ transaction.service_charge_rate }}%)</span>
        <span class="tabular-nums">{{ formatRupiah(transaction.service_charge_amount || 0) }}</span>
      </div>
      <div v-if="transaction.tax_amount > 0" class="flex justify-between">
        <span>Pajak / PB1</span>
        <span class="tabular-nums">{{ formatRupiah(transaction.tax_amount) }}</span>
      </div>
      <div class="flex justify-between font-bold text-sm pt-1.5 border-t border-dashed print:border-black/40">
        <span>TOTAL</span>
        <span class="tabular-nums">{{ formatRupiah(transaction.grand_total) }}</span>
      </div>
    </div>

    <Separator class="print:border-dashed print:border-black/40" />

    <div v-if="transaction.status === 'held'" class="text-center py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300 print:text-black">
      STATUS: BELUM DIBAYAR (OPEN BILL)
    </div>
    <div v-else class="space-y-1">
      <div v-for="pay in transaction.payments || []" :key="pay.id" class="flex justify-between gap-2">
        <span class="truncate">{{ pay.payment_method_label }}<span v-if="pay.reference_number"> ({{ pay.reference_number }})</span></span>
        <span class="shrink-0 tabular-nums">{{ formatRupiah(pay.amount) }}</span>
      </div>
      <div class="flex justify-between font-semibold pt-1">
        <span>Kembalian</span>
        <span class="tabular-nums text-emerald-600 dark:text-emerald-400 print:text-black">
          {{ formatRupiah(transaction.change_amount) }}
        </span>
      </div>
    </div>

    <div v-if="transaction.notes" class="pt-1.5 border-t border-dashed text-[11px] text-muted-foreground print:text-black print:border-black/40">
      <span class="font-semibold text-foreground print:text-black">Catatan:</span> {{ transaction.notes }}
    </div>

    <div v-if="transaction.status === 'voided'" class="mt-2 p-2.5 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive text-[11px] print:border print:border-black print:bg-white print:text-black">
      <p class="font-semibold">TRANSAKSI DIBATALKAN (VOID)</p>
      <p>Alasan: {{ transaction.void_reason || '-' }}</p>
      <p v-if="transaction.voider">Oleh: {{ transaction.voider.name }}</p>
    </div>

    <p class="text-center text-[11px] text-muted-foreground print:text-black pt-2">Terima kasih atas kunjungan Anda!</p>
  </div>
</template>
