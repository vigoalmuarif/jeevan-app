<script setup lang="ts">
import { computed, ref } from 'vue'
import { toast } from 'vue-sonner'
import { useDataTable } from '@/core/composables/useDataTable'
import { useCan } from '@/core/composables/useCan'
import type { DataTableFilterDef } from '@/core/types/data-table.types'
import { Button } from '@/components/ui/button'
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
import DataTableToolbar from '@/components/data-table/DataTableToolbar.vue'
import DataTable from '@/components/data-table/DataTable.vue'
import DataTablePagination from '@/components/data-table/DataTablePagination.vue'
import { Add01Icon, Ticket02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { voucherColumns } from '../../config/voucher-columns'
import { promotionService } from '../../services/promotion.service'
import { voucherService } from '../../services/voucher.service'
import type { PromotionFormOptions } from '../../types/promotion.types'
import type { Voucher } from '../../types/voucher.types'
import { extractApiError } from '../../utils/format'
import VoucherFormDialog from './VoucherFormDialog.vue'
import VoucherCodesDialog from './VoucherCodesDialog.vue'

const { can } = useCan()
const canManage = computed(() => can('sales.voucher.manage'))

const codeTypeFilter = ref<string>()
const scheduleStatusFilter = ref<string>()
const activeFilter = ref<string>()

const formOptions = ref<PromotionFormOptions>({
  branches: [],
  price_lists: [],
})
const optionsLoaded = ref(false)

async function ensureFormOptionsLoaded() {
  if (optionsLoaded.value) return
  try {
    formOptions.value = await promotionService.options()
    optionsLoaded.value = true
  } catch {
    // Keep empty fallback options
  }
}

const formOpen = ref(false)
const editingVoucher = ref<Voucher | null>(null)
const codesOpen = ref(false)
const codesVoucher = ref<Voucher | null>(null)
const deleteOpen = ref(false)
const deletingVoucher = ref<Voucher | null>(null)
const deleteLoading = ref(false)

const filters: DataTableFilterDef[] = [
  {
    id: 'code_type',
    label: 'Jenis Kode',
    value: codeTypeFilter,
    format: (v) => (v === 'public_single' ? 'Kode Umum' : 'Kode Unik Massal'),
  },
  {
    id: 'schedule_status',
    label: 'Jadwal',
    value: scheduleStatusFilter,
    format: (v) => (v === 'running' ? 'Berjalan' : v === 'scheduled' ? 'Terjadwal' : 'Berakhir'),
  },
  {
    id: 'is_active',
    label: 'Status',
    value: activeFilter,
    format: (v) => (v === 'true' ? 'Aktif' : 'Nonaktif'),
  },
]

const columns = voucherColumns({
  onManageCodes: (row) => {
    codesVoucher.value = row
    codesOpen.value = true
  },
  onEdit: (row) => {
    if (!canManage.value) {
      toast.warning('Anda tidak memiliki izin mengubah voucher.')
      return
    }
    void ensureFormOptionsLoaded()
    editingVoucher.value = row
    formOpen.value = true
  },
  onToggleActive: async (row) => {
    if (!canManage.value) {
      toast.warning('Anda tidak memiliki izin mengubah status voucher.')
      return
    }
    try {
      await voucherService.update(row.id, { is_active: !row.is_active })
      toast.success(row.is_active ? 'Voucher dinonaktifkan.' : 'Voucher diaktifkan.')
      refetch()
    } catch (err) {
      toast.error(extractApiError(err, 'Gagal memperbarui status voucher.'))
    }
  },
  onDelete: (row) => {
    if (!canManage.value) {
      toast.warning('Anda tidak memiliki izin menghapus voucher.')
      return
    }
    deletingVoucher.value = row
    deleteOpen.value = true
  },
})

const { table, refetch, loading, total, search, clearFilter, clearAllFilters, fetchError } =
  useDataTable<Voucher>({
    endpoint: '/sales/vouchers',
    columns,
    filters,
  })

const formattedTotal = computed(() => new Intl.NumberFormat('id-ID').format(total.value))

function openCreateDialog() {
  void ensureFormOptionsLoaded()
  editingVoucher.value = null
  formOpen.value = true
}

async function confirmDelete() {
  if (!deletingVoucher.value || deleteLoading.value) return
  deleteLoading.value = true
  try {
    const res = await voucherService.destroy(deletingVoucher.value.id)
    toast.success(res.message || 'Voucher berhasil dihapus.')
    deleteOpen.value = false
    deletingVoucher.value = null
    refetch()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal menghapus voucher.'))
  } finally {
    deleteLoading.value = false
  }
}
</script>

<template>
  <main class="flex flex-col gap-6">
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div class="flex items-start gap-3">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <HugeiconsIcon :icon="Ticket02Icon" aria-hidden="true" />
        </div>
        <div class="flex flex-col gap-1">
          <h1 class="text-2xl font-semibold tracking-tight">Voucher</h1>
          <p class="text-sm text-muted-foreground">
            Kelola kode voucher umum maupun kode unik sekali pakai untuk pelanggan yang dapat ditukarkan di kasir.
          </p>
        </div>
      </div>

      <div class="flex items-center justify-between gap-3 sm:justify-end">
        <p class="text-sm text-muted-foreground tabular-nums" aria-live="polite">
          <span class="font-medium text-foreground">{{ formattedTotal }}</span> voucher
        </p>
        <Button v-if="canManage" @click="openCreateDialog">
          <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" />
          Buat Voucher
        </Button>
      </div>
    </header>

    <div
      v-if="fetchError"
      class="rounded-xl border border-destructive/30 bg-destructive/5 p-4 flex items-center justify-between gap-3"
    >
      <p class="text-xs text-destructive">{{ fetchError }}</p>
      <Button type="button" variant="outline" size="xs" @click="refetch">Coba Lagi</Button>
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
        <Select v-model="codeTypeFilter">
          <SelectTrigger class="h-8 w-[160px]">
            <SelectValue placeholder="Jenis Kode" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="public_single">Kode Umum</SelectItem>
            <SelectItem value="unique_batch">Kode Unik Massal</SelectItem>
          </SelectContent>
        </Select>

        <Select v-model="scheduleStatusFilter">
          <SelectTrigger class="h-8 w-[135px]">
            <SelectValue placeholder="Jadwal" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="running">Berjalan</SelectItem>
            <SelectItem value="scheduled">Terjadwal</SelectItem>
            <SelectItem value="expired">Berakhir</SelectItem>
          </SelectContent>
        </Select>

        <Select v-model="activeFilter">
          <SelectTrigger class="h-8 w-[125px]">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="true">Aktif</SelectItem>
            <SelectItem value="false">Nonaktif</SelectItem>
          </SelectContent>
        </Select>
      </template>
    </DataTableToolbar>

    <DataTable :table="table" :loading="loading" />
    <DataTablePagination :table="table" :total="total" />

    <VoucherFormDialog
      v-model:open="formOpen"
      :editing="editingVoucher"
      :options="formOptions"
      @saved="refetch()"
    />

    <VoucherCodesDialog
      v-model:open="codesOpen"
      :voucher="codesVoucher"
      @changed="refetch()"
    />

    <AlertDialog v-model:open="deleteOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus Voucher?</AlertDialogTitle>
          <AlertDialogDescription>
            Voucher <strong>{{ deletingVoucher?.name }}</strong> akan dihapus dan tidak dapat digunakan lagi.
            Riwayat transaksi yang pernah menggunakan voucher ini tetap tersimpan.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="deleteLoading">Batal</AlertDialogCancel>
          <Button variant="destructive" :disabled="deleteLoading" @click="confirmDelete">
            {{ deleteLoading ? 'Menghapus...' : 'Ya, Hapus' }}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </main>
</template>
