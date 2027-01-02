<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref } from 'vue'
import axios from 'axios'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  AlertCircleIcon,
  LockIcon,
  PackageIcon,
  ShoppingBag02Icon,
  ShoppingCart01Icon,
} from '@hugeicons/core-free-icons'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuthStore } from '@/core/stores/auth.store'
import { dashboardService } from '../services/dashboard.service'
import type {
  DashboardBootstrapData,
  DashboardFilterParams,
  DashboardInventoryData,
  DashboardPeriodMeta,
  DashboardPreset,
  DashboardPurchaseData,
  DashboardSalesData,
  DashboardViewKey,
  TopProductsSortBy,
} from '../types/dashboard.types'
import DashboardSkeleton from '../components/DashboardSkeleton.vue'
import DashboardToolbar from '../components/DashboardToolbar.vue'
import DashboardWelcomeView from '../components/DashboardWelcomeView.vue'

// Code-splitting per domain view agar role Kasir/Gudang/Purchasing hanya memuat bundle domainnya
const DashboardSalesView = defineAsyncComponent({
  loader: () => import('../components/DashboardSalesView.vue'),
  loadingComponent: DashboardSkeleton,
  delay: 120,
})
const DashboardInventoryView = defineAsyncComponent({
  loader: () => import('../components/DashboardInventoryView.vue'),
  loadingComponent: DashboardSkeleton,
  delay: 120,
})
const DashboardPurchaseView = defineAsyncComponent({
  loader: () => import('../components/DashboardPurchaseView.vue'),
  loadingComponent: DashboardSkeleton,
  delay: 120,
})

interface UiErrorState {
  kind: 'permission' | 'module' | 'validation' | 'server'
  code?: string
  message: string
  details?: Record<string, string[]>
}

const authStore = useAuthStore()

const bootstrapLoading = ref(true)
const viewLoading = ref(false)
const bootstrap = ref<DashboardBootstrapData | null>(null)
const activeView = ref<DashboardViewKey | null>(null)
const uiError = ref<UiErrorState | null>(null)
const lastUpdatedLabel = ref<string | null>(null)

// Anti race-condition counter agar response lama tidak pernah menimpa filter terbaru
let requestSequence = 0

// Shared filter controls
const preset = ref<DashboardPreset>('7d')
const dateFrom = ref<string | null>(null)
const dateTo = ref<string | null>(null)
const branchId = ref<number | null>(null)
const warehouseId = ref<number | null>(null)
const topProductsBy = ref<TopProductsSortBy>('revenue')

// Cached per-view payloads (cleared when filters change)
const salesData = ref<DashboardSalesData | null>(null)
const inventoryData = ref<DashboardInventoryData | null>(null)
const purchaseData = ref<DashboardPurchaseData | null>(null)

const availableViews = computed<DashboardViewKey[]>(() => bootstrap.value?.available_views ?? [])
const showViewTabs = computed(() => availableViews.value.length > 1)

const viewMeta: Record<DashboardViewKey, { label: string; icon: typeof ShoppingCart01Icon }> = {
  sales: { label: 'Penjualan', icon: ShoppingCart01Icon },
  inventory: { label: 'Inventori & Gudang', icon: PackageIcon },
  purchase: { label: 'Pembelian & Hutang', icon: ShoppingBag02Icon },
}

const activeScopeBadge = computed<string | null>(() => {
  if (!bootstrap.value) return null
  if (activeView.value === 'inventory') {
    if (bootstrap.value.warehouses.length === 1) {
      return bootstrap.value.warehouses[0]?.name ?? null
    }
    return null
  }
  if (bootstrap.value.branches.length === 1) {
    return bootstrap.value.branches[0]?.name ?? null
  }
  return null
})

const activePeriodMeta = computed<DashboardPeriodMeta | null>(() => {
  if (activeView.value === 'sales') return salesData.value?.period ?? null
  if (activeView.value === 'inventory') return inventoryData.value?.period ?? null
  if (activeView.value === 'purchase') return purchaseData.value?.period ?? null
  return null
})

function formatNowTime(): string {
  const now = new Date()
  const h = String(now.getHours()).padStart(2, '0')
  const m = String(now.getMinutes()).padStart(2, '0')
  return `${h}:${m}`
}

function parseAxiosError(err: unknown): UiErrorState {
  if (axios.isAxiosError(err)) {
    const status = err.response?.status
    const payload = err.response?.data as
      | { error?: { code?: string; message?: string; details?: Record<string, string[]> }; message?: string; errors?: Record<string, string[]> }
      | undefined
    const code = payload?.error?.code
    const message = payload?.error?.message || payload?.message || 'Gagal memuat data dashboard.'
    const details = payload?.error?.details || payload?.errors

    if (status === 403 && code === 'MODULE_NOT_ENTITLED') {
      return { kind: 'module', code, message }
    }
    if (status === 403) {
      return { kind: 'permission', code, message }
    }
    if (status === 422) {
      return { kind: 'validation', code, message, details }
    }
    return { kind: 'server', code, message }
  }

  return {
    kind: 'server',
    message: 'Terjadi gangguan koneksi ke server. Silakan coba lagi.',
  }
}

function buildFilterParams(fresh: boolean): DashboardFilterParams {
  return {
    preset: preset.value,
    date_from: preset.value === 'custom' ? (dateFrom.value ?? undefined) : undefined,
    date_to: preset.value === 'custom' ? (dateTo.value ?? undefined) : undefined,
    branch_id: branchId.value,
    warehouse_id: warehouseId.value,
    top_products_by: topProductsBy.value,
    fresh: fresh || undefined,
  }
}

async function fetchActiveView(force = false, fresh = false): Promise<void> {
  const view = activeView.value
  if (!view || !bootstrap.value) return

  if (preset.value === 'custom' && (!dateFrom.value || !dateTo.value)) {
    return
  }

  if (!force) {
    if (view === 'sales' && salesData.value) return
    if (view === 'inventory' && inventoryData.value) return
    if (view === 'purchase' && purchaseData.value) return
  }

  const seq = ++requestSequence
  viewLoading.value = true
  uiError.value = null

  try {
    const params = buildFilterParams(fresh)
    if (view === 'sales') {
      const result = await dashboardService.getSalesOverview(params)
      if (seq !== requestSequence) return
      salesData.value = result
    } else if (view === 'inventory') {
      const result = await dashboardService.getInventoryOverview(params)
      if (seq !== requestSequence) return
      inventoryData.value = result
    } else if (view === 'purchase') {
      const result = await dashboardService.getPurchaseOverview(params)
      if (seq !== requestSequence) return
      purchaseData.value = result
    }
    lastUpdatedLabel.value = formatNowTime()
  } catch (err) {
    if (seq !== requestSequence) return
    uiError.value = parseAxiosError(err)
  } finally {
    if (seq === requestSequence) {
      viewLoading.value = false
    }
  }
}

function invalidateCaches(): void {
  salesData.value = null
  inventoryData.value = null
  purchaseData.value = null
}

async function loadBootstrap(): Promise<void> {
  bootstrapLoading.value = true
  uiError.value = null
  invalidateCaches()

  try {
    const data = await dashboardService.getBootstrap()
    bootstrap.value = data
    activeView.value = data.default_view

    if (data.default_view === 'purchase') {
      preset.value = '30d'
    }

    if (data.default_view) {
      await fetchActiveView(true, false)
    }
  } catch (err) {
    uiError.value = parseAxiosError(err)
  } finally {
    bootstrapLoading.value = false
  }
}

function handlePresetChange(next: DashboardPreset): void {
  preset.value = next
  if (next !== 'custom') {
    invalidateCaches()
    void fetchActiveView(true, false)
  }
}

function handleApplyCustomRange(): void {
  invalidateCaches()
  void fetchActiveView(true, false)
}

function handleBranchChange(next: number | null): void {
  branchId.value = next
  salesData.value = null
  purchaseData.value = null
  void fetchActiveView(true, false)
}

function handleWarehouseChange(next: number | null): void {
  warehouseId.value = next
  inventoryData.value = null
  void fetchActiveView(true, false)
}

function handleTopProductsSortChange(next: TopProductsSortBy): void {
  topProductsBy.value = next
  salesData.value = null
  void fetchActiveView(true, false)
}

function handleTabChange(val: string | number): void {
  const next = String(val) as DashboardViewKey
  if (!availableViews.value.includes(next) || next === activeView.value) return
  activeView.value = next
  void fetchActiveView(false, false)
}

function handleRefresh(): void {
  if (!bootstrap.value) {
    void loadBootstrap()
    return
  }
  void fetchActiveView(true, true)
}

onMounted(() => {
  void loadBootstrap()
})
</script>

<template>
  <div class="flex flex-col gap-5">
    <!-- Header halaman -->
    <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div class="flex flex-col gap-1">
        <div class="flex flex-wrap items-center gap-2">
          <h1 class="text-xl font-semibold tracking-tight text-foreground">
            Dashboard
          </h1>
          <Badge v-if="bootstrap?.merchant.name" variant="secondary" class="text-xs font-medium">
            {{ bootstrap.merchant.name }}
          </Badge>
          <Badge v-if="activeScopeBadge" variant="outline" class="text-xs font-normal">
            {{ activeScopeBadge }}
          </Badge>
        </div>
        <p class="text-xs text-muted-foreground">
          Ringkasan operasional adaptif sesuai modul aktif dan hak akses akun Anda ({{ authStore.user?.name || 'Staf' }}).
        </p>
      </div>

      <!-- Tab Multi-Domain (hanya tampil jika user punya > 1 domain view) -->
      <Tabs
        v-if="showViewTabs && activeView"
        :model-value="activeView"
        @update:model-value="handleTabChange"
      >
        <TabsList>
          <TabsTrigger
            v-for="viewKey in availableViews"
            :key="viewKey"
            :value="viewKey"
            class="gap-1.5 text-xs"
          >
            <HugeiconsIcon :icon="viewMeta[viewKey].icon" class="size-3.5" />
            <span>{{ viewMeta[viewKey].label }}</span>
          </TabsTrigger>
        </TabsList>
      </Tabs>
    </div>

    <!-- Toolbar Filter Global -->
    <DashboardToolbar
      v-if="bootstrap && activeView"
      :active-view="activeView"
      :preset="preset"
      :date-from="dateFrom"
      :date-to="dateTo"
      :branch-id="branchId"
      :warehouse-id="warehouseId"
      :branches="bootstrap.branches"
      :warehouses="bootstrap.warehouses"
      :period-meta="activePeriodMeta"
      :last-updated-label="lastUpdatedLabel"
      :loading="viewLoading"
      @update:preset="handlePresetChange"
      @update:date-from="dateFrom = $event"
      @update:date-to="dateTo = $event"
      @update:branch-id="handleBranchChange"
      @update:warehouse-id="handleWarehouseChange"
      @apply-custom="handleApplyCustomRange"
      @refresh="handleRefresh"
    />

    <!-- State: Module Unavailable (403 MODULE_NOT_ENTITLED) -->
    <Alert v-if="uiError?.kind === 'module'" variant="destructive">
      <HugeiconsIcon :icon="LockIcon" />
      <AlertTitle>Modul Dashboard Tidak Aktif</AlertTitle>
      <AlertDescription class="mt-1 flex flex-col gap-2">
        <span>{{ uiError.message }}</span>
        <span class="text-xs opacity-90">
          Hubungi Owner atau periksa paket langganan merchant di halaman Pengaturan.
        </span>
      </AlertDescription>
    </Alert>

    <!-- State: Permission Denied (403) + fallback pintasan menu -->
    <div v-else-if="uiError?.kind === 'permission'" class="flex flex-col gap-4">
      <Alert>
        <HugeiconsIcon :icon="LockIcon" />
        <AlertTitle>Akses Dashboard Dibatasi</AlertTitle>
        <AlertDescription>
          {{ uiError.message }}
        </AlertDescription>
      </Alert>
      <DashboardWelcomeView
        :merchant-name="bootstrap?.merchant.name"
        subtitle="Akun Anda tidak memiliki izin untuk menampilkan analitik dashboard ini. Anda tetap dapat mengakses menu operasional berikut:"
      />
    </div>

    <!-- State: Validation Error (422) -->
    <Alert v-else-if="uiError?.kind === 'validation'" variant="destructive">
      <HugeiconsIcon :icon="AlertCircleIcon" />
      <AlertTitle>Filter Tidak Valid</AlertTitle>
      <AlertDescription class="mt-1 flex flex-col gap-1">
        <span>{{ uiError.message }}</span>
        <ul v-if="uiError.details" class="list-disc pl-4 text-xs">
          <li v-for="(msgs, field) in uiError.details" :key="field">
            {{ msgs[0] }}
          </li>
        </ul>
      </AlertDescription>
    </Alert>

    <!-- State: Recoverable Server Error (500 / Network) -->
    <Alert v-else-if="uiError?.kind === 'server'" variant="destructive">
      <HugeiconsIcon :icon="AlertCircleIcon" />
      <AlertTitle>Gagal Memuat Dashboard</AlertTitle>
      <AlertDescription class="mt-1 flex flex-wrap items-center justify-between gap-2">
        <span>{{ uiError.message }}</span>
        <Button size="sm" variant="outline" class="h-7 text-xs" @click="handleRefresh">
          Coba Lagi
        </Button>
      </AlertDescription>
    </Alert>

    <!-- State: Loading -->
    <DashboardSkeleton v-else-if="bootstrapLoading || viewLoading" />

    <!-- State: Role tanpa domain view -->
    <DashboardWelcomeView
      v-else-if="bootstrap && !activeView"
      :merchant-name="bootstrap.merchant.name"
    />

    <!-- Active Domain Views (Async Split Chunks) -->
    <DashboardSalesView
      v-else-if="bootstrap && activeView === 'sales' && salesData"
      :data="salesData"
      :capabilities="bootstrap.capabilities"
      :top-products-by="topProductsBy"
      @update:top-products-by="handleTopProductsSortChange"
      @open-inventory-tab="handleTabChange('inventory')"
    />

    <DashboardInventoryView
      v-else-if="bootstrap && activeView === 'inventory' && inventoryData"
      :data="inventoryData"
      :capabilities="bootstrap.capabilities"
    />

    <DashboardPurchaseView
      v-else-if="bootstrap && activeView === 'purchase' && purchaseData"
      :data="purchaseData"
      :capabilities="bootstrap.capabilities"
    />
  </div>
</template>
