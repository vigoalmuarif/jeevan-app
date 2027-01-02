import { computed, ref, type Ref } from 'vue'
import { toast } from 'vue-sonner'
import { salesService } from '../../../services/sales.service'
import type {
  PosCatalogItem,
  PricingEvaluateResponse,
  SalesDiscount,
  SalesDiscountType,
  SalesOrderType,
  SalesTransaction,
} from '../../../types/sales.types'
import type { CartLine, CartTotals, SelectedBundleComponent, SelectedCartModifier } from '../types'

export function buildModifierHash(modifiers: SelectedCartModifier[]): string {
  if (!modifiers || modifiers.length === 0) return ''
  return [...modifiers]
    .sort((a, b) => a.modifier_option_id - b.modifier_option_id)
    .map((m) => `${m.modifier_option_id}x${m.quantity}`)
    .join(',')
}

export function buildBundleHash(selections: SelectedBundleComponent[] = []): string {
  if (!selections || selections.length === 0) return ''
  return [...selections]
    .map((s) => `${s.product_bundle_group_id ?? 0}:${s.product_bundle_item_id}`)
    .sort()
    .join(',')
}

export function buildCartLineKey(
  variantId: number,
  unitId: number,
  modifiers: SelectedCartModifier[] = [],
  bundleSelections: SelectedBundleComponent[] = [],
): string {
  const modHash = buildModifierHash(modifiers)
  const bundleHash = buildBundleHash(bundleSelections)
  return [String(variantId), String(unitId), modHash, bundleHash].filter(Boolean).join('-')
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function calcDiscount(base: number, type: SalesDiscountType, value: number): number {
  if (base <= 0 || value <= 0) return 0
  if (type === 'percentage') return roundMoney(Math.min(base, base * (Math.min(value, 100) / 100)))
  if (type === 'fixed') return roundMoney(Math.min(base, value))
  return 0
}

export function usePosCart(options: {
  selectedBranchId: Ref<number | null>
  catalog: Ref<PosCatalogItem[]>
  allowDecimalQty?: Ref<boolean>
  orderType?: Ref<SalesOrderType>
  serviceChargeEnabled?: Ref<boolean>
  serviceChargeRate?: Ref<number>
  activePriceListId?: Ref<number | null>
  onResetCustomer: () => void
}) {
  const {
    selectedBranchId,
    catalog,
    allowDecimalQty,
    orderType,
    serviceChargeEnabled,
    serviceChargeRate,
    activePriceListId,
    onResetCustomer,
  } = options

  const cart = ref<CartLine[]>([])
  const orderDiscountId = ref<number | null>(null)
  const orderDiscountType = ref<SalesDiscountType>('none')
  const orderDiscountValue = ref<number>(0)
  const voucherCode = ref<string>('')
  const serverPricingPreview = ref<PricingEvaluateResponse | null>(null)
  const showOrderDiscount = ref(false)
  const showOrderNotes = ref(false)
  const orderNotes = ref('')
  const resumingHeldId = ref<number | null>(null)
  const checkoutIdempotencyKey = ref<string | null>(null)

  const priceResolveTimers = new Map<string, ReturnType<typeof setTimeout>>()

  const pendingPriceLines = new Map<string, CartLine>()

  function clearAllPriceResolveTimers() {
    for (const timer of priceResolveTimers.values()) {
      clearTimeout(timer)
    }
    priceResolveTimers.clear()
    pendingPriceLines.clear()
  }

  const cartQtyByVariant = computed(() => {
    const map = new Map<number, number>()
    for (const line of cart.value) {
      map.set(line.product_variant_id, (map.get(line.product_variant_id) ?? 0) + line.quantity)
    }
    return map
  })

  const cartBaseQtyByVariant = computed(() => {
    const map = new Map<number, number>()
    for (const line of cart.value) {
      const baseQty = Number(line.quantity || 0) * Number(line.conversion_value || 1)
      map.set(line.product_variant_id, Number(((map.get(line.product_variant_id) ?? 0) + baseQty).toFixed(4)))
    }
    return map
  })

  const catalogByVariant = computed(() => {
    const map = new Map<number, PosCatalogItem>()
    for (const item of catalog.value) {
      map.set(item.product_variant_id, item)
    }
    return map
  })

  function getLineAvailableStock(line: CartLine): number | null {
    const catalogItem = catalogByVariant.value.get(line.product_variant_id)
    if (line.bundle_type === 'fixed' || catalogItem?.bundle?.bundle_type === 'fixed') {
      const avail = catalogItem?.available_stock ?? line.bundle_available_stock ?? null
      return avail !== null && avail !== undefined ? avail : null
    }
    if (line.has_recipe || catalogItem?.has_recipe) {
      const avail = catalogItem?.available_stock ?? line.recipe_available_stock ?? null
      return avail !== null && avail !== undefined ? avail : null
    }
    if (!line.track_stock) return null
    if (catalogItem) {
      return catalogItem.on_hand_stock
    }
    return line.on_hand_stock
  }

  function isLineOverStock(line: CartLine): boolean {
    const available = getLineAvailableStock(line)
    if (available === null) return false
    const requiredBase = cartBaseQtyByVariant.value.get(line.product_variant_id) ?? 0
    return requiredBase > available
  }

  const overStockLineCount = computed(() =>
    cart.value.filter((line) => isLineOverStock(line)).length,
  )

  const totalCartQty = computed(() =>
    cart.value.reduce((sum, l) => sum + Number(l.quantity || 0), 0),
  )

  function lineSubtotal(line: CartLine): number {
    const effectivePrice = roundMoney(Number(line.unit_price || 0) + Number(line.modifiers_total || 0))
    return roundMoney(line.quantity * effectivePrice)
  }

  function lineDiscountAmount(line: CartLine): number {
    return calcDiscount(lineSubtotal(line), line.discount_type, Number(line.discount_value || 0))
  }

  function lineNetTotal(line: CartLine): number {
    return roundMoney(Math.max(0, lineSubtotal(line) - lineDiscountAmount(line)))
  }

  const cartTotals = computed<CartTotals>(() => {
    if (cart.value.length > 0 && serverPricingPreview.value) {
      const sp = serverPricingPreview.value
      return {
        subtotal: sp.subtotal,
        itemDiscounts: sp.item_discount_amount,
        orderDisc: sp.order_discount_amount,
        totalDiscount: sp.total_discount_amount,
        serviceChargeRate: sp.service_charge_rate,
        serviceChargeAmount: sp.service_charge_amount,
        taxAmount: sp.tax_amount,
        grandTotal: sp.grand_total,
        requiresSupervisorPin: sp.requires_supervisor_pin,
        requiresDiscountReason: sp.requires_discount_reason,
        policyWarnings: sp.policy_warnings,
        promoDiscountAmount: sp.promo_discount_amount ?? 0,
        voucherDiscountAmount: sp.voucher_discount_amount ?? 0,
        voucherFeedback: sp.voucher_feedback ?? null,
        promoHints: sp.promo_hints ?? [],
        appliedDiscounts: sp.applied_discounts,
      }
    }

    let subtotal = 0
    let itemDiscounts = 0
    const lineNets: Array<{ net: number; rate: number; taxType: 'exclusive' | 'inclusive' }> = []

    for (const line of cart.value) {
      const effectivePrice = roundMoney(Number(line.unit_price || 0) + Number(line.modifiers_total || 0))
      const lineSub = roundMoney(line.quantity * effectivePrice)
      const lineDisc = calcDiscount(lineSub, line.discount_type, line.discount_value)
      const net = roundMoney(Math.max(0, lineSub - lineDisc))
      const rate = line.is_taxable && line.tax_rate > 0 ? line.tax_rate : 0
      lineNets.push({ net, rate, taxType: line.tax_type === 'inclusive' ? 'inclusive' : 'exclusive' })
      subtotal += lineSub
      itemDiscounts += lineDisc
    }

    subtotal = roundMoney(subtotal)
    itemDiscounts = roundMoney(itemDiscounts)

    const netBeforeOrderDisc = roundMoney(Math.max(0, subtotal - itemDiscounts))
    const orderDisc = calcDiscount(netBeforeOrderDisc, orderDiscountType.value, Number(orderDiscountValue.value || 0))
    const totalDiscount = roundMoney(itemDiscounts + orderDisc)

    // Pro-rata alokasi diskon nota sebelum hitung pajak (selaras dengan PricingPipelineService backend)
    let exclusiveTax = 0
    let inclusiveTax = 0
    let maxTaxRate = 0
    const shares = lineNets.map((ln) =>
      orderDisc > 0 && netBeforeOrderDisc > 0 && ln.net > 0
        ? Math.min(ln.net, roundMoney(orderDisc * (ln.net / netBeforeOrderDisc)))
        : 0,
    )
    const allocatedSum = roundMoney(shares.reduce((s, v) => s + v, 0))
    const residual = roundMoney(orderDisc - allocatedSum)
    if (Math.abs(residual) >= 0.01 && lineNets.length > 0) {
      let largestIdx = 0
      for (let i = 1; i < lineNets.length; i++) {
        if (lineNets[i]!.net > lineNets[largestIdx]!.net) largestIdx = i
      }
      shares[largestIdx] = roundMoney(Math.max(0, Math.min(lineNets[largestIdx]!.net, shares[largestIdx]! + residual)))
    }

    for (let i = 0; i < lineNets.length; i++) {
      const ln = lineNets[i]!
      const taxable = roundMoney(Math.max(0, ln.net - (shares[i] ?? 0)))
      if (ln.rate > maxTaxRate) maxTaxRate = ln.rate
      if (ln.rate > 0 && ln.taxType === 'inclusive') {
        inclusiveTax += roundMoney(taxable - (taxable / (1 + ln.rate / 100)))
      } else if (ln.rate > 0) {
        exclusiveTax += roundMoney(taxable * (ln.rate / 100))
      }
    }

    exclusiveTax = roundMoney(exclusiveTax)
    inclusiveTax = roundMoney(inclusiveTax)

    const netAfterAllDisc = roundMoney(Math.max(0, subtotal - totalDiscount))

    const scActive = Boolean(serviceChargeEnabled?.value) && (orderType?.value ?? 'retail') === 'dine_in'
    const appliedScRate = scActive ? Math.max(0, Number(serviceChargeRate?.value || 0)) : 0
    const serviceChargeAmount = appliedScRate > 0 ? roundMoney(netAfterAllDisc * (appliedScRate / 100)) : 0
    const serviceChargeTax = serviceChargeAmount > 0 && maxTaxRate > 0
      ? roundMoney(serviceChargeAmount * (maxTaxRate / 100))
      : 0

    const taxAmount = roundMoney(exclusiveTax + inclusiveTax + serviceChargeTax)
    const grandTotal = roundMoney(Math.max(0, netAfterAllDisc + serviceChargeAmount + exclusiveTax + serviceChargeTax))

    return {
      subtotal,
      itemDiscounts,
      orderDisc,
      totalDiscount,
      serviceChargeRate: appliedScRate,
      serviceChargeAmount,
      taxAmount,
      grandTotal,
    }
  })

  let batchRepriceSeq = 0

  async function resolveLinePriceNow(line: CartLine) {
    if (!selectedBranchId.value || !line.product_variant_unit_id || Number(line.quantity) <= 0) return
    if (line.bundle_type === 'configurable' || line.available_bundle?.pricing_mode === 'sum_minus_discount') return

    priceResolveTimers.delete(line.key)
    pendingPriceLines.delete(line.key)

    const targetUnitId = line.product_variant_unit_id
    const targetQty = Number(line.quantity || 0)
    const capturedPriceListId = activePriceListId?.value ?? null
    if (targetQty <= 0) return

    try {
      const res = await salesService.resolvePrice({
        product_variant_unit_id: targetUnitId,
        quantity: targetQty,
        branch_id: selectedBranchId.value,
        price_list_id: capturedPriceListId,
      })
      if (
        capturedPriceListId === (activePriceListId?.value ?? null) &&
        line.product_variant_unit_id === targetUnitId &&
        Number(line.quantity) === targetQty
      ) {
        line.unit_price = Number(res.price)
        line.pricing_source = res.source
      }
    } catch {
      // ignore silent price resolution errors
    }
  }

  async function repriceAllCartLines() {
    if (!selectedBranchId.value || cart.value.length === 0) return

    const snapshot = cart.value
      .filter(
        (line) =>
          line.product_variant_unit_id &&
          Number(line.quantity) > 0 &&
          line.bundle_type !== 'configurable' &&
          line.available_bundle?.pricing_mode !== 'sum_minus_discount',
      )
      .map((line) => ({
        line,
        unitId: line.product_variant_unit_id,
        qty: Number(line.quantity),
      }))
    if (snapshot.length === 0) return

    const capturedPriceListId = activePriceListId?.value ?? null
    const seq = ++batchRepriceSeq

    try {
      const results = await salesService.resolvePricesBatch({
        branch_id: selectedBranchId.value,
        price_list_id: capturedPriceListId,
        items: snapshot.map((s) => ({
          product_variant_unit_id: s.unitId,
          quantity: s.qty,
        })),
      })

      if (seq !== batchRepriceSeq || capturedPriceListId !== (activePriceListId?.value ?? null)) {
        return
      }

      for (const res of results) {
        const target = snapshot[res.index]
        if (!target) continue
        if (
          target.line.product_variant_unit_id === target.unitId &&
          Number(target.line.quantity) === target.qty
        ) {
          target.line.unit_price = Number(res.price)
          target.line.pricing_source = res.source
        }
      }
    } catch {
      // ignore silent batch reprice errors
    }
  }

  function scheduleResolveLinePrice(line: CartLine, immediate = false) {
    if (!selectedBranchId.value || !line.product_variant_unit_id || Number(line.quantity) <= 0) return

    const existingTimer = priceResolveTimers.get(line.key)
    if (existingTimer) clearTimeout(existingTimer)

    if (immediate) {
      void resolveLinePriceNow(line)
    } else {
      pendingPriceLines.set(line.key, line)
      priceResolveTimers.set(line.key, setTimeout(() => void resolveLinePriceNow(line), 250))
    }
  }

  async function flushPendingPriceResolutions() {
    if (pendingPriceLines.size === 0) return
    const linesToResolve = Array.from(pendingPriceLines.values())
    for (const timer of priceResolveTimers.values()) {
      clearTimeout(timer)
    }
    priceResolveTimers.clear()
    pendingPriceLines.clear()
    await Promise.all(linesToResolve.map((line) => resolveLinePriceNow(line)))
  }

  function addToCart(
    item: PosCatalogItem,
    variantUnitId?: number,
    extra?: {
      modifiers?: SelectedCartModifier[]
      bundleSelections?: SelectedBundleComponent[]
      bundleUnitPrice?: number
      notes?: string
      quantity?: number
    },
  ) {
    const unit = variantUnitId
      ? item.units.find((u) => u.product_variant_unit_id === variantUnitId) ?? item.units[0]
      : item.units[0]
    if (!unit) return

    const modifiers = extra?.modifiers ?? []
    const modifiersTotal = roundMoney(
      modifiers.reduce((sum, m) => sum + Number(m.price_adjustment || 0) * Number(m.quantity || 1), 0),
    )

    const bundleSelections: SelectedBundleComponent[] = extra?.bundleSelections
      ? extra.bundleSelections
      : item.bundle?.bundle_type === 'fixed'
        ? item.bundle.fixed_items.map((fi) => ({
            product_bundle_group_id: null,
            product_bundle_item_id: fi.id,
            group_name: null,
            product_name: fi.product_name,
            variant_name: fi.variant_name,
            unit_name: fi.unit_name,
            quantity: fi.quantity,
            upcharge_amount: fi.upcharge_amount,
            resolved_price: fi.resolved_price,
          }))
        : []

    const addQty = Math.max(1, Number(extra?.quantity ?? 1))
    const trimmedNotes = (extra?.notes ?? '').trim()
    const resolvedUnitPrice = extra?.bundleUnitPrice !== undefined ? extra.bundleUnitPrice : unit.resolved_price

    const key = buildCartLineKey(item.product_variant_id, unit.product_variant_unit_id, modifiers, bundleSelections)
    const existing = cart.value.find((c) => c.key === key && c.notes.trim() === trimmedNotes)
    const currentBaseQty = cartBaseQtyByVariant.value.get(item.product_variant_id) ?? 0
    const nextBaseQty = Number((currentBaseQty + unit.conversion_value * addQty).toFixed(4))

    if (existing) {
      existing.quantity = Number((existing.quantity + addQty).toFixed(4))
      existing.on_hand_stock = item.on_hand_stock
      if (item.available_stock !== undefined) {
        existing.bundle_available_stock = item.available_stock
        if (item.has_recipe) {
          existing.recipe_available_stock = item.available_stock
        }
      }
      scheduleResolveLinePrice(existing)
    } else {
      const uniqueKey = cart.value.some((c) => c.key === key) ? `${key}-n${Date.now()}` : key
      cart.value.push({
        key: uniqueKey,
        product_variant_id: item.product_variant_id,
        product_variant_unit_id: unit.product_variant_unit_id,
        product_name: item.product_name,
        variant_name: item.variant_name,
        sku: item.sku,
        unit_name: unit.unit_name,
        conversion_value: unit.conversion_value,
        quantity: addQty,
        unit_price: resolvedUnitPrice,
        modifiers,
        modifiers_total: modifiersTotal,
        tax_rate: item.tax_rate,
        tax_type: item.tax_type ?? 'exclusive',
        is_taxable: item.is_taxable,
        discount_type: 'none',
        discount_value: 0,
        show_discount: false,
        notes: trimmedNotes,
        show_notes: false,
        track_stock: item.track_stock,
        has_recipe: item.has_recipe ?? false,
        recipe_available_stock: item.has_recipe ? (item.available_stock ?? null) : null,
        on_hand_stock: item.on_hand_stock,
        send_to_kitchen: item.send_to_kitchen ?? true,
        pricing_source: unit.pricing_source,
        available_units: item.units,
        available_modifier_groups: item.modifier_groups ?? [],
        bundle_type: item.bundle?.bundle_type ?? null,
        bundle_selections: bundleSelections,
        available_bundle: item.bundle ?? null,
        bundle_available_stock: item.available_stock ?? null,
      })
    }

    const effStock =
      item.bundle?.bundle_type === 'fixed'
        ? (item.available_stock ?? null)
        : item.has_recipe
          ? (item.available_stock ?? null)
          : item.track_stock
            ? item.on_hand_stock
            : null
    if (effStock !== null && nextBaseQty > effStock) {
      toast.warning(`Stok "${item.product_name}" tidak mencukupi (tersedia ${effStock}).`)
    }
  }

  function updateLineBundle(
    lineKey: string,
    selections: SelectedBundleComponent[],
    unitPrice: number,
    notes: string,
    quantity?: number,
  ) {
    const line = cart.value.find((l) => l.key === lineKey)
    if (!line) return
    line.bundle_selections = selections
    line.unit_price = unitPrice
    line.notes = notes.trim().slice(0, 255)
    if (quantity && quantity > 0) {
      line.quantity = Number(quantity.toFixed(4))
    }
    const baseKey = buildCartLineKey(line.product_variant_id, line.product_variant_unit_id, line.modifiers, selections)
    line.key = cart.value.some((c) => c !== line && c.key === baseKey) ? `${baseKey}-n${Date.now()}` : baseKey
  }

  function updateLineModifiers(
    lineKey: string,
    modifiers: SelectedCartModifier[],
    notes: string,
    quantity?: number,
  ) {
    const line = cart.value.find((l) => l.key === lineKey)
    if (!line) return
    line.modifiers = modifiers
    line.modifiers_total = roundMoney(
      modifiers.reduce((sum, m) => sum + Number(m.price_adjustment || 0) * Number(m.quantity || 1), 0),
    )
    line.notes = notes.trim().slice(0, 255)
    if (quantity && quantity > 0) {
      line.quantity = Number(quantity.toFixed(4))
    }
    const baseKey = buildCartLineKey(line.product_variant_id, line.product_variant_unit_id, modifiers)
    line.key = cart.value.some((c) => c !== line && c.key === baseKey) ? `${baseKey}-n${Date.now()}` : baseKey
    scheduleResolveLinePrice(line, true)
  }

  function changeLineUnit(line: CartLine, newUnitId: number) {
    const unit = line.available_units.find((u) => u.product_variant_unit_id === newUnitId)
    if (!unit) return

    const oldKey = line.key
    const nextKey = `${line.product_variant_id}-${unit.product_variant_unit_id}`
    if (nextKey === oldKey) return

    const existingTarget = cart.value.find((c) => c.key === nextKey && c !== line)
    if (existingTarget) {
      existingTarget.quantity = Number((existingTarget.quantity + line.quantity).toFixed(4))
      removeLine(oldKey)
      scheduleResolveLinePrice(existingTarget, true)
      return
    }

    const oldTimer = priceResolveTimers.get(oldKey)
    if (oldTimer) {
      clearTimeout(oldTimer)
      priceResolveTimers.delete(oldKey)
      pendingPriceLines.delete(oldKey)
    }

    line.product_variant_unit_id = unit.product_variant_unit_id
    line.unit_name = unit.unit_name
    line.conversion_value = unit.conversion_value
    line.unit_price = unit.resolved_price
    line.pricing_source = unit.pricing_source
    line.key = nextKey
    scheduleResolveLinePrice(line, true)
  }

  function adjustQty(line: CartLine, delta: number) {
    const current = Number(line.quantity || 0)
    const next = delta > 0
      ? Math.floor(current) + Math.round(delta)
      : Math.ceil(current) + Math.round(delta)
    if (next <= 0) {
      removeLine(line.key)
    } else {
      line.quantity = next
      scheduleResolveLinePrice(line)
    }
  }

  function updateLineQty(key: string, quantity: number) {
    const line = cart.value.find((l) => l.key === key)
    if (!line) return
    const decimalEnabled = allowDecimalQty ? Boolean(allowDecimalQty.value) : true
    if (!Number.isFinite(quantity) || quantity <= 0) {
      line.quantity = 1
    } else if (!decimalEnabled) {
      line.quantity = Math.max(1, Math.round(quantity))
    } else {
      line.quantity = Number(quantity.toFixed(4))
    }
    scheduleResolveLinePrice(line)
  }

  function toggleLineNotes(key: string) {
    const line = cart.value.find((l) => l.key === key)
    if (!line) return
    line.show_notes = !line.show_notes
  }

  function updateLineNotes(key: string, notes: string) {
    const line = cart.value.find((l) => l.key === key)
    if (!line) return
    line.notes = notes.slice(0, 255)
  }

  function toggleLineDiscount(key: string) {
    const line = cart.value.find((l) => l.key === key)
    if (!line) return
    line.show_discount = !line.show_discount
  }

  function updateLineDiscountType(key: string, type: SalesDiscountType) {
    const line = cart.value.find((l) => l.key === key)
    if (!line) return
    line.sales_discount_id = null
    line.discount_type = type
    if (type === 'none') {
      line.discount_value = 0
    } else if (type === 'percentage' && line.discount_value > 100) {
      line.discount_value = 100
    }
  }

  function updateLineDiscountValue(key: string, value: number) {
    const line = cart.value.find((l) => l.key === key)
    if (!line) return
    line.sales_discount_id = null
    const safe = !Number.isFinite(value) ? 0 : Math.max(0, value)
    line.discount_value = line.discount_type === 'percentage' ? Math.min(100, safe) : safe
  }

  function selectLineDiscountPreset(key: string, preset: SalesDiscount | null) {
    const line = cart.value.find((l) => l.key === key)
    if (!line) return
    if (!preset || line.sales_discount_id === preset.id) {
      line.sales_discount_id = null
      line.discount_type = 'none'
      line.discount_value = 0
      return
    }
    line.sales_discount_id = preset.id
    line.discount_type = preset.discount_type
    line.discount_value = Number(preset.discount_value || 0)
  }

  function removeLine(key: string) {
    const timer = priceResolveTimers.get(key)
    if (timer) {
      clearTimeout(timer)
      priceResolveTimers.delete(key)
    }
    pendingPriceLines.delete(key)
    cart.value = cart.value.filter((l) => l.key !== key)
  }

  function clearCart() {
    clearAllPriceResolveTimers()
    cart.value = []
    onResetCustomer()
    orderDiscountId.value = null
    orderDiscountType.value = 'none'
    orderDiscountValue.value = 0
    voucherCode.value = ''
    serverPricingPreview.value = null
    showOrderDiscount.value = false
    showOrderNotes.value = false
    orderNotes.value = ''
    resumingHeldId.value = null
    checkoutIdempotencyKey.value = null
  }

  function loadCartFromHeldTransaction(tx: SalesTransaction) {
    clearAllPriceResolveTimers()
    resumingHeldId.value = tx.id
    orderDiscountId.value = null
    orderDiscountType.value = tx.discount_type
    orderDiscountValue.value = tx.discount_value
    voucherCode.value = ''
    serverPricingPreview.value = null
    showOrderDiscount.value = false
    orderNotes.value = tx.notes || ''
    showOrderNotes.value = false
    checkoutIdempotencyKey.value = null

    cart.value = (tx.items || []).map((item) => {
      const catalogItem = catalogByVariant.value.get(item.product_variant_id)
      const fallbackUnit = {
        product_variant_unit_id: item.product_variant_unit_id,
        unit_id: 0,
        unit_name: item.unit_name,
        unit_code: item.unit_code,
        conversion_value: item.conversion_value,
        is_base: item.conversion_value === 1,
        barcode: null,
        default_price: item.unit_price,
        resolved_price: item.unit_price,
        pricing_source: 'held',
      }
      const availableUnits = catalogItem?.units?.length
        ? catalogItem.units.some((u) => u.product_variant_unit_id === item.product_variant_unit_id)
          ? catalogItem.units
          : [fallbackUnit, ...catalogItem.units]
        : [fallbackUnit]

      const modifiers: SelectedCartModifier[] = (item.modifiers ?? [])
        .filter((m) => m.modifier_option_id !== null)
        .map((m) => ({
          modifier_group_id: m.modifier_group_id ?? 0,
          modifier_group_name: m.modifier_group_name,
          modifier_option_id: m.modifier_option_id!,
          modifier_option_name: m.modifier_option_name,
          price_adjustment: Number(m.price_adjustment || 0),
          quantity: Number(m.quantity || 1),
        }))
      const modifiersTotal = Number(
        item.modifiers_total ??
          modifiers.reduce((sum, m) => sum + m.price_adjustment * m.quantity, 0),
      )

      const bundleSelections: SelectedBundleComponent[] = (item.components ?? []).map((c) => ({
        product_bundle_group_id: c.product_bundle_group_id,
        product_bundle_item_id: c.product_bundle_item_id ?? 0,
        group_name: c.group_name,
        product_name: c.product_name,
        variant_name: c.variant_name,
        unit_name: c.unit_name,
        quantity: item.quantity > 0 ? Number((c.quantity / item.quantity).toFixed(4)) : c.quantity,
        upcharge_amount: Number(c.upcharge_amount || 0),
        resolved_price: 0,
      }))

      return {
        key: `${buildCartLineKey(item.product_variant_id, item.product_variant_unit_id, modifiers, bundleSelections)}-h${item.id}`,
        product_variant_id: item.product_variant_id,
        product_variant_unit_id: item.product_variant_unit_id,
        product_name: item.product_name,
        variant_name: item.variant_name,
        sku: item.sku,
        unit_name: item.unit_name,
        conversion_value: item.conversion_value,
        quantity: item.quantity,
        unit_price: item.unit_price,
        modifiers,
        modifiers_total: modifiersTotal,
        tax_rate: item.tax_rate,
        tax_type: catalogItem?.tax_type ?? 'exclusive',
        is_taxable: item.tax_rate > 0,
        discount_type: item.discount_type,
        discount_value: item.discount_value,
        show_discount: item.discount_type !== 'none' && item.discount_value > 0,
        notes: item.notes ?? '',
        show_notes: Boolean(item.notes && item.notes.trim().length > 0),
        track_stock: catalogItem ? catalogItem.track_stock : true,
        on_hand_stock: catalogItem ? catalogItem.on_hand_stock : null,
        course_number: Number(item.course_number ?? 1),
        is_held_for_kitchen: Boolean(item.is_held_for_kitchen ?? false),
        send_to_kitchen: item.send_to_kitchen !== undefined ? Boolean(item.send_to_kitchen) : (catalogItem?.send_to_kitchen ?? true),
        sent_to_kitchen_qty: Number(item.sent_to_kitchen_qty ?? 0),
        available_units: availableUnits,
        available_modifier_groups: catalogItem?.modifier_groups ?? [],
        bundle_type: catalogItem?.bundle?.bundle_type ?? (bundleSelections.some((s) => s.product_bundle_group_id !== null) ? 'configurable' : bundleSelections.length > 0 ? 'fixed' : null),
        bundle_selections: bundleSelections,
        available_bundle: catalogItem?.bundle ?? null,
        bundle_available_stock: catalogItem?.available_stock ?? null,
      }
    })
  }

  return {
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
    lineSubtotal,
    lineDiscountAmount,
    lineNetTotal,
    scheduleResolveLinePrice,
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
  }
}
