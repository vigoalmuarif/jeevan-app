<script setup lang="ts">
import { computed } from 'vue'
import { Eye, KeyRound, LockKeyhole, MoreHorizontal } from '@lucide/vue'
import { Delete03Icon, Edit01Icon, Logout01Icon } from '@hugeicons/core-free-icons'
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
import type { StaffItem } from '../types/staff.types'

const props = defineProps<{
  row: StaffItem
}>()

const emit = defineEmits<{
  detail: [data: StaffItem]
  edit: [data: StaffItem]
  resetPassword: [data: StaffItem]
  posPin: [data: StaffItem]
  forceLogout: [data: StaffItem]
  delete: [data: StaffItem]
}>()

const { can } = useCan()
const auth = useAuthStore()

const isOwner = computed(() => auth.hasRole('owner'))
const canUpdate = computed(() => isOwner.value || can('core.user.update'))
const canDelete = computed(() => isOwner.value || can('core.user.delete'))
const isSelf = computed(() => Number(auth.user?.id) === Number(props.row.id))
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
      <DropdownMenuItem @click="emit('detail', props.row)">
        <Eye class="mr-1.5 size-4 text-muted-foreground" />
        Lihat Detail
      </DropdownMenuItem>
      <DropdownMenuItem v-if="canUpdate" @click="emit('edit', props.row)">
        <HugeiconsIcon :icon="Edit01Icon" class="mr-1.5 size-4" />
        Ubah Data
      </DropdownMenuItem>
      <DropdownMenuItem v-if="canUpdate" @click="emit('resetPassword', props.row)">
        <KeyRound class="mr-1.5 size-4 text-muted-foreground" />
        Reset Password
      </DropdownMenuItem>
      <DropdownMenuItem v-if="canUpdate && row.can_use_pos" @click="emit('posPin', props.row)">
        <LockKeyhole class="mr-1.5 size-4 text-muted-foreground" />
        Atur PIN POS
      </DropdownMenuItem>
      <DropdownMenuItem
        v-if="canUpdate && !isSelf && row.has_active_session"
        @click="emit('forceLogout', props.row)"
      >
        <HugeiconsIcon :icon="Logout01Icon" class="mr-1.5 size-4" aria-hidden="true" />
        Paksa Logout
      </DropdownMenuItem>
      <template v-if="canDelete && !isSelf">
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" @click="emit('delete', props.row)">
          <HugeiconsIcon :icon="Delete03Icon" class="mr-1.5 size-4" />
          Hapus Staf
        </DropdownMenuItem>
      </template>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
