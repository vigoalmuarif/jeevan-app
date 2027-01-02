<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  Add01Icon,
  Building03Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  ComputerIcon,
  CreditCardIcon,
  Delete02Icon,
  DeliveryTruck01Icon,
  FloppyDiskIcon,
  InformationCircleIcon,
  LayoutGridIcon,
  LeftToRightListBulletIcon,
  LinkSquare02Icon,
  LockIcon,
  PrinterIcon,
  Restaurant01Icon,
  RotateClockwiseIcon,
  ShoppingBag01Icon,
  SlidersHorizontalIcon,
  SparklesIcon,
  Store01Icon,
  Tag01Icon,
  Tick02Icon,
  Wallet01Icon,
} from '@hugeicons/core-free-icons'
import { toast } from 'vue-sonner'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { MoneyInput } from '@/components/ui/input-group'
import { Label } from '@/components/ui/label'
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
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import SettingsPanelSkeleton from '@/modules/settings/components/SettingsPanelSkeleton.vue'
import SettingsPanelState from '@/modules/settings/components/SettingsPanelState.vue'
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

type PosSubTab = 'general' | 'fnb' | 'discount' | 'display'

const router = useRouter()
const activeSubTab = ref<PosSubTab>('general')
const loading = ref(true)
const saving = ref(false)
const loadError = ref<string | null>(null)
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
const enableKitchenDisplay = ref(true)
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
const cfdWelcomeMessage = ref('')
const cfdThankYouMessage = ref('')
const cfdCompletedSeconds = ref<number>(8)
const cfdBannerIntervalSeconds = ref<number>(6)
const cfdQrisPayload = ref('')
const cfdQrisImageUrl = ref('')
const cfdIdleBanners = ref<string[]>([])
const newBannerUrl = ref('')

function addIdleBanner() {
  const clean = newBannerUrl.value.trim()
  if (!clean) return
  if (cfdIdleBanners.value.length >= 10) {
    toast.warning('Maksimal 10 gambar banner promo per cabang.')
    return
  }
  if (cfdIdleBanners.value.includes(clean)) {
    toast.warning('URL banner tersebut sudah ada.')
    return
  }
  cfdIdleBanners.value.push(clean)
  newBannerUrl.value = ''
}

function removeIdleBanner(idx: number) {
  cfdIdleBanners.value.splice(idx, 1)
}

const DELIVERY_PRESETS = [
  { code: 'gofood', name: 'GoFood' },
  { code: 'grabfood', name: 'GrabFood' },
  { code: 'shopeefood', name: 'ShopeeFood' },
  { code: 'own_delivery', name: 'Kurir Toko' },
]

const availableDeliveryPresets = computed(() =>
  DELIVERY_PRESETS.filter((p) => !deliveryChannels.value.some((c) => c.code === p.code)),
)

function getDeliveryShort(code: string): string {
  const key = code.toLowerCase()
  if (key.includes('gofood')) return 'GF'
  if (key.includes('grab')) return 'GR'
  if (key.includes('shopee')) return 'SF'
  if (key.includes('own') || key.includes('kurir')) return 'KT'
  return code.slice(0, 2).toUpperCase()
}

function getTariffBadge(priceListId: number | null | undefined): {
  label: string
  variant: 'outline' | 'secondary' | 'default'
} {
  if (!priceListId) {
    return { label: 'Standar', variant: 'secondary' }
  }
  const pl = priceLists.value.find((p) => p.id === priceListId)
  if (!pl) {
    return { label: 'Tarif Khusus', variant: 'default' }
  }
  if (pl.default_markup_percent && pl.default_markup_percent > 0) {
    return { label: `+${pl.default_markup_percent}%`, variant: 'outline' }
  }
  if (pl.default_markup_percent && pl.default_markup_percent < 0) {
    return { label: `${pl.default_markup_percent}%`, variant: 'secondary' }
  }
  return { label: 'Tarif Khusus', variant: 'default' }
}

function formatPriceListOptionLabel(pl: PosPriceListOption): string {
  const parts: string[] = [pl.name]
  if (
    pl.default_markup_percent !== null &&
    pl.default_markup_percent !== undefined &&
    pl.default_markup_percent !== 0
  ) {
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
  const slug =
    cleanName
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
      activeConfig.value?.kitchen_display_entitled ||
      activeConfig.value?.industry_preset === 'cafe',
  ),
)

watch(isFnbBranch, (isFnb) => {
  if (!isFnb && activeSubTab.value === 'fnb') {
    activeSubTab.value = 'general'
  }
})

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

  const fnbTypes = (cfg.enabled_order_types ?? []).filter(
    (t) => t === 'dine_in' || t === 'takeaway' || t === 'delivery',
  )
  enabledOrderTypes.value = fnbTypes.length > 0 ? fnbTypes : ['dine_in', 'takeaway', 'delivery']
  paymentFlow.value = cfg.payment_flow ?? 'flexible'
  autoCleaningAfterPayment.value = Boolean(cfg.auto_cleaning_after_payment)
  enableKitchenDisplay.value = cfg.enable_kitchen_display !== undefined ? Boolean(cfg.enable_kitchen_display) : true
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
  requireReasonForManualDiscount.value =
    cfg.discount_policy?.require_reason_for_manual_discount ?? false
  cfdWelcomeMessage.value = cfg.customer_display?.welcome_message ?? ''
  cfdThankYouMessage.value = cfg.customer_display?.thank_you_message ?? ''
  cfdCompletedSeconds.value = Number(cfg.customer_display?.completed_display_seconds ?? 8)
  cfdBannerIntervalSeconds.value = Number(cfg.customer_display?.banner_interval_seconds ?? 6)
  cfdQrisPayload.value = cfg.customer_display?.qris_payload ?? ''
  cfdQrisImageUrl.value = cfg.customer_display?.qris_image_url ?? ''
  cfdIdleBanners.value = Array.isArray(cfg.customer_display?.idle_banners)
    ? [...cfg.customer_display.idle_banners]
    : []
}

watch(activeConfig, (cfg) => {
  syncFormFromConfig(cfg)
})

async function loadOptions() {
  loading.value = true
  loadError.value = null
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
    loadError.value = extractApiError(err, 'Gagal memuat pengaturan POS cabang.')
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
      customer_display: {
        welcome_message: cfdWelcomeMessage.value.trim() || null,
        thank_you_message: cfdThankYouMessage.value.trim() || null,
        completed_display_seconds: Math.max(3, Math.min(30, Number(cfdCompletedSeconds.value || 8))),
        banner_interval_seconds: Math.max(3, Math.min(30, Number(cfdBannerIntervalSeconds.value || 6))),
        qris_payload: cfdQrisPayload.value.trim() || null,
        qris_image_url: cfdQrisImageUrl.value.trim() || null,
        idle_banners: cfdIdleBanners.value.map((u) => u.trim()).filter(Boolean),
      },
      ...(isFnbBranch.value
        ? {
            enabled_order_types: enabledOrderTypes.value,
            payment_flow: paymentFlow.value,
            auto_cleaning_after_payment: autoCleaningAfterPayment.value,
            ...(activeConfig.value?.kitchen_display_entitled
              ? { enable_kitchen_display: enableKitchenDisplay.value }
              : {}),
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
      customer_display: null,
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
  <SettingsPanelSkeleton v-if="loading" :rows="5" show-tabs />

  <SettingsPanelState
    v-else-if="loadError"
    kind="recoverable"
    :message="loadError"
    @retry="loadOptions"
  />

  <SettingsPanelState
    v-else-if="!activeConfig"
    kind="empty"
    title="Belum Ada Cabang Aktif"
    message="Tambahkan minimal satu cabang untuk mengelola pengaturan kasir POS."
  />

  <div v-else class="flex flex-col gap-5">
    <!-- Branch Selector & Preset Summary Card -->
    <Card>
      <CardContent class="flex flex-col gap-3.5 py-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2.5">
            <Select
              v-if="branches.length > 0"
              :model-value="selectedBranchId ? String(selectedBranchId) : ''"
              @update:model-value="(val) => (selectedBranchId = Number(val))"
            >
              <SelectTrigger class="w-56 bg-background">
                <div class="flex items-center gap-1.5 truncate">
                  <HugeiconsIcon
                    :icon="Building03Icon"
                    class="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <SelectValue placeholder="Pilih Cabang" />
                </div>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem v-for="b in branches" :key="b.id" :value="String(b.id)">
                    {{ b.name }}{{ b.is_main ? ' (Pusat)' : '' }}
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>

            <Badge variant="default" class="text-[11px]">
              <HugeiconsIcon :icon="SparklesIcon" class="mr-1 size-3" aria-hidden="true" />
              {{ industryLabel }}
            </Badge>
            <Badge v-if="activeConfig.has_branch_override" variant="secondary" class="text-[10px]">
              Disesuaikan Cabang
            </Badge>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              :disabled="saving"
              @click="handleResetPreset"
            >
              <HugeiconsIcon :icon="RotateClockwiseIcon" data-icon="inline-start" aria-hidden="true" />
              Reset Default
            </Button>
            <Button type="button" size="sm" :disabled="saving" @click="handleSave">
              <Spinner v-if="saving" data-icon="inline-start" />
              <HugeiconsIcon v-else :icon="FloppyDiskIcon" data-icon="inline-start" aria-hidden="true" />
              Simpan Cabang
            </Button>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <span class="mr-1 text-[11px] text-muted-foreground">Modul Paket:</span>
          <Badge
            v-for="mod in moduleBadges"
            :key="mod.key"
            :variant="mod.enabled ? 'outline' : 'secondary'"
            :class="cn('gap-1 text-[10px]', !mod.enabled && 'opacity-60')"
          >
            <HugeiconsIcon
              :icon="mod.enabled ? CheckmarkCircle02Icon : LockIcon"
              class="size-3"
              aria-hidden="true"
            />
            {{ mod.label }}
          </Badge>
        </div>
      </CardContent>
    </Card>

    <!-- Sub-Tabs for POS Settings -->
    <Tabs v-model="activeSubTab">
      <TabsList class="flex w-fit flex-wrap gap-1">
        <TabsTrigger value="general" class="gap-1.5">
          <HugeiconsIcon :icon="SlidersHorizontalIcon" class="size-4" aria-hidden="true" />
          Kasir &amp; Tampilan
        </TabsTrigger>
        <TabsTrigger v-if="isFnbBranch" value="fnb" class="gap-1.5">
          <HugeiconsIcon :icon="Restaurant01Icon" class="size-4" aria-hidden="true" />
          Layanan F&amp;B &amp; Delivery
        </TabsTrigger>
        <TabsTrigger value="discount" class="gap-1.5">
          <HugeiconsIcon :icon="Tag01Icon" class="size-4" aria-hidden="true" />
          Kebijakan Diskon
        </TabsTrigger>
        <TabsTrigger value="display" class="gap-1.5">
          <HugeiconsIcon :icon="ComputerIcon" class="size-4" aria-hidden="true" />
          Layar Customer
        </TabsTrigger>
      </TabsList>
    </Tabs>

    <!-- Sub-Tab 1: Kasir & Tampilan -->
    <div v-if="activeSubTab === 'general'" class="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader class="border-b">
          <CardTitle class="flex items-center gap-2 text-base">
            <HugeiconsIcon :icon="PrinterIcon" class="size-4 text-primary" aria-hidden="true" />
            Tampilan &amp; Format Cetak
          </CardTitle>
          <CardDescription>
            Pilih layout katalog default dan jenis kertas cetak struk / nota untuk cabang ini.
          </CardDescription>
        </CardHeader>
        <CardContent class="flex flex-col gap-5 pt-5">
          <Field>
            <FieldLabel>Mode Katalog Default</FieldLabel>
            <div class="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                :class="
                  cn(
                    'flex items-center gap-2.5 rounded-xl border p-3 text-left transition-all',
                    defaultUiMode === 'grid'
                      ? 'border-primary bg-primary/5 ring-1 ring-primary/25'
                      : 'border-border hover:bg-muted/40',
                  )
                "
                @click="defaultUiMode = 'grid'"
              >
                <HugeiconsIcon :icon="LayoutGridIcon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
                <div>
                  <p class="text-xs font-semibold">Grid Visual</p>
                  <p class="text-[11px] text-muted-foreground">Cafe &amp; Retail</p>
                </div>
              </button>
              <button
                type="button"
                :class="
                  cn(
                    'flex items-center gap-2.5 rounded-xl border p-3 text-left transition-all',
                    defaultUiMode === 'list'
                      ? 'border-primary bg-primary/5 ring-1 ring-primary/25'
                      : 'border-border hover:bg-muted/40',
                  )
                "
                @click="defaultUiMode = 'list'"
              >
                <HugeiconsIcon :icon="LeftToRightListBulletIcon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
                <div>
                  <p class="text-xs font-semibold">Daftar Padat</p>
                  <p class="text-[11px] text-muted-foreground">Grosir &amp; TB</p>
                </div>
              </button>
            </div>
          </Field>

          <Field>
            <FieldLabel>Template Cetak Default</FieldLabel>
            <Select v-model="printTemplate">
              <SelectTrigger class="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="thermal_80mm">Struk Thermal 80mm (Standar Kasir / Cafe)</SelectItem>
                  <SelectItem value="thermal_58mm">Struk Thermal 58mm (Printer Bluetooth / Mini)</SelectItem>
                  <SelectItem value="invoice_a5">Nota Penjualan A5 (Grosir / Toko Bangunan)</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader class="border-b">
          <CardTitle class="flex items-center gap-2 text-base">
            <HugeiconsIcon :icon="SlidersHorizontalIcon" class="size-4 text-primary" aria-hidden="true" />
            Kapabilitas Operasional Kasir
          </CardTitle>
          <CardDescription>
            Aktifkan fitur kasir sesuai kebutuhan operasional cabang ini.
          </CardDescription>
        </CardHeader>
        <CardContent class="flex flex-col gap-4 pt-5">
          <Field>
            <FieldLabel>Tarif Service Charge Dine-in (%)</FieldLabel>
            <NumberField
              :model-value="serviceChargeRate"
              :min="0"
              :max="100"
              :step="0.5"
              @update:model-value="(val) => { serviceChargeRate = Number(val ?? 0) }"
            >
              <NumberFieldContent>
                <NumberFieldDecrement />
                <NumberFieldInput class="tabular-nums" />
                <NumberFieldIncrement />
              </NumberFieldContent>
            </NumberField>
            <FieldDescription>Hanya diterapkan pada pesanan Dine-in F&amp;B.</FieldDescription>
          </Field>

          <Separator />

          <div class="flex flex-col gap-3.5">
            <div class="flex items-center justify-between gap-3">
              <div>
                <Label for="set-item-notes" class="cursor-pointer text-xs font-medium">Catatan per Item</Label>
                <p class="text-[11px] text-muted-foreground">
                  Izinkan kasir menulis catatan khusus per baris produk (misal: less ice, potong 2m).
                </p>
              </div>
              <Switch id="set-item-notes" v-model="enableItemNotes" />
            </div>

            <div class="flex items-center justify-between gap-3">
              <div>
                <Label for="set-decimal-qty" class="cursor-pointer text-xs font-medium">Kuantitas Desimal</Label>
                <p class="text-[11px] text-muted-foreground">
                  Izinkan input qty pecahan seperti 0.5 kg atau 2.5 m³ (Toko Bangunan / Laundry / Curah).
                </p>
              </div>
              <Switch id="set-decimal-qty" v-model="allowDecimalQty" />
            </div>

            <div class="flex items-center justify-between gap-3">
              <div>
                <Label for="set-fast-scan" class="cursor-pointer text-xs font-medium">Barcode Fast-Scan</Label>
                <p class="text-[11px] text-muted-foreground">
                  Scan barcode atau tekan Enter langsung menambahkan item ke keranjang.
                </p>
              </div>
              <Switch id="set-fast-scan" v-model="barcodeFastScan" />
            </div>

            <div class="flex items-center justify-between gap-3">
              <div>
                <Label for="set-req-cust" class="cursor-pointer text-xs font-medium">Wajib Pilih Pelanggan</Label>
                <p class="text-[11px] text-muted-foreground">
                  Mewajibkan data pelanggan sebelum menyelesaikan transaksi (Laundry / Distributor).
                </p>
              </div>
              <Switch id="set-req-cust" v-model="requireCustomer" />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>

    <!-- Sub-Tab 2: Layanan F&B & Delivery -->
    <div v-else-if="activeSubTab === 'fnb' && isFnbBranch" class="flex flex-col gap-5">
      <Card>
        <CardHeader class="flex flex-col gap-3 border-b md:flex-row md:items-center md:justify-between">
          <div class="flex flex-col gap-1">
            <CardTitle class="flex items-center gap-2 text-base">
              <HugeiconsIcon :icon="Restaurant01Icon" class="size-4 text-primary" aria-hidden="true" />
              Alur Layanan F&amp;B Cabang
            </CardTitle>
            <CardDescription>
              Tentukan tipe pesanan, model pembayaran, dan perilaku meja sesuai karakter outlet cabang ini.
            </CardDescription>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              @click="applyFnbPreset('takeaway_booth')"
            >
              <HugeiconsIcon :icon="Store01Icon" data-icon="inline-start" aria-hidden="true" />
              Preset Booth Takeaway
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              @click="applyFnbPreset('cafe_dine_in')"
            >
              <HugeiconsIcon :icon="Restaurant01Icon" data-icon="inline-start" aria-hidden="true" />
              Preset Cafe &amp; Resto
            </Button>
          </div>
        </CardHeader>

        <CardContent class="flex flex-col gap-5 pt-5">
          <!-- 1. Enabled Order Types -->
          <div class="flex flex-col gap-2.5">
            <div class="flex items-center justify-between gap-2">
              <Label class="text-xs font-semibold">Tipe Pesanan Aktif di Kasir</Label>
              <span class="text-[11px] text-muted-foreground">Minimal 1 tipe aktif</span>
            </div>
            <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <button
                v-for="opt in FNB_ORDER_TYPE_OPTIONS"
                :key="opt.value"
                type="button"
                :class="
                  cn(
                    'flex items-center gap-3 rounded-xl border p-3 text-left transition-all',
                    enabledOrderTypes.includes(opt.value)
                      ? 'border-primary bg-primary/5 ring-1 ring-primary/25'
                      : 'border-border bg-background opacity-75 hover:bg-muted/40',
                  )
                "
                @click="toggleOrderType(opt.value)"
              >
                <div
                  :class="
                    cn(
                      'flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors',
                      enabledOrderTypes.includes(opt.value)
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground',
                    )
                  "
                >
                  <HugeiconsIcon
                    :icon="
                      opt.value === 'dine_in'
                        ? Restaurant01Icon
                        : opt.value === 'takeaway'
                          ? ShoppingBag01Icon
                          : DeliveryTruck01Icon
                    "
                    class="size-4"
                    aria-hidden="true"
                  />
                </div>
                <div class="min-w-0 flex-1">
                  <p class="text-xs font-semibold text-foreground">{{ opt.label }}</p>
                  <p class="truncate text-[11px] text-muted-foreground">{{ opt.desc }}</p>
                </div>
                <div
                  :class="
                    cn(
                      'flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors',
                      enabledOrderTypes.includes(opt.value)
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-muted-foreground/30',
                    )
                  "
                >
                  <HugeiconsIcon
                    v-if="enabledOrderTypes.includes(opt.value)"
                    :icon="Tick02Icon"
                    class="size-2.5"
                    aria-hidden="true"
                  />
                </div>
              </button>
            </div>

            <Alert v-if="!isDineInEnabled">
              <HugeiconsIcon :icon="InformationCircleIcon" class="size-4" aria-hidden="true" />
              <AlertDescription class="text-xs">
                <strong>Mode Takeaway / Booth Aktif:</strong> Karena Dine-in nonaktif, fitur Pemilihan Meja dan Service Charge otomatis disembunyikan di kasir cabang ini, dan alur pembayaran dikunci ke <strong>Bayar di Awal</strong>.
              </AlertDescription>
            </Alert>
          </div>

          <Separator />

          <!-- 2. Payment Flow -->
          <div class="flex flex-col gap-2.5">
            <div class="flex items-center justify-between gap-2">
              <Label class="text-xs font-semibold">Alur Pembayaran (Payment Flow)</Label>
              <Badge v-if="!canUseOpenBillFlow" variant="secondary" class="gap-1 text-[10px]">
                <HugeiconsIcon :icon="LockIcon" class="size-3" aria-hidden="true" />
                Dikunci ke Bayar di Awal
              </Badge>
            </div>

            <div class="grid grid-cols-1 gap-2.5 md:grid-cols-3">
              <button
                v-for="flow in PAYMENT_FLOW_OPTIONS"
                :key="flow.value"
                type="button"
                :disabled="flow.requiresTable && !canUseOpenBillFlow"
                :class="
                  cn(
                    'flex flex-col justify-between gap-2 rounded-xl border p-3.5 text-left transition-all disabled:cursor-not-allowed disabled:opacity-50',
                    paymentFlow === flow.value
                      ? 'border-primary bg-primary/5 ring-1 ring-primary/25'
                      : 'border-border bg-background hover:bg-muted/40',
                  )
                "
                @click="paymentFlow = flow.value"
              >
                <div class="flex w-full items-center justify-between gap-2">
                  <div class="flex items-center gap-1.5">
                    <HugeiconsIcon
                      :icon="
                        flow.value === 'pay_first'
                          ? CreditCardIcon
                          : flow.value === 'pay_later'
                            ? Wallet01Icon
                            : SparklesIcon
                      "
                      class="size-4 text-primary"
                      aria-hidden="true"
                    />
                    <span class="text-xs font-semibold text-foreground">{{ flow.label }}</span>
                  </div>
                  <Badge variant="secondary" class="h-4 px-1.5 py-0 text-[9px]">{{ flow.badge }}</Badge>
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
            <div class="flex flex-col gap-0.5">
              <Label
                for="set-auto-cleaning"
                :class="cn('text-xs font-medium', isDineInEnabled ? 'cursor-pointer' : 'opacity-60')"
              >
                Status Meja "Perlu Dibersihkan" Setelah Bayar
              </Label>
              <p class="text-[11px] text-muted-foreground">
                Saat Open Bill dilunasi, otomatis ubah status meja ke <strong>Perlu Dibersihkan</strong> hingga staf menandai meja sudah rapi.
              </p>
            </div>
            <Switch
              id="set-auto-cleaning"
              v-model="autoCleaningAfterPayment"
              :disabled="!isDineInEnabled"
            />
          </div>

          <template v-if="activeConfig?.kitchen_display_entitled">
            <Separator />

            <!-- 4. Branch-Level Kitchen Display (KDS) Toggle -->
            <div class="flex items-center justify-between gap-4">
              <div class="flex flex-col gap-0.5">
                <Label for="set-enable-kds" class="cursor-pointer text-xs font-medium">
                  Aktifkan Kitchen Display (KDS)
                </Label>
                <p class="text-[11px] text-muted-foreground">
                  Kirim item pesanan F&amp;B ke layar dapur/bar secara otomatis. Matikan jika cabang ini tidak menggunakan KDS.
                </p>
              </div>
              <Switch id="set-enable-kds" v-model="enableKitchenDisplay" />
            </div>
          </template>
        </CardContent>
      </Card>

      <!-- Channel Price List & Delivery Mapping Card -->
      <Card>
        <CardHeader class="flex flex-col gap-3 border-b md:flex-row md:items-center md:justify-between">
          <div class="flex flex-col gap-1">
            <CardTitle class="flex items-center gap-2 text-base">
              <HugeiconsIcon :icon="Tag01Icon" class="size-4 text-primary" aria-hidden="true" />
              Tarif &amp; Daftar Harga per Channel
            </CardTitle>
            <CardDescription>
              Atur daftar harga otomatis untuk layanan outlet dan setiap platform delivery.
            </CardDescription>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            @click="router.push({ name: 'products.price-lists.index' })"
          >
            Kelola Daftar Harga
            <HugeiconsIcon :icon="LinkSquare02Icon" data-icon="inline-end" aria-hidden="true" />
          </Button>
        </CardHeader>

        <CardContent class="flex flex-col gap-6 pt-5">
          <!-- Layanan Outlet -->
          <div class="flex flex-col gap-3">
            <span class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Layanan Outlet
            </span>

            <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div
                v-for="opt in FNB_ORDER_TYPE_OPTIONS.filter((o) => o.value !== 'delivery')"
                :key="`pl-${opt.value}`"
                :class="
                  cn(
                    'flex flex-col gap-3 rounded-xl border bg-card p-3.5 transition-all',
                    !enabledOrderTypes.includes(opt.value) && 'bg-muted/20 opacity-55',
                  )
                "
              >
                <div class="flex items-center justify-between gap-2">
                  <div class="flex min-w-0 items-center gap-2.5">
                    <div class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <HugeiconsIcon
                        :icon="opt.value === 'dine_in' ? Restaurant01Icon : ShoppingBag01Icon"
                        class="size-4"
                        aria-hidden="true"
                      />
                    </div>
                    <div class="min-w-0">
                      <p class="text-xs font-semibold leading-tight text-foreground">{{ opt.label }}</p>
                      <p class="truncate text-[11px] text-muted-foreground">{{ opt.desc }}</p>
                    </div>
                  </div>

                  <Badge
                    v-if="!enabledOrderTypes.includes(opt.value)"
                    variant="secondary"
                    class="shrink-0 text-[10px]"
                  >
                    Nonaktif
                  </Badge>
                  <Badge
                    v-else
                    :variant="getTariffBadge(channelPriceLists[opt.value as 'dine_in' | 'takeaway']).variant"
                    class="shrink-0 text-[10px] tabular-nums"
                  >
                    {{ getTariffBadge(channelPriceLists[opt.value as 'dine_in' | 'takeaway']).label }}
                  </Badge>
                </div>

                <Select
                  :disabled="!enabledOrderTypes.includes(opt.value)"
                  :model-value="
                    channelPriceLists[opt.value as 'dine_in' | 'takeaway']
                      ? String(channelPriceLists[opt.value as 'dine_in' | 'takeaway'])
                      : 'default'
                  "
                  @update:model-value="
                    (val) => {
                      channelPriceLists[opt.value as 'dine_in' | 'takeaway'] =
                        val === 'default' || !val ? null : Number(val)
                    }
                  "
                >
                  <SelectTrigger class="w-full">
                    <SelectValue placeholder="Harga Standar Cabang" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="default">Harga Standar Cabang</SelectItem>
                      <SelectItem v-for="pl in priceLists" :key="pl.id" :value="String(pl.id)">
                        {{ formatPriceListOptionLabel(pl) }}
                      </SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <!-- Platform Delivery -->
          <div
            :class="
              cn(
                'flex flex-col gap-3',
                !enabledOrderTypes.includes('delivery') && 'pointer-events-none opacity-55',
              )
            "
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Platform Delivery
                </span>
                <Badge v-if="!enabledOrderTypes.includes('delivery')" variant="secondary" class="text-[10px]">
                  Nonaktif
                </Badge>
                <Badge v-else variant="secondary" class="text-[10px] tabular-nums">
                  {{ deliveryChannels.length > 0 ? `${deliveryChannels.length} platform` : '1 tarif seragam' }}
                </Badge>
              </div>
              <span class="text-[11px] text-muted-foreground">
                Tiap platform bebas pakai tarif berbeda, sama, atau standar
              </span>
            </div>

            <div class="overflow-hidden rounded-xl border bg-card">
              <div v-if="deliveryChannels.length > 0" class="divide-y">
                <div
                  v-for="ch in deliveryChannels"
                  :key="ch.code"
                  class="flex flex-col gap-3 px-4 py-3 transition-colors hover:bg-muted/25 sm:flex-row sm:items-center"
                >
                  <div class="flex shrink-0 items-center gap-2.5 sm:w-44">
                    <div class="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-[10px] font-bold text-primary">
                      {{ getDeliveryShort(ch.code) }}
                    </div>
                    <span class="truncate text-xs font-semibold text-foreground">{{ ch.name }}</span>
                  </div>

                  <div class="w-full shrink-0 sm:ml-auto sm:w-72">
                    <Select
                      :model-value="ch.price_list_id ? String(ch.price_list_id) : 'default'"
                      @update:model-value="
                        (val) => {
                          ch.price_list_id = val === 'default' || !val ? null : Number(val)
                        }
                      "
                    >
                      <SelectTrigger class="w-full">
                        <SelectValue placeholder="Harga Standar Cabang" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="default">Harga Standar Cabang</SelectItem>
                          <SelectItem v-for="pl in priceLists" :key="pl.id" :value="String(pl.id)">
                            {{ formatPriceListOptionLabel(pl) }}
                          </SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>

                  <div class="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
                    <Badge
                      :variant="getTariffBadge(ch.price_list_id).variant"
                      class="w-20 justify-center text-[10px] tabular-nums"
                    >
                      {{ getTariffBadge(ch.price_list_id).label }}
                    </Badge>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      class="size-7 text-muted-foreground hover:text-destructive"
                      title="Hapus platform"
                      @click="removeDeliveryChannel(ch.code)"
                    >
                      <HugeiconsIcon :icon="Delete02Icon" class="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </div>

              <div v-else class="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center">
                <div class="flex shrink-0 items-center gap-2.5 sm:w-44">
                  <div class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <HugeiconsIcon :icon="DeliveryTruck01Icon" class="size-4" aria-hidden="true" />
                  </div>
                  <div class="min-w-0">
                    <p class="text-xs font-semibold leading-tight text-foreground">Semua Delivery</p>
                    <p class="text-[10px] text-muted-foreground">Tarif seragam</p>
                  </div>
                </div>

                <div class="w-full shrink-0 sm:ml-auto sm:w-72">
                  <Select
                    :model-value="channelPriceLists.delivery ? String(channelPriceLists.delivery) : 'default'"
                    @update:model-value="
                      (val) => {
                        channelPriceLists.delivery = val === 'default' || !val ? null : Number(val)
                      }
                    "
                  >
                    <SelectTrigger class="w-full">
                      <SelectValue placeholder="Harga Standar Cabang" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="default">Harga Standar Cabang</SelectItem>
                        <SelectItem v-for="pl in priceLists" :key="pl.id" :value="String(pl.id)">
                          {{ formatPriceListOptionLabel(pl) }}
                        </SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>

                <Badge
                  :variant="getTariffBadge(channelPriceLists.delivery).variant"
                  class="w-20 shrink-0 justify-center self-start text-[10px] tabular-nums sm:self-center"
                >
                  {{ getTariffBadge(channelPriceLists.delivery).label }}
                </Badge>
              </div>

              <div class="flex flex-wrap items-center gap-1.5 border-t bg-muted/20 px-4 py-2.5">
                <span class="mr-1 text-[11px] font-medium text-muted-foreground">
                  {{ deliveryChannels.length > 0 ? 'Tambah platform:' : 'Pisahkan per platform:' }}
                </span>

                <Button
                  v-for="preset in availableDeliveryPresets"
                  :key="preset.code"
                  type="button"
                  variant="outline"
                  size="sm"
                  class="h-7 rounded-full px-2.5 text-[11px]"
                  @click="addDeliveryPreset(preset)"
                >
                  {{ preset.name }}
                  <HugeiconsIcon :icon="Add01Icon" data-icon="inline-end" aria-hidden="true" />
                </Button>

                <Button
                  v-if="!showCustomDeliveryInput"
                  type="button"
                  variant="ghost"
                  size="sm"
                  class="h-7 rounded-full border border-dashed px-2.5 text-[11px]"
                  @click="showCustomDeliveryInput = true"
                >
                  <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" aria-hidden="true" />
                  Channel Lain
                </Button>

                <div v-else class="flex w-full items-center gap-1.5 pt-1 sm:ml-auto sm:w-auto sm:pt-0">
                  <Input
                    v-model="customDeliveryName"
                    placeholder="Nama platform (mis. MaximFood)..."
                    class="h-7 w-full text-xs sm:w-48"
                    @keydown="(e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); addCustomDeliveryChannel() } else if (e.key === 'Escape') { showCustomDeliveryInput = false } }"
                  />
                  <Button type="button" size="sm" class="h-7 px-2.5 text-xs" @click="addCustomDeliveryChannel">
                    Tambah
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    class="size-7"
                    @click="showCustomDeliveryInput = false; customDeliveryName = ''"
                  >
                    <HugeiconsIcon :icon="Cancel01Icon" class="size-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </div>
          </div>

          <Alert v-if="priceLists.length === 0">
            <HugeiconsIcon :icon="InformationCircleIcon" class="size-4" aria-hidden="true" />
            <AlertDescription class="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span>
                Belum ada Daftar Harga khusus. Buat tarif seperti <strong>GoFood (+20%)</strong> atau <strong>ShopeeFood (+25%)</strong> terlebih dahulu.
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                class="h-7 px-2.5 text-xs"
                @click="router.push({ name: 'products.price-lists.index' })"
              >
                Buat Sekarang
              </Button>
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    </div>

    <!-- Sub-Tab 3: Kebijakan Diskon -->
    <Card v-else-if="activeSubTab === 'discount'">
      <CardHeader class="flex flex-col gap-3 border-b md:flex-row md:items-center md:justify-between">
        <div class="flex flex-col gap-1">
          <CardTitle class="flex items-center gap-2 text-base">
            <HugeiconsIcon :icon="Tag01Icon" class="size-4 text-primary" aria-hidden="true" />
            Kebijakan Diskon Kasir &amp; Guardrail PIN
          </CardTitle>
          <CardDescription>
            Batasi pemberian diskon manual kasir pada cabang ini. Transaksi yang melebihi batas otomatis memerlukan PIN Supervisor.
          </CardDescription>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          @click="router.push({ name: 'sales.discounts.index' })"
        >
          Kelola Master Diskon
          <HugeiconsIcon :icon="LinkSquare02Icon" data-icon="inline-end" aria-hidden="true" />
        </Button>
      </CardHeader>

      <CardContent class="flex flex-col gap-5 pt-5">
        <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div class="flex items-center justify-between gap-3 rounded-xl border bg-muted/20 p-3.5">
            <div>
              <Label for="set-allow-adhoc" class="cursor-pointer text-xs font-medium">
                Izinkan Diskon Manual Bebas
              </Label>
              <p class="text-[11px] text-muted-foreground">
                Jika nonaktif, kasir hanya bisa memakai Preset Master Diskon atau meminta PIN Supervisor.
              </p>
            </div>
            <Switch id="set-allow-adhoc" v-model="allowManualAdHocDiscount" />
          </div>

          <div class="flex items-center justify-between gap-3 rounded-xl border bg-muted/20 p-3.5">
            <div>
              <Label for="set-req-disc-reason" class="cursor-pointer text-xs font-medium">
                Wajib Alasan Diskon Manual
              </Label>
              <p class="text-[11px] text-muted-foreground">
                Kasir wajib memilih alasan operasional setiap kali menerapkan diskon manual.
              </p>
            </div>
            <Switch id="set-req-disc-reason" v-model="requireReasonForManualDiscount" />
          </div>
        </div>

        <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field>
            <FieldLabel>Batas Maks. Diskon Kasir Tanpa PIN (%)</FieldLabel>
            <NumberField
              :model-value="maxCashierDiscountPercent === '' ? undefined : Number(maxCashierDiscountPercent)"
              :min="0"
              :max="100"
              :step="1"
              @update:model-value="
                (val) => {
                  maxCashierDiscountPercent = val === undefined || Number.isNaN(val) ? '' : val
                }
              "
            >
              <NumberFieldContent>
                <NumberFieldDecrement />
                <NumberFieldInput class="tabular-nums" placeholder="Kosongkan = tanpa batas" />
                <NumberFieldIncrement />
              </NumberFieldContent>
            </NumberField>
            <FieldDescription>Contoh: 10 berarti diskon di atas 10% wajib PIN Supervisor.</FieldDescription>
          </Field>

          <Field>
            <FieldLabel>Batas Maks. Nominal Diskon Kasir Tanpa PIN (Rp)</FieldLabel>
            <MoneyInput
              v-model="maxCashierDiscountAmount"
              placeholder="Kosongkan = tanpa batas"
            />
            <FieldDescription>Contoh: Rp 50.000 berarti potongan lebih besar wajib PIN Supervisor.</FieldDescription>
          </Field>
        </div>
      </CardContent>
    </Card>

    <!-- Sub-Tab 4: Layar Customer (Customer Facing Display) -->
    <Card v-else-if="activeSubTab === 'display'">
      <CardHeader class="border-b">
        <CardTitle class="flex items-center gap-2 text-base">
          <HugeiconsIcon :icon="ComputerIcon" class="size-4 text-primary" aria-hidden="true" />
          Pengaturan Layar Customer (CFD)
        </CardTitle>
        <CardDescription>
          Atur pesan sambutan, slider banner promo saat standby, durasi tampilan selesai, dan QRIS cabang yang tampil pada tablet/monitor pelanggan.
        </CardDescription>
      </CardHeader>

      <CardContent class="flex flex-col gap-5 pt-5">
        <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field>
            <FieldLabel>Pesan Sambutan (Mode Idle)</FieldLabel>
            <Input
              v-model="cfdWelcomeMessage"
              placeholder="Selamat Datang"
              maxlength="120"
            />
            <FieldDescription>Tampil di atas nama toko saat belum ada transaksi.</FieldDescription>
          </Field>

          <Field>
            <FieldLabel>Pesan Terima Kasih (Transaksi Selesai)</FieldLabel>
            <Input
              v-model="cfdThankYouMessage"
              placeholder="Terima Kasih!"
              maxlength="120"
            />
            <FieldDescription>Tampil pada layar konfirmasi pembayaran selesai.</FieldDescription>
          </Field>
        </div>

        <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field>
            <FieldLabel>Durasi Layar Terima Kasih (Detik)</FieldLabel>
            <NumberField v-model="cfdCompletedSeconds" :min="3" :max="30" :step="1">
              <NumberFieldContent>
                <NumberFieldDecrement />
                <NumberFieldInput class="tabular-nums" />
                <NumberFieldIncrement />
              </NumberFieldContent>
            </NumberField>
            <FieldDescription>Otomatis kembali ke mode Idle setelah durasi ini (3–30 detik).</FieldDescription>
          </Field>

          <Field>
            <FieldLabel>Interval Slide Banner Promo (Detik)</FieldLabel>
            <NumberField v-model="cfdBannerIntervalSeconds" :min="3" :max="30" :step="1">
              <NumberFieldContent>
                <NumberFieldDecrement />
                <NumberFieldInput class="tabular-nums" />
                <NumberFieldIncrement />
              </NumberFieldContent>
            </NumberField>
            <FieldDescription>Durasi pergantian tiap gambar banner saat lebih dari 1 gambar.</FieldDescription>
          </Field>
        </div>

        <Separator />

        <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field>
            <FieldLabel>URL Gambar QRIS Statis Cabang</FieldLabel>
            <Input
              v-model="cfdQrisImageUrl"
              placeholder="https://.../qris-cabang.png"
              maxlength="500"
            />
            <FieldDescription>Otomatis muncul di Layar Customer saat kasir memilih metode bayar QRIS.</FieldDescription>
          </Field>

          <Field>
            <FieldLabel>String Payload QRIS (Opsional)</FieldLabel>
            <Input
              v-model="cfdQrisPayload"
              placeholder="00020101021126..."
              maxlength="1000"
            />
            <FieldDescription>Jika diisi, QR Code akan digenerate otomatis di layar customer (prioritas di atas URL gambar).</FieldDescription>
          </Field>
        </div>

        <Separator />

        <div class="space-y-3">
          <div>
            <Label class="text-sm font-medium">Daftar URL Banner Promo (Mode Idle)</Label>
            <p class="text-xs text-muted-foreground">
              Tambahkan hingga 10 URL gambar (rasio portrait disarankan untuk tablet berdiri).
            </p>
          </div>

          <div class="flex gap-2">
            <Input
              v-model="newBannerUrl"
              placeholder="https://.../banner-promo-1.jpg"
              @keyup.enter.prevent="addIdleBanner"
            />
            <Button type="button" variant="outline" size="sm" class="shrink-0" @click="addIdleBanner">
              <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" aria-hidden="true" />
              Tambah
            </Button>
          </div>

          <div v-if="cfdIdleBanners.length > 0" class="space-y-2">
            <div
              v-for="(url, idx) in cfdIdleBanners"
              :key="`${url}-${idx}`"
              class="flex items-center justify-between gap-3 rounded-lg border bg-muted/20 px-3 py-2"
            >
              <div class="flex items-center gap-3 min-w-0">
                <img
                  :src="url"
                  alt="Preview Banner"
                  class="h-10 w-10 rounded-md object-cover border bg-background shrink-0"
                />
                <span class="text-xs text-foreground truncate">{{ url }}</span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                class="h-7 w-7 text-destructive shrink-0"
                title="Hapus banner"
                @click="removeIdleBanner(idx)"
              >
                <HugeiconsIcon :icon="Delete02Icon" class="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  </div>
</template>
