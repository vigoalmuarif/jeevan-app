<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  Add01Icon,
  Alert02Icon,
  ComputerCheckIcon,
  ComputerIcon,
  RefreshIcon,
  SecurityLockIcon,
  SparklesIcon,
} from '@hugeicons/core-free-icons'
import { toast } from 'vue-sonner'
import DataTable from '@/components/data-table/DataTable.vue'
import DataTablePagination from '@/components/data-table/DataTablePagination.vue'
import DataTableToolbar from '@/components/data-table/DataTableToolbar.vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { useDataTable } from '@/core/composables/useDataTable'
import { useAuthStore } from '@/core/stores/auth.store'
import { useMerchantStore } from '@/core/stores/merchant.store'
import type { AuthPosDevice } from '@/core/types/auth.types'
import type { DataTableFilterDef } from '@/core/types/data-table.types'
import { normalizeError } from '@/lib/errors'
import { posDeviceColumns } from '../../config/pos-device-columns'
import { posDeviceService } from '../../services/pos-device.service'
import { salesService } from '../../services/sales.service'
import type {
  PosDeviceItem,
  PosDevicePairingResponse,
  PosDeviceQuotaSummary,
} from '../../types/pos-device.types'
import type { PosBranchOption } from '../../types/sales.types'
import PosDeviceDetailDialog from './PosDeviceDetailDialog.vue'
import PosDeviceFormDialog from './PosDeviceFormDialog.vue'
import PosDevicePairingDialog from './PosDevicePairingDialog.vue'

const router = useRouter()
const authStore = useAuthStore()
const merchantStore = useMerchantStore()

const isOwner = computed(() => authStore.hasRole('owner'))
const hasSalesModule = computed(() => merchantStore.hasModule('sales'))
const canView = computed(
  () =>
    isOwner.value ||
    authStore.hasPermission('sales.device.view') ||
    authStore.hasPermission('sales.device.manage'),
)
const canManage = computed(() => isOwner.value || authStore.hasPermission('sales.device.manage'))

const branches = ref<PosBranchOption[]>([])
const quota = ref<PosDeviceQuotaSummary>({
  used: 0,
  base_limit: 1,
  extra_limit: 0,
  limit: 1,
  remaining: 1,
  is_unlimited: false,
  is_exceeded: false,
})
const currentDevice = ref<AuthPosDevice | null>(null)

const branchFilter = ref<string>()
const statusFilter = ref<string>()

const formOpen = ref(false)
const editingDevice = ref<PosDeviceItem | null>(null)
const pairingOpen = ref(false)
const activePairing = ref<PosDevicePairingResponse | null>(null)
const detailOpen = ref(false)
const detailDeviceId = ref<number | null>(null)

const confirmOpen = ref(false)
const confirmAction = ref<{
  type: 'unbind' | 'suspend' | 'revoke'
  device: PosDeviceItem
} | null>(null)
const actionReason = ref('')
const actionSubmitting = ref(false)

const isQuotaFull = computed(() => !quota.value.is_unlimited && quota.value.used >= quota.value.limit)
const suggestedNumber = computed(() => Math.max(1, quota.value.used + 1))

const statusLabels: Record<string, string> = {
  active: 'Aktif',
  pending: 'Menunggu Aktivasi',
  suspended: 'Ditangguhkan',
  revoked: 'Dicabut',
}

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
    format: (v) => statusLabels[String(v)] ?? String(v),
  },
]

function openCreateDialog() {
  editingDevice.value = null
  formOpen.value = true
}

function openEditDialog(device: PosDeviceItem) {
  editingDevice.value = device
  formOpen.value = true
}

function openDetailDialog(device: PosDeviceItem) {
  detailDeviceId.value = device.id
  detailOpen.value = true
}

function promptConfirm(type: 'unbind' | 'suspend' | 'revoke', device: PosDeviceItem) {
  actionReason.value = ''
  confirmAction.value = { type, device }
  confirmOpen.value = true
}

function handleConfirmOpenChange(val: boolean) {
  if (!val && actionSubmitting.value) return
  confirmOpen.value = val
  if (!val) {
    confirmAction.value = null
  }
}

async function handleRegeneratePairing(device: PosDeviceItem) {
  try {
    const result = await posDeviceService.regeneratePairingCode(device.id)
    activePairing.value = result
    pairingOpen.value = true
    toast.success('Kode aktivasi baru berhasil dibuat.')
    void refetch()
  } catch (err) {
    toast.error(normalizeError(err).message)
  }
}

async function handleResume(device: PosDeviceItem) {
  try {
    await posDeviceService.resume(device.id)
    toast.success(`Perangkat ${device.name} diaktifkan kembali.`)
    void refetch()
  } catch (err) {
    toast.error(normalizeError(err).message)
  }
}

async function handleUnbindCustomerDisplay(device: PosDeviceItem) {
  try {
    await posDeviceService.unbindCustomerDisplay(device.id)
    toast.success(`Tablet customer pada ${device.name} berhasil diputuskan.`)
    void refetch()
  } catch (err) {
    toast.error(normalizeError(err).message)
  }
}

const columns = posDeviceColumns({
  currentDevice,
  canManage,
  onDetail: openDetailDialog,
  onEdit: openEditDialog,
  onRegeneratePairing: handleRegeneratePairing,
  onUnbindCustomerDisplay: handleUnbindCustomerDisplay,
  onUnbind: (device) => promptConfirm('unbind', device),
  onSuspend: (device) => promptConfirm('suspend', device),
  onResume: handleResume,
  onRevoke: (device) => promptConfirm('revoke', device),
})

const { table, refetch, loading, total, search, clearFilter, clearAllFilters, fetchError } =
  useDataTable<PosDeviceItem>({
    endpoint: '/sales/pos/devices',
    columns,
    filters,
    onResponse: (response) => {
      const meta = response.meta as {
        quota?: PosDeviceQuotaSummary
        current_device?: AuthPosDevice | null
      }
      if (meta?.quota) {
        quota.value = meta.quota
      }
      if (meta && 'current_device' in meta) {
        currentDevice.value = meta.current_device ?? null
        authStore.setPosDevice(meta.current_device ?? null)
      }
    },
  })

function handleDeviceCreated(payload: PosDevicePairingResponse) {
  activePairing.value = payload
  pairingOpen.value = true
  void refetch()
}

function handleQuickRegistered() {
  void refetch()
}

async function executeConfirmedAction() {
  if (!confirmAction.value || actionSubmitting.value) return
  const { type, device } = confirmAction.value
  actionSubmitting.value = true

  try {
    if (type === 'unbind') {
      const result = await posDeviceService.unbind(device.id, actionReason.value)
      confirmOpen.value = false
      confirmAction.value = null
      activePairing.value = result
      pairingOpen.value = true
      toast.success(`Perangkat fisik lama pada ${device.name} berhasil diputus.`)
    } else if (type === 'suspend') {
      await posDeviceService.suspend(device.id, actionReason.value)
      confirmOpen.value = false
      confirmAction.value = null
      toast.success(`Perangkat ${device.name} ditangguhkan sementara.`)
    } else {
      await posDeviceService.revoke(device.id, actionReason.value)
      confirmOpen.value = false
      confirmAction.value = null
      toast.success(`Perangkat ${device.name} dicabut permanen dan 1 slot kuota dibebaskan.`)
    }
    void refetch()
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    actionSubmitting.value = false
  }
}

async function handleDetachCurrentBrowser() {
  try {
    await posDeviceService.deactivateCurrent()
    toast.success('Identitas terminal pada browser ini telah dilepas.')
    void refetch()
  } catch (err) {
    toast.error(normalizeError(err).message)
  }
}

const confirmCopy = computed(() => {
  if (!confirmAction.value) return { title: '', desc: '', cta: '' }
  const name = `${confirmAction.value.device.name} (${confirmAction.value.device.code})`
  if (confirmAction.value.type === 'unbind') {
    return {
      title: `Reset / Ganti Perangkat Fisik — ${name}`,
      desc: 'Browser fisik lama akan langsung terputus dan sistem akan menerbitkan kode aktivasi baru (tidak memakan kuota tambahan).',
      cta: 'Reset & Buat Kode Baru',
    }
  }
  if (confirmAction.value.type === 'suspend') {
    return {
      title: `Tangguhkan Sementara — ${name}`,
      desc: 'Perangkat ini tidak dapat digunakan untuk transaksi kasir POS hingga diaktifkan kembali. Slot kuota tetap dipertahankan.',
      cta: 'Tangguhkan Perangkat',
    }
  }
  return {
    title: `Cabut Permanen — ${name}`,
    desc: 'Perangkat akan dinonaktifkan permanen (tidak dapat diaktifkan kembali) dan 1 slot kuota akan dibebaskan. Riwayat transaksi & shift tetap tersimpan.',
    cta: 'Cabut Permanen',
  }
})

onMounted(async () => {
  if (!hasSalesModule.value || !canView.value) return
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
    <!-- Header -->
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div class="flex flex-col gap-1">
        <div class="flex items-center gap-2.5">
          <HugeiconsIcon :icon="ComputerIcon" class="size-6 text-primary" aria-hidden="true" />
          <h1 class="text-2xl font-bold tracking-tight">Perangkat Kasir (POS)</h1>
        </div>
        <p class="text-sm text-muted-foreground">
          Kelola terminal kasir terdaftar per cabang. Hanya perangkat aktif yang dapat membuka layar Kasir POS.
        </p>
      </div>

      <div v-if="hasSalesModule && canView" class="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          @click="router.push({ name: 'settings.index', query: { tab: 'subscription' } })"
        >
          <HugeiconsIcon :icon="SparklesIcon" data-icon="inline-start" aria-hidden="true" />
          Tambah Kuota (Add-on)
        </Button>
        <Button v-if="canManage" size="sm" :disabled="isQuotaFull" @click="openCreateDialog">
          <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" aria-hidden="true" />
          Tambah Perangkat
        </Button>
      </div>
    </div>

    <!-- Module Unavailable State -->
    <Alert v-if="!hasSalesModule" variant="destructive">
      <HugeiconsIcon :icon="SecurityLockIcon" class="size-4" aria-hidden="true" />
      <AlertTitle>Modul Penjualan &amp; POS Tidak Aktif</AlertTitle>
      <AlertDescription class="text-xs">
        Aktifkan modul Penjualan &amp; POS pada paket langganan Anda untuk mengelola perangkat kasir.
      </AlertDescription>
    </Alert>

    <!-- Permission Denied State -->
    <Alert v-else-if="!canView" variant="destructive">
      <HugeiconsIcon :icon="SecurityLockIcon" class="size-4" aria-hidden="true" />
      <AlertTitle>Akses Ditolak</AlertTitle>
      <AlertDescription class="text-xs">
        Anda tidak memiliki izin untuk melihat manajemen perangkat kasir POS.
      </AlertDescription>
    </Alert>

    <template v-else>
      <!-- Top Summary Cards: Quota & Current Browser Detection -->
      <div class="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader class="pb-2">
            <div class="flex items-center justify-between gap-2">
              <CardDescription class="text-xs font-medium">Kuota Perangkat Kasir Aktif</CardDescription>
              <Badge v-if="quota.is_unlimited" variant="secondary">Unlimited</Badge>
              <Badge v-else-if="isQuotaFull" variant="destructive">Kuota Penuh</Badge>
              <Badge v-else variant="outline">Tersedia {{ quota.remaining }}</Badge>
            </div>
            <CardTitle class="text-2xl font-bold tracking-tight tabular-nums">
              {{ quota.used }}
              <span class="text-base font-normal text-muted-foreground">
                / {{ quota.is_unlimited ? 'Unlimited' : `${quota.limit} perangkat` }}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span v-if="!quota.is_unlimited" class="tabular-nums">
              Paket dasar: {{ quota.base_limit }} · Add-on: +{{ quota.extra_limit }}
            </span>
            <span v-else>Paket Enterprise mendukung jumlah terminal kasir tanpa batas.</span>
            <Button
              v-if="isQuotaFull"
              size="sm"
              variant="outline"
              class="h-7 text-xs"
              @click="router.push({ name: 'settings.index', query: { tab: 'subscription' } })"
            >
              Ajukan Add-on
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="pb-2">
            <div class="flex items-center justify-between gap-2">
              <CardDescription class="text-xs font-medium">Status Browser Ini</CardDescription>
              <Badge :variant="currentDevice?.is_registered ? 'default' : 'secondary'">
                {{ currentDevice?.is_registered ? 'Terdaftar' : 'Belum Terdaftar' }}
              </Badge>
            </div>
            <CardTitle class="flex items-center gap-2 text-lg font-semibold">
              <HugeiconsIcon
                :icon="currentDevice?.is_registered ? ComputerCheckIcon : ComputerIcon"
                class="size-5 text-primary"
                aria-hidden="true"
              />
              <span>
                {{
                  currentDevice?.is_registered
                    ? `${currentDevice.name} (${currentDevice.code})`
                    : 'Browser ini belum terikat ke terminal kasir'
                }}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span v-if="currentDevice?.is_registered">
              Cabang terikat: <strong class="text-foreground">{{ currentDevice.branch_name }}</strong>
            </span>
            <span v-else>
              Akses Backoffice tetap bebas, namun untuk membuka Kasir POS browser ini perlu diaktivasi.
            </span>
            <Button
              v-if="currentDevice?.is_registered"
              size="sm"
              variant="outline"
              class="h-7 text-xs"
              @click="handleDetachCurrentBrowser"
            >
              Lepas Browser Ini
            </Button>
            <Button
              v-else-if="canManage && !isQuotaFull"
              size="sm"
              variant="outline"
              class="h-7 text-xs"
              @click="openCreateDialog"
            >
              Daftarkan Browser Ini
            </Button>
          </CardContent>
        </Card>
      </div>

      <!-- Recoverable Server Error -->
      <Alert v-if="fetchError" variant="destructive">
        <HugeiconsIcon :icon="Alert02Icon" class="size-4" aria-hidden="true" />
        <AlertTitle>Gagal Memuat Daftar Perangkat</AlertTitle>
        <AlertDescription class="flex items-center justify-between gap-3 text-xs">
          <span>{{ fetchError.message }}</span>
          <Button size="sm" variant="outline" @click="refetch">
            <HugeiconsIcon :icon="RefreshIcon" data-icon="inline-start" aria-hidden="true" />
            Coba Lagi
          </Button>
        </AlertDescription>
      </Alert>

      <!-- DataTable Toolbar, Table, and Pagination -->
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
          <Select v-model="branchFilter">
            <SelectTrigger class="h-8 w-[160px] text-xs">
              <SelectValue placeholder="Semua Cabang" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem v-for="b in branches" :key="b.id" :value="String(b.id)">
                  {{ b.name }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>

          <Select v-model="statusFilter">
            <SelectTrigger class="h-8 w-[150px] text-xs">
              <SelectValue placeholder="Semua Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="active">Aktif</SelectItem>
                <SelectItem value="pending">Menunggu Aktivasi</SelectItem>
                <SelectItem value="suspended">Ditangguhkan</SelectItem>
                <SelectItem value="revoked">Dicabut</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </template>
      </DataTableToolbar>

      <DataTable
        :table="table"
        :loading="loading"
        empty-text="Belum ada perangkat kasir terdaftar."
      />
      <DataTablePagination :table="table" :total="total" />
    </template>

    <!-- Modals -->
    <PosDeviceFormDialog
      v-model:open="formOpen"
      :editing-device="editingDevice"
      :branches="branches"
      :suggested-number="suggestedNumber"
      @created="handleDeviceCreated"
      @quick-registered="handleQuickRegistered"
      @updated="refetch"
    />

    <PosDevicePairingDialog v-model:open="pairingOpen" :pairing="activePairing" />

    <PosDeviceDetailDialog v-model:open="detailOpen" :device-id="detailDeviceId" />

    <AlertDialog
      :open="confirmOpen"
      @update:open="handleConfirmOpenChange"
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{{ confirmCopy.title }}</AlertDialogTitle>
          <AlertDialogDescription>{{ confirmCopy.desc }}</AlertDialogDescription>
        </AlertDialogHeader>
        <div class="py-1">
          <Input
            v-model="actionReason"
            type="text"
            placeholder="Alasan (opsional, untuk log audit)"
            :disabled="actionSubmitting"
          />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="actionSubmitting">Batal</AlertDialogCancel>
          <Button
            type="button"
            :variant="confirmAction?.type === 'revoke' ? 'destructive' : 'default'"
            :disabled="actionSubmitting"
            @click="executeConfirmedAction"
          >
            <Spinner v-if="actionSubmitting" data-icon="inline-start" />
            {{ confirmCopy.cta }}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </main>
</template>
