<script setup lang="ts">
import { type Component, computed, defineAsyncComponent, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  CreditCardIcon,
  CrownIcon,
  PackageIcon,
  PrinterIcon,
  Settings02Icon,
  ShoppingBag01Icon,
  SlidersHorizontalIcon,
  Store01Icon,
} from '@hugeicons/core-free-icons'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/core/stores/auth.store'
import { useMerchantStore } from '@/core/stores/merchant.store'
import SettingsPanelSkeleton from '../components/SettingsPanelSkeleton.vue'
import SettingsPanelState from '../components/SettingsPanelState.vue'

type SettingsSectionKey =
  | 'general'
  | 'print'
  | 'finance'
  | 'pos'
  | 'purchase'
  | 'inventory'
  | 'subscription'

type SettingsGroupKey = 'business' | 'finance' | 'operations' | 'account'

interface SettingsNavItem {
  key: SettingsSectionKey
  group: SettingsGroupKey
  label: string
  description: string
  icon: typeof Store01Icon
  component: Component
}

interface SettingsNavGroup {
  key: SettingsGroupKey
  label: string
  items: SettingsNavItem[]
}

const makeAsyncPanel = (loader: () => Promise<Component>) =>
  defineAsyncComponent({
    loader,
    loadingComponent: SettingsPanelSkeleton,
    delay: 120,
  })

const GeneralSettingsPanel = makeAsyncPanel(
  () => import('@/modules/settings/pages/GeneralSettingsPanel.vue'),
)
const PrintSettingsPanel = makeAsyncPanel(
  () => import('@/modules/settings/pages/PrintSettingsPanel.vue'),
)
const FinanceSettingsPanel = makeAsyncPanel(
  () => import('@/modules/settings/pages/FinanceSettingsPanel.vue'),
)
const PosSettingsPage = makeAsyncPanel(
  () => import('@/modules/sales/pages/settings/PosSettingsPage.vue'),
)
const PurchaseSettingsPanel = makeAsyncPanel(
  () => import('@/modules/purchase/pages/settings/PurchaseSettingsPanel.vue'),
)
const InventorySettingsPanel = makeAsyncPanel(
  () => import('@/modules/inventory/pages/settings/InventorySettingsPanel.vue'),
)
const SubscriptionSettingsPanel = makeAsyncPanel(
  () => import('@/modules/settings/pages/SubscriptionSettingsPanel.vue'),
)

const LEGACY_TAB_MAP: Record<string, { tab: SettingsSectionKey; sub?: string }> = {
  tax: { tab: 'finance', sub: 'tax' },
  payment: { tab: 'finance', sub: 'methods' },
  'reason-codes': { tab: 'general', sub: 'reason-codes' },
}

const GROUP_LABELS: Record<SettingsGroupKey, string> = {
  business: 'Bisnis & Dokumen',
  finance: 'Keuangan',
  operations: 'Modul Operasional',
  account: 'Akun',
}

const GROUP_ORDER: SettingsGroupKey[] = ['business', 'finance', 'operations', 'account']

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const merchant = useMerchantStore()

const isOwner = computed(() => auth.hasRole('owner'))
const merchantCacheKey = computed(() => String(merchant.merchant?.id ?? 'guest'))

const availableItems = computed<SettingsNavItem[]>(() => {
  const items: SettingsNavItem[] = []

  if (
    merchant.hasModule('setting') &&
    (isOwner.value || auth.hasPermission('core.setting.view'))
  ) {
    items.push(
      {
        key: 'general',
        group: 'business',
        label: 'Umum & Dokumen',
        description: 'Profil, penomoran & alasan',
        icon: Store01Icon,
        component: GeneralSettingsPanel,
      },
      {
        key: 'print',
        group: 'business',
        label: 'Cetakan & Template',
        description: 'Layout struk, PDF & penanda tangan',
        icon: PrinterIcon,
        component: PrintSettingsPanel,
      },
      {
        key: 'finance',
        group: 'finance',
        label: 'Keuangan & Pajak',
        description: 'Pembayaran, kas/bank & tarif pajak',
        icon: CreditCardIcon,
        component: FinanceSettingsPanel,
      },
    )
  }

  if (
    merchant.hasModule('sales') &&
    (isOwner.value || auth.hasPermission('sales.shift.manage'))
  ) {
    items.push({
      key: 'pos',
      group: 'operations',
      label: 'POS & Outlet',
      description: 'Kasir, tipe order, delivery & diskon',
      icon: Settings02Icon,
      component: PosSettingsPage,
    })
  }

  if (
    merchant.hasModule('purchase') &&
    (isOwner.value ||
      auth.hasPermission('purchase.order.approve') ||
      auth.hasPermission('purchase.order.view'))
  ) {
    items.push({
      key: 'purchase',
      group: 'operations',
      label: 'Pembelian',
      description: 'PR/PO, 3-way match & approval',
      icon: ShoppingBag01Icon,
      component: PurchaseSettingsPanel,
    })
  }

  if (
    merchant.hasModule('inventory') &&
    (isOwner.value ||
      auth.hasPermission('inventory.view') ||
      auth.hasPermission('inventory.adjustment.approve') ||
      auth.hasPermission('inventory.request.approve'))
  ) {
    items.push({
      key: 'inventory',
      group: 'operations',
      label: 'Inventori',
      description: 'Transfer stok & ambang kedaluwarsa',
      icon: PackageIcon,
      component: InventorySettingsPanel,
    })
  }

  if (isOwner.value || auth.hasPermission('core.setting.view')) {
    items.push({
      key: 'subscription',
      group: 'account',
      label: 'Langganan & Paket',
      description: 'Paket aktif, kuota & add-on',
      icon: CrownIcon,
      component: SubscriptionSettingsPanel,
    })
  }

  return items
})

const groupedNav = computed<SettingsNavGroup[]>(() =>
  GROUP_ORDER.map((groupKey) => ({
    key: groupKey,
    label: GROUP_LABELS[groupKey],
    items: availableItems.value.filter((item) => item.group === groupKey),
  })).filter((group) => group.items.length > 0),
)

function resolveRequestedTab(): { tab: SettingsSectionKey | null; sub?: string } {
  const raw = String(route.query.tab ?? '')
  const mapped = LEGACY_TAB_MAP[raw]
  if (mapped) {
    return mapped
  }
  const direct = availableItems.value.find((item) => item.key === raw)
  if (direct) {
    return { tab: direct.key }
  }
  return { tab: availableItems.value[0]?.key ?? null }
}

const activeKey = computed<SettingsSectionKey | ''>({
  get() {
    const resolved = resolveRequestedTab()
    if (resolved.tab && availableItems.value.some((item) => item.key === resolved.tab)) {
      return resolved.tab
    }
    return availableItems.value[0]?.key ?? ''
  },
  set(val: SettingsSectionKey | '') {
    if (!val) return
    const nextQuery: Record<string, string> = { tab: val }
    router.replace({ query: nextQuery })
  },
})

const activeItem = computed<SettingsNavItem | null>(
  () => availableItems.value.find((item) => item.key === activeKey.value) ?? null,
)

function selectSection(key: SettingsSectionKey) {
  if (activeKey.value === key) return
  router.replace({ query: { tab: key } })
}

function handleMobileSelect(val: unknown) {
  const key = String(val ?? '') as SettingsSectionKey
  if (availableItems.value.some((item) => item.key === key)) {
    selectSection(key)
  }
}

watch(
  [availableItems, () => route.query.tab],
  ([items]) => {
    if (items.length === 0) return
    const raw = String(route.query.tab ?? '')
    const legacy = LEGACY_TAB_MAP[raw]
    if (legacy && items.some((item) => item.key === legacy.tab)) {
      router.replace({
        query: {
          tab: legacy.tab,
          ...(legacy.sub ? { sub: legacy.sub } : {}),
        },
      })
      return
    }
    if (!items.some((item) => item.key === raw)) {
      router.replace({ query: { tab: items[0]!.key } })
    }
  },
  { immediate: true },
)
</script>

<template>
  <div class="flex flex-col gap-5">
    <div class="flex flex-col gap-1">
      <div class="flex items-center gap-2.5">
        <div class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <HugeiconsIcon :icon="SlidersHorizontalIcon" class="size-5" aria-hidden="true" />
        </div>
        <div class="min-w-0">
          <h1 class="text-xl font-bold tracking-tight sm:text-2xl">Pengaturan</h1>
          <p class="text-xs text-muted-foreground sm:text-sm">
            Kelola profil bisnis, keuangan, cetakan dokumen, dan kebijakan modul merchant dalam satu ruang kerja.
          </p>
        </div>
      </div>
    </div>

    <Separator />

    <SettingsPanelState
      v-if="availableItems.length === 0"
      kind="permission_denied"
      title="Tidak Ada Akses Pengaturan"
      message="Anda tidak memiliki izin untuk mengakses pengaturan modul apa pun pada merchant ini."
    />

    <div
      v-else
      class="grid items-start gap-6 lg:grid-cols-[232px_minmax(0,1fr)]"
    >
      <!-- Mobile Section Selector -->
      <div class="lg:hidden">
        <Select :model-value="activeKey" @update:model-value="handleMobileSelect">
          <SelectTrigger class="w-full">
            <SelectValue placeholder="Pilih kategori pengaturan" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup v-for="group in groupedNav" :key="group.key">
              <SelectLabel>{{ group.label }}</SelectLabel>
              <SelectItem
                v-for="item in group.items"
                :key="item.key"
                :value="item.key"
              >
                {{ item.label }}
              </SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      <!-- Desktop Sticky Grouped Navigation Rail -->
      <nav
        aria-label="Navigasi Pengaturan"
        class="hidden lg:sticky lg:top-4 lg:flex lg:flex-col lg:gap-5"
      >
        <div
          v-for="group in groupedNav"
          :key="group.key"
          class="flex flex-col gap-1"
        >
          <p class="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {{ group.label }}
          </p>
          <button
            v-for="item in group.items"
            :key="item.key"
            type="button"
            :aria-current="activeKey === item.key ? 'page' : undefined"
            :class="
              cn(
                'group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors',
                activeKey === item.key
                  ? 'bg-primary/10 text-primary font-medium'
                  : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
              )
            "
            @click="selectSection(item.key)"
          >
            <div
              :class="
                cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-md transition-colors',
                  activeKey === item.key
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground group-hover:text-foreground',
                )
              "
            >
              <HugeiconsIcon :icon="item.icon" class="size-4" aria-hidden="true" />
            </div>
            <div class="min-w-0 flex-1">
              <div class="truncate text-sm leading-tight">{{ item.label }}</div>
              <p class="truncate text-[11px] font-normal text-muted-foreground">
                {{ item.description }}
              </p>
            </div>
          </button>
        </div>
      </nav>

      <!-- Active Panel Container (Tenant-Safe KeepAlive) -->
      <main :key="merchantCacheKey" class="min-w-0">
        <KeepAlive :max="6">
          <component
            :is="activeItem.component"
            v-if="activeItem"
            :key="activeItem.key"
          />
        </KeepAlive>
      </main>
    </div>
  </div>
</template>
