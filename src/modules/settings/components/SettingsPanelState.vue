<script setup lang="ts">
import { computed } from 'vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  Alert02Icon,
  LockIcon,
  RefreshIcon,
  SparklesIcon,
} from '@hugeicons/core-free-icons'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'

export type SettingsStateKind =
  | 'permission_denied'
  | 'module_unavailable'
  | 'recoverable'
  | 'empty'

const props = withDefaults(
  defineProps<{
    kind: SettingsStateKind
    title?: string
    message: string
    retryLabel?: string
  }>(),
  {
    retryLabel: 'Coba Lagi',
  },
)

const emit = defineEmits<{
  retry: []
}>()

const resolvedTitle = computed(() => {
  if (props.title) return props.title
  switch (props.kind) {
    case 'permission_denied':
      return 'Akses Dibatasi'
    case 'module_unavailable':
      return 'Modul Tidak Tersedia'
    case 'recoverable':
      return 'Gagal Memuat Data'
    case 'empty':
      return 'Belum Ada Data'
  }
})

const stateIcon = computed(() => {
  switch (props.kind) {
    case 'permission_denied':
      return LockIcon
    case 'module_unavailable':
      return SparklesIcon
    case 'recoverable':
      return Alert02Icon
    case 'empty':
      return SparklesIcon
  }
})
</script>

<template>
  <Card class="border-dashed">
    <CardContent class="flex flex-col items-center justify-center gap-3 py-12 text-center">
      <div
        class="flex size-11 items-center justify-center rounded-full"
        :class="
          kind === 'recoverable'
            ? 'bg-destructive/10 text-destructive'
            : 'bg-muted text-muted-foreground'
        "
      >
        <HugeiconsIcon :icon="stateIcon" class="size-5" aria-hidden="true" />
      </div>

      <div class="flex max-w-md flex-col gap-1">
        <p class="text-sm font-semibold text-foreground">{{ resolvedTitle }}</p>
        <p class="text-xs text-muted-foreground">{{ message }}</p>
      </div>

      <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
        <Button
          v-if="kind === 'recoverable'"
          variant="outline"
          size="sm"
          @click="emit('retry')"
        >
          <HugeiconsIcon :icon="RefreshIcon" data-icon="inline-start" aria-hidden="true" />
          {{ retryLabel }}
        </Button>
        <slot />
      </div>
    </CardContent>
  </Card>
</template>
