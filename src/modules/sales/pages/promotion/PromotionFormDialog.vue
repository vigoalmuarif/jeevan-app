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
import type {
  Promotion,
  PromotionFormOptions,
  PromotionPayload,
  PromotionScope,
  PromotionScopeMode,
  PromotionStackingMode,
  PromotionTarget,
  PromotionTargetOption,
  PromotionType,
} from '../../types/promotion.types'
import type { SalesOrderType } from '../../types/sales.types'
import { extractApiError } from '../../utils/format'

type BuyTargetMode = 'all' | 'category' | 'brand' | 'product' | 'mixed'
type RewardTargetMode = 'same_pool' | 'category' | 'brand' | 'product'

const props = defineProps<{
  open: boolean
  editing: Promotion | null
  options: PromotionFormOptions
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'saved'): void
}>()

const saving = ref(false)
const fieldErrors = ref<Record<string, string[]>>({})

const DAY_OPTIONS = [
  { value: 1, label: 'Sen' },
  { value: 2, label: 'Sel' },
  { value: 3, label: 'Rab' },
  { value: 4, label: 'Kam' },
  { value: 5, label: 'Jum' },
  { value: 6, label: 'Sab' },
  { value: 7, label: 'Min' },
]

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

const REWARD_TARGET_MODES: Array<{ value: RewardTargetMode; label: string }> = [
  { value: 'same_pool', label: 'Sama dengan Syarat' },
  { value: 'category', label: 'Kategori' },
  { value: 'brand', label: 'Brand' },
  { value: 'product', label: 'Produk Tertentu' },
]

// Lazy server-side fetchers (dipanggil hanya saat combobox dibuka / diketik — optimal untuk ribuan produk)
const categoryFetcher: ComboboxFetcher = async (search, _params, opts) =>
  promotionService.searchTargets('category', search, 25, opts?.signal as AbortSignal | undefined)

const brandFetcher: ComboboxFetcher = async (search, _params, opts) =>
  promotionService.searchTargets('brand', search, 25, opts?.signal as AbortSignal | undefined)

const productFetcher: ComboboxFetcher = async (search, _params, opts) =>
  promotionService.searchTargets('product', search, 25, opts?.signal as AbortSignal | undefined)

const buyTargetMode = ref<BuyTargetMode>('all')
const rewardTargetMode = ref<RewardTargetMode>('same_pool')

// Initial hydrated options untuk edit mode agar nama item langsung muncul tanpa fetch ulang seluruh katalog
const initialBuyCategories = ref<PromotionTargetOption[]>([])
const initialBuyBrands = ref<PromotionTargetOption[]>([])
const initialBuyProducts = ref<PromotionTargetOption[]>([])
const initialGetCategories = ref<PromotionTargetOption[]>([])
const initialGetBrands = ref<PromotionTargetOption[]>([])
const initialGetProducts = ref<PromotionTargetOption[]>([])

const form = reactive({
  code: '',
  name: '',
  description: '',
  promo_type: 'item_discount' as PromotionType,
  discount_type: 'percentage' as 'percentage' | 'fixed',
  discount_value: 20 as number | '',
  max_discount_amount: '' as number | '',
  min_order_amount: '' as number | '',
  min_order_qty: '' as number | '',
  buy_qty: 2,
  get_qty: 1,
  get_discount_percent: 100,
  bundle_qty: 3,
  bundle_price: 25000 as number | '',
  max_cycles: '' as number | '',
  priority: 10,
  stacking_mode: 'exclusive' as PromotionStackingMode,
  allow_manual_discount_stacking: true,
  starts_at: null as string | null,
  ends_at: null as string | null,
  active_days: [] as number[],
  active_time_start: '',
  active_time_end: '',
  max_uses_total: '' as number | '',
  max_uses_per_customer: '' as number | '',
  is_active: true,

  // Scopes
  branch_ids: [] as number[],
  order_types: [] as SalesOrderType[],
  price_list_mode: 'exclude' as PromotionScopeMode,
  price_list_ids: [] as number[],

  // Targets (Buy Condition)
  buy_category_ids: [] as Array<string | number>,
  buy_brand_ids: [] as Array<string | number>,
  buy_product_ids: [] as Array<string | number>,

  // Targets (Get Reward for BXGY cross-pool)
  get_category_ids: [] as Array<string | number>,
  get_brand_ids: [] as Array<string | number>,
  get_product_ids: [] as Array<string | number>,
})

const isEditing = computed(() => Boolean(props.editing))

function toInitialOption(t: PromotionTarget): PromotionTargetOption {
  const id = Number(t.target_id)
  return {
    id,
    name: t.target_name || `#${id}`,
  }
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
  initialGetCategories.value = []
  initialGetBrands.value = []
  initialGetProducts.value = []

  const p = props.editing
  if (!p) {
    form.code = ''
    form.name = ''
    form.description = ''
    form.promo_type = 'item_discount'
    form.discount_type = 'percentage'
    form.discount_value = 20
    form.max_discount_amount = ''
    form.min_order_amount = ''
    form.min_order_qty = ''
    form.buy_qty = 2
    form.get_qty = 1
    form.get_discount_percent = 100
    form.bundle_qty = 3
    form.bundle_price = 25000
    form.max_cycles = ''
    form.priority = 10
    form.stacking_mode = 'exclusive'
    form.allow_manual_discount_stacking = true
    form.starts_at = null
    form.ends_at = null
    form.active_days = []
    form.active_time_start = ''
    form.active_time_end = ''
    form.max_uses_total = ''
    form.max_uses_per_customer = ''
    form.is_active = true
    form.branch_ids = []
    form.order_types = []
    form.price_list_mode = 'exclude'
    form.price_list_ids = []
    form.buy_category_ids = []
    form.buy_brand_ids = []
    form.buy_product_ids = []
    form.get_category_ids = []
    form.get_brand_ids = []
    form.get_product_ids = []
    buyTargetMode.value = 'all'
    rewardTargetMode.value = 'same_pool'
    return
  }

  form.code = p.code
  form.name = p.name
  form.description = p.description ?? ''
  form.promo_type = p.promo_type
  form.discount_type = p.discount_type ?? 'percentage'
  form.discount_value = Number(p.discount_value || 0)
  form.max_discount_amount = p.max_discount_amount ?? ''
  form.min_order_amount = p.min_order_amount ?? ''
  form.min_order_qty = p.min_order_qty ?? ''
  form.buy_qty = Number(p.rules?.buy_qty ?? 2)
  form.get_qty = Number(p.rules?.get_qty ?? 1)
  form.get_discount_percent = Number(p.rules?.get_discount_percent ?? 100)
  form.bundle_qty = Number(p.rules?.bundle_qty ?? 3)
  form.bundle_price = p.rules?.bundle_price ?? 25000
  form.max_cycles = p.rules?.max_cycles ?? ''
  form.priority = Number(p.priority ?? 10)
  form.stacking_mode = p.stacking_mode
  form.allow_manual_discount_stacking = Boolean(p.allow_manual_discount_stacking)
  form.starts_at = p.starts_at ? p.starts_at.slice(0, 10) : null
  form.ends_at = p.ends_at ? p.ends_at.slice(0, 10) : null
  form.active_days = Array.isArray(p.active_days) ? [...p.active_days] : []
  form.active_time_start = p.active_time_start ?? ''
  form.active_time_end = p.active_time_end ?? ''
  form.max_uses_total = p.max_uses_total ?? ''
  form.max_uses_per_customer = p.max_uses_per_customer ?? ''
  form.is_active = Boolean(p.is_active)

  const scopes = p.scopes ?? []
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

  const targets = p.targets ?? []
  const buyCats = targets.filter((t) => t.role === 'buy_condition' && t.target_type === 'category' && t.target_id)
  const buyBrands = targets.filter((t) => t.role === 'buy_condition' && t.target_type === 'brand' && t.target_id)
  const buyProds = targets.filter((t) => t.role === 'buy_condition' && t.target_type === 'product' && t.target_id)

  form.buy_category_ids = buyCats.map((t) => Number(t.target_id))
  form.buy_brand_ids = buyBrands.map((t) => Number(t.target_id))
  form.buy_product_ids = buyProds.map((t) => Number(t.target_id))
  initialBuyCategories.value = buyCats.map(toInitialOption)
  initialBuyBrands.value = buyBrands.map(toInitialOption)
  initialBuyProducts.value = buyProds.map(toInitialOption)

  const activeBuyKinds = [
    buyCats.length > 0 ? 'category' : null,
    buyBrands.length > 0 ? 'brand' : null,
    buyProds.length > 0 ? 'product' : null,
  ].filter(Boolean) as BuyTargetMode[]

  if (activeBuyKinds.length === 0) {
    buyTargetMode.value = 'all'
  } else if (activeBuyKinds.length === 1) {
    buyTargetMode.value = activeBuyKinds[0]!
  } else {
    buyTargetMode.value = 'mixed'
  }

  const getCats = targets.filter((t) => t.role === 'get_reward' && t.target_type === 'category' && t.target_id)
  const getBrands = targets.filter((t) => t.role === 'get_reward' && t.target_type === 'brand' && t.target_id)
  const getProds = targets.filter((t) => t.role === 'get_reward' && t.target_type === 'product' && t.target_id)

  form.get_category_ids = getCats.map((t) => Number(t.target_id))
  form.get_brand_ids = getBrands.map((t) => Number(t.target_id))
  form.get_product_ids = getProds.map((t) => Number(t.target_id))
  initialGetCategories.value = getCats.map(toInitialOption)
  initialGetBrands.value = getBrands.map(toInitialOption)
  initialGetProducts.value = getProds.map(toInitialOption)

  if (getProds.length > 0) {
    rewardTargetMode.value = 'product'
  } else if (getCats.length > 0) {
    rewardTargetMode.value = 'category'
  } else if (getBrands.length > 0) {
    rewardTargetMode.value = 'brand'
  } else {
    rewardTargetMode.value = 'same_pool'
  }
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
    if (form.promo_type !== 'order_discount') {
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

      if (form.promo_type === 'bxgy') {
        if (rewardTargetMode.value === 'category') {
          for (const id of form.get_category_ids) {
            targets.push({ role: 'get_reward', target_type: 'category', target_id: Number(id) })
          }
        } else if (rewardTargetMode.value === 'brand') {
          for (const id of form.get_brand_ids) {
            targets.push({ role: 'get_reward', target_type: 'brand', target_id: Number(id) })
          }
        } else if (rewardTargetMode.value === 'product') {
          for (const id of form.get_product_ids) {
            targets.push({ role: 'get_reward', target_type: 'product', target_id: Number(id) })
          }
        }
      }
    }

    const payload: PromotionPayload = {
      code: form.code.trim().toUpperCase(),
      name: form.name.trim(),
      description: form.description.trim() || null,
      promo_type: form.promo_type,
      trigger_mode: 'automatic',
      priority: Number(form.priority || 10),
      stacking_mode: form.stacking_mode,
      allow_manual_discount_stacking: form.allow_manual_discount_stacking,
      starts_at: form.starts_at ? `${form.starts_at}T00:00:00` : null,
      ends_at: form.ends_at ? `${form.ends_at}T23:59:59` : null,
      active_days: form.active_days.length > 0 ? form.active_days : null,
      active_time_start: form.active_time_start.trim() || null,
      active_time_end: form.active_time_end.trim() || null,
      max_uses_total: form.max_uses_total !== '' && Number(form.max_uses_total) > 0 ? Number(form.max_uses_total) : null,
      max_uses_per_customer:
        form.max_uses_per_customer !== '' && Number(form.max_uses_per_customer) > 0
          ? Number(form.max_uses_per_customer)
          : null,
      max_discount_amount:
        form.max_discount_amount !== '' && Number(form.max_discount_amount) > 0
          ? Number(form.max_discount_amount)
          : null,
      is_active: form.is_active,
      scopes,
      targets,
    }

    if (form.promo_type === 'item_discount' || form.promo_type === 'order_discount') {
      payload.discount_type = form.discount_type
      payload.discount_value = Number(form.discount_value || 0)
      if (form.promo_type === 'order_discount') {
        payload.min_order_amount =
          form.min_order_amount !== '' && Number(form.min_order_amount) > 0 ? Number(form.min_order_amount) : null
        payload.min_order_qty =
          form.min_order_qty !== '' && Number(form.min_order_qty) > 0 ? Number(form.min_order_qty) : null
      }
    } else if (form.promo_type === 'bxgy') {
      payload.rules = {
        buy_qty: Math.max(1, Number(form.buy_qty || 1)),
        get_qty: Math.max(1, Number(form.get_qty || 1)),
        get_discount_percent: Math.max(1, Math.min(100, Number(form.get_discount_percent || 100))),
        max_cycles: form.max_cycles !== '' && Number(form.max_cycles) > 0 ? Number(form.max_cycles) : null,
      }
    } else if (form.promo_type === 'mix_match') {
      payload.rules = {
        bundle_qty: Math.max(2, Number(form.bundle_qty || 2)),
        bundle_price: Math.max(0, Number(form.bundle_price || 0)),
        max_cycles: form.max_cycles !== '' && Number(form.max_cycles) > 0 ? Number(form.max_cycles) : null,
      }
    }

    if (props.editing) {
      const res = await promotionService.update(props.editing.id, payload)
      toast.success(res.message || 'Promo otomatis berhasil diperbarui.')
    } else {
      const res = await promotionService.create(payload)
      toast.success(res.message || 'Promo otomatis berhasil dibuat.')
    }

    emit('saved')
    emit('update:open', false)
  } catch (err: unknown) {
    const maybeAxios = err as { response?: { status?: number; data?: { errors?: Record<string, string[]> } } }
    if (maybeAxios?.response?.status === 422 && maybeAxios.response.data?.errors) {
      fieldErrors.value = maybeAxios.response.data.errors
    }
    toast.error(extractApiError(err, 'Gagal menyimpan promo otomatis.'))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-2xl p-0 gap-0 overflow-hidden max-h-[92vh] flex flex-col">
      <DialogHeader class="px-6 py-4 border-b bg-muted/30 shrink-0">
        <DialogTitle class="text-base font-semibold tracking-tight">
          {{ isEditing ? 'Ubah Promo Otomatis' : 'Buat Promo Otomatis Baru' }}
        </DialogTitle>
        <DialogDescription class="text-xs">
          Atur promo diskon produk, minimal belanja, Happy Hour, Beli Gratis, atau harga paket yang otomatis berlaku di kasir.
        </DialogDescription>
      </DialogHeader>

      <form class="flex-1 overflow-y-auto px-6 py-5 space-y-5" @submit.prevent="handleSubmit">
        <!-- Identitas & Mekanisme -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
          <div class="space-y-1.5">
            <Label for="promo-code" class="text-xs font-medium">Kode Promo *</Label>
            <Input
              id="promo-code"
              v-model="form.code"
              placeholder="HAPPY20"
              class="h-9 w-full text-xs uppercase font-sans tracking-tight"
              :aria-invalid="Boolean(firstError('code'))"
              required
            />
            <p v-if="firstError('code')" class="text-[11px] text-destructive">{{ firstError('code') }}</p>
          </div>
          <div class="sm:col-span-2 space-y-1.5">
            <Label for="promo-name" class="text-xs font-medium">Nama Promo *</Label>
            <Input
              id="promo-name"
              v-model="form.name"
              placeholder="Contoh: Happy Hour Kopi 20%"
              class="h-9 w-full text-xs"
              :aria-invalid="Boolean(firstError('name'))"
              required
            />
            <p v-if="firstError('name')" class="text-[11px] text-destructive">{{ firstError('name') }}</p>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
          <div class="space-y-1.5">
            <Label class="text-xs font-medium">Mekanisme Promo *</Label>
            <Select v-model="form.promo_type">
              <SelectTrigger class="w-full data-[size=default]:h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
                <SelectContent>
                  <SelectItem value="item_discount">Diskon Produk / Kategori / Brand</SelectItem>
                  <SelectItem value="order_discount">Diskon Minimal Belanja</SelectItem>
                  <SelectItem value="bxgy">Beli Gratis / Potongan (Beli X Dapat Y)</SelectItem>
                  <SelectItem value="mix_match">Harga Paket Campur (Beli N Lebih Hemat)</SelectItem>
                </SelectContent>
            </Select>
          </div>
          <div class="space-y-1.5">
            <Label for="promo-desc" class="text-xs font-medium">Deskripsi Singkat</Label>
            <Input
              id="promo-desc"
              v-model="form.description"
              placeholder="Catatan kampanye opsional..."
              class="h-9 w-full text-xs"
            />
          </div>
        </div>

        <Separator />

        <!-- Konfigurasi Dinamis per Mekanisme -->
        <div v-if="form.promo_type === 'item_discount' || form.promo_type === 'order_discount'" class="space-y-4">
          <p class="text-xs font-semibold text-foreground">Nilai Potongan &amp; Syarat</p>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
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
            <div class="space-y-1.5">
              <Label class="text-xs font-medium">Maks. Potongan (Opsional)</Label>
              <MoneyInput v-model="form.max_discount_amount" class="h-9 w-full" input-class="text-xs" placeholder="Tanpa batas" />
            </div>
          </div>

          <div v-if="form.promo_type === 'order_discount'" class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div class="space-y-1.5">
              <Label class="text-xs font-medium">Minimal Belanja (Rp)</Label>
              <MoneyInput v-model="form.min_order_amount" class="h-9 w-full" input-class="text-xs" placeholder="0" />
            </div>
            <div class="space-y-1.5">
              <Label class="text-xs font-medium">Minimal Jumlah Item (Opsional)</Label>
              <NumberField
                class="w-full"
                :model-value="form.min_order_qty === '' ? undefined : Number(form.min_order_qty)"
                :min="1"
                @update:model-value="(v) => { form.min_order_qty = v === undefined || Number.isNaN(v) ? '' : v }"
              >
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput class="h-9 text-xs tabular-nums" placeholder="Opsional" />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
            </div>
          </div>
        </div>

        <div v-else-if="form.promo_type === 'bxgy'" class="space-y-3">
          <p class="text-xs font-semibold text-foreground">Aturan Beli X Dapat Y</p>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-4 items-start">
            <div class="space-y-1.5">
              <Label class="text-xs font-medium">Beli (X) *</Label>
              <NumberField v-model="form.buy_qty" class="w-full" :min="1">
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput class="h-9 text-xs tabular-nums" />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
            </div>
            <div class="space-y-1.5">
              <Label class="text-xs font-medium">Dapat (Y) *</Label>
              <NumberField v-model="form.get_qty" class="w-full" :min="1">
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput class="h-9 text-xs tabular-nums" />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
            </div>
            <div class="space-y-1.5">
              <Label class="text-xs font-medium">Diskon Y (%) *</Label>
              <NumberField v-model="form.get_discount_percent" class="w-full" :min="1" :max="100">
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput class="h-9 text-xs tabular-nums" />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
            </div>
            <div class="space-y-1.5">
              <Label class="text-xs font-medium">Maks. Kelipatan</Label>
              <NumberField
                class="w-full"
                :model-value="form.max_cycles === '' ? undefined : Number(form.max_cycles)"
                :min="1"
                @update:model-value="(v) => { form.max_cycles = v === undefined || Number.isNaN(v) ? '' : v }"
              >
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput class="h-9 text-xs tabular-nums" placeholder="Bebas" />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
            </div>
          </div>
          <p class="text-[11px] text-muted-foreground">
            Isi 100% jika gratis. Jika hadiah dipilih "Sama dengan Syarat", produk dengan harga termurah akan otomatis mendapat potongan.
          </p>
        </div>

        <div v-else-if="form.promo_type === 'mix_match'" class="space-y-3">
          <p class="text-xs font-semibold text-foreground">Aturan Harga Paket Campur</p>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
            <div class="space-y-1.5">
              <Label class="text-xs font-medium">Jumlah Item Paket *</Label>
              <NumberField v-model="form.bundle_qty" class="w-full" :min="2">
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput class="h-9 text-xs tabular-nums" />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
            </div>
            <div class="space-y-1.5">
              <Label class="text-xs font-medium">Harga Paket Spesial (Rp) *</Label>
              <MoneyInput v-model="form.bundle_price" class="h-9 w-full" input-class="text-xs" />
            </div>
            <div class="space-y-1.5">
              <Label class="text-xs font-medium">Maks. Kelipatan</Label>
              <NumberField
                class="w-full"
                :model-value="form.max_cycles === '' ? undefined : Number(form.max_cycles)"
                :min="1"
                @update:model-value="(v) => { form.max_cycles = v === undefined || Number.isNaN(v) ? '' : v }"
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

        <!-- Target Produk / Kategori / Brand (Scalable Lazy Server Search — Optimal untuk Ribuan SKU) -->
        <template v-if="form.promo_type !== 'order_discount'">
          <Separator />
          <div class="space-y-3.5">
            <div class="space-y-1">
              <p class="text-xs font-semibold text-foreground">
                {{ form.promo_type === 'bxgy' ? 'Produk yang Harus Dibeli (X)' : 'Berlaku untuk Produk' }}
              </p>
              <p class="text-[11px] text-muted-foreground">
                Pilih apakah promo berlaku untuk semua produk atau hanya kategori, brand, maupun produk tertentu.
              </p>
            </div>

            <!-- Segmented Mode Selector -->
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
              Promo berlaku otomatis untuk <strong>seluruh produk</strong> yang aktif dijual.
            </div>

            <div v-else class="space-y-3.5 rounded-xl border bg-muted/15 p-3.5">
              <div v-if="buyTargetMode === 'category' || buyTargetMode === 'mixed'" key="buy-category-wrap" class="space-y-1.5">
                <Label class="text-xs font-medium">Pilih Kategori</Label>
                <ServerMultiComboBox
                  key="buy-category-box"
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

              <div v-if="buyTargetMode === 'brand' || buyTargetMode === 'mixed'" key="buy-brand-wrap" class="space-y-1.5">
                <Label class="text-xs font-medium">Pilih Brand / Merek</Label>
                <ServerMultiComboBox
                  key="buy-brand-box"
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

              <div v-if="buyTargetMode === 'product' || buyTargetMode === 'mixed'" key="buy-product-wrap" class="space-y-1.5">
                <Label class="text-xs font-medium">Pilih Produk Tertentu</Label>
                <ServerMultiComboBox
                  key="buy-product-box"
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

            <!-- Cross-pool Reward Targets untuk BXGY -->
            <div v-if="form.promo_type === 'bxgy'" class="rounded-xl border bg-muted/20 p-3.5 space-y-3">
              <div class="space-y-0.5">
                <p class="text-xs font-semibold text-foreground">Produk Hadiah (Y)</p>
                <p class="text-[11px] text-muted-foreground">
                  Tentukan produk yang mendapat potongan atau gratis saat syarat beli terpenuhi.
                </p>
              </div>

              <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5 rounded-xl bg-background/70 p-1 border">
                <button
                  v-for="rmode in REWARD_TARGET_MODES"
                  :key="rmode.value"
                  type="button"
                  class="h-8 rounded-lg px-2 text-[11px] font-medium transition-all"
                  :class="
                    rewardTargetMode === rmode.value
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  "
                  @click="rewardTargetMode = rmode.value"
                >
                  {{ rmode.label }}
                </button>
              </div>

              <div v-if="rewardTargetMode === 'category'" key="get-category-wrap" class="space-y-1.5">
                <Label class="text-xs font-medium">Kategori Hadiah</Label>
                <ServerMultiComboBox
                  key="get-category-box"
                  v-model="form.get_category_ids"
                  :fetcher="categoryFetcher"
                  :initial-options="initialGetCategories"
                  :debounce="300"
                  :max-visible-chips="6"
                  class="h-9 bg-background"
                  placeholder="Cari & pilih kategori hadiah..."
                  search-placeholder="Ketik nama kategori..."
                  empty-text="Kategori tidak ditemukan."
                  selected-label="kategori dipilih"
                  @update:selected-options="(opts) => { initialGetCategories = toTargetOptions(opts) }"
                />
              </div>

              <div v-else-if="rewardTargetMode === 'brand'" key="get-brand-wrap" class="space-y-1.5">
                <Label class="text-xs font-medium">Brand Hadiah</Label>
                <ServerMultiComboBox
                  key="get-brand-box"
                  v-model="form.get_brand_ids"
                  :fetcher="brandFetcher"
                  :initial-options="initialGetBrands"
                  :debounce="300"
                  :max-visible-chips="6"
                  class="h-9 bg-background"
                  placeholder="Cari & pilih brand hadiah..."
                  search-placeholder="Ketik nama brand..."
                  empty-text="Brand tidak ditemukan."
                  selected-label="brand dipilih"
                  @update:selected-options="(opts) => { initialGetBrands = toTargetOptions(opts) }"
                />
              </div>

              <div v-else-if="rewardTargetMode === 'product'" key="get-product-wrap" class="space-y-1.5">
                <Label class="text-xs font-medium">Produk Hadiah</Label>
                <ServerMultiComboBox
                  key="get-product-box"
                  v-model="form.get_product_ids"
                  :fetcher="productFetcher"
                  :initial-options="initialGetProducts"
                  :debounce="300"
                  :max-visible-chips="6"
                  class="h-9 bg-background"
                  placeholder="Cari & pilih produk hadiah..."
                  search-placeholder="Ketik nama atau kode produk..."
                  empty-text="Produk tidak ditemukan."
                  selected-label="produk dipilih"
                  @update:selected-options="(opts) => { initialGetProducts = toTargetOptions(opts) }"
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

        <!-- Jadwal & Happy Hour -->
        <div class="space-y-3.5">
          <p class="text-xs font-semibold text-foreground">Jadwal Berlaku &amp; Jam Promo (Happy Hour)</p>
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

          <div class="space-y-1.5">
            <Label class="text-xs font-medium">Hari Aktif (Kosongkan = Setiap Hari)</Label>
            <div class="flex flex-wrap gap-1.5">
              <Button
                v-for="d in DAY_OPTIONS"
                :key="d.value"
                type="button"
                size="xs"
                :variant="form.active_days.includes(d.value) ? 'default' : 'outline'"
                class="rounded-full w-11 text-[11px]"
                @click="form.active_days = toggleNumber(form.active_days, d.value)"
              >
                {{ d.label }}
              </Button>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div class="space-y-1.5">
              <Label for="promo-time-start" class="text-xs font-medium">Jam Mulai (HH:MM)</Label>
              <Input id="promo-time-start" v-model="form.active_time_start" placeholder="14:00" maxlength="5" class="h-9 w-full text-xs tabular-nums" />
            </div>
            <div class="space-y-1.5">
              <Label for="promo-time-end" class="text-xs font-medium">Jam Selesai (HH:MM)</Label>
              <Input id="promo-time-end" v-model="form.active_time_end" placeholder="17:00" maxlength="5" class="h-9 w-full text-xs tabular-nums" />
            </div>
          </div>
        </div>

        <Separator />

        <!-- Cakupan Cabang, Order Type & Eksklusi Price List -->
        <div class="space-y-3.5">
          <p class="text-xs font-semibold text-foreground">Berlaku di Cabang, Tipe Pesanan &amp; Daftar Harga</p>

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
        </div>

        <Separator />

        <!-- Stacking, Prioritas & Kuota -->
        <div class="space-y-4">
          <p class="text-xs font-semibold text-foreground">Aturan Gabung Promo, Prioritas &amp; Kuota</p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div class="space-y-1.5">
              <Label class="text-xs font-medium">Penggabungan dengan Promo Lain</Label>
              <Select v-model="form.stacking_mode">
                <SelectTrigger class="w-full data-[size=default]:h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="exclusive">Tidak bisa digabung (ambil potongan terbesar)</SelectItem>
                  <SelectItem value="stackable">Bisa digabung dengan promo lain</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div class="space-y-1.5">
              <Label class="text-xs font-medium">Prioritas (Lebih Besar = Lebih Utama)</Label>
              <NumberField v-model="form.priority" class="w-full" :min="0" :max="9999">
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput class="h-9 text-xs tabular-nums" />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
            </div>
            <div class="space-y-1.5">
              <Label class="text-xs font-medium">Kuota Total Transaksi (Opsional)</Label>
              <NumberField
                class="w-full"
                :model-value="form.max_uses_total === '' ? undefined : Number(form.max_uses_total)"
                :min="1"
                @update:model-value="(v) => { form.max_uses_total = v === undefined || Number.isNaN(v) ? '' : v }"
              >
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput class="h-9 text-xs tabular-nums" placeholder="Tak terbatas" />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
            </div>
            <div class="space-y-1.5">
              <Label class="text-xs font-medium">Batas per Pelanggan (Opsional)</Label>
              <NumberField
                class="w-full"
                :model-value="form.max_uses_per_customer === '' ? undefined : Number(form.max_uses_per_customer)"
                :min="1"
                @update:model-value="(v) => { form.max_uses_per_customer = v === undefined || Number.isNaN(v) ? '' : v }"
              >
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput class="h-9 text-xs tabular-nums" placeholder="Tak terbatas" />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
            </div>
          </div>

          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div class="flex items-center gap-2.5">
              <Switch id="promo-stack-manual" v-model="form.allow_manual_discount_stacking" />
              <Label for="promo-stack-manual" class="text-xs cursor-pointer">Boleh digabung dengan diskon manual kasir</Label>
            </div>
            <div class="flex items-center gap-2.5">
              <Switch id="promo-is-active" v-model="form.is_active" />
              <Label for="promo-is-active" class="text-xs font-medium cursor-pointer">Promo Aktif</Label>
            </div>
          </div>
        </div>
      </form>

      <DialogFooter class="mx-0 mb-0 rounded-none px-6 py-4 border-t bg-muted/30 shrink-0 sm:items-center gap-2.5">
        <Button type="button" variant="outline" class="h-9 px-4" :disabled="saving" @click="emit('update:open', false)">
          Batal
        </Button>
        <Button type="button" class="h-9 px-5" :disabled="saving" @click="handleSubmit">
          {{ saving ? 'Menyimpan...' : isEditing ? 'Simpan Perubahan' : 'Aktifkan Promo' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
