<script setup lang="ts">
import { computed } from 'vue'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'

export interface RankedBarRow {
  key: string
  label: string
  sublabel?: string
  value: number
  formattedValue: string
  secondaryText?: string
}

const props = withDefaults(defineProps<{
  title: string
  description?: string
  items: RankedBarRow[]
  emptyText?: string
  barClass?: string
}>(), {
  emptyText: 'Belum ada data pada periode ini.',
  barClass: 'bg-chart-1',
})

const maxValue = computed(() => {
  if (!props.items.length) return 1
  return Math.max(...props.items.map((item) => item.value), 1)
})

function barWidth(value: number): string {
  const pct = Math.max(5, Math.min(100, Math.round((value / maxValue.value) * 100)))
  return `${pct}%`
}
</script>

<template>
  <Card class="flex h-full flex-col shadow-xs transition-colors hover:border-foreground/15">
    <CardHeader class="flex flex-row items-start justify-between gap-2 pb-3">
      <div class="flex flex-col gap-0.5">
        <CardTitle class="text-sm font-semibold">
          {{ title }}
        </CardTitle>
        <CardDescription v-if="description" class="text-xs">
          {{ description }}
        </CardDescription>
      </div>
      <slot name="header-action" />
    </CardHeader>

    <CardContent class="flex flex-1 flex-col justify-center">
      <div v-if="!items.length" class="flex flex-col items-center justify-center rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
        {{ emptyText }}
      </div>

      <div v-else class="flex flex-col gap-3">
        <div
          v-for="(item, index) in items"
          :key="item.key"
          class="flex flex-col gap-1.5 rounded-lg px-2 py-1.5 -mx-2 transition-colors hover:bg-muted/40"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex min-w-0 items-center gap-2.5">
              <span
                :class="cn(
                  'flex size-5 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold tabular-nums',
                  index === 0 ? 'bg-primary/12 text-primary' : 'bg-muted text-muted-foreground',
                )"
              >
                {{ index + 1 }}
              </span>
              <div class="flex min-w-0 flex-col">
                <span class="truncate text-xs font-medium text-foreground">
                  {{ item.label }}
                </span>
                <span v-if="item.sublabel" class="truncate text-[11px] text-muted-foreground">
                  {{ item.sublabel }}
                </span>
              </div>
            </div>

            <div class="flex shrink-0 flex-col items-end">
              <span class="text-xs font-semibold text-foreground tabular-nums">
                {{ item.formattedValue }}
              </span>
              <span v-if="item.secondaryText" class="text-[11px] text-muted-foreground tabular-nums">
                {{ item.secondaryText }}
              </span>
            </div>
          </div>

          <div class="h-1.5 w-full overflow-hidden rounded-full bg-muted/80">
            <div
              :class="cn('h-full rounded-full transition-all duration-300', barClass)"
              :style="{ width: barWidth(item.value) }"
            />
          </div>
        </div>
      </div>
    </CardContent>
  </Card>
</template>
