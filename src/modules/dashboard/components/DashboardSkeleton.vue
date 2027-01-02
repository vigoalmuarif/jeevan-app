<script setup lang="ts">
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
</script>

<template>
  <div class="flex flex-col gap-4">
    <!-- 4 KPI cards skeleton -->
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Card v-for="i in 4" :key="i" class="py-4 shadow-xs">
        <CardHeader class="flex flex-row items-center justify-between px-5 pb-2 pt-0">
          <Skeleton class="h-3.5 w-28" />
          <Skeleton class="size-8 rounded-lg" />
        </CardHeader>
        <CardContent class="flex flex-col gap-2 px-5 py-0">
          <Skeleton class="h-7 w-36" />
          <Skeleton class="h-3.5 w-40" />
        </CardContent>
      </Card>
    </div>

    <!-- Main charts skeleton -->
    <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <Card class="shadow-xs lg:col-span-8">
        <CardHeader class="pb-3">
          <Skeleton class="h-4 w-48" />
          <Skeleton class="h-3 w-64" />
        </CardHeader>
        <CardContent>
          <Skeleton class="h-64 w-full rounded-lg" />
        </CardContent>
      </Card>
      <Card class="shadow-xs lg:col-span-4">
        <CardHeader class="pb-3">
          <Skeleton class="h-4 w-36" />
          <Skeleton class="h-3 w-48" />
        </CardHeader>
        <CardContent class="flex flex-col gap-3">
          <Skeleton class="mx-auto size-44 rounded-full" />
          <Skeleton class="h-3 w-full" />
          <Skeleton class="h-3 w-5/6" />
        </CardContent>
      </Card>
    </div>

    <!-- Lower cards skeleton -->
    <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <Card class="shadow-xs lg:col-span-6">
        <CardHeader class="pb-3">
          <Skeleton class="h-4 w-40" />
        </CardHeader>
        <CardContent class="flex flex-col gap-3">
          <Skeleton v-for="j in 4" :key="j" class="h-10 w-full rounded-md" />
        </CardContent>
      </Card>
      <Card class="shadow-xs lg:col-span-6">
        <CardHeader class="pb-3">
          <Skeleton class="h-4 w-40" />
        </CardHeader>
        <CardContent class="flex flex-col gap-3">
          <Skeleton v-for="j in 4" :key="j" class="h-10 w-full rounded-md" />
        </CardContent>
      </Card>
    </div>
  </div>
</template>
