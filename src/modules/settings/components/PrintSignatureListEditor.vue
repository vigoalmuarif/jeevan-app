<script setup lang="ts">
import { ref } from 'vue'
import { toast } from 'vue-sonner'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Add01Icon, Delete02Icon, Upload01Icon } from '@hugeicons/core-free-icons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { resolvePrintAssetUrl } from '@/core/printing/html-renderer'
import { printTemplateService } from '../services/print-template.service'
import type { PrintSignatureSlot, PrintSignatureSource } from '../types/print-template.types'

const props = defineProps<{
  modelValue: PrintSignatureSlot[]
  maxSlots?: number
  compact?: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: PrintSignatureSlot[]): void
}>()

const sourceOptions: Array<{ value: PrintSignatureSource; label: string; hint: string }> = [
  {
    value: 'document_creator',
    label: 'Otomatis: Pembuat Dokumen',
    hint: 'Mengambil nama, jabatan & TTD staf pembuat dokumen secara otomatis.',
  },
  {
    value: 'document_approver',
    label: 'Otomatis: Penyetuju Dokumen',
    hint: 'Mengambil nama & TTD penyetuju dokumen (fallback ke PIC Lokasi jika belum disetujui).',
  },
  {
    value: 'location_pic',
    label: 'Otomatis: PIC Cabang / Gudang',
    hint: 'Mengambil nama, jabatan & TTD penanggung jawab Cabang/Gudang terkait.',
  },
  {
    value: 'manual',
    label: 'Manual / Tetap',
    hint: 'Isi nama, jabatan & upload gambar TTD khusus untuk kolom ini.',
  },
  {
    value: 'blank',
    label: 'Kosong (TTD Basah)',
    hint: 'Menampilkan garis kosong untuk tanda tangan basah di lapangan (Supir/Penerima).',
  },
]

const uploadingIndex = ref<number | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)
const pendingUploadIndex = ref<number | null>(null)

function resolveSlotSource(slot: PrintSignatureSlot): PrintSignatureSource {
  if (slot.source) return slot.source
  return slot.name || slot.title || slot.image_url ? 'manual' : 'blank'
}

function hintForSource(source: PrintSignatureSource): string {
  return sourceOptions.find((o) => o.value === source)?.hint ?? ''
}

function addSlot() {
  const limit = props.maxSlots ?? 4
  if (props.modelValue.length >= limit) return
  emit('update:modelValue', [
    ...props.modelValue,
    { label: '', source: 'location_pic', name: null, title: null, image_url: null },
  ])
}

function removeSlot(index: number) {
  const next = props.modelValue.filter((_, idx) => idx !== index)
  emit('update:modelValue', next)
}

function updateSlot(index: number, patch: Partial<PrintSignatureSlot>) {
  const next = props.modelValue.map((slot, idx) =>
    idx === index ? { ...slot, ...patch } : slot,
  )
  emit('update:modelValue', next)
}

function triggerUpload(index: number) {
  pendingUploadIndex.value = index
  fileInputRef.value?.click()
}

async function handleFileChange(event: Event) {
  const target = event.target as HTMLInputElement | null
  const file = target?.files?.[0]
  const index = pendingUploadIndex.value
  if (!file || index === null) return

  const allowedTypes = ['image/png', 'image/jpeg', 'image/webp']
  if (!allowedTypes.includes(file.type)) {
    toast.error('Format gambar TTD harus PNG, JPG, atau WebP.')
    if (target) target.value = ''
    return
  }
  if (file.size > 1024 * 1024) {
    toast.error('Ukuran gambar TTD maksimal 1 MB.')
    if (target) target.value = ''
    return
  }

  uploadingIndex.value = index
  try {
    const uploaded = await printTemplateService.uploadLogo(file)
    updateSlot(index, { image_url: uploaded.url })
    toast.success('Gambar tanda tangan berhasil diunggah.')
  } catch (err: unknown) {
    const axiosErr = err as { response?: { data?: { message?: string } } }
    toast.error(axiosErr.response?.data?.message || 'Gagal mengunggah gambar tanda tangan.')
  } finally {
    uploadingIndex.value = null
    pendingUploadIndex.value = null
    if (target) target.value = ''
  }
}
</script>

<template>
  <div class="space-y-2.5">
    <input
      ref="fileInputRef"
      type="file"
      accept="image/png,image/jpeg,image/webp"
      class="hidden"
      @change="handleFileChange"
    />

    <div class="flex items-center justify-between gap-2">
      <Label class="text-[11px] font-semibold">
        Kolom Tanda Tangan Dinamis (maks {{ maxSlots ?? 4 }})
      </Label>
      <Button
        type="button"
        variant="outline"
        size="sm"
        class="h-7 px-2.5 text-[11px]"
        :disabled="modelValue.length >= (maxSlots ?? 4)"
        @click="addSlot"
      >
        <HugeiconsIcon :icon="Add01Icon" class="size-3.5 mr-1" aria-hidden="true" />
        Tambah Kolom
      </Button>
    </div>

    <div
      v-if="modelValue.length === 0"
      class="rounded-md border border-dashed px-3 py-3 text-center text-[11px] text-muted-foreground"
    >
      Belum ada kolom tanda tangan. Klik "Tambah Kolom" untuk menambahkan penandatangan.
    </div>

    <div v-else class="space-y-2.5">
      <div
        v-for="(slot, idx) in modelValue"
        :key="idx"
        class="rounded-lg border bg-muted/20 p-3 space-y-2.5"
      >
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <Input
            :model-value="slot.label"
            placeholder="Label (mis. Disetujui Oleh)"
            class="h-8 text-xs bg-background"
            @update:model-value="(val) => updateSlot(idx, { label: String(val) })"
          />
          <Select
            :model-value="resolveSlotSource(slot)"
            @update:model-value="(val) => updateSlot(idx, { source: val as PrintSignatureSource })"
          >
            <SelectTrigger class="w-full h-8 text-xs bg-background">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="opt in sourceOptions" :key="opt.value" :value="opt.value">
                {{ opt.label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <template v-if="resolveSlotSource(slot) === 'manual'">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Input
              :model-value="slot.name ?? ''"
              placeholder="Nama Penandatangan"
              class="h-8 text-xs bg-background"
              @update:model-value="(val) => updateSlot(idx, { name: String(val).trim() ? String(val) : null })"
            />
            <Input
              :model-value="slot.title ?? ''"
              placeholder="Jabatan (opsional)"
              class="h-8 text-xs bg-background"
              @update:model-value="(val) => updateSlot(idx, { title: String(val).trim() ? String(val) : null })"
            />
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <div
                class="h-8 w-20 rounded border bg-white flex items-center justify-center overflow-hidden shrink-0"
              >
                <img
                  v-if="resolvePrintAssetUrl(slot.image_url)"
                  :src="resolvePrintAssetUrl(slot.image_url)!"
                  alt="TTD"
                  class="max-h-full max-w-full object-contain p-0.5"
                />
                <span v-else class="text-[9px] text-muted-foreground">Tanpa TTD</span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                class="h-7 px-2 text-[11px]"
                :disabled="uploadingIndex === idx"
                @click="triggerUpload(idx)"
              >
                <HugeiconsIcon :icon="Upload01Icon" class="size-3 mr-1" aria-hidden="true" />
                {{ uploadingIndex === idx ? 'Mengunggah...' : slot.image_url ? 'Ganti TTD' : 'Upload TTD' }}
              </Button>
              <Button
                v-if="slot.image_url"
                type="button"
                variant="ghost"
                size="sm"
                class="h-7 px-2 text-[11px] text-muted-foreground"
                @click="updateSlot(idx, { image_url: null })"
              >
                Hapus TTD
              </Button>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              class="h-7 px-2 text-[11px] text-destructive hover:text-destructive"
              @click="removeSlot(idx)"
            >
              <HugeiconsIcon :icon="Delete02Icon" class="size-3.5 mr-1" aria-hidden="true" />
              Hapus Kolom
            </Button>
          </div>
        </template>

        <div v-else class="flex items-center justify-between gap-2">
          <p class="text-[11px] text-muted-foreground leading-snug">
            {{ hintForSource(resolveSlotSource(slot)) }}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            class="h-7 px-2 text-[11px] text-destructive hover:text-destructive shrink-0"
            @click="removeSlot(idx)"
          >
            <HugeiconsIcon :icon="Delete02Icon" class="size-3.5 mr-1" aria-hidden="true" />
            Hapus
          </Button>
        </div>
      </div>
    </div>
  </div>
</template>
