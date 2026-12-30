<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { ChevronRight, ExternalLink } from '@lucide/vue'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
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
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from '@/components/ui/sidebar'
import type { MenuNode, MenuSection } from '@/core/types/menu.types'
import { useRoute } from 'vue-router'

defineProps<{
  sections: MenuSection[]
}>()

const route = useRoute()
const { state, isMobile } = useSidebar()

const isCollapsed = computed(() => state.value === 'collapsed' && !isMobile.value)

const openDropdownKey = ref<string | null>(null)
const hoveredTriggerKey = ref<string | null>(null)
let openedByHoverAt = 0
let closeTimer: ReturnType<typeof setTimeout> | null = null

function clearCloseTimer() {
  if (closeTimer !== null) {
    clearTimeout(closeTimer)
    closeTimer = null
  }
}

function openOnHover(key: string) {
  clearCloseTimer()
  hoveredTriggerKey.value = key
  if (openDropdownKey.value !== key) {
    openDropdownKey.value = key
    openedByHoverAt = Date.now()
  }
}

function cancelClose() {
  clearCloseTimer()
}

function scheduleClose(key: string) {
  if (hoveredTriggerKey.value === key) {
    hoveredTriggerKey.value = null
  }
  clearCloseTimer()
  closeTimer = setTimeout(() => {
    if (openDropdownKey.value === key) {
      openDropdownKey.value = null
    }
  }, 150)
}

function handleOpenChange(key: string, open: boolean) {
  if (open) {
    clearCloseTimer()
    openDropdownKey.value = key
    return
  }

  // Abaikan toggle-close yang tidak sengaja saat user langsung mengklik icon yang baru terbuka karena hover
  if (hoveredTriggerKey.value === key && Date.now() - openedByHoverAt < 250) {
    return
  }

  if (openDropdownKey.value === key) {
    openDropdownKey.value = null
  }
}

function closeDropdownImmediate() {
  clearCloseTimer()
  hoveredTriggerKey.value = null
  openDropdownKey.value = null
}

watch(isCollapsed, (collapsed) => {
  if (!collapsed) {
    closeDropdownImmediate()
  }
})

onBeforeUnmount(() => {
  clearCloseTimer()
})

const CRUD_SUB_SUFFIXES = ['.create', '.edit', '.show', '.detail']

function isActive(item: MenuNode): boolean {
  if (!item.routeName) return false
  if (route.name === item.routeName) return true
  if (typeof route.name !== 'string') return false
  const baseName = item.routeName.replace(/\.index$/, '')
  return CRUD_SUB_SUFFIXES.some((suffix) => route.name === `${baseName}${suffix}`)
}

function hasActiveChild(item: MenuNode): boolean {
  return item.children?.some((child) => isActive(child)) ?? false
}
</script>

<template>
  <SidebarGroup v-for="section in sections" :key="section.key">
    <SidebarGroupLabel>{{ section.label }}</SidebarGroupLabel>
    <SidebarMenu>
      <template v-for="item in section.items" :key="item.key">
        <!-- Group node saat sidebar collapsed → DropdownMenu (hover & click) -->
        <SidebarMenuItem v-if="item.children?.length && isCollapsed">
          <DropdownMenu
            :modal="false"
            :open="openDropdownKey === item.key"
            @update:open="(val) => handleOpenChange(item.key, val)"
          >
            <DropdownMenuTrigger as-child>
              <SidebarMenuButton
                :is-active="hasActiveChild(item)"
                :aria-label="item.label"
                class="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground data-active:data-[state=open]:bg-primary/20 data-active:data-[state=open]:text-primary dark:data-active:data-[state=open]:text-sidebar-primary"
                @mouseenter="openOnHover(item.key)"
                @mouseleave="scheduleClose(item.key)"
              >
                <component :is="item.icon" v-if="item.icon" />
                <span>{{ item.label }}</span>
              </SidebarMenuButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              side="right"
              align="start"
              :side-offset="10"
              :arrow-padding="10"
              :hide-shifted-arrow="false"
              class="min-w-52 overflow-visible rounded-xl border-border/80 p-1.5 shadow-lg"
              @open-auto-focus.prevent
              @close-auto-focus.prevent
              @mouseenter="cancelClose"
              @mouseleave="scheduleClose(item.key)"
            >
              <DropdownMenuArrow />
              <DropdownMenuLabel class="flex items-center gap-2 px-2 py-1.5">
                <span
                  v-if="item.icon"
                  class="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"
                >
                  <component :is="item.icon" class="size-3.5" />
                </span>
                <span class="truncate text-xs font-semibold tracking-tight text-foreground">
                  {{ item.label }}
                </span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator class="my-1" />
              <DropdownMenuGroup class="flex max-h-80 flex-col gap-0.5 overflow-y-auto">
                <DropdownMenuItem
                  v-for="child in item.children"
                  :key="child.key"
                  as-child
                  class="rounded-lg px-2.5 py-2 text-sm transition-colors"
                  :class="
                    isActive(child)
                      ? 'bg-primary/15 font-medium text-primary ring-1 ring-inset ring-primary/25 focus:bg-primary/20 focus:text-primary dark:text-sidebar-primary dark:focus:text-sidebar-primary'
                      : 'text-foreground'
                  "
                  @select="closeDropdownImmediate"
                >
                  <RouterLink
                    :to="{ name: child.routeName }"
                    :target="child.openInNewTab ? '_blank' : undefined"
                    :rel="child.openInNewTab ? 'noopener noreferrer' : undefined"
                    class="flex w-full items-center justify-between gap-2"
                  >
                    <span class="truncate">{{ child.label }}</span>
                    <span class="flex shrink-0 items-center gap-1.5">
                      <span
                        v-if="isActive(child)"
                        class="size-1.5 rounded-full bg-sidebar-primary"
                      />
                      <ExternalLink
                        v-if="child.openInNewTab"
                        class="size-3.5 text-muted-foreground"
                      />
                    </span>
                  </RouterLink>
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>

        <!-- Group node saat sidebar expanded → Collapsible -->
        <Collapsible
          v-else-if="item.children?.length"
          as-child
          class="group/collapsible"
          :default-open="hasActiveChild(item)"
        >
          <SidebarMenuItem>
            <CollapsibleTrigger as-child>
              <SidebarMenuButton
                :tooltip="item.label"
                :class="
                  hasActiveChild(item)
                    ? 'font-medium text-foreground [&>svg:first-child]:text-sidebar-primary'
                    : ''
                "
              >
                <component :is="item.icon" v-if="item.icon" />
                <span>{{ item.label }}</span>
                <ChevronRight
                  class="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90"
                />
              </SidebarMenuButton>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <SidebarMenuSub>
                <SidebarMenuSubItem
                  v-for="child in item.children"
                  :key="child.key"
                >
                  <SidebarMenuSubButton :is-active="isActive(child)" as-child>
                    <RouterLink
                      :to="{ name: child.routeName }"
                      :target="child.openInNewTab ? '_blank' : undefined"
                      :rel="child.openInNewTab ? 'noopener noreferrer' : undefined"
                      class="flex items-center justify-between w-full"
                    >
                      <span>{{ child.label }}</span>
                      <ExternalLink
                        v-if="child.openInNewTab"
                        class="size-3.5 text-muted-foreground shrink-0"
                      />
                    </RouterLink>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              </SidebarMenuSub>
            </CollapsibleContent>
          </SidebarMenuItem>
        </Collapsible>

        <!-- Leaf node: tidak punya children → RouterLink langsung -->
        <SidebarMenuItem
          v-else-if="item.routeName"
          @mouseenter="closeDropdownImmediate"
        >
          <SidebarMenuButton
            :tooltip="item.label"
            :is-active="isActive(item)"
            as-child
          >
            <RouterLink
              :to="{ name: item.routeName }"
              :target="item.openInNewTab ? '_blank' : undefined"
              :rel="item.openInNewTab ? 'noopener noreferrer' : undefined"
            >
              <component :is="item.icon" v-if="item.icon" />
              <span>{{ item.label }}</span>
              <ExternalLink
                v-if="item.openInNewTab"
                class="ml-auto size-3.5 text-muted-foreground shrink-0"
              />
            </RouterLink>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </template>
    </SidebarMenu>
  </SidebarGroup>
</template>
