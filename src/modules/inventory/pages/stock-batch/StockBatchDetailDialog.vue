<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { AlertCircle, AlertTriangle, CalendarClock, History, Trash2 } from '@lucide/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { normalizeError } from '@/lib/errors'
import { formatMutationType } from '../../config/mutation-type-meta'
import { WAREHOUSE_ROLE_META } from '../../config/warehouse-stock-columns'
import {
  stockBatchService,
  type StockBatchDetailResponse,
  type StockBatchItem,
} from '../../services/stock-batch.service'

const open = defineModel<boolean>('open', { default: false })

const props = defineProps<{
  batchItem?: StockBatchItem | null
  canWriteOff?: boolean
}>()

const emit = defineEmits<{
  writeOff: [item: StockBatchItem]
}>()

const loading = ref(false)
const errorMessage = ref<string | null>(null)
const detail = ref<StockBatchDetailResponse | null>(null)

const qtyFmt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })
const currencyFmt = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})
const dateFmt = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' })
const dateTimeFmt = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' })

const batch = computed(() => detail.value?.batch ?? props.batchItem ?? null)
const baseUnit = computed(() => batch.value?.base_unit_code || batch.value?.base_unit_name || '')
const roleMeta = computed(() => {
  const role = batch.value?.warehouse_role ?? 'backroom'
  return WAREHOUSE_ROLE_META[role] ?? WAREHOUSE_ROLE_META.backroom
})

function formatLocalDate(isoDate?: string | null): string {
  if (!isoDate) return '—'
  const parts = isoDate.slice(0, 10).split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate
  return dateFmt.format(new Date(parts[0]!, parts[1]! - 1, parts[2]!))
}

async function loadDetail() {
  const id = props.batchItem?.id
  if (!id) return
  loading.value = true
  errorMessage.value = null
  try {
    detail.value = await stockBatchService.getDetail(id)
  } catch (error) {
    errorMessage.value = normalizeError(error).message
  } finally {
    loading.value = false
  }
}

watch(
  [open, () => props.batchItem?.id],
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

function handleWriteOff() {
  if (!batch.value) return
  open.value = false
  emit('writeOff', batch.value)
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2 flex-wrap">
          <CalendarClock class="size-4 text-primary" />
          <span>{{ batch?.product_name ?? 'Detail Batch' }}</span>
          <Badge v-if="batch?.variant_name" variant="secondary" class="font-normal">
            {{ batch.variant_name }}
          </Badge>
        </DialogTitle>
        <DialogDescription v-if="batch" class="flex flex-wrap items-center gap-2 text-xs">
          <span class="font-mono">SKU: {{ batch.sku }}</span>
          <span>•</span>
          <span class="font-mono font-medium text-foreground">Batch: {{ batch.batch_number }}</span>
          <span>•</span>
          <span>{{ batch.warehouse_name }}</span>
          <Badge variant="outline" class="text-[10px] px-1.5 py-0" :class="roleMeta.className">
            {{ roleMeta.label }}
          </Badge>
        </DialogDescription>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto space-y-4 pr-1">
        <div v-if="loading" class="space-y-3 py-2">
          <div class="grid grid-cols-3 gap-3">
            <Skeleton class="h-20 w-full rounded-lg" />
            <Skeleton class="h-20 w-full rounded-lg" />
            <Skeleton class="h-20 w-full rounded-lg" />
          </div>
          <Skeleton class="h-44 w-full rounded-lg" />
        </div>

        <Alert v-else-if="errorMessage" variant="destructive">
          <AlertCircle class="size-4" />
          <AlertTitle>Gagal memuat detail batch</AlertTitle>
          <AlertDescription class="flex items-center justify-between gap-2">
            <span>{{ errorMessage }}</span>
            <Button variant="outline" size="sm" @click="loadDetail">Coba lagi</Button>
          </AlertDescription>
        </Alert>

        <template v-else-if="detail && batch">
          <Alert v-if="batch.has_drift" variant="destructive">
            <AlertTriangle class="size-4" />
            <AlertTitle>Terdeteksi Selisih Saldo Batch vs Stok Gudang</AlertTitle>
            <AlertDescription class="text-xs">
              Total seluruh batch aktif untuk varian ini di <strong>{{ batch.warehouse_name }}</strong> adalah
              <strong class="font-mono">{{ qtyFmt.format(batch.variant_batches_total) }} {{ baseUnit }}</strong>,
              sedangkan saldo <em>On Hand</em> tercatat
              <strong class="font-mono">{{ qtyFmt.format(batch.warehouse_on_hand) }} {{ baseUnit }}</strong>.
              Lakukan rekonsiliasi stok atau cek riwayat mutasi di bawah.
            </AlertDescription>
          </Alert>

          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div class="rounded-xl border bg-card p-3">
              <p class="text-xs text-muted-foreground">Kedaluwarsa</p>
              <p class="mt-1 text-sm font-bold text-foreground">{{ formatLocalDate(batch.expiry_date) }}</p>
              <p class="mt-0.5 text-[11px] text-muted-foreground">
                {{ batch.days_until_expiry < 0 ? `Lewat ${Math.abs(batch.days_until_expiry)} hari` : (batch.days_until_expiry === 0 ? 'Hari ini' : `${batch.days_until_expiry} hari lagi`) }}
              </p>
            </div>

            <div class="rounded-xl border bg-card p-3">
              <p class="text-xs text-muted-foreground">Sisa Batch</p>
              <p class="mt-1 text-lg font-bold font-mono tabular-nums">
                {{ qtyFmt.format(Number(batch.quantity)) }}
                <span class="text-xs font-sans font-normal text-muted-foreground">{{ baseUnit }}</span>
              </p>
              <p class="mt-0.5 text-[11px] text-muted-foreground">
                Diterima: {{ qtyFmt.format(Number(batch.qty_received)) }} {{ baseUnit }}
              </p>
            </div>

            <div class="rounded-xl border bg-card p-3">
              <p class="text-xs text-muted-foreground">Stok On Hand Gudang</p>
              <p class="mt-1 text-lg font-bold font-mono tabular-nums">
                {{ qtyFmt.format(batch.warehouse_on_hand) }}
                <span class="text-xs font-sans font-normal text-muted-foreground">{{ baseUnit }}</span>
              </p>
              <p class="mt-0.5 text-[11px] text-muted-foreground">
                Total batch: {{ qtyFmt.format(batch.variant_batches_total) }} {{ baseUnit }}
              </p>
            </div>

            <div class="rounded-xl border bg-card p-3">
              <p class="text-xs text-muted-foreground">
                {{ batch.can_view_cost ? 'Nilai Sisa Batch' : 'Status Rekonsiliasi' }}
              </p>
              <p v-if="batch.can_view_cost && batch.stock_value !== null" class="mt-1 text-sm font-bold font-mono tabular-nums">
                {{ currencyFmt.format(Number(batch.stock_value)) }}
              </p>
              <p v-else class="mt-1 text-sm font-semibold" :class="batch.has_drift ? 'text-destructive' : 'text-emerald-600'">
                {{ batch.has_drift ? 'Ada Selisih' : 'Sinkron' }}
              </p>
              <p v-if="batch.can_view_cost && batch.unit_cost !== null" class="mt-0.5 text-[11px] text-muted-foreground">
                HPP: {{ currencyFmt.format(Number(batch.unit_cost)) }} / {{ baseUnit || 'unit' }}
              </p>
            </div>
          </div>

          <div class="space-y-2">
            <h4 class="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <History class="size-3.5 text-primary" /> Riwayat Traceability Lot ({{ detail.mutations.length }})
            </h4>
            <div class="rounded-lg border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead class="text-xs">Waktu</TableHead>
                    <TableHead class="text-xs">Aktivitas</TableHead>
                    <TableHead class="text-xs">Referensi</TableHead>
                    <TableHead class="text-xs text-right">Mutasi Batch</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow v-for="m in detail.mutations" :key="m.id" class="text-xs">
                    <TableCell class="whitespace-nowrap text-muted-foreground">
                      {{ m.mutated_at ? dateTimeFmt.format(new Date(m.mutated_at)) : '—' }}
                    </TableCell>
                    <TableCell class="font-medium">
                      {{ formatMutationType(m.mutation_type) }}
                    </TableCell>
                    <TableCell class="font-mono text-muted-foreground">
                      {{ m.reference_number || m.notes || '—' }}
                    </TableCell>
                    <TableCell
                      class="text-right font-mono font-semibold whitespace-nowrap"
                      :class="m.quantity >= 0 ? 'text-emerald-600' : 'text-rose-600'"
                    >
                      {{ m.quantity >= 0 ? '+' : '' }}{{ qtyFmt.format(m.quantity) }} {{ baseUnit }}
                    </TableCell>
                  </TableRow>
                  <TableRow v-if="detail.mutations.length === 0">
                    <TableCell colspan="4" class="h-20 text-center text-xs text-muted-foreground">
                      Belum ada catatan pergerakan traceability untuk batch ini.
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </div>
        </template>
      </div>

      <DialogFooter class="flex items-center justify-between gap-2 border-t pt-2">
        <Button
          v-if="canWriteOff && batch && Number(batch.quantity) > 0"
          variant="destructive"
          size="sm"
          class="gap-1.5"
          @click="handleWriteOff"
        >
          <Trash2 class="size-3.5" /> Musnahkan (Write-Off)
        </Button>
        <div v-else />
        <Button variant="outline" size="sm" @click="open = false">Tutup</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
