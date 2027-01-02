<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { cn } from '@/lib/utils'
import { toast } from 'vue-sonner'
import { normalizeError } from '@/lib/errors'
import { useCan } from '@/core/composables/useCan'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@/components/ui/input-group'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  BookOpenText,
  Pencil,
  Plus,
  RefreshCw,
  Search,
} from '@lucide/vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Download04Icon, Upload04Icon } from '@hugeicons/core-free-icons'
import type { ProductVariantRecipeSummary } from '@/core/types/product.types'
import ExcelImportDialog from '@/components/excel-import/ExcelImportDialog.vue'
import { excelImportService } from '@/components/excel-import/excel-import.service'
import type { ExcelImportModeOption, ExcelImportSummaryField } from '@/components/excel-import/excel-import.types'
import { recipeService } from '../../services/recipe.service'
import RecipeEditorDialog from './RecipeEditorDialog.vue'

const { can } = useCan()

const rows = ref<ProductVariantRecipeSummary[]>([])
const loading = ref(true)
const failedFetch = ref(false)
const search = ref('')
// Default: hanya tampilkan menu yang sudah memiliki resep (produk retail beli-jual tidak mengotori daftar)
const hasRecipeFilter = ref<'yes' | 'all' | 'no'>('yes')
const page = ref(1)
const meta = ref({ current_page: 1, per_page: 20, total: 0, last_page: 1 })

const editorOpen = ref(false)
const activeVariant = ref<ProductVariantRecipeSummary | null>(null)
const importDialogOpen = ref(false)
const exportingExcel = ref(false)

const recipeImportModes: ExcelImportModeOption[] = [
  {
    value: 'upsert',
    label: 'Tambah & Perbarui Resep (Upsert)',
    description: 'Membuat resep baru dan mengganti daftar takaran bahan untuk menu yang ada di file Excel.',
  },
  {
    value: 'create_only',
    label: 'Hanya Resep Baru',
    description: 'Menolak baris jika SKU menu sudah memiliki resep aktif agar resep lama tidak tertimpa.',
  },
]

const recipeSummaryFields: ExcelImportSummaryField[] = [
  { key: 'total_recipes', label: 'Menu Beresep' },
  { key: 'new_records', label: 'Resep Baru' },
  { key: 'updated_records', label: 'Diperbarui' },
  { key: 'valid_items', label: 'Baris Bahan' },
]

async function handleExportExcel() {
  exportingExcel.value = true
  try {
    await excelImportService.downloadExcel('/recipes/import/export', 'export-resep-bom.xlsx')
    toast.success('File export resep & BOM (.xlsx) berhasil diunduh.')
  } catch (err) {
    toast.error(normalizeError(err).message || 'Gagal mengunduh export resep.')
  } finally {
    exportingExcel.value = false
  }
}

let searchTimer: ReturnType<typeof setTimeout> | null = null

function formatRupiah(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Math.round(value || 0))
}

async function fetchRecipes() {
  loading.value = true
  failedFetch.value = false
  try {
    const res = await recipeService.list({
      search: search.value.trim() || undefined,
      has_recipe: hasRecipeFilter.value,
      per_page: 20,
      page: page.value,
    })
    rows.value = res.data
    meta.value = res.meta
  } catch (err) {
    failedFetch.value = true
    toast.error(normalizeError(err).message || 'Gagal memuat daftar resep.')
  } finally {
    loading.value = false
  }
}

watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    void fetchRecipes()
  }, 300)
})

function handleFilterTabChange(val: string | number) {
  const next = String(val)
  if (next === 'yes' || next === 'all' || next === 'no') {
    hasRecipeFilter.value = next
    page.value = 1
    void fetchRecipes()
  }
}

function openCreateRecipe() {
  activeVariant.value = null
  editorOpen.value = true
}

function openEditRecipe(row: ProductVariantRecipeSummary) {
  activeVariant.value = row
  editorOpen.value = true
}

function handleRecipeSaved(updated: ProductVariantRecipeSummary) {
  const idx = rows.value.findIndex((r) => r.product_variant_id === updated.product_variant_id)
  if (idx >= 0) {
    rows.value[idx] = updated
  } else {
    void fetchRecipes()
  }
}

function handleRecipeDeleted(variantId: number) {
  if (hasRecipeFilter.value === 'yes') {
    rows.value = rows.value.filter((r) => r.product_variant_id !== variantId)
    meta.value.total = Math.max(0, meta.value.total - 1)
    return
  }
  const target = rows.value.find((r) => r.product_variant_id === variantId)
  if (target) {
    target.has_recipe = false
    target.recipe_id = null
    target.ingredient_count = 0
    target.estimated_food_cost = 0
    target.food_cost_percent = 0
    target.estimated_margin = 0
    target.margin_percent = 0
    target.items = []
  }
}

onMounted(() => {
  void fetchRecipes()
})
</script>

<template>
  <main class="flex flex-col gap-6">
    <!-- Header -->
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div class="flex items-start gap-3">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <BookOpenText class="size-5" aria-hidden="true" />
        </div>
        <div class="flex flex-col gap-1">
          <h1 class="text-2xl font-semibold tracking-tight">Resep & BOM</h1>
          <p class="text-sm text-muted-foreground">
            Kelola resep khusus untuk menu olahan yang memotong stok bahan baku otomatis (produk retail beli-jual tidak wajib memiliki resep).
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2 shrink-0">
        <Button variant="outline" size="sm" :disabled="loading" @click="fetchRecipes">
          <RefreshCw :class="cn(loading && 'animate-spin')" data-icon="inline-start" />
          <span>Refresh</span>
        </Button>
        <Button
          v-if="can('product.view') || can('product.update')"
          variant="outline"
          size="sm"
          :disabled="exportingExcel"
          @click="handleExportExcel"
        >
          <HugeiconsIcon :icon="Download04Icon" class="size-4" data-icon="inline-start" />
          <span>{{ exportingExcel ? 'Mengunduh...' : 'Export Excel' }}</span>
        </Button>
        <Button
          v-if="can('product.update')"
          variant="outline"
          size="sm"
          @click="importDialogOpen = true"
        >
          <HugeiconsIcon :icon="Upload04Icon" class="size-4" data-icon="inline-start" />
          <span>Import Excel</span>
        </Button>
        <Button v-if="can('product.update')" size="sm" @click="openCreateRecipe">
          <Plus data-icon="inline-start" />
          <span>Buat Resep Baru</span>
        </Button>
      </div>
    </header>

    <!-- Toolbar -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <Tabs :model-value="hasRecipeFilter" @update:model-value="handleFilterTabChange">
        <TabsList class="h-8">
          <TabsTrigger value="yes" class="text-xs">Menu Beresep</TabsTrigger>
          <TabsTrigger value="no" class="text-xs">Belum Beresep</TabsTrigger>
          <TabsTrigger value="all" class="text-xs">Semua Menu</TabsTrigger>
        </TabsList>
      </Tabs>

      <InputGroup class="w-full sm:w-72">
        <InputGroupAddon align="inline-start">
          <Search class="size-3.5" />
        </InputGroupAddon>
        <InputGroupInput
          :model-value="search"
          placeholder="Cari nama menu, varian, atau SKU..."
          class="text-xs"
          @update:model-value="(val: string | number) => (search = String(val ?? ''))"
        />
      </InputGroup>
    </div>

    <!-- Error State -->
    <div v-if="failedFetch" class="rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-sm">
      <p class="font-medium">Daftar resep gagal dimuat.</p>
      <p class="mt-1 text-muted-foreground">Periksa koneksi atau hak akses, lalu coba lagi.</p>
      <Button class="mt-3" variant="outline" size="sm" @click="fetchRecipes">Coba lagi</Button>
    </div>

    <!-- Table -->
    <div v-else class="rounded-xl border bg-card overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Menu & Varian</TableHead>
            <TableHead class="text-center">Bahan</TableHead>
            <TableHead class="text-center">Est. Porsi</TableHead>
            <TableHead class="text-right">Harga Jual</TableHead>
            <TableHead class="text-right">Estimasi HPP</TableHead>
            <TableHead class="text-center">Food Cost</TableHead>
            <TableHead class="text-right">Margin</TableHead>
            <TableHead class="text-right">Aksi</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <template v-if="loading">
            <TableRow v-for="n in 5" :key="n">
              <TableCell v-for="c in 8" :key="c">
                <Skeleton class="h-4 w-full" />
              </TableCell>
            </TableRow>
          </template>

          <TableRow v-else-if="rows.length === 0">
            <TableCell colspan="8" class="py-12 text-center">
              <div class="flex flex-col items-center gap-2 max-w-sm mx-auto">
                <div class="size-10 rounded-full bg-muted flex items-center justify-center">
                  <BookOpenText class="size-5 text-muted-foreground" />
                </div>
                <p class="text-sm font-medium text-foreground">
                  {{ hasRecipeFilter === 'yes' ? 'Belum ada menu yang memiliki resep' : 'Tidak ada menu yang cocok' }}
                </p>
                <p class="text-xs text-muted-foreground">
                  {{
                    hasRecipeFilter === 'yes'
                      ? 'Buat resep hanya untuk menu olahan yang perlu memotong stok bahan baku otomatis.'
                      : 'Coba ubah kata kunci pencarian atau filter tab di atas.'
                  }}
                </p>
                <Button
                  v-if="hasRecipeFilter === 'yes' && can('product.update')"
                  size="sm"
                  class="mt-1"
                  @click="openCreateRecipe"
                >
                  <Plus data-icon="inline-start" />
                  <span>Buat Resep Pertama</span>
                </Button>
              </div>
            </TableCell>
          </TableRow>

          <TableRow v-for="row in rows" v-else :key="row.product_variant_id">
            <TableCell>
              <div class="flex flex-col">
                <span class="font-medium text-foreground">
                  {{ row.product_name }}
                  <span v-if="row.variant_name" class="font-normal text-muted-foreground">
                    — {{ row.variant_name }}
                  </span>
                </span>
                <span v-if="row.sku" class="text-xs text-muted-foreground tabular-nums">{{ row.sku }}</span>
              </div>
            </TableCell>

            <TableCell class="text-center tabular-nums">
              <Badge v-if="row.has_recipe" variant="secondary">
                {{ row.ingredient_count }} bahan
              </Badge>
              <Badge v-else variant="outline" class="text-muted-foreground">
                Belum diatur
              </Badge>
            </TableCell>

            <TableCell class="text-center tabular-nums">
              <Badge
                v-if="row.has_recipe && row.estimated_available_portions !== null && row.estimated_available_portions !== undefined"
                variant="outline"
                :class="
                  cn(
                    row.estimated_available_portions > 5
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                      : row.estimated_available_portions > 0
                        ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400'
                        : 'border-destructive/30 bg-destructive/10 text-destructive',
                  )
                "
                title="Estimasi porsi yang dapat dibuat berdasarkan total stok bahan baku aktif"
              >
                {{ row.estimated_available_portions > 0 ? `${row.estimated_available_portions} ${row.unit_name}` : 'Habis (0)' }}
              </Badge>
              <span v-else class="text-muted-foreground">—</span>
            </TableCell>

            <TableCell class="text-right font-medium tabular-nums">
              {{ formatRupiah(row.selling_price) }}
            </TableCell>

            <TableCell class="text-right tabular-nums">
              <span v-if="row.has_recipe" class="font-medium">{{ formatRupiah(row.estimated_food_cost) }}</span>
              <span v-else class="text-muted-foreground">—</span>
            </TableCell>

            <TableCell class="text-center tabular-nums">
              <Badge
                v-if="row.has_recipe"
                variant="outline"
                :class="
                  cn(
                    row.food_cost_percent <= 35
                      ? 'border-success/40 bg-success/10 text-success'
                      : row.food_cost_percent <= 50
                        ? 'border-warning/40 bg-warning/10 text-warning'
                        : 'border-destructive/40 bg-destructive/10 text-destructive',
                  )
                "
              >
                {{ row.food_cost_percent }}%
              </Badge>
              <span v-else class="text-muted-foreground">—</span>
            </TableCell>

            <TableCell class="text-right tabular-nums">
              <span
                v-if="row.has_recipe"
                :class="cn('font-medium', row.estimated_margin >= 0 ? 'text-success' : 'text-destructive')"
              >
                {{ formatRupiah(row.estimated_margin) }}
              </span>
              <span v-else class="text-muted-foreground">—</span>
            </TableCell>

            <TableCell class="text-right">
              <Button
                v-if="can('product.update')"
                :variant="row.has_recipe ? 'outline' : 'default'"
                size="xs"
                @click="openEditRecipe(row)"
              >
                <Pencil v-if="row.has_recipe" data-icon="inline-start" />
                <Plus v-else data-icon="inline-start" />
                <span>{{ row.has_recipe ? 'Edit Resep' : 'Atur Resep' }}</span>
              </Button>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>

    <!-- Pagination -->
    <div v-if="meta.last_page > 1" class="flex items-center justify-between text-xs text-muted-foreground">
      <span class="tabular-nums">Halaman {{ meta.current_page }} dari {{ meta.last_page }} ({{ meta.total }} menu)</span>
      <div class="flex items-center gap-2">
        <Button
          variant="outline"
          size="xs"
          :disabled="page <= 1 || loading"
          @click="page--; fetchRecipes()"
        >
          Sebelumnya
        </Button>
        <Button
          variant="outline"
          size="xs"
          :disabled="page >= meta.last_page || loading"
          @click="page++; fetchRecipes()"
        >
          Berikutnya
        </Button>
      </div>
    </div>

    <RecipeEditorDialog
      v-model:open="editorOpen"
      :variant="activeVariant"
      @saved="handleRecipeSaved"
      @deleted="handleRecipeDeleted"
    />

    <ExcelImportDialog
      v-model:open="importDialogOpen"
      title="Import Resep & BOM (Excel)"
      description="Unggah daftar takaran bahan baku per menu F&B dalam format .xlsx. Sistem memvalidasi SKU menu, satuan bahan, dan mendeteksi siklus BOM sebelum menyimpan."
      template-url="/recipes/import/template"
      template-filename="template-resep-bom.xlsx"
      export-url="/recipes/import/export"
      export-filename="export-resep-bom.xlsx"
      preview-url="/recipes/import/preview"
      import-url="/recipes/import"
      :modes="recipeImportModes"
      :summary-fields="recipeSummaryFields"
      @imported="fetchRecipes"
    />
  </main>
</template>
