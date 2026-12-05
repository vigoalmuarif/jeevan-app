<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Check, Minus, Plus, StickyNote } from '@lucide/vue'
import type { PosCatalogItem, PosModifierGroup, PosModifierOption } from '../../../../types/sales.types'
import { formatRupiah } from '../../../../utils/format'
import type { SelectedCartModifier } from '../../types'

const props = defineProps<{
  open: boolean
  item: PosCatalogItem | null
  initialModifiers?: SelectedCartModifier[]
  initialNotes?: string
  initialQuantity?: number
  editingLineKey?: string | null
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (
    e: 'confirm',
    payload: {
      item: PosCatalogItem
      modifiers: SelectedCartModifier[]
      notes: string
      quantity: number
      editingLineKey: string | null
    },
  ): void
}>()

const selectedByGroup = ref<Record<number, number[]>>({})
const itemNotes = ref('')
const quantity = ref(1)

const groups = computed<PosModifierGroup[]>(() => props.item?.modifier_groups ?? [])
const baseUnit = computed(() => props.item?.units?.[0] ?? null)
const basePrice = computed(() => Number(baseUnit.value?.resolved_price ?? 0))

function initSelections() {
  const map: Record<number, number[]> = {}
  const presetIds = new Set((props.initialModifiers ?? []).map((m) => m.modifier_option_id))

  for (const group of groups.value) {
    if (props.editingLineKey) {
      map[group.id] = group.options
        .filter((opt) => presetIds.has(opt.id))
        .map((opt) => opt.id)
    } else {
      const defaults = group.options.filter((opt) => opt.is_default).map((opt) => opt.id)
      if (defaults.length > 0) {
        map[group.id] = group.selection_type === 'single' ? [defaults[0]!] : defaults
      } else if (group.is_required && group.selection_type === 'single' && group.options.length > 0) {
        map[group.id] = [group.options[0]!.id]
      } else {
        map[group.id] = []
      }
    }
  }

  selectedByGroup.value = map
  itemNotes.value = props.initialNotes ?? ''
  quantity.value = Math.max(1, Number(props.initialQuantity ?? 1))
}

watch(
  () => [props.open, props.item?.product_variant_id, props.editingLineKey],
  ([isOpen]) => {
    if (isOpen && props.item) {
      initSelections()
    }
  },
  { immediate: true },
)

function isOptionSelected(groupId: number, optionId: number): boolean {
  return (selectedByGroup.value[groupId] ?? []).includes(optionId)
}

function toggleOption(group: PosModifierGroup, option: PosModifierOption) {
  const current = selectedByGroup.value[group.id] ?? []
  if (group.selection_type === 'single') {
    if (current.includes(option.id) && !group.is_required) {
      selectedByGroup.value = { ...selectedByGroup.value, [group.id]: [] }
    } else {
      selectedByGroup.value = { ...selectedByGroup.value, [group.id]: [option.id] }
    }
    return
  }

  if (current.includes(option.id)) {
    selectedByGroup.value = {
      ...selectedByGroup.value,
      [group.id]: current.filter((id) => id !== option.id),
    }
    return
  }

  if (group.max_select !== null && current.length >= group.max_select) {
    return
  }

  selectedByGroup.value = {
    ...selectedByGroup.value,
    [group.id]: [...current, option.id],
  }
}

function groupSelectionRuleLabel(group: PosModifierGroup): string {
  if (group.selection_type === 'single') {
    return group.is_required ? 'Wajib · Pilih 1' : 'Opsional · Pilih 1'
  }
  const parts: string[] = [group.is_required ? 'Wajib' : 'Opsional']
  if (group.min_select > 0 && group.max_select) {
    parts.push(`Pilih ${group.min_select}–${group.max_select}`)
  } else if (group.min_select > 0) {
    parts.push(`Min. ${group.min_select}`)
  } else if (group.max_select) {
    parts.push(`Maks. ${group.max_select}`)
  } else {
    parts.push('Pilih banyak')
  }
  return parts.join(' · ')
}

function isGroupValid(group: PosModifierGroup): boolean {
  const count = (selectedByGroup.value[group.id] ?? []).length
  const minReq = group.is_required ? Math.max(1, group.min_select) : group.min_select
  if (count < minReq) return false
  if (group.max_select !== null && count > group.max_select) return false
  return true
}

const isFormValid = computed(() => groups.value.every((g) => isGroupValid(g)))

const selectedModifiers = computed<SelectedCartModifier[]>(() => {
  const list: SelectedCartModifier[] = []
  for (const group of groups.value) {
    const pickedIds = selectedByGroup.value[group.id] ?? []
    for (const opt of group.options) {
      if (pickedIds.includes(opt.id)) {
        list.push({
          modifier_group_id: group.id,
          modifier_group_name: group.name,
          modifier_option_id: opt.id,
          modifier_option_name: opt.name,
          price_adjustment: Number(opt.price_adjustment || 0),
          quantity: 1,
        })
      }
    }
  }
  return list
})

const modifiersTotal = computed(() =>
  selectedModifiers.value.reduce((sum, m) => sum + m.price_adjustment * m.quantity, 0),
)

const lineTotalPreview = computed(() => (basePrice.value + modifiersTotal.value) * quantity.value)

function handleConfirm() {
  if (!props.item || !isFormValid.value) return
  emit('confirm', {
    item: props.item,
    modifiers: selectedModifiers.value,
    notes: itemNotes.value.trim(),
    quantity: quantity.value,
    editingLineKey: props.editingLineKey ?? null,
  })
  emit('update:open', false)
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-lg p-0 gap-0 overflow-hidden max-h-[90vh] flex flex-col">
      <!-- Header -->
      <DialogHeader class="px-5 pt-5 pb-4 pr-12 border-b bg-muted/20 shrink-0">
        <div class="flex items-start gap-3">
          <div
            v-if="item?.image_url"
            class="h-12 w-12 rounded-xl overflow-hidden border bg-muted shrink-0"
          >
            <img :src="item.image_url" :alt="item.product_name" class="h-full w-full object-cover" />
          </div>
          <div class="min-w-0 flex-1">
            <DialogTitle class="text-base font-semibold leading-snug truncate">
              {{ item?.product_name }}
            </DialogTitle>
            <DialogDescription class="mt-0.5 flex items-center gap-2 text-xs">
              <span v-if="item?.variant_name">{{ item.variant_name }}</span>
              <span v-if="item?.variant_name" class="text-border">•</span>
              <span class="font-semibold text-foreground tabular-nums">
                {{ formatRupiah(basePrice) }}
              </span>
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <!-- Scrollable Modifier Groups -->
      <div class="flex-1 overflow-y-auto px-5 py-4 space-y-5 min-h-0">
        <div v-for="group in groups" :key="group.id" class="space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <h4 class="text-sm font-semibold text-foreground">{{ group.name }}</h4>
              <Badge
                :variant="group.is_required ? 'default' : 'secondary'"
                class="h-5 px-1.5 text-[10px] font-medium"
                :class="
                  group.is_required && !isGroupValid(group)
                    ? 'bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-300'
                    : ''
                "
              >
                {{ groupSelectionRuleLabel(group) }}
              </Badge>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              v-for="opt in group.options"
              :key="opt.id"
              type="button"
              class="group relative flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all"
              :class="
                isOptionSelected(group.id, opt.id)
                  ? 'border-primary bg-primary/8 ring-1 ring-primary/25 shadow-2xs'
                  : 'border-border/80 bg-card hover:border-foreground/30 hover:bg-muted/40'
              "
              @click="toggleOption(group, opt)"
            >
              <div class="flex items-center gap-2.5 min-w-0">
                <span
                  class="flex h-4 w-4 shrink-0 items-center justify-center border transition-colors"
                  :class="[
                    group.selection_type === 'single' ? 'rounded-full' : 'rounded-md',
                    isOptionSelected(group.id, opt.id)
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-muted-foreground/40 bg-background',
                  ]"
                >
                  <Check v-if="isOptionSelected(group.id, opt.id)" class="h-3 w-3 stroke-[3]" />
                </span>
                <span class="text-xs font-medium text-foreground truncate">{{ opt.name }}</span>
              </div>
              <span
                class="text-[11px] font-medium tabular-nums shrink-0"
                :class="
                  opt.price_adjustment > 0
                    ? 'text-foreground'
                    : 'text-muted-foreground'
                "
              >
                {{ opt.price_adjustment > 0 ? `+${formatRupiah(opt.price_adjustment)}` : 'Gratis' }}
              </span>
            </button>
          </div>
        </div>

        <Separator />

        <!-- Catatan Item -->
        <div class="space-y-1.5">
          <label class="text-xs font-semibold text-foreground flex items-center gap-1.5">
            <StickyNote class="w-3.5 h-3.5 text-muted-foreground" />
            Catatan Tambahan (Opsional)
          </label>
          <Input
            v-model="itemNotes"
            type="text"
            maxlength="255"
            class="h-9 text-xs bg-background"
            placeholder="Contoh: es pisah, tidak pedas, jangan pakai sedotan..."
          />
        </div>
      </div>

      <!-- Sticky Footer -->
      <DialogFooter class="mx-0 mb-0 px-5 py-3.5 rounded-none border-t bg-muted/30 shrink-0 flex flex-row items-center justify-between gap-3">
        <div class="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="icon"
            class="h-9 w-9 rounded-lg"
            :disabled="quantity <= 1"
            @click="quantity = Math.max(1, quantity - 1)"
          >
            <Minus class="w-3.5 h-3.5" />
          </Button>
          <span class="w-9 text-center text-sm font-semibold tabular-nums">{{ quantity }}</span>
          <Button
            type="button"
            variant="outline"
            size="icon"
            class="h-9 w-9 rounded-lg"
            @click="quantity += 1"
          >
            <Plus class="w-3.5 h-3.5" />
          </Button>
        </div>

        <Button
          type="button"
          class="flex-1 h-10 font-semibold gap-2"
          :disabled="!isFormValid"
          @click="handleConfirm"
        >
          <span>{{ editingLineKey ? 'Simpan Perubahan' : 'Tambah ke Pesanan' }}</span>
          <span class="tabular-nums opacity-90">· {{ formatRupiah(lineTotalPreview) }}</span>
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
