<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  Alert02Icon,
  ComputerIcon,
  Key01Icon,
  Logout01Icon,
  RefreshIcon,
  SecurityLockIcon,
  SparklesIcon,
  Store01Icon,
} from '@hugeicons/core-free-icons'
import { toast } from 'vue-sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field'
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuthStore } from '@/core/stores/auth.store'
import type { AuthPosDevice } from '@/core/types/auth.types'
import { normalizeError } from '@/lib/errors'
import { posDeviceService } from '../../../services/pos-device.service'
import type { PosDeviceQuotaSummary } from '../../../types/pos-device.types'
import type { PosBranchOption } from '../../../types/sales.types'

const props = defineProps<{
  device: AuthPosDevice | null
  branches: PosBranchOption[]
  defaultBranchId: number | null
}>()

const emit = defineEmits<{
  activated: [device: AuthPosDevice]
  recheck: []
  logout: []
}>()

const router = useRouter()
const authStore = useAuthStore()

const canManageDevices = computed(
  () => authStore.hasRole('owner') || authStore.hasPermission('sales.device.manage'),
)

const activeTab = ref<'code' | 'quick'>('code')
const pairingCode = ref('')
const activating = ref(false)
const pairingError = ref('')

const quickBranchId = ref<string>('')
const quickName = ref('')
const quickRegistering = ref(false)
const quickErrors = ref<Record<string, string>>({})
const quickGeneralError = ref('')

const quota = ref<PosDeviceQuotaSummary | null>(null)
const loadingQuota = ref(false)

const isQuotaFull = computed(() => {
  if (!quota.value || quota.value.is_unlimited) return false
  return quota.value.used >= quota.value.limit
})

const statusMeta = computed(() => {
  const code = props.device?.error_code
  switch (code) {
    case 'POS_DEVICE_SUSPENDED':
      return {
        badge: 'Ditangguhkan',
        variant: 'destructive' as const,
        title: 'Perangkat Kasir Sedang Ditangguhkan',
        description:
          props.device?.message ||
          'Perangkat ini sedang dinonaktifkan sementara oleh Owner/Manager. Hubungi pengelola toko untuk mengaktifkan kembali.',
      }
    case 'POS_DEVICE_REVOKED':
      return {
        badge: 'Dicabut',
        variant: 'destructive' as const,
        title: 'Akses Perangkat Kasir Telah Dicabut',
        description:
          props.device?.message ||
          'Kredensial perangkat kasir ini telah dicabut. Minta kode aktivasi baru dari Owner/Manager untuk mendaftarkan ulang.',
      }
    case 'POS_DEVICE_BRANCH_UNAUTHORIZED':
    case 'POS_DEVICE_BRANCH_MISMATCH':
      return {
        badge: 'Cabang Tidak Sesuai',
        variant: 'destructive' as const,
        title: 'Akses Cabang Perangkat Dibatasi',
        description:
          props.device?.message ||
          'Akun Anda tidak memiliki akses ke cabang yang terikat pada terminal kasir ini.',
      }
    case 'POS_DEVICE_SESSION_CONFLICT':
      return {
        badge: 'Konflik Sesi',
        variant: 'destructive' as const,
        title: 'Perangkat Sedang Dipakai Sesi Lain',
        description:
          props.device?.message ||
          'Kredensial perangkat ini terdeteksi aktif bersamaan pada sesi kasir lain. Pastikan perangkat tidak diduplikasi.',
      }
    case 'POS_DEVICE_FINGERPRINT_MISMATCH':
      return {
        badge: 'Anomali Perangkat',
        variant: 'destructive' as const,
        title: 'Perubahan Lingkungan Perangkat Terdeteksi',
        description:
          props.device?.message ||
          'Sistem mendeteksi perpindahan OS/browser yang tidak wajar pada perangkat ini. Hubungi Owner untuk melakukan reset perangkat.',
      }
    default:
      return {
        badge: 'Belum Terdaftar',
        variant: 'secondary' as const,
        title: 'Perangkat Kasir Belum Terdaftar',
        description:
          props.device?.message ||
          'Browser atau perangkat ini belum terdaftar sebagai terminal Kasir POS. Masukkan kode aktivasi dari Owner/Manager untuk mulai menggunakan kasir.',
      }
  }
})

watch(
  () => [props.defaultBranchId, props.branches] as const,
  ([branchId, list]) => {
    if (!quickBranchId.value) {
      if (branchId) {
        quickBranchId.value = String(branchId)
      } else if (list.length > 0) {
        quickBranchId.value = String(list[0]!.id)
      }
    }
  },
  { immediate: true },
)

async function loadCurrentQuota() {
  loadingQuota.value = true
  try {
    const res = await posDeviceService.current()
    quota.value = res.quota
    if (!quickName.value && res.quota) {
      quickName.value = `Kasir ${res.quota.used + 1}`
    }
  } catch {
    // non-fatal
  } finally {
    loadingQuota.value = false
  }
}

async function handleActivateWithCode() {
  const code = pairingCode.value.trim()
  pairingError.value = ''
  if (code.length < 6) {
    pairingError.value = 'Masukkan kode aktivasi 8 karakter yang diberikan Owner/Manager.'
    return
  }

  activating.value = true
  try {
    const res = await posDeviceService.activate(code)
    toast.success(`Perangkat berhasil diaktifkan sebagai ${res.device.name} (${res.device.code}).`)
    authStore.setPosDevice(res.current_device)
    emit('activated', res.current_device)
  } catch (err) {
    const normalized = normalizeError(err)
    pairingError.value = normalized.errors.pairing_code || normalized.message
  } finally {
    activating.value = false
  }
}

async function handleQuickRegister() {
  quickErrors.value = {}
  quickGeneralError.value = ''

  if (!quickBranchId.value) {
    quickErrors.value.branch_id = 'Pilih cabang untuk perangkat ini.'
    return
  }
  if (quickName.value.trim().length < 2) {
    quickErrors.value.name = 'Nama perangkat minimal 2 karakter (mis. Kasir 1).'
    return
  }

  quickRegistering.value = true
  try {
    const res = await posDeviceService.quickRegister({
      branch_id: Number(quickBranchId.value),
      name: quickName.value.trim(),
    })
    toast.success(`Perangkat ini berhasil terdaftar sebagai ${res.device.name} (${res.device.code}).`)
    authStore.setPosDevice(res.current_device)
    emit('activated', res.current_device)
  } catch (err) {
    const normalized = normalizeError(err)
    if (normalized.status === 422 && Object.keys(normalized.errors).length > 0) {
      quickErrors.value = normalized.errors
      quickGeneralError.value = normalized.errors.device || ''
    } else {
      quickGeneralError.value = normalized.message
    }
  } finally {
    quickRegistering.value = false
  }
}

onMounted(() => {
  void loadCurrentQuota()
})
</script>

<template>
  <div class="flex flex-1 items-center justify-center overflow-y-auto p-4 sm:p-6">
    <Card class="w-full max-w-lg shadow-sm">
      <CardHeader class="gap-3">
        <div class="flex items-start justify-between gap-3">
          <div class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <HugeiconsIcon :icon="SecurityLockIcon" class="size-5" aria-hidden="true" />
          </div>
          <Badge :variant="statusMeta.variant">{{ statusMeta.badge }}</Badge>
        </div>
        <div class="flex flex-col gap-1">
          <CardTitle class="text-lg font-semibold">{{ statusMeta.title }}</CardTitle>
          <CardDescription class="text-xs leading-relaxed">
            {{ statusMeta.description }}
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent class="flex flex-col gap-4">
        <div
          v-if="device?.name"
          class="flex items-center justify-between rounded-lg border bg-muted/40 px-3.5 py-2.5 text-xs"
        >
          <div class="flex items-center gap-2">
            <HugeiconsIcon :icon="ComputerIcon" class="size-4 text-muted-foreground" aria-hidden="true" />
            <span class="font-medium text-foreground">{{ device.name }}</span>
            <Badge v-if="device.code" variant="outline" class="tabular-nums">{{ device.code }}</Badge>
          </div>
          <span v-if="device.branch_name" class="text-muted-foreground">{{ device.branch_name }}</span>
        </div>

        <Tabs v-model="activeTab" class="w-full">
          <TabsList class="grid w-full" :class="canManageDevices ? 'grid-cols-2' : 'grid-cols-1'">
            <TabsTrigger value="code" class="gap-1.5 text-xs">
              <HugeiconsIcon :icon="Key01Icon" class="size-3.5" aria-hidden="true" />
              Kode Aktivasi
            </TabsTrigger>
            <TabsTrigger v-if="canManageDevices" value="quick" class="gap-1.5 text-xs">
              <HugeiconsIcon :icon="ComputerIcon" class="size-3.5" aria-hidden="true" />
              Daftarkan Perangkat Ini
            </TabsTrigger>
          </TabsList>

          <TabsContent value="code" class="mt-4">
            <form class="flex flex-col gap-4" @submit.prevent="handleActivateWithCode">
              <FieldGroup>
                <Field :data-invalid="!!pairingError">
                  <FieldLabel for="pos-pairing-code">Kode Aktivasi 8 Karakter</FieldLabel>
                  <Input
                    id="pos-pairing-code"
                    v-model="pairingCode"
                    type="text"
                    placeholder="Contoh: ABCD-2345"
                    autocomplete="off"
                    class="uppercase tracking-widest tabular-nums"
                    :aria-invalid="!!pairingError"
                  />
                  <FieldDescription>
                    Minta kode aktivasi dari Owner atau Manager pada menu <strong>Outlet &amp; Gudang → Perangkat Kasir</strong>.
                  </FieldDescription>
                  <FieldError v-if="pairingError">{{ pairingError }}</FieldError>
                </Field>
              </FieldGroup>

              <Button type="submit" class="w-full" :disabled="activating">
                <Spinner v-if="activating" data-icon="inline-start" />
                <HugeiconsIcon v-else :icon="Key01Icon" data-icon="inline-start" aria-hidden="true" />
                Aktifkan Perangkat Kasir
              </Button>
            </form>
          </TabsContent>

          <TabsContent v-if="canManageDevices" value="quick" class="mt-4 flex flex-col gap-4">
            <div
              v-if="quota"
              class="flex items-center justify-between rounded-lg border bg-muted/30 px-3.5 py-2.5 text-xs"
            >
              <span class="text-muted-foreground">Kuota Perangkat Kasir</span>
              <div class="flex items-center gap-2 font-semibold tabular-nums">
                <span v-if="quota.is_unlimited">{{ quota.used }} / Unlimited</span>
                <span v-else>{{ quota.used }} / {{ quota.limit }} perangkat</span>
                <Badge v-if="quota.extra_limit > 0" variant="secondary" class="text-[10px]">
                  +{{ quota.extra_limit }} Add-on
                </Badge>
              </div>
            </div>

            <Alert v-if="isQuotaFull" variant="destructive">
              <HugeiconsIcon :icon="Alert02Icon" class="size-4" aria-hidden="true" />
              <AlertTitle class="text-xs font-semibold">Kuota Perangkat Kasir Penuh</AlertTitle>
              <AlertDescription class="flex flex-col gap-2 text-xs">
                <span>
                  Seluruh slot perangkat kasir pada paket aktif telah terpakai. Tambahkan add-on <strong>Tambahan Perangkat Kasir (POS)</strong> atau cabut perangkat yang sudah tidak digunakan.
                </span>
                <div class="flex flex-wrap gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    @click="router.push({ name: 'settings.index', query: { tab: 'subscription' } })"
                  >
                    <HugeiconsIcon :icon="SparklesIcon" data-icon="inline-start" aria-hidden="true" />
                    Ajukan Add-on Perangkat
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    @click="router.push({ name: 'sales.devices.index' })"
                  >
                    Kelola Perangkat
                  </Button>
                </div>
              </AlertDescription>
            </Alert>

            <Alert v-else-if="quickGeneralError" variant="destructive">
              <HugeiconsIcon :icon="Alert02Icon" class="size-4" aria-hidden="true" />
              <AlertTitle class="text-xs font-semibold">Gagal Mendaftarkan Perangkat</AlertTitle>
              <AlertDescription class="text-xs">{{ quickGeneralError }}</AlertDescription>
            </Alert>

            <form class="flex flex-col gap-4" @submit.prevent="handleQuickRegister">
              <FieldGroup>
                <Field :data-invalid="!!quickErrors.branch_id">
                  <FieldLabel for="quick-device-branch">Cabang / Outlet</FieldLabel>
                  <Select v-model="quickBranchId" :disabled="isQuotaFull || quickRegistering">
                    <SelectTrigger id="quick-device-branch" :aria-invalid="!!quickErrors.branch_id">
                      <SelectValue placeholder="Pilih cabang" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem v-for="b in branches" :key="b.id" :value="String(b.id)">
                          {{ b.name }}
                        </SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  <FieldError v-if="quickErrors.branch_id">{{ quickErrors.branch_id }}</FieldError>
                </Field>

                <Field :data-invalid="!!quickErrors.name">
                  <FieldLabel for="quick-device-name">Nama Terminal Kasir</FieldLabel>
                  <Input
                    id="quick-device-name"
                    v-model="quickName"
                    type="text"
                    placeholder="Contoh: Kasir 1"
                    :disabled="isQuotaFull || quickRegistering"
                    :aria-invalid="!!quickErrors.name"
                  />
                  <FieldDescription>
                    Browser ini akan otomatis dikenali sebagai terminal ini setiap kali kasir login.
                  </FieldDescription>
                  <FieldError v-if="quickErrors.name">{{ quickErrors.name }}</FieldError>
                </Field>
              </FieldGroup>

              <Button type="submit" class="w-full" :disabled="isQuotaFull || quickRegistering || loadingQuota">
                <Spinner v-if="quickRegistering" data-icon="inline-start" />
                <HugeiconsIcon v-else :icon="ComputerIcon" data-icon="inline-start" aria-hidden="true" />
                Buat &amp; Aktifkan Browser Ini
              </Button>
            </form>
          </TabsContent>
        </Tabs>
      </CardContent>

      <CardFooter class="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
        <Button type="button" variant="outline" size="sm" @click="emit('recheck')">
          <HugeiconsIcon :icon="RefreshIcon" data-icon="inline-start" aria-hidden="true" />
          Cek Ulang
        </Button>
        <div class="flex items-center gap-2">
          <Button type="button" variant="ghost" size="sm" @click="router.push({ name: 'dashboard' })">
            <HugeiconsIcon :icon="Store01Icon" data-icon="inline-start" aria-hidden="true" />
            Backoffice
          </Button>
          <Button type="button" variant="ghost" size="sm" class="text-destructive hover:text-destructive" @click="emit('logout')">
            <HugeiconsIcon :icon="Logout01Icon" data-icon="inline-start" aria-hidden="true" />
            Keluar
          </Button>
        </div>
      </CardFooter>
    </Card>
  </div>
</template>
