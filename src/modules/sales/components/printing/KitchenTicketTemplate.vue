<script setup lang="ts">
import { Separator } from '@/components/ui/separator'
import type { SalesTransaction } from '../../types/sales.types'
import { formatDateTime } from '../../utils/format'

defineProps<{
  transaction: SalesTransaction
}>()
</script>

<template>
  <div
    id="pos-receipt-printable"
    data-paper-width="80mm"
    data-print-template="kitchen_ticket"
    class="mx-auto w-full max-w-[300px] space-y-3 font-mono bg-card p-4 rounded-xl border-2 border-dashed border-border shadow-xs text-xs print:bg-white print:text-black print:border-none print:rounded-none print:shadow-none"
  >
    <!-- Header Dapur / Checker -->
    <div class="text-center space-y-1">
      <p class="text-[11px] font-bold tracking-widest uppercase text-muted-foreground print:text-black">
        *** STRUK DAPUR / KOT ***
      </p>
      <div
        v-if="transaction.queue_number"
        class="inline-block rounded-lg border-2 border-foreground px-4 py-1 text-2xl font-black tracking-wider print:border-black"
      >
        {{ transaction.queue_number }}
      </div>
      <div class="pt-0.5 flex items-center justify-center gap-1.5 flex-wrap">
        <span class="inline-block rounded bg-foreground text-background px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide print:bg-black print:text-white">
          {{ transaction.order_type_label || 'DINE-IN' }}<template v-if="transaction.sales_channel"> · {{ transaction.sales_channel }}</template>
        </span>
        <span
          v-if="transaction.dining_table"
          class="inline-block rounded border border-foreground px-2 py-0.5 text-[11px] font-bold uppercase print:border-black"
        >
          MEJA {{ transaction.dining_table.code }}
        </span>
        <span
          v-if="transaction.channel_order_ref"
          class="inline-block rounded border-2 border-foreground px-2 py-0.5 text-[11px] font-black uppercase print:border-black"
        >
          REF: {{ transaction.channel_order_ref }}
        </span>
      </div>
      <p class="text-[11px] text-muted-foreground print:text-black pt-1">
        {{ transaction.transaction_number }}
      </p>
      <p class="text-[11px] text-muted-foreground print:text-black">
        {{ formatDateTime(transaction.sold_at || transaction.created_at) }}
      </p>
      <p v-if="transaction.customer" class="text-[11px] font-semibold">
        Pemesan: {{ transaction.customer.name }}
      </p>
    </div>

    <Separator class="border-dashed print:border-black" />

    <!-- Daftar Menu (Tanpa Harga) -->
    <div class="space-y-3">
      <div
        v-for="item in transaction.items || []"
        :key="item.id"
        class="space-y-1 pb-2 border-b border-dashed border-border/70 last:border-b-0 last:pb-0 print:border-black/40"
      >
        <div class="flex items-start gap-2 text-sm font-bold leading-snug">
          <span class="shrink-0 tabular-nums">{{ item.quantity }}x</span>
          <span>
            {{ item.product_name }}
            <span v-if="item.variant_name" class="font-semibold">({{ item.variant_name }})</span>
          </span>
        </div>

        <ul
          v-if="item.modifiers && item.modifiers.length > 0"
          class="pl-6 space-y-0.5 text-xs font-medium"
        >
          <li v-for="mod in item.modifiers" :key="mod.id">
            + {{ mod.modifier_option_name }}<span v-if="mod.quantity > 1"> (×{{ mod.quantity }})</span>
          </li>
        </ul>

        <p
          v-if="item.notes"
          class="ml-6 rounded bg-muted/60 px-2 py-0.5 text-[11px] font-bold uppercase print:bg-transparent print:border print:border-black/60"
        >
          NOTE: {{ item.notes }}
        </p>
      </div>
    </div>

    <div
      v-if="transaction.notes"
      class="pt-2 border-t border-dashed text-xs font-bold print:border-black"
    >
      CATATAN ORDER: {{ transaction.notes }}
    </div>

    <Separator class="border-dashed print:border-black" />

    <div class="flex justify-between text-[10px] text-muted-foreground print:text-black">
      <span>Kasir: {{ transaction.creator?.name || '-' }}</span>
      <span>Total Qty: {{ (transaction.items || []).reduce((s, i) => s + Number(i.quantity || 0), 0) }}</span>
    </div>
  </div>
</template>
