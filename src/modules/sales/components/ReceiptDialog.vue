<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import QRCode from 'qrcode'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Printer, XCircle } from '@lucide/vue'
import {
  renderInvoiceA5Html,
  renderKitchenTicketHtml,
  renderThermalReceiptHtml,
} from '@/core/printing/html-renderer'
import { usePrintEngine } from '@/core/printing/usePrintEngine'
import type { ResolvedPrintTemplate } from '@/modules/settings/types/print-template.types'
import type { PosPrintTemplate, SalesTransaction } from '../types/sales.types'

type ActivePrintTab = PosPrintTemplate | 'kitchen_ticket'

const props = defineProps<{
  open: boolean
  transaction: SalesTransaction | null
  allowVoid?: boolean
  defaultTemplate?: PosPrintTemplate
  showKitchenTicket?: boolean
  resolvedTemplate?: ResolvedPrintTemplate | null
  resolvedKotTemplate?: ResolvedPrintTemplate | null
  isReprint?: boolean
}>()

const { printTransaction, printKitchenTicket, printing } = usePrintEngine()
const qrDataUrl = ref<string | null>(null)

watch(
  () => [props.open, props.transaction?.transaction_number, props.resolvedTemplate?.config.display.show_qr] as const,
  async ([isOpen, txNumber, showQr]) => {
    if (!isOpen || !txNumber || !showQr) {
      qrDataUrl.value = null
      return
    }
    try {
      qrDataUrl.value = await QRCode.toDataURL(txNumber, {
        width: 120,
        margin: 1,
        errorCorrectionLevel: 'M',
      })
    } catch {
      qrDataUrl.value = null
    }
  },
  { immediate: true },
)

const previewHtml = computed(() => {
  if (!props.transaction) return ''
  if (activeTemplate.value === 'kitchen_ticket') {
    return renderKitchenTicketHtml(props.transaction, props.resolvedKotTemplate ?? null)
  }
  if (activeTemplate.value === 'invoice_a5') {
    return renderInvoiceA5Html(props.transaction, props.resolvedTemplate ?? null, {
      paperSize: 'a5_landscape',
      isReprint: props.isReprint ?? false,
      qrDataUrl: qrDataUrl.value,
    })
  }
  return renderThermalReceiptHtml(props.transaction, props.resolvedTemplate ?? null, {
    paperSize: activeTemplate.value === 'thermal_58mm' ? '58mm' : '80mm',
    isReprint: props.isReprint ?? false,
    qrDataUrl: qrDataUrl.value,
  })
})

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'void', transaction: SalesTransaction): void
}>()

const STORAGE_KEY = 'jeevan_pos_print_template'

function resolveInitialTemplate(): PosPrintTemplate {
  if (typeof window !== 'undefined') {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (saved === 'thermal_80mm' || saved === 'thermal_58mm' || saved === 'invoice_a5') {
      return saved
    }
    // Backward compatibility with previous width preference
    const legacy = window.localStorage.getItem('jeevan_pos_receipt_width')
    if (legacy === '58mm') return 'thermal_58mm'
  }
  return props.defaultTemplate ?? 'thermal_80mm'
}

const activeTemplate = ref<ActivePrintTab>(resolveInitialTemplate())

const hasKitchenTicketTab = computed(() =>
  Boolean(
    props.showKitchenTicket ||
      props.transaction?.queue_number ||
      (props.transaction?.order_type && props.transaction.order_type !== 'retail'),
  ),
)

watch(
  () => props.defaultTemplate,
  (nextDefault) => {
    if (!nextDefault) return
    if (typeof window === 'undefined' || !window.localStorage.getItem(STORAGE_KEY)) {
      activeTemplate.value = nextDefault
    }
  },
)

watch(activeTemplate, (val) => {
  if (typeof window !== 'undefined' && val !== 'kitchen_ticket') {
    window.localStorage.setItem(STORAGE_KEY, val)
  }
})

const isPreBill = computed(() => props.transaction?.status === 'held')

const printButtonLabel = computed(() => {
  if (activeTemplate.value === 'kitchen_ticket') return 'Cetak Struk Dapur (KOT)'
  if (isPreBill.value) {
    return activeTemplate.value === 'thermal_58mm' ? 'Cetak Pre-Bill (58mm)' : 'Cetak Pre-Bill (80mm)'
  }
  if (activeTemplate.value === 'thermal_58mm') return 'Cetak Struk (58mm)'
  if (activeTemplate.value === 'invoice_a5') return 'Cetak Nota (A5)'
  return 'Cetak Struk (80mm)'
})

async function printReceipt() {
  if (!props.transaction) return
  if (activeTemplate.value === 'kitchen_ticket') {
    await printKitchenTicket(props.transaction, props.resolvedKotTemplate ?? null)
    return
  }

  const overridePaper =
    activeTemplate.value === 'thermal_58mm'
      ? '58mm'
      : activeTemplate.value === 'invoice_a5'
        ? 'a5_landscape'
        : '80mm'

  await printTransaction(props.transaction, props.resolvedTemplate ?? null, {
    isReprint: props.isReprint ?? false,
    overridePaperSize: overridePaper,
  })
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent
      class="p-0 gap-0 overflow-hidden max-h-[90vh] flex flex-col print:block print:max-h-none print:overflow-visible print:shadow-none print:border-none print:p-0"
      :class="activeTemplate === 'invoice_a5' ? 'sm:max-w-2xl' : 'sm:max-w-md'"
    >
      <DialogHeader class="px-5 pt-5 pb-4 pr-12 border-b bg-muted/20 print:hidden shrink-0">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="min-w-0">
            <DialogTitle class="flex items-center gap-2 text-base font-semibold">
              <span>{{ isPreBill ? 'Pre-Bill / Cek Tagihan' : activeTemplate === 'invoice_a5' ? 'Nota Penjualan' : 'Struk Transaksi' }}</span>
              <Badge
                v-if="transaction"
                :variant="transaction.status === 'completed' ? 'default' : transaction.status === 'voided' ? 'destructive' : 'secondary'"
                class="h-5 text-[10px]"
              >
                {{ transaction.status_label }}
              </Badge>
            </DialogTitle>
            <DialogDescription class="mt-0.5 font-mono text-xs truncate">
              {{ transaction?.transaction_number }}
            </DialogDescription>
          </div>
          <Tabs v-model="activeTemplate" class="shrink-0">
            <TabsList class="h-7 p-0.5">
              <TabsTrigger value="thermal_80mm" class="h-6 px-2 text-[11px]">80mm</TabsTrigger>
              <TabsTrigger value="thermal_58mm" class="h-6 px-2 text-[11px]">58mm</TabsTrigger>
              <TabsTrigger value="invoice_a5" class="h-6 px-2 text-[11px]">Nota A5</TabsTrigger>
              <TabsTrigger v-if="hasKitchenTicketTab" value="kitchen_ticket" class="h-6 px-2 text-[11px]">
                Dapur (KOT)
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto p-5 bg-muted/25 dark:bg-muted/15 min-h-0 print:p-0 print:bg-white print:overflow-visible">
        <template v-if="transaction">
          <div class="flex justify-center">
            <iframe
              :srcdoc="previewHtml"
              title="Pratinjau Struk"
              class="rounded-xl border border-border/80 bg-white shadow-xs transition-all"
              :class="
                activeTemplate === 'invoice_a5'
                  ? 'w-full h-[460px]'
                  : activeTemplate === 'thermal_58mm'
                    ? 'w-[245px] h-[500px]'
                    : 'w-[325px] h-[520px]'
              "
            />
          </div>

          <div
            v-if="transaction.applied_discounts && transaction.applied_discounts.length > 0 && activeTemplate !== 'kitchen_ticket'"
            class="mt-4 rounded-xl border bg-card p-3.5 space-y-2 print:hidden"
          >
            <p class="text-xs font-semibold text-foreground">Rincian Audit Diskon</p>
            <div class="space-y-1.5">
              <div
                v-for="(disc, idx) in transaction.applied_discounts"
                :key="disc.id ?? idx"
                class="flex items-start justify-between gap-2 text-xs border-t first:border-t-0 pt-1.5 first:pt-0"
              >
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <span class="font-medium text-foreground">{{ disc.name }}</span>
                    <Badge v-if="disc.source_code" variant="outline" class="text-[10px] h-4 px-1.5">
                      {{ disc.source_code }}
                    </Badge>
                  </div>
                  <p v-if="disc.reason_code || disc.reason_note || disc.authorizer" class="text-[11px] text-muted-foreground">
                    <span v-if="disc.reason_code">{{ disc.reason_code.name }}</span>
                    <span v-if="disc.reason_code && disc.reason_note"> — </span>
                    <span v-if="disc.reason_note">{{ disc.reason_note }}</span>
                    <span v-if="disc.authorizer"> · Disetujui: {{ disc.authorizer.name }}</span>
                  </p>
                </div>
                <span class="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                  -{{ new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(disc.discount_amount) }}
                </span>
              </div>
            </div>
          </div>
        </template>
      </div>

      <DialogFooter class="mx-0 mb-0 px-5 py-3.5 rounded-none border-t bg-muted/30 shrink-0 flex flex-wrap items-center gap-2 sm:justify-between print:hidden">
        <Button
          v-if="allowVoid && transaction && transaction.status === 'completed'"
          variant="destructive"
          size="sm"
          class="h-9"
          @click="emit('void', transaction)"
        >
          <XCircle class="w-4 h-4 mr-1.5" />
          Void Transaksi
        </Button>
        <div class="flex items-center gap-2 ml-auto">
          <Button variant="outline" size="sm" class="h-9 px-4" @click="emit('update:open', false)">Tutup</Button>
          <Button size="sm" class="h-9 px-4 font-semibold" :disabled="printing" @click="printReceipt">
            <Printer class="w-4 h-4 mr-1.5" />
            {{ printing ? 'Mencetak...' : printButtonLabel }}
          </Button>
        </div>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<style>
@media print {
  @page {
    margin: 0;
  }

  body * {
    visibility: hidden;
  }

  #pos-receipt-printable,
  #pos-receipt-printable * {
    visibility: visible;
  }

  #pos-receipt-printable {
    position: absolute;
    left: 0;
    top: 0;
    margin: 0 !important;
    padding: 3mm !important;
    max-width: none !important;
    box-shadow: none !important;
    background: #fff !important;
    color: #000 !important;
  }

  #pos-receipt-printable[data-paper-width="80mm"] {
    width: 80mm !important;
    font-size: 11px !important;
  }

  #pos-receipt-printable[data-paper-width="58mm"] {
    width: 58mm !important;
    font-size: 10px !important;
  }

  #pos-receipt-printable[data-paper-width="a5"] {
    width: 148mm !important;
    padding: 8mm !important;
    font-size: 11px !important;
  }
}
</style>
