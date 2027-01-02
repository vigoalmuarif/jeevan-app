import type { CashierShift, CashierShiftSummary, SalesTransaction } from '@/modules/sales/types/sales.types'
import { formatDateTime, formatRupiah } from '@/modules/sales/utils/format'
import type { ResolvedPrintTemplate } from '@/modules/settings/types/print-template.types'

const ESC = 0x1b
const GS = 0x1d
const LF = 0x0a

const textEncoder = new TextEncoder()

/**
 * Pure TypeScript ESC/POS binary command builder (zero external dependencies).
 * Compatible with 58mm (32 columns) and 80mm (48 columns) thermal printers.
 */
export class EscPosBuilder {
  private chunks: number[] = []
  private readonly cols: number

  constructor(paperWidth: '58mm' | '80mm' = '80mm') {
    this.cols = paperWidth === '58mm' ? 32 : 48
  }

  init(): this {
    this.chunks.push(ESC, 0x40)
    return this
  }

  align(mode: 'left' | 'center' | 'right'): this {
    const n = mode === 'center' ? 1 : mode === 'right' ? 2 : 0
    this.chunks.push(ESC, 0x61, n)
    return this
  }

  bold(on: boolean): this {
    this.chunks.push(ESC, 0x45, on ? 1 : 0)
    return this
  }

  size(scale: 'normal' | 'tall' | 'wide' | 'large'): this {
    const n =
      scale === 'large' ? 0x11 : scale === 'tall' ? 0x01 : scale === 'wide' ? 0x10 : 0x00
    this.chunks.push(GS, 0x21, n)
    return this
  }

  text(value: string): this {
    const asciiSafe = normalizePrinterText(value)
    const encoded = textEncoder.encode(asciiSafe)
    for (let i = 0; i < encoded.length; i++) {
      this.chunks.push(encoded[i]!)
    }
    return this
  }

  line(value = ''): this {
    if (value !== '') {
      this.text(value)
    }
    this.chunks.push(LF)
    return this
  }

  wrappedLines(value: string, indent = ''): this {
    const clean = normalizePrinterText(value)
    const maxWidth = Math.max(8, this.cols - indent.length)
    const words = clean.split(/\s+/)
    let current = ''

    for (const word of words) {
      if (current === '') {
        current = word
      } else if (current.length + 1 + word.length <= maxWidth) {
        current += ' ' + word
      } else {
        this.line(indent + current)
        current = word
      }
    }

    if (current !== '') {
      this.line(indent + current)
    }
    return this
  }

  columns(left: string, right: string): this {
    const l = normalizePrinterText(left)
    const r = normalizePrinterText(right)
    const space = this.cols - l.length - r.length
    if (space >= 1) {
      this.line(l + ' '.repeat(space) + r)
    } else {
      const maxLeft = Math.max(4, this.cols - r.length - 1)
      this.line(l.slice(0, maxLeft) + ' ' + r)
    }
    return this
  }

  divider(char: '-' | '=' = '-'): this {
    this.line(char.repeat(this.cols))
    return this
  }

  feed(lines = 3): this {
    this.chunks.push(ESC, 0x64, Math.max(0, Math.min(10, lines)))
    return this
  }

  cut(): this {
    // Partial cut with feed (GS V 66 0)
    this.chunks.push(GS, 0x56, 0x42, 0x00)
    return this
  }

  openCashDrawer(): this {
    // Standard drawer kick pulse on pin 2 (ESC p 0 25 250)
    this.chunks.push(ESC, 0x70, 0x00, 0x19, 0xfa)
    return this
  }

  qrCode(data: string, moduleSize = 5): this {
    const bytes = textEncoder.encode(data)
    const storeLen = bytes.length + 3
    const pL = storeLen & 0xff
    const pH = (storeLen >> 8) & 0xff

    // Model 2
    this.chunks.push(GS, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00)
    // Module size
    this.chunks.push(GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, Math.max(3, Math.min(8, moduleSize)))
    // Error correction level M (49)
    this.chunks.push(GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, 0x31)
    // Store data
    this.chunks.push(GS, 0x28, 0x6b, pL, pH, 0x31, 0x50, 0x30)
    for (let i = 0; i < bytes.length; i++) {
      this.chunks.push(bytes[i]!)
    }
    // Print QR
    this.chunks.push(GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30)
    this.chunks.push(LF)
    return this
  }

  build(): Uint8Array {
    return new Uint8Array(this.chunks)
  }
}

function normalizePrinterText(input: string): string {
  return input
    .replace(/×/g, 'x')
    .replace(/·/g, '-')
    .replace(/—/g, '-')
    .replace(/–/g, '-')
    .replace(/[^\x20-\x7E]/g, ' ')
}

export interface EscPosReceiptOptions {
  paperWidth: '58mm' | '80mm'
  isReprint?: boolean
  openCashDrawer?: boolean
  autoCut?: boolean
}

export function buildThermalReceiptEscPos(
  tx: SalesTransaction,
  resolved: ResolvedPrintTemplate | null,
  options: EscPosReceiptOptions,
): Uint8Array {
  const cfg = resolved?.config
  const b = new EscPosBuilder(options.paperWidth).init()

  const isPreBill = tx.status === 'held'
  const showReprint = Boolean(options.isReprint && (cfg?.behavior.show_reprint_label ?? true))

  b.align('center')

  if (isPreBill) {
    b.bold(true).line('*** PRE-BILL / CEK TAGIHAN ***').bold(false)
    b.line('Bukan Bukti Pembayaran')
  } else if (showReprint) {
    b.bold(true).line('*** CETAK ULANG (COPY) ***').bold(false)
  }

  b.bold(true)
    .size('tall')
    .line((tx.branch?.name || 'JEEVAN POS').toUpperCase())
    .size('normal')
    .bold(false)

  for (const headerLine of cfg?.branding.header_lines ?? []) {
    b.wrappedLines(headerLine)
  }

  if ((cfg?.display.show_branch_address ?? true) && tx.branch?.address) {
    b.wrappedLines(tx.branch.address)
  }
  if ((cfg?.display.show_branch_phone ?? true) && tx.branch?.phone) {
    b.line(`Telp: ${tx.branch.phone}`)
  }

  if (tx.queue_number) {
    b.bold(true).size('large').line(`ANTRIAN: ${tx.queue_number}`).size('normal').bold(false)
  }

  if (tx.order_type && tx.order_type !== 'retail') {
    const parts = [tx.order_type_label || tx.order_type]
    if (tx.sales_channel) parts.push(tx.sales_channel)
    if (tx.dining_table) parts.push(`MEJA ${tx.dining_table.code}`)
    b.bold(true).line(`[ ${parts.join(' - ')} ]`).bold(false)
  }

  b.line(tx.transaction_number)
  b.line(formatDateTime(tx.sold_at || tx.created_at))

  b.align('left')
  if ((cfg?.display.show_cashier ?? true) && tx.creator?.name) {
    b.line(`Kasir: ${tx.creator.name}`)
  }
  if ((cfg?.display.show_customer ?? true) && tx.customer?.name) {
    b.line(`Pelanggan: ${tx.customer.name}`)
  }

  b.divider('-')

  for (const item of tx.items ?? []) {
    const title = item.variant_name
      ? `${item.product_name} (${item.variant_name})`
      : item.product_name
    b.bold(true).wrappedLines(title).bold(false)

    const unitPriceWithMod = item.unit_price + (item.modifiers_total || 0)
    b.columns(
      `${item.quantity} ${item.unit_name} x ${formatRupiah(unitPriceWithMod)}`,
      formatRupiah(item.total),
    )

    if ((cfg?.display.show_discount_detail ?? true) && item.discount_amount > 0) {
      b.columns('  Diskon Item', `-${formatRupiah(item.discount_amount)}`)
    }

    for (const mod of item.modifiers ?? []) {
      const modPrice = mod.subtotal > 0 ? `+${formatRupiah(mod.subtotal)}` : ''
      b.columns(`  + ${mod.modifier_option_name}`, modPrice)
    }

    if ((cfg?.display.show_notes ?? true) && item.notes) {
      b.wrappedLines(`* ${item.notes}`, '  ')
    }
  }

  b.divider('-')

  b.columns('Subtotal', formatRupiah(tx.subtotal))
  if ((cfg?.display.show_discount_detail ?? true) && tx.discount_amount > 0) {
    if (tx.applied_discounts && tx.applied_discounts.length > 0) {
      for (const disc of tx.applied_discounts) {
        const label = disc.source_code ? `${disc.name} (${disc.source_code})` : disc.name
        b.columns(label, `-${formatRupiah(disc.discount_amount)}`)
      }
    } else {
      b.columns('Total Diskon', `-${formatRupiah(tx.discount_amount)}`)
    }
  }
  if ((tx.service_charge_amount || 0) > 0) {
    b.columns(
      `Service (${tx.service_charge_rate || 0}%)`,
      formatRupiah(tx.service_charge_amount || 0),
    )
  }
  if ((cfg?.display.show_tax_breakdown ?? true) && tx.tax_amount > 0) {
    b.columns('Pajak / PB1', formatRupiah(tx.tax_amount))
  }

  b.divider('=')
  b.bold(true).size('tall').columns('TOTAL', formatRupiah(tx.grand_total)).size('normal').bold(false)
  b.divider('-')

  if (isPreBill) {
    b.align('center').bold(true).line('STATUS: BELUM DIBAYAR (OPEN BILL)').bold(false).align('left')
  } else {
    for (const pay of tx.payments ?? []) {
      const label = pay.reference_number
        ? `${pay.payment_method_label} (${pay.reference_number})`
        : pay.payment_method_label
      b.columns(label, formatRupiah(pay.amount))
    }
    b.bold(true).columns('Kembalian', formatRupiah(tx.change_amount)).bold(false)
  }

  if ((cfg?.display.show_notes ?? true) && tx.notes) {
    b.divider('-')
    b.wrappedLines(`Catatan: ${tx.notes}`)
  }

  const footerLines = cfg?.branding.footer_lines?.length
    ? cfg.branding.footer_lines
    : ['Terima kasih atas kunjungan Anda!']

  b.divider('-').align('center')
  for (const footer of footerLines) {
    b.wrappedLines(footer)
  }

  if (cfg?.display.show_qr && tx.transaction_number) {
    b.qrCode(tx.transaction_number, 5)
  }

  b.feed(3)

  if (options.openCashDrawer && !isPreBill && !options.isReprint) {
    b.openCashDrawer()
  }

  if (options.autoCut ?? (cfg?.behavior.auto_cut ?? true)) {
    b.cut()
  }

  return b.build()
}

export function buildKitchenTicketEscPos(
  tx: SalesTransaction,
  paperWidth: '58mm' | '80mm' = '80mm',
  autoCut = true,
): Uint8Array {
  const b = new EscPosBuilder(paperWidth).init()

  b.align('center')
    .bold(true)
    .line('*** STRUK DAPUR / KOT ***')
    .bold(false)

  if (tx.queue_number) {
    b.bold(true).size('large').line(tx.queue_number).size('normal').bold(false)
  }

  const badges = [tx.order_type_label || tx.order_type || 'DINE-IN']
  if (tx.sales_channel) badges.push(tx.sales_channel)
  if (tx.dining_table) badges.push(`MEJA ${tx.dining_table.code}`)
  if (tx.channel_order_ref) badges.push(`REF ${tx.channel_order_ref}`)

  b.bold(true).line(badges.join(' | ').toUpperCase()).bold(false)
  b.line(tx.transaction_number)
  b.line(formatDateTime(tx.sold_at || tx.created_at))

  if (tx.customer?.name) {
    b.line(`Pemesan: ${tx.customer.name}`)
  }

  b.align('left').divider('=')

  for (const item of tx.items ?? []) {
    const label = item.variant_name
      ? `${item.quantity}x ${item.product_name} (${item.variant_name})`
      : `${item.quantity}x ${item.product_name}`
    b.bold(true).size('tall').wrappedLines(label).size('normal').bold(false)

    for (const mod of item.modifiers ?? []) {
      const qtySuffix = mod.quantity > 1 ? ` (x${mod.quantity})` : ''
      b.wrappedLines(`+ ${mod.modifier_option_name}${qtySuffix}`, '  ')
    }

    if (item.notes) {
      b.bold(true).wrappedLines(`NOTE: ${item.notes.toUpperCase()}`, '  ').bold(false)
    }

    b.divider('-')
  }

  if (tx.notes) {
    b.bold(true).wrappedLines(`CATATAN ORDER: ${tx.notes}`).bold(false)
  }

  b.feed(3)
  if (autoCut) {
    b.cut()
  }

  return b.build()
}

export function buildTestPrintEscPos(
  paperWidth: '58mm' | '80mm' = '80mm',
  branchName = 'Jeevan POS',
): Uint8Array {
  const b = new EscPosBuilder(paperWidth).init()
  b.align('center')
    .bold(true)
    .size('tall')
    .line(branchName.toUpperCase())
    .size('normal')
    .bold(false)
    .line('TES CETAK PRINTER THERMAL')
    .line(`Ukuran Kertas: ${paperWidth}`)
    .line(new Date().toLocaleString('id-ID'))
    .divider('-')
    .align('left')
    .columns('Item Contoh 1x', 'Rp 25.000')
    .columns('Diskon', '-Rp 2.500')
    .divider('=')
    .bold(true)
    .columns('TOTAL', 'Rp 22.500')
    .bold(false)
    .divider('-')
    .align('center')
    .line('Printer terhubung & siap dipakai!')
    .feed(3)
    .cut()

  return b.build()
}

export function buildShiftReportEscPos(
  shift: CashierShift,
  summary: CashierShiftSummary,
  options: { paperWidth?: '58mm' | '80mm'; actualCash?: number | null; notes?: string | null; autoCut?: boolean } = {},
): Uint8Array {
  const b = new EscPosBuilder(options.paperWidth ?? '80mm').init()
  const actualCash = options.actualCash ?? shift.actual_cash ?? summary.expected_cash
  const variance = Number(actualCash) - Number(summary.expected_cash)

  b.align('center')
    .bold(true)
    .size('tall')
    .line('LAPORAN TUTUP SHIFT')
    .size('normal')
    .line((shift.branch?.name || 'JEEVAN POS').toUpperCase())
    .bold(false)
    .line(shift.shift_number)
    .line(`Buka: ${formatDateTime(shift.opened_at)}`)
  if (shift.user?.name) {
    b.line(`Kasir: ${shift.user.name}`)
  }

  b.align('left').divider('-')
  b.columns('Transaksi Selesai', `${summary.completed_transactions} trx`)
  b.columns('Modal Awal', formatRupiah(summary.opening_cash))
  b.columns('Penjualan Tunai', formatRupiah(summary.cash_sales_net))
  b.columns('Penjualan Non-Tunai', formatRupiah(summary.non_cash_sales))
  b.columns('Kas Masuk', `+${formatRupiah(summary.total_cash_in)}`)
  b.columns('Kas Keluar', `-${formatRupiah(summary.total_cash_out)}`)
  b.divider('=')
  b.bold(true).columns('Estimasi Kas Laci', formatRupiah(summary.expected_cash)).bold(false)
  b.columns('Kas Fisik', formatRupiah(actualCash))
  b.bold(true).columns('Selisih', `${variance >= 0 ? '+' : ''}${formatRupiah(variance)}`).bold(false)

  if (summary.channel_breakdown && summary.channel_breakdown.length > 0) {
    b.divider('-').bold(true).line('RINGKASAN CHANNEL').bold(false)
    for (const ch of summary.channel_breakdown) {
      b.columns(`${ch.label} (${ch.count})`, formatRupiah(ch.total))
    }
  }

  if (options.notes || shift.notes) {
    b.divider('-').wrappedLines(`Catatan: ${options.notes || shift.notes}`)
  }

  b.divider('-').align('center').line(new Date().toLocaleString('id-ID')).feed(3)
  if (options.autoCut ?? true) {
    b.cut()
  }

  return b.build()
}
