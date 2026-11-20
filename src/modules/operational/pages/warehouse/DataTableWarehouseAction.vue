<script setup lang="ts">
import { MoreHorizontal, Eye } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { HugeiconsIcon } from "@hugeicons/vue";
import { Delete03Icon, Edit01Icon } from "@hugeicons/core-free-icons";
import type { WarehouseInfo } from "@/core/types/warehouse.types";
import { useCan } from "@/core/composables/useCan";

defineProps<{
  row: WarehouseInfo;
}>();

defineEmits<{
  delete: [data: WarehouseInfo];
  edit: [data: WarehouseInfo];
  detail: [data: WarehouseInfo];
}>();

const { can } = useCan();
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button variant="ghost" class="w-8 h-8 p-0">
        <span class="sr-only">Buka menu</span>
        <MoreHorizontal class="w-4 h-4" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-44">
      <DropdownMenuLabel>Aksi</DropdownMenuLabel>
      <DropdownMenuItem @click="$emit('detail', row)">
        <Eye class="size-4 text-muted-foreground mr-1.5" />
        Lihat Detail
      </DropdownMenuItem>
      <DropdownMenuItem v-if="can('core.warehouse.update')" as-child>
        <RouterLink :to="{ name: 'operational.warehouses.edit', params: { id: row.id } }">
          <HugeiconsIcon :icon="Edit01Icon" class="size-4 mr-1.5" />
          Ubah Data
        </RouterLink>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        variant="destructive"
        @click="$emit('delete', row)"
        v-if="can('core.warehouse.delete')"
      >
        <HugeiconsIcon :icon="Delete03Icon" class="size-4 mr-1.5" />
        Hapus Gudang
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
