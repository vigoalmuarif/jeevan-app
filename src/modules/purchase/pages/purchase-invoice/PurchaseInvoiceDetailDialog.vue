<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  Alert02Icon,
  Calendar02Icon,
  CancelCircleIcon,
  CheckmarkCircleIcon,
  CreditCardIcon,
  File01Icon,
  PackageCheck,
  RotateCcw,
  ShoppingBag01Icon,
  Wallet01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useCan } from '@/core/composables/useCan'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import PurchaseAttachmentsPanel from '../../components/PurchaseAttachmentsPanel.vue'
import PurchasePdfActions from '../../components/PurchasePdfActions.vue'
import type { PurchaseInvoice, PurchaseInvoiceListItem } from '../../types/purchase-invoice.types'

const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ invoice?: PurchaseInvoice }>()
const emit = defineEmits<{
  post: [invoice: PurchaseInvoiceListItem]
  void: [invoice: PurchaseInvoiceListItem]
  pay: [invoice: PurchaseInvoiceListItem]
}>()
const { can } = useCan()
const activeTab = ref<'summary' | 'items' | 'receipts' | 'returns' | 'payments'>('summary')
watch(open, isOpen => {
  if (isOpen) activeTab.value = 'summary'
})

const currencyFormat = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })
const quantityFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })
const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' })
const dateTimeFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' })

function formatDateOnly(value: string | null | undefined): string {
  if (!value) return '—'
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(parsed.getTime()) ? value : dateFormat.format(parsed)
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : dateTimeFormat.format(parsed)
}

const withholdingTypeLabels: Record<string, string> = {
  pph_23: 'PPh 23',
  pph_21: 'PPh 21',
  pph_4_2: 'PPh 4(2)',
  other: 'PPh Lainnya',
}
const statusLabels: Record<string, string> = { draft: 'Draft', posted: 'Diposting', voided: 'Dibatalkan' }
const paymentLabels: Record<string, string> = { unpaid: 'Belum dibayar', partial: 'Dibayar sebagian', paid: 'Lunas' }
const reasonLabels: Record<string, string> = {
  damaged: 'Barang Rusak',
  defective: 'Barang Cacat',
  expired: 'Kadaluarsa',
  wrong_item: 'Salah Barang',
  other: 'Lainnya',
}
const settlementLabels: Record<string, string> = {
  invoice_deduction: 'Potong Faktur',
  cash_refund: 'Pengembalian Kas',
  credit_balance: 'Saldo Kredit',
}
const paymentMethodLabels: Record<string, string> = {
  cash: 'Tunai',
  transfer: 'Transfer Bank',
  giro: 'Giro / Cek',
  debit_note: 'Potong Retur (Debit Note)',
  supplier_credit: 'Saldo Kredit / Deposit Supplier',
  other: 'Lainnya',
}

const statusIcon = computed(() => {
  switch (props.invoice?.status) {
    case 'posted': return CheckmarkCircleIcon
    case 'voided': return CancelCircleIcon
    default: return Alert02Icon
  }
})

const invoiceRow = computed<PurchaseInvoiceListItem | undefined>(() => {
  if (!props.invoice) return undefined
  const {
    id, document_number, supplier_invoice_number, supplier_id, supplier_name, invoice_date, due_date,
    status, payment_status, grand_total, paid_amount, balance_amount, is_overdue, created_at,
  } = props.invoice
  return {
    id, document_number, supplier_invoice_number, supplier_id, supplier_name: supplier_name ?? '',
    invoice_date, due_date, status, payment_status, grand_total, paid_amount, balance_amount,
    is_overdue, created_at,
  }
})

// Total potongan hutang yang berasal dari Debit Note retur pembelian
const returnDeductionTotal = computed(() => {
  if (!props.invoice?.payments) return 0
  return props.invoice.payments
    .filter(p => p.payment_method === 'debit_note' && p.status === 'posted')
    .reduce((sum, p) => sum + Number(p.amount), 0)
})

// Total pembayaran langsung (tunai/transfer/giro)
const directPaymentTotal = computed(() => {
  if (!props.invoice?.payments) return 0
  return props.invoice.payments
    .filter(p => p.payment_method !== 'debit_note' && p.status === 'posted')
    .reduce((sum, p) => sum + Number(p.amount), 0)
})

// Total diskon per item & subtotal bruto
const itemDiscountTotal = computed(() =>
  (props.invoice?.items ?? []).reduce((sum, item) => sum + (Number(item.discount_amount) || 0), 0),
)
const grossSubtotal = computed(
  () => (Number(props.invoice?.items_subtotal) || 0) + itemDiscountTotal.value,
)

// Total kuantitas barang yang diretur dari seluruh dokumen retur
const totalReturnedQuantity = computed(() => {
  if (!props.invoice?.returns) return 0
  let total = 0
  for (const ret of props.invoice.returns) {
    if (ret.items) {
      for (const item of ret.items) {
        total += Number(item.unit_quantity)
      }
    }
  }
  return total
})
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="!flex h-[94dvh] max-h-[97dvh] w-[calc(100vw-0.5rem)] max-w-[calc(100vw-0.5rem)] flex-col gap-0 overflow-hidden p-0 sm:w-[calc(100vw-2rem)] sm:max-w-7xl">
      <DialogHeader class="shrink-0 border-b bg-muted/20 px-4 py-4 pr-12 sm:px-6 sm:py-5">
        <div class="flex items-center gap-3">
          <div class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <HugeiconsIcon :icon="File01Icon" aria-hidden="true" />
          </div>
          <div class="min-w-0 space-y-1">
            <DialogTitle class="truncate">Faktur {{ invoice?.document_number }}</DialogTitle>
            <DialogDescription>Rincian hutang supplier, penerimaan yang ditagihkan, potongan retur, dan riwayat pembayaran.</DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <div class="min-h-0 min-w-0 flex-1 space-y-6 overflow-y-auto overflow-x-hidden px-4 py-5 sm:px-6">
      <Alert v-if="invoice?.status === 'voided'" variant="destructive">
        <HugeiconsIcon :icon="CancelCircleIcon" aria-hidden="true" />
        <AlertTitle>Faktur dibatalkan</AlertTitle>
        <AlertDescription>Faktur yang dibatalkan tidak lagi membentuk hutang dan penerimaannya dapat difakturkan kembali.</AlertDescription>
      </Alert>

      <template v-if="invoice">
        <section class="overflow-hidden rounded-xl border">
          <header class="bg-primary/5 px-4 py-3">
            <h3 class="text-sm font-semibold">Informasi Faktur</h3>
            <p class="text-xs text-muted-foreground">Status, supplier, jadwal, dan informasi penerimaan faktur.</p>
          </header>
        <div class="grid min-w-0 grid-cols-1 gap-x-4 gap-y-4 border-t bg-muted/10 p-3 min-[420px]:grid-cols-2 sm:grid-cols-3 sm:p-4 lg:grid-cols-4">
          <div class="flex min-w-0 items-center gap-3">
            <HugeiconsIcon :icon="statusIcon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
            <div class="min-w-0">
              <p class="text-xs text-muted-foreground">Status dokumen</p>
              <Badge class="mt-1" :variant="invoice.status === 'voided' ? 'destructive' : invoice.status === 'posted' ? 'default' : 'secondary'">{{ statusLabels[invoice.status] }}</Badge>
            </div>
          </div>
          <div class="flex min-w-0 items-center gap-3">
            <HugeiconsIcon :icon="CreditCardIcon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
            <div class="min-w-0">
              <p class="text-xs text-muted-foreground">Status pembayaran</p>
              <Badge class="mt-1" :variant="invoice.payment_status === 'paid' ? 'default' : invoice.payment_status === 'partial' ? 'secondary' : 'outline'">{{ paymentLabels[invoice.payment_status] }}</Badge>
            </div>
          </div>
          <div class="flex min-w-0 items-center gap-3">
            <HugeiconsIcon :icon="Calendar02Icon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
            <div class="min-w-0">
              <p class="text-xs text-muted-foreground">Tanggal faktur</p>
              <p class="truncate text-sm font-medium">{{ dateFormat.format(new Date(invoice.invoice_date)) }}</p>
            </div>
          </div>
          <div class="flex min-w-0 items-center gap-3">
            <HugeiconsIcon :icon="Calendar02Icon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
            <div class="min-w-0">
              <p class="text-xs text-muted-foreground">Jatuh tempo</p>
              <p class="truncate text-sm font-medium">{{ invoice.due_date ? dateFormat.format(new Date(invoice.due_date)) : '—' }}</p>
              <Badge v-if="invoice.is_overdue" class="mt-1" variant="destructive">Terlambat</Badge>
            </div>
          </div>
          <div class="flex min-w-0 items-center gap-3">
            <HugeiconsIcon :icon="PackageCheck" class="size-6 shrink-0 text-primary" aria-hidden="true" />
            <div class="min-w-0">
              <p class="text-xs text-muted-foreground">Supplier</p>
              <p class="truncate text-sm font-medium" :title="invoice.supplier_name ?? ''">{{ invoice.supplier_name || '—' }}</p>
            </div>
          </div>
          <div class="flex min-w-0 items-center gap-3">
            <HugeiconsIcon :icon="File01Icon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
            <div class="min-w-0">
              <p class="text-xs text-muted-foreground">No. faktur supplier</p>
              <p class="truncate text-sm font-medium" :title="invoice.supplier_invoice_number">{{ invoice.supplier_invoice_number }}</p>
            </div>
          </div>
          <div v-if="invoice.tax_invoice_number" class="flex min-w-0 items-center gap-3">
            <HugeiconsIcon :icon="File01Icon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
            <div class="min-w-0">
              <p class="text-xs text-muted-foreground">No. Faktur Pajak (NSFP)</p>
              <p class="truncate text-sm font-medium">{{ invoice.tax_invoice_number }}</p>
            </div>
          </div>
          <div v-if="invoice.matching_status" class="flex min-w-0 items-center gap-3">
            <HugeiconsIcon :icon="CheckmarkCircleIcon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
            <div class="min-w-0">
              <p class="text-xs text-muted-foreground">3-Way Matching</p>
              <Badge
                class="mt-1"
                :variant="invoice.matching_status === 'variance_exceeded' ? 'destructive' : invoice.matching_status === 'variance_within_tolerance' ? 'secondary' : 'default'"
              >
                {{
                  invoice.matching_status === 'variance_exceeded'
                    ? 'Selisih > Toleransi'
                    : invoice.matching_status === 'variance_within_tolerance'
                      ? 'Selisih Dalam Toleransi'
                      : 'Sesuai (Matched)'
                }}
              </Badge>
            </div>
          </div>
          <div v-if="Number(invoice.withholding_tax_amount ?? 0) > 0" class="flex min-w-0 items-center gap-3">
            <HugeiconsIcon :icon="CreditCardIcon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
            <div class="min-w-0">
              <p class="text-xs text-muted-foreground">Potongan PPh ({{ invoice.withholding_tax_rate ?? 0 }}%)</p>
              <p class="truncate text-sm font-medium text-amber-700 dark:text-amber-400">
                -{{ currencyFormat.format(Number(invoice.withholding_tax_amount)) }}
              </p>
            </div>
          </div>
          <div v-if="invoice.posted_at" class="flex min-w-0 items-center gap-3">
            <HugeiconsIcon :icon="CheckmarkCircleIcon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
            <div class="min-w-0">
              <p class="text-xs text-muted-foreground">Diposting pada</p>
              <p class="truncate text-sm font-medium">{{ dateFormat.format(new Date(invoice.posted_at)) }}</p>
            </div>
          </div>
          <div class="flex min-w-0 items-center gap-3">
            <HugeiconsIcon :icon="File01Icon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
            <div class="min-w-0">
              <p class="text-xs text-muted-foreground">Jenis Faktur</p>
              <p class="truncate text-sm font-medium">
                {{ invoice.invoice_type === 'expense' ? 'Biaya / Jasa (Non-Stok)' : `Pembelian Barang (${invoice.receipts.length} GR)` }}
              </p>
            </div>
          </div>
          <div v-if="invoice.tax_invoice_date" class="flex min-w-0 items-center gap-3">
            <HugeiconsIcon :icon="Calendar02Icon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
            <div class="min-w-0">
              <p class="text-xs text-muted-foreground">Tanggal Faktur Pajak</p>
              <p class="truncate text-sm font-medium tabular-nums">{{ formatDateOnly(invoice.tax_invoice_date) }}</p>
            </div>
          </div>
          <div v-if="invoice.notes" class="col-span-full flex min-w-0 items-start gap-3 border-t pt-3">
            <HugeiconsIcon :icon="File01Icon" class="mt-0.5 size-6 shrink-0 text-primary" aria-hidden="true" />
            <div class="min-w-0">
              <p class="text-xs text-muted-foreground">Catatan</p>
              <p class="whitespace-pre-wrap break-words text-sm">{{ invoice.notes }}</p>
            </div>
          </div>
          <div v-if="invoice.void_reason" class="col-span-full flex min-w-0 items-start gap-3 border-t pt-3">
            <HugeiconsIcon :icon="CancelCircleIcon" class="mt-0.5 size-6 shrink-0 text-destructive" aria-hidden="true" />
            <div class="min-w-0">
              <p class="text-xs text-muted-foreground">Alasan pembatalan</p>
              <p class="whitespace-pre-wrap break-words text-sm">{{ invoice.void_reason }}</p>
            </div>
          </div>

          <!-- Jejak Audit Dokumen -->
          <div class="col-span-full grid grid-cols-1 gap-3 border-t pt-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div class="min-w-0">
              <p class="text-muted-foreground">Dibuat Oleh</p>
              <p class="mt-0.5 truncate font-medium text-foreground">{{ invoice.created_by_name || '—' }}</p>
              <p class="text-[11px] text-muted-foreground tabular-nums">{{ formatDateTime(invoice.created_at) }}</p>
            </div>
            <div v-if="invoice.posted_at" class="min-w-0">
              <p class="text-muted-foreground">Diposting Oleh</p>
              <p class="mt-0.5 truncate font-medium text-emerald-600 dark:text-emerald-400">{{ invoice.posted_by_name || '—' }}</p>
              <p class="text-[11px] text-muted-foreground tabular-nums">{{ formatDateTime(invoice.posted_at) }}</p>
            </div>
            <div v-if="invoice.voided_at" class="min-w-0">
              <p class="text-muted-foreground">Dibatalkan Oleh</p>
              <p class="mt-0.5 truncate font-medium text-destructive">{{ invoice.voided_by_name || '—' }}</p>
              <p class="text-[11px] text-muted-foreground tabular-nums">{{ formatDateTime(invoice.voided_at) }}</p>
            </div>
            <div v-if="invoice.updated_by_name && invoice.updated_at !== invoice.created_at" class="min-w-0">
              <p class="text-muted-foreground">Diubah Terakhir</p>
              <p class="mt-0.5 truncate font-medium text-foreground">{{ invoice.updated_by_name }}</p>
              <p class="text-[11px] text-muted-foreground tabular-nums">{{ formatDateTime(invoice.updated_at) }}</p>
            </div>
          </div>
        </div>
        </section>

        <Tabs v-model="activeTab" class="w-full min-w-0 mb-5 md:mb-0">
          <TabsList variant="line" class="grid h-auto w-full grid-cols-2 rounded-none border-b sm:flex sm:w-fit space-x-4">
            <TabsTrigger value="summary" class="min-w-0">
              <HugeiconsIcon :icon="File01Icon" data-icon="inline-start" aria-hidden="true" />
              Ringkasan
            </TabsTrigger>
            <TabsTrigger value="items" class="min-w-0">
              <HugeiconsIcon :icon="ShoppingBag01Icon" data-icon="inline-start" aria-hidden="true" />
              Item Faktur
            </TabsTrigger>
            <TabsTrigger value="receipts" class="min-w-0">
              <HugeiconsIcon :icon="PackageCheck" data-icon="inline-start" aria-hidden="true" />
              Penerimaan
            </TabsTrigger>
            <TabsTrigger value="returns" class="min-w-0">
              <HugeiconsIcon :icon="RotateCcw" data-icon="inline-start" aria-hidden="true" />
              Item Retur
              <Badge v-if="invoice.returns && invoice.returns.length > 0" variant="secondary" class="ml-1 px-1.5 py-0 text-[10px]">
                {{ invoice.returns.length }}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="payments" class="min-w-0">
              <HugeiconsIcon :icon="CreditCardIcon" data-icon="inline-start" aria-hidden="true" />
              Pembayaran
              <Badge v-if="invoice.payments && invoice.payments.length > 0" variant="secondary" class="ml-1 px-1.5 py-0 text-[10px]">
                {{ invoice.payments.length }}
              </Badge>
            </TabsTrigger>
          </TabsList>

          <!-- TAB 1: RINGKASAN TAGIHAN -->
          <TabsContent value="summary" class="mt-4 min-w-0 space-y-4">
            <div>
              <h3 class="text-sm font-semibold">Ringkasan Tagihan & Posisi Pembayaran</h3>
              <p class="text-xs text-muted-foreground">
                Ikhtisar nilai tagihan faktur, alokasi potongan retur pembelian, dan sisa hutang berjalan.
              </p>
            </div>

            <!-- Kartu Metrik Ringkasan -->
            <div
              class="grid min-w-0 grid-cols-1 gap-3"
              :class="returnDeductionTotal > 0 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'"
            >
              <div class="rounded-lg border bg-muted/20 p-4">
                <p class="text-xs text-muted-foreground">Total Tagihan Awal</p>
                <p class="mt-1 text-lg font-semibold text-foreground">
                  {{ currencyFormat.format(Number(invoice.grand_total)) }}
                </p>
              </div>

              <!-- Kartu Potongan Retur jika ada -->
              <div v-if="returnDeductionTotal > 0" class="rounded-lg border border-amber-500/20 bg-amber-500/5 p-4">
                <div class="flex items-center justify-between gap-2">
                  <p class="text-xs font-medium text-amber-700 dark:text-amber-400">Potongan Retur</p>
                  <Badge variant="outline" class="border-amber-500/30 text-[10px] text-amber-700 dark:text-amber-400">Debit Note</Badge>
                </div>
                <p class="mt-1 text-lg font-semibold text-amber-700 dark:text-amber-400">
                  -{{ currencyFormat.format(returnDeductionTotal) }}
                </p>
              </div>

              <div class="rounded-lg border bg-muted/20 p-4">
                <p class="text-xs text-muted-foreground">
                  {{ returnDeductionTotal > 0 ? 'Pembayaran Kas/Bank' : 'Sudah Dibayar' }}
                </p>
                <p class="mt-1 text-lg font-semibold text-primary">
                  {{ currencyFormat.format(returnDeductionTotal > 0 ? directPaymentTotal : Number(invoice.paid_amount)) }}
                </p>
              </div>

              <div class="rounded-lg border bg-primary/5 p-4">
                <div class="flex items-center justify-between gap-2">
                  <p class="text-xs text-muted-foreground">Sisa Hutang Berjalan</p>
                  <Badge v-if="invoice.is_overdue" variant="destructive">Terlambat</Badge>
                </div>
                <p class="mt-1 text-lg font-semibold text-primary">
                  {{ currencyFormat.format(Number(invoice.balance_amount)) }}
                </p>
              </div>
            </div>

            <!-- Tabel Rincian Nilai Faktur -->
            <section class="overflow-hidden rounded-xl border">
              <header class="bg-primary/5 px-4 py-3">
                <h4 class="text-sm font-semibold">Rincian Nilai Faktur</h4>
              </header>
              <div class="grid gap-2 p-4 text-sm tabular-nums">
                <div class="flex justify-between gap-4">
                  <span class="text-muted-foreground">{{ itemDiscountTotal > 0 ? 'Subtotal Bruto' : 'Subtotal Item' }}</span>
                  <span>{{ currencyFormat.format(grossSubtotal) }}</span>
                </div>
                <div v-if="itemDiscountTotal > 0" class="flex justify-between gap-4 text-destructive">
                  <span>Diskon Per Item</span>
                  <span>-{{ currencyFormat.format(itemDiscountTotal) }}</span>
                </div>
                <div v-if="Number(invoice.discount_amount) > 0" class="flex justify-between gap-4 text-destructive">
                  <span>Diskon Dokumen</span>
                  <span>-{{ currencyFormat.format(Number(invoice.discount_amount)) }}</span>
                </div>
                <div class="flex justify-between gap-4"><span class="text-muted-foreground">Pajak (PPN)</span><span>{{ currencyFormat.format(Number(invoice.tax_amount)) }}</span></div>
                <div v-if="Number(invoice.withholding_tax_amount ?? 0) > 0" class="flex justify-between gap-4 text-amber-700 dark:text-amber-400">
                  <span>
                    Potongan {{ withholdingTypeLabels[invoice.withholding_tax_type ?? ''] ?? 'PPh' }}
                    <template v-if="Number(invoice.withholding_tax_rate ?? 0) > 0"> ({{ Number(invoice.withholding_tax_rate) }}%)</template>
                  </span>
                  <span>-{{ currencyFormat.format(Number(invoice.withholding_tax_amount)) }}</span>
                </div>
                <div v-if="Number(invoice.rounding_amount) !== 0" class="flex justify-between gap-4"><span class="text-muted-foreground">Pembulatan</span><span>{{ currencyFormat.format(Number(invoice.rounding_amount)) }}</span></div>
                <div class="flex justify-between gap-4 border-t pt-2 font-semibold"><span>Total Tagihan Awal</span><span>{{ currencyFormat.format(Number(invoice.grand_total)) }}</span></div>

                <template v-if="returnDeductionTotal > 0">
                  <div class="flex items-center justify-between gap-4 text-amber-700 dark:text-amber-400">
                    <span class="flex items-center gap-1.5">
                      <HugeiconsIcon :icon="RotateCcw" class="size-4 shrink-0" aria-hidden="true" />
                      Potongan Retur Pembelian (Debit Note)
                    </span>
                    <span class="font-medium">-{{ currencyFormat.format(returnDeductionTotal) }}</span>
                  </div>
                </template>

                <template v-if="directPaymentTotal > 0">
                  <div class="flex justify-between gap-4 text-muted-foreground">
                    <span>Pembayaran Kas / Transfer Bank</span>
                    <span>-{{ currencyFormat.format(directPaymentTotal) }}</span>
                  </div>
                </template>

                <div class="flex justify-between gap-4 border-t pt-2 text-base font-bold text-primary">
                  <span>Sisa Hutang Berjalan</span>
                  <span>{{ currencyFormat.format(Number(invoice.balance_amount)) }}</span>
                </div>
              </div>
            </section>

            <!-- Callout Informasi Retur (jika ada) -->
            <div
              v-if="invoice.returns && invoice.returns.length > 0"
              class="flex items-center justify-between rounded-lg border border-amber-500/20 bg-amber-500/5 p-4 text-sm"
            >
              <div class="flex items-center gap-3">
                <HugeiconsIcon :icon="RotateCcw" class="size-5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <div>
                  <p class="font-medium text-amber-800 dark:text-amber-300">
                    Terdapat {{ invoice.returns.length }} dokumen retur terkait faktur ini.
                  </p>
                  <p class="text-xs text-amber-700/80 dark:text-amber-400/80">
                    Buka tab <strong>Item Retur</strong> untuk melihat rincian barang yang dikembalikan dan status potong tagihan.
                  </p>
                </div>
              </div>
              <Badge variant="outline" class="border-amber-500/30 text-xs text-amber-700 dark:text-amber-400">
                {{ quantityFormat.format(totalReturnedQuantity) }} item diretur
              </Badge>
            </div>
          </TabsContent>

          <!-- TAB 2: ITEM FAKTUR -->
          <TabsContent value="items" class="mt-4 min-w-0">
            <section class="min-w-0 space-y-3">
              <h3 class="font-semibold">Rincian item faktur</h3>
              <div class="block w-full min-w-0 max-w-full touch-pan-x overflow-x-auto overscroll-x-contain rounded-lg border">
                <table class="w-full min-w-[1050px] text-sm">
                  <thead class="bg-muted/50 text-left text-muted-foreground">
                    <tr><th class="p-3">Produk</th><th class="p-3">Penerimaan</th><th class="p-3">Satuan</th><th class="p-3 text-right">Jumlah</th><th class="p-3 text-right">Harga</th><th class="p-3 text-right">Diskon</th><th class="p-3 text-right">Pajak</th><th class="p-3 text-right">Total baris</th></tr>
                  </thead>
                  <tbody class="divide-y">
                    <tr v-for="item in invoice.items" :key="item.id">
                      <td class="p-3">
                        <template v-if="item.product_name">
                          <div class="font-medium">{{ item.product_name }}</div>
                          <div class="text-xs text-muted-foreground">{{ item.variant_name || 'Varian' }} · {{ item.sku }}</div>
                        </template>
                        <template v-else>
                          <div class="font-medium">{{ item.description || 'Biaya / Jasa' }}</div>
                          <div v-if="item.expense_category" class="text-xs text-muted-foreground uppercase">Kategori: {{ item.expense_category }}</div>
                        </template>
                      </td>
                      <td class="p-3">{{ item.goods_receipt_number || 'Non-Stok' }}</td>
                      <td class="p-3">{{ item.unit_name || '—' }}</td>
                      <td class="p-3 text-right">{{ quantityFormat.format(Number(item.unit_quantity)) }}</td>
                      <td class="p-3 text-right">{{ currencyFormat.format(Number(item.unit_price)) }}</td>
                      <td class="p-3 text-right">{{ currencyFormat.format(Number(item.discount_amount) + Number(item.allocated_discount_amount)) }}</td>
                      <td class="p-3 text-right">{{ Number(item.tax_rate) }}% · {{ currencyFormat.format(Number(item.tax_amount)) }}</td>
                      <td class="p-3 text-right font-medium">{{ currencyFormat.format(Number(item.line_total)) }}</td>
                    </tr>
                    <tr v-if="invoice.items.length === 0">
                      <td colspan="8" class="p-6 text-center text-muted-foreground">Tidak ada rincian item.</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          </TabsContent>

          <!-- TAB 3: PENERIMAAN YANG DITAGIHKAN -->
          <TabsContent value="receipts" class="mt-4 min-w-0">
            <section class="min-w-0 space-y-3">
              <div class="flex items-center justify-between gap-3">
                <h3 class="font-semibold">Penerimaan yang ditagihkan</h3>
                <Badge variant="secondary">{{ invoice.receipts.length }} penerimaan</Badge>
              </div>
              <div class="block w-full min-w-0 max-w-full touch-pan-x overflow-x-auto overscroll-x-contain rounded-lg border">
                <table class="w-full min-w-[550px] text-sm">
                  <thead class="bg-muted/50 text-left text-muted-foreground">
                    <tr><th class="p-3">No. penerimaan</th><th class="p-3">Tanggal</th><th class="p-3">Jumlah item</th><th class="p-3 text-right">Subtotal baris</th></tr>
                  </thead>
                  <tbody class="divide-y">
                    <tr v-for="receipt in invoice.receipts" :key="receipt.id">
                      <td class="p-3 font-medium">{{ receipt.document_number }}</td>
                      <td class="p-3">{{ dateFormat.format(new Date(receipt.receipt_date)) }}</td>
                      <td class="p-3">{{ invoice.items.filter(item => item.goods_receipt_id === receipt.id).length }}</td>
                      <td class="p-3 text-right">{{ currencyFormat.format(invoice.items.filter(item => item.goods_receipt_id === receipt.id).reduce((sum, item) => sum + Number(item.line_total), 0)) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          </TabsContent>

          <!-- TAB 4: ITEM RETUR (TABS BARU) -->
          <TabsContent value="returns" class="mt-4 min-w-0 space-y-4">
            <div class="flex items-center justify-between gap-3">
              <div>
                <h3 class="text-sm font-semibold">Rincian Dokumen & Item Retur Pembelian</h3>
                <p class="text-xs text-muted-foreground">
                  Daftar produk penerimaan yang dikembalikan ke supplier beserta dampak potongan tagihannya.
                </p>
              </div>
              <Badge v-if="invoice.returns && invoice.returns.length > 0" variant="secondary">
                {{ invoice.returns.length }} Dokumen Retur
              </Badge>
            </div>

            <!-- Empty State -->
            <div
              v-if="!invoice.returns || invoice.returns.length === 0"
              class="rounded-lg border border-dashed p-8 text-center"
            >
              <HugeiconsIcon :icon="RotateCcw" class="mx-auto size-8 text-muted-foreground/60" aria-hidden="true" />
              <p class="mt-2 text-sm font-medium text-foreground">Tidak Ada Retur Pembelian</p>
              <p class="mt-1 text-xs text-muted-foreground">
                Belum ada produk yang diretur dari penerimaan barang terkait faktur ini.
              </p>
            </div>

            <!-- Daftar Dokumen & Item Retur -->
            <div v-else class="space-y-4">
              <div
                v-for="ret in invoice.returns"
                :key="ret.id"
                class="overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm"
              >
                <!-- Header Dokumen Retur -->
                <div class="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/20 px-4 py-3">
                  <div class="flex flex-wrap items-center gap-2">
                    <HugeiconsIcon :icon="RotateCcw" class="size-4 text-primary" aria-hidden="true" />
                    <span class="font-semibold text-foreground">{{ ret.document_number }}</span>
                    <span class="text-xs text-muted-foreground">· {{ dateFormat.format(new Date(ret.return_date)) }}</span>
                    <Badge
                      :variant="ret.status === 'posted' ? 'default' : ret.status === 'voided' ? 'destructive' : 'secondary'"
                      class="text-[11px]"
                    >
                      {{ statusLabels[ret.status] ?? ret.status }}
                    </Badge>
                    <Badge variant="outline" class="text-[11px] font-normal">
                      {{ settlementLabels[ret.settlement_method] ?? ret.settlement_method }}
                    </Badge>
                  </div>

                  <!-- Ringkasan Finansial Retur -->
                  <div class="flex items-center gap-4 text-xs">
                    <div>
                      <span class="text-muted-foreground">Rujukan GR: </span>
                      <span class="font-medium">{{ ret.goods_receipt_number || '—' }}</span>
                    </div>
                    <div>
                      <span class="text-muted-foreground">Total Retur: </span>
                      <span class="font-semibold text-foreground">{{ currencyFormat.format(Number(ret.grand_total)) }}</span>
                    </div>
                    <div v-if="ret.status === 'posted' && ret.settlement_method === 'invoice_deduction'">
                      <span class="text-muted-foreground">Potongan Faktur: </span>
                      <span class="font-semibold text-emerald-600 dark:text-emerald-400">
                        -{{ currencyFormat.format(Number(ret.deducted_amount ?? ret.grand_total)) }}
                      </span>
                    </div>
                  </div>
                </div>

                <!-- Tabel Item Barang yang Diretur -->
                <div class="block w-full min-w-0 max-w-full touch-pan-x overflow-x-auto overscroll-x-contain">
                  <table class="w-full min-w-[700px] text-sm">
                    <thead class="bg-muted/40 text-left text-xs text-muted-foreground">
                      <tr>
                        <th class="p-3">Produk / Varian</th>
                        <th class="p-3">Satuan</th>
                        <th class="p-3 text-right">Qty Diretur</th>
                        <th class="p-3 text-right">Harga Satuan</th>
                        <th class="p-3 text-right">Total Nilai</th>
                        <th class="p-3">Alasan Kerusakan / Retur</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y">
                      <tr v-for="item in (ret.items || [])" :key="item.id" class="hover:bg-muted/10">
                        <td class="p-3">
                          <div class="font-medium text-foreground">{{ item.product_name }}</div>
                          <div class="text-xs text-muted-foreground">{{ item.variant_name || 'Varian' }} · {{ item.sku }}</div>
                        </td>
                        <td class="p-3">{{ item.unit_name }}</td>
                        <td class="p-3 text-right font-medium text-amber-700 dark:text-amber-400">
                          {{ quantityFormat.format(Number(item.unit_quantity)) }}
                        </td>
                        <td class="p-3 text-right">{{ currencyFormat.format(Number(item.unit_price)) }}</td>
                        <td class="p-3 text-right font-medium">{{ currencyFormat.format(Number(item.line_total)) }}</td>
                        <td class="p-3 text-xs text-muted-foreground">
                          {{ item.reason || reasonLabels[ret.reason_code] || '—' }}
                        </td>
                      </tr>
                      <tr v-if="!ret.items || ret.items.length === 0">
                        <td colspan="6" class="p-4 text-center text-xs text-muted-foreground">
                          Rincian baris barang tidak tersedia.
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </TabsContent>

          <!-- TAB 5: RIWAYAT PEMBAYARAN -->
          <TabsContent value="payments" class="mt-4 min-w-0">
            <section class="min-w-0 space-y-3">
              <div class="flex items-center gap-2">
                <HugeiconsIcon :icon="Wallet01Icon" class="size-5 text-primary" aria-hidden="true" />
                <h3 class="font-semibold">Riwayat pembayaran & alokasi pelunasan</h3>
              </div>
              <div v-if="invoice.payments.length === 0" class="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">
                Belum ada pembayaran untuk faktur ini.
              </div>
              <div v-else class="block w-full min-w-0 max-w-full touch-pan-x overflow-x-auto overscroll-x-contain rounded-lg border">
                <table class="w-full min-w-[650px] text-sm">
                  <thead class="bg-muted/50 text-left text-muted-foreground">
                    <tr><th class="p-3">No. pembayaran</th><th class="p-3">Tanggal</th><th class="p-3">Metode</th><th class="p-3">Referensi</th><th class="p-3">Status</th><th class="p-3 text-right">Dialokasikan</th></tr>
                  </thead>
                  <tbody class="divide-y">
                    <tr v-for="payment in invoice.payments" :key="payment.id">
                      <td class="p-3 font-medium">{{ payment.document_number }}</td>
                      <td class="p-3 tabular-nums">{{ formatDateOnly(payment.payment_date) }}</td>
                      <td class="p-3">
                        <Badge v-if="payment.payment_method === 'debit_note'" variant="outline" class="border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400">
                          Potong Retur (Debit Note)
                        </Badge>
                        <span v-else>{{ paymentMethodLabels[payment.payment_method] ?? payment.payment_method }}</span>
                      </td>
                      <td class="p-3">
                        <span v-if="payment.reference_number" class="text-xs tabular-nums">{{ payment.reference_number }}</span>
                        <span v-else class="text-muted-foreground">—</span>
                      </td>
                      <td class="p-3">
                        <Badge :variant="payment.status === 'voided' ? 'destructive' : payment.status === 'posted' ? 'default' : 'secondary'">
                          {{ payment.status === 'voided' ? 'Dibatalkan' : payment.status === 'posted' ? 'Diposting' : payment.status }}
                        </Badge>
                      </td>
                      <td class="p-3 text-right font-medium tabular-nums">{{ currencyFormat.format(Number(payment.amount)) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          </TabsContent>
        </Tabs>

        <PurchaseAttachmentsPanel
          class="mt-5"
          document-type="purchase_invoice"
          :document-id="invoice.id"
          :can-upload="can('purchase.invoice.update')"
          :can-delete="can('purchase.invoice.update')"
          title="Lampiran Faktur Supplier & Faktur Pajak"
        />
      </template>

      </div>

      <div class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t bg-muted/25 px-4 py-3.5 sm:px-6">
        <Button variant="outline" @click="open = false">Tutup</Button>

        <div class="flex flex-wrap items-center gap-2">
          <PurchasePdfActions
            type="invoice"
            :document-id="invoice?.id"
            :document-number="invoice?.document_number"
          />
          <Button
            v-if="invoice?.status === 'posted' && Number(invoice.balance_amount) > 0 && can('purchase.payment.create') && invoiceRow"
            variant="secondary"
            @click="emit('pay', invoiceRow)"
          >
            Bayar Faktur
          </Button>
          <Button
            v-if="invoice?.status === 'draft' && can('purchase.invoice.post') && invoiceRow"
            @click="emit('post', invoiceRow)"
          >
            Posting Faktur
          </Button>
          <Button
            v-if="invoice?.status === 'posted' && Number(invoice.paid_amount) <= 0 && can('purchase.invoice.void') && invoiceRow"
            variant="destructive"
            @click="emit('void', invoiceRow)"
          >
            Batalkan (void)
          </Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
