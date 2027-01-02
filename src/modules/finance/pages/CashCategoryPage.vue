<script setup lang="ts">
import { computed, ref } from 'vue'
import { toast } from 'vue-sonner'
import { useDataTable } from '@/core/composables/useDataTable'
import type { DataTableFilterDef } from '@/core/types/data-table.types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import DataTableToolbar from '@/components/data-table/DataTableToolbar.vue'
import DataTable from '@/components/data-table/DataTable.vue'
import DataTablePagination from '@/components/data-table/DataTablePagination.vue'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import {
  Add01Icon,
  ArrowDataTransferHorizontalIcon,
  ArrowDownLeft01Icon,
  ArrowUpRight01Icon,
  Layers01Icon,
  RefreshIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { extractApiError } from '@/modules/sales/utils/format'
import { cashCategoryColumns } from '../config/cash-category-columns'
import { cashCategoryService } from '../services/cash-category.service'
import type { CashCategory, CashCategoryClassification } from '../types/finance-reporting.types'

interface CashCategorySummary {
  total: number
  operating_expense: number
  other_income: number
  non_operating: number
}

const directionFilter = ref<string>()
const classificationFilter = ref<string>()
const statusFilter = ref<string>()
const summary = ref<CashCategorySummary>({
  total: 0,
  operating_expense: 0,
  other_income: 0,
  non_operating: 0,
})

const saving = ref(false)
const seeding = ref(false)

// Form Dialog
const showFormDialog = ref(false)
const editingId = ref<number | null>(null)
const formName = ref('')
const formCode = ref('')
const formDirection = ref<'in' | 'out'>('out')
const formClassification = ref<CashCategoryClassification>('operating_expense')
const formExternalCode = ref('')
const formDescription = ref('')

// Delete Dialog
const showDeleteDialog = ref(false)
const deleteTarget = ref<CashCategory | null>(null)
const deleting = ref(false)

const availableClassifications = computed<Array<{ value: CashCategoryClassification; label: string }>>(() => {
  if (formDirection.value === 'out') {
    return [
      { value: 'operating_expense', label: 'Beban Operasional (Masuk Laba Rugi)' },
      { value: 'non_operating', label: 'Non-Operasional / Neraca (Prive, Aset, Cicilan)' },
    ]
  }
  return [
    { value: 'other_income', label: 'Pendapatan Lain-lain (Masuk Laba Rugi)' },
    { value: 'non_operating', label: 'Non-Operasional / Neraca (Modal, Pinjaman)' },
  ]
})

function handleDirectionChange(dir: string) {
  const next = dir === 'in' ? 'in' : 'out'
  formDirection.value = next
  if (next === 'out' && formClassification.value === 'other_income') {
    formClassification.value = 'operating_expense'
  }
  if (next === 'in' && formClassification.value === 'operating_expense') {
    formClassification.value = 'other_income'
  }
}

function openCreate() {
  editingId.value = null
  formName.value = ''
  formCode.value = ''
  formDirection.value = 'out'
  formClassification.value = 'operating_expense'
  formExternalCode.value = ''
  formDescription.value = ''
  showFormDialog.value = true
}

function openEdit(cat: CashCategory) {
  editingId.value = cat.id
  formName.value = cat.name
  formCode.value = cat.code ?? ''
  formDirection.value = cat.direction
  formClassification.value = cat.classification
  formExternalCode.value = cat.external_account_code ?? ''
  formDescription.value = cat.description ?? ''
  showFormDialog.value = true
}

function confirmDelete(cat: CashCategory) {
  deleteTarget.value = cat
  showDeleteDialog.value = true
}

async function handleToggleActive(cat: CashCategory) {
  try {
    await cashCategoryService.update(cat.id, { is_active: !cat.is_active })
    toast.success(`Kategori "${cat.name}" ${cat.is_active ? 'dinonaktifkan' : 'diaktifkan'}.`)
    refetch()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal mengubah status kategori.'))
  }
}

const columns = cashCategoryColumns({
  onEdit: openEdit,
  onToggleActive: handleToggleActive,
  onDelete: confirmDelete,
})

const filters: DataTableFilterDef[] = [
  {
    id: 'direction',
    label: 'Arah',
    value: directionFilter,
    format: (v) => (v === 'out' ? 'Kas Keluar' : 'Kas Masuk'),
  },
  {
    id: 'classification',
    label: 'Klasifikasi',
    value: classificationFilter,
    format: (v) => {
      if (v === 'operating_expense') return 'Beban Operasional'
      if (v === 'other_income') return 'Pendapatan Lain-lain'
      return 'Non-Operasional'
    },
  },
  {
    id: 'is_active',
    label: 'Status',
    value: statusFilter,
    format: (v) => (v === '1' ? 'Aktif' : 'Nonaktif'),
  },
]

const { table, refetch, loading, total, search, clearFilter, clearAllFilters } =
  useDataTable<CashCategory>({
    endpoint: '/cash-categories',
    columns,
    filters,
    onResponse: (raw) => {
      const payload = raw as { summary?: CashCategorySummary }
      if (payload?.summary) {
        summary.value = payload.summary
      }
    },
  })

async function handleSave() {
  if (formName.value.trim().length < 2) {
    toast.warning('Nama kategori minimal 2 karakter.')
    return
  }

  saving.value = true
  try {
    const payload = {
      code: formCode.value.trim() || null,
      name: formName.value.trim(),
      direction: formDirection.value,
      classification: formClassification.value,
      external_account_code: formExternalCode.value.trim() || null,
      description: formDescription.value.trim() || null,
    }
    if (editingId.value) {
      const res = await cashCategoryService.update(editingId.value, payload)
      toast.success(res.message)
    } else {
      const res = await cashCategoryService.create(payload)
      toast.success(res.message)
    }
    showFormDialog.value = false
    refetch()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal menyimpan kategori kas/biaya.'))
  } finally {
    saving.value = false
  }
}

async function handleSeedDefaults() {
  seeding.value = true
  try {
    const res = await cashCategoryService.seedDefaults()
    toast.success(res.message)
    refetch()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal memuat preset kategori bawaan.'))
  } finally {
    seeding.value = false
  }
}

async function handleDelete() {
  if (!deleteTarget.value) return
  deleting.value = true
  try {
    await cashCategoryService.remove(deleteTarget.value.id)
    toast.success(`Kategori "${deleteTarget.value.name}" berhasil dihapus.`)
    showDeleteDialog.value = false
    deleteTarget.value = null
    refetch()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal menghapus kategori.'))
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <main class="flex flex-col gap-6">
    <!-- Header -->
    <header class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div class="flex items-start gap-3.5 min-w-0">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary/10 text-primary shadow-2xs">
          <HugeiconsIcon :icon="Layers01Icon" class="size-5" aria-hidden="true" />
        </div>
        <div class="flex flex-col gap-0.5 min-w-0">
          <h1 class="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Kategori Kas &amp; Biaya
          </h1>
          <p class="text-sm text-muted-foreground">
            Kelola pengelompokan biaya operasional, pendapatan lain-lain, dan arus kas non-operasional beserta kode akun eksternal.
          </p>
        </div>
      </div>

      <div class="flex flex-nowrap items-center gap-2 shrink-0">
        <Button variant="outline" class="whitespace-nowrap" :disabled="seeding || loading" @click="handleSeedDefaults">
          <Spinner v-if="seeding" class="mr-1.5 size-4" />
          <HugeiconsIcon v-else :icon="RefreshIcon" data-icon="inline-start" />
          Muat Preset Default
        </Button>
        <Button class="whitespace-nowrap" @click="openCreate">
          <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" />
          Tambah Kategori
        </Button>
      </div>
    </header>

    <!-- Summary Cards -->
    <section aria-label="Ringkasan kategori" class="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
      <div class="flex flex-col justify-between rounded-xl border bg-card p-4">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Total Kategori</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <HugeiconsIcon :icon="Layers01Icon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <p class="mt-3 text-2xl font-semibold tracking-tight tabular-nums">{{ summary.total }}</p>
      </div>

      <div class="flex flex-col justify-between rounded-xl border bg-card p-4">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Beban Operasional</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
            <HugeiconsIcon :icon="ArrowUpRight01Icon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <p class="mt-3 text-2xl font-semibold tracking-tight text-rose-600 dark:text-rose-400 tabular-nums">
          {{ summary.operating_expense }}
        </p>
      </div>

      <div class="flex flex-col justify-between rounded-xl border bg-card p-4">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Pendapatan Lain-lain</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <HugeiconsIcon :icon="ArrowDownLeft01Icon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <p class="mt-3 text-2xl font-semibold tracking-tight text-emerald-600 dark:text-emerald-400 tabular-nums">
          {{ summary.other_income }}
        </p>
      </div>

      <div class="flex flex-col justify-between rounded-xl border bg-card p-4">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Non-Operasional / Neraca</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
            <HugeiconsIcon :icon="ArrowDataTransferHorizontalIcon" class="size-4" aria-hidden="true" />
          </span>
        </div>
        <p class="mt-3 text-2xl font-semibold tracking-tight tabular-nums">{{ summary.non_operating }}</p>
      </div>
    </section>

    <!-- Standard DataTable -->
    <section class="flex flex-col gap-3">
      <DataTableToolbar
        :table="table"
        v-model:search="search"
        search-placeholder="Cari nama, kode internal, atau kode akun..."
        :filters="filters"
        :loading="loading"
        @clear-filter="clearFilter"
        @clear-all="clearAllFilters"
      >
        <template #filters>
          <Select
            :model-value="directionFilter ?? 'all'"
            @update:model-value="(val) => (directionFilter = val === 'all' ? undefined : String(val))"
          >
            <SelectTrigger class="h-8 w-[145px]">
              <SelectValue placeholder="Semua Arah" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">Semua Arah</SelectItem>
                <SelectItem value="out">Kas Keluar</SelectItem>
                <SelectItem value="in">Kas Masuk</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>

          <Select
            :model-value="classificationFilter ?? 'all'"
            @update:model-value="(val) => (classificationFilter = val === 'all' ? undefined : String(val))"
          >
            <SelectTrigger class="h-8 w-[195px]">
              <SelectValue placeholder="Semua Klasifikasi" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">Semua Klasifikasi</SelectItem>
                <SelectItem value="operating_expense">Beban Operasional</SelectItem>
                <SelectItem value="other_income">Pendapatan Lain-lain</SelectItem>
                <SelectItem value="non_operating">Non-Operasional / Neraca</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>

          <Select
            :model-value="statusFilter ?? 'all'"
            @update:model-value="(val) => (statusFilter = val === 'all' ? undefined : String(val))"
          >
            <SelectTrigger class="h-8 w-[135px]">
              <SelectValue placeholder="Semua Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">Semua Status</SelectItem>
                <SelectItem value="1">Aktif</SelectItem>
                <SelectItem value="0">Nonaktif</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </template>
      </DataTableToolbar>

      <DataTable :table="table" :loading="loading" />
      <DataTablePagination :table="table" :total="total" />
    </section>

    <!-- Create / Edit Dialog -->
    <Dialog v-model:open="showFormDialog">
      <DialogContent class="sm:max-w-[520px] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader class="px-6 py-4 pr-10 border-b bg-muted/20 shrink-0">
          <DialogTitle>{{ editingId ? 'Edit Kategori Kas & Biaya' : 'Tambah Kategori Kas & Biaya' }}</DialogTitle>
          <DialogDescription>
            Tentukan arah kas, klasifikasi Laba Rugi, serta Kode Akun Eksternal (opsional) untuk keperluan Export CSV.
          </DialogDescription>
        </DialogHeader>

        <div class="px-6 py-4 space-y-4">
          <div class="space-y-1.5">
            <Label for="cat-page-name">Nama Kategori *</Label>
            <Input id="cat-page-name" v-model="formName" placeholder="Contoh: Listrik, Air & Internet" />
          </div>

          <div class="grid gap-3.5 sm:grid-cols-2">
            <div class="space-y-1.5">
              <Label for="cat-page-code">Kode Internal</Label>
              <Input id="cat-page-code" v-model="formCode" placeholder="EXP-UTIL" />
            </div>
            <div class="space-y-1.5">
              <Label for="cat-page-ext">Kode Akun Eksternal (COA)</Label>
              <Input id="cat-page-ext" v-model="formExternalCode" placeholder="Contoh: 6103" />
            </div>
          </div>

          <div class="grid gap-3.5 sm:grid-cols-2">
            <div class="space-y-1.5">
              <Label>Arah Transaksi *</Label>
              <Select :model-value="formDirection" @update:model-value="(v) => handleDirectionChange(String(v))">
                <SelectTrigger class="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="out">Kas Keluar (Out)</SelectItem>
                  <SelectItem value="in">Kas Masuk (In)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div class="space-y-1.5">
              <Label>Klasifikasi Laba Rugi *</Label>
              <Select v-model="formClassification">
                <SelectTrigger class="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="opt in availableClassifications"
                    :key="opt.value"
                    :value="opt.value"
                  >
                    {{ opt.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div class="space-y-1.5">
            <Label for="cat-page-desc">Keterangan (Opsional)</Label>
            <Input id="cat-page-desc" v-model="formDescription" placeholder="Catatan penggunaan kategori ini..." />
          </div>
        </div>

        <div class="px-6 py-3.5 border-t bg-muted/25 flex items-center justify-end gap-2 shrink-0">
          <Button variant="outline" :disabled="saving" @click="showFormDialog = false">Batal</Button>
          <Button :disabled="saving" @click="handleSave">
            <Spinner v-if="saving" class="mr-1.5 size-4" />
            Simpan Kategori
          </Button>
        </div>
      </DialogContent>
    </Dialog>

    <!-- Delete Confirmation -->
    <AlertDialog v-model:open="showDeleteDialog">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus Kategori "{{ deleteTarget?.name }}"?</AlertDialogTitle>
          <AlertDialogDescription>
            Transaksi kas yang sudah tercatat sebelumnya tetap menyimpan nama kategori sebagai riwayat.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="deleting">Batal</AlertDialogCancel>
          <Button variant="destructive" :disabled="deleting" @click="handleDelete">
            <Spinner v-if="deleting" class="mr-1.5 size-4" />
            Hapus
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </main>
</template>
