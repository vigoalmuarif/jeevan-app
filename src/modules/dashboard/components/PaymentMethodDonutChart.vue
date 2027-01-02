<script setup lang="ts">
import { computed } from 'vue'
import { Donut } from '@unovis/ts'
import { VisDonut, VisSingleContainer } from '@unovis/vue'
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
} from '@/components/ui/chart'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useMerchantFormat } from '@/core/composables/useMerchantFormat'
import type { PaymentMethodBreakdownItem } from '../types/dashboard.types'
import { buildChartTooltipHtml } from '../utils/chart-format'

const props = defineProps<{
  items: PaymentMethodBreakdownItem[]
}>()

const { formatCurrency } = useMerchantFormat()

const PALETTE = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
]

const totalAmount = computed(() =>
  props.items.reduce((sum, item) => sum + item.amount, 0),
)

const chartConfig = computed<ChartConfig>(() => {
  const cfg: ChartConfig = {}
  props.items.forEach((item, idx) => {
    cfg[item.key] = {
      label: item.label,
      color: PALETTE[idx % PALETTE.length],
    }
  })
  return cfg
})

const valueAccessor = (d: PaymentMethodBreakdownItem) => d.amount
const colorAccessor = (_d: PaymentMethodBreakdownItem, i: number) => PALETTE[i % PALETTE.length]

const tooltipTriggers = computed(() => ({
  [Donut.selectors.segment]: (d: { data: PaymentMethodBreakdownItem; index: number }) => {
    const item = d.data
    const color = PALETTE[(d.index ?? 0) % PALETTE.length] ?? 'var(--chart-1)'
    return buildChartTooltipHtml(
      item.label,
      [{ label: 'Nominal', value: formatCurrency(item.amount), color }],
      `${item.percentage.toFixed(1)}% · ${item.transaction_count.toLocaleString('id-ID')} transaksi`,
    )
  },
}))
</script>

<template>
  <Card class="flex h-full flex-col shadow-xs transition-colors hover:border-foreground/15">
    <CardHeader class="pb-2">
      <CardTitle class="text-sm font-semibold">
        Metode Pembayaran
      </CardTitle>
      <CardDescription class="text-xs">
        Komposisi penerimaan transaksi selesai
      </CardDescription>
    </CardHeader>

    <CardContent class="flex flex-1 flex-col justify-between gap-4">
      <div v-if="!items.length" class="flex h-56 items-center justify-center rounded-lg border border-dashed text-xs text-muted-foreground">
        Belum ada data pembayaran.
      </div>

      <template v-else>
        <div class="relative mx-auto h-48 w-full max-w-56">
          <ChartContainer :config="chartConfig" class="aspect-auto h-48 w-full">
            <VisSingleContainer :data="items" :margin="{ top: 4, bottom: 4, left: 4, right: 4 }">
              <VisDonut
                :value="valueAccessor"
                :color="colorAccessor"
                :arc-width="24"
                :pad-angle="0.025"
                :corner-radius="5"
              />
              <ChartTooltip :triggers="tooltipTriggers" />
            </VisSingleContainer>
          </ChartContainer>

          <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
            <span class="text-[11px] text-muted-foreground">Total Bayar</span>
            <span class="max-w-full truncate text-sm font-semibold text-foreground tabular-nums">
              {{ formatCurrency(totalAmount) }}
            </span>
          </div>
        </div>

        <div class="flex flex-col gap-1.5">
          <div
            v-for="(item, idx) in items.slice(0, 5)"
            :key="`${item.key}-${idx}`"
            class="flex items-center justify-between gap-2 rounded-md px-2 py-1 -mx-2 text-xs transition-colors hover:bg-muted/40"
          >
            <div class="flex min-w-0 items-center gap-2">
              <span
                class="size-2.5 shrink-0 rounded-full"
                :style="{ backgroundColor: PALETTE[idx % PALETTE.length] }"
              />
              <span class="truncate text-foreground">{{ item.label }}</span>
            </div>
            <div class="flex shrink-0 items-center gap-2 tabular-nums">
              <span class="font-medium text-foreground">{{ formatCurrency(item.amount) }}</span>
              <span class="w-10 rounded bg-muted px-1 py-0.5 text-center text-[10px] font-medium text-muted-foreground">
                {{ item.percentage.toFixed(0) }}%
              </span>
            </div>
          </div>
        </div>
      </template>
    </CardContent>
  </Card>
</template>
