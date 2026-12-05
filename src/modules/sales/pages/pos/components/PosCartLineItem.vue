<script setup lang="ts">
import { computed, ref } from 'vue'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  AlertCircle,
  ChefHat,
  ChevronRight,
  Minus,
  PauseCircle,
  Plus,
  SlidersHorizontal,
  Trash2,
} from '@lucide/vue'
import type { SalesDiscountType } from '../../../types/sales.types'
import { formatRupiah } from '../../../utils/format'
import type { CartLine } from '../types'

const props = defineProps<{
  line: CartLine
  allowItemNotes?: boolean
  allowDecimalQty?: boolean
  isDineInTableContext: boolean
  repricingPrices?: boolean
  availableStock: number | null
  isOverStock: boolean
  cartBaseQtyForVariant: number
  discountAmount: number
  netTotal: number
}>()

const emit = defineEmits<{
  (e: 'adjust-qty', line: CartLine, delta: number): void
  (e: 'update-line-qty', key: string, quantity: number): void
  (e: 'update-line-discount-type', key: string, type: SalesDiscountType): void
  (e: 'update-line-discount-value', key: string, value: number): void
  (e: 'update-line-notes', key: string, notes: string): void
  (e: 'edit-line-modifiers', line: CartLine): void
  (e: 'change-unit', line: CartLine, unitId: number): void
  (e: 'remove-line', key: string): void
  (e: 'cycle-line-course', key: string): void
  (e: 'toggle-line-hold', key: string): void
}>()

const editPopoverOpen = ref(false)

const hasModifiersAvailable = computed(
  () => Boolean(props.line.available_modifier_groups && props.line.available_modifier_groups.length > 0),
)

const isUnsentDineIn = computed(
  () => props.isDineInTableContext && Number(props.line.sent_to_kitchen_qty ?? 0) === 0,
)

const courseLabel = computed(() => {
  const c = props.line.course_number ?? 1
  if (c === 2) return 'C2 · Utama'
  if (c === 3) return 'C3 · Penutup'
  return 'C1 · Pembuka'
})

const hasActiveExtras = computed(() =>
  props.discountAmount > 0
  || props.line.notes.trim().length > 0
  || Boolean(props.line.is_held_for_kitchen)
  || (props.line.course_number ?? 1) > 1,
)

const metadataSummary = computed(() => {
  const parts: string[] = []
  if (props.line.modifiers && props.line.modifiers.length > 0) {
    const modText = props.line.modifiers
      .map((m) =>
        m.price_adjustment > 0
          ? `${m.modifier_option_name} (+${formatRupiah(m.price_adjustment)})`
          : m.modifier_option_name,
      )
      .join(', ')
    parts.push(`+ ${modText}`)
  }
  if (props.line.notes.trim().length > 0) {
    parts.push(`* ${props.line.notes.trim()}`)
  }
  return parts.join(' · ')
})

const hasCustomPricing = computed(
  () => Boolean(
    props.line.pricing_source
    && props.line.pricing_source !== 'default'
    && props.line.pricing_source !== 'held',
  ),
)

function handleOpenModifiers() {
  editPopoverOpen.value = false
  emit('edit-line-modifiers', props.line)
}

function handleRemoveLine() {
  editPopoverOpen.value = false
  emit('remove-line', props.line.key)
}

function handleQtyInput(event: Event) {
  const el = event.target as HTMLInputElement | null
  const val = el?.value ?? ''
  if (val !== '' && Number(val) > 0) {
    emit('update-line-qty', props.line.key, Number(val))
  }
}

function handleQtyBlur(event: FocusEvent) {
  const el = event.target as HTMLInputElement | null
  const v = Number(el?.value)
  if (!Number.isFinite(v) || v <= 0) {
    if (el) el.value = '1'
    emit('update-line-qty', props.line.key, 1)
  }
}
</script>

<template>
  <div
    :class="
      cn(
        'flex flex-col gap-1 px-3 py-2 border-b border-border/50 last:border-b-0 transition-colors',
        isOverStock ? 'bg-warning/10' : 'hover:bg-muted/35',
      )
    "
  >
    <!-- Row 1: Name + Status Badges & Net Line Total -->
    <div class="flex items-start justify-between gap-2">
      <button
        type="button"
        class="flex items-center gap-1.5 min-w-0 flex-1 text-left group"
        title="Klik untuk ubah detail item"
        @click="editPopoverOpen = true"
      >
        <span class="font-medium text-[13px] leading-snug truncate text-foreground group-hover:text-primary transition-colors">
          {{ line.product_name }}
        </span>

        <Badge
          v-if="(line.sent_to_kitchen_qty ?? 0) > 0"
          variant="outline"
          class="h-4 px-1 text-[9px] font-semibold shrink-0 gap-0.5 border-success/40 bg-success/10 text-success"
          title="Sudah dikirim ke dapur (KDS)"
        >
          <ChefHat class="size-2.5" />
          <span v-if="line.quantity > (line.sent_to_kitchen_qty ?? 0)">
            {{ line.sent_to_kitchen_qty }}+{{ Number((line.quantity - (line.sent_to_kitchen_qty ?? 0)).toFixed(2)) }}
          </span>
          <span v-else>Dapur</span>
        </Badge>

        <Badge
          v-if="isDineInTableContext && (line.course_number ?? 1) > 1"
          variant="secondary"
          class="h-4 px-1 text-[9px] font-semibold shrink-0"
        >
          C{{ line.course_number }}
        </Badge>

        <Badge
          v-if="isDineInTableContext && line.is_held_for_kitchen"
          variant="outline"
          class="h-4 px-1 text-[9px] font-semibold shrink-0 border-warning/40 bg-warning/10 text-warning"
        >
          Hold
        </Badge>
      </button>

      <div class="flex items-baseline gap-1.5 shrink-0 tabular-nums">
        <span
          v-if="discountAmount > 0"
          class="text-[10px] font-medium text-success leading-none"
        >
          -{{ formatRupiah(discountAmount) }}
        </span>
        <Skeleton v-if="repricingPrices" class="h-4 w-16" />
        <span v-else class="text-[13px] font-semibold text-foreground leading-snug">
          {{ formatRupiah(netTotal) }}
        </span>
      </div>
    </div>

    <!-- Optional Compact Metadata Sub-Line (Modifiers + Notes) -->
    <button
      v-if="metadataSummary"
      type="button"
      class="text-left text-[11px] leading-tight text-muted-foreground hover:text-foreground truncate transition-colors"
      :title="metadataSummary"
      @click="hasModifiersAvailable && line.modifiers.length > 0 ? handleOpenModifiers() : (editPopoverOpen = true)"
    >
      {{ metadataSummary }}
    </button>

    <!-- Row 2: Compact Inline Stepper, Unit, Unit Price & Quick-Edit Popover -->
    <div class="flex items-center justify-between gap-2 pt-0.5">
      <div class="flex items-center gap-1.5 min-w-0 flex-1">
        <!-- Unified Pill Stepper -->
        <div class="inline-flex items-center rounded-lg border border-border/80 bg-background h-7 shrink-0 overflow-hidden">
          <button
            type="button"
            :class="
              cn(
                'flex items-center justify-center w-6.5 h-full text-muted-foreground transition-colors',
                line.quantity <= 1
                  ? 'hover:bg-destructive/10 hover:text-destructive'
                  : 'hover:bg-muted hover:text-foreground',
              )
            "
            :title="line.quantity <= 1 ? 'Hapus item' : 'Kurangi jumlah'"
            @click="emit('adjust-qty', line, -1)"
          >
            <Trash2 v-if="line.quantity <= 1" class="size-3" />
            <Minus v-else class="size-3" />
          </button>
          <input
            :value="line.quantity"
            type="number"
            :inputmode="allowDecimalQty ? 'decimal' : 'numeric'"
            :min="allowDecimalQty ? '0.01' : '1'"
            :step="allowDecimalQty ? 'any' : '1'"
            aria-label="Jumlah item"
            class="w-9 h-full bg-transparent text-center text-xs font-semibold text-foreground tabular-nums focus:outline-none focus:bg-muted/40 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            @input="handleQtyInput"
            @blur="handleQtyBlur"
          />
          <button
            type="button"
            class="flex items-center justify-center w-6.5 h-full text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            title="Tambah jumlah"
            @click="emit('adjust-qty', line, 1)"
          >
            <Plus class="size-3" />
          </button>
        </div>

        <!-- Multi-Unit Selector -->
        <Select
          v-if="line.available_units.length > 1"
          :model-value="String(line.product_variant_unit_id)"
          @update:model-value="(val) => emit('change-unit', line, Number(val))"
        >
          <SelectTrigger class="h-7 w-auto min-w-[64px] max-w-[88px] text-[11px] px-2 bg-background">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem
                v-for="u in line.available_units"
                :key="u.product_variant_unit_id"
                :value="String(u.product_variant_unit_id)"
              >
                {{ u.unit_name }}
              </SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>

        <!-- Variant & Unit Price -->
        <div class="flex items-center gap-1 min-w-0 flex-1 text-[11px] text-muted-foreground">
          <span class="truncate tabular-nums">
            <template v-if="line.variant_name">{{ line.variant_name }} · </template>{{ formatRupiah(line.unit_price) }}/{{ line.unit_name }}
          </span>
          <Badge
            v-if="hasCustomPricing"
            variant="secondary"
            class="h-4 px-1 text-[9px] font-medium shrink-0"
          >
            Khusus
          </Badge>
        </div>
      </div>

      <!-- Quick-Edit Popover Trigger -->
      <Popover v-model:open="editPopoverOpen">
        <PopoverTrigger as-child>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            class="relative shrink-0 text-muted-foreground hover:text-foreground"
            title="Opsi item (modifier, catatan, diskon, hapus)"
          >
            <SlidersHorizontal />
            <span
              v-if="hasActiveExtras"
              class="absolute top-0.5 right-0.5 size-1.5 rounded-full bg-primary"
            />
          </Button>
        </PopoverTrigger>
        <PopoverContent side="left" align="start" class="w-72 p-3 flex flex-col gap-3">
          <div class="flex flex-col gap-0.5 min-w-0">
            <p class="text-xs font-semibold text-foreground truncate">{{ line.product_name }}</p>
            <p class="text-[11px] text-muted-foreground truncate tabular-nums">
              <template v-if="line.variant_name">{{ line.variant_name }} · </template>{{ formatRupiah(line.unit_price) }}/{{ line.unit_name }}
            </p>
          </div>

          <Button
            v-if="hasModifiersAvailable"
            type="button"
            variant="outline"
            size="sm"
            class="w-full justify-between"
            @click="handleOpenModifiers"
          >
            <span class="flex items-center gap-1.5 truncate">
              <SlidersHorizontal class="size-3.5 text-muted-foreground" />
              <span>Ubah Topping / Modifier</span>
              <Badge v-if="line.modifiers.length > 0" variant="secondary" class="h-4 px-1 text-[10px]">
                {{ line.modifiers.length }}
              </Badge>
            </span>
            <ChevronRight class="size-3.5 text-muted-foreground shrink-0" />
          </Button>

          <FieldGroup class="gap-2.5">
            <Field v-if="allowItemNotes || line.notes.trim().length > 0" class="gap-1">
              <FieldLabel :for="`line-notes-${line.key}`" class="text-[11px]">
                Catatan Item
              </FieldLabel>
              <Input
                :id="`line-notes-${line.key}`"
                :model-value="line.notes"
                type="text"
                maxlength="255"
                class="h-8 text-xs"
                placeholder="Mis. less sugar, tanpa es, potong 2m..."
                @update:model-value="(val) => emit('update-line-notes', line.key, String(val ?? ''))"
              />
            </Field>

            <Field class="gap-1">
              <FieldLabel class="text-[11px]">Diskon Item</FieldLabel>
              <div class="flex items-center gap-1.5">
                <Select
                  :model-value="line.discount_type"
                  @update:model-value="(val) => emit('update-line-discount-type', line.key, String(val) as SalesDiscountType)"
                >
                  <SelectTrigger class="h-8 w-[116px] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="none">Tanpa Diskon</SelectItem>
                      <SelectItem value="fixed">Nominal (Rp)</SelectItem>
                      <SelectItem value="percentage">Persen (%)</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
                <Input
                  v-if="line.discount_type !== 'none'"
                  :model-value="line.discount_value"
                  type="number"
                  min="0"
                  :max="line.discount_type === 'percentage' ? 100 : undefined"
                  class="h-8 flex-1 text-xs tabular-nums"
                  :placeholder="line.discount_type === 'percentage' ? '0 - 100%' : 'Nominal Rp'"
                  @update:model-value="(val) => emit('update-line-discount-value', line.key, val === '' ? 0 : Math.max(0, Number(val) || 0))"
                />
              </div>
            </Field>

            <Field v-if="isUnsentDineIn" class="gap-1">
              <FieldLabel class="text-[11px]">Urutan Sajian & Dapur</FieldLabel>
              <div class="flex items-center gap-1.5">
                <Button
                  type="button"
                  :variant="(line.course_number ?? 1) > 1 ? 'secondary' : 'outline'"
                  size="sm"
                  class="flex-1 text-xs"
                  title="Klik untuk ganti urutan sajian (C1 → C2 → C3)"
                  @click="emit('cycle-line-course', line.key)"
                >
                  {{ courseLabel }}
                </Button>
                <Button
                  type="button"
                  :variant="line.is_held_for_kitchen ? 'secondary' : 'outline'"
                  size="sm"
                  :class="cn('flex-1 text-xs', line.is_held_for_kitchen && 'border-warning/40 bg-warning/15 text-warning')"
                  title="Tahan di dapur sampai tombol Fire diklik"
                  @click="emit('toggle-line-hold', line.key)"
                >
                  <PauseCircle data-icon="inline-start" />
                  <span>{{ line.is_held_for_kitchen ? 'Ditahan' : 'Tahan' }}</span>
                </Button>
              </div>
            </Field>
          </FieldGroup>

          <Separator />

          <Button
            type="button"
            variant="destructive"
            size="sm"
            class="w-full"
            @click="handleRemoveLine"
          >
            <Trash2 data-icon="inline-start" />
            <span>Hapus dari Keranjang</span>
          </Button>
        </PopoverContent>
      </Popover>
    </div>

    <!-- Over-Stock Warning -->
    <div
      v-if="isOverStock"
      class="flex items-center gap-1.5 rounded-md border border-warning/35 bg-warning/10 px-2 py-1 text-[11px] text-warning"
    >
      <AlertCircle class="size-3.5 shrink-0" />
      <span class="truncate">
        Stok kurang (tersedia {{ availableStock }}, butuh {{ cartBaseQtyForVariant }})
      </span>
    </div>
  </div>
</template>
