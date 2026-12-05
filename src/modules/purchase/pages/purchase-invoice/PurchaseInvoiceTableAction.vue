<script setup lang="ts">
import { ref } from 'vue'
import {
  CancelCircleIcon,
  CheckmarkCircleIcon,
  CreditCardIcon,
  Delete03Icon,
  Download01Icon,
  Edit01Icon,
  Info,
  MoreHorizontalIcon,
  PrinterIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useCan } from '@/core/composables/useCan'
import { normalizeError } from '@/lib/errors'
import type { PurchaseInvoiceListItem } from '../../types/purchase-invoice.types'
import { downloadPurchasePdf, printPurchasePdf } from '../../utils/purchase-pdf'

const props = defineProps<{ row: PurchaseInvoiceListItem }>()
const emit = defineEmits<{
  show: [row: PurchaseInvoiceListItem]
  edit: [row: PurchaseInvoiceListItem]
  delete: [row: PurchaseInvoiceListItem]
  post: [row: PurchaseInvoiceListItem]
  void: [row: PurchaseInvoiceListItem]
  pay: [row: PurchaseInvoiceListItem]
}>()
const { can } = useCan()

const pdfBusy = ref(false)

async function handlePrint() {
  if (pdfBusy.value) return
  pdfBusy.value = true
  try {
    await printPurchasePdf('invoice', props.row.id)
  } catch (error) {
    toast.error(normalizeError(error).message || 'Gagal menyiapkan dokumen cetak PDF.')
  } finally {
    pdfBusy.value = false
  }
}

async function handleDownloadPdf() {
  if (pdfBusy.value) return
  pdfBusy.value = true
  try {
    await downloadPurchasePdf('invoice', props.row.id, props.row.document_number)
  } catch (error) {
    toast.error(normalizeError(error).message || 'Gagal mengunduh dokumen PDF.')
  } finally {
    pdfBusy.value = false
  }
}
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button variant="ghost" size="icon" :aria-label="`Aksi faktur ${row.document_number}`">
        <HugeiconsIcon :icon="MoreHorizontalIcon" aria-hidden="true" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuLabel>Aksi faktur</DropdownMenuLabel>
      <DropdownMenuGroup>
        <DropdownMenuItem v-if="can('purchase.invoice.view')" @click="emit('show', row)">
          <HugeiconsIcon :icon="Info" aria-hidden="true" /> Detail
        </DropdownMenuItem>
        <template v-if="can('purchase.invoice.view')">
          <DropdownMenuItem :disabled="pdfBusy" @click="handlePrint">
            <HugeiconsIcon :icon="PrinterIcon" aria-hidden="true" /> Cetak
          </DropdownMenuItem>
          <DropdownMenuItem :disabled="pdfBusy" @click="handleDownloadPdf">
            <HugeiconsIcon :icon="Download01Icon" aria-hidden="true" /> Unduh PDF
          </DropdownMenuItem>
          <DropdownMenuSeparator />
        </template>
        <template v-if="row.status === 'draft'">
          <DropdownMenuItem v-if="can('purchase.invoice.update')" @click="emit('edit', row)">
            <HugeiconsIcon :icon="Edit01Icon" aria-hidden="true" /> Ubah draft
          </DropdownMenuItem>
          <DropdownMenuItem v-if="can('purchase.invoice.post')" @click="emit('post', row)">
            <HugeiconsIcon :icon="CheckmarkCircleIcon" aria-hidden="true" /> Posting
          </DropdownMenuItem>
          <DropdownMenuSeparator v-if="can('purchase.invoice.delete')" />
          <DropdownMenuItem v-if="can('purchase.invoice.delete')" variant="destructive" @click="emit('delete', row)">
            <HugeiconsIcon :icon="Delete03Icon" aria-hidden="true" /> Hapus draft
          </DropdownMenuItem>
        </template>
        <template v-if="row.status === 'posted'">
          <DropdownMenuItem
            v-if="Number(row.balance_amount) > 0 && can('purchase.payment.create')"
            @click="emit('pay', row)"
          >
            <HugeiconsIcon :icon="CreditCardIcon" aria-hidden="true" /> Catat Pembayaran
          </DropdownMenuItem>
          <DropdownMenuItem
            v-if="Number(row.paid_amount) <= 0 && can('purchase.invoice.void')"
            variant="destructive"
            @click="emit('void', row)"
          >
            <HugeiconsIcon :icon="CancelCircleIcon" aria-hidden="true" /> Batalkan (void)
          </DropdownMenuItem>
        </template>
      </DropdownMenuGroup>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
