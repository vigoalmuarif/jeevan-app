<script setup lang="ts">
import { computed } from 'vue'
import { useCan } from '@/core/composables/useCan'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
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
  Bike,
  Check,
  ChefHat,
  ChevronsUpDown,
  ChevronUp,
  CreditCard,
  Flame,
  Minus,
  PauseCircle,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Split,
  StickyNote,
  Tag,
  Trash2,
  User,
  UserPlus,
  UtensilsCrossed,
  X,
} from '@lucide/vue'
import type {
  PosCustomerOption,
  PosDeliveryChannel,
  PosPaymentFlow,
  SalesDiscountType,
  SalesOrderType,
} from '../../../types/sales.types'
import { formatRupiah } from '../../../utils/format'
import type { CartLine, CartTotals } from '../types'

const props = defineProps<{
  cart: CartLine[]
  totalCartQty: number
  resumingHeldId: number | null
  cartTotals: CartTotals
  overStockLineCount: number
  cartBaseQtyByVariant: Map<number, number>
  customers: PosCustomerOption[]
  selectedCustomerId: number | null
  selectedCustomerLabel: string
  customerPopoverOpen: boolean
  customerSearchQuery: string
  loadingCustomers: boolean
  showWalkInOption: boolean
  orderDiscountType: SalesDiscountType
  orderDiscountValue: number
  showOrderDiscount: boolean
  orderNotes: string
  showOrderNotes: boolean
  mobileCartOpen: boolean
  allowItemNotes?: boolean
  allowDecimalQty?: boolean
  showOrderType?: boolean
  orderType?: SalesOrderType
  enabledOrderTypes?: SalesOrderType[]
  deliveryChannels?: PosDeliveryChannel[]
  deliveryChannelCode?: string | null
  channelOrderRef?: string
  activePriceListLabel?: string | null
  repricingPrices?: boolean
  paymentFlow?: PosPaymentFlow
  serviceChargeRate?: number
  hasTableManagement?: boolean
  selectedTableLabel?: string | null
  canSplitBill?: boolean
  savingTableOrder?: boolean
  heldCourses?: number[]
  firingCourse?: boolean
  getLineAvailableStock: (line: CartLine) => number | null
  isLineOverStock: (line: CartLine) => boolean
  lineDiscountAmount: (line: CartLine) => number
  lineNetTotal: (line: CartLine) => number
}>()

const emit = defineEmits<{
  (e: 'update:customerPopoverOpen', value: boolean): void
  (e: 'update:customerSearchQuery', value: string): void
  (e: 'update:orderType', value: SalesOrderType): void
  (e: 'update:deliveryChannelCode', value: string | null): void
  (e: 'update:channelOrderRef', value: string): void
  (e: 'update:orderDiscountType', value: SalesDiscountType): void
  (e: 'update:orderDiscountValue', value: number): void
  (e: 'update:showOrderDiscount', value: boolean): void
  (e: 'update:orderNotes', value: string): void
  (e: 'update:showOrderNotes', value: boolean): void
  (e: 'update:mobileCartOpen', value: boolean): void
  (e: 'select-customer', customer: PosCustomerOption | null): void
  (e: 'open-quick-customer'): void
  (e: 'open-clear-cart'): void
  (e: 'adjust-qty', line: CartLine, delta: number): void
  (e: 'update-line-qty', key: string, quantity: number): void
  (e: 'toggle-line-discount', key: string): void
  (e: 'update-line-discount-type', key: string, type: SalesDiscountType): void
  (e: 'update-line-discount-value', key: string, value: number): void
  (e: 'toggle-line-notes', key: string): void
  (e: 'update-line-notes', key: string, notes: string): void
  (e: 'edit-line-modifiers', line: CartLine): void
  (e: 'change-unit', line: CartLine, unitId: number): void
  (e: 'remove-line', key: string): void
  (e: 'open-hold'): void
  (e: 'open-table-selector'): void
  (e: 'open-split-bill'): void
  (e: 'open-pre-bill'): void
  (e: 'clear-table'): void
  (e: 'save-table-order'): void
  (e: 'fire-course', courseNumber: number): void
  (e: 'cycle-line-course', key: string): void
  (e: 'toggle-line-hold', key: string): void
  (e: 'open-checkout'): void
}>()

const { can } = useCan()
const canCreateCustomer = computed(() => can('customer.create'))

const orderDiscountChipLabel = computed(() => {
  if (props.orderDiscountType === 'none' || Number(props.orderDiscountValue || 0) <= 0) return ''
  if (props.orderDiscountType === 'percentage') return `-${props.orderDiscountValue}%`
  return `-${formatRupiah(Number(props.orderDiscountValue || 0))}`
})

const activeOrderTypes = computed<SalesOrderType[]>(() => {
  const list = (props.enabledOrderTypes ?? []).filter(
    (t) => t === 'dine_in' || t === 'takeaway' || t === 'delivery',
  )
  return list.length > 0 ? list : ['dine_in', 'takeaway', 'delivery']
})

const singleOrderTypeLabel = computed(() => {
  if (!props.showOrderType || activeOrderTypes.value.length !== 1) return null
  const only = activeOrderTypes.value[0]
  if (only === 'takeaway') return 'Takeaway'
  if (only === 'delivery') return 'Delivery'
  return 'Dine-in'
})

const effectivePaymentFlow = computed<PosPaymentFlow>(() => props.paymentFlow ?? 'flexible')

const isDineInTableContext = computed(() =>
  Boolean(props.hasTableManagement && (!props.showOrderType || props.orderType === 'dine_in')),
)

const tableButtonPlaceholder = computed(() => {
  if (effectivePaymentFlow.value === 'pay_first') return 'Pilih Meja (Opsional / Antar)...'
  if (effectivePaymentFlow.value === 'pay_later') return 'Pilih Meja (Wajib Open Bill)...'
  return 'Pilih Meja (Open Bill / Antar)...'
})

const showSendToKitchenButton = computed(() =>
  Boolean(isDineInTableContext.value && props.selectedTableLabel && effectivePaymentFlow.value !== 'pay_first'),
)

const isSendToKitchenPrimary = computed(() =>
  Boolean(showSendToKitchenButton.value && effectivePaymentFlow.value === 'pay_later' && !props.resumingHeldId),
)
</script>

<template>
  <!-- Mobile/Tablet Cart Drawer Backdrop -->
  <div
    v-if="mobileCartOpen"
    class="fixed inset-0 z-30 bg-black/45 backdrop-blur-[1px] lg:hidden"
    @click="emit('update:mobileCartOpen', false)"
  />

  <!-- RIGHT: Dedicated Floating 2-Card Cart & Summary Sidebar -->
  <aside
    class="lg:flex lg:relative lg:inset-auto lg:z-auto lg:w-[400px] xl:w-[430px] lg:max-w-none lg:bg-transparent lg:shadow-none lg:backdrop-blur-none lg:py-4 lg:pr-4 lg:pl-0 shrink-0 flex-col gap-3 min-h-0"
    :class="
      mobileCartOpen
        ? 'fixed inset-y-0 right-0 z-40 flex w-full max-w-[420px] bg-muted/95 dark:bg-background/95 backdrop-blur-md p-3 shadow-2xl'
        : 'hidden'
    "
  >
    <!-- Card 1: Order & Cart Items -->
    <div class="flex-1 flex flex-col min-h-0 rounded-2xl border border-border/80 bg-card shadow-xs overflow-hidden">
      <!-- Cart Header -->
      <div class="px-3.5 py-3 border-b space-y-2.5 shrink-0 bg-muted/20">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <span class="font-semibold text-sm">Pesanan</span>
            <Badge variant="secondary" class="text-[11px] tabular-nums">
              {{ totalCartQty }} item
            </Badge>
            <Badge v-if="singleOrderTypeLabel" variant="outline" class="text-[10px] gap-1 border-primary/30 bg-primary/8 text-primary">
              <ShoppingBag v-if="activeOrderTypes[0] === 'takeaway'" class="w-3 h-3" />
              <Bike v-else-if="activeOrderTypes[0] === 'delivery'" class="w-3 h-3" />
              <UtensilsCrossed v-else class="w-3 h-3" />
              {{ singleOrderTypeLabel }}
            </Badge>
            <Badge v-if="resumingHeldId" variant="default" class="text-[10px]">
              Lanjutan Hold
            </Badge>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <Button
              v-if="cart.length > 0"
              variant="ghost"
              size="sm"
              class="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
              @click="emit('open-clear-cart')"
            >
              <Trash2 class="w-3.5 h-3.5 mr-1" />
              Kosongkan
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              class="h-7 w-7 lg:hidden text-muted-foreground hover:text-foreground"
              title="Tutup panel pesanan"
              @click="emit('update:mobileCartOpen', false)"
            >
              <X class="w-4 h-4" />
            </Button>
          </div>
        </div>

        <!-- F&B Order Type Segmented Control (hidden when only 1 order type is enabled) -->
        <div
          v-if="showOrderType && activeOrderTypes.length > 1"
          class="grid gap-1 rounded-xl bg-muted/70 p-1 border border-border/60"
          :class="activeOrderTypes.length === 2 ? 'grid-cols-2' : 'grid-cols-3'"
        >
          <button
            v-if="activeOrderTypes.includes('dine_in')"
            type="button"
            class="flex items-center justify-center gap-1.5 rounded-lg py-1.5 px-2 text-[11px] font-medium transition-all"
            :class="
              orderType === 'dine_in'
                ? 'bg-background text-foreground shadow-xs font-semibold'
                : 'text-muted-foreground hover:text-foreground'
            "
            @click="emit('update:orderType', 'dine_in')"
          >
            <UtensilsCrossed class="w-3.5 h-3.5 shrink-0" />
            <span>Dine-in</span>
          </button>
          <button
            v-if="activeOrderTypes.includes('takeaway')"
            type="button"
            class="flex items-center justify-center gap-1.5 rounded-lg py-1.5 px-2 text-[11px] font-medium transition-all"
            :class="
              orderType === 'takeaway'
                ? 'bg-background text-foreground shadow-xs font-semibold'
                : 'text-muted-foreground hover:text-foreground'
            "
            @click="emit('update:orderType', 'takeaway')"
          >
            <ShoppingBag class="w-3.5 h-3.5 shrink-0" />
            <span>Takeaway</span>
          </button>
          <button
            v-if="activeOrderTypes.includes('delivery')"
            type="button"
            class="flex items-center justify-center gap-1.5 rounded-lg py-1.5 px-2 text-[11px] font-medium transition-all"
            :class="
              orderType === 'delivery'
                ? 'bg-background text-foreground shadow-xs font-semibold'
                : 'text-muted-foreground hover:text-foreground'
            "
            @click="emit('update:orderType', 'delivery')"
          >
            <Bike class="w-3.5 h-3.5 shrink-0" />
            <span>Delivery</span>
          </button>
        </div>

        <!-- Delivery Sub-Channel Selector (GoFood, ShopeeFood, GrabFood, Kurir Toko, etc.) -->
        <div
          v-if="showOrderType && orderType === 'delivery' && (deliveryChannels?.length ?? 0) > 0"
          class="flex flex-wrap items-center gap-1.5"
        >
          <button
            v-for="ch in deliveryChannels"
            :key="ch.code"
            type="button"
            class="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-all"
            :class="
              deliveryChannelCode === ch.code
                ? 'border-emerald-600/60 bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 font-semibold shadow-2xs'
                : 'border-border/70 bg-background text-muted-foreground hover:text-foreground hover:bg-muted/40'
            "
            @click="emit('update:deliveryChannelCode', ch.code)"
          >
            <Bike class="w-3 h-3 shrink-0" />
            <span>{{ ch.name }}</span>
          </button>
        </div>

        <!-- Delivery Order Reference / Driver PIN Input -->
        <div
          v-if="showOrderType && orderType === 'delivery'"
          class="relative"
        >
          <Bike class="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            :model-value="channelOrderRef ?? ''"
            placeholder="No. Order / PIN Driver (opsional, mis. #F-123)"
            maxlength="60"
            class="h-8 pl-8 pr-7 text-xs bg-background"
            @update:model-value="(val) => emit('update:channelOrderRef', String(val ?? ''))"
          />
          <button
            v-if="channelOrderRef"
            type="button"
            class="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            title="Hapus referensi"
            @click="emit('update:channelOrderRef', '')"
          >
            <X class="w-3 h-3" />
          </button>
        </div>

        <!-- Active Price List / Repricing Indicator -->
        <div
          v-if="repricingPrices || activePriceListLabel"
          class="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1 text-[11px] transition-colors"
          :class="
            repricingPrices
              ? 'border-primary/30 bg-primary/8 text-primary'
              : 'border-amber-500/35 bg-amber-500/10 text-amber-900 dark:text-amber-200'
          "
        >
          <span class="flex items-center gap-1.5 font-medium truncate">
            <RefreshCw v-if="repricingPrices" class="w-3 h-3 shrink-0 animate-spin" />
            <Tag v-else class="w-3 h-3 shrink-0 text-amber-600 dark:text-amber-400" />
            <span v-if="repricingPrices" class="truncate">
              Menyesuaikan harga{{ activePriceListLabel ? ` · ${activePriceListLabel}` : ' standar' }}...
            </span>
            <span v-else class="truncate">Tarif aktif: <strong>{{ activePriceListLabel }}</strong></span>
          </span>
        </div>

        <!-- Active Dining Table Bar (shown when module table_management is entitled & Dine-in) -->
        <div
          v-if="isDineInTableContext"
          class="flex items-center gap-1.5"
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            class="h-8 flex-1 justify-between text-xs px-2.5 bg-background"
            :class="
              selectedTableLabel
                ? 'border-amber-500/50 bg-amber-500/8 text-foreground font-semibold'
                : effectivePaymentFlow === 'pay_later'
                  ? 'border-dashed border-amber-500/50 text-amber-700 dark:text-amber-300 font-medium'
                  : 'font-normal text-muted-foreground'
            "
            @click="emit('open-table-selector')"
          >
            <span class="flex items-center gap-1.5 truncate">
              <UtensilsCrossed class="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span class="truncate">{{ selectedTableLabel || tableButtonPlaceholder }}</span>
            </span>
            <ChevronsUpDown class="w-3.5 h-3.5 shrink-0 opacity-60" />
          </Button>
          <Button
            v-if="selectedTableLabel && resumingHeldId"
            type="button"
            variant="outline"
            size="icon"
            class="h-8 w-8 shrink-0 bg-background text-muted-foreground hover:text-foreground"
            title="Cetak Pre-Bill / Cek Tagihan Meja"
            @click="emit('open-pre-bill')"
          >
            <Printer class="w-3.5 h-3.5" />
          </Button>
          <Button
            v-if="canSplitBill"
            type="button"
            variant="outline"
            size="icon"
            class="h-8 w-8 shrink-0 bg-background text-primary hover:bg-primary/10"
            title="Split Bill (per item / bagi rata)"
            @click="emit('open-split-bill')"
          >
            <Split class="w-3.5 h-3.5" />
          </Button>
          <Button
            v-if="selectedTableLabel"
            type="button"
            variant="ghost"
            size="icon"
            class="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
            title="Lepas pilihan meja"
            @click="emit('clear-table')"
          >
            <X class="w-3.5 h-3.5" />
          </Button>
        </div>

        <!-- Course Firing Bar (shown when active table Open Bill has held courses) -->
        <div
          v-if="isDineInTableContext && selectedTableLabel && (heldCourses?.length ?? 0) > 0"
          class="flex flex-wrap items-center gap-1.5 rounded-lg border border-orange-500/35 bg-orange-500/10 px-2.5 py-1.5"
        >
          <span class="text-[10px] font-semibold text-orange-800 dark:text-orange-300 mr-auto">
            Course Tertahan:
          </span>
          <Button
            v-for="cNum in heldCourses"
            :key="cNum"
            type="button"
            size="sm"
            variant="default"
            class="h-6 px-2 text-[10px] font-semibold gap-1 bg-orange-600 hover:bg-orange-700 text-white"
            :disabled="firingCourse"
            @click="emit('fire-course', cNum)"
          >
            <Flame class="w-3 h-3" />
            Fire C{{ cNum }}
          </Button>
        </div>

        <div class="flex items-center gap-1.5">
          <Popover
            :open="customerPopoverOpen"
            @update:open="emit('update:customerPopoverOpen', $event)"
          >
            <PopoverTrigger as-child>
              <Button
                type="button"
                variant="outline"
                role="combobox"
                :aria-expanded="customerPopoverOpen"
                class="h-8 flex-1 justify-between text-xs font-normal bg-background px-2.5 min-w-0"
              >
                <span class="flex items-center gap-1.5 truncate">
                  <User class="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <span class="truncate">{{ selectedCustomerLabel }}</span>
                </span>
                <ChevronsUpDown class="w-3.5 h-3.5 text-muted-foreground shrink-0 opacity-60" />
              </Button>
            </PopoverTrigger>
            <PopoverContent class="w-[320px] p-0" align="start">
              <div class="p-2 border-b">
                <div class="relative">
                  <Search class="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    :model-value="customerSearchQuery"
                    placeholder="Cari nama, kode, atau no. HP..."
                    class="h-8 pl-8 pr-7 text-xs"
                    @update:model-value="(val) => emit('update:customerSearchQuery', String(val ?? ''))"
                  />
                  <RefreshCw
                    v-if="loadingCustomers"
                    class="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground animate-spin"
                  />
                </div>
              </div>

              <div class="max-h-60 overflow-y-auto p-1 space-y-0.5">
                <button
                  v-if="showWalkInOption"
                  type="button"
                  class="w-full flex items-center rounded-md px-2 py-1.5 text-left text-xs hover:bg-accent hover:text-accent-foreground transition"
                  @click="emit('select-customer', null)"
                >
                  <Check
                    class="mr-2 h-3.5 w-3.5 shrink-0"
                    :class="selectedCustomerId === null ? 'opacity-100' : 'opacity-0'"
                  />
                  <span>Pelanggan Umum (Walk-in)</span>
                </button>

                <div
                  v-if="!loadingCustomers && customerSearchQuery.trim() && !showWalkInOption && customers.length === 0"
                  class="py-6 text-center text-xs text-muted-foreground"
                >
                  Pelanggan tidak ditemukan.
                </div>

                <button
                  v-for="c in customers"
                  :key="c.id"
                  type="button"
                  class="w-full flex items-center rounded-md px-2 py-1.5 text-left text-xs hover:bg-accent hover:text-accent-foreground transition"
                  @click="emit('select-customer', c)"
                >
                  <Check
                    class="mr-2 h-3.5 w-3.5 shrink-0"
                    :class="selectedCustomerId === c.id ? 'opacity-100' : 'opacity-0'"
                  />
                  <div class="min-w-0 flex-1">
                    <p class="truncate font-medium">{{ c.name }}</p>
                    <p v-if="c.phone || c.code" class="text-[10px] text-muted-foreground truncate">
                      <span v-if="c.code" class="font-mono">{{ c.code }}</span>
                      <span v-if="c.code && c.phone"> · </span>
                      <span v-if="c.phone">{{ c.phone }}</span>
                    </p>
                  </div>
                </button>
              </div>
            </PopoverContent>
          </Popover>

          <Button
            v-if="canCreateCustomer"
            type="button"
            variant="outline"
            size="icon"
            class="h-8 w-8 shrink-0 bg-background"
            title="Tambah pelanggan baru"
            @click="emit('open-quick-customer')"
          >
            <UserPlus class="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      <!-- Cart Lines -->
      <div class="flex-1 overflow-y-auto px-2.5 py-2 space-y-1.5">
        <div
          v-if="cart.length === 0"
          class="h-full min-h-[180px] flex flex-col items-center justify-center text-muted-foreground text-center gap-2 p-6"
        >
          <div class="h-12 w-12 rounded-full bg-muted flex items-center justify-center">
            <ShoppingCart class="w-5 h-5 opacity-50" />
          </div>
          <p class="text-sm font-medium text-foreground">Keranjang kosong</p>
          <p class="text-xs max-w-[220px]">Klik produk di sebelah kiri atau scan barcode untuk menambahkan item.</p>
        </div>

        <div
          v-for="line in cart"
          :key="line.key"
          class="rounded-xl border px-2.5 py-2 space-y-1.5 transition-colors"
          :class="
            isLineOverStock(line)
              ? 'border-amber-500/60 bg-amber-500/10'
              : 'border-transparent bg-muted/35 hover:bg-muted/55 hover:border-border/60'
          "
        >
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5 min-w-0">
                <p class="font-medium text-xs leading-snug truncate text-foreground">
                  {{ line.product_name }}
                </p>
                <Badge
                  v-if="(line.sent_to_kitchen_qty ?? 0) > 0"
                  variant="outline"
                  class="h-4 px-1.5 text-[9px] font-semibold shrink-0 gap-0.5 border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  title="Sudah dikirim ke dapur (KDS)"
                >
                  <ChefHat class="w-2.5 h-2.5" />
                  <span v-if="line.quantity > (line.sent_to_kitchen_qty ?? 0)">
                    Dapur {{ line.sent_to_kitchen_qty }} (+{{ Number((line.quantity - (line.sent_to_kitchen_qty ?? 0)).toFixed(2)) }})
                  </span>
                  <span v-else>Dapur</span>
                </Badge>
              </div>
              <p class="text-[11px] text-muted-foreground truncate flex items-center gap-1">
                <span v-if="line.variant_name">{{ line.variant_name }} · </span>
                <span class="tabular-nums">{{ formatRupiah(line.unit_price) }}/{{ line.unit_name }}</span>
                <Badge
                  v-if="line.pricing_source && line.pricing_source !== 'default' && line.pricing_source !== 'held'"
                  variant="outline"
                  class="h-4 px-1.5 text-[9px] font-semibold shrink-0 border-sky-500/30 bg-sky-500/10 text-sky-700 dark:border-sky-400/35 dark:bg-sky-400/15 dark:text-sky-300"
                >
                  Harga Khusus
                </Badge>
              </p>
            </div>
            <div class="flex items-center gap-0.5 shrink-0">
              <button
                v-if="line.available_modifier_groups && line.available_modifier_groups.length > 0"
                type="button"
                class="p-1 rounded transition"
                :class="
                  line.modifiers && line.modifiers.length > 0
                    ? 'text-primary bg-primary/10 hover:bg-primary/20'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                "
                title="Ubah topping / modifier"
                @click="emit('edit-line-modifiers', line)"
              >
                <SlidersHorizontal class="w-3.5 h-3.5" />
              </button>
              <button
                v-if="allowItemNotes || line.notes.trim().length > 0"
                type="button"
                class="p-1 rounded transition"
                :class="
                  line.notes.trim().length > 0 || line.show_notes
                    ? 'text-primary bg-primary/10 hover:bg-primary/20'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                "
                title="Catatan item"
                @click="emit('toggle-line-notes', line.key)"
              >
                <StickyNote class="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                class="p-1 rounded transition"
                :class="
                  lineDiscountAmount(line) > 0 || line.show_discount
                    ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                "
                title="Diskon produk"
                @click="emit('toggle-line-discount', line.key)"
              >
                <Tag class="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                class="p-1 rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition"
                title="Hapus item"
                @click="emit('remove-line', line.key)"
              >
                <X class="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <!-- Selected Modifiers Pills -->
          <div
            v-if="line.modifiers && line.modifiers.length > 0"
            class="flex flex-wrap gap-1 pt-0.5"
          >
            <span
              v-for="mod in line.modifiers"
              :key="mod.modifier_option_id"
              class="inline-flex items-center gap-1 rounded-md border border-border/70 bg-background/80 px-1.5 py-0.5 text-[10px] font-medium text-foreground/85"
            >
              <span>{{ mod.modifier_option_name }}</span>
              <span v-if="mod.price_adjustment > 0" class="text-muted-foreground tabular-nums">
                +{{ formatRupiah(mod.price_adjustment) }}
              </span>
            </span>
          </div>

          <!-- Course & Kitchen Hold Controls (Dine-in Table mode, unsent items) -->
          <div
            v-if="isDineInTableContext && Number(line.sent_to_kitchen_qty ?? 0) === 0"
            class="flex items-center gap-1.5 pt-0.5"
          >
            <button
              type="button"
              class="inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold transition"
              :class="
                (line.course_number ?? 1) === 1
                  ? 'border-border bg-muted/50 text-muted-foreground hover:text-foreground'
                  : (line.course_number ?? 1) === 2
                    ? 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                    : 'border-violet-500/40 bg-violet-500/10 text-violet-700 dark:text-violet-300'
              "
              title="Klik untuk ganti urutan sajian (C1 Pembuka → C2 Utama → C3 Penutup)"
              @click="emit('cycle-line-course', line.key)"
            >
              C{{ line.course_number ?? 1 }}
              {{ (line.course_number ?? 1) === 1 ? '· Pembuka' : (line.course_number ?? 1) === 2 ? '· Utama' : '· Penutup' }}
            </button>
            <button
              type="button"
              class="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium transition"
              :class="
                line.is_held_for_kitchen
                  ? 'border-orange-500/45 bg-orange-500/15 text-orange-800 dark:text-orange-300 font-semibold'
                  : 'border-border/70 bg-background text-muted-foreground hover:text-foreground'
              "
              title="Tahan di dapur sampai tombol Fire diklik"
              @click="emit('toggle-line-hold', line.key)"
            >
              <PauseCircle class="w-2.5 h-2.5" />
              <span>{{ line.is_held_for_kitchen ? 'Ditahan (Hold)' : 'Tahan' }}</span>
            </button>
          </div>

          <!-- Per-Item Notes Input / Preview -->
          <div v-if="line.show_notes" class="pt-0.5">
            <Input
              :model-value="line.notes"
              type="text"
              maxlength="255"
              class="h-7 text-xs bg-card px-2"
              placeholder="Catatan item (misal: less sugar, potong 2m, tanpa es...)"
              @update:model-value="(val) => emit('update-line-notes', line.key, String(val ?? ''))"
            />
          </div>
          <p
            v-else-if="line.notes.trim().length > 0"
            class="text-[11px] italic text-muted-foreground truncate cursor-pointer hover:text-foreground"
            title="Klik untuk ubah catatan item"
            @click="emit('toggle-line-notes', line.key)"
          >
            * {{ line.notes }}
          </p>

          <!-- Per-Item Discount Input -->
          <div v-if="line.show_discount" class="flex items-center gap-1.5 pt-0.5">
            <Select
              :model-value="line.discount_type"
              @update:model-value="(val) => emit('update-line-discount-type', line.key, String(val) as SalesDiscountType)"
            >
              <SelectTrigger class="h-7 w-[112px] text-[11px] bg-card px-2">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Tanpa Diskon</SelectItem>
                <SelectItem value="fixed">Nominal (Rp)</SelectItem>
                <SelectItem value="percentage">Persen (%)</SelectItem>
              </SelectContent>
            </Select>
            <Input
              v-if="line.discount_type !== 'none'"
              :model-value="line.discount_value"
              type="number"
              min="0"
              :max="line.discount_type === 'percentage' ? 100 : undefined"
              class="h-7 flex-1 text-xs bg-card tabular-nums px-2"
              :placeholder="line.discount_type === 'percentage' ? '0 - 100%' : 'Nominal Rp'"
              @update:model-value="(val) => emit('update-line-discount-value', line.key, val === '' ? 0 : Math.max(0, Number(val) || 0))"
            />
          </div>

          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="icon"
                class="h-8 w-8 rounded-lg"
                @click="emit('adjust-qty', line, -1)"
              >
                <Minus class="w-3.5 h-3.5" />
              </Button>
              <Input
                :model-value="line.quantity"
                type="number"
                :inputmode="allowDecimalQty ? 'decimal' : 'numeric'"
                :min="allowDecimalQty ? '0.01' : '1'"
                :step="allowDecimalQty ? 'any' : '1'"
                class="h-8 w-16 sm:w-20 text-center text-xs font-medium px-1.5 tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                @update:model-value="(val) => { if (val !== '' && Number(val) > 0) emit('update-line-qty', line.key, Number(val)) }"
                @blur="(e: FocusEvent) => { const el = e.target as HTMLInputElement | null; const v = Number(el?.value); if (!Number.isFinite(v) || v <= 0) { if (el) el.value = '1'; emit('update-line-qty', line.key, 1) } }"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                class="h-8 w-8 rounded-lg"
                @click="emit('adjust-qty', line, 1)"
              >
                <Plus class="w-3.5 h-3.5" />
              </Button>

              <Select
                v-if="line.available_units.length > 1"
                :model-value="String(line.product_variant_unit_id)"
                @update:model-value="(val) => emit('change-unit', line, Number(val))"
              >
                <SelectTrigger class="h-8 w-[84px] text-[11px] ml-1 px-2">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="u in line.available_units"
                    :key="u.product_variant_unit_id"
                    :value="String(u.product_variant_unit_id)"
                  >
                    {{ u.unit_name }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div class="text-right tabular-nums">
              <p v-if="lineDiscountAmount(line) > 0" class="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium leading-none mb-0.5">
                -{{ formatRupiah(lineDiscountAmount(line)) }}
              </p>
              <p class="font-semibold text-sm text-foreground leading-tight">
                <span
                  v-if="repricingPrices"
                  class="inline-block h-4 w-16 rounded bg-muted animate-pulse align-middle"
                />
                <template v-else>
                  {{ formatRupiah(lineNetTotal(line)) }}
                </template>
              </p>
            </div>
          </div>

          <div
            v-if="isLineOverStock(line)"
            class="flex items-center gap-1.5 rounded-md bg-amber-500/10 border border-amber-500/30 px-2 py-1 text-[11px] text-amber-800 dark:text-amber-300"
          >
            <AlertCircle class="w-3.5 h-3.5 shrink-0" />
            <span>
              Melebihi stok gudang (tersedia {{ getLineAvailableStock(line) }}, butuh {{ cartBaseQtyByVariant.get(line.product_variant_id) }})
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- Card 2: Floating Summary & Checkout Dock -->
    <div class="rounded-2xl border border-border/80 bg-card px-3.5 py-3 shadow-sm space-y-2.5 shrink-0">
      <!-- Discount & Notes Popover Chips -->
      <div class="flex items-center justify-between gap-2 min-w-0">
        <div class="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
          <!-- Order Discount Popover -->
          <Popover
            :open="showOrderDiscount"
            @update:open="emit('update:showOrderDiscount', $event)"
          >
            <PopoverTrigger as-child>
              <button
                type="button"
                class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors shrink-0 max-w-[140px]"
                :class="
                  orderDiscountChipLabel
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/15'
                    : 'border-border bg-muted/40 text-muted-foreground hover:text-foreground hover:bg-muted/70'
                "
                :title="orderDiscountChipLabel ? `Diskon ${orderDiscountChipLabel}` : 'Tambah diskon transaksi'"
              >
                <Tag class="w-3 h-3 shrink-0" />
                <span class="truncate">{{ orderDiscountChipLabel ? `Diskon ${orderDiscountChipLabel}` : 'Diskon' }}</span>
              </button>
            </PopoverTrigger>
            <PopoverContent side="top" align="start" class="w-72 p-3 space-y-2.5">
              <div class="flex items-center justify-between">
                <span class="text-xs font-semibold">Diskon Transaksi</span>
                <button
                  v-if="orderDiscountType !== 'none' || orderDiscountValue > 0"
                  type="button"
                  class="text-[11px] text-muted-foreground hover:text-destructive transition"
                  @click="emit('update:orderDiscountType', 'none'); emit('update:orderDiscountValue', 0)"
                >
                  Reset
                </button>
              </div>
              <div class="flex items-center gap-2">
                <Select
                  :model-value="orderDiscountType"
                  @update:model-value="(val) => { const next = String(val) as SalesDiscountType; emit('update:orderDiscountType', next); if (next === 'none') emit('update:orderDiscountValue', 0) }"
                >
                  <SelectTrigger class="h-8 w-[125px] text-xs bg-background">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Tanpa Diskon</SelectItem>
                    <SelectItem value="fixed">Nominal (Rp)</SelectItem>
                    <SelectItem value="percentage">Persen (%)</SelectItem>
                  </SelectContent>
                </Select>
                <Input
                  v-if="orderDiscountType !== 'none'"
                  :model-value="orderDiscountValue"
                  type="number"
                  min="0"
                  :max="orderDiscountType === 'percentage' ? 100 : undefined"
                  class="h-8 flex-1 text-xs bg-background tabular-nums"
                  :placeholder="orderDiscountType === 'percentage' ? '0 - 100%' : 'Nominal Rp'"
                  @update:model-value="(val) => emit('update:orderDiscountValue', val === '' ? 0 : Math.max(0, Number(val) || 0))"
                />
              </div>
            </PopoverContent>
          </Popover>

          <!-- Order Notes Popover -->
          <Popover
            :open="showOrderNotes"
            @update:open="emit('update:showOrderNotes', $event)"
          >
            <PopoverTrigger as-child>
              <button
                type="button"
                class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors min-w-0 max-w-full overflow-hidden"
                :class="
                  orderNotes.trim()
                    ? 'border-primary/30 bg-primary/10 text-primary hover:bg-primary/15'
                    : 'border-border bg-muted/40 text-muted-foreground hover:text-foreground hover:bg-muted/70 shrink-0'
                "
                :title="orderNotes.trim() || 'Tambah catatan transaksi'"
              >
                <StickyNote class="w-3 h-3 shrink-0" />
                <span class="truncate">{{ orderNotes.trim() ? orderNotes.trim() : 'Catatan' }}</span>
              </button>
            </PopoverTrigger>
            <PopoverContent side="top" align="start" class="w-72 p-3 space-y-2">
              <div class="flex items-center justify-between">
                <span class="text-xs font-semibold">Catatan Transaksi</span>
                <button
                  v-if="orderNotes.trim()"
                  type="button"
                  class="text-[11px] text-muted-foreground hover:text-destructive transition"
                  @click="emit('update:orderNotes', '')"
                >
                  Hapus
                </button>
              </div>
              <Textarea
                :model-value="orderNotes"
                rows="3"
                class="text-xs bg-background resize-none"
                placeholder="Contoh: kurang manis, kirim sore, tanpa kantong..."
                @update:model-value="(val) => emit('update:orderNotes', String(val ?? ''))"
              />
            </PopoverContent>
          </Popover>
        </div>

        <!-- Compact Over-stock Warning Indicator -->
        <span
          v-if="overStockLineCount > 0"
          class="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-300 shrink-0 whitespace-nowrap"
          :title="`${overStockLineCount} item di keranjang melebihi stok gudang tersedia`"
        >
          <AlertCircle class="w-3 h-3 shrink-0" />
          {{ overStockLineCount }} stok kurang
        </span>
      </div>

      <!-- Compact Breakdown (only rendered when discount, service charge, or tax applies) -->
      <div
        v-if="cartTotals.totalDiscount > 0 || cartTotals.serviceChargeAmount > 0 || cartTotals.taxAmount > 0"
        class="space-y-1 text-xs tabular-nums border-b border-dashed border-border/80 pb-2"
      >
        <div class="flex items-center justify-between text-muted-foreground">
          <span>Subtotal</span>
          <span class="font-medium text-foreground/85">{{ formatRupiah(cartTotals.subtotal) }}</span>
        </div>
        <div
          v-if="cartTotals.totalDiscount > 0"
          class="flex items-center justify-between text-emerald-600 dark:text-emerald-400 font-medium"
        >
          <span>Diskon</span>
          <span>-{{ formatRupiah(cartTotals.totalDiscount) }}</span>
        </div>
        <div
          v-if="cartTotals.serviceChargeAmount > 0"
          class="flex items-center justify-between text-muted-foreground"
        >
          <span>Service Charge ({{ cartTotals.serviceChargeRate }}%)</span>
          <span>{{ formatRupiah(cartTotals.serviceChargeAmount) }}</span>
        </div>
        <div v-if="cartTotals.taxAmount > 0" class="flex items-center justify-between text-muted-foreground">
          <span>Pajak / PB1</span>
          <span>{{ formatRupiah(cartTotals.taxAmount) }}</span>
        </div>
      </div>

      <!-- Grand Total Row -->
      <div class="flex items-baseline justify-between pt-0.5">
        <span class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Total Bayar</span>
        <span
          v-if="repricingPrices"
          class="inline-block h-7 w-28 rounded-md bg-muted animate-pulse"
        />
        <span v-else class="text-2xl font-bold tracking-tight text-foreground tabular-nums leading-none">
          {{ formatRupiah(cartTotals.grandTotal) }}
        </span>
      </div>

      <!-- Action Buttons (Adaptive to branch payment_flow) -->
      <div class="grid grid-cols-3 gap-2 pt-0.5">
        <template v-if="isSendToKitchenPrimary">
          <Button
            variant="outline"
            class="h-11 text-xs font-medium"
            title="Proses pembayaran langsung (F4)"
            :disabled="cart.length === 0 || repricingPrices"
            @click="emit('open-checkout')"
          >
            <CreditCard class="w-3.5 h-3.5 mr-1 shrink-0" />
            <span>Bayar</span>
          </Button>
          <Button
            class="col-span-2 h-11 text-sm font-semibold shadow-sm bg-amber-600 hover:bg-amber-700 text-white"
            title="Simpan Open Bill & kirim pesanan ke dapur"
            :disabled="cart.length === 0 || savingTableOrder || repricingPrices"
            @click="emit('save-table-order')"
          >
            <UtensilsCrossed class="w-4 h-4 mr-2 shrink-0" />
            <span class="truncate">{{ repricingPrices ? 'Menyesuaikan...' : (savingTableOrder ? 'Mengirim...' : 'Kirim Dapur') }}</span>
          </Button>
        </template>
        <template v-else>
          <Button
            v-if="showSendToKitchenButton"
            variant="outline"
            class="h-11 text-xs font-medium border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/15 text-amber-800 dark:text-amber-300"
            title="Simpan Open Bill & kirim pesanan baru ke dapur"
            :disabled="cart.length === 0 || savingTableOrder || repricingPrices"
            @click="emit('save-table-order')"
          >
            <UtensilsCrossed class="w-3.5 h-3.5 mr-1 shrink-0" />
            <span class="truncate">{{ savingTableOrder ? 'Mengirim...' : (resumingHeldId ? 'Update Meja' : 'Kirim Dapur') }}</span>
          </Button>
          <Button
            v-else
            variant="outline"
            class="h-11 text-xs font-medium"
            title="Tahan transaksi (F8)"
            :disabled="cart.length === 0 || repricingPrices"
            @click="emit('open-hold')"
          >
            <PauseCircle class="w-4 h-4 mr-1.5 shrink-0" />
            <span>Tahan</span>
            <kbd class="hidden xl:inline-flex ml-1.5 rounded bg-muted px-1 py-0.5 text-[9px] font-mono text-muted-foreground">F8</kbd>
          </Button>
          <Button
            class="col-span-2 h-11 text-sm font-semibold shadow-sm"
            title="Proses pembayaran (F4)"
            :disabled="cart.length === 0 || repricingPrices"
            @click="emit('open-checkout')"
          >
            <RefreshCw v-if="repricingPrices" class="w-4 h-4 mr-2 shrink-0 animate-spin" />
            <CreditCard v-else class="w-4 h-4 mr-2 shrink-0" />
            <span>{{ repricingPrices ? 'Menyesuaikan...' : 'Bayar' }}</span>
            <kbd v-if="!repricingPrices" class="hidden xl:inline-flex ml-2 rounded bg-primary-foreground/15 px-1.5 py-0.5 text-[10px] font-mono font-medium text-primary-foreground/90">F4</kbd>
          </Button>
        </template>
      </div>
    </div>
  </aside>

  <!-- Tablet & Mobile Sticky Bottom Cart Bar (< lg) -->
  <div class="lg:hidden border-t bg-card px-4 py-2.5 shadow-[0_-6px_20px_-6px_rgba(0,0,0,0.1)] shrink-0 z-20">
    <div class="flex items-center justify-between gap-3">
      <button
        type="button"
        class="flex items-center gap-3 min-w-0 flex-1 text-left group"
        @click="emit('update:mobileCartOpen', true)"
      >
        <div class="relative flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
          <ShoppingCart class="w-5 h-5" />
          <span
            v-if="totalCartQty > 0"
            class="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center tabular-nums shadow-xs"
          >
            {{ totalCartQty }}
          </span>
        </div>
        <div class="min-w-0">
          <p class="text-[11px] text-muted-foreground flex items-center gap-1">
            <span>{{ totalCartQty > 0 ? `${totalCartQty} item di pesanan` : 'Keranjang kosong' }}</span>
            <ChevronUp class="w-3.5 h-3.5 text-muted-foreground group-hover:text-foreground transition-transform" />
          </p>
          <p class="text-lg font-bold tracking-tight text-foreground tabular-nums leading-tight truncate">
            {{ formatRupiah(cartTotals.grandTotal) }}
          </p>
        </div>
      </button>

      <div class="flex items-center gap-2 shrink-0">
        <Button
          type="button"
          variant="outline"
          class="h-10 px-3 text-xs font-medium"
          @click="emit('update:mobileCartOpen', true)"
        >
          Pesanan
        </Button>
        <Button
          type="button"
          class="h-10 px-4 text-xs font-semibold shadow-xs"
          :disabled="cart.length === 0"
          @click="emit('open-checkout')"
        >
          <CreditCard class="w-4 h-4 mr-1.5" />
          Bayar
        </Button>
      </div>
    </div>
  </div>
</template>
