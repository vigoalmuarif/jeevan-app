<script setup lang="ts">
import { computed, ref } from 'vue'
import { Button } from '@/components/ui/button'
import PoweredByJeevan from '@/components/PoweredByJeevan.vue'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Ban,
  Barcode,
  Check,
  LayoutGrid,
  List,
  Package,
  Plus,
  RefreshCw,
  Search,
  X,
} from '@lucide/vue'
import type { PosCatalogItem, PosCategoryOption } from '../../../types/sales.types'
import { formatRupiah } from '../../../utils/format'

const props = defineProps<{
  searchQuery: string
  categories: PosCategoryOption[]
  selectedCategoryId: number | null
  onlyInStock: boolean
  catalog: PosCatalogItem[]
  catalogMeta: { current_page: number; per_page: number; total: number; last_page: number }
  catalogViewMode: 'grid' | 'list'
  loadingOptions: boolean
  loadingCatalog: boolean
  loadingMoreCatalog: boolean
  repricingPrices?: boolean
  cartQtyByVariant: Map<number, number>
}>()

const emit = defineEmits<{
  (e: 'update:searchQuery', value: string): void
  (e: 'update:selectedCategoryId', value: number | null): void
  (e: 'update:onlyInStock', value: boolean): void
  (e: 'update:catalogViewMode', value: 'grid' | 'list'): void
  (e: 'search-enter'): void
  (e: 'clear-search'): void
  (e: 'refresh'): void
  (e: 'load-more'): void
  (e: 'reset-filters'): void
  (e: 'add-to-cart', item: PosCatalogItem): void
  (e: 'open-quick-86'): void
}>()

const soldOutCount = computed(() => props.catalog.filter((item) => item.is_sold_out).length)

const displayedCatalog = computed(() =>
  props.onlyInStock
    ? props.catalog.filter((item) => {
        if (item.is_sold_out) return false
        const eff = getEffectiveStock(item)
        return eff === null || eff > 0
      })
    : props.catalog,
)

const searchWrapperRef = ref<HTMLElement | null>(null)

const PRODUCT_PLACEHOLDER_TONES = [
  'bg-slate-100 text-slate-600 dark:bg-slate-800/80 dark:text-slate-300',
  'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300',
  'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300',
  'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
  'bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300',
  'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300',
] as const

function getProductInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return 'PR'
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase()
  return `${words[0]?.[0] ?? ''}${words[1]?.[0] ?? ''}`.toUpperCase()
}

function getProductPlaceholderTone(id: number): string {
  return PRODUCT_PLACEHOLDER_TONES[Math.abs(id) % PRODUCT_PLACEHOLDER_TONES.length]!
}

function getEffectiveStock(item: PosCatalogItem): number | null {
  if (item.bundle) {
    if (item.bundle.bundle_type === 'fixed' && item.available_stock !== null && item.available_stock !== undefined) {
      return item.available_stock
    }
    return null
  }
  if (item.has_recipe && item.available_stock !== null && item.available_stock !== undefined) {
    return item.available_stock
  }
  if (!item.track_stock) return null
  return item.on_hand_stock
}

function getStockStatus(item: PosCatalogItem): 'sold_out' | 'untracked' | 'out' | 'low' | 'ok' {
  if (item.is_sold_out) return 'sold_out'
  const eff = getEffectiveStock(item)
  if (eff === null) return 'untracked'
  if (eff <= 0) return 'out'
  if (eff <= 5) return 'low'
  return 'ok'
}

function focusSearch() {
  const inputEl = searchWrapperRef.value?.querySelector('input')
  if (inputEl) {
    inputEl.focus()
    inputEl.select()
  }
}

defineExpose({ focusSearch })
</script>

<template>
  <div class="flex-1 flex flex-col gap-3 p-4 min-w-0 min-h-0 overflow-hidden">
    <!-- Search & Barcode Bar -->
    <div class="flex items-center gap-2 shrink-0">
      <div ref="searchWrapperRef" class="relative flex-1">
        <Search class="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          :model-value="searchQuery"
          class="pl-9 pr-24 h-10 text-sm bg-card"
          title="Fokus pencarian (F2)"
          placeholder="Cari nama produk, SKU, atau scan barcode lalu Enter..."
          @update:model-value="(val) => emit('update:searchQuery', String(val ?? ''))"
          @keyup.enter="emit('search-enter')"
        />
        <div class="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
          <button
            v-if="searchQuery"
            type="button"
            class="p-0.5 rounded hover:bg-muted text-muted-foreground"
            title="Bersihkan pencarian"
            @click="emit('clear-search')"
          >
            <X class="w-3.5 h-3.5" />
          </button>
          <Barcode class="w-4 h-4 text-muted-foreground/60" />
          <kbd class="hidden sm:inline-flex items-center rounded border bg-muted/80 px-1.5 py-0.5 text-[10px] font-sans font-medium text-muted-foreground">
            F2
          </kbd>
        </div>
      </div>
      <Button
        variant="outline"
        size="icon"
        class="h-10 w-10 shrink-0 bg-card"
        :disabled="loadingCatalog || loadingOptions"
        title="Muat ulang katalog"
        @click="emit('refresh')"
      >
        <RefreshCw class="w-4 h-4" :class="{ 'animate-spin': loadingCatalog || loadingOptions || repricingPrices }" />
      </Button>
      <div class="flex items-center rounded-md border bg-card p-0.5 h-10 shrink-0">
        <Button
          type="button"
          size="icon"
          :variant="catalogViewMode === 'grid' ? 'secondary' : 'ghost'"
          class="h-8 w-8"
          title="Tampilan Grid"
          @click="emit('update:catalogViewMode', 'grid')"
        >
          <LayoutGrid class="w-4 h-4" />
        </Button>
        <Button
          type="button"
          size="icon"
          :variant="catalogViewMode === 'list' ? 'secondary' : 'ghost'"
          class="h-8 w-8"
          title="Tampilan List Ringkas"
          @click="emit('update:catalogViewMode', 'list')"
        >
          <List class="w-4 h-4" />
        </Button>
      </div>
    </div>

    <!-- Category Chips & Quick Stock Filter -->
    <div class="flex items-center justify-between gap-2 shrink-0 min-w-0">
      <div class="flex items-center gap-1.5 overflow-x-auto pb-0.5 min-w-0 flex-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button
          type="button"
          class="px-3.5 py-1.5 rounded-full text-xs font-medium transition shrink-0 border"
          :class="
            selectedCategoryId === null
              ? 'bg-primary text-primary-foreground border-primary shadow-xs'
              : 'bg-card text-muted-foreground border-border hover:bg-muted/60 hover:text-foreground'
          "
          :disabled="loadingOptions"
          @click="emit('update:selectedCategoryId', null)"
        >
          Semua Produk
        </button>
        <template v-if="loadingOptions && categories.length === 0">
          <Skeleton
            v-for="(width, idx) in ['w-20', 'w-24', 'w-16', 'w-28', 'w-20', 'w-24']"
            :key="idx"
            class="h-7 rounded-full shrink-0"
            :class="width"
          />
        </template>
        <template v-else>
          <button
            v-for="cat in categories"
            :key="cat.id"
            type="button"
            class="px-3.5 py-1.5 rounded-full text-xs font-medium transition shrink-0 border"
            :class="
              selectedCategoryId === cat.id
                ? 'bg-primary text-primary-foreground border-primary shadow-xs'
                : 'bg-card text-muted-foreground border-border hover:bg-muted/60 hover:text-foreground'
            "
            @click="emit('update:selectedCategoryId', cat.id)"
          >
            {{ cat.name }}
          </button>
        </template>
      </div>

      <button
        type="button"
        class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition shrink-0 border"
        :class="
          onlyInStock
            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shadow-2xs'
            : 'border-border bg-card text-muted-foreground hover:bg-muted/60 hover:text-foreground'
        "
        title="Sembunyikan produk dengan stok habis"
        @click="emit('update:onlyInStock', !onlyInStock)"
      >
        <Check v-if="onlyInStock" class="w-3.5 h-3.5 shrink-0" />
        <span v-else class="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
        <span>Stok Tersedia</span>
      </button>

      <button
        type="button"
        class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition shrink-0 border"
        :class="
          soldOutCount > 0
            ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 shadow-2xs'
            : 'border-border bg-card text-muted-foreground hover:bg-muted/60 hover:text-foreground'
        "
        title="Quick 86 — Tandai menu habis hari ini"
        @click="emit('open-quick-86')"
      >
        <Ban class="w-3.5 h-3.5 shrink-0" />
        <span>86{{ soldOutCount > 0 ? ` (${soldOutCount})` : '' }}</span>
      </button>
    </div>

    <!-- Product Catalog (Grid or Structured List) -->
    <div class="flex-1 overflow-y-auto p-1 -m-1 pr-1.5">
      <!-- Structured Loading Skeleton (Grid & List) -->
      <template v-if="loadingCatalog || loadingOptions">
        <div
          v-if="catalogViewMode === 'grid'"
          class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3 pb-2"
        >
          <div
            v-for="n in 10"
            :key="n"
            class="rounded-xl border border-border/80 bg-card overflow-hidden flex flex-col shadow-2xs"
          >
            <Skeleton class="h-28 w-full rounded-none" />
            <div class="p-3 flex-1 flex flex-col justify-between gap-2.5">
              <div class="space-y-1.5">
                <Skeleton class="h-3.5 w-4/5" />
                <Skeleton class="h-3 w-1/2" />
              </div>
              <div class="flex items-baseline justify-between gap-2 pt-1">
                <Skeleton class="h-4 w-24" />
                <Skeleton class="h-3 w-10" />
              </div>
            </div>
          </div>
        </div>

        <div v-else class="rounded-xl border bg-card divide-y divide-border/60 overflow-hidden mb-2 shadow-2xs">
          <div class="hidden sm:grid sm:grid-cols-[1fr_112px_140px_44px] items-center gap-3 px-4 py-2.5 bg-muted/35 text-[11px] font-medium text-muted-foreground">
            <span>Produk</span>
            <span>Stok</span>
            <span class="text-right">Harga</span>
            <span />
          </div>
          <div
            v-for="n in 8"
            :key="n"
            class="grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_112px_140px_44px] items-center gap-3 px-4 py-3"
          >
            <div class="flex items-center gap-3 min-w-0">
              <Skeleton class="h-10 w-10 rounded-lg shrink-0" />
              <div class="space-y-1.5 flex-1 min-w-0">
                <Skeleton class="h-3.5 w-3/5 max-w-[220px]" />
                <Skeleton class="h-3 w-2/5 max-w-[140px]" />
              </div>
            </div>
            <div class="hidden sm:flex items-center">
              <Skeleton class="h-5 w-14 rounded-full" />
            </div>
            <div class="flex flex-col items-end gap-1">
              <Skeleton class="h-4 w-24" />
              <Skeleton class="h-3 w-10" />
            </div>
            <div class="hidden sm:flex justify-end">
              <Skeleton class="h-7 w-7 rounded-full" />
            </div>
          </div>
        </div>
      </template>

      <div
        v-else-if="displayedCatalog.length === 0"
        class="h-full min-h-[260px] flex flex-col items-center justify-center text-center gap-2 text-muted-foreground border border-dashed rounded-xl bg-card/50 p-6"
      >
        <div class="h-12 w-12 rounded-full bg-muted/70 flex items-center justify-center mb-1">
          <Package class="w-6 h-6 opacity-50" />
        </div>
        <p class="text-sm font-semibold text-foreground">Produk tidak ditemukan</p>
        <p class="text-xs max-w-xs leading-relaxed">
          {{
            onlyInStock && catalog.length > 0
              ? 'Semua produk pada filter ini sedang habis stok. Matikan filter "Stok Tersedia" untuk melihat seluruh produk.'
              : 'Pastikan produk sudah terdaftar pada cabang ini, berstatus aktif dan tersedia untuk dijual, atau coba ubah kata kunci pencarian.'
          }}
        </p>
        <Button
          v-if="searchQuery.trim() || selectedCategoryId !== null || onlyInStock"
          type="button"
          size="sm"
          variant="outline"
          class="mt-1 h-8 text-xs bg-background"
          @click="emit('reset-filters')"
        >
          Tampilkan Semua Produk
        </Button>
      </div>

      <!-- Structured 1-Column List View -->
      <div v-else-if="catalogViewMode === 'list'" class="rounded-xl border bg-card divide-y divide-border/60 overflow-hidden mb-2 shadow-2xs">
        <div class="hidden sm:grid sm:grid-cols-[1fr_112px_140px_44px] items-center gap-3 px-4 py-2.5 bg-muted/35 text-[11px] font-medium text-muted-foreground">
          <span>Produk</span>
          <span>Stok</span>
          <span class="text-right">Harga</span>
          <span />
        </div>

        <button
          v-for="item in displayedCatalog"
          :key="item.product_variant_id"
          type="button"
          class="group w-full text-left grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_112px_140px_44px] items-center gap-3 px-4 py-3 transition-colors border-l-2 active:bg-muted/70"
          :class="[
            cartQtyByVariant.has(item.product_variant_id)
              ? 'border-l-primary bg-primary/[0.04] hover:bg-primary/[0.08]'
              : 'border-l-transparent hover:bg-muted/45',
            getStockStatus(item) === 'out' ? 'opacity-70' : '',
          ]"
          @click="emit('add-to-cart', item)"
        >
          <div class="flex items-center gap-3 min-w-0">
            <div
              class="h-10 w-10 rounded-lg overflow-hidden shrink-0 flex items-center justify-center ring-1 ring-inset ring-border/60"
              :class="item.image_url ? 'bg-muted/30' : getProductPlaceholderTone(item.product_id)"
            >
              <img
                v-if="item.image_url"
                :src="item.image_url"
                :alt="item.product_name"
                class="h-full w-full object-cover"
              />
              <span v-else class="text-xs font-bold tracking-tight select-none">
                {{ getProductInitials(item.product_name) }}
              </span>
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5">
                <p class="font-semibold text-[13px] truncate text-foreground">
                  {{ item.product_name }}
                </p>
                <Badge
                  v-if="item.bundle"
                  variant="secondary"
                  class="h-4 px-1.5 text-[10px] font-semibold shrink-0 bg-primary/10 text-primary border-primary/20"
                >
                  {{ item.bundle.bundle_type === 'configurable' ? 'Combo' : 'Paket' }}
                </Badge>
                <Badge
                  v-if="item.units.length > 1"
                  variant="secondary"
                  class="hidden md:inline-flex h-4 px-1.5 text-[10px] font-medium shrink-0"
                >
                  {{ item.units.length }} satuan
                </Badge>
              </div>
              <p v-if="item.variant_name || item.sku" class="text-[11px] text-muted-foreground truncate mt-0.5">
                <span v-if="item.variant_name">{{ item.variant_name }}</span>
                <span v-if="item.variant_name && item.sku"> · </span>
                <span v-if="item.sku" class="tabular-nums">{{ item.sku }}</span>
              </p>
              <div class="flex sm:hidden items-center gap-1.5 mt-1">
                <span
                  v-if="getStockStatus(item) === 'ok'"
                  class="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400 tabular-nums"
                  :title="item.has_recipe ? 'Estimasi porsi tersedia dari stok bahan baku' : undefined"
                >
                  <span class="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  {{ item.has_recipe ? `Est. ${getEffectiveStock(item)}` : getEffectiveStock(item) }}
                </span>
                <span
                  v-else-if="getStockStatus(item) === 'low'"
                  class="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums"
                >
                  <span class="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  Sisa {{ getEffectiveStock(item) }}
                </span>
                <span
                  v-else-if="getStockStatus(item) === 'sold_out'"
                  class="inline-flex items-center rounded-md bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white"
                >
                  HABIS (86)
                </span>
                <span
                  v-else-if="getStockStatus(item) === 'out'"
                  class="inline-flex items-center rounded-md bg-destructive/15 px-1.5 py-0.5 text-[10px] font-semibold text-destructive"
                >
                  Habis
                </span>
                <span
                  v-if="cartQtyByVariant.has(item.product_variant_id)"
                  class="inline-flex items-center rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold text-primary-foreground tabular-nums"
                >
                  {{ cartQtyByVariant.get(item.product_variant_id) }}×
                </span>
              </div>
            </div>
          </div>

          <div class="hidden sm:flex items-center">
            <span
              v-if="getStockStatus(item) === 'ok'"
              class="inline-flex items-center gap-1.5 rounded-full bg-muted/70 px-2.5 py-0.5 text-[11px] font-medium text-foreground tabular-nums"
              :title="item.has_recipe ? 'Estimasi porsi tersedia dari stok bahan baku' : undefined"
            >
              <span class="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
              {{ item.has_recipe ? `Est. ${getEffectiveStock(item)}` : getEffectiveStock(item) }}
            </span>
            <span
              v-else-if="getStockStatus(item) === 'low'"
              class="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums"
            >
              <span class="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0" />
              Sisa {{ getEffectiveStock(item) }}
            </span>
            <span
              v-else-if="getStockStatus(item) === 'sold_out'"
              class="inline-flex items-center rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white"
            >
              HABIS (86)
            </span>
            <span
              v-else-if="getStockStatus(item) === 'out'"
              class="inline-flex items-center rounded-full bg-destructive/15 px-2.5 py-0.5 text-[11px] font-semibold text-destructive"
            >
              Habis
            </span>
            <span v-else class="text-[11px] text-muted-foreground">Non-stok</span>
          </div>

          <div class="text-right">
            <p class="font-bold text-[14px] text-foreground group-hover:text-primary transition-colors tabular-nums leading-tight">
              <span
                v-if="repricingPrices"
                class="inline-block h-4 w-20 rounded bg-muted animate-pulse align-middle"
              />
              <template v-else>
                {{ formatRupiah(item.units[0]?.resolved_price ?? 0) }}
              </template>
            </p>
            <p class="text-[11px] text-muted-foreground">
              /{{ item.units[0]?.unit_name || 'Pcs' }}
            </p>
          </div>

          <div class="hidden sm:flex justify-end">
            <span
              v-if="cartQtyByVariant.has(item.product_variant_id)"
              class="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-primary px-2 text-[11px] font-bold text-primary-foreground tabular-nums shadow-xs"
            >
              {{ cartQtyByVariant.get(item.product_variant_id) }}×
            </span>
            <span
              v-else
              class="inline-flex h-7 w-7 items-center justify-center rounded-full border border-border/80 text-muted-foreground group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors"
            >
              <Plus class="w-3.5 h-3.5" />
            </span>
          </div>
        </button>
      </div>

      <!-- Grid View -->
      <div v-else class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3 pb-2">
        <button
          v-for="item in displayedCatalog"
          :key="item.product_variant_id"
          type="button"
          class="group relative text-left rounded-xl border bg-card overflow-hidden transition-all duration-150 flex flex-col hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98]"
          :class="[
            cartQtyByVariant.has(item.product_variant_id)
              ? 'ring-2 ring-primary border-primary bg-primary/[0.02] shadow-sm'
              : 'border-border/80 hover:border-primary/40 shadow-2xs',
            getStockStatus(item) === 'out' || getStockStatus(item) === 'sold_out' ? 'opacity-65 hover:opacity-85' : '',
          ]"
          @click="emit('add-to-cart', item)"
        >
          <div
            class="relative h-28 w-full flex items-center justify-center overflow-hidden"
            :class="item.image_url ? 'bg-muted/30' : getProductPlaceholderTone(item.product_id)"
          >
            <img
              v-if="item.image_url"
              :src="item.image_url"
              :alt="item.product_name"
              class="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
            <span
              v-else
              class="text-2xl font-bold tracking-tight opacity-75 group-hover:scale-105 transition-transform duration-200 select-none"
            >
              {{ getProductInitials(item.product_name) }}
            </span>

            <span
              v-if="getStockStatus(item) === 'ok'"
              class="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-background/90 backdrop-blur-xs px-2 py-0.5 text-[10px] font-semibold text-foreground shadow-xs ring-1 ring-black/5 dark:ring-white/10 tabular-nums"
              :title="item.has_recipe ? 'Estimasi porsi tersedia dari stok bahan baku' : undefined"
            >
              <span class="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {{ item.has_recipe ? `Est. ${getEffectiveStock(item)}` : getEffectiveStock(item) }}
            </span>
            <span
              v-else-if="getStockStatus(item) === 'low'"
              class="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2 py-0.5 text-[10px] font-semibold text-white shadow-xs tabular-nums"
            >
              Sisa {{ getEffectiveStock(item) }}
            </span>
            <span
              v-else-if="getStockStatus(item) === 'sold_out'"
              class="inline-flex items-center rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white"
            >
              HABIS (86)
            </span>
            <span
              v-else-if="getStockStatus(item) === 'sold_out'"
              class="absolute top-2 left-2 inline-flex items-center rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs"
            >
              HABIS (86)
            </span>
            <span
              v-else-if="getStockStatus(item) === 'out'"
              class="absolute top-2 left-2 inline-flex items-center rounded-full bg-destructive px-2 py-0.5 text-[10px] font-semibold text-destructive-foreground shadow-xs"
            >
              Habis
            </span>

            <span
              v-if="cartQtyByVariant.has(item.product_variant_id)"
              class="absolute top-2 right-2 rounded-full bg-primary text-primary-foreground px-2 py-0.5 text-[11px] font-bold shadow-sm tabular-nums"
            >
              {{ cartQtyByVariant.get(item.product_variant_id) }}×
            </span>

            <span
              v-if="item.bundle"
              class="absolute bottom-1.5 right-2 rounded-md bg-primary/90 text-primary-foreground px-1.5 py-0.5 text-[10px] font-semibold shadow-2xs"
            >
              {{ item.bundle.bundle_type === 'configurable' ? 'Combo' : 'Paket' }}
            </span>

            <span
              v-if="item.units.length > 1"
              class="absolute bottom-1.5 left-2 rounded-md bg-background/85 backdrop-blur-xs px-1.5 py-0.5 text-[10px] font-medium text-foreground/85 shadow-2xs ring-1 ring-black/5 dark:ring-white/10"
            >
              {{ item.units.length }} satuan
            </span>
          </div>

          <div class="p-3 flex-1 flex flex-col justify-between gap-2.5">
            <div class="space-y-0.5">
              <p class="font-semibold text-[13px] leading-snug line-clamp-2 text-foreground group-hover:text-primary transition-colors">
                {{ item.product_name }}
              </p>
              <p v-if="item.variant_name || item.sku" class="text-[11px] text-muted-foreground truncate">
                <span v-if="item.variant_name">{{ item.variant_name }}</span>
                <span v-if="item.variant_name && item.sku"> · </span>
                <span v-if="item.sku" class="text-[10px] tabular-nums">{{ item.sku }}</span>
              </p>
            </div>

            <div class="flex items-baseline justify-between gap-1.5">
              <p class="font-bold text-[15px] text-foreground tabular-nums tracking-tight">
                <span
                  v-if="repricingPrices"
                  class="inline-block h-4 w-20 rounded bg-muted animate-pulse align-middle"
                />
                <template v-else>
                  {{ formatRupiah(item.units[0]?.resolved_price ?? 0) }}
                </template>
              </p>
              <span class="text-[11px] text-muted-foreground shrink-0">
                /{{ item.units[0]?.unit_name || 'Pcs' }}
              </span>
            </div>
          </div>
        </button>
      </div>

      <!-- Catalog Pagination Footer -->
      <div
        v-if="!loadingCatalog && !loadingOptions && displayedCatalog.length > 0"
        class="flex flex-col sm:flex-row items-center justify-between gap-2 pt-3 pb-2 px-1 text-xs text-muted-foreground"
      >
        <span>
          Menampilkan {{ displayedCatalog.length }} dari {{ catalogMeta.total }} produk
          <template v-if="onlyInStock"> (stok tersedia)</template>
        </span>
        <Button
          v-if="catalogMeta.current_page < catalogMeta.last_page"
          type="button"
          variant="outline"
          size="sm"
          class="h-8 text-xs bg-card"
          :disabled="loadingMoreCatalog"
          @click="emit('load-more')"
        >
          <RefreshCw v-if="loadingMoreCatalog" class="w-3.5 h-3.5 mr-1.5 animate-spin" />
          {{ loadingMoreCatalog ? 'Memuat...' : 'Muat Lebih Banyak' }}
        </Button>
      </div>
    </div>

    <!-- Subtle Platform Attribution -->
    <div class="hidden sm:flex items-center justify-start pt-1 shrink-0">
      <PoweredByJeevan variant="inline" align="left" class="opacity-70" />
    </div>
  </div>
</template>
