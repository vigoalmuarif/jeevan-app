<script setup lang="ts">
import { ref } from 'vue'
import {
  CancelCircleIcon,
  CheckmarkCircleIcon,
  Delete03Icon,
  Download01Icon,
  Edit01Icon,
  Info,
  MoreHorizontalIcon,
  PackageCheck,
  PrinterIcon,
  RotateClockwiseIcon,
  UnavailableIcon,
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
import type { PurchaseOrderListItem } from '../../types/purchase-order.types'
import { downloadPurchasePdf, printPurchasePdf } from '../../utils/purchase-pdf'

const props = defineProps<{ row: PurchaseOrderListItem }>()
const emit = defineEmits<{
  show: [row: PurchaseOrderListItem]
  edit: [row: PurchaseOrderListItem]
  delete: [row: PurchaseOrderListItem]
  submit: [row: PurchaseOrderListItem]
  approve: [row: PurchaseOrderListItem]
  requestRevision: [row: PurchaseOrderListItem]
  reject: [row: PurchaseOrderListItem]
  cancel: [row: PurchaseOrderListItem]
  close: [row: PurchaseOrderListItem]
  receive: [row: PurchaseOrderListItem]
}>()
const { can } = useCan()

const pdfBusy = ref(false)

async function handlePrint() {
  if (pdfBusy.value) return
  pdfBusy.value = true
  try {
    await printPurchasePdf('order', props.row.id)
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
    await downloadPurchasePdf('order', props.row.id, props.row.document_number)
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
      <Button variant="ghost" size="icon" :aria-label="`Aksi ${row.document_number}`">
        <HugeiconsIcon :icon="MoreHorizontalIcon" aria-hidden="true" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuLabel>Aksi Purchase Order</DropdownMenuLabel>
      <DropdownMenuGroup>
        <DropdownMenuItem v-if="can('purchase.order.view')" @click="emit('show', row)">
          <HugeiconsIcon :icon="Info" aria-hidden="true" /> Detail
        </DropdownMenuItem>
        <template v-if="can('purchase.order.view')">
          <DropdownMenuItem :disabled="pdfBusy" @click="handlePrint">
            <HugeiconsIcon :icon="PrinterIcon" aria-hidden="true" /> Cetak
          </DropdownMenuItem>
          <DropdownMenuItem :disabled="pdfBusy" @click="handleDownloadPdf">
            <HugeiconsIcon :icon="Download01Icon" aria-hidden="true" /> Unduh PDF
          </DropdownMenuItem>
          <DropdownMenuSeparator />
        </template>

        <!-- Draft / Perlu Revisi actions -->
        <template v-if="row.status === 'draft' || row.status === 'revision_requested'">
          <DropdownMenuItem v-if="can('purchase.order.update')" @click="emit('edit', row)">
            <HugeiconsIcon :icon="Edit01Icon" aria-hidden="true" /> {{ row.status === 'revision_requested' ? 'Revisi PO' : 'Ubah draft' }}
          </DropdownMenuItem>
          <DropdownMenuItem
            v-if="can('purchase.order.create') || can('purchase.order.update') || can('purchase.order.approve')"
            @click="emit('submit', row)"
          >
            <HugeiconsIcon :icon="CheckmarkCircleIcon" aria-hidden="true" /> {{ row.status === 'revision_requested' ? 'Ajukan Ulang' : 'Ajukan PO' }}
          </DropdownMenuItem>
          <DropdownMenuSeparator v-if="row.status === 'draft' && can('purchase.order.delete')" />
          <DropdownMenuItem v-if="row.status === 'draft' && can('purchase.order.delete')" variant="destructive" @click="emit('delete', row)">
            <HugeiconsIcon :icon="Delete03Icon" aria-hidden="true" /> Hapus draft
          </DropdownMenuItem>
        </template>

        <!-- Pending Approval actions -->
        <template v-if="row.status === 'pending_approval' && can('purchase.order.approve') && row.can_current_user_approve !== false">
          <DropdownMenuItem @click="emit('approve', row)">
            <HugeiconsIcon :icon="CheckmarkCircleIcon" aria-hidden="true" />
            Setujui{{ row.current_approval_step ? ` (Lv.${row.current_approval_step.level})` : ' Tahap Ini' }}
          </DropdownMenuItem>
          <DropdownMenuItem @click="emit('requestRevision', row)">
            <HugeiconsIcon :icon="RotateClockwiseIcon" aria-hidden="true" /> Minta Revisi
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" @click="emit('reject', row)">
            <HugeiconsIcon :icon="CancelCircleIcon" aria-hidden="true" /> Tolak PO
          </DropdownMenuItem>
        </template>

        <!-- Approved / Partially Received actions -->
        <template v-if="row.status === 'approved' || row.status === 'partially_received'">
          <DropdownMenuItem v-if="can('purchase.receipt.create') && can('purchase.receipt.view')" @click="emit('receive', row)">
            <HugeiconsIcon :icon="PackageCheck" aria-hidden="true" /> Terima Barang
          </DropdownMenuItem>
          <DropdownMenuItem v-if="can('purchase.order.close')" @click="emit('close', row)">
            <HugeiconsIcon :icon="UnavailableIcon" aria-hidden="true" /> Tutup PO
          </DropdownMenuItem>
        </template>

        <!-- Cancel action (allowed for draft, pending_approval, revision_requested, or approved without receipt) -->
        <DropdownMenuItem
          v-if="(row.status === 'draft' || row.status === 'pending_approval' || row.status === 'revision_requested' || row.status === 'approved') && can('purchase.order.cancel')"
          variant="destructive"
          @click="emit('cancel', row)"
        >
          <HugeiconsIcon :icon="CancelCircleIcon" aria-hidden="true" /> Batalkan PO
        </DropdownMenuItem>
      </DropdownMenuGroup>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
