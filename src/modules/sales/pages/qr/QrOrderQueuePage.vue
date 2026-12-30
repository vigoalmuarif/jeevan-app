<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import {
  Building2,
  CheckCircle2,
  Clock,
  QrCode,
  RefreshCw,
  Search,
  UtensilsCrossed,
  XCircle,
} from '@lucide/vue'
import { salesService } from '../../services/sales.service'
import { qrOrderService } from '../../services/qr-order.service'
import type { PosBranchOption } from '../../types/sales.types'
import type { QrOrderRequest, QrOrderSummary } from '../../types/qr-order.types'
import { extractApiError, formatDateTime, formatRupiah } from '../../utils/format'

function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const branches = ref<PosBranchOption[]>([])
const selectedBranchId = ref<number | null>(null)
const selectedDate = ref<string>(toLocalIsoDate(new Date()))
const statusFilter = ref<string>('all')
const searchQuery = ref('')

const loading = ref(true)
const orders = ref<QrOrderRequest[]>([])
const summary = ref<QrOrderSummary | null>(null)
const approvingId = ref<number | null>(null)

// Reject dialog
const rejectDialogOpen = ref(false)
const rejectTarget = ref<QrOrderRequest | null>(null)
const rejectReason = ref('')
const rejecting = ref(false)

let autoRefreshTimer: ReturnType<typeof setInterval> | null = null
const intFmt = new Intl.NumberFormat('id-ID')

function statusBadgeClass(status: string): string {
  switch (status) {
    case 'pending':
      return 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
    case 'approved':
      return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
    case 'rejected':
    case 'cancelled':
      return 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300'
    default:
      return 'border-border bg-muted text-muted-foreground'
  }
}

async function fetchOrders(silent = false) {
  if (!selectedBranchId.value) return
  if (!silent) loading.value = true
  try {
    const res = await qrOrderService.listOrders({
      branch_id: selectedBranchId.value,
      date: selectedDate.value,
      status: statusFilter.value === 'all' ? undefined : statusFilter.value,
      search: searchQuery.value.trim() || undefined,
    })
    orders.value = res.data
    summary.value = res.summary
  } catch (err) {
    if (!silent) toast.error(extractApiError(err, 'Gagal memuat pesanan QR.'))
  } finally {
    if (!silent) loading.value = false
  }
}

async function handleApprove(order: QrOrderRequest) {
  approvingId.value = order.id
  try {
    const res = await qrOrderService.approveOrder(order.id)
    toast.success(res.message)
    await fetchOrders()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal menerima pesanan QR.'))
  } finally {
    approvingId.value = null
  }
}

function openRejectDialog(order: QrOrderRequest) {
  rejectTarget.value = order
  rejectReason.value = ''
  rejectDialogOpen.value = true
}

async function handleConfirmReject() {
  if (!rejectTarget.value || rejectReason.value.trim().length < 3) {
    toast.warning('Alasan penolakan wajib diisi minimal 3 karakter.')
    return
  }

  rejecting.value = true
  try {
    const res = await qrOrderService.rejectOrder(rejectTarget.value.id, rejectReason.value.trim())
    toast.success(res.message)
    rejectDialogOpen.value = false
    await fetchOrders()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal menolak pesanan QR.'))
  } finally {
    rejecting.value = false
  }
}

let searchTimer: ReturnType<typeof setTimeout> | null = null
watch(searchQuery, () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => void fetchOrders(), 300)
})

watch([selectedBranchId, selectedDate, statusFilter], () => {
  void fetchOrders()
})

onMounted(async () => {
  try {
    const opts = await salesService.getPosOptions()
    branches.value = opts.branches
    if (opts.branches.length > 0) {
      selectedBranchId.value = opts.branches[0]!.id
    } else {
      loading.value = false
    }
  } catch {
    loading.value = false
  }

  autoRefreshTimer = setInterval(() => {
    void fetchOrders(true)
  }, 15000)
})

onUnmounted(() => {
  if (autoRefreshTimer) clearInterval(autoRefreshTimer)
})
</script>

<template>
  <main class="flex flex-col gap-6">
    <!-- Header -->
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div class="flex items-start gap-3.5">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary shadow-2xs">
          <QrCode class="size-5" aria-hidden="true" />
        </div>
        <div class="flex flex-col gap-0.5">
          <h1 class="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Pesanan QR Meja (Self-Order)
          </h1>
          <p class="text-sm text-muted-foreground">
            Tinjau pesanan mandiri dari tamu via QR meja, konfirmasi untuk menggabungkan ke Open Bill &amp; kirim ke dapur (KDS).
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <Select
          v-if="branches.length > 0"
          :model-value="selectedBranchId ? String(selectedBranchId) : ''"
          @update:model-value="(val) => (selectedBranchId = Number(val))"
        >
          <SelectTrigger class="h-9 w-[185px] bg-card text-xs">
            <Building2 class="size-3.5 mr-1.5 text-muted-foreground shrink-0" />
            <SelectValue placeholder="Pilih Cabang" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="b in branches" :key="b.id" :value="String(b.id)">
              {{ b.name }}
            </SelectItem>
          </SelectContent>
        </Select>

        <Input v-model="selectedDate" type="date" class="h-9 w-[150px] bg-card text-xs tabular-nums" />

        <Button variant="outline" size="icon" class="h-9 w-9" :disabled="loading" @click="fetchOrders(false)">
          <RefreshCw class="size-4" :class="{ 'animate-spin': loading }" />
        </Button>
      </div>
    </header>

    <!-- KPI Cards -->
    <section aria-label="Ringkasan pesanan QR" class="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
      <button
        type="button"
        class="flex flex-col justify-between rounded-xl border bg-card p-4 text-left transition-all cursor-pointer hover:border-amber-500/40"
        @click="statusFilter = statusFilter === 'pending' ? 'all' : 'pending'"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Menunggu Konfirmasi</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <Clock class="size-4" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {{ intFmt.format(summary?.pending_count ?? 0) }}
          </p>
          <p class="text-[11px] text-muted-foreground tabular-nums">
            Senilai {{ formatRupiah(summary?.pending_amount ?? 0) }}
          </p>
        </div>
      </button>

      <button
        type="button"
        class="flex flex-col justify-between rounded-xl border bg-card p-4 text-left transition-all cursor-pointer hover:border-emerald-500/40"
        @click="statusFilter = statusFilter === 'approved' ? 'all' : 'approved'"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Diterima &amp; Masuk Dapur</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 class="size-4" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {{ intFmt.format(summary?.approved_count ?? 0) }}
          </p>
          <p class="text-[11px] text-muted-foreground">Terkirim ke Open Bill / KDS</p>
        </div>
      </button>

      <button
        type="button"
        class="flex flex-col justify-between rounded-xl border bg-card p-4 text-left transition-all cursor-pointer hover:border-rose-500/40"
        @click="statusFilter = statusFilter === 'rejected' ? 'all' : 'rejected'"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Ditolak</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
            <XCircle class="size-4" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {{ intFmt.format(summary?.rejected_count ?? 0) }}
          </p>
          <p class="text-[11px] text-muted-foreground">Pesanan ditolak kasir</p>
        </div>
      </button>

      <div class="flex flex-col justify-between rounded-xl border bg-card p-4">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Total Pesanan QR</span>
          <span class="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <UtensilsCrossed class="size-4" />
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-0.5">
          <p class="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {{ intFmt.format(summary?.total ?? 0) }}
          </p>
          <p class="text-[11px] text-muted-foreground">Auto-refresh tiap 15 detik</p>
        </div>
      </div>
    </section>

    <!-- Filters -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="relative w-[260px]">
        <Search class="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
        <Input v-model="searchQuery" placeholder="Cari kode QR atau nama tamu..." class="h-9 pl-8 text-xs" />
      </div>

      <Select v-model="statusFilter">
        <SelectTrigger class="h-9 w-[175px] text-xs">
          <SelectValue placeholder="Semua Status" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Semua Status</SelectItem>
          <SelectItem value="pending">Menunggu Konfirmasi</SelectItem>
          <SelectItem value="approved">Diterima &amp; Diproses</SelectItem>
          <SelectItem value="rejected">Ditolak</SelectItem>
        </SelectContent>
      </Select>
    </div>

    <!-- Order List -->
    <div v-if="loading" class="space-y-3">
      <Skeleton v-for="n in 3" :key="n" class="h-28 rounded-xl" />
    </div>

    <div
      v-else-if="orders.length === 0"
      class="flex flex-col items-center justify-center rounded-2xl border border-dashed bg-muted/20 py-14 px-6 text-center"
    >
      <QrCode class="size-10 text-muted-foreground/60 mb-3" />
      <h3 class="text-sm font-semibold text-foreground">Belum ada pesanan QR pada tanggal ini</h3>
      <p class="mt-1 text-xs text-muted-foreground max-w-sm">
        Cetak QR pada menu <strong>Outlet &amp; Gudang → Denah &amp; Meja</strong> agar tamu dapat scan dan memesan langsung dari meja.
      </p>
    </div>

    <div v-else class="flex flex-col gap-3">
      <div
        v-for="order in orders"
        :key="order.id"
        class="rounded-xl border bg-card p-4 space-y-3"
      >
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <Badge variant="outline" class="border-primary/35 bg-primary/10 text-primary text-xs font-semibold">
                Meja {{ order.dining_table?.code ?? '-' }}
              </Badge>
              <span class="text-sm font-semibold text-foreground tabular-nums">{{ order.order_code }}</span>
              <Badge variant="outline" class="text-[11px]" :class="statusBadgeClass(order.status)">
                {{ order.status_label }}
              </Badge>
            </div>
            <p class="text-xs text-muted-foreground">
              {{ order.guest_name || 'Tamu Meja' }} · {{ order.guest_count }} pax
              <template v-if="order.created_at"> · {{ formatDateTime(order.created_at) }}</template>
            </p>
          </div>

          <div class="flex items-center gap-2">
            <span class="text-base font-semibold text-foreground tabular-nums">
              {{ formatRupiah(order.estimated_total) }}
            </span>

            <template v-if="order.status === 'pending'">
              <Button
                variant="outline"
                size="sm"
                class="h-8 text-xs text-rose-600 hover:text-rose-700"
                @click="openRejectDialog(order)"
              >
                Tolak
              </Button>
              <Button
                size="sm"
                class="h-8 gap-1.5 text-xs"
                :disabled="approvingId === order.id"
                @click="handleApprove(order)"
              >
                <Spinner v-if="approvingId === order.id" class="size-3.5" />
                <CheckCircle2 v-else class="size-3.5" />
                Terima &amp; Kirim Dapur
              </Button>
            </template>
          </div>
        </div>

        <div class="rounded-lg bg-muted/40 p-3 space-y-1 text-xs">
          <div v-for="(item, idx) in order.items" :key="idx" class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <span class="font-medium text-foreground">{{ item.quantity }}× {{ item.item_name }}</span>
              <span v-if="item.variant_name" class="text-muted-foreground"> ({{ item.variant_name }})</span>
              <span v-if="item.modifiers.length > 0" class="text-muted-foreground">
                · +{{ item.modifiers.map((m) => m.name).join(', ') }}
              </span>
              <span v-if="item.notes" class="italic text-muted-foreground"> — "{{ item.notes }}"</span>
            </div>
            <span class="shrink-0 font-medium tabular-nums">{{ formatRupiah(item.line_total) }}</span>
          </div>
          <p v-if="order.notes" class="pt-1 border-t text-muted-foreground">
            Catatan pesanan: {{ order.notes }}
          </p>
          <p v-if="order.rejection_reason" class="pt-1 border-t text-rose-600">
            Alasan ditolak: {{ order.rejection_reason }}
          </p>
        </div>
      </div>
    </div>

    <!-- Reject Dialog -->
    <Dialog v-model:open="rejectDialogOpen">
      <DialogContent class="sm:max-w-[420px] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader class="px-6 py-4 border-b shrink-0">
          <DialogTitle>Tolak Pesanan QR {{ rejectTarget?.order_code }}</DialogTitle>
          <DialogDescription>
            Alasan penolakan akan ditampilkan pada halaman status pesanan tamu.
          </DialogDescription>
        </DialogHeader>
        <div class="px-6 py-4 space-y-2">
          <Label for="qr-reject-reason">Alasan Penolakan *</Label>
          <Textarea
            id="qr-reject-reason"
            v-model="rejectReason"
            rows="3"
            class="w-full"
            placeholder="Contoh: Bahan baku menu tersebut baru saja habis..."
          />
        </div>
        <DialogFooter class="mx-0 mb-0 px-6 py-4 border-t shrink-0 bg-muted/40">
          <Button variant="outline" :disabled="rejecting" @click="rejectDialogOpen = false">Batal</Button>
          <Button variant="destructive" :disabled="rejecting" @click="handleConfirmReject">
            <Spinner v-if="rejecting" class="mr-2 size-4" />
            Tolak Pesanan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </main>
</template>
