<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  ArrowDown01Icon,
  Cancel01Icon,
  Search01Icon,
  Tick02Icon,
} from '@hugeicons/core-free-icons'
import type { ComboboxOption } from './ComboboxSelect.vue'

const props = withDefaults(
  defineProps<{
    modelValue: Array<string | number>
    options: ComboboxOption[]
    placeholder?: string
    searchPlaceholder?: string
    emptyText?: string
    maxVisibleChips?: number
    disabled?: boolean
    selectedLabel?: string
    side?: 'top' | 'bottom'
  }>(),
  {
    placeholder: 'Pilih...',
    searchPlaceholder: 'Cari...',
    emptyText: 'Tidak ada hasil.',
    maxVisibleChips: 2,
    disabled: false,
    selectedLabel: 'dipilih',
    side: 'bottom',
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: Array<string | number>]
}>()

const containerRef = ref<HTMLElement | null>(null)
const searchInputRef = ref<InstanceType<typeof Input> | null>(null)
const open = ref(false)
const searchQuery = ref('')

const filteredOptions = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return props.options
  return props.options.filter((opt) => opt.label.toLowerCase().includes(q))
})

const selectedOptions = computed(() =>
  props.options.filter((option) =>
    props.modelValue.some((value) => String(value) === String(option.value)),
  ),
)
const visibleOptions = computed(() => selectedOptions.value.slice(0, props.maxVisibleChips))
const hiddenCount = computed(() => Math.max(0, selectedOptions.value.length - visibleOptions.value.length))
const allSelected = computed(
  () => props.options.length > 0 && selectedOptions.value.length === props.options.length,
)

function isSelected(value: string | number): boolean {
  return props.modelValue.some((selected) => String(selected) === String(value))
}

function toggleOpen() {
  if (props.disabled) return
  open.value = !open.value
  if (open.value) {
    searchQuery.value = ''
    void nextTick(() => {
      const el = searchInputRef.value?.$el as HTMLElement | undefined
      const input = el?.tagName === 'INPUT' ? el : el?.querySelector('input')
      input?.focus()
    })
  }
}

function close() {
  open.value = false
  searchQuery.value = ''
}

function toggle(value: string | number) {
  const next = isSelected(value)
    ? props.modelValue.filter((selected) => String(selected) !== String(value))
    : [...props.modelValue, value]
  emit('update:modelValue', next)
}

function remove(value: string | number) {
  emit(
    'update:modelValue',
    props.modelValue.filter((selected) => String(selected) !== String(value)),
  )
}

function toggleSelectAll() {
  if (allSelected.value) {
    emit('update:modelValue', [])
  } else {
    emit(
      'update:modelValue',
      props.options.map((opt) => opt.value),
    )
  }
}

function handleOutsidePointerDown(event: PointerEvent) {
  if (!open.value || !containerRef.value) return
  if (!containerRef.value.contains(event.target as Node)) {
    close()
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && open.value) {
    event.preventDefault()
    event.stopPropagation()
    close()
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', handleOutsidePointerDown)
})

onUnmounted(() => {
  document.removeEventListener('pointerdown', handleOutsidePointerDown)
})
</script>

<template>
  <div ref="containerRef" class="space-y-2" @keydown="handleKeydown">
    <div class="relative w-full">
      <Button
        type="button"
        variant="outline"
        role="combobox"
        :aria-expanded="open"
        :disabled="disabled"
        class="h-9 w-full justify-between font-normal text-xs px-3"
        @click="toggleOpen"
      >
        <span class="truncate" :class="!selectedOptions.length && 'text-muted-foreground'">
          {{ selectedOptions.length ? `${selectedOptions.length} ${selectedLabel}` : placeholder }}
        </span>
        <HugeiconsIcon
          :icon="ArrowDown01Icon"
          :size="15"
          class="ml-2 shrink-0 text-muted-foreground transition-transform duration-150"
          :class="open && 'rotate-180'"
        />
      </Button>

      <!-- Inline Dropdown (dialog-safe, immune to modal body pointer-events lock) -->
      <div
        v-if="open"
        :class="[
          'absolute left-0 right-0 z-50 rounded-xl border bg-popover text-popover-foreground shadow-lg overflow-hidden',
          side === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5',
        ]"
      >
        <!-- Search Input -->
        <div class="p-2 border-b bg-muted/20">
          <div class="relative flex items-center">
            <HugeiconsIcon
              :icon="Search01Icon"
              :size="14"
              class="absolute left-2.5 text-muted-foreground pointer-events-none"
            />
            <Input
              ref="searchInputRef"
              v-model="searchQuery"
              :placeholder="searchPlaceholder"
              class="h-8 w-full pl-8 pr-2 text-xs bg-background"
              autocomplete="off"
            />
          </div>
        </div>

        <!-- Options List -->
        <div class="max-h-52 overflow-y-auto p-1">
          <div
            v-if="filteredOptions.length === 0"
            class="px-3 py-5 text-xs text-muted-foreground text-center"
          >
            {{ emptyText }}
          </div>

          <button
            v-for="option in filteredOptions"
            :key="String(option.value)"
            type="button"
            class="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-muted/60 cursor-pointer"
            :class="isSelected(option.value) && 'bg-primary/5 font-medium text-foreground'"
            @mousedown.prevent
            @click="toggle(option.value)"
          >
            <span class="truncate">{{ option.label }}</span>
            <HugeiconsIcon
              :icon="Tick02Icon"
              :size="14"
              class="shrink-0 text-primary transition-opacity"
              :class="isSelected(option.value) ? 'opacity-100' : 'opacity-0'"
            />
          </button>
        </div>

        <!-- Footer Actions -->
        <div class="px-2.5 py-1.5 border-t bg-muted/30 flex items-center justify-between gap-2 text-[11px]">
          <button
            v-if="options.length > 1"
            type="button"
            class="text-muted-foreground hover:text-foreground font-medium transition-colors cursor-pointer"
            @mousedown.prevent
            @click="toggleSelectAll"
          >
            {{ allSelected ? 'Kosongkan' : 'Pilih Semua' }}
          </button>
          <span v-else class="text-muted-foreground tabular-nums">
            {{ selectedOptions.length }}/{{ options.length }} dipilih
          </span>
          <button
            type="button"
            class="font-medium text-foreground hover:underline cursor-pointer"
            @mousedown.prevent
            @click="close"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>

    <!-- Selected Chips -->
    <div v-if="visibleOptions.length" class="flex flex-wrap items-center gap-1.5">
      <Badge
        v-for="option in visibleOptions"
        :key="String(option.value)"
        variant="secondary"
        class="gap-1 pr-1 text-[11px] font-normal"
      >
        <span class="max-w-36 truncate">{{ option.label }}</span>
        <button
          type="button"
          class="rounded-sm opacity-70 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
          :aria-label="`Hapus ${option.label}`"
          @click="remove(option.value)"
        >
          <HugeiconsIcon :icon="Cancel01Icon" :size="12" />
        </button>
      </Badge>
      <Badge v-if="hiddenCount" variant="outline" class="text-[11px] tabular-nums">
        +{{ hiddenCount }} lainnya
      </Badge>
    </div>
  </div>
</template>
