<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@/components/ui/number-field'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  Add01Icon,
  CheckmarkCircle02Icon,
  MinusSignIcon,
  PackageIcon,
} from '@hugeicons/core-free-icons'
import type { PosBundleComponentItem, PosBundleGroup, PosCatalogItem } from '../../../../types/sales.types'
import { formatRupiah } from '../../../../utils/format'
import type { SelectedBundleComponent } from '../../types'

const props = defineProps<{
  open: boolean
  item: PosCatalogItem | null
  initialSelections?: SelectedBundleComponent[]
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
      selections: SelectedBundleComponent[]
      unitPrice: number
      notes: string
      quantity: number
      editingLineKey: string | null
    },
  ): void
}>()

// Map: groupId -> array of picked option IDs (duplicates allowed when max_select > 1)
const pickedByGroup = ref<Record<number, number[]>>({})
const quantity = ref(1)
const notes = ref('')

const bundle = computed(() => props.item?.bundle ?? null)
const groups = computed<PosBundleGroup[]>(() => bundle.value?.groups ?? [])

function isOptionUnavailable(opt: PosBundleComponentItem): boolean {
  if (opt.is_sold_out) return true
  if (opt.track_stock && opt.on_hand_stock < opt.quantity * opt.conversion_value) return true
  return false
}

function initSelections() {
  quantity.value = Math.max(1, props.initialQuantity ?? 1)
  notes.value = props.initialNotes ?? ''
  const next: Record<number, number[]> = {}

  if (props.initialSelections && props.initialSelections.length > 0) {
    for (const sel of props.initialSelections) {
      if (sel.product_bundle_group_id === null) continue
      const gId = sel.product_bundle_group_id
      if (!next[gId]) next[gId] = []
      next[gId]!.push(sel.product_bundle_item_id)
    }
  } else {
    for (const grp of groups.value) {
      const availableOpts = grp.options.filter((o) => !isOptionUnavailable(o))
      const defaults = availableOpts.filter((o) => o.is_default)
      const autoPick = defaults.length > 0 ? defaults : availableOpts
      next[grp.id] = autoPick.slice(0, Math.min(grp.min_select, grp.max_select)).map((o) => o.id)
    }
  }

  pickedByGroup.value = next
}

watch(
  () => [props.open, props.item?.product_variant_id] as const,
  ([isOpen]) => {
    if (isOpen) {
      initSelections()
    }
  },
  { immediate: true },
)

function getGroupPicked(groupId: number): number[] {
  return pickedByGroup.value[groupId] ?? []
}

function getOptionCount(groupId: number, optionId: number): number {
  return getGroupPicked(groupId).filter((id) => id === optionId).length
}

function handleSelectOption(grp: PosBundleGroup, opt: PosBundleComponentItem) {
  if (isOptionUnavailable(opt)) return
  const current = [...getGroupPicked(grp.id)]

  if (grp.max_select === 1) {
    if (current[0] === opt.id && grp.min_select === 0) {
      pickedByGroup.value = { ...pickedByGroup.value, [grp.id]: [] }
    } else {
      pickedByGroup.value = { ...pickedByGroup.value, [grp.id]: [opt.id] }
    }
    return
  }

  if (current.length >= grp.max_select) {
    return
  }
  current.push(opt.id)
  pickedByGroup.value = { ...pickedByGroup.value, [grp.id]: current }
}

function handleDecrementOption(grp: PosBundleGroup, opt: PosBundleComponentItem) {
  const current = [...getGroupPicked(grp.id)]
  const idx = current.lastIndexOf(opt.id)
  if (idx === -1) return
  current.splice(idx, 1)
  pickedByGroup.value = { ...pickedByGroup.value, [grp.id]: current }
}

const resolvedSelections = computed<SelectedBundleComponent[]>(() => {
  const list: SelectedBundleComponent[] = []
  for (const grp of groups.value) {
    const pickedIds = getGroupPicked(grp.id)
    for (const optId of pickedIds) {
      const opt = grp.options.find((o) => o.id === optId)
      if (!opt) continue
      list.push({
        product_bundle_group_id: grp.id,
        product_bundle_item_id: opt.id,
        group_name: grp.name,
        product_name: opt.product_name,
        variant_name: opt.variant_name,
        unit_name: opt.unit_name,
        quantity: opt.quantity,
        upcharge_amount: opt.upcharge_amount,
        resolved_price: opt.resolved_price,
      })
    }
  }
  return list
})

const validationErrors = computed<string[]>(() => {
  const errs: string[] = []
  for (const grp of groups.value) {
    const count = getGroupPicked(grp.id).length
    if (count < grp.min_select) {
      errs.push(`Grup "${grp.name}" wajib memilih minimal ${grp.min_select} opsi.`)
    } else if (count > grp.max_select) {
      errs.push(`Grup "${grp.name}" maksimal ${grp.max_select} opsi.`)
    }
  }
  return errs
})

const canConfirm = computed(() => Boolean(props.item && bundle.value && validationErrors.value.length === 0))

const computedUnitPrice = computed(() => {
  if (!props.item || !bundle.value) return 0
  const upcharges = resolvedSelections.value.reduce((s, sel) => s + Number(sel.upcharge_amount || 0), 0)

  if (bundle.value.pricing_mode === 'sum_minus_discount') {
    const compSum = resolvedSelections.value.reduce(
      (s, sel) => s + Number(sel.resolved_price || 0) * Number(sel.quantity || 1),
      0,
    )
    let disc = 0
    if (bundle.value.discount_type === 'percentage') {
      disc = Math.round(Math.min(compSum, compSum * (Math.min(bundle.value.discount_value, 100) / 100)) * 100) / 100
    } else if (bundle.value.discount_type === 'fixed') {
      disc = Math.min(compSum, bundle.value.discount_value)
    }
    return Math.round((Math.max(0, compSum - disc) + upcharges + Number.EPSILON) * 100) / 100
  }

  const basePrice = props.item.units[0]?.default_price ?? props.item.units[0]?.resolved_price ?? 0
  return Math.round((basePrice + upcharges + Number.EPSILON) * 100) / 100
})

const totalPreview = computed(() =>
  Math.round((computedUnitPrice.value * Math.max(1, quantity.value) + Number.EPSILON) * 100) / 100,
)

function handleConfirm() {
  if (!props.item || !canConfirm.value) return
  emit('confirm', {
    item: props.item,
    selections: resolvedSelections.value,
    unitPrice: computedUnitPrice.value,
    notes: notes.value.trim(),
    quantity: Math.max(1, quantity.value),
    editingLineKey: props.editingLineKey ?? null,
  })
  emit('update:open', false)
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-xl p-0 gap-0 overflow-hidden flex flex-col max-h-[88vh]">
      <DialogHeader class="px-5 py-4 pr-10 border-b bg-muted/20 shrink-0">
        <DialogTitle class="text-base font-semibold flex items-center gap-2">
          <HugeiconsIcon :icon="PackageIcon" :size="18" class="text-primary shrink-0" />
          <span class="truncate">{{ item?.product_name || 'Pilih Isi Paket' }}</span>
        </DialogTitle>
        <DialogDescription class="text-xs text-muted-foreground">
          Pilih isi paket combo sesuai ketentuan setiap grup.
        </DialogDescription>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto min-h-0 px-5 py-4 space-y-5">
        <div v-for="grp in groups" :key="grp.id" class="space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <h4 class="text-sm font-semibold text-foreground">{{ grp.name }}</h4>
            <Badge
              :variant="getGroupPicked(grp.id).length >= grp.min_select ? 'default' : 'outline'"
              class="text-[11px] tabular-nums"
            >
              {{ getGroupPicked(grp.id).length }} /
              {{ grp.min_select === grp.max_select ? `Pilih ${grp.min_select}` : `${grp.min_select}–${grp.max_select}` }}
            </Badge>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div
              v-for="opt in grp.options"
              :key="opt.id"
              class="rounded-xl border p-2.5 transition-all flex items-center justify-between gap-2"
              :class="[
                isOptionUnavailable(opt)
                  ? 'opacity-55 bg-muted/30 cursor-not-allowed border-border/60'
                  : getOptionCount(grp.id, opt.id) > 0
                    ? 'border-primary bg-primary/[0.06] ring-1 ring-primary/30 cursor-pointer'
                    : 'border-border/80 bg-card hover:border-primary/40 cursor-pointer',
              ]"
              @click="handleSelectOption(grp, opt)"
            >
              <div class="min-w-0 flex-1">
                <p class="text-xs font-semibold text-foreground truncate">
                  {{ opt.quantity > 1 ? `${opt.quantity}× ` : '' }}{{ opt.product_name }}
                </p>
                <p class="text-[11px] text-muted-foreground truncate">
                  <span v-if="opt.variant_name">{{ opt.variant_name }} · </span>
                  <span>{{ opt.unit_name }}</span>
                  <template v-if="opt.track_stock">
                    · <span class="tabular-nums">Stok {{ opt.on_hand_stock }}</span>
                  </template>
                </p>
                <div class="flex items-center gap-1.5 mt-1">
                  <Badge v-if="opt.is_sold_out" variant="destructive" class="h-4 px-1.5 text-[10px]">
                    Habis (86)
                  </Badge>
                  <Badge
                    v-else-if="opt.track_stock && opt.on_hand_stock < opt.quantity * opt.conversion_value"
                    variant="destructive"
                    class="h-4 px-1.5 text-[10px]"
                  >
                    Stok Habis
                  </Badge>
                  <span
                    v-if="opt.upcharge_amount > 0"
                    class="text-[11px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums"
                  >
                    +{{ formatRupiah(opt.upcharge_amount) }}
                  </span>
                </div>
              </div>

              <!-- Selection indicator / multi stepper -->
              <div v-if="!isOptionUnavailable(opt)" class="shrink-0">
                <template v-if="grp.max_select === 1">
                  <HugeiconsIcon
                    v-if="getOptionCount(grp.id, opt.id) > 0"
                    :icon="CheckmarkCircle02Icon"
                    :size="20"
                    class="text-primary"
                  />
                  <span v-else class="inline-block size-4 rounded-full border-2 border-muted-foreground/40" />
                </template>
                <template v-else>
                  <div class="flex items-center gap-1" @click.stop>
                    <Button
                      v-if="getOptionCount(grp.id, opt.id) > 0"
                      type="button"
                      variant="outline"
                      size="icon"
                      class="h-6 w-6"
                      @click="handleDecrementOption(grp, opt)"
                    >
                      <HugeiconsIcon :icon="MinusSignIcon" :size="12" />
                    </Button>
                    <span
                      v-if="getOptionCount(grp.id, opt.id) > 0"
                      class="w-5 text-center text-xs font-bold tabular-nums"
                    >
                      {{ getOptionCount(grp.id, opt.id) }}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      class="h-6 w-6"
                      :disabled="getGroupPicked(grp.id).length >= grp.max_select"
                      @click="handleSelectOption(grp, opt)"
                    >
                      <HugeiconsIcon :icon="Add01Icon" :size="12" />
                    </Button>
                  </div>
                </template>
              </div>
            </div>
          </div>
        </div>

        <!-- Qty & Notes -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t">
          <div class="space-y-1">
            <Label class="text-xs">Jumlah Paket</Label>
            <NumberField v-model="quantity" :min="1" :max="999" :step="1">
              <NumberFieldContent>
                <NumberFieldDecrement />
                <NumberFieldInput class="h-9 text-sm tabular-nums" />
                <NumberFieldIncrement />
              </NumberFieldContent>
            </NumberField>
          </div>
          <div class="sm:col-span-2 space-y-1">
            <Label class="text-xs">Catatan Paket (Opsional)</Label>
            <Input v-model="notes" placeholder="Mis. bungkus terpisah, less ice..." class="h-9 text-xs" />
          </div>
        </div>

        <p v-if="validationErrors.length > 0" class="text-xs text-destructive">
          {{ validationErrors[0] }}
        </p>
      </div>

      <!-- Footer -->
      <div class="px-5 py-3.5 border-t bg-muted/25 flex items-center justify-between gap-3 shrink-0">
        <div>
          <p class="text-[11px] text-muted-foreground">Total Harga Paket</p>
          <p class="text-base font-bold text-foreground tabular-nums">{{ formatRupiah(totalPreview) }}</p>
        </div>
        <div class="flex items-center gap-2">
          <Button type="button" variant="outline" class="h-9" @click="emit('update:open', false)">
            Batal
          </Button>
          <Button type="button" class="h-9" :disabled="!canConfirm" @click="handleConfirm">
            {{ editingLineKey ? 'Simpan Pilihan' : 'Tambahkan ke Keranjang' }}
          </Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
