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
import type { StockHealthSlice } from '../types/dashboard.types'
import { buildChartTooltipHtml } from '../utils/chart-format'

const props = defineProps<{
  items: StockHealthSlice[]
}>()

const SLICE_COLORS: Record<StockHealthSlice['key'], string> = {
  healthy: 'var(--chart-1)',
  low: 'var(--warning)',
  out: 'var(--destructive)',
}

const totalSku = computed(() => props.items.reduce((sum, item) => sum + item.count, 0))

const chartConfig: ChartConfig = {
  healthy: { label: 'Stok Aman', color: SLICE_COLORS.healthy },
  low: { label: 'Menipis', color: SLICE_COLORS.low },
  out: { label: 'Habis', color: SLICE_COLORS.out },
}

const valueAccessor = (d: StockHealthSlice) => d.count
const colorAccessor = (d: StockHealthSlice) => SLICE_COLORS[d.key]

const tooltipTriggers = computed(() => ({
  [Donut.selectors.segment]: (d: { data: StockHealthSlice }) => {
    const item = d.data
    return buildChartTooltipHtml(
      item.label,
      [{ label: 'Jumlah SKU', value: `${item.count.toLocaleString('id-ID')} SKU`, color: SLICE_COLORS[item.key] }],
      `${item.percentage.toFixed(1)}% dari total SKU aktif`,
    )
  },
}))
</script>

<template>
  <Card class="flex h-full flex-col shadow-xs transition-colors hover:border-foreground/15">
    <CardHeader class="pb-2">
      <CardTitle class="text-sm font-semibold">
        Kesehatan Stok SKU
      </CardTitle>
      <CardDescription class="text-xs">
        Proporsi status ketersediaan stok aktif
      </CardDescription>
    </CardHeader>

    <CardContent class="flex flex-1 flex-col justify-between gap-4">
      <div v-if="!items.length" class="flex h-52 items-center justify-center rounded-lg border border-dashed text-xs text-muted-foreground">
        Belum ada saldo stok tercatat.
      </div>

      <template v-else>
        <div class="relative mx-auto h-44 w-full max-w-52">
          <ChartContainer :config="chartConfig" class="aspect-auto h-44 w-full">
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

          <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span class="text-[11px] text-muted-foreground">Total SKU</span>
            <span class="text-lg font-semibold text-foreground tabular-nums">
              {{ totalSku.toLocaleString('id-ID') }}
            </span>
          </div>
        </div>

        <div class="flex flex-col gap-1.5">
          <div
            v-for="item in items"
            :key="item.key"
            class="flex items-center justify-between gap-2 rounded-md px-2 py-1 -mx-2 text-xs transition-colors hover:bg-muted/40"
          >
            <div class="flex items-center gap-2">
              <span class="size-2.5 rounded-full" :style="{ backgroundColor: SLICE_COLORS[item.key] }" />
              <span class="text-foreground">{{ item.label }}</span>
            </div>
            <div class="flex items-center gap-2 tabular-nums">
              <span class="font-medium text-foreground">{{ item.count.toLocaleString('id-ID') }} SKU</span>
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
