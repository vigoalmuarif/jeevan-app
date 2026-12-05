<script setup lang="ts">
import { ChevronRight, ExternalLink } from '@lucide/vue'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from '@/components/ui/sidebar'
import type { MenuNode, MenuSection } from '@/core/types/menu.types'
import { useRoute } from 'vue-router'

defineProps<{
  sections: MenuSection[]
}>()

const route = useRoute()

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
        <!-- Group node: punya children → Collapsible -->
        <Collapsible
          v-if="item.children?.length"
          as-child
          class="group/collapsible"
          :default-open="hasActiveChild(item)"
        >
          <SidebarMenuItem>
            <CollapsibleTrigger as-child>
              <SidebarMenuButton :tooltip="item.label">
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
        <SidebarMenuItem v-else-if="item.routeName">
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
