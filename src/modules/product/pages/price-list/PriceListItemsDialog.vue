<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
  Tag,
  X,
} from '@lucide/vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Download04Icon } from '@hugeicons/core-free-icons'
import { useCan } from '@/core/composables/useCan'
import { normalizeError } from '@/lib/errors'
import { excelImportService } from '@/components/excel-import/excel-import.service'
import {
  priceListService,
  type PriceList,
  type PriceListMatrixItem,
} from '../../services/price-list.service'

const props = defineProps<{
  open: boolean
  priceList: PriceList | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  saved: []
}>()

const { can } = useCan()
const canUpdate = computed(() => can('product.update'))

const loading = ref(false)
const saving = ref(false)
const exportingScoped = ref(false)
const items = ref<PriceListMatrixItem[]>([])
const meta = ref({ current_page: 1, per_page: 25, total: 0, last_page: 1 })
const searchQuery = ref('')
const onlyOverridden = ref(false)

// Track draft edits keyed by product_variant_unit_id (string representation; '' = clear override)
const draftValues = ref<Record<number, string>>({})
const originalValues = ref<Record<number, string>>({})

let searchTimer: ReturnType<typeof setTimeout> | null = null

const dirtyEntries = computed(() => {
  const result: Array<{ product_variant_unit_id: number; override_price: number | null }> = []
  for (const [idStr, draftRaw] of Object.entries(draftValues.value)) {
    const id = Number(idStr)
    const orig = originalValues.value[id] ?? ''
    const cleanDraft = String(draftRaw ?? '').trim()
    if (cleanDraft === orig) continue

    if (cleanDraft === '') {
      result.push({ product_variant_unit_id: id, override_price: null })
    } else {
      const num = Number(cleanDraft)
      if (!Number.isNaN(num) && num >= 0) {
        result.push({ product_variant_unit_id: id, override_price: num })
      }
    }
  }
  return result
})

const dirtyCount = computed(() => dirtyEntries.value.length)

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(amount || 0))
}

function getEffectivePrice(row: PriceListMatrixItem): { price: number; isOverride: boolean } {
  const raw = String(draftValues.value[row.product_variant_unit_id] ?? '').trim()
  if (raw !== '') {
    const num = Number(raw)
    if (!Number.isNaN(num) && num >= 0) {
      return { price: num, isOverride: true }
    }
  }
  return { price: row.auto_price, isOverride: false }
}

function isRowDirty(unitId: number): boolean {
  const draft = String(draftValues.value[unitId] ?? '').trim()
  const orig = originalValues.value[unitId] ?? ''
  return draft !== orig
}

async function loadItems(page = 1) {
  if (!props.priceList) return
  loading.value = true
  try {
    const res = await priceListService.listItems(props.priceList.id, {
      search: searchQuery.value.trim() || undefined,
      only_overridden: onlyOverridden.value || undefined,
      page,
      per_page: 25,
    })
    items.value = res.data
    meta.value = res.meta

    // Sync originalValues for loaded rows while preserving unsaved drafts on other pages
    const nextOrig = { ...originalValues.value }
    const nextDraft = { ...draftValues.value }
    for (const row of res.data) {
      const strVal = row.override_price !== null ? String(row.override_price) : ''
      nextOrig[row.product_variant_unit_id] = strVal
      if (!(row.product_variant_unit_id in nextDraft)) {
        nextDraft[row.product_variant_unit_id] = strVal
      }
    }
    originalValues.value = nextOrig
    draftValues.value = nextDraft
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    loading.value = false
  }
}

function resetDrafts() {
  draftValues.value = { ...originalValues.value }
}

async function handleExportScoped() {
  if (!props.priceList) return
  exportingScoped.value = true
  try {
    const slug = (props.priceList.code || `pricelist-${props.priceList.id}`).toLowerCase()
    await excelImportService.downloadExcel(
      `/price-lists/import/export?price_list_id=${props.priceList.id}`,
      `export-harga-${slug}.xlsx`,
    )
    toast.success(`File Excel untuk "${props.priceList.name}" berhasil diunduh.`)
  } catch (err) {
    toast.error(normalizeError(err).message || 'Gagal mengunduh file Excel daftar harga.')
  } finally {
    exportingScoped.value = false
  }
}

async function handleSave() {
  if (!props.priceList || dirtyEntries.value.length === 0) return
  saving.value = true
  try {
    const res = await priceListService.bulkUpsertItems(props.priceList.id, dirtyEntries.value)
    toast.success(
      `Berhasil menyimpan (${res.updated} override disimpan${res.cleared > 0 ? `, ${res.cleared} dikembalikan ke otomatis` : ''}).`,
    )
    // Reset local caches and reload current page
    draftValues.value = {}
    originalValues.value = {}
    await loadItems(meta.value.current_page)
    emit('saved')
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    saving.value = false
  }
}

watch(
  () => [props.open, props.priceList?.id] as const,
  ([open, id]) => {
    if (!open || !id) return
    searchQuery.value = ''
    onlyOverridden.value = false
    draftValues.value = {}
    originalValues.value = {}
    void loadItems(1)
  },
)

watch(searchQuery, () => {
  if (!props.open) return
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    void loadItems(1)
  }, 300)
})

watch(onlyOverridden, () => {
  if (!props.open) return
  void loadItems(1)
})
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-4xl max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden">
      <!-- Header -->
      <DialogHeader class="px-6 py-4 pr-10 border-b bg-muted/20 shrink-0">
        <div class="flex flex-wrap items-center justify-between gap-2 pr-6">
          <div>
            <DialogTitle class="flex items-center gap-2 text-base">
              <Tag class="w-4 h-4 text-primary" />
              <span>Atur Harga Produk — {{ priceList?.name }}</span>
            </DialogTitle>
            <DialogDescription class="text-xs mt-0.5">
              Kosongkan kolom <strong>Override Manual</strong> agar produk mengikuti harga otomatis
              <template v-if="priceList?.default_markup_percent">
                (<strong>{{ priceList.default_markup_percent > 0 ? `+${priceList.default_markup_percent}%` : `${priceList.default_markup_percent}%` }}</strong><template v-if="priceList.rounding_unit"> · bulat Rp {{ priceList.rounding_unit.toLocaleString('id-ID') }}</template>)
              </template>.
              Isi nominal untuk menetapkan harga bulat khusus (min. 1 pcs).
            </DialogDescription>
          </div>
          <Button
            v-if="priceList"
            type="button"
            variant="outline"
            size="sm"
            class="h-8 text-xs gap-1.5 shrink-0"
            :disabled="exportingScoped"
            @click="handleExportScoped"
          >
            <HugeiconsIcon :icon="Download04Icon" class="size-3.5" />
            {{ exportingScoped ? 'Mengunduh...' : 'Export Excel' }}
          </Button>
        </div>
      </DialogHeader>

      <!-- Filter Bar -->
      <div class="px-6 py-3 border-b bg-background flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div class="relative flex-1 min-w-[220px]">
          <Search class="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            v-model="searchQuery"
            placeholder="Cari nama produk, varian, atau SKU..."
            class="h-8.5 pl-8.5 pr-8 text-xs"
          />
          <button
            v-if="searchQuery"
            type="button"
            class="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            @click="searchQuery = ''"
          >
            <X class="w-3.5 h-3.5" />
          </button>
        </div>

        <div class="flex items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            :variant="!onlyOverridden ? 'default' : 'outline'"
            class="h-8 text-xs px-3"
            @click="onlyOverridden = false"
          >
            Semua Produk
          </Button>
          <Button
            type="button"
            size="sm"
            :variant="onlyOverridden ? 'default' : 'outline'"
            class="h-8 text-xs px-3 gap-1.5"
            @click="onlyOverridden = true"
          >
            <SlidersHorizontal class="w-3 h-3" />
            Hanya Override
          </Button>
        </div>
      </div>

      <!-- Matrix Table -->
      <div class="flex-1 overflow-y-auto min-h-[280px]">
        <div v-if="loading" class="p-6 space-y-2.5">
          <Skeleton v-for="i in 6" :key="i" class="h-11 rounded-lg" />
        </div>

        <div
          v-else-if="items.length === 0"
          class="py-16 px-6 text-center text-xs text-muted-foreground"
        >
          {{ onlyOverridden ? 'Belum ada produk yang memiliki override manual di daftar harga ini.' : 'Tidak ada produk yang cocok dengan pencarian.' }}
        </div>

        <table v-else class="w-full text-xs">
          <thead class="sticky top-0 z-10 bg-muted/60 backdrop-blur-xs border-b text-[11px] uppercase tracking-wider text-muted-foreground">
            <tr>
              <th class="text-left font-semibold px-6 py-2.5">Produk &amp; Satuan</th>
              <th class="text-right font-semibold px-3 py-2.5 w-28">Harga Dasar</th>
              <th class="text-right font-semibold px-3 py-2.5 w-32">Otomatis</th>
              <th class="text-left font-semibold px-3 py-2.5 w-44">Override Manual (min. 1)</th>
              <th class="text-right font-semibold px-6 py-2.5 w-36">Harga Efektif</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border/60">
            <tr
              v-for="row in items"
              :key="row.product_variant_unit_id"
              class="transition-colors hover:bg-muted/20"
              :class="isRowDirty(row.product_variant_unit_id) ? 'bg-primary/4' : ''"
            >
              <td class="px-6 py-2.5">
                <div class="font-semibold text-foreground leading-snug">
                  {{ row.product_name }}
                  <span v-if="row.variant_name" class="font-normal text-muted-foreground">
                    · {{ row.variant_name }}
                  </span>
                </div>
                <div class="flex items-center gap-1.5 text-[11px] text-muted-foreground mt-0.5">
                  <span v-if="row.sku" class="font-mono">{{ row.sku }}</span>
                  <span v-if="row.sku">·</span>
                  <span>{{ row.unit_name }}</span>
                </div>
              </td>

              <td class="px-3 py-2.5 text-right tabular-nums text-muted-foreground">
                {{ formatRupiah(row.default_price) }}
              </td>

              <td class="px-3 py-2.5 text-right tabular-nums font-medium text-foreground/80">
                {{ formatRupiah(row.auto_price) }}
              </td>

              <td class="px-3 py-2.5">
                <div class="relative flex items-center">
                  <span class="absolute left-2.5 text-[11px] text-muted-foreground pointer-events-none">Rp</span>
                  <Input
                    :model-value="draftValues[row.product_variant_unit_id] ?? ''"
                    type="number"
                    min="0"
                    step="100"
                    :disabled="!canUpdate || saving"
                    placeholder="Ikut otomatis"
                    class="h-8 pl-8 pr-7 text-xs tabular-nums bg-background"
                    :class="
                      isRowDirty(row.product_variant_unit_id)
                        ? 'border-primary ring-1 ring-primary/25'
                        : ''
                    "
                    @update:model-value="(val) => { draftValues[row.product_variant_unit_id] = String(val ?? '') }"
                  />
                  <button
                    v-if="canUpdate && String(draftValues[row.product_variant_unit_id] ?? '').trim() !== ''"
                    type="button"
                    class="absolute right-2 text-muted-foreground hover:text-destructive"
                    title="Hapus override (kembali ke otomatis)"
                    @click="draftValues[row.product_variant_unit_id] = ''"
                  >
                    <X class="w-3.5 h-3.5" />
                  </button>
                </div>
              </td>

              <td class="px-6 py-2.5 text-right">
                <div class="font-bold tabular-nums text-foreground">
                  {{ formatRupiah(getEffectivePrice(row).price) }}
                </div>
                <Badge
                  :variant="getEffectivePrice(row).isOverride ? 'default' : 'secondary'"
                  class="text-[9px] px-1.5 py-0 h-4 mt-0.5"
                >
                  {{ getEffectivePrice(row).isOverride ? 'Override' : 'Otomatis' }}
                </Badge>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Clean Full-Bleed Footer -->
      <div class="px-6 py-3.5 border-t bg-muted/25 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
        <!-- Pagination -->
        <div class="flex items-center gap-2 text-xs text-muted-foreground">
          <span class="tabular-nums">{{ meta.total }} item</span>
          <span>·</span>
          <div class="flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="icon"
              class="h-7.5 w-7.5 bg-background"
              :disabled="loading || meta.current_page <= 1"
              @click="loadItems(meta.current_page - 1)"
            >
              <ChevronLeft class="w-3.5 h-3.5" />
            </Button>
            <span class="px-2 tabular-nums">Hal {{ meta.current_page }} / {{ meta.last_page }}</span>
            <Button
              type="button"
              variant="outline"
              size="icon"
              class="h-7.5 w-7.5 bg-background"
              :disabled="loading || meta.current_page >= meta.last_page"
              @click="loadItems(meta.current_page + 1)"
            >
              <ChevronRight class="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        <!-- Actions -->
        <div class="flex items-center gap-2 justify-end">
          <Button
            v-if="dirtyCount > 0"
            type="button"
            variant="ghost"
            size="sm"
            class="h-8.5 text-xs gap-1.5"
            :disabled="saving"
            @click="resetDrafts"
          >
            <RotateCcw class="w-3.5 h-3.5" />
            Batal Ubah ({{ dirtyCount }})
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            class="h-8.5 px-4 text-xs bg-background"
            :disabled="saving"
            @click="emit('update:open', false)"
          >
            Tutup
          </Button>
          <Button
            v-if="canUpdate"
            type="button"
            size="sm"
            class="h-8.5 px-4 text-xs gap-1.5"
            :disabled="saving || dirtyCount === 0"
            @click="handleSave"
          >
            <Save class="w-3.5 h-3.5" />
            {{ saving ? 'Menyimpan...' : `Simpan Perubahan${dirtyCount > 0 ? ` (${dirtyCount})` : ''}` }}
          </Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
