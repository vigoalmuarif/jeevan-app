<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { Add01Icon, UserMultiple02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { toast } from 'vue-sonner'
import DataTable from '@/components/data-table/DataTable.vue'
import DataTablePagination from '@/components/data-table/DataTablePagination.vue'
import DataTableToolbar from '@/components/data-table/DataTableToolbar.vue'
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import { useCan } from '@/core/composables/useCan'
import { useDataTable } from '@/core/composables/useDataTable'
import { useAuthStore } from '@/core/stores/auth.store'
import type { BranchCombobox } from '@/core/types/branch.types'
import type { DataTableFilterDef } from '@/core/types/data-table.types'
import type { WarehouseOption } from '@/core/types/warehouse.types'
import { normalizeError } from '@/lib/errors'
import { branchService } from '@/modules/operational/services/branch.service'
import { warehouseService } from '@/modules/operational/services/warehouse.service'
import StaffFormDialog from '../components/StaffFormDialog.vue'
import StaffPosPinDialog from '../components/StaffPosPinDialog.vue'
import StaffResetPasswordDialog from '../components/StaffResetPasswordDialog.vue'
import { staffColumns } from '../config/staff-columns'
import { staffService } from '../services/staff.service'
import type { StaffItem, StaffQuotaSummary, StaffRoleOption } from '../types/staff.types'

const { can } = useCan()
const auth = useAuthStore()

const isOwner = computed(() => auth.hasRole('owner'))
const canCreate = computed(() => isOwner.value || can('core.user.create'))
const canUpdate = computed(() => isOwner.value || can('core.user.update'))
const canDelete = computed(() => isOwner.value || can('core.user.delete'))

const roleFilter = ref<string>()
const statusFilter = ref<string>()
const branchFilter = ref<number | undefined>()

const roleOptions = ref<StaffRoleOption[]>([])
const branches = ref<BranchCombobox[]>([])
const warehouses = ref<WarehouseOption[]>([])
const loadingLookups = ref(false)

const quota = ref<StaffQuotaSummary>({
  used: 0,
  limit: -1,
  remaining: null,
  is_unlimited: true,
})

const selectedStaff = ref<StaffItem | null>(null)
const showDetailDialog = ref(false)
const showFormDialog = ref(false)
const formDialogKey = ref(0)
const editingStaff = ref<StaffItem | null>(null)
const showResetPwdDialog = ref(false)
const showPosPinDialog = ref(false)
const showDeleteDialog = ref(false)
const deleteLoading = ref(false)

const columns = computed(() =>
  staffColumns({
    currentUserId: auth.user?.id ?? null,
    onDetail: (staff) => {
      selectedStaff.value = staff
      void nextTick(() => {
        showDetailDialog.value = true
      })
    },
    onEdit: (staff) => {
      if (!canUpdate.value) {
        return toast.warning('Anda tidak memiliki izin untuk mengubah data staf.')
      }
      if (roleOptions.value.length === 0) {
        void fetchLookups()
      }
      editingStaff.value = staff
      formDialogKey.value += 1
      showFormDialog.value = true
    },
    onResetPassword: (staff) => {
      if (!canUpdate.value) {
        return toast.warning('Anda tidak memiliki izin untuk mereset password staf.')
      }
      selectedStaff.value = staff
      showResetPwdDialog.value = false
      void nextTick(() => {
        showResetPwdDialog.value = true
      })
    },
    onPosPin: (staff) => {
      if (!canUpdate.value) {
        return toast.warning('Anda tidak memiliki izin untuk mengatur PIN POS staf.')
      }
      selectedStaff.value = staff
      showPosPinDialog.value = false
      void nextTick(() => {
        showPosPinDialog.value = true
      })
    },
    onForceLogout: (staff) => {
      if (!canUpdate.value) {
        return toast.warning('Anda tidak memiliki izin untuk memutus sesi staf.')
      }
      void handleForceLogout(staff)
    },
    onDelete: (staff) => {
      if (!canDelete.value) {
        return toast.warning('Anda tidak memiliki izin untuk menghapus staf.')
      }
      selectedStaff.value = staff
      showDeleteDialog.value = false
      void nextTick(() => {
        showDeleteDialog.value = true
      })
    },
  }),
)

const filters: DataTableFilterDef[] = [
  {
    id: 'role',
    label: 'Role',
    value: roleFilter,
    format: (v) => roleOptions.value.find((r) => r.name === v)?.display_name ?? String(v ?? '-'),
  },
  {
    id: 'is_active',
    label: 'Status',
    value: statusFilter,
    format: (v) => (v === '1' ? 'Aktif' : 'Nonaktif'),
  },
  {
    id: 'branch_id',
    label: 'Cabang',
    value: branchFilter,
    format: (v) => {
      const branch = branches.value.find((b) => b.id === Number(v))
      return branch ? `${branch.name} (${branch.code})` : '-'
    },
  },
]

const {
  table,
  refetch,
  loading,
  total,
  search,
  clearFilter,
  clearAllFilters,
} = useDataTable<StaffItem>({
  endpoint: '/users',
  columns,
  filters,
})

const formattedTotal = computed(() => new Intl.NumberFormat('id-ID').format(total.value))

const isQuotaFull = computed(
  () => !quota.value.is_unlimited && quota.value.limit > 0 && quota.value.used >= quota.value.limit,
)

function formatDateTime(value?: string | null): string {
  if (!value) return 'Belum pernah login'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

async function fetchQuota() {
  try {
    const res = await staffService.list({ per_page: 1 })
    if (res.meta.quota) {
      quota.value = res.meta.quota
    }
  } catch {
    // Non-blocking
  }
}

async function fetchLookups() {
  loadingLookups.value = true
  try {
    const [roles, branchRes, warehouseRes] = await Promise.all([
      staffService.roleOptions(),
      branchService.combobox().catch(() => ({ data: [] as BranchCombobox[] })),
      warehouseService.combobox().catch(() => ({ data: [] as WarehouseOption[] })),
    ])
    roleOptions.value = Array.isArray(roles) ? roles : []
    const rawBranches = branchRes.data as BranchCombobox[] | Record<string, BranchCombobox> | undefined
    const rawWarehouses = warehouseRes.data as WarehouseOption[] | Record<string, WarehouseOption> | undefined
    branches.value = Array.isArray(rawBranches) ? rawBranches : Object.values(rawBranches ?? {})
    warehouses.value = Array.isArray(rawWarehouses) ? rawWarehouses : Object.values(rawWarehouses ?? {})
  } catch (err) {
    toast.error(normalizeError(err).message ?? 'Gagal memuat data referensi.')
  } finally {
    loadingLookups.value = false
  }
}

function openCreateDialog() {
  if (roleOptions.value.length === 0) {
    void fetchLookups()
  }
  editingStaff.value = null
  formDialogKey.value += 1
  showFormDialog.value = true
}

function openEditFromDetail() {
  const target = selectedStaff.value
  if (!target) return
  showDetailDialog.value = false
  if (roleOptions.value.length === 0) {
    void fetchLookups()
  }
  editingStaff.value = target
  formDialogKey.value += 1
  void nextTick(() => {
    showFormDialog.value = true
  })
}

function handleSaved() {
  refetch()
  fetchQuota()
}

async function handleForceLogout(staff: StaffItem) {
  try {
    await staffService.forceLogout(staff.id)
    toast.success(`Sesi aktif ${staff.name} berhasil diputus.`)
    refetch()
  } catch (err) {
    toast.error(normalizeError(err).message || 'Gagal memutus sesi staf.')
  }
}

async function handleDelete() {
  if (!selectedStaff.value) return
  deleteLoading.value = true

  try {
    await staffService.remove(selectedStaff.value.id)
    toast.success(`Staf ${selectedStaff.value.name} berhasil dihapus.`)
    selectedStaff.value = null
    showDeleteDialog.value = false
    refetch()
    fetchQuota()
  } catch (err) {
    toast.error(normalizeError(err).message ?? 'Gagal menghapus staf.')
  } finally {
    deleteLoading.value = false
  }
}

onMounted(() => {
  void Promise.all([fetchLookups(), fetchQuota()])
})
</script>

<template>
  <main class="flex flex-col gap-6">
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div class="flex items-start gap-3">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <HugeiconsIcon :icon="UserMultiple02Icon" aria-hidden="true" />
        </div>
        <div class="flex flex-col gap-1">
          <h1 class="text-2xl font-semibold tracking-tight">Manajemen Staf</h1>
          <p class="text-sm text-muted-foreground">
            Kelola akun karyawan, peran akses, cakupan cabang/gudang, serta PIN keamanan kasir POS.
          </p>
        </div>
      </div>

      <div class="flex items-center justify-between gap-3 sm:justify-end">
        <p class="text-sm text-muted-foreground tabular-nums" aria-live="polite">
          <span class="font-medium text-foreground">{{ formattedTotal }}</span> staf
          <span v-if="!quota.is_unlimited && quota.limit > 0" class="text-xs">
            (kuota {{ quota.used }}/{{ quota.limit }})
          </span>
        </p>
        <Button
          v-if="canCreate"
          :disabled="isQuotaFull"
          @click="openCreateDialog"
        >
          <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" />
          Tambah Staf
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
        <Select v-model="roleFilter" :disabled="loadingLookups">
          <SelectTrigger>
            <SelectValue :placeholder="loadingLookups ? 'Memuat role' : 'Role'" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="role in roleOptions" :key="role.id" :value="role.name">
              {{ role.display_name }}
            </SelectItem>
          </SelectContent>
        </Select>

        <Select v-model="statusFilter">
          <SelectTrigger>
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="1">Aktif</SelectItem>
            <SelectItem value="0">Nonaktif</SelectItem>
          </SelectContent>
        </Select>

        <Select v-model="branchFilter" :disabled="loadingLookups">
          <SelectTrigger>
            <SelectValue :placeholder="loadingLookups ? 'Memuat cabang' : 'Filter Cabang'" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="branch in branches" :key="branch.id" :value="branch.id">
              {{ branch.name + ' (' + branch.code + ')' }}
            </SelectItem>
          </SelectContent>
        </Select>
      </template>
    </DataTableToolbar>

    <div>
      <DataTable :table="table" :loading="loading" />
      <DataTablePagination :table="table" :total="total" />
    </div>

    <!-- Dialog Detail Staf -->
    <Dialog v-model:open="showDetailDialog">
      <DialogContent class="sm:max-w-lg">
        <DialogHeader>
          <div class="flex items-center gap-2">
            <DialogTitle>Detail Informasi Staf</DialogTitle>
            <Badge
              variant="outline"
              :class="
                selectedStaff?.is_active
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-rose-200 bg-rose-50 text-rose-700'
              "
            >
              {{ selectedStaff?.is_active ? 'Aktif' : 'Nonaktif' }}
            </Badge>
          </div>
          <DialogDescription>
            Ringkasan akun, peran, akses lokasi, dan status keamanan POS staf.
          </DialogDescription>
        </DialogHeader>

        <div v-if="selectedStaff" class="grid gap-3 py-2 text-sm">
          <div class="grid grid-cols-3 gap-2 border-b pb-2">
            <span class="text-muted-foreground">Nama</span>
            <span class="col-span-2 font-medium">{{ selectedStaff.name }}</span>
          </div>
          <div class="grid grid-cols-3 gap-2 border-b pb-2">
            <span class="text-muted-foreground">Username</span>
            <span class="col-span-2">@{{ selectedStaff.username }}</span>
          </div>
          <div class="grid grid-cols-3 gap-2 border-b pb-2">
            <span class="text-muted-foreground">Email</span>
            <span class="col-span-2">{{ selectedStaff.email }}</span>
          </div>
          <div class="grid grid-cols-3 gap-2 border-b pb-2">
            <span class="text-muted-foreground">Telepon</span>
            <span class="col-span-2">{{ selectedStaff.phone || '-' }}</span>
          </div>
          <div class="grid grid-cols-3 gap-2 border-b pb-2">
            <span class="text-muted-foreground">Role</span>
            <span class="col-span-2 font-medium">{{ selectedStaff.role?.display_name ?? '-' }}</span>
          </div>
          <div class="grid grid-cols-3 gap-2 border-b pb-2">
            <span class="text-muted-foreground">Akses Lokasi</span>
            <div class="col-span-2 flex flex-wrap gap-1">
              <Badge v-if="selectedStaff.is_all_branches" variant="secondary">
                Semua Cabang & Gudang
              </Badge>
              <template v-else>
                <Badge v-for="b in selectedStaff.branches" :key="`db-${b.id}`" variant="outline">
                  {{ b.name }}
                </Badge>
                <Badge
                  v-for="w in selectedStaff.warehouses"
                  :key="`dw-${w.id}`"
                  variant="outline"
                  class="border-dashed"
                >
                  {{ w.name }}
                </Badge>
                <span
                  v-if="selectedStaff.branches.length === 0 && selectedStaff.warehouses.length === 0"
                  class="text-muted-foreground"
                >
                  Belum diatur
                </span>
              </template>
            </div>
          </div>
          <div class="grid grid-cols-3 gap-2 border-b pb-2">
            <span class="text-muted-foreground">PIN POS</span>
            <span class="col-span-2">
              <template v-if="!selectedStaff.can_use_pos">Tidak berlaku (Non-POS)</template>
              <template v-else-if="selectedStaff.pos_pin_enabled && selectedStaff.has_pos_pin">Aktif</template>
              <template v-else-if="selectedStaff.has_pos_pin">Nonaktif</template>
              <template v-else>Belum diatur</template>
            </span>
          </div>
          <div class="grid grid-cols-3 gap-2">
            <span class="text-muted-foreground">Login Terakhir</span>
            <span class="col-span-2 tabular-nums">{{ formatDateTime(selectedStaff.last_login_at) }}</span>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" @click="showDetailDialog = false">Tutup</Button>
          <Button
            v-if="canUpdate && selectedStaff"
            @click="openEditFromDetail"
          >
            Ubah Data
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- Dialog Form Tambah / Edit -->
    <StaffFormDialog
      :key="formDialogKey"
      v-model:open="showFormDialog"
      :editing-staff="editingStaff"
      :role-options="roleOptions"
      :branches="branches"
      :warehouses="warehouses"
      @saved="handleSaved"
    />

    <!-- Dialog Reset Password -->
    <StaffResetPasswordDialog
      v-model:open="showResetPwdDialog"
      :staff="selectedStaff"
    />

    <!-- Dialog Atur PIN POS -->
    <StaffPosPinDialog
      v-model:open="showPosPinDialog"
      :staff="selectedStaff"
      @saved="handleSaved"
    />

    <!-- Dialog Hapus Staf -->
    <AlertDialog v-model:open="showDeleteDialog">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus Akun Staf?</AlertDialogTitle>
          <AlertDialogDescription>
            Akun <strong>{{ selectedStaff?.name }}</strong> ({{ selectedStaff?.email }}) akan dihapus dan tidak dapat lagi mengakses merchant ini.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="deleteLoading">Batal</AlertDialogCancel>
          <Button
            variant="destructive"
            :disabled="deleteLoading"
            @click="handleDelete"
          >
            <Spinner v-if="deleteLoading" class="mr-2 size-4" />
            Ya, Hapus
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </main>
</template>
