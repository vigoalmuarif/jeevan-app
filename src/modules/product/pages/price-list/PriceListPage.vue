<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  ArrowRight,
  Ban,
  Info,
  Pencil,
  Percent,
  Plus,
  Settings2,
  SlidersHorizontal,
  Tag,
} from '@lucide/vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Download04Icon, Upload04Icon } from '@hugeicons/core-free-icons'
import { useCan } from '@/core/composables/useCan'
import { normalizeError } from '@/lib/errors'
import ExcelImportDialog from '@/components/excel-import/ExcelImportDialog.vue'
import { excelImportService } from '@/components/excel-import/excel-import.service'
import type { ExcelImportSummaryField } from '@/components/excel-import/excel-import.types'
import { priceListService, type PriceList } from '../../services/price-list.service'
import PriceListFormDialog from './PriceListFormDialog.vue'
import PriceListItemsDialog from './PriceListItemsDialog.vue'

const router = useRouter()
const { can } = useCan()

const loading = ref(true)
const items = ref<PriceList[]>([])
const dialogOpen = ref(false)
const editingItem = ref<PriceList | null>(null)
const itemsDialogOpen = ref(false)
const activeMatrixPriceList = ref<PriceList | null>(null)
const busyId = ref<number | null>(null)
const importDialogOpen = ref(false)
const exportingExcel = ref(false)

const priceSummaryFields: ExcelImportSummaryField[] = [
  { key: 'total_rows', label: 'Total Baris' },
  { key: 'base_prices_updated', label: 'Harga Dasar Diubah' },
  { key: 'new_records', label: 'Aturan Baru' },
  { key: 'updated_records', label: 'Aturan Diubah' },
]

async function handleExportExcel() {
  exportingExcel.value = true
  try {
    await excelImportService.downloadExcel('/price-lists/import/export', 'export-harga-massal.xlsx')
    toast.success('File export daftar harga (.xlsx) berhasil diunduh.')
  } catch (err) {
    toast.error(normalizeError(err).message || 'Gagal mengunduh export harga.')
  } finally {
    exportingExcel.value = false
  }
}

const activeCount = computed(() => items.value.filter((i) => i.is_active).length)

function formatMarkupLabel(val: number | null): string {
  if (val === null || val === undefined || val === 0) return 'Manual / Sama dengan Dasar'
  return val > 0 ? `+${val}% Otomatis` : `${val}% Diskon`
}

function formatRoundingLabel(item: PriceList): string | null {
  if (!item.default_markup_percent || !item.rounding_unit || item.rounding_unit <= 0) return null
  const arrow = item.rounding_mode === 'up' ? '↑' : item.rounding_mode === 'down' ? '↓' : '≈'
  return `Bulat Rp ${item.rounding_unit.toLocaleString('id-ID')} ${arrow}`
}

async function loadData() {
  loading.value = true
  try {
    items.value = await priceListService.list()
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    loading.value = false
  }
}

function openCreate() {
  editingItem.value = null
  dialogOpen.value = true
}

function openEdit(item: PriceList) {
  editingItem.value = item
  dialogOpen.value = true
}

function openPriceMatrix(item: PriceList) {
  activeMatrixPriceList.value = item
  itemsDialogOpen.value = true
}

function handleSaved() {
  void loadData()
}

async function handleDeactivate(item: PriceList) {
  if (!window.confirm(`Nonaktifkan daftar harga "${item.name}"?`)) return
  busyId.value = item.id
  try {
    await priceListService.deactivate(item.id)
    toast.success(`Daftar harga "${item.name}" dinonaktifkan.`)
    await loadData()
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    busyId.value = null
  }
}

onMounted(() => {
  void loadData()
})
</script>

<template>
  <main class="space-y-5 p-4 sm:p-6 max-w-5xl">
    <!-- Header -->
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-xl font-bold tracking-tight text-foreground">Daftar Harga (Price List)</h1>
        <p class="text-xs text-muted-foreground mt-0.5">
          Kelola tarif khusus untuk channel F&amp;B (GoFood, ShopeeFood, GrabFood, Dine-in) maupun tier pelanggan (Grosir, Member).
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <Button
          v-if="can('product.view') || can('product.update')"
          type="button"
          variant="outline"
          size="sm"
          class="h-9 text-xs gap-1.5"
          :disabled="exportingExcel"
          @click="handleExportExcel"
        >
          <HugeiconsIcon :icon="Download04Icon" class="size-3.5" />
          {{ exportingExcel ? 'Mengunduh...' : 'Export Harga' }}
        </Button>
        <Button
          v-if="can('product.update')"
          type="button"
          variant="outline"
          size="sm"
          class="h-9 text-xs gap-1.5"
          @click="importDialogOpen = true"
        >
          <HugeiconsIcon :icon="Upload04Icon" class="size-3.5" />
          Update Harga Excel
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          class="h-9 text-xs gap-1.5"
          @click="router.push({ name: 'sales.pos.settings' })"
        >
          <Settings2 class="w-3.5 h-3.5" />
          Atur di Pengaturan POS
          <ArrowRight class="w-3.5 h-3.5" />
        </Button>
        <Button
          v-if="can('product.create')"
          type="button"
          size="sm"
          class="h-9 text-xs gap-1.5"
          @click="openCreate"
        >
          <Plus class="w-4 h-4" />
          Tambah Daftar Harga
        </Button>
      </div>
    </div>

    <!-- How it works banner -->
    <div class="flex items-start gap-2.5 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-xs text-foreground/90">
      <Info class="w-4 h-4 shrink-0 mt-0.5 text-primary" />
      <div class="space-y-1 leading-relaxed">
        <p class="font-semibold">Cara Kerja Daftar Harga di Jeevan:</p>
        <p class="text-muted-foreground">
          1. Buat Daftar Harga di sini (bisa pakai <strong>Markup Otomatis %</strong> agar langsung berlaku ke semua produk, atau dibiarkan kosong untuk atur harga manual per produk).
          2. Jika ada produk tertentu yang ingin harga bulat khusus, atur override-nya di <strong>Daftar Produk → Edit → Tab Harga</strong>.
          3. Petakan Daftar Harga ke channel <strong>Dine-in, Takeaway, atau sub-channel Delivery (GoFood, ShopeeFood, dll.)</strong> di menu <strong>Pengaturan Kasir POS</strong>.
        </p>
      </div>
    </div>

    <div v-if="loading" class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Skeleton class="h-32 rounded-2xl" />
      <Skeleton class="h-32 rounded-2xl" />
    </div>

    <Card v-else-if="items.length === 0" class="rounded-2xl border-dashed">
      <CardContent class="p-10 text-center space-y-3">
        <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Tag class="w-6 h-6" />
        </div>
        <div class="space-y-1">
          <h3 class="text-sm font-semibold">Belum ada Daftar Harga khusus</h3>
          <p class="text-xs text-muted-foreground max-w-md mx-auto">
            Saat ini semua channel menggunakan Harga Standar Produk. Buat Daftar Harga seperti <strong>GoFood (+20%)</strong> atau <strong>ShopeeFood (+25%)</strong> untuk membedakan harga jual antar channel.
          </p>
        </div>
        <Button v-if="can('product.create')" type="button" size="sm" class="gap-1.5" @click="openCreate">
          <Plus class="w-4 h-4" />
          Buat Daftar Harga Pertama
        </Button>
      </CardContent>
    </Card>

    <template v-else>
      <div class="flex items-center justify-between text-xs text-muted-foreground">
        <span>Total {{ items.length }} daftar harga ({{ activeCount }} aktif)</span>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card
          v-for="item in items"
          :key="item.id"
          class="rounded-2xl border-border/80 shadow-xs transition-all"
          :class="!item.is_active ? 'opacity-65 bg-muted/20' : ''"
        >
          <CardContent class="p-4 space-y-3">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0 space-y-1">
                <div class="flex flex-wrap items-center gap-1.5">
                  <h3 class="text-sm font-semibold text-foreground truncate">{{ item.name }}</h3>
                  <Badge v-if="item.code" variant="outline" class="text-[10px] font-mono">
                    {{ item.code }}
                  </Badge>
                  <Badge v-if="item.is_default" variant="default" class="text-[10px]">
                    Default
                  </Badge>
                  <Badge v-if="!item.is_active" variant="secondary" class="text-[10px]">
                    Nonaktif
                  </Badge>
                </div>
                <p v-if="item.description" class="text-xs text-muted-foreground line-clamp-2">
                  {{ item.description }}
                </p>
              </div>

              <div class="flex items-center gap-1 shrink-0">
                <Button
                  v-if="can('product.update')"
                  type="button"
                  variant="ghost"
                  size="icon"
                  class="h-8 w-8"
                  title="Edit Daftar Harga"
                  @click="openEdit(item)"
                >
                  <Pencil class="w-3.5 h-3.5" />
                </Button>
                <Button
                  v-if="can('product.delete') && item.is_active"
                  type="button"
                  variant="ghost"
                  size="icon"
                  class="h-8 w-8 text-muted-foreground hover:text-destructive"
                  title="Nonaktifkan Daftar Harga"
                  :disabled="busyId === item.id"
                  @click="handleDeactivate(item)"
                >
                  <Ban class="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2 pt-1 border-t border-border/60">
              <Badge
                :variant="item.default_markup_percent ? 'default' : 'secondary'"
                class="text-[11px] gap-1"
                :class="
                  item.default_markup_percent && item.default_markup_percent > 0
                    ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/20'
                    : item.default_markup_percent && item.default_markup_percent < 0
                      ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20'
                      : ''
                "
              >
                <Percent class="w-3 h-3" />
                {{ formatMarkupLabel(item.default_markup_percent) }}
              </Badge>

              <Badge
                v-if="formatRoundingLabel(item)"
                variant="outline"
                class="text-[11px] font-medium tabular-nums"
              >
                {{ formatRoundingLabel(item) }}
              </Badge>

              <Badge variant="outline" class="text-[11px] text-muted-foreground">
                {{ item.active_prices_count ?? 0 }} override harga produk
              </Badge>

              <Button
                v-if="item.is_active"
                type="button"
                variant="outline"
                size="sm"
                class="h-7 px-2.5 text-[11px] gap-1.5 ml-auto"
                @click="openPriceMatrix(item)"
              >
                <SlidersHorizontal class="w-3 h-3" />
                Atur Harga Produk
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </template>

    <PriceListFormDialog
      v-model:open="dialogOpen"
      :editing="editingItem"
      @saved="handleSaved"
    />

    <PriceListItemsDialog
      v-model:open="itemsDialogOpen"
      :price-list="activeMatrixPriceList"
      @saved="handleSaved"
    />

    <ExcelImportDialog
      v-model:open="importDialogOpen"
      title="Update Harga Massal Ringan (Excel)"
      description="Perbarui HPP (cost), harga standar (default_price), atau aturan harga khusus (Price List / Cabang / Grosir) sekaligus dalam satu file .xlsx ringkas tanpa mengubah master produk."
      template-url="/price-lists/import/template"
      template-filename="template-update-harga-massal.xlsx"
      export-url="/price-lists/import/export"
      export-filename="export-harga-massal.xlsx"
      preview-url="/price-lists/import/preview"
      import-url="/price-lists/import"
      :summary-fields="priceSummaryFields"
      @imported="loadData"
    />
  </main>
</template>
