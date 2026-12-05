<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { normalizeError } from '@/lib/errors'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Separator } from '@/components/ui/separator'
import { Spinner } from '@/components/ui/spinner'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { MoneyInput } from '@/components/ui/input-group'
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@/components/ui/number-field'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import ServerComboBox from '@/components/server-combobox/ServerComboBox.vue'
import type { ComboboxFetcher } from '@/core/composables/useComboBox'
import type { Product, Unit } from '@/core/types/product.types'
import { productService } from '../../services/product.service'
import { unitService } from '../../services/unit.service'
import { categoryService } from '../../services/category.service'
import { supplierService } from '@/modules/partner/services/supplier.service'

const props = defineProps<{
  open: boolean
  product?: Product | null
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'saved'): void
}>()

const isEdit = computed(() => Boolean(props.product?.id))
const saving = ref(false)
const formSessionKey = ref(0)
const errors = ref<Record<string, string>>({})
const generalError = ref('')

const name = ref('')
const sku = ref('')
const description = ref('')
const categoryId = ref<number | null>(null)
const initialCategoryOption = ref<Record<string, unknown> | null>(null)

const supplierId = ref<number | null>(null)
const initialSupplierOption = ref<Record<string, unknown> | null>(null)

const baseUnitId = ref<number | null>(null)
const selectedBaseUnit = ref<Pick<Unit, 'id' | 'name' | 'code'> | null>(null)
const cost = ref<number | ''>(0)

// Optional purchase unit conversion with 2-way cost calculator
const hasPurchaseUnit = ref(false)
const purchaseUnitId = ref<number | null>(null)
const selectedPurchaseUnit = ref<Pick<Unit, 'id' | 'name' | 'code'> | null>(null)
const purchaseConversion = ref<number | undefined>(1000)
const purchaseUnitCost = ref<number | ''>(0)

const minStock = ref<number | undefined>(undefined)
const isActive = ref(true)

const unitFetcher: ComboboxFetcher = async (search, params, options) => {
  const list = await unitService.search(search, { filter: { is_active: 1 }, ...params }, options)
  return list.map((u) => ({
    ...u,
    display_label: u.code ? `${u.name} (${u.code})` : u.name,
  })) as unknown as Record<string, unknown>[]
}

const categoryFetcher: ComboboxFetcher = async (search, params, options) =>
  (await categoryService.search(search, { filter: { is_active: 1 }, ...params }, options)) as unknown as Record<string, unknown>[]

const supplierFetcher: ComboboxFetcher = async (search, params, options) =>
  (await supplierService.search(search, { filter: { is_active: 1 }, ...params }, options)) as unknown as Record<string, unknown>[]

const existingAdditionalUnits = computed(() => {
  if (!props.product) return []
  const defaultVariant = props.product.variants?.[0]
  return (defaultVariant?.units ?? []).filter((u) => !u.is_base)
})

function formatRupiah(value: number | ''): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 2,
  }).format(Number(value || 0))
}

function generateSkuFromName(rawName: string): string {
  const clean = rawName
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.slice(0, 4))
    .join('-')
  const rand = String(Math.floor(100 + Math.random() * 900))
  return clean ? `RM-${clean}-${rand}` : `RM-${rand}`
}

function handleBaseCostChange(val: number | '') {
  cost.value = val
  const numericCost = val === '' ? 0 : Math.max(0, Number(val) || 0)
  if (hasPurchaseUnit.value) {
    const conv = Math.max(0.0001, Number(purchaseConversion.value || 1))
    purchaseUnitCost.value = Math.round(numericCost * conv)
  }
}

function handlePurchaseCostChange(val: number | '') {
  purchaseUnitCost.value = val
  const numericCost = val === '' ? 0 : Math.max(0, Number(val) || 0)
  const conv = Math.max(0.0001, Number(purchaseConversion.value || 1))
  cost.value = Math.round((numericCost / conv) * 100) / 100
}

function handleConversionChange(val: number | undefined) {
  purchaseConversion.value = val === undefined || Number.isNaN(val) ? undefined : val
  const conv = Math.max(0.0001, Number(purchaseConversion.value || 1))
  const pCost = purchaseUnitCost.value === '' ? 0 : Number(purchaseUnitCost.value || 0)
  const bCost = cost.value === '' ? 0 : Number(cost.value || 0)
  if (pCost > 0) {
    cost.value = Math.round((pCost / conv) * 100) / 100
  } else if (bCost > 0) {
    purchaseUnitCost.value = Math.round(bCost * conv)
  }
}

watch(
  () => [props.open, props.product] as const,
  ([isOpen, target]) => {
    if (!isOpen) return

    formSessionKey.value += 1
    errors.value = {}
    generalError.value = ''

    if (target) {
      const defaultVariant = target.variants?.[0]
      const baseVu = defaultVariant?.units?.find((u) => u.is_base) ?? defaultVariant?.units?.[0]
      const firstCat = target.categories?.[0] ?? null
      const firstSup = target.suppliers?.[0] ?? null

      name.value = target.name
      sku.value = defaultVariant?.sku ?? ''
      description.value = target.description ?? ''
      categoryId.value = firstCat?.id ?? null
      initialCategoryOption.value = firstCat ? { id: firstCat.id, name: firstCat.name } : null
      supplierId.value = firstSup?.id ?? null
      initialSupplierOption.value = firstSup ? { id: firstSup.id, name: firstSup.name } : null
      baseUnitId.value = baseVu?.unit?.id ?? null
      selectedBaseUnit.value = baseVu?.unit ?? null
      cost.value = Number(baseVu?.cost ?? 0)
      minStock.value =
        target.min_stock !== null && target.min_stock !== undefined
          ? Number(target.min_stock)
          : undefined
      isActive.value = Boolean(target.is_active)
      hasPurchaseUnit.value = false
      purchaseUnitId.value = null
      selectedPurchaseUnit.value = null
      purchaseConversion.value = 1000
      purchaseUnitCost.value = 0
    } else {
      name.value = ''
      sku.value = ''
      description.value = ''
      categoryId.value = null
      initialCategoryOption.value = null
      supplierId.value = null
      initialSupplierOption.value = null
      baseUnitId.value = null
      selectedBaseUnit.value = null
      cost.value = 0
      minStock.value = undefined
      isActive.value = true
      hasPurchaseUnit.value = false
      purchaseUnitId.value = null
      selectedPurchaseUnit.value = null
      purchaseConversion.value = 1000
      purchaseUnitCost.value = 0
    }
  },
  { immediate: true },
)

async function handleSubmit() {
  if (saving.value) return
  errors.value = {}
  generalError.value = ''

  const trimmedName = name.value.trim()
  if (!trimmedName) {
    errors.value = { name: 'Nama bahan baku wajib diisi.' }
    return
  }

  if (!isEdit.value && !baseUnitId.value) {
    errors.value = { base_unit_id: 'Pilih satuan dasar pemakaian terlebih dahulu (mis. Gram, ml, Pcs).' }
    return
  }

  if (!isEdit.value && hasPurchaseUnit.value) {
    if (!purchaseUnitId.value) {
      errors.value = { purchase_unit_id: 'Pilih satuan beli atau matikan opsi konversi satuan beli.' }
      return
    }
    if (Number(purchaseUnitId.value) === Number(baseUnitId.value)) {
      errors.value = { purchase_unit_id: 'Satuan beli tidak boleh sama dengan satuan dasar.' }
      return
    }
    if (!purchaseConversion.value || Number(purchaseConversion.value) <= 0) {
      errors.value = { purchase_conversion: 'Nilai konversi satuan beli harus lebih dari 0.' }
      return
    }
  }

  saving.value = true
  try {
    const resolvedMinStock =
      minStock.value !== undefined && Number.isFinite(Number(minStock.value))
        ? Math.max(0, Number(minStock.value))
        : null
    const baseCost = cost.value === '' ? 0 : Math.max(0, Number(cost.value) || 0)

    if (isEdit.value && props.product) {
      await productService.update(props.product.id, {
        type: 'raw_material',
        name: trimmedName,
        description: description.value.trim() || null,
        brand_id: null,
        category_ids: categoryId.value ? [Number(categoryId.value)] : [],
        supplier_ids: supplierId.value ? [Number(supplierId.value)] : [],
        track_stock: true,
        can_be_sold: false,
        can_be_purchased: true,
        is_taxable: false,
        tax_rate: null,
        min_stock: resolvedMinStock,
        weight: null,
        is_active: isActive.value,
      })

      const defaultVariant = props.product.variants?.[0]
      const baseVu = defaultVariant?.units?.find((u) => u.is_base) ?? defaultVariant?.units?.[0]
      if (baseVu?.id) {
        await productService.updateVariantUnit(baseVu.id, {
          conversion_value: Number(baseVu.conversion_value ?? 1),
          cost: baseCost,
          default_price: 0,
        })
      }

      toast.success(`Bahan baku "${trimmedName}" berhasil diperbarui.`)
    } else {
      const finalSku = sku.value.trim() || generateSkuFromName(trimmedName)
      const conv = Math.max(0.0001, Number(purchaseConversion.value || 1))
      const pCost = purchaseUnitCost.value === '' ? 0 : Math.max(0, Number(purchaseUnitCost.value) || 0)
      const additionalUnits = hasPurchaseUnit.value && purchaseUnitId.value
        ? [
            {
              unit_id: Number(purchaseUnitId.value),
              conversion_value: conv,
              cost: pCost > 0 ? pCost : Math.round(baseCost * conv),
              default_price: 0,
            },
          ]
        : []

      await productService.store({
        type: 'raw_material',
        name: trimmedName,
        description: description.value.trim() || null,
        brand_id: null,
        category_ids: categoryId.value ? [Number(categoryId.value)] : [],
        supplier_ids: supplierId.value ? [Number(supplierId.value)] : [],
        track_stock: true,
        can_be_sold: false,
        can_be_purchased: true,
        is_taxable: false,
        tax_rate: null,
        min_stock: resolvedMinStock,
        weight: null,
        is_active: isActive.value,
        variants: [
          {
            sku: finalSku,
            is_default: true,
            base_unit_id: Number(baseUnitId.value),
            cost: baseCost,
            default_price: 0,
            additional_units: additionalUnits,
          },
        ],
      })

      toast.success(`Bahan baku "${trimmedName}" berhasil ditambahkan.`)
    }

    emit('saved')
    emit('update:open', false)
  } catch (err) {
    const normalized = normalizeError(err)
    errors.value = normalized.errors
    generalError.value = normalized.message || 'Gagal menyimpan bahan baku.'
    toast.error(generalError.value)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="p-0 gap-0 overflow-hidden flex flex-col max-h-[88vh] sm:max-w-xl">
      <!-- Full-Bleed Header -->
      <DialogHeader class="px-5 py-4 pr-10 border-b bg-muted/20 shrink-0 text-left">
        <DialogTitle class="text-base font-semibold">
          {{ isEdit ? 'Edit Bahan Baku' : 'Tambah Bahan Baku Baru' }}
        </DialogTitle>
        <DialogDescription class="text-xs">
          Bahan baku dikelola sebagai stok internal (tidak muncul di kasir POS) dan siap dipakai di Resep &amp; Pembelian.
        </DialogDescription>
      </DialogHeader>

      <!-- Scrollable Body -->
      <form
        id="raw-material-form"
        class="flex-1 overflow-y-auto min-h-0 px-5 py-4 flex flex-col gap-5"
        @submit.prevent="handleSubmit"
      >
        <Alert v-if="generalError" variant="destructive">
          <AlertTitle>Gagal menyimpan bahan baku</AlertTitle>
          <AlertDescription>{{ generalError }}</AlertDescription>
        </Alert>

        <!-- Blok 1: Identitas Bahan -->
        <FieldGroup class="gap-3.5">
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field class="sm:col-span-2" :data-invalid="!!errors.name">
              <FieldLabel for="rm-name" required>Nama Bahan Baku</FieldLabel>
              <Input
                id="rm-name"
                v-model="name"
                required
                maxlength="255"
                placeholder="Mis. Biji Kopi Arabika, Susu UHT"
                :aria-invalid="!!errors.name"
              />
              <FieldError :errors="[errors.name]" />
            </Field>
            <Field :data-invalid="!!(errors.sku || errors['variants.0.sku'])">
              <FieldLabel for="rm-sku">SKU (Opsional)</FieldLabel>
              <Input
                id="rm-sku"
                v-model="sku"
                :disabled="isEdit"
                maxlength="100"
                placeholder="Otomatis"
                :aria-invalid="!!(errors.sku || errors['variants.0.sku'])"
              />
              <FieldError :errors="[errors.sku || errors['variants.0.sku']]" />
            </Field>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field :data-invalid="!!errors.category_ids">
              <FieldLabel>Kategori (Opsional)</FieldLabel>
              <ServerComboBox
                :key="`cat-${formSessionKey}`"
                v-model="categoryId"
                :fetcher="categoryFetcher"
                :initial-option="initialCategoryOption"
                placeholder="Pilih kategori..."
                search-placeholder="Cari kategori..."
                empty-text="Kategori tidak ditemukan."
              />
              <FieldError :errors="[errors.category_ids]" />
            </Field>

            <Field :data-invalid="!!errors.supplier_ids">
              <FieldLabel>Supplier Utama (Opsional)</FieldLabel>
              <ServerComboBox
                :key="`sup-${formSessionKey}`"
                v-model="supplierId"
                :fetcher="supplierFetcher"
                :initial-option="initialSupplierOption"
                placeholder="Pilih supplier..."
                search-placeholder="Cari supplier..."
                empty-text="Supplier tidak ditemukan."
              />
              <FieldError :errors="[errors.supplier_ids]" />
            </Field>
          </div>
        </FieldGroup>

        <Separator />

        <!-- Blok 2: Satuan, Konversi & HPP -->
        <FieldGroup class="gap-3.5">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field :data-invalid="!!(errors.base_unit_id || errors['variants.0.base_unit_id'])">
              <FieldLabel required>Satuan Dasar (Resep)</FieldLabel>
              <ServerComboBox
                :key="`base-unit-${formSessionKey}`"
                v-model="baseUnitId"
                :fetcher="unitFetcher"
                label-key="display_label"
                :initial-option="selectedBaseUnit ? { ...selectedBaseUnit, display_label: selectedBaseUnit.code ? `${selectedBaseUnit.name} (${selectedBaseUnit.code})` : selectedBaseUnit.name } : null"
                :disabled="isEdit"
                :aria-invalid="!!(errors.base_unit_id || errors['variants.0.base_unit_id'])"
                placeholder="Mis. Gram, ml, Pcs"
                search-placeholder="Cari satuan..."
                empty-text="Satuan tidak ditemukan."
                @select="(opt) => { selectedBaseUnit = opt ? { id: Number(opt.id), name: String(opt.name), code: String(opt.code ?? '') } : null }"
              />
              <FieldDescription class="text-[11px]">
                Satuan terkecil untuk takaran resep.
              </FieldDescription>
              <FieldError :errors="[errors.base_unit_id || errors['variants.0.base_unit_id']]" />
            </Field>

            <Field :data-invalid="!!(errors.cost || errors['variants.0.cost'])">
              <FieldLabel for="rm-cost">
                HPP Standar{{ selectedBaseUnit ? ` / ${selectedBaseUnit.name}` : ' per Satuan Dasar' }}
              </FieldLabel>
              <MoneyInput
                :model-value="cost"
                allow-decimal
                placeholder="0"
                @update:model-value="handleBaseCostChange"
              />
              <FieldDescription class="text-[11px]">
                Acuan Food Cost sebelum ada transaksi beli.
              </FieldDescription>
              <FieldError :errors="[errors.cost || errors['variants.0.cost']]" />
            </Field>
          </div>

          <!-- Optional Purchase Unit Conversion + 2-way Cost Calculator (Create Mode) -->
          <div v-if="!isEdit" class="rounded-xl border border-border/80 bg-muted/20 p-3.5 flex flex-col gap-3">
            <div class="flex items-center justify-between gap-3">
              <div class="flex flex-col gap-0.5">
                <span class="text-xs font-medium text-foreground">Konversi Satuan Beli (Opsional)</span>
                <span class="text-[11px] text-muted-foreground">
                  Aktifkan jika dibeli dalam satuan besar (mis. 1 Kg = 1.000 Gram) untuk hitung HPP otomatis.
                </span>
              </div>
              <Switch v-model="hasPurchaseUnit" />
            </div>

            <div v-if="hasPurchaseUnit" class="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <Field :data-invalid="!!(errors.purchase_unit_id || errors['variants.0.additional_units'])">
                <FieldLabel class="text-xs" required>Satuan Beli</FieldLabel>
                <ServerComboBox
                  :key="`purchase-unit-${formSessionKey}`"
                  v-model="purchaseUnitId"
                  :fetcher="unitFetcher"
                  label-key="display_label"
                  :exclude-values="baseUnitId ? [baseUnitId] : []"
                  placeholder="Mis. Kg, Dus"
                  search-placeholder="Cari satuan..."
                  empty-text="Satuan tidak ditemukan."
                  @select="(opt) => { selectedPurchaseUnit = opt ? { id: Number(opt.id), name: String(opt.name), code: String(opt.code ?? '') } : null }"
                />
                <FieldError :errors="[errors.purchase_unit_id || errors['variants.0.additional_units']]" />
              </Field>

              <Field :data-invalid="!!errors.purchase_conversion">
                <FieldLabel class="text-xs" required>
                  Isi per 1 {{ selectedPurchaseUnit?.name || 'Satuan' }}
                </FieldLabel>
                <NumberField
                  :model-value="purchaseConversion"
                  :min="0"
                  :step="1"
                  :step-snapping="false"
                  :format-options="{ maximumFractionDigits: 4 }"
                  locale="id-ID"
                  @update:model-value="handleConversionChange"
                >
                  <NumberFieldContent class="bg-background">
                    <NumberFieldDecrement />
                    <NumberFieldInput placeholder="1.000" class="tabular-nums" />
                    <NumberFieldIncrement />
                  </NumberFieldContent>
                </NumberField>
                <FieldDescription v-if="selectedBaseUnit" class="text-[11px]">
                  Dalam {{ selectedBaseUnit.name }}
                </FieldDescription>
                <FieldError :errors="[errors.purchase_conversion]" />
              </Field>

              <Field>
                <FieldLabel class="text-xs">Harga Beli / {{ selectedPurchaseUnit?.name || 'Satuan' }}</FieldLabel>
                <MoneyInput
                  :model-value="purchaseUnitCost"
                  class="bg-background"
                  placeholder="220.000"
                  @update:model-value="handlePurchaseCostChange"
                />
              </Field>

              <p
                v-if="selectedPurchaseUnit && selectedBaseUnit"
                class="sm:col-span-3 text-[11px] text-muted-foreground tabular-nums"
              >
                1 {{ selectedPurchaseUnit.name }} = {{ purchaseConversion ?? 0 }} {{ selectedBaseUnit.name }} · HPP otomatis:
                <strong class="text-foreground">{{ formatRupiah(cost) }}</strong> / {{ selectedBaseUnit.name }}
              </p>
            </div>
          </div>

          <!-- Read-only Conversion Summary on Edit Mode -->
          <div
            v-else-if="existingAdditionalUnits.length > 0"
            class="rounded-xl border border-border/70 bg-muted/15 px-3.5 py-2.5 flex flex-col gap-1"
          >
            <span class="text-xs font-medium text-foreground">Konversi Satuan Beli Terdaftar</span>
            <p
              v-for="au in existingAdditionalUnits"
              :key="au.id"
              class="text-[11px] text-muted-foreground tabular-nums"
            >
              1 {{ au.unit.name }} = {{ au.conversion_value }} {{ selectedBaseUnit?.name || 'unit' }} ({{ formatRupiah(au.cost) }})
            </p>
          </div>
        </FieldGroup>

        <Separator />

        <!-- Blok 3: Stok Minimum, Catatan Penyimpanan & Status -->
        <FieldGroup class="gap-3.5">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
            <Field :data-invalid="!!errors.min_stock">
              <FieldLabel for="rm-min-stock">
                Stok Minimum{{ selectedBaseUnit ? ` (${selectedBaseUnit.name})` : ' (Par Level)' }}
              </FieldLabel>
              <NumberField
                :model-value="minStock"
                :min="0"
                :step="1"
                :format-options="{ maximumFractionDigits: 4 }"
                locale="id-ID"
                @update:model-value="(val) => (minStock = val === undefined || Number.isNaN(val) ? undefined : val)"
              >
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput id="rm-min-stock" placeholder="Opsional" class="tabular-nums" />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
              <FieldError v-if="errors.min_stock" :errors="[errors.min_stock]" />
            </Field>

            <Field>
              <FieldLabel for="rm-is-active">Status Bahan Baku</FieldLabel>
              <div class="flex h-8 items-center justify-between rounded-lg border border-input bg-transparent px-3 dark:bg-input/30">
                <span class="text-xs text-muted-foreground">
                  {{ isActive ? 'Aktif digunakan' : 'Nonaktif' }}
                </span>
                <Switch id="rm-is-active" v-model="isActive" />
              </div>
            </Field>
          </div>

          <Field :data-invalid="!!errors.description">
            <FieldLabel for="rm-description">Deskripsi / Catatan Penyimpanan (Opsional)</FieldLabel>
            <Textarea
              id="rm-description"
              v-model="description"
              rows="2"
              class="text-xs resize-none"
              placeholder="Mis. Simpan di chiller 2–4°C, habiskan dalam 3 hari setelah dibuka..."
              :aria-invalid="!!errors.description"
            />
            <FieldError :errors="[errors.description]" />
          </Field>
        </FieldGroup>
      </form>

      <!-- Full-Bleed Footer -->
      <div class="px-5 py-3.5 border-t bg-muted/25 flex items-center justify-end gap-2 shrink-0">
        <Button
          type="button"
          variant="outline"
          size="sm"
          :disabled="saving"
          @click="emit('update:open', false)"
        >
          Batal
        </Button>
        <Button
          type="submit"
          form="raw-material-form"
          size="sm"
          :disabled="saving"
        >
          <Spinner v-if="saving" data-icon="inline-start" />
          <span>{{ isEdit ? 'Simpan Perubahan' : 'Simpan Bahan Baku' }}</span>
        </Button>
      </div>
    </DialogContent>
  </Dialog>
</template>
