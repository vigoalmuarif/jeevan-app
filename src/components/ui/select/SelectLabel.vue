<script setup lang="ts">
import type { SelectLabelProps } from "reka-ui"
import type { HTMLAttributes } from "vue"
import { SelectLabel } from "reka-ui"
import { cn } from "@/lib/utils"

const props = defineProps<SelectLabelProps & { class?: HTMLAttributes["class"] }>()
</script>

<template>
  <SelectLabel
    data-slot="select-label"
    :class="cn('px-2 py-1.5 mb-1 rounded-sm bg-muted/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground select-none', props.class)"
  >
    <slot />
  </SelectLabel>
</template>
