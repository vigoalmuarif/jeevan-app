<script setup lang="ts">
import { computed } from 'vue'
import { useColorMode } from '@vueuse/core'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  ComputerIcon,
  Moon02Icon,
  Sun03Icon,
  Tick02Icon,
} from '@hugeicons/core-free-icons'
import {
  DropdownMenu,
  DropdownMenuArrow,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

type ThemeMode = 'light' | 'dark' | 'auto'

const mode = useColorMode({ disableTransition: false })
const { state, isMobile } = useSidebar()

const isCollapsed = computed(() => state.value === 'collapsed' && !isMobile.value)

const selectedMode = computed<ThemeMode>(() => {
  const current = mode.store.value
  if (current === 'light' || current === 'dark' || current === 'auto') {
    return current
  }
  return 'auto'
})

const themeOptions = [
  { value: 'light' as const, label: 'Light', icon: Sun03Icon },
  { value: 'dark' as const, label: 'Dark', icon: Moon02Icon },
  { value: 'auto' as const, label: 'System', icon: ComputerIcon },
]

function handleModeChange(value: string | number) {
  if (value === 'light' || value === 'dark' || value === 'auto') {
    mode.value = value
  }
}
</script>

<template>
  <SidebarMenu v-if="isCollapsed">
    <SidebarMenuItem>
      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <SidebarMenuButton
            tooltip="Tampilan"
            aria-label="Ubah tema tampilan"
            class="relative justify-center data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
          >
            <HugeiconsIcon
              :icon="Sun03Icon"
              :stroke-width="1.8"
              class="size-4 rotate-0 scale-100 transition-all duration-200 dark:-rotate-90 dark:scale-0"
            />
            <HugeiconsIcon
              :icon="Moon02Icon"
              :stroke-width="1.8"
              class="absolute size-4 rotate-90 scale-0 transition-all duration-200 dark:rotate-0 dark:scale-100"
            />
            <span class="sr-only">Ubah tema tampilan</span>
          </SidebarMenuButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side="right"
          align="end"
          :side-offset="10"
          :arrow-padding="10"
          :hide-shifted-arrow="false"
          class="min-w-44 overflow-visible rounded-xl border-border/80 p-1.5 shadow-lg"
        >
          <DropdownMenuArrow />
          <DropdownMenuLabel class="px-2 py-1.5 text-xs font-medium text-muted-foreground">
            Tampilan
          </DropdownMenuLabel>
          <DropdownMenuSeparator class="my-1" />
          <DropdownMenuGroup class="flex flex-col gap-0.5">
            <DropdownMenuItem
              v-for="option in themeOptions"
              :key="option.value"
              class="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors"
              :class="
                selectedMode === option.value
                  ? 'bg-primary/15 font-medium text-primary ring-1 ring-inset ring-primary/25 focus:bg-primary/20 focus:text-primary dark:text-sidebar-primary dark:focus:text-sidebar-primary'
                  : 'text-foreground'
              "
              @click="handleModeChange(option.value)"
            >
              <span class="flex items-center gap-2">
                <HugeiconsIcon
                  :icon="option.icon"
                  :stroke-width="1.8"
                  class="size-4 shrink-0"
                  :class="selectedMode === option.value ? 'text-primary dark:text-sidebar-primary' : 'text-muted-foreground'"
                />
                <span>{{ option.label }}</span>
              </span>
              <HugeiconsIcon
                v-if="selectedMode === option.value"
                :icon="Tick02Icon"
                :stroke-width="2.2"
                class="size-3.5 shrink-0 text-primary dark:text-sidebar-primary"
              />
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </SidebarMenuItem>
  </SidebarMenu>

  <Tabs
    v-else
    :model-value="selectedMode"
    class="w-full"
    @update:model-value="handleModeChange"
  >
    <TabsList
      class="grid h-9 w-full grid-cols-3 rounded-lg bg-sidebar-accent/70 p-1 ring-1 ring-sidebar-border/80"
    >
      <TabsTrigger
        v-for="option in themeOptions"
        :key="option.value"
        :value="option.value"
        :aria-label="option.label"
        class="group/theme-tab cursor-pointer gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground transition-all duration-150 hover:text-foreground data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm data-[state=active]:ring-1 data-[state=active]:ring-border/60 dark:data-[state=active]:bg-card"
      >
        <HugeiconsIcon
          :icon="option.icon"
          :stroke-width="1.8"
          class="size-3.5 shrink-0 transition-colors group-data-[state=active]/theme-tab:text-primary"
        />
        <span class="truncate">{{ option.label }}</span>
      </TabsTrigger>
    </TabsList>
  </Tabs>
</template>
