<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Eye, RefreshCw, Search, XCircle } from '@lucide/vue'
import { salesService } from '../../services/sales.service'
import ReceiptDialog from '../../components/ReceiptDialog.vue'
import type {
  PaginatedMeta,
  PosBranchOption,
  SalesChannelSummaryItem,
  SalesTransaction,
} from '../../types/sales.types'
import { extractApiError, formatDateTime, formatRupiah } from '../../utils/format'

const loading = ref(false)
const errorMessage = ref('')
const transactions = ref<SalesTransaction[]>([])
const channelSummary = ref<SalesChannelSummaryItem[]>([])
const branches = ref<PosBranchOption[]>([])
const configuredDeliveryChannels = ref<string[]>([])
const meta = ref<PaginatedMeta>({ current_page: 1, per_page: 15, total: 0, last_page: 1 })

const search = ref('')
const branchId = ref<number | null>(null)
const status = ref('')
const orderType = ref('')
const salesChannel = ref('')
const page = ref(1)

const availableSalesChannels = computed(() => {
  const set = new Set<string>(configuredDeliveryChannels.value)
  for (const item of channelSummary.value) {
    if (item.sales_channel) set.add(item.sales_channel)
  }
  return Array.from(set).sort()
})

function isChannelCardActive(item: SalesChannelSummaryItem): boolean {
  if (item.sales_channel) {
    return orderType.value === item.order_type && salesChannel.value === item.sales_channel
  }
  return orderType.value === item.order_type && salesChannel.value === ''
}

function toggleChannelCard(item: SalesChannelSummaryItem) {
  if (isChannelCardActive(item)) {
    orderType.value = ''
    salesChannel.value = ''
    return
  }
  orderType.value = item.order_type
  salesChannel.value = item.sales_channel ?? ''
}

const selectedTx = ref<SalesTransaction | null>(null)
const receiptOpen = ref(false)

const voidOpen = ref(false)
const voidTarget = ref<SalesTransaction | null>(null)
const voidReason = ref('')
const voidSubmitting = ref(false)
const voidError = ref('')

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

async function fetchTransactions() {
  loading.value = true
  errorMessage.value = ''
  try {
    const res = await salesService.listTransactions({
      search: search.value.trim() || undefined,
      branch_id: branchId.value || undefined,
      status: status.value || undefined,
      order_type: orderType.value || undefined,
      sales_channel: salesChannel.value || undefined,
      page: page.value,
      per_page: 15,
    })
    transactions.value = res.data
    meta.value = res.meta
    channelSummary.value = res.channel_summary ?? []
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Gagal memuat riwayat penjualan.')
  } finally {
    loading.value = false
  }
}

async function openDetail(tx: SalesTransaction) {
  try {
    selectedTx.value = await salesService.showTransaction(tx.id)
    receiptOpen.value = true
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Gagal memuat detail transaksi.')
  }
}

function promptVoid(tx: SalesTransaction) {
  receiptOpen.value = false
  voidTarget.value = tx
  voidReason.value = ''
  voidError.value = ''
  voidOpen.value = true
}

async function confirmVoid() {
  if (!voidTarget.value) return
  if (voidReason.value.trim().length < 3) {
    voidError.value = 'Alasan pembatalan minimal 3 karakter.'
    return
  }

  voidSubmitting.value = true
  voidError.value = ''
  try {
    await salesService.voidTransaction(voidTarget.value.id, voidReason.value.trim())
    voidOpen.value = false
    await fetchTransactions()
  } catch (err) {
    voidError.value = extractApiError(err, 'Gagal membatalkan transaksi.')
  } finally {
    voidSubmitting.value = false
  }
}

watch([branchId, status, orderType, salesChannel], () => {
  page.value = 1
  fetchTransactions()
})

onMounted(async () => {
  await loadOptions()
  await fetchTransactions()
})
</script>

<template>
  <div class="space-y-6 p-6">
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold tracking-tight">Riwayat Penjualan</h1>
        <p class="text-sm text-muted-foreground">
          Daftar transaksi POS selesai dan dibatalkan ({{ meta.total }} transaksi).
        </p>
      </div>
      <div class="flex gap-2">
        <Button variant="outline" size="sm" :disabled="loading" @click="fetchTransactions">
          <RefreshCw class="w-4 h-4 mr-1.5" :class="{ 'animate-spin': loading }" />
          Muat Ulang
        </Button>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-3">
      <div class="relative flex-1 min-w-[220px] max-w-sm">
        <Search class="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          v-model="search"
          class="pl-9"
          placeholder="Cari no. struk, pelanggan, atau ref order (#F-123)..."
          @keyup.enter="page = 1; fetchTransactions()"
        />
      </div>

      <select
        v-model="branchId"
        class="h-9 rounded-md border border-input bg-background px-3 text-sm"
      >
        <option :value="null">Semua Cabang</option>
        <option v-for="b in branches" :key="b.id" :value="b.id">{{ b.name }}</option>
      </select>

      <select
        v-model="status"
        class="h-9 rounded-md border border-input bg-background px-3 text-sm"
      >
        <option value="">Semua Status</option>
        <option value="completed">Selesai</option>
        <option value="voided">Dibatalkan (Void)</option>
      </select>

      <select
        v-model="orderType"
        class="h-9 rounded-md border border-input bg-background px-3 text-sm"
      >
        <option value="">Semua Tipe Order</option>
        <option value="dine_in">Dine-in</option>
        <option value="takeaway">Takeaway</option>
        <option value="delivery">Delivery</option>
        <option value="retail">Reguler</option>
      </select>

      <select
        v-if="availableSalesChannels.length > 0"
        v-model="salesChannel"
        class="h-9 rounded-md border border-input bg-background px-3 text-sm"
      >
        <option value="">Semua Platform</option>
        <option v-for="ch in availableSalesChannels" :key="ch" :value="ch">{{ ch }}</option>
      </select>

      <Button size="sm" variant="secondary" @click="page = 1; fetchTransactions()">Cari</Button>
    </div>

    <!-- Ringkasan Omzet per Channel (Klik untuk filter cepat) -->
    <div v-if="channelSummary.length > 0" class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
      <button
        v-for="(item, idx) in channelSummary"
        :key="`${item.order_type}-${item.sales_channel ?? idx}`"
        type="button"
        class="rounded-xl border p-3 text-left transition-all"
        :class="
          isChannelCardActive(item)
            ? 'border-primary bg-primary/6 ring-1 ring-primary/25 shadow-2xs'
            : 'border-border/80 bg-card hover:border-border hover:bg-muted/30'
        "
        @click="toggleChannelCard(item)"
      >
        <div class="flex items-center justify-between gap-1">
          <span class="text-[11px] font-semibold text-muted-foreground truncate">{{ item.label }}</span>
          <Badge variant="secondary" class="h-4 px-1.5 text-[10px] tabular-nums shrink-0">
            {{ item.count }} trx
          </Badge>
        </div>
        <p class="mt-1 text-sm font-bold tracking-tight tabular-nums text-foreground">
          {{ formatRupiah(item.total) }}
        </p>
      </button>
    </div>

    <div v-if="errorMessage" class="p-4 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive text-sm flex justify-between items-center">
      <span>{{ errorMessage }}</span>
      <Button size="sm" variant="outline" @click="fetchTransactions">Coba Lagi</Button>
    </div>

    <div class="rounded-lg border bg-card overflow-x-auto">
      <table class="w-full text-sm">
        <thead class="bg-muted/40 border-b">
          <tr class="text-left">
            <th class="p-3 font-medium">No. Struk</th>
            <th class="p-3 font-medium">Waktu</th>
            <th class="p-3 font-medium">Cabang & Kasir</th>
            <th class="p-3 font-medium">Pelanggan</th>
            <th class="p-3 font-medium text-right">Total</th>
            <th class="p-3 font-medium">Status</th>
            <th class="p-3 font-medium text-right">Aksi</th>
          </tr>
        </thead>
        <tbody v-if="loading">
          <tr v-for="n in 5" :key="n" class="border-b">
            <td colspan="7" class="p-4">
              <div class="h-5 bg-muted animate-pulse rounded w-full" />
            </td>
          </tr>
        </tbody>
        <tbody v-else-if="transactions.length === 0">
          <tr>
            <td colspan="7" class="p-10 text-center text-muted-foreground">
              Belum ada transaksi penjualan yang tercatat.
            </td>
          </tr>
        </tbody>
        <tbody v-else>
          <tr v-for="tx in transactions" :key="tx.id" class="border-b hover:bg-muted/20">
            <td class="p-3">
              <div class="font-mono font-medium flex items-center gap-1.5 flex-wrap">
                <span>{{ tx.transaction_number }}</span>
                <Badge v-if="tx.queue_number" variant="outline" class="h-4 px-1.5 text-[10px] font-mono">
                  {{ tx.queue_number }}
                </Badge>
              </div>
              <div v-if="tx.order_type && tx.order_type !== 'retail'" class="mt-0.5">
                <Badge variant="secondary" class="h-4 px-1.5 text-[10px]">
                  {{ tx.order_type_label || tx.order_type }}<template v-if="tx.sales_channel"> · {{ tx.sales_channel }}</template><template v-if="tx.channel_order_ref"> ({{ tx.channel_order_ref }})</template>
                </Badge>
              </div>
            </td>
            <td class="p-3 text-muted-foreground">{{ formatDateTime(tx.sold_at || tx.created_at) }}</td>
            <td class="p-3">
              <div class="font-medium">{{ tx.branch?.name || '-' }}</div>
              <div class="text-xs text-muted-foreground">{{ tx.creator?.name || '-' }}</div>
            </td>
            <td class="p-3">{{ tx.customer?.name || 'Walk-in' }}</td>
            <td class="p-3 text-right">
              <div class="font-semibold tabular-nums">{{ formatRupiah(tx.grand_total) }}</div>
              <div v-if="(tx.service_charge_amount || 0) > 0" class="text-[10px] text-muted-foreground tabular-nums">
                SC {{ formatRupiah(tx.service_charge_amount || 0) }}
              </div>
            </td>
            <td class="p-3">
              <Badge :variant="tx.status === 'completed' ? 'default' : 'destructive'">
                {{ tx.status_label }}
              </Badge>
            </td>
            <td class="p-3 text-right">
              <div class="flex justify-end gap-1.5">
                <Button size="sm" variant="outline" @click="openDetail(tx)">
                  <Eye class="w-3.5 h-3.5 mr-1" />
                  Struk
                </Button>
                <Button
                  v-if="tx.status === 'completed'"
                  size="sm"
                  variant="ghost"
                  class="text-destructive hover:text-destructive"
                  @click="promptVoid(tx)"
                >
                  <XCircle class="w-3.5 h-3.5" />
                </Button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="meta.last_page > 1" class="flex items-center justify-between text-sm">
      <span class="text-muted-foreground">
        Halaman {{ meta.current_page }} dari {{ meta.last_page }}
      </span>
      <div class="flex gap-2">
        <Button
          size="sm"
          variant="outline"
          :disabled="page <= 1"
          @click="page--; fetchTransactions()"
        >
          Sebelumnya
        </Button>
        <Button
          size="sm"
          variant="outline"
          :disabled="page >= meta.last_page"
          @click="page++; fetchTransactions()"
        >
          Berikutnya
        </Button>
      </div>
    </div>

    <ReceiptDialog
      v-model:open="receiptOpen"
      :transaction="selectedTx"
      :allow-void="true"
      @void="promptVoid"
    />

    <Dialog v-model:open="voidOpen">
      <DialogContent class="max-w-md">
        <DialogHeader>
          <DialogTitle>Batalkan (Void) Transaksi</DialogTitle>
          <DialogDescription>
            Stok produk dari transaksi <strong>{{ voidTarget?.transaction_number }}</strong> akan dikembalikan ke gudang.
          </DialogDescription>
        </DialogHeader>
        <div class="space-y-3">
          <div v-if="voidError" class="p-3 rounded bg-destructive/10 text-destructive text-sm">
            {{ voidError }}
          </div>
          <div class="space-y-1.5">
            <Label for="void-reason">Alasan Pembatalan</Label>
            <Textarea
              id="void-reason"
              v-model="voidReason"
              rows="3"
              placeholder="Contoh: Pelanggan membatalkan pesanan / salah input item"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" @click="voidOpen = false">Batal</Button>
          <Button variant="destructive" :disabled="voidSubmitting" @click="confirmVoid">
            {{ voidSubmitting ? 'Memproses...' : 'Konfirmasi Void' }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
