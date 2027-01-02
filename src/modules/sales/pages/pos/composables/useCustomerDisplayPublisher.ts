import { onMounted, onUnmounted, ref, watch, type Ref } from 'vue'
import type {
  CustomerDisplayCompletedPayload,
  CustomerDisplayConfig,
  CustomerDisplayItem,
  CustomerDisplayOutletInfo,
  CustomerDisplayPayload,
  CustomerDisplayPaymentPayload,
  CustomerDisplayState,
  CustomerDisplayStatus,
} from '../../../types/customer-display.types'
import { customerDisplayService } from '../../../services/customer-display.service'
import type { CartLine, CartTotals } from '../types'
import type { SalesOrderType, SalesTransaction } from '../../../types/sales.types'

export const CFD_LOCAL_CHANNEL_NAME = 'jeevan-cfd-local'

export interface CfdLocalMessage {
  type: 'PAYLOAD' | 'REQUEST_SYNC'
  payload?: CustomerDisplayPayload
}

interface UseCustomerDisplayPublisherOptions {
  cart: Ref<CartLine[]>
  cartTotals: Ref<CartTotals>
  totalCartQty: Ref<number>
  orderType: Ref<SalesOrderType>
  voucherCode: Ref<string>
  selectedTableLabel: Ref<string | null>
  selectedCustomerLabel: Ref<string>
  checkoutDialogOpen: Ref<boolean>
  paymentPreview?: Ref<{
    method_code: string | null
    method_name: string | null
    paid_amount: number
    change_amount: number
    is_qris: boolean
  } | null>
  displayConfig?: Ref<CustomerDisplayConfig | null>
  outletInfo: Ref<CustomerDisplayOutletInfo>
  lineDiscountAmount: (line: CartLine) => number
  lineNetTotal: (line: CartLine) => number
  isPosDeviceRegistered: Ref<boolean>
}

export function useCustomerDisplayPublisher(options: UseCustomerDisplayPublisherOptions) {
  const displayStatus = ref<CustomerDisplayStatus | null>(null)
  const loadingStatus = ref(false)
  const lastCompleted = ref<CustomerDisplayCompletedPayload | null>(null)

  let localChannel: BroadcastChannel | null = null
  let remotePushTimer: ReturnType<typeof setTimeout> | null = null
  let completedResetTimer: ReturnType<typeof setTimeout> | null = null
  let lastPayload: CustomerDisplayPayload | null = null

  function buildPayload(): CustomerDisplayPayload {
    const hasItems = options.cart.value.length > 0
    let state: CustomerDisplayState = 'idle'

    if (lastCompleted.value && !hasItems) {
      state = 'completed'
    } else if (hasItems && options.checkoutDialogOpen.value) {
      state = 'payment'
    } else if (hasItems) {
      state = 'cart'
    }

    const items: CustomerDisplayItem[] = options.cart.value.map((line) => ({
      key: line.key,
      name: line.product_name,
      variant_name: line.variant_name,
      unit_name: line.unit_name,
      quantity: line.quantity,
      unit_price: line.unit_price,
      discount_amount: options.lineDiscountAmount(line),
      line_total: options.lineNetTotal(line),
      modifiers: (line.modifiers ?? []).map((m) =>
        m.price_adjustment > 0
          ? `${m.modifier_option_name} (+${m.price_adjustment.toLocaleString('id-ID')})`
          : m.modifier_option_name,
      ),
      bundle_items: (line.bundle_selections ?? []).map((b) =>
        b.quantity > 1 ? `${b.quantity}x ${b.product_name}` : b.product_name,
      ),
      notes: line.notes?.trim() || null,
    }))

    const appliedPromos = (options.cartTotals.value.appliedDiscounts ?? [])
      .filter((d) => Number(d.discount_amount || 0) > 0)
      .map((d) => ({
        name: d.name,
        amount: Number(d.discount_amount),
      }))

    const customerName =
      options.selectedCustomerLabel.value &&
      options.selectedCustomerLabel.value !== 'Pelanggan Umum (Walk-in)'
        ? options.selectedCustomerLabel.value
        : null

    const cfg = options.displayConfig?.value ?? null
    const plainConfig: CustomerDisplayConfig | null = cfg
      ? {
          welcome_message: cfg.welcome_message ?? null,
          thank_you_message: cfg.thank_you_message ?? null,
          completed_display_seconds: Number(cfg.completed_display_seconds ?? 8),
          qris_payload: cfg.qris_payload ?? null,
          qris_image_url: cfg.qris_image_url ?? null,
          idle_banners: Array.isArray(cfg.idle_banners) ? cfg.idle_banners.map(String) : [],
          banner_interval_seconds: Number(cfg.banner_interval_seconds ?? 6),
        }
      : null

    const preview = options.paymentPreview?.value ?? null
    const paymentPayload: CustomerDisplayPaymentPayload | null =
      state === 'payment'
        ? {
            method_code: preview?.method_code ?? null,
            method_name: preview?.method_name ?? null,
            paid_amount: Number(preview?.paid_amount ?? 0),
            change_amount: Number(preview?.change_amount ?? 0),
            is_qris: Boolean(preview?.is_qris),
            qris_payload: preview?.is_qris ? (plainConfig?.qris_payload ?? null) : null,
            qris_image_url: preview?.is_qris ? (plainConfig?.qris_image_url ?? null) : null,
          }
        : null

    const completedPayload: CustomerDisplayCompletedPayload | null =
      state === 'completed' && lastCompleted.value
        ? {
            transaction_number: lastCompleted.value.transaction_number,
            grand_total: Number(lastCompleted.value.grand_total),
            paid_amount: Number(lastCompleted.value.paid_amount),
            change_amount: Number(lastCompleted.value.change_amount),
            payment_summary: lastCompleted.value.payment_summary ?? null,
          }
        : null

    const outlet = options.outletInfo.value

    return {
      version: 1,
      updated_at: new Date().toISOString(),
      state,
      outlet: {
        merchant_name: outlet.merchant_name,
        branch_name: outlet.branch_name,
        logo_url: outlet.logo_url ?? null,
        device_name: outlet.device_name ?? null,
      },
      order: {
        order_type: options.orderType.value ?? null,
        table_name: options.selectedTableLabel.value || null,
        customer_name: customerName,
        items,
        applied_promos: appliedPromos,
        voucher_code: options.voucherCode.value.trim()
          ? options.voucherCode.value.trim().toUpperCase()
          : null,
        summary: {
          item_count: options.totalCartQty.value,
          subtotal: options.cartTotals.value.subtotal,
          total_discount: options.cartTotals.value.totalDiscount,
          service_charge: options.cartTotals.value.serviceChargeAmount,
          tax_amount: options.cartTotals.value.taxAmount,
          rounding_amount: 0,
          grand_total: options.cartTotals.value.grandTotal,
        },
      },
      payment: paymentPayload,
      completed: completedPayload,
      config: plainConfig,
    }
  }

  function toPlainPayload(payload: CustomerDisplayPayload): CustomerDisplayPayload {
    return JSON.parse(JSON.stringify(payload)) as CustomerDisplayPayload
  }

  function broadcastNow(forceRemote = false) {
    const payload = toPlainPayload(buildPayload())
    lastPayload = payload

    // 1. Mode Dual Screen (1 PC) — instan 0 ms via BroadcastChannel (wajib plain object bebas Vue Proxy)
    if (localChannel) {
      try {
        localChannel.postMessage({ type: 'PAYLOAD', payload } satisfies CfdLocalMessage)
      } catch (err) {
        console.warn('[CFD] BroadcastChannel postMessage failed:', err)
      }
    }

    // 2. Mode Tablet Terpisah — hanya push ke server jika ada tablet ter-pairing
    if (displayStatus.value?.is_paired && options.isPosDeviceRegistered.value) {
      if (remotePushTimer) clearTimeout(remotePushTimer)
      const delay = forceRemote ? 0 : 200
      remotePushTimer = setTimeout(() => {
        void customerDisplayService.pushSnapshot(payload).catch(() => {
          // Silent: jangan ganggu alur kasir jika jaringan tablet sesaat putus
        })
      }, delay)
    }
  }

  function publishCompleted(tx: SalesTransaction) {
    const payments = tx.payments ?? []
    const paidAmount = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0)
    const grandTotal = Number(tx.grand_total || 0)
    const changeAmount = Math.max(0, Number(tx.change_amount ?? paidAmount - grandTotal))
    const paymentSummary =
      payments.length > 0
        ? payments
            .map((p) => String(p.payment_method || 'Tunai').toUpperCase())
            .filter(Boolean)
            .join(', ')
        : null

    lastCompleted.value = {
      transaction_number: tx.transaction_number,
      grand_total: grandTotal,
      paid_amount: paidAmount || grandTotal,
      change_amount: changeAmount,
      payment_summary: paymentSummary,
    }

    const resetSeconds = Math.min(30, Math.max(3, Number(options.displayConfig?.value?.completed_display_seconds ?? 8)))
    if (completedResetTimer) clearTimeout(completedResetTimer)
    completedResetTimer = setTimeout(() => {
      lastCompleted.value = null
      broadcastNow(true)
    }, resetSeconds * 1000)

    broadcastNow(true)
  }

  async function refreshStatus() {
    if (!options.isPosDeviceRegistered.value) {
      displayStatus.value = null
      return
    }
    loadingStatus.value = true
    try {
      displayStatus.value = await customerDisplayService.status()
      if (displayStatus.value.is_paired) {
        broadcastNow(true)
      }
    } catch {
      // Abaikan jika endpoint belum siap atau offline
    } finally {
      loadingStatus.value = false
    }
  }

  function openLocalDisplayWindow() {
    const url = `${window.location.origin}/customer-display?mode=local`
    window.open(url, 'jeevan-customer-display', 'noopener,noreferrer,width=1280,height=800')
    setTimeout(() => broadcastNow(false), 600)
  }

  watch(
    [
      options.cart,
      options.cartTotals,
      options.orderType,
      options.voucherCode,
      options.selectedTableLabel,
      options.selectedCustomerLabel,
      options.checkoutDialogOpen,
      () => options.paymentPreview?.value ?? null,
      () => options.displayConfig?.value ?? null,
      options.outletInfo,
    ],
    () => {
      if (options.cart.value.length > 0 && lastCompleted.value) {
        lastCompleted.value = null
        if (completedResetTimer) {
          clearTimeout(completedResetTimer)
          completedResetTimer = null
        }
      }
      broadcastNow(false)
    },
    { deep: true },
  )

  watch(
    options.isPosDeviceRegistered,
    (registered) => {
      if (registered) {
        void refreshStatus()
      }
    },
  )

  onMounted(() => {
    if (typeof BroadcastChannel !== 'undefined') {
      localChannel = new BroadcastChannel(CFD_LOCAL_CHANNEL_NAME)
      localChannel.onmessage = (event: MessageEvent<CfdLocalMessage>) => {
        if (event.data?.type === 'REQUEST_SYNC') {
          if (lastPayload) {
            localChannel?.postMessage({ type: 'PAYLOAD', payload: lastPayload } satisfies CfdLocalMessage)
          } else {
            broadcastNow(false)
          }
        }
      }
    }
  })

  onUnmounted(() => {
    if (remotePushTimer) clearTimeout(remotePushTimer)
    if (completedResetTimer) clearTimeout(completedResetTimer)
    localChannel?.close()
    localChannel = null
  })

  return {
    displayStatus,
    loadingStatus,
    refreshStatus,
    broadcastNow,
    publishCompleted,
    openLocalDisplayWindow,
  }
}
