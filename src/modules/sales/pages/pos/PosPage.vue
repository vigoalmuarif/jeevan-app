<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, onUnmounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { useColorMode } from '@vueuse/core'
import axios from 'axios'
import confetti from 'canvas-confetti'
import { toast } from 'vue-sonner'
import { useLoadingStore } from '@/core/stores/loading.store'
import { useAuthStore } from '@/core/stores/auth.store'
import { useMerchantStore } from '@/core/stores/merchant.store'
import { broadcastSessionLogout, useSessionWatcher } from '@/core/composables/useSessionWatcher'
import type { AuthPosDevice } from '@/core/types/auth.types'
import { authService } from '@/modules/auth/services/auth.service'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { AlertCircle, WifiOff } from '@lucide/vue'
import { createIdempotencyKey, salesService } from '../../services/sales.service'
import { discountService } from '../../services/discount.service'
import OpenShiftDialog from '../../components/OpenShiftDialog.vue'
import CloseShiftDialog from '../../components/CloseShiftDialog.vue'
import CashMovementDialog from '../../components/CashMovementDialog.vue'
import ShiftTransactionsSheet from '../../components/ShiftTransactionsSheet.vue'
import QuickCustomerDialog from '../../components/QuickCustomerDialog.vue'
import Quick86Dialog from '../../components/Quick86Dialog.vue'
import ReceiptDialog from '../../components/ReceiptDialog.vue'
import PosPrinterSettingsDialog from './components/PosPrinterSettingsDialog.vue'
import PosCustomerDisplayDialog from './components/PosCustomerDisplayDialog.vue'
import { useCustomerDisplayPublisher } from './composables/useCustomerDisplayPublisher'
import { usePrintEngine } from '@/core/printing/usePrintEngine'
import { printTemplateService } from '@/modules/settings/services/print-template.service'
import type { ResolvedPrintTemplate } from '@/modules/settings/types/print-template.types'
import PosTopBar from './components/PosTopBar.vue'
import PosCatalogPanel from './components/PosCatalogPanel.vue'
import PosCartSidebar from './components/PosCartSidebar.vue'
import PosCheckoutDialog, {
  type CheckoutAuthorizationPayload,
  type CheckoutPaymentPreview,
} from './components/PosCheckoutDialog.vue'
import PosHeldBillsDialog from './components/PosHeldBillsDialog.vue'
import PosDeviceGate from './components/PosDeviceGate.vue'
import PosLockOverlay from './components/PosLockOverlay.vue'
import PosPinSettingsDialog from './components/PosPinSettingsDialog.vue'
import { usePosCapabilities } from './composables/usePosCapabilities'
import { usePosCart } from './composables/usePosCart'
import { usePosLock } from './composables/usePosLock'
import { usePosShortcuts } from './composables/usePosShortcuts'
import type { CartLine, SelectedBundleComponent, SelectedCartModifier } from './types'
import type {
  CashierShift,
  CashierShiftSummary,
  DiningTable,
  LastClosedShiftReference,
  PosBranchOption,
  PosCatalogItem,
  PosCategoryOption,
  PosConfig,
  PosCustomerOption,
  PosDiscountReasonOption,
  PosPaymentMethodOption,
  PosPriceListOption,
  SalesDiscount,
  SalesOrderType,
  SalesPaymentPayload,
  SalesTransaction,
} from '../../types/sales.types'

const PosModifierDialog = defineAsyncComponent(
  () => import('./components/extensions/PosModifierDialog.vue'),
)
const PosBundleDialog = defineAsyncComponent(
  () => import('./components/extensions/PosBundleDialog.vue'),
)
const PosTableSelectorSheet = defineAsyncComponent(
  () => import('./components/extensions/PosTableSelectorSheet.vue'),
)
const PosSplitBillDialog = defineAsyncComponent(
  () => import('./components/extensions/PosSplitBillDialog.vue'),
)
const PosVoidSentItemDialog = defineAsyncComponent(
  () => import('./components/extensions/PosVoidSentItemDialog.vue'),
)
import type {
  ReducedSentItemSummary,
  SentItemVoidReasonCode,
} from './components/extensions/PosVoidSentItemDialog.vue'
import { extractApiError, formatRupiah } from '../../utils/format'

const router = useRouter()
const colorMode = useColorMode({ disableTransition: false })
const isDarkMode = computed(() => colorMode.value === 'dark')
const loadingStore = useLoadingStore()
const authStore = useAuthStore()
const merchantStore = useMerchantStore()

function toggleColorMode() {
  colorMode.value = isDarkMode.value ? 'light' : 'dark'
}

const currentUser = computed(() => authStore.user)
const currentUserRole = computed(() => authStore.roles[0] ?? 'Kasir')
const currentUserInitials = computed(() => {
  const name = authStore.user?.name?.trim() || 'KS'
  const parts = name.split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase()
  return `${parts[0]?.[0] ?? ''}${parts[parts.length - 1]?.[0] ?? ''}`.toUpperCase()
})

const posPinEnabled = computed(() =>
  Boolean(authStore.user?.pos_pin_enabled && authStore.user?.has_pos_pin),
)
const hasPosPin = computed(() => Boolean(authStore.user?.has_pos_pin))
const pinSettingsDialog = ref(false)
const posInitialized = ref(false)
const currentPosDevice = ref<AuthPosDevice | null>(authStore.posDevice)
const isPosDeviceBlocked = computed(() => {
  if (!currentPosDevice.value) return false
  if (currentPosDevice.value.enforcement_enabled === false) return false
  return !currentPosDevice.value.is_registered
})
const isBranchLockedToDevice = computed(() =>
  Boolean(currentPosDevice.value?.is_registered && currentPosDevice.value.branch_id),
)

useSessionWatcher({
  intervalMs: 20_000,
  onBeforeRedirect: () => {
    allowLeavePos.value = true
  },
  onDeviceUpdate: (nextDevice) => {
    const wasRegistered = currentPosDevice.value?.is_registered ?? false
    currentPosDevice.value = nextDevice
    if (wasRegistered && !nextDevice.is_registered && nextDevice.enforcement_enabled !== false) {
      toast.warning(nextDevice.message || 'Akses perangkat kasir ini telah dinonaktifkan atau dicabut.')
    }
  },
})

function handlePosDeviceBlockedEvent(event: Event) {
  const custom = event as CustomEvent<{ code?: string; message?: string; device?: AuthPosDevice | null }>
  const detail = custom.detail
  if (detail?.device) {
    currentPosDevice.value = detail.device
  } else {
    currentPosDevice.value = {
      is_registered: false,
      status: 'unregistered',
      error_code: detail?.code ?? 'POS_DEVICE_NOT_REGISTERED',
      message: detail?.message ?? 'Perangkat kasir belum terdaftar.',
      enforcement_enabled: true,
      id: currentPosDevice.value?.id ?? null,
      code: currentPosDevice.value?.code ?? null,
      name: currentPosDevice.value?.name ?? null,
      branch_id: currentPosDevice.value?.branch_id ?? null,
      branch_name: currentPosDevice.value?.branch_name ?? null,
    }
  }
  authStore.setPosDevice(currentPosDevice.value)
}

async function handlePosDeviceActivated(device: AuthPosDevice) {
  currentPosDevice.value = device
  authStore.setPosDevice(device)
  if (device.branch_id) {
    skipNextBranchWatch = true
    selectedBranchId.value = device.branch_id
  }
  await initializePos()
}

async function handlePosDeviceRecheck() {
  await initializePos()
}
const {
  isLocked: isPosLocked,
  lockReason: posLockReason,
  lockNow: lockPosNow,
  unlock: unlockPos,
} = usePosLock({ isPinEnabled: posPinEnabled })

function syncUserPosPinState(payload?: { pos_pin_enabled?: boolean; has_pos_pin?: boolean }) {
  if (!payload || !authStore.user) return
  if (typeof payload.pos_pin_enabled === 'boolean') {
    authStore.user.pos_pin_enabled = payload.pos_pin_enabled
  }
  if (typeof payload.has_pos_pin === 'boolean') {
    authStore.user.has_pos_pin = payload.has_pos_pin
  }
}

function handlePosUnlocked(payload?: { pos_pin_enabled?: boolean; has_pos_pin?: boolean }) {
  syncUserPosPinState(payload)
  unlockPos()
  if (!posInitialized.value) {
    void initializePos()
  }
}

async function handleLogout() {
  allowLeavePos.value = true
  clearCartDraftStorage()
  try {
    await authService.logout()
  } catch {
    // ignore logout api error
  } finally {
    broadcastSessionLogout('logged_out')
    authStore.clear()
    merchantStore.clear()
    await router.push({ name: 'auth.login' })
  }
}

// Component refs
const catalogPanelRef = ref<InstanceType<typeof PosCatalogPanel> | null>(null)
const checkoutDialogRef = ref<InstanceType<typeof PosCheckoutDialog> | null>(null)

// Loading & error state
const loadingOptions = ref(true)
const loadingCatalog = ref(true)
const loadingMoreCatalog = ref(false)
const loadingShift = ref(true)
const loadingHeld = ref(true)
const errorMessage = ref('')

// Master options
const branches = ref<PosBranchOption[]>([])
const categories = ref<PosCategoryOption[]>([])
const customers = ref<PosCustomerOption[]>([])
const paymentMethods = ref<PosPaymentMethodOption[]>([])
const priceLists = ref<PosPriceListOption[]>([])
const discountPresets = ref<SalesDiscount[]>([])
const discountReasons = ref<PosDiscountReasonOption[]>([])

// Active filters & selections
const selectedBranchId = ref<number | null>(null)
const selectedWarehouseName = ref<string>('')
const selectedCategoryId = ref<number | null>(null)
const selectedCustomerId = ref<number | null>(null)
const selectedCustomer = ref<PosCustomerOption | null>(null)
const searchQuery = ref('')
const customerSearchQuery = ref('')
const loadingCustomers = ref(false)
const customerPopoverOpen = ref(false)

// Catalog
const catalog = ref<PosCatalogItem[]>([])
const catalogMeta = ref({ current_page: 1, per_page: 60, total: 0, last_page: 1 })
const catalogViewMode = ref<'grid' | 'list'>(
  typeof window !== 'undefined' && window.localStorage.getItem('jeevan_pos_view_mode') === 'list'
    ? 'list'
    : 'grid',
)
const onlyInStock = ref<boolean>(
  typeof window !== 'undefined' && window.localStorage.getItem('jeevan_pos_only_in_stock') === '1',
)

// Shift & Held Bills
const activeShift = ref<CashierShift | null>(null)
const activeShiftSummary = ref<CashierShiftSummary | null>(null)
const lastClosedShift = ref<LastClosedShiftReference | null>(null)
const heldTransactions = ref<SalesTransaction[]>([])

// Multi-Industry POS Capabilities (per-branch config from PosConfigResolver)
const branchPosConfigs = ref<Record<number, PosConfig>>({})
const fallbackPosConfig = ref<PosConfig | null>(null)
const {
  capabilities: posCapabilities,
  defaultUiMode,
  defaultPrintTemplate,
  serviceChargeRate,
  enabledOrderTypes,
  paymentFlow,
  deliveryChannels,
  getPriceListIdForOrderType,
} = usePosCapabilities({
  selectedBranchId,
  branchPosConfigs,
  fallbackPosConfig,
})
const allowDecimalQty = computed(() => posCapabilities.value.decimal_qty)
const serviceChargeEnabled = computed(() => posCapabilities.value.service_charge)
const activeBranchDiscountPolicy = computed(() => {
  const cfg = selectedBranchId.value
    ? branchPosConfigs.value[selectedBranchId.value] ?? fallbackPosConfig.value
    : fallbackPosConfig.value
  return cfg?.discount_policy ?? {
    allow_manual_ad_hoc_discount: true,
    max_cashier_discount_percent: null,
    max_cashier_discount_amount: null,
    require_reason_for_manual_discount: false,
  }
})
const orderType = ref<SalesOrderType>('retail')
const selectedDeliveryChannelCode = ref<string | null>(null)
const channelOrderRef = ref('')

const activeDeliveryChannel = computed(() => {
  if (orderType.value !== 'delivery' || deliveryChannels.value.length === 0) return null
  return (
    deliveryChannels.value.find((ch) => ch.code === selectedDeliveryChannelCode.value) ??
    deliveryChannels.value[0] ??
    null
  )
})

// undefined = ikuti otomatis channel/default; null = paksa Harga Standar; number = daftar harga manual
const manualPriceListId = ref<number | null | undefined>(undefined)

const activePriceListId = computed<number | null>(() => {
  if (manualPriceListId.value !== undefined) {
    return manualPriceListId.value
  }
  return getPriceListIdForOrderType(orderType.value, activeDeliveryChannel.value?.code ?? null)
})

function handleSelectPriceList(nextId: number | null) {
  manualPriceListId.value = nextId
}

const activePriceListLabel = computed<string | null>(() => {
  if (!activePriceListId.value) return null
  const pl = priceLists.value.find((p) => p.id === activePriceListId.value)
  if (!pl) return null
  if (pl.default_markup_percent && pl.default_markup_percent !== 0) {
    return `${pl.name} (${pl.default_markup_percent > 0 ? '+' : ''}${pl.default_markup_percent}%)`
  }
  return pl.name
})

const activeSalesChannelName = computed<string | null>(() =>
  orderType.value === 'delivery' ? (activeDeliveryChannel.value?.name ?? null) : null,
)

watch(
  () => [orderType.value, deliveryChannels.value] as const,
  ([type, channels]) => {
    if (type !== 'delivery' || channels.length === 0) {
      return
    }
    if (!selectedDeliveryChannelCode.value || !channels.some((c) => c.code === selectedDeliveryChannelCode.value)) {
      selectedDeliveryChannelCode.value = channels[0]!.code
    }
  },
  { immediate: true },
)

watch(
  () => [posCapabilities.value.order_type, enabledOrderTypes.value] as const,
  ([enabled, allowed]) => {
    if (!enabled) {
      if (orderType.value !== 'retail') {
        orderType.value = 'retail'
      }
      return
    }
    if (!allowed.includes(orderType.value)) {
      orderType.value = allowed[0] ?? 'dine_in'
    }
  },
  { immediate: true },
)

watch(orderType, (next) => {
  manualPriceListId.value = undefined
  if (next !== 'dine_in' && selectedTable.value && !activeTableOpenTx.value) {
    selectedTable.value = null
  }
  if (next !== 'delivery') {
    channelOrderRef.value = ''
  }
})

watch(selectedDeliveryChannelCode, () => {
  manualPriceListId.value = undefined
})

let repriceSeq = 0
const repricingPrices = ref(false)

watch(activePriceListId, async (nextPriceListId, prevPriceListId) => {
  if (nextPriceListId === prevPriceListId || !posInitialized.value || !selectedBranchId.value) return
  const seq = ++repriceSeq
  repricingPrices.value = true
  try {
    const tasks: Promise<unknown>[] = [loadCatalog({ silent: true })]
    if (cart.value.length > 0 && !resumingHeldId.value) {
      tasks.push(repriceAllCartLines())
    }
    await Promise.all(tasks)
  } finally {
    if (seq === repriceSeq) {
      repricingPrices.value = false
    }
  }
})

// Table Management & Open Bill state (lazy-loaded extension when module:table_management is active)
const tableSelectorOpen = ref(false)
const splitBillDialogOpen = ref(false)
const selectedTable = ref<DiningTable | null>(null)
const activeTableOpenTx = ref<SalesTransaction | null>(null)
const savingTableOrder = ref(false)

const selectedTableLabel = computed(() => {
  if (!selectedTable.value) return null
  const pax = selectedTable.value.guest_count ? ` · ${selectedTable.value.guest_count} Pax` : ''
  return `Meja ${selectedTable.value.code} (${selectedTable.value.name})${pax}`
})

const canSplitBill = computed(() =>
  Boolean(selectedTable.value && activeTableOpenTx.value && (activeTableOpenTx.value.items?.length ?? 0) >= 1),
)

const firingCourse = ref(false)
const heldCourses = computed<number[]>(() => {
  const set = new Set<number>()
  for (const item of activeTableOpenTx.value?.items ?? []) {
    if (item.is_held_for_kitchen) {
      set.add(Number(item.course_number ?? 1))
    }
  }
  return Array.from(set).sort((a, b) => a - b)
})

function handleCycleLineCourse(key: string) {
  const line = cart.value.find((l) => l.key === key)
  if (!line) return
  const next = ((line.course_number ?? 1) % 3) + 1
  line.course_number = next
  if (next > 1) {
    line.is_held_for_kitchen = true
  } else {
    line.is_held_for_kitchen = false
  }
}

function handleToggleLineHold(key: string) {
  const line = cart.value.find((l) => l.key === key)
  if (!line) return
  line.is_held_for_kitchen = !line.is_held_for_kitchen
}

function handleToggleLineSendToKitchen(key: string) {
  const line = cart.value.find((l) => l.key === key)
  if (!line) return
  const next = line.send_to_kitchen === false
  line.send_to_kitchen = next
  if (!next) {
    line.is_held_for_kitchen = false
  }
}

async function handleFireCourse(courseNumber: number) {
  if (!selectedTable.value || firingCourse.value) return
  firingCourse.value = true
  try {
    const res = await salesService.fireTableCourse(selectedTable.value.id, courseNumber)
    activeTableOpenTx.value = res.data.transaction
    loadCartFromHeldTransaction(res.data.transaction)
    toast.success(res.message || `Course ${courseNumber} berhasil dikirim ke dapur!`)
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal mengirim course ke dapur.'))
  } finally {
    firingCourse.value = false
  }
}

function handleSelectAvailableTable(table: DiningTable) {
  selectedTable.value = table
  activeTableOpenTx.value = null
  orderType.value = 'dine_in'
  const paxNote = table.guest_count ? ` (${table.guest_count} Pax)` : ''
  toast.info(`Meja ${table.code}${paxNote} dipilih untuk pesanan ini.`)
}

function handleOpenPreBill() {
  if (!activeTableOpenTx.value) {
    toast.info('Simpan Open Bill ke meja terlebih dahulu untuk mencetak Pre-Bill.')
    return
  }
  lastTransaction.value = activeTableOpenTx.value
  receiptDialog.value = true
}

function handleTableMoved(payload: { fromTable: DiningTable; toTable: DiningTable }) {
  if (selectedTable.value && selectedTable.value.id === payload.fromTable.id) {
    selectedTable.value = payload.toTable
  }
}

async function handleOpenTableBill(table: DiningTable) {
  if (!table.active_transaction_id) return
  try {
    const tx = await salesService.showTransaction(table.active_transaction_id)
    selectedTable.value = table
    activeTableOpenTx.value = tx
    orderType.value = 'dine_in'
    selectedCustomerId.value = tx.customer_id
    selectedCustomer.value = tx.customer ?? null
    loadCartFromHeldTransaction(tx)
    toast.info(`Open Bill Meja ${table.code} dimuat ke keranjang.`)
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal memuat Open Bill meja.'))
  }
}

function handleSplitBillCompleted(payload: {
  paidTransaction: SalesTransaction
  remainingTransaction: SalesTransaction | null
  table: DiningTable
}) {
  lastTransaction.value = payload.paidTransaction
  receiptDialog.value = true
  if (payload.remainingTransaction) {
    selectedTable.value = payload.table
    activeTableOpenTx.value = payload.remainingTransaction
    loadCartFromHeldTransaction(payload.remainingTransaction)
  } else {
    selectedTable.value = null
    activeTableOpenTx.value = null
    channelOrderRef.value = ''
    manualPriceListId.value = undefined
    clearCart()
    triggerPaymentSuccessConfetti()
  }
  void Promise.all([loadActiveShift({ silent: true }), loadHeld({ silent: true })])
}

const voidSentItemDialogOpen = ref(false)
const voidSentItemsSummary = ref<ReducedSentItemSummary[]>([])
const voidSentItemError = ref('')

function detectReducedSentItems(): ReducedSentItemSummary[] {
  if (!activeTableOpenTx.value?.items?.length) return []

  // Group current cart quantities by product_variant_unit_id + notes
  const currentQtyByUnit = new Map<number, number>()
  for (const line of cart.value) {
    currentQtyByUnit.set(
      line.product_variant_unit_id,
      (currentQtyByUnit.get(line.product_variant_unit_id) ?? 0) + Number(line.quantity || 0),
    )
  }

  // Group sent_to_kitchen_qty from the loaded Open Bill
  const sentByUnit = new Map<number, { name: string; sentQty: number; unitPrice: number }>()
  for (const item of activeTableOpenTx.value.items) {
    const sent = Number(item.sent_to_kitchen_qty ?? 0)
    if (sent <= 0) continue
    const prev = sentByUnit.get(item.product_variant_unit_id)
    const label = item.variant_name ? `${item.product_name} (${item.variant_name})` : item.product_name
    sentByUnit.set(item.product_variant_unit_id, {
      name: prev?.name ?? label,
      sentQty: (prev?.sentQty ?? 0) + sent,
      unitPrice: Number(item.unit_price || 0),
    })
  }

  const reduced: ReducedSentItemSummary[] = []
  for (const [unitId, info] of sentByUnit.entries()) {
    const nowQty = currentQtyByUnit.get(unitId) ?? 0
    const diff = Number((info.sentQty - nowQty).toFixed(4))
    if (diff > 0.0001) {
      reduced.push({
        name: info.name,
        reducedQty: diff,
        unitPrice: info.unitPrice,
      })
    }
  }
  return reduced
}

async function submitSaveTableOrder(voidAuth?: {
  void_reason_code: SentItemVoidReasonCode
  void_reason_note: string
  supervisor_pin: string
}) {
  if (!selectedTable.value || cart.value.length === 0 || savingTableOrder.value) return
  savingTableOrder.value = true
  voidSentItemError.value = ''
  try {
    const res = await salesService.saveTableOrder(selectedTable.value.id, {
      cashier_shift_id: activeShift.value?.id ?? null,
      customer_id: selectedCustomerId.value,
      guest_count: selectedTable.value.guest_count ?? 1,
      discount_type: orderDiscountType.value,
      discount_value: Number(orderDiscountValue.value || 0),
      notes: orderNotes.value.trim() || null,
      ...(voidAuth
        ? {
            void_reason_code: voidAuth.void_reason_code,
            void_reason_note: voidAuth.void_reason_note || null,
            supervisor_pin: voidAuth.supervisor_pin || null,
          }
        : {}),
      items: cart.value.map((line) => ({
        product_variant_unit_id: line.product_variant_unit_id,
        quantity: line.quantity,
        unit_price: line.unit_price,
        discount_type: line.discount_type,
        discount_value: line.discount_value,
        notes: line.notes.trim() || null,
        course_number: line.course_number ?? 1,
        is_held_for_kitchen: Boolean(line.is_held_for_kitchen ?? false),
        send_to_kitchen: line.send_to_kitchen !== false,
        modifiers: (line.modifiers ?? []).map((m) => ({
          modifier_option_id: m.modifier_option_id,
          quantity: m.quantity,
        })),
        ...(buildLineBundleSelectionsPayload(line).length > 0
          ? { bundle_selections: buildLineBundleSelectionsPayload(line) }
          : {}),
      })),
    })
    voidSentItemDialogOpen.value = false
    toast.success(res.message || `Open Bill Meja ${selectedTable.value.code} tersimpan.`)
    selectedTable.value = null
    activeTableOpenTx.value = null
    channelOrderRef.value = ''
    manualPriceListId.value = undefined
    clearCart()
    triggerPaymentSuccessConfetti()
    await loadHeld({ silent: true })
  } catch (err) {
    const msg = extractApiError(err, 'Gagal menyimpan Open Bill meja.')
    if (voidSentItemDialogOpen.value) {
      voidSentItemError.value = msg
    } else {
      toast.error(msg)
    }
  } finally {
    savingTableOrder.value = false
  }
}

async function handleSaveTableOrder() {
  if (!selectedTable.value || cart.value.length === 0 || savingTableOrder.value) return
  const reduced = detectReducedSentItems()
  if (reduced.length > 0) {
    voidSentItemsSummary.value = reduced
    voidSentItemError.value = ''
    voidSentItemDialogOpen.value = true
    return
  }
  await submitSaveTableOrder()
}

// Modifier Dialog state (lazy-loaded extension for F&B / Laundry)
const modifierDialogOpen = ref(false)
const modifierDialogItem = ref<PosCatalogItem | null>(null)
const modifierDialogInitialModifiers = ref<SelectedCartModifier[]>([])
const modifierDialogInitialNotes = ref('')
const modifierDialogInitialQty = ref(1)
const modifierDialogEditingKey = ref<string | null>(null)

// Bundle Combo Picker Dialog state (Fase 4 — Lintas Industri)
const bundleDialogOpen = ref(false)
const bundleDialogItem = ref<PosCatalogItem | null>(null)
const bundleDialogInitialSelections = ref<SelectedBundleComponent[]>([])
const bundleDialogInitialNotes = ref('')
const bundleDialogInitialQty = ref(1)
const bundleDialogEditingKey = ref<string | null>(null)

function buildLineBundleSelectionsPayload(line: CartLine) {
  return (line.bundle_selections ?? [])
    .filter((s) => s.product_bundle_group_id !== null && s.product_bundle_item_id > 0)
    .map((s) => ({
      product_bundle_group_id: s.product_bundle_group_id!,
      product_bundle_item_id: s.product_bundle_item_id,
    }))
}

function handleSelectCatalogItem(item: PosCatalogItem) {
  if (item.is_sold_out) {
    toast.warning(`Menu "${item.product_name}" sedang ditandai Habis Hari Ini (86).`)
    return
  }
  if (item.bundle && item.bundle.bundle_type === 'configurable') {
    bundleDialogItem.value = item
    bundleDialogInitialSelections.value = []
    bundleDialogInitialNotes.value = ''
    bundleDialogInitialQty.value = 1
    bundleDialogEditingKey.value = null
    bundleDialogOpen.value = true
    return
  }
  if (item.modifier_groups && item.modifier_groups.length > 0) {
    modifierDialogItem.value = item
    modifierDialogInitialModifiers.value = []
    modifierDialogInitialNotes.value = ''
    modifierDialogInitialQty.value = 1
    modifierDialogEditingKey.value = null
    modifierDialogOpen.value = true
    return
  }
  addToCart(item)
}

function handleEditLineBundle(line: CartLine) {
  const catalogItem = catalog.value.find((c) => c.product_variant_id === line.product_variant_id)
  if (!catalogItem?.bundle || catalogItem.bundle.bundle_type !== 'configurable') return
  bundleDialogItem.value = catalogItem
  bundleDialogInitialSelections.value = line.bundle_selections ?? []
  bundleDialogInitialNotes.value = line.notes ?? ''
  bundleDialogInitialQty.value = line.quantity
  bundleDialogEditingKey.value = line.key
  bundleDialogOpen.value = true
}

function handleBundleConfirmed(payload: {
  item: PosCatalogItem
  selections: SelectedBundleComponent[]
  unitPrice: number
  notes: string
  quantity: number
  editingLineKey: string | null
}) {
  if (payload.editingLineKey) {
    updateLineBundle(
      payload.editingLineKey,
      payload.selections,
      payload.unitPrice,
      payload.notes,
      payload.quantity,
    )
    return
  }
  addToCart(payload.item, undefined, {
    bundleSelections: payload.selections,
    bundleUnitPrice: payload.unitPrice,
    notes: payload.notes,
    quantity: payload.quantity,
  })
}

function handleEditLineModifiers(line: CartLine) {
  const catalogItem = catalog.value.find((c) => c.product_variant_id === line.product_variant_id)
  if (!catalogItem || !catalogItem.modifier_groups?.length) return
  modifierDialogItem.value = catalogItem
  modifierDialogInitialModifiers.value = line.modifiers ?? []
  modifierDialogInitialNotes.value = line.notes ?? ''
  modifierDialogInitialQty.value = line.quantity
  modifierDialogEditingKey.value = line.key
  modifierDialogOpen.value = true
}

function handleModifierConfirmed(payload: {
  item: PosCatalogItem
  modifiers: SelectedCartModifier[]
  notes: string
  quantity: number
  editingLineKey: string | null
}) {
  if (payload.editingLineKey) {
    updateLineModifiers(payload.editingLineKey, payload.modifiers, payload.notes, payload.quantity)
    return
  }
  addToCart(payload.item, undefined, {
    modifiers: payload.modifiers,
    notes: payload.notes,
    quantity: payload.quantity,
  })
}

// Cart composable
const {
  cart,
  orderDiscountId,
  orderDiscountType,
  orderDiscountValue,
  voucherCode,
  serverPricingPreview,
  showOrderDiscount,
  showOrderNotes,
  orderNotes,
  resumingHeldId,
  checkoutIdempotencyKey,
  cartQtyByVariant,
  cartBaseQtyByVariant,
  overStockLineCount,
  totalCartQty,
  cartTotals,
  getLineAvailableStock,
  isLineOverStock,
  lineDiscountAmount,
  lineNetTotal,
  flushPendingPriceResolutions,
  repriceAllCartLines,
  clearAllPriceResolveTimers,
  addToCart,
  updateLineModifiers,
  updateLineBundle,
  changeLineUnit,
  adjustQty,
  updateLineQty,
  toggleLineDiscount,
  updateLineDiscountType,
  updateLineDiscountValue,
  selectLineDiscountPreset,
  toggleLineNotes,
  updateLineNotes,
  removeLine,
  clearCart,
  loadCartFromHeldTransaction,
} = usePosCart({
  selectedBranchId,
  catalog,
  allowDecimalQty,
  orderType,
  serviceChargeEnabled,
  serviceChargeRate,
  activePriceListId,
  onResetCustomer: () => {
    selectedCustomerId.value = null
    selectedCustomer.value = null
  },
})

const mobileCartOpen = ref(false)

// Dialogs
const openShiftDialog = ref(false)
const closeShiftDialog = ref(false)
const cashMovementDialog = ref(false)
const shiftTransactionsSheet = ref(false)
const quickCustomerDialog = ref(false)
const quick86Dialog = ref(false)
const heldDialog = ref(false)

function handleQuick86Toggled(payload: { product_variant_id: number; is_sold_out: boolean }) {
  const target = catalog.value.find((item) => item.product_variant_id === payload.product_variant_id)
  if (target) {
    target.is_sold_out = payload.is_sold_out
  }
}
const shortcutDialog = ref(false)
const clearCartDialog = ref(false)
const leavePosDialog = ref(false)
const pendingLeavePath = ref<string | null>(null)
const allowLeavePos = ref(false)
const switchBranchDialog = ref(false)
const pendingBranchId = ref<number | null>(null)
const deleteHeldDialog = ref(false)
const pendingDeleteHeldTx = ref<SalesTransaction | null>(null)
const holdLabelDialog = ref(false)
const holdLabelInput = ref('')
const holdSubmitting = ref(false)

const checkoutDialog = ref(false)
const openingCheckout = ref(false)
const checkoutSubmitting = ref(false)
const checkoutError = ref('')

const receiptDialog = ref(false)
const receiptIsReprint = ref(false)
const lastTransaction = ref<SalesTransaction | null>(null)
const printerSettingsDialog = ref(false)
const resolvedPrintTemplates = ref<Record<string, ResolvedPrintTemplate>>({})

const {
  shouldAutoPrintReceipt,
  shouldAutoPrintKot,
  printTransaction,
  printKitchenTicket,
} = usePrintEngine()

const resolvedReceiptTemplate = computed<ResolvedPrintTemplate | null>(
  () => resolvedPrintTemplates.value.pos_receipt ?? null,
)
const resolvedKotTemplate = computed<ResolvedPrintTemplate | null>(
  () => resolvedPrintTemplates.value.pos_kot ?? null,
)
const isAutoPrintActive = computed(() =>
  shouldAutoPrintReceipt(resolvedReceiptTemplate.value),
)

async function loadBranchPrintTemplates(branchId: number | null) {
  if (!branchId) {
    resolvedPrintTemplates.value = {}
    return
  }
  try {
    resolvedPrintTemplates.value = await printTemplateService.resolveBatch({
      document_types: ['pos_receipt', 'pos_prebill', 'pos_kot', 'pos_invoice'],
      branch_id: branchId,
    })
  } catch {
    // Non-blocking: falls back safely to local defaults
  }
}

async function handleReprintLastTransaction() {
  if (!lastTransaction.value) return
  if (isAutoPrintActive.value) {
    toast.info(`Mencetak ulang ${lastTransaction.value.transaction_number}...`)
    await printTransaction(lastTransaction.value, resolvedReceiptTemplate.value, {
      isReprint: true,
    })
  } else {
    receiptIsReprint.value = true
    receiptDialog.value = true
  }
}

// Fullscreen, online/offline, visibility & keyboard shortcuts
const { isFullscreen, isOffline, toggleFullscreen } = usePosShortcuts({
  isAnyModalOpen: () =>
    isPosLocked.value ||
    modifierDialogOpen.value ||
    tableSelectorOpen.value ||
    pinSettingsDialog.value ||
    checkoutDialog.value ||
    holdLabelDialog.value ||
    heldDialog.value ||
    shortcutDialog.value ||
    clearCartDialog.value ||
    leavePosDialog.value ||
    switchBranchDialog.value ||
    deleteHeldDialog.value ||
    cashMovementDialog.value ||
    shiftTransactionsSheet.value ||
    quickCustomerDialog.value ||
    openShiftDialog.value ||
    closeShiftDialog.value ||
    receiptDialog.value,
  isShortcutOpen: () => shortcutDialog.value,
  toggleShortcut: () => {
    shortcutDialog.value = !shortcutDialog.value
  },
  isMobileCartOpen: () => mobileCartOpen.value,
  closeMobileCart: () => {
    mobileCartOpen.value = false
  },
  isCheckoutOpen: () => checkoutDialog.value,
  hasCartItems: () => cart.value.length > 0,
  onFocusSearch: () => catalogPanelRef.value?.focusSearch(),
  onOpenCheckout: () => openCheckout(),
  onOpenHold: () => {
    holdLabelDialog.value = true
  },
  onOpenHeldList: () => {
    heldDialog.value = true
  },
  onSubmitCheckout: () => checkoutDialogRef.value?.submitIfReady(),
  onSyncStocks: () => {
    void syncCatalogOrStocks()
  },
  onBarcodeScanned: (code: string) => {
    void handleGlobalBarcodeScan(code)
  },
  onLockPos: () => {
    if (posPinEnabled.value) {
      lockPosNow('manual')
    }
  },
})

onBeforeRouteLeave((to) => {
  if (cart.value.length === 0 || allowLeavePos.value || to.name === 'login') {
    return true
  }
  pendingLeavePath.value = to.fullPath
  leavePosDialog.value = true
  return false
})

function confirmLeavePos() {
  const target = pendingLeavePath.value
  leavePosDialog.value = false
  pendingLeavePath.value = null
  if (!target) return
  allowLeavePos.value = true
  void router.push(target)
}

function cancelLeavePos() {
  leavePosDialog.value = false
  pendingLeavePath.value = null
}

function playScanBeep(kind: 'ok' | 'error') {
  if (typeof window === 'undefined') return
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = kind === 'ok' ? 'sine' : 'triangle'
    osc.frequency.value = kind === 'ok' ? 1046 : 320
    gain.gain.value = 0.08
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + (kind === 'ok' ? 0.08 : 0.18))
    osc.onended = () => void ctx.close()
  } catch {
    // ignore audio errors
  }
}

// Branch switching with safety confirmation
function handleSelectBranch(nextId: number | null) {
  if (nextId === selectedBranchId.value) return
  if (cart.value.length > 0 && nextId !== null) {
    pendingBranchId.value = nextId
    switchBranchDialog.value = true
    return
  }
  selectedBranchId.value = nextId
}

const pendingBranchName = computed(() => {
  if (!pendingBranchId.value) return ''
  return branches.value.find((b) => b.id === pendingBranchId.value)?.name ?? ''
})

function confirmSwitchBranch() {
  if (pendingBranchId.value !== null) {
    selectedBranchId.value = pendingBranchId.value
  }
  pendingBranchId.value = null
  switchBranchDialog.value = false
}

function cancelSwitchBranch() {
  pendingBranchId.value = null
  switchBranchDialog.value = false
}

// Customer lookup
const selectedCustomerLabel = computed(() => {
  if (!selectedCustomerId.value) return 'Pelanggan Umum (Walk-in)'
  const found =
    selectedCustomer.value && selectedCustomer.value.id === selectedCustomerId.value
      ? selectedCustomer.value
      : customers.value.find((c) => c.id === selectedCustomerId.value)
  if (!found) return 'Pelanggan Umum (Walk-in)'
  return found.phone ? `${found.name} (${found.phone})` : found.name
})

// Customer Facing Display (Mode Dual Screen + Tablet Terpisah)
const customerDisplayDialog = ref(false)
const livePaymentPreview = ref<CheckoutPaymentPreview | null>(null)
const cfdDisplayConfig = computed(() => {
  const cfg = selectedBranchId.value
    ? branchPosConfigs.value[selectedBranchId.value] ?? fallbackPosConfig.value
    : fallbackPosConfig.value
  return (cfg as { customer_display?: Record<string, unknown> } | null)?.customer_display ?? null
})
const cfdOutletInfo = computed(() => ({
  merchant_name: merchantStore.merchant?.name || 'Jeevan POS',
  branch_name:
    branches.value.find((b) => b.id === selectedBranchId.value)?.name ||
    currentPosDevice.value?.branch_name ||
    '',
  logo_url: merchantStore.merchant?.logo || null,
  device_name: currentPosDevice.value?.name ?? null,
}))
const isPosDeviceRegisteredRef = computed(() => Boolean(currentPosDevice.value?.is_registered))

const {
  displayStatus: customerDisplayStatus,
  loadingStatus: loadingCustomerDisplayStatus,
  refreshStatus: refreshCustomerDisplayStatus,
  publishCompleted: publishCustomerDisplayCompleted,
  openLocalDisplayWindow: openLocalCustomerDisplay,
} = useCustomerDisplayPublisher({
  cart,
  cartTotals,
  totalCartQty,
  orderType,
  voucherCode,
  selectedTableLabel,
  selectedCustomerLabel,
  checkoutDialogOpen: checkoutDialog,
  paymentPreview: livePaymentPreview,
  displayConfig: cfdDisplayConfig,
  outletInfo: cfdOutletInfo,
  lineDiscountAmount,
  lineNetTotal,
  isPosDeviceRegistered: isPosDeviceRegisteredRef,
})

const showWalkInOption = computed(() => {
  const q = customerSearchQuery.value.trim().toLowerCase()
  if (!q) return true
  return 'pelanggan umum (walk-in)'.includes(q)
})

let customerSearchTimer: ReturnType<typeof setTimeout> | null = null
let customerSearchSeq = 0
let customerAbortController: AbortController | null = null

async function fetchCustomers(query = '') {
  const seq = ++customerSearchSeq
  customerAbortController?.abort()
  customerAbortController = new AbortController()
  loadingCustomers.value = true
  try {
    const res = await salesService.searchPosCustomers(
      {
        search: query.trim() || undefined,
        limit: 30,
      },
      customerAbortController.signal,
    )
    if (seq === customerSearchSeq) {
      customers.value = res
    }
  } catch (err) {
    if (!axios.isCancel(err)) {
      // ignore transient search errors
    }
  } finally {
    if (seq === customerSearchSeq) {
      loadingCustomers.value = false
    }
  }
}

function selectCustomer(customer: PosCustomerOption | null) {
  selectedCustomerId.value = customer ? customer.id : null
  selectedCustomer.value = customer
  customerPopoverOpen.value = false
}

function handleCustomerCreated(customer: PosCustomerOption) {
  customers.value = [customer, ...customers.value.filter((c) => c.id !== customer.id)]
  selectedCustomerId.value = customer.id
  selectedCustomer.value = customer
}

// API loaders
let skipNextBranchWatch = false
let skipNextCategoryWatch = false
let catalogRequestSeq = 0
let shiftRequestSeq = 0
let heldRequestSeq = 0

async function loadOptions() {
  loadingOptions.value = true
  errorMessage.value = ''
  try {
    const opts = await salesService.getPosOptions()
    branches.value = opts.branches
    categories.value = opts.categories
    customers.value = opts.customers
    paymentMethods.value = opts.payment_methods
    priceLists.value = opts.price_lists ?? []
    branchPosConfigs.value = opts.branch_pos_configs ?? {}
    fallbackPosConfig.value = opts.pos_config ?? null
    if (opts.current_device) {
      currentPosDevice.value = opts.current_device
      authStore.setPosDevice(opts.current_device)
    }

    if (currentPosDevice.value?.is_registered && currentPosDevice.value.branch_id) {
      skipNextBranchWatch = true
      selectedBranchId.value = currentPosDevice.value.branch_id
    } else if (!selectedBranchId.value && opts.branches.length > 0) {
      skipNextBranchWatch = true
      selectedBranchId.value = opts.branches[0]!.id
    }

    if (typeof window !== 'undefined' && !window.localStorage.getItem('jeevan_pos_view_mode')) {
      catalogViewMode.value = defaultUiMode.value
    }
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Gagal memuat opsi POS.')
  } finally {
    loadingOptions.value = false
  }
}

const CART_DRAFT_TTL_MS = 24 * 60 * 60 * 1000 // 24 jam
let cartDraftSaveTimer: ReturnType<typeof setTimeout> | null = null
let restoringCartDraft = false

function getCartDraftKey(branchId: number | null = selectedBranchId.value): string | null {
  const merchantId = merchantStore.merchant?.id
  const userId = authStore.user?.id
  if (!merchantId || !userId || !branchId) return null
  return `jeevan_pos_cart_draft:m${merchantId}:u${userId}:b${branchId}`
}

function clearCartDraftStorage(branchId: number | null = selectedBranchId.value) {
  if (typeof window === 'undefined') return
  const key = getCartDraftKey(branchId)
  if (key) {
    window.localStorage.removeItem(key)
  }
}

function persistCartDraftNow() {
  if (typeof window === 'undefined' || restoringCartDraft) return
  const key = getCartDraftKey()
  if (!key) return

  if (cart.value.length === 0) {
    window.localStorage.removeItem(key)
    return
  }

  try {
    window.localStorage.setItem(
      key,
      JSON.stringify({
        cart: cart.value,
        orderDiscountType: orderDiscountType.value,
        orderDiscountValue: orderDiscountValue.value,
        voucherCode: voucherCode.value,
        orderNotes: orderNotes.value,
        resumingHeldId: resumingHeldId.value,
        selectedCustomer: selectedCustomer.value,
        savedAt: Date.now(),
      }),
    )
  } catch {
    // ignore storage quota errors
  }
}

function restoreCartDraftForBranch(branchId: number | null) {
  if (typeof window === 'undefined' || !branchId) return
  const key = getCartDraftKey(branchId)
  if (!key) return

  const raw = window.localStorage.getItem(key)
  if (!raw) return

  try {
    const parsed = JSON.parse(raw) as {
      cart?: typeof cart.value
      orderDiscountType?: typeof orderDiscountType.value
      orderDiscountValue?: number
      voucherCode?: string
      orderNotes?: string
      resumingHeldId?: number | null
      selectedCustomer?: PosCustomerOption | null
      savedAt?: number
    }

    if (!parsed.savedAt || Date.now() - parsed.savedAt > CART_DRAFT_TTL_MS || !Array.isArray(parsed.cart) || parsed.cart.length === 0) {
      window.localStorage.removeItem(key)
      return
    }

    restoringCartDraft = true
    cart.value = parsed.cart.map((line) => ({
      ...line,
      modifiers: Array.isArray(line.modifiers) ? line.modifiers : [],
      modifiers_total: Number(line.modifiers_total ?? 0),
      notes: typeof line.notes === 'string' ? line.notes : '',
      show_notes: Boolean(line.notes && line.notes.trim().length > 0),
    }))
    orderDiscountType.value = parsed.orderDiscountType ?? 'none'
    orderDiscountValue.value = Number(parsed.orderDiscountValue ?? 0)
    voucherCode.value = typeof parsed.voucherCode === 'string' ? parsed.voucherCode : ''
    showOrderDiscount.value = orderDiscountType.value !== 'none' && orderDiscountValue.value > 0
    orderNotes.value = typeof parsed.orderNotes === 'string' ? parsed.orderNotes : ''
    showOrderNotes.value = orderNotes.value.trim().length > 0
    resumingHeldId.value = parsed.resumingHeldId ?? null

    if (parsed.selectedCustomer && typeof parsed.selectedCustomer.id === 'number') {
      selectedCustomerId.value = parsed.selectedCustomer.id
      selectedCustomer.value = parsed.selectedCustomer
    }

    const restoredQty = parsed.cart.reduce((sum, l) => sum + Number(l.quantity || 0), 0)
    toast.info(`Draft keranjang sebelumnya (${restoredQty} item) dipulihkan.`)
  } catch {
    window.localStorage.removeItem(key)
  } finally {
    restoringCartDraft = false
  }
}

async function initializePos() {
  posInitialized.value = true
  loadingOptions.value = true
  loadingCatalog.value = true
  loadingShift.value = true
  loadingHeld.value = true
  await loadOptions()
  if (isPosDeviceBlocked.value) {
    loadingCatalog.value = false
    loadingShift.value = false
    loadingHeld.value = false
    return
  }
  if (selectedBranchId.value) {
    restoreCartDraftForBranch(selectedBranchId.value)
    await loadBranchState()
    if (cart.value.length > 0) {
      void syncVisibleStocks({ force: true })
      void evaluateServerPricingNow()
    }
  } else {
    loadingCatalog.value = false
    loadingShift.value = false
    loadingHeld.value = false
  }
}

async function loadBranchState(options?: { silentShift?: boolean; silentHeld?: boolean }) {
  if (!selectedBranchId.value) {
    loadingCatalog.value = false
    loadingShift.value = false
    loadingHeld.value = false
    return
  }
  await Promise.all([
    loadActiveShift({ silent: options?.silentShift }),
    loadCatalog(),
    loadHeld({ silent: options?.silentHeld }),
    loadBranchPrintTemplates(selectedBranchId.value),
  ])
}

function handleRetry() {
  if (!selectedBranchId.value || branches.value.length === 0) {
    void initializePos()
    return
  }
  void loadBranchState()
}

let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null
let stockPollTimer: ReturnType<typeof setInterval> | null = null
let catalogRefreshTimer: ReturnType<typeof setInterval> | null = null
let lastCatalogLoadedAt = 0
let skipNextSearchWatch = false
let catalogAbortController: AbortController | null = null

async function loadCatalog(options?: { autoAddExactMatch?: boolean; silent?: boolean; append?: boolean }) {
  if (!selectedBranchId.value) {
    loadingCatalog.value = false
    return
  }
  if (options?.silent && (isPosLocked.value || loadingCatalog.value || loadingMoreCatalog.value || checkoutDialog.value || document.hidden)) return

  const isAppend = Boolean(options?.append)
  const targetPage = isAppend ? catalogMeta.value.current_page + 1 : 1
  const seq = ++catalogRequestSeq

  if (!isAppend) {
    catalogAbortController?.abort()
    catalogAbortController = new AbortController()
  }
  const signal = !isAppend ? catalogAbortController?.signal : undefined

  if (isAppend) {
    loadingMoreCatalog.value = true
  } else if (!options?.silent) {
    loadingCatalog.value = true
    errorMessage.value = ''
  }

  const q = searchQuery.value.trim()
  const perPage = options?.silent
    ? Math.min(100, Math.max(60, catalog.value.length))
    : 60

  try {
    const res = await salesService.getPosCatalog(
      {
        branch_id: selectedBranchId.value,
        search: q || undefined,
        category_id: selectedCategoryId.value || undefined,
        price_list_id: activePriceListId.value ?? undefined,
        page: targetPage,
        per_page: perPage,
      },
      signal,
    )
    if (seq !== catalogRequestSeq) return

    selectedWarehouseName.value = res.branch?.warehouse_name ?? ''
    catalogMeta.value = res.meta

    if (isAppend) {
      const existingIds = new Set(catalog.value.map((i) => i.product_variant_id))
      const appended = res.data.filter((i) => !existingIds.has(i.product_variant_id))
      catalog.value = [...catalog.value, ...appended]
    } else {
      catalog.value = res.data
      lastCatalogLoadedAt = Date.now()
    }

    if (options?.autoAddExactMatch && q) {
      const lowerQ = q.toLowerCase()
      const exactBarcodeMatch = res.data
        .map((item) => ({
          item,
          unit: item.units.find((u) => u.barcode && u.barcode.toLowerCase() === lowerQ),
        }))
        .find((entry) => Boolean(entry.unit))

      if (exactBarcodeMatch?.unit) {
        addToCart(exactBarcodeMatch.item, exactBarcodeMatch.unit.product_variant_unit_id)
        toast.success(`${exactBarcodeMatch.item.product_name} ditambahkan ke keranjang`)
        skipNextSearchWatch = true
        searchQuery.value = ''
        await loadCatalog()
      } else if (res.data.length === 1 && res.data[0]!.sku?.toLowerCase() === lowerQ) {
        const item = res.data[0]!
        const unit = item.units[0]
        if (unit) {
          addToCart(item, unit.product_variant_unit_id)
          toast.success(`${item.product_name} ditambahkan ke keranjang`)
          skipNextSearchWatch = true
          searchQuery.value = ''
          await loadCatalog()
        }
      }
    }
  } catch (err) {
    if (axios.isCancel(err)) return
    if (seq === catalogRequestSeq && !options?.silent) {
      errorMessage.value = extractApiError(err, 'Gagal memuat katalog produk POS.')
    }
  } finally {
    if (seq === catalogRequestSeq) {
      if (isAppend) {
        loadingMoreCatalog.value = false
      } else if (!options?.silent) {
        loadingCatalog.value = false
      }
    }
  }
}

let syncingStocks = false

async function syncVisibleStocks(options?: { force?: boolean }) {
  if (
    !selectedBranchId.value ||
    isOffline.value ||
    isPosLocked.value ||
    syncingStocks ||
    loadingCatalog.value ||
    (!options?.force && (checkoutDialog.value || document.hidden))
  ) {
    return
  }

  const variantIdSet = new Set<number>()
  for (const item of catalog.value) variantIdSet.add(item.product_variant_id)
  for (const line of cart.value) variantIdSet.add(line.product_variant_id)

  const variantIds = Array.from(variantIdSet).slice(0, 200)
  if (variantIds.length === 0) return

  const targetBranchId = selectedBranchId.value
  syncingStocks = true
  try {
    const stocks = await salesService.getPosStocks({
      branch_id: targetBranchId,
      variant_ids: variantIds,
    })
    if (selectedBranchId.value !== targetBranchId) return

    for (const item of catalog.value) {
      const next = stocks[String(item.product_variant_id)]
      if (next !== undefined) {
        if (item.has_recipe) {
          item.available_stock = next
        } else {
          item.on_hand_stock = next
        }
      }
    }
    for (const line of cart.value) {
      const next = stocks[String(line.product_variant_id)]
      if (next !== undefined) {
        if (line.has_recipe) {
          line.recipe_available_stock = next
        } else {
          line.on_hand_stock = next
        }
      }
    }
  } catch {
    // ignore silent stock sync errors
  } finally {
    syncingStocks = false
  }
}

async function syncCatalogOrStocks() {
  if (!selectedBranchId.value || isOffline.value || loadingCatalog.value || checkoutDialog.value || document.hidden) {
    return
  }

  const isStaleCatalog = Date.now() - lastCatalogLoadedAt >= 120_000
  const isDefaultCatalogView = !searchQuery.value.trim() && catalogMeta.value.current_page === 1

  if (isStaleCatalog && isDefaultCatalogView) {
    await loadCatalog({ silent: true })
    return
  }

  await syncVisibleStocks()
}

async function loadActiveShift(options?: { silent?: boolean }) {
  if (!selectedBranchId.value) {
    loadingShift.value = false
    return
  }
  const seq = ++shiftRequestSeq
  if (!options?.silent) {
    loadingShift.value = true
  }
  try {
    const res = await salesService.getActiveShift(selectedBranchId.value)
    if (seq === shiftRequestSeq) {
      activeShift.value = res.data
      activeShiftSummary.value = res.summary
      lastClosedShift.value = res.data ? null : (res.last_closed_shift ?? null)
    }
  } catch {
    if (seq === shiftRequestSeq) {
      activeShift.value = null
      activeShiftSummary.value = null
      lastClosedShift.value = null
    }
  } finally {
    if (seq === shiftRequestSeq && !options?.silent) {
      loadingShift.value = false
    }
  }
}

async function loadHeld(options?: { silent?: boolean }) {
  if (!selectedBranchId.value) {
    loadingHeld.value = false
    return
  }
  const seq = ++heldRequestSeq
  if (!options?.silent) {
    loadingHeld.value = true
  }
  try {
    const res = await salesService.listHeldTransactions(selectedBranchId.value)
    if (seq === heldRequestSeq) {
      heldTransactions.value = res
    }
  } catch {
    if (seq === heldRequestSeq) {
      heldTransactions.value = []
    }
  } finally {
    if (seq === heldRequestSeq && !options?.silent) {
      loadingHeld.value = false
    }
  }
}

async function lookupAndAddExactBarcode(code: string): Promise<boolean> {
  if (!selectedBranchId.value) return false
  const q = code.trim()
  if (!q) return false

  try {
    const res = await salesService.getPosCatalog({
      branch_id: selectedBranchId.value,
      barcode: q,
      per_page: 5,
    })
    const lowerQ = q.toLowerCase()
    const exactBarcodeMatch = res.data
      .map((item) => ({
        item,
        unit: item.units.find((u) => u.barcode && u.barcode.toLowerCase() === lowerQ),
      }))
      .find((entry) => Boolean(entry.unit))

    if (exactBarcodeMatch?.unit) {
      catalogAbortController?.abort()
      addToCart(exactBarcodeMatch.item, exactBarcodeMatch.unit.product_variant_unit_id)
      playScanBeep('ok')
      toast.success(`${exactBarcodeMatch.item.product_name} ditambahkan ke keranjang`)
      return true
    }

    if (res.data.length === 1 && res.data[0]!.sku?.toLowerCase() === lowerQ) {
      const item = res.data[0]!
      const unit = item.units[0]
      if (unit) {
        catalogAbortController?.abort()
        addToCart(item, unit.product_variant_unit_id)
        playScanBeep('ok')
        toast.success(`${item.product_name} ditambahkan ke keranjang`)
        return true
      }
    }
  } catch {
    // ignore and let caller handle fallback
  }

  return false
}

async function handleGlobalBarcodeScan(code: string) {
  const added = await lookupAndAddExactBarcode(code)
  if (!added) {
    playScanBeep('error')
    toast.warning(`Barcode "${code}" tidak ditemukan pada cabang ini.`)
  }
}

async function handleSearchEnter() {
  if (searchDebounceTimer) {
    clearTimeout(searchDebounceTimer)
    searchDebounceTimer = null
  }

  const q = searchQuery.value.trim()
  if (!q || !selectedBranchId.value) {
    void loadCatalog()
    return
  }

  // Fast-path: cek exact barcode / SKU dengan query ringan (per_page: 5) tanpa mereset daftar katalog utama.
  const added = await lookupAndAddExactBarcode(q)
  if (added) {
    skipNextSearchWatch = true
    searchQuery.value = ''
    return
  }

  void loadCatalog()
}

function clearSearch() {
  if (searchDebounceTimer) {
    clearTimeout(searchDebounceTimer)
    searchDebounceTimer = null
  }
  if (searchQuery.value !== '') {
    skipNextSearchWatch = true
    searchQuery.value = ''
  }
  loadCatalog()
}

function resetCatalogFilters() {
  if (searchDebounceTimer) {
    clearTimeout(searchDebounceTimer)
    searchDebounceTimer = null
  }
  onlyInStock.value = false
  const hadSearch = searchQuery.value !== ''
  const hadCategory = selectedCategoryId.value !== null
  if (hadSearch) {
    skipNextSearchWatch = true
    searchQuery.value = ''
  }
  if (hadCategory) {
    selectedCategoryId.value = null
  } else {
    void loadCatalog()
  }
}

function triggerPaymentSuccessConfetti() {
  if (typeof window === 'undefined') return
  const baseOptions = {
    zIndex: 9999,
    disableForReducedMotion: true,
  }
  void confetti({
    ...baseOptions,
    particleCount: 70,
    spread: 70,
    origin: { y: 0.6 },
  })
  setTimeout(() => {
    void confetti({
      ...baseOptions,
      particleCount: 40,
      angle: 60,
      spread: 55,
      origin: { x: 0.15, y: 0.65 },
    })
    void confetti({
      ...baseOptions,
      particleCount: 40,
      angle: 120,
      spread: 55,
      origin: { x: 0.85, y: 0.65 },
    })
  }, 140)
}

// Checkout & Hold Bill
async function openCheckout() {
  if (openingCheckout.value || cart.value.length === 0) return
  if (loadingOptions.value || loadingShift.value) {
    toast.info('Sedang memeriksa status shift kasir, tunggu sebentar...')
    return
  }
  if (!activeShift.value) {
    toast.warning('Silakan buka shift kasir terlebih dahulu sebelum melakukan pembayaran.')
    openShiftDialog.value = true
    return
  }
  if (
    posCapabilities.value.table_management &&
    orderType.value === 'dine_in' &&
    paymentFlow.value === 'pay_later' &&
    !selectedTable.value &&
    !resumingHeldId.value
  ) {
    toast.warning('Cabang ini menggunakan alur Bayar di Akhir. Pilih meja terlebih dahulu untuk Dine-in.')
    tableSelectorOpen.value = true
    return
  }
  openingCheckout.value = true
  try {
    await flushPendingPriceResolutions()
    const currentSignature = buildPricingSignature()
    if (serverPricingPreview.value !== null && lastEvaluatedPricingSignature === currentSignature) {
      // Pricing server sudah sinkron dengan keranjang saat ini — langsung buka dialog (0ms).
    } else if (pricingEvalInFlight && pricingEvalInFlightSignature === currentSignature) {
      await pricingEvalInFlight
    } else {
      await evaluateServerPricingNow()
    }
    if (!checkoutIdempotencyKey.value) {
      checkoutIdempotencyKey.value = createIdempotencyKey()
    }
    mobileCartOpen.value = false
    checkoutError.value = ''
    checkoutDialog.value = true
  } finally {
    openingCheckout.value = false
  }
}

function handleShiftOpened(payload: { shift: CashierShift; summary: CashierShiftSummary }) {
  lastClosedShift.value = null
  if (payload.shift.branch_id !== selectedBranchId.value) {
    selectedBranchId.value = payload.shift.branch_id
  } else {
    activeShift.value = payload.shift
    activeShiftSummary.value = payload.summary
  }
  toast.success('Shift kasir berhasil dibuka!')
}

async function submitCheckout(
  paymentsPayload: SalesPaymentPayload[],
  authPayload?: CheckoutAuthorizationPayload,
) {
  if (!selectedBranchId.value || !activeShift.value) return
  checkoutSubmitting.value = true
  checkoutError.value = ''
  const idempotencyKey = checkoutIdempotencyKey.value ?? createIdempotencyKey()
  checkoutIdempotencyKey.value = idempotencyKey

  const itemsPayload = cart.value.map((line) => ({
    product_variant_unit_id: line.product_variant_unit_id,
    quantity: line.quantity,
    unit_price: line.unit_price,
    sales_discount_id: line.sales_discount_id ?? null,
    discount_type: line.discount_type,
    discount_value: line.discount_value,
    notes: line.notes.trim() || null,
    modifiers: (line.modifiers ?? []).map((m) => ({
      modifier_option_id: m.modifier_option_id,
      quantity: m.quantity,
    })),
    ...(buildLineBundleSelectionsPayload(line).length > 0
      ? { bundle_selections: buildLineBundleSelectionsPayload(line) }
      : {}),
  }))

  const tablePayload =
    orderType.value === 'dine_in' && selectedTable.value
      ? {
          dining_table_id: selectedTable.value.id,
          guest_count: selectedTable.value.guest_count ?? 1,
        }
      : {
          dining_table_id: null,
          guest_count: null,
        }

  const discountPayload = {
    order_discount_id: orderDiscountId.value,
    voucher_code: voucherCode.value.trim() ? voucherCode.value.trim().toUpperCase() : null,
    discount_type: orderDiscountType.value,
    discount_value: Number(orderDiscountValue.value || 0),
    discount_reason_code_id: authPayload?.discount_reason_code_id ?? null,
    discount_reason_note: authPayload?.discount_reason_note ?? null,
    supervisor_pin: authPayload?.supervisor_pin ?? null,
  }

  try {
    const res = resumingHeldId.value
      ? await salesService.completeHeldTransaction(
          resumingHeldId.value,
          {
            cashier_shift_id: activeShift.value.id,
            customer_id: selectedCustomerId.value,
            order_type: orderType.value,
            price_list_id: activePriceListId.value,
            sales_channel: activeSalesChannelName.value,
            channel_order_ref: orderType.value === 'delivery' ? (channelOrderRef.value.trim() || null) : null,
            ...tablePayload,
            ...discountPayload,
            notes: orderNotes.value.trim() || null,
            items: itemsPayload,
            payments: paymentsPayload,
          },
          idempotencyKey,
        )
      : await salesService.createTransaction(
          {
            branch_id: selectedBranchId.value,
            cashier_shift_id: activeShift.value.id,
            customer_id: selectedCustomerId.value,
            status: 'completed',
            order_type: orderType.value,
            price_list_id: activePriceListId.value,
            sales_channel: activeSalesChannelName.value,
            channel_order_ref: orderType.value === 'delivery' ? (channelOrderRef.value.trim() || null) : null,
            ...tablePayload,
            ...discountPayload,
            notes: orderNotes.value.trim() || null,
            items: itemsPayload,
            payments: paymentsPayload,
          },
          idempotencyKey,
        )

    const wasResumingHeld = Boolean(resumingHeldId.value)
    checkoutIdempotencyKey.value = null
    checkoutDialog.value = false
    lastTransaction.value = res.data
    publishCustomerDisplayCompleted(res.data)
    receiptIsReprint.value = false
    selectedTable.value = null
    activeTableOpenTx.value = null
    channelOrderRef.value = ''
    manualPriceListId.value = undefined
    clearCart()
    triggerPaymentSuccessConfetti()

    if (shouldAutoPrintReceipt(resolvedReceiptTemplate.value)) {
      toast.success(`${res.message || 'Transaksi berhasil!'} · Mencetak struk otomatis...`, {
        action: {
          label: 'Lihat Struk',
          onClick: () => {
            receiptIsReprint.value = true
            receiptDialog.value = true
          },
        },
      })
      void printTransaction(res.data, resolvedReceiptTemplate.value, {
        isReprint: false,
      }).then(() => {
        if (shouldAutoPrintKot(resolvedReceiptTemplate.value)) {
          void printKitchenTicket(res.data, resolvedKotTemplate.value)
        }
      })
    } else {
      receiptDialog.value = true
      toast.success(res.message || 'Transaksi berhasil diselesaikan!')
    }
    void Promise.all([
      syncVisibleStocks({ force: true }),
      loadActiveShift({ silent: true }),
      wasResumingHeld ? loadHeld({ silent: true }) : Promise.resolve(),
    ])
  } catch (err) {
    checkoutError.value = extractApiError(err, 'Checkout gagal diproses.')
  } finally {
    checkoutSubmitting.value = false
  }
}

async function submitHoldBill() {
  if (holdSubmitting.value || !selectedBranchId.value || cart.value.length === 0) return
  holdSubmitting.value = true
  try {
    const res = await salesService.createTransaction({
      branch_id: selectedBranchId.value,
      cashier_shift_id: activeShift.value?.id ?? null,
      customer_id: selectedCustomerId.value,
      status: 'held',
      order_type: orderType.value,
      price_list_id: activePriceListId.value,
      sales_channel: activeSalesChannelName.value,
      channel_order_ref: orderType.value === 'delivery' ? (channelOrderRef.value.trim() || null) : null,
      hold_label: holdLabelInput.value.trim() || 'Bill Tertahan',
      order_discount_id: orderDiscountId.value,
      discount_type: orderDiscountType.value,
      discount_value: Number(orderDiscountValue.value || 0),
      notes: orderNotes.value.trim() || null,
      items: cart.value.map((line) => ({
        product_variant_unit_id: line.product_variant_unit_id,
        quantity: line.quantity,
        unit_price: line.unit_price,
        sales_discount_id: line.sales_discount_id ?? null,
        discount_type: line.discount_type,
        discount_value: line.discount_value,
        notes: line.notes.trim() || null,
        course_number: line.course_number ?? 1,
        is_held_for_kitchen: Boolean(line.is_held_for_kitchen ?? false),
        send_to_kitchen: line.send_to_kitchen !== false,
        modifiers: (line.modifiers ?? []).map((m) => ({
          modifier_option_id: m.modifier_option_id,
          quantity: m.quantity,
        })),
        ...(buildLineBundleSelectionsPayload(line).length > 0
          ? { bundle_selections: buildLineBundleSelectionsPayload(line) }
          : {}),
      })),
    })
    holdLabelDialog.value = false
    holdLabelInput.value = ''
    channelOrderRef.value = ''
    toast.success(res.message || 'Transaksi berhasil ditahan.')
    manualPriceListId.value = undefined
    clearCart()
    triggerPaymentSuccessConfetti()
    await loadHeld()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal menahan transaksi.'))
  } finally {
    holdSubmitting.value = false
  }
}

async function resumeHeldBill(tx: SalesTransaction) {
  heldDialog.value = false

  let fullTx = tx
  if (tx.dining_table_id) {
    try {
      fullTx = await salesService.showTransaction(tx.id)
    } catch {
      fullTx = tx
    }

    selectedTable.value = fullTx.dining_table
      ? {
          id: fullTx.dining_table.id,
          branch_id: fullTx.branch_id,
          dining_area_id: null,
          area_name: null,
          code: fullTx.dining_table.code,
          name: fullTx.dining_table.name,
          capacity: fullTx.guest_count ?? 4,
          shape: 'square',
          status: 'occupied',
          active_transaction_id: fullTx.id,
          guest_count: fullTx.guest_count ?? null,
          sort_order: 0,
          is_active: true,
          active_transaction: null,
        }
      : null
    activeTableOpenTx.value = fullTx
  } else {
    selectedTable.value = null
    activeTableOpenTx.value = null
  }

  selectedCustomerId.value = fullTx.customer_id
  selectedCustomer.value = fullTx.customer ?? null
  if (fullTx.order_type) {
    orderType.value = fullTx.order_type
  }
  manualPriceListId.value = fullTx.price_list_id ?? undefined
  loadCartFromHeldTransaction(fullTx)
  toast.info(`Melanjutkan bill ${fullTx.hold_label || fullTx.transaction_number}`)
}

function requestDeleteHeldBill(tx: SalesTransaction) {
  pendingDeleteHeldTx.value = tx
  deleteHeldDialog.value = true
}

async function confirmDeleteHeldBill() {
  const tx = pendingDeleteHeldTx.value
  deleteHeldDialog.value = false
  pendingDeleteHeldTx.value = null
  if (!tx) return
  try {
    await salesService.deleteHeldTransaction(tx.id)
    if (resumingHeldId.value === tx.id) clearCart()
    toast.success('Bill tertahan berhasil dihapus.')
    await loadHeld()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal menghapus bill tertahan.'))
  }
}

// Watchers
watch(selectedBranchId, (nextBranchId, prevBranchId) => {
  if (skipNextBranchWatch) {
    skipNextBranchWatch = false
    return
  }
  if (searchDebounceTimer) {
    clearTimeout(searchDebounceTimer)
    searchDebounceTimer = null
  }
  if (cartDraftSaveTimer) {
    clearTimeout(cartDraftSaveTimer)
    cartDraftSaveTimer = null
  }
  if (prevBranchId) {
    clearCartDraftStorage(prevBranchId)
  }
  if (searchQuery.value !== '') {
    skipNextSearchWatch = true
    searchQuery.value = ''
  }
  if (selectedCategoryId.value !== null) {
    skipNextCategoryWatch = true
    selectedCategoryId.value = null
  }
  restoringCartDraft = true
  clearCart()
  restoringCartDraft = false
  selectedWarehouseName.value = ''
  activeShift.value = null
  activeShiftSummary.value = null
  heldTransactions.value = []
  restoreCartDraftForBranch(nextBranchId)
  void loadBranchState().then(() => {
    if (cart.value.length > 0) {
      void syncVisibleStocks({ force: true })
      void evaluateServerPricingNow()
    }
  })
})

watch(selectedCategoryId, () => {
  if (skipNextCategoryWatch) {
    skipNextCategoryWatch = false
    return
  }
  loadCatalog()
})

watch(customerSearchQuery, (q) => {
  if (!customerPopoverOpen.value) return
  if (customerSearchTimer) clearTimeout(customerSearchTimer)
  customerSearchTimer = setTimeout(() => {
    void fetchCustomers(q)
  }, 250)
})

watch(customerPopoverOpen, (isOpen) => {
  if (isOpen) {
    if (customers.value.length === 0 && !loadingCustomers.value) {
      void fetchCustomers(customerSearchQuery.value)
    }
    return
  }
  if (customerSearchTimer) {
    clearTimeout(customerSearchTimer)
    customerSearchTimer = null
  }
  if (customerSearchQuery.value !== '') {
    customerSearchQuery.value = ''
    void fetchCustomers('')
  }
})

watch(catalogViewMode, (mode) => {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem('jeevan_pos_view_mode', mode)
  }
})

watch(onlyInStock, (enabled) => {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem('jeevan_pos_only_in_stock', enabled ? '1' : '0')
  }
})

let pricingEvalTimer: ReturnType<typeof setTimeout> | null = null
let pricingEvalAbort: AbortController | null = null
let pricingEvalInFlight: Promise<void> | null = null
let pricingEvalInFlightSignature = ''
let lastEvaluatedPricingSignature = ''
const applyingVoucher = ref(false)
let skipNextVoucherEvalWatch = false

function buildPricingSignature(): string {
  if (!selectedBranchId.value || cart.value.length === 0) return ''
  const itemsSig = cart.value
    .map((l) => {
      const modsSig = (l.modifiers ?? []).map((m) => `${m.modifier_option_id}x${m.quantity}`).join(',')
      const bundleSig = buildLineBundleSelectionsPayload(l)
        .map((b) => `${b.product_bundle_group_id}:${b.product_bundle_item_id}`)
        .join(',')
      return `${l.product_variant_unit_id}:${l.quantity}:${l.unit_price}:${l.sales_discount_id ?? ''}:${l.discount_type}:${l.discount_value}:${modsSig}:${bundleSig}`
    })
    .join('|')
  return [
    selectedBranchId.value,
    selectedCustomerId.value ?? '',
    activePriceListId.value ?? '',
    orderType.value,
    orderDiscountId.value ?? '',
    voucherCode.value.trim().toUpperCase(),
    orderDiscountType.value,
    Number(orderDiscountValue.value || 0),
    itemsSig,
  ].join('::')
}

async function handleApplyVoucher(rawCode: string) {
  if (applyingVoucher.value) return
  const clean = rawCode.trim().toUpperCase()
  skipNextVoucherEvalWatch = true
  voucherCode.value = clean
  if (!selectedBranchId.value || cart.value.length === 0) {
    skipNextVoucherEvalWatch = false
    return
  }
  applyingVoucher.value = true
  try {
    await evaluateServerPricingNow()
  } finally {
    applyingVoucher.value = false
    skipNextVoucherEvalWatch = false
  }
}

async function loadDiscountOptions() {
  if (!selectedBranchId.value) return
  try {
    const res = await discountService.getPosOptions({
      branch_id: selectedBranchId.value,
      order_type: orderType.value,
    })
    discountPresets.value = res.discounts ?? []
    discountReasons.value = res.reasons ?? []
  } catch {
    discountPresets.value = []
    discountReasons.value = []
  }
}

async function evaluateServerPricingNow() {
  if (pricingEvalTimer) {
    clearTimeout(pricingEvalTimer)
    pricingEvalTimer = null
  }
  if (!selectedBranchId.value || cart.value.length === 0) {
    if (pricingEvalAbort) pricingEvalAbort.abort()
    pricingEvalInFlight = null
    pricingEvalInFlightSignature = ''
    lastEvaluatedPricingSignature = ''
    serverPricingPreview.value = null
    return
  }

  const signature = buildPricingSignature()
  if (pricingEvalAbort) pricingEvalAbort.abort()
  const controller = new AbortController()
  pricingEvalAbort = controller
  pricingEvalInFlightSignature = signature

  const run = (async () => {
    try {
      const evaluated = await discountService.evaluatePricing(
        {
          branch_id: selectedBranchId.value!,
          customer_id: selectedCustomerId.value,
          price_list_id: activePriceListId.value,
          order_type: orderType.value,
          order_discount_id: orderDiscountId.value,
          voucher_code: voucherCode.value.trim() ? voucherCode.value.trim().toUpperCase() : null,
          discount_type: orderDiscountType.value,
          discount_value: Number(orderDiscountValue.value || 0),
          items: cart.value.map((line) => ({
            product_variant_unit_id: line.product_variant_unit_id,
            quantity: line.quantity,
            sales_discount_id: line.sales_discount_id ?? null,
            discount_type: line.discount_type,
            discount_value: line.discount_value,
            modifiers: (line.modifiers ?? []).map((m) => ({
              modifier_option_id: m.modifier_option_id,
              quantity: m.quantity,
            })),
            ...(buildLineBundleSelectionsPayload(line).length > 0
              ? { bundle_selections: buildLineBundleSelectionsPayload(line) }
              : {}),
          })),
        },
        controller.signal,
      )
      serverPricingPreview.value = evaluated
      lastEvaluatedPricingSignature = signature
    } catch {
      // Fallback ke kalkulasi lokal pro-rata jika request dibatalkan / offline
    } finally {
      if (pricingEvalInFlight === run) {
        pricingEvalInFlight = null
        pricingEvalInFlightSignature = ''
      }
    }
  })()

  pricingEvalInFlight = run
  await run
}

function scheduleServerPricingEvaluation() {
  if (pricingEvalTimer) clearTimeout(pricingEvalTimer)
  if (!selectedBranchId.value || cart.value.length === 0) {
    if (pricingEvalAbort) pricingEvalAbort.abort()
    serverPricingPreview.value = null
    return
  }

  pricingEvalTimer = setTimeout(() => {
    void evaluateServerPricingNow()
  }, 180)
}

watch(
  () => [selectedBranchId.value, orderType.value],
  ([branchId]) => {
    if (branchId) {
      void loadDiscountOptions()
    }
  },
  { immediate: true },
)

watch(
  () => [
    selectedBranchId.value,
    orderType.value,
    activePriceListId.value,
    selectedCustomerId.value,
    orderDiscountId.value,
    orderDiscountType.value,
    orderDiscountValue.value,
    voucherCode.value,
    cart.value.map((l) => `${l.key}:${l.quantity}:${l.unit_price}:${l.sales_discount_id ?? ''}:${l.discount_type}:${l.discount_value}`).join('|'),
  ],
  () => {
    if (skipNextVoucherEvalWatch) {
      skipNextVoucherEvalWatch = false
      return
    }
    scheduleServerPricingEvaluation()
  },
)

watch(checkoutDialog, (isOpen) => {
  if (!isOpen) checkoutError.value = ''
})

watch(
  () => [
    cart.value,
    orderDiscountType.value,
    orderDiscountValue.value,
    orderNotes.value,
    resumingHeldId.value,
    selectedCustomer.value,
  ],
  () => {
    if (restoringCartDraft) return
    if (cartDraftSaveTimer) clearTimeout(cartDraftSaveTimer)
    cartDraftSaveTimer = setTimeout(() => {
      persistCartDraftNow()
    }, 250)
  },
  { deep: true },
)

watch(
  () => [cart.value.length, cartTotals.value.grandTotal, selectedCustomerId.value, orderNotes.value, resumingHeldId.value],
  () => {
    checkoutIdempotencyKey.value = null
  },
)

watch(searchQuery, () => {
  if (skipNextSearchWatch) {
    skipNextSearchWatch = false
    return
  }
  if (searchDebounceTimer) clearTimeout(searchDebounceTimer)
  searchDebounceTimer = setTimeout(() => {
    loadCatalog()
  }, 300)
})

onMounted(async () => {
  loadingStore.hide()
  window.addEventListener('jeevan:pos-device-blocked', handlePosDeviceBlockedEvent)
  if (!posPinEnabled.value) {
    await initializePos()
    void refreshCustomerDisplayStatus()
  }

  // Silent auto-refresh stok ringan tiap 30 detik agar angka stok antar-kasir tetap sinkron tanpa reload katalog penuh
  stockPollTimer = setInterval(() => {
    if (!isPosDeviceBlocked.value) {
      void syncVisibleStocks()
    }
  }, 30000)

  // Silent auto-sync katalog tiap 3 menit (saat idle di halaman 1 tanpa pencarian) agar produk baru di cabang otomatis muncul
  catalogRefreshTimer = setInterval(() => {
    if (!isPosDeviceBlocked.value && !isOffline.value && !document.hidden && !searchQuery.value.trim() && catalogMeta.value.current_page === 1) {
      void loadCatalog({ silent: true })
    }
  }, 180_000)
})

onUnmounted(() => {
  window.removeEventListener('jeevan:pos-device-blocked', handlePosDeviceBlockedEvent)
  if (searchDebounceTimer) clearTimeout(searchDebounceTimer)
  if (customerSearchTimer) clearTimeout(customerSearchTimer)
  if (cartDraftSaveTimer) clearTimeout(cartDraftSaveTimer)
  if (stockPollTimer) clearInterval(stockPollTimer)
  if (catalogRefreshTimer) clearInterval(catalogRefreshTimer)
  catalogAbortController?.abort()
  customerAbortController?.abort()
  clearAllPriceResolveTimers()
})
</script>

<template>
  <div class="flex flex-col h-screen w-screen overflow-hidden bg-muted/30" :inert="isPosLocked">
    <!-- Dedicated Full-Width POS Top Bar -->
    <PosTopBar
      :merchant-name="merchantStore.merchant?.name"
      :merchant-logo="merchantStore.merchant?.logo"
      :branches="branches"
      :selected-branch-id="selectedBranchId"
      :loading-options="loadingOptions"
      :loading-shift="loadingShift"
      :loading-held="loadingHeld"
      :held-count="heldTransactions.length"
      :active-shift="activeShift"
      :active-shift-summary="activeShiftSummary"
      :is-dark-mode="isDarkMode"
      :is-fullscreen="isFullscreen"
      :pos-pin-enabled="posPinEnabled"
      :current-device="currentPosDevice"
      :branch-locked="isBranchLockedToDevice"
      :has-last-transaction="Boolean(lastTransaction)"
      :auto-print-active="isAutoPrintActive"
      :customer-display-paired="Boolean(customerDisplayStatus?.is_paired)"
      :user-name="currentUser?.name || 'Kasir'"
      :user-role="currentUserRole"
      :user-subtitle="currentUser?.email || currentUser?.username || '-'"
      :user-avatar="currentUser?.avatar"
      :user-initials="currentUserInitials"
      @select-branch="handleSelectBranch"
      @open-held="heldDialog = true"
      @open-shift="openShiftDialog = true"
      @open-cash-movement="cashMovementDialog = true"
      @open-shift-transactions="shiftTransactionsSheet = true"
      @open-close-shift="loadActiveShift({ silent: true }).then(() => (closeShiftDialog = true))"
      @toggle-color-mode="toggleColorMode"
      @toggle-fullscreen="toggleFullscreen"
      @lock-pos="lockPosNow('manual')"
      @open-pin-settings="pinSettingsDialog = true"
      @open-printer-settings="printerSettingsDialog = true"
      @open-customer-display="customerDisplayDialog = true"
      @reprint-last="handleReprintLastTransaction"
      @open-backoffice="router.push({ name: 'dashboard' })"
      @open-shortcuts="shortcutDialog = true"
      @logout="handleLogout"
    />

    <!-- Offline Notice Banner -->
    <div
      v-if="isOffline"
      class="flex items-center justify-between gap-2 border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-xs text-destructive shrink-0"
    >
      <div class="flex items-center gap-2 font-medium">
        <WifiOff class="h-4 w-4 shrink-0" />
        <span>Koneksi internet terputus. Periksa jaringan Anda sebelum menyelesaikan transaksi.</span>
      </div>
    </div>

    <!-- Shift Not Open Notice Banner -->
    <div
      v-if="!loadingOptions && !loadingShift && !isPosDeviceBlocked && selectedBranchId !== null && !activeShift && !errorMessage"
      class="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-800 dark:text-amber-300 shrink-0"
    >
      <div class="flex items-center gap-2">
        <AlertCircle class="h-4 w-4 shrink-0" />
        <span>Shift kasir belum dibuka pada cabang ini. Buka shift untuk mulai memproses pembayaran.</span>
      </div>
      <Button size="sm" variant="outline" class="h-7 text-xs bg-background" @click="openShiftDialog = true">
        Buka Shift Sekarang
      </Button>
    </div>

    <!-- Error Notice -->
    <div
      v-if="errorMessage"
      class="flex items-center justify-between gap-2 border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-xs text-destructive shrink-0"
    >
      <span>{{ errorMessage }}</span>
      <Button size="sm" variant="outline" class="h-7 text-xs" @click="handleRetry">Coba Lagi</Button>
    </div>

    <!-- Unregistered / Blocked POS Device Gate -->
    <PosDeviceGate
      v-if="!loadingOptions && isPosDeviceBlocked"
      :device="currentPosDevice"
      :branches="branches"
      :default-branch-id="selectedBranchId"
      @activated="handlePosDeviceActivated"
      @recheck="handlePosDeviceRecheck"
      @logout="handleLogout"
    />

    <!-- Main 2-Column Full-Screen Workspace -->
    <div v-else class="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
      <PosCatalogPanel
        ref="catalogPanelRef"
        v-model:search-query="searchQuery"
        v-model:selected-category-id="selectedCategoryId"
        v-model:only-in-stock="onlyInStock"
        v-model:catalog-view-mode="catalogViewMode"
        :categories="categories"
        :catalog="catalog"
        :catalog-meta="catalogMeta"
        :loading-options="loadingOptions"
        :loading-catalog="loadingCatalog"
        :loading-more-catalog="loadingMoreCatalog"
        :repricing-prices="repricingPrices"
        :cart-qty-by-variant="cartQtyByVariant"
        @search-enter="handleSearchEnter"
        @clear-search="clearSearch"
        @refresh="loadCatalog()"
        @load-more="loadCatalog({ append: true })"
        @reset-filters="resetCatalogFilters"
        @add-to-cart="handleSelectCatalogItem"
        @open-quick-86="quick86Dialog = true"
      />

      <PosCartSidebar
        v-model:customer-popover-open="customerPopoverOpen"
        v-model:customer-search-query="customerSearchQuery"
        v-model:order-type="orderType"
        v-model:delivery-channel-code="selectedDeliveryChannelCode"
        v-model:channel-order-ref="channelOrderRef"
        v-model:order-discount-id="orderDiscountId"
        v-model:order-discount-type="orderDiscountType"
        v-model:order-discount-value="orderDiscountValue"
        v-model:voucher-code="voucherCode"
        :applying-voucher="applyingVoucher"
        v-model:show-order-discount="showOrderDiscount"
        :discount-presets="discountPresets"
        :allow-manual-ad-hoc-discount="activeBranchDiscountPolicy.allow_manual_ad_hoc_discount"
        v-model:order-notes="orderNotes"
        v-model:show-order-notes="showOrderNotes"
        v-model:mobile-cart-open="mobileCartOpen"
        :cart="cart"
        :total-cart-qty="totalCartQty"
        :resuming-held-id="resumingHeldId"
        :cart-totals="cartTotals"
        :over-stock-line-count="overStockLineCount"
        :cart-base-qty-by-variant="cartBaseQtyByVariant"
        :customers="customers"
        :selected-customer-id="selectedCustomerId"
        :selected-customer-label="selectedCustomerLabel"
        :loading-customers="loadingCustomers"
        :show-walk-in-option="showWalkInOption"
        :allow-item-notes="posCapabilities.item_notes"
        :allow-decimal-qty="posCapabilities.decimal_qty"
        :show-order-type="posCapabilities.order_type"
        :enabled-order-types="enabledOrderTypes"
        :delivery-channels="deliveryChannels"
        :price-lists="priceLists"
        :active-price-list-id="activePriceListId"
        :active-price-list-label="activePriceListLabel"
        :repricing-prices="repricingPrices"
        :opening-checkout="openingCheckout"
        :payment-flow="paymentFlow"
        :service-charge-rate="serviceChargeRate"
        :has-table-management="posCapabilities.table_management"
        :has-kitchen-display="posCapabilities.kitchen_display"
        :selected-table-label="selectedTableLabel"
        :can-split-bill="canSplitBill"
        :saving-table-order="savingTableOrder"
        :held-courses="heldCourses"
        :firing-course="firingCourse"
        :get-line-available-stock="getLineAvailableStock"
        :is-line-over-stock="isLineOverStock"
        :line-discount-amount="lineDiscountAmount"
        :line-net-total="lineNetTotal"
        @select-customer="selectCustomer"
        @open-quick-customer="quickCustomerDialog = true"
        @open-clear-cart="clearCartDialog = true"
        @select-price-list="handleSelectPriceList"
        @apply-voucher="handleApplyVoucher"
        @adjust-qty="adjustQty"
        @update-line-qty="updateLineQty"
        @toggle-line-discount="toggleLineDiscount"
        @update-line-discount-type="updateLineDiscountType"
        @update-line-discount-value="updateLineDiscountValue"
        @select-line-discount-preset="selectLineDiscountPreset"
        @toggle-line-notes="toggleLineNotes"
        @update-line-notes="updateLineNotes"
        @edit-line-modifiers="handleEditLineModifiers"
        @edit-line-bundle="handleEditLineBundle"
        @change-unit="changeLineUnit"
        @remove-line="removeLine"
        @open-hold="holdLabelDialog = true"
        @open-table-selector="tableSelectorOpen = true"
        @open-split-bill="splitBillDialogOpen = true"
        @open-pre-bill="handleOpenPreBill"
        @clear-table="selectedTable = null; activeTableOpenTx = null"
        @save-table-order="handleSaveTableOrder"
        @fire-course="handleFireCourse"
        @cycle-line-course="handleCycleLineCourse"
        @toggle-line-hold="handleToggleLineHold"
        @toggle-line-send-to-kitchen="handleToggleLineSendToKitchen"
        @open-checkout="openCheckout"
      />
    </div>

    <!-- Checkout / Split Payment Dialog -->
    <PosCheckoutDialog
      ref="checkoutDialogRef"
      v-model:open="checkoutDialog"
      :cart-totals="cartTotals"
      :total-cart-qty="totalCartQty"
      :payment-methods="paymentMethods"
      :discount-reasons="discountReasons"
      :submitting="checkoutSubmitting"
      :error="checkoutError"
      @submit="submitCheckout"
      @payment-preview="(p) => (livePaymentPreview = p)"
    />

    <!-- Hold Label, Held Bills List & Keyboard Shortcuts Dialogs -->
    <PosHeldBillsDialog
      v-model:hold-label-open="holdLabelDialog"
      v-model:hold-label-input="holdLabelInput"
      v-model:held-list-open="heldDialog"
      v-model:shortcut-open="shortcutDialog"
      :hold-submitting="holdSubmitting"
      :held-transactions="heldTransactions"
      @submit-hold="submitHoldBill"
      @resume-held="resumeHeldBill"
      @request-delete-held="requestDeleteHeldBill"
    />

    <!-- Shift, Customer & Receipt Dialogs -->
    <OpenShiftDialog
      v-model:open="openShiftDialog"
      :branches="branches"
      :default-branch-id="selectedBranchId"
      :last-closed-shift="lastClosedShift"
      @opened="handleShiftOpened"
    />

    <CloseShiftDialog
      v-model:open="closeShiftDialog"
      :shift="activeShift"
      :summary="activeShiftSummary"
      @closed="() => { activeShift = null; activeShiftSummary = null; void loadActiveShift({ silent: true }); toast.success('Shift kasir berhasil ditutup.') }"
    />

    <CashMovementDialog
      v-model:open="cashMovementDialog"
      :shift-id="activeShift?.id ?? null"
      :shift-number="activeShift?.shift_number"
      @recorded="loadActiveShift({ silent: true })"
    />

    <ShiftTransactionsSheet
      v-model:open="shiftTransactionsSheet"
      :shift-id="activeShift?.id ?? null"
      :shift-number="activeShift?.shift_number"
      :branch-id="selectedBranchId"
      @select-receipt="(tx) => { lastTransaction = tx; receiptDialog = true }"
    />

    <QuickCustomerDialog
      v-model:open="quickCustomerDialog"
      @created="handleCustomerCreated"
    />

    <Quick86Dialog
      v-model:open="quick86Dialog"
      :branch-id="selectedBranchId"
      @toggled="handleQuick86Toggled"
    />

    <PosVoidSentItemDialog
      v-model:open="voidSentItemDialogOpen"
      :items="voidSentItemsSummary"
      :submitting="savingTableOrder"
      :error="voidSentItemError"
      @confirm="submitSaveTableOrder"
    />

    <!-- Safety Confirmation AlertDialogs -->
    <AlertDialog v-model:open="clearCartDialog">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Kosongkan keranjang?</AlertDialogTitle>
          <AlertDialogDescription>
            Semua {{ totalCartQty }} item di keranjang beserta diskon dan catatan transaksi saat ini akan dihapus.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Batal</AlertDialogCancel>
          <AlertDialogAction
            class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            @click="clearCart"
          >
            Ya, Kosongkan
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <AlertDialog v-model:open="switchBranchDialog">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Ganti cabang aktif?</AlertDialogTitle>
          <AlertDialogDescription>
            Keranjang saat ini masih berisi {{ totalCartQty }} item. Berpindah ke cabang
            <span class="font-semibold text-foreground">{{ pendingBranchName || 'terpilih' }}</span>
            akan mengosongkan keranjang belanja yang sedang aktif.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel @click="cancelSwitchBranch">Batal</AlertDialogCancel>
          <AlertDialogAction
            class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            @click="confirmSwitchBranch"
          >
            Ya, Ganti Cabang
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <AlertDialog v-model:open="deleteHeldDialog">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus bill tertahan?</AlertDialogTitle>
          <AlertDialogDescription>
            Bill
            <span class="font-semibold text-foreground">
              {{ pendingDeleteHeldTx?.hold_label || pendingDeleteHeldTx?.transaction_number }}
            </span>
            senilai {{ formatRupiah(pendingDeleteHeldTx?.grand_total ?? 0) }} akan dihapus secara permanen.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel @click="pendingDeleteHeldTx = null">Batal</AlertDialogCancel>
          <AlertDialogAction
            class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            @click="confirmDeleteHeldBill"
          >
            Ya, Hapus Bill
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <AlertDialog v-model:open="leavePosDialog">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Tinggalkan halaman kasir POS?</AlertDialogTitle>
          <AlertDialogDescription>
            Keranjang saat ini masih berisi {{ totalCartQty }} item yang belum dibayar atau ditahan (Hold Bill). Jika Anda meninggalkan halaman ini, pesanan di keranjang akan hilang.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel @click="cancelLeavePos">Tetap di POS</AlertDialogCancel>
          <AlertDialogAction
            class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            @click="confirmLeavePos"
          >
            Ya, Tinggalkan POS
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <PosModifierDialog
      v-if="modifierDialogOpen"
      v-model:open="modifierDialogOpen"
      :item="modifierDialogItem"
      :initial-modifiers="modifierDialogInitialModifiers"
      :initial-notes="modifierDialogInitialNotes"
      :initial-quantity="modifierDialogInitialQty"
      :editing-line-key="modifierDialogEditingKey"
      @confirm="handleModifierConfirmed"
    />

    <PosBundleDialog
      v-if="bundleDialogOpen"
      v-model:open="bundleDialogOpen"
      :item="bundleDialogItem"
      :initial-selections="bundleDialogInitialSelections"
      :initial-notes="bundleDialogInitialNotes"
      :initial-quantity="bundleDialogInitialQty"
      :editing-line-key="bundleDialogEditingKey"
      @confirm="handleBundleConfirmed"
    />

    <PosTableSelectorSheet
      v-if="posCapabilities.table_management && tableSelectorOpen"
      v-model:open="tableSelectorOpen"
      :branch-id="selectedBranchId"
      :selected-table-id="selectedTable?.id ?? null"
      @select-table="handleSelectAvailableTable"
      @open-table-bill="handleOpenTableBill"
      @table-moved="handleTableMoved"
    />

    <PosSplitBillDialog
      v-if="posCapabilities.table_management && splitBillDialogOpen"
      v-model:open="splitBillDialogOpen"
      :table="selectedTable"
      :open-transaction="activeTableOpenTx"
      :cashier-shift-id="activeShift?.id ?? null"
      :payment-methods="paymentMethods"
      @completed="handleSplitBillCompleted"
    />

    <ReceiptDialog
      v-model:open="receiptDialog"
      :transaction="lastTransaction"
      :default-template="defaultPrintTemplate"
      :show-kitchen-ticket="posCapabilities.order_type"
      :resolved-template="resolvedReceiptTemplate"
      :resolved-kot-template="resolvedKotTemplate"
      :is-reprint="receiptIsReprint"
    />

    <PosPrinterSettingsDialog
      v-model:open="printerSettingsDialog"
      :branch-name="branches.find((b) => b.id === selectedBranchId)?.name || merchantStore.merchant?.name || 'Kasir POS'"
      :resolved-receipt="resolvedReceiptTemplate"
    />

    <PosCustomerDisplayDialog
      v-model:open="customerDisplayDialog"
      :status="customerDisplayStatus"
      :loading-status="loadingCustomerDisplayStatus"
      :device-name="currentPosDevice?.name"
      :is-device-registered="Boolean(currentPosDevice?.is_registered)"
      @open-local="openLocalCustomerDisplay"
      @refresh-status="refreshCustomerDisplayStatus"
    />

    <!-- POS Security PIN Settings & Lock Screen Overlay -->
    <PosPinSettingsDialog
      v-model:open="pinSettingsDialog"
      :pos-pin-enabled="posPinEnabled"
      :has-pos-pin="hasPosPin"
      @updated="syncUserPosPinState"
    />

    <PosLockOverlay
      :open="isPosLocked"
      :reason="posLockReason"
      :user-name="currentUser?.name || 'Kasir'"
      :user-role="currentUserRole"
      :user-avatar="currentUser?.avatar"
      :user-initials="currentUserInitials"
      @unlocked="handlePosUnlocked"
      @logout="handleLogout"
    />
  </div>
</template>
