<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { cn } from '@/lib/utils'
import { toast } from 'vue-sonner'
import { normalizeError } from '@/lib/errors'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Spinner } from '@/components/ui/spinner'
import { Field, FieldLabel } from '@/components/ui/field'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@/components/ui/input-group'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import ServerComboBox from '@/components/server-combobox/ServerComboBox.vue'
import type { ComboboxFetcher } from '@/core/composables/useComboBox'
import {
  ChevronDown,
  ChevronUp,
  Copy,
  FlaskConical,
  Plus,
  StickyNote,
  Trash2,
} from '@lucide/vue'
import type {
  ProductVariantRecipeSummary,
  RecipeIngredientOption,
} from '@/core/types/product.types'
import { recipeService } from '../../services/recipe.service'

interface DraftIngredientLine {
  uid: number
  ingredient_variant_unit_id: number | null
  initialOption: Record<string, unknown> | null
  quantity: number
  waste_percent: number
  notes: string
}

const props = defineProps<{
  open: boolean
  variant: ProductVariantRecipeSummary | null
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'saved', recipe: ProductVariantRecipeSummary): void
  (e: 'deleted', variantId: number): void
}>()

const router = useRouter()

let nextUid = 1
const selectedVariant = ref<ProductVariantRecipeSummary | null>(null)
const selectedVariantId = ref<number | null>(null)

const yieldQty = ref<number>(1)
const notes = ref<string>('')
const notesOpen = ref<boolean>(false)
const isActive = ref<boolean>(true)
const includeAllProducts = ref<boolean>(false)
const lines = ref<DraftIngredientLine[]>([])

// Cache ingredient metadata by product_variant_unit_id so cost & unit suffix render instantly
const ingredientMetaById = ref<Record<number, RecipeIngredientOption>>({})
const rawMaterialsEmptyHint = ref(false)
const copyPopoverOpen = ref(false)
const copySourceVariantId = ref<number | null>(null)
const copyingRecipe = ref(false)
const saving = ref(false)
const deleting = ref(false)

const isCreatePickerMode = computed(() => props.variant === null)

function formatRupiah(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Math.round(value || 0))
}

function buildIngredientLabel(ing: {
  product_name: string
  variant_name?: string | null
  unit_name: string
  estimated_unit_cost?: number
}): string {
  const variantPart = ing.variant_name ? ` (${ing.variant_name})` : ''
  const costPart = ing.estimated_unit_cost && ing.estimated_unit_cost > 0
    ? ` · ${formatRupiah(ing.estimated_unit_cost)}/${ing.unit_name}`
    : ''
  return `${ing.product_name}${variantPart} · ${ing.unit_name}${costPart}`
}

const menuFetcher: ComboboxFetcher = async (search) => {
  const res = await recipeService.list({
    search: search.trim() || undefined,
    has_recipe: 'no',
    per_page: 20,
  })
  return res.data.map((m) => ({
    ...m,
    display_label: m.variant_name
      ? `${m.product_name} — ${m.variant_name} (${formatRupiah(m.selling_price)})`
      : `${m.product_name} (${formatRupiah(m.selling_price)})`,
  })) as unknown as Record<string, unknown>[]
}

const existingRecipeFetcher: ComboboxFetcher = async (search) => {
  const res = await recipeService.list({
    search: search.trim() || undefined,
    has_recipe: 'yes',
    per_page: 20,
  })
  return res.data
    .filter((m) => !selectedVariant.value || m.product_variant_id !== selectedVariant.value.product_variant_id)
    .map((m) => ({
      ...m,
      display_label: m.variant_name
        ? `${m.product_name} — ${m.variant_name} (${m.ingredient_count} bahan)`
        : `${m.product_name} (${m.ingredient_count} bahan)`,
    })) as unknown as Record<string, unknown>[]
}

async function handleCopyFromRecipe(opt: Record<string, unknown> | null) {
  if (!opt || copyingRecipe.value) return
  const sourceId = Number(opt.product_variant_id)
  if (!Number.isFinite(sourceId) || sourceId <= 0) return

  copyingRecipe.value = true
  try {
    const source = await recipeService.show(sourceId)
    const nextCache = { ...ingredientMetaById.value }
    const copiedLines: DraftIngredientLine[] = []

    for (const item of source.items) {
      if (selectedVariant.value && item.ingredient_variant_id === selectedVariant.value.product_variant_id) {
        continue
      }
      const cached: RecipeIngredientOption = {
        product_variant_unit_id: item.ingredient_variant_unit_id,
        product_variant_id: item.ingredient_variant_id,
        product_id: 0,
        product_name: item.ingredient_name,
        variant_name: item.ingredient_variant_name,
        product_type: 'raw_material',
        sku: item.sku,
        unit_name: item.unit_name,
        unit_code: null,
        conversion_value: item.conversion_value,
        is_base: true,
        estimated_unit_cost: item.unit_cost,
      }
      nextCache[item.ingredient_variant_unit_id] = cached
      copiedLines.push({
        uid: nextUid++,
        ingredient_variant_unit_id: item.ingredient_variant_unit_id,
        initialOption: {
          ...cached,
          display_label: buildIngredientLabel(cached),
        },
        quantity: Number(item.quantity),
        waste_percent: Number(item.waste_percent || 0),
        notes: item.notes ?? '',
      })
    }

    ingredientMetaById.value = nextCache
    if (copiedLines.length > 0) {
      lines.value = copiedLines
    }
    yieldQty.value = Number(source.yield_qty || 1)
    if (source.notes) {
      notes.value = source.notes
      notesOpen.value = true
    }

    copyPopoverOpen.value = false
    copySourceVariantId.value = null
    toast.success(`Komposisi disalin dari "${source.product_name}${source.variant_name ? ` — ${source.variant_name}` : ''}".`)
  } catch (err) {
    toast.error(normalizeError(err).message || 'Gagal menyalin resep.')
  } finally {
    copyingRecipe.value = false
  }
}

const ingredientFetcher: ComboboxFetcher = async (search) => {
  const list = await recipeService.listIngredients({
    search: search.trim() || undefined,
    include_all: includeAllProducts.value,
  })

  if (!search.trim() && !includeAllProducts.value) {
    rawMaterialsEmptyHint.value = list.length === 0
  }

  const nextCache = { ...ingredientMetaById.value }
  for (const ing of list) {
    nextCache[ing.product_variant_unit_id] = ing
  }
  ingredientMetaById.value = nextCache

  return list
    .filter((ing) => !selectedVariant.value || ing.product_variant_id !== selectedVariant.value.product_variant_id)
    .map((ing) => ({
      ...ing,
      display_label: buildIngredientLabel(ing),
    })) as unknown as Record<string, unknown>[]
}

function hydrateFromVariant(target: ProductVariantRecipeSummary | null) {
  selectedVariant.value = target
  selectedVariantId.value = target?.product_variant_id ?? null
  yieldQty.value = Number(target?.yield_qty || 1)
  notes.value = target?.notes ?? ''
  notesOpen.value = Boolean(target?.notes && target.notes.trim().length > 0)
  isActive.value = target?.has_recipe ? Boolean(target.is_active) : true

  if (target && target.items.length > 0) {
    const nextCache = { ...ingredientMetaById.value }
    lines.value = target.items.map((item) => {
      const cached: RecipeIngredientOption = {
        product_variant_unit_id: item.ingredient_variant_unit_id,
        product_variant_id: item.ingredient_variant_id,
        product_id: 0,
        product_name: item.ingredient_name,
        variant_name: item.ingredient_variant_name,
        product_type: 'raw_material',
        sku: item.sku,
        unit_name: item.unit_name,
        unit_code: null,
        conversion_value: item.conversion_value,
        is_base: true,
        estimated_unit_cost: item.unit_cost,
      }
      nextCache[item.ingredient_variant_unit_id] = cached

      return {
        uid: nextUid++,
        ingredient_variant_unit_id: item.ingredient_variant_unit_id,
        initialOption: {
          ...cached,
          display_label: buildIngredientLabel(cached),
        },
        quantity: Number(item.quantity),
        waste_percent: Number(item.waste_percent || 0),
        notes: item.notes ?? '',
      }
    })
    ingredientMetaById.value = nextCache
  } else {
    lines.value = [
      {
        uid: nextUid++,
        ingredient_variant_unit_id: null,
        initialOption: null,
        quantity: 1,
        waste_percent: 0,
        notes: '',
      },
    ]
  }
}

watch(
  () => [props.open, props.variant] as const,
  ([isOpen, target]) => {
    if (!isOpen) return
    rawMaterialsEmptyHint.value = false
    hydrateFromVariant(target)
  },
  { immediate: true },
)

function handleSelectMenu(opt: Record<string, unknown> | null) {
  if (!opt) {
    selectedVariant.value = null
    return
  }
  selectedVariant.value = opt as unknown as ProductVariantRecipeSummary
}

function handleSelectIngredient(row: DraftIngredientLine, opt: Record<string, unknown> | null) {
  if (!opt) {
    row.ingredient_variant_unit_id = null
    row.initialOption = null
    return
  }
  const ing = opt as unknown as RecipeIngredientOption
  ingredientMetaById.value = {
    ...ingredientMetaById.value,
    [ing.product_variant_unit_id]: ing,
  }
  row.ingredient_variant_unit_id = ing.product_variant_unit_id
  row.initialOption = opt
}

function getIngredientMeta(row: DraftIngredientLine): RecipeIngredientOption | null {
  if (!row.ingredient_variant_unit_id) return null
  return ingredientMetaById.value[row.ingredient_variant_unit_id] ?? null
}

function lineEstimatedCost(row: DraftIngredientLine): number {
  const ing = getIngredientMeta(row)
  if (!ing) return 0
  const qty = Math.max(0, Number(row.quantity || 0))
  const waste = Math.max(0, Math.min(95, Number(row.waste_percent || 0)))
  const effectiveQty = qty * (1 + waste / 100)
  return Math.round(effectiveQty * Number(ing.estimated_unit_cost || 0))
}

const totalBatchCost = computed(() =>
  lines.value.reduce((sum, row) => sum + lineEstimatedCost(row), 0),
)

const estimatedFoodCost = computed(() => {
  const y = Math.max(0.0001, Number(yieldQty.value || 1))
  return Math.round(totalBatchCost.value / y)
})

const sellingPrice = computed(() => Number(selectedVariant.value?.selling_price ?? 0))
const estimatedMargin = computed(() => sellingPrice.value - estimatedFoodCost.value)
const foodCostPercent = computed(() => {
  if (sellingPrice.value <= 0) return 0
  return Math.round((estimatedFoodCost.value / sellingPrice.value) * 1000) / 10
})

const foodCostBarWidth = computed(() => `${Math.min(100, Math.max(0, foodCostPercent.value))}%`)

function addLine() {
  lines.value.push({
    uid: nextUid++,
    ingredient_variant_unit_id: null,
    initialOption: null,
    quantity: 1,
    waste_percent: 0,
    notes: '',
  })
}

function removeLine(uid: number) {
  lines.value = lines.value.filter((row) => row.uid !== uid)
  if (lines.value.length === 0) {
    addLine()
  }
}

function goToRawMaterials() {
  emit('update:open', false)
  void router.push({ name: 'products.raw-materials.index' })
}

async function handleSave() {
  if (!selectedVariant.value) {
    toast.warning('Pilih menu / varian produk yang ingin dibuatkan resep terlebih dahulu.')
    return
  }
  if (saving.value) return

  const validItems = lines.value
    .filter((row) => row.ingredient_variant_unit_id && Number(row.quantity) > 0)
    .map((row) => ({
      ingredient_variant_unit_id: Number(row.ingredient_variant_unit_id),
      quantity: Number(row.quantity),
      waste_percent: Number(row.waste_percent || 0),
      notes: row.notes.trim() || null,
    }))

  if (validItems.length === 0) {
    toast.warning('Tambahkan minimal 1 bahan baku dengan takaran lebih dari 0.')
    return
  }

  saving.value = true
  try {
    const res = await recipeService.upsert(selectedVariant.value.product_variant_id, {
      yield_qty: Math.max(0.0001, Number(yieldQty.value || 1)),
      notes: notes.value.trim() || null,
      is_active: isActive.value,
      items: validItems,
    })
    toast.success(res.message || 'Resep berhasil disimpan.')
    emit('saved', res.data)
    emit('update:open', false)
  } catch (err) {
    toast.error(normalizeError(err).message || 'Gagal menyimpan resep.')
  } finally {
    saving.value = false
  }
}

async function handleDelete() {
  if (!selectedVariant.value || !selectedVariant.value.has_recipe || deleting.value) return
  deleting.value = true
  try {
    const res = await recipeService.remove(selectedVariant.value.product_variant_id)
    toast.success(res.message || 'Resep berhasil dihapus.')
    emit('deleted', selectedVariant.value.product_variant_id)
    emit('update:open', false)
  } catch (err) {
    toast.error(normalizeError(err).message || 'Gagal menghapus resep.')
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="p-0 gap-0 overflow-hidden flex flex-col max-h-[90vh] sm:max-w-3xl">
      <!-- Full-Bleed Header -->
      <DialogHeader class="px-5 py-4 pr-10 border-b bg-muted/20 shrink-0 text-left">
        <DialogTitle class="text-base font-semibold">
          <template v-if="isCreatePickerMode">Buat Resep & BOM Baru</template>
          <template v-else>
            Edit Resep · {{ selectedVariant?.product_name }}
            <span v-if="selectedVariant?.variant_name" class="font-normal text-muted-foreground">
              ({{ selectedVariant.variant_name }})
            </span>
          </template>
        </DialogTitle>
        <DialogDescription class="text-xs">
          Atur hasil porsi dan komposisi bahan baku untuk auto-deduct stok POS serta pantau Food Cost secara real-time.
        </DialogDescription>
      </DialogHeader>

      <!-- Scrollable Body (Top-Down Hierarchy) -->
      <div class="flex-1 overflow-y-auto min-h-0 px-5 py-4 flex flex-col gap-5">
        <!-- 1. KONTEKS MENU & PARAMETER RESEP (Yield + Status Aktif di Atas!) -->
        <div class="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <Field v-if="isCreatePickerMode" class="sm:col-span-6 gap-1.5">
            <FieldLabel class="text-xs font-medium">Menu / Varian Target</FieldLabel>
            <ServerComboBox
              v-model="selectedVariantId"
              :fetcher="menuFetcher"
              value-key="product_variant_id"
              label-key="display_label"
              placeholder="Pilih menu yang belum beresep..."
              search-placeholder="Cari nama menu atau SKU..."
              empty-text="Semua menu sudah beresep atau tidak ditemukan."
              @select="handleSelectMenu"
            />
          </Field>

          <Field :class="cn('gap-1.5', isCreatePickerMode ? 'sm:col-span-3' : 'sm:col-span-4')">
            <FieldLabel for="recipe-yield" class="text-xs font-medium">Hasil Porsi (Yield)</FieldLabel>
            <InputGroup class="h-9">
              <InputGroupInput
                id="recipe-yield"
                :model-value="yieldQty"
                type="number"
                min="0.0001"
                step="any"
                class="text-xs tabular-nums"
                @update:model-value="(val: string | number) => (yieldQty = Math.max(0.0001, Number(val) || 1))"
              />
              <InputGroupAddon align="inline-end">
                <InputGroupText class="text-[11px]">{{ selectedVariant?.unit_name || 'porsi' }}</InputGroupText>
              </InputGroupAddon>
            </InputGroup>
          </Field>

          <div
            :class="
              cn(
                'flex items-center justify-between rounded-lg border px-3 h-9',
                isCreatePickerMode ? 'sm:col-span-3' : 'sm:col-span-8',
              )
            "
          >
            <span class="text-xs font-medium text-foreground truncate">Auto-Deduct Aktif</span>
            <Switch v-model="isActive" />
          </div>
        </div>

        <!-- 2. LIVE PROFITABILITY STRIP + FOOD COST BAR -->
        <div class="rounded-xl border border-border/70 bg-muted/15 overflow-hidden">
          <div class="grid grid-cols-3 divide-x divide-border/70">
            <div class="px-3.5 py-2.5 flex flex-col gap-0.5">
              <span class="text-[11px] font-medium text-muted-foreground">Harga Jual</span>
              <span class="text-base font-semibold tabular-nums text-foreground">
                {{ formatRupiah(sellingPrice) }}
              </span>
            </div>
            <div class="px-3.5 py-2.5 flex flex-col gap-0.5">
              <div class="flex items-center justify-between gap-1.5">
                <span class="text-[11px] font-medium text-muted-foreground">Food Cost / Porsi</span>
                <Badge
                  variant="outline"
                  :class="
                    cn(
                      'h-4.5 px-1.5 text-[10px] font-semibold tabular-nums',
                      foodCostPercent <= 35
                        ? 'border-success/40 bg-success/10 text-success'
                        : foodCostPercent <= 50
                          ? 'border-warning/40 bg-warning/10 text-warning'
                          : 'border-destructive/40 bg-destructive/10 text-destructive',
                    )
                  "
                >
                  {{ foodCostPercent }}%
                </Badge>
              </div>
              <span class="text-base font-semibold tabular-nums text-foreground">
                {{ formatRupiah(estimatedFoodCost) }}
              </span>
            </div>
            <div class="px-3.5 py-2.5 flex flex-col gap-0.5">
              <span class="text-[11px] font-medium text-muted-foreground">Margin Kotor</span>
              <span
                :class="
                  cn(
                    'text-base font-semibold tabular-nums',
                    estimatedMargin >= 0 ? 'text-success' : 'text-destructive',
                  )
                "
              >
                {{ formatRupiah(estimatedMargin) }}
              </span>
            </div>
          </div>
          <div class="h-1 w-full bg-muted">
            <div
              :class="
                cn(
                  'h-full transition-all duration-300',
                  foodCostPercent <= 35
                    ? 'bg-success'
                    : foodCostPercent <= 50
                      ? 'bg-warning'
                      : 'bg-destructive',
                )
              "
              :style="{ width: foodCostBarWidth }"
            />
          </div>
        </div>

        <!-- 3. TABEL KOMPOSISI BAHAN BAKU (Server-Side Combobox) -->
        <div class="flex flex-col gap-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-col gap-0.5">
              <h3 class="text-sm font-semibold text-foreground">Komposisi Bahan Baku</h3>
              <p class="text-xs text-muted-foreground">
                Takaran berikut untuk menghasilkan <span class="font-medium text-foreground tabular-nums">{{ yieldQty }} {{ selectedVariant?.unit_name || 'porsi' }}</span>.
              </p>
            </div>
            <div class="flex items-center gap-3">
              <Popover v-model:open="copyPopoverOpen">
                <PopoverTrigger as-child>
                  <Button type="button" variant="outline" size="xs" :disabled="copyingRecipe">
                    <Spinner v-if="copyingRecipe" data-icon="inline-start" />
                    <Copy v-else data-icon="inline-start" />
                    <span>Salin Resep</span>
                  </Button>
                </PopoverTrigger>
                <PopoverContent class="w-80 p-3 flex flex-col gap-2" align="end">
                  <div class="flex flex-col gap-0.5">
                    <span class="text-xs font-semibold text-foreground">Salin dari Resep Lain</span>
                    <span class="text-[11px] text-muted-foreground">
                      Pilih menu yang sudah punya resep untuk menyalin komposisi bahannya.
                    </span>
                  </div>
                  <ServerComboBox
                    v-model="copySourceVariantId"
                    :fetcher="existingRecipeFetcher"
                    value-key="product_variant_id"
                    label-key="display_label"
                    placeholder="Cari resep sumber..."
                    search-placeholder="Ketik nama menu..."
                    empty-text="Belum ada resep lain yang bisa disalin."
                    @select="handleCopyFromRecipe"
                  />
                </PopoverContent>
              </Popover>

              <div class="flex items-center gap-2">
                <Switch id="recipe-include-all" v-model="includeAllProducts" />
                <label for="recipe-include-all" class="text-xs text-muted-foreground cursor-pointer select-none">
                  Sertakan produk reguler
                </label>
              </div>
            </div>
          </div>

          <!-- Helpful Hint if No Raw Materials Yet -->
          <div
            v-if="rawMaterialsEmptyHint && !includeAllProducts"
            class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/40 bg-warning/10 px-3.5 py-2.5 text-xs"
          >
            <div class="flex items-center gap-2 text-warning">
              <FlaskConical class="size-4 shrink-0" />
              <span>Belum ada data Bahan Baku. Tambahkan bahan baku dulu atau aktifkan "Sertakan produk reguler".</span>
            </div>
            <div class="flex items-center gap-1.5">
              <Button type="button" variant="outline" size="xs" @click="includeAllProducts = true">
                Tampilkan Semua Produk
              </Button>
              <Button type="button" size="xs" @click="goToRawMaterials">
                Buat Bahan Baku
              </Button>
            </div>
          </div>

          <div class="rounded-xl border border-border/80 overflow-hidden bg-card">
            <!-- Header Kolom -->
            <div class="hidden sm:grid grid-cols-12 gap-2 px-3 py-2 bg-muted/35 border-b text-[11px] font-medium text-muted-foreground">
              <div class="col-span-5">Bahan Baku & Satuan</div>
              <div class="col-span-3">Takaran</div>
              <div class="col-span-2">Susut</div>
              <div class="col-span-2 text-right">Est. Biaya</div>
            </div>

            <!-- Baris Bahan -->
            <div class="divide-y divide-border/60">
              <div
                v-for="row in lines"
                :key="`${row.uid}-${includeAllProducts}`"
                class="grid grid-cols-12 gap-2 items-center px-3 py-2.5"
              >
                <div class="col-span-12 sm:col-span-5">
                  <ServerComboBox
                    v-model="row.ingredient_variant_unit_id"
                    :fetcher="ingredientFetcher"
                    value-key="product_variant_unit_id"
                    label-key="display_label"
                    :initial-option="row.initialOption"
                    placeholder="Cari bahan baku..."
                    search-placeholder="Ketik nama bahan / SKU..."
                    empty-text="Bahan tidak ditemukan."
                    @select="(opt) => handleSelectIngredient(row, opt)"
                  />
                </div>

                <div class="col-span-5 sm:col-span-3">
                  <InputGroup class="h-8 bg-background">
                    <InputGroupInput
                      :model-value="row.quantity"
                      type="number"
                      min="0.0001"
                      step="any"
                      class="text-xs tabular-nums"
                      placeholder="0"
                      @update:model-value="(val: string | number) => (row.quantity = Math.max(0, Number(val) || 0))"
                    />
                    <InputGroupAddon align="inline-end">
                      <InputGroupText class="text-[11px]">
                        {{ getIngredientMeta(row)?.unit_name || 'unit' }}
                      </InputGroupText>
                    </InputGroupAddon>
                  </InputGroup>
                </div>

                <div class="col-span-4 sm:col-span-2">
                  <InputGroup class="h-8 bg-background">
                    <InputGroupInput
                      :model-value="row.waste_percent"
                      type="number"
                      min="0"
                      max="95"
                      step="0.5"
                      class="text-xs tabular-nums"
                      placeholder="0"
                      @update:model-value="(val: string | number) => (row.waste_percent = Math.max(0, Math.min(95, Number(val) || 0)))"
                    />
                    <InputGroupAddon align="inline-end">
                      <InputGroupText class="text-[11px]">%</InputGroupText>
                    </InputGroupAddon>
                  </InputGroup>
                </div>

                <div class="col-span-3 sm:col-span-2 flex items-center justify-end gap-1.5">
                  <span class="text-xs font-medium tabular-nums text-foreground">
                    {{ formatRupiah(lineEstimatedCost(row)) }}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    class="text-muted-foreground hover:text-destructive shrink-0"
                    title="Hapus baris"
                    @click="removeLine(row.uid)"
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
            </div>

            <!-- Footer Tabel -->
            <div class="flex items-center justify-between gap-2 px-3 py-2 bg-muted/20 border-t">
              <Button type="button" variant="ghost" size="xs" class="text-primary hover:text-primary" @click="addLine">
                <Plus data-icon="inline-start" />
                <span>Tambah Bahan</span>
              </Button>
              <div class="text-xs text-muted-foreground tabular-nums">
                Total batch: <span class="font-semibold text-foreground">{{ formatRupiah(totalBatchCost) }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- 4. DESKRIPSI / INSTRUKSI DAPUR (Full-Width Collapsible Mandiri) -->
        <Collapsible v-model:open="notesOpen" class="rounded-xl border border-border/70 bg-muted/10 overflow-hidden">
          <CollapsibleTrigger as-child>
            <button
              type="button"
              class="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/25 transition-colors"
            >
              <span class="flex items-center gap-2">
                <StickyNote class="size-3.5" />
                <span>{{ notes.trim() ? 'Catatan / Instruksi Penyajian (SOP)' : 'Tambah catatan / instruksi penyajian dapur (Opsional)' }}</span>
              </span>
              <ChevronUp v-if="notesOpen" class="size-3.5 shrink-0" />
              <ChevronDown v-else class="size-3.5 shrink-0" />
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div class="px-3.5 pb-3.5 pt-1">
              <Textarea
                id="recipe-notes"
                v-model="notes"
                rows="3"
                class="text-xs bg-background resize-none"
                placeholder="Tulis langkah singkat penyajian atau catatan SOP dapur (mis. Double ristretto 18g, steam susu 65°C, sajikan dengan es batu penuh)..."
              />
            </div>
          </CollapsibleContent>
        </Collapsible>
      </div>

      <!-- Full-Bleed Footer -->
      <div class="px-5 py-3.5 border-t bg-muted/25 flex items-center justify-between gap-3 shrink-0">
        <div>
          <Button
            v-if="selectedVariant?.has_recipe"
            type="button"
            variant="destructive"
            size="sm"
            :disabled="deleting || saving"
            @click="handleDelete"
          >
            <Spinner v-if="deleting" data-icon="inline-start" />
            <Trash2 v-else data-icon="inline-start" />
            <span>Hapus Resep</span>
          </Button>
        </div>

        <div class="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            :disabled="saving || deleting"
            @click="emit('update:open', false)"
          >
            Batal
          </Button>
          <Button
            type="button"
            size="sm"
            :disabled="saving || deleting || !selectedVariant"
            @click="handleSave"
          >
            <Spinner v-if="saving" data-icon="inline-start" />
            <span>Simpan Resep</span>
          </Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
