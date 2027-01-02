<script setup lang="ts">
import { computed } from 'vue'
import { CurveType } from '@unovis/ts'
import { VisArea, VisAxis, VisLine, VisXYContainer } from '@unovis/vue'
import {
  type ChartConfig,
  ChartContainer,
  ChartCrosshair,
  ChartTooltip,
} from '@/components/ui/chart'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useMerchantFormat } from '@/core/composables/useMerchantFormat'
import type { PurchaseTrendPoint } from '../types/dashboard.types'
import { buildChartTooltipHtml, formatCompactAxis } from '../utils/chart-format'

const props = defineProps<{
  data: PurchaseTrendPoint[]
}>()

const { formatCurrency } = useMerchantFormat()

interface IndexedPurchasePoint extends PurchaseTrendPoint {
  index: number
}

const chartData = computed<IndexedPurchasePoint[]>(() =>
  props.data.map((d, index) => ({ ...d, index })),
)

const hasActivity = computed(() => chartData.value.some((d) => d.amount > 0))

const chartConfig: ChartConfig = {
  amount: {
    label: 'Nilai Pembelian',
    color: 'var(--chart-1)',
  },
}

const xAccessor = (d: IndexedPurchasePoint) => d.index
const yAccessor = [(d: IndexedPurchasePoint) => d.amount]

const tickValues = computed<number[]>(() => {
  const len = chartData.value.length
  if (len <= 8) return chartData.value.map((d) => d.index)
  const step = Math.ceil(len / 7)
  const ticks: number[] = []
  for (let i = 0; i < len; i += step) ticks.push(i)
  if (ticks[ticks.length - 1] !== len - 1) ticks.push(len - 1)
  return ticks
})

const formatXTick = (i: number) => chartData.value[Math.round(i)]?.label ?? ''
const formatYTick = (v: number) => formatCompactAxis(v)

function renderCrosshairTooltip(datum: IndexedPurchasePoint): string {
  return buildChartTooltipHtml(
    datum.label,
    [{ label: 'Nilai PO', value: formatCurrency(datum.amount), color: 'var(--chart-1)' }],
    `${datum.order_count.toLocaleString('id-ID')} Purchase Order`,
  )
}
</script>

<template>
  <Card class="flex h-full flex-col shadow-xs transition-colors hover:border-foreground/15">
    <CardHeader class="pb-2">
      <CardTitle class="text-sm font-semibold">
        Tren Nilai Pembelian (PO)
      </CardTitle>
      <CardDescription class="text-xs">
        Total nilai Purchase Order disetujui per hari
      </CardDescription>
    </CardHeader>

    <CardContent class="flex flex-1 flex-col justify-center">
      <div v-if="!hasActivity" class="flex h-60 items-center justify-center rounded-lg border border-dashed text-xs text-muted-foreground">
        Belum ada Purchase Order disetujui pada periode ini.
      </div>

      <ChartContainer v-else :config="chartConfig" :cursor="true" class="aspect-auto h-60 w-full">
        <VisXYContainer :data="chartData" :margin="{ top: 10, right: 12, bottom: 24, left: 4 }">
          <svg width="0" height="0" aria-hidden="true">
            <defs>
              <linearGradient id="dash-po-gradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="var(--chart-1)" stop-opacity="0.28" />
                <stop offset="100%" stop-color="var(--chart-1)" stop-opacity="0.01" />
              </linearGradient>
            </defs>
          </svg>

          <VisArea
            :x="xAccessor"
            :y="yAccessor"
            color="url(#dash-po-gradient)"
            :curve-type="CurveType.MonotoneX"
          />
          <VisLine
            :x="xAccessor"
            :y="yAccessor"
            color="var(--chart-1)"
            :line-width="2.2"
            :curve-type="CurveType.MonotoneX"
          />
          <VisAxis
            type="x"
            :tick-values="tickValues"
            :tick-format="formatXTick"
            :grid-line="false"
            :tick-line="false"
          />
          <VisAxis
            type="y"
            :tick-format="formatYTick"
            :grid-line="true"
            :tick-line="false"
            :domain-line="false"
            :num-ticks="4"
          />
          <ChartTooltip />
          <ChartCrosshair :template="renderCrosshairTooltip" color="var(--chart-1)" />
        </VisXYContainer>
      </ChartContainer>
    </CardContent>
  </Card>
</template>
