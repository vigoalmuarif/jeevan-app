import type { CashierShift, CashierShiftSummary, SalesTransaction } from '@/modules/sales/types/sales.types'
import { formatDateTime, formatRupiah } from '@/modules/sales/utils/format'
import type {
  PrintDocumentType,
  PrintLayoutVariant,
  PrintPaperSize,
  PrintSignatureInput,
  PrintSignatureSlot,
  ResolvedPrintTemplate,
} from '@/modules/settings/types/print-template.types'

function esc(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ''
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function resolvePrintAssetUrl(url: string | null | undefined): string | null {
  if (!url || !url.trim()) return null
  const trimmed = url.trim()
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return trimmed
  }
  const apiOrigin = String(import.meta.env.VITE_API_URL ?? '').replace(/\/api(\/v1)?\/?$/, '')
  if (trimmed.startsWith('/storage/')) {
    return apiOrigin ? `${apiOrigin}${trimmed}` : trimmed
  }
  if (/^https?:\/\/localhost\/storage\//i.test(trimmed) && apiOrigin && !apiOrigin.startsWith('http://localhost')) {
    return trimmed.replace(/^https?:\/\/localhost/i, apiOrigin)
  }
  return trimmed
}

export interface HtmlRenderOptions {
  paperSize?: PrintPaperSize
  isReprint?: boolean
  branchAddress?: string | null
  branchPhone?: string | null
  qrDataUrl?: string | null
}

function resolvePageRule(paperSize: PrintPaperSize): {
  pageCss: string
  bodyWidth: string
  baseFont: string
  padding: string
  isThermal: boolean
  isLabel: boolean
} {
  switch (paperSize) {
    case '58mm':
      return {
        pageCss: '@page { size: 58mm auto; margin: 0; }',
        bodyWidth: '58mm',
        baseFont: '10px',
        padding: '3mm 2.5mm 4mm 2.5mm',
        isThermal: true,
        isLabel: false,
      }
    case '80mm':
      return {
        pageCss: '@page { size: 80mm auto; margin: 0; }',
        bodyWidth: '80mm',
        baseFont: '11px',
        padding: '4mm 3.5mm 5mm 3.5mm',
        isThermal: true,
        isLabel: false,
      }
    case 'label_33x15':
      return {
        pageCss: '@page { size: 33mm 15mm; margin: 0; }',
        bodyWidth: '33mm',
        baseFont: '7.5px',
        padding: '1.2mm',
        isThermal: false,
        isLabel: true,
      }
    case 'label_50x30':
      return {
        pageCss: '@page { size: 50mm 30mm; margin: 0; }',
        bodyWidth: '50mm',
        baseFont: '9px',
        padding: '2mm',
        isThermal: false,
        isLabel: true,
      }
    case 'label_a4_grid':
      return {
        pageCss: '@page { size: A4 portrait; margin: 10mm; }',
        bodyWidth: '100%',
        baseFont: '9px',
        padding: '6mm',
        isThermal: false,
        isLabel: true,
      }
    case 'a5_portrait':
      return {
        pageCss: '@page { size: 148mm 210mm; margin: 10mm; }',
        bodyWidth: '100%',
        baseFont: '10px',
        padding: '8mm',
        isThermal: false,
        isLabel: false,
      }
    case 'a4_portrait':
      return {
        pageCss: '@page { size: 210mm 297mm; margin: 14mm; }',
        bodyWidth: '100%',
        baseFont: '11px',
        padding: '12mm',
        isThermal: false,
        isLabel: false,
      }
    case 'a4_landscape':
      return {
        pageCss: '@page { size: 297mm 210mm; margin: 12mm; }',
        bodyWidth: '100%',
        baseFont: '11px',
        padding: '10mm 12mm',
        isThermal: false,
        isLabel: false,
      }
    case 'a5_landscape':
    default:
      return {
        pageCss: '@page { size: 210mm 148mm; margin: 9mm; }',
        bodyWidth: '100%',
        baseFont: '10px',
        padding: '8mm 10mm',
        isThermal: false,
        isLabel: false,
      }
  }
}

function wrapPrintDocument(
  title: string,
  paperSize: PrintPaperSize,
  accentColor: string,
  layoutVariant: PrintLayoutVariant,
  bodyHtml: string,
): string {
  const page = resolvePageRule(paperSize)
  const safeAccent = /^#[0-9a-fA-F]{6}$/.test(accentColor) ? accentColor : '#0f172a'
  const isModern = layoutVariant === 'modern'
  const isCompact = layoutVariant === 'compact'

  const thBg = isModern ? '#f1f5f9' : safeAccent
  const thColor = isModern ? safeAccent : '#ffffff'
  const thBorder = isModern ? `1px solid #cbd5e1` : `1px solid ${safeAccent}`
  const cellPad = isCompact ? '3.5px 5px' : '5.5px 6px'

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>${esc(title)}</title>
  <style>
    ${page.pageCss}
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #0f172a;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
      font-size: ${isCompact && !page.isLabel ? '9.5px' : page.baseFont};
      line-height: ${isCompact ? '1.32' : '1.45'};
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      width: ${page.bodyWidth};
      min-height: ${page.isThermal || page.isLabel ? 'auto' : '100vh'};
      margin: 0 auto;
      padding: ${page.padding};
      position: relative;
      display: flex;
      flex-direction: column;
    }
    .sheet-body {
      flex: 1 0 auto;
    }
    .num { font-variant-numeric: tabular-nums; white-space: nowrap; }
    .center { text-align: center; }
    .right { text-align: right; }
    .bold { font-weight: 700; }
    .upper { text-transform: uppercase; }
    .muted { color: #475569; }
    .hr-dashed { border: 0; border-top: 1px dashed #000; margin: ${isCompact ? '5px 0' : '8px 0'}; }
    .hr-double { border: 0; border-top: 2px solid #000; margin: ${isCompact ? '5px 0' : '8px 0'}; }
    .row { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
    .banner {
      border: 1px dashed #000;
      padding: 4px 6px;
      margin-bottom: 6px;
      text-align: center;
      font-weight: 700;
      letter-spacing: 0.04em;
    }
    .status-pill {
      display: inline-block;
      padding: 2px 7px;
      border-radius: ${isModern ? '999px' : '3px'};
      font-size: 8.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      border: 1px solid #cbd5e1;
      background: #f1f5f9;
      color: #334155;
    }
    .status-pill.ok {
      border-color: #86efac;
      background: #dcfce7;
      color: #166534;
    }
    .watermark {
      position: fixed;
      top: 42%;
      left: 50%;
      transform: translate(-50%, -50%) rotate(-28deg);
      font-size: 46px;
      font-weight: 800;
      letter-spacing: 0.14em;
      color: rgba(15, 23, 42, 0.08);
      pointer-events: none;
      text-transform: uppercase;
      z-index: 0;
    }
    .doc-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      border-bottom: ${isModern ? `3px solid ${safeAccent}` : `2px solid ${safeAccent}`};
      padding-bottom: 8px;
      margin-bottom: 10px;
    }
    .info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      margin-bottom: 10px;
    }
    .info-card {
      border: 1px solid #e2e8f0;
      background: ${isModern ? '#f8fafc' : '#ffffff'};
      border-radius: ${isModern ? '6px' : '2px'};
      padding: 7px 9px;
      font-size: 9.5px;
    }
    .info-heading {
      font-size: 8px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #64748b;
      margin-bottom: 4px;
    }
    .kv { display: flex; justify-content: space-between; gap: 6px; margin-bottom: 2px; }
    .kv-label { color: #64748b; }
    .kv-val { font-weight: 600; text-align: right; color: #0f172a; }
    table.doc-table {
      width: 100%;
      border-collapse: collapse;
      margin: 8px 0 10px;
    }
    table.doc-table th {
      text-align: left;
      padding: ${cellPad};
      border: ${thBorder};
      background: ${thBg};
      color: ${thColor};
      font-size: 9px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }
    table.doc-table td {
      padding: ${cellPad};
      border: 1px solid #e2e8f0;
      vertical-align: top;
      font-size: 9.5px;
    }
    table.doc-table tbody tr:nth-child(even) td {
      background: ${isModern ? '#f8fafc' : 'transparent'};
    }
    table.doc-table tr { page-break-inside: avoid; }
    .notes-box {
      border: 1px solid #e2e8f0;
      background: #f8fafc;
      border-radius: ${isModern ? '6px' : '2px'};
      padding: 6px 8px;
      font-size: 9px;
      margin-top: 6px;
    }
    .sig-grid {
      display: grid;
      gap: 14px;
      margin-top: 18px;
      page-break-inside: avoid;
    }
    .sig-box {
      text-align: center;
      font-size: 9.5px;
    }
    .sig-line {
      margin-top: 34px;
      border-top: 1px solid #334155;
      padding-top: 4px;
      color: #334155;
      font-weight: 600;
    }
    /* Formal A4/A5 tidy anchored footer */
    .formal-footer {
      margin-top: 18px;
      padding-top: 7px;
      border-top: 1px solid #cbd5e1;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      font-size: 8.5px;
      color: #64748b;
      line-height: 1.4;
      page-break-inside: avoid;
    }
    .formal-footer-left {
      flex: 1 1 auto;
    }
    .formal-footer-right {
      flex: 0 0 auto;
      text-align: right;
      white-space: nowrap;
    }
    /* Thermal tidy centered footer */
    .thermal-footer {
      margin-top: 8px;
      padding-top: 7px;
      border-top: 1px dashed #000;
      text-align: center;
      font-size: 9.5px;
      line-height: 1.45;
    }
    .thermal-footer-line {
      margin: 1.5px 0;
    }
    .thermal-footer-meta {
      margin-top: 6px;
      font-size: 8.5px;
      letter-spacing: 0.02em;
    }
  </style>
</head>
<body>
  <div class="sheet">${bodyHtml}</div>
</body>
</html>`
}

function renderThermalFooter(
  footerLines: string[],
  docNumber?: string,
  showQr?: boolean,
  qrDataUrl?: string | null,
): string {
  const lines = footerLines.length > 0 ? footerLines : ['Terima kasih atas kunjungan Anda!']
  const out: string[] = ['<div class="thermal-footer">']
  for (const line of lines) {
    out.push(`<div class="thermal-footer-line">${esc(line)}</div>`)
  }
  if (showQr && docNumber) {
    if (qrDataUrl) {
      out.push(
        `<div style="margin:7px auto 2px;text-align:center;"><img src="${esc(qrDataUrl)}" alt="QR ${esc(docNumber)}" style="width:92px;height:92px;display:block;margin:0 auto;" /><div style="font-size:8px;margin-top:2px;">${esc(docNumber)}</div></div>`,
      )
    } else {
      out.push(
        `<div style="margin:7px auto 2px;display:inline-block;border:1px solid #000;padding:4px 8px;font-size:8.5px;font-weight:700;letter-spacing:0.06em;">[ QR: ${esc(docNumber)} ]</div>`,
      )
    }
  }
  out.push(`<div class="thermal-footer-meta">Powered by Jeevan POS</div>`)
  out.push('</div>')
  return out.join('')
}

function normalizeSignatures(raw: PrintSignatureInput[] | undefined): PrintSignatureSlot[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((item): PrintSignatureSlot | null => {
      if (typeof item === 'string') {
        const label = item.trim()
        return label ? { label, source: 'blank', name: null, title: null, image_url: null } : null
      }
      if (item && typeof item === 'object' && item.label?.trim()) {
        const hasManual = Boolean(item.name?.trim() || item.title?.trim() || item.image_url?.trim())
        return {
          label: item.label.trim(),
          source: item.source ?? (hasManual ? 'manual' : 'blank'),
          name: item.name?.trim() || null,
          title: item.title?.trim() || null,
          image_url: item.image_url?.trim() || null,
        }
      }
      return null
    })
    .filter((s): s is PrintSignatureSlot => s !== null)
    .slice(0, 4)
}

function renderSignaturesGrid(raw: PrintSignatureInput[] | undefined): string {
  const slots = normalizeSignatures(raw)
  if (slots.length === 0) return ''

  const cells = slots
    .map((slot) => {
      const source = slot.source ?? 'blank'
      let displayName: string | null = slot.name
      let displayTitle: string | null = slot.title
      let imgHtml = ''

      if (source === 'manual') {
        const imgUrl = resolvePrintAssetUrl(slot.image_url)
        if (imgUrl) {
          imgHtml = `<img src="${esc(imgUrl)}" alt="TTD ${esc(slot.name || slot.label)}" style="max-height:40px;max-width:110px;object-fit:contain;margin:0 auto;display:block;" />`
        }
      } else if (source === 'document_creator') {
        displayName = 'Rina Admin'
        displayTitle = 'Otomatis: Pembuat'
        imgHtml = `<div style="font-size:8px;color:#64748b;border:1px dashed #cbd5e1;padding:3px 6px;border-radius:3px;">TTD Pembuat</div>`
      } else if (source === 'document_approver') {
        displayName = 'Budi Santoso'
        displayTitle = 'Otomatis: Penyetuju'
        imgHtml = `<div style="font-size:8px;color:#64748b;border:1px dashed #cbd5e1;padding:3px 6px;border-radius:3px;">TTD Penyetuju</div>`
      } else if (source === 'location_pic') {
        displayName = 'Kepala Cabang / Gudang'
        displayTitle = 'Otomatis: PIC Lokasi'
        imgHtml = `<div style="font-size:8px;color:#64748b;border:1px dashed #cbd5e1;padding:3px 6px;border-radius:3px;">TTD PIC Lokasi</div>`
      } else {
        displayName = null
        displayTitle = null
      }

      const nameText = displayName ? `( ${esc(displayName)} )` : '( __________________ )'
      const titleHtml = displayTitle
        ? `<div class="muted" style="font-size:8px;margin-top:2px;">${esc(displayTitle)}</div>`
        : ''

      return `<div class="sig-box">
        <div class="muted">${esc(slot.label)}</div>
        <div style="height:44px;display:flex;align-items:center;justify-content:center;margin-top:4px;">${imgHtml}</div>
        <div class="sig-line" style="margin-top:4px;">${nameText}</div>
        ${titleHtml}
      </div>`
    })
    .join('')

  return `<div class="sig-grid" style="grid-template-columns:repeat(${slots.length}, 1fr);">${cells}</div>`
}

function renderFormalFooter(footerLines: string[], docNumber: string): string {
  const leftText =
    footerLines.length > 0
      ? footerLines.map((l) => `<div>${esc(l)}</div>`).join('')
      : '<div>Dokumen ini dicetak secara otomatis oleh sistem Jeevan.</div>'

  const printedAt = new Date().toLocaleString('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

  return `<div class="formal-footer">
    <div class="formal-footer-left">${leftText}</div>
    <div class="formal-footer-right">
      <div class="num">Dicetak: ${esc(printedAt)}</div>
      <div class="num bold">${esc(docNumber)}</div>
    </div>
  </div>`
}

export function renderThermalReceiptHtml(
  tx: SalesTransaction,
  resolved: ResolvedPrintTemplate | null,
  options: HtmlRenderOptions = {},
): string {
  const cfg = resolved?.config
  const paperSize = options.paperSize ?? resolved?.paper_size ?? '80mm'
  const layoutVariant: PrintLayoutVariant = resolved?.layout_variant ?? 'classic'
  const isCompact = layoutVariant === 'compact'
  const isModern = layoutVariant === 'modern'
  const isPreBill = tx.status === 'held'
  const isVoided = tx.status === 'voided'
  const showReprint = Boolean(options.isReprint && (cfg?.behavior.show_reprint_label ?? true))

  const parts: string[] = ['<div class="sheet-body" style="color:#000;">']

  if (isPreBill) {
    parts.push(`<div class="banner">*** PRE-BILL / CEK TAGIHAN ***<div style="font-size:9px;font-weight:500;">Bukan Bukti Pembayaran</div></div>`)
  } else if (isVoided) {
    parts.push(`<div class="banner">*** TRANSAKSI VOID / BATAL ***</div>`)
  } else if (showReprint) {
    parts.push(`<div class="banner">*** CETAK ULANG (COPY) ***</div>`)
  }

  parts.push(`<div class="center">`)
  const resolvedLogoUrl = resolvePrintAssetUrl(cfg?.branding.logo_url)
  if (cfg?.branding.show_logo && resolvedLogoUrl) {
    parts.push(`<img src="${esc(resolvedLogoUrl)}" alt="Logo" style="max-height:38px;max-width:70%;margin:0 auto 5px;display:block;filter:grayscale(100%) contrast(140%);" />`)
  }
  parts.push(`<div class="bold upper" style="font-size:${paperSize === '58mm' ? '12px' : '14px'};letter-spacing:${isModern ? '0.04em' : '0'};">${esc(tx.branch?.name || 'Jeevan POS')}</div>`)

  for (const line of cfg?.branding.header_lines ?? []) {
    parts.push(`<div style="font-size:9.5px;">${esc(line)}</div>`)
  }

  const branchAddress = options.branchAddress ?? tx.branch?.address ?? null
  const branchPhone = options.branchPhone ?? tx.branch?.phone ?? null

  if ((cfg?.display.show_branch_address ?? true) && branchAddress) {
    parts.push(`<div style="font-size:9px;">${esc(branchAddress)}</div>`)
  }
  if ((cfg?.display.show_branch_phone ?? true) && branchPhone) {
    parts.push(`<div style="font-size:9px;">Telp: ${esc(branchPhone)}</div>`)
  }

  if (tx.queue_number) {
    parts.push(
      `<div class="bold" style="font-size:15px;margin-top:4px;${isModern ? 'display:inline-block;border:1.5px solid #000;padding:1px 10px;' : ''}">ANTRIAN: ${esc(tx.queue_number)}</div>`,
    )
  }

  if (tx.order_type && tx.order_type !== 'retail') {
    const meta = [tx.order_type_label || tx.order_type]
    if (tx.sales_channel) meta.push(tx.sales_channel)
    if (tx.channel_order_ref) meta.push(`(${tx.channel_order_ref})`)
    if (tx.dining_table) meta.push(`MEJA ${tx.dining_table.code}`)
    parts.push(`<div class="bold upper" style="font-size:9.5px;margin-top:3px;">[ ${esc(meta.join(' · '))} ]</div>`)
  }
  parts.push(`</div>`)

  parts.push(`<hr class="hr-dashed" />`)
  parts.push(`<div style="font-size:9.5px;">`)
  parts.push(`<div class="row"><span>No</span><span class="num bold">${esc(tx.transaction_number)}</span></div>`)
  parts.push(`<div class="row"><span>Waktu</span><span class="num">${esc(formatDateTime(tx.sold_at || tx.created_at))}</span></div>`)
  if ((cfg?.display.show_cashier ?? true) && tx.creator?.name) {
    parts.push(`<div class="row"><span>Kasir</span><span>${esc(tx.creator.name)}</span></div>`)
  }
  if ((cfg?.display.show_customer ?? true) && tx.customer?.name) {
    parts.push(`<div class="row"><span>Pelanggan</span><span>${esc(tx.customer.name)}</span></div>`)
  }
  parts.push(`</div>`)

  parts.push(`<hr class="hr-dashed" />`)

  const itemGap = isCompact ? '2px' : '6px'
  for (const item of tx.items ?? []) {
    const variantSuffix = item.variant_name ? ` (${item.variant_name})` : ''
    const unitWithMod = item.unit_price + (item.modifiers_total || 0)

    parts.push(`<div style="margin-bottom:${itemGap};">`)
    if (isCompact) {
      parts.push(
        `<div class="row" style="font-size:9.5px;"><span><span class="bold num">${esc(item.quantity)}x</span> ${esc(item.product_name + variantSuffix)}</span><span class="num bold">${esc(formatRupiah(item.total))}</span></div>`,
      )
    } else {
      parts.push(
        `<div class="row"><span class="bold">${esc(item.product_name + variantSuffix)}</span><span class="num bold">${esc(formatRupiah(item.total))}</span></div>`,
      )
      if (cfg?.display.show_sku && item.sku) {
        parts.push(`<div style="font-size:8.5px;">SKU: ${esc(item.sku)}</div>`)
      }
      parts.push(
        `<div class="row" style="font-size:9.5px;"><span class="num">${esc(item.quantity)} ${esc(item.unit_name)} × ${esc(formatRupiah(unitWithMod))}</span>${
          (cfg?.display.show_discount_detail ?? true) && item.discount_amount > 0
            ? `<span class="num">Disc -${esc(formatRupiah(item.discount_amount))}</span>`
            : ''
        }</div>`,
      )
    }
    for (const mod of item.modifiers ?? []) {
      parts.push(
        `<div class="row" style="padding-left:8px;font-size:9px;"><span>+ ${esc(mod.modifier_option_name)}</span>${
          mod.subtotal > 0 ? `<span class="num">+${esc(formatRupiah(mod.subtotal))}</span>` : ''
        }</div>`,
      )
    }
    if ((cfg?.display.show_notes ?? true) && item.notes) {
      parts.push(`<div style="padding-left:8px;font-size:9px;font-style:italic;">* ${esc(item.notes)}</div>`)
    }
    parts.push(`</div>`)
  }

  parts.push(`<hr class="hr-dashed" />`)

  parts.push(`<div class="row"><span>Subtotal</span><span class="num">${esc(formatRupiah(tx.subtotal))}</span></div>`)
  if ((cfg?.display.show_discount_detail ?? true) && tx.discount_amount > 0) {
    if (tx.applied_discounts && tx.applied_discounts.length > 0) {
      for (const disc of tx.applied_discounts) {
        const label = disc.source_code ? `${disc.name} (${disc.source_code})` : disc.name
        parts.push(`<div class="row" style="font-size:9.5px;"><span>${esc(label)}</span><span class="num">-${esc(formatRupiah(disc.discount_amount))}</span></div>`)
      }
    } else {
      parts.push(`<div class="row"><span>Total Diskon</span><span class="num">-${esc(formatRupiah(tx.discount_amount))}</span></div>`)
    }
  }
  if ((tx.service_charge_amount || 0) > 0) {
    parts.push(
      `<div class="row"><span>Service (${esc(tx.service_charge_rate || 0)}%)</span><span class="num">${esc(formatRupiah(tx.service_charge_amount || 0))}</span></div>`,
    )
  }
  if ((cfg?.display.show_tax_breakdown ?? true) && tx.tax_amount > 0) {
    parts.push(`<div class="row"><span>Pajak / PB1</span><span class="num">${esc(formatRupiah(tx.tax_amount))}</span></div>`)
  }

  parts.push(`<hr class="${isModern ? 'hr-double' : 'hr-dashed'}" />`)
  parts.push(
    `<div class="row bold" style="font-size:${paperSize === '58mm' ? '12px' : '13px'};"><span>TOTAL</span><span class="num">${esc(formatRupiah(tx.grand_total))}</span></div>`,
  )
  parts.push(`<hr class="hr-dashed" />`)

  if (isPreBill) {
    parts.push(`<div class="center bold" style="padding:3px 0;">STATUS: BELUM DIBAYAR (OPEN BILL)</div>`)
  } else {
    for (const pay of tx.payments ?? []) {
      const label = pay.reference_number
        ? `${pay.payment_method_label} (${pay.reference_number})`
        : pay.payment_method_label
      parts.push(`<div class="row"><span>${esc(label)}</span><span class="num">${esc(formatRupiah(pay.amount))}</span></div>`)
    }
    parts.push(`<div class="row bold" style="margin-top:2px;"><span>Kembalian</span><span class="num">${esc(formatRupiah(tx.change_amount))}</span></div>`)
  }

  if ((cfg?.display.show_notes ?? true) && tx.notes) {
    parts.push(`<hr class="hr-dashed" /><div style="font-size:9.5px;">Catatan: ${esc(tx.notes)}</div>`)
  }

  parts.push('</div>')
  parts.push(
    renderThermalFooter(
      cfg?.branding.footer_lines ?? [],
      tx.transaction_number,
      cfg?.display.show_qr ?? false,
      options.qrDataUrl,
    ),
  )

  return wrapPrintDocument(
    `Struk ${tx.transaction_number}`,
    paperSize === '58mm' ? '58mm' : '80mm',
    '#000000',
    layoutVariant,
    parts.join(''),
  )
}

export function renderKitchenTicketHtml(
  tx: SalesTransaction,
  resolved: ResolvedPrintTemplate | null,
  options: HtmlRenderOptions = {},
): string {
  const cfg = resolved?.config
  const paperSize = options.paperSize ?? resolved?.paper_size ?? '80mm'
  const layoutVariant: PrintLayoutVariant = resolved?.layout_variant ?? 'classic'
  const parts: string[] = ['<div class="sheet-body" style="color:#000;">']

  parts.push(`<div class="center">`)
  parts.push(`<div class="bold upper" style="font-size:10px;letter-spacing:0.12em;">*** STRUK DAPUR / KOT ***</div>`)
  for (const line of cfg?.branding.header_lines ?? []) {
    parts.push(`<div style="font-size:9.5px;">${esc(line)}</div>`)
  }
  if (tx.queue_number) {
    parts.push(`<div style="display:inline-block;border:2px solid #000;padding:2px 12px;margin:4px 0;font-size:22px;font-weight:900;letter-spacing:0.06em;">${esc(tx.queue_number)}</div>`)
  }
  const orderBadge = [tx.order_type_label || tx.order_type || 'DINE-IN']
  if (tx.sales_channel) orderBadge.push(tx.sales_channel)
  parts.push(`<div style="margin-top:3px;">`)
  parts.push(`<span style="display:inline-block;background:#000;color:#fff;padding:2px 8px;font-weight:700;font-size:11px;text-transform:uppercase;">${esc(orderBadge.join(' · '))}</span>`)
  if (tx.dining_table) {
    parts.push(` <span style="display:inline-block;border:1.5px solid #000;padding:1px 6px;font-weight:800;font-size:11px;">MEJA ${esc(tx.dining_table.code)}</span>`)
  }
  if (tx.channel_order_ref) {
    parts.push(` <span style="display:inline-block;border:1.5px solid #000;padding:1px 6px;font-weight:800;font-size:11px;">REF: ${esc(tx.channel_order_ref)}</span>`)
  }
  parts.push(`</div>`)
  parts.push(`<div style="font-size:9.5px;margin-top:4px;">${esc(tx.transaction_number)} · ${esc(formatDateTime(tx.sold_at || tx.created_at))}</div>`)
  parts.push(`</div><hr class="hr-double" />`)

  for (const item of tx.items ?? []) {
    const variant = item.variant_name ? ` (${item.variant_name})` : ''
    parts.push(`<div style="padding:5px 0;border-bottom:1px dashed #000;">`)
    parts.push(`<div class="bold" style="font-size:${layoutVariant === 'compact' ? '12.5px' : '14px'};line-height:1.25;"><span class="num">${esc(item.quantity)}x</span> ${esc(item.product_name + variant)}</div>`)
    for (const mod of item.modifiers ?? []) {
      const qtySuffix = mod.quantity > 1 ? ` (×${mod.quantity})` : ''
      parts.push(`<div style="padding-left:14px;font-size:11px;font-weight:600;">+ ${esc(mod.modifier_option_name + qtySuffix)}</div>`)
    }
    if ((cfg?.display.show_notes ?? true) && item.notes) {
      parts.push(`<div style="margin:3px 0 0 14px;border:1px solid #000;padding:2px 5px;font-size:10.5px;font-weight:700;text-transform:uppercase;">NOTE: ${esc(item.notes)}</div>`)
    }
    parts.push(`</div>`)
  }

  if ((cfg?.display.show_notes ?? true) && tx.notes) {
    parts.push(`<div class="bold" style="margin-top:6px;font-size:10.5px;">CATATAN ORDER: ${esc(tx.notes)}</div>`)
  }
  parts.push('</div>')

  parts.push(`<div class="thermal-footer"><div class="thermal-footer-meta">Tiket Dapur · ${esc(tx.transaction_number)}</div></div>`)

  return wrapPrintDocument(
    `KOT ${tx.transaction_number}`,
    paperSize === '58mm' ? '58mm' : '80mm',
    '#000000',
    layoutVariant,
    parts.join(''),
  )
}

export function renderInvoiceA5Html(
  tx: SalesTransaction,
  resolved: ResolvedPrintTemplate | null,
  options: HtmlRenderOptions = {},
): string {
  const cfg = resolved?.config
  const paperSize = options.paperSize ?? resolved?.paper_size ?? 'a5_landscape'
  const layoutVariant: PrintLayoutVariant = resolved?.layout_variant ?? 'classic'
  const accent = cfg?.branding.accent_color ?? '#0f172a'
  const showWatermark = cfg?.display.show_watermark ?? true
  const docTitle =
    resolved?.document_type === 'sales_return' ? 'NOTA RETUR PENJUALAN' : 'NOTA PENJUALAN'

  const parts: string[] = ['<div class="sheet-body">']

  if (showWatermark && (tx.status === 'held' || tx.status === 'voided')) {
    parts.push(`<div class="watermark">${tx.status === 'voided' ? 'VOID' : 'DRAFT'}</div>`)
  } else if (options.isReprint && (cfg?.behavior.show_reprint_label ?? true)) {
    parts.push(`<div class="watermark">COPY</div>`)
  }

  parts.push(`<div class="doc-header">`)
  parts.push(`<div>`)
  const resolvedInvoiceLogo = resolvePrintAssetUrl(cfg?.branding.logo_url)
  if (cfg?.branding.show_logo && resolvedInvoiceLogo) {
    parts.push(`<img src="${esc(resolvedInvoiceLogo)}" alt="Logo" style="max-height:34px;margin-bottom:4px;display:block;" />`)
  }
  parts.push(`<div class="bold upper" style="font-size:14px;color:${esc(accent)};">${esc(tx.branch?.name || 'Jeevan POS')}</div>`)
  for (const line of cfg?.branding.header_lines ?? []) {
    parts.push(`<div class="muted" style="font-size:9px;">${esc(line)}</div>`)
  }
  const invBranchAddress = options.branchAddress ?? tx.branch?.address ?? null
  const invBranchPhone = options.branchPhone ?? tx.branch?.phone ?? null

  if ((cfg?.display.show_branch_address ?? true) && invBranchAddress) {
    parts.push(`<div class="muted" style="font-size:9px;">${esc(invBranchAddress)}</div>`)
  }
  if ((cfg?.display.show_branch_phone ?? true) && invBranchPhone) {
    parts.push(`<div class="muted" style="font-size:9px;">Telp: ${esc(invBranchPhone)}</div>`)
  }
  parts.push(`</div>`)
  parts.push(`<div class="right">`)
  parts.push(`<div class="bold upper" style="font-size:13px;color:${esc(accent)};">${esc(docTitle)}</div>`)
  parts.push(`<div class="bold num" style="font-size:10.5px;">${esc(tx.transaction_number)}</div>`)
  parts.push(`<div class="muted num" style="font-size:9px;">${esc(formatDateTime(tx.sold_at || tx.created_at))}</div>`)
  parts.push(`<div style="margin-top:3px;"><span class="status-pill ok">${esc(tx.status_label || tx.status)}</span></div>`)
  parts.push(`</div></div>`)

  parts.push(`<div class="info-grid">`)
  parts.push(`<div class="info-card"><div class="info-heading">Pelanggan</div>`)
  parts.push(`<div class="bold">${esc(tx.customer?.name || 'Walk-in Customer')}</div>`)
  if (tx.customer?.phone) parts.push(`<div class="muted">${esc(tx.customer.phone)}</div>`)
  parts.push(`</div>`)
  parts.push(`<div class="info-card"><div class="info-heading">Detail Transaksi</div>`)
  if ((cfg?.display.show_cashier ?? true) && tx.creator?.name) {
    parts.push(`<div class="kv"><span class="kv-label">Kasir</span><span class="kv-val">${esc(tx.creator.name)}</span></div>`)
  }
  parts.push(`<div class="kv"><span class="kv-label">Tipe Order</span><span class="kv-val">${esc(tx.order_type_label || 'Reguler')}</span></div>`)
  parts.push(`</div></div>`)

  parts.push(`<table class="doc-table"><thead><tr>`)
  parts.push(`<th>Item / Produk</th><th class="right" style="width:68px;">Qty</th><th class="right" style="width:86px;">Harga</th><th class="right" style="width:76px;">Diskon</th><th class="right" style="width:90px;">Total</th>`)
  parts.push(`</tr></thead><tbody>`)

  for (const item of tx.items ?? []) {
    const variant = item.variant_name ? ` (${item.variant_name})` : ''
    parts.push(`<tr>`)
    parts.push(`<td><div class="bold">${esc(item.product_name + variant)}</div>`)
    if ((cfg?.display.show_sku ?? true) && item.sku) {
      parts.push(`<div class="muted" style="font-size:8.5px;">SKU: ${esc(item.sku)}</div>`)
    }
    if (item.modifiers?.length) {
      parts.push(`<div class="muted" style="font-size:8.5px;">+ ${esc(item.modifiers.map((m) => m.modifier_option_name).join(', '))}</div>`)
    }
    if ((cfg?.display.show_notes ?? true) && item.notes) {
      parts.push(`<div class="muted" style="font-size:8.5px;font-style:italic;">Catatan: ${esc(item.notes)}</div>`)
    }
    parts.push(`</td>`)
    parts.push(`<td class="right num">${esc(item.quantity)} ${esc(item.unit_name)}</td>`)
    parts.push(`<td class="right num">${esc(formatRupiah(item.unit_price))}</td>`)
    parts.push(`<td class="right num">${(cfg?.display.show_discount_detail ?? true) && item.discount_amount > 0 ? '-' + esc(formatRupiah(item.discount_amount)) : '-'}</td>`)
    parts.push(`<td class="right num bold">${esc(formatRupiah(item.total))}</td>`)
    parts.push(`</tr>`)
  }
  parts.push(`</tbody></table>`)

  parts.push(`<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:6px;page-break-inside:avoid;">`)
  parts.push(`<div style="font-size:9.5px;"><div class="bold" style="margin-bottom:4px;">Rincian Pembayaran</div>`)
  for (const pay of tx.payments ?? []) {
    parts.push(`<div class="row"><span>${esc(pay.payment_method_label)}</span><span class="num">${esc(formatRupiah(pay.amount))}</span></div>`)
  }
  parts.push(`<div class="row bold" style="margin-top:4px;"><span>Kembalian</span><span class="num">${esc(formatRupiah(tx.change_amount))}</span></div>`)
  if ((cfg?.display.show_notes ?? true) && tx.notes) {
    parts.push(`<div class="notes-box"><span class="bold">Catatan:</span> ${esc(tx.notes)}</div>`)
  }
  parts.push(`</div>`)

  parts.push(`<div style="font-size:9.5px;">`)
  parts.push(`<div class="row"><span>Subtotal</span><span class="num">${esc(formatRupiah(tx.subtotal))}</span></div>`)
  if ((cfg?.display.show_discount_detail ?? true) && tx.discount_amount > 0) {
    parts.push(`<div class="row"><span>Total Diskon</span><span class="num">-${esc(formatRupiah(tx.discount_amount))}</span></div>`)
  }
  if ((tx.service_charge_amount || 0) > 0) {
    parts.push(`<div class="row"><span>Service Charge</span><span class="num">${esc(formatRupiah(tx.service_charge_amount || 0))}</span></div>`)
  }
  if ((cfg?.display.show_tax_breakdown ?? true) && tx.tax_amount > 0) {
    parts.push(`<div class="row"><span>Pajak / PB1</span><span class="num">${esc(formatRupiah(tx.tax_amount))}</span></div>`)
  }
  parts.push(`<div class="row bold" style="font-size:12px;border-top:2px solid ${esc(accent)};padding-top:5px;margin-top:5px;"><span>GRAND TOTAL</span><span class="num">${esc(formatRupiah(tx.grand_total))}</span></div>`)
  parts.push(`</div></div>`)

  const sigGridHtml = renderSignaturesGrid(cfg?.signatures)
  if (sigGridHtml) {
    parts.push(sigGridHtml)
  }

  parts.push('</div>')
  parts.push(renderFormalFooter(cfg?.branding.footer_lines ?? [], tx.transaction_number))

  return wrapPrintDocument(`Nota ${tx.transaction_number}`, paperSize, accent, layoutVariant, parts.join(''))
}

/**
 * Authentic live preview renderer for ALL 18 PrintDocumentTypes (used in Settings Live Preview).
 */
export function renderDocumentPreviewHtml(
  docType: PrintDocumentType,
  resolved: ResolvedPrintTemplate,
  sampleTx: SalesTransaction,
  qrDataUrl?: string | null,
): string {
  const cfg = resolved.config
  const paper = resolved.paper_size
  const variant = resolved.layout_variant
  const accent = cfg.branding.accent_color || '#0f172a'

  // 1. Sales POS & Invoice
  if (docType === 'pos_kot') {
    return renderKitchenTicketHtml(sampleTx, resolved, { paperSize: paper })
  }
  if (docType === 'pos_receipt' || docType === 'pos_prebill') {
    const txForPreview =
      docType === 'pos_prebill' ? { ...sampleTx, status: 'held', status_label: 'Open Bill' } : sampleTx
    if (paper === '58mm' || paper === '80mm') {
      return renderThermalReceiptHtml(txForPreview as SalesTransaction, resolved, {
        paperSize: paper,
        branchAddress: 'Jl. Jend. Sudirman No. 45, Jakarta',
        branchPhone: '(021) 555-0192',
        qrDataUrl,
      })
    }
    return renderInvoiceA5Html(txForPreview as SalesTransaction, resolved, {
      paperSize: paper,
      branchAddress: 'Jl. Jend. Sudirman No. 45, Jakarta',
      branchPhone: '(021) 555-0192',
    })
  }
  if (docType === 'pos_invoice' || docType === 'sales_return') {
    if (paper === '58mm' || paper === '80mm') {
      return renderThermalReceiptHtml(sampleTx, resolved, {
        paperSize: paper,
        branchAddress: 'Jl. Jend. Sudirman No. 45, Jakarta',
        branchPhone: '(021) 555-0192',
      })
    }
    return renderInvoiceA5Html(sampleTx, resolved, {
      paperSize: paper,
      branchAddress: 'Jl. Jend. Sudirman No. 45, Jakarta',
      branchPhone: '(021) 555-0192',
    })
  }

  // 2. Shift Z-Report
  if (docType === 'shift_report') {
    const isThermal = paper === '58mm' || paper === '80mm'
    const body = `<div class="sheet-body" style="${isThermal ? 'color:#000;' : ''}">
      <div class="center">
        <div class="bold upper" style="font-size:${isThermal ? '13px' : '15px'};">LAPORAN TUTUP SHIFT (Z-REPORT)</div>
        <div style="font-size:9.5px;">Cabang Sudirman · SHF-20270102-01</div>
        ${cfg.display.show_cashier ? '<div style="font-size:9.5px;">Kasir: Rina Kasir</div>' : ''}
      </div>
      <hr class="hr-dashed" />
      <div class="row"><span>Modal Awal Laci</span><span class="num">Rp 500.000</span></div>
      <div class="row"><span>Penjualan Tunai (18 trx)</span><span class="num">Rp 2.450.000</span></div>
      <div class="row"><span>Penjualan QRIS / Kartu (14 trx)</span><span class="num">Rp 1.890.000</span></div>
      <div class="row"><span>Kas Keluar Laci</span><span class="num">-Rp 150.000</span></div>
      <hr class="hr-dashed" />
      <div class="row bold"><span>Estimasi Kas Laci</span><span class="num">Rp 2.800.000</span></div>
      <div class="row"><span>Kas Fisik Dihitung</span><span class="num">Rp 2.800.000</span></div>
      <div class="row bold"><span>Selisih</span><span class="num">Rp 0</span></div>
      ${cfg.display.show_notes ? '<hr class="hr-dashed" /><div style="font-size:9px;">Catatan: Shift selesai tanpa selisih.</div>' : ''}
    </div>
    ${isThermal ? renderThermalFooter(cfg.branding.footer_lines, 'SHF-20270102-01', false) : renderFormalFooter(cfg.branding.footer_lines, 'SHF-20270102-01')}`
    return wrapPrintDocument('Z-Report', paper, isThermal ? '#000000' : accent, variant, body)
  }

  // 3. Barcode Label
  if (docType === 'barcode_label') {
    const isTiny = paper === 'label_33x15'
    const barcodeSvg = `<svg viewBox="0 0 120 26" style="width:${variant === 'compact' ? '96%' : '90%'};height:${isTiny ? '15px' : variant === 'compact' ? '18px' : '24px'};margin:2px auto;display:block;">
        <rect x="2" y="0" width="2" height="26" fill="#000"/><rect x="6" y="0" width="1" height="26" fill="#000"/>
        <rect x="9" y="0" width="3" height="26" fill="#000"/><rect x="14" y="0" width="1" height="26" fill="#000"/>
        <rect x="18" y="0" width="2" height="26" fill="#000"/><rect x="22" y="0" width="4" height="26" fill="#000"/>
        <rect x="29" y="0" width="1" height="26" fill="#000"/><rect x="33" y="0" width="2" height="26" fill="#000"/>
        <rect x="37" y="0" width="3" height="26" fill="#000"/><rect x="43" y="0" width="1" height="26" fill="#000"/>
        <rect x="47" y="0" width="2" height="26" fill="#000"/><rect x="52" y="0" width="3" height="26" fill="#000"/>
        <rect x="58" y="0" width="1" height="26" fill="#000"/><rect x="62" y="0" width="2" height="26" fill="#000"/>
        <rect x="67" y="0" width="4" height="26" fill="#000"/><rect x="74" y="0" width="1" height="26" fill="#000"/>
        <rect x="78" y="0" width="2" height="26" fill="#000"/><rect x="83" y="0" width="3" height="26" fill="#000"/>
        <rect x="89" y="0" width="1" height="26" fill="#000"/><rect x="93" y="0" width="2" height="26" fill="#000"/>
        <rect x="98" y="0" width="3" height="26" fill="#000"/><rect x="104" y="0" width="1" height="26" fill="#000"/>
        <rect x="108" y="0" width="2" height="26" fill="#000"/><rect x="113" y="0" width="3" height="26" fill="#000"/>
      </svg>`

    const showPrice = cfg.display.show_price ?? true
    const showBarcodeNumber = cfg.display.show_barcode_number ?? true
    const barcodeNumberHtml = showBarcodeNumber
      ? `<div class="center num" style="font-size:${isTiny ? '5.5px' : '7px'};letter-spacing:0.14em;color:#0f172a;margin-top:1px;">8991234567890</div>`
      : ''

    let labelCard = ''
    if (variant === 'modern') {
      labelCard = `<div style="border:1.5px solid #0f172a;border-radius:4px;overflow:hidden;background:#fff;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;padding:${isTiny ? '2px 4px' : '4px 6px'};background:#f1f5f9;border-bottom:1px solid #cbd5e1;">
          <div style="min-width:0;">
            <div class="bold" style="font-size:${isTiny ? '7px' : '8.5px'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Kopi Susu Gula Aren</div>
            ${cfg.display.show_sku ? `<div style="font-size:${isTiny ? '6px' : '7px'};color:#475569;">BV-KSGA-L</div>` : ''}
          </div>
          ${showPrice ? `<div class="bold num" style="font-size:${isTiny ? '8px' : '11px'};background:#0f172a;color:#fff;padding:1px 5px;border-radius:3px;">Rp 28.000</div>` : ''}
        </div>
        <div style="padding:${isTiny ? '1px 3px 2px' : '3px 5px 4px'};text-align:center;">
          ${barcodeSvg}
          ${barcodeNumberHtml}
        </div>
      </div>`
    } else if (variant === 'compact') {
      labelCard = `<div style="border:1px solid #94a3b8;border-radius:2px;padding:${isTiny ? '1.5px 3px' : '3px 5px'};background:#fff;">
        <div style="display:flex;justify-content:${showPrice ? 'space-between' : 'center'};align-items:baseline;gap:4px;">
          <span class="bold" style="font-size:${isTiny ? '6.5px' : '8px'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Kopi Susu (L)</span>
          ${showPrice ? `<span class="bold num" style="font-size:${isTiny ? '7.5px' : '9.5px'};">Rp28.000</span>` : ''}
        </div>
        ${barcodeSvg}
        ${barcodeNumberHtml}
        ${cfg.display.show_sku ? `<div class="center" style="font-size:${isTiny ? '5px' : '6.5px'};letter-spacing:0.06em;color:#475569;">SKU: BV-KSGA-L</div>` : ''}
      </div>`
    } else {
      labelCard = `<div style="border:1px solid #cbd5e1;border-radius:3px;padding:${isTiny ? '2px 4px' : '4px 6px'};text-align:center;background:#fff;">
        <div class="bold" style="font-size:${isTiny ? '7px' : '9px'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Kopi Susu Gula Aren (L)</div>
        ${cfg.display.show_sku ? `<div style="font-size:${isTiny ? '6px' : '7.5px'};color:#475569;">SKU: BV-KSGA-L</div>` : ''}
        ${barcodeSvg}
        ${barcodeNumberHtml}
        ${showPrice ? `<div class="bold num" style="font-size:${isTiny ? '8.5px' : '10.5px'};margin-top:1px;">Rp 28.000</div>` : ''}
      </div>`
    }

    const content =
      paper === 'label_a4_grid'
        ? `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">${labelCard.repeat(6)}</div>`
        : labelCard

    return wrapPrintDocument('Label Barcode', paper, accent, variant, `<div class="sheet-body">${content}</div>`)
  }

  // 4. Formal A4/A5 Documents (Purchase, Inventory, Cash Voucher)
  const docMetaMap: Record<string, { title: string; number: string; leftTitle: string; leftRows: [string, string][]; rightTitle: string; rightRows: [string, string][]; columns: string[]; rows: string[][]; showTotals?: boolean }> = {
    purchase_order: {
      title: 'PURCHASE ORDER',
      number: 'PO-20270102-0008',
      leftTitle: 'Pemasok (Supplier)',
      leftRows: [['Nama', 'PT Sumber Bahan Nusantara'], ['Telepon', '(021) 880-2100']],
      rightTitle: 'Pengiriman',
      rightRows: [['Gudang Tujuan', 'Gudang Pusat Jakarta'], ['Tgl Kirim', '05/01/2027']],
      columns: ['Produk', 'Qty', 'Harga Satuan', 'Total'],
      rows: [
        ['Biji Kopi Arabika 1kg', '20 Pack', 'Rp 185.000', 'Rp 3.700.000'],
        ['Susu Fresh Milk 1L', '48 Karton', 'Rp 22.000', 'Rp 1.056.000'],
      ],
      showTotals: true,
    },
    purchase_request: {
      title: 'PERMINTAAN PEMBELIAN (PR)',
      number: 'PR-20270102-0004',
      leftTitle: 'Pemohon',
      leftRows: [['Cabang', 'Cabang Sudirman'], ['Gudang', 'Gudang Pusat']],
      rightTitle: 'Jadwal',
      rightRows: [['Tgl Request', '02/01/2027'], ['Dibutuhkan', '05/01/2027']],
      columns: ['Produk', 'Qty Diminta', 'Estimasi Harga', 'Subtotal'],
      rows: [['Gula Aren Cair 5L', '10 Jerigen', 'Rp 115.000', 'Rp 1.150.000']],
      showTotals: true,
    },
    goods_receipt: {
      title: 'BUKTI PENERIMAAN BARANG',
      number: 'GR-20270102-0011',
      leftTitle: 'Supplier & Ref PO',
      leftRows: [['Supplier', 'PT Sumber Bahan Nusantara'], ['Ref PO', 'PO-20270102-0008']],
      rightTitle: 'Gudang Penerima',
      rightRows: [['Gudang', 'Gudang Pusat Jakarta'], ['Tgl Terima', '02/01/2027']],
      columns: ['Produk', 'Qty Pesan', 'Qty Diterima', 'Catatan'],
      rows: [['Biji Kopi Arabika 1kg', '20 Pack', '20 Pack', 'Kondisi baik']],
    },
    purchase_invoice: {
      title: 'FAKTUR PEMBELIAN',
      number: 'PI-20270102-0009',
      leftTitle: 'Tagihan Dari',
      leftRows: [['Supplier', 'PT Sumber Bahan Nusantara'], ['No Faktur', 'INV-SBN-8821']],
      rightTitle: 'Jatuh Tempo',
      rightRows: [['Tanggal', '02/01/2027'], ['Jatuh Tempo', '01/02/2027']],
      columns: ['Produk', 'Qty', 'Harga', 'Total'],
      rows: [['Biji Kopi Arabika 1kg', '20 Pack', 'Rp 185.000', 'Rp 3.700.000']],
      showTotals: true,
    },
    purchase_return: {
      title: 'NOTA RETUR PEMBELIAN',
      number: 'PRET-20270102-0002',
      leftTitle: 'Supplier',
      leftRows: [['Supplier', 'PT Sumber Bahan Nusantara'], ['Penyelesaian', 'Potong Faktur']],
      rightTitle: 'Gudang Asal',
      rightRows: [['Gudang', 'Gudang Pusat Jakarta'], ['Tanggal', '02/01/2027']],
      columns: ['Produk', 'Qty Retur', 'Harga', 'Total'],
      rows: [['Susu Fresh Milk 1L', '4 Karton', 'Rp 22.000', 'Rp 88.000']],
      showTotals: true,
    },
    purchase_payment: {
      title: 'BUKTI PEMBAYARAN SUPPLIER',
      number: 'PAY-20270102-0003',
      leftTitle: 'Dibayarkan Kepada',
      leftRows: [['Supplier', 'PT Sumber Bahan Nusantara'], ['Metode', 'Transfer BCA']],
      rightTitle: 'Detail Pembayaran',
      rightRows: [['Tanggal', '02/01/2027'], ['Ref Faktur', 'PI-20270102-0009']],
      columns: ['No Faktur', 'Jatuh Tempo', 'Dibayar', 'Sisa'],
      rows: [['PI-20270102-0009', '01/02/2027', 'Rp 3.700.000', 'Rp 0']],
    },
    stock_transfer: {
      title: 'SURAT JALAN / TRANSFER STOK',
      number: 'TRF-20270102-0005',
      leftTitle: 'Gudang Pengirim',
      leftRows: [['Gudang Asal', 'Gudang Pusat Jakarta'], ['Tgl Kirim', '02/01/2027']],
      rightTitle: 'Gudang Penerima',
      rightRows: [['Gudang Tujuan', 'Outlet Sudirman'], ['Ref Request', 'SR-20270102-0003']],
      columns: ['Produk / Varian', 'Qty Kirim', 'Qty Terima', 'Catatan'],
      rows: [
        ['Biji Kopi Arabika 1kg', '5 Pack', '5 Pack', 'Segel utuh'],
        ['Cup 16oz + Tutup', '10 Slop', '10 Slop', '-'],
      ],
    },
    stock_request: {
      title: 'PERMINTAAN STOK CABANG',
      number: 'SR-20270102-0003',
      leftTitle: 'Pemohon',
      leftRows: [['Cabang', 'Outlet Sudirman'], ['Gudang Tujuan', 'Gudang Outlet Sudirman']],
      rightTitle: 'Sumber Pengadaan',
      rightRows: [['Gudang Sumber', 'Gudang Pusat Jakarta'], ['Dibutuhkan', '03/01/2027']],
      columns: ['Produk / Varian', 'Qty Diminta', 'Qty Disetujui', 'Catatan'],
      rows: [['Biji Kopi Arabika 1kg', '5 Pack', '5 Pack', 'Stok menipis']],
    },
    stock_opname: {
      title: 'BERITA ACARA STOCK OPNAME',
      number: 'OPN-20270102-0001',
      leftTitle: 'Lokasi Opname',
      leftRows: [['Gudang', 'Gudang Pusat Jakarta'], ['Tanggal', '02/01/2027']],
      rightTitle: 'Petugas',
      rightRows: [['Petugas', 'Andi Gudang'], ['Tipe', 'FULL / GUIDED']],
      columns: ['Produk', 'Stok Sistem', 'Hasil Hitung', 'Selisih'],
      rows: [
        ['Biji Kopi Arabika 1kg', '25', '25', '0'],
        ['Gula Aren Cair 5L', '12', '11', '-1'],
      ],
    },
    stock_card: {
      title: 'KARTU STOK PRODUK',
      number: 'SC-BV-KSGA',
      leftTitle: 'Produk',
      leftRows: [['Item', 'Biji Kopi Arabika 1kg'], ['SKU', 'RM-KOPI-1KG']],
      rightTitle: 'Gudang',
      rightRows: [['Gudang', 'Gudang Pusat Jakarta'], ['Periode', 'Januari 2027']],
      columns: ['Tanggal', 'Dokumen', 'Masuk / Keluar', 'Saldo'],
      rows: [
        ['01/01/2027', 'GR-20270101-001', '+20', '30'],
        ['02/01/2027', 'TRF-20270102-005', '-5', '25'],
      ],
    },
    cash_voucher: {
      title: 'BUKTI KAS / BANK MASUK',
      number: 'CASH-20270102-0007',
      leftTitle: 'Informasi Transaksi',
      leftRows: [['Jenis', 'Kas Masuk (+)'], ['Tanggal', '02/01/2027 14:30']],
      rightTitle: 'Akun Kas / Bank',
      rightRows: [['Akun', 'Kas Utama Cabang'], ['Dicatat Oleh', 'Rina Finance']],
      columns: ['Keterangan', 'Saldo Sebelum', 'Nominal', 'Saldo Sesudah'],
      rows: [['Setoran Penjualan Shift Pagi', 'Rp 1.000.000', '+Rp 2.450.000', 'Rp 3.450.000']],
    },
  }

  const meta = docMetaMap[docType] ?? docMetaMap.purchase_order!
  const headerLinesHtml = (cfg.branding.header_lines ?? [])
    .map((l) => `<div class="muted" style="font-size:9px;">${esc(l)}</div>`)
    .join('')

  const leftRowsHtml = meta.leftRows
    .map(([k, v]) => `<div class="kv"><span class="kv-label">${esc(k)}</span><span class="kv-val">${esc(v)}</span></div>`)
    .join('')
  const rightRowsHtml = meta.rightRows
    .map(([k, v]) => `<div class="kv"><span class="kv-label">${esc(k)}</span><span class="kv-val">${esc(v)}</span></div>`)
    .join('')

  const thHtml = meta.columns
    .map((c, idx) => `<th class="${idx > 0 ? 'right' : ''}">${esc(c)}</th>`)
    .join('')
  const trHtml = meta.rows
    .map(
      (r) =>
        `<tr>${r
          .map((cell, idx) => `<td class="${idx > 0 ? 'right num' : 'bold'}">${esc(cell)}</td>`)
          .join('')}</tr>`,
    )
    .join('')

  const sigHtml = renderSignaturesGrid(cfg.signatures)

  const body = `<div class="sheet-body">
    <div class="doc-header">
      <div>
        ${cfg.branding.show_logo && resolvePrintAssetUrl(cfg.branding.logo_url) ? `<img src="${esc(resolvePrintAssetUrl(cfg.branding.logo_url))}" alt="Logo" style="max-height:34px;margin-bottom:4px;display:block;" />` : ''}
        <div class="bold upper" style="font-size:14px;color:${esc(accent)};">JEEVAN ENTERPRISE</div>
        ${headerLinesHtml}
        ${cfg.display.show_branch_address ? '<div class="muted" style="font-size:9px;">Jl. Jend. Sudirman No. 45, Jakarta</div>' : ''}
        ${cfg.display.show_branch_phone ? '<div class="muted" style="font-size:9px;">Telp: (021) 555-0192</div>' : ''}
      </div>
      <div class="right">
        <div class="bold upper" style="font-size:13px;color:${esc(accent)};">${esc(meta.title)}</div>
        <div class="bold num" style="font-size:10.5px;">${esc(meta.number)}</div>
        <div style="margin-top:3px;"><span class="status-pill ok">POSTED</span></div>
      </div>
    </div>
    <div class="info-grid">
      <div class="info-card"><div class="info-heading">${esc(meta.leftTitle)}</div>${leftRowsHtml}</div>
      <div class="info-card"><div class="info-heading">${esc(meta.rightTitle)}</div>${rightRowsHtml}</div>
    </div>
    <table class="doc-table">
      <thead><tr>${thHtml}</tr></thead>
      <tbody>${trHtml}</tbody>
    </table>
    ${
      meta.showTotals
        ? `<div style="width:45%;margin-left:auto;font-size:9.5px;">
            <div class="row"><span>Subtotal</span><span class="num">Rp 4.756.000</span></div>
            ${cfg.display.show_tax_breakdown ? '<div class="row"><span>PPN (11%)</span><span class="num">Rp 523.160</span></div>' : ''}
            <div class="row bold" style="font-size:11.5px;border-top:2px solid ${esc(accent)};padding-top:4px;margin-top:4px;"><span>TOTAL</span><span class="num">Rp 5.279.160</span></div>
          </div>`
        : ''
    }
    ${cfg.display.show_notes ? '<div class="notes-box"><span class="bold">Catatan:</span> Dokumen contoh pratinjau template cetakan.</div>' : ''}
    ${sigHtml}
  </div>
  ${renderFormalFooter(cfg.branding.footer_lines ?? [], meta.number)}`

  return wrapPrintDocument(meta.title, paper, accent, variant, body)
}

export function renderTestPrintHtml(
  paperSize: PrintPaperSize = '80mm',
  branchName = 'Jeevan POS',
): string {
  const html = `<div class="sheet-body" style="color:#000;">
    <div class="center">
      <div class="bold upper" style="font-size:14px;">${esc(branchName)}</div>
      <div style="font-size:11px;margin-top:2px;">TES CETAK PRINTER</div>
      <div style="font-size:9.5px;">Ukuran: ${esc(paperSize)} · ${esc(new Date().toLocaleString('id-ID'))}</div>
    </div>
    <hr class="hr-dashed" />
    <div class="row"><span>Kopi Susu Gula Aren (1x)</span><span class="num">Rp 25.000</span></div>
    <div class="row"><span>Diskon Promo</span><span class="num">-Rp 2.500</span></div>
    <hr class="hr-dashed" />
    <div class="row bold" style="font-size:13px;"><span>TOTAL</span><span class="num">Rp 22.500</span></div>
  </div>
  ${renderThermalFooter(['Printer terhubung & siap digunakan!'])}`

  return wrapPrintDocument('Tes Cetak Jeevan POS', paperSize, '#0f172a', 'classic', html)
}

export function renderShiftReportHtml(
  shift: CashierShift,
  summary: CashierShiftSummary,
  resolved: ResolvedPrintTemplate | null,
  options: { actualCash?: number | null; notes?: string | null; paperSize?: PrintPaperSize } = {},
): string {
  const cfg = resolved?.config
  const paper = options.paperSize ?? resolved?.paper_size ?? '80mm'
  const variant: PrintLayoutVariant = resolved?.layout_variant ?? 'classic'
  const isThermal = paper === '58mm' || paper === '80mm'
  const accent = isThermal ? '#000000' : (cfg?.branding.accent_color ?? '#0f172a')

  const actualCash = options.actualCash ?? shift.actual_cash ?? summary.expected_cash
  const variance = Number(actualCash) - Number(summary.expected_cash)

  const channelsHtml = (summary.channel_breakdown ?? [])
    .map(
      (ch) =>
        `<div class="row" style="font-size:9.5px;"><span>${esc(ch.label)} (${esc(ch.count)} trx)</span><span class="num">${esc(formatRupiah(ch.total))}</span></div>`,
    )
    .join('')

  const body = `<div class="sheet-body" style="${isThermal ? 'color:#000;' : ''}">
    <div class="center">
      <div class="bold upper" style="font-size:${isThermal ? '13px' : '15px'};color:${esc(accent)};">LAPORAN TUTUP SHIFT (Z-REPORT)</div>
      <div class="bold" style="font-size:10px;">${esc(shift.branch?.name || 'Jeevan POS')}</div>
      <div style="font-size:9.5px;">${esc(shift.shift_number)}</div>
      <div style="font-size:9px;">Buka: ${esc(formatDateTime(shift.opened_at))}</div>
      ${shift.closed_at ? `<div style="font-size:9px;">Tutup: ${esc(formatDateTime(shift.closed_at))}</div>` : ''}
      ${(cfg?.display.show_cashier ?? true) && shift.user?.name ? `<div style="font-size:9.5px;">Kasir: ${esc(shift.user.name)}</div>` : ''}
    </div>
    <hr class="hr-dashed" />
    <div class="row"><span>Transaksi Selesai</span><span class="num bold">${esc(summary.completed_transactions)} trx</span></div>
    <div class="row"><span>Modal Awal Laci</span><span class="num">${esc(formatRupiah(summary.opening_cash))}</span></div>
    <div class="row"><span>Penjualan Tunai (Netto)</span><span class="num">${esc(formatRupiah(summary.cash_sales_net))}</span></div>
    <div class="row"><span>Penjualan Non-Tunai</span><span class="num">${esc(formatRupiah(summary.non_cash_sales))}</span></div>
    <div class="row"><span>Kas Masuk Laci</span><span class="num">+${esc(formatRupiah(summary.total_cash_in))}</span></div>
    <div class="row"><span>Kas Keluar Laci</span><span class="num">-${esc(formatRupiah(summary.total_cash_out))}</span></div>
    <hr class="hr-double" />
    <div class="row bold"><span>Estimasi Kas Laci</span><span class="num">${esc(formatRupiah(summary.expected_cash))}</span></div>
    <div class="row"><span>Kas Fisik Dihitung</span><span class="num">${esc(formatRupiah(actualCash))}</span></div>
    <div class="row bold"><span>Selisih Kas</span><span class="num">${variance >= 0 ? '+' : ''}${esc(formatRupiah(variance))}</span></div>
    ${channelsHtml ? `<hr class="hr-dashed" /><div class="bold" style="font-size:9.5px;margin-bottom:2px;">Ringkasan Channel</div>${channelsHtml}` : ''}
    ${(cfg?.display.show_notes ?? true) && (options.notes || shift.notes) ? `<hr class="hr-dashed" /><div style="font-size:9px;">Catatan: ${esc(options.notes || shift.notes)}</div>` : ''}
  </div>
  ${isThermal ? renderThermalFooter(cfg?.branding.footer_lines ?? [], shift.shift_number, false) : renderFormalFooter(cfg?.branding.footer_lines ?? [], shift.shift_number)}`

  return wrapPrintDocument(`Z-Report ${shift.shift_number}`, paper, accent, variant, body)
}
