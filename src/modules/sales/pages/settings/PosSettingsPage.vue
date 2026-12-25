<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Separator } from '@/components/ui/separator'
import { MoneyInput } from '@/components/ui/input-group'
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@/components/ui/number-field'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Bike,
  Building2,
  Check,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Info,
  LayoutGrid,
  List,
  Lock,
  Plus,
  Printer,
  RotateCcw,
  Save,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Store,
  Tag,
  Trash2,
  UtensilsCrossed,
  Wallet,
  X,
} from '@lucide/vue'
import { toast } from 'vue-sonner'
import { salesService } from '../../services/sales.service'
import type {
  PosBranchOption,
  PosChannelPriceLists,
  PosConfig,
  PosDeliveryChannel,
  PosPaymentFlow,
  PosPriceListOption,
  PosPrintTemplate,
  PosUiMode,
  SalesOrderType,
} from '../../types/sales.types'
import { extractApiError } from '../../utils/format'

const router = useRouter()
const loading = ref(true)
const saving = ref(false)
const branches = ref<PosBranchOption[]>([])
const priceLists = ref<PosPriceListOption[]>([])
const branchPosConfigs = ref<Record<number, PosConfig>>({})
const selectedBranchId = ref<number | null>(null)

// Editable form state for active branch
const defaultUiMode = ref<PosUiMode>('grid')
const printTemplate = ref<PosPrintTemplate>('thermal_80mm')
const serviceChargeRate = ref<number>(0)
const allowDecimalQty = ref(false)
const enableItemNotes = ref(false)
const barcodeFastScan = ref(true)
const requireCustomer = ref(false)
const enabledOrderTypes = ref<SalesOrderType[]>(['dine_in', 'takeaway', 'delivery'])
const paymentFlow = ref<PosPaymentFlow>('flexible')
const autoCleaningAfterPayment = ref(false)
const channelPriceLists = ref<PosChannelPriceLists>({
  dine_in: null,
  takeaway: null,
  delivery: null,
})
const deliveryChannels = ref<PosDeliveryChannel[]>([])
const customDeliveryName = ref('')
const showCustomDeliveryInput = ref(false)
const allowManualAdHocDiscount = ref(true)
const maxCashierDiscountPercent = ref<number | ''>('')
const maxCashierDiscountAmount = ref<number | ''>('')
const requireReasonForManualDiscount = ref(false)

const DELIVERY_PRESETS = [
  { code: 'gofood', name: 'GoFood' },
  { code: 'grabfood', name: 'GrabFood' },
  { code: 'shopeefood', name: 'ShopeeFood' },
  { code: 'own_delivery', name: 'Kurir Toko' },
]

const availableDeliveryPresets = computed(() =>
  DELIVERY_PRESETS.filter((p) => !deliveryChannels.value.some((c) => c.code === p.code)),
)

function getDeliveryAccent(code: string): { dot: string; bg: string; text: string; short: string } {
  const key = code.toLowerCase()
  if (key.includes('gofood')) {
    return { dot: 'bg-emerald-500', bg: 'bg-emerald-500/12', text: 'text-emerald-700 dark:text-emerald-300', short: 'GF' }
  }
  if (key.includes('grab')) {
    return { dot: 'bg-green-600', bg: 'bg-green-500/12', text: 'text-green-700 dark:text-green-300', short: 'GR' }
  }
  if (key.includes('shopee')) {
    return { dot: 'bg-orange-500', bg: 'bg-orange-500/12', text: 'text-orange-700 dark:text-orange-300', short: 'SF' }
  }
  if (key.includes('own') || key.includes('kurir')) {
    return { dot: 'bg-sky-500', bg: 'bg-sky-500/12', text: 'text-sky-700 dark:text-sky-300', short: 'KT' }
  }
  return { dot: 'bg-violet-500', bg: 'bg-violet-500/12', text: 'text-violet-700 dark:text-violet-300', short: code.slice(0, 2).toUpperCase() }
}

function getTariffBadge(priceListId: number | null | undefined): {
  label: string
  classes: string
} {
  if (!priceListId) {
    return {
      label: 'Standar',
      classes: 'border-border/70 bg-muted/60 text-muted-foreground',
    }
  }
  const pl = priceLists.value.find((p) => p.id === priceListId)
  if (!pl) {
    return {
      label: 'Tarif Khusus',
      classes: 'border-primary/30 bg-primary/10 text-primary',
    }
  }
  if (pl.default_markup_percent && pl.default_markup_percent > 0) {
    return {
      label: `+${pl.default_markup_percent}%`,
      classes: 'border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-300',
    }
  }
  if (pl.default_markup_percent && pl.default_markup_percent < 0) {
    return {
      label: `${pl.default_markup_percent}%`,
      classes: 'border-emerald-500/35 bg-emerald-500/12 text-emerald-800 dark:text-emerald-300',
    }
  }
  return {
    label: 'Tarif Khusus',
    classes: 'border-primary/30 bg-primary/10 text-primary',
  }
}

function formatPriceListOptionLabel(pl: PosPriceListOption): string {
  const parts: string[] = [pl.name]
  if (pl.default_markup_percent !== null && pl.default_markup_percent !== undefined && pl.default_markup_percent !== 0) {
    parts.push(`(${pl.default_markup_percent > 0 ? '+' : ''}${pl.default_markup_percent}%)`)
  } else if (pl.code) {
    parts.push(`(${pl.code})`)
  }
  return parts.join(' ')
}

function addDeliveryPreset(preset: { code: string; name: string }) {
  if (deliveryChannels.value.some((c) => c.code === preset.code)) {
    toast.info(`Channel ${preset.name} sudah ada di daftar.`)
    return
  }
  const matchedPl = priceLists.value.find(
    (pl) =>
      pl.code?.toLowerCase() === preset.code ||
      pl.name.toLowerCase().includes(preset.name.toLowerCase()),
  )
  deliveryChannels.value.push({
    code: preset.code,
    name: preset.name,
    price_list_id: matchedPl?.id ?? null,
  })
}

function addCustomDeliveryChannel() {
  const cleanName = customDeliveryName.value.trim()
  if (!cleanName) {
    toast.warning('Masukkan nama channel delivery terlebih dahulu.')
    return
  }
  const slug = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 36) || `channel_${Date.now()}`

  if (deliveryChannels.value.some((c) => c.code === slug)) {
    toast.warning(`Channel "${cleanName}" sudah ada di daftar.`)
    return
  }
  deliveryChannels.value.push({
    code: slug,
    name: cleanName,
    price_list_id: null,
  })
  customDeliveryName.value = ''
  showCustomDeliveryInput.value = false
}

function removeDeliveryChannel(code: string) {
  deliveryChannels.value = deliveryChannels.value.filter((c) => c.code !== code)
}

const activeConfig = computed<PosConfig | null>(() => {
  if (!selectedBranchId.value) return null
  return branchPosConfigs.value[selectedBranchId.value] ?? null
})

const isFnbBranch = computed(() =>
  Boolean(
    activeConfig.value?.capabilities.order_type ||
      activeConfig.value?.capabilities.table_management ||
      activeConfig.value?.capabilities.kitchen_display ||
      activeConfig.value?.industry_preset === 'cafe',
  ),
)

const isDineInEnabled = computed(() => enabledOrderTypes.value.includes('dine_in'))

const canUseOpenBillFlow = computed(() =>
  Boolean(isDineInEnabled.value && activeConfig.value?.capabilities.table_management),
)

const FNB_ORDER_TYPE_OPTIONS: Array<{ value: SalesOrderType; label: string; desc: string }> = [
  { value: 'dine_in', label: 'Dine-in', desc: 'Makan di tempat (meja)' },
  { value: 'takeaway', label: 'Takeaway', desc: 'Bungkus / bawa pulang' },
  { value: 'delivery', label: 'Delivery', desc: 'Antar / ojol' },
]

const PAYMENT_FLOW_OPTIONS: Array<{
  value: PosPaymentFlow
  label: string
  badge: string
  desc: string
  requiresTable: boolean
}> = [
  {
    value: 'pay_first',
    label: 'Bayar di Awal',
    badge: 'Pay-First',
    desc: 'Tamu bayar langsung di kasir. Cocok untuk Coffee Shop, Fast Food, & Booth Takeaway.',
    requiresTable: false,
  },
  {
    value: 'pay_later',
    label: 'Bayar di Akhir',
    badge: 'Open Bill',
    desc: 'Tamu duduk, pesan dulu ke dapur, lalu bayar di akhir setelah selesai makan.',
    requiresTable: true,
  },
  {
    value: 'flexible',
    label: 'Fleksibel',
    badge: 'Hybrid',
    desc: 'Kasir bebas memilih bayar langsung atau simpan ke Open Bill meja sesuai kebutuhan tamu.',
    requiresTable: true,
  },
]

function toggleOrderType(type: SalesOrderType) {
  const exists = enabledOrderTypes.value.includes(type)
  if (exists) {
    if (enabledOrderTypes.value.length <= 1) {
      toast.warning('Minimal 1 tipe pesanan harus aktif.')
      return
    }
    enabledOrderTypes.value = enabledOrderTypes.value.filter((t) => t !== type)
  } else {
    const order: SalesOrderType[] = ['dine_in', 'takeaway', 'delivery']
    const next = [...enabledOrderTypes.value, type]
    enabledOrderTypes.value = order.filter((t) => next.includes(t))
  }

  if (!enabledOrderTypes.value.includes('dine_in')) {
    paymentFlow.value = 'pay_first'
    autoCleaningAfterPayment.value = false
  }
}

function applyFnbPreset(preset: 'takeaway_booth' | 'cafe_dine_in') {
  if (preset === 'takeaway_booth') {
    enabledOrderTypes.value = ['takeaway']
    paymentFlow.value = 'pay_first'
    serviceChargeRate.value = 0
    autoCleaningAfterPayment.value = false
    toast.info('Preset Booth / Gerobak (Takeaway-Only) diterapkan. Klik Simpan untuk menyimpan.')
    return
  }

  enabledOrderTypes.value = ['dine_in', 'takeaway', 'delivery']
  paymentFlow.value = activeConfig.value?.capabilities.table_management ? 'flexible' : 'pay_first'
  autoCleaningAfterPayment.value = false
  toast.info('Preset Cafe / Restoran (Dine-in + Takeaway) diterapkan. Klik Simpan untuk menyimpan.')
}

const INDUSTRY_LABELS: Record<string, string> = {
  retail: 'Retail / Minimarket',
  cafe: 'Cafe & Restoran (F&B)',
  wholesale: 'Toko Grosir',
  building_material: 'Toko Bangunan',
  distributor: 'Distributor',
  laundry: 'Laundry',
}

const industryLabel = computed(() => {
  const code = activeConfig.value?.industry_preset || 'retail'
  return INDUSTRY_LABELS[code] || code
})

const moduleBadges = computed(() => {
  const cap = activeConfig.value?.capabilities
  return [
    { key: 'table_management', label: 'Table Management', enabled: Boolean(cap?.table_management) },
    { key: 'kitchen_display', label: 'Kitchen Display (KDS)', enabled: Boolean(cap?.kitchen_display) },
    { key: 'material_calculator', label: 'Material Calculator', enabled: Boolean(cap?.material_calculator) },
    { key: 'delivery_order', label: 'Delivery Order', enabled: Boolean(cap?.delivery_order) },
    { key: 'salesman', label: 'Salesman', enabled: Boolean(cap?.salesman) },
  ]
})

function syncFormFromConfig(cfg: PosConfig | null) {
  if (!cfg) return
  defaultUiMode.value = cfg.default_ui_mode
  printTemplate.value = cfg.print_template
  serviceChargeRate.value = Number(cfg.service_charge_rate || 0)
  allowDecimalQty.value = Boolean(cfg.capabilities.decimal_qty)
  enableItemNotes.value = Boolean(cfg.capabilities.item_notes)
  barcodeFastScan.value = Boolean(cfg.capabilities.barcode_fast_scan)
  requireCustomer.value = Boolean(cfg.capabilities.require_customer)

  const fnbTypes = (cfg.enabled_order_types ?? []).filter((t) =>
    t === 'dine_in' || t === 'takeaway' || t === 'delivery',
  )
  enabledOrderTypes.value = fnbTypes.length > 0 ? fnbTypes : ['dine_in', 'takeaway', 'delivery']
  paymentFlow.value = cfg.payment_flow ?? 'flexible'
  autoCleaningAfterPayment.value = Boolean(cfg.auto_cleaning_after_payment)
  channelPriceLists.value = {
    dine_in: cfg.channel_price_lists?.dine_in ?? null,
    takeaway: cfg.channel_price_lists?.takeaway ?? null,
    delivery: cfg.channel_price_lists?.delivery ?? null,
  }
  deliveryChannels.value = Array.isArray(cfg.delivery_channels)
    ? cfg.delivery_channels.map((ch) => ({
        code: ch.code,
        name: ch.name,
        price_list_id: ch.price_list_id ?? null,
      }))
    : []
  allowManualAdHocDiscount.value = cfg.discount_policy?.allow_manual_ad_hoc_discount ?? true
  maxCashierDiscountPercent.value = cfg.discount_policy?.max_cashier_discount_percent ?? ''
  maxCashierDiscountAmount.value = cfg.discount_policy?.max_cashier_discount_amount ?? ''
  requireReasonForManualDiscount.value = cfg.discount_policy?.require_reason_for_manual_discount ?? false
}

watch(activeConfig, (cfg) => {
  syncFormFromConfig(cfg)
})

async function loadOptions() {
  loading.value = true
  try {
    const opts = await salesService.getPosOptions()
    branches.value = opts.branches
    priceLists.value = opts.price_lists ?? []
    branchPosConfigs.value = opts.branch_pos_configs ?? {}
    if (!selectedBranchId.value && opts.branches.length > 0) {
      selectedBranchId.value = opts.branches[0]!.id
    }
    syncFormFromConfig(activeConfig.value)
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal memuat pengaturan POS cabang.'))
  } finally {
    loading.value = false
  }
}

async function handleSave() {
  if (!selectedBranchId.value) return
  saving.value = true
  try {
    const res = await salesService.updateBranchPosSettings(selectedBranchId.value, {
      default_ui_mode: defaultUiMode.value,
      print_template: printTemplate.value,
      service_charge_rate: Math.max(0, Math.min(100, Number(serviceChargeRate.value || 0))),
      allow_decimal_qty: allowDecimalQty.value,
      enable_item_notes: enableItemNotes.value,
      barcode_fast_scan: barcodeFastScan.value,
      require_customer: requireCustomer.value,
      discount_policy: {
        allow_manual_ad_hoc_discount: allowManualAdHocDiscount.value,
        max_cashier_discount_percent:
          maxCashierDiscountPercent.value !== '' && Number(maxCashierDiscountPercent.value) >= 0
            ? Number(maxCashierDiscountPercent.value)
            : null,
        max_cashier_discount_amount:
          maxCashierDiscountAmount.value !== '' && Number(maxCashierDiscountAmount.value) >= 0
            ? Number(maxCashierDiscountAmount.value)
            : null,
        require_reason_for_manual_discount: requireReasonForManualDiscount.value,
      },
      ...(isFnbBranch.value
        ? {
            enabled_order_types: enabledOrderTypes.value,
            payment_flow: paymentFlow.value,
            auto_cleaning_after_payment: autoCleaningAfterPayment.value,
            channel_price_lists: channelPriceLists.value,
            delivery_channels: deliveryChannels.value,
          }
        : {}),
    })
    branchPosConfigs.value = {
      ...branchPosConfigs.value,
      [selectedBranchId.value]: res.data,
    }
    syncFormFromConfig(res.data)
    toast.success(res.message || 'Pengaturan POS cabang berhasil disimpan.')
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal menyimpan pengaturan POS cabang.'))
  } finally {
    saving.value = false
  }
}

async function handleResetPreset() {
  if (!selectedBranchId.value) return
  saving.value = true
  try {
    const res = await salesService.updateBranchPosSettings(selectedBranchId.value, {
      default_ui_mode: null,
      print_template: null,
      service_charge_rate: null,
      allow_decimal_qty: null,
      enable_item_notes: null,
      barcode_fast_scan: null,
      require_customer: null,
      enabled_order_types: null,
      payment_flow: null,
      auto_cleaning_after_payment: null,
      channel_price_lists: null,
      delivery_channels: null,
      discount_policy: null,
    })
    branchPosConfigs.value = {
      ...branchPosConfigs.value,
      [selectedBranchId.value]: res.data,
    }
    syncFormFromConfig(res.data)
    toast.success('Pengaturan POS cabang dikembalikan ke preset default industri.')
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal mereset pengaturan POS cabang.'))
  } finally {
    saving.value = false
  }
}

onMounted(() => {
  void loadOptions()
})
</script>

<template>
  <main class="space-y-6 p-4 sm:p-6 max-w-5xl">
    <!-- Header -->
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-xl font-bold tracking-tight text-foreground">Pengaturan Kasir POS</h1>
        <p class="text-xs text-muted-foreground mt-0.5">
          Sesuaikan perilaku kasir, format cetak, dan tarif layanan secara independen untuk setiap cabang.
        </p>
      </div>

      <div class="flex items-center gap-2">
        <Select
          v-if="branches.length > 0"
          :model-value="selectedBranchId ? String(selectedBranchId) : ''"
          @update:model-value="(val) => (selectedBranchId = Number(val))"
        >
          <SelectTrigger class="h-9 w-[220px] bg-card text-xs">
            <Building2 class="w-3.5 h-3.5 mr-1.5 text-muted-foreground shrink-0" />
            <SelectValue placeholder="Pilih Cabang" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="b in branches" :key="b.id" :value="String(b.id)">
              {{ b.name }}{{ b.is_main ? ' (Pusat)' : '' }}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>

    <div v-if="loading" class="space-y-4">
      <Skeleton class="h-28 rounded-2xl" />
      <Skeleton class="h-64 rounded-2xl" />
    </div>

    <template v-else-if="activeConfig">
      <!-- Industry Preset & Module Entitlements Overview -->
      <Card class="rounded-2xl border-border/80 bg-muted/20 shadow-xs">
        <CardContent class="p-4 sm:p-5 flex flex-col gap-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <Sparkles class="w-4 h-4 text-primary" />
              <span class="text-xs font-semibold text-foreground">Preset Industri Aktif:</span>
              <Badge variant="default" class="text-[11px]">{{ industryLabel }}</Badge>
              <Badge v-if="activeConfig.has_branch_override" variant="secondary" class="text-[10px]">
                Disesuaikan Cabang
              </Badge>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              class="h-7 text-xs text-muted-foreground hover:text-foreground gap-1.5"
              :disabled="saving"
              @click="handleResetPreset"
            >
              <RotateCcw class="w-3.5 h-3.5" />
              Reset ke Default Industri
            </Button>
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-[11px] text-muted-foreground mr-1">Modul Paket:</span>
            <Badge
              v-for="mod in moduleBadges"
              :key="mod.key"
              :variant="mod.enabled ? 'outline' : 'secondary'"
              class="text-[10px] gap-1"
              :class="
                mod.enabled
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'opacity-60'
              "
            >
              <CheckCircle2 v-if="mod.enabled" class="w-3 h-3" />
              <Lock v-else class="w-3 h-3" />
              {{ mod.label }}
            </Badge>
          </div>
        </CardContent>
      </Card>

      <!-- F&B Service Flow Card (Only for F&B / Cafe preset) -->
      <Card v-if="isFnbBranch" class="rounded-2xl border-border/80 shadow-xs overflow-hidden">
        <CardHeader class="pb-4 border-b border-border/60 bg-muted/15">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle class="text-sm font-semibold flex items-center gap-2">
                <UtensilsCrossed class="w-4 h-4 text-primary" />
                <span>Alur Layanan F&amp;B Cabang</span>
              </CardTitle>
              <CardDescription class="text-xs mt-0.5">
                Tentukan tipe pesanan, model pembayaran, dan perilaku meja sesuai karakter outlet cabang ini.
              </CardDescription>
            </div>
            <!-- Quick Preset Pills -->
            <div class="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                class="h-7 px-2.5 text-[11px] gap-1.5 bg-background hover:border-primary/50"
                @click="applyFnbPreset('takeaway_booth')"
              >
                <Store class="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                Preset Booth Takeaway
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                class="h-7 px-2.5 text-[11px] gap-1.5 bg-background hover:border-primary/50"
                @click="applyFnbPreset('cafe_dine_in')"
              >
                <UtensilsCrossed class="w-3.5 h-3.5 text-primary" />
                Preset Cafe &amp; Resto
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent class="p-5 space-y-5">
          <!-- 1. Enabled Order Types -->
          <div class="space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <Label class="text-xs font-semibold">Tipe Pesanan Aktif di Kasir</Label>
              <span class="text-[11px] text-muted-foreground">Minimal 1 tipe aktif</span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                v-for="opt in FNB_ORDER_TYPE_OPTIONS"
                :key="opt.value"
                type="button"
                class="relative flex items-center gap-3 rounded-xl border p-3 text-left transition-all"
                :class="
                  enabledOrderTypes.includes(opt.value)
                    ? 'border-primary bg-primary/5 ring-1 ring-primary/25 shadow-2xs'
                    : 'border-border/80 bg-background hover:bg-muted/40 opacity-75'
                "
                @click="toggleOrderType(opt.value)"
              >
                <div
                  class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors"
                  :class="
                    enabledOrderTypes.includes(opt.value)
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground'
                  "
                >
                  <UtensilsCrossed v-if="opt.value === 'dine_in'" class="w-4 h-4" />
                  <ShoppingBag v-else-if="opt.value === 'takeaway'" class="w-4 h-4" />
                  <Bike v-else class="w-4 h-4" />
                </div>
                <div class="min-w-0 flex-1">
                  <p class="text-xs font-semibold text-foreground">{{ opt.label }}</p>
                  <p class="text-[11px] text-muted-foreground truncate">{{ opt.desc }}</p>
                </div>
                <div
                  class="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors"
                  :class="
                    enabledOrderTypes.includes(opt.value)
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-muted-foreground/30'
                  "
                >
                  <Check v-if="enabledOrderTypes.includes(opt.value)" class="w-2.5 h-2.5" />
                </div>
              </button>
            </div>

            <!-- Takeaway-Only Coherence Notice -->
            <div
              v-if="!isDineInEnabled"
              class="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/8 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200"
            >
              <Info class="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <p class="leading-relaxed">
                <span class="font-semibold">Mode Takeaway / Booth Aktif:</span>
                Karena <strong>Dine-in</strong> nonaktif, fitur Pemilihan Meja dan Service Charge otomatis disembunyikan di kasir cabang ini, dan alur pembayaran dikunci ke <strong>Bayar di Awal</strong>.
              </p>
            </div>
          </div>

          <Separator />

          <!-- 2. Payment Flow -->
          <div class="space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <Label class="text-xs font-semibold">Alur Pembayaran (Payment Flow)</Label>
              <Badge v-if="!canUseOpenBillFlow" variant="secondary" class="text-[10px] gap-1">
                <Lock class="w-2.5 h-2.5" />
                Dikunci ke Bayar di Awal
              </Badge>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <button
                v-for="flow in PAYMENT_FLOW_OPTIONS"
                :key="flow.value"
                type="button"
                :disabled="flow.requiresTable && !canUseOpenBillFlow"
                class="flex flex-col justify-between gap-2 rounded-xl border p-3.5 text-left transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                :class="
                  paymentFlow === flow.value
                    ? 'border-primary bg-primary/5 ring-1 ring-primary/25 shadow-2xs'
                    : 'border-border/80 bg-background hover:bg-muted/40'
                "
                @click="paymentFlow = flow.value"
              >
                <div class="flex items-center justify-between gap-2 w-full">
                  <div class="flex items-center gap-1.5">
                    <CreditCard v-if="flow.value === 'pay_first'" class="w-3.5 h-3.5 text-primary" />
                    <Wallet v-else-if="flow.value === 'pay_later'" class="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <Sparkles v-else class="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span class="text-xs font-semibold text-foreground">{{ flow.label }}</span>
                  </div>
                  <Badge variant="secondary" class="text-[9px] px-1.5 py-0 h-4">{{ flow.badge }}</Badge>
                </div>
                <p class="text-[11px] leading-relaxed text-muted-foreground">
                  {{ flow.desc }}
                </p>
              </button>
            </div>
          </div>

          <Separator />

          <!-- 3. Auto-Cleaning After Payment -->
          <div class="flex items-center justify-between gap-4">
            <div class="space-y-0.5">
              <Label
                for="set-auto-cleaning"
                class="text-xs font-medium"
                :class="isDineInEnabled ? 'cursor-pointer' : 'opacity-60'"
              >
                Status Meja "Perlu Dibersihkan" Setelah Bayar
              </Label>
              <p class="text-[11px] text-muted-foreground">
                Saat Open Bill dilunasi, otomatis ubah status meja ke <strong>Perlu Dibersihkan</strong> (bukan langsung Tersedia) hingga staf menandai meja sudah rapi.
              </p>
            </div>
            <Switch
              id="set-auto-cleaning"
              v-model="autoCleaningAfterPayment"
              :disabled="!isDineInEnabled"
            />
          </div>
        </CardContent>
      </Card>

      <!-- Dedicated Card: Channel Price List Mapping (Premium, Clean & Modern) -->
      <Card v-if="isFnbBranch" class="rounded-2xl border-border/80 shadow-xs overflow-hidden">
        <CardHeader class="pb-4 border-b border-border/60 bg-muted/15">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-start gap-3">
              <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Tag class="w-4 h-4" />
              </div>
              <div>
                <CardTitle class="text-sm font-semibold tracking-tight">
                  Tarif &amp; Daftar Harga per Channel
                </CardTitle>
                <CardDescription class="text-xs mt-0.5">
                  Atur daftar harga otomatis untuk layanan outlet dan setiap platform delivery.
                </CardDescription>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              class="h-8 px-3 text-xs gap-1.5 bg-background hover:border-primary/50"
              @click="router.push({ name: 'products.price-lists.index' })"
            >
              Kelola Daftar Harga
              <ExternalLink class="w-3.5 h-3.5 text-muted-foreground" />
            </Button>
          </div>
        </CardHeader>

        <CardContent class="p-5 space-y-6">
          <!-- Section 1: Layanan Outlet (Dine-in & Takeaway) -->
          <div class="space-y-3">
            <div class="flex items-center justify-between">
              <span class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Layanan Outlet
              </span>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div
                v-for="opt in FNB_ORDER_TYPE_OPTIONS.filter((o) => o.value !== 'delivery')"
                :key="`pl-${opt.value}`"
                class="group rounded-xl border border-border/75 bg-card p-3.5 space-y-3 transition-all"
                :class="
                  enabledOrderTypes.includes(opt.value)
                    ? 'hover:border-border'
                    : 'opacity-55 bg-muted/20'
                "
              >
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <div
                      class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                      :class="
                        opt.value === 'dine_in'
                          ? 'bg-primary/10 text-primary'
                          : 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
                      "
                    >
                      <UtensilsCrossed v-if="opt.value === 'dine_in'" class="w-4 h-4" />
                      <ShoppingBag v-else class="w-4 h-4" />
                    </div>
                    <div class="min-w-0">
                      <p class="text-xs font-semibold text-foreground leading-tight">{{ opt.label }}</p>
                      <p class="text-[11px] text-muted-foreground truncate">{{ opt.desc }}</p>
                    </div>
                  </div>

                  <Badge
                    v-if="!enabledOrderTypes.includes(opt.value)"
                    variant="secondary"
                    class="text-[10px] shrink-0"
                  >
                    Nonaktif
                  </Badge>
                  <Badge
                    v-else
                    variant="outline"
                    class="text-[10px] font-medium shrink-0 tabular-nums"
                    :class="getTariffBadge(channelPriceLists[opt.value as 'dine_in' | 'takeaway']).classes"
                  >
                    {{ getTariffBadge(channelPriceLists[opt.value as 'dine_in' | 'takeaway']).label }}
                  </Badge>
                </div>

                <Select
                  :disabled="!enabledOrderTypes.includes(opt.value)"
                  :model-value="channelPriceLists[opt.value as 'dine_in' | 'takeaway'] ? String(channelPriceLists[opt.value as 'dine_in' | 'takeaway']) : 'default'"
                  @update:model-value="(val) => { channelPriceLists[opt.value as 'dine_in' | 'takeaway'] = val === 'default' || !val ? null : Number(val) }"
                >
                  <SelectTrigger class="h-9 w-full text-xs bg-background/80">
                    <SelectValue placeholder="Harga Standar Cabang" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default">Harga Standar Cabang</SelectItem>
                    <SelectItem v-for="pl in priceLists" :key="pl.id" :value="String(pl.id)">
                      {{ formatPriceListOptionLabel(pl) }}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <!-- Section 2: Platform Delivery (Ojol & Kurir) -->
          <div
            class="space-y-3"
            :class="!enabledOrderTypes.includes('delivery') ? 'opacity-55 pointer-events-none' : ''"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Platform Delivery
                </span>
                <Badge
                  v-if="!enabledOrderTypes.includes('delivery')"
                  variant="secondary"
                  class="text-[10px]"
                >
                  Nonaktif
                </Badge>
                <Badge
                  v-else
                  variant="secondary"
                  class="text-[10px] font-medium tabular-nums"
                >
                  {{ deliveryChannels.length > 0 ? `${deliveryChannels.length} platform` : '1 tarif seragam' }}
                </Badge>
              </div>

              <span class="text-[11px] text-muted-foreground">
                Tiap platform bebas pakai tarif berbeda, sama, atau standar
              </span>
            </div>

            <!-- Main Delivery Surface -->
            <div class="rounded-xl border border-border/75 bg-card overflow-hidden">
              <!-- Multi-platform rows -->
              <div v-if="deliveryChannels.length > 0" class="divide-y divide-border/60">
                <div
                  v-for="ch in deliveryChannels"
                  :key="ch.code"
                  class="flex flex-col sm:flex-row sm:items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/25"
                >
                  <!-- Platform identity -->
                  <div class="flex items-center gap-2.5 sm:w-44 shrink-0">
                    <div
                      class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold tracking-tight"
                      :class="[getDeliveryAccent(ch.code).bg, getDeliveryAccent(ch.code).text]"
                    >
                      {{ getDeliveryAccent(ch.code).short }}
                    </div>
                    <span class="text-xs font-semibold text-foreground truncate">{{ ch.name }}</span>
                  </div>

                  <!-- Price list select -->
                  <div class="w-full sm:w-[280px] sm:ml-auto shrink-0">
                    <Select
                      :model-value="ch.price_list_id ? String(ch.price_list_id) : 'default'"
                      @update:model-value="(val) => { ch.price_list_id = val === 'default' || !val ? null : Number(val) }"
                    >
                      <SelectTrigger class="h-9 w-full text-xs bg-background">
                        <SelectValue placeholder="Harga Standar Cabang" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="default">Harga Standar Cabang</SelectItem>
                        <SelectItem v-for="pl in priceLists" :key="pl.id" :value="String(pl.id)">
                          {{ formatPriceListOptionLabel(pl) }}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <!-- Live tariff pill + remove -->
                  <div class="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                    <Badge
                      variant="outline"
                      class="text-[10px] font-medium tabular-nums w-[84px] justify-center"
                      :class="getTariffBadge(ch.price_list_id).classes"
                    >
                      {{ getTariffBadge(ch.price_list_id).label }}
                    </Badge>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      class="h-7 w-7 text-muted-foreground/70 hover:text-destructive hover:bg-destructive/10"
                      title="Hapus platform"
                      @click="removeDeliveryChannel(ch.code)"
                    >
                      <Trash2 class="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </div>

              <!-- Single unified Delivery tariff (when no platforms separated) -->
              <div v-else class="flex flex-col sm:flex-row sm:items-center gap-3 px-4 py-3.5">
                <div class="flex items-center gap-2.5 sm:w-44 shrink-0">
                  <div class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                    <Bike class="w-4 h-4" />
                  </div>
                  <div class="min-w-0">
                    <p class="text-xs font-semibold text-foreground leading-tight">Semua Delivery</p>
                    <p class="text-[10px] text-muted-foreground">Tarif seragam</p>
                  </div>
                </div>

                <div class="w-full sm:w-[280px] sm:ml-auto shrink-0">
                  <Select
                    :model-value="channelPriceLists.delivery ? String(channelPriceLists.delivery) : 'default'"
                    @update:model-value="(val) => { channelPriceLists.delivery = val === 'default' || !val ? null : Number(val) }"
                  >
                    <SelectTrigger class="h-9 w-full text-xs bg-background">
                      <SelectValue placeholder="Harga Standar Cabang" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="default">Harga Standar Cabang</SelectItem>
                      <SelectItem v-for="pl in priceLists" :key="pl.id" :value="String(pl.id)">
                        {{ formatPriceListOptionLabel(pl) }}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <Badge
                  variant="outline"
                  class="text-[10px] font-medium tabular-nums w-[84px] justify-center shrink-0 self-start sm:self-center"
                  :class="getTariffBadge(channelPriceLists.delivery).classes"
                >
                  {{ getTariffBadge(channelPriceLists.delivery).label }}
                </Badge>
              </div>

              <!-- Sleek Quick-Add Platform Footer -->
              <div class="border-t border-border/60 bg-muted/20 px-4 py-2.5 flex flex-wrap items-center gap-1.5">
                <span class="text-[11px] font-medium text-muted-foreground mr-1">
                  {{ deliveryChannels.length > 0 ? 'Tambah platform:' : 'Pisahkan per platform:' }}
                </span>

                <button
                  v-for="preset in availableDeliveryPresets"
                  :key="preset.code"
                  type="button"
                  class="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-background px-2.5 py-1 text-[11px] font-medium text-foreground/90 transition-all hover:border-primary/50 hover:bg-primary/5"
                  @click="addDeliveryPreset(preset)"
                >
                  <span class="h-1.5 w-1.5 rounded-full" :class="getDeliveryAccent(preset.code).dot" />
                  <span>{{ preset.name }}</span>
                  <Plus class="w-3 h-3 text-muted-foreground" />
                </button>

                <button
                  v-if="!showCustomDeliveryInput"
                  type="button"
                  class="inline-flex items-center gap-1 rounded-full border border-dashed border-border bg-transparent px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
                  @click="showCustomDeliveryInput = true"
                >
                  <Plus class="w-3 h-3" />
                  <span>Channel Lain</span>
                </button>

                <div v-else class="flex items-center gap-1.5 w-full sm:w-auto sm:ml-auto pt-1 sm:pt-0">
                  <Input
                    v-model="customDeliveryName"
                    placeholder="Nama platform (mis. MaximFood)..."
                    class="h-7 w-full sm:w-48 text-xs bg-background"
                    @keydown.enter.prevent="addCustomDeliveryChannel"
                    @keydown.esc="showCustomDeliveryInput = false"
                  />
                  <Button
                    type="button"
                    size="sm"
                    class="h-7 px-2.5 text-[11px]"
                    @click="addCustomDeliveryChannel"
                  >
                    Tambah
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    class="h-7 w-7 text-muted-foreground"
                    @click="showCustomDeliveryInput = false; customDeliveryName = ''"
                  >
                    <X class="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          </div>

          <!-- Empty Price Lists Hint -->
          <div
            v-if="priceLists.length === 0"
            class="flex items-center justify-between gap-3 rounded-xl border border-dashed border-border/80 bg-muted/15 px-4 py-3 text-xs"
          >
            <div class="flex items-center gap-2.5 text-muted-foreground">
              <Info class="w-4 h-4 shrink-0 text-primary" />
              <span>Belum ada Daftar Harga khusus. Buat tarif seperti <strong>GoFood (+20%)</strong> atau <strong>ShopeeFood (+25%)</strong> terlebih dahulu.</span>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              class="h-7 px-2.5 text-[11px] shrink-0"
              @click="router.push({ name: 'products.price-lists.index' })"
            >
              Buat Sekarang
            </Button>
          </div>
        </CardContent>
      </Card>

      <!-- Main Settings Grid -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <!-- Card 1: Tampilan & Format Cetak -->
        <Card class="rounded-2xl border-border/80 shadow-xs">
          <CardHeader class="pb-3">
            <CardTitle class="text-sm font-semibold flex items-center gap-2">
              <Printer class="w-4 h-4 text-primary" />
              <span>Tampilan & Format Cetak</span>
            </CardTitle>
            <CardDescription class="text-xs">
              Pilih layout katalog default dan jenis kertas cetak struk / nota untuk cabang ini.
            </CardDescription>
          </CardHeader>
          <CardContent class="space-y-5">
            <div class="space-y-2">
              <Label class="text-xs font-semibold">Mode Katalog Default</Label>
              <div class="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  class="flex items-center gap-2.5 rounded-xl border p-3 text-left transition-all"
                  :class="
                    defaultUiMode === 'grid'
                      ? 'border-primary bg-primary/5 ring-1 ring-primary/25'
                      : 'border-border/80 hover:bg-muted/40'
                  "
                  @click="defaultUiMode = 'grid'"
                >
                  <LayoutGrid class="w-4 h-4 shrink-0 text-primary" />
                  <div>
                    <p class="text-xs font-semibold">Grid Visual</p>
                    <p class="text-[10px] text-muted-foreground">Cocok untuk Cafe & Retail</p>
                  </div>
                </button>
                <button
                  type="button"
                  class="flex items-center gap-2.5 rounded-xl border p-3 text-left transition-all"
                  :class="
                    defaultUiMode === 'list'
                      ? 'border-primary bg-primary/5 ring-1 ring-primary/25'
                      : 'border-border/80 hover:bg-muted/40'
                  "
                  @click="defaultUiMode = 'list'"
                >
                  <List class="w-4 h-4 shrink-0 text-primary" />
                  <div>
                    <p class="text-xs font-semibold">Daftar Padat</p>
                    <p class="text-[10px] text-muted-foreground">Cocok untuk Grosir & TB</p>
                  </div>
                </button>
              </div>
            </div>

            <div class="space-y-2">
              <Label class="text-xs font-semibold">Template Cetak Default</Label>
              <Select v-model="printTemplate">
                <SelectTrigger class="h-9 w-full text-xs bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="thermal_80mm">Struk Thermal 80mm (Standar Kasir / Cafe)</SelectItem>
                  <SelectItem value="thermal_58mm">Struk Thermal 58mm (Printer Bluetooth / Mini)</SelectItem>
                  <SelectItem value="invoice_a5">Nota Penjualan A5 (Grosir / Toko Bangunan)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <!-- Card 2: Operasional Kasir & F&B -->
        <Card class="rounded-2xl border-border/80 shadow-xs">
          <CardHeader class="pb-3">
            <CardTitle class="text-sm font-semibold flex items-center gap-2">
              <SlidersHorizontal class="w-4 h-4 text-primary" />
              <span>Kapabilitas Operasional Kasir</span>
            </CardTitle>
            <CardDescription class="text-xs">
              Aktifkan fitur kasir sesuai kebutuhan operasional cabang ini.
            </CardDescription>
          </CardHeader>
          <CardContent class="space-y-4">
            <div class="space-y-1.5">
              <Label class="text-xs font-semibold">Tarif Service Charge Dine-in (%)</Label>
              <div class="flex items-center gap-2">
                <Input
                  v-model.number="serviceChargeRate"
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  class="h-9 w-32 text-xs tabular-nums"
                />
                <span class="text-xs text-muted-foreground">
                  % (hanya diterapkan pada pesanan Dine-in F&B)
                </span>
              </div>
            </div>

            <Separator />

            <div class="space-y-3">
              <div class="flex items-center justify-between gap-3">
                <div>
                  <Label for="set-item-notes" class="text-xs font-medium cursor-pointer">Catatan per Item</Label>
                  <p class="text-[11px] text-muted-foreground">Izinkan kasir menulis catatan khusus per baris produk (misal: less ice, potong 2m).</p>
                </div>
                <Switch id="set-item-notes" v-model="enableItemNotes" />
              </div>

              <div class="flex items-center justify-between gap-3">
                <div>
                  <Label for="set-decimal-qty" class="text-xs font-medium cursor-pointer">Kuantitas Desimal</Label>
                  <p class="text-[11px] text-muted-foreground">Izinkan input qty pecahan seperti 0.5 kg atau 2.5 m³ (Toko Bangunan / Laundry / Curah).</p>
                </div>
                <Switch id="set-decimal-qty" v-model="allowDecimalQty" />
              </div>

              <div class="flex items-center justify-between gap-3">
                <div>
                  <Label for="set-fast-scan" class="text-xs font-medium cursor-pointer">Barcode Fast-Scan</Label>
                  <p class="text-[11px] text-muted-foreground">Scan barcode atau tekan Enter langsung menambahkan item ke keranjang.</p>
                </div>
                <Switch id="set-fast-scan" v-model="barcodeFastScan" />
              </div>

              <div class="flex items-center justify-between gap-3">
                <div>
                  <Label for="set-req-cust" class="text-xs font-medium cursor-pointer">Wajib Pilih Pelanggan</Label>
                  <p class="text-[11px] text-muted-foreground">Mewajibkan data pelanggan sebelum menyelesaikan transaksi (Laundry / Distributor).</p>
                </div>
                <Switch id="set-req-cust" v-model="requireCustomer" />
              </div>
            </div>
          </CardContent>
        </Card>

        <!-- Card 3: Kebijakan Diskon Kasir & Guardrail Anti-Fraud -->
        <Card class="rounded-2xl border-border/80 shadow-xs lg:col-span-2">
          <CardHeader class="pb-3 flex flex-row items-start justify-between gap-3">
            <div>
              <CardTitle class="text-sm font-semibold flex items-center gap-2">
                <Tag class="w-4 h-4 text-primary" />
                <span>Kebijakan Diskon Kasir &amp; Guardrail PIN</span>
              </CardTitle>
              <CardDescription class="text-xs">
                Batasi pemberian diskon manual kasir pada cabang ini. Transaksi yang melebihi batas otomatis memerlukan PIN Supervisor.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="xs"
              class="shrink-0 gap-1"
              @click="router.push({ name: 'sales.discounts.index' })"
            >
              <span>Kelola Master Diskon</span>
              <ExternalLink class="w-3 h-3" />
            </Button>
          </CardHeader>
          <CardContent class="space-y-4">
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div class="flex items-center justify-between gap-3 rounded-xl border p-3 bg-muted/20">
                <div>
                  <Label for="set-allow-adhoc" class="text-xs font-medium cursor-pointer">Izinkan Diskon Manual Bebas</Label>
                  <p class="text-[11px] text-muted-foreground">Jika nonaktif, kasir hanya bisa memakai Preset Master Diskon atau meminta PIN Supervisor.</p>
                </div>
                <Switch id="set-allow-adhoc" v-model="allowManualAdHocDiscount" />
              </div>

              <div class="flex items-center justify-between gap-3 rounded-xl border p-3 bg-muted/20">
                <div>
                  <Label for="set-req-disc-reason" class="text-xs font-medium cursor-pointer">Wajib Alasan Diskon Manual</Label>
                  <p class="text-[11px] text-muted-foreground">Kasir wajib memilih alasan operasional setiap kali menerapkan diskon manual.</p>
                </div>
                <Switch id="set-req-disc-reason" v-model="requireReasonForManualDiscount" />
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div class="space-y-1.5">
                <Label class="text-xs font-medium">Batas Maks. Diskon Kasir Tanpa PIN (%)</Label>
                <NumberField
                  :model-value="maxCashierDiscountPercent === '' ? undefined : Number(maxCashierDiscountPercent)"
                  :min="0"
                  :max="100"
                  :step="1"
                  @update:model-value="(val) => { maxCashierDiscountPercent = val === undefined || Number.isNaN(val) ? '' : val }"
                >
                  <NumberFieldContent>
                    <NumberFieldDecrement />
                    <NumberFieldInput class="h-9 text-xs tabular-nums" placeholder="Kosongkan = tanpa batas" />
                    <NumberFieldIncrement />
                  </NumberFieldContent>
                </NumberField>
                <p class="text-[11px] text-muted-foreground">Contoh: 10 berarti diskon di atas 10% wajib PIN Supervisor.</p>
              </div>

              <div class="space-y-1.5">
                <Label class="text-xs font-medium">Batas Maks. Nominal Diskon Kasir Tanpa PIN (Rp)</Label>
                <MoneyInput
                  v-model="maxCashierDiscountAmount"
                  class="h-9"
                  input-class="text-xs"
                  placeholder="Kosongkan = tanpa batas"
                />
                <p class="text-[11px] text-muted-foreground">Contoh: Rp 50.000 berarti potongan lebih besar wajib PIN Supervisor.</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <!-- Footer Action -->
      <div class="flex items-center justify-end gap-3 pt-2">
        <Button type="button" size="sm" class="h-9 px-5 gap-1.5" :disabled="saving" @click="handleSave">
          <Save class="w-4 h-4" />
          {{ saving ? 'Menyimpan...' : 'Simpan Pengaturan Cabang' }}
        </Button>
      </div>
    </template>
  </main>
</template>
