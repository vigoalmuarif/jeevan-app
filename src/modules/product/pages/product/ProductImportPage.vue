<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useCan } from '@/core/composables/useCan'
import { useMerchantStore } from '@/core/stores/merchant.store'
import { normalizeError } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { toast } from 'vue-sonner'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  AlertCircleIcon,
  ArrowLeft02Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  Download04Icon,
  File02Icon,
  InformationCircleIcon,
  RefreshIcon,
  Upload04Icon,
  Xls01Icon,
} from '@hugeicons/core-free-icons'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Checkbox } from '@/components/ui/checkbox'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { productImportService } from '../../services/product-import.service'
import type {
  PaginatedImportMeta,
  ProductImportErrorItem,
  ProductImportJob,
  ProductImportMode,
  ProductImportStatus,
} from '../../types/product-import.types'

const router = useRouter()
const { can } = useCan()
const merchantStore = useMerchantStore()

const canCreateProduct = computed(() => can('product.create'))
const canUpdateProduct = computed(() => can('product.update'))
const hasInventoryModule = computed(() => merchantStore.hasModule('inventory'))
const canAutoPostOpeningStock = computed(
  () =>
    hasInventoryModule.value
    && can('inventory.adjustment.create')
    && can('inventory.adjustment.approve')
    && can('inventory.report'),
)
const canViewStockAdjustments = computed(
  () => hasInventoryModule.value && can('inventory.adjustment.view'),
)

// Tabs
const activeTab = ref<'wizard' | 'history'>('wizard')

// Upload form state
const fileInputRef = ref<HTMLInputElement | null>(null)
const selectedFile = ref<File | null>(null)
const isDragging = ref(false)
const importMode = ref<ProductImportMode>('create_only')
const autoCreateCategories = ref(false)
const autoCreateBrands = ref(false)
const autoPostOpeningStock = ref(false)

const downloadingTemplate = ref(false)
const exportingCatalog = ref(false)
const uploading = ref(false)
const executing = ref(false)
const cancelling = ref(false)
const downloadingErrorReport = ref(false)
const uploadFieldErrors = ref<Record<string, string>>({})
const accessDeniedMessage = ref<string | null>(null)

// Active job & errors
const activeJob = ref<ProductImportJob | null>(null)
const jobErrors = ref<ProductImportErrorItem[]>([])
const jobErrorsMeta = ref<PaginatedImportMeta>({ current_page: 1, per_page: 25, total: 0, last_page: 1 })
const loadingErrors = ref(false)
const errorSheetFilter = ref<string>('ALL')

// History list
const historyItems = ref<ProductImportJob[]>([])
const historyMeta = ref<PaginatedImportMeta>({ current_page: 1, per_page: 15, total: 0, last_page: 1 })
const loadingHistory = ref(false)
const historyFetchError = ref<string | null>(null)

let pollTimer: ReturnType<typeof setInterval> | null = null

const currentStep = computed<1 | 2 | 3>(() => {
  if (!activeJob.value) return 1
  if (
    activeJob.value.status === 'validated'
    || activeJob.value.status === 'validation_failed'
    || activeJob.value.status === 'uploaded'
    || activeJob.value.status === 'validating'
  ) {
    return 2
  }
  return 3
})

const numberFormatter = new Intl.NumberFormat('id-ID')
const dateTimeFormatter = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

function formatNumber(value: number | null | undefined): string {
  return numberFormatter.format(value ?? 0)
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '-'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '-'
  return dateTimeFormatter.format(date)
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function statusBadgeVariant(status: ProductImportStatus): 'default' | 'secondary' | 'destructive' | 'outline' {
  switch (status) {
    case 'completed':
    case 'validated':
      return 'default'
    case 'validation_failed':
    case 'failed':
      return 'destructive'
    case 'cancelled':
      return 'outline'
    default:
      return 'secondary'
  }
}

function stopPolling(): void {
  if (pollTimer !== null) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

function startPolling(jobId: number): void {
  stopPolling()
  pollTimer = setInterval(async () => {
    try {
      const latest = await productImportService.show(jobId)
      activeJob.value = latest
      if (!latest.is_in_progress) {
        stopPolling()
        await fetchHistory(1)
        if (latest.status === 'validation_failed') {
          await fetchErrors(latest.id, 1)
          toast.warning('Validasi menemukan kesalahan pada file Excel.')
        } else if (latest.status === 'validated') {
          toast.success('Validasi selesai tanpa error. Siap untuk diimpor.')
        } else if (latest.status === 'completed') {
          toast.success('Import produk berhasil diselesaikan.')
        } else if (latest.status === 'failed') {
          toast.error(latest.failure_message ?? 'Proses import gagal.')
        }
      }
    } catch {
      stopPolling()
    }
  }, 2000)
}

function handleFileInputChange(event: Event): void {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0] ?? null
  assignSelectedFile(file)
}

function handleDrop(event: DragEvent): void {
  isDragging.value = false
  const file = event.dataTransfer?.files?.[0] ?? null
  assignSelectedFile(file)
}

function assignSelectedFile(file: File | null): void {
  uploadFieldErrors.value = {}
  if (!file) {
    selectedFile.value = null
    return
  }

  const lowerName = file.name.toLowerCase()
  if (!lowerName.endsWith('.xlsx') && !lowerName.endsWith('.xls')) {
    toast.error('Format file harus berupa Excel (.xlsx atau .xls).')
    return
  }

  if (file.size > 10 * 1024 * 1024) {
    toast.error('Ukuran file maksimal 10 MB.')
    return
  }

  selectedFile.value = file
}

function clearSelectedFile(): void {
  selectedFile.value = null
  uploadFieldErrors.value = {}
  if (fileInputRef.value) {
    fileInputRef.value.value = ''
  }
}

async function handleDownloadTemplate(): Promise<void> {
  downloadingTemplate.value = true
  try {
    await productImportService.downloadTemplate()
    toast.success('Template Excel berhasil diunduh.')
  } catch (error) {
    toast.error(normalizeError(error).message)
  } finally {
    downloadingTemplate.value = false
  }
}

async function handleExportCatalog(): Promise<void> {
  exportingCatalog.value = true
  try {
    await productImportService.exportCatalog()
    toast.success('Katalog produk berhasil diekspor ke Excel.')
  } catch (error) {
    toast.error(normalizeError(error).message)
  } finally {
    exportingCatalog.value = false
  }
}

async function handleUploadAndValidate(): Promise<void> {
  if (!selectedFile.value) {
    toast.warning('Pilih file Excel terlebih dahulu.')
    return
  }

  uploading.value = true
  uploadFieldErrors.value = {}
  try {
    const result = await productImportService.upload({
      file: selectedFile.value,
      mode: importMode.value,
      auto_create_categories: autoCreateCategories.value,
      auto_create_brands: autoCreateBrands.value,
      auto_post_opening_stock: canAutoPostOpeningStock.value ? autoPostOpeningStock.value : false,
    })

    activeJob.value = result.data
    jobErrors.value = []
    errorSheetFilter.value = 'ALL'

    if (result.data.status === 'validation_failed') {
      await fetchErrors(result.data.id, 1)
      toast.warning(result.message)
    } else if (result.data.is_in_progress) {
      startPolling(result.data.id)
      toast.info(result.message)
    } else {
      toast.success(result.message)
    }

    await fetchHistory(1)
  } catch (error) {
    const err = normalizeError(error)
    if (Object.keys(err.errors).length > 0) {
      uploadFieldErrors.value = err.errors
    }
    if (err.status === 403) {
      accessDeniedMessage.value = err.message
    }
    toast.error(err.message)
  } finally {
    uploading.value = false
  }
}

async function handleExecuteImport(): Promise<void> {
  if (!activeJob.value) return
  executing.value = true
  try {
    const result = await productImportService.execute(activeJob.value.id)
    activeJob.value = result.data

    if (result.data.is_in_progress) {
      startPolling(result.data.id)
      toast.info(result.message)
    } else if (result.data.status === 'validation_failed') {
      await fetchErrors(result.data.id, 1)
      toast.warning(result.message)
    } else {
      toast.success(result.message)
    }

    await fetchHistory(1)
  } catch (error) {
    toast.error(normalizeError(error).message)
  } finally {
    executing.value = false
  }
}

async function handleCancelImport(): Promise<void> {
  if (!activeJob.value) return
  cancelling.value = true
  try {
    activeJob.value = await productImportService.cancel(activeJob.value.id)
    stopPolling()
    toast.success('Sesi import berhasil dibatalkan.')
    await fetchHistory(1)
  } catch (error) {
    toast.error(normalizeError(error).message)
  } finally {
    cancelling.value = false
  }
}

async function handleDownloadErrorReport(job: ProductImportJob): Promise<void> {
  downloadingErrorReport.value = true
  try {
    await productImportService.downloadErrorReport(job.id, `laporan-error-${job.id}.xlsx`)
    toast.success('Laporan error berhasil diunduh.')
  } catch (error) {
    toast.error(normalizeError(error).message)
  } finally {
    downloadingErrorReport.value = false
  }
}

async function fetchErrors(jobId: number, page = 1): Promise<void> {
  loadingErrors.value = true
  try {
    const response = await productImportService.listErrors(jobId, {
      page,
      per_page: 25,
      sheet_name: errorSheetFilter.value === 'ALL' ? undefined : errorSheetFilter.value,
    })
    jobErrors.value = response.items
    jobErrorsMeta.value = response.meta
  } catch (error) {
    toast.error(normalizeError(error).message)
  } finally {
    loadingErrors.value = false
  }
}

async function fetchHistory(page = 1): Promise<void> {
  loadingHistory.value = true
  historyFetchError.value = null
  try {
    const response = await productImportService.list({ page, per_page: 10 })
    historyItems.value = response.items
    historyMeta.value = response.meta
  } catch (error) {
    const err = normalizeError(error)
    if (err.status === 403) {
      accessDeniedMessage.value = err.message
    } else {
      historyFetchError.value = err.message
    }
  } finally {
    loadingHistory.value = false
  }
}

async function openHistoryJob(job: ProductImportJob): Promise<void> {
  stopPolling()
  activeJob.value = job
  errorSheetFilter.value = 'ALL'
  activeTab.value = 'wizard'
  if (job.status === 'validation_failed') {
    await fetchErrors(job.id, 1)
  } else if (job.is_in_progress) {
    startPolling(job.id)
  }
}

function resetWizard(): void {
  stopPolling()
  activeJob.value = null
  jobErrors.value = []
  errorSheetFilter.value = 'ALL'
  clearSelectedFile()
}

function handleSheetFilterChange(value: unknown): void {
  errorSheetFilter.value = typeof value === 'string' ? value : 'ALL'
  if (activeJob.value) {
    void fetchErrors(activeJob.value.id, 1)
  }
}

onMounted(() => {
  if (canCreateProduct.value || canUpdateProduct.value) {
    void fetchHistory(1)
  }
})

onBeforeUnmount(() => {
  stopPolling()
})
</script>

<template>
  <main class="flex flex-col gap-6">
    <!-- Header -->
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div class="flex items-start gap-3">
        <Button variant="outline" size="icon" aria-label="Kembali ke Daftar Produk" @click="router.push({ name: 'products.index' })">
          <HugeiconsIcon :icon="ArrowLeft02Icon" />
        </Button>
        <div class="flex flex-col gap-1">
          <h1 class="text-2xl font-semibold tracking-tight">Import Produk Massal (Excel)</h1>
          <p class="text-sm text-muted-foreground">
            Tambahkan atau perbarui ribuan produk, varian, konversi satuan, harga khusus, dan alokasi cabang sekaligus.
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <Button variant="outline" :disabled="exportingCatalog" @click="handleExportCatalog">
          <Spinner v-if="exportingCatalog" data-icon="inline-start" />
          <HugeiconsIcon v-else :icon="Xls01Icon" data-icon="inline-start" />
          {{ exportingCatalog ? 'Mengekspor Katalog…' : 'Export Katalog (.xlsx)' }}
        </Button>
        <Button variant="outline" :disabled="downloadingTemplate" @click="handleDownloadTemplate">
          <Spinner v-if="downloadingTemplate" data-icon="inline-start" />
          <HugeiconsIcon v-else :icon="Download04Icon" data-icon="inline-start" />
          {{ downloadingTemplate ? 'Menyiapkan Template…' : 'Unduh Template Excel (.xlsx)' }}
        </Button>
      </div>
    </header>

    <!-- Permission Denied State -->
    <Alert v-if="!canCreateProduct || accessDeniedMessage" variant="destructive">
      <HugeiconsIcon :icon="AlertCircleIcon" />
      <AlertTitle>Akses Terbatas</AlertTitle>
      <AlertDescription>
        {{ accessDeniedMessage ?? 'Anda tidak memiliki izin product.create untuk mengimpor produk massal.' }}
      </AlertDescription>
    </Alert>

    <template v-else>
      <Tabs v-model="activeTab" class="flex flex-col gap-4">
        <TabsList class="w-fit">
          <TabsTrigger value="wizard">Wizard Import</TabsTrigger>
          <TabsTrigger value="history">
            Riwayat Import
            <Badge v-if="historyMeta.total > 0" variant="secondary" class="ml-1.5 tabular-nums">
              {{ formatNumber(historyMeta.total) }}
            </Badge>
          </TabsTrigger>
        </TabsList>

        <!-- TAB 1: WIZARD -->
        <TabsContent value="wizard" class="flex flex-col gap-6">
          <!-- Step Indicator -->
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div
              v-for="step in [
                { num: 1, title: '1. Unggah File & Opsi', desc: 'Pilih file Excel & mode import' },
                { num: 2, title: '2. Validasi & Pratinjau', desc: 'Cek ringkasan & error sebelum simpan' },
                { num: 3, title: '3. Eksekusi & Hasil', desc: 'Pemrosesan batch & alokasi cabang' },
              ]"
              :key="step.num"
              :class="cn(
                'flex items-center gap-3 rounded-xl border p-3.5 transition-colors',
                currentStep === step.num
                  ? 'border-primary bg-primary/5'
                  : currentStep > step.num
                    ? 'border-border bg-muted/30'
                    : 'border-border bg-card opacity-70',
              )"
            >
              <div
                :class="cn(
                  'flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums',
                  currentStep === step.num
                    ? 'bg-primary text-primary-foreground'
                    : currentStep > step.num
                      ? 'bg-primary/15 text-primary'
                      : 'bg-muted text-muted-foreground',
                )"
              >
                {{ step.num }}
              </div>
              <div class="min-w-0">
                <p class="truncate text-sm font-medium">{{ step.title }}</p>
                <p class="truncate text-xs text-muted-foreground">{{ step.desc }}</p>
              </div>
            </div>
          </div>

          <!-- STEP 1: UPLOAD & OPTIONS -->
          <div v-if="currentStep === 1" class="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card class="lg:col-span-2">
              <CardHeader>
                <CardTitle>Unggah File Workbook Excel</CardTitle>
                <CardDescription>
                  Gunakan template resmi agar kolom dan kode referensi cabang, satuan, kategori, serta daftar harga sesuai dengan toko Anda.
                </CardDescription>
              </CardHeader>
              <CardContent class="flex flex-col gap-5">
                <!-- Dropzone -->
                <div
                  :class="cn(
                    'flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-8 text-center transition-colors',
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
                    accept=".xlsx,.xls"
                    class="hidden"
                    @change="handleFileInputChange"
                  >
                  <div class="flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <HugeiconsIcon :icon="selectedFile ? Xls01Icon : Upload04Icon" />
                  </div>

                  <div v-if="!selectedFile" class="flex flex-col gap-1">
                    <p class="text-sm font-medium">Klik untuk memilih file Excel atau seret file ke sini</p>
                    <p class="text-xs text-muted-foreground">Mendukung format .xlsx atau .xls — maksimal 10 MB & 10.000 baris</p>
                  </div>

                  <div v-else class="flex flex-col items-center gap-2">
                    <p class="text-sm font-medium">{{ selectedFile.name }}</p>
                    <p class="text-xs text-muted-foreground tabular-nums">{{ formatFileSize(selectedFile.size) }}</p>
                    <Button variant="ghost" size="sm" @click.stop="clearSelectedFile">
                      <HugeiconsIcon :icon="Cancel01Icon" data-icon="inline-start" />
                      Ganti File
                    </Button>
                  </div>
                </div>

                <Alert v-if="uploadFieldErrors.file" variant="destructive">
                  <HugeiconsIcon :icon="AlertCircleIcon" />
                  <AlertTitle>File Tidak Valid</AlertTitle>
                  <AlertDescription>{{ uploadFieldErrors.file }}</AlertDescription>
                </Alert>

                <Separator />

                <!-- Mode Import -->
                <div class="flex flex-col gap-3">
                  <Label class="text-sm font-medium">Mode Import</Label>
                  <RadioGroup v-model="importMode" class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Label
                      for="mode-create"
                      :class="cn(
                        'flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 transition-colors',
                        importMode === 'create_only' ? 'border-primary bg-primary/5' : 'border-border',
                      )"
                    >
                      <RadioGroupItem id="mode-create" value="create_only" class="mt-0.5" />
                      <div class="flex flex-col gap-1">
                        <span class="text-sm font-medium">Tambah Produk Baru Saja</span>
                        <span class="text-xs font-normal text-muted-foreground">
                          Ideal untuk onboarding retail baru. SKU yang sudah ada di katalog akan ditandai error.
                        </span>
                      </div>
                    </Label>

                    <Label
                      for="mode-upsert"
                      :class="cn(
                        'flex items-start gap-3 rounded-lg border p-3.5 transition-colors',
                        !canUpdateProduct ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
                        importMode === 'upsert_by_sku' ? 'border-primary bg-primary/5' : 'border-border',
                      )"
                    >
                      <RadioGroupItem id="mode-upsert" value="upsert_by_sku" :disabled="!canUpdateProduct" class="mt-0.5" />
                      <div class="flex flex-col gap-1">
                        <span class="text-sm font-medium">Tambah Baru & Perbarui via SKU</span>
                        <span class="text-xs font-normal text-muted-foreground">
                          Membuat SKU baru, memperbarui katalog/alokasi cabang existing, atau mengunggah update parsial (hanya Sheet Satuan Tambahan, Harga Khusus, atau Stok Awal untuk SKU yang sudah ada).
                        </span>
                      </div>
                    </Label>
                  </RadioGroup>
                </div>

                <!-- Auto-create master checkboxes -->
                <div class="flex flex-col gap-3 rounded-lg border bg-muted/20 p-4">
                  <p class="text-sm font-medium">Opsi Master Referensi</p>
                  <div class="flex items-start gap-2.5">
                    <Checkbox id="auto-cat" v-model="autoCreateCategories" class="mt-0.5" />
                    <div class="flex flex-col gap-0.5">
                      <Label for="auto-cat" class="cursor-pointer text-sm font-normal">
                        Buat otomatis Kategori baru jika belum terdaftar
                      </Label>
                      <p class="text-xs text-muted-foreground">
                        Jika dinonaktifkan, kode/nama kategori yang belum ada akan dilaporkan sebagai error validasi.
                      </p>
                    </div>
                  </div>
                  <div class="flex items-start gap-2.5">
                    <Checkbox id="auto-brand" v-model="autoCreateBrands" class="mt-0.5" />
                    <div class="flex flex-col gap-0.5">
                      <Label for="auto-brand" class="cursor-pointer text-sm font-normal">
                        Buat otomatis Merek baru jika belum terdaftar
                      </Label>
                      <p class="text-xs text-muted-foreground">
                        Satuan, Cabang, Grup Assortment, Daftar Harga, Pajak, Pemasok, dan Lokasi Stok tetap diverifikasi secara ketat agar tidak terjadi duplikasi.
                      </p>
                    </div>
                  </div>
                  <div v-if="canAutoPostOpeningStock" class="flex items-start gap-2.5 border-t pt-3">
                    <Checkbox id="auto-post-stock" v-model="autoPostOpeningStock" class="mt-0.5" />
                    <div class="flex flex-col gap-0.5">
                      <Label for="auto-post-stock" class="cursor-pointer text-sm font-normal">
                        Langsung Posting dokumen Saldo Awal (jika sheet Stok Awal diisi)
                      </Label>
                      <p class="text-xs text-muted-foreground">
                        Secara default dokumen Penyesuaian Stok (Saldo Awal) dibuat sebagai <span class="font-medium text-foreground">Draft</span> per lokasi/gudang untuk ditinjau terlebih dahulu. Aktifkan opsi ini agar stok langsung tercatat di buku besar persediaan.
                      </p>
                    </div>
                  </div>
                </div>
              </CardContent>
              <CardFooter class="flex justify-end gap-2 border-t pt-4">
                <Button :disabled="!selectedFile || uploading" @click="handleUploadAndValidate">
                  <Spinner v-if="uploading" data-icon="inline-start" />
                  <HugeiconsIcon v-else :icon="Upload04Icon" data-icon="inline-start" />
                  {{ uploading ? 'Memvalidasi File…' : 'Validasi File (Pratinjau)' }}
                </Button>
              </CardFooter>
            </Card>

            <!-- Panduan Singkat -->
            <Card>
              <CardHeader>
                <CardTitle>Struktur Template Multi-Sheet</CardTitle>
                <CardDescription>Satu file Excel untuk seluruh setup katalog retail Anda.</CardDescription>
              </CardHeader>
              <CardContent class="flex flex-col gap-4 text-sm">
                <div class="flex flex-col gap-1">
                  <p class="font-medium">1. Produk & Varian (Wajib)</p>
                  <p class="text-xs text-muted-foreground">
                    Isi produk tunggal maupun multi-varian (gunakan <span class="font-medium text-foreground">product_group_key</span> sama), satuan dasar, barcode, HPP, harga pusat, pajak, dan <span class="font-medium text-foreground">branch_allocation</span> (<span class="font-medium text-foreground">ALL</span> atau daftar kode cabang).
                  </p>
                </div>
                <Separator />
                <div class="flex flex-col gap-1">
                  <p class="font-medium">2. Satuan Tambahan (Opsional)</p>
                  <p class="text-xs text-muted-foreground">
                    Tambahkan konversi grosir per SKU (mis. 1 BOX = 12 PCS, 1 CTN = 144 PCS) lengkap dengan barcode & harga khusus satuan.
                  </p>
                </div>
                <Separator />
                <div class="flex flex-col gap-1">
                  <p class="font-medium">3. Harga Khusus (Opsional)</p>
                  <p class="text-xs text-muted-foreground">
                    Atur harga berdasarkan Daftar Harga (Grosir/Member), cabang tertentu, atau minimal pembelian bertingkat (<span class="font-medium text-foreground">min_qty</span>).
                  </p>
                </div>
                <Separator />
                <div class="flex flex-col gap-1">
                  <p class="font-medium">4. Stok Awal (Opsional)</p>
                  <p class="text-xs text-muted-foreground">
                    Isi saldo awal per Outlet (<span class="font-medium text-foreground">OUT-*</span>) atau Gudang Fisik lengkap dengan HPP, batch, & kedaluwarsa. Otomatis diterbitkan sebagai dokumen Penyesuaian Stok (Saldo Awal) per lokasi.
                  </p>
                </div>
                <Separator />
                <div class="flex flex-col gap-1">
                  <p class="font-medium">5. Panduan & Referensi</p>
                  <p class="text-xs text-muted-foreground">
                    Terisi otomatis dengan seluruh kode satuan, cabang, lokasi stok/gudang, kategori, merek, pajak, dan daftar harga aktif milik toko Anda.
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          <!-- STEP 2: VALIDATION & DRY-RUN PREVIEW -->
          <div v-else-if="currentStep === 2 && activeJob" class="flex flex-col gap-4">
            <!-- Validating In Progress -->
            <Card v-if="activeJob.is_in_progress">
              <CardHeader>
                <CardTitle class="flex items-center gap-2">
                  <Spinner />
                  Sedang Memvalidasi File Excel…
                </CardTitle>
                <CardDescription>
                  Memeriksa struktur kolom, duplikasi SKU & barcode, referensi cabang/satuan, dan kuota paket untuk <span class="font-medium text-foreground">{{ activeJob.original_filename }}</span>.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Skeleton class="h-3 w-full" />
              </CardContent>
            </Card>

            <!-- Validated: Ready to Execute -->
            <Card v-else-if="activeJob.status === 'validated'">
              <CardHeader>
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div class="flex flex-col gap-1">
                    <CardTitle class="flex items-center gap-2">
                      <HugeiconsIcon :icon="CheckmarkCircle02Icon" class="text-primary" />
                      Validasi Lolos — Siap Diimpor
                    </CardTitle>
                    <CardDescription>
                      File <span class="font-medium text-foreground">{{ activeJob.original_filename }}</span> ({{ activeJob.mode_label }}) telah diperiksa tanpa kesalahan. Belum ada data yang diubah di database.
                    </CardDescription>
                  </div>
                  <Badge variant="default">0 Error</Badge>
                </div>
              </CardHeader>
              <CardContent class="flex flex-col gap-5">
                <div v-if="activeJob.summary" class="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div class="rounded-lg border p-3.5">
                    <p class="text-xs text-muted-foreground">Produk Baru</p>
                    <p class="mt-1 text-2xl font-semibold tabular-nums">{{ formatNumber(activeJob.summary.new_products) }}</p>
                  </div>
                  <div class="rounded-lg border p-3.5">
                    <p class="text-xs text-muted-foreground">Produk Diperbarui</p>
                    <p class="mt-1 text-2xl font-semibold tabular-nums">{{ formatNumber(activeJob.summary.updated_products) }}</p>
                  </div>
                  <div class="rounded-lg border p-3.5">
                    <p class="text-xs text-muted-foreground">Total Varian</p>
                    <p class="mt-1 text-2xl font-semibold tabular-nums">
                      {{ formatNumber(activeJob.summary.new_variants + activeJob.summary.updated_variants) }}
                    </p>
                  </div>
                  <div class="rounded-lg border p-3.5">
                    <p class="text-xs text-muted-foreground">Satuan Tambahan</p>
                    <p class="mt-1 text-2xl font-semibold tabular-nums">{{ formatNumber(activeJob.summary.additional_units) }}</p>
                  </div>
                  <div class="rounded-lg border p-3.5">
                    <p class="text-xs text-muted-foreground">Aturan Harga Khusus</p>
                    <p class="mt-1 text-2xl font-semibold tabular-nums">{{ formatNumber(activeJob.summary.special_prices) }}</p>
                  </div>
                  <div class="rounded-lg border p-3.5">
                    <p class="text-xs text-muted-foreground">Cabang Teralokasi</p>
                    <p class="mt-1 text-2xl font-semibold tabular-nums">{{ formatNumber(activeJob.summary.branches_targeted) }}</p>
                  </div>
                  <div class="rounded-lg border p-3.5">
                    <p class="text-xs text-muted-foreground">Auto-Create Kategori / Merek</p>
                    <p class="mt-1 text-2xl font-semibold tabular-nums">
                      {{ formatNumber(activeJob.summary.auto_created_categories) }} / {{ formatNumber(activeJob.summary.auto_created_brands) }}
                    </p>
                  </div>
                  <div class="rounded-lg border p-3.5">
                    <p class="text-xs text-muted-foreground">Proyeksi Kuota Produk</p>
                    <p class="mt-1 text-2xl font-semibold tabular-nums">
                      <template v-if="activeJob.summary.quota?.is_unlimited">
                        {{ formatNumber(activeJob.summary.quota.projected_used) }} / Unlimited
                      </template>
                      <template v-else-if="activeJob.summary.quota">
                        {{ formatNumber(activeJob.summary.quota.projected_used) }} / {{ formatNumber(activeJob.summary.quota.effective_limit) }}
                      </template>
                      <template v-else>-</template>
                    </p>
                  </div>
                </div>

                <Alert v-if="(activeJob.summary?.opening_stock_items ?? 0) > 0">
                  <HugeiconsIcon :icon="InformationCircleIcon" />
                  <AlertTitle>
                    Saldo Awal Terdeteksi ({{ formatNumber(activeJob.summary?.opening_stock_items) }} item di {{ formatNumber(activeJob.summary?.opening_stock_warehouses) }} lokasi)
                  </AlertTitle>
                  <AlertDescription>
                    <template v-if="activeJob.options.auto_post_opening_stock">
                      Sistem akan menerbitkan dan <strong>langsung memposting</strong> dokumen Penyesuaian Stok (Saldo Awal) per lokasi/gudang sehingga stok langsung tersedia di POS.
                    </template>
                    <template v-else>
                      Sistem akan menerbitkan dokumen Penyesuaian Stok (Saldo Awal) berstatus <strong>Draft</strong> per lokasi/gudang agar dapat Anda tinjau dan posting di menu Inventori.
                    </template>
                  </AlertDescription>
                </Alert>

                <Alert>
                  <HugeiconsIcon :icon="InformationCircleIcon" />
                  <AlertTitle>Optimasi Alokasi Cabang Otomatis</AlertTitle>
                  <AlertDescription>
                    Ketersediaan produk pada cabang yang dialokasikan akan dibangun ulang otomatis dalam 1 batch di akhir proses agar langsung muncul di kasir POS.
                  </AlertDescription>
                </Alert>
              </CardContent>
              <CardFooter class="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                <div class="flex items-center gap-2">
                  <Button variant="outline" :disabled="cancelling || executing" @click="handleCancelImport">
                    <Spinner v-if="cancelling" data-icon="inline-start" />
                    Batalkan Sesi
                  </Button>
                  <Button variant="ghost" :disabled="executing" @click="resetWizard">Unggah File Lain</Button>
                </div>
                <Button :disabled="executing" @click="handleExecuteImport">
                  <Spinner v-if="executing" data-icon="inline-start" />
                  <HugeiconsIcon v-else :icon="CheckmarkCircle02Icon" data-icon="inline-start" />
                  {{ executing ? 'Memulai Import…' : 'Mulai Import Sekarang' }}
                </Button>
              </CardFooter>
            </Card>

            <!-- Validation Failed: Error Table + Download Error Report -->
            <Card v-else-if="activeJob.status === 'validation_failed'">
              <CardHeader>
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div class="flex flex-col gap-1">
                    <CardTitle class="flex items-center gap-2 text-destructive">
                      <HugeiconsIcon :icon="AlertCircleIcon" />
                      Validasi Gagal — Ditemukan {{ formatNumber(activeJob.failed_rows_count) }} Kesalahan
                    </CardTitle>
                    <CardDescription>
                      Perbaiki kesalahan pada file <span class="font-medium text-foreground">{{ activeJob.original_filename }}</span> lalu unggah ulang. Tidak ada data yang disimpan ke katalog.
                    </CardDescription>
                  </div>

                  <div class="flex flex-wrap items-center gap-2">
                    <Button
                      v-if="activeJob.has_error_report"
                      variant="outline"
                      size="sm"
                      :disabled="downloadingErrorReport"
                      @click="handleDownloadErrorReport(activeJob)"
                    >
                      <Spinner v-if="downloadingErrorReport" data-icon="inline-start" />
                      <HugeiconsIcon v-else :icon="Download04Icon" data-icon="inline-start" />
                      Unduh Laporan Error (.xlsx)
                    </Button>
                    <Button size="sm" @click="resetWizard">
                      <HugeiconsIcon :icon="Upload04Icon" data-icon="inline-start" />
                      Unggah File Perbaikan
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent class="flex flex-col gap-4">
                <div class="flex items-center justify-between gap-3">
                  <Select :model-value="errorSheetFilter" @update:model-value="handleSheetFilterChange">
                    <SelectTrigger class="w-[220px]">
                      <SelectValue placeholder="Filter Sheet" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="ALL">Semua Sheet</SelectItem>
                        <SelectItem value="Produk & Varian">Produk & Varian</SelectItem>
                        <SelectItem value="Satuan Tambahan">Satuan Tambahan</SelectItem>
                        <SelectItem value="Harga Khusus">Harga Khusus</SelectItem>
                        <SelectItem value="Stok Awal">Stok Awal</SelectItem>
                        <SelectItem value="Kuota Paket">Kuota Paket</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>

                  <p class="text-xs text-muted-foreground tabular-nums">
                    Menampilkan {{ formatNumber(jobErrors.length) }} dari {{ formatNumber(jobErrorsMeta.total) }} error
                  </p>
                </div>

                <div class="rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead class="w-[150px]">Sheet</TableHead>
                        <TableHead class="w-[90px]">Baris</TableHead>
                        <TableHead class="w-[150px]">Kolom</TableHead>
                        <TableHead class="w-[180px]">SKU / Produk</TableHead>
                        <TableHead>Pesan Error</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      <TableRow v-if="loadingErrors">
                        <TableCell colspan="5" class="py-8 text-center">
                          <div class="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                            <Spinner /> Memuat detail error…
                          </div>
                        </TableCell>
                      </TableRow>
                      <TableRow v-else-if="jobErrors.length === 0">
                        <TableCell colspan="5" class="py-8 text-center text-sm text-muted-foreground">
                          Tidak ada error untuk filter sheet ini.
                        </TableCell>
                      </TableRow>
                      <TableRow v-else v-for="errItem in jobErrors" :key="errItem.id">
                        <TableCell class="font-medium">{{ errItem.sheet_name }}</TableCell>
                        <TableCell class="tabular-nums">{{ errItem.row_number > 0 ? errItem.row_number : '-' }}</TableCell>
                        <TableCell class="text-muted-foreground">{{ errItem.column_name ?? '-' }}</TableCell>
                        <TableCell class="max-w-[180px] truncate">{{ errItem.identifier ?? '-' }}</TableCell>
                        <TableCell class="text-destructive">{{ errItem.message }}</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>

                <div v-if="jobErrorsMeta.last_page > 1" class="flex items-center justify-end gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    :disabled="jobErrorsMeta.current_page <= 1 || loadingErrors"
                    @click="fetchErrors(activeJob.id, jobErrorsMeta.current_page - 1)"
                  >
                    Sebelumnya
                  </Button>
                  <span class="text-xs text-muted-foreground tabular-nums">
                    Halaman {{ jobErrorsMeta.current_page }} / {{ jobErrorsMeta.last_page }}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    :disabled="jobErrorsMeta.current_page >= jobErrorsMeta.last_page || loadingErrors"
                    @click="fetchErrors(activeJob.id, jobErrorsMeta.current_page + 1)"
                  >
                    Berikutnya
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          <!-- STEP 3: EXECUTION PROGRESS & RESULT -->
          <div v-else-if="currentStep === 3 && activeJob" class="flex flex-col gap-4">
            <Card>
              <CardHeader>
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div class="flex flex-col gap-1">
                    <CardTitle class="flex items-center gap-2">
                      <Spinner v-if="activeJob.is_in_progress" />
                      <HugeiconsIcon
                        v-else-if="activeJob.status === 'completed'"
                        :icon="CheckmarkCircle02Icon"
                        class="text-primary"
                      />
                      <HugeiconsIcon
                        v-else-if="activeJob.status === 'failed'"
                        :icon="AlertCircleIcon"
                        class="text-destructive"
                      />
                      <HugeiconsIcon v-else :icon="Clock01Icon" />
                      {{ activeJob.status_label }}
                    </CardTitle>
                    <CardDescription>
                      File: <span class="font-medium text-foreground">{{ activeJob.original_filename }}</span> · Mode: {{ activeJob.mode_label }}
                    </CardDescription>
                  </div>
                  <Badge :variant="statusBadgeVariant(activeJob.status)">{{ activeJob.status_label }}</Badge>
                </div>
              </CardHeader>
              <CardContent class="flex flex-col gap-5">
                <!-- Progress Bar -->
                <div class="flex flex-col gap-2">
                  <div class="flex items-center justify-between text-sm">
                    <span class="text-muted-foreground">Progres Pemrosesan Baris</span>
                    <span class="font-semibold tabular-nums">
                      {{ formatNumber(activeJob.processed_rows) }} / {{ formatNumber(activeJob.total_rows) }} ({{ activeJob.progress_percentage }}%)
                    </span>
                  </div>
                  <div class="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      class="h-full rounded-full bg-primary transition-all duration-300"
                      :style="{ width: `${activeJob.progress_percentage}%` }"
                    />
                  </div>
                </div>

                <Alert v-if="activeJob.status === 'failed'" variant="destructive">
                  <HugeiconsIcon :icon="AlertCircleIcon" />
                  <AlertTitle>Import Gagal Diproses</AlertTitle>
                  <AlertDescription>{{ activeJob.failure_message ?? 'Terjadi kesalahan sistem saat memproses file import.' }}</AlertDescription>
                </Alert>

                <div v-if="activeJob.status === 'completed' && activeJob.summary" class="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div class="rounded-lg border p-3.5">
                    <p class="text-xs text-muted-foreground">Produk Baru Dibuat</p>
                    <p class="mt-1 text-2xl font-semibold tabular-nums">{{ formatNumber(activeJob.summary.new_products) }}</p>
                  </div>
                  <div class="rounded-lg border p-3.5">
                    <p class="text-xs text-muted-foreground">Produk Diperbarui</p>
                    <p class="mt-1 text-2xl font-semibold tabular-nums">{{ formatNumber(activeJob.summary.updated_products) }}</p>
                  </div>
                  <div class="rounded-lg border p-3.5">
                    <p class="text-xs text-muted-foreground">Satuan & Harga Khusus</p>
                    <p class="mt-1 text-2xl font-semibold tabular-nums">
                      {{ formatNumber(activeJob.summary.additional_units) }} / {{ formatNumber(activeJob.summary.special_prices) }}
                    </p>
                  </div>
                  <div class="rounded-lg border p-3.5">
                    <p class="text-xs text-muted-foreground">Cabang Di-rebuild</p>
                    <p class="mt-1 text-2xl font-semibold tabular-nums">
                      {{ formatNumber(activeJob.summary.rebuilt_branches ?? activeJob.summary.branches_targeted) }}
                    </p>
                  </div>
                </div>

                <!-- Dokumen Saldo Awal yang Diterbitkan (Fase 2A) -->
                <div
                  v-if="activeJob.status === 'completed' && (activeJob.summary?.opening_stock_documents?.length ?? 0) > 0"
                  class="flex flex-col gap-3 rounded-lg border p-4"
                >
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p class="text-sm font-medium">Dokumen Penyesuaian Stok (Saldo Awal) Diterbitkan</p>
                      <p class="text-xs text-muted-foreground">
                        Dibuat otomatis per lokasi stok/gudang sesuai aturan buku besar persediaan.
                      </p>
                    </div>
                    <Button
                      v-if="canViewStockAdjustments"
                      variant="outline"
                      size="sm"
                      @click="router.push({ name: 'inventory.stok-adjusment.index' })"
                    >
                      Buka Penyesuaian Stok
                    </Button>
                  </div>
                  <div class="rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>No. Dokumen</TableHead>
                          <TableHead>Lokasi Stok / Gudang</TableHead>
                          <TableHead class="text-right">Jumlah Item</TableHead>
                          <TableHead>Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        <TableRow
                          v-for="doc in activeJob.summary?.opening_stock_documents ?? []"
                          :key="doc.id"
                        >
                          <TableCell class="font-medium tabular-nums">{{ doc.document_number }}</TableCell>
                          <TableCell>
                            {{ doc.warehouse_name }}
                            <span v-if="doc.warehouse_code" class="text-xs text-muted-foreground">({{ doc.warehouse_code }})</span>
                          </TableCell>
                          <TableCell class="text-right tabular-nums">{{ formatNumber(doc.items_count) }}</TableCell>
                          <TableCell>
                            <Badge :variant="doc.status === 'posted' ? 'default' : 'secondary'">
                              {{ doc.status === 'posted' ? 'Posted' : 'Draft' }}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      </TableBody>
                    </Table>
                  </div>
                </div>
              </CardContent>
              <CardFooter class="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                <Button variant="outline" :disabled="activeJob.is_in_progress" @click="resetWizard">
                  Import File Lain
                </Button>
                <Button @click="router.push({ name: 'products.index' })">
                  Lihat Daftar Produk
                </Button>
              </CardFooter>
            </Card>
          </div>
        </TabsContent>

        <!-- TAB 2: HISTORY -->
        <TabsContent value="history" class="flex flex-col gap-4">
          <Card>
            <CardHeader class="flex flex-row items-center justify-between gap-3">
              <div>
                <CardTitle>Riwayat Import Produk</CardTitle>
                <CardDescription>Daftar sesi import Excel yang pernah dijalankan pada merchant ini.</CardDescription>
              </div>
              <Button variant="outline" size="sm" :disabled="loadingHistory" @click="fetchHistory(historyMeta.current_page)">
                <Spinner v-if="loadingHistory" data-icon="inline-start" />
                <HugeiconsIcon v-else :icon="RefreshIcon" data-icon="inline-start" />
                Muat Ulang
              </Button>
            </CardHeader>
            <CardContent class="flex flex-col gap-4">
              <Alert v-if="historyFetchError" variant="destructive">
                <HugeiconsIcon :icon="AlertCircleIcon" />
                <AlertTitle>Gagal Memuat Riwayat</AlertTitle>
                <AlertDescription>{{ historyFetchError }}</AlertDescription>
              </Alert>

              <div v-else class="rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Waktu</TableHead>
                      <TableHead>Nama File</TableHead>
                      <TableHead>Mode</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead class="text-right">Baris</TableHead>
                      <TableHead class="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow v-if="loadingHistory">
                      <TableCell colspan="6" class="py-8 text-center">
                        <div class="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                          <Spinner /> Memuat riwayat import…
                        </div>
                      </TableCell>
                    </TableRow>
                    <TableRow v-else-if="historyItems.length === 0">
                      <TableCell colspan="6" class="py-10 text-center">
                        <div class="flex flex-col items-center gap-2 text-muted-foreground">
                          <HugeiconsIcon :icon="File02Icon" />
                          <p class="text-sm font-medium text-foreground">Belum ada riwayat import</p>
                          <p class="text-xs">Unduh template Excel dan unggah file pertama Anda di tab Wizard Import.</p>
                        </div>
                      </TableCell>
                    </TableRow>
                    <TableRow v-else v-for="item in historyItems" :key="item.id">
                      <TableCell class="whitespace-nowrap text-xs text-muted-foreground">
                        {{ formatDateTime(item.created_at) }}
                      </TableCell>
                      <TableCell class="max-w-[240px] truncate font-medium">{{ item.original_filename }}</TableCell>
                      <TableCell class="text-xs text-muted-foreground">{{ item.mode_label }}</TableCell>
                      <TableCell>
                        <Badge :variant="statusBadgeVariant(item.status)">{{ item.status_label }}</Badge>
                      </TableCell>
                      <TableCell class="text-right tabular-nums">
                        {{ formatNumber(item.processed_rows) }} / {{ formatNumber(item.total_rows) }}
                      </TableCell>
                      <TableCell class="text-right">
                        <div class="flex items-center justify-end gap-1.5">
                          <Button variant="outline" size="sm" @click="openHistoryJob(item)">Detail</Button>
                          <Button
                            v-if="item.has_error_report"
                            variant="ghost"
                            size="sm"
                            :disabled="downloadingErrorReport"
                            @click="handleDownloadErrorReport(item)"
                          >
                            <HugeiconsIcon :icon="Download04Icon" data-icon="inline-start" />
                            Error
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>

              <div v-if="historyMeta.last_page > 1" class="flex items-center justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  :disabled="historyMeta.current_page <= 1 || loadingHistory"
                  @click="fetchHistory(historyMeta.current_page - 1)"
                >
                  Sebelumnya
                </Button>
                <span class="text-xs text-muted-foreground tabular-nums">
                  Halaman {{ historyMeta.current_page }} / {{ historyMeta.last_page }}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  :disabled="historyMeta.current_page >= historyMeta.last_page || loadingHistory"
                  @click="fetchHistory(historyMeta.current_page + 1)"
                >
                  Berikutnya
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </template>
  </main>
</template>
