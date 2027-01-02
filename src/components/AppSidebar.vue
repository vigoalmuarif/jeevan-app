<script setup lang="ts">
import { computed } from 'vue'
import type { SidebarProps } from '@/components/ui/sidebar'
import NavMain from '@/components/NavMain.vue'
import NavUser from '@/components/NavUser.vue'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
} from '@/components/ui/sidebar'
import { useMerchantStore } from '@/core/stores/merchant.store'
import { useAuthStore } from '@/core/stores/auth.store'
import { useMenu } from '@/core/composables/useMenu'
import TeamSwitcher from './TeamSwitcher.vue'
import ModeToggle from './ModeToggle.vue'
import PoweredByJeevan from './PoweredByJeevan.vue'

const props = withDefaults(defineProps<SidebarProps>(), {
  collapsible: 'icon',
})

const authStore = useAuthStore()
const merchantStore = useMerchantStore()
const { sections } = useMenu()

const userInfo = computed(() => ({
  name: authStore.user?.name,
  email: authStore.user?.email,
  avatar: authStore.user?.avatar || '',
}))

const brandInfo = computed(() => ({
  merchant: {
    name: merchantStore.merchant?.name,
    logoUrl: merchantStore.merchant?.logo || null,
    plan: merchantStore.subscription?.name ?? undefined,
  },
  branches: merchantStore.branches,
  activeBranch: merchantStore.activeBranch,
}))
</script>

<template>
  <Sidebar v-bind="props">
    <SidebarHeader>
      <TeamSwitcher :brand="brandInfo" />
    </SidebarHeader>
    <SidebarContent>
      <NavMain :sections="sections" />
    </SidebarContent>
    <SidebarFooter>
      <ModeToggle />
      <NavUser :user="userInfo" />
      <PoweredByJeevan variant="sidebar" show-year />
    </SidebarFooter>
    <SidebarRail />
  </Sidebar>
</template>
