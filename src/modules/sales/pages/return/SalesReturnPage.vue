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
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import DataTableToolbar from '@/components/data-table/DataTableToolbar.vue'
import DataTable from '@/components/data-table/DataTable.vue'
import DataTablePagination from '@/components/data-table/DataTablePagination.vue'
import { Add01Icon, RotateClockwiseIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { salesReturnColumns } from '../../config/sales-return-columns'
import { salesService } from '../../services/sales.service'
import type {
  PosBranchOption,
  PosPaymentMethodOption,
  SalesReturn,
} from '../../types/sales.types'
import { extractApiError, formatRupiah } from '../../utils/format'
import SalesReturnFormDialog from './SalesReturnFormDialog.vue'
import SalesReturnDetailDialog from './SalesReturnDetailDialog.vue'

const { can } = useCan()

const statusFilter = ref<string>()
const returnTypeFilter = ref<string>()
const branchFilter = ref<string>()
const refundMethodFilter = ref<string>()

const branches = ref<PosBranchOption[]>([])
const paymentMethods = ref<PosPaymentMethodOption[]>([
  { value: 'cash', label: 'Tunai', is_cash: true },
  { value: 'qris', label: 'QRIS', is_cash: false },
  { value: 'bank_transfer', label: 'Transfer Bank', is_cash: false },
  { value: 'debit_card', label: 'Kartu Debit', is_cash: false },
  { value: 'credit_card', label: 'Kartu Kredit', is_cash: false },
  { value: 'ewallet', label: 'E-Wallet', is_cash: false },
])

const showFormDialog = ref(false)
const showDetailDialog = ref(false)
const selectedDetailId = ref<number | null>(null)
const showVoidDialog = ref(false)
const selectedVoidReturn = ref<SalesReturn | null>(null)
const voidReason = ref('')
const voidLoading = ref(false)

const canCreateReturn = computed(() => can('sales.pos.access') || can('sales.void'))

const columns = salesReturnColumns({
  onDetail: (record) => {
    selectedDetailId.value = record.id
    showDetailDialog.value = true
  },
  onVoid: (record) => {
    if (!can('sales.void')) {
      toast.warning('Anda tidak memiliki izin untuk membatalkan retur penjualan.')
      return
    }
    selectedVoidReturn.value = record
    voidReason.value = ''
    showVoidDialog.value = true
  },
})

const filters: DataTableFilterDef[] = [
  {
    id: 'return_type',
    label: 'Tipe',
    value: returnTypeFilter,
    format: (v) => (v === 'exchange' ? 'Tukar Barang' : 'Refund Dana'),
  },
  {
    id: 'status',
    label: 'Status',
    value: statusFilter,
    format: (v) => (v === 'completed' ? 'Selesai' : 'Dibatalkan'),
  },
  {
    id: 'branch_id',
    label: 'Cabang',
    value: branchFilter,
    format: (v) => branches.value.find((b) => String(b.id) === String(v))?.name ?? String(v),
  },
  {
    id: 'refund_method',
    label: 'Refund',
    value: refundMethodFilter,
    format: (v) => paymentMethods.value.find((m) => m.value === v)?.label ?? String(v),
  },
]

const { table, refetch, loading, total, search, clearFilter, clearAllFilters } =
  useDataTable<SalesReturn>({
    endpoint: '/sales/returns',
    columns,
    filters,
  })

const formattedTotal = computed(() => new Intl.NumberFormat('id-ID').format(total.value))

async function loadOptions() {
  try {
    const opts = await salesService.getPosOptions()
    branches.value = opts.branches
    if (opts.payment_methods.length > 0) {
      paymentMethods.value = opts.payment_methods
    }
  } catch {
    // fallback ke default payment methods
  }
}

async function handleConfirmVoid() {
  if (!selectedVoidReturn.value || voidReason.value.trim().length < 3) {
    toast.warning('Alasan pembatalan wajib diisi minimal 3 karakter.')
    return
  }

  voidLoading.value = true
  try {
    const res = await salesService.voidSalesReturn(selectedVoidReturn.value.id, voidReason.value.trim())
    toast.success(res.message || 'Retur penjualan berhasil dibatalkan.')
    showVoidDialog.value = false
    selectedVoidReturn.value = null
    voidReason.value = ''
    refetch()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal membatalkan retur penjualan.'))
  } finally {
    voidLoading.value = false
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
          <HugeiconsIcon :icon="RotateClockwiseIcon" aria-hidden="true" />
        </div>
        <div class="flex flex-col gap-1">
          <h1 class="text-2xl font-semibold tracking-tight">Retur Penjualan</h1>
          <p class="text-sm text-muted-foreground">
            Kelola pengembalian barang dari pelanggan, restock otomatis ke gudang, dan pengembalian dana (refund).
          </p>
        </div>
      </div>
      <div class="flex items-center justify-between gap-3 sm:justify-end">
        <p class="text-sm text-muted-foreground" aria-live="polite">
          <span class="font-medium text-foreground">{{ formattedTotal }}</span> retur
        </p>
        <Button v-if="canCreateReturn" @click="showFormDialog = true">
          <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" />
          Retur Baru
        </Button>
      </div>
    </header>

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
        <Select v-model="returnTypeFilter">
          <SelectTrigger class="h-8 w-[145px]">
            <SelectValue placeholder="Tipe Retur" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="refund">Refund Dana</SelectItem>
            <SelectItem value="exchange">Tukar Barang</SelectItem>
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

        <Select v-model="refundMethodFilter">
          <SelectTrigger class="h-8 w-[150px]">
            <SelectValue placeholder="Metode Refund" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="m in paymentMethods" :key="m.value" :value="m.value">
              {{ m.label }}
            </SelectItem>
          </SelectContent>
        </Select>
      </template>
    </DataTableToolbar>

    <DataTable :table="table" :loading="loading" />
    <DataTablePagination :table="table" :total="total" />

    <SalesReturnFormDialog
      v-model:open="showFormDialog"
      :payment-methods="paymentMethods"
      @created="refetch()"
    />

    <SalesReturnDetailDialog
      v-model:open="showDetailDialog"
      :return-id="selectedDetailId"
    />

    <AlertDialog v-model:open="showVoidDialog">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Batalkan Retur Penjualan?</AlertDialogTitle>
          <AlertDialogDescription>
            Retur
            <span class="font-semibold font-mono text-foreground">{{ selectedVoidReturn?.return_number }}</span>
            senilai
            <span class="font-semibold text-foreground">{{ formatRupiah(selectedVoidReturn?.total_refund ?? 0) }}</span>
            akan dibatalkan dan mutasi stok restock sebelumnya akan dibalikkan.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div class="space-y-1.5 py-1">
          <Label for="void-return-reason" class="text-xs">Alasan Pembatalan</Label>
          <Textarea
            id="void-return-reason"
            v-model="voidReason"
            rows="2"
            placeholder="Masukkan alasan pembatalan retur..."
            :disabled="voidLoading"
          />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="voidLoading">Batal</AlertDialogCancel>
          <Button
            variant="destructive"
            :disabled="voidLoading || voidReason.trim().length < 3"
            @click="handleConfirmVoid"
          >
            <Spinner v-if="voidLoading" class="mr-1.5" />
            Ya, Batalkan Retur
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </main>
</template>
