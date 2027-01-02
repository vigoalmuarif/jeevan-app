<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { cn } from '@/lib/utils'
import { normalizeError } from '@/lib/errors'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  AlertCircleIcon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Download04Icon,
  Upload04Icon,
  Xls01Icon,
} from '@hugeicons/core-free-icons'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Separator } from '@/components/ui/separator'
import { Spinner } from '@/components/ui/spinner'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { excelImportService } from './excel-import.service'
import type {
  ExcelImportCommitResponse,
  ExcelImportModeOption,
  ExcelImportPreviewResponse,
  ExcelImportSummaryField,
  ExcelImportToggleOption,
} from './excel-import.types'

const props = withDefaults(
  defineProps<{
    open: boolean
    title: string
    description: string
    templateUrl: string
    templateFilename: string
    exportUrl?: string
    exportFilename?: string
    previewUrl: string
    importUrl: string
    modes?: ExcelImportModeOption[]
    toggles?: ExcelImportToggleOption[]
    summaryFields?: ExcelImportSummaryField[]
    extraFields?: Record<string, string | number | boolean | undefined | null>
    acceptExtensions?: string[]
  }>(),
  {
    modes: () => [],
    toggles: () => [],
    summaryFields: () => [
      { key: 'total_rows', label: 'Total Baris' },
      { key: 'new_records', label: 'Data Baru' },
      { key: 'updated_records', label: 'Diperbarui' },
    ],
    extraFields: () => ({}),
    acceptExtensions: () => ['.xlsx', '.xls'],
  },
)

const emit = defineEmits<{
  'update:open': [value: boolean]
  imported: [result: ExcelImportCommitResponse]
}>()

const fileInputRef = ref<HTMLInputElement | null>(null)
const selectedFile = ref<File | null>(null)
const isDragging = ref(false)
const selectedMode = ref<string>(props.modes[0]?.value ?? 'create_only')
const toggleValues = ref<Record<string, boolean>>({})

const downloadingTemplate = ref(false)
const exportingData = ref(false)
const previewing = ref(false)
const committing = ref(false)
const previewResult = ref<ExcelImportPreviewResponse | null>(null)
const errorMessage = ref<string | null>(null)

const numberFormatter = new Intl.NumberFormat('id-ID')
const acceptAttr = computed(() => props.acceptExtensions.join(','))

function initOptions(): void {
  selectedMode.value = props.modes.find((m) => !m.disabled)?.value ?? props.modes[0]?.value ?? 'create_only'
  const next: Record<string, boolean> = {}
  for (const t of props.toggles) {
    next[t.key] = Boolean(t.defaultValue ?? false)
  }
  toggleValues.value = next
}

function resetState(): void {
  selectedFile.value = null
  previewResult.value = null
  errorMessage.value = null
  if (fileInputRef.value) {
    fileInputRef.value.value = ''
  }
  initOptions()
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      resetState()
    }
  },
  { immediate: true },
)

function formatNumber(val: unknown): string {
  const num = typeof val === 'number' ? val : Number(val ?? 0)
  return Number.isFinite(num) ? numberFormatter.format(num) : '0'
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function assignFile(file: File | null): void {
  previewResult.value = null
  errorMessage.value = null
  if (!file) {
    selectedFile.value = null
    return
  }

  const lower = file.name.toLowerCase()
  const validExt = props.acceptExtensions.some((ext) => lower.endsWith(ext.toLowerCase()))
  if (!validExt) {
    toast.error(`Format file harus berupa ${props.acceptExtensions.join(' atau ')}.`)
    return
  }

  if (file.size > 10 * 1024 * 1024) {
    toast.error('Ukuran file maksimal 10 MB.')
    return
  }

  selectedFile.value = file
}

function handleFileChange(event: Event): void {
  const target = event.target as HTMLInputElement
  assignFile(target.files?.[0] ?? null)
}

function handleDrop(event: DragEvent): void {
  isDragging.value = false
  assignFile(event.dataTransfer?.files?.[0] ?? null)
}

function collectPayloadFields(): Record<string, string | number | boolean | undefined | null> {
  const fields: Record<string, string | number | boolean | undefined | null> = {
    ...props.extraFields,
  }
  if (props.modes.length > 0) {
    fields.mode = selectedMode.value
  }
  for (const t of props.toggles) {
    if (!t.disabled) {
      fields[t.key] = Boolean(toggleValues.value[t.key])
    }
  }
  return fields
}

async function handleDownloadTemplate(): Promise<void> {
  downloadingTemplate.value = true
  try {
    await excelImportService.downloadExcel(props.templateUrl, props.templateFilename)
    toast.success('Template Excel berhasil diunduh.')
  } catch (error) {
    toast.error(normalizeError(error).message)
  } finally {
    downloadingTemplate.value = false
  }
}

async function handleExportExisting(): Promise<void> {
  if (!props.exportUrl) return
  exportingData.value = true
  try {
    await excelImportService.downloadExcel(props.exportUrl, props.exportFilename ?? 'export-data.xlsx')
    toast.success('Data berhasil diekspor ke Excel.')
  } catch (error) {
    toast.error(normalizeError(error).message)
  } finally {
    exportingData.value = false
  }
}

async function handlePreview(): Promise<void> {
  if (!selectedFile.value) return
  previewing.value = true
  errorMessage.value = null
  try {
    const res = await excelImportService.preview(props.previewUrl, selectedFile.value, collectPayloadFields())
    previewResult.value = res.data
    if (res.data.valid) {
      toast.success(res.message)
    } else {
      toast.warning(res.message)
    }
  } catch (error) {
    const err = normalizeError(error)
    errorMessage.value = err.message
    toast.error(err.message)
  } finally {
    previewing.value = false
  }
}

async function handleCommit(): Promise<void> {
  if (!selectedFile.value) return
  committing.value = true
  errorMessage.value = null
  try {
    const res = await excelImportService.commit(props.importUrl, selectedFile.value, collectPayloadFields())
    toast.success(res.message)
    emit('imported', res.data)
    emit('update:open', false)
  } catch (error) {
    const err = normalizeError(error)
    errorMessage.value = err.message
    toast.error(err.message)
  } finally {
    committing.value = false
  }
}

function setToggle(key: string, checked: boolean | 'indeterminate'): void {
  toggleValues.value = {
    ...toggleValues.value,
    [key]: checked === true,
  }
  previewResult.value = null
}
</script>

<template>
  <Dialog :open="open" @update:open="(val) => emit('update:open', val)">
    <DialogContent class="flex max-h-[88vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
      <DialogHeader class="shrink-0 border-b bg-muted/20 px-5 py-4 pr-10">
        <DialogTitle>{{ title }}</DialogTitle>
        <DialogDescription>{{ description }}</DialogDescription>
      </DialogHeader>

      <div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
        <!-- Template & Export Actions -->
        <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/20 p-3">
          <p class="text-xs text-muted-foreground">
            Unduh template resmi agar header kolom & referensi toko sesuai.
          </p>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              v-if="exportUrl"
              variant="outline"
              size="sm"
              :disabled="exportingData"
              @click="handleExportExisting"
            >
              <Spinner v-if="exportingData" data-icon="inline-start" />
              <HugeiconsIcon v-else :icon="Xls01Icon" data-icon="inline-start" />
              Export Data
            </Button>
            <Button
              variant="outline"
              size="sm"
              :disabled="downloadingTemplate"
              @click="handleDownloadTemplate"
            >
              <Spinner v-if="downloadingTemplate" data-icon="inline-start" />
              <HugeiconsIcon v-else :icon="Download04Icon" data-icon="inline-start" />
              Unduh Template (.xlsx)
            </Button>
          </div>
        </div>

        <!-- Dropzone -->
        <div
          :class="cn(
            'flex cursor-pointer flex-col items-center justify-center gap-2.5 rounded-xl border-2 border-dashed p-6 text-center transition-colors',
            isDragging ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50 hover:bg-muted/30',
          )"
          @click="fileInputRef?.click()"
          @dragover.prevent="isDragging = true"
          @dragleave.prevent="isDragging = false"
          @drop.prevent="handleDrop"
        >
          <input
            ref="fileInputRef"
            type="file"
            :accept="acceptAttr"
            class="hidden"
            @change="handleFileChange"
          >
          <div class="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <HugeiconsIcon :icon="selectedFile ? Xls01Icon : Upload04Icon" />
          </div>
          <div v-if="!selectedFile" class="flex flex-col gap-0.5">
            <p class="text-sm font-medium">Klik untuk memilih file Excel atau seret ke sini</p>
            <p class="text-xs text-muted-foreground">Format {{ acceptExtensions.join(', ') }} · Maksimal 10 MB</p>
          </div>
          <div v-else class="flex flex-col items-center gap-1.5">
            <p class="text-sm font-medium">{{ selectedFile.name }}</p>
            <p class="text-xs text-muted-foreground tabular-nums">{{ formatFileSize(selectedFile.size) }}</p>
            <Button variant="ghost" size="sm" @click.stop="assignFile(null)">
              <HugeiconsIcon :icon="Cancel01Icon" data-icon="inline-start" />
              Ganti File
            </Button>
          </div>
        </div>

        <!-- Mode Selector -->
        <div v-if="modes.length > 0" class="flex flex-col gap-2">
          <Label class="text-sm font-medium">Mode Import</Label>
          <RadioGroup v-model="selectedMode" class="grid grid-cols-1 gap-2.5 sm:grid-cols-2" @update:model-value="previewResult = null">
            <Label
              v-for="mode in modes"
              :key="mode.value"
              :for="`import-mode-${mode.value}`"
              :class="cn(
                'flex items-start gap-2.5 rounded-lg border p-3 transition-colors',
                mode.disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
                selectedMode === mode.value ? 'border-primary bg-primary/5' : 'border-border',
              )"
            >
              <RadioGroupItem :id="`import-mode-${mode.value}`" :value="mode.value" :disabled="mode.disabled" class="mt-0.5" />
              <div class="flex flex-col gap-0.5">
                <span class="text-sm font-medium">{{ mode.label }}</span>
                <span class="text-xs font-normal text-muted-foreground">{{ mode.description }}</span>
              </div>
            </Label>
          </RadioGroup>
        </div>

        <!-- Optional Toggles -->
        <div v-if="toggles.length > 0" class="flex flex-col gap-2.5 rounded-lg border bg-muted/20 p-3.5">
          <div v-for="toggle in toggles" :key="toggle.key" class="flex items-start gap-2.5">
            <Checkbox
              :id="`import-toggle-${toggle.key}`"
              :model-value="Boolean(toggleValues[toggle.key])"
              :disabled="toggle.disabled"
              class="mt-0.5"
              @update:model-value="(val) => setToggle(toggle.key, val)"
            />
            <div class="flex flex-col gap-0.5">
              <Label :for="`import-toggle-${toggle.key}`" class="cursor-pointer text-sm font-normal">
                {{ toggle.label }}
              </Label>
              <p v-if="toggle.description" class="text-xs text-muted-foreground">{{ toggle.description }}</p>
            </div>
          </div>
        </div>

        <!-- Server Error -->
        <Alert v-if="errorMessage" variant="destructive">
          <HugeiconsIcon :icon="AlertCircleIcon" />
          <AlertTitle>Terjadi Kesalahan</AlertTitle>
          <AlertDescription>{{ errorMessage }}</AlertDescription>
        </Alert>

        <!-- Preview Result -->
        <template v-if="previewResult">
          <Separator />

          <div v-if="previewResult.valid" class="flex flex-col gap-3">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 text-sm font-medium text-primary">
                <HugeiconsIcon :icon="CheckmarkCircle02Icon" />
                Validasi Lolos — Siap Diimpor
              </div>
              <Badge variant="default">0 Error</Badge>
            </div>

            <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <div
                v-for="field in summaryFields"
                :key="field.key"
                class="rounded-lg border p-3"
              >
                <p class="text-xs text-muted-foreground">{{ field.label }}</p>
                <p class="mt-0.5 text-xl font-semibold tabular-nums">
                  {{ formatNumber(previewResult.summary[field.key]) }}
                </p>
              </div>
            </div>
          </div>

          <div v-else class="flex flex-col gap-3">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 text-sm font-medium text-destructive">
                <HugeiconsIcon :icon="AlertCircleIcon" />
                Ditemukan {{ formatNumber(previewResult.errors_total) }} Kesalahan Validasi
              </div>
              <Badge variant="destructive">Perlu Perbaikan</Badge>
            </div>

            <div class="max-h-60 overflow-y-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead class="w-[120px]">Sheet</TableHead>
                    <TableHead class="w-[70px]">Baris</TableHead>
                    <TableHead class="w-[120px]">Kolom</TableHead>
                    <TableHead>Pesan Error</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow v-for="(err, idx) in previewResult.errors" :key="idx">
                    <TableCell class="text-xs font-medium">{{ err.sheet_name }}</TableCell>
                    <TableCell class="text-xs tabular-nums">{{ err.row_number > 0 ? err.row_number : '-' }}</TableCell>
                    <TableCell class="text-xs text-muted-foreground">{{ err.column_name ?? '-' }}</TableCell>
                    <TableCell class="text-xs text-destructive">{{ err.message }}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </div>
        </template>
      </div>

      <div class="flex shrink-0 items-center justify-between gap-3 border-t bg-muted/25 px-5 py-3.5">
        <Button variant="outline" size="sm" :disabled="previewing || committing" @click="emit('update:open', false)">
          Tutup
        </Button>
        <div class="flex items-center gap-2">
          <Button
            v-if="!previewResult || !previewResult.valid"
            size="sm"
            :disabled="!selectedFile || previewing"
            @click="handlePreview"
          >
            <Spinner v-if="previewing" data-icon="inline-start" />
            <HugeiconsIcon v-else :icon="Upload04Icon" data-icon="inline-start" />
            {{ previewing ? 'Memvalidasi…' : 'Validasi File (Pratinjau)' }}
          </Button>
          <Button
            v-else
            size="sm"
            :disabled="committing"
            @click="handleCommit"
          >
            <Spinner v-if="committing" data-icon="inline-start" />
            <HugeiconsIcon v-else :icon="CheckmarkCircle02Icon" data-icon="inline-start" />
            {{ committing ? 'Mengimpor…' : 'Mulai Import Sekarang' }}
          </Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
