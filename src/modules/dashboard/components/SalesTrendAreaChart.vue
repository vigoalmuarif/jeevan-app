<script setup lang="ts">
import { computed, ref } from 'vue'
import { CurveType } from '@unovis/ts'
import { VisArea, VisAxis, VisLine, VisXYContainer } from '@unovis/vue'
import {
  type ChartConfig,
  ChartContainer,
  ChartCrosshair,
  ChartTooltip,
} from '@/components/ui/chart'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useMerchantFormat } from '@/core/composables/useMerchantFormat'
import type { SalesTrendPoint } from '../types/dashboard.types'
import { buildChartTooltipHtml, formatCompactAxis } from '../utils/chart-format'

const props = defineProps<{
  data: SalesTrendPoint[]
  canViewProfit: boolean
  granularity: 'hour' | 'day'
}>()

const { formatCurrency } = useMerchantFormat()
const mode = ref<'revenue' | 'transactions'>('revenue')

interface IndexedTrendPoint extends SalesTrendPoint {
  index: number
  profitValue: number
}

const chartData = computed<IndexedTrendPoint[]>(() =>
  props.data.map((d, index) => ({
    ...d,
    index,
    profitValue: d.gross_profit ?? 0,
  })),
)

const hasActivity = computed(() =>
  chartData.value.some((d) => d.net_sales > 0 || d.transaction_count > 0),
)

const chartConfig = computed<ChartConfig>(() => {
  if (mode.value === 'transactions') {
    return {
      transaction_count: {
        label: 'Transaksi Selesai',
        color: 'var(--chart-2)',
      },
    }
  }

  const cfg: ChartConfig = {
    net_sales: {
      label: 'Penjualan Bersih',
      color: 'var(--chart-1)',
    },
  }
  if (props.canViewProfit) {
    cfg.profitValue = {
      label: 'Est. Laba Kotor',
      color: 'var(--chart-2)',
    }
  }
  return cfg
})

const xAccessor = (d: IndexedTrendPoint) => d.index
const yAccessors = computed(() => {
  if (mode.value === 'transactions') {
    return [(d: IndexedTrendPoint) => d.transaction_count]
  }
  if (props.canViewProfit) {
    return [
      (d: IndexedTrendPoint) => d.net_sales,
      (d: IndexedTrendPoint) => d.profitValue,
    ]
  }
  return [(d: IndexedTrendPoint) => d.net_sales]
})

const lineColors = computed(() => {
  if (mode.value === 'transactions') return ['var(--chart-2)']
  return props.canViewProfit
    ? ['var(--chart-1)', 'var(--chart-2)']
    : ['var(--chart-1)']
})

const areaColors = computed(() => {
  if (mode.value === 'transactions') return ['url(#dash-tx-gradient)']
  return props.canViewProfit
    ? ['url(#dash-sales-gradient)', 'url(#dash-profit-gradient)']
    : ['url(#dash-sales-gradient)']
})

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
const formatYTick = (v: number) =>
  mode.value === 'transactions' ? String(Math.round(v)) : formatCompactAxis(v)

function renderCrosshairTooltip(datum: IndexedTrendPoint): string {
  if (mode.value === 'transactions') {
    return buildChartTooltipHtml(
      datum.label,
      [{ label: 'Transaksi', value: `${datum.transaction_count.toLocaleString('id-ID')} nota`, color: 'var(--chart-2)' }],
      `Omzet: ${formatCurrency(datum.net_sales)}`,
    )
  }

  const rows = [
    { label: 'Penjualan Bersih', value: formatCurrency(datum.net_sales), color: 'var(--chart-1)' },
  ]
  if (props.canViewProfit) {
    rows.push({
      label: 'Est. Laba Kotor',
      value: formatCurrency(datum.profitValue),
      color: 'var(--chart-2)',
    })
  }
  return buildChartTooltipHtml(
    datum.label,
    rows,
    `${datum.transaction_count.toLocaleString('id-ID')} transaksi selesai`,
  )
}

function handleModeChange(val: string | number): void {
  mode.value = String(val) === 'transactions' ? 'transactions' : 'revenue'
}
</script>

<template>
  <Card class="flex h-full flex-col shadow-xs transition-colors hover:border-foreground/15">
    <CardHeader class="flex flex-row flex-wrap items-start justify-between gap-2 pb-3">
      <div class="flex flex-col gap-0.5">
        <CardTitle class="text-sm font-semibold">
          {{ mode === 'revenue' ? (canViewProfit ? 'Tren Penjualan & Laba Kotor' : 'Tren Penjualan Bersih') : 'Tren Jumlah Transaksi' }}
        </CardTitle>
        <CardDescription class="text-xs">
          {{ granularity === 'hour' ? 'Pergerakan per jam pada periode terpilih' : 'Pergerakan harian pada periode terpilih' }}
        </CardDescription>
      </div>

      <Tabs :model-value="mode" @update:model-value="handleModeChange">
        <TabsList class="h-7">
          <TabsTrigger value="revenue" class="h-6 px-2.5 text-[11px]">
            {{ canViewProfit ? 'Omzet & Laba' : 'Omzet' }}
          </TabsTrigger>
          <TabsTrigger value="transactions" class="h-6 px-2.5 text-[11px]">
            Transaksi
          </TabsTrigger>
        </TabsList>
      </Tabs>
    </CardHeader>

    <CardContent class="flex flex-1 flex-col gap-3">
      <div v-if="!hasActivity" class="flex h-64 items-center justify-center rounded-lg border border-dashed text-xs text-muted-foreground">
        Belum ada transaksi selesai pada rentang waktu ini.
      </div>

      <template v-else>
        <ChartContainer :config="chartConfig" :cursor="true" class="aspect-auto h-64 w-full">
          <VisXYContainer :data="chartData" :margin="{ top: 10, right: 12, bottom: 24, left: 4 }">
            <svg width="0" height="0" aria-hidden="true">
              <defs>
                <linearGradient id="dash-sales-gradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="var(--chart-1)" stop-opacity="0.28" />
                  <stop offset="100%" stop-color="var(--chart-1)" stop-opacity="0.01" />
                </linearGradient>
                <linearGradient id="dash-profit-gradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="var(--chart-2)" stop-opacity="0.22" />
                  <stop offset="100%" stop-color="var(--chart-2)" stop-opacity="0.01" />
                </linearGradient>
                <linearGradient id="dash-tx-gradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="var(--chart-2)" stop-opacity="0.28" />
                  <stop offset="100%" stop-color="var(--chart-2)" stop-opacity="0.01" />
                </linearGradient>
              </defs>
            </svg>

            <VisArea
              :x="xAccessor"
              :y="yAccessors"
              :color="areaColors"
              :curve-type="CurveType.MonotoneX"
            />
            <VisLine
              :x="xAccessor"
              :y="yAccessors"
              :color="lineColors"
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
            <ChartCrosshair
              :template="renderCrosshairTooltip"
              :color="lineColors"
            />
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
