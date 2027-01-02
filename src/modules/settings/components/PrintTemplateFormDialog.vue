<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import QRCode from 'qrcode'
import { toast } from 'vue-sonner'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Delete02Icon, FloppyDiskIcon, PrinterIcon, Upload01Icon } from '@hugeicons/core-free-icons'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { renderDocumentPreviewHtml, resolvePrintAssetUrl } from '@/core/printing/html-renderer'
import { usePrintEngine } from '@/core/printing/usePrintEngine'
import type { SalesTransaction } from '@/modules/sales/types/sales.types'
import { printTemplateService } from '../services/print-template.service'
import PrintSignatureListEditor from './PrintSignatureListEditor.vue'
import type {
  PrintCatalogResponse,
  PrintDocumentType,
  PrintLayoutVariant,
  PrintPaperSize,
  PrintSignatureInput,
  PrintSignatureSlot,
  PrintTemplateItem,
  PrintTemplatePayload,
  ResolvedPrintTemplate,
} from '../types/print-template.types'

const props = defineProps<{
  open: boolean
  catalog: PrintCatalogResponse | null
  editingTemplate: PrintTemplateItem | null
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'saved', item: PrintTemplateItem): void
}>()

const previewLogoSrc = computed(() => resolvePrintAssetUrl(form.logo_url))

const submitting = ref(false)
const uploadingLogo = ref(false)
const logoInputRef = ref<HTMLInputElement | null>(null)
const fieldErrors = ref<Record<string, string>>({})
const sampleQrDataUrl = ref<string | null>(null)
const { printPreviewHtml, printing: printingSample } = usePrintEngine()

onMounted(async () => {
  try {
    sampleQrDataUrl.value = await QRCode.toDataURL('TRX-20270102-00012', {
      width: 120,
      margin: 1,
      errorCorrectionLevel: 'M',
    })
  } catch {
    sampleQrDataUrl.value = null
  }
})

const form = reactive({
  document_type: 'pos_receipt' as PrintDocumentType,
  name: '',
  paper_size: '80mm' as PrintPaperSize,
  layout_variant: 'classic' as PrintLayoutVariant,
  is_default: false,
  is_active: true,
  show_logo: true,
  logo_url: '',
  header_lines_text: '',
  footer_lines_text: 'Terima kasih atas kunjungan Anda!',
  accent_color: '#0f172a',
  show_branch_address: true,
  show_branch_phone: true,
  show_cashier: true,
  show_customer: true,
  show_sku: false,
  show_price: true,
  show_barcode_number: true,
  show_discount_detail: true,
  show_tax_breakdown: true,
  show_notes: true,
  show_qr: false,
  show_watermark: true,
  signatures: [] as PrintSignatureSlot[],
  auto_print: true,
  auto_print_kot: false,
  copies: 1,
  show_reprint_label: true,
  open_cash_drawer: true,
  auto_cut: true,
})

const isEdit = computed(() => Boolean(props.editingTemplate))

const selectedDocMeta = computed(() =>
  props.catalog?.document_types.find((d) => d.value === form.document_type) ?? null,
)

type BasePaperFamily = '80mm' | '58mm' | 'a4' | 'a5' | 'label_33x15' | 'label_50x30' | 'label_a4_grid'
type PaperOrientation = 'portrait' | 'landscape'

const basePaperFamily = computed<BasePaperFamily>({
  get() {
    if (form.paper_size === 'a4_portrait' || form.paper_size === 'a4_landscape') return 'a4'
    if (form.paper_size === 'a5_portrait' || form.paper_size === 'a5_landscape') return 'a5'
    return form.paper_size
  },
  set(nextFamily: BasePaperFamily) {
    const allowed = selectedDocMeta.value?.allowed_paper_sizes ?? []
    if (nextFamily === 'a4') {
      const want: PrintPaperSize = paperOrientation.value === 'landscape' ? 'a4_landscape' : 'a4_portrait'
      form.paper_size = allowed.includes(want) ? want : (allowed.includes('a4_portrait') ? 'a4_portrait' : 'a4_landscape')
      return
    }
    if (nextFamily === 'a5') {
      const want: PrintPaperSize = paperOrientation.value === 'portrait' ? 'a5_portrait' : 'a5_landscape'
      form.paper_size = allowed.includes(want) ? want : (allowed.includes('a5_landscape') ? 'a5_landscape' : 'a5_portrait')
      return
    }
    form.paper_size = nextFamily
  },
})

const paperFamilyOptions = computed<Array<{ value: BasePaperFamily; label: string }>>(() => {
  const allowed = selectedDocMeta.value?.allowed_paper_sizes ?? []
  const opts: Array<{ value: BasePaperFamily; label: string }> = []
  if (allowed.includes('80mm')) opts.push({ value: '80mm', label: 'Thermal 80mm' })
  if (allowed.includes('58mm')) opts.push({ value: '58mm', label: 'Thermal 58mm' })
  if (allowed.includes('a5_portrait') || allowed.includes('a5_landscape')) {
    opts.push({ value: 'a5', label: 'Kertas A5' })
  }
  if (allowed.includes('a4_portrait') || allowed.includes('a4_landscape')) {
    opts.push({ value: 'a4', label: 'Kertas A4' })
  }
  if (allowed.includes('label_33x15')) opts.push({ value: 'label_33x15', label: 'Stiker 33×15mm' })
  if (allowed.includes('label_50x30')) opts.push({ value: 'label_50x30', label: 'Stiker 50×30mm' })
  if (allowed.includes('label_a4_grid')) opts.push({ value: 'label_a4_grid', label: 'Label Grid A4' })
  return opts
})

const supportsOrientation = computed(() => {
  const allowed = selectedDocMeta.value?.allowed_paper_sizes ?? []
  if (basePaperFamily.value === 'a4') {
    return allowed.includes('a4_portrait') && allowed.includes('a4_landscape')
  }
  if (basePaperFamily.value === 'a5') {
    return allowed.includes('a5_portrait') && allowed.includes('a5_landscape')
  }
  return false
})

const paperOrientation = computed<PaperOrientation>({
  get() {
    return form.paper_size === 'a4_landscape' || form.paper_size === 'a5_landscape'
      ? 'landscape'
      : 'portrait'
  },
  set(next: PaperOrientation) {
    if (basePaperFamily.value === 'a4') {
      form.paper_size = next === 'landscape' ? 'a4_landscape' : 'a4_portrait'
    } else if (basePaperFamily.value === 'a5') {
      form.paper_size = next === 'landscape' ? 'a5_landscape' : 'a5_portrait'
    }
  },
})

/**
 * Dynamically show ONLY fields & toggles that actually apply to the chosen document_type & paper_size.
 */
const fieldCaps = computed(() => {
  const doc = form.document_type
  const isThermal = form.paper_size === '58mm' || form.paper_size === '80mm'
  const isLabel =
    form.paper_size === 'label_33x15' ||
    form.paper_size === 'label_50x30' ||
    form.paper_size === 'label_a4_grid'
  const isFormalPaper = !isThermal && !isLabel

  const isPosSales = doc === 'pos_receipt' || doc === 'pos_prebill'
  const isSalesInvoice = doc === 'pos_invoice' || doc === 'sales_return'
  const isKot = doc === 'pos_kot'
  const isShift = doc === 'shift_report'
  const isBarcode = doc === 'barcode_label'
  const isPurchasePriced =
    doc === 'purchase_order' ||
    doc === 'purchase_request' ||
    doc === 'purchase_invoice' ||
    doc === 'purchase_return'
  const isInventory =
    doc === 'stock_transfer' ||
    doc === 'stock_request' ||
    doc === 'stock_opname' ||
    doc === 'stock_card'
  const isCashVoucher = doc === 'cash_voucher'

  const showLogo = !isKot && !isBarcode
  const showHeaderLines = !isBarcode
  const showFooterLines = !isKot && !isBarcode
  const showAccentColor = isFormalPaper && !isKot && !isBarcode
  const showSignatures = isFormalPaper && !isPosSales && !isKot && !isBarcode && !isShift

  const showAddressPhone = !isKot && !isBarcode
  const showCashier = isPosSales || isSalesInvoice || isShift
  const showCustomer = isPosSales || isSalesInvoice
  const showSku = isPosSales || isSalesInvoice || isPurchasePriced || doc === 'goods_receipt' || isInventory || isBarcode
  const showPrice = isBarcode
  const showBarcodeNumber = isBarcode
  const showDiscount = isPosSales || isSalesInvoice
  const showTax = isPosSales || isSalesInvoice || isPurchasePriced
  const showNotes = !isBarcode
  const showQr = isPosSales || isSalesInvoice
  const showWatermark = isFormalPaper && !isBarcode

  const showCopies = isPosSales || isKot || isSalesInvoice || isShift || isBarcode
  const showAutoPrint = isPosSales || isSalesInvoice
  const showAutoPrintKot = doc === 'pos_receipt'
  const showReprintLabel = isPosSales || isSalesInvoice
  const showAutoCut = isThermal
  const showOpenDrawer = doc === 'pos_receipt' && isThermal

  const hasBrandingSection = showLogo || showHeaderLines || showFooterLines || showAccentColor || showSignatures
  const hasDisplaySection =
    showLogo ||
    showAddressPhone ||
    showCashier ||
    showCustomer ||
    showSku ||
    showPrice ||
    showBarcodeNumber ||
    showDiscount ||
    showTax ||
    showNotes ||
    showQr ||
    showWatermark
  const hasBehaviorSection =
    showAutoPrint || showAutoPrintKot || showReprintLabel || showAutoCut || showOpenDrawer

  return {
    isThermal,
    isLabel,
    isFormalPaper,
    isCashVoucher,
    showLogo,
    showHeaderLines,
    showFooterLines,
    showAccentColor,
    showSignatures,
    showAddressPhone,
    showCashier,
    showCustomer,
    showSku,
    showPrice,
    showBarcodeNumber,
    showDiscount,
    showTax,
    showNotes,
    showQr,
    showWatermark,
    showCopies,
    showAutoPrint,
    showAutoPrintKot,
    showReprintLabel,
    showAutoCut,
    showOpenDrawer,
    hasBrandingSection,
    hasDisplaySection,
    hasBehaviorSection,
  }
})

function normalizeSignatureList(raw: PrintSignatureInput[] | undefined): PrintSignatureSlot[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((item): PrintSignatureSlot | null => {
      if (typeof item === 'string') {
        const label = item.trim()
        return label ? { label, source: 'blank', name: null, title: null, image_url: null } : null
      }
      if (item && typeof item === 'object') {
        const hasManual = Boolean(item.name || item.title || item.image_url)
        return {
          label: item.label ?? '',
          source: item.source ?? (hasManual ? 'manual' : 'blank'),
          name: item.name ?? null,
          title: item.title ?? null,
          image_url: item.image_url ?? null,
        }
      }
      return null
    })
    .filter((s): s is PrintSignatureSlot => s !== null)
    .slice(0, 4)
}

function splitLines(raw: string): string[] {
  return raw
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .slice(0, 5)
}

function hydrateFromEditing(item: PrintTemplateItem | null) {
  fieldErrors.value = {}
  if (item) {
    form.document_type = item.document_type
    form.name = item.name
    form.paper_size = item.paper_size
    form.layout_variant = item.layout_variant
    form.is_default = item.is_default
    form.is_active = item.is_active

    const cfg = item.config
    form.show_logo = cfg.branding.show_logo
    form.logo_url = cfg.branding.logo_url ?? ''
    form.header_lines_text = (cfg.branding.header_lines ?? []).join('\n')
    form.footer_lines_text = (cfg.branding.footer_lines ?? []).join('\n')
    form.accent_color = cfg.branding.accent_color || '#0f172a'

    form.show_branch_address = cfg.display.show_branch_address
    form.show_branch_phone = cfg.display.show_branch_phone
    form.show_cashier = cfg.display.show_cashier
    form.show_customer = cfg.display.show_customer
    form.show_sku = cfg.display.show_sku
    form.show_price = cfg.display.show_price ?? true
    form.show_barcode_number = cfg.display.show_barcode_number ?? true
    form.show_discount_detail = cfg.display.show_discount_detail
    form.show_tax_breakdown = cfg.display.show_tax_breakdown
    form.show_notes = cfg.display.show_notes
    form.show_qr = cfg.display.show_qr
    form.show_watermark = cfg.display.show_watermark

    form.signatures = normalizeSignatureList(cfg.signatures)

    form.auto_print = cfg.behavior.auto_print
    form.auto_print_kot = cfg.behavior.auto_print_kot
    form.copies = cfg.behavior.copies
    form.show_reprint_label = cfg.behavior.show_reprint_label
    form.open_cash_drawer = cfg.behavior.open_cash_drawer
    form.auto_cut = cfg.behavior.auto_cut
    return
  }

  const firstDoc = props.catalog?.document_types[0]
  form.document_type = firstDoc?.value ?? 'pos_receipt'
  applyDocumentTypeDefaults(form.document_type)
  form.name = ''
  form.layout_variant = 'classic'
  form.is_default = false
  form.is_active = true
}

function applyDocumentTypeDefaults(docType: PrintDocumentType) {
  const meta = props.catalog?.document_types.find((d) => d.value === docType)
  if (!meta) return
  form.paper_size = meta.default_paper_size
  const cfg = meta.default_config
  form.show_logo = cfg.branding.show_logo
  form.logo_url = cfg.branding.logo_url ?? ''
  form.header_lines_text = (cfg.branding.header_lines ?? []).join('\n')
  form.footer_lines_text = (cfg.branding.footer_lines ?? []).join('\n')
  form.accent_color = cfg.branding.accent_color || '#0f172a'
  form.show_branch_address = cfg.display.show_branch_address
  form.show_branch_phone = cfg.display.show_branch_phone
  form.show_cashier = cfg.display.show_cashier
  form.show_customer = cfg.display.show_customer
  form.show_sku = cfg.display.show_sku
  form.show_price = cfg.display.show_price ?? true
  form.show_barcode_number = cfg.display.show_barcode_number ?? true
  form.show_discount_detail = cfg.display.show_discount_detail
  form.show_tax_breakdown = cfg.display.show_tax_breakdown
  form.show_notes = cfg.display.show_notes
  form.show_qr = cfg.display.show_qr
  form.show_watermark = cfg.display.show_watermark
  form.signatures = normalizeSignatureList(cfg.signatures)
  form.auto_print = cfg.behavior.auto_print
  form.auto_print_kot = cfg.behavior.auto_print_kot
  form.copies = cfg.behavior.copies
  form.show_reprint_label = cfg.behavior.show_reprint_label
  form.open_cash_drawer = cfg.behavior.open_cash_drawer
  form.auto_cut = cfg.behavior.auto_cut
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      hydrateFromEditing(props.editingTemplate)
    }
  },
)

function handleDocTypeChange(val: string) {
  const next = val as PrintDocumentType
  form.document_type = next
  if (!isEdit.value) {
    applyDocumentTypeDefaults(next)
  }
}

function triggerLogoPicker() {
  logoInputRef.value?.click()
}

async function handleLogoFileChange(event: Event) {
  const target = event.target as HTMLInputElement | null
  const file = target?.files?.[0]
  if (!file) return

  const allowedTypes = ['image/png', 'image/jpeg', 'image/webp']
  if (!allowedTypes.includes(file.type)) {
    toast.error('Format logo harus PNG, JPG, atau WebP.')
    if (target) target.value = ''
    return
  }

  if (file.size > 1024 * 1024) {
    toast.error('Ukuran logo maksimal 1 MB.')
    if (target) target.value = ''
    return
  }

  uploadingLogo.value = true
  try {
    const uploaded = await printTemplateService.uploadLogo(file)
    form.logo_url = uploaded.url
    form.show_logo = true
    toast.success('Logo berhasil diunggah.')
  } catch (err: unknown) {
    const axiosErr = err as { response?: { data?: { message?: string } } }
    toast.error(axiosErr.response?.data?.message || 'Gagal mengunggah logo.')
  } finally {
    uploadingLogo.value = false
    if (target) target.value = ''
  }
}

function clearLogo() {
  form.logo_url = ''
}

const sampleTransaction: SalesTransaction = {
  id: 1,
  transaction_number: 'TRX-20270102-00012',
  status: 'completed',
  status_label: 'Selesai',
  order_type: 'dine_in',
  order_type_label: 'Dine-In',
  queue_number: 'A-12',
  dining_table: { id: 4, code: 'T04', name: 'Meja 04' },
  branch: { id: 1, name: 'Jeevan Coffee & Kitchen — Sudirman' },
  creator: { id: 2, name: 'Rina Kasir' },
  customer: { id: 8, name: 'Budi Santoso', phone: '0812-3456-7890' },
  subtotal: 98000,
  discount_amount: 10000,
  service_charge_rate: 5,
  service_charge_amount: 4400,
  tax_amount: 9240,
  grand_total: 101640,
  paid_amount: 110000,
  change_amount: 8360,
  notes: 'Tolong sajikan kopi bersamaan dengan makanan',
  sold_at: new Date().toISOString(),
  created_at: new Date().toISOString(),
  items: [
    {
      id: 1,
      product_id: 1,
      product_variant_id: 1,
      product_name: 'Kopi Susu Gula Aren',
      variant_name: 'Large / Iced',
      sku: 'BV-KSGA-L',
      quantity: 2,
      unit_name: 'Cup',
      unit_price: 28000,
      modifiers_total: 4000,
      discount_amount: 5000,
      subtotal: 64000,
      total: 59000,
      notes: 'Less sugar',
      modifiers: [
        { id: 1, modifier_option_name: 'Extra Espresso Shot', quantity: 1, unit_price: 4000, subtotal: 4000 },
      ],
    },
    {
      id: 2,
      product_id: 2,
      product_variant_id: 2,
      product_name: 'Nasi Goreng Kampung',
      variant_name: 'Regular',
      sku: 'FD-NGK-R',
      quantity: 1,
      unit_name: 'Porsi',
      unit_price: 39000,
      modifiers_total: 0,
      discount_amount: 5000,
      subtotal: 39000,
      total: 34000,
      notes: 'Pedas sedang',
      modifiers: [],
    },
  ],
  payments: [
    { id: 1, payment_method: 'cash', payment_method_label: 'Tunai', amount: 110000, reference_number: null },
  ],
} as unknown as SalesTransaction

const previewResolved = computed<ResolvedPrintTemplate>(() => ({
  document_type: form.document_type,
  document_type_label: selectedDocMeta.value?.label ?? form.document_type,
  source: 'merchant_default',
  template_id: props.editingTemplate?.id ?? null,
  template_name: form.name || 'Pratinjau Template',
  assignment_id: null,
  scope_type: null,
  scope_id: null,
  paper_size: form.paper_size,
  layout_variant: form.layout_variant,
  config: {
    branding: {
      show_logo: fieldCaps.value.showLogo ? form.show_logo : false,
      logo_url: fieldCaps.value.showLogo ? form.logo_url.trim() || null : null,
      header_lines: fieldCaps.value.showHeaderLines ? splitLines(form.header_lines_text) : [],
      footer_lines: fieldCaps.value.showFooterLines ? splitLines(form.footer_lines_text) : [],
      accent_color: fieldCaps.value.showAccentColor ? form.accent_color : '#0f172a',
    },
    display: {
      show_branch_address: fieldCaps.value.showAddressPhone ? form.show_branch_address : false,
      show_branch_phone: fieldCaps.value.showAddressPhone ? form.show_branch_phone : false,
      show_cashier: fieldCaps.value.showCashier ? form.show_cashier : false,
      show_customer: fieldCaps.value.showCustomer ? form.show_customer : false,
      show_sku: fieldCaps.value.showSku ? form.show_sku : false,
      show_price: fieldCaps.value.showPrice ? form.show_price : true,
      show_barcode_number: fieldCaps.value.showBarcodeNumber ? form.show_barcode_number : true,
      show_discount_detail: fieldCaps.value.showDiscount ? form.show_discount_detail : false,
      show_tax_breakdown: fieldCaps.value.showTax ? form.show_tax_breakdown : false,
      show_notes: fieldCaps.value.showNotes ? form.show_notes : false,
      show_qr: fieldCaps.value.showQr ? form.show_qr : false,
      show_watermark: fieldCaps.value.showWatermark ? form.show_watermark : false,
    },
    signatures: fieldCaps.value.showSignatures
      ? form.signatures
          .filter((s) => s.label.trim() !== '')
          .map((s) => ({
            label: s.label.trim(),
            source: s.source ?? (s.name || s.title || s.image_url ? 'manual' : 'blank'),
            name: s.name?.trim() || null,
            title: s.title?.trim() || null,
            image_url: s.image_url?.trim() || null,
          }))
          .slice(0, 4)
      : [],
    behavior: {
      auto_print: fieldCaps.value.showAutoPrint ? form.auto_print : false,
      auto_print_kot: fieldCaps.value.showAutoPrintKot ? form.auto_print_kot : false,
      copies: fieldCaps.value.showCopies ? Math.max(1, Math.min(5, Number(form.copies) || 1)) : 1,
      show_reprint_label: fieldCaps.value.showReprintLabel ? form.show_reprint_label : false,
      open_cash_drawer: fieldCaps.value.showOpenDrawer ? form.open_cash_drawer : false,
      auto_cut: fieldCaps.value.showAutoCut ? form.auto_cut : false,
    },
  },
}))

const previewHtml = computed(() =>
  renderDocumentPreviewHtml(
    form.document_type,
    previewResolved.value,
    sampleTransaction,
    sampleQrDataUrl.value,
  ),
)

const paperRowGridClass = computed(() => {
  const count = 2 + (supportsOrientation.value ? 1 : 0) + (fieldCaps.value.showCopies ? 1 : 0)
  return count === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
})

const previewGeometry = computed(() => {
  switch (form.paper_size) {
    case '58mm':
      return { width: 220, height: 500, scale: 1, label: '58 mm Roll' }
    case '80mm':
      return { width: 302, height: 520, scale: 1, label: '80 mm Roll' }
    case 'a4_portrait':
      return { width: 794, height: 1123, scale: 0.42, label: 'A4 Portrait · 210×297 mm' }
    case 'a4_landscape':
      return { width: 1123, height: 794, scale: 0.31, label: 'A4 Landscape · 297×210 mm' }
    case 'a5_portrait':
      return { width: 559, height: 794, scale: 0.5, label: 'A5 Portrait · 148×210 mm' }
    case 'a5_landscape':
      return { width: 794, height: 559, scale: 0.44, label: 'A5 Landscape · 210×148 mm' }
    case 'label_33x15':
      return { width: 130, height: 64, scale: 1.4, label: '33×15 mm' }
    case 'label_50x30':
      return { width: 196, height: 120, scale: 1.25, label: '50×30 mm' }
    case 'label_a4_grid':
      return { width: 794, height: 1123, scale: 0.42, label: 'Label Grid A4' }
    default:
      return { width: 794, height: 1123, scale: 0.42, label: form.paper_size }
  }
})

const previewWrapperStyle = computed(() => ({
  width: `${Math.round(previewGeometry.value.width * previewGeometry.value.scale)}px`,
  height: `${Math.round(previewGeometry.value.height * previewGeometry.value.scale)}px`,
}))

const previewIframeStyle = computed(() => ({
  width: `${previewGeometry.value.width}px`,
  height: `${previewGeometry.value.height}px`,
  transform: `scale(${previewGeometry.value.scale})`,
  transformOrigin: 'top left',
}))

async function handleSubmit() {
  fieldErrors.value = {}
  if (!form.name.trim()) {
    fieldErrors.value.name = 'Nama template wajib diisi.'
    return
  }

  submitting.value = true
  try {
    const payload: PrintTemplatePayload = {
      document_type: form.document_type,
      name: form.name.trim(),
      paper_size: form.paper_size,
      layout_variant: form.layout_variant,
      is_default: form.is_default,
      is_active: form.is_active,
      config: previewResolved.value.config,
    }

    const saved = props.editingTemplate
      ? await printTemplateService.update(props.editingTemplate.id, payload)
      : await printTemplateService.create(payload)

    toast.success(
      props.editingTemplate
        ? 'Template cetakan berhasil diperbarui.'
        : 'Template cetakan baru berhasil dibuat.',
    )
    emit('saved', saved)
    emit('update:open', false)
  } catch (err: unknown) {
    const axiosErr = err as {
      response?: { status?: number; data?: { message?: string; errors?: Record<string, string[]> } }
    }
    if (axiosErr.response?.status === 422 && axiosErr.response.data?.errors) {
      const mapped: Record<string, string> = {}
      for (const [key, msgs] of Object.entries(axiosErr.response.data.errors)) {
        mapped[key] = msgs[0] ?? 'Input tidak valid.'
      }
      fieldErrors.value = mapped
      toast.error(axiosErr.response.data.message || 'Periksa kembali isian template.')
    } else {
      toast.error(axiosErr.response?.data?.message || 'Gagal menyimpan template cetakan.')
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent
      class="p-0 gap-0 overflow-hidden sm:max-w-5xl max-h-[92vh] flex flex-col"
      @interact-outside.prevent
    >
      <DialogHeader class="px-6 pt-5 pb-4 pr-12 border-b bg-muted/20 shrink-0">
        <DialogTitle class="flex items-center gap-2 text-base font-semibold">
          <HugeiconsIcon :icon="PrinterIcon" class="size-5 text-primary" aria-hidden="true" />
          <span>{{ isEdit ? 'Edit Template Cetakan' : 'Buat Template Cetakan Baru' }}</span>
        </DialogTitle>
        <DialogDescription class="text-xs">
          Field dan pratinjau otomatis menyesuaikan jenis dokumen & ukuran kertas yang dipilih.
        </DialogDescription>
      </DialogHeader>

      <div class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
        <!-- Form Kolom Kiri -->
        <div class="lg:col-span-7 overflow-y-auto px-6 py-5 space-y-5 border-b lg:border-b-0 lg:border-r">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div class="space-y-1.5">
              <Label class="text-xs font-semibold">Jenis Dokumen</Label>
              <Select
                :model-value="form.document_type"
                :disabled="isEdit"
                @update:model-value="(val) => handleDocTypeChange(String(val))"
              >
                <SelectTrigger class="w-full text-xs">
                  <SelectValue placeholder="Pilih Jenis Dokumen" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="doc in catalog?.document_types ?? []"
                    :key="doc.value"
                    :value="doc.value"
                  >
                    {{ doc.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div class="space-y-1.5">
              <Label class="text-xs font-semibold">Nama Template</Label>
              <Input
                v-model="form.name"
                placeholder="Mis. Struk Cafe Dine-In 80mm"
                class="text-xs"
              />
              <p v-if="fieldErrors.name" class="text-[11px] text-destructive">{{ fieldErrors.name }}</p>
            </div>
          </div>

          <div class="grid grid-cols-1 gap-4" :class="paperRowGridClass">
            <div class="space-y-1.5">
              <Label class="text-xs font-semibold">Ukuran Kertas</Label>
              <Select v-model="basePaperFamily">
                <SelectTrigger class="w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="p in paperFamilyOptions" :key="p.value" :value="p.value">
                    {{ p.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
              <p v-if="fieldErrors.paper_size" class="text-[11px] text-destructive">
                {{ fieldErrors.paper_size }}
              </p>
            </div>

            <div v-if="supportsOrientation" class="space-y-1.5">
              <Label class="text-xs font-semibold">Posisi Kertas</Label>
              <Select v-model="paperOrientation">
                <SelectTrigger class="w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="portrait">Portrait (Tegak)</SelectItem>
                  <SelectItem value="landscape">Landscape (Mendatar)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div class="space-y-1.5">
              <Label class="text-xs font-semibold">Gaya Layout</Label>
              <Select v-model="form.layout_variant">
                <SelectTrigger class="w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="v in catalog?.layout_variants ?? []"
                    :key="v.value"
                    :value="v.value"
                  >
                    {{ v.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div v-if="fieldCaps.showCopies" class="space-y-1.5">
              <Label class="text-xs font-semibold">Jumlah Rangkap</Label>
              <Select
                :model-value="String(form.copies)"
                @update:model-value="(val) => (form.copies = Number(val))"
              >
                <SelectTrigger class="w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">1 Rangkap</SelectItem>
                  <SelectItem value="2">2 Rangkap</SelectItem>
                  <SelectItem value="3">3 Rangkap</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <!-- Branding & Teks -->
          <div v-if="fieldCaps.hasBrandingSection" class="rounded-lg border p-4 space-y-3 bg-card">
            <p class="text-xs font-semibold text-foreground">Identitas & Teks Tambahan</p>

            <div
              v-if="fieldCaps.showHeaderLines || fieldCaps.showFooterLines"
              class="grid grid-cols-1 gap-3"
              :class="fieldCaps.showHeaderLines && fieldCaps.showFooterLines ? 'sm:grid-cols-2' : ''"
            >
              <div v-if="fieldCaps.showHeaderLines" class="space-y-1.5">
                <Label class="text-[11px]">Baris Header Tambahan (maks 5 baris)</Label>
                <Textarea
                  v-model="form.header_lines_text"
                  rows="2"
                  placeholder="Satu kalimat per baris..."
                  class="text-xs resize-none"
                />
              </div>
              <div v-if="fieldCaps.showFooterLines" class="space-y-1.5">
                <Label class="text-[11px]">Baris Footer / Catatan Kaki (maks 5 baris)</Label>
                <Textarea
                  v-model="form.footer_lines_text"
                  rows="2"
                  placeholder="Terima kasih atas kunjungan Anda!"
                  class="text-xs resize-none"
                />
              </div>
            </div>

            <div
              v-if="fieldCaps.showLogo || fieldCaps.showAccentColor"
              class="grid grid-cols-1 gap-3"
              :class="fieldCaps.showLogo && fieldCaps.showAccentColor ? 'sm:grid-cols-2' : ''"
            >
              <div v-if="fieldCaps.showLogo" class="space-y-1.5">
                <Label class="text-[11px]">Logo Cetakan (PNG / JPG / WebP, maks 1 MB)</Label>
                <input
                  ref="logoInputRef"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  class="hidden"
                  @change="handleLogoFileChange"
                />
                <div class="flex items-center gap-2.5">
                  <div
                    class="h-10 w-16 rounded-md border bg-muted/30 flex items-center justify-center overflow-hidden shrink-0"
                  >
                    <img
                      v-if="previewLogoSrc"
                      :src="previewLogoSrc"
                      alt="Logo"
                      class="max-h-full max-w-full object-contain p-1"
                    />
                    <span v-else class="text-[10px] text-muted-foreground">Kosong</span>
                  </div>
                  <div class="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      class="h-8 px-2.5 text-xs"
                      :disabled="uploadingLogo"
                      @click="triggerLogoPicker"
                    >
                      <HugeiconsIcon :icon="Upload01Icon" class="size-3.5 mr-1.5" aria-hidden="true" />
                      {{ uploadingLogo ? 'Mengunggah...' : form.logo_url ? 'Ganti Logo' : 'Upload Logo' }}
                    </Button>
                    <Button
                      v-if="form.logo_url"
                      type="button"
                      variant="ghost"
                      size="sm"
                      class="h-8 px-2 text-xs text-destructive hover:text-destructive"
                      :disabled="uploadingLogo"
                      @click="clearLogo"
                    >
                      <HugeiconsIcon :icon="Delete02Icon" class="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </div>
              <div v-if="fieldCaps.showAccentColor" class="space-y-1.5">
                <Label class="text-[11px]">Warna Aksen Dokumen</Label>
                <div class="flex items-center gap-2">
                  <input
                    v-model="form.accent_color"
                    type="color"
                    class="h-8 w-10 rounded border bg-background cursor-pointer"
                  />
                  <Input v-model="form.accent_color" class="h-8 text-xs tabular-nums" />
                </div>
              </div>
            </div>

            <div v-if="fieldCaps.showSignatures" class="pt-1">
              <PrintSignatureListEditor v-model="form.signatures" />
            </div>
          </div>

          <!-- Elemen Tampilan -->
          <div v-if="fieldCaps.hasDisplaySection" class="rounded-lg border p-4 space-y-3 bg-card">
            <p class="text-xs font-semibold text-foreground">Elemen yang Ditampilkan</p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-y-2.5 gap-x-4 text-xs">
              <label v-if="fieldCaps.showLogo" class="flex items-center justify-between gap-2">
                <span>Tampilkan Logo</span>
                <Switch v-model="form.show_logo" />
              </label>
              <label v-if="fieldCaps.showAddressPhone" class="flex items-center justify-between gap-2">
                <span>Alamat Cabang / Toko</span>
                <Switch v-model="form.show_branch_address" />
              </label>
              <label v-if="fieldCaps.showAddressPhone" class="flex items-center justify-between gap-2">
                <span>Telepon Cabang / Toko</span>
                <Switch v-model="form.show_branch_phone" />
              </label>
              <label v-if="fieldCaps.showCashier" class="flex items-center justify-between gap-2">
                <span>Nama Kasir</span>
                <Switch v-model="form.show_cashier" />
              </label>
              <label v-if="fieldCaps.showCustomer" class="flex items-center justify-between gap-2">
                <span>Nama Pelanggan</span>
                <Switch v-model="form.show_customer" />
              </label>
              <label v-if="fieldCaps.showSku" class="flex items-center justify-between gap-2">
                <span>Kode SKU</span>
                <Switch v-model="form.show_sku" />
              </label>
              <label v-if="fieldCaps.showPrice" class="flex items-center justify-between gap-2">
                <span>Tampilkan Harga</span>
                <Switch v-model="form.show_price" />
              </label>
              <label v-if="fieldCaps.showBarcodeNumber" class="flex items-center justify-between gap-2">
                <span>Nomor Barcode</span>
                <Switch v-model="form.show_barcode_number" />
              </label>
              <label v-if="fieldCaps.showDiscount" class="flex items-center justify-between gap-2">
                <span>Rincian Diskon</span>
                <Switch v-model="form.show_discount_detail" />
              </label>
              <label v-if="fieldCaps.showTax" class="flex items-center justify-between gap-2">
                <span>Rincian Pajak</span>
                <Switch v-model="form.show_tax_breakdown" />
              </label>
              <label v-if="fieldCaps.showNotes" class="flex items-center justify-between gap-2">
                <span>Catatan Dokumen / Item</span>
                <Switch v-model="form.show_notes" />
              </label>
              <label v-if="fieldCaps.showQr" class="flex items-center justify-between gap-2">
                <span>QR Code Nomor Dokumen</span>
                <Switch v-model="form.show_qr" />
              </label>
              <label v-if="fieldCaps.showWatermark" class="flex items-center justify-between gap-2">
                <span>Watermark DRAFT / VOID</span>
                <Switch v-model="form.show_watermark" />
              </label>
            </div>
          </div>

          <!-- Perilaku Auto-Print & Default -->
          <div class="rounded-lg border p-4 space-y-3 bg-card">
            <p class="text-xs font-semibold text-foreground">
              {{ fieldCaps.hasBehaviorSection ? 'Perilaku Cetak & Status Default' : 'Status Default Template' }}
            </p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-y-2.5 gap-x-4 text-xs">
              <label v-if="fieldCaps.showAutoPrint" class="flex items-center justify-between gap-2">
                <span>Auto-Print saat Bayar</span>
                <Switch v-model="form.auto_print" />
              </label>
              <label v-if="fieldCaps.showAutoPrintKot" class="flex items-center justify-between gap-2">
                <span>Auto-Print KOT Dapur</span>
                <Switch v-model="form.auto_print_kot" />
              </label>
              <label v-if="fieldCaps.showReprintLabel" class="flex items-center justify-between gap-2">
                <span>Label CETAK ULANG (COPY)</span>
                <Switch v-model="form.show_reprint_label" />
              </label>
              <label v-if="fieldCaps.showAutoCut" class="flex items-center justify-between gap-2">
                <span>Auto-Cut Kertas</span>
                <Switch v-model="form.auto_cut" />
              </label>
              <label v-if="fieldCaps.showOpenDrawer" class="flex items-center justify-between gap-2">
                <span>Buka Laci Kasir Otomatis</span>
                <Switch v-model="form.open_cash_drawer" />
              </label>
              <label class="flex items-center justify-between gap-2">
                <span>Jadikan Default Merchant</span>
                <Switch v-model="form.is_default" />
              </label>
            </div>
            <p v-if="fieldErrors.is_default" class="text-[11px] text-destructive">
              {{ fieldErrors.is_default }}
            </p>
          </div>
        </div>

        <!-- Live Preview Kolom Kanan -->
        <div class="lg:col-span-5 bg-muted/35 p-4 flex flex-col min-h-[360px] overflow-hidden">
          <div class="flex items-center justify-between gap-2 mb-3 shrink-0">
            <div class="min-w-0">
              <p class="text-xs font-semibold text-foreground truncate">
                Live Preview · {{ selectedDocMeta?.label || form.document_type }}
              </p>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <Badge variant="outline" class="text-[10px]">
                {{ previewGeometry.label }}
              </Badge>
              <Button
                type="button"
                variant="outline"
                size="sm"
                class="h-6 px-2 text-[11px]"
                :disabled="printingSample"
                @click="printPreviewHtml(previewHtml)"
              >
                <HugeiconsIcon :icon="PrinterIcon" class="size-3 mr-1" aria-hidden="true" />
                Cetak Contoh
              </Button>
            </div>
          </div>
          <div class="flex-1 rounded-xl border bg-slate-100/80 dark:bg-slate-900/40 p-3 overflow-auto flex items-start justify-center">
            <div
              class="shrink-0 overflow-hidden rounded-md border border-border/70 bg-white shadow-sm transition-all"
              :style="previewWrapperStyle"
            >
              <iframe
                :srcdoc="previewHtml"
                title="Pratinjau Cetakan"
                class="border-0 bg-white block"
                :style="previewIframeStyle"
              />
            </div>
          </div>
        </div>
      </div>

      <DialogFooter class="mx-0 mb-0 px-6 py-3.5 rounded-none border-t bg-muted/30 shrink-0 flex flex-row items-center justify-between gap-3">
        <p class="text-[11px] text-muted-foreground hidden sm:block">
          Data pada pratinjau adalah contoh; saat dicetak akan memakai data transaksi & lokasi aktual.
        </p>
        <div class="flex items-center gap-2 ml-auto">
          <Button
            variant="outline"
            size="sm"
            class="h-9 px-4 text-xs"
            :disabled="submitting"
            @click="emit('update:open', false)"
          >
            Batal
          </Button>
          <Button size="sm" class="h-9 px-4 text-xs font-semibold" :disabled="submitting" @click="handleSubmit">
            <HugeiconsIcon :icon="FloppyDiskIcon" class="size-4 mr-1.5" aria-hidden="true" />
            {{ submitting ? 'Menyimpan...' : 'Simpan Template' }}
          </Button>
        </div>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
