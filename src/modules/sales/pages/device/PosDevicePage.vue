<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  Add01Icon,
  Alert02Icon,
  CancelCircleIcon,
  CheckmarkCircle01Icon,
  ComputerCheckIcon,
  ComputerIcon,
  Edit01Icon,
  Key01Icon,
  MoreHorizontalIcon,
  PauseIcon,
  PlayIcon,
  RefreshIcon,
  ReloadIcon,
  SecurityLockIcon,
  SparklesIcon,
  ViewIcon,
} from '@hugeicons/core-free-icons'
import { toast } from 'vue-sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  AlertDialog,
  AlertDialogAction,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useAuthStore } from '@/core/stores/auth.store'
import { useMerchantStore } from '@/core/stores/merchant.store'
import type { AuthPosDevice } from '@/core/types/auth.types'
import { normalizeError } from '@/lib/errors'
import { posDeviceService } from '../../services/pos-device.service'
import { salesService } from '../../services/sales.service'
import type {
  PosDeviceItem,
  PosDevicePairingResponse,
  PosDeviceQuotaSummary,
  PosDeviceStatus,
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
  () => isOwner.value || authStore.hasPermission('sales.device.view') || authStore.hasPermission('sales.device.manage'),
)
const canManage = computed(() => isOwner.value || authStore.hasPermission('sales.device.manage'))

const loading = ref(true)
const errorMessage = ref('')
const errorStatus = ref<number | null>(null)
const devices = ref<PosDeviceItem[]>([])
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

const search = ref('')
const branchFilter = ref<string>('all')
const statusFilter = ref<string>('all')

const formOpen = ref(false)
const editingDevice = ref<PosDeviceItem | null>(null)
const pairingOpen = ref(false)
const activePairing = ref<PosDevicePairingResponse | null>(null)
const detailOpen = ref(false)
const detailDeviceId = ref<number | null>(null)

const confirmAction = ref<{
  type: 'unbind' | 'suspend' | 'revoke'
  device: PosDeviceItem
} | null>(null)
const actionReason = ref('')
const actionSubmitting = ref(false)

const isQuotaFull = computed(() => !quota.value.is_unlimited && quota.value.used >= quota.value.limit)
const suggestedNumber = computed(() => Math.max(1, quota.value.used + 1))

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d)
}

function statusBadgeVariant(status: PosDeviceStatus): 'default' | 'secondary' | 'destructive' | 'outline' {
  switch (status) {
    case 'active':
      return 'default'
    case 'pending':
      return 'secondary'
    case 'suspended':
      return 'outline'
    case 'revoked':
      return 'destructive'
  }
}

async function fetchAll() {
  if (!hasSalesModule.value || !canView.value) {
    loading.value = false
    return
  }

  loading.value = true
  errorMessage.value = ''
  errorStatus.value = null
  try {
    const [listRes, opts] = await Promise.all([
      posDeviceService.list({
        search: search.value || undefined,
        branch_id: branchFilter.value !== 'all' ? Number(branchFilter.value) : undefined,
        status: statusFilter.value !== 'all' ? (statusFilter.value as PosDeviceStatus) : undefined,
        per_page: 50,
      }),
      branches.value.length === 0 ? salesService.getPosOptions() : Promise.resolve(null),
    ])

    devices.value = listRes.data
    quota.value = listRes.meta.quota
    currentDevice.value = listRes.meta.current_device
    authStore.setPosDevice(listRes.meta.current_device)
    if (opts) {
      branches.value = opts.branches
    }
  } catch (err) {
    const normalized = normalizeError(err)
    errorMessage.value = normalized.message
    errorStatus.value = normalized.status
  } finally {
    loading.value = false
  }
}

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

function handleDeviceCreated(payload: PosDevicePairingResponse) {
  activePairing.value = payload
  pairingOpen.value = true
  void fetchAll()
}

function handleQuickRegistered() {
  void fetchAll()
}

async function handleRegeneratePairing(device: PosDeviceItem) {
  try {
    const result = await posDeviceService.regeneratePairingCode(device.id)
    activePairing.value = result
    pairingOpen.value = true
    toast.success('Kode aktivasi baru berhasil dibuat.')
    void fetchAll()
  } catch (err) {
    toast.error(normalizeError(err).message)
  }
}

async function handleResume(device: PosDeviceItem) {
  try {
    await posDeviceService.resume(device.id)
    toast.success(`Perangkat ${device.name} diaktifkan kembali.`)
    void fetchAll()
  } catch (err) {
    toast.error(normalizeError(err).message)
  }
}

function promptConfirm(type: 'unbind' | 'suspend' | 'revoke', device: PosDeviceItem) {
  actionReason.value = ''
  confirmAction.value = { type, device }
}

async function executeConfirmedAction() {
  if (!confirmAction.value || actionSubmitting.value) return
  const { type, device } = confirmAction.value
  actionSubmitting.value = true

  try {
    if (type === 'unbind') {
      const result = await posDeviceService.unbind(device.id, actionReason.value)
      confirmAction.value = null
      activePairing.value = result
      pairingOpen.value = true
      toast.success(`Perangkat fisik lama pada ${device.name} berhasil diputus.`)
    } else if (type === 'suspend') {
      await posDeviceService.suspend(device.id, actionReason.value)
      confirmAction.value = null
      toast.success(`Perangkat ${device.name} ditangguhkan sementara.`)
    } else {
      await posDeviceService.revoke(device.id, actionReason.value)
      confirmAction.value = null
      toast.success(`Perangkat ${device.name} dicabut permanen dan 1 slot kuota dibebaskan.`)
    }
    void fetchAll()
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
    void fetchAll()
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

onMounted(() => {
  void fetchAll()
})
</script>

<template>
  <div class="flex flex-col gap-6">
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
      <Alert v-if="errorMessage" variant="destructive">
        <HugeiconsIcon :icon="Alert02Icon" class="size-4" aria-hidden="true" />
        <AlertTitle>Gagal Memuat Daftar Perangkat</AlertTitle>
        <AlertDescription class="flex items-center justify-between gap-3 text-xs">
          <span>{{ errorMessage }}</span>
          <Button size="sm" variant="outline" @click="fetchAll">
            <HugeiconsIcon :icon="RefreshIcon" data-icon="inline-start" aria-hidden="true" />
            Coba Lagi
          </Button>
        </AlertDescription>
      </Alert>

      <!-- Filters & Table -->
      <Card>
        <CardHeader class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle class="text-base font-semibold">Daftar Terminal Kasir</CardTitle>
            <CardDescription class="text-xs">
              Pantau status koneksi, kasir terakhir aktif, dan kelola kode aktivasi per terminal.
            </CardDescription>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <Input
              v-model="search"
              type="search"
              placeholder="Cari nama / kode..."
              class="h-8 w-44 text-xs"
              @keyup.enter="fetchAll"
            />
            <Select v-model="branchFilter" @update:model-value="fetchAll">
              <SelectTrigger class="h-8 w-40 text-xs">
                <SelectValue placeholder="Semua Cabang" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="all">Semua Cabang</SelectItem>
                  <SelectItem v-for="b in branches" :key="b.id" :value="String(b.id)">
                    {{ b.name }}
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
            <Select v-model="statusFilter" @update:model-value="fetchAll">
              <SelectTrigger class="h-8 w-36 text-xs">
                <SelectValue placeholder="Semua Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="all">Semua Status</SelectItem>
                  <SelectItem value="active">Aktif</SelectItem>
                  <SelectItem value="pending">Menunggu Aktivasi</SelectItem>
                  <SelectItem value="suspended">Ditangguhkan</SelectItem>
                  <SelectItem value="revoked">Dicabut</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
            <Button size="sm" variant="outline" class="h-8 text-xs" @click="fetchAll">
              <HugeiconsIcon :icon="RefreshIcon" data-icon="inline-start" aria-hidden="true" />
              Muat Ulang
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          <div v-if="loading" class="flex flex-col gap-2">
            <Skeleton class="h-10 w-full" />
            <Skeleton class="h-12 w-full" />
            <Skeleton class="h-12 w-full" />
          </div>

          <div
            v-else-if="devices.length === 0"
            class="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed py-12 text-center"
          >
            <HugeiconsIcon :icon="ComputerIcon" class="size-9 text-muted-foreground" aria-hidden="true" />
            <div class="flex flex-col gap-1">
              <p class="text-sm font-medium text-foreground">Belum ada perangkat kasir terdaftar</p>
              <p class="text-xs text-muted-foreground">
                Tambahkan perangkat pertama (mis. Kasir 1) agar kasir dapat mengakses layar POS.
              </p>
            </div>
            <Button v-if="canManage && !isQuotaFull" size="sm" @click="openCreateDialog">
              <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" aria-hidden="true" />
              Tambah Perangkat Kasir
            </Button>
          </div>

          <div v-else class="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Perangkat</TableHead>
                  <TableHead>Cabang</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Lingkungan &amp; IP</TableHead>
                  <TableHead>Kasir / Terakhir Aktif</TableHead>
                  <TableHead class="w-12 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow v-for="item in devices" :key="item.id">
                  <TableCell>
                    <div class="flex flex-col gap-0.5">
                      <div class="flex items-center gap-2">
                        <span class="font-medium text-foreground">{{ item.name }}</span>
                        <Badge variant="outline" class="text-[10px] tabular-nums">{{ item.code }}</Badge>
                        <Badge
                          v-if="currentDevice?.id === item.id"
                          variant="secondary"
                          class="gap-1 text-[10px]"
                        >
                          <HugeiconsIcon :icon="CheckmarkCircle01Icon" class="size-3" aria-hidden="true" />
                          Perangkat Ini
                        </Badge>
                      </div>
                      <span v-if="item.notes" class="text-[11px] text-muted-foreground">{{ item.notes }}</span>
                    </div>
                  </TableCell>
                  <TableCell class="text-xs">{{ item.branch?.name ?? '—' }}</TableCell>
                  <TableCell>
                    <Badge :variant="statusBadgeVariant(item.status)" class="text-[11px]">
                      {{ item.status_label }}
                    </Badge>
                  </TableCell>
                  <TableCell class="text-xs text-muted-foreground">
                    <div class="flex flex-col gap-0.5">
                      <span class="capitalize text-foreground">
                        {{
                          item.device_fingerprint_meta
                            ? `${item.device_fingerprint_meta.os_family ?? '-'} · ${item.device_fingerprint_meta.browser_family ?? '-'}`
                            : 'Belum terikat'
                        }}
                      </span>
                      <span v-if="item.last_ip_address" class="text-[11px] tabular-nums">
                        {{ item.last_ip_address }}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell class="text-xs">
                    <div class="flex flex-col gap-0.5">
                      <span class="font-medium text-foreground">{{ item.active_user?.name ?? '—' }}</span>
                      <span class="text-[11px] text-muted-foreground tabular-nums">
                        {{ formatDateTime(item.last_seen_at) }}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell class="text-right">
                    <DropdownMenu :modal="false">
                      <DropdownMenuTrigger as-child>
                        <Button variant="ghost" size="icon" class="size-8">
                          <span class="sr-only">Aksi perangkat</span>
                          <HugeiconsIcon :icon="MoreHorizontalIcon" class="size-4" aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" class="w-52">
                        <DropdownMenuLabel>Aksi Perangkat</DropdownMenuLabel>
                        <DropdownMenuGroup>
                          <DropdownMenuItem @click="openDetailDialog(item)">
                            <HugeiconsIcon :icon="ViewIcon" class="mr-2 size-4" aria-hidden="true" />
                            Detail &amp; Log Keamanan
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            v-if="canManage && item.status !== 'revoked'"
                            @click="openEditDialog(item)"
                          >
                            <HugeiconsIcon :icon="Edit01Icon" class="mr-2 size-4" aria-hidden="true" />
                            Ubah Data
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            v-if="canManage && item.status === 'pending'"
                            @click="handleRegeneratePairing(item)"
                          >
                            <HugeiconsIcon :icon="Key01Icon" class="mr-2 size-4" aria-hidden="true" />
                            Buat Kode Aktivasi Baru
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            v-if="canManage && (item.status === 'active' || item.status === 'suspended')"
                            @click="promptConfirm('unbind', item)"
                          >
                            <HugeiconsIcon :icon="ReloadIcon" class="mr-2 size-4" aria-hidden="true" />
                            Reset / Ganti PC
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            v-if="canManage && item.status === 'active'"
                            @click="promptConfirm('suspend', item)"
                          >
                            <HugeiconsIcon :icon="PauseIcon" class="mr-2 size-4" aria-hidden="true" />
                            Tangguhkan Sementara
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            v-if="canManage && item.status === 'suspended'"
                            @click="handleResume(item)"
                          >
                            <HugeiconsIcon :icon="PlayIcon" class="mr-2 size-4" aria-hidden="true" />
                            Aktifkan Kembali
                          </DropdownMenuItem>
                        </DropdownMenuGroup>
                        <template v-if="canManage && item.status !== 'revoked'">
                          <DropdownMenuSeparator />
                          <DropdownMenuGroup>
                            <DropdownMenuItem
                              variant="destructive"
                              @click="promptConfirm('revoke', item)"
                            >
                              <HugeiconsIcon :icon="CancelCircleIcon" class="mr-2 size-4" aria-hidden="true" />
                              Cabut Permanen
                            </DropdownMenuItem>
                          </DropdownMenuGroup>
                        </template>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </template>

    <!-- Modals -->
    <PosDeviceFormDialog
      v-model:open="formOpen"
      :editing-device="editingDevice"
      :branches="branches"
      :suggested-number="suggestedNumber"
      @created="handleDeviceCreated"
      @quick-registered="handleQuickRegistered"
      @updated="fetchAll"
    />

    <PosDevicePairingDialog v-model:open="pairingOpen" :pairing="activePairing" />

    <PosDeviceDetailDialog v-model:open="detailOpen" :device-id="detailDeviceId" />

    <AlertDialog
      :open="confirmAction !== null"
      @update:open="(val) => { if (!val) confirmAction = null }"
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
          <AlertDialogAction :disabled="actionSubmitting" @click.prevent="executeConfirmedAction">
            <Spinner v-if="actionSubmitting" data-icon="inline-start" />
            {{ confirmCopy.cta }}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
