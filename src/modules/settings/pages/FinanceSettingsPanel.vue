<script setup lang="ts">
import { type Component, computed, defineAsyncComponent, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { HugeiconsIcon } from '@hugeicons/vue'
import { BankIcon, CreditCardIcon, PercentIcon } from '@hugeicons/core-free-icons'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import SettingsPanelSkeleton from '../components/SettingsPanelSkeleton.vue'

type FinanceSubTab = 'methods' | 'accounts' | 'tax'

const makeAsyncSection = (loader: () => Promise<Component>) =>
  defineAsyncComponent({
    loader,
    loadingComponent: SettingsPanelSkeleton,
    delay: 120,
  })

const PaymentMethodsSection = makeAsyncSection(
  () => import('../components/PaymentMethodsSection.vue'),
)
const CashBankAccountsSection = makeAsyncSection(
  () => import('../components/CashBankAccountsSection.vue'),
)
const TaxSettingsPanel = makeAsyncSection(
  () => import('./TaxSettingsPanel.vue'),
)

const SUB_TABS: Array<{
  key: FinanceSubTab
  label: string
  icon: typeof CreditCardIcon
  component: Component
}> = [
  { key: 'methods', label: 'Metode Pembayaran', icon: CreditCardIcon, component: PaymentMethodsSection },
  { key: 'accounts', label: 'Akun Kas & Bank', icon: BankIcon, component: CashBankAccountsSection },
  { key: 'tax', label: 'Master Pajak', icon: PercentIcon, component: TaxSettingsPanel },
]

const route = useRoute()
const router = useRouter()

function parseSubTab(raw: unknown): FinanceSubTab {
  const val = String(raw ?? '')
  if (val === 'accounts' || val === 'tax') return val
  return 'methods'
}

const activeSubTab = ref<FinanceSubTab>(parseSubTab(route.query.sub))

watch(
  () => route.query.sub,
  (sub) => {
    if (route.query.tab === 'finance' && sub) {
      activeSubTab.value = parseSubTab(sub)
    }
  },
)

function handleSubTabChange(val: string | number) {
  const next = parseSubTab(val)
  activeSubTab.value = next
  if (route.query.tab === 'finance') {
    router.replace({ query: { tab: 'finance', sub: next } })
  }
}

const activeComponent = computed<Component>(
  () => SUB_TABS.find((t) => t.key === activeSubTab.value)?.component ?? PaymentMethodsSection,
)
</script>

<template>
  <div class="flex flex-col gap-4">
    <Tabs :model-value="activeSubTab" @update:model-value="handleSubTabChange">
      <TabsList class="flex w-fit flex-wrap gap-1">
        <TabsTrigger
          v-for="tab in SUB_TABS"
          :key="tab.key"
          :value="tab.key"
          class="gap-2"
        >
          <HugeiconsIcon :icon="tab.icon" class="size-4" aria-hidden="true" />
          {{ tab.label }}
        </TabsTrigger>
      </TabsList>
    </Tabs>

    <KeepAlive :max="3">
      <component :is="activeComponent" :key="activeSubTab" />
    </KeepAlive>
  </div>
</template>
