<script setup lang="ts">
import { computed } from 'vue'
import { Copy, Eye, MoreHorizontal } from '@lucide/vue'
import { Delete03Icon, Edit01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useCan } from '@/core/composables/useCan'
import { useAuthStore } from '@/core/stores/auth.store'
import type { RoleItem } from '../types/role.types'

const props = defineProps<{
  row: RoleItem
}>()

const emit = defineEmits<{
  detail: [data: RoleItem]
  edit: [data: RoleItem]
  duplicate: [data: RoleItem]
  delete: [data: RoleItem]
}>()

const { can } = useCan()
const auth = useAuthStore()

const isOwner = computed(() => auth.hasRole('owner'))
const canCreate = computed(() => isOwner.value || can('core.role.create'))
const canUpdate = computed(() => isOwner.value || can('core.role.update'))
const canDelete = computed(() => isOwner.value || can('core.role.delete'))
const isEditable = computed(() => canUpdate.value && !props.row.is_owner)
const isDeletable = computed(() => canDelete.value && !props.row.is_default && !props.row.is_owner)
</script>

<template>
  <DropdownMenu :modal="false">
    <DropdownMenuTrigger as-child>
      <Button variant="ghost" class="h-8 w-8 p-0">
        <span class="sr-only">Buka menu</span>
        <MoreHorizontal class="h-4 w-4" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-48">
      <DropdownMenuLabel>Aksi</DropdownMenuLabel>
      <DropdownMenuItem @select="emit('detail', props.row)">
        <Eye class="mr-1.5 size-4 text-muted-foreground" />
        Lihat Detail Izin
      </DropdownMenuItem>
      <DropdownMenuItem v-if="isEditable" @select="emit('edit', props.row)">
        <HugeiconsIcon :icon="Edit01Icon" class="mr-1.5 size-4" />
        Ubah Role &amp; Izin
      </DropdownMenuItem>
      <DropdownMenuItem v-if="canCreate" @select="emit('duplicate', props.row)">
        <Copy class="mr-1.5 size-4 text-muted-foreground" />
        Duplikasi Role
      </DropdownMenuItem>
      <template v-if="isDeletable">
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" @select="emit('delete', props.row)">
          <HugeiconsIcon :icon="Delete03Icon" class="mr-1.5 size-4" />
          Hapus Role
        </DropdownMenuItem>
      </template>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
