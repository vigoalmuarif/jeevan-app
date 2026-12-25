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
import { Add01Icon, SparklesIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { promotionColumns } from '../../config/promotion-columns'
import { promotionService } from '../../services/promotion.service'
import type { Promotion, PromotionFormOptions } from '../../types/promotion.types'
import { extractApiError } from '../../utils/format'
import PromotionFormDialog from './PromotionFormDialog.vue'

const { can } = useCan()
const canManage = computed(() => can('sales.promotion.manage'))

const promoTypeFilter = ref<string>()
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
const editingPromo = ref<Promotion | null>(null)
const deleteOpen = ref(false)
const deletingPromo = ref<Promotion | null>(null)
const deleteLoading = ref(false)

const filters: DataTableFilterDef[] = [
  {
    id: 'promo_type',
    label: 'Mekanisme',
    value: promoTypeFilter,
    format: (v) =>
      v === 'item_discount'
        ? 'Diskon Item'
        : v === 'order_discount'
          ? 'Minimal Belanja'
          : v === 'bxgy'
            ? 'Buy X Get Y'
            : 'Mix & Match',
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

const columns = promotionColumns({
  onEdit: (row) => {
    if (!canManage.value) {
      toast.warning('Anda tidak memiliki izin mengubah promo otomatis.')
      return
    }
    void ensureFormOptionsLoaded()
    editingPromo.value = row
    formOpen.value = true
  },
  onToggleActive: async (row) => {
    if (!canManage.value) {
      toast.warning('Anda tidak memiliki izin mengubah status promo.')
      return
    }
    try {
      await promotionService.update(row.id, { is_active: !row.is_active })
      toast.success(row.is_active ? 'Promo dinonaktifkan.' : 'Promo diaktifkan.')
      refetch()
    } catch (err) {
      toast.error(extractApiError(err, 'Gagal memperbarui status promo.'))
    }
  },
  onDelete: (row) => {
    if (!canManage.value) {
      toast.warning('Anda tidak memiliki izin menghapus promo.')
      return
    }
    deletingPromo.value = row
    deleteOpen.value = true
  },
})

const { table, refetch, loading, total, search, clearFilter, clearAllFilters, fetchError } =
  useDataTable<Promotion>({
    endpoint: '/sales/promotions',
    columns,
    filters,
  })

const formattedTotal = computed(() => new Intl.NumberFormat('id-ID').format(total.value))

function openCreateDialog() {
  void ensureFormOptionsLoaded()
  editingPromo.value = null
  formOpen.value = true
}

async function confirmDelete() {
  if (!deletingPromo.value || deleteLoading.value) return
  deleteLoading.value = true
  try {
    const res = await promotionService.destroy(deletingPromo.value.id)
    toast.success(res.message || 'Promo otomatis berhasil dihapus.')
    deleteOpen.value = false
    deletingPromo.value = null
    refetch()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal menghapus promo.'))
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
          <HugeiconsIcon :icon="SparklesIcon" aria-hidden="true" />
        </div>
        <div class="flex flex-col gap-1">
          <h1 class="text-2xl font-semibold tracking-tight">Promo Otomatis</h1>
          <p class="text-sm text-muted-foreground">
            Kelola promo Happy Hour, diskon produk/kategori, Beli Gratis, dan harga paket yang otomatis berlaku di kasir.
          </p>
        </div>
      </div>

      <div class="flex items-center justify-between gap-3 sm:justify-end">
        <p class="text-sm text-muted-foreground tabular-nums" aria-live="polite">
          <span class="font-medium text-foreground">{{ formattedTotal }}</span> promo
        </p>
        <Button v-if="canManage" @click="openCreateDialog">
          <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" />
          Buat Promo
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
        <Select v-model="promoTypeFilter">
          <SelectTrigger class="h-8 w-[155px]">
            <SelectValue placeholder="Mekanisme" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="item_discount">Diskon Item</SelectItem>
            <SelectItem value="order_discount">Minimal Belanja</SelectItem>
            <SelectItem value="bxgy">Buy X Get Y</SelectItem>
            <SelectItem value="mix_match">Mix &amp; Match</SelectItem>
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

    <PromotionFormDialog
      v-model:open="formOpen"
      :editing="editingPromo"
      :options="formOptions"
      @saved="refetch()"
    />

    <AlertDialog v-model:open="deleteOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus Promo Otomatis?</AlertDialogTitle>
          <AlertDialogDescription>
            Promo <strong>{{ deletingPromo?.name }}</strong> ({{ deletingPromo?.code }}) akan dihapus.
            Riwayat transaksi yang pernah menggunakan promo ini tetap tersimpan.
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
