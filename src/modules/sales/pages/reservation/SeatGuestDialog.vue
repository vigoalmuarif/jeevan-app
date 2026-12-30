<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import { Users } from '@lucide/vue'
import { cn } from '@/lib/utils'
import type { DiningTable } from '../../types/sales.types'

const props = defineProps<{
  open: boolean
  title: string
  guestName: string
  guestCount: number
  defaultTableId?: number | null
  tables: DiningTable[]
  loading?: boolean
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'confirm', tableId: number): void
}>()

const selectedTableId = ref<number | null>(null)

const selectableTables = computed(() =>
  props.tables.filter((t) => t.is_active && (t.status === 'available' || t.status === 'reserved')),
)

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return
    const defaultMatch = selectableTables.value.find((t) => t.id === props.defaultTableId)
    selectedTableId.value = defaultMatch?.id ?? selectableTables.value[0]?.id ?? null
  },
)

function handleConfirm() {
  if (!selectedTableId.value) return
  emit('confirm', selectedTableId.value)
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-[520px] max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden">
      <DialogHeader class="px-6 py-4 border-b shrink-0">
        <DialogTitle>{{ title }}</DialogTitle>
        <DialogDescription>
          Pilih meja tujuan untuk <span class="font-medium text-foreground">{{ guestName }}</span>
          ({{ guestCount }} pax). Status meja akan langsung berubah menjadi Terisi.
        </DialogDescription>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto px-6 py-4">
        <div
          v-if="selectableTables.length === 0"
          class="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground"
        >
          Saat ini belum ada meja berstatus Tersedia atau Dipesan pada cabang ini.
        </div>

        <div v-else class="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <button
            v-for="t in selectableTables"
            :key="t.id"
            type="button"
            :class="cn(
              'flex flex-col gap-1.5 rounded-xl border p-3 text-left transition-all cursor-pointer',
              selectedTableId === t.id
                ? 'border-primary bg-primary/5 ring-1 ring-primary/40'
                : 'border-border hover:border-primary/40 hover:bg-muted/40',
            )"
            @click="selectedTableId = t.id"
          >
            <div class="flex items-center justify-between gap-1">
              <span class="text-sm font-semibold tracking-tight text-foreground">{{ t.code }}</span>
              <Badge
                variant="outline"
                :class="t.status === 'reserved'
                  ? 'text-[10px] border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                  : 'text-[10px] border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'"
              >
                {{ t.status === 'reserved' ? 'Dipesan' : 'Tersedia' }}
              </Badge>
            </div>
            <span class="truncate text-xs text-muted-foreground">{{ t.name }}</span>
            <div class="flex items-center gap-1 text-[11px] text-muted-foreground tabular-nums">
              <Users class="size-3" />
              <span>{{ t.capacity }} kursi</span>
              <span v-if="t.area_name" class="truncate">· {{ t.area_name }}</span>
            </div>
          </button>
        </div>
      </div>

      <DialogFooter class="mx-0 mb-0 px-6 py-4 border-t shrink-0 bg-muted/40">
        <Button variant="outline" :disabled="loading" @click="emit('update:open', false)">
          Batal
        </Button>
        <Button :disabled="loading || !selectedTableId" @click="handleConfirm">
          <Spinner v-if="loading" class="mr-2 size-4" />
          Check-in ke Meja
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
