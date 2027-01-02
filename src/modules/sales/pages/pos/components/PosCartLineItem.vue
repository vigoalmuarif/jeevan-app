<script setup lang="ts">
import { computed, ref } from 'vue'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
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
import type {
  SalesDiscount,
  SalesDiscountType,
  SalesTransactionAppliedDiscount,
} from '../../../types/sales.types'
import { formatRupiah } from '../../../utils/format'
import type { CartLine } from '../types'

const props = defineProps<{
  line: CartLine
  allowItemNotes?: boolean
  allowDecimalQty?: boolean
  isDineInTableContext: boolean
  hasKitchenDisplay?: boolean
  repricingPrices?: boolean
  availableStock: number | null
  isOverStock: boolean
  cartBaseQtyForVariant: number
  discountAmount: number
  promoDiscountAmount?: number
  linePromos?: SalesTransactionAppliedDiscount[]
  itemDiscountPresets?: SalesDiscount[]
  netTotal: number
}>()

const emit = defineEmits<{
  (e: 'adjust-qty', line: CartLine, delta: number): void
  (e: 'update-line-qty', key: string, quantity: number): void
  (e: 'update-line-discount-type', key: string, type: SalesDiscountType): void
  (e: 'update-line-discount-value', key: string, value: number): void
  (e: 'select-line-discount-preset', key: string, preset: SalesDiscount | null): void
  (e: 'update-line-notes', key: string, notes: string): void
  (e: 'edit-line-modifiers', line: CartLine): void
  (e: 'edit-line-bundle', line: CartLine): void
  (e: 'change-unit', line: CartLine, unitId: number): void
  (e: 'remove-line', key: string): void
  (e: 'cycle-line-course', key: string): void
  (e: 'toggle-line-hold', key: string): void
  (e: 'toggle-line-send-to-kitchen', key: string): void
}>()

const editPopoverOpen = ref(false)

const hasModifiersAvailable = computed(
  () => Boolean(props.line.available_modifier_groups && props.line.available_modifier_groups.length > 0),
)

const isConfigurableBundle = computed(
  () => props.line.bundle_type === 'configurable' || props.line.available_bundle?.bundle_type === 'configurable',
)

const bundleSummary = computed(() => {
  const sels = props.line.bundle_selections ?? []
  if (sels.length === 0) return ''
  const counts = new Map<string, { label: string; qty: number }>()
  for (const s of sels) {
    const key = `${s.product_bundle_item_id}-${s.product_name}`
    const prev = counts.get(key)
    if (prev) {
      prev.qty = Number((prev.qty + s.quantity).toFixed(4))
    } else {
      counts.set(key, { label: s.product_name, qty: s.quantity })
    }
  }
  return Array.from(counts.values())
    .map((c) => `${c.qty}× ${c.label}`)
    .join(', ')
})

const isUnsentDineIn = computed(
  () => props.isDineInTableContext && Number(props.line.sent_to_kitchen_qty ?? 0) === 0,
)

const isSendToKitchen = computed(() => props.line.send_to_kitchen !== false)

const canToggleSendToKitchen = computed(
  () => Boolean(props.hasKitchenDisplay) && Number(props.line.sent_to_kitchen_qty ?? 0) === 0,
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
  || (props.line.course_number ?? 1) > 1
  || (Boolean(props.hasKitchenDisplay) && !isSendToKitchen.value),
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
    && props.line.pricing_source !== 'default_price'
    && props.line.pricing_source !== 'held',
  ),
)

const originalSubtotal = computed(() => {
  const effective = Number(props.line.unit_price || 0) + Number(props.line.modifiers_total || 0)
  return Math.round(((Number(props.line.quantity || 0) * effective) + Number.EPSILON) * 100) / 100
})

const totalLineSaving = computed(() =>
  Math.round(((Number(props.discountAmount || 0) + Number(props.promoDiscountAmount || 0)) + Number.EPSILON) * 100) / 100,
)

function formatPercent(val: number): string {
  return `${Number(Number(val || 0).toFixed(2))}%`
}

const savingBadgeText = computed(() => {
  const promo = Number(props.promoDiscountAmount || 0)
  const manual = Number(props.discountAmount || 0)
  const promos = props.linePromos ?? []

  let promoPrefix = ''
  if (promo > 0) {
    if (promos.length > 1) {
      promoPrefix = `${promos.length} Promo`
    } else if (promos.length === 1) {
      const p = promos[0]!
      const labelKind = p.source_type === 'voucher' ? 'Voucher' : 'Promo'
      const pType = typeof p.metadata?.promo_type === 'string' ? p.metadata.promo_type : ''
      if (pType === 'mix_match') {
        promoPrefix = 'Paket'
      } else if (pType === 'bxgy') {
        const buyQty = Number(p.metadata?.buy_qty ?? 0)
        const getQty = Number(p.metadata?.get_qty ?? 0)
        if (Number(p.discount_value || 0) >= 100 && buyQty > 0 && getQty > 0) {
          promoPrefix = `Beli ${buyQty}+${getQty}`
        } else {
          promoPrefix = `${labelKind} ${formatPercent(Number(p.discount_value || 0))}`
        }
      } else if (p.discount_type === 'percentage' && Number(p.discount_value || 0) > 0) {
        promoPrefix = `${labelKind} ${formatPercent(Number(p.discount_value))}`
      } else {
        promoPrefix = labelKind
      }
    } else {
      promoPrefix = 'Promo'
    }
  }

  let manualPrefix = ''
  if (manual > 0) {
    if (props.line.discount_type === 'percentage' && Number(props.line.discount_value || 0) > 0) {
      manualPrefix = `Diskon ${formatPercent(Number(props.line.discount_value))}`
    } else {
      manualPrefix = 'Diskon'
    }
  }

  if (promoPrefix && manualPrefix) {
    const manualShort =
      props.line.discount_type === 'percentage' && Number(props.line.discount_value || 0) > 0
        ? formatPercent(Number(props.line.discount_value))
        : 'Diskon'
    return `${promoPrefix} + ${manualShort} -${formatRupiah(totalLineSaving.value)}`
  }
  if (promoPrefix) return `${promoPrefix} -${formatRupiah(promo)}`
  if (manualPrefix) return `${manualPrefix} -${formatRupiah(manual)}`
  return ''
})

const savingBadgeTitle = computed(() => {
  const parts: string[] = []
  const promos = props.linePromos ?? []
  if (promos.length > 0) {
    for (const p of promos) {
      parts.push(`${p.name}: -${formatRupiah(Number(p.discount_amount || 0))}`)
    }
  } else if (Number(props.promoDiscountAmount || 0) > 0) {
    parts.push(`Promo otomatis: -${formatRupiah(Number(props.promoDiscountAmount || 0))}`)
  }
  const manual = Number(props.discountAmount || 0)
  if (manual > 0) parts.push(`Diskon item: -${formatRupiah(manual)}`)
  return parts.join(' · ')
})

function handleOpenModifiers() {
  editPopoverOpen.value = false
  emit('edit-line-modifiers', props.line)
}

function handleOpenBundleEditor() {
  editPopoverOpen.value = false
  emit('edit-line-bundle', props.line)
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
        'flex flex-col gap-1 px-3 py-1.5 border-b border-border/50 last:border-b-0 transition-colors',
        isOverStock ? 'bg-warning/10' : 'hover:bg-muted/35',
      )
    "
  >
    <!-- Row 1: Name + Variant + Status Badges & Strikethrough/Net Line Total -->
    <div class="flex items-baseline justify-between gap-2">
      <button
        type="button"
        class="flex items-baseline gap-1 min-w-0 flex-1 text-left group"
        title="Klik untuk ubah detail item"
        @click="editPopoverOpen = true"
      >
        <span class="font-medium text-[13px] leading-snug truncate text-foreground group-hover:text-primary transition-colors">
          {{ line.product_name }}
        </span>
        <span
          v-if="line.variant_name"
          class="text-[11px] font-normal text-muted-foreground truncate shrink min-w-0"
        >
          · {{ line.variant_name }}
        </span>

        <Badge
          v-if="(line.sent_to_kitchen_qty ?? 0) > 0"
          variant="outline"
          class="h-4 px-1 text-[9px] font-semibold shrink-0 gap-0.5 self-center border-success/40 bg-success/10 text-success"
          title="Sudah dikirim ke dapur (KDS)"
        >
          <ChefHat class="size-2.5" />
          <span v-if="line.quantity > (line.sent_to_kitchen_qty ?? 0)">
            {{ line.sent_to_kitchen_qty }}+{{ Number((line.quantity - (line.sent_to_kitchen_qty ?? 0)).toFixed(2)) }}
          </span>
          <span v-else>Dapur</span>
        </Badge>

        <Badge
          v-if="hasKitchenDisplay && !isSendToKitchen && Number(line.sent_to_kitchen_qty ?? 0) === 0"
          variant="outline"
          class="h-4 px-1 text-[9px] font-medium shrink-0 self-center border-border/70 bg-muted/40 text-muted-foreground"
          title="Item ini tidak dikirim ke layar dapur (KDS)"
        >
          Non-KDS
        </Badge>

        <Badge
          v-if="isDineInTableContext && isSendToKitchen && (line.course_number ?? 1) > 1"
          variant="secondary"
          class="h-4 px-1 text-[9px] font-semibold shrink-0 self-center"
        >
          C{{ line.course_number }}
        </Badge>

        <Badge
          v-if="isDineInTableContext && isSendToKitchen && line.is_held_for_kitchen"
          variant="outline"
          class="h-4 px-1 text-[9px] font-semibold shrink-0 self-center border-warning/40 bg-warning/10 text-warning"
        >
          Hold
        </Badge>
      </button>

      <div class="flex items-baseline gap-1.5 shrink-0 tabular-nums">
        <span
          v-if="totalLineSaving > 0 && !repricingPrices"
          class="text-[10px] text-muted-foreground/70 line-through leading-none"
        >
          {{ formatRupiah(originalSubtotal) }}
        </span>
        <Skeleton v-if="repricingPrices" class="h-4 w-16" />
        <span v-else class="text-[13px] font-semibold text-foreground leading-snug">
          {{ formatRupiah(netTotal) }}
        </span>
      </div>
    </div>

    <!-- Bundle Contents Summary (Fixed & Configurable) -->
    <div v-if="bundleSummary" class="flex items-center justify-between gap-1.5 text-[11px] leading-tight text-muted-foreground">
      <button
        type="button"
        class="text-left truncate flex-1 hover:text-foreground transition-colors"
        :title="`Isi paket: ${bundleSummary}`"
        @click="isConfigurableBundle ? handleOpenBundleEditor() : (editPopoverOpen = true)"
      >
        Isi: {{ bundleSummary }}
      </button>
      <button
        v-if="isConfigurableBundle"
        type="button"
        class="text-[10px] font-medium text-primary hover:underline shrink-0"
        @click="handleOpenBundleEditor"
      >
        Ubah
      </button>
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

    <!-- Row 2: Compact Controls (Left) + Saving Pill & Quick-Edit (Right) -->
    <div class="flex items-center justify-between gap-1.5">
      <div class="flex items-center gap-1.5 min-w-0 flex-1">
        <!-- Unified Pill Stepper -->
        <div class="inline-flex items-center rounded-lg border border-border/80 bg-background h-6.5 shrink-0 overflow-hidden">
          <button
            type="button"
            :class="
              cn(
                'flex items-center justify-center w-6 h-full text-muted-foreground transition-colors',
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
            class="w-8 h-full bg-transparent text-center text-xs font-semibold text-foreground tabular-nums focus:outline-none focus:bg-muted/40 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            @input="handleQtyInput"
            @blur="handleQtyBlur"
          />
          <button
            type="button"
            class="flex items-center justify-center w-6 h-full text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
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
          <SelectTrigger class="data-[size=default]:h-6.5 h-6.5 w-auto min-w-[60px] max-w-[84px] text-[11px] px-1.5 bg-background">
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

        <!-- Clean Unit Price (no redundant unit label when selector is shown) -->
        <div class="flex items-center gap-1 min-w-0 flex-1 text-[11px] text-muted-foreground">
          <span class="truncate tabular-nums">
            <template v-if="line.available_units.length > 1">@{{ formatRupiah(line.unit_price) }}</template>
            <template v-else>{{ formatRupiah(line.unit_price) }}/{{ line.unit_name }}</template>
          </span>
          <span
            v-if="hasCustomPricing"
            class="text-[10px] font-medium text-primary/80 shrink-0"
            title="Menggunakan harga khusus (grosir / cabang / daftar harga)"
          >
            · Khusus
          </span>
        </div>
      </div>

      <!-- Saving Badge + Quick-Edit Popover Trigger -->
      <div class="flex items-center gap-1 shrink-0">
        <Badge
          v-if="savingBadgeText"
          variant="outline"
          class="h-5 px-1.5 text-[10px] font-medium shrink-0 border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 tabular-nums"
          :title="savingBadgeTitle"
        >
          {{ savingBadgeText }}
        </Badge>

        <Popover v-model:open="editPopoverOpen">
          <PopoverTrigger as-child>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              class="relative size-6 shrink-0 text-muted-foreground hover:text-foreground"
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
            v-if="isConfigurableBundle"
            type="button"
            variant="outline"
            size="sm"
            class="w-full justify-between"
            @click="handleOpenBundleEditor"
          >
            <span class="flex items-center gap-1.5 truncate">
              <SlidersHorizontal class="size-3.5 text-muted-foreground" />
              <span>Ubah Isi Paket Combo</span>
            </span>
            <ChevronRight class="size-3.5 text-muted-foreground shrink-0" />
          </Button>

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

            <Field class="gap-1.5">
              <div class="flex items-center justify-between">
                <FieldLabel class="text-[11px]">Diskon Item</FieldLabel>
                <button
                  v-if="line.sales_discount_id || line.discount_type !== 'none'"
                  type="button"
                  class="text-[10px] text-muted-foreground hover:text-destructive"
                  @click="emit('select-line-discount-preset', line.key, null)"
                >
                  Reset
                </button>
              </div>
              <div v-if="itemDiscountPresets && itemDiscountPresets.length > 0" class="flex flex-wrap gap-1">
                <button
                  v-for="preset in itemDiscountPresets"
                  :key="preset.id"
                  type="button"
                  :class="
                    cn(
                      'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] transition-colors',
                      line.sales_discount_id === preset.id
                        ? 'border-primary bg-primary/10 text-primary font-semibold'
                        : 'border-border bg-background hover:bg-muted/60 text-foreground',
                    )
                  "
                  @click="emit('select-line-discount-preset', line.key, preset)"
                >
                  <span class="truncate max-w-[100px]">{{ preset.name }}</span>
                  <span class="tabular-nums opacity-80">
                    ({{ preset.discount_type === 'percentage' ? `${preset.discount_value}%` : formatRupiah(preset.discount_value) }})
                  </span>
                </button>
              </div>
              <div class="flex items-center gap-1.5">
                <Select
                  :model-value="line.sales_discount_id ? 'none' : line.discount_type"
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

            <div
              v-if="canToggleSendToKitchen"
              class="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/25 px-2.5 py-2"
            >
              <div class="flex flex-col gap-0.5 min-w-0">
                <span class="text-[11px] font-medium text-foreground leading-none">
                  Kirim ke Dapur (KDS)
                </span>
                <span class="text-[10px] text-muted-foreground leading-tight">
                  Matikan untuk item non-dapur
                </span>
              </div>
              <Switch
                :model-value="isSendToKitchen"
                @update:model-value="emit('toggle-line-send-to-kitchen', line.key)"
              />
            </div>

            <Field v-if="isUnsentDineIn && isSendToKitchen" class="gap-1">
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
