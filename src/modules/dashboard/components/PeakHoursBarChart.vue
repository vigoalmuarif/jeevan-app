<script setup lang="ts">
import { computed } from 'vue'
import { GroupedBar } from '@unovis/ts'
import { VisAxis, VisGroupedBar, VisXYContainer } from '@unovis/vue'
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
} from '@/components/ui/chart'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useMerchantFormat } from '@/core/composables/useMerchantFormat'
import type { PeakHourPoint } from '../types/dashboard.types'
import { buildChartTooltipHtml, formatCompactAxis } from '../utils/chart-format'

const props = defineProps<{
  items: PeakHourPoint[]
}>()

const { formatCurrency } = useMerchantFormat()

const activeHours = computed(() => props.items.filter((p) => p.transaction_count > 0))
const hasData = computed(() => activeHours.value.length > 0)

const busiestHour = computed<PeakHourPoint | null>(() => {
  if (!hasData.value) return null
  return props.items.reduce((best, cur) =>
    cur.transaction_count > best.transaction_count
    || (cur.transaction_count === best.transaction_count && cur.net_sales > best.net_sales)
      ? cur
      : best,
  )
})

const avgActiveHourSales = computed<number>(() => {
  if (!activeHours.value.length) return 0
  const total = activeHours.value.reduce((sum, p) => sum + p.net_sales, 0)
  return total / activeHours.value.length
})

const chartConfig: ChartConfig = {
  net_sales: {
    label: 'Omzet',
    color: 'var(--chart-1)',
  },
}

const xAccessor = (d: PeakHourPoint) => d.hour
const yAccessor = [(d: PeakHourPoint) => d.net_sales]
const barColor = (d: PeakHourPoint) =>
  busiestHour.value && d.hour === busiestHour.value.hour
    ? 'var(--chart-1)'
    : 'var(--chart-3)'

const xTickValues = [0, 4, 8, 12, 16, 20, 23]
const formatXTick = (h: number) => `${String(Math.round(h)).padStart(2, '0')}:00`
const formatYTick = (v: number) => formatCompactAxis(v)

const tooltipTriggers = computed(() => ({
  [GroupedBar.selectors.bar]: (d: PeakHourPoint) => {
    const isPeak = busiestHour.value?.hour === d.hour
    return buildChartTooltipHtml(
      `Pukul ${d.label}${isPeak ? ' · Jam Puncak' : ''}`,
      [{ label: 'Omzet', value: formatCurrency(d.net_sales), color: isPeak ? 'var(--chart-1)' : 'var(--chart-3)' }],
      `${d.transaction_count.toLocaleString('id-ID')} transaksi`,
    )
  },
}))
</script>

<template>
  <Card class="flex h-full flex-col shadow-xs transition-colors hover:border-foreground/15">
    <CardHeader class="flex flex-row items-start justify-between gap-2 pb-2">
      <div class="flex flex-col gap-0.5">
        <CardTitle class="text-sm font-semibold">
          Jam Ramai (Peak Hours)
        </CardTitle>
        <CardDescription class="text-xs">
          Distribusi omzet per jam (00:00–23:00)
        </CardDescription>
      </div>
      <Badge v-if="busiestHour" variant="secondary" class="shrink-0 text-[11px] tabular-nums">
        Puncak {{ busiestHour.label }}
      </Badge>
    </CardHeader>

    <CardContent class="flex flex-1 flex-col justify-between gap-3">
      <div v-if="!hasData" class="flex h-52 items-center justify-center rounded-lg border border-dashed text-xs text-muted-foreground">
        Belum ada distribusi transaksi per jam.
      </div>

      <template v-else>
        <ChartContainer :config="chartConfig" class="aspect-auto h-52 w-full">
          <VisXYContainer :data="items" :margin="{ top: 8, right: 8, bottom: 22, left: 4 }">
            <VisGroupedBar
              :x="xAccessor"
              :y="yAccessor"
              :color="barColor"
              :rounded-corners="4"
              :bar-padding="0.2"
            />
            <VisAxis
              type="x"
              :tick-values="xTickValues"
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
            <ChartTooltip :triggers="tooltipTriggers" />
          </VisXYContainer>
        </ChartContainer>

        <div class="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-[11px] text-muted-foreground tabular-nums">
          <div class="flex items-center gap-3">
            <span class="inline-flex items-center gap-1.5">
              <span class="size-2 rounded-full bg-chart-1" />
              <span>Jam Puncak</span>
            </span>
            <span class="inline-flex items-center gap-1.5">
              <span class="size-2 rounded-full bg-chart-3" />
              <span>Jam Lainnya</span>
            </span>
          </div>
          <span>Rata-rata jam aktif: <strong class="font-medium text-foreground">{{ formatCurrency(avgActiveHourSales) }}</strong></span>
        </div>
      </template>
    </CardContent>
  </Card>
</template>
