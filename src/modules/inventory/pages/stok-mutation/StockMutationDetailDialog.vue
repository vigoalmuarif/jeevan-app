<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { AlertCircle, BookOpen, CalendarClock, FileText, MapPin, User } from '@lucide/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { StockMutationListItem } from '@/core/types/stock-mutation.types'
import { normalizeError } from '@/lib/errors'
import { getMutationTypeMeta } from '../../config/mutation-type-meta'
import { WAREHOUSE_ROLE_META } from '../../config/warehouse-stock-columns'
import { stockMutationService } from '../../services/stock-mutation.service'

const open = defineModel<boolean>('open', { default: false })

const props = defineProps<{
  mutationItem?: StockMutationListItem | null
}>()

const emit = defineEmits<{
  openStockCard: [item: StockMutationListItem]
}>()

const loading = ref(false)
const errorMessage = ref<string | null>(null)
const detail = ref<StockMutationListItem | null>(null)

const qtyFmt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })
const currencyFmt = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})
const dateFmt = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' })
const dateTimeFmt = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeStyle: 'short' })

const item = computed(() => detail.value ?? props.mutationItem ?? null)
const baseUnit = computed(() => item.value?.base_unit_code || item.value?.base_unit_name || '')
const typeMeta = computed(() => getMutationTypeMeta(item.value?.mutation_type ?? ''))
const roleMeta = computed(() => {
  const role = item.value?.warehouse_role ?? 'backroom'
  return WAREHOUSE_ROLE_META[role] ?? WAREHOUSE_ROLE_META.backroom
})
const branchSummary = computed(() => {
  const branches = item.value?.branches ?? []
  if (branches.length === 0) return 'Gudang Pusat (DC)'
  return branches.map(b => b.name).join(', ')
})

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—'
  const parsed = new Date(iso)
  return Number.isNaN(parsed.getTime()) ? iso : dateTimeFmt.format(parsed)
}

function formatDateOnly(iso?: string | null): string {
  if (!iso) return '—'
  const parts = iso.slice(0, 10).split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso
  return dateFmt.format(new Date(parts[0]!, parts[1]! - 1, parts[2]!))
}

async function loadDetail() {
  const id = props.mutationItem?.id
  if (!id) return

  loading.value = true
  errorMessage.value = null
  try {
    detail.value = await stockMutationService.getDetail(id)
  } catch (error) {
    errorMessage.value = normalizeError(error).message
  } finally {
    loading.value = false
  }
}

watch(
  [open, () => props.mutationItem?.id],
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

function handleOpenStockCard() {
  if (!item.value) return
  open.value = false
  emit('openStockCard', item.value)
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-2xl max-h-[88vh] flex flex-col gap-0 p-0 overflow-hidden">
      <DialogHeader class="px-6 pt-6 pb-4 border-b border-border/60">
        <div class="flex items-center gap-2.5 flex-wrap">
          <DialogTitle class="text-lg font-semibold tracking-tight">Detail Mutasi Stok</DialogTitle>
          <Badge v-if="item" variant="outline" :class="typeMeta.badgeClass" class="rounded-full text-xs font-medium px-2.5">
            {{ item.mutation_type_label || typeMeta.label }}
          </Badge>
        </div>
        <DialogDescription v-if="item" class="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <span class="font-medium text-foreground">{{ item.product_name }}</span>
          <span v-if="item.variant_name">· {{ item.variant_name }}</span>
          <span>·</span>
          <span class="tabular-nums">{{ item.sku }}</span>
          <span>·</span>
          <span class="tabular-nums">{{ formatDateTime(item.mutated_at) }}</span>
        </DialogDescription>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        <div v-if="loading && !item" class="space-y-3">
          <Skeleton class="h-20 w-full rounded-xl" />
          <Skeleton class="h-28 w-full rounded-xl" />
        </div>

        <Alert v-else-if="errorMessage" variant="destructive">
          <AlertCircle class="size-4" />
          <AlertTitle>Gagal memuat detail mutasi</AlertTitle>
          <AlertDescription class="flex items-center justify-between gap-2">
            <span>{{ errorMessage }}</span>
            <Button variant="outline" size="sm" @click="loadDetail">Coba lagi</Button>
          </AlertDescription>
        </Alert>

        <template v-if="item">
          <!-- Ringkasan Perubahan Kuantitas -->
          <div class="grid grid-cols-3 gap-3">
            <div class="rounded-xl border border-border/70 bg-muted/20 p-3.5">
              <p class="text-xs text-muted-foreground">Stok Sebelum</p>
              <p class="mt-1.5 text-xl font-semibold tracking-tight tabular-nums text-foreground">
                {{ qtyFmt.format(item.quantity_before) }}
                <span class="text-xs font-normal text-muted-foreground">{{ baseUnit }}</span>
              </p>
            </div>
            <div class="rounded-xl border border-border/70 bg-muted/20 p-3.5">
              <p class="text-xs text-muted-foreground">Perubahan ({{ item.direction === 'in' ? 'Masuk' : 'Keluar' }})</p>
              <p
                class="mt-1.5 text-xl font-semibold tracking-tight tabular-nums"
                :class="item.quantity >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'"
              >
                {{ item.quantity > 0 ? '+' : '' }}{{ qtyFmt.format(item.quantity) }}
                <span class="text-xs font-normal text-muted-foreground">{{ baseUnit }}</span>
              </p>
            </div>
            <div class="rounded-xl border border-border/70 bg-muted/20 p-3.5">
              <p class="text-xs text-muted-foreground">Stok Sesudah</p>
              <p class="mt-1.5 text-xl font-semibold tracking-tight tabular-nums text-primary">
                {{ qtyFmt.format(item.quantity_after) }}
                <span class="text-xs font-normal text-muted-foreground">{{ baseUnit }}</span>
              </p>
            </div>
          </div>

          <!-- Informasi Biaya / HPP -->
          <div
            v-if="item.can_view_cost && item.unit_cost !== null"
            class="grid grid-cols-3 gap-3 rounded-xl border border-border/70 bg-card p-3.5"
          >
            <div>
              <p class="text-xs text-muted-foreground">HPP / Unit</p>
              <p class="mt-1 text-sm font-semibold tabular-nums text-foreground">
                {{ currencyFmt.format(item.unit_cost) }}
              </p>
            </div>
            <div>
              <p class="text-xs text-muted-foreground">Nilai Mutasi</p>
              <p
                class="mt-1 text-sm font-semibold tabular-nums"
                :class="(item.total_cost ?? 0) >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'"
              >
                {{ (item.total_cost ?? 0) > 0 ? '+' : '' }}{{ currencyFmt.format(item.total_cost ?? 0) }}
              </p>
            </div>
            <div>
              <p class="text-xs text-muted-foreground">HPP Rata-rata Sesudah</p>
              <p class="mt-1 text-sm font-semibold tabular-nums text-foreground">
                {{ item.avg_cost_after !== null ? currencyFmt.format(item.avg_cost_after) : '—' }}
              </p>
            </div>
          </div>

          <!-- Metadata Lokasi & Referensi -->
          <div class="rounded-xl border border-border/70 bg-card p-4 space-y-3.5">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div class="space-y-1">
                <p class="text-xs text-muted-foreground flex items-center gap-1.5">
                  <MapPin class="size-3.5" /> Gudang &amp; Peran Lokasi
                </p>
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="font-medium text-foreground">{{ item.warehouse_name }}</span>
                  <span v-if="item.warehouse_code" class="text-xs text-muted-foreground">({{ item.warehouse_code }})</span>
                  <Badge variant="outline" class="rounded-full text-[10px] px-2 py-0" :class="roleMeta.className">
                    {{ roleMeta.label }}
                  </Badge>
                </div>
              </div>
              <div class="space-y-1">
                <p class="text-xs text-muted-foreground">Cabang Terafiliasi</p>
                <p class="font-medium text-foreground">{{ branchSummary }}</p>
              </div>
              <div class="space-y-1">
                <p class="text-xs text-muted-foreground flex items-center gap-1.5">
                  <FileText class="size-3.5" /> Referensi Dokumen
                </p>
                <p class="font-medium text-foreground tabular-nums">
                  {{ item.reference_number || '—' }}
                  <span v-if="item.reference_type" class="ml-1 text-xs font-normal text-muted-foreground">({{ item.reference_type }})</span>
                </p>
              </div>
              <div class="space-y-1">
                <p class="text-xs text-muted-foreground flex items-center gap-1.5">
                  <User class="size-3.5" /> Dicatat Oleh
                </p>
                <p class="font-medium text-foreground">{{ item.actor_name || 'Sistem' }}</p>
              </div>
            </div>

            <template v-if="item.notes">
              <Separator />
              <div class="space-y-1">
                <p class="text-xs text-muted-foreground">Catatan</p>
                <p class="text-sm text-foreground whitespace-pre-wrap leading-relaxed">{{ item.notes }}</p>
              </div>
            </template>
          </div>

          <!-- Jejak Batch / Lot -->
          <div class="space-y-2.5">
            <h4 class="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <CalendarClock class="size-3.5 text-primary" />
              Jejak Batch / Lot ({{ item.batches.length }})
            </h4>
            <div class="rounded-xl border border-border/70 overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow class="bg-muted/30 hover:bg-muted/30">
                    <TableHead class="text-xs font-medium">No. Batch</TableHead>
                    <TableHead class="text-xs font-medium">Kedaluwarsa</TableHead>
                    <TableHead class="text-xs font-medium text-right">Qty Batch</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow v-for="batch in item.batches" :key="batch.stock_batch_id" class="text-sm">
                    <TableCell class="font-medium tabular-nums">{{ batch.batch_number || '—' }}</TableCell>
                    <TableCell class="text-muted-foreground tabular-nums">{{ formatDateOnly(batch.expiry_date) }}</TableCell>
                    <TableCell
                      class="text-right font-semibold tabular-nums"
                      :class="batch.quantity >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'"
                    >
                      {{ batch.quantity > 0 ? '+' : '' }}{{ qtyFmt.format(batch.quantity) }}
                      <span class="text-xs font-normal text-muted-foreground ml-1">{{ baseUnit }}</span>
                    </TableCell>
                  </TableRow>
                  <TableRow v-if="item.batches.length === 0">
                    <TableCell colspan="3" class="h-14 text-center text-xs text-muted-foreground">
                      Mutasi ini tidak memiliki pencatatan nomor batch/lot spesifik.
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </div>
        </template>
      </div>

      <DialogFooter class="mx-0 mb-0 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-border/60 bg-muted/20 px-6 py-4">
        <Button
          v-if="item"
          variant="outline"
          size="sm"
          class="gap-1.5"
          @click="handleOpenStockCard"
        >
          <BookOpen class="size-3.5" /> Buka Kartu Stok Item Ini
        </Button>
        <div v-else />
        <Button variant="default" size="sm" @click="open = false">Tutup</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
