<script setup lang="ts">
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  CancelCircleIcon,
  CheckmarkCircle02Icon,
  Delete02Icon,
  MoreHorizontalIcon,
  PencilEdit02Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import type { SalesDiscount } from '../../types/sales.types'

defineProps<{
  row: SalesDiscount
  onEdit?: (row: SalesDiscount) => void
  onToggleActive?: (row: SalesDiscount) => void
  onDelete?: (row: SalesDiscount) => void
}>()
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button variant="ghost" size="icon-sm" class="h-8 w-8">
        <HugeiconsIcon :icon="MoreHorizontalIcon" :size="16" />
        <span class="sr-only">Menu aksi</span>
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-44">
      <DropdownMenuItem @click="onEdit?.(row)">
        <HugeiconsIcon :icon="PencilEdit02Icon" :size="15" class="mr-2" />
        <span>Ubah Diskon</span>
      </DropdownMenuItem>
      <DropdownMenuItem @click="onToggleActive?.(row)">
        <HugeiconsIcon
          :icon="row.is_active ? CancelCircleIcon : CheckmarkCircle02Icon"
          :size="15"
          class="mr-2"
        />
        <span>{{ row.is_active ? 'Nonaktifkan' : 'Aktifkan' }}</span>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem class="text-destructive focus:text-destructive" @click="onDelete?.(row)">
        <HugeiconsIcon :icon="Delete02Icon" :size="15" class="mr-2" />
        <span>Hapus</span>
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
