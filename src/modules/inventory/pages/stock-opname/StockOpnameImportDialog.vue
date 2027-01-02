<script setup lang="ts">
import { ref, watch } from 'vue'
import { Alert02Icon, Upload01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import { normalizeError } from '@/lib/errors'
import { toast } from 'vue-sonner'
import { stockOpnameService } from '../../services/stock-opname.service'
import type { StockOpnameDetail } from '../../types/stock-opname.types'

const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  opnameId: number
  documentNumber: string
}>()
const emit = defineEmits<{
  imported: [opname: StockOpnameDetail]
}>()

const selectedFile = ref<File | null>(null)
const loading = ref(false)
const errorMessage = ref('')

watch(open, (val) => {
  if (val) {
    selectedFile.value = null
    errorMessage.value = ''
  }
})

function onFileChange(event: Event) {
  const target = event.target as HTMLInputElement
  selectedFile.value = target.files?.[0] ?? null
  errorMessage.value = ''
}

async function handleImport() {
  if (!selectedFile.value) {
    errorMessage.value = 'Pilih file Excel (.xlsx/.xls) atau CSV terlebih dahulu.'
    return
  }

  loading.value = true
  errorMessage.value = ''
  try {
    const res = await stockOpnameService.importWorksheetCsv(props.opnameId, selectedFile.value)
    toast.success(`${res.imported_items_count} item berhasil diimpor dari lembar kerja.`)
    open.value = false
    emit('imported', res.opname)
  } catch (err) {
    errorMessage.value = normalizeError(err).message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-w-md p-0 gap-0 overflow-hidden flex flex-col">
      <DialogHeader class="px-5 py-4 pr-10 border-b bg-muted/20 shrink-0">
        <DialogTitle class="flex items-center gap-2 text-base">
          <HugeiconsIcon :icon="Upload01Icon" class="size-4 text-primary" />
          Import Lembar Kerja (Excel / CSV)
        </DialogTitle>
        <DialogDescription>
          Unggah hasil hitung fisik (.xlsx, .xls, atau .csv) untuk {{ documentNumber }}. Gunakan template dari tombol Export Lembar Kerja.
        </DialogDescription>
      </DialogHeader>

      <div class="px-5 py-4 space-y-4">
        <Alert v-if="errorMessage" variant="destructive">
          <HugeiconsIcon :icon="Alert02Icon" class="size-4" />
          <AlertTitle>Gagal Import Lembar Kerja</AlertTitle>
          <AlertDescription>{{ errorMessage }}</AlertDescription>
        </Alert>

        <div class="space-y-2">
          <Input type="file" accept=".xlsx,.xls,.csv,text/csv" @change="onFileChange" />
          <p class="text-xs text-muted-foreground">
            Untuk produk ber-batch/kedaluwarsa, pastikan kolom <span class="font-medium">Tanggal Expired (YYYY-MM-DD)</span> terisi sesuai baris batch.
          </p>
        </div>
      </div>

      <div class="px-5 py-3.5 border-t bg-muted/25 flex items-center justify-between gap-3 shrink-0">
        <Button type="button" variant="outline" :disabled="loading" @click="open = false">
          Batal
        </Button>
        <Button type="button" :disabled="loading || !selectedFile" @click="handleImport">
          <Spinner v-if="loading" class="mr-2 size-4" />
          Import Hasil Hitung
        </Button>
      </div>
    </DialogContent>
  </Dialog>
</template>
