<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { toast } from 'vue-sonner'
import { useDataTable } from '@/core/composables/useDataTable'
import type { DataTableFilterDef } from '@/core/types/data-table.types'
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
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import MoneyInput from '@/components/ui/input-group/MoneyInput.vue'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import DataTableToolbar from '@/components/data-table/DataTableToolbar.vue'
import DataTable from '@/components/data-table/DataTable.vue'
import DataTablePagination from '@/components/data-table/DataTablePagination.vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Add01Icon, Clock01Icon } from '@hugeicons/core-free-icons'
import { cashierShiftColumns } from '../../config/cashier-shift-columns'
import { salesService } from '../../services/sales.service'
import OpenShiftDialog from '../../components/OpenShiftDialog.vue'
import CloseShiftDialog from '../../components/CloseShiftDialog.vue'
import type {
  CashierShift,
  CashierShiftSummary,
  CashMovementType,
  PosBranchOption,
} from '../../types/sales.types'
import { extractApiError } from '../../utils/format'

const branchFilter = ref<string>()
const statusFilter = ref<string>()
const branches = ref<PosBranchOption[]>([])

const openDialog = ref(false)
const closeDialog = ref(false)
const activeCloseShift = ref<CashierShift | null>(null)
const activeCloseSummary = ref<CashierShiftSummary | null>(null)

const movementDialog = ref(false)
const movementShiftId = ref<number | null>(null)
const movementType = ref<CashMovementType>('cash_in')
const movementAmount = ref<number | ''>(0)
const movementReason = ref('')
const movementSubmitting = ref(false)

async function promptClose(shift: CashierShift) {
  try {
    const detail = await salesService.showShift(shift.id)
    activeCloseShift.value = detail.data
    activeCloseSummary.value = detail.summary
    closeDialog.value = true
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal memuat ringkasan shift.'))
  }
}

function promptMovement(shift: CashierShift, type: CashMovementType) {
  movementShiftId.value = shift.id
  movementType.value = type
  movementAmount.value = 0
  movementReason.value = ''
  movementDialog.value = true
}

const columns = cashierShiftColumns({
  onMovement: ({ shift, type }) => promptMovement(shift, type),
  onClose: (shift) => void promptClose(shift),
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
    format: (v) => (v === 'open' ? 'Aktif (Buka)' : 'Ditutup'),
  },
]

const { table, refetch, loading, total, search, clearFilter, clearAllFilters } =
  useDataTable<CashierShift>({
    endpoint: '/sales/shifts',
    columns,
    filters,
  })

const formattedTotal = computed(() => new Intl.NumberFormat('id-ID').format(total.value))

async function loadOptions() {
  try {
    const opts = await salesService.getPosOptions()
    branches.value = opts.branches
  } catch {
    // non-fatal
  }
}

async function submitMovement() {
  if (!movementShiftId.value) return
  const amount = Number(movementAmount.value || 0)
  if (amount <= 0) {
    toast.warning('Nominal mutasi kas harus lebih besar dari Rp 0.')
    return
  }
  if (!movementReason.value.trim()) {
    toast.warning('Keterangan mutasi kas wajib diisi.')
    return
  }

  movementSubmitting.value = true
  try {
    await salesService.addShiftMovement(movementShiftId.value, {
      type: movementType.value,
      amount,
      reason: movementReason.value.trim(),
    })
    toast.success(
      movementType.value === 'cash_in'
        ? 'Kas masuk berhasil dicatat.'
        : 'Kas keluar berhasil dicatat.',
    )
    movementDialog.value = false
    refetch()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal mencatat mutasi kas.'))
  } finally {
    movementSubmitting.value = false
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
          <HugeiconsIcon :icon="Clock01Icon" aria-hidden="true" />
        </div>
        <div class="flex flex-col gap-1">
          <h1 class="text-2xl font-semibold tracking-tight">Shift Kasir</h1>
          <p class="text-sm text-muted-foreground">
            Kelola sesi buka/tutup laci kasir, mutasi kas masuk/keluar, dan rekonsiliasi selisih kas.
          </p>
        </div>
      </div>
      <div class="flex items-center justify-between gap-3 sm:justify-end">
        <p class="text-sm text-muted-foreground" aria-live="polite">
          <span class="font-medium text-foreground">{{ formattedTotal }}</span> shift
        </p>
        <Button @click="openDialog = true">
          <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" aria-hidden="true" />
          Buka Shift Baru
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
          <SelectTrigger class="h-8 w-[140px]">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="open">Aktif (Buka)</SelectItem>
            <SelectItem value="closed">Ditutup</SelectItem>
          </SelectContent>
        </Select>
      </template>
    </DataTableToolbar>

    <DataTable :table="table" :loading="loading" />
    <DataTablePagination :table="table" :total="total" />

    <OpenShiftDialog
      v-model:open="openDialog"
      :branches="branches"
      :default-branch-id="branches[0]?.id ?? null"
      @opened="refetch"
    />

    <CloseShiftDialog
      v-model:open="closeDialog"
      :shift="activeCloseShift"
      :summary="activeCloseSummary"
      @closed="refetch"
    />

    <Dialog v-model:open="movementDialog">
      <DialogContent class="max-w-md">
        <DialogHeader>
          <DialogTitle>{{ movementType === 'cash_in' ? 'Catat Kas Masuk' : 'Catat Kas Keluar' }}</DialogTitle>
          <DialogDescription>
            Mutasi kas manual ini akan memengaruhi perhitungan kas akhir saat tutup shift.
          </DialogDescription>
        </DialogHeader>
        <form class="space-y-4" @submit.prevent="submitMovement">
          <div class="space-y-1.5">
            <Label for="mov-amount">Nominal (Rp)</Label>
            <MoneyInput id="mov-amount" v-model="movementAmount" :disabled="movementSubmitting" />
          </div>
          <div class="space-y-1.5">
            <Label for="mov-reason">Keterangan</Label>
            <Input
              id="mov-reason"
              v-model="movementReason"
              placeholder="Contoh: Tambah uang kembalian / beli kebutuhan toko"
              :disabled="movementSubmitting"
              required
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" :disabled="movementSubmitting" @click="movementDialog = false">
              Batal
            </Button>
            <Button type="submit" :disabled="movementSubmitting || Number(movementAmount || 0) <= 0">
              <Spinner v-if="movementSubmitting" class="mr-1.5" />
              {{ movementSubmitting ? 'Menyimpan...' : 'Simpan Mutasi' }}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </main>
</template>
