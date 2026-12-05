<script setup lang="ts">
import { computed, ref } from 'vue'
import { cn } from '@/lib/utils'
import { useCan } from '@/core/composables/useCan'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@/components/ui/input-group'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs'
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
  Bike,
  Check,
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  CreditCard,
  Ellipsis,
  Flame,
  Hash,
  PauseCircle,
  Printer,
  Search,
  ShoppingBag,
  ShoppingCart,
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
import PosCartLineItem from './PosCartLineItem.vue'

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

const deliveryRefPopoverOpen = ref(false)
const breakdownOpen = ref(false)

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

const isDeliveryContext = computed(() =>
  Boolean(props.showOrderType && props.orderType === 'delivery'),
)

const compactCustomerLabel = computed(() => {
  if (!props.selectedCustomerId) return 'Umum'
  return props.selectedCustomerLabel
})

const tableButtonPlaceholder = computed(() => {
  if (effectivePaymentFlow.value === 'pay_first') return 'Pilih Meja...'
  if (effectivePaymentFlow.value === 'pay_later') return 'Pilih Meja (Wajib)...'
  return 'Pilih Meja...'
})

const showSendToKitchenButton = computed(() =>
  Boolean(isDineInTableContext.value && props.selectedTableLabel && effectivePaymentFlow.value !== 'pay_first'),
)

const isSendToKitchenPrimary = computed(() =>
  Boolean(showSendToKitchenButton.value && effectivePaymentFlow.value === 'pay_later' && !props.resumingHeldId),
)

const hasBreakdownItems = computed(() =>
  props.cartTotals.totalDiscount > 0
  || props.cartTotals.serviceChargeAmount > 0
  || props.cartTotals.taxAmount > 0,
)

function handleOrderTypeChange(val: string | number) {
  const next = String(val) as SalesOrderType
  if (next === 'dine_in' || next === 'takeaway' || next === 'delivery') {
    emit('update:orderType', next)
  }
}

function handleOpenQuickCustomerFromPopover() {
  emit('update:customerPopoverOpen', false)
  emit('open-quick-customer')
}
</script>

<template>
  <!-- Mobile/Tablet Cart Drawer Backdrop -->
  <div
    v-if="mobileCartOpen"
    class="fixed inset-0 z-30 bg-black/45 backdrop-blur-[1px] lg:hidden"
    @click="emit('update:mobileCartOpen', false)"
  />

  <!-- RIGHT: Unified Elevated Single-Surface POS Cart Sidebar -->
  <aside
    :class="
      cn(
        'lg:flex lg:relative lg:inset-auto lg:z-auto lg:w-[400px] xl:w-[430px] lg:max-w-none lg:bg-transparent lg:shadow-none lg:backdrop-blur-none lg:py-2.5 lg:pr-2.5 lg:pl-0 shrink-0 flex-col min-h-0',
        mobileCartOpen
          ? 'fixed inset-y-0 right-0 z-40 flex w-full max-w-[420px] bg-background/95 backdrop-blur-md p-2.5 shadow-2xl'
          : 'hidden',
      )
    "
  >
    <div class="flex-1 flex flex-col min-h-0 rounded-2xl border border-border/80 bg-card shadow-xs overflow-hidden">
      <!-- 1. COMPACT ORDER HEADER -->
      <div class="flex flex-col gap-2 px-3 py-2.5 shrink-0">
        <!-- Row A: Title, Item Count, Hold/Tariff Badges & Clear Action -->
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="font-semibold text-sm tracking-tight text-foreground">Pesanan</span>
            <Badge variant="secondary" class="h-5 px-1.5 text-[11px] tabular-nums">
              {{ totalCartQty }}
            </Badge>
            <Badge
              v-if="singleOrderTypeLabel"
              variant="outline"
              class="h-5 px-1.5 text-[10px] gap-1 border-primary/30 bg-primary/10 text-primary"
            >
              <ShoppingBag v-if="activeOrderTypes[0] === 'takeaway'" class="size-3" />
              <Bike v-else-if="activeOrderTypes[0] === 'delivery'" class="size-3" />
              <UtensilsCrossed v-else class="size-3" />
              <span>{{ singleOrderTypeLabel }}</span>
            </Badge>
            <Badge v-if="resumingHeldId" variant="default" class="h-5 px-1.5 text-[10px]">
              Hold
            </Badge>
            <Badge
              v-if="repricingPrices || activePriceListLabel"
              variant="outline"
              :class="
                cn(
                  'h-5 px-1.5 text-[10px] gap-1 max-w-[140px]',
                  repricingPrices
                    ? 'border-primary/30 bg-primary/10 text-primary'
                    : 'border-warning/40 bg-warning/10 text-warning',
                )
              "
              :title="activePriceListLabel ? `Tarif aktif: ${activePriceListLabel}` : 'Menyesuaikan harga'"
            >
              <Spinner v-if="repricingPrices" class="size-2.5 shrink-0" />
              <Tag v-else class="size-2.5 shrink-0" />
              <span class="truncate">{{ repricingPrices ? 'Menyesuaikan...' : activePriceListLabel }}</span>
            </Badge>
          </div>

          <div class="flex items-center gap-1 shrink-0">
            <Button
              v-if="cart.length > 0"
              type="button"
              variant="ghost"
              size="xs"
              class="text-muted-foreground hover:text-destructive"
              title="Kosongkan keranjang"
              @click="emit('open-clear-cart')"
            >
              <Trash2 data-icon="inline-start" />
              <span>Kosongkan</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              class="lg:hidden text-muted-foreground hover:text-foreground"
              title="Tutup panel pesanan"
              @click="emit('update:mobileCartOpen', false)"
            >
              <X />
            </Button>
          </div>
        </div>

        <!-- Row B: Slim Order Type Tabs (hidden when only 1 order type is enabled) -->
        <Tabs
          v-if="showOrderType && activeOrderTypes.length > 1"
          :model-value="orderType"
          @update:model-value="handleOrderTypeChange"
        >
          <TabsList
            :class="
              cn(
                'grid w-full h-8',
                activeOrderTypes.length === 2 ? 'grid-cols-2' : 'grid-cols-3',
              )
            "
          >
            <TabsTrigger
              v-if="activeOrderTypes.includes('dine_in')"
              value="dine_in"
              class="text-xs gap-1.5"
            >
              <UtensilsCrossed class="size-3.5" />
              <span>Dine-in</span>
            </TabsTrigger>
            <TabsTrigger
              v-if="activeOrderTypes.includes('takeaway')"
              value="takeaway"
              class="text-xs gap-1.5"
            >
              <ShoppingBag class="size-3.5" />
              <span>Takeaway</span>
            </TabsTrigger>
            <TabsTrigger
              v-if="activeOrderTypes.includes('delivery')"
              value="delivery"
              class="text-xs gap-1.5"
            >
              <Bike class="size-3.5" />
              <span>Delivery</span>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <!-- Row C: Unified Single-Row Context Strip (adapts to Dine-in / Delivery / Takeaway) -->
        <div class="flex items-center gap-1.5 min-w-0">
          <!-- Context Slot 1A: Dining Table Selector (Dine-in + Table Management) -->
          <template v-if="isDineInTableContext">
            <Button
              type="button"
              variant="outline"
              size="default"
              :class="
                cn(
                  'flex-1 justify-between text-xs min-w-0',
                  selectedTableLabel
                    ? 'border-warning/45 bg-warning/10 text-foreground font-semibold'
                    : effectivePaymentFlow === 'pay_later'
                      ? 'border-dashed border-warning/50 text-warning font-medium'
                      : 'font-normal text-muted-foreground',
                )
              "
              @click="emit('open-table-selector')"
            >
              <span class="flex items-center gap-1.5 truncate">
                <UtensilsCrossed class="size-3.5 shrink-0 text-warning" />
                <span class="truncate">{{ selectedTableLabel || tableButtonPlaceholder }}</span>
              </span>
              <ChevronsUpDown class="size-3.5 shrink-0 opacity-60" />
            </Button>

            <DropdownMenu v-if="selectedTableLabel">
              <DropdownMenuTrigger as-child>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  class="shrink-0 text-muted-foreground hover:text-foreground"
                  title="Aksi meja"
                >
                  <Ellipsis />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" class="w-48">
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    v-if="resumingHeldId"
                    @click="emit('open-pre-bill')"
                  >
                    <Printer />
                    <span>Cetak Pre-Bill</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    v-if="canSplitBill"
                    @click="emit('open-split-bill')"
                  >
                    <Split />
                    <span>Split Bill</span>
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator v-if="resumingHeldId || canSplitBill" />
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    class="text-destructive focus:text-destructive"
                    @click="emit('clear-table')"
                  >
                    <X />
                    <span>Lepas Pilihan Meja</span>
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </template>

          <!-- Context Slot 1B: Delivery Channel + Order Ref Popover (Delivery Mode) -->
          <template v-else-if="isDeliveryContext">
            <Select
              v-if="(deliveryChannels?.length ?? 0) > 0"
              :model-value="deliveryChannelCode ?? ''"
              @update:model-value="(val) => emit('update:deliveryChannelCode', val ? String(val) : null)"
            >
              <SelectTrigger class="h-8 w-[124px] shrink-0 text-xs px-2.5 bg-background">
                <span class="flex items-center gap-1.5 truncate">
                  <Bike class="size-3.5 shrink-0 text-primary" />
                  <SelectValue placeholder="Channel" />
                </span>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem
                    v-for="ch in deliveryChannels"
                    :key="ch.code"
                    :value="ch.code"
                  >
                    {{ ch.name }}
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>

            <Popover v-model:open="deliveryRefPopoverOpen">
              <PopoverTrigger as-child>
                <Button
                  type="button"
                  variant="outline"
                  size="default"
                  :class="
                    cn(
                      'text-xs shrink-0 max-w-[116px]',
                      channelOrderRef?.trim()
                        ? 'border-primary/40 bg-primary/10 text-primary font-medium'
                        : 'text-muted-foreground font-normal',
                    )
                  "
                  :title="channelOrderRef?.trim() ? `No. Order / PIN: ${channelOrderRef}` : 'Tambah No. Order / PIN Driver'"
                >
                  <Hash data-icon="inline-start" />
                  <span class="truncate">{{ channelOrderRef?.trim() || 'No. Ref' }}</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" class="w-72 p-3">
                <FieldGroup class="gap-2">
                  <Field class="gap-1.5">
                    <div class="flex items-center justify-between">
                      <FieldLabel for="delivery-order-ref" class="text-xs">
                        No. Order / PIN Driver
                      </FieldLabel>
                      <button
                        v-if="channelOrderRef"
                        type="button"
                        class="text-[11px] text-muted-foreground hover:text-destructive transition-colors"
                        @click="emit('update:channelOrderRef', '')"
                      >
                        Hapus
                      </button>
                    </div>
                    <InputGroup>
                      <InputGroupAddon align="inline-start">
                        <Bike class="size-3.5" />
                      </InputGroupAddon>
                      <InputGroupInput
                        id="delivery-order-ref"
                        :model-value="channelOrderRef ?? ''"
                        placeholder="Contoh: #F-123 atau PIN 4821"
                        maxlength="60"
                        class="text-xs"
                        @update:model-value="(val: string | number) => emit('update:channelOrderRef', String(val ?? ''))"
                      />
                    </InputGroup>
                  </Field>
                </FieldGroup>
              </PopoverContent>
            </Popover>
          </template>

          <!-- Context Slot 2: Customer Combobox Popover (always on the same single row) -->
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
                :class="
                  cn(
                    'justify-between text-xs min-w-0',
                    isDineInTableContext
                      ? 'w-[128px] shrink-0'
                      : 'flex-1',
                    selectedCustomerId ? 'font-medium text-foreground' : 'font-normal text-muted-foreground',
                  )
                "
                :title="selectedCustomerLabel"
              >
                <span class="flex items-center gap-1.5 truncate">
                  <User class="size-3.5 shrink-0 text-muted-foreground" />
                  <span class="truncate">
                    {{ isDineInTableContext || isDeliveryContext ? compactCustomerLabel : selectedCustomerLabel }}
                  </span>
                </span>
                <ChevronsUpDown class="size-3.5 shrink-0 opacity-60" />
              </Button>
            </PopoverTrigger>
            <PopoverContent class="w-[320px] p-0" align="end">
              <div class="flex items-center gap-1.5 p-2 border-b">
                <InputGroup class="flex-1">
                  <InputGroupAddon align="inline-start">
                    <Search class="size-3.5" />
                  </InputGroupAddon>
                  <InputGroupInput
                    :model-value="customerSearchQuery"
                    placeholder="Cari nama, kode, atau no. HP..."
                    class="text-xs"
                    @update:model-value="(val: string | number) => emit('update:customerSearchQuery', String(val ?? ''))"
                  />
                  <InputGroupAddon v-if="loadingCustomers" align="inline-end">
                    <Spinner class="size-3.5" />
                  </InputGroupAddon>
                </InputGroup>
                <Button
                  v-if="canCreateCustomer"
                  type="button"
                  variant="outline"
                  size="icon"
                  class="shrink-0"
                  title="Tambah pelanggan baru"
                  @click="handleOpenQuickCustomerFromPopover"
                >
                  <UserPlus />
                </Button>
              </div>

              <div class="max-h-60 overflow-y-auto p-1 flex flex-col gap-0.5">
                <button
                  v-if="showWalkInOption"
                  type="button"
                  class="w-full flex items-center rounded-md px-2 py-1.5 text-left text-xs hover:bg-accent hover:text-accent-foreground transition-colors"
                  @click="emit('select-customer', null)"
                >
                  <Check
                    :class="cn('mr-2 size-3.5 shrink-0', selectedCustomerId === null ? 'opacity-100' : 'opacity-0')"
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
                  class="w-full flex items-center rounded-md px-2 py-1.5 text-left text-xs hover:bg-accent hover:text-accent-foreground transition-colors"
                  @click="emit('select-customer', c)"
                >
                  <Check
                    :class="cn('mr-2 size-3.5 shrink-0', selectedCustomerId === c.id ? 'opacity-100' : 'opacity-0')"
                  />
                  <div class="min-w-0 flex-1">
                    <p class="truncate font-medium">{{ c.name }}</p>
                    <p v-if="c.phone || c.code" class="text-[10px] text-muted-foreground truncate tabular-nums">
                      <span v-if="c.code">{{ c.code }}</span>
                      <span v-if="c.code && c.phone"> · </span>
                      <span v-if="c.phone">{{ c.phone }}</span>
                    </p>
                  </div>
                </button>
              </div>
            </PopoverContent>
          </Popover>

          <!-- Standalone Quick-Add Customer Button (only in Takeaway/Retail where space is ample) -->
          <Button
            v-if="canCreateCustomer && !isDineInTableContext && !isDeliveryContext"
            type="button"
            variant="outline"
            size="icon"
            class="shrink-0"
            title="Tambah pelanggan baru"
            @click="emit('open-quick-customer')"
          >
            <UserPlus />
          </Button>
        </div>

        <!-- Optional Slim Course Firing Strip (only when Open Bill has held courses) -->
        <div
          v-if="isDineInTableContext && selectedTableLabel && (heldCourses?.length ?? 0) > 0"
          class="flex flex-wrap items-center gap-1.5 rounded-lg border border-warning/35 bg-warning/10 px-2 py-1"
        >
          <span class="text-[11px] font-medium text-warning mr-auto">
            Course Tertahan
          </span>
          <Button
            v-for="cNum in heldCourses"
            :key="cNum"
            type="button"
            size="xs"
            variant="default"
            :disabled="firingCourse"
            @click="emit('fire-course', cNum)"
          >
            <Spinner v-if="firingCourse" data-icon="inline-start" />
            <Flame v-else data-icon="inline-start" />
            <span>Fire C{{ cNum }}</span>
          </Button>
        </div>
      </div>

      <Separator />

      <!-- 2. HIGH-DENSITY RECEIPT CART ITEMS -->
      <div class="flex-1 overflow-y-auto min-h-0">
        <div
          v-if="cart.length === 0"
          class="h-full min-h-[180px] flex flex-col items-center justify-center text-muted-foreground text-center gap-2 p-6"
        >
          <div class="size-11 rounded-full bg-muted flex items-center justify-center">
            <ShoppingCart class="size-5 opacity-50" />
          </div>
          <div class="flex flex-col gap-0.5">
            <p class="text-sm font-medium text-foreground">Keranjang kosong</p>
            <p class="text-xs max-w-[220px]">Klik produk di sebelah kiri atau scan barcode untuk menambahkan item.</p>
          </div>
        </div>

        <div v-else class="flex flex-col">
          <PosCartLineItem
            v-for="line in cart"
            :key="line.key"
            :line="line"
            :allow-item-notes="allowItemNotes"
            :allow-decimal-qty="allowDecimalQty"
            :is-dine-in-table-context="isDineInTableContext"
            :repricing-prices="repricingPrices"
            :available-stock="getLineAvailableStock(line)"
            :is-over-stock="isLineOverStock(line)"
            :cart-base-qty-for-variant="cartBaseQtyByVariant.get(line.product_variant_id) ?? 0"
            :discount-amount="lineDiscountAmount(line)"
            :net-total="lineNetTotal(line)"
            @adjust-qty="(target: CartLine, delta: number) => emit('adjust-qty', target, delta)"
            @update-line-qty="(key: string, qty: number) => emit('update-line-qty', key, qty)"
            @update-line-discount-type="(key: string, type: SalesDiscountType) => emit('update-line-discount-type', key, type)"
            @update-line-discount-value="(key: string, val: number) => emit('update-line-discount-value', key, val)"
            @update-line-notes="(key: string, notes: string) => emit('update-line-notes', key, notes)"
            @edit-line-modifiers="(target: CartLine) => emit('edit-line-modifiers', target)"
            @change-unit="(target: CartLine, unitId: number) => emit('change-unit', target, unitId)"
            @remove-line="(key: string) => emit('remove-line', key)"
            @cycle-line-course="(key: string) => emit('cycle-line-course', key)"
            @toggle-line-hold="(key: string) => emit('toggle-line-hold', key)"
          />
        </div>
      </div>

      <Separator />

      <!-- 3. SLIM COLLAPSIBLE SUMMARY & CHECKOUT DOCK -->
      <div class="flex flex-col gap-2 px-3 py-2.5 bg-muted/20 shrink-0">
        <Collapsible v-model:open="breakdownOpen" class="flex flex-col gap-2">
          <!-- Toolbar Strip: Discount, Notes, Stock Warning & Collapsible Breakdown Trigger -->
          <div class="flex items-center justify-between gap-1.5 min-w-0">
            <div class="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
              <!-- Order Discount Popover -->
              <Popover
                :open="showOrderDiscount"
                @update:open="emit('update:showOrderDiscount', $event)"
              >
                <PopoverTrigger as-child>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    :class="
                      cn(
                        'rounded-full max-w-[132px]',
                        orderDiscountChipLabel
                          ? 'border-success/40 bg-success/10 text-success hover:bg-success/15'
                          : 'text-muted-foreground',
                      )
                    "
                    :title="orderDiscountChipLabel ? `Diskon ${orderDiscountChipLabel}` : 'Tambah diskon transaksi'"
                  >
                    <Tag data-icon="inline-start" />
                    <span class="truncate">{{ orderDiscountChipLabel || 'Diskon' }}</span>
                  </Button>
                </PopoverTrigger>
                <PopoverContent side="top" align="start" class="w-72 p-3">
                  <FieldGroup class="gap-2">
                    <Field class="gap-1.5">
                      <div class="flex items-center justify-between">
                        <FieldLabel class="text-xs">Diskon Transaksi</FieldLabel>
                        <button
                          v-if="orderDiscountType !== 'none' || orderDiscountValue > 0"
                          type="button"
                          class="text-[11px] text-muted-foreground hover:text-destructive transition-colors"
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
                          <SelectTrigger class="h-8 w-[124px] text-xs">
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
                          v-if="orderDiscountType !== 'none'"
                          :model-value="orderDiscountValue"
                          type="number"
                          min="0"
                          :max="orderDiscountType === 'percentage' ? 100 : undefined"
                          class="h-8 flex-1 text-xs tabular-nums"
                          :placeholder="orderDiscountType === 'percentage' ? '0 - 100%' : 'Nominal Rp'"
                          @update:model-value="(val) => emit('update:orderDiscountValue', val === '' ? 0 : Math.max(0, Number(val) || 0))"
                        />
                      </div>
                    </Field>
                  </FieldGroup>
                </PopoverContent>
              </Popover>

              <!-- Order Notes Popover -->
              <Popover
                :open="showOrderNotes"
                @update:open="emit('update:showOrderNotes', $event)"
              >
                <PopoverTrigger as-child>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    :class="
                      cn(
                        'rounded-full min-w-0 max-w-[140px]',
                        orderNotes.trim()
                          ? 'border-primary/40 bg-primary/10 text-primary hover:bg-primary/15'
                          : 'text-muted-foreground shrink-0',
                      )
                    "
                    :title="orderNotes.trim() || 'Tambah catatan transaksi'"
                  >
                    <StickyNote data-icon="inline-start" />
                    <span class="truncate">{{ orderNotes.trim() || 'Catatan' }}</span>
                  </Button>
                </PopoverTrigger>
                <PopoverContent side="top" align="start" class="w-72 p-3">
                  <FieldGroup class="gap-2">
                    <Field class="gap-1.5">
                      <div class="flex items-center justify-between">
                        <FieldLabel for="pos-order-notes" class="text-xs">Catatan Transaksi</FieldLabel>
                        <button
                          v-if="orderNotes.trim()"
                          type="button"
                          class="text-[11px] text-muted-foreground hover:text-destructive transition-colors"
                          @click="emit('update:orderNotes', '')"
                        >
                          Hapus
                        </button>
                      </div>
                      <Textarea
                        id="pos-order-notes"
                        :model-value="orderNotes"
                        rows="3"
                        class="text-xs resize-none"
                        placeholder="Contoh: kurang manis, kirim sore, tanpa kantong..."
                        @update:model-value="(val) => emit('update:orderNotes', String(val ?? ''))"
                      />
                    </Field>
                  </FieldGroup>
                </PopoverContent>
              </Popover>

              <!-- Compact Over-stock Warning Badge -->
              <Badge
                v-if="overStockLineCount > 0"
                variant="outline"
                class="h-6 px-1.5 text-[10px] gap-1 border-warning/40 bg-warning/10 text-warning shrink-0"
                :title="`${overStockLineCount} item di keranjang melebihi stok gudang tersedia`"
              >
                <AlertCircle class="size-3 shrink-0" />
                <span>{{ overStockLineCount }}</span>
              </Badge>
            </div>

            <!-- Collapsible Breakdown Trigger -->
            <CollapsibleTrigger v-if="hasBreakdownItems" as-child>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                class="shrink-0 text-muted-foreground hover:text-foreground"
              >
                <span>Rincian</span>
                <ChevronUp v-if="breakdownOpen" data-icon="inline-end" />
                <ChevronDown v-else data-icon="inline-end" />
              </Button>
            </CollapsibleTrigger>
          </div>

          <!-- Collapsible Receipt Breakdown -->
          <CollapsibleContent v-if="hasBreakdownItems">
            <div class="flex flex-col gap-1 rounded-lg border border-border/60 bg-background/70 px-2.5 py-2 text-xs tabular-nums">
              <div class="flex items-center justify-between text-muted-foreground">
                <span>Subtotal</span>
                <span class="font-medium text-foreground">{{ formatRupiah(cartTotals.subtotal) }}</span>
              </div>
              <div
                v-if="cartTotals.totalDiscount > 0"
                class="flex items-center justify-between text-success font-medium"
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
              <div
                v-if="cartTotals.taxAmount > 0"
                class="flex items-center justify-between text-muted-foreground"
              >
                <span>Pajak / PB1</span>
                <span>{{ formatRupiah(cartTotals.taxAmount) }}</span>
              </div>
            </div>
          </CollapsibleContent>
        </Collapsible>

        <!-- Grand Total Row -->
        <div class="flex items-baseline justify-between gap-2">
          <div class="flex items-baseline gap-1.5 min-w-0">
            <span class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Total</span>
            <span
              v-if="hasBreakdownItems && !breakdownOpen"
              class="text-[11px] text-muted-foreground truncate tabular-nums"
            >
              <template v-if="cartTotals.totalDiscount > 0">· Hemat {{ formatRupiah(cartTotals.totalDiscount) }}</template>
              <template v-if="cartTotals.taxAmount > 0 || cartTotals.serviceChargeAmount > 0"> · +Pajak/SC</template>
            </span>
          </div>
          <Skeleton v-if="repricingPrices" class="h-6 w-28" />
          <span v-else class="text-xl font-bold tracking-tight text-foreground tabular-nums leading-none">
            {{ formatRupiah(cartTotals.grandTotal) }}
          </span>
        </div>

        <!-- Action Buttons (Adaptive to branch payment_flow) -->
        <div class="grid grid-cols-3 gap-2">
          <template v-if="isSendToKitchenPrimary">
            <Button
              type="button"
              variant="outline"
              class="h-10 text-xs font-medium"
              title="Proses pembayaran langsung (F4)"
              :disabled="cart.length === 0 || repricingPrices"
              @click="emit('open-checkout')"
            >
              <CreditCard data-icon="inline-start" />
              <span>Bayar</span>
            </Button>
            <Button
              type="button"
              class="col-span-2 h-10 text-sm font-semibold shadow-xs"
              title="Simpan Open Bill & kirim pesanan ke dapur"
              :disabled="cart.length === 0 || savingTableOrder || repricingPrices"
              @click="emit('save-table-order')"
            >
              <Spinner v-if="savingTableOrder || repricingPrices" data-icon="inline-start" />
              <UtensilsCrossed v-else data-icon="inline-start" />
              <span class="truncate">{{ repricingPrices ? 'Menyesuaikan...' : (savingTableOrder ? 'Mengirim...' : 'Kirim Dapur') }}</span>
            </Button>
          </template>
          <template v-else>
            <Button
              v-if="showSendToKitchenButton"
              type="button"
              variant="outline"
              class="h-10 text-xs font-medium border-warning/45 bg-warning/10 hover:bg-warning/15 text-warning"
              title="Simpan Open Bill & kirim pesanan baru ke dapur"
              :disabled="cart.length === 0 || savingTableOrder || repricingPrices"
              @click="emit('save-table-order')"
            >
              <Spinner v-if="savingTableOrder" data-icon="inline-start" />
              <UtensilsCrossed v-else data-icon="inline-start" />
              <span class="truncate">{{ savingTableOrder ? 'Mengirim...' : (resumingHeldId ? 'Update Meja' : 'Kirim Dapur') }}</span>
            </Button>
            <Button
              v-else
              type="button"
              variant="outline"
              class="h-10 text-xs font-medium"
              title="Tahan transaksi (F8)"
              :disabled="cart.length === 0 || repricingPrices"
              @click="emit('open-hold')"
            >
              <PauseCircle data-icon="inline-start" />
              <span>Tahan</span>
              <kbd class="hidden xl:inline-flex rounded bg-muted px-1 py-0.5 text-[9px] font-sans font-medium text-muted-foreground">F8</kbd>
            </Button>
            <Button
              type="button"
              class="col-span-2 h-10 text-sm font-semibold shadow-xs"
              title="Proses pembayaran (F4)"
              :disabled="cart.length === 0 || repricingPrices"
              @click="emit('open-checkout')"
            >
              <Spinner v-if="repricingPrices" data-icon="inline-start" />
              <CreditCard v-else data-icon="inline-start" />
              <span>{{ repricingPrices ? 'Menyesuaikan...' : 'Bayar' }}</span>
              <kbd
                v-if="!repricingPrices"
                class="hidden xl:inline-flex ml-1 rounded bg-primary-foreground/15 px-1.5 py-0.5 text-[10px] font-sans font-medium text-primary-foreground/90"
              >
                F4
              </kbd>
            </Button>
          </template>
        </div>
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
        <div class="relative flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
          <ShoppingCart class="size-5" />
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
            <ChevronUp class="size-3.5 text-muted-foreground group-hover:text-foreground transition-transform" />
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
          <CreditCard data-icon="inline-start" />
          <span>Bayar</span>
        </Button>
      </div>
    </div>
  </div>
</template>
