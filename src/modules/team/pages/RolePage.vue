<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Add01Icon, Shield01Icon } from '@hugeicons/core-free-icons'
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
import type { DataTableFilterDef } from '@/core/types/data-table.types'
import { normalizeError } from '@/lib/errors'
import RoleFormDialog from '../components/RoleFormDialog.vue'
import { roleColumns } from '../config/role-columns'
import { roleService } from '../services/role.service'
import type { PermissionGroup, RoleItem } from '../types/role.types'

const { can } = useCan()
const auth = useAuthStore()

const isOwner = computed(() => auth.hasRole('owner'))
const canCreate = computed(() => isOwner.value || can('core.role.create'))
const canUpdate = computed(() => isOwner.value || can('core.role.update'))
const canDelete = computed(() => isOwner.value || can('core.role.delete'))

const typeFilter = ref<string>()
const permissionGroups = ref<PermissionGroup[]>([])

const selectedRole = ref<RoleItem | null>(null)
const showDetailDialog = ref(false)
const showFormDialog = ref(false)
const editingRole = ref<RoleItem | null>(null)
const showDeleteDialog = ref(false)
const deleteLoading = ref(false)

const columns = computed(() =>
  roleColumns({
    onDetail: (role) => {
      selectedRole.value = role
      showDetailDialog.value = true
    },
    onEdit: (role) => {
      if (!canUpdate.value) {
        return toast.warning('Anda tidak memiliki izin untuk mengubah role.')
      }
      if (role.is_owner) {
        return toast.info('Role Owner bersifat permanen dan memiliki akses penuh.')
      }
      if (permissionGroups.value.length === 0) {
        void fetchPermissionCatalog()
      }
      editingRole.value = role
      showFormDialog.value = true
    },
    onDuplicate: async (role) => {
      if (!canCreate.value) {
        return toast.warning('Anda tidak memiliki izin untuk menduplikasi role.')
      }
      try {
        const cloned = await roleService.duplicate(role.id)
        toast.success(`Role "${cloned.display_name}" berhasil dibuat dari salinan.`)
        refetch()
      } catch (err) {
        toast.error(normalizeError(err).message ?? 'Gagal menduplikasi role.')
      }
    },
    onDelete: (role) => {
      if (!canDelete.value) {
        return toast.warning('Anda tidak memiliki izin untuk menghapus role.')
      }
      selectedRole.value = role
      showDeleteDialog.value = true
    },
  }),
)

const filters: DataTableFilterDef[] = [
  {
    id: 'is_default',
    label: 'Tipe',
    value: typeFilter,
    format: (v) => (v === '1' ? 'Bawaan Sistem' : 'Kustom'),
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
} = useDataTable<RoleItem>({
  endpoint: '/roles',
  columns,
  filters,
})

const formattedTotal = computed(() => new Intl.NumberFormat('id-ID').format(total.value))

const detailGroupedPermissions = computed(() => {
  const role = selectedRole.value
  if (!role || role.is_owner) return []
  const allowed = new Set((role.permissions ?? []).map((p) => p.name))

  return permissionGroups.value
    .map((group) => ({
      ...group,
      permissions: group.permissions.filter((p) => allowed.has(p.name)),
    }))
    .filter((group) => group.permissions.length > 0)
})

async function fetchPermissionCatalog() {
  try {
    permissionGroups.value = await roleService.permissionCatalog()
  } catch (err) {
    toast.error(normalizeError(err).message ?? 'Gagal memuat katalog permission.')
  }
}

function openCreateDialog() {
  if (permissionGroups.value.length === 0) {
    void fetchPermissionCatalog()
  }
  editingRole.value = null
  showFormDialog.value = true
}

async function handleDelete() {
  if (!selectedRole.value) return
  deleteLoading.value = true

  try {
    await roleService.remove(selectedRole.value.id)
    toast.success(`Role ${selectedRole.value.display_name} berhasil dihapus.`)
    selectedRole.value = null
    showDeleteDialog.value = false
    refetch()
  } catch (err) {
    toast.error(normalizeError(err).message ?? 'Gagal menghapus role.')
  } finally {
    deleteLoading.value = false
  }
}

onMounted(() => {
  void fetchPermissionCatalog()
})
</script>

<template>
  <main class="flex flex-col gap-6">
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div class="flex items-start gap-3">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <HugeiconsIcon :icon="Shield01Icon" aria-hidden="true" />
        </div>
        <div class="flex flex-col gap-1">
          <h1 class="text-2xl font-semibold tracking-tight">Role &amp; Hak Akses</h1>
          <p class="text-sm text-muted-foreground">
            Atur peran tim dan matriks izin per modul khusus untuk merchant ini. Role dengan izin POS dapat menggunakan fitur Kasir &amp; PIN POS.
          </p>
        </div>
      </div>

      <div class="flex items-center justify-between gap-3 sm:justify-end">
        <p class="text-sm text-muted-foreground tabular-nums" aria-live="polite">
          <span class="font-medium text-foreground">{{ formattedTotal }}</span> role
        </p>
        <Button v-if="canCreate" @click="openCreateDialog">
          <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" />
          Tambah Role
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
        <Select v-model="typeFilter">
          <SelectTrigger>
            <SelectValue placeholder="Tipe Role" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="1">Bawaan Sistem</SelectItem>
            <SelectItem value="0">Kustom</SelectItem>
          </SelectContent>
        </Select>
      </template>
    </DataTableToolbar>

    <div>
      <DataTable :table="table" :loading="loading" />
      <DataTablePagination :table="table" :total="total" />
    </div>

    <!-- Dialog Detail Izin Role -->
    <Dialog v-model:open="showDetailDialog">
      <DialogContent class="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogHeader class="border-b px-6 py-4">
          <div class="flex items-center gap-2">
            <DialogTitle>{{ selectedRole?.display_name ?? 'Detail Role' }}</DialogTitle>
            <Badge
              v-if="selectedRole"
              variant="outline"
              :class="
                selectedRole.is_default
                  ? 'border-sky-200 bg-sky-50 text-sky-700'
                  : 'border-slate-200 bg-slate-100 text-slate-700'
              "
            >
              {{ selectedRole.is_default ? 'Bawaan Sistem' : 'Kustom' }}
            </Badge>
          </div>
          <DialogDescription>
            {{ selectedRole?.description || `Kode: ${selectedRole?.name ?? '-'}` }}
          </DialogDescription>
        </DialogHeader>

        <div v-if="selectedRole" class="flex-1 space-y-4 overflow-y-auto px-6 py-4">
          <div v-if="selectedRole.is_owner" class="rounded-lg border border-purple-200 bg-purple-50/70 p-4 text-sm text-purple-800 dark:border-purple-900 dark:bg-purple-950/40 dark:text-purple-200">
            Role <strong>Owner</strong> memiliki akses penuh ke seluruh modul dan pengaturan merchant secara otomatis.
          </div>

          <div v-else-if="detailGroupedPermissions.length === 0" class="py-8 text-center text-sm text-muted-foreground">
            Role ini belum memiliki izin yang aktif.
          </div>

          <div v-else class="space-y-3">
            <div
              v-for="group in detailGroupedPermissions"
              :key="group.group"
              class="rounded-lg border p-3"
            >
              <p class="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {{ group.label }} ({{ group.permissions.length }})
              </p>
              <div class="flex flex-wrap gap-1.5">
                <Badge
                  v-for="perm in group.permissions"
                  :key="perm.id"
                  variant="secondary"
                  class="text-xs font-normal"
                >
                  {{ perm.display_name }}
                </Badge>
              </div>
            </div>
          </div>
        </div>

        <div class="flex items-center justify-end gap-2 border-t bg-muted/20 px-6 py-3.5">
          <Button variant="outline" @click="showDetailDialog = false">Tutup</Button>
          <Button
            v-if="canUpdate && selectedRole && !selectedRole.is_owner"
            @click="
              () => {
                if (permissionGroups.length === 0) {
                  void fetchPermissionCatalog()
                }
                showDetailDialog = false
                editingRole = selectedRole
                showFormDialog = true
              }
            "
          >
            Ubah Role &amp; Izin
          </Button>
        </div>
      </DialogContent>
    </Dialog>

    <!-- Dialog Tambah / Edit Role -->
    <RoleFormDialog
      v-model:open="showFormDialog"
      :editing-role="editingRole"
      :permission-groups="permissionGroups"
      @saved="refetch"
    />

    <!-- Dialog Hapus Role -->
    <AlertDialog v-model:open="showDeleteDialog">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus Role Kustom?</AlertDialogTitle>
          <AlertDialogDescription>
            Role <strong>{{ selectedRole?.display_name }}</strong> ({{ selectedRole?.name }}) akan dihapus permanen. Role tidak dapat dihapus jika masih digunakan oleh staf.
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
