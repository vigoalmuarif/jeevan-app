<script setup lang="ts">
import { computed, ref } from 'vue'
import { Button } from '@/components/ui/button'
import {
  BellRing,
  Bike,
  Check,
  CheckCheck,
  Clock,
  Flame,
  RotateCcw,
  ShoppingBag,
  UtensilsCrossed,
} from '@lucide/vue'
import type { KitchenTicket } from '../../../types/sales.types'

const props = defineProps<{
  ticket: KitchenTicket
  nowTick: number
  busy: boolean
  compact?: boolean
}>()

const emit = defineEmits<{
  advance: [ticket: KitchenTicket]
  stepBack: [ticket: KitchenTicket, target: 'pending' | 'preparing']
}>()

// Local plating checklist per ticket
const checkedItemIds = ref<number[]>([])

function toggleItemCheck(itemId: number) {
  if (checkedItemIds.value.includes(itemId)) {
    checkedItemIds.value = checkedItemIds.value.filter((id) => id !== itemId)
  } else {
    checkedItemIds.value = [...checkedItemIds.value, itemId]
  }
}

const elapsedSeconds = computed(() => {
  if (!props.ticket.sent_at) return 0
  return Math.max(0, Math.floor((props.nowTick - new Date(props.ticket.sent_at).getTime()) / 1000))
})

const elapsedMinutes = computed(() => Math.floor(elapsedSeconds.value / 60))

const formattedTimer = computed(() => {
  const totalSec = elapsedSeconds.value
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60)
    const remMins = mins % 60
    return `${hrs}j ${remMins}m`
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
})

const urgencyLevel = computed<'ready' | 'overdue' | 'warning' | 'normal'>(() => {
  if (props.ticket.status === 'ready') return 'ready'
  if (elapsedMinutes.value >= 20) return 'overdue'
  if (elapsedMinutes.value >= 10 || props.ticket.status === 'preparing') return 'warning'
  return 'normal'
})

const topStripeClass = computed(() => {
  switch (urgencyLevel.value) {
    case 'ready':
      return 'bg-emerald-500'
    case 'overdue':
      return 'bg-rose-500'
    case 'warning':
      return 'bg-amber-500'
    default:
      return 'bg-zinc-300 dark:bg-zinc-700'
  }
})

const timerBadgeClass = computed(() => {
  switch (urgencyLevel.value) {
    case 'ready':
      return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
    case 'overdue':
      return 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
    case 'warning':
      return 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
    default:
      return 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
  }
})

const statusDotClass = computed(() => {
  if (props.ticket.status === 'ready') return 'bg-emerald-500'
  if (props.ticket.status === 'preparing') return 'bg-amber-500'
  return 'bg-zinc-400 dark:bg-zinc-500'
})

const statusLabel = computed(() => {
  if (props.ticket.status === 'pending') return 'Antri'
  if (props.ticket.status === 'preparing') return 'Dimasak'
  if (props.ticket.status === 'ready') return 'Siap Saji'
  return props.ticket.status
})

const orderTypeLabel = computed(() => {
  if (props.ticket.order_type === 'dine_in') return 'Dine-in'
  if (props.ticket.order_type === 'takeaway') return 'Takeaway'
  if (props.ticket.order_type === 'delivery') return 'Delivery'
  return props.ticket.order_type
})

const nextAction = computed(() => {
  if (props.ticket.status === 'pending') {
    return {
      label: 'Mulai Masak',
      btnClass:
        'bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200',
    }
  }
  if (props.ticket.status === 'preparing') {
    return {
      label: 'Tandai Siap Saji',
      btnClass:
        'bg-amber-500 text-white hover:bg-amber-600 dark:bg-amber-500 dark:text-zinc-950 dark:hover:bg-amber-400',
    }
  }
  return {
    label: 'Selesai & Diantar',
    btnClass:
      'bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400',
  }
})

const stepBackTarget = computed<'pending' | 'preparing' | null>(() => {
  if (props.ticket.status === 'ready') return 'preparing'
  if (props.ticket.status === 'preparing') return 'pending'
  return null
})

const activeItems = computed(() => props.ticket.items.filter((i) => i.status !== 'voided'))
const checkedCount = computed(() =>
  activeItems.value.filter((i) => checkedItemIds.value.includes(i.id)).length,
)
</script>

<template>
  <article
    class="rounded-2xl bg-white dark:bg-zinc-900 ring-1 ring-black/[0.06] dark:ring-white/[0.08] shadow-xs hover:shadow-md transition-shadow duration-200 overflow-hidden flex flex-col"
  >
    <!-- Subtle Top Accent Strip -->
    <div class="h-1 w-full shrink-0" :class="topStripeClass" />

    <!-- Ticket Header -->
    <div
      class="border-b border-zinc-100 dark:border-zinc-800/80 space-y-2"
      :class="compact ? 'px-4 py-3' : 'px-5 py-3.5'"
    >
      <!-- Row 1: Order Number + Context Pill + Elapsed Timer -->
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0 flex-wrap">
          <span
            class="font-sans font-bold tracking-tight tabular-nums text-zinc-950 dark:text-zinc-50 leading-none"
            :class="compact ? 'text-base' : 'text-lg'"
          >
            {{ ticket.queue_number || ticket.ticket_number }}
          </span>

          <span
            v-if="ticket.table_code"
            class="inline-flex items-center gap-1 rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 px-2 py-0.5 text-xs font-semibold leading-tight"
          >
            <UtensilsCrossed class="w-3 h-3" />
            Meja {{ ticket.table_code }}
          </span>

          <span
            v-if="ticket.sales_channel"
            class="inline-flex items-center gap-1 rounded-lg bg-primary/10 text-primary px-2 py-0.5 text-xs font-semibold leading-tight"
          >
            <Bike class="w-3 h-3" />
            {{ ticket.sales_channel }}
          </span>

          <span
            v-if="ticket.batch_number && ticket.batch_number > 1"
            class="inline-flex items-center rounded-lg bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300 ring-1 ring-sky-500/25 px-2 py-0.5 text-[11px] font-semibold"
            title="Pesanan tambahan susulan (bukan duplikat)"
          >
            + Tambahan #{{ ticket.batch_number }}
          </span>

          <span
            v-if="ticket.course_number && ticket.course_number > 1"
            class="inline-flex items-center rounded-lg bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300 px-2 py-0.5 text-[11px] font-semibold"
          >
            {{ ticket.course_number === 2 ? 'Course 2 · Utama' : 'Course 3 · Penutup' }}
          </span>
        </div>

        <div
          class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums shrink-0"
          :class="timerBadgeClass"
        >
          <Clock class="w-3.5 h-3.5 opacity-80" />
          <span>{{ formattedTimer }}</span>
        </div>
      </div>

      <!-- Row 2: Order Meta & Guest/Ref -->
      <div class="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
        <div class="flex items-center gap-1.5 min-w-0 truncate">
          <span class="h-1.5 w-1.5 rounded-full shrink-0" :class="statusDotClass" />
          <span class="font-medium text-zinc-700 dark:text-zinc-300">{{ statusLabel }}</span>
          <span class="text-zinc-300 dark:text-zinc-600">•</span>
          <span class="inline-flex items-center gap-1">
            <UtensilsCrossed v-if="ticket.order_type === 'dine_in'" class="w-3 h-3 opacity-75" />
            <ShoppingBag v-else-if="ticket.order_type === 'takeaway'" class="w-3 h-3 opacity-75" />
            <Bike v-else class="w-3 h-3 opacity-75" />
            {{ orderTypeLabel }}
          </span>
          <template v-if="ticket.station">
            <span class="text-zinc-300 dark:text-zinc-600">•</span>
            <span class="truncate">{{ ticket.station.name }}</span>
          </template>
          <template v-if="ticket.queue_number && ticket.ticket_number">
            <span class="text-zinc-300 dark:text-zinc-600">•</span>
            <span class="shrink-0 tabular-nums">{{ ticket.ticket_number }}</span>
          </template>
        </div>

        <span
          v-if="ticket.channel_order_ref"
          class="rounded-md bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-zinc-700 dark:text-zinc-200 shrink-0"
        >
          {{ ticket.channel_order_ref }}
        </span>
        <span
          v-else-if="ticket.customer_name"
          class="truncate max-w-[120px] font-medium text-zinc-600 dark:text-zinc-300"
        >
          {{ ticket.customer_name }}
        </span>
      </div>
    </div>

    <!-- Items List -->
    <div
      class="flex-1 divide-y divide-zinc-100 dark:divide-zinc-800/80"
      :class="compact ? 'px-4 py-2' : 'px-5 py-2.5'"
    >
      <button
        v-for="item in activeItems"
        :key="item.id"
        type="button"
        class="w-full text-left py-2.5 first:pt-1.5 last:pb-1.5 transition-opacity rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
        :class="checkedItemIds.includes(item.id) ? 'opacity-40' : 'opacity-100'"
        @click="toggleItemCheck(item.id)"
      >
        <div class="flex items-start gap-3">
          <span
            class="inline-flex h-6 min-w-7 items-center justify-center rounded-lg text-xs font-bold tabular-nums shrink-0 transition-colors mt-0.5"
            :class="
              checkedItemIds.includes(item.id)
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                : 'bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-100'
            "
          >
            <Check v-if="checkedItemIds.includes(item.id)" class="w-3.5 h-3.5" />
            <template v-else>{{ item.quantity }}×</template>
          </span>

          <div class="flex-1 min-w-0 space-y-1">
            <p
              class="text-[14px] font-semibold leading-snug text-zinc-900 dark:text-zinc-100"
              :class="{ 'line-through decoration-zinc-400': checkedItemIds.includes(item.id) }"
            >
              {{ item.item_name }}
              <span
                v-if="item.variant_name"
                class="font-normal text-[13px] text-zinc-500 dark:text-zinc-400"
              >
                — {{ item.variant_name }}
              </span>
            </p>

            <div v-if="item.modifiers.length > 0" class="flex flex-wrap gap-1.5 pt-0.5">
              <span
                v-for="(mod, idx) in item.modifiers"
                :key="idx"
                class="inline-flex items-center rounded-md bg-zinc-100/90 dark:bg-zinc-800/90 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:text-zinc-300"
              >
                + {{ mod.name }}<template v-if="mod.quantity > 1"> ×{{ mod.quantity }}</template>
              </span>
            </div>

            <p
              v-if="item.notes"
              class="mt-1.5 rounded-r-lg border-l-2 border-amber-500 bg-amber-50/80 dark:bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-900 dark:text-amber-200 leading-relaxed"
            >
              {{ item.notes }}
            </p>
          </div>
        </div>
      </button>

      <div v-if="ticket.notes" class="pt-3 pb-1.5">
        <p class="rounded-xl bg-zinc-50 dark:bg-zinc-800/60 px-3 py-2 text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
          <span class="font-semibold text-zinc-500 dark:text-zinc-400">Catatan order:</span>
          {{ ticket.notes }}
        </p>
      </div>
    </div>

    <!-- Clean Ergonomic Footer -->
    <div
      class="border-t border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/60 flex items-center gap-2 shrink-0"
      :class="compact ? 'px-4 py-3' : 'px-5 py-3.5'"
    >
      <Button
        v-if="stepBackTarget"
        type="button"
        variant="outline"
        size="icon"
        class="h-10 w-10 rounded-xl shrink-0 border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
        :title="stepBackTarget === 'preparing' ? 'Kembalikan ke Dimasak' : 'Kembalikan ke Antri'"
        :disabled="busy"
        @click="emit('stepBack', ticket, stepBackTarget)"
      >
        <RotateCcw class="w-4 h-4" />
      </Button>

      <Button
        type="button"
        class="flex-1 h-10 rounded-xl text-[13px] font-semibold gap-2 shadow-none border-0 transition-colors"
        :class="nextAction.btnClass"
        :disabled="busy"
        @click="emit('advance', ticket)"
      >
        <Flame v-if="ticket.status === 'pending'" class="w-4 h-4" />
        <BellRing v-else-if="ticket.status === 'preparing'" class="w-4 h-4" />
        <CheckCheck v-else class="w-4 h-4" />
        <span>{{ nextAction.label }}</span>
        <span
          v-if="checkedCount > 0 && checkedCount < activeItems.length"
          class="ml-auto text-xs opacity-80 tabular-nums font-medium"
        >
          {{ checkedCount }}/{{ activeItems.length }}
        </span>
      </Button>
    </div>
  </article>
</template>
