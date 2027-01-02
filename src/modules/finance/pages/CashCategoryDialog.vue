<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import { extractApiError } from '@/modules/sales/utils/format'
import { cashCategoryService } from '../services/cash-category.service'
import type { CashCategory, CashCategoryClassification } from '../types/finance-reporting.types'

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'changed'): void
}>()

const loading = ref(false)
const saving = ref(false)
const categories = ref<CashCategory[]>([])
const filterDirection = ref<'all' | 'out' | 'in'>('all')

const editingId = ref<number | null>(null)
const formName = ref('')
const formCode = ref('')
const formDirection = ref<'in' | 'out'>('out')
const formClassification = ref<CashCategoryClassification>('operating_expense')
const formExternalCode = ref('')

const filteredCategories = computed(() => {
  if (filterDirection.value === 'all') return categories.value
  return categories.value.filter((c) => c.direction === filterDirection.value)
})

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

watch(formDirection, (dir) => {
  if (dir === 'out' && formClassification.value === 'other_income') {
    formClassification.value = 'operating_expense'
  }
  if (dir === 'in' && formClassification.value === 'operating_expense') {
    formClassification.value = 'other_income'
  }
})

async function loadCategories() {
  loading.value = true
  try {
    const res = await cashCategoryService.list({ per_page: 100 })
    categories.value = res.data ?? []
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal memuat kategori kas & biaya.'))
  } finally {
    loading.value = false
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      resetForm()
      loadCategories()
    }
  },
)

function resetForm() {
  editingId.value = null
  formName.value = ''
  formCode.value = ''
  formDirection.value = 'out'
  formClassification.value = 'operating_expense'
  formExternalCode.value = ''
}

function startEdit(cat: CashCategory) {
  editingId.value = cat.id
  formName.value = cat.name
  formCode.value = cat.code ?? ''
  formDirection.value = cat.direction
  formClassification.value = cat.classification
  formExternalCode.value = cat.external_account_code ?? ''
}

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
    }
    if (editingId.value) {
      const res = await cashCategoryService.update(editingId.value, payload)
      toast.success(res.message)
    } else {
      const res = await cashCategoryService.create(payload)
      toast.success(res.message)
    }
    resetForm()
    await loadCategories()
    emit('changed')
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal menyimpan kategori kas/biaya.'))
  } finally {
    saving.value = false
  }
}

async function handleSeedDefaults() {
  saving.value = true
  try {
    const res = await cashCategoryService.seedDefaults()
    toast.success(res.message)
    await loadCategories()
    emit('changed')
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal memuat preset kategori bawaan.'))
  } finally {
    saving.value = false
  }
}

async function handleToggleActive(cat: CashCategory) {
  try {
    await cashCategoryService.update(cat.id, { is_active: !cat.is_active })
    await loadCategories()
    emit('changed')
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal mengubah status kategori.'))
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-[720px] max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden">
      <DialogHeader class="px-6 py-4 pr-10 border-b bg-muted/20 shrink-0">
        <DialogTitle>Kategori Kas &amp; Biaya Operasional</DialogTitle>
        <DialogDescription>
          Kelompokkan kas masuk/keluar agar Laporan Laba Rugi akurat dan sertakan Kode Akun Eksternal untuk Export Accurate / Mekari Jurnal.
        </DialogDescription>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto min-h-0 px-6 py-4 space-y-5">
        <!-- Form Tambah / Edit -->
        <div class="rounded-lg border bg-muted/15 p-4 space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-semibold">
              {{ editingId ? 'Edit Kategori' : 'Tambah Kategori Baru' }}
            </h3>
            <div class="flex items-center gap-2">
              <Button v-if="editingId" variant="ghost" size="sm" @click="resetForm">
                Batal Edit
              </Button>
              <Button variant="outline" size="sm" :disabled="saving" @click="handleSeedDefaults">
                Muat Preset Default
              </Button>
            </div>
          </div>

          <div class="grid gap-3 sm:grid-cols-2">
            <div class="space-y-1">
              <Label for="cat-name">Nama Kategori *</Label>
              <Input id="cat-name" v-model="formName" placeholder="Contoh: Listrik, Air & Internet" />
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div class="space-y-1">
                <Label for="cat-code">Kode Internal</Label>
                <Input id="cat-code" v-model="formCode" placeholder="EXP-UTIL" />
              </div>
              <div class="space-y-1">
                <Label for="cat-ext">Kode Akun Eksternal</Label>
                <Input id="cat-ext" v-model="formExternalCode" placeholder="6103" />
              </div>
            </div>
          </div>

          <div class="grid gap-3 sm:grid-cols-3 items-end">
            <div class="space-y-1">
              <Label>Arah Transaksi *</Label>
              <Select v-model="formDirection">
                <SelectTrigger class="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="out">Kas Keluar (Out)</SelectItem>
                  <SelectItem value="in">Kas Masuk (In)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div class="space-y-1 sm:col-span-2">
              <Label>Klasifikasi Laba Rugi *</Label>
              <div class="flex gap-2">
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
                <Button :disabled="saving" class="shrink-0" @click="handleSave">
                  <Spinner v-if="saving" class="mr-1.5 size-4" />
                  {{ editingId ? 'Simpan' : 'Tambah' }}
                </Button>
              </div>
            </div>
          </div>
        </div>

        <!-- Filter & List -->
        <div class="space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-medium text-muted-foreground">
              Daftar Kategori ({{ filteredCategories.length }})
            </span>
            <div class="flex items-center gap-1">
              <Button
                size="sm"
                :variant="filterDirection === 'all' ? 'secondary' : 'ghost'"
                class="h-7 px-2.5 text-xs"
                @click="filterDirection = 'all'"
              >
                Semua
              </Button>
              <Button
                size="sm"
                :variant="filterDirection === 'out' ? 'secondary' : 'ghost'"
                class="h-7 px-2.5 text-xs"
                @click="filterDirection = 'out'"
              >
                Kas Keluar
              </Button>
              <Button
                size="sm"
                :variant="filterDirection === 'in' ? 'secondary' : 'ghost'"
                class="h-7 px-2.5 text-xs"
                @click="filterDirection = 'in'"
              >
                Kas Masuk
              </Button>
            </div>
          </div>

          <div v-if="loading" class="flex items-center justify-center py-8 text-sm text-muted-foreground">
            <Spinner class="mr-2 size-4" /> Memuat kategori...
          </div>

          <div v-else-if="filteredCategories.length === 0" class="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            Belum ada kategori. Klik <strong>Muat Preset Default</strong> untuk mengisi kategori standar UMKM/F&amp;B.
          </div>

          <div v-else class="divide-y rounded-lg border">
            <div
              v-for="cat in filteredCategories"
              :key="cat.id"
              class="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
              :class="{ 'opacity-55': !cat.is_active }"
            >
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-medium text-foreground">{{ cat.name }}</span>
                  <Badge variant="outline" class="text-[11px] font-sans tracking-tight tabular-nums">
                    {{ cat.external_account_code || 'No COA' }}
                  </Badge>
                  <Badge
                    :variant="cat.affects_profit_loss ? 'secondary' : 'outline'"
                    class="text-[11px]"
                  >
                    {{ cat.classification_label }}
                  </Badge>
                </div>
                <p class="text-xs text-muted-foreground mt-0.5">
                  {{ cat.direction === 'out' ? 'Kas Keluar' : 'Kas Masuk' }}
                  <span v-if="cat.code"> · Kode: {{ cat.code }}</span>
                </p>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <Button variant="ghost" size="sm" class="h-7 px-2 text-xs" @click="startEdit(cat)">
                  Edit
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  class="h-7 px-2 text-xs"
                  @click="handleToggleActive(cat)"
                >
                  {{ cat.is_active ? 'Nonaktifkan' : 'Aktifkan' }}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="px-6 py-3 border-t bg-muted/25 flex items-center justify-end shrink-0">
        <Button variant="outline" @click="emit('update:open', false)">
          Tutup
        </Button>
      </div>
    </DialogContent>
  </Dialog>
</template>
