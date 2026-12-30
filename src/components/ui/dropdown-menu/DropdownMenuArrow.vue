<script setup lang="ts">
import type { DropdownMenuArrowProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { reactiveOmit } from '@vueuse/core'
import { DropdownMenuArrow, useForwardProps } from 'reka-ui'
import { cn } from '@/lib/utils'

const props = withDefaults(
  defineProps<DropdownMenuArrowProps & { class?: HTMLAttributes['class'] }>(),
  {
    width: 12,
    height: 7,
  },
)

const delegatedProps = reactiveOmit(props, 'class')
const forwardedProps = useForwardProps(delegatedProps)
</script>

<template>
  <DropdownMenuArrow v-bind="forwardedProps" as-child>
    <svg
      viewBox="0 0 12 7"
      :width="props.width"
      :height="props.height"
      :class="cn('block -translate-y-px overflow-visible', props.class)"
      aria-hidden="true"
    >
      <path
        d="M0 0 L5.15 5.45 Q6 6.35 6.85 5.45 L12 0 Z"
        class="fill-popover"
      />
      <path
        d="M0 0 L5.15 5.45 Q6 6.35 6.85 5.45 L12 0"
        fill="none"
        class="stroke-border"
        stroke-width="1"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  </DropdownMenuArrow>
</template>
