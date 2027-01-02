<script setup lang="ts">
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

withDefaults(
  defineProps<{
    rows?: number
    showTabs?: boolean
  }>(),
  {
    rows: 4,
    showTabs: false,
  },
)
</script>

<template>
  <div class="flex flex-col gap-4">
    <div v-if="showTabs" class="flex items-center gap-2">
      <Skeleton class="h-9 w-36 rounded-lg" />
      <Skeleton class="h-9 w-36 rounded-lg" />
      <Skeleton class="h-9 w-32 rounded-lg" />
    </div>

    <Card>
      <CardHeader class="flex flex-col gap-2">
        <Skeleton class="h-5 w-48" />
        <Skeleton class="h-3.5 w-80 max-w-full" />
      </CardHeader>
      <CardContent class="flex flex-col gap-4">
        <div
          v-for="idx in rows"
          :key="idx"
          class="flex items-center justify-between gap-4 border-t pt-4 first:border-t-0 first:pt-0"
        >
          <div class="flex flex-1 flex-col gap-1.5">
            <Skeleton class="h-4 w-52 max-w-[70%]" />
            <Skeleton class="h-3 w-72 max-w-[90%]" />
          </div>
          <Skeleton class="h-8 w-24 shrink-0 rounded-md" />
        </div>
      </CardContent>
    </Card>
  </div>
</template>
