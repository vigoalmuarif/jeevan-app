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
import type { SalesTransaction } from '../../types/sales.types'

defineProps<{
  row: SalesTransaction
}>()

defineEmits<{
  detail: [data: SalesTransaction]
  void: [data: SalesTransaction]
}>()

const { can } = useCan()
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button variant="ghost" class="h-5 w-8 p-0">
        <span class="sr-only">Buka menu aksi</span>
        <MoreHorizontal class="h-4 w-4" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuLabel>Aksi</DropdownMenuLabel>
      <DropdownMenuItem class="cursor-pointer" @click="$emit('detail', row)">
        <HugeiconsIcon :icon="ViewIcon" />
        Lihat Struk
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
