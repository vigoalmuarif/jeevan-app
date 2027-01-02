<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { computed, ref, watch } from 'vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Store01Icon } from '@hugeicons/core-free-icons'
import { cn } from '@/lib/utils'

const props = withDefaults(
  defineProps<{
    src?: string | null
    name?: string | null
    size?: 'sm' | 'md' | 'lg' | 'xl'
    class?: HTMLAttributes['class']
  }>(),
  {
    src: null,
    name: null,
    size: 'md',
  },
)

const imageError = ref(false)

watch(
  () => props.src,
  () => {
    imageError.value = false
  },
)

const validSrc = computed(() => {
  const value = props.src?.trim()
  return value && !imageError.value ? value : null
})

const sizeClasses = computed(() => {
  switch (props.size) {
    case 'sm':
      return 'size-7 rounded-lg'
    case 'lg':
      return 'size-10 rounded-xl'
    case 'xl':
      return 'size-20 rounded-3xl'
    default:
      return 'size-9 rounded-lg'
  }
})

const iconSize = computed(() => {
  switch (props.size) {
    case 'sm':
      return 15
    case 'lg':
      return 20
    case 'xl':
      return 34
    default:
      return 18
  }
})
</script>

<template>
  <div
    data-slot="merchant-logo"
    :class="
      cn(
        'flex aspect-square items-center justify-center overflow-hidden shrink-0',
        validSrc
          ? 'bg-background ring-1 ring-border/70'
          : 'bg-primary text-primary-foreground shadow-xs',
        sizeClasses,
        props.class,
      )
    "
  >
    <img
      v-if="validSrc"
      :src="validSrc"
      :alt="name || 'Logo Merchant'"
      class="h-full w-full object-cover"
      @error="imageError = true"
    />
    <slot v-else name="fallback">
      <HugeiconsIcon :icon="Store01Icon" :size="iconSize" aria-hidden="true" />
    </slot>
  </div>
</template>
