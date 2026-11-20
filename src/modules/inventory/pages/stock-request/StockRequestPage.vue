<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Add01Icon, Store01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import DataTable from '@/components/data-table/DataTable.vue'
import DataTablePagination from '@/components/data-table/DataTablePagination.vue'
import DataTableToolbar from '@/components/data-table/DataTableToolbar.vue'
import { useDataTable } from '@/core/composables/useDataTable'
import type { DataTableFilterDef } from '@/core/types/data-table.types'
import { useCan } from '@/core/composables/useCan'
import { normalizeError } from '@/lib/errors'
import { toast } from 'vue-sonner'
import { stockRequestService } from '../../services/stock-request.service'
import type {
  StockRequest,
  StockRequestListItem,
  StockRequestOptions,
} from '../../types/stock-request.types'
import { stockRequestColumns } from '../../config/stock-request-columns'
import StockRequestFormDialog from './StockRequestFormDialog.vue'
import StockRequestDetailDialog from './StockRequestDetailDialog.vue'

const { can } = useCan()

const options = ref<StockRequestOptions>({
  warehouses: [],
  branches: [],
  branch_warehouses: [],
})
const optionsLoading = ref(false)
const showForm = ref(false)
const showDetail = ref(false)
const selected = ref<StockRequestListItem>()
const detailId = ref<number>()

const branchFilter = ref<string>()
const warehouseFilter = ref<string>()
const statusFilter = ref<string>()

const statusLabels: Record<string, string> = {
  draft: 'Draft',
  submitted: 'Diajukan',
  approved: 'Disetujui',
  partial_transferred: 'Kirim Sebagian',
  transferred: 'Selesai Dikirim',
  rejected: 'Ditolak',
  cancelled: 'Dibatalkan',
}

const filters: DataTableFilterDef[] = [
  {
    id: 'branch_id',
    label: 'Cabang',
    value: branchFilter,
    format: (v) => options.value.branches.find((b) => String(b.id) === v)?.name ?? v,
  },
  {
    id: 'destination_warehouse_id',
    label: 'Gudang Tujuan',
    value: warehouseFilter,
    format: (v) => options.value.warehouses.find((w) => String(w.id) === v)?.name ?? v,
  },
  {
    id: 'status',
    label: 'Status',
    value: statusFilter,
    format: (v) => statusLabels[v] ?? v,
  },
]

const columns = stockRequestColumns({
  onShow: openDetail,
  onEdit: (row) => {
    selected.value = row
    showForm.value = true
  },
  onDelete: deleteDraft,
})

const { table, refetch, loading, total, search, clearFilter, clearAllFilters } = useDataTable({
  endpoint: '/stock-requests',
  columns,
  filters,
})

const formattedTotal = computed(() => new Intl.NumberFormat('id-ID').format(total.value))

async function loadOptions() {
  optionsLoading.value = true
  try {
    options.value = await stockRequestService.getOptions()
  } catch (e) {
    toast.error(normalizeError(e).message)
  } finally {
    optionsLoading.value = false
  }
}

function openCreate() {
  selected.value = undefined
  showForm.value = true
}

function openDetail(row: StockRequestListItem) {
  detailId.value = row.id
  showDetail.value = true
}

function handleEditFromDetail(req: StockRequest) {
  showDetail.value = false
  selected.value = req
  showForm.value = true
}

async function deleteDraft(row: StockRequestListItem) {
  if (!window.confirm(`Hapus draft permohonan ${row.document_number}?`)) return
  try {
    await stockRequestService.delete(row.id)
    toast.success('Draft permohonan stok berhasil dihapus.')
    await refetch()
  } catch (e) {
    toast.error(normalizeError(e).message)
  }
}

function onSaved(_request: StockRequest) {
  showForm.value = false
  void refetch()
}

onMounted(loadOptions)
</script>

<template>
  <main class="flex flex-col gap-6">
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div class="flex items-start gap-3">
        <div class="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <HugeiconsIcon :icon="Store01Icon" />
        </div>
        <div>
          <h1 class="text-2xl font-semibold">Permintaan Stok Cabang</h1>
          <p class="text-sm text-muted-foreground">
            Kelola permohonan pengisian stok barang dari cabang ke gudang pusat / penyedia.
          </p>
        </div>
      </div>
      <div class="flex items-center gap-3">
        <span class="text-sm text-muted-foreground">
          <b class="text-foreground">{{ formattedTotal }}</b> dokumen
        </span>
        <Button
          v-if="can('inventory.request.create') || can('inventory.transfer.create')"
          :disabled="optionsLoading"
          @click="openCreate"
        >
          <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" />
          Buat Permintaan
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
        <!-- Filter Cabang -->
        <Select v-model="branchFilter">
          <SelectTrigger class="h-8 w-[170px]">
            <SelectValue placeholder="Semua cabang" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="b in options.branches"
              :key="b.id"
              :value="String(b.id)"
            >
              {{ b.name }}
            </SelectItem>
          </SelectContent>
        </Select>

        <!-- Filter Gudang Tujuan -->
        <Select v-model="warehouseFilter">
          <SelectTrigger class="h-8 w-[170px]">
            <SelectValue placeholder="Gudang tujuan" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="w in options.warehouses"
              :key="w.id"
              :value="String(w.id)"
            >
              {{ w.name }}
            </SelectItem>
          </SelectContent>
        </Select>

        <!-- Filter Status -->
        <Select v-model="statusFilter">
          <SelectTrigger class="h-8 w-[160px]">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="draft">Draft</SelectItem>
            <SelectItem value="submitted">Diajukan</SelectItem>
            <SelectItem value="approved">Disetujui</SelectItem>
            <SelectItem value="partial_transferred">Kirim Sebagian</SelectItem>
            <SelectItem value="transferred">Selesai Dikirim</SelectItem>
            <SelectItem value="rejected">Ditolak</SelectItem>
            <SelectItem value="cancelled">Dibatalkan</SelectItem>
          </SelectContent>
        </Select>
      </template>
    </DataTableToolbar>

    <DataTable
      :table="table"
      :loading="loading"
      empty-text="Belum ada data permohonan stok cabang."
    />

    <DataTablePagination :table="table" :total="total" />

    <StockRequestFormDialog
      v-model:open="showForm"
      :selected-request="selected"
      :options="options"
      @saved="onSaved"
    />

    <StockRequestDetailDialog
      v-model:open="showDetail"
      :request-id="detailId"
      @changed="refetch"
      @edit="handleEditFromDetail"
    />
  </main>
</template>

