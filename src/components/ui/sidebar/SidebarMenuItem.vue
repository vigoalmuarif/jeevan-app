<script setup lang="ts">
import type { HTMLAttributes } from "vue"
import { cn } from "@/lib/utils"

const props = defineProps<{
  class?: HTMLAttributes["class"]
}>()
</script>

<template>
  <li
    data-slot="sidebar-menu-item"
    data-sidebar="menu-item"
    :class="cn(
      'group/menu-item relative has-[[data-sidebar=menu-button][data-active]]:before:content-[\'\'] has-[[data-sidebar=menu-button][data-active]]:before:absolute has-[[data-sidebar=menu-button][data-active]]:before:-left-2 has-[[data-sidebar=menu-button][data-active]]:before:top-1.5 has-[[data-sidebar=menu-button][data-active]]:before:bottom-1.5 has-[[data-sidebar=menu-button][data-active]]:before:w-[3px] has-[[data-sidebar=menu-button][data-active]]:before:rounded-r-full has-[[data-sidebar=menu-button][data-active]]:before:bg-primary dark:has-[[data-sidebar=menu-button][data-active]]:before:bg-sidebar-primary',
      props.class,
    )"
  >
    <slot />
  </li>
</template>
