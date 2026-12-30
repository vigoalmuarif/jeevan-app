<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Clock,
  Layers,
  Lock,
  Package,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  XCircle,
} from '@lucide/vue'
import { toast } from 'vue-sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
import { normalizeError } from '@/lib/errors'
import SubscriptionRequestDialog, {
  type RequestDialogTarget,
} from '../components/SubscriptionRequestDialog.vue'
import { subscriptionService } from '../services/subscription.service'
import type {
  BillingCycle,
  CatalogAddonItem,
  CatalogIndustryPackageItem,
  CatalogPlanItem,
  ModuleEntitlementItem,
  SubscriptionCatalogData,
  SubscriptionChangeRequestItem,
  SubscriptionOverviewData,
} from '../types/subscription.types'

const auth = useAuthStore()

const loading = ref(true)
const errorMessage = ref<string | null>(null)
const overview = ref<SubscriptionOverviewData | null>(null)
const catalog = ref<SubscriptionCatalogData | null>(null)
const modules = ref<ModuleEntitlementItem[]>([])
const requests = ref<SubscriptionChangeRequestItem[]>([])

const selectedCycle = ref<BillingCycle>('monthly')
const activeCatalogTab = ref<'plans' | 'packages' | 'addons'>('plans')
const moduleFilter = ref<'all' | 'entitled' | 'locked'>('all')
const cancellingId = ref<number | null>(null)

const dialogOpen = ref(false)
const dialogTarget = ref<RequestDialogTarget | null>(null)

const canUpdate = computed(
  () => auth.hasRole('owner') || auth.hasPermission('core.setting.update'),
)

const currentPlanId = computed(() => overview.value?.subscription?.plan?.id ?? null)
const currentPlanSortOrder = computed(() => overview.value?.subscription?.plan?.sort_order ?? 0)
const currentBillingCycle = computed<BillingCycle>(
  () => overview.value?.subscription?.billing_cycle ?? 'monthly',
)

const hasPendingPlanChange = computed(() =>
  requests.value.some(r => r.request_type === 'plan_change' && r.status === 'pending'),
)

const activePackageIds = computed(
  () => new Set((overview.value?.active_industry_packages ?? []).map(p => p.id)),
)

const activeAddonIds = computed(
  () => new Set((overview.value?.active_addons ?? []).map(a => a.id)),
)

const pendingAddonIds = computed(
  () =>
    new Set(
      requests.value
        .filter(r => r.status === 'pending' && r.addon)
        .map(r => r.addon!.id),
    ),
)

const pendingPackageIds = computed(
  () =>
    new Set(
      requests.value
        .filter(r => r.status === 'pending' && r.industry_package)
        .map(r => r.industry_package!.id),
    ),
)

const filteredModules = computed(() => {
  if (moduleFilter.value === 'entitled') {
    return modules.value.filter(m => m.is_entitled)
  }
  if (moduleFilter.value === 'locked') {
    return modules.value.filter(m => !m.is_entitled)
  }
  return modules.value
})

function formatIdr(amount: number | null | undefined): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount ?? 0)
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function statusMeta(status: string): { label: string; className: string } {
  switch (status) {
    case 'active':
      return { label: 'Aktif', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' }
    case 'trial':
      return { label: 'Masa Uji Coba', className: 'border-blue-200 bg-blue-50 text-blue-700' }
    case 'past_due':
      return { label: 'Jatuh Tempo', className: 'border-amber-200 bg-amber-50 text-amber-700' }
    case 'cancelled':
      return { label: 'Dibatalkan', className: 'border-rose-200 bg-rose-50 text-rose-700' }
    default:
      return { label: status, className: 'border-border bg-muted text-muted-foreground' }
  }
}

function requestStatusMeta(status: string): { label: string; className: string } {
  switch (status) {
    case 'pending':
      return { label: 'Menunggu Persetujuan', className: 'border-amber-200 bg-amber-50 text-amber-700' }
    case 'applied':
      return { label: 'Disetujui & Aktif', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' }
    case 'rejected':
      return { label: 'Ditolak', className: 'border-rose-200 bg-rose-50 text-rose-700' }
    case 'cancelled':
      return { label: 'Dibatalkan', className: 'border-border bg-muted text-muted-foreground' }
    default:
      return { label: status, className: 'border-border bg-muted text-muted-foreground' }
  }
}

function sourceLabel(source: string | null): string {
  switch (source) {
    case 'plan':
      return 'Termasuk di Paket'
    case 'package':
      return 'Paket Industri'
    case 'addon':
      return 'Add-on'
    case 'override':
      return 'Override Operator'
    default:
      return 'Aktif'
  }
}

function requestSummaryLabel(req: SubscriptionChangeRequestItem): string {
  if (req.request_type === 'plan_change') {
    const dir = req.change_type === 'downgrade' ? 'Downgrade' : 'Upgrade'
    const toName = req.to_plan?.name ?? 'Paket Baru'
    const cycle = req.billing_cycle === 'yearly' ? 'Tahunan' : 'Bulanan'
    return `${dir} ke ${toName} (${cycle})`
  }
  if (req.request_type === 'addon_purchase') {
    const qty = req.quantity && req.quantity > 1 ? ` ×${req.quantity}` : ''
    return `Tambah Add-on: ${req.addon?.name ?? '-'}${qty}`
  }
  if (req.request_type === 'addon_deactivate') {
    return `Nonaktifkan Add-on: ${req.addon?.name ?? '-'}`
  }
  if (req.request_type === 'package_subscribe') {
    return `Aktifkan Paket Industri: ${req.industry_package?.name ?? '-'}`
  }
  if (req.request_type === 'package_unsubscribe') {
    return `Berhenti Paket Industri: ${req.industry_package?.name ?? '-'}`
  }
  return req.request_type
}

function formatLimitValue(val: number | undefined): string {
  if (val === undefined) return '—'
  if (val === -1) return 'Unlimited'
  return val.toLocaleString('id-ID')
}

async function fetchAll() {
  loading.value = true
  errorMessage.value = null
  try {
    const [ov, cat, mods, reqs] = await Promise.all([
      subscriptionService.getOverview(),
      subscriptionService.getCatalog(),
      subscriptionService.getModules(),
      subscriptionService.listRequests(),
    ])
    overview.value = ov
    catalog.value = cat
    modules.value = mods
    requests.value = reqs
    if (ov.subscription?.billing_cycle) {
      selectedCycle.value = ov.subscription.billing_cycle
    }
  } catch (err) {
    errorMessage.value = normalizeError(err).message
  } finally {
    loading.value = false
  }
}

function openPlanDialog(plan: CatalogPlanItem) {
  const isDowngrade = plan.sort_order < currentPlanSortOrder.value
  dialogTarget.value = {
    kind: 'plan',
    plan,
    billingCycle: selectedCycle.value,
    isDowngrade,
  }
  dialogOpen.value = true
}

function openAddonDialog(addon: CatalogAddonItem, action: 'addon_purchase' | 'addon_deactivate') {
  dialogTarget.value = {
    kind: 'addon',
    addon,
    action,
    billingCycle: selectedCycle.value,
  }
  dialogOpen.value = true
}

function openPackageDialog(
  pkg: CatalogIndustryPackageItem,
  action: 'package_subscribe' | 'package_unsubscribe',
) {
  dialogTarget.value = {
    kind: 'package',
    pkg,
    action,
    billingCycle: selectedCycle.value,
  }
  dialogOpen.value = true
}

async function handleCancelRequest(req: SubscriptionChangeRequestItem) {
  if (cancellingId.value) return
  cancellingId.value = req.id
  try {
    await subscriptionService.cancelRequest(req.id)
    toast.success('Pengajuan berhasil dibatalkan.')
    await fetchAll()
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    cancellingId.value = null
  }
}

onMounted(fetchAll)
</script>

<template>
  <div class="space-y-6">
    <!-- Loading -->
    <div v-if="loading" class="space-y-4">
      <div class="grid gap-4 md:grid-cols-3">
        <Skeleton class="h-36 rounded-xl" />
        <Skeleton class="h-36 rounded-xl" />
        <Skeleton class="h-36 rounded-xl" />
      </div>
      <Skeleton class="h-56 rounded-xl" />
      <Skeleton class="h-72 rounded-xl" />
    </div>

    <!-- Error -->
    <Alert v-else-if="errorMessage" variant="destructive">
      <AlertTriangle class="size-4" />
      <AlertTitle>Gagal memuat informasi langganan</AlertTitle>
      <AlertDescription class="mt-2 flex items-center justify-between gap-4">
        <span>{{ errorMessage }}</span>
        <Button size="sm" variant="outline" @click="fetchAll">
          <RefreshCw class="mr-1.5 size-3.5" />
          Coba Lagi
        </Button>
      </AlertDescription>
    </Alert>

    <template v-else-if="overview">
      <!-- Grace Period / Read-Only Alert -->
      <Alert
        v-if="overview.subscription?.is_read_only"
        variant="destructive"
      >
        <AlertTriangle class="size-4" />
        <AlertTitle class="text-sm font-semibold">
          Mode Hanya-Baca Aktif (Masa Tenggang Berakhir)
        </AlertTitle>
        <AlertDescription class="text-xs">
          Transaksi &amp; perubahan data operasional sedang ditangguhkan sementara. Anda tetap dapat mengakses laporan dan mengajukan perpanjangan/upgrade paket di halaman ini.
        </AlertDescription>
      </Alert>

      <Alert
        v-else-if="overview.subscription?.is_in_grace_period"
        class="border-amber-300 bg-amber-50 text-amber-900"
      >
        <Clock class="size-4 text-amber-600" />
        <AlertTitle class="text-sm font-semibold">
          Masa Tenggang Aktif (Berakhir {{ formatDate(overview.subscription.grace_period_ends_at) }})
        </AlertTitle>
        <AlertDescription class="text-xs text-amber-800">
          Operasional kasir dan seluruh modul tetap aktif selama masa tenggang. Segera ajukan perpanjangan agar akun tidak beralih ke Mode Hanya-Baca.
        </AlertDescription>
      </Alert>

      <!-- Pending Banner -->
      <Alert
        v-if="overview.pending_requests_count > 0"
        class="border-amber-200 bg-amber-50/70 text-amber-900"
      >
        <Clock class="size-4 text-amber-600" />
        <AlertTitle class="text-sm font-semibold">
          {{ overview.pending_requests_count }} Pengajuan Menunggu Persetujuan Operator
        </AlertTitle>
        <AlertDescription class="text-xs text-amber-800">
          Perubahan paket, paket industri, atau add-on akan aktif secara otomatis setelah disetujui oleh tim operator platform.
        </AlertDescription>
      </Alert>

      <!-- Top Summary Cards -->
      <div class="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader class="pb-2">
            <div class="flex items-center justify-between">
              <CardDescription class="text-xs font-medium">Paket Aktif</CardDescription>
              <Badge
                v-if="overview.subscription"
                variant="outline"
                :class="statusMeta(overview.subscription.status).className"
              >
                {{ statusMeta(overview.subscription.status).label }}
              </Badge>
            </div>
            <CardTitle class="text-2xl font-bold tracking-tight">
              {{ overview.subscription?.plan?.name ?? 'Belum Berlangganan' }}
            </CardTitle>
          </CardHeader>
          <CardContent class="space-y-1.5 text-xs text-muted-foreground">
            <p v-if="overview.subscription?.plan?.description">
              {{ overview.subscription.plan.description }}
            </p>
            <div class="flex items-center justify-between pt-2 border-t">
              <span>Siklus</span>
              <span class="font-medium text-foreground">
                {{ overview.subscription?.billing_cycle === 'yearly' ? 'Tahunan' : 'Bulanan' }}
              </span>
            </div>
            <div class="flex items-center justify-between">
              <span>Berakhir Pada</span>
              <span class="font-medium text-foreground tabular-nums">
                {{ formatDate(overview.subscription?.current_period_end) }}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="pb-2">
            <div class="flex items-center justify-between gap-2">
              <CardDescription class="text-xs font-medium">Estimasi Tagihan Berjalan</CardDescription>
              <Badge
                v-if="overview.subscription?.is_grandfathered"
                variant="outline"
                class="border-emerald-200 bg-emerald-50 text-[10px] text-emerald-700"
              >
                Harga Terkunci
              </Badge>
            </div>
            <CardTitle class="text-2xl font-bold tracking-tight tabular-nums">
              {{ formatIdr(overview.billing_summary.total) }}
            </CardTitle>
          </CardHeader>
          <CardContent class="space-y-1.5 text-xs text-muted-foreground">
            <div class="flex items-center justify-between">
              <span>Paket Dasar</span>
              <span class="font-medium text-foreground tabular-nums">
                {{ formatIdr(overview.billing_summary.plan_price) }}
              </span>
            </div>
            <p
              v-if="overview.subscription?.is_grandfathered && overview.subscription.current_catalog_price"
              class="text-[11px] text-emerald-700 tabular-nums"
            >
              Harga katalog saat ini {{ formatIdr(overview.subscription.current_catalog_price) }} — tarif lama Anda tetap terjaga.
            </p>
            <div class="flex items-center justify-between">
              <span>Paket Industri ({{ overview.active_industry_packages.length }})</span>
              <span class="font-medium text-foreground tabular-nums">
                {{ formatIdr(overview.billing_summary.packages.reduce((s, p) => s + Number(p.price || 0), 0)) }}
              </span>
            </div>
            <div class="flex items-center justify-between">
              <span>Add-on Aktif ({{ overview.active_addons.length }})</span>
              <span class="font-medium text-foreground tabular-nums">
                {{ formatIdr(overview.billing_summary.addons.reduce((s, a) => s + Number(a.subtotal || 0), 0)) }}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="pb-2">
            <div class="flex items-center justify-between">
              <CardDescription class="text-xs font-medium">Hak Akses Modul</CardDescription>
              <ShieldCheck class="size-4 text-primary" />
            </div>
            <CardTitle class="text-2xl font-bold tracking-tight tabular-nums">
              {{ overview.modules_summary.entitled_count }}
              <span class="text-base font-normal text-muted-foreground">
                / {{ overview.modules_summary.total_count }} modul aktif
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent class="space-y-1.5 text-xs text-muted-foreground">
            <p>
              Hak akses modul ditentukan dari kombinasi paket aktif, paket industri, add-on, dan override operator.
            </p>
            <div class="pt-1">
              <Button size="sm" variant="outline" class="h-7 text-xs" @click="fetchAll">
                <RefreshCw class="mr-1.5 size-3" />
                Segarkan Status
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <!-- Quota Usage -->
      <Card>
        <CardHeader>
          <CardTitle class="text-base font-semibold">Penggunaan Kuota Saat Ini</CardTitle>
          <CardDescription>
            Perbandingan pemakaian aktual terhadap batas paket aktif ditambah add-on kuota.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <div
              v-for="item in overview.usage"
              :key="item.key"
              class="rounded-lg border p-3.5 space-y-2"
              :class="item.is_exceeded ? 'border-rose-300 bg-rose-50/40' : ''"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-medium text-muted-foreground">{{ item.label }}</span>
                <Badge
                  v-if="item.is_unlimited"
                  variant="secondary"
                  class="text-[10px] font-medium"
                >
                  Unlimited
                </Badge>
                <Badge
                  v-else-if="item.is_exceeded"
                  variant="destructive"
                  class="text-[10px]"
                >
                  Melebihi
                </Badge>
              </div>
              <div class="text-lg font-bold tracking-tight tabular-nums">
                {{ item.used.toLocaleString('id-ID') }}
                <span v-if="!item.is_unlimited" class="text-xs font-normal text-muted-foreground">
                  / {{ item.effective_limit.toLocaleString('id-ID') }}
                </span>
              </div>
              <div v-if="!item.is_unlimited" class="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  class="h-full rounded-full transition-all"
                  :class="
                    item.is_exceeded
                      ? 'bg-rose-500'
                      : item.percentage >= 85
                        ? 'bg-amber-500'
                        : 'bg-primary'
                  "
                  :style="{ width: `${Math.min(100, item.percentage)}%` }"
                />
              </div>
              <p v-if="item.extra_limit > 0" class="text-[11px] text-emerald-700 tabular-nums">
                Termasuk +{{ item.extra_limit.toLocaleString('id-ID') }} dari add-on
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <!-- Catalog: Plans / Industry Packages / Addons -->
      <Card v-if="catalog">
        <CardHeader class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle class="text-base font-semibold">Katalog Paket & Tambahan</CardTitle>
            <CardDescription>
              Ajukan upgrade/downgrade paket, paket vertikal industri, atau add-on kuota & modul.
            </CardDescription>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <div class="inline-flex rounded-lg border bg-muted/40 p-0.5 text-xs">
              <button
                type="button"
                class="rounded-md px-3 py-1.5 font-medium transition-colors"
                :class="selectedCycle === 'monthly' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'"
                @click="selectedCycle = 'monthly'"
              >
                Bulanan
              </button>
              <button
                type="button"
                class="rounded-md px-3 py-1.5 font-medium transition-colors"
                :class="selectedCycle === 'yearly' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'"
                @click="selectedCycle = 'yearly'"
              >
                Tahunan
              </button>
            </div>
          </div>
        </CardHeader>

        <CardContent class="space-y-5">
          <!-- Sub-tab switcher -->
          <div class="flex flex-wrap gap-2 border-b pb-3">
            <Button
              size="sm"
              :variant="activeCatalogTab === 'plans' ? 'default' : 'outline'"
              @click="activeCatalogTab = 'plans'"
            >
              <Sparkles class="mr-1.5 size-3.5" />
              Paket Langganan ({{ catalog.plans.length }})
            </Button>
            <Button
              size="sm"
              :variant="activeCatalogTab === 'packages' ? 'default' : 'outline'"
              @click="activeCatalogTab = 'packages'"
            >
              <Building2 class="mr-1.5 size-3.5" />
              Paket Industri ({{ catalog.industry_packages.length }})
            </Button>
            <Button
              size="sm"
              :variant="activeCatalogTab === 'addons' ? 'default' : 'outline'"
              @click="activeCatalogTab = 'addons'"
            >
              <Package class="mr-1.5 size-3.5" />
              Add-on ({{ catalog.addons.length }})
            </Button>
          </div>

          <!-- Plans Grid -->
          <div v-if="activeCatalogTab === 'plans'" class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <div
              v-for="plan in catalog.plans"
              :key="plan.id"
              class="flex flex-col justify-between rounded-xl border p-4 transition-colors"
              :class="plan.id === currentPlanId ? 'border-primary bg-primary/5' : 'bg-card'"
            >
              <div class="space-y-3">
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <h3 class="font-semibold text-base">{{ plan.name }}</h3>
                    <p class="text-xs text-muted-foreground mt-0.5">
                      {{ plan.description ?? 'Paket langganan Jeevan' }}
                    </p>
                  </div>
                  <Badge v-if="plan.id === currentPlanId" variant="default" class="shrink-0">
                    Aktif
                  </Badge>
                </div>

                <div class="pt-1">
                  <span class="text-2xl font-bold tracking-tight tabular-nums">
                    {{ formatIdr(plan.prices[selectedCycle]?.price ?? 0) }}
                  </span>
                  <span class="text-xs text-muted-foreground">
                    /{{ selectedCycle === 'yearly' ? 'tahun' : 'bulan' }}
                  </span>
                </div>

                <div class="space-y-1.5 border-t pt-3 text-xs">
                  <div class="flex justify-between">
                    <span class="text-muted-foreground">Staf</span>
                    <span class="font-medium tabular-nums">{{ formatLimitValue(plan.limits.max_users) }}</span>
                  </div>
                  <div class="flex justify-between">
                    <span class="text-muted-foreground">Cabang</span>
                    <span class="font-medium tabular-nums">{{ formatLimitValue(plan.limits.max_branches) }}</span>
                  </div>
                  <div class="flex justify-between">
                    <span class="text-muted-foreground">Gudang Fisik</span>
                    <span class="font-medium tabular-nums">{{ formatLimitValue(plan.limits.max_warehouses) }}</span>
                  </div>
                  <div class="flex justify-between">
                    <span class="text-muted-foreground">Perangkat Kasir</span>
                    <span class="font-medium tabular-nums">{{ formatLimitValue(plan.limits.max_pos_devices) }}</span>
                  </div>
                  <div class="flex justify-between">
                    <span class="text-muted-foreground">Produk</span>
                    <span class="font-medium tabular-nums">{{ formatLimitValue(plan.limits.max_products) }}</span>
                  </div>
                  <div class="flex justify-between">
                    <span class="text-muted-foreground">Transaksi/Bln</span>
                    <span class="font-medium tabular-nums">{{ formatLimitValue(plan.limits.max_transactions_per_month) }}</span>
                  </div>
                </div>
              </div>

              <div class="mt-4 pt-3 border-t">
                <Button
                  v-if="plan.id === currentPlanId && selectedCycle === currentBillingCycle"
                  variant="secondary"
                  class="w-full"
                  disabled
                >
                  Paket Saat Ini
                </Button>
                <Button
                  v-else
                  :variant="plan.sort_order < currentPlanSortOrder ? 'outline' : 'default'"
                  class="w-full"
                  :disabled="!canUpdate || hasPendingPlanChange"
                  @click="openPlanDialog(plan)"
                >
                  <ArrowDownRight v-if="plan.sort_order < currentPlanSortOrder" class="mr-1.5 size-4" />
                  <ArrowUpRight v-else class="mr-1.5 size-4" />
                  {{
                    plan.id === currentPlanId
                      ? `Ubah ke ${selectedCycle === 'yearly' ? 'Tahunan' : 'Bulanan'}`
                      : plan.sort_order < currentPlanSortOrder
                        ? 'Ajukan Downgrade'
                        : 'Ajukan Upgrade'
                  }}
                </Button>
              </div>
            </div>
          </div>

          <!-- Industry Packages Grid -->
          <div v-else-if="activeCatalogTab === 'packages'" class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <div
              v-for="pkg in catalog.industry_packages"
              :key="pkg.id"
              class="flex flex-col justify-between rounded-xl border p-4"
              :class="activePackageIds.has(pkg.id) ? 'border-emerald-300 bg-emerald-50/30' : ''"
            >
              <div class="space-y-2">
                <div class="flex items-start justify-between gap-2">
                  <h3 class="font-semibold text-sm">{{ pkg.name }}</h3>
                  <Badge v-if="activePackageIds.has(pkg.id)" variant="outline" class="border-emerald-300 bg-emerald-50 text-emerald-700">
                    Aktif
                  </Badge>
                </div>
                <p class="text-xs text-muted-foreground">
                  {{ pkg.description ?? 'Paket modul vertikal sesuai jenis usaha.' }}
                </p>
                <div class="pt-1 text-lg font-bold tabular-nums">
                  {{ formatIdr(pkg.prices[selectedCycle]?.price ?? 0) }}
                  <span class="text-xs font-normal text-muted-foreground">
                    /{{ selectedCycle === 'yearly' ? 'tahun' : 'bulan' }}
                  </span>
                </div>
                <div v-if="pkg.modules.length > 0" class="flex flex-wrap gap-1 pt-1">
                  <Badge v-for="m in pkg.modules" :key="m.id" variant="secondary" class="text-[11px]">
                    {{ m.name }}
                  </Badge>
                </div>
              </div>
              <div class="mt-4 pt-3 border-t">
                <Button
                  v-if="activePackageIds.has(pkg.id)"
                  variant="outline"
                  size="sm"
                  class="w-full"
                  :disabled="!canUpdate || pendingPackageIds.has(pkg.id)"
                  @click="openPackageDialog(pkg, 'package_unsubscribe')"
                >
                  {{ pendingPackageIds.has(pkg.id) ? 'Pengajuan Pending' : 'Ajukan Berhenti' }}
                </Button>
                <Button
                  v-else
                  size="sm"
                  class="w-full"
                  :disabled="!canUpdate || pendingPackageIds.has(pkg.id)"
                  @click="openPackageDialog(pkg, 'package_subscribe')"
                >
                  {{ pendingPackageIds.has(pkg.id) ? 'Pengajuan Pending' : 'Ajukan Aktivasi' }}
                </Button>
              </div>
            </div>
          </div>

          <!-- Addons Grid -->
          <div v-else class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <div
              v-for="addon in catalog.addons"
              :key="addon.id"
              class="flex flex-col justify-between rounded-xl border p-4"
              :class="activeAddonIds.has(addon.id) ? 'border-emerald-300 bg-emerald-50/30' : ''"
            >
              <div class="space-y-2">
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <h3 class="font-semibold text-sm">{{ addon.name }}</h3>
                    <Badge variant="secondary" class="mt-1 text-[10px]">
                      {{ addon.type === 'module' ? 'Modul' : addon.type === 'bundle' ? 'Paket Kuota' : 'Per Unit' }}
                    </Badge>
                  </div>
                  <Badge v-if="activeAddonIds.has(addon.id)" variant="outline" class="border-emerald-300 bg-emerald-50 text-emerald-700">
                    Aktif
                  </Badge>
                </div>
                <p v-if="addon.description" class="text-xs text-muted-foreground">
                  {{ addon.description }}
                </p>
                <div class="pt-1 text-lg font-bold tabular-nums">
                  {{ formatIdr(addon.prices[selectedCycle]?.price ?? 0) }}
                  <span class="text-xs font-normal text-muted-foreground">
                    /{{ selectedCycle === 'yearly' ? 'tahun' : 'bulan' }}
                  </span>
                </div>
              </div>
              <div class="mt-4 pt-3 border-t flex gap-2">
                <Button
                  v-if="addon.type !== 'module' || !activeAddonIds.has(addon.id)"
                  size="sm"
                  class="flex-1"
                  :disabled="!canUpdate || pendingAddonIds.has(addon.id)"
                  @click="openAddonDialog(addon, 'addon_purchase')"
                >
                  {{ pendingAddonIds.has(addon.id) ? 'Pengajuan Pending' : 'Ajukan Tambah' }}
                </Button>
                <Button
                  v-if="activeAddonIds.has(addon.id)"
                  variant="outline"
                  size="sm"
                  class="flex-1"
                  :disabled="!canUpdate || pendingAddonIds.has(addon.id)"
                  @click="openAddonDialog(addon, 'addon_deactivate')"
                >
                  Ajukan Nonaktif
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <!-- Module Entitlements Matrix -->
      <Card>
        <CardHeader class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle class="text-base font-semibold flex items-center gap-2">
              <Layers class="size-4 text-primary" />
              Daftar Modul & Hak Akses
            </CardTitle>
            <CardDescription>
              Status akses modul merchant beserta sumber aktivasi (Paket, Paket Industri, atau Add-on).
            </CardDescription>
          </div>
          <div class="inline-flex rounded-lg border bg-muted/40 p-0.5 text-xs">
            <button
              type="button"
              class="rounded-md px-2.5 py-1 font-medium"
              :class="moduleFilter === 'all' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground'"
              @click="moduleFilter = 'all'"
            >
              Semua ({{ modules.length }})
            </button>
            <button
              type="button"
              class="rounded-md px-2.5 py-1 font-medium"
              :class="moduleFilter === 'entitled' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground'"
              @click="moduleFilter = 'entitled'"
            >
              Aktif ({{ modules.filter(m => m.is_entitled).length }})
            </button>
            <button
              type="button"
              class="rounded-md px-2.5 py-1 font-medium"
              :class="moduleFilter === 'locked' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground'"
              @click="moduleFilter = 'locked'"
            >
              Terkunci ({{ modules.filter(m => !m.is_entitled).length }})
            </button>
          </div>
        </CardHeader>
        <CardContent>
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div
              v-for="mod in filteredModules"
              :key="mod.id"
              class="flex items-start justify-between gap-3 rounded-lg border p-3"
              :class="mod.is_entitled ? 'bg-card' : 'bg-muted/20 opacity-75'"
            >
              <div class="space-y-1 min-w-0">
                <div class="flex items-center gap-1.5">
                  <CheckCircle2 v-if="mod.is_entitled" class="size-4 shrink-0 text-emerald-600" />
                  <Lock v-else class="size-4 shrink-0 text-muted-foreground" />
                  <span class="font-medium text-sm truncate">{{ mod.name }}</span>
                </div>
                <p v-if="mod.description" class="text-xs text-muted-foreground line-clamp-2">
                  {{ mod.description }}
                </p>
              </div>
              <Badge
                v-if="mod.is_entitled"
                variant="outline"
                class="shrink-0 text-[10px] border-emerald-200 bg-emerald-50 text-emerald-700"
              >
                {{ sourceLabel(mod.source) }}
              </Badge>
              <Badge v-else variant="secondary" class="shrink-0 text-[10px]">
                Terkunci
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      <!-- Pending & Historical Requests Table -->
      <Card>
        <CardHeader>
          <CardTitle class="text-base font-semibold">Riwayat Pengajuan Perubahan</CardTitle>
          <CardDescription>
            Semua pengajuan upgrade/downgrade paket, paket industri, dan add-on yang menunggu atau telah diproses operator.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div
            v-if="requests.length === 0"
            class="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground"
          >
            Belum ada pengajuan perubahan langganan.
          </div>

          <div v-else class="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tanggal</TableHead>
                  <TableHead>Detail Pengajuan</TableHead>
                  <TableHead class="text-right">Estimasi Biaya</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Catatan</TableHead>
                  <TableHead class="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow v-for="req in requests" :key="req.id">
                  <TableCell class="whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                    {{ formatDate(req.created_at) }}
                  </TableCell>
                  <TableCell class="space-y-1">
                    <div class="font-medium text-sm">{{ requestSummaryLabel(req) }}</div>
                    <div
                      v-if="req.overage_warnings && req.overage_warnings.length > 0"
                      class="flex items-center gap-1 text-xs text-amber-700"
                    >
                      <AlertTriangle class="size-3.5 shrink-0" />
                      <span>
                        {{ req.overage_warnings.length }} kuota melebihi batas paket tujuan (diteruskan ke operator)
                      </span>
                    </div>
                  </TableCell>
                  <TableCell class="text-right whitespace-nowrap font-medium tabular-nums">
                    {{ req.estimated_price !== null ? formatIdr(req.estimated_price) : '—' }}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" :class="requestStatusMeta(req.status).className">
                      {{ requestStatusMeta(req.status).label }}
                    </Badge>
                    <p v-if="req.rejection_reason" class="mt-1 text-xs text-rose-600">
                      Alasan: {{ req.rejection_reason }}
                    </p>
                  </TableCell>
                  <TableCell class="max-w-xs text-xs text-muted-foreground">
                    {{ req.notes || '—' }}
                  </TableCell>
                  <TableCell class="text-right">
                    <Button
                      v-if="req.status === 'pending' && canUpdate"
                      size="sm"
                      variant="ghost"
                      class="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                      :disabled="cancellingId === req.id"
                      @click="handleCancelRequest(req)"
                    >
                      <Spinner v-if="cancellingId === req.id" class="mr-1.5 size-3.5" />
                      <XCircle v-else class="mr-1.5 size-3.5" />
                      Batalkan
                    </Button>
                    <span v-else class="text-xs text-muted-foreground">—</span>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </template>

    <SubscriptionRequestDialog
      v-model:open="dialogOpen"
      :target="dialogTarget"
      :usage="overview?.usage ?? []"
      @submitted="fetchAll"
    />
  </div>
</template>
