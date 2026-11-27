<script setup lang="ts">
import type { SalesTransaction } from '../../types/sales.types'
import { formatDateTime, formatRupiah } from '../../utils/format'

defineProps<{
  transaction: SalesTransaction
}>()
</script>

<template>
  <div
    id="pos-receipt-printable"
    data-paper-width="a5"
    data-print-template="invoice_a5"
    class="mx-auto w-full space-y-4 bg-card p-5 rounded-xl border border-border/80 shadow-xs text-xs print:bg-white print:text-black print:border-none print:rounded-none print:shadow-none"
  >
    <!-- Header Faktur / Nota A5 -->
    <div class="flex items-start justify-between gap-4 border-b pb-3 print:border-black/50">
      <div class="space-y-0.5">
        <p class="font-bold text-base uppercase tracking-tight">
          {{ transaction.branch?.name || 'Jeevan POS' }}
        </p>
        <p class="text-[11px] text-muted-foreground print:text-black">NOTA PENJUALAN</p>
      </div>
      <div class="text-right space-y-0.5 text-[11px]">
        <p class="font-mono font-semibold text-xs">{{ transaction.transaction_number }}</p>
        <p class="text-muted-foreground print:text-black">
          {{ formatDateTime(transaction.sold_at || transaction.created_at) }}
        </p>
        <p v-if="transaction.creator">Kasir: {{ transaction.creator.name }}</p>
      </div>
    </div>

    <!-- Info Pelanggan -->
    <div class="flex items-center justify-between gap-4 text-[11px] bg-muted/30 rounded-lg px-3 py-2 print:bg-transparent print:border print:border-black/30">
      <div>
        <span class="text-muted-foreground print:text-black">Pelanggan: </span>
        <span class="font-semibold">{{ transaction.customer?.name || 'Walk-in Customer' }}</span>
        <span v-if="transaction.customer?.phone" class="text-muted-foreground print:text-black">
          ({{ transaction.customer.phone }})
        </span>
      </div>
      <div>
        <span class="text-muted-foreground print:text-black">Status: </span>
        <span class="font-semibold uppercase">{{ transaction.status_label }}</span>
      </div>
    </div>

    <!-- Tabel Item -->
    <table class="w-full border-collapse text-[11px]">
      <thead>
        <tr class="border-y border-border/80 bg-muted/40 print:bg-transparent print:border-black/60">
          <th class="py-1.5 px-2 text-left font-semibold">Item / SKU</th>
          <th class="py-1.5 px-2 text-right font-semibold w-16">Qty</th>
          <th class="py-1.5 px-2 text-right font-semibold w-24">Harga</th>
          <th class="py-1.5 px-2 text-right font-semibold w-20">Diskon</th>
          <th class="py-1.5 px-2 text-right font-semibold w-24">Total</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-border/60 print:divide-black/25">
        <tr v-for="item in transaction.items || []" :key="item.id">
          <td class="py-1.5 px-2 align-top">
            <p class="font-medium leading-snug">
              {{ item.product_name }}
              <span v-if="item.variant_name" class="text-muted-foreground print:text-black">({{ item.variant_name }})</span>
            </p>
            <p v-if="item.sku" class="text-[10px] font-mono text-muted-foreground print:text-black">
              SKU: {{ item.sku }}
            </p>
            <p
              v-if="item.modifiers && item.modifiers.length > 0"
              class="text-[10px] text-muted-foreground print:text-black"
            >
              + {{ item.modifiers.map((m) => m.modifier_option_name).join(', ') }}
            </p>
            <p v-if="item.notes" class="text-[10px] italic text-muted-foreground print:text-black">
              Catatan: {{ item.notes }}
            </p>
          </td>
          <td class="py-1.5 px-2 text-right align-top tabular-nums whitespace-nowrap">
            {{ item.quantity }} {{ item.unit_name }}
          </td>
          <td class="py-1.5 px-2 text-right align-top tabular-nums whitespace-nowrap">
            {{ formatRupiah(item.unit_price) }}
          </td>
          <td class="py-1.5 px-2 text-right align-top tabular-nums whitespace-nowrap">
            {{ item.discount_amount > 0 ? `-${formatRupiah(item.discount_amount)}` : '-' }}
          </td>
          <td class="py-1.5 px-2 text-right align-top font-semibold tabular-nums whitespace-nowrap">
            {{ formatRupiah(item.total) }}
          </td>
        </tr>
      </tbody>
    </table>

    <!-- Ringkasan & Pembayaran -->
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t print:border-black/50">
      <div class="space-y-1.5 text-[11px]">
        <p class="font-semibold">Rincian Pembayaran</p>
        <div
          v-for="pay in transaction.payments || []"
          :key="pay.id"
          class="flex justify-between gap-2 text-muted-foreground print:text-black"
        >
          <span>{{ pay.payment_method_label }}<span v-if="pay.reference_number"> ({{ pay.reference_number }})</span></span>
          <span class="tabular-nums font-medium text-foreground print:text-black">{{ formatRupiah(pay.amount) }}</span>
        </div>
        <div class="flex justify-between pt-1 border-t border-dashed print:border-black/40">
          <span>Kembalian</span>
          <span class="tabular-nums font-semibold">{{ formatRupiah(transaction.change_amount) }}</span>
        </div>
        <p v-if="transaction.notes" class="pt-1 text-muted-foreground print:text-black">
          <span class="font-semibold text-foreground print:text-black">Catatan:</span> {{ transaction.notes }}
        </p>
      </div>

      <div class="space-y-1 text-[11px]">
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
        <div class="flex justify-between font-bold text-sm pt-1.5 border-t border-border print:border-black">
          <span>GRAND TOTAL</span>
          <span class="tabular-nums">{{ formatRupiah(transaction.grand_total) }}</span>
        </div>
      </div>
    </div>

    <div v-if="transaction.status === 'voided'" class="p-2.5 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive text-[11px] print:border print:border-black print:bg-white print:text-black">
      <p class="font-semibold">TRANSAKSI DIBATALKAN (VOID)</p>
      <p>Alasan: {{ transaction.void_reason || '-' }}</p>
      <p v-if="transaction.voider">Oleh: {{ transaction.voider.name }}</p>
    </div>

    <!-- Area Tanda Tangan -->
    <div class="grid grid-cols-2 gap-6 pt-4 text-center text-[11px] text-muted-foreground print:text-black">
      <div>
        <p>Penerima / Pelanggan</p>
        <div class="h-12" />
        <p class="border-t border-dashed mx-6 pt-1 print:border-black/50">( ............................ )</p>
      </div>
      <div>
        <p>Hormat Kami</p>
        <div class="h-12" />
        <p class="border-t border-dashed mx-6 pt-1 print:border-black/50">
          ( {{ transaction.creator?.name || 'Kasir' }} )
        </p>
      </div>
    </div>
  </div>
</template>
