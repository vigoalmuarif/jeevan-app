<script setup lang="ts">
import { computed, defineAsyncComponent, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ShoppingBag, SlidersHorizontal, Store } from '@lucide/vue'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuthStore } from '@/core/stores/auth.store'
import { useMerchantStore } from '@/core/stores/merchant.store'

const PosSettingsPage = defineAsyncComponent(
  () => import('@/modules/sales/pages/settings/PosSettingsPage.vue'),
)
const PurchaseSettingsPanel = defineAsyncComponent(
  () => import('@/modules/purchase/pages/settings/PurchaseSettingsPanel.vue'),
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
          {{ tab.label }}
        </TabsTrigger>
      </TabsList>

      <TabsContent v-if="availableTabs.some(t => t.key === 'pos')" value="pos" class="mt-0">
        <PosSettingsPage />
      </TabsContent>

      <TabsContent v-if="availableTabs.some(t => t.key === 'purchase')" value="purchase" class="mt-0">
        <PurchaseSettingsPanel />
      </TabsContent>
    </Tabs>
  </div>
</template>
