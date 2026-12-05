<script setup lang="ts">
import { MoreHorizontal } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { HugeiconsIcon } from '@hugeicons/vue'
import { CancelCircleIcon, ViewIcon } from '@hugeicons/core-free-icons'
import { useCan } from '@/core/composables/useCan'
import type { SalesReturn } from '../../types/sales.types'

defineProps<{
  row: SalesReturn
}>()

defineEmits<{
  detail: [data: SalesReturn]
  void: [data: SalesReturn]
}>()

const { can } = useCan()
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button variant="ghost" class="w-8 h-5 p-0">
        <span class="sr-only">Open menu</span>
        <MoreHorizontal class="w-4 h-4" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuLabel>Aksi</DropdownMenuLabel>
      <DropdownMenuItem class="cursor-pointer" @click="$emit('detail', row)">
        <HugeiconsIcon :icon="ViewIcon" />
        Lihat Detail
      </DropdownMenuItem>
      <template v-if="row.status === 'completed' && can('sales.void')">
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          class="cursor-pointer"
          @click="$emit('void', row)"
        >
          <HugeiconsIcon :icon="CancelCircleIcon" />
          Batalkan (Void)
        </DropdownMenuItem>
      </template>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
