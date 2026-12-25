<script setup lang="ts">
import { ref, watch } from 'vue'
import { Attachment01Icon, Delete03Icon, Download01Icon, Upload01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import { normalizeError } from '@/lib/errors'
import {
  purchaseAttachmentService,
  type PurchaseAttachment,
  type PurchaseAttachmentDocumentType,
} from '../services/purchase-attachment.service'

const props = defineProps<{
  documentType: PurchaseAttachmentDocumentType
  documentId?: number
  canUpload?: boolean
  canDelete?: boolean
  title?: string
  placeholder?: string
}>()

const attachments = ref<PurchaseAttachment[]>([])
const loading = ref(false)
const uploading = ref(false)
const label = ref('')
const fileInput = ref<HTMLInputElement | null>(null)

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

async function fetchAttachments() {
  if (!props.documentId) {
    attachments.value = []
    return
  }
  loading.value = true
  try {
    attachments.value = await purchaseAttachmentService.list(props.documentType, props.documentId)
  } catch {
    attachments.value = []
  } finally {
    loading.value = false
  }
}

function triggerFilePicker() {
  fileInput.value?.click()
}

async function onFileSelected(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file || !props.documentId) return

  uploading.value = true
  try {
    await purchaseAttachmentService.upload(props.documentType, props.documentId, file, label.value)
    label.value = ''
    toast.success('Lampiran berhasil diunggah.')
    await fetchAttachments()
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    uploading.value = false
    input.value = ''
  }
}

async function handleDownload(item: PurchaseAttachment) {
  try {
    await purchaseAttachmentService.download(item)
  } catch (err) {
    toast.error(normalizeError(err).message)
  }
}

async function handleDelete(item: PurchaseAttachment) {
  try {
    await purchaseAttachmentService.remove(item.id)
    toast.success('Lampiran dihapus.')
    await fetchAttachments()
  } catch (err) {
    toast.error(normalizeError(err).message)
  }
}

watch(
  () => props.documentId,
  () => {
    fetchAttachments()
  },
  { immediate: true },
)
</script>

<template>
  <section v-if="documentId" class="flex flex-col gap-3 rounded-xl border bg-card p-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <HugeiconsIcon :icon="Attachment01Icon" class="size-4 text-primary" aria-hidden="true" />
        <h4 class="text-sm font-semibold">{{ title || 'Lampiran Bukti Dokumen' }}</h4>
      </div>

      <div v-if="canUpload" class="flex flex-wrap items-center gap-2">
        <Input
          v-model="label"
          :placeholder="placeholder || 'Label (mis. Surat Jalan / Faktur)'"
          class="h-8 w-52 text-xs"
        />
        <input
          ref="fileInput"
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.webp"
          class="hidden"
          @change="onFileSelected"
        />
        <Button size="sm" variant="outline" :disabled="uploading" @click="triggerFilePicker">
          <Spinner v-if="uploading" data-icon="inline-start" />
          <HugeiconsIcon v-else :icon="Upload01Icon" data-icon="inline-start" aria-hidden="true" />
          Unggah File
        </Button>
      </div>
    </div>

    <div v-if="loading" class="flex items-center gap-2 py-2 text-xs text-muted-foreground">
      <Spinner class="size-3.5" />
      Memuat lampiran...
    </div>

    <p v-else-if="attachments.length === 0" class="text-xs text-muted-foreground">
      Belum ada lampiran (PDF, JPG, PNG, WEBP maks. 5 MB).
    </p>

    <ul v-else class="divide-y rounded-lg border">
      <li
        v-for="item in attachments"
        :key="item.id"
        class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
      >
        <div class="min-w-0">
          <div class="truncate font-medium text-foreground">
            {{ item.label ? `${item.label} — ` : '' }}{{ item.original_name }}
          </div>
          <div class="text-muted-foreground tabular-nums">
            {{ formatBytes(item.size_bytes) }} &middot; {{ item.mime_type }}
          </div>
        </div>
        <div class="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            class="h-7 px-2"
            :aria-label="`Unduh ${item.original_name}`"
            @click="handleDownload(item)"
          >
            <HugeiconsIcon :icon="Download01Icon" class="size-3.5" aria-hidden="true" />
          </Button>
          <Button
            v-if="canDelete"
            size="sm"
            variant="ghost"
            class="h-7 px-2 text-destructive hover:text-destructive"
            :aria-label="`Hapus ${item.original_name}`"
            @click="handleDelete(item)"
          >
            <HugeiconsIcon :icon="Delete03Icon" class="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      </li>
    </ul>
  </section>
</template>
