<script setup lang="ts">
import { computed } from 'vue'
import { Calendar02Icon, CancelCircleIcon, CheckmarkCircleIcon, CreditCardIcon, File01Icon, Wallet01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useCan } from '@/core/composables/useCan'
import PurchaseAttachmentsPanel from '../../components/PurchaseAttachmentsPanel.vue'
import PurchasePdfActions from '../../components/PurchasePdfActions.vue'
import type { PurchasePayment, PurchasePaymentListItem } from '../../types/purchase-payment.types'

const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ payment?: PurchasePayment }>()
const emit = defineEmits<{ void: [payment: PurchasePaymentListItem] }>()
const { can } = useCan()

const currencyFormat = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })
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

const methods: Record<string, string> = {
  cash: 'Tunai',
  transfer: 'Transfer Bank',
  giro: 'Giro / Cek',
  debit_note: 'Potong Retur (Debit Note)',
  supplier_credit: 'Saldo Kredit / Deposit Supplier',
  other: 'Lainnya',
}

const paymentRow = computed<PurchasePaymentListItem | undefined>(() => {
  if (!props.payment) return undefined
  const {
    id, document_number, supplier_id, supplier_name, payment_date, payment_method,
    amount, reference_number, status, invoices_count, created_at,
  } = props.payment
  return {
    id, document_number, supplier_id, supplier_name, payment_date, payment_method,
    amount, reference_number, status, invoices_count, created_at,
  }
})
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="!flex h-[94dvh] max-h-[97dvh] w-[calc(100vw-0.5rem)] max-w-[calc(100vw-0.5rem)] flex-col gap-0 overflow-hidden p-0 sm:w-[calc(100vw-2rem)] sm:max-w-4xl">
      <DialogHeader class="shrink-0 border-b bg-muted/20 px-4 py-4 pr-12 sm:px-6 sm:py-5">
        <div class="flex items-center gap-3">
          <div class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <HugeiconsIcon :icon="CreditCardIcon" aria-hidden="true" />
          </div>
          <div class="min-w-0">
            <DialogTitle class="truncate">Pembayaran {{ payment?.document_number }}</DialogTitle>
            <DialogDescription>Rincian pembayaran supplier dan faktur yang menerima alokasi.</DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <div class="min-h-0 min-w-0 flex-1 space-y-6 overflow-y-auto overflow-x-hidden px-4 py-5 sm:px-6">
        <template v-if="payment">
          <Alert v-if="payment.status === 'voided'" variant="destructive">
            <HugeiconsIcon :icon="CancelCircleIcon" aria-hidden="true" />
            <AlertTitle>Pembayaran dibatalkan</AlertTitle>
            <AlertDescription>{{ payment.void_reason || 'Nominal pembayaran telah dikembalikan ke saldo hutang faktur.' }}</AlertDescription>
          </Alert>

          <section class="overflow-hidden rounded-xl border">
            <header class="bg-primary/5 px-4 py-3">
              <h3 class="text-sm font-semibold">Informasi Pembayaran</h3>
              <p class="text-xs text-muted-foreground">Status, metode, supplier, referensi, dan nominal pembayaran.</p>
            </header>
            <div class="grid min-w-0 grid-cols-1 gap-4 border-t bg-muted/10 p-3 min-[420px]:grid-cols-2 sm:grid-cols-3 sm:p-4">
              <div class="flex min-w-0 items-center gap-3">
                <HugeiconsIcon :icon="payment.status === 'posted' ? CheckmarkCircleIcon : CancelCircleIcon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
                <div>
                  <p class="text-xs text-muted-foreground">Status</p>
                  <Badge class="mt-1" :variant="payment.status === 'voided' ? 'destructive' : 'default'">
                    {{ payment.status === 'voided' ? 'Dibatalkan' : 'Diposting' }}
                  </Badge>
                </div>
              </div>
              <div class="flex min-w-0 items-center gap-3">
                <HugeiconsIcon :icon="Calendar02Icon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
                <div class="min-w-0">
                  <p class="text-xs text-muted-foreground">Tanggal</p>
                  <p class="truncate text-sm font-medium tabular-nums">{{ formatDateOnly(payment.payment_date) }}</p>
                </div>
              </div>
              <div class="flex min-w-0 items-center gap-3">
                <HugeiconsIcon :icon="CreditCardIcon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
                <div class="min-w-0">
                  <p class="text-xs text-muted-foreground">Metode</p>
                  <p class="truncate text-sm font-medium">{{ methods[payment.payment_method] ?? payment.payment_method }}</p>
                </div>
              </div>
              <div class="flex min-w-0 items-center gap-3">
                <HugeiconsIcon :icon="File01Icon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
                <div class="min-w-0">
                  <p class="text-xs text-muted-foreground">Supplier</p>
                  <p class="truncate text-sm font-medium">{{ payment.supplier_name }}</p>
                </div>
              </div>
              <div class="flex min-w-0 items-center gap-3">
                <HugeiconsIcon :icon="File01Icon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
                <div class="min-w-0">
                  <p class="text-xs text-muted-foreground">Referensi</p>
                  <p class="truncate text-sm font-medium">{{ payment.reference_number || '—' }}</p>
                </div>
              </div>
              <div class="flex min-w-0 items-center gap-3">
                <HugeiconsIcon :icon="Wallet01Icon" class="size-6 shrink-0 text-primary" aria-hidden="true" />
                <div class="min-w-0">
                  <p class="text-xs text-muted-foreground">Total Pembayaran</p>
                  <p class="truncate text-sm font-semibold tabular-nums">{{ currencyFormat.format(Number(payment.amount)) }}</p>
                </div>
              </div>
              <div v-if="payment.notes" class="col-span-full flex items-start gap-3 border-t pt-3">
                <HugeiconsIcon :icon="File01Icon" class="mt-0.5 size-6 shrink-0 text-primary" aria-hidden="true" />
                <div>
                  <p class="text-xs text-muted-foreground">Catatan</p>
                  <p class="whitespace-pre-wrap break-words text-sm">{{ payment.notes }}</p>
                </div>
              </div>

              <!-- Jejak Audit Dokumen -->
              <div class="col-span-full grid grid-cols-1 gap-3 border-t pt-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
                <div class="min-w-0">
                  <p class="text-muted-foreground">Dibuat Oleh</p>
                  <p class="mt-0.5 truncate font-medium text-foreground">{{ payment.created_by_name || '—' }}</p>
                  <p class="text-[11px] text-muted-foreground tabular-nums">{{ formatDateTime(payment.created_at) }}</p>
                </div>
                <div v-if="payment.voided_at" class="min-w-0">
                  <p class="text-muted-foreground">Dibatalkan Oleh</p>
                  <p class="mt-0.5 truncate font-medium text-destructive">{{ payment.voided_by_name || '—' }}</p>
                  <p class="text-[11px] text-muted-foreground tabular-nums">{{ formatDateTime(payment.voided_at) }}</p>
                </div>
                <div v-if="payment.updated_by_name && payment.updated_at && payment.updated_at !== payment.created_at" class="min-w-0">
                  <p class="text-muted-foreground">Diubah Terakhir</p>
                  <p class="mt-0.5 truncate font-medium text-foreground">{{ payment.updated_by_name }}</p>
                  <p class="text-[11px] text-muted-foreground tabular-nums">{{ formatDateTime(payment.updated_at) }}</p>
                </div>
              </div>
            </div>
          </section>

          <section class="overflow-hidden rounded-xl border">
            <header class="flex flex-wrap items-center justify-between gap-3 bg-primary/5 px-4 py-3">
              <div>
                <h3 class="text-sm font-semibold">Alokasi Faktur</h3>
                <p class="text-xs text-muted-foreground">Daftar faktur yang menerima alokasi pembayaran ini.</p>
              </div>
              <Badge variant="secondary" class="tabular-nums">{{ payment.allocations.length }} faktur</Badge>
            </header>
            <div class="block w-full min-w-0 max-w-full touch-pan-x overflow-x-auto overscroll-x-contain border-t">
              <table class="w-full min-w-[760px] text-sm">
                <thead class="bg-muted/50 text-left text-muted-foreground">
                  <tr>
                    <th class="p-3">No. Faktur</th>
                    <th class="p-3">No. Supplier</th>
                    <th class="p-3">Jatuh Tempo</th>
                    <th class="p-3 text-right">Total Faktur</th>
                    <th class="p-3 text-right">Dialokasikan</th>
                    <th class="p-3">Status Kini</th>
                  </tr>
                </thead>
                <tbody class="divide-y">
                  <tr v-for="allocation in payment.allocations" :key="allocation.id">
                    <td class="p-3 font-medium">{{ allocation.invoice_number }}</td>
                    <td class="p-3">{{ allocation.supplier_invoice_number }}</td>
                    <td class="p-3 tabular-nums">{{ formatDateOnly(allocation.due_date) }}</td>
                    <td class="p-3 text-right tabular-nums">{{ currencyFormat.format(Number(allocation.grand_total)) }}</td>
                    <td class="p-3 text-right font-medium tabular-nums">{{ currencyFormat.format(Number(allocation.amount)) }}</td>
                    <td class="p-3">
                      <Badge :variant="allocation.payment_status === 'paid' ? 'default' : 'secondary'">
                        {{ allocation.payment_status === 'paid' ? 'Lunas' : allocation.payment_status === 'partial' ? 'Sebagian' : 'Belum dibayar' }}
                      </Badge>
                    </td>
                  </tr>
                  <tr v-if="payment.allocations.length === 0">
                    <td colspan="6" class="p-6 text-center text-muted-foreground">Tidak ada alokasi pembayaran.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <PurchaseAttachmentsPanel
            document-type="purchase_payment"
            :document-id="payment.id"
            :can-upload="can('purchase.payment.create')"
            :can-delete="can('purchase.payment.void')"
            title="Lampiran Bukti Transfer / Giro"
          />
        </template>
      </div>

      <div class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t bg-muted/25 px-4 py-3.5 sm:px-6">
        <Button type="button" variant="outline" @click="open = false">Tutup</Button>
        <div class="flex flex-wrap items-center gap-2">
          <PurchasePdfActions
            type="payment"
            :document-id="payment?.id"
            :document-number="payment?.document_number"
          />
          <Button
            v-if="payment?.status === 'posted' && payment.payment_method !== 'debit_note' && can('purchase.payment.void') && paymentRow"
            type="button"
            variant="destructive"
            @click="emit('void', paymentRow)"
          >
            Batalkan Pembayaran
          </Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
