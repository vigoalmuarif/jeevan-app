<script setup lang="ts">
import type { HTMLAttributes } from "vue"
import { cn } from "@/lib/utils"

const props = defineProps<{
  class?: HTMLAttributes["class"]
}>()
</script>

<template>
  <li
    data-slot="sidebar-menu-sub-item"
    data-sidebar="menu-sub-item"
    :class="cn(
      'group/menu-sub-item relative has-data-active:before:content-[\'\'] has-data-active:before:absolute has-data-active:before:-left-[11px] has-data-active:before:top-1 has-data-active:before:bottom-1 has-data-active:before:w-[2px] has-data-active:before:rounded-full has-data-active:before:bg-primary dark:has-data-active:before:bg-sidebar-primary',
      props.class,
    )"
  >
    <slot />
  </li>
</template>
