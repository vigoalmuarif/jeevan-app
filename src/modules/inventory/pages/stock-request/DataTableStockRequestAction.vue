<script setup lang="ts">
import { Delete03Icon, Edit01Icon, Info, MoreHorizontalIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useCan } from '@/core/composables/useCan'
import type { StockRequestListItem } from '../../types/stock-request.types'

defineProps<{ row: StockRequestListItem }>()
const emit = defineEmits<{
  show: [row: StockRequestListItem]
  edit: [row: StockRequestListItem]
  delete: [row: StockRequestListItem]
}>()
const { can } = useCan()
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button variant="ghost" size="icon" :aria-label="`Aksi ${row.document_number}`">
        <HugeiconsIcon :icon="MoreHorizontalIcon" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuLabel>Aksi Permintaan</DropdownMenuLabel>
      <DropdownMenuGroup>
        <DropdownMenuItem
          v-if="can('inventory.request.view') || can('inventory.transfer.view') || can('inventory.view')"
          @click="emit('show', row)"
        >
          <HugeiconsIcon :icon="Info" /> Detail
        </DropdownMenuItem>
        <DropdownMenuItem
          v-if="row.can_edit ?? (row.status === 'draft' && (can('inventory.request.create') || can('inventory.transfer.create')))"
          @click="emit('edit', row)"
        >
          <HugeiconsIcon :icon="Edit01Icon" /> Ubah Draft
        </DropdownMenuItem>
        <DropdownMenuSeparator
          v-if="row.can_delete ?? (row.status === 'draft' && (can('inventory.request.delete') || can('inventory.request.create') || can('inventory.transfer.create')))"
        />
        <DropdownMenuItem
          v-if="row.can_delete ?? (row.status === 'draft' && (can('inventory.request.delete') || can('inventory.request.create') || can('inventory.transfer.create')))"
          variant="destructive"
          @click="emit('delete', row)"
        >
          <HugeiconsIcon :icon="Delete03Icon" /> Hapus Draft
        </DropdownMenuItem>
      </DropdownMenuGroup>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
