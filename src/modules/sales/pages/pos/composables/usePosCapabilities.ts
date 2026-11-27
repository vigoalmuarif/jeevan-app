import { computed, type Ref } from 'vue'
import { useMerchantStore } from '@/core/stores/merchant.store'
import type {
  PosCapabilities,
  PosChannelPriceLists,
  PosConfig,
  PosDeliveryChannel,
  PosPaymentFlow,
  PosPrintTemplate,
  PosUiMode,
  SalesOrderType,
} from '../../../types/sales.types'

export const DEFAULT_POS_CAPABILITIES: PosCapabilities = {
  barcode_fast_scan: true,
  multi_unit: true,
  decimal_qty: false,
  item_notes: false,
  order_type: false,
  modifiers: false,
  service_charge: false,
  table_management: false,
  kitchen_display: false,
  material_calculator: false,
  delivery_order: false,
  salesman: false,
  credit_sale: false,
  require_customer: false,
}

export function usePosCapabilities(options: {
  selectedBranchId: Ref<number | null>
  branchPosConfigs: Ref<Record<number, PosConfig>>
  fallbackPosConfig: Ref<PosConfig | null>
}) {
  const merchantStore = useMerchantStore()

  const activePosConfig = computed<PosConfig>(() => {
    const branchId = options.selectedBranchId.value
    if (branchId && options.branchPosConfigs.value[branchId]) {
      return options.branchPosConfigs.value[branchId]!
    }
    if (options.fallbackPosConfig.value) {
      return options.fallbackPosConfig.value
    }
    return {
      branch_id: branchId,
      industry_preset: merchantStore.merchant?.industry_package_code || 'retail',
      default_ui_mode: 'grid',
      print_template: 'thermal_80mm',
      service_charge_rate: 0,
      has_branch_override: false,
      capabilities: { ...DEFAULT_POS_CAPABILITIES },
    }
  })

  const capabilities = computed<PosCapabilities>(() => {
    const raw = activePosConfig.value.capabilities
    return {
      ...DEFAULT_POS_CAPABILITIES,
      ...raw,
      // Mirror backend entitlement gates defensively in UI
      table_management: Boolean(raw.table_management && merchantStore.hasModule('table_management')),
      kitchen_display: Boolean(raw.kitchen_display && merchantStore.hasModule('kitchen_display')),
      material_calculator: Boolean(raw.material_calculator && merchantStore.hasModule('material_calculation')),
      delivery_order: Boolean(raw.delivery_order && merchantStore.hasModule('delivery_order')),
      salesman: Boolean(raw.salesman && merchantStore.hasModule('salesman')),
    }
  })

  const industryPreset = computed<string>(() => activePosConfig.value.industry_preset || 'retail')
  const defaultUiMode = computed<PosUiMode>(() => activePosConfig.value.default_ui_mode || 'grid')
  const defaultPrintTemplate = computed<PosPrintTemplate>(
    () => activePosConfig.value.print_template || 'thermal_80mm',
  )
  const serviceChargeRate = computed<number>(() => Number(activePosConfig.value.service_charge_rate || 0))

  const enabledOrderTypes = computed<SalesOrderType[]>(() => {
    const raw = activePosConfig.value.enabled_order_types
    if (Array.isArray(raw) && raw.length > 0) {
      return raw
    }
    return capabilities.value.order_type ? ['dine_in', 'takeaway', 'delivery'] : ['retail']
  })

  const paymentFlow = computed<PosPaymentFlow>(() => {
    if (!capabilities.value.table_management || !enabledOrderTypes.value.includes('dine_in')) {
      return 'pay_first'
    }
    return activePosConfig.value.payment_flow || 'flexible'
  })

  const autoCleaningAfterPayment = computed<boolean>(() =>
    Boolean(activePosConfig.value.auto_cleaning_after_payment),
  )

  const isTakeawayOnly = computed<boolean>(
    () =>
      capabilities.value.order_type &&
      enabledOrderTypes.value.length === 1 &&
      enabledOrderTypes.value[0] === 'takeaway',
  )

  const channelPriceLists = computed<PosChannelPriceLists>(() => ({
    dine_in: activePosConfig.value.channel_price_lists?.dine_in ?? null,
    takeaway: activePosConfig.value.channel_price_lists?.takeaway ?? null,
    delivery: activePosConfig.value.channel_price_lists?.delivery ?? null,
  }))

  const deliveryChannels = computed<PosDeliveryChannel[]>(() =>
    Array.isArray(activePosConfig.value.delivery_channels)
      ? activePosConfig.value.delivery_channels
      : [],
  )

  function getPriceListIdForOrderType(
    orderType: SalesOrderType,
    deliveryChannelCode?: string | null,
  ): number | null {
    if (orderType === 'dine_in') return channelPriceLists.value.dine_in ?? null
    if (orderType === 'takeaway') return channelPriceLists.value.takeaway ?? null
    if (orderType === 'delivery') {
      if (deliveryChannels.value.length > 0) {
        const matched = deliveryChannelCode
          ? deliveryChannels.value.find((ch) => ch.code === deliveryChannelCode)
          : deliveryChannels.value[0]
        if (matched) {
          return matched.price_list_id ?? null
        }
      }
      return channelPriceLists.value.delivery ?? null
    }
    return null
  }

  return {
    activePosConfig,
    capabilities,
    industryPreset,
    defaultUiMode,
    defaultPrintTemplate,
    serviceChargeRate,
    enabledOrderTypes,
    paymentFlow,
    autoCleaningAfterPayment,
    isTakeawayOnly,
    channelPriceLists,
    deliveryChannels,
    getPriceListIdForOrderType,
  }
}
