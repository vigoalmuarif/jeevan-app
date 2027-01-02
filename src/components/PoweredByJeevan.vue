<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { computed } from 'vue'
import { RadiantText } from '@/components/ui/radiant-text'
import { cn } from '@/lib/utils'

const props = withDefaults(
  defineProps<{
    variant?: 'sidebar' | 'pill' | 'subtle' | 'inline'
    showYear?: boolean
    align?: 'left' | 'center' | 'right'
    radiantDuration?: number
    radiantWidth?: number
    class?: HTMLAttributes['class']
  }>(),
  {
    variant: 'inline',
    showYear: false,
    align: 'center',
    radiantDuration: 5,
    radiantWidth: 64,
  },
)

const currentYear = new Date().getFullYear()
const labelText = computed(() =>
  props.showYear ? `Powered by Jeevan · © ${currentYear}` : 'Powered by Jeevan',
)

const alignClass = computed(() => {
  if (props.align === 'left') return 'justify-start'
  if (props.align === 'right') return 'justify-end'
  return 'justify-center'
})
</script>

<template>
  <!-- Sidebar Footer Variant (auto-adapts when sidebar collapses to icon) -->
  <div
    v-if="variant === 'sidebar'"
    data-slot="powered-by-jeevan"
    :title="labelText"
    :class="
      cn(
        'border-t border-sidebar-border/45 pt-2.5 pb-0.5 px-2 select-none',
        'group-data-[collapsible=icon]:px-0 group-data-[collapsible=icon]:flex group-data-[collapsible=icon]:justify-center',
        props.class,
      )
    "
  >
    <div
      class="flex items-center justify-center gap-1.5 text-[11px] leading-none text-sidebar-foreground/60 truncate group-data-[collapsible=icon]:hidden"
    >
      <span
        aria-hidden="true"
        class="inline-flex size-4 items-center justify-center rounded-[5px] bg-sidebar-accent text-[9px] font-bold text-sidebar-foreground/80 ring-1 ring-inset ring-sidebar-border/70 shrink-0"
      >
        J
      </span>
      <span class="inline-flex items-center gap-1">
        <RadiantText
          :duration="radiantDuration"
          :radiant-width="radiantWidth"
          class="mx-0 max-w-none leading-none text-sidebar-foreground/60 via-sidebar-foreground dark:text-sidebar-foreground/55 dark:via-white"
        >
          Powered by <span class="font-semibold tracking-tight">Jeevan</span>
        </RadiantText>
        <template v-if="showYear">
          <span class="text-sidebar-foreground/35" aria-hidden="true">·</span>
          <span class="text-sidebar-foreground/50 tabular-nums">© {{ currentYear }}</span>
        </template>
      </span>
    </div>

    <span
      :aria-label="labelText"
      class="hidden group-data-[collapsible=icon]:inline-flex size-6 items-center justify-center rounded-md bg-sidebar-accent/80 text-[10px] font-bold text-sidebar-foreground/80 ring-1 ring-inset ring-sidebar-border/70"
    >
      J
    </span>
  </div>

  <!-- Floating Translucent Glass Pill (KDS, Queue Display) -->
  <div
    v-else-if="variant === 'pill'"
    data-slot="powered-by-jeevan"
    :class="
      cn(
        'inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-background/80 backdrop-blur-md px-3 py-1.5 text-[11px] leading-none text-muted-foreground shadow-xs select-none',
        props.class,
      )
    "
  >
    <span
      aria-hidden="true"
      class="inline-flex size-4 items-center justify-center rounded-[5px] bg-foreground/[0.07] text-[9px] font-bold text-foreground/80 ring-1 ring-inset ring-foreground/10 shrink-0"
    >
      J
    </span>
    <span class="inline-flex items-center gap-1">
      <RadiantText
        :duration="radiantDuration"
        :radiant-width="radiantWidth"
        class="mx-0 max-w-none leading-none text-muted-foreground/75 via-foreground dark:text-muted-foreground/65 dark:via-white"
      >
        Powered by <span class="font-semibold tracking-tight">Jeevan</span>
      </RadiantText>
      <template v-if="showYear">
        <span class="text-muted-foreground/40" aria-hidden="true">·</span>
        <span class="text-muted-foreground/60 tabular-nums">© {{ currentYear }}</span>
      </template>
    </span>
  </div>

  <!-- Seamless Canvas-Blended Footer (Customer Display) -->
  <div
    v-else-if="variant === 'subtle'"
    data-slot="powered-by-jeevan"
    :class="
      cn(
        'flex items-center gap-1.5 text-[11px] leading-none text-muted-foreground/75 select-none',
        alignClass,
        props.class,
      )
    "
  >
    <span
      aria-hidden="true"
      class="inline-flex size-4 items-center justify-center rounded-[5px] bg-foreground/[0.06] text-[9px] font-bold text-foreground/75 ring-1 ring-inset ring-foreground/10 shrink-0"
    >
      J
    </span>
    <span class="inline-flex items-center gap-1">
      <RadiantText
        :duration="radiantDuration"
        :radiant-width="radiantWidth"
        class="mx-0 max-w-none leading-none text-muted-foreground/70 via-foreground dark:text-muted-foreground/65 dark:via-white"
      >
        Powered by <span class="font-semibold tracking-tight">Jeevan</span>
      </RadiantText>
      <template v-if="showYear">
        <span class="text-muted-foreground/40" aria-hidden="true">·</span>
        <span class="text-muted-foreground/55 tabular-nums">© {{ currentYear }}</span>
      </template>
    </span>
  </div>

  <!-- Compact Inline Variant (POS Catalog Footer, Auth) -->
  <div
    v-else
    data-slot="powered-by-jeevan"
    :class="
      cn(
        'inline-flex items-center gap-1.5 text-[11px] leading-none text-muted-foreground/75 select-none',
        alignClass,
        props.class,
      )
    "
  >
    <span
      aria-hidden="true"
      class="inline-flex size-4 items-center justify-center rounded-[5px] bg-foreground/[0.06] text-[9px] font-bold text-foreground/75 ring-1 ring-inset ring-foreground/10 shrink-0"
    >
      J
    </span>
    <span class="inline-flex items-center gap-1">
      <RadiantText
        :duration="radiantDuration"
        :radiant-width="radiantWidth"
        class="mx-0 max-w-none leading-none text-muted-foreground/70 via-foreground dark:text-muted-foreground/65 dark:via-white"
      >
        Powered by <span class="font-semibold tracking-tight">Jeevan</span>
      </RadiantText>
      <template v-if="showYear">
        <span class="text-muted-foreground/40" aria-hidden="true">·</span>
        <span class="text-muted-foreground/55 tabular-nums">© {{ currentYear }}</span>
      </template>
    </span>
  </div>
</template>
