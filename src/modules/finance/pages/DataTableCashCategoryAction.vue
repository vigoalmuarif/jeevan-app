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
import {
  CancelCircleIcon,
  CheckmarkCircle02Icon,
  Delete03Icon,
  Edit01Icon,
} from '@hugeicons/core-free-icons'
import type { CashCategory } from '../types/finance-reporting.types'

defineProps<{
  row: CashCategory
}>()

defineEmits<{
  edit: [data: CashCategory]
  toggleActive: [data: CashCategory]
  delete: [data: CashCategory]
}>()
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button variant="ghost" class="w-8 h-5 p-0">
        <span class="sr-only">Buka menu aksi</span>
        <MoreHorizontal class="w-4 h-4" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuLabel>Aksi</DropdownMenuLabel>
      <DropdownMenuItem @click="$emit('edit', row)">
        <HugeiconsIcon :icon="Edit01Icon" />
        Ubah
      </DropdownMenuItem>
      <DropdownMenuItem @click="$emit('toggleActive', row)">
        <HugeiconsIcon :icon="row.is_active ? CancelCircleIcon : CheckmarkCircle02Icon" />
        {{ row.is_active ? 'Nonaktifkan' : 'Aktifkan' }}
      </DropdownMenuItem>
      <template v-if="!row.is_system">
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" @click="$emit('delete', row)">
          <HugeiconsIcon :icon="Delete03Icon" />
          Hapus
        </DropdownMenuItem>
      </template>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
