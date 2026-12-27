<script setup lang="ts">
import { ArrowDownCircle, ArrowUpCircle, Lock, MoreHorizontal } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { CashierShift, CashMovementType } from '../../types/sales.types'

defineProps<{
  row: CashierShift
}>()

defineEmits<{
  movement: [payload: { shift: CashierShift; type: CashMovementType }]
  close: [shift: CashierShift]
}>()
</script>

<template>
  <DropdownMenu v-if="row.status === 'open'">
    <DropdownMenuTrigger as-child>
      <Button variant="ghost" class="h-5 w-8 p-0">
        <span class="sr-only">Buka menu aksi</span>
        <MoreHorizontal class="h-4 w-4" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuLabel>Aksi Shift</DropdownMenuLabel>
      <DropdownMenuItem
        class="cursor-pointer"
        @click="$emit('movement', { shift: row, type: 'cash_in' })"
      >
        <ArrowDownCircle class="size-4 text-emerald-600" />
        Catat Kas Masuk
      </DropdownMenuItem>
      <DropdownMenuItem
        class="cursor-pointer"
        @click="$emit('movement', { shift: row, type: 'cash_out' })"
      >
        <ArrowUpCircle class="size-4 text-amber-600" />
        Catat Kas Keluar
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        variant="destructive"
        class="cursor-pointer"
        @click="$emit('close', row)"
      >
        <Lock class="size-4" />
        Tutup Shift
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
  <span v-else class="text-xs text-muted-foreground">—</span>
</template>
