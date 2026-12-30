<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Check, Pencil, Plus, Trash2, X } from '@lucide/vue'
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

// Edit-mode detail state (freshest units + authoritative conversion lock status)
const detailProduct = ref<Product | null>(null)
const unitActionSaving = ref(false)
const unitActionError = ref('')
const editingUnitId = ref<number | null>(null)
const editingUnitConversion = ref<number | undefined>(undefined)
const editingUnitCost = ref<number | ''>(0)
const addingEditUnit = ref(false)
const newEditUnitId = ref<number | null>(null)
const newEditUnitObj = ref<Pick<Unit, 'id' | 'name' | 'code'> | null>(null)
const newEditUnitConversion = ref<number | undefined>(1000)
const newEditUnitCost = ref<number | ''>(0)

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

const activeProduct = computed(() => detailProduct.value ?? props.product ?? null)

const defaultVariant = computed(() => activeProduct.value?.variants?.[0] ?? null)

const existingAdditionalUnits = computed(() => {
  return (defaultVariant.value?.units ?? []).filter((u) => !u.is_base)
})

const excludedNewUnitIds = computed(() => {
  const ids: number[] = []
  if (baseUnitId.value) ids.push(Number(baseUnitId.value))
  for (const au of existingAdditionalUnits.value) {
    if (au.unit?.id) ids.push(Number(au.unit.id))
  }
  return ids
})

const canEditUnitConversion = computed(() => {
  if (!isEdit.value) return true
  if (activeProduct.value?.can_edit_unit_conversion !== undefined) {
    return Boolean(activeProduct.value.can_edit_unit_conversion)
  }
  return true
})

const unitConversionLockReason = computed(
  () =>
    activeProduct.value?.unit_conversion_lock_reason ||
    'Rasio konversi satuan terkunci karena bahan baku sudah memiliki riwayat transaksi atau mutasi stok.',
)

function formatConversion(value: number | string | null | undefined): string {
  const num = Number(value ?? 0)
  if (!Number.isFinite(num)) return '0'
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 4,
  }).format(num)
}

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
    unitActionError.value = ''
    editingUnitId.value = null
    addingEditUnit.value = false
    newEditUnitId.value = null
    newEditUnitObj.value = null
    newEditUnitConversion.value = 1000
    newEditUnitCost.value = 0

    if (target) {
      detailProduct.value = target
      void productService
        .show(target.id)
        .then((fresh) => {
          if (props.open && props.product?.id === target.id) {
            detailProduct.value = fresh
          }
        })
        .catch(() => {
          // fallback to props.product
        })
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
      detailProduct.value = null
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

function startEditAdditionalUnit(au: { id: number; conversion_value: number; cost: number }) {
  unitActionError.value = ''
  addingEditUnit.value = false
  editingUnitId.value = au.id
  editingUnitConversion.value = Number(au.conversion_value)
  editingUnitCost.value = Number(au.cost ?? 0)
}

function cancelEditAdditionalUnit() {
  editingUnitId.value = null
  unitActionError.value = ''
}

async function saveEditAdditionalUnit(au: { id: number; conversion_value: number; unit: { name: string } }) {
  if (unitActionSaving.value || !activeProduct.value) return
  unitActionError.value = ''
  const nextConv = canEditUnitConversion.value
    ? Number(editingUnitConversion.value ?? 0)
    : Number(au.conversion_value)
  if (!Number.isFinite(nextConv) || nextConv <= 0) {
    unitActionError.value = 'Nilai konversi harus lebih dari 0.'
    return
  }
  const nextCost = editingUnitCost.value === '' ? 0 : Math.max(0, Number(editingUnitCost.value) || 0)

  unitActionSaving.value = true
  try {
    await productService.updateVariantUnit(au.id, {
      conversion_value: nextConv,
      cost: nextCost,
      default_price: 0,
    })
    detailProduct.value = await productService.show(activeProduct.value.id)
    editingUnitId.value = null
    toast.success(`Satuan beli "${au.unit.name}" berhasil diperbarui.`)
    emit('saved')
  } catch (err) {
    const normalized = normalizeError(err)
    unitActionError.value = normalized.errors.conversion_value || normalized.message || 'Gagal memperbarui satuan beli.'
    toast.error(unitActionError.value)
  } finally {
    unitActionSaving.value = false
  }
}

async function deleteAdditionalUnit(au: { id: number; unit: { name: string } }) {
  if (unitActionSaving.value || !activeProduct.value) return
  unitActionError.value = ''
  unitActionSaving.value = true
  try {
    await productService.deleteVariantUnit(au.id)
    detailProduct.value = await productService.show(activeProduct.value.id)
    if (editingUnitId.value === au.id) editingUnitId.value = null
    toast.success(`Satuan beli "${au.unit.name}" berhasil dihapus.`)
    emit('saved')
  } catch (err) {
    const normalized = normalizeError(err)
    unitActionError.value = normalized.errors.unit || normalized.message || 'Gagal menghapus satuan beli.'
    toast.error(unitActionError.value)
  } finally {
    unitActionSaving.value = false
  }
}

function openAddEditUnit() {
  unitActionError.value = ''
  editingUnitId.value = null
  newEditUnitId.value = null
  newEditUnitObj.value = null
  newEditUnitConversion.value = 1000
  const baseCost = cost.value === '' ? 0 : Math.max(0, Number(cost.value) || 0)
  newEditUnitCost.value = baseCost > 0 ? Math.round(baseCost * 1000) : 0
  addingEditUnit.value = true
}

async function saveNewEditUnit() {
  if (unitActionSaving.value || !activeProduct.value || !defaultVariant.value) return
  unitActionError.value = ''
  if (!newEditUnitId.value) {
    unitActionError.value = 'Pilih satuan beli terlebih dahulu.'
    return
  }
  const nextConv = Number(newEditUnitConversion.value ?? 0)
  if (!Number.isFinite(nextConv) || nextConv <= 0) {
    unitActionError.value = 'Nilai konversi harus lebih dari 0.'
    return
  }
  const nextCost = newEditUnitCost.value === '' ? 0 : Math.max(0, Number(newEditUnitCost.value) || 0)

  unitActionSaving.value = true
  try {
    await productService.addVariantUnit(defaultVariant.value.id, {
      unit_id: Number(newEditUnitId.value),
      conversion_value: nextConv,
      cost: nextCost,
      default_price: 0,
    })
    detailProduct.value = await productService.show(activeProduct.value.id)
    addingEditUnit.value = false
    newEditUnitId.value = null
    newEditUnitObj.value = null
    toast.success('Satuan beli berhasil ditambahkan.')
    emit('saved')
  } catch (err) {
    const normalized = normalizeError(err)
    unitActionError.value =
      normalized.errors.unit_id ||
      normalized.errors.conversion_value ||
      normalized.message ||
      'Gagal menambahkan satuan beli.'
    toast.error(unitActionError.value)
  } finally {
    unitActionSaving.value = false
  }
}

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
                1 {{ selectedPurchaseUnit.name }} = {{ formatConversion(purchaseConversion ?? 0) }} {{ selectedBaseUnit.name }} · HPP otomatis:
                <strong class="text-foreground">{{ formatRupiah(cost) }}</strong> / {{ selectedBaseUnit.name }}
              </p>
            </div>
          </div>

          <!-- Editable Conversion Panel on Edit Mode -->
          <div
            v-else
            class="rounded-xl border border-border/75 bg-muted/15 p-3.5 flex flex-col gap-2.5"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex flex-col gap-0.5">
                <span class="text-xs font-medium text-foreground">Konversi Satuan Beli Terdaftar</span>
                <span class="text-[11px] text-muted-foreground">
                  {{
                    canEditUnitConversion
                      ? 'Rasio konversi & harga beli masih dapat diubah karena belum ada transaksi.'
                      : unitConversionLockReason
                  }}
                </span>
              </div>
              <Button
                v-if="!addingEditUnit"
                type="button"
                variant="outline"
                size="xs"
                :disabled="unitActionSaving || !defaultVariant"
                @click="openAddEditUnit"
              >
                <Plus class="size-3.5 mr-1" />
                Tambah
              </Button>
            </div>

            <p v-if="unitActionError" class="text-xs text-destructive">
              {{ unitActionError }}
            </p>

            <div v-if="existingAdditionalUnits.length > 0" class="flex flex-col gap-2">
              <div
                v-for="au in existingAdditionalUnits"
                :key="au.id"
                class="rounded-lg border border-border/70 bg-background px-3 py-2"
              >
                <!-- Display row -->
                <div
                  v-if="editingUnitId !== au.id"
                  class="flex items-center justify-between gap-2"
                >
                  <p class="text-xs text-foreground tabular-nums">
                    1 {{ au.unit.name }} =
                    <strong>{{ formatConversion(au.conversion_value) }}</strong>
                    {{ selectedBaseUnit?.name || 'unit' }}
                    <span class="text-muted-foreground">({{ formatRupiah(au.cost) }})</span>
                  </p>
                  <div class="flex items-center gap-1 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      class="size-7 text-muted-foreground hover:text-foreground"
                      :disabled="unitActionSaving"
                      title="Ubah satuan beli"
                      @click="startEditAdditionalUnit(au)"
                    >
                      <Pencil class="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      class="size-7 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      :disabled="unitActionSaving || !canEditUnitConversion"
                      :title="canEditUnitConversion ? 'Hapus satuan beli' : 'Tidak dapat dihapus setelah ada transaksi'"
                      @click="deleteAdditionalUnit(au)"
                    >
                      <Trash2 class="size-3.5" />
                    </Button>
                  </div>
                </div>

                <!-- Inline edit row -->
                <div v-else class="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] items-end gap-2.5">
                  <Field>
                    <FieldLabel class="text-[11px]">
                      1 {{ au.unit.name }} = ... {{ selectedBaseUnit?.name || 'unit' }}
                    </FieldLabel>
                    <NumberField
                      :model-value="editingUnitConversion"
                      :min="0"
                      :step="1"
                      :step-snapping="false"
                      :disabled="!canEditUnitConversion || unitActionSaving"
                      :format-options="{ maximumFractionDigits: 4 }"
                      locale="id-ID"
                      @update:model-value="(val) => (editingUnitConversion = val === undefined || Number.isNaN(val) ? undefined : val)"
                    >
                      <NumberFieldContent class="bg-background">
                        <NumberFieldDecrement />
                        <NumberFieldInput class="tabular-nums" />
                        <NumberFieldIncrement />
                      </NumberFieldContent>
                    </NumberField>
                  </Field>

                  <Field>
                    <FieldLabel class="text-[11px]">Harga Beli / {{ au.unit.name }}</FieldLabel>
                    <MoneyInput
                      v-model="editingUnitCost"
                      class="bg-background"
                      :disabled="unitActionSaving"
                    />
                  </Field>

                  <div class="flex items-center gap-1 pb-0.5">
                    <Button
                      type="button"
                      size="icon-sm"
                      class="size-8"
                      :disabled="unitActionSaving"
                      title="Simpan perubahan"
                      @click="saveEditAdditionalUnit(au)"
                    >
                      <Spinner v-if="unitActionSaving" class="size-3.5" />
                      <Check v-else class="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      class="size-8"
                      :disabled="unitActionSaving"
                      title="Batal"
                      @click="cancelEditAdditionalUnit"
                    >
                      <X class="size-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            <p v-else-if="!addingEditUnit" class="text-[11px] text-muted-foreground">
              Belum ada satuan beli tambahan. Klik <strong>Tambah</strong> jika bahan ini dibeli dalam satuan lebih besar (mis. Kg, Dus, Galon).
            </p>

            <!-- Inline Add Unit Row -->
            <div
              v-if="addingEditUnit"
              class="rounded-lg border border-primary/30 bg-background p-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5"
            >
              <Field>
                <FieldLabel class="text-[11px]" required>Satuan Beli</FieldLabel>
                <ServerComboBox
                  :key="`edit-add-unit-${formSessionKey}`"
                  v-model="newEditUnitId"
                  :fetcher="unitFetcher"
                  label-key="display_label"
                  :exclude-values="excludedNewUnitIds"
                  placeholder="Mis. Kg, Dus"
                  search-placeholder="Cari satuan..."
                  empty-text="Satuan tidak ditemukan."
                  @select="(opt) => { newEditUnitObj = opt ? { id: Number(opt.id), name: String(opt.name), code: String(opt.code ?? '') } : null }"
                />
              </Field>

              <Field>
                <FieldLabel class="text-[11px]" required>
                  Isi ({{ selectedBaseUnit?.name || 'unit' }})
                </FieldLabel>
                <NumberField
                  :model-value="newEditUnitConversion"
                  :min="0"
                  :step="1"
                  :step-snapping="false"
                  :format-options="{ maximumFractionDigits: 4 }"
                  locale="id-ID"
                  @update:model-value="(val) => (newEditUnitConversion = val === undefined || Number.isNaN(val) ? undefined : val)"
                >
                  <NumberFieldContent class="bg-background">
                    <NumberFieldDecrement />
                    <NumberFieldInput placeholder="1.000" class="tabular-nums" />
                    <NumberFieldIncrement />
                  </NumberFieldContent>
                </NumberField>
              </Field>

              <Field>
                <FieldLabel class="text-[11px]">Harga Beli / {{ newEditUnitObj?.name || 'Satuan' }}</FieldLabel>
                <MoneyInput
                  v-model="newEditUnitCost"
                  class="bg-background"
                  placeholder="150.000"
                />
              </Field>

              <div class="sm:col-span-3 flex items-center justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  :disabled="unitActionSaving"
                  @click="addingEditUnit = false; unitActionError = ''"
                >
                  Batal
                </Button>
                <Button
                  type="button"
                  size="xs"
                  :disabled="unitActionSaving"
                  @click="saveNewEditUnit"
                >
                  <Spinner v-if="unitActionSaving" class="size-3 mr-1" />
                  Simpan Satuan
                </Button>
              </div>
            </div>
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
