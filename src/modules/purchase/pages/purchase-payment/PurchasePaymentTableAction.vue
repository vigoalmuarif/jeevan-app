<script setup lang="ts">
import { ref } from 'vue'
import { CancelCircleIcon, Download01Icon, Info, MoreHorizontalIcon, PrinterIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useCan } from '@/core/composables/useCan'
import { normalizeError } from '@/lib/errors'
import { downloadPurchasePdf, printPurchasePdf } from '../../utils/purchase-pdf'
import type { PurchasePaymentListItem } from '../../types/purchase-payment.types'

const props = defineProps<{ row: PurchasePaymentListItem }>()
const emit = defineEmits<{
  show: [row: PurchasePaymentListItem]
  void: [row: PurchasePaymentListItem]
}>()
const { can } = useCan()
const pdfBusy = ref(false)

async function handlePrint() {
  if (pdfBusy.value) return
  pdfBusy.value = true
  try {
    await printPurchasePdf('payment', props.row.id)
  } catch (error) {
    toast.error(normalizeError(error).message)
  } finally {
    pdfBusy.value = false
  }
}

async function handleDownload() {
  if (pdfBusy.value) return
  pdfBusy.value = true
  try {
    await downloadPurchasePdf('payment', props.row.id, props.row.document_number)
  } catch (error) {
    toast.error(normalizeError(error).message)
  } finally {
    pdfBusy.value = false
  }
}
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button variant="ghost" size="icon" :aria-label="`Aksi pembayaran ${row.document_number}`">
        <HugeiconsIcon :icon="MoreHorizontalIcon" aria-hidden="true" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuLabel>Aksi pembayaran</DropdownMenuLabel>
      <DropdownMenuItem v-if="can('purchase.payment.view')" @click="emit('show', row)">
        <HugeiconsIcon :icon="Info" aria-hidden="true" /> Detail
      </DropdownMenuItem>
      <template v-if="can('purchase.payment.view')">
        <DropdownMenuItem :disabled="pdfBusy" @click="handlePrint">
          <HugeiconsIcon :icon="PrinterIcon" aria-hidden="true" /> Cetak
        </DropdownMenuItem>
        <DropdownMenuItem :disabled="pdfBusy" @click="handleDownload">
          <HugeiconsIcon :icon="Download01Icon" aria-hidden="true" /> Unduh PDF
        </DropdownMenuItem>
      </template>
      <template v-if="row.status === 'posted' && row.payment_method !== 'debit_note' && can('purchase.payment.void')">
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" @click="emit('void', row)">
          <HugeiconsIcon :icon="CancelCircleIcon" aria-hidden="true" /> Batalkan pembayaran
        </DropdownMenuItem>
      </template>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
