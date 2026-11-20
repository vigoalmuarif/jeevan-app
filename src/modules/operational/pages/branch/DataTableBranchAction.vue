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
import { useCan } from "@/core/composables/useCan";
import type { BranchInfo } from "@/core/types/branch.types";

defineProps<{
  row: BranchInfo;
}>();

defineEmits<{
  delete: [data: BranchInfo];
  edit: [data: BranchInfo];
  "view-detail": [data: BranchInfo];
}>();

const { can } = useCan();
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button variant="ghost" class="w-8 h-5 p-0">
        <span class="sr-only">Open menu</span>
        <MoreHorizontal class="w-4 h-4" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuLabel>Aksi</DropdownMenuLabel>
      <DropdownMenuItem @click="$emit('view-detail', row)">
        <Eye class="w-4 h-4 mr-2 text-muted-foreground" />
        Lihat Detail
      </DropdownMenuItem>
      <DropdownMenuItem v-if="can('core.branch.update')" as-child>
        <RouterLink :to="{ name: 'operational.branches.edit', params: { slug: row.slug } }">
          <HugeiconsIcon :icon="Edit01Icon" class="mr-2" />
          Ubah
        </RouterLink>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem variant="destructive" @click="$emit('delete', row)" v-if="can('core.branch.delete')">
        <HugeiconsIcon :icon="Delete03Icon" class="mr-2" />
        Hapus
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
