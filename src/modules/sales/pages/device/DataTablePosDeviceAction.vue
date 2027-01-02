<script setup lang="ts">
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  CancelCircleIcon,
  Edit01Icon,
  Key01Icon,
  MoreHorizontalIcon,
  PauseIcon,
  PlayIcon,
  ReloadIcon,
  ViewIcon,
} from '@hugeicons/core-free-icons'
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
import type { PosDeviceItem } from '../../types/pos-device.types'

defineProps<{
  row: PosDeviceItem
  canManage?: boolean
  onDetail?: (row: PosDeviceItem) => void
  onEdit?: (row: PosDeviceItem) => void
  onRegeneratePairing?: (row: PosDeviceItem) => void
  onUnbindCustomerDisplay?: (row: PosDeviceItem) => void
  onUnbind?: (row: PosDeviceItem) => void
  onSuspend?: (row: PosDeviceItem) => void
  onResume?: (row: PosDeviceItem) => void
  onRevoke?: (row: PosDeviceItem) => void
}>()
</script>

<template>
  <DropdownMenu :modal="false">
    <DropdownMenuTrigger as-child>
      <Button variant="ghost" size="icon-sm" class="h-8 w-8">
        <span class="sr-only">Aksi perangkat</span>
        <HugeiconsIcon :icon="MoreHorizontalIcon" :size="16" aria-hidden="true" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-52">
      <DropdownMenuLabel>Aksi Perangkat</DropdownMenuLabel>
      <DropdownMenuGroup>
        <DropdownMenuItem @click="onDetail?.(row)">
          <HugeiconsIcon :icon="ViewIcon" :size="15" class="mr-2" aria-hidden="true" />
          <span>Detail &amp; Log Keamanan</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          v-if="canManage && row.status !== 'revoked'"
          @click="onEdit?.(row)"
        >
          <HugeiconsIcon :icon="Edit01Icon" :size="15" class="mr-2" aria-hidden="true" />
          <span>Ubah Data</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          v-if="canManage && row.status === 'pending'"
          @click="onRegeneratePairing?.(row)"
        >
          <HugeiconsIcon :icon="Key01Icon" :size="15" class="mr-2" aria-hidden="true" />
          <span>Buat Kode Aktivasi Baru</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          v-if="canManage && row.customer_display"
          @click="onUnbindCustomerDisplay?.(row)"
        >
          <HugeiconsIcon :icon="CancelCircleIcon" :size="15" class="mr-2" aria-hidden="true" />
          <span>Putuskan Tablet Customer</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          v-if="canManage && (row.status === 'active' || row.status === 'suspended')"
          @click="onUnbind?.(row)"
        >
          <HugeiconsIcon :icon="ReloadIcon" :size="15" class="mr-2" aria-hidden="true" />
          <span>Reset / Ganti PC</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          v-if="canManage && row.status === 'active'"
          @click="onSuspend?.(row)"
        >
          <HugeiconsIcon :icon="PauseIcon" :size="15" class="mr-2" aria-hidden="true" />
          <span>Tangguhkan Sementara</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          v-if="canManage && row.status === 'suspended'"
          @click="onResume?.(row)"
        >
          <HugeiconsIcon :icon="PlayIcon" :size="15" class="mr-2" aria-hidden="true" />
          <span>Aktifkan Kembali</span>
        </DropdownMenuItem>
      </DropdownMenuGroup>
      <template v-if="canManage && row.status !== 'revoked'">
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem
            variant="destructive"
            @click="onRevoke?.(row)"
          >
            <HugeiconsIcon :icon="CancelCircleIcon" :size="15" class="mr-2" aria-hidden="true" />
            <span>Cabut Permanen</span>
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </template>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
