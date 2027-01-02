<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { HugeiconsIcon } from '@hugeicons/vue'
import { ArrowRight01Icon, Store01Icon } from '@hugeicons/core-free-icons'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuthStore } from '@/core/stores/auth.store'
import { useMenu } from '@/core/composables/useMenu'
import type { MenuNode } from '@/core/types/menu.types'

defineProps<{
  merchantName?: string
  subtitle?: string
}>()

const router = useRouter()
const authStore = useAuthStore()
const { menu } = useMenu()

interface QuickShortcut {
  key: string
  label: string
  routeName: string
}

function collectShortcuts(nodes: MenuNode[]): QuickShortcut[] {
  const out: QuickShortcut[] = []
  for (const node of nodes) {
    if (node.routeName && node.routeName !== 'dashboard') {
      out.push({
        key: node.key,
        label: node.label,
        routeName: node.routeName,
      })
    }
    if (node.children?.length) {
      out.push(...collectShortcuts(node.children))
    }
  }
  return out
}

const shortcuts = computed<QuickShortcut[]>(() => collectShortcuts(menu.value).slice(0, 6))
</script>

<template>
  <Card class="shadow-xs">
    <CardHeader class="flex flex-row items-start gap-3">
      <div class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <HugeiconsIcon :icon="Store01Icon" class="size-5" />
      </div>
      <div class="flex flex-col gap-1">
        <CardTitle class="text-base font-semibold">
          Selamat datang, {{ authStore.user?.name || 'Pengguna' }}
        </CardTitle>
        <CardDescription class="text-xs">
          {{ subtitle || `Anda masuk ke ruang kerja ${merchantName || 'Jeevan'}. Pilih menu cepat di bawah sesuai hak akses Anda.` }}
        </CardDescription>
      </div>
    </CardHeader>

    <CardContent>
      <div v-if="shortcuts.length" class="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        <Button
          v-for="item in shortcuts"
          :key="item.key"
          variant="outline"
          class="h-auto justify-between px-4 py-3 text-left"
          @click="router.push({ name: item.routeName })"
        >
          <span class="truncate text-sm font-medium">{{ item.label }}</span>
          <HugeiconsIcon :icon="ArrowRight01Icon" class="size-4 shrink-0 text-muted-foreground" />
        </Button>
      </div>
      <p v-else class="text-xs text-muted-foreground">
        Hubungi Owner atau Administrator toko jika Anda membutuhkan tambahan hak akses modul.
      </p>
    </CardContent>
  </Card>
</template>
