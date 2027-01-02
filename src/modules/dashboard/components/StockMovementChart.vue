<script setup lang="ts">
import { computed } from 'vue'
import { VisAxis, VisGroupedBar, VisXYContainer } from '@unovis/vue'
import {
  type ChartConfig,
  ChartContainer,
  ChartCrosshair,
  ChartTooltip,
} from '@/components/ui/chart'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { StockMovementPoint } from '../types/dashboard.types'
import { buildChartTooltipHtml, formatCompactAxis } from '../utils/chart-format'

const props = defineProps<{
  data: StockMovementPoint[]
}>()

interface IndexedMovement extends StockMovementPoint {
  index: number
}

const chartData = computed<IndexedMovement[]>(() =>
  props.data.map((d, index) => ({ ...d, index })),
)

const hasActivity = computed(() =>
  chartData.value.some((d) => d.stock_in > 0 || d.stock_out > 0),
)

const chartConfig: ChartConfig = {
  stock_in: {
    label: 'Stok Masuk',
    color: 'var(--chart-1)',
  },
  stock_out: {
    label: 'Stok Keluar',
    color: 'var(--chart-4)',
  },
}

const xAccessor = (d: IndexedMovement) => d.index
const yAccessors = [
  (d: IndexedMovement) => d.stock_in,
  (d: IndexedMovement) => d.stock_out,
]
const barColors = ['var(--chart-1)', 'var(--chart-4)']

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

function renderCrosshairTooltip(datum: IndexedMovement): string {
  const net = datum.stock_in - datum.stock_out
  const netLabel = `${net >= 0 ? '+' : ''}${net.toLocaleString('id-ID')} unit`
  return buildChartTooltipHtml(
    datum.label,
    [
      { label: 'Stok Masuk', value: `${datum.stock_in.toLocaleString('id-ID')} unit`, color: 'var(--chart-1)' },
      { label: 'Stok Keluar', value: `${datum.stock_out.toLocaleString('id-ID')} unit`, color: 'var(--chart-4)' },
    ],
    `Selisih bersih: ${netLabel}`,
  )
}
</script>

<template>
  <Card class="flex h-full flex-col shadow-xs transition-colors hover:border-foreground/15">
    <CardHeader class="pb-2">
      <CardTitle class="text-sm font-semibold">
        Pergerakan Stok (Masuk vs Keluar)
      </CardTitle>
      <CardDescription class="text-xs">
        Total mutasi barang masuk dan keluar (satuan dasar)
      </CardDescription>
    </CardHeader>

    <CardContent class="flex flex-1 flex-col gap-3">
      <div v-if="!hasActivity" class="flex h-60 items-center justify-center rounded-lg border border-dashed text-xs text-muted-foreground">
        Belum ada mutasi stok pada periode ini.
      </div>

      <template v-else>
        <ChartContainer :config="chartConfig" :cursor="true" class="aspect-auto h-60 w-full">
          <VisXYContainer :data="chartData" :margin="{ top: 8, right: 12, bottom: 24, left: 4 }">
            <VisGroupedBar
              :x="xAccessor"
              :y="yAccessors"
              :color="barColors"
              :rounded-corners="4"
              :group-padding="0.24"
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
            <ChartCrosshair :template="renderCrosshairTooltip" :color="barColors" />
          </VisXYContainer>
        </ChartContainer>

        <div class="flex flex-wrap items-center justify-center gap-5 text-xs text-muted-foreground">
          <div v-for="(cfg, key) in chartConfig" :key="key" class="flex items-center gap-2">
            <span class="size-2.5 rounded-full" :style="{ backgroundColor: cfg.color }" />
            <span>{{ cfg.label }}</span>
          </div>
        </div>
      </template>
    </CardContent>
  </Card>
</template>
