const dateFormatter = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

const dateTimeFormatter = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

/**
 * Mengembalikan tanggal lokal dalam format YYYY-MM-DD (menghindari pergeseran tanggal UTC).
 */
export function toLocalIsoDate(date: Date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * Format tanggal lokal Indonesia lengkap (contoh: "29 November 2026").
 */
export function formatIndonesianDate(value: string | null | undefined): string {
  if (!value) return '—'
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim())
  if (match) {
    const parsed = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    return Number.isNaN(parsed.getTime()) ? value : dateFormatter.format(parsed)
  }
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : dateFormatter.format(parsed)
}

/**
 * Format timestamp lengkap dengan jam lokal Indonesia.
 */
export function formatIndonesianDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : dateTimeFormatter.format(parsed)
}

export function formatPurchaseRequestSource(source: string | null | undefined): string {
  switch (source) {
    case 'low_stock':
      return 'Stok Minimum'
    case 'stock_request':
      return 'Permintaan Stok'
    default:
      return 'Manual'
  }
}

/**
 * Parse angka/string desimal ke skala integer BigInt tanpa drift floating-point.
 */
export function scaleToBigInt(value: number | string | null | undefined, scale: number): bigint {
  if (value === null || value === undefined || value === '') return 0n
  const raw = typeof value === 'number'
    ? (Number.isFinite(value) ? value.toFixed(scale) : '0')
    : value.trim()

  if (!raw) return 0n

  const negative = raw.startsWith('-')
  const unsigned = negative ? raw.slice(1) : raw
  if (!/^\d+(\.\d+)?$/.test(unsigned)) {
    const num = Number(raw)
    if (!Number.isFinite(num)) return 0n
    return scaleToBigInt(num.toFixed(scale), scale)
  }

  const [intPart = '0', fracPart = ''] = unsigned.split('.')
  const paddedFrac = fracPart.slice(0, scale).padEnd(scale, '0')
  let scaled = BigInt(`${intPart}${paddedFrac}`)

  // Round HALF_UP when fractional digits exceed target scale
  if (fracPart.length > scale && Number(fracPart[scale] ?? '0') >= 5) {
    scaled += 1n
  }

  return negative ? -scaled : scaled
}

/**
 * Pembagian integer BigInt dengan pembulatan HALF_UP.
 */
export function roundHalfUpDiv(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) return 0n
  const negative = (numerator < 0n) !== (denominator < 0n)
  const absNum = numerator < 0n ? -numerator : numerator
  const absDen = denominator < 0n ? -denominator : denominator
  const quotient = absNum / absDen
  const remainder = absNum % absDen
  const rounded = remainder * 2n >= absDen ? quotient + 1n : quotient
  return negative ? -rounded : rounded
}

/**
 * Perkalian qty * unitPrice dalam skala integer BigInt (hasil dibulatkan HALF_UP ke 2 desimal).
 */
export function multiplyMoneyHalfUp(
  qty: number | string | null | undefined,
  unitPrice: number | string | null | undefined,
): number {
  const scaledQty = scaleToBigInt(qty, 4)
  const scaledPrice = scaleToBigInt(unitPrice, 4)
  const product = scaledQty * scaledPrice // scale 8
  const cents = roundHalfUpDiv(product, 1_000_000n) // -> scale 2 (cents)
  return Number(cents) / 100
}

/**
 * Kalkulasi basis, pajak, dan total baris secara integer-scaled (bebas drift float JS).
 */
export function calculateTaxBreakdown(
  qty: number | string | null | undefined,
  unitPrice: number | string | null | undefined,
  taxRate: number | string | null | undefined,
  isTaxInclusive: boolean,
): { basis: number; tax: number; total: number } {
  const scaledQty = scaleToBigInt(qty, 4)
  const scaledPrice = scaleToBigInt(unitPrice, 4)
  const grossCents = roundHalfUpDiv(scaledQty * scaledPrice, 1_000_000n) // scale 2
  const scaledRate = scaleToBigInt(taxRate, 4) // rate% * 10^4

  if (scaledRate <= 0n) {
    const val = Number(grossCents) / 100
    return { basis: val, tax: 0, total: val }
  }

  if (isTaxInclusive) {
    // basis = gross / (1 + rate / 100) = gross * 1_000_000 / (1_000_000 + scaledRate)
    const denom = 1_000_000n + scaledRate
    const basisCents = roundHalfUpDiv(grossCents * 1_000_000n, denom)
    const taxCents = grossCents - basisCents
    return {
      basis: Number(basisCents) / 100,
      tax: Number(taxCents) / 100,
      total: Number(grossCents) / 100,
    }
  }

  // exclusive: tax = gross * rate / 100
  const taxCents = roundHalfUpDiv(grossCents * scaledRate, 1_000_000n)
  const totalCents = grossCents + taxCents
  return {
    basis: Number(grossCents) / 100,
    tax: Number(taxCents) / 100,
    total: Number(totalCents) / 100,
  }
}

export function scaleBigIntToNumber(scaled: bigint, scale: number = 4): number {
  const divisor = 10 ** scale
  return Number(scaled) / divisor
}

export function multiplyQtyByConversion(
  unitQuantity: number | string | null | undefined,
  conversionRate: number | string | null | undefined,
): number {
  const qty = scaleToBigInt(unitQuantity, 4)
  const rate = scaleToBigInt(conversionRate ?? 1, 6)
  if (qty <= 0n || rate <= 0n) return 0
  const base4 = roundHalfUpDiv(qty * rate, 1_000_000n)
  return scaleBigIntToNumber(base4, 4)
}

export function sumScaledMoney(values: Array<number | string | null | undefined>): number {
  let total4 = 0n
  for (const val of values) {
    total4 += scaleToBigInt(val, 4)
  }
  return scaleBigIntToNumber(total4, 4)
}

export interface PurchaseCalcHeaderInput {
  discount_type: 'percent' | 'amount' | ''
  discount_value: number | string | null | undefined
  is_tax_inclusive: boolean
}

export interface PurchaseCalcLineInput {
  unit_quantity: number | string | null | undefined
  unit_price: number | string | null | undefined
  discount_type: 'percent' | 'amount' | ''
  discount_value: number | string | null | undefined
  tax_rate: number | string | null | undefined
}

export interface PurchaseCalcLineResult {
  gross: number
  afterItem: number
  subtotal: number
  tax: number
  lineTotal: number
  discountExceedsGross: boolean
}

export interface PurchaseCalcResult {
  lines: PurchaseCalcLineResult[]
  gross: number
  itemsSubtotal: number
  itemDiscount: number
  basis: number
  discount: number
  tax: number
  total: number
  headerDiscountExceedsBasis: boolean
}

/**
 * Kalkulasi PO/GR di frontend menggunakan integer-scaled BigInt dengan pembulatan HALF_UP
 * agar paritas perhitungan selaras dengan PurchaseCalculator.php di backend.
 */
export function calculatePurchaseDocument(
  header: PurchaseCalcHeaderInput,
  lines: PurchaseCalcLineInput[],
): PurchaseCalcResult {
  const stagedLines: Array<{
    gross4: bigint
    itemDiscount4: bigint
    afterItem4: bigint
    taxRate4: bigint
    discountExceedsGross: boolean
  }> = []

  for (const line of lines) {
    const rawQty4 = scaleToBigInt(line.unit_quantity, 4)
    const rawPrice4 = scaleToBigInt(line.unit_price, 4)
    const qty4 = rawQty4 > 0n ? rawQty4 : 0n
    const price4 = rawPrice4 > 0n ? rawPrice4 : 0n
    const gross4 = roundHalfUpDiv(qty4 * price4, 10_000n)

    let itemDiscount4 = 0n
    let discountExceedsGross = false
    const rawDiscVal4 = scaleToBigInt(line.discount_value, 4)
    const discVal4 = rawDiscVal4 > 0n ? rawDiscVal4 : 0n

    if (line.discount_type === 'percent') {
      const clampedPct4 = discVal4 > 1_000_000n ? 1_000_000n : discVal4
      itemDiscount4 = roundHalfUpDiv(gross4 * clampedPct4, 1_000_000n)
    } else if (line.discount_type === 'amount') {
      discountExceedsGross = discVal4 > gross4
      itemDiscount4 = discountExceedsGross ? gross4 : discVal4
    }

    const afterItem4 = gross4 - itemDiscount4
    const rawTaxRate4 = scaleToBigInt(line.tax_rate, 4)
    const taxRate4 = rawTaxRate4 > 0n ? rawTaxRate4 : 0n

    stagedLines.push({
      gross4,
      itemDiscount4,
      afterItem4,
      taxRate4,
      discountExceedsGross,
    })
  }

  let basis4 = 0n
  for (const s of stagedLines) {
    basis4 += s.afterItem4
  }

  let headerDiscount4 = 0n
  let headerDiscountExceedsBasis = false
  const rawHeaderDiscVal4 = scaleToBigInt(header.discount_value, 4)
  const headerDiscVal4 = rawHeaderDiscVal4 > 0n ? rawHeaderDiscVal4 : 0n

  if (header.discount_type === 'percent') {
    const clampedPct4 = headerDiscVal4 > 1_000_000n ? 1_000_000n : headerDiscVal4
    headerDiscount4 = roundHalfUpDiv(basis4 * clampedPct4, 1_000_000n)
  } else if (header.discount_type === 'amount') {
    headerDiscountExceedsBasis = headerDiscVal4 > basis4
    headerDiscount4 = headerDiscountExceedsBasis ? basis4 : headerDiscVal4
  }

  const allocations: bigint[] = stagedLines.map(() => 0n)
  if (headerDiscount4 > 0n && basis4 > 0n && stagedLines.length > 0) {
    let holder = 0
    for (let i = 1; i < stagedLines.length; i++) {
      const candidate = stagedLines[i]
      const currentHolder = stagedLines[holder]
      if (candidate && currentHolder && candidate.afterItem4 > currentHolder.afterItem4) {
        holder = i
      }
    }

    let allocatedSum = 0n
    for (let i = 0; i < stagedLines.length; i++) {
      const row = stagedLines[i]
      if (!row || i === holder || row.afterItem4 <= 0n) continue
      const share = roundHalfUpDiv(headerDiscount4 * row.afterItem4, basis4)
      allocations[i] = share
      allocatedSum += share
    }
    allocations[holder] = headerDiscount4 - allocatedSum
  }

  let itemsSubtotal4 = 0n
  let itemDiscountEx4 = 0n
  let discountTotal4 = 0n
  let taxTotal4 = 0n
  let grandTotal4 = 0n

  const resultLines: PurchaseCalcLineResult[] = stagedLines.map((row, idx) => {
    const alloc4 = allocations[idx] ?? 0n
    const net4 = row.afterItem4 - alloc4
    const safeNet4 = net4 > 0n ? net4 : 0n

    let subtotal4: bigint
    let tax4: bigint
    let lineTotal4: bigint
    let rowItemDiscEx4: bigint
    let rowAllocEx4: bigint

    if (!header.is_tax_inclusive) {
      subtotal4 = safeNet4
      tax4 = roundHalfUpDiv(subtotal4 * row.taxRate4, 1_000_000n)
      lineTotal4 = subtotal4 + tax4
      rowItemDiscEx4 = row.itemDiscount4
      rowAllocEx4 = alloc4
    } else {
      const divisor = 1_000_000n + row.taxRate4
      lineTotal4 = safeNet4
      subtotal4 = roundHalfUpDiv(safeNet4 * 1_000_000n, divisor)
      tax4 = lineTotal4 - subtotal4
      rowItemDiscEx4 = roundHalfUpDiv(row.itemDiscount4 * 1_000_000n, divisor)
      rowAllocEx4 = roundHalfUpDiv(alloc4 * 1_000_000n, divisor)
    }

    itemsSubtotal4 += subtotal4 + rowAllocEx4
    itemDiscountEx4 += rowItemDiscEx4
    discountTotal4 += rowAllocEx4
    taxTotal4 += tax4
    grandTotal4 += lineTotal4

    return {
      gross: scaleBigIntToNumber(row.gross4, 4),
      afterItem: scaleBigIntToNumber(row.afterItem4, 4),
      subtotal: scaleBigIntToNumber(subtotal4, 4),
      tax: scaleBigIntToNumber(tax4, 4),
      lineTotal: scaleBigIntToNumber(lineTotal4, 4),
      discountExceedsGross: row.discountExceedsGross,
    }
  })

  const grossExTotal4 = itemsSubtotal4 + itemDiscountEx4

  return {
    lines: resultLines,
    gross: scaleBigIntToNumber(grossExTotal4, 4),
    itemsSubtotal: scaleBigIntToNumber(itemsSubtotal4, 4),
    itemDiscount: scaleBigIntToNumber(itemDiscountEx4, 4),
    basis: scaleBigIntToNumber(basis4, 4),
    discount: scaleBigIntToNumber(discountTotal4, 4),
    tax: scaleBigIntToNumber(taxTotal4, 4),
    total: scaleBigIntToNumber(grandTotal4, 4),
    headerDiscountExceedsBasis,
  }
}
