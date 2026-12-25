<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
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
import { Add01Icon, DiscountTag02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { salesDiscountColumns } from '../../config/sales-discount-columns'
import { discountService } from '../../services/discount.service'
import { salesService } from '../../services/sales.service'
import type { PosBranchOption, SalesDiscount } from '../../types/sales.types'
import { extractApiError } from '../../utils/format'
import SalesDiscountFormDialog from './SalesDiscountFormDialog.vue'

const { can } = useCan()
const canManage = computed(() => can('sales.discount.manage'))

const scopeFilter = ref<string>()
const typeFilter = ref<string>()
const activeFilter = ref<string>()
const branches = ref<PosBranchOption[]>([])

const formOpen = ref(false)
const editingDiscount = ref<SalesDiscount | null>(null)
const deleteOpen = ref(false)
const deletingDiscount = ref<SalesDiscount | null>(null)
const deleteLoading = ref(false)

const filters: DataTableFilterDef[] = [
  {
    id: 'scope',
    label: 'Cakupan',
    value: scopeFilter,
    format: (v) => (v === 'item' ? 'Per Item' : v === 'order' ? 'Per Nota' : 'Item & Nota'),
  },
  {
    id: 'discount_type',
    label: 'Tipe',
    value: typeFilter,
    format: (v) => (v === 'percentage' ? 'Persentase (%)' : 'Nominal (Rp)'),
  },
  {
    id: 'is_active',
    label: 'Status',
    value: activeFilter,
    format: (v) => (v === 'true' ? 'Aktif' : 'Nonaktif'),
  },
]

const columns = salesDiscountColumns({
  onEdit: (row) => {
    if (!canManage.value) {
      toast.warning('Anda tidak memiliki izin mengubah master diskon.')
      return
    }
    editingDiscount.value = row
    formOpen.value = true
  },
  onToggleActive: async (row) => {
    if (!canManage.value) {
      toast.warning('Anda tidak memiliki izin mengubah status diskon.')
      return
    }
    try {
      await discountService.update(row.id, { is_active: !row.is_active })
      toast.success(row.is_active ? 'Diskon dinonaktifkan.' : 'Diskon diaktifkan.')
      refetch()
    } catch (err) {
      toast.error(extractApiError(err, 'Gagal memperbarui status diskon.'))
    }
  },
  onDelete: (row) => {
    if (!canManage.value) {
      toast.warning('Anda tidak memiliki izin menghapus master diskon.')
      return
    }
    deletingDiscount.value = row
    deleteOpen.value = true
  },
})

const { table, refetch, loading, total, search, clearFilter, clearAllFilters, fetchError } =
  useDataTable<SalesDiscount>({
    endpoint: '/sales/discounts',
    columns,
    filters,
  })

const formattedTotal = computed(() => new Intl.NumberFormat('id-ID').format(total.value))

function openCreateDialog() {
  editingDiscount.value = null
  formOpen.value = true
}

async function confirmDelete() {
  if (!deletingDiscount.value || deleteLoading.value) return
  deleteLoading.value = true
  try {
    const res = await discountService.destroy(deletingDiscount.value.id)
    toast.success(res.message || 'Master diskon berhasil dihapus.')
    deleteOpen.value = false
    deletingDiscount.value = null
    refetch()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal menghapus master diskon.'))
  } finally {
    deleteLoading.value = false
  }
}

onMounted(async () => {
  try {
    const opts = await salesService.getPosOptions()
    branches.value = opts.branches ?? []
  } catch {
    branches.value = []
  }
})
</script>

<template>
  <main class="flex flex-col gap-6">
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div class="flex items-start gap-3">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <HugeiconsIcon :icon="DiscountTag02Icon" aria-hidden="true" />
        </div>
        <div class="flex flex-col gap-1">
          <h1 class="text-2xl font-semibold tracking-tight">Master Diskon</h1>
          <p class="text-sm text-muted-foreground">
            Kelola daftar pilihan diskon untuk kasir, batas maksimal potongan, dan aturan PIN Supervisor.
          </p>
        </div>
      </div>

      <div class="flex items-center justify-between gap-3 sm:justify-end">
        <p class="text-sm text-muted-foreground tabular-nums" aria-live="polite">
          <span class="font-medium text-foreground">{{ formattedTotal }}</span> diskon
        </p>
        <Button v-if="canManage" @click="openCreateDialog">
          <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" />
          Tambah Diskon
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
        <Select v-model="scopeFilter">
          <SelectTrigger class="h-8 w-[140px]">
            <SelectValue placeholder="Cakupan" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="both">Item &amp; Nota</SelectItem>
            <SelectItem value="order">Per Nota</SelectItem>
            <SelectItem value="item">Per Item</SelectItem>
          </SelectContent>
        </Select>

        <Select v-model="typeFilter">
          <SelectTrigger class="h-8 w-[145px]">
            <SelectValue placeholder="Tipe Potongan" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="percentage">Persentase (%)</SelectItem>
            <SelectItem value="fixed">Nominal (Rp)</SelectItem>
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

    <SalesDiscountFormDialog
      v-model:open="formOpen"
      :editing="editingDiscount"
      :branches="branches"
      @saved="refetch()"
    />

    <AlertDialog v-model:open="deleteOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus Master Diskon?</AlertDialogTitle>
          <AlertDialogDescription>
            Diskon <strong>{{ deletingDiscount?.name }}</strong> ({{ deletingDiscount?.code }}) akan dihapus.
            Riwayat transaksi yang pernah menggunakan diskon ini tetap tersimpan.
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
