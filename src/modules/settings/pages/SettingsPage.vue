<script setup lang="ts">
import { computed, defineAsyncComponent, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { HugeiconsIcon } from '@hugeicons/vue'
import { CreditCardIcon, PercentIcon, Store01Icon, Tag01Icon } from '@hugeicons/core-free-icons'
import { Boxes, Crown, ShoppingBag, SlidersHorizontal, Store } from '@lucide/vue'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuthStore } from '@/core/stores/auth.store'
import { useMerchantStore } from '@/core/stores/merchant.store'

const PosSettingsPage = defineAsyncComponent(
  () => import('@/modules/sales/pages/settings/PosSettingsPage.vue'),
)
const PurchaseSettingsPanel = defineAsyncComponent(
  () => import('@/modules/purchase/pages/settings/PurchaseSettingsPanel.vue'),
)
const InventorySettingsPanel = defineAsyncComponent(
  () => import('@/modules/inventory/pages/settings/InventorySettingsPanel.vue'),
)
const TaxSettingsPanel = defineAsyncComponent(
  () => import('@/modules/settings/pages/TaxSettingsPanel.vue'),
)
const PaymentSettingsPanel = defineAsyncComponent(
  () => import('@/modules/settings/pages/PaymentSettingsPanel.vue'),
)
const ReasonCodeSettingsPanel = defineAsyncComponent(
  () => import('@/modules/settings/pages/ReasonCodeSettingsPanel.vue'),
)
const GeneralSettingsPanel = defineAsyncComponent(
  () => import('@/modules/settings/pages/GeneralSettingsPanel.vue'),
)
const SubscriptionSettingsPanel = defineAsyncComponent(
  () => import('@/modules/settings/pages/SubscriptionSettingsPanel.vue'),
)

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const merchant = useMerchantStore()

const isOwner = computed(() => auth.hasRole('owner'))

const availableTabs = computed(() => {
  const tabs: Array<{ key: string; label: string }> = []

  if (
    merchant.hasModule('sales') &&
    (isOwner.value || auth.hasPermission('sales.shift.manage'))
  ) {
    tabs.push({ key: 'pos', label: 'POS & Outlet' })
  }

  if (
    merchant.hasModule('purchase') &&
    (isOwner.value ||
      auth.hasPermission('purchase.order.approve') ||
      auth.hasPermission('purchase.order.view'))
  ) {
    tabs.push({ key: 'purchase', label: 'Pembelian' })
  }

  if (
    merchant.hasModule('inventory') &&
    (isOwner.value ||
      auth.hasPermission('inventory.view') ||
      auth.hasPermission('inventory.adjustment.approve') ||
      auth.hasPermission('inventory.request.approve'))
  ) {
    tabs.push({ key: 'inventory', label: 'Inventori' })
  }

  if (
    merchant.hasModule('setting') &&
    (isOwner.value || auth.hasPermission('core.setting.view'))
  ) {
    tabs.push({ key: 'general', label: 'Umum & Dokumen' })
    tabs.push({ key: 'tax', label: 'Pajak' })
    tabs.push({ key: 'payment', label: 'Pembayaran & Kas' })
    tabs.push({ key: 'reason-codes', label: 'Alasan Operasional' })
  }

  if (isOwner.value || auth.hasPermission('core.setting.view')) {
    tabs.push({ key: 'subscription', label: 'Langganan & Paket' })
  }

  return tabs
})

const activeTab = computed<string>({
  get() {
    const requested = String(route.query.tab ?? '')
    if (availableTabs.value.some(t => t.key === requested)) {
      return requested
    }
    return availableTabs.value[0]?.key ?? 'purchase'
  },
  set(val: string) {
    if (route.query.tab !== val) {
      router.replace({ query: { ...route.query, tab: val } })
    }
  },
})

watch(
  availableTabs,
  tabs => {
    if (tabs.length > 0 && !tabs.some(t => t.key === String(route.query.tab ?? ''))) {
      router.replace({ query: { ...route.query, tab: tabs[0]!.key } })
    }
  },
  { immediate: true },
)
</script>

<template>
  <div class="space-y-6">
    <div>
      <div class="flex items-center gap-2.5">
        <SlidersHorizontal class="size-6 text-primary" />
        <h1 class="text-2xl font-bold tracking-tight">Pengaturan</h1>
      </div>
      <p class="mt-1 text-sm text-muted-foreground">
        Kelola kebijakan operasional, pajak, cetak dokumen, dan preferensi modul merchant dalam satu tempat.
      </p>
    </div>

    <div
      v-if="availableTabs.length === 0"
      class="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground"
    >
      Anda tidak memiliki akses ke pengaturan modul apa pun.
    </div>

    <Tabs v-else v-model="activeTab" class="w-full space-y-6">
      <TabsList class="flex w-fit flex-wrap gap-1">
        <TabsTrigger
          v-for="tab in availableTabs"
          :key="tab.key"
          :value="tab.key"
          class="gap-2"
        >
          <Store v-if="tab.key === 'pos'" class="size-4" />
          <ShoppingBag v-else-if="tab.key === 'purchase'" class="size-4" />
          <Boxes v-else-if="tab.key === 'inventory'" class="size-4" />
          <HugeiconsIcon v-else-if="tab.key === 'general'" :icon="Store01Icon" class="size-4" aria-hidden="true" />
          <HugeiconsIcon v-else-if="tab.key === 'tax'" :icon="PercentIcon" class="size-4" aria-hidden="true" />
          <HugeiconsIcon v-else-if="tab.key === 'payment'" :icon="CreditCardIcon" class="size-4" aria-hidden="true" />
          <HugeiconsIcon v-else-if="tab.key === 'reason-codes'" :icon="Tag01Icon" class="size-4" aria-hidden="true" />
          <Crown v-else-if="tab.key === 'subscription'" class="size-4" />
          {{ tab.label }}
        </TabsTrigger>
      </TabsList>

      <TabsContent v-if="availableTabs.some(t => t.key === 'pos')" value="pos" class="mt-0">
        <PosSettingsPage />
      </TabsContent>

      <TabsContent v-if="availableTabs.some(t => t.key === 'purchase')" value="purchase" class="mt-0">
        <PurchaseSettingsPanel />
      </TabsContent>

      <TabsContent v-if="availableTabs.some(t => t.key === 'inventory')" value="inventory" class="mt-0">
        <InventorySettingsPanel />
      </TabsContent>

      <TabsContent v-if="availableTabs.some(t => t.key === 'general')" value="general" class="mt-0">
        <GeneralSettingsPanel />
      </TabsContent>

      <TabsContent v-if="availableTabs.some(t => t.key === 'tax')" value="tax" class="mt-0">
        <TaxSettingsPanel />
      </TabsContent>

      <TabsContent v-if="availableTabs.some(t => t.key === 'payment')" value="payment" class="mt-0">
        <PaymentSettingsPanel />
      </TabsContent>

      <TabsContent v-if="availableTabs.some(t => t.key === 'reason-codes')" value="reason-codes" class="mt-0">
        <ReasonCodeSettingsPanel />
      </TabsContent>

      <TabsContent v-if="availableTabs.some(t => t.key === 'subscription')" value="subscription" class="mt-0">
        <SubscriptionSettingsPanel />
      </TabsContent>
    </Tabs>
  </div>
</template>
