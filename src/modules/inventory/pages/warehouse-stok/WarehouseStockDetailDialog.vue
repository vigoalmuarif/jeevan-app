<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { AlertCircle, ArrowRight, ArrowRightLeft, Boxes, CalendarClock, History, Layers, PackageCheck, SlidersHorizontal, Truck } from '@lucide/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { WarehouseStockDetail, WarehouseStockListItem } from '@/core/types/warehouse-stock.types'
import { normalizeError } from '@/lib/errors'
import { formatMutationType } from '../../config/mutation-type-meta'
import { warehouseStockService } from '../../services/warehouse-stock.service'

const open = defineModel<boolean>('open', { default: false })

const props = defineProps<{
  stockItem?: WarehouseStockListItem | null
  canEditThreshold?: boolean
  canQuickRestock?: boolean
}>()

const emit = defineEmits<{
  editThreshold: [item: WarehouseStockListItem]
  quickRestock: [item: WarehouseStockListItem]
}>()

const router = useRouter()
const loading = ref(false)
const errorMessage = ref<string | null>(null)
const detail = ref<WarehouseStockDetail | null>(null)

const qtyFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })
const currencyFormat = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})
const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' })
const dateTimeFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' })

const stock = computed(() => detail.value?.stock ?? props.stockItem ?? null)
const baseUnit = computed(() => stock.value?.base_unit_code || stock.value?.base_unit_name || '')
const branchSummary = computed(() => {
  const branches = stock.value?.branches ?? []
  if (branches.length === 0) return 'Gudang Pusat / Independen'
  return branches.map(b => b.name).join(', ')
})

async function loadDetail() {
  const id = props.stockItem?.id
  if (!id) return

  loading.value = true
  errorMessage.value = null
  try {
    detail.value = await warehouseStockService.getDetail(id)
  } catch (error) {
    errorMessage.value = normalizeError(error).message
  } finally {
    loading.value = false
  }
}

watch(
  [open, () => props.stockItem?.id],
  ([isOpen, id]) => {
    if (isOpen && id) {
      void loadDetail()
    } else if (!isOpen) {
      detail.value = null
      errorMessage.value = null
    }
  },
  { immediate: true },
)

function openMutationHistory() {
  const current = stock.value
  open.value = false
  if (current) {
    void router.push({
      name: 'inventory.stock-card.index',
      query: {
        warehouse_id: String(current.warehouse_id),
        product_variant_id: String(current.product_variant_id),
      },
    })
    return
  }
  void router.push({ name: 'inventory.stock-card.index' })
}

function openBatchMonitoring() {
  open.value = false
  void router.push({ name: 'inventory.stock-batches.index' })
}

function handleEditThreshold() {
  if (!stock.value) return
  open.value = false
  emit('editThreshold', stock.value)
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-4xl max-h-[88vh] flex flex-col overflow-hidden">
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2 flex-wrap">
          <span>{{ stock?.product_name ?? 'Detail Stok Produk' }}</span>
          <Badge v-if="stock?.variant_name" variant="secondary" class="font-normal">
            {{ stock.variant_name }}
          </Badge>
          <Badge v-if="stock && !stock.is_product_active" variant="outline" class="text-xs text-muted-foreground">
            Produk Nonaktif
          </Badge>
        </DialogTitle>
        <DialogDescription class="flex flex-wrap items-center gap-2 text-xs">
          <span class="font-mono">{{ stock?.sku }}</span>
          <span>•</span>
          <span class="font-medium text-foreground">{{ stock?.warehouse_name }}</span>
          <span v-if="stock?.warehouse_code" class="font-mono">({{ stock.warehouse_code }})</span>
          <span>•</span>
          <span>{{ branchSummary }}</span>
        </DialogDescription>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto space-y-5 pr-1">
        <div v-if="loading" class="space-y-4 py-2">
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Skeleton class="h-20 w-full rounded-lg" />
            <Skeleton class="h-20 w-full rounded-lg" />
            <Skeleton class="h-20 w-full rounded-lg" />
            <Skeleton class="h-20 w-full rounded-lg" />
          </div>
          <Skeleton class="h-44 w-full rounded-lg" />
        </div>

        <Alert v-else-if="errorMessage" variant="destructive">
          <AlertCircle class="size-4" />
          <AlertTitle>Gagal memuat detail stok</AlertTitle>
          <AlertDescription class="flex items-center justify-between gap-2">
            <span>{{ errorMessage }}</span>
            <Button variant="outline" size="sm" @click="loadDetail">Coba lagi</Button>
          </AlertDescription>
        </Alert>

        <template v-else-if="detail && stock">
          <!-- Multi-Bucket Stock Position Cards -->
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div class="rounded-xl border bg-card p-3.5">
              <p class="text-xs text-muted-foreground">Stok Fisik (On Hand)</p>
              <p
                class="mt-1 text-xl font-bold font-mono tabular-nums"
                :class="stock.quantity < 0 ? 'text-destructive' : 'text-foreground'"
              >
                {{ qtyFormat.format(stock.quantity) }}
                <span class="text-xs font-sans font-normal text-muted-foreground">{{ baseUnit }}</span>
              </p>
              <p class="mt-1 text-[11px] text-muted-foreground">
                Min: {{ stock.min_quantity !== null ? qtyFormat.format(stock.min_quantity) : '—' }}
                · Max: {{ stock.max_quantity !== null ? qtyFormat.format(stock.max_quantity) : '—' }}
              </p>
            </div>

            <div class="rounded-xl border bg-card p-3.5">
              <p class="text-xs text-muted-foreground">In-Transit (Transfer Masuk)</p>
              <p class="mt-1 text-xl font-bold font-mono tabular-nums text-sky-700 dark:text-sky-300">
                +{{ qtyFormat.format(stock.in_transit_quantity) }}
                <span class="text-xs font-sans font-normal text-muted-foreground">{{ baseUnit }}</span>
              </p>
              <p class="mt-1 text-[11px] text-muted-foreground">
                {{ detail.incoming_transfers.length }} transfer berstatus dikirim
              </p>
            </div>

            <div class="rounded-xl border bg-card p-3.5">
              <p class="text-xs text-muted-foreground">On Order (PO Terbuka)</p>
              <p class="mt-1 text-xl font-bold font-mono tabular-nums text-indigo-700 dark:text-indigo-300">
                +{{ qtyFormat.format(stock.on_order_quantity) }}
                <span class="text-xs font-sans font-normal text-muted-foreground">{{ baseUnit }}</span>
              </p>
              <p class="mt-1 text-[11px] text-muted-foreground">
                {{ detail.open_purchase_orders.length }} PO menunggu diterima
              </p>
            </div>

            <div class="rounded-xl border bg-primary/5 border-primary/20 p-3.5">
              <p class="text-xs text-muted-foreground">Proyeksi Stok</p>
              <p class="mt-1 text-xl font-bold font-mono tabular-nums text-primary">
                {{ qtyFormat.format(stock.projected_quantity) }}
                <span class="text-xs font-sans font-normal text-muted-foreground">{{ baseUnit }}</span>
              </p>
              <p v-if="stock.can_view_cost && stock.stock_value !== null" class="mt-1 text-[11px] text-muted-foreground">
                Nilai: <span class="font-medium text-foreground">{{ currencyFormat.format(stock.stock_value) }}</span>
              </p>
              <p v-else class="mt-1 text-[11px] text-muted-foreground">
                On Hand + Transit + PO
              </p>
            </div>
          </div>

          <div
            v-if="stock.can_view_cost && stock.avg_cost !== null"
            class="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 px-4 py-2.5 text-xs"
          >
            <span class="text-muted-foreground">
              HPP Moving Average: <strong class="font-mono text-foreground">{{ currencyFormat.format(stock.avg_cost) }}</strong> / {{ baseUnit || 'unit' }}
            </span>
            <span class="text-muted-foreground">
              Total Nilai Persediaan: <strong class="font-mono text-foreground">{{ currencyFormat.format(stock.stock_value ?? 0) }}</strong>
            </span>
          </div>

          <Tabs default-value="mutations" class="w-full">
            <TabsList class="grid w-full grid-cols-4">
              <TabsTrigger value="mutations" class="text-xs gap-1.5">
                <History class="size-3.5" /> Mutasi ({{ detail.recent_mutations.length }})
              </TabsTrigger>
              <TabsTrigger value="units" class="text-xs gap-1.5">
                <Layers class="size-3.5" /> Konversi ({{ detail.unit_conversions.length }})
              </TabsTrigger>
              <TabsTrigger value="batches" class="text-xs gap-1.5">
                <CalendarClock class="size-3.5" /> Batch ({{ detail.active_batches.length }})
              </TabsTrigger>
              <TabsTrigger value="incoming" class="text-xs gap-1.5">
                <Truck class="size-3.5" /> Masuk ({{ detail.incoming_transfers.length + detail.open_purchase_orders.length }})
              </TabsTrigger>
            </TabsList>

            <!-- Tab 1: 10 Mutasi Terakhir -->
            <TabsContent value="mutations" class="mt-3 space-y-2">
              <div class="rounded-lg border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead class="text-xs">Waktu</TableHead>
                      <TableHead class="text-xs">Tipe</TableHead>
                      <TableHead class="text-xs">Referensi</TableHead>
                      <TableHead class="text-xs text-right">Mutasi</TableHead>
                      <TableHead class="text-xs text-right">Saldo Akhir</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow v-for="m in detail.recent_mutations" :key="m.id" class="text-xs">
                      <TableCell class="whitespace-nowrap text-muted-foreground">
                        {{ m.mutated_at ? dateTimeFormat.format(new Date(m.mutated_at)) : '—' }}
                      </TableCell>
                      <TableCell class="font-medium">
                        {{ formatMutationType(m.mutation_type) }}
                      </TableCell>
                      <TableCell class="font-mono text-muted-foreground">
                        {{ m.reference_number || m.notes || '—' }}
                      </TableCell>
                      <TableCell
                        class="text-right font-mono font-semibold"
                        :class="m.quantity >= 0 ? 'text-emerald-600' : 'text-rose-600'"
                      >
                        {{ m.quantity >= 0 ? '+' : '' }}{{ qtyFormat.format(m.quantity) }}
                      </TableCell>
                      <TableCell class="text-right font-mono">
                        {{ qtyFormat.format(m.quantity_after) }} {{ baseUnit }}
                      </TableCell>
                    </TableRow>
                    <TableRow v-if="detail.recent_mutations.length === 0">
                      <TableCell colspan="5" class="h-20 text-center text-xs text-muted-foreground">
                        Belum ada histori mutasi untuk item ini.
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>
              <div class="flex justify-end">
                <Button variant="link" size="sm" class="h-auto p-0 text-xs gap-1" @click="openMutationHistory">
                  Buka Kartu Stok lengkap <ArrowRight class="size-3" />
                </Button>
              </div>
            </TabsContent>

            <!-- Tab 2: Konversi Multi-Satuan -->
            <TabsContent value="units" class="mt-3">
              <div class="rounded-lg border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead class="text-xs">Satuan</TableHead>
                      <TableHead class="text-xs">Barcode</TableHead>
                      <TableHead class="text-xs text-right">Konversi</TableHead>
                      <TableHead class="text-xs text-right">Ekuivalen On Hand</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow v-for="u in detail.unit_conversions" :key="u.unit_id" class="text-xs">
                      <TableCell class="font-medium">
                        {{ u.unit_name }} ({{ u.unit_code }})
                        <Badge v-if="u.is_base" variant="secondary" class="ml-1.5 text-[10px]">Dasar</Badge>
                      </TableCell>
                      <TableCell class="font-mono text-muted-foreground">
                        {{ u.barcode || '—' }}
                      </TableCell>
                      <TableCell class="text-right font-mono text-muted-foreground">
                        1 {{ u.unit_code }} = {{ qtyFormat.format(u.conversion_value) }} {{ baseUnit }}
                      </TableCell>
                      <TableCell class="text-right font-mono font-semibold">
                        {{ qtyFormat.format(u.converted_quantity) }} {{ u.unit_code }}
                      </TableCell>
                    </TableRow>
                    <TableRow v-if="detail.unit_conversions.length === 0">
                      <TableCell colspan="4" class="h-20 text-center text-xs text-muted-foreground">
                        Data satuan tidak tersedia.
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>
            </TabsContent>

            <!-- Tab 3: Batch & Kedaluwarsa Aktif -->
            <TabsContent value="batches" class="mt-3 space-y-2">
              <div class="rounded-lg border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead class="text-xs">No. Batch</TableHead>
                      <TableHead class="text-xs">Tanggal Kedaluwarsa</TableHead>
                      <TableHead class="text-xs text-right">Diterima</TableHead>
                      <TableHead class="text-xs text-right">Sisa Batch</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow v-for="b in detail.active_batches" :key="b.id" class="text-xs">
                      <TableCell class="font-mono font-medium">{{ b.batch_number || '-' }}</TableCell>
                      <TableCell>{{ b.expiry_date ? dateFormat.format(new Date(b.expiry_date)) : '—' }}</TableCell>
                      <TableCell class="text-right font-mono text-muted-foreground">
                        {{ qtyFormat.format(b.qty_received) }} {{ baseUnit }}
                      </TableCell>
                      <TableCell class="text-right font-mono font-semibold">
                        {{ qtyFormat.format(b.qty_remaining) }} {{ baseUnit }}
                      </TableCell>
                    </TableRow>
                    <TableRow v-if="detail.active_batches.length === 0">
                      <TableCell colspan="4" class="h-20 text-center text-xs text-muted-foreground">
                        Tidak ada batch aktif dengan sisa stok di gudang ini.
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>
              <div class="flex justify-end">
                <Button variant="link" size="sm" class="h-auto p-0 text-xs gap-1" @click="openBatchMonitoring">
                  Buka Monitoring Batch & Kedaluwarsa <ArrowRight class="size-3" />
                </Button>
              </div>
            </TabsContent>

            <!-- Tab 4: Barang Masuk (In-Transit Transfer & Open PO) -->
            <TabsContent value="incoming" class="mt-3 space-y-4">
              <div>
                <h4 class="text-xs font-semibold text-foreground mb-2 flex items-center gap-1.5">
                  <Truck class="size-3.5 text-sky-600" /> Transfer Dalam Perjalanan (Shipped)
                </h4>
                <div class="rounded-lg border overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead class="text-xs">No. Transfer</TableHead>
                        <TableHead class="text-xs">Tanggal</TableHead>
                        <TableHead class="text-xs">Gudang Asal</TableHead>
                        <TableHead class="text-xs text-right">Qty Dikirim</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      <TableRow v-for="tr in detail.incoming_transfers" :key="tr.id" class="text-xs">
                        <TableCell class="font-mono font-medium">{{ tr.document_number }}</TableCell>
                        <TableCell>{{ dateFormat.format(new Date(tr.transfer_date)) }}</TableCell>
                        <TableCell>{{ tr.from_warehouse_name }}</TableCell>
                        <TableCell class="text-right font-mono font-semibold text-sky-700 dark:text-sky-300">
                          +{{ qtyFormat.format(tr.base_quantity) }} {{ baseUnit }}
                        </TableCell>
                      </TableRow>
                      <TableRow v-if="detail.incoming_transfers.length === 0">
                        <TableCell colspan="4" class="h-14 text-center text-xs text-muted-foreground">
                          Tidak ada transfer dalam perjalanan.
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
              </div>

              <div>
                <h4 class="text-xs font-semibold text-foreground mb-2 flex items-center gap-1.5">
                  <PackageCheck class="size-3.5 text-indigo-600" /> Purchase Order Terbuka (On Order)
                </h4>
                <div class="rounded-lg border overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead class="text-xs">No. PO</TableHead>
                        <TableHead class="text-xs">Pemasok</TableHead>
                        <TableHead class="text-xs">Estimasi Tiba</TableHead>
                        <TableHead class="text-xs text-right">Sisa Belum Diterima</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      <TableRow v-for="po in detail.open_purchase_orders" :key="po.id" class="text-xs">
                        <TableCell class="font-mono font-medium">{{ po.document_number }}</TableCell>
                        <TableCell>{{ po.supplier_name || '—' }}</TableCell>
                        <TableCell>{{ po.expected_date ? dateFormat.format(new Date(po.expected_date)) : '—' }}</TableCell>
                        <TableCell class="text-right font-mono font-semibold text-indigo-700 dark:text-indigo-300">
                          +{{ qtyFormat.format(po.remaining_base_quantity) }} {{ baseUnit }}
                        </TableCell>
                      </TableRow>
                      <TableRow v-if="detail.open_purchase_orders.length === 0">
                        <TableCell colspan="4" class="h-14 text-center text-xs text-muted-foreground">
                          Tidak ada Purchase Order terbuka untuk item ini.
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </template>
      </div>

      <DialogFooter class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t">
        <div class="flex flex-wrap items-center gap-2">
          <Button
            v-if="canQuickRestock && stock"
            variant="outline"
            size="sm"
            class="gap-1.5 text-primary border-primary/30 hover:bg-primary/5"
            @click="() => { if (stock) { open = false; emit('quickRestock', stock) } }"
          >
            <ArrowRightLeft class="size-3.5" /> Isi Ulang Outlet
          </Button>
          <Button
            v-if="canEditThreshold && stock"
            variant="outline"
            size="sm"
            class="gap-1.5"
            @click="handleEditThreshold"
          >
            <SlidersHorizontal class="size-3.5" /> Atur Batas Min/Max
          </Button>
          <div v-else-if="!canQuickRestock" class="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Boxes class="size-3.5" /> Data real-time dari buku besar stok
          </div>
        </div>
        <Button variant="default" size="sm" @click="open = false">Tutup</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
