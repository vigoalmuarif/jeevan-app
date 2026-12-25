<script setup lang="ts">
import { computed } from 'vue'
import { useCan } from '@/core/composables/useCan'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Delete02Icon,
  MoreHorizontalIcon,
  PencilEdit02Icon,
  Ticket02Icon,
  ToggleOffIcon,
  ToggleOnIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import type { Voucher } from '../../types/voucher.types'

const props = defineProps<{
  row: Voucher
}>()

const emit = defineEmits<{
  (e: 'manage-codes', row: Voucher): void
  (e: 'edit', row: Voucher): void
  (e: 'toggle-active', row: Voucher): void
  (e: 'delete', row: Voucher): void
}>()

const { can } = useCan()
const canManage = computed(() => can('sales.voucher.manage'))
</script>

<template>
  <div class="flex justify-end">
    <DropdownMenu>
      <DropdownMenuTrigger as-child>
        <Button variant="ghost" size="icon-xs" aria-label="Aksi voucher">
          <HugeiconsIcon :icon="MoreHorizontalIcon" class="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" class="w-48">
        <DropdownMenuItem
          v-if="row.code_type === 'unique_batch'"
          @click="emit('manage-codes', row)"
        >
          <HugeiconsIcon :icon="Ticket02Icon" class="size-4 mr-2" />
          Kelola Kode Unik
        </DropdownMenuItem>
        <DropdownMenuItem v-if="canManage" @click="emit('edit', row)">
          <HugeiconsIcon :icon="PencilEdit02Icon" class="size-4 mr-2" />
          Ubah Voucher
        </DropdownMenuItem>
        <DropdownMenuItem v-if="canManage" @click="emit('toggle-active', row)">
          <HugeiconsIcon :icon="row.is_active ? ToggleOffIcon : ToggleOnIcon" class="size-4 mr-2" />
          {{ row.is_active ? 'Nonaktifkan' : 'Aktifkan' }}
        </DropdownMenuItem>
        <DropdownMenuSeparator v-if="canManage" />
        <DropdownMenuItem
          v-if="canManage"
          class="text-destructive focus:text-destructive"
          @click="emit('delete', row)"
        >
          <HugeiconsIcon :icon="Delete02Icon" class="size-4 mr-2" />
          Hapus Voucher
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  </div>
</template>
