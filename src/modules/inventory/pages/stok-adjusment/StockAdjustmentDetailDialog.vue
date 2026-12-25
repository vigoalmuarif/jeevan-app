<script setup lang="ts">
import { computed } from 'vue'
import {
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  MapPin,
  Printer,
  User,
  XCircle,
} from '@lucide/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Separator } from '@/components/ui/separator'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useCan } from '@/core/composables/useCan'
import { ADJUSTMENT_REASON_META } from '../../config/stock-adjustment-columns'
import { WAREHOUSE_ROLE_META } from '../../config/warehouse-stock-columns'
import type { StockAdjustment } from '../../types/stock-adjustment.types'

const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ adjustment?: StockAdjustment }>()
const emit = defineEmits<{
  post: [adjustment: StockAdjustment]
  void: [adjustment: StockAdjustment]
}>()

const { can } = useCan()

const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long' })
const dateTimeFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
const quantityFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })
const currencyFormat = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})

const STATUS_META: Record<string, { label: string; className: string }> = {
  draft: { label: 'Draft', className: 'bg-amber-500/10 text-amber-700 border-amber-500/25 dark:text-amber-300' },
  posted: { label: 'Diposting', className: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/25 dark:text-emerald-300' },
  voided: { label: 'Dibatalkan (Void)', className: 'bg-rose-500/10 text-rose-700 border-rose-500/25 dark:text-rose-300' },
}

const statusMeta = computed(() => STATUS_META[props.adjustment?.status ?? 'draft'] ?? STATUS_META.draft!)
const reasonMeta = computed(() => ADJUSTMENT_REASON_META[props.adjustment?.reason ?? 'other'] ?? ADJUSTMENT_REASON_META.other!)
const roleMeta = computed(() => {
  const role = props.adjustment?.warehouse_role ?? 'backroom'
  return WAREHOUSE_ROLE_META[role] ?? WAREHOUSE_ROLE_META.backroom
})
const branchSummary = computed(() => {
  const branches = props.adjustment?.branches ?? []
  if (branches.length === 0) return 'Gudang Pusat (DC)'
  return branches.map(b => b.name).join(', ')
})
const isOpname = computed(() => props.adjustment?.adjustment_mode === 'opname')

function formatDateOnly(iso?: string | null): string {
  if (!iso) return '—'
  const parts = iso.slice(0, 10).split('-').map(Number)
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    return dateFormat.format(new Date(parts[0]!, parts[1]! - 1, parts[2]!))
  }
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : dateFormat.format(d)
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : dateTimeFormat.format(d)
}

function signedQty(value: number | string | undefined): string {
  const num = Number(value ?? 0)
  return `${num < 0 ? '−' : '+'}${quantityFormat.format(Math.abs(num))}`
}

function handlePrint() {
  window.print()
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-h-[90dvh] w-[calc(100vw-1.5rem)] max-w-[calc(100vw-1.5rem)] sm:max-w-4xl flex flex-col gap-0 p-0 overflow-hidden">
      <DialogHeader class="border-b border-border/60 px-6 pt-6 pb-4 pr-12">
        <div class="flex items-center gap-2.5 flex-wrap">
          <ClipboardCheck class="size-5 text-primary shrink-0" />
          <DialogTitle class="text-lg font-semibold tracking-tight tabular-nums">
            {{ adjustment?.document_number ?? 'Detail Penyesuaian Stok' }}
          </DialogTitle>
          <Badge v-if="adjustment" variant="outline" class="rounded-full text-xs font-medium px-2.5" :class="statusMeta.className">
            {{ statusMeta.label }}
          </Badge>
          <Badge v-if="adjustment" variant="outline" class="rounded-full text-xs font-medium px-2.5" :class="reasonMeta.className">
            {{ reasonMeta.label }}
          </Badge>
        </div>
        <DialogDescription class="mt-1 text-xs text-muted-foreground">
          Berita Acara {{ isOpname ? 'Stock Opname (Hitung Fisik)' : 'Penyesuaian Stok' }} dan dampaknya terhadap saldo persediaan.
        </DialogDescription>
      </DialogHeader>

      <div v-if="adjustment" class="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        <!-- Ringkasan Metadata -->
        <div class="rounded-xl border border-border/70 bg-muted/15 p-4 space-y-3.5">
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            <div class="space-y-1">
              <p class="text-xs text-muted-foreground flex items-center gap-1.5">
                <MapPin class="size-3.5" /> Gudang &amp; Lokasi
              </p>
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="font-medium text-foreground">{{ adjustment.warehouse_name }}</span>
                <Badge variant="outline" class="rounded-full text-[10px] px-2 py-0" :class="roleMeta.className">
                  {{ roleMeta.shortLabel }}
                </Badge>
              </div>
              <p class="text-xs text-muted-foreground">{{ branchSummary }}</p>
            </div>

            <div class="space-y-1">
              <p class="text-xs text-muted-foreground flex items-center gap-1.5">
                <Calendar class="size-3.5" /> Tanggal Dokumen
              </p>
              <p class="font-medium text-foreground tabular-nums">{{ formatDateOnly(adjustment.adjustment_date) }}</p>
              <p class="text-xs text-muted-foreground">
                Mode: {{ isOpname ? 'Stock Opname (Hitung Fisik)' : 'Koreksi Selisih (+/−)' }}
              </p>
            </div>

            <div class="space-y-1">
              <p class="text-xs text-muted-foreground flex items-center gap-1.5">
                <User class="size-3.5" /> Petugas &amp; Persetujuan
              </p>
              <p class="text-xs text-foreground">
                Dibuat: <strong>{{ adjustment.created_by_name || 'Sistem' }}</strong>
              </p>
              <p v-if="adjustment.posted_at" class="text-xs text-muted-foreground tabular-nums">
                Diposting: {{ adjustment.posted_by_name || 'Sistem' }} ({{ formatDateTime(adjustment.posted_at) }})
              </p>
              <p v-else class="text-xs text-muted-foreground">Belum diposting</p>
            </div>
          </div>

          <template v-if="adjustment.notes">
            <Separator />
            <div class="space-y-1">
              <p class="text-xs text-muted-foreground flex items-center gap-1.5">
                <FileText class="size-3.5" /> Catatan Dokumen
              </p>
              <p class="text-sm text-foreground whitespace-pre-wrap leading-relaxed">{{ adjustment.notes }}</p>
            </div>
          </template>
        </div>

        <!-- Tabel Rincian Item -->
        <section class="space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Rincian Item ({{ adjustment.items.length }})
            </h3>
            <span
              v-if="adjustment.can_view_cost && adjustment.total_value_impact !== null"
              class="text-xs text-muted-foreground tabular-nums"
            >
              Total Dampak Nilai:
              <strong
                class="ml-1"
                :class="adjustment.total_value_impact >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'"
              >
                {{ adjustment.total_value_impact > 0 ? '+' : '' }}{{ currencyFormat.format(adjustment.total_value_impact) }}
              </strong>
            </span>
          </div>

          <div class="rounded-xl border border-border/70 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow class="bg-muted/30 hover:bg-muted/30">
                  <TableHead class="text-xs font-medium">Produk &amp; SKU</TableHead>
                  <template v-if="isOpname">
                    <TableHead class="text-xs font-medium text-right">Stok Sistem</TableHead>
                    <TableHead class="text-xs font-medium text-right">Stok Fisik</TableHead>
                  </template>
                  <TableHead class="text-xs font-medium text-right">Selisih Input</TableHead>
                  <TableHead class="text-xs font-medium text-right">Dampak Dasar</TableHead>
                  <TableHead class="text-xs font-medium">Batch / Catatan</TableHead>
                  <TableHead v-if="adjustment.can_view_cost" class="text-xs font-medium text-right">HPP / Satuan</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow v-for="item in adjustment.items" :key="item.id ?? item.product_variant_id" class="text-sm">
                  <TableCell>
                    <div class="font-medium text-foreground">{{ item.product_name }}</div>
                    <div class="text-xs text-muted-foreground tabular-nums">
                      {{ item.variant_name || 'Default' }} · {{ item.sku }}
                    </div>
                  </TableCell>
                  <template v-if="isOpname">
                    <TableCell class="text-right text-muted-foreground tabular-nums whitespace-nowrap">
                      {{ item.system_quantity !== null && item.system_quantity !== undefined ? quantityFormat.format(item.system_quantity) : '—' }}
                    </TableCell>
                    <TableCell class="text-right font-medium text-foreground tabular-nums whitespace-nowrap">
                      {{ item.counted_quantity !== null && item.counted_quantity !== undefined ? `${quantityFormat.format(item.counted_quantity)} ${item.unit_code}` : '—' }}
                    </TableCell>
                  </template>
                  <TableCell
                    class="text-right font-semibold tabular-nums whitespace-nowrap"
                    :class="Number(item.unit_quantity) >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'"
                  >
                    {{ signedQty(item.unit_quantity) }} {{ item.unit_code }}
                  </TableCell>
                  <TableCell
                    class="text-right font-semibold tabular-nums whitespace-nowrap"
                    :class="Number(item.base_quantity ?? item.unit_quantity) >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'"
                  >
                    {{ signedQty(item.base_quantity ?? item.unit_quantity) }}
                    <span v-if="Number(item.conversion_rate ?? 1) !== 1" class="block text-[11px] font-normal text-muted-foreground">
                      × {{ quantityFormat.format(Number(item.conversion_rate)) }}
                    </span>
                  </TableCell>
                  <TableCell class="max-w-[200px]">
                    <div v-if="item.batch_number || item.expiry_date" class="flex flex-wrap gap-1 mb-0.5">
                      <Badge variant="secondary" class="rounded-full text-[10px] font-normal px-2 py-0 tabular-nums">
                        {{ item.batch_number || 'Batch' }}{{ item.expiry_date ? ` · Exp ${formatDateOnly(item.expiry_date)}` : '' }}
                      </Badge>
                    </div>
                    <p v-if="item.notes" class="text-xs text-muted-foreground truncate" :title="item.notes">
                      {{ item.notes }}
                    </p>
                    <span v-if="!item.batch_number && !item.expiry_date && !item.notes" class="text-xs text-muted-foreground">—</span>
                  </TableCell>
                  <TableCell v-if="adjustment.can_view_cost" class="text-right text-muted-foreground tabular-nums whitespace-nowrap">
                    {{ item.unit_cost !== null && item.unit_cost !== undefined ? currencyFormat.format(Number(item.unit_cost)) : '—' }}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </section>

        <!-- Info Void -->
        <Alert v-if="adjustment.status === 'voided'" variant="destructive">
          <XCircle class="size-4" />
          <AlertTitle>Dokumen Dibatalkan (Void)</AlertTitle>
          <AlertDescription class="text-xs space-y-0.5">
            <p>{{ adjustment.void_reason || 'Mutasi stok adjustment telah dibalik.' }}</p>
            <p v-if="adjustment.voided_at" class="text-muted-foreground tabular-nums">
              Oleh {{ adjustment.voided_by_name || 'Sistem' }} pada {{ formatDateTime(adjustment.voided_at) }}
            </p>
          </AlertDescription>
        </Alert>
      </div>

      <DialogFooter class="mx-0 mb-0 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-border/60 bg-muted/20 px-6 py-4 print:hidden">
        <Button variant="outline" size="sm" class="gap-1.5" @click="handlePrint">
          <Printer class="size-3.5" /> Cetak Berita Acara
        </Button>

        <div class="flex items-center gap-2">
          <Button
            v-if="adjustment?.status === 'draft' && can('inventory.adjustment.approve')"
            size="sm"
            class="gap-1.5"
            @click="emit('post', adjustment)"
          >
            <CheckCircle2 class="size-3.5" /> Posting Sekarang
          </Button>
          <Button
            v-if="adjustment?.status === 'posted' && can('inventory.adjustment.approve')"
            variant="destructive"
            size="sm"
            class="gap-1.5"
            @click="emit('void', adjustment)"
          >
            <XCircle class="size-3.5" /> Batalkan (Void)
          </Button>
          <Button variant="outline" size="sm" @click="open = false">Tutup</Button>
        </div>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
