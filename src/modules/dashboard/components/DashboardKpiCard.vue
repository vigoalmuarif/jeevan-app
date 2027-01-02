<script setup lang="ts">
import { HugeiconsIcon } from '@hugeicons/vue'
import { ArrowDownLeft01Icon, ArrowRight01Icon, ArrowUpRight01Icon } from '@hugeicons/core-free-icons'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'

type HugeIconType = typeof ArrowUpRight01Icon

const props = withDefaults(defineProps<{
  title: string
  value: string
  subtitle?: string
  deltaPct?: number | null
  deltaLabel?: string
  icon?: HugeIconType
  tone?: 'default' | 'success' | 'info' | 'accent' | 'warning' | 'destructive'
  featured?: boolean
  actionLabel?: string
}>(), {
  tone: 'default',
  featured: false,
  deltaPct: undefined,
})

const emit = defineEmits<{
  action: []
}>()
</script>

<template>
  <Card
    :class="cn(
      'group relative flex flex-col justify-between gap-2.5 overflow-hidden py-4 shadow-xs transition-colors hover:border-foreground/15',
      featured && 'border-primary/25 bg-gradient-to-br from-primary/[0.04] via-card to-card',
    )"
  >
    <CardHeader class="flex flex-row items-center justify-between gap-2 px-5 pb-0 pt-0">
      <CardTitle class="text-xs font-medium tracking-wide text-muted-foreground">
        {{ title }}
      </CardTitle>
      <div
        v-if="icon"
        :class="cn(
          'flex size-8 shrink-0 items-center justify-center rounded-lg border transition-colors',
          tone === 'default' && 'border-border/60 bg-muted/50 text-muted-foreground',
          tone === 'success' && 'border-chart-1/25 bg-chart-1/12 text-chart-1',
          tone === 'info' && 'border-chart-2/25 bg-chart-2/12 text-chart-2',
          tone === 'accent' && 'border-chart-3/25 bg-chart-3/12 text-chart-3',
          tone === 'warning' && 'border-warning/30 bg-warning/15 text-warning',
          tone === 'destructive' && 'border-destructive/25 bg-destructive/12 text-destructive',
        )"
      >
        <HugeiconsIcon :icon="icon" class="size-4" />
      </div>
    </CardHeader>

    <CardContent class="flex flex-col gap-2.5 px-5 py-0">
      <div class="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
        {{ value }}
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <span
            v-if="deltaPct !== undefined && deltaPct !== null"
            :class="cn(
              'inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums',
              deltaPct > 0 && 'bg-success/12 text-success',
              deltaPct < 0 && 'bg-destructive/12 text-destructive',
              deltaPct === 0 && 'bg-muted text-muted-foreground',
            )"
          >
            <HugeiconsIcon
              v-if="deltaPct !== 0"
              :icon="deltaPct > 0 ? ArrowUpRight01Icon : ArrowDownLeft01Icon"
              class="size-3"
            />
            {{ deltaPct > 0 ? '+' : '' }}{{ deltaPct.toFixed(1) }}%
          </span>
          <span v-if="subtitle" class="truncate">
            {{ subtitle }}
          </span>
          <span v-else-if="deltaLabel && deltaPct !== undefined && deltaPct !== null" class="truncate">
            {{ deltaLabel }}
          </span>
        </div>

        <button
          v-if="actionLabel"
          type="button"
          class="inline-flex items-center gap-0.5 text-xs font-medium text-primary transition-opacity hover:opacity-80"
          @click="emit('action')"
        >
          <span>{{ actionLabel }}</span>
          <HugeiconsIcon :icon="ArrowRight01Icon" class="size-3" />
        </button>
      </div>
    </CardContent>
  </Card>
</template>
