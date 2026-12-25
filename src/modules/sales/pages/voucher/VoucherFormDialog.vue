<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { DatePicker } from '@/components/ui/date-picker'
import { MoneyInput } from '@/components/ui/input-group'
import ServerMultiComboBox from '@/components/server-combobox/ServerMultiComboBox.vue'
import type { ComboboxFetcher } from '@/core/composables/useComboBox'
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@/components/ui/number-field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { promotionService } from '../../services/promotion.service'
import { voucherService } from '../../services/voucher.service'
import type {
  PromotionFormOptions,
  PromotionScope,
  PromotionScopeMode,
  PromotionTarget,
  PromotionTargetOption,
} from '../../types/promotion.types'
import type { SalesOrderType } from '../../types/sales.types'
import type { Voucher, VoucherCodeType, VoucherPayload } from '../../types/voucher.types'
import { extractApiError } from '../../utils/format'

type BuyTargetMode = 'all' | 'category' | 'brand' | 'product' | 'mixed'

const props = defineProps<{
  open: boolean
  editing: Voucher | null
  options: PromotionFormOptions
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'saved'): void
}>()

const saving = ref(false)
const fieldErrors = ref<Record<string, string[]>>({})

const ORDER_TYPE_OPTIONS: Array<{ value: SalesOrderType; label: string }> = [
  { value: 'retail', label: 'Reguler / Retail' },
  { value: 'dine_in', label: 'Dine-in' },
  { value: 'takeaway', label: 'Takeaway' },
  { value: 'delivery', label: 'Delivery' },
]

const BUY_TARGET_MODES: Array<{ value: BuyTargetMode; label: string }> = [
  { value: 'all', label: 'Semua Produk' },
  { value: 'category', label: 'Kategori' },
  { value: 'brand', label: 'Brand' },
  { value: 'product', label: 'Produk Tertentu' },
  { value: 'mixed', label: 'Kombinasi' },
]

const categoryFetcher: ComboboxFetcher = async (search, _params, opts) =>
  promotionService.searchTargets('category', search, 25, opts?.signal as AbortSignal | undefined)

const brandFetcher: ComboboxFetcher = async (search, _params, opts) =>
  promotionService.searchTargets('brand', search, 25, opts?.signal as AbortSignal | undefined)

const productFetcher: ComboboxFetcher = async (search, _params, opts) =>
  promotionService.searchTargets('product', search, 25, opts?.signal as AbortSignal | undefined)

const buyTargetMode = ref<BuyTargetMode>('all')
const initialBuyCategories = ref<PromotionTargetOption[]>([])
const initialBuyBrands = ref<PromotionTargetOption[]>([])
const initialBuyProducts = ref<PromotionTargetOption[]>([])

const form = reactive({
  name: '',
  description: '',
  code_type: 'public_single' as VoucherCodeType,
  public_code: '',
  code_prefix: 'VCR',
  generate_count: 20,
  promo_type: 'order_discount' as 'order_discount' | 'item_discount',
  discount_type: 'percentage' as 'percentage' | 'fixed',
  discount_value: 15 as number | '',
  max_discount_amount: '' as number | '',
  min_order_amount: '' as number | '',
  min_order_qty: '' as number | '',
  total_quota: '' as number | '',
  per_customer_limit: '' as number | '',
  allow_promo_stacking: false,
  starts_at: null as string | null,
  ends_at: null as string | null,
  is_active: true,

  // Scopes
  branch_ids: [] as number[],
  order_types: [] as SalesOrderType[],
  price_list_mode: 'exclude' as PromotionScopeMode,
  price_list_ids: [] as number[],

  // Targets (when promo_type === 'item_discount')
  buy_category_ids: [] as Array<string | number>,
  buy_brand_ids: [] as Array<string | number>,
  buy_product_ids: [] as Array<string | number>,
})

const isEditing = computed(() => Boolean(props.editing))

function toInitialOption(t: PromotionTarget): PromotionTargetOption {
  const id = Number(t.target_id)
  return { id, name: t.target_name || `#${id}` }
}

function toTargetOptions(opts: Record<string, unknown>[]): PromotionTargetOption[] {
  return opts.map((o) => ({
    id: Number(o.id),
    name: String(o.name ?? o.id),
    subtitle: typeof o.subtitle === 'string' ? o.subtitle : null,
  }))
}

function resetForm() {
  fieldErrors.value = {}
  initialBuyCategories.value = []
  initialBuyBrands.value = []
  initialBuyProducts.value = []

  const v = props.editing
  if (!v) {
    form.name = ''
    form.description = ''
    form.code_type = 'public_single'
    form.public_code = ''
    form.code_prefix = 'VCR'
    form.generate_count = 20
    form.promo_type = 'order_discount'
    form.discount_type = 'percentage'
    form.discount_value = 15
    form.max_discount_amount = ''
    form.min_order_amount = ''
    form.min_order_qty = ''
    form.total_quota = ''
    form.per_customer_limit = ''
    form.allow_promo_stacking = false
    form.starts_at = null
    form.ends_at = null
    form.is_active = true
    form.branch_ids = []
    form.order_types = []
    form.price_list_mode = 'exclude'
    form.price_list_ids = []
    form.buy_category_ids = []
    form.buy_brand_ids = []
    form.buy_product_ids = []
    buyTargetMode.value = 'all'
    return
  }

  form.name = v.name
  form.description = v.description ?? ''
  form.code_type = v.code_type
  form.public_code = v.public_code ?? ''
  form.code_prefix = v.code_prefix ?? 'VCR'
  form.generate_count = 20
  form.promo_type = v.promo_type ?? 'order_discount'
  form.discount_type = v.discount_type ?? 'percentage'
  form.discount_value = Number(v.discount_value || 0)
  form.max_discount_amount = v.max_discount_amount ?? ''
  form.min_order_amount = v.min_order_amount ?? ''
  form.min_order_qty = v.min_order_qty ?? ''
  form.total_quota = v.total_quota ?? ''
  form.per_customer_limit = v.per_customer_limit ?? ''
  form.allow_promo_stacking = Boolean(v.allow_promo_stacking)
  form.starts_at = v.starts_at ? v.starts_at.slice(0, 10) : null
  form.ends_at = v.ends_at ? v.ends_at.slice(0, 10) : null
  form.is_active = Boolean(v.is_active)

  const scopes = v.scopes ?? []
  form.branch_ids = scopes
    .filter((s) => s.scope_type === 'branch')
    .map((s) => Number(s.scope_value))
    .filter((id) => id > 0)
  form.order_types = scopes
    .filter((s) => s.scope_type === 'order_type')
    .map((s) => s.scope_value as SalesOrderType)
  const plScopes = scopes.filter((s) => s.scope_type === 'price_list')
  form.price_list_mode = plScopes[0]?.mode ?? 'exclude'
  form.price_list_ids = plScopes.map((s) => Number(s.scope_value)).filter((id) => id > 0)

  const targets = v.targets ?? []
  const cats = targets.filter((t) => t.target_type === 'category' && t.target_id)
  const brands = targets.filter((t) => t.target_type === 'brand' && t.target_id)
  const prods = targets.filter((t) => t.target_type === 'product' && t.target_id)

  form.buy_category_ids = cats.map((t) => Number(t.target_id))
  form.buy_brand_ids = brands.map((t) => Number(t.target_id))
  form.buy_product_ids = prods.map((t) => Number(t.target_id))
  initialBuyCategories.value = cats.map(toInitialOption)
  initialBuyBrands.value = brands.map(toInitialOption)
  initialBuyProducts.value = prods.map(toInitialOption)

  const kinds = [
    cats.length > 0 ? 'category' : null,
    brands.length > 0 ? 'brand' : null,
    prods.length > 0 ? 'product' : null,
  ].filter(Boolean) as BuyTargetMode[]

  if (kinds.length === 0) buyTargetMode.value = 'all'
  else if (kinds.length === 1) buyTargetMode.value = kinds[0]!
  else buyTargetMode.value = 'mixed'
}

watch(
  () => [props.open, props.editing],
  ([isOpen]) => {
    if (isOpen) resetForm()
  },
  { immediate: true },
)

function toggleNumber(arr: number[], val: number): number[] {
  return arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val]
}

function toggleOrderType(val: SalesOrderType) {
  form.order_types = form.order_types.includes(val)
    ? form.order_types.filter((x) => x !== val)
    : [...form.order_types, val]
}

function firstError(field: string): string | null {
  return fieldErrors.value[field]?.[0] ?? null
}

async function handleSubmit() {
  saving.value = true
  fieldErrors.value = {}
  try {
    const scopes: PromotionScope[] = []
    for (const id of form.branch_ids) {
      scopes.push({ scope_type: 'branch', scope_value: String(id), mode: 'include' })
    }
    for (const ot of form.order_types) {
      scopes.push({ scope_type: 'order_type', scope_value: ot, mode: 'include' })
    }
    for (const plId of form.price_list_ids) {
      scopes.push({ scope_type: 'price_list', scope_value: String(plId), mode: form.price_list_mode })
    }

    const targets: PromotionTarget[] = []
    if (form.promo_type === 'item_discount') {
      if (buyTargetMode.value === 'category' || buyTargetMode.value === 'mixed') {
        for (const id of form.buy_category_ids) {
          targets.push({ role: 'buy_condition', target_type: 'category', target_id: Number(id) })
        }
      }
      if (buyTargetMode.value === 'brand' || buyTargetMode.value === 'mixed') {
        for (const id of form.buy_brand_ids) {
          targets.push({ role: 'buy_condition', target_type: 'brand', target_id: Number(id) })
        }
      }
      if (buyTargetMode.value === 'product' || buyTargetMode.value === 'mixed') {
        for (const id of form.buy_product_ids) {
          targets.push({ role: 'buy_condition', target_type: 'product', target_id: Number(id) })
        }
      }
    }

    const payload: VoucherPayload = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      code_type: form.code_type,
      public_code: form.code_type === 'public_single' ? form.public_code.trim().toUpperCase() : null,
      code_prefix: form.code_type === 'unique_batch' ? (form.code_prefix.trim().toUpperCase() || 'VCR') : null,
      generate_count: !isEditing.value && form.code_type === 'unique_batch' ? Number(form.generate_count || 10) : null,
      promo_type: form.promo_type,
      discount_type: form.discount_type,
      discount_value: Number(form.discount_value || 0),
      max_discount_amount: form.max_discount_amount !== '' && Number(form.max_discount_amount) > 0 ? Number(form.max_discount_amount) : null,
      min_order_amount: form.promo_type === 'order_discount' && form.min_order_amount !== '' && Number(form.min_order_amount) > 0
        ? Number(form.min_order_amount)
        : null,
      min_order_qty: form.promo_type === 'order_discount' && form.min_order_qty !== '' && Number(form.min_order_qty) > 0
        ? Number(form.min_order_qty)
        : null,
      total_quota: form.code_type === 'public_single' && form.total_quota !== '' && Number(form.total_quota) > 0
        ? Number(form.total_quota)
        : null,
      per_customer_limit: form.per_customer_limit !== '' && Number(form.per_customer_limit) > 0
        ? Number(form.per_customer_limit)
        : null,
      allow_promo_stacking: form.allow_promo_stacking,
      starts_at: form.starts_at ? `${form.starts_at}T00:00:00` : null,
      ends_at: form.ends_at ? `${form.ends_at}T23:59:59` : null,
      is_active: form.is_active,
      scopes,
      targets,
    }

    if (props.editing) {
      const res = await voucherService.update(props.editing.id, payload)
      toast.success(res.message || 'Voucher berhasil diperbarui.')
    } else {
      const res = await voucherService.create(payload)
      toast.success(res.message || 'Voucher berhasil dibuat.')
    }

    emit('saved')
    emit('update:open', false)
  } catch (err: unknown) {
    const maybeAxios = err as { response?: { status?: number; data?: { errors?: Record<string, string[]> } } }
    if (maybeAxios?.response?.status === 422 && maybeAxios.response.data?.errors) {
      fieldErrors.value = maybeAxios.response.data.errors
    }
    toast.error(extractApiError(err, 'Gagal menyimpan voucher.'))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent
      class="sm:max-w-2xl p-0 gap-0 overflow-hidden max-h-[92vh] flex flex-col"
      @pointer-down-outside.prevent
      @interact-outside.prevent
    >
      <DialogHeader class="px-6 py-4 border-b bg-muted/30 shrink-0">
        <DialogTitle class="text-base font-semibold tracking-tight">
          {{ isEditing ? 'Ubah Voucher' : 'Buat Voucher Baru' }}
        </DialogTitle>
        <DialogDescription class="text-xs">
          Buat kode voucher umum untuk dibagikan ke pelanggan atau kode unik sekali pakai yang bisa ditukarkan di kasir.
        </DialogDescription>
      </DialogHeader>

      <form class="flex-1 overflow-y-auto px-6 py-5 space-y-5" @submit.prevent="handleSubmit">
        <!-- Identitas & Jenis Kode -->
        <div class="space-y-4">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div class="space-y-1.5">
              <Label for="voucher-name" class="text-xs font-medium">Nama Voucher *</Label>
              <Input
                id="voucher-name"
                v-model="form.name"
                placeholder="Contoh: Voucher Member Baru 20%"
                class="h-9 w-full text-xs"
                :aria-invalid="Boolean(firstError('name'))"
                required
              />
              <p v-if="firstError('name')" class="text-[11px] text-destructive">{{ firstError('name') }}</p>
            </div>
            <div class="space-y-1.5">
              <Label for="voucher-desc" class="text-xs font-medium">Catatan Singkat (Opsional)</Label>
              <Input
                id="voucher-desc"
                v-model="form.description"
                placeholder="Keterangan syarat voucher..."
                class="h-9 w-full text-xs"
              />
            </div>
          </div>

          <!-- Jenis Kode -->
          <div class="space-y-2">
            <Label class="text-xs font-medium">Jenis Kode Voucher</Label>
            <div class="grid grid-cols-2 gap-2 rounded-xl bg-muted/50 p-1 border">
              <button
                type="button"
                class="h-9 rounded-lg px-3 text-xs font-medium transition-all"
                :class="
                  form.code_type === 'public_single'
                    ? 'bg-background text-foreground shadow-xs ring-1 ring-border'
                    : 'text-muted-foreground hover:text-foreground'
                "
                :disabled="isEditing"
                @click="form.code_type = 'public_single'"
              >
                Kode Umum (1 Kode Ramai-Ramai)
              </button>
              <button
                type="button"
                class="h-9 rounded-lg px-3 text-xs font-medium transition-all"
                :class="
                  form.code_type === 'unique_batch'
                    ? 'bg-background text-foreground shadow-xs ring-1 ring-border'
                    : 'text-muted-foreground hover:text-foreground'
                "
                :disabled="isEditing"
                @click="form.code_type = 'unique_batch'"
              >
                Kode Unik Massal (Sekali Pakai)
              </button>
            </div>
          </div>

          <div v-if="form.code_type === 'public_single'" class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div class="space-y-1.5">
              <Label for="voucher-public-code" class="text-xs font-medium">Kode Voucher *</Label>
              <Input
                id="voucher-public-code"
                v-model="form.public_code"
                placeholder="Contoh: HEMAT20"
                class="h-9 w-full text-xs uppercase font-sans tracking-tight"
                :aria-invalid="Boolean(firstError('public_code'))"
                required
              />
              <p v-if="firstError('public_code')" class="text-[11px] text-destructive">{{ firstError('public_code') }}</p>
            </div>
            <div class="space-y-1.5">
              <Label class="text-xs font-medium">Kuota Total Pemakaian (Opsional)</Label>
              <NumberField
                class="w-full"
                :model-value="form.total_quota === '' ? undefined : Number(form.total_quota)"
                :min="1"
                @update:model-value="(v) => { form.total_quota = v === undefined || Number.isNaN(v) ? '' : v }"
              >
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput class="h-9 text-xs tabular-nums" placeholder="Tak terbatas" />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
            </div>
          </div>

          <div v-else class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start rounded-xl border bg-muted/15 p-3.5">
            <div class="space-y-1.5">
              <Label for="voucher-prefix" class="text-xs font-medium">Awalan Kode</Label>
              <Input
                id="voucher-prefix"
                v-model="form.code_prefix"
                placeholder="VIP"
                maxlength="20"
                :disabled="isEditing"
                class="h-9 w-full text-xs uppercase font-sans tracking-tight bg-background"
              />
              <p class="text-[11px] text-muted-foreground">Contoh hasil: {{ (form.code_prefix || 'VCR').toUpperCase() }}-8K4M2P</p>
            </div>
            <div v-if="!isEditing" class="space-y-1.5">
              <Label class="text-xs font-medium">Jumlah Kode Dibuat Awal *</Label>
              <NumberField v-model="form.generate_count" class="w-full" :min="1" :max="1000">
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput class="h-9 text-xs tabular-nums bg-background" />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
              <p class="text-[11px] text-muted-foreground">Bisa tambah lagi atau unduh CSV setelah voucher tersimpan.</p>
            </div>
            <div v-else class="flex items-center text-xs text-muted-foreground pt-5">
              Gunakan menu <strong>Kelola Kode Unik</strong> di tabel voucher untuk menambah atau mengunduh kode.
            </div>
          </div>
        </div>

        <Separator />

        <!-- Manfaat Potongan -->
        <div class="space-y-4">
          <p class="text-xs font-semibold text-foreground">Besar Potongan &amp; Syarat</p>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
            <div class="space-y-1.5">
              <Label class="text-xs font-medium">Berlaku Untuk *</Label>
              <Select v-model="form.promo_type">
                <SelectTrigger class="w-full data-[size=default]:h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="order_discount">Total Belanja (Nota)</SelectItem>
                  <SelectItem value="item_discount">Produk / Kategori / Brand</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div class="space-y-1.5">
              <Label class="text-xs font-medium">Tipe Potongan *</Label>
              <Select v-model="form.discount_type">
                <SelectTrigger class="w-full data-[size=default]:h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="percentage">Persentase (%)</SelectItem>
                  <SelectItem value="fixed">Nominal (Rp)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div class="space-y-1.5">
              <Label class="text-xs font-medium">
                {{ form.discount_type === 'percentage' ? 'Nilai (%) *' : 'Nominal (Rp) *' }}
              </Label>
              <NumberField
                v-if="form.discount_type === 'percentage'"
                class="w-full"
                :model-value="Number(form.discount_value || 0)"
                :min="1"
                :max="100"
                @update:model-value="(v) => { form.discount_value = v ?? 0 }"
              >
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput class="h-9 text-xs tabular-nums" />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
              <MoneyInput v-else v-model="form.discount_value" class="h-9 w-full" input-class="text-xs" />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
            <div class="space-y-1.5">
              <Label class="text-xs font-medium">Maks. Potongan (Opsional)</Label>
              <MoneyInput v-model="form.max_discount_amount" class="h-9 w-full" input-class="text-xs" placeholder="Tanpa batas" />
            </div>
            <div v-if="form.promo_type === 'order_discount'" class="space-y-1.5">
              <Label class="text-xs font-medium">Minimal Belanja (Rp)</Label>
              <MoneyInput v-model="form.min_order_amount" class="h-9 w-full" input-class="text-xs" placeholder="Tanpa minimal" />
            </div>
            <div class="space-y-1.5">
              <Label class="text-xs font-medium">Batas per Pelanggan (Opsional)</Label>
              <NumberField
                class="w-full"
                :model-value="form.per_customer_limit === '' ? undefined : Number(form.per_customer_limit)"
                :min="1"
                @update:model-value="(v) => { form.per_customer_limit = v === undefined || Number.isNaN(v) ? '' : v }"
              >
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput class="h-9 text-xs tabular-nums" placeholder="Bebas" />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
            </div>
          </div>
        </div>

        <!-- Target Produk / Kategori / Brand (khusus item_discount) -->
        <template v-if="form.promo_type === 'item_discount'">
          <Separator />
          <div class="space-y-3.5">
            <div class="space-y-1">
              <p class="text-xs font-semibold text-foreground">Berlaku untuk Produk</p>
              <p class="text-[11px] text-muted-foreground">
                Pilih apakah voucher berlaku untuk semua produk atau hanya kategori, brand, maupun produk tertentu.
              </p>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-5 gap-1.5 rounded-xl bg-muted/50 p-1 border">
              <button
                v-for="mode in BUY_TARGET_MODES"
                :key="mode.value"
                type="button"
                class="h-8 rounded-lg px-2 text-[11px] font-medium transition-all"
                :class="
                  buyTargetMode === mode.value
                    ? 'bg-background text-foreground shadow-xs ring-1 ring-border'
                    : 'text-muted-foreground hover:text-foreground'
                "
                @click="buyTargetMode = mode.value"
              >
                {{ mode.label }}
              </button>
            </div>

            <div
              v-if="buyTargetMode === 'all'"
              class="rounded-xl border border-dashed bg-muted/20 px-3.5 py-2.5 text-xs text-muted-foreground"
            >
              Voucher berlaku untuk <strong>seluruh produk</strong> yang aktif dijual.
            </div>

            <div v-else class="space-y-3.5 rounded-xl border bg-muted/15 p-3.5">
              <div v-if="buyTargetMode === 'category' || buyTargetMode === 'mixed'" key="v-buy-cat-wrap" class="space-y-1.5">
                <Label class="text-xs font-medium">Pilih Kategori</Label>
                <ServerMultiComboBox
                  key="v-buy-cat-box"
                  v-model="form.buy_category_ids"
                  :fetcher="categoryFetcher"
                  :initial-options="initialBuyCategories"
                  :debounce="300"
                  :max-visible-chips="6"
                  class="h-9"
                  placeholder="Cari & pilih kategori..."
                  search-placeholder="Ketik nama kategori..."
                  empty-text="Kategori tidak ditemukan."
                  selected-label="kategori dipilih"
                  @update:selected-options="(opts) => { initialBuyCategories = toTargetOptions(opts) }"
                />
              </div>

              <div v-if="buyTargetMode === 'brand' || buyTargetMode === 'mixed'" key="v-buy-brand-wrap" class="space-y-1.5">
                <Label class="text-xs font-medium">Pilih Brand / Merek</Label>
                <ServerMultiComboBox
                  key="v-buy-brand-box"
                  v-model="form.buy_brand_ids"
                  :fetcher="brandFetcher"
                  :initial-options="initialBuyBrands"
                  :debounce="300"
                  :max-visible-chips="6"
                  class="h-9"
                  placeholder="Cari & pilih brand..."
                  search-placeholder="Ketik nama brand..."
                  empty-text="Brand tidak ditemukan."
                  selected-label="brand dipilih"
                  @update:selected-options="(opts) => { initialBuyBrands = toTargetOptions(opts) }"
                />
              </div>

              <div v-if="buyTargetMode === 'product' || buyTargetMode === 'mixed'" key="v-buy-prod-wrap" class="space-y-1.5">
                <Label class="text-xs font-medium">Pilih Produk Tertentu</Label>
                <ServerMultiComboBox
                  key="v-buy-prod-box"
                  v-model="form.buy_product_ids"
                  :fetcher="productFetcher"
                  :initial-options="initialBuyProducts"
                  :debounce="300"
                  :max-visible-chips="6"
                  class="h-9"
                  placeholder="Cari & pilih produk..."
                  search-placeholder="Ketik nama atau kode produk..."
                  empty-text="Produk tidak ditemukan."
                  selected-label="produk dipilih"
                  @update:selected-options="(opts) => { initialBuyProducts = toTargetOptions(opts) }"
                >
                  <template #option="{ option }">
                    <div class="flex items-center justify-between gap-2 min-w-0">
                      <span class="truncate text-xs">{{ option.name }}</span>
                      <Badge v-if="option.subtitle" variant="outline" class="text-[10px] shrink-0 font-normal">
                        {{ option.subtitle }}
                      </Badge>
                    </div>
                  </template>
                </ServerMultiComboBox>
              </div>
            </div>
          </div>
        </template>

        <Separator />

        <!-- Masa Berlaku & Cakupan -->
        <div class="space-y-4">
          <p class="text-xs font-semibold text-foreground">Masa Berlaku &amp; Cakupan</p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div class="space-y-1.5">
              <Label class="text-xs font-medium">Tanggal Mulai (Opsional)</Label>
              <DatePicker v-model="form.starts_at" class="h-9 w-full" placeholder="Langsung aktif" clearable />
            </div>
            <div class="space-y-1.5">
              <Label class="text-xs font-medium">Tanggal Berakhir (Opsional)</Label>
              <DatePicker v-model="form.ends_at" class="h-9 w-full" :min-date="form.starts_at ?? undefined" placeholder="Tanpa batas akhir" clearable />
            </div>
          </div>

          <div v-if="options.branches.length > 0" class="space-y-1.5">
            <Label class="text-[11px] text-muted-foreground">Cabang (Kosongkan = Semua Cabang)</Label>
            <div class="flex flex-wrap gap-1.5">
              <Button
                v-for="b in options.branches"
                :key="b.id"
                type="button"
                size="xs"
                :variant="form.branch_ids.includes(b.id) ? 'default' : 'outline'"
                class="rounded-full text-[11px]"
                @click="form.branch_ids = toggleNumber(form.branch_ids, b.id)"
              >
                {{ b.name }}
              </Button>
            </div>
          </div>

          <div class="space-y-1.5">
            <Label class="text-[11px] text-muted-foreground">Tipe Pesanan (Kosongkan = Semua Tipe)</Label>
            <div class="flex flex-wrap gap-1.5">
              <Button
                v-for="ot in ORDER_TYPE_OPTIONS"
                :key="ot.value"
                type="button"
                size="xs"
                :variant="form.order_types.includes(ot.value) ? 'default' : 'outline'"
                class="rounded-full text-[11px]"
                @click="toggleOrderType(ot.value)"
              >
                {{ ot.label }}
              </Button>
            </div>
          </div>

          <div v-if="options.price_lists.length > 0" class="space-y-2.5 rounded-xl border bg-muted/20 p-3.5">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <Label class="text-xs font-medium">Daftar Harga (misal: GoFood, GrabFood, Harga Member)</Label>
              <Select v-model="form.price_list_mode">
                <SelectTrigger class="w-[185px] data-[size=default]:h-8 text-[11px] bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="exclude">Kecualikan yang dipilih</SelectItem>
                  <SelectItem value="include">Hanya berlaku di pilihan</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <Button
                v-for="pl in options.price_lists"
                :key="pl.id"
                type="button"
                size="xs"
                :variant="form.price_list_ids.includes(pl.id) ? (form.price_list_mode === 'exclude' ? 'destructive' : 'default') : 'outline'"
                class="rounded-full text-[11px]"
                @click="form.price_list_ids = toggleNumber(form.price_list_ids, pl.id)"
              >
                {{ pl.name }}
              </Button>
            </div>
          </div>

          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div class="flex items-center gap-2.5">
              <Switch id="voucher-stack-promo" v-model="form.allow_promo_stacking" />
              <Label for="voucher-stack-promo" class="text-xs cursor-pointer">Bisa digabung dengan promo otomatis</Label>
            </div>
            <div class="flex items-center gap-2.5">
              <Switch id="voucher-is-active" v-model="form.is_active" />
              <Label for="voucher-is-active" class="text-xs font-medium cursor-pointer">Voucher Aktif</Label>
            </div>
          </div>
        </div>
      </form>

      <DialogFooter class="mx-0 mb-0 rounded-none px-6 py-4 border-t bg-muted/30 shrink-0 sm:items-center gap-2.5">
        <Button type="button" variant="outline" class="h-9 px-4" :disabled="saving" @click="emit('update:open', false)">
          Batal
        </Button>
        <Button type="button" class="h-9 px-5" :disabled="saving" @click="handleSubmit">
          {{ saving ? 'Menyimpan...' : isEditing ? 'Simpan Perubahan' : 'Buat Voucher' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
