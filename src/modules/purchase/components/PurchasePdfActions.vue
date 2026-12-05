<script setup lang="ts">
import { ref } from 'vue'
import { Download, Loader2, Printer } from '@lucide/vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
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
      <Loader2 v-if="printing" class="mr-1.5 size-4 animate-spin" />
      <Printer v-else class="mr-1.5 size-4" />
      Cetak
    </Button>
    <Button
      type="button"
      variant="outline"
      size="sm"
      :disabled="printing || downloading"
      @click="handleDownload"
    >
      <Loader2 v-if="downloading" class="mr-1.5 size-4 animate-spin" />
      <Download v-else class="mr-1.5 size-4" />
      PDF
    </Button>
  </div>
</template>
