<script setup lang="ts">
import { type Component, computed, defineAsyncComponent, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { HugeiconsIcon } from '@hugeicons/vue'
import { File02Icon, Store01Icon, Tag01Icon } from '@hugeicons/core-free-icons'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import SettingsPanelSkeleton from '../components/SettingsPanelSkeleton.vue'

type GeneralSubTab = 'profile' | 'document-series' | 'reason-codes'

const makeAsyncSection = (loader: () => Promise<Component>) =>
  defineAsyncComponent({
    loader,
    loadingComponent: SettingsPanelSkeleton,
    delay: 120,
  })

const GeneralProfileSection = makeAsyncSection(
  () => import('../components/GeneralProfileSection.vue'),
)
const DocumentSeriesSection = makeAsyncSection(
  () => import('../components/DocumentSeriesSection.vue'),
)
const ReasonCodeSettingsPanel = makeAsyncSection(
  () => import('./ReasonCodeSettingsPanel.vue'),
)

const SUB_TABS: Array<{
  key: GeneralSubTab
  label: string
  icon: typeof Store01Icon
  component: Component
}> = [
  { key: 'profile', label: 'Profil & Regional', icon: Store01Icon, component: GeneralProfileSection },
  { key: 'document-series', label: 'Penomoran Dokumen', icon: File02Icon, component: DocumentSeriesSection },
  { key: 'reason-codes', label: 'Alasan Operasional', icon: Tag01Icon, component: ReasonCodeSettingsPanel },
]

const route = useRoute()
const router = useRouter()

function parseSubTab(raw: unknown): GeneralSubTab {
  const val = String(raw ?? '')
  if (val === 'document-series' || val === 'reason-codes') return val
  return 'profile'
}

const activeSubTab = ref<GeneralSubTab>(parseSubTab(route.query.sub))

watch(
  () => route.query.sub,
  (sub) => {
    if (route.query.tab === 'general' && sub) {
      activeSubTab.value = parseSubTab(sub)
    }
  },
)

function handleSubTabChange(val: string | number) {
  const next = parseSubTab(val)
  activeSubTab.value = next
  if (route.query.tab === 'general') {
    router.replace({ query: { tab: 'general', sub: next } })
  }
}

const activeComponent = computed<Component>(
  () => SUB_TABS.find((t) => t.key === activeSubTab.value)?.component ?? GeneralProfileSection,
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
