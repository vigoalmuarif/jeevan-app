<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { cn } from '@/lib/utils'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Separator } from '@/components/ui/separator'
import { Spinner } from '@/components/ui/spinner'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@/components/ui/input-group'
import ServerComboBox from '@/components/server-combobox/ServerComboBox.vue'
import type { ComboboxFetcher } from '@/core/composables/useComboBox'
import { FlaskConical, Plus, Star, Trash2, X } from '@lucide/vue'
import { toast } from 'vue-sonner'
import type { ModifierGroup, RecipeIngredientOption } from '@/core/types/product.types'
import { modifierGroupService } from '../../services/modifier-group.service'
import { recipeService } from '../../services/recipe.service'

const props = defineProps<{
  open: boolean
  editingGroup: ModifierGroup | null
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'saved', group: ModifierGroup): void
}>()

interface OptionDraft {
  id?: number
  name: string
  price_adjustment: number
  is_default: boolean
  is_active: boolean
  show_recipe: boolean
  ingredient_variant_unit_id: number | null
  ingredient_initial_option: Record<string, unknown> | null
  ingredient_unit_name: string
  ingredient_label: string
  ingredient_quantity: number
}

const name = ref('')
const selectionType = ref<'single' | 'multiple'>('single')
const isRequired = ref(false)
const minSelect = ref(0)
const maxSelect = ref<number | ''>('')
const isActive = ref(true)
const options = ref<OptionDraft[]>([])
const submitting = ref(false)
const errorMessage = ref('')

const isEdit = computed(() => Boolean(props.editingGroup))

const ingredientFetcher: ComboboxFetcher = async (search) => {
  const list = await recipeService.listIngredients({
    search: search.trim() || undefined,
    include_all: false,
  })
  return list.map((ing) => ({
    ...ing,
    display_label: ing.variant_name
      ? `${ing.product_name} (${ing.variant_name}) · ${ing.unit_name}`
      : `${ing.product_name} · ${ing.unit_name}`,
  })) as unknown as Record<string, unknown>[]
}

function createEmptyOption(): OptionDraft {
  return {
    name: '',
    price_adjustment: 0,
    is_default: false,
    is_active: true,
    show_recipe: false,
    ingredient_variant_unit_id: null,
    ingredient_initial_option: null,
    ingredient_unit_name: 'unit',
    ingredient_label: '',
    ingredient_quantity: 1,
  }
}

function resetForm() {
  errorMessage.value = ''
  if (props.editingGroup) {
    name.value = props.editingGroup.name
    selectionType.value = props.editingGroup.selection_type
    isRequired.value = props.editingGroup.is_required
    minSelect.value = props.editingGroup.min_select
    maxSelect.value = props.editingGroup.max_select ?? ''
    isActive.value = props.editingGroup.is_active
    options.value = (props.editingGroup.options ?? []).map((o) => {
      const firstRec = o.recipes?.[0]
      const label = firstRec
        ? `${firstRec.ingredient_name ?? 'Bahan'}${firstRec.variant_name ? ` (${firstRec.variant_name})` : ''} · ${firstRec.unit_name ?? 'unit'}`
        : ''
      return {
        id: o.id,
        name: o.name,
        price_adjustment: Number(o.price_adjustment || 0),
        is_default: Boolean(o.is_default),
        is_active: Boolean(o.is_active),
        show_recipe: false,
        ingredient_variant_unit_id: firstRec?.ingredient_variant_unit_id ?? null,
        ingredient_initial_option: firstRec
          ? {
              product_variant_unit_id: firstRec.ingredient_variant_unit_id,
              product_name: firstRec.ingredient_name ?? 'Bahan',
              unit_name: firstRec.unit_name ?? 'unit',
              display_label: label,
            }
          : null,
        ingredient_unit_name: firstRec?.unit_name ?? 'unit',
        ingredient_label: firstRec?.ingredient_name ?? '',
        ingredient_quantity: Number(firstRec?.quantity ?? 1),
      }
    })
  } else {
    name.value = ''
    selectionType.value = 'single'
    isRequired.value = false
    minSelect.value = 0
    maxSelect.value = ''
    isActive.value = true
    options.value = [createEmptyOption()]
  }
}

watch(
  () => [props.open, props.editingGroup?.id],
  ([isOpen]) => {
    if (isOpen) resetForm()
  },
  { immediate: true },
)

function addOptionRow() {
  options.value.push(createEmptyOption())
}

function removeOptionRow(index: number) {
  if (options.value.length <= 1) return
  options.value.splice(index, 1)
}

function toggleDefaultOption(index: number) {
  if (selectionType.value === 'single') {
    options.value.forEach((opt, i) => {
      opt.is_default = i === index ? !opt.is_default : false
    })
  } else {
    options.value[index]!.is_default = !options.value[index]!.is_default
  }
}

function handleSelectIngredient(opt: OptionDraft, selected: Record<string, unknown> | null) {
  if (!selected) {
    opt.ingredient_variant_unit_id = null
    opt.ingredient_initial_option = null
    opt.ingredient_unit_name = 'unit'
    opt.ingredient_label = ''
    return
  }
  const ing = selected as unknown as RecipeIngredientOption
  opt.ingredient_variant_unit_id = ing.product_variant_unit_id
  opt.ingredient_initial_option = selected
  opt.ingredient_unit_name = ing.unit_name
  opt.ingredient_label = ing.product_name
}

function clearIngredientLink(opt: OptionDraft) {
  opt.ingredient_variant_unit_id = null
  opt.ingredient_initial_option = null
  opt.ingredient_unit_name = 'unit'
  opt.ingredient_label = ''
  opt.ingredient_quantity = 1
  opt.show_recipe = false
}

async function handleSubmit() {
  errorMessage.value = ''
  const trimmedName = name.value.trim()
  if (!trimmedName) {
    errorMessage.value = 'Nama grup modifier wajib diisi.'
    return
  }

  const validOptions = options.value
    .map((o, idx) => ({
      id: o.id,
      name: o.name.trim(),
      price_adjustment: Math.max(0, Number(o.price_adjustment || 0)),
      is_default: Boolean(o.is_default),
      sort_order: idx,
      is_active: Boolean(o.is_active),
      recipes:
        o.ingredient_variant_unit_id && Number(o.ingredient_quantity) > 0
          ? [
              {
                ingredient_variant_unit_id: o.ingredient_variant_unit_id,
                quantity: Number(o.ingredient_quantity),
              },
            ]
          : [],
    }))
    .filter((o) => o.name.length > 0)

  if (validOptions.length === 0) {
    errorMessage.value = 'Minimal harus ada 1 opsi pilihan yang diisi.'
    return
  }

  submitting.value = true
  try {
    const payload = {
      name: trimmedName,
      selection_type: selectionType.value,
      is_required: isRequired.value,
      min_select: isRequired.value ? Math.max(1, Number(minSelect.value || 1)) : Math.max(0, Number(minSelect.value || 0)),
      max_select:
        selectionType.value === 'single'
          ? 1
          : maxSelect.value === ''
            ? null
            : Math.max(1, Number(maxSelect.value)),
      is_active: isActive.value,
      options: validOptions,
    }

    const res = props.editingGroup
      ? await modifierGroupService.update(props.editingGroup.id, payload)
      : await modifierGroupService.create(payload)

    toast.success(res.message || 'Grup modifier berhasil disimpan.')
    emit('saved', res.data)
    emit('update:open', false)
  } catch (err: unknown) {
    const axiosErr = err as { response?: { data?: { message?: string } } }
    errorMessage.value = axiosErr?.response?.data?.message || 'Gagal menyimpan grup modifier.'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-2xl p-0 gap-0 overflow-hidden max-h-[90vh] flex flex-col">
      <DialogHeader class="px-5 py-4 pr-10 border-b bg-muted/20 shrink-0 text-left">
        <DialogTitle class="text-base font-semibold">
          {{ isEdit ? 'Ubah Grup Modifier' : 'Tambah Grup Modifier Baru' }}
        </DialogTitle>
        <DialogDescription class="text-xs">
          Atur pilihan kustomisasi menu (Level Gula, Extra Shot, Topping) beserta tambahan harga & tautan bahan baku opsional.
        </DialogDescription>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-5 min-h-0">
        <div
          v-if="errorMessage"
          class="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          {{ errorMessage }}
        </div>

        <!-- Nama & Tipe Pilihan -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div class="flex flex-col gap-1.5 sm:col-span-2">
            <Label class="text-xs font-semibold">Nama Grup Modifier</Label>
            <Input
              v-model="name"
              placeholder="Contoh: Level Gula, Level Es, Extra Topping"
              class="h-9 text-sm"
            />
          </div>

          <div class="flex flex-col gap-1.5">
            <Label class="text-xs font-semibold">Tipe Pilihan</Label>
            <div class="grid grid-cols-2 gap-1.5 rounded-xl bg-muted/70 p-1 border">
              <button
                type="button"
                :class="
                  cn(
                    'rounded-lg py-1.5 text-xs font-medium transition-all',
                    selectionType === 'single'
                      ? 'bg-background text-foreground shadow-xs font-semibold'
                      : 'text-muted-foreground hover:text-foreground',
                  )
                "
                @click="selectionType = 'single'"
              >
                Pilih Satu (Single)
              </button>
              <button
                type="button"
                :class="
                  cn(
                    'rounded-lg py-1.5 text-xs font-medium transition-all',
                    selectionType === 'multiple'
                      ? 'bg-background text-foreground shadow-xs font-semibold'
                      : 'text-muted-foreground hover:text-foreground',
                  )
                "
                @click="selectionType = 'multiple'"
              >
                Pilih Banyak (Multi)
              </button>
            </div>
          </div>

          <div v-if="selectionType === 'multiple'" class="grid grid-cols-2 gap-2">
            <div class="flex flex-col gap-1.5">
              <Label class="text-xs font-semibold">Min. Pilih</Label>
              <Input v-model.number="minSelect" type="number" min="0" max="50" class="h-9 text-xs tabular-nums" />
            </div>
            <div class="flex flex-col gap-1.5">
              <Label class="text-xs font-semibold">Maks. Pilih</Label>
              <Input
                v-model="maxSelect"
                type="number"
                min="1"
                max="50"
                placeholder="Bebas"
                class="h-9 text-xs tabular-nums"
              />
            </div>
          </div>
        </div>

        <!-- Switches -->
        <div class="flex flex-wrap items-center gap-6 rounded-xl border bg-muted/20 px-4 py-3">
          <div class="flex items-center gap-2.5">
            <Switch id="mod-required" v-model="isRequired" />
            <Label for="mod-required" class="text-xs font-medium cursor-pointer">
              Wajib dipilih di kasir
            </Label>
          </div>
          <div class="flex items-center gap-2.5">
            <Switch id="mod-active" v-model="isActive" />
            <Label for="mod-active" class="text-xs font-medium cursor-pointer">
              Aktif
            </Label>
          </div>
        </div>

        <Separator />

        <!-- Daftar Opsi + Tautan Bahan Baku Opsional -->
        <div class="flex flex-col gap-2.5">
          <div class="flex items-center justify-between gap-2">
            <div class="flex flex-col gap-0.5">
              <h4 class="text-xs font-semibold text-foreground">Daftar Pilihan Opsi</h4>
              <p class="text-[11px] text-muted-foreground">
                Klik bintang untuk opsi default, atau ikon labu untuk menautkan pemotongan bahan baku otomatis.
              </p>
            </div>
            <Button type="button" variant="outline" size="xs" @click="addOptionRow">
              <Plus data-icon="inline-start" />
              <span>Tambah Opsi</span>
            </Button>
          </div>

          <div class="flex flex-col gap-2">
            <div
              v-for="(opt, idx) in options"
              :key="idx"
              class="flex flex-col gap-2 rounded-xl border bg-card p-2.5"
            >
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  :class="
                    cn(
                      'p-1.5 rounded-lg transition shrink-0',
                      opt.is_default
                        ? 'text-warning bg-warning/10'
                        : 'text-muted-foreground hover:text-foreground hover:bg-muted',
                    )
                  "
                  title="Jadikan pilihan default"
                  @click="toggleDefaultOption(idx)"
                >
                  <Star :class="cn('size-3.5', opt.is_default && 'fill-current')" />
                </button>
                <Input
                  v-model="opt.name"
                  placeholder="Nama opsi (misal: Extra Shot, Oat Milk, Boba)"
                  class="h-8 flex-1 text-xs"
                />
                <InputGroup class="h-8 w-32 shrink-0">
                  <InputGroupAddon align="inline-start">
                    <InputGroupText class="text-[11px]">+Rp</InputGroupText>
                  </InputGroupAddon>
                  <InputGroupInput
                    :model-value="opt.price_adjustment"
                    type="number"
                    min="0"
                    step="500"
                    class="text-xs tabular-nums text-right"
                    placeholder="0"
                    @update:model-value="(val: string | number) => (opt.price_adjustment = Math.max(0, Number(val) || 0))"
                  />
                </InputGroup>
                <Button
                  type="button"
                  :variant="opt.ingredient_variant_unit_id ? 'secondary' : 'ghost'"
                  size="icon-sm"
                  :class="
                    cn(
                      'shrink-0',
                      opt.ingredient_variant_unit_id
                        ? 'text-primary bg-primary/10 hover:bg-primary/15'
                        : 'text-muted-foreground hover:text-foreground',
                    )
                  "
                  title="Tautkan pemakaian bahan baku (BOM)"
                  @click="opt.show_recipe = !opt.show_recipe"
                >
                  <FlaskConical />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  class="shrink-0 text-muted-foreground hover:text-destructive"
                  :disabled="options.length <= 1"
                  @click="removeOptionRow(idx)"
                >
                  <Trash2 />
                </Button>
              </div>

              <!-- Ringkasan Tautan Bahan Baku (ketika tertutup tapi sudah tertaut) -->
              <div
                v-if="!opt.show_recipe && opt.ingredient_variant_unit_id"
                class="flex items-center justify-between gap-2 pl-8 pr-1"
              >
                <button
                  type="button"
                  class="inline-flex items-center gap-1.5 text-[11px] text-primary hover:underline"
                  @click="opt.show_recipe = true"
                >
                  <FlaskConical class="size-3 shrink-0" />
                  <span class="tabular-nums">
                    Potong bahan: {{ opt.ingredient_quantity }} {{ opt.ingredient_unit_name }} {{ opt.ingredient_label }}
                  </span>
                </button>
                <Badge variant="outline" class="h-4.5 px-1.5 text-[10px] border-primary/30 bg-primary/5 text-primary">
                  Auto-Deduct
                </Badge>
              </div>

              <!-- Editor Tautan Bahan Baku (Server-Side Combobox) -->
              <div
                v-if="opt.show_recipe"
                class="grid grid-cols-12 gap-2 items-center rounded-lg border border-border/70 bg-muted/25 p-2 ml-8"
              >
                <div class="col-span-12 sm:col-span-7">
                  <ServerComboBox
                    v-model="opt.ingredient_variant_unit_id"
                    :fetcher="ingredientFetcher"
                    value-key="product_variant_unit_id"
                    label-key="display_label"
                    :initial-option="opt.ingredient_initial_option"
                    placeholder="Pilih bahan baku..."
                    search-placeholder="Cari bahan baku..."
                    empty-text="Bahan baku tidak ditemukan."
                    @select="(sel) => handleSelectIngredient(opt, sel)"
                  />
                </div>
                <div class="col-span-9 sm:col-span-4">
                  <InputGroup class="h-8 bg-background">
                    <InputGroupInput
                      :model-value="opt.ingredient_quantity"
                      type="number"
                      min="0.0001"
                      step="any"
                      class="text-xs tabular-nums"
                      placeholder="Takaran"
                      @update:model-value="(val: string | number) => (opt.ingredient_quantity = Math.max(0, Number(val) || 0))"
                    />
                    <InputGroupAddon align="inline-end">
                      <InputGroupText class="text-[11px]">{{ opt.ingredient_unit_name }}</InputGroupText>
                    </InputGroupAddon>
                  </InputGroup>
                </div>
                <div class="col-span-3 sm:col-span-1 flex justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    class="text-muted-foreground hover:text-destructive"
                    title="Lepas tautan bahan"
                    @click="clearIngredientLink(opt)"
                  >
                    <X />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Full-Bleed Footer -->
      <div class="px-5 py-3.5 border-t bg-muted/25 flex items-center justify-end gap-2 shrink-0">
        <Button type="button" variant="outline" size="sm" :disabled="submitting" @click="emit('update:open', false)">
          Batal
        </Button>
        <Button type="button" size="sm" :disabled="submitting" @click="handleSubmit">
          <Spinner v-if="submitting" data-icon="inline-start" />
          <span>{{ submitting ? 'Menyimpan...' : isEdit ? 'Simpan Perubahan' : 'Buat Grup Modifier' }}</span>
        </Button>
      </div>
    </DialogContent>
  </Dialog>
</template>
