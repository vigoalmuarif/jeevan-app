<script setup lang="ts">
import { ref } from 'vue'
import { Download01Icon, PrinterIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import {
  downloadPurchasePdf,
  printPurchasePdf,
  type PurchasePdfDocumentType,
} from '../utils/purchase-pdf'

const props = defineProps<{
  type: PurchasePdfDocumentType
  documentId?: number
  documentNumber?: string
}>()

const printing = ref(false)
const downloading = ref(false)

async function handlePrint() {
  if (!props.documentId || printing.value) return
  printing.value = true
  try {
    await printPurchasePdf(props.type, props.documentId)
  } catch {
    toast.error('Gagal menyiapkan dokumen cetak PDF.')
  } finally {
    printing.value = false
  }
}

async function handleDownload() {
  if (!props.documentId || downloading.value) return
  downloading.value = true
  try {
    await downloadPurchasePdf(props.type, props.documentId, props.documentNumber)
  } catch {
    toast.error('Gagal mengunduh dokumen PDF.')
  } finally {
    downloading.value = false
  }
}
</script>

<template>
  <div v-if="documentId" class="flex items-center gap-2">
    <Button
      type="button"
      variant="outline"
      size="sm"
      :disabled="printing || downloading"
      @click="handlePrint"
    >
      <Spinner v-if="printing" data-icon="inline-start" />
      <HugeiconsIcon v-else :icon="PrinterIcon" data-icon="inline-start" aria-hidden="true" />
      Cetak
    </Button>
    <Button
      type="button"
      variant="outline"
      size="sm"
      :disabled="printing || downloading"
      @click="handleDownload"
    >
      <Spinner v-if="downloading" data-icon="inline-start" />
      <HugeiconsIcon v-else :icon="Download01Icon" data-icon="inline-start" aria-hidden="true" />
      PDF
    </Button>
  </div>
</template>
