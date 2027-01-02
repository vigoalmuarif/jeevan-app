<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  AlertCircle,
  Barcode,
  Boxes,
  Building2,
  CircleDollarSign,
  Clock,
  Layers,
  Mail,
  MapPin,
  Package,
  Phone,
  Ruler,
  Sparkles,
  Store,
  Tag,
  User,
  Warehouse,
} from '@lucide/vue'
import {
  Archive01Icon,
  Edit01Icon,
  Image01Icon,
  PackageIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useCan } from '@/core/composables/useCan'
import { normalizeError } from '@/lib/errors'
import { productService } from '../../services/product.service'
import { warehouseStockService } from '@/modules/inventory/services/warehouse-stock.service'
import type { Product, ProductVariantUnit } from '@/core/types/product.types'
import type { WarehouseStockListItem } from '@/core/types/warehouse-stock.types'

const props = defineProps<{
  selectedProduct?: Product
}>()

const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{
  edit: [product: Product]
  delete: [product: Product]
}>()

const { can } = useCan()

const product = ref<Product | null>(null)
const loading = ref(false)
const errorMessage = ref('')
const activeTab = ref<string>('variants')

// Lazy loaded warehouse stocks
const warehouseStocks = ref<WarehouseStockListItem[]>([])
const stockLoading = ref(false)
const stockLoaded = ref(false)
const stockError = ref('')

let requestSequence = 0

function formatCurrency(val?: number | string | null): string {
  const num = Number(val)
  if (val === null || val === undefined || isNaN(num)) return 'Rp 0'
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(num)
}

function formatNumber(val?: number | string | null, decimals = 0): string {
  const num = Number(val)
  if (val === null || val === undefined || isNaN(num)) return '0'
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: decimals,
  }).format(num)
}

function formatDate(val?: string | null): string {
  if (!val) return '—'
  const d = new Date(val)
  return isNaN(d.getTime())
    ? '—'
    : new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(d)
}

// Default variant
const defaultVariant = computed(() => {
  if (!product.value?.variants?.length) return null
  return product.value.variants.find((v) => v.is_default) ?? product.value.variants[0]
})

// Primary base unit
const baseUnit = computed<ProductVariantUnit | null>(() => {
  if (!defaultVariant.value?.units?.length) return null
  return defaultVariant.value.units.find((u) => u.is_base) ?? defaultVariant.value.units[0] ?? null
})

const primaryPrice = computed(() => Number(baseUnit.value?.default_price ?? 0))
const primaryCost = computed(() => Number(baseUnit.value?.cost ?? 0))

// Profit margin calculation
const marginInfo = computed(() => {
  const cost = primaryCost.value
  const price = primaryPrice.value
  if (cost <= 0 || price <= 0) {
    return { percent: 0, label: 'N/A', isPositive: true }
  }
  const profit = price - cost
  const pct = (profit / cost) * 100
  return {
    percent: pct,
    label: `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`,
    isPositive: pct >= 0,
  }
})

// Total variants & units
const totalVariantsCount = computed(() => product.value?.variants?.length ?? 1)
const totalUnitsCount = computed(() => {
  if (product.value?.units?.length) return product.value.units.length
  if (defaultVariant.value?.units?.length) return defaultVariant.value.units.length
  return 1
})

// Primary image
const primaryImage = computed(() => {
  if (product.value?.images?.length) return product.value.images[0]?.url ?? null
  if (defaultVariant.value?.images?.length) return defaultVariant.value.images[0]?.url ?? null
  return null
})

// All unique images
const allImages = computed(() => {
  const list: Array<{ id: number; url: string; label?: string }> = []
  if (product.value?.images?.length) {
    product.value.images.forEach((img) => list.push({ id: img.id, url: img.url, label: 'Foto Produk' }))
  }
  if (product.value?.variants?.length) {
    product.value.variants.forEach((variant) => {
      variant.images?.forEach((img) => {
        if (!list.some((existing) => existing.url === img.url)) {
          list.push({ id: img.id, url: img.url, label: variant.name || variant.sku })
        }
      })
    })
  }
  return list
})

// Fetch full product from server
async function fetchFullProduct() {
  const id = props.selectedProduct?.id
  if (!id) return

  const seq = ++requestSequence
  loading.value = true
  errorMessage.value = ''

  try {
    const full = await productService.show(id)
    if (seq === requestSequence && open.value) {
      product.value = full
    }
  } catch (err) {
    if (seq === requestSequence && open.value) {
      errorMessage.value = normalizeError(err).message
    }
  } finally {
    if (seq === requestSequence) {
      loading.value = false
    }
  }
}

// Lazy load stocks
async function fetchWarehouseStocks() {
  const id = product.value?.id
  if (!id || stockLoaded.value || stockLoading.value) return

  stockLoading.value = true
  stockError.value = ''

  try {
    const data = await warehouseStockService.getByProductId(id)
    warehouseStocks.value = data
    stockLoaded.value = true
  } catch (err) {
    stockError.value = normalizeError(err).message
  } finally {
    stockLoading.value = false
  }
}

// Watch tab switch
watch(activeTab, (tab) => {
  if (tab === 'stock') {
    void fetchWarehouseStocks()
  }
})

// Watch open state
watch(
  [open, () => props.selectedProduct?.id],
  ([isOpen]) => {
    if (isOpen && props.selectedProduct) {
      // Optimistic render first
      product.value = props.selectedProduct
      activeTab.value = 'variants'
      stockLoaded.value = false
      warehouseStocks.value = []
      stockError.value = ''

      // Background fresh sync
      void fetchFullProduct()
    } else if (!isOpen) {
      requestSequence += 1
      loading.value = false
      stockLoading.value = false
    }
  },
  { immediate: true },
)

function onEditClick() {
  if (product.value) {
    open.value = false
    emit('edit', product.value)
  }
}

function onDeleteClick() {
  if (product.value) {
    open.value = false
    emit('delete', product.value)
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      class="h-[92dvh] max-h-[95dvh] w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] sm:w-[calc(100vw-2rem)] sm:max-w-5xl lg:max-w-6xl xl:max-w-6xl gap-0 overflow-hidden p-0 flex flex-col rounded-2xl border border-border/80 shadow-2xl bg-background"
    >
      <!-- HEADER / HERO IDENTITY -->
      <DialogHeader class="border-b border-border/60 bg-muted/20 px-6 py-5 shrink-0 pr-14">
        <div class="flex items-start gap-4">
          <!-- Thumbnail Foto / Avatar Produk -->
          <div
            class="relative size-16 shrink-0 overflow-hidden rounded-xl border border-border/80 bg-background shadow-xs flex items-center justify-center text-muted-foreground"
          >
            <img
              v-if="primaryImage"
              :src="primaryImage"
              :alt="product?.name"
              class="size-full object-cover"
            />
            <HugeiconsIcon
              v-else
              :icon="PackageIcon"
              class="size-8 text-muted-foreground/60"
            />
          </div>

          <!-- Product Title & Details -->
          <div class="flex-1 min-w-0 space-y-1.5">
            <div class="flex flex-wrap items-center gap-2">
              <Badge
                v-if="product?.is_active"
                variant="outline"
                class="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-300/40 text-xs font-medium"
              >
                <span class="size-1.5 rounded-full bg-emerald-500 mr-1.5" /> Aktif
              </Badge>
              <Badge
                v-else
                variant="outline"
                class="bg-muted text-muted-foreground border-border text-xs font-medium"
              >
                <span class="size-1.5 rounded-full bg-muted-foreground mr-1.5" /> Nonaktif
              </Badge>

              <Badge variant="secondary" class="text-xs font-normal">
                {{ product?.type === 'service' ? 'Jasa' : 'Produk Fisik' }}
              </Badge>

              <Badge
                v-if="product?.can_be_sold === false"
                variant="outline"
                class="text-xs border-amber-300/60 bg-amber-500/10 text-amber-700 dark:text-amber-400"
              >
                Internal Saja
              </Badge>
            </div>

            <DialogTitle class="text-xl font-bold tracking-tight text-foreground truncate">
              {{ product?.name || 'Detail Produk' }}
            </DialogTitle>

            <DialogDescription class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span v-if="defaultVariant?.sku" class="tabular-nums text-foreground font-semibold flex items-center gap-1">
                <Tag class="size-3 text-primary" />
                SKU: {{ defaultVariant.sku }}
              </span>
              <span v-if="product?.brand?.name" class="flex items-center gap-1">
                • <Building2 class="size-3 text-muted-foreground" /> Merek: {{ product.brand.name }}
              </span>
              <span v-if="product?.categories?.length" class="flex items-center gap-1">
                • <Layers class="size-3 text-muted-foreground" /> Kategori:
                {{ product.categories.map((c) => c.name).join(', ') }}
              </span>
            </DialogDescription>
          </div>
        </div>

        <!-- 4 QUICK FINANCIAL METRICS CARDS -->
        <div class="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4 pt-4 border-t border-border/40">
          <!-- Card 1: Harga Jual Acuan -->
          <div class="rounded-xl border border-border/60 bg-card p-3 shadow-2xs">
            <span class="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <CircleDollarSign class="size-3.5 text-primary" /> Harga Jual Acuan
            </span>
            <p class="text-lg font-bold text-foreground mt-1 tracking-tight">
              {{ formatCurrency(primaryPrice) }}
            </p>
            <span class="text-[11px] text-muted-foreground">
              per {{ baseUnit?.unit?.name || 'satuan' }}
            </span>
          </div>

          <!-- Card 2: Modal Dasar (HPP) -->
          <div class="rounded-xl border border-border/60 bg-card p-3 shadow-2xs">
            <span class="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <Boxes class="size-3.5 text-muted-foreground" /> Modal Dasar (HPP)
            </span>
            <p class="text-lg font-bold text-foreground mt-1 tracking-tight">
              {{ formatCurrency(primaryCost) }}
            </p>
            <span class="text-[11px] text-muted-foreground">
              biaya masuk satuan
            </span>
          </div>

          <!-- Card 3: Estimasi Margin -->
          <div class="rounded-xl border border-border/60 bg-card p-3 shadow-2xs">
            <span class="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <Sparkles class="size-3.5 text-amber-500" /> Margin Untung
            </span>
            <p
              class="text-lg font-bold mt-1 tracking-tight"
              :class="marginInfo.isPositive ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive'"
            >
              {{ marginInfo.label }}
            </p>
            <span class="text-[11px] text-muted-foreground">
              selisih jual - modal
            </span>
          </div>

          <!-- Card 4: Konfigurasi Satuan & Varian -->
          <div class="rounded-xl border border-border/60 bg-card p-3 shadow-2xs">
            <span class="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <Package class="size-3.5 text-sky-500" /> Varian & Satuan
            </span>
            <p class="text-lg font-bold text-foreground mt-1 tracking-tight">
              {{ totalVariantsCount }} Varian
            </p>
            <span class="text-[11px] text-muted-foreground">
              {{ totalUnitsCount }} tingkat satuan konversi
            </span>
          </div>
        </div>
      </DialogHeader>

      <!-- ALERT ERROR IF FETCH FAILS -->
      <div v-if="errorMessage" class="px-6 pt-4 pb-0">
        <Alert variant="destructive">
          <AlertCircle class="size-4" />
          <AlertTitle>Gagal memperbarui rincian</AlertTitle>
          <AlertDescription class="flex items-center justify-between gap-3 mt-1">
            <span>{{ errorMessage }}</span>
            <Button
              variant="outline"
              size="sm"
              class="h-7 text-xs bg-background shrink-0"
              @click="fetchFullProduct"
            >
              Coba lagi
            </Button>
          </AlertDescription>
        </Alert>
      </div>

      <!-- TABS CONTAINER (FLEX FULL HEIGHT) -->
      <Tabs v-model="activeTab" class="flex flex-col flex-1 min-h-0 w-full gap-0">
        <!-- FIXED TABS BAR (TIDAK IKUT TER-SCROLL) -->
        <div class="shrink-0 px-6 pt-3.5 pb-2.5 border-b border-border/40 bg-background/95 backdrop-blur-xs z-10">
          <TabsList class="inline-flex h-10 items-center justify-start rounded-xl bg-muted/60 p-1 text-muted-foreground w-full sm:w-auto">
            <TabsTrigger value="variants" class="gap-1.5 px-4 text-xs font-medium">
              <Package class="size-3.5" />
              Varian & Multi-Satuan
            </TabsTrigger>
            <TabsTrigger value="general" class="gap-1.5 px-4 text-xs font-medium">
              <Ruler class="size-3.5" />
              Spesifikasi & Aturan
            </TabsTrigger>
            <TabsTrigger value="pricing" class="gap-1.5 px-4 text-xs font-medium">
              <CircleDollarSign class="size-3.5" />
              Harga Cabang & Tier
            </TabsTrigger>
            <TabsTrigger value="stock" class="gap-1.5 px-4 text-xs font-medium">
              <Warehouse class="size-3.5" />
              Stok Gudang
            </TabsTrigger>
            <TabsTrigger value="suppliers" class="gap-1.5 px-4 text-xs font-medium">
              <Store class="size-3.5" />
              Pemasok ({{ product?.suppliers?.length || 0 }})
            </TabsTrigger>
            <TabsTrigger value="media" class="gap-1.5 px-4 text-xs font-medium">
              <HugeiconsIcon :icon="Image01Icon" class="size-3.5" />
              Foto ({{ allImages.length }})
            </TabsTrigger>
          </TabsList>
        </div>

        <!-- BODY SCROLLABLE AREA (HANYA KONTEN DI DALAMNYA YANG TER-SCROLL) -->
        <div class="min-h-0 flex-1 overflow-y-auto px-6 py-5">

          <!-- TAB 1: VARIAN & MULTI-SATUAN -->
          <TabsContent value="variants" class="space-y-4 mt-2">
            <div
              v-for="variant in product?.variants || [defaultVariant]"
              :key="variant?.id || 'single'"
              class="rounded-xl border border-border/80 bg-card overflow-hidden shadow-2xs"
            >
              <!-- Variant Header Bar -->
              <div class="flex items-center justify-between px-5 py-3.5 bg-muted/30 border-b border-border/60">
                <div class="flex items-center gap-3">
                  <div class="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                    <Package class="size-4" />
                  </div>
                  <div>
                    <h4 class="text-sm font-semibold text-foreground">
                      {{ variant?.name || product?.name || 'Varian Utama' }}
                    </h4>
                    <p class="text-xs tabular-nums text-muted-foreground">
                      SKU: <span class="font-semibold text-foreground">{{ variant?.sku || '-' }}</span>
                    </p>
                  </div>
                </div>

                <Badge
                  v-if="variant?.is_default"
                  variant="secondary"
                  class="text-xs font-medium"
                >
                  Varian Utama
                </Badge>
              </div>

              <!-- Multi-unit Table -->
              <div class="overflow-x-auto">
                <Table>
                  <TableHeader class="bg-muted/15">
                    <TableRow class="hover:bg-transparent">
                      <TableHead class="text-xs font-semibold py-3 px-4">Satuan</TableHead>
                      <TableHead class="text-xs font-semibold py-3 px-4">Rasio Konversi</TableHead>
                      <TableHead class="text-xs font-semibold py-3 px-4">Barcode</TableHead>
                      <TableHead class="text-xs font-semibold py-3 px-4 text-right">Modal Masuk (HPP)</TableHead>
                      <TableHead class="text-xs font-semibold py-3 px-4 text-right">Harga Jual Acuan</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow
                      v-for="u in variant?.units || []"
                      :key="u.id"
                      class="text-xs hover:bg-muted/30 transition-colors"
                    >
                      <TableCell class="font-medium px-4 py-3">
                        <div class="flex items-center gap-2">
                          <span class="font-semibold text-foreground">{{ u.unit.name }}</span>
                          <span class="text-muted-foreground tabular-nums">({{ u.unit.code }})</span>
                          <Badge
                            v-if="u.is_base"
                            class="text-[10px] px-1.5 py-0 bg-primary/10 text-primary border-primary/20 font-medium"
                          >
                            Satuan Dasar
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell class="px-4 py-3">
                        <span v-if="u.is_base" class="text-muted-foreground tabular-nums">
                          1 {{ u.unit.code }} (Satuan Dasar)
                        </span>
                        <span v-else class="tabular-nums text-foreground font-medium bg-muted/40 px-2 py-0.5 rounded-md border border-border/50">
                          1 {{ u.unit.code }} = {{ formatNumber(u.conversion_value) }} {{ baseUnit?.unit?.code }}
                        </span>
                      </TableCell>
                      <TableCell class="px-4 py-3">
                        <span v-if="u.barcode" class="tabular-nums text-foreground flex items-center gap-1.5 bg-muted/30 px-2 py-0.5 rounded-md border border-border/40 w-fit">
                          <Barcode class="size-3.5 text-muted-foreground shrink-0" />
                          {{ u.barcode }}
                        </span>
                        <span v-else class="text-muted-foreground/60 italic">Belum diset</span>
                      </TableCell>
                      <TableCell class="text-right tabular-nums text-muted-foreground px-4 py-3">
                        {{ formatCurrency(u.cost) }}
                      </TableCell>
                      <TableCell class="text-right tabular-nums font-bold text-foreground text-sm px-4 py-3">
                        {{ formatCurrency(u.default_price) }}
                      </TableCell>
                    </TableRow>

                    <TableRow v-if="!variant?.units?.length">
                      <TableCell colspan="5" class="h-24 text-center text-muted-foreground text-xs">
                        Tidak ada konfigurasi satuan pada varian ini.
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>
            </div>
          </TabsContent>

          <!-- TAB 2: SPESIFIKASI & ATURAN -->
          <TabsContent value="general" class="space-y-4 mt-2">
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <!-- Deskripsi Produk -->
              <Card class="rounded-xl border border-border/80 shadow-2xs">
                <CardHeader class="pb-2">
                  <CardTitle class="text-sm font-semibold flex items-center gap-2">
                    <Layers class="size-4 text-primary" /> Deskripsi Produk
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p
                    v-if="product?.description"
                    class="text-xs sm:text-sm text-foreground leading-relaxed whitespace-pre-line"
                  >
                    {{ product.description }}
                  </p>
                  <p v-else class="text-xs text-muted-foreground italic">
                    Tidak ada catatan deskripsi khusus untuk produk ini.
                  </p>
                </CardContent>
              </Card>

              <!-- Aturan Stok & Pajak -->
              <Card class="rounded-xl border border-border/80 shadow-2xs">
                <CardHeader class="pb-2">
                  <CardTitle class="text-sm font-semibold flex items-center gap-2">
                    <Ruler class="size-4 text-primary" /> Aturan Inventori & Pajak
                  </CardTitle>
                </CardHeader>
                <CardContent class="space-y-3 text-xs">
                  <div class="flex items-center justify-between p-2.5 rounded-lg bg-muted/30 border border-border/40">
                    <span class="text-muted-foreground">Pelacakan Stok Fisik:</span>
                    <Badge v-if="product?.track_stock" variant="outline" class="bg-emerald-500/10 text-emerald-600 border-emerald-300/40">
                      Aktif Dilacak
                    </Badge>
                    <Badge v-else variant="outline" class="bg-muted text-muted-foreground">
                      Tidak Dilacak
                    </Badge>
                  </div>

                  <div class="flex items-center justify-between p-2.5 rounded-lg bg-muted/30 border border-border/40">
                    <span class="text-muted-foreground">Batas Minimum Stok:</span>
                    <span class="font-semibold text-foreground">
                      {{ formatNumber(product?.min_stock) }} {{ baseUnit?.unit?.code || 'unit' }}
                    </span>
                  </div>

                  <div class="flex items-center justify-between p-2.5 rounded-lg bg-muted/30 border border-border/40">
                    <span class="text-muted-foreground">Berat Bersih:</span>
                    <span class="font-semibold text-foreground">
                      {{ product?.weight ? `${formatNumber(product.weight, 2)} kg` : 'Belum diisi' }}
                    </span>
                  </div>

                  <div class="flex items-center justify-between p-2.5 rounded-lg bg-muted/30 border border-border/40">
                    <span class="text-muted-foreground">Ketentuan Pajak (PPN):</span>
                    <span v-if="product?.is_taxable" class="font-semibold text-emerald-600 dark:text-emerald-400">
                      Kena Pajak ({{ product.tax_rate ?? 11 }}%)
                    </span>
                    <span v-else class="text-muted-foreground font-medium">Bebas Pajak</span>
                  </div>
                </CardContent>
              </Card>

              <!-- Ringkasan Pemasok -->
              <Card class="rounded-xl border border-border/80 shadow-2xs md:col-span-2">
                <CardHeader class="pb-2 flex flex-row items-center justify-between">
                  <div>
                    <CardTitle class="text-sm font-semibold flex items-center gap-2">
                      <Store class="size-4 text-primary" /> Pemasok (Supplier) Terkait
                    </CardTitle>
                    <CardDescription class="text-xs mt-0.5">
                      {{ product?.suppliers?.length || 0 }} pemasok resmi terdaftar untuk produk ini.
                    </CardDescription>
                  </div>
                  <Button
                    v-if="product?.suppliers?.length"
                    variant="outline"
                    size="sm"
                    class="h-7 text-xs gap-1.5"
                    @click="activeTab = 'suppliers'"
                  >
                    Buka Tab Pemasok
                  </Button>
                </CardHeader>
                <CardContent>
                  <div v-if="product?.suppliers?.length" class="flex flex-wrap gap-2">
                    <Badge
                      v-for="sup in product.suppliers"
                      :key="sup.id"
                      variant="outline"
                      class="text-xs py-1 px-3 bg-muted/40 font-normal border-border cursor-pointer hover:bg-muted/70 transition-colors"
                      @click="activeTab = 'suppliers'"
                    >
                      <Store class="size-3 mr-1 text-muted-foreground" />
                      {{ sup.name }}
                    </Badge>
                  </div>
                  <p v-else class="text-xs text-muted-foreground italic">
                    Belum ada supplier yang dihubungkan ke produk ini.
                  </p>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <!-- TAB 3: HARGA CABANG & TIER VOLUME -->
          <TabsContent value="pricing" class="space-y-4 mt-2">
            <div class="rounded-xl border border-border/80 bg-card overflow-hidden shadow-2xs">
              <div class="px-5 py-3.5 bg-muted/30 border-b border-border/60">
                <h4 class="text-sm font-semibold text-foreground flex items-center gap-2">
                  <CircleDollarSign class="size-4 text-primary" /> Aturan Harga Bertingkat & Cabang
                </h4>
                <p class="text-xs text-muted-foreground mt-0.5">
                  Daftar harga spesial berdasarkan cabang atau kuantiti grosir.
                </p>
              </div>

              <div class="overflow-x-auto">
                <Table>
                  <TableHeader class="bg-muted/15">
                    <TableRow class="hover:bg-transparent">
                      <TableHead class="text-xs font-semibold py-3 px-4">Satuan</TableHead>
                      <TableHead class="text-xs font-semibold py-3 px-4">Min. Pembelian</TableHead>
                      <TableHead class="text-xs font-semibold py-3 px-4">Mode Harga</TableHead>
                      <TableHead class="text-xs font-semibold py-3 px-4 text-right">Harga Spesial</TableHead>
                      <TableHead class="text-xs font-semibold py-3 px-4">Keterangan</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <template v-for="variant in product?.variants || []" :key="variant.id">
                      <template v-for="u in variant.units" :key="u.id">
                        <TableRow
                          v-for="pr in u.prices || []"
                          :key="pr.id"
                          class="text-xs hover:bg-muted/30"
                        >
                          <TableCell class="font-medium px-4 py-3">
                            {{ u.unit.name }}
                          </TableCell>
                          <TableCell class="tabular-nums px-4 py-3">
                            ≥ {{ formatNumber(pr.min_qty) }} {{ u.unit.code }}
                          </TableCell>
                          <TableCell class="px-4 py-3">
                            <Badge variant="outline" class="text-[10px] capitalize">
                              {{ pr.pricing_mode === 'fixed' ? 'Nominal Tetap' : pr.pricing_mode }}
                            </Badge>
                          </TableCell>
                          <TableCell class="text-right tabular-nums font-bold text-foreground text-sm px-4 py-3">
                            {{ formatCurrency(pr.price) }}
                          </TableCell>
                          <TableCell class="text-muted-foreground px-4 py-3">
                            {{ pr.reason || '-' }}
                          </TableCell>
                        </TableRow>
                      </template>
                    </template>

                    <!-- Empty State -->
                    <TableRow
                      v-if="!product?.variants?.some((v) => v.units.some((u) => u.prices?.length))"
                    >
                      <TableCell colspan="5" class="h-28 text-center text-muted-foreground text-xs">
                        Tidak ada aturan harga bertingkat atau harga khusus cabang. Transaksi akan menggunakan Harga Jual Acuan standar.
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>
            </div>
          </TabsContent>

          <!-- TAB 4: STOK GUDANG (LAZY LOADED) -->
          <TabsContent value="stock" class="space-y-4 mt-2">
            <div class="rounded-xl border border-border/80 bg-card overflow-hidden shadow-2xs">
              <div class="flex items-center justify-between px-5 py-3.5 bg-muted/30 border-b border-border/60">
                <div>
                  <h4 class="text-sm font-semibold text-foreground flex items-center gap-2">
                    <Warehouse class="size-4 text-primary" /> Saldo Persediaan Fisik per Gudang
                  </h4>
                  <p class="text-xs text-muted-foreground mt-0.5">
                    Saldo stok riil yang saat ini tercatat di seluruh gudang dan cabang aktif.
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  class="h-8 text-xs gap-1.5"
                  :disabled="stockLoading"
                  @click="fetchWarehouseStocks"
                >
                  Segarkan
                </Button>
              </div>

              <!-- Loading Skeleton -->
              <div v-if="stockLoading" class="p-6 space-y-3">
                <Skeleton class="h-9 w-full" />
                <Skeleton class="h-9 w-full" />
                <Skeleton class="h-9 w-full" />
              </div>

              <!-- Error State -->
              <div v-else-if="stockError" class="p-5">
                <Alert variant="destructive">
                  <AlertCircle class="size-4" />
                  <AlertTitle>Gagal memuat persediaan gudang</AlertTitle>
                  <AlertDescription>{{ stockError }}</AlertDescription>
                </Alert>
              </div>

              <!-- Stock Table -->
              <div v-else class="overflow-x-auto">
                <Table>
                  <TableHeader class="bg-muted/15">
                    <TableRow class="hover:bg-transparent">
                      <TableHead class="text-xs font-semibold py-3 px-4">Gudang Penyimpanan</TableHead>
                      <TableHead class="text-xs font-semibold py-3 px-4">Cabang Operasional</TableHead>
                      <TableHead class="text-xs font-semibold py-3 px-4">SKU / Varian</TableHead>
                      <TableHead class="text-xs font-semibold py-3 px-4 text-right">Saldo Stok Fisik</TableHead>
                      <TableHead class="text-xs font-semibold py-3 px-4">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow
                      v-for="stk in warehouseStocks"
                      :key="stk.row_key ?? stk.id ?? `${stk.warehouse_id}-${stk.product_variant_id}`"
                      class="text-xs hover:bg-muted/30"
                    >
                      <TableCell class="font-medium px-4 py-3">
                        <span class="font-semibold text-foreground">{{ stk.warehouse_name }}</span>
                      </TableCell>
                      <TableCell class="px-4 py-3 text-muted-foreground">
                        {{ stk.branches?.length ? stk.branches.map(b => b.name).join(', ') : (stk.branch_name || 'Gudang Pusat / Independen') }}
                      </TableCell>
                      <TableCell class="tabular-nums text-muted-foreground px-4 py-3">
                        {{ stk.sku }}
                      </TableCell>
                      <TableCell class="text-right tabular-nums font-bold text-foreground text-sm px-4 py-3">
                        {{ formatNumber(stk.quantity) }} {{ stk.base_unit_code }}
                      </TableCell>
                      <TableCell class="px-4 py-3">
                        <Badge
                          v-if="Number(stk.quantity) > 0"
                          variant="outline"
                          class="bg-emerald-500/10 text-emerald-600 border-emerald-300/40 text-[11px]"
                        >
                          Tersedia
                        </Badge>
                        <Badge
                          v-else-if="Number(stk.quantity) < 0"
                          variant="outline"
                          class="bg-destructive/15 text-destructive border-destructive/40 text-[11px] font-semibold"
                        >
                          Negatif
                        </Badge>
                        <Badge
                          v-else
                          variant="outline"
                          class="bg-rose-500/10 text-rose-600 border-rose-300/40 text-[11px]"
                        >
                          Habis
                        </Badge>
                      </TableCell>
                    </TableRow>

                    <TableRow v-if="!warehouseStocks.length">
                      <TableCell colspan="5" class="h-28 text-center text-muted-foreground text-xs">
                        Belum ada riwayat mutasi atau saldo persediaan untuk produk ini di gudang manapun.
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>
            </div>
          </TabsContent>

          <!-- TAB 5: PEMASOK / SUPPLIERS -->
          <TabsContent value="suppliers" class="space-y-4 mt-2">
            <div class="rounded-xl border border-border/80 bg-card overflow-hidden shadow-2xs">
              <div class="flex items-center justify-between px-5 py-3.5 bg-muted/30 border-b border-border/60">
                <div>
                  <h4 class="text-sm font-semibold text-foreground flex items-center gap-2">
                    <Store class="size-4 text-primary" /> Daftar Pemasok Resmi
                  </h4>
                  <p class="text-xs text-muted-foreground mt-0.5">
                    Pemasok (supplier) yang terdaftar menyediakan pasokan untuk produk ini.
                  </p>
                </div>
                <Badge variant="outline" class="text-xs px-2.5 py-0.5 font-medium">
                  {{ product?.suppliers?.length || 0 }} Pemasok Terhubung
                </Badge>
              </div>

              <!-- Tabel Pemasok -->
              <div v-if="product?.suppliers?.length" class="overflow-x-auto">
                <Table>
                  <TableHeader class="bg-muted/15">
                    <TableRow class="hover:bg-transparent">
                      <TableHead class="text-xs font-semibold py-3 px-4">Pemasok</TableHead>
                      <TableHead class="text-xs font-semibold py-3 px-4">Kontak Person (PIC)</TableHead>
                      <TableHead class="text-xs font-semibold py-3 px-4">Telepon</TableHead>
                      <TableHead class="text-xs font-semibold py-3 px-4">Email</TableHead>
                      <TableHead class="text-xs font-semibold py-3 px-4">Alamat</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow
                      v-for="sup in product.suppliers"
                      :key="sup.id"
                      class="text-xs hover:bg-muted/30 transition-colors"
                    >
                      <TableCell class="font-medium px-4 py-3">
                        <div class="flex items-center gap-2.5">
                          <div class="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                            <Store class="size-4" />
                          </div>
                          <div>
                            <p class="font-semibold text-foreground text-xs">{{ sup.name }}</p>
                            <p v-if="sup.code" class="text-[11px] tabular-nums text-muted-foreground">
                              {{ sup.code }}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell class="px-4 py-3">
                        <div v-if="sup.contact_person" class="flex items-center gap-1.5 text-foreground">
                          <User class="size-3.5 text-muted-foreground shrink-0" />
                          <span>{{ sup.contact_person }}</span>
                        </div>
                        <span v-else class="text-muted-foreground/60 italic">Belum diisi</span>
                      </TableCell>
                      <TableCell class="px-4 py-3">
                        <a
                          v-if="sup.phone"
                          :href="`tel:${sup.phone}`"
                          class="flex items-center gap-1.5 font-medium text-primary hover:underline"
                        >
                          <Phone class="size-3.5 text-muted-foreground shrink-0" />
                          <span>{{ sup.phone }}</span>
                        </a>
                        <span v-else class="text-muted-foreground/60 italic">Belum diisi</span>
                      </TableCell>
                      <TableCell class="px-4 py-3">
                        <a
                          v-if="sup.email"
                          :href="`mailto:${sup.email}`"
                          class="flex items-center gap-1.5 text-foreground hover:text-primary hover:underline truncate max-w-[180px]"
                        >
                          <Mail class="size-3.5 text-muted-foreground shrink-0" />
                          <span class="truncate">{{ sup.email }}</span>
                        </a>
                        <span v-else class="text-muted-foreground/60 italic">Belum diisi</span>
                      </TableCell>
                      <TableCell class="px-4 py-3 text-muted-foreground max-w-[220px]">
                        <div v-if="sup.address" class="flex items-start gap-1.5">
                          <MapPin class="size-3.5 text-muted-foreground shrink-0 mt-0.5" />
                          <span class="truncate" :title="sup.address">{{ sup.address }}</span>
                        </div>
                        <span v-else class="italic text-muted-foreground/60">Belum diisi</span>
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>

              <!-- Empty State -->
              <div
                v-else
                class="flex flex-col items-center justify-center p-10 text-center text-muted-foreground"
              >
                <div class="size-12 rounded-full bg-muted/60 flex items-center justify-center mb-3 text-muted-foreground/60">
                  <Store class="size-6" />
                </div>
                <p class="text-sm font-semibold text-foreground">Belum ada pemasok yang terhubung</p>
                <p class="text-xs text-muted-foreground mt-1 max-w-sm">
                  Produk ini belum memiliki pemasok terdaftar. Anda dapat menambahkan satu atau banyak pemasok melalui menu Ubah Produk.
                </p>
              </div>
            </div>
          </TabsContent>

          <!-- TAB 6: GALERI MEDIA -->
          <TabsContent value="media" class="space-y-4 mt-2">
            <div class="rounded-xl border border-border/80 bg-card p-5 space-y-3 shadow-2xs">
              <h4 class="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <HugeiconsIcon :icon="Image01Icon" class="size-4 text-primary" /> Foto Produk ({{ allImages.length }})
              </h4>

              <div v-if="allImages.length" class="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3 pt-1">
                <div
                  v-for="img in allImages"
                  :key="img.id"
                  class="group relative aspect-square rounded-xl border border-border/80 overflow-hidden bg-muted/20 shadow-xs"
                >
                  <img
                    :src="img.url"
                    :alt="product?.name"
                    class="size-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div
                    v-if="img.label"
                    class="absolute inset-x-0 bottom-0 bg-black/60 backdrop-blur-xs p-1 text-[10px] text-white truncate text-center"
                  >
                    {{ img.label }}
                  </div>
                </div>
              </div>

              <div
                v-else
                class="flex flex-col items-center justify-center p-10 border border-dashed border-border/80 rounded-xl text-center text-muted-foreground"
              >
                <HugeiconsIcon :icon="Image01Icon" class="size-10 text-muted-foreground/40 mb-2" />
                <p class="text-xs font-medium">Belum ada foto yang diunggah.</p>
                <p class="text-[11px] text-muted-foreground/80 mt-0.5">
                  Foto produk dapat ditambahkan melalui menu Ubah Produk.
                </p>
              </div>
            </div>
          </TabsContent>
        </div>
      </Tabs>

      <!-- FOOTER STICKY ACTION BAR -->
      <DialogFooter class="m-0 shrink-0 border-t border-border/70 bg-muted/25 px-6 py-3.5 flex flex-row items-center justify-between gap-4 rounded-b-2xl">
        <!-- Left Side: Product Metadata / Last Updated -->
        <div class="hidden sm:flex items-center gap-2 text-xs text-muted-foreground">
          <Clock class="size-3.5 text-muted-foreground/70" />
          <span>Terakhir diperbarui:</span>
          <span class="font-medium text-foreground">
            {{ formatDate(product?.updated_at) }}
          </span>
          <span class="text-muted-foreground/40">•</span>
          <span class="tabular-nums text-[11px] text-muted-foreground">
            ID: #{{ product?.id }}
          </span>
        </div>

        <!-- Right Side: Action Buttons -->
        <div class="flex items-center gap-2.5 w-full sm:w-auto justify-end">
          <Button
            variant="outline"
            size="sm"
            class="h-9 px-4 text-xs font-medium"
            @click="open = false"
          >
            Tutup
          </Button>

          <Button
            v-if="can('product.delete')"
            variant="outline"
            size="sm"
            class="h-9 px-3.5 text-xs text-destructive hover:text-destructive hover:bg-destructive/10 border-destructive/30"
            @click="onDeleteClick"
          >
            <HugeiconsIcon :icon="Archive01Icon" data-icon="inline-start" /> Arsipkan
          </Button>

          <Button
            v-if="can('product.update')"
            variant="default"
            size="sm"
            class="h-9 px-4 text-xs font-medium gap-1.5 shadow-xs"
            @click="onEditClick"
          >
            <HugeiconsIcon :icon="Edit01Icon" data-icon="inline-start" /> Ubah Produk
          </Button>
        </div>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
