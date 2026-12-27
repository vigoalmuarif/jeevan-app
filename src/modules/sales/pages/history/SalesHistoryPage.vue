<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { toast } from 'vue-sonner'
import { useDataTable } from '@/core/composables/useDataTable'
import { useCan } from '@/core/composables/useCan'
import type { DataTableFilterDef } from '@/core/types/data-table.types'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import DataTableToolbar from '@/components/data-table/DataTableToolbar.vue'
import DataTable from '@/components/data-table/DataTable.vue'
import DataTablePagination from '@/components/data-table/DataTablePagination.vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import { TransactionHistoryIcon } from '@hugeicons/core-free-icons'
import { salesHistoryColumns } from '../../config/sales-history-columns'
import { salesService } from '../../services/sales.service'
import ReceiptDialog from '../../components/ReceiptDialog.vue'
import type {
  PosBranchOption,
  SalesChannelSummaryItem,
  SalesTransaction,
} from '../../types/sales.types'
import { extractApiError, formatRupiah } from '../../utils/format'

const { can } = useCan()

const branchFilter = ref<string>()
const statusFilter = ref<string>()
const orderTypeFilter = ref<string>()
const salesChannelFilter = ref<string>()

const branches = ref<PosBranchOption[]>([])
const configuredDeliveryChannels = ref<string[]>([])
const channelSummary = ref<SalesChannelSummaryItem[]>([])

const selectedTx = ref<SalesTransaction | null>(null)
const receiptOpen = ref(false)

const voidOpen = ref(false)
const voidTarget = ref<SalesTransaction | null>(null)
const voidReason = ref('')
const voidSubmitting = ref(false)

const orderTypeLabels: Record<string, string> = {
  dine_in: 'Dine-in',
  takeaway: 'Takeaway',
  delivery: 'Delivery',
  retail: 'Reguler',
}

const availableSalesChannels = computed(() => {
  const set = new Set<string>(configuredDeliveryChannels.value)
  for (const item of channelSummary.value) {
    if (item.sales_channel) set.add(item.sales_channel)
  }
  return Array.from(set).sort()
})

function isChannelCardActive(item: SalesChannelSummaryItem): boolean {
  if (item.sales_channel) {
    return orderTypeFilter.value === item.order_type && salesChannelFilter.value === item.sales_channel
  }
  return orderTypeFilter.value === item.order_type && !salesChannelFilter.value
}

function toggleChannelCard(item: SalesChannelSummaryItem) {
  if (isChannelCardActive(item)) {
    orderTypeFilter.value = undefined
    salesChannelFilter.value = undefined
    return
  }
  orderTypeFilter.value = item.order_type
  salesChannelFilter.value = item.sales_channel ?? undefined
}

async function openDetail(tx: SalesTransaction) {
  try {
    selectedTx.value = await salesService.showTransaction(tx.id)
    receiptOpen.value = true
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal memuat detail transaksi.'))
  }
}

function promptVoid(tx: SalesTransaction) {
  if (!can('sales.void')) {
    toast.warning('Anda tidak memiliki izin untuk membatalkan transaksi penjualan.')
    return
  }
  receiptOpen.value = false
  voidTarget.value = tx
  voidReason.value = ''
  voidOpen.value = true
}

const columns = salesHistoryColumns({
  onDetail: (tx) => void openDetail(tx),
  onVoid: (tx) => promptVoid(tx),
})

const filters: DataTableFilterDef[] = [
  {
    id: 'branch_id',
    label: 'Cabang',
    value: branchFilter,
    format: (v) => branches.value.find((b) => String(b.id) === String(v))?.name ?? String(v),
  },
  {
    id: 'status',
    label: 'Status',
    value: statusFilter,
    format: (v) => (v === 'completed' ? 'Selesai' : 'Dibatalkan'),
  },
  {
    id: 'order_type',
    label: 'Tipe Order',
    value: orderTypeFilter,
    format: (v) => orderTypeLabels[String(v)] ?? String(v),
  },
  {
    id: 'sales_channel',
    label: 'Platform',
    value: salesChannelFilter,
    format: (v) => String(v),
  },
]

const { table, refetch, loading, total, search, clearFilter, clearAllFilters } =
  useDataTable<SalesTransaction>({
    endpoint: '/sales/transactions',
    columns,
    filters,
    onResponse: (res) => {
      channelSummary.value = Array.isArray(res.channel_summary)
        ? (res.channel_summary as SalesChannelSummaryItem[])
        : []
    },
  })

const formattedTotal = computed(() => new Intl.NumberFormat('id-ID').format(total.value))

async function loadOptions() {
  try {
    const opts = await salesService.getPosOptions()
    branches.value = opts.branches
    const names = new Set<string>()
    for (const cfg of Object.values(opts.branch_pos_configs ?? {})) {
      for (const ch of cfg.delivery_channels ?? []) {
        if (ch.name) names.add(ch.name)
      }
    }
    configuredDeliveryChannels.value = Array.from(names)
  } catch {
    // non-fatal
  }
}

async function confirmVoid() {
  if (!voidTarget.value) return
  if (voidReason.value.trim().length < 3) {
    toast.warning('Alasan pembatalan wajib diisi minimal 3 karakter.')
    return
  }

  voidSubmitting.value = true
  try {
    await salesService.voidTransaction(voidTarget.value.id, voidReason.value.trim())
    toast.success(`Transaksi ${voidTarget.value.transaction_number} berhasil dibatalkan.`)
    voidOpen.value = false
    voidTarget.value = null
    voidReason.value = ''
    refetch()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal membatalkan transaksi.'))
  } finally {
    voidSubmitting.value = false
  }
}

onMounted(() => {
  void loadOptions()
})
</script>

<template>
  <main class="flex flex-col gap-6">
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div class="flex items-start gap-3">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <HugeiconsIcon :icon="TransactionHistoryIcon" aria-hidden="true" />
        </div>
        <div class="flex flex-col gap-1">
          <h1 class="text-2xl font-semibold tracking-tight">Riwayat Penjualan</h1>
          <p class="text-sm text-muted-foreground">
            Daftar transaksi POS selesai dan dibatalkan, lengkap dengan cetak ulang struk dan ringkasan per channel.
          </p>
        </div>
      </div>
      <div class="flex items-center justify-between gap-3 sm:justify-end">
        <p class="text-sm text-muted-foreground" aria-live="polite">
          <span class="font-medium text-foreground">{{ formattedTotal }}</span> transaksi
        </p>
      </div>
    </header>

    <!-- Ringkasan Omzet per Channel (Klik untuk filter cepat) -->
    <div v-if="channelSummary.length > 0" class="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
      <button
        v-for="(item, idx) in channelSummary"
        :key="`${item.order_type}-${item.sales_channel ?? idx}`"
        type="button"
        class="rounded-xl border p-3 text-left transition-all"
        :class="
          isChannelCardActive(item)
            ? 'border-primary bg-primary/[0.06] ring-1 ring-primary/25 shadow-2xs'
            : 'border-border/80 bg-card hover:border-border hover:bg-muted/30'
        "
        @click="toggleChannelCard(item)"
      >
        <div class="flex items-center justify-between gap-1">
          <span class="truncate text-[11px] font-semibold text-muted-foreground">{{ item.label }}</span>
          <Badge variant="secondary" class="h-4 shrink-0 px-1.5 text-[10px] tabular-nums">
            {{ item.count }} trx
          </Badge>
        </div>
        <p class="mt-1 text-sm font-bold tracking-tight text-foreground tabular-nums">
          {{ formatRupiah(item.total) }}
        </p>
      </button>
    </div>

    <DataTableToolbar
      v-model:search="search"
      :table="table"
      :filters="filters"
      :on-clear-filter="clearFilter"
      :on-clear-all="clearAllFilters"
      :refresh="refetch"
      :loading="loading"
    >
      <template #filters>
        <Select v-if="branches.length > 0" v-model="branchFilter">
          <SelectTrigger class="h-8 w-[160px]">
            <SelectValue placeholder="Cabang" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="b in branches" :key="b.id" :value="String(b.id)">
              {{ b.name }}
            </SelectItem>
          </SelectContent>
        </Select>

        <Select v-model="statusFilter">
          <SelectTrigger class="h-8 w-[135px]">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="completed">Selesai</SelectItem>
            <SelectItem value="voided">Dibatalkan</SelectItem>
          </SelectContent>
        </Select>

        <Select v-model="orderTypeFilter">
          <SelectTrigger class="h-8 w-[145px]">
            <SelectValue placeholder="Tipe Order" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="dine_in">Dine-in</SelectItem>
            <SelectItem value="takeaway">Takeaway</SelectItem>
            <SelectItem value="delivery">Delivery</SelectItem>
            <SelectItem value="retail">Reguler</SelectItem>
          </SelectContent>
        </Select>

        <Select v-if="availableSalesChannels.length > 0" v-model="salesChannelFilter">
          <SelectTrigger class="h-8 w-[145px]">
            <SelectValue placeholder="Platform" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="ch in availableSalesChannels" :key="ch" :value="ch">
              {{ ch }}
            </SelectItem>
          </SelectContent>
        </Select>
      </template>
    </DataTableToolbar>

    <DataTable :table="table" :loading="loading" />
    <DataTablePagination :table="table" :total="total" />

    <ReceiptDialog
      v-model:open="receiptOpen"
      :transaction="selectedTx"
      :allow-void="can('sales.void')"
      @void="promptVoid"
    />

    <AlertDialog v-model:open="voidOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Batalkan (Void) Transaksi?</AlertDialogTitle>
          <AlertDialogDescription>
            Stok produk dari transaksi
            <span class="font-mono font-semibold text-foreground">{{ voidTarget?.transaction_number }}</span>
            senilai
            <span class="font-semibold text-foreground">{{ formatRupiah(voidTarget?.grand_total ?? 0) }}</span>
            akan dikembalikan ke gudang.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div class="space-y-1.5 py-1">
          <Label for="void-reason" class="text-xs">Alasan Pembatalan</Label>
          <Textarea
            id="void-reason"
            v-model="voidReason"
            rows="2"
            placeholder="Contoh: Pelanggan membatalkan pesanan / salah input item"
            :disabled="voidSubmitting"
          />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="voidSubmitting">Batal</AlertDialogCancel>
          <Button
            variant="destructive"
            :disabled="voidSubmitting || voidReason.trim().length < 3"
            @click="confirmVoid"
          >
            <Spinner v-if="voidSubmitting" class="mr-1.5" />
            Ya, Batalkan Transaksi
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </main>
</template>
