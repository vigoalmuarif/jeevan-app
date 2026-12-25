<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { isAxiosError } from 'axios'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  Cancel01Icon,
  Loading03Icon,
  Search01Icon,
  Tick02Icon,
} from '@hugeicons/core-free-icons'
import { bundleService } from '../../services/bundle.service'
import type { BundleComponentSearchOption } from '../../types/bundle.types'

const props = withDefaults(
  defineProps<{
    selectedIds: number[]
    placeholder?: string
    compact?: boolean
  }>(),
  {
    placeholder: 'Cari nama produk, SKU, atau scan barcode...',
    compact: false,
  },
)

const emit = defineEmits<{
  (e: 'select', option: BundleComponentSearchOption): void
  (e: 'remove', productVariantUnitId: number): void
}>()

const containerRef = ref<HTMLElement | null>(null)
const query = ref('')
const isOpen = ref(false)
const loading = ref(false)
const hasFetched = ref(false)
const results = ref<BundleComponentSearchOption[]>([])
const activeIndex = ref(-1)

let searchTimer: ReturnType<typeof setTimeout> | null = null
let abortController: AbortController | null = null

const selectedIdSet = computed(() => new Set(props.selectedIds))
const selectedCount = computed(() => selectedIdSet.value.size)

function isSelected(id: number): boolean {
  return selectedIdSet.value.has(id)
}

function formatRupiah(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value)
}

async function fetchOptions(keyword = '') {
  if (abortController) abortController.abort()
  abortController = new AbortController()
  loading.value = true

  try {
    results.value = await bundleService.searchComponents(
      {
        search: keyword.trim() || undefined,
        limit: 20,
      },
      abortController.signal,
    )
    hasFetched.value = true
    activeIndex.value = results.value.length > 0 ? 0 : -1
  } catch (err) {
    if (isAxiosError(err) && err.code === 'ERR_CANCELED') return
    results.value = []
    activeIndex.value = -1
  } finally {
    loading.value = false
  }
}

function openDropdown() {
  if (!isOpen.value) {
    isOpen.value = true
    if (!hasFetched.value) {
      void fetchOptions(query.value)
    }
  }
}

function closeDropdown() {
  isOpen.value = false
  activeIndex.value = -1
}

function handleInput(val: string | number) {
  const next = String(val ?? '')
  query.value = next
  if (!isOpen.value) {
    isOpen.value = true
  }
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    void fetchOptions(next)
  }, 250)
}

function clearQuery() {
  query.value = ''
  if (searchTimer) clearTimeout(searchTimer)
  void fetchOptions('')
}

function selectOption(opt: BundleComponentSearchOption) {
  if (isSelected(opt.product_variant_unit_id)) return
  emit('select', opt)
}

function removeOption(productVariantUnitId: number) {
  emit('remove', productVariantUnitId)
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    if (isOpen.value) {
      event.preventDefault()
      event.stopPropagation()
      closeDropdown()
    }
    return
  }

  if (!isOpen.value) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      openDropdown()
    }
    return
  }

  if (event.key === 'ArrowDown') {
    event.preventDefault()
    if (results.value.length === 0) return
    activeIndex.value = (activeIndex.value + 1) % results.value.length
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    if (results.value.length === 0) return
    activeIndex.value = (activeIndex.value - 1 + results.value.length) % results.value.length
  } else if (event.key === 'Enter') {
    event.preventDefault()
    const target =
      activeIndex.value >= 0 && activeIndex.value < results.value.length
        ? results.value[activeIndex.value]
        : results.value.length === 1
          ? results.value[0]
          : undefined
    if (target) {
      selectOption(target)
    }
  }
}

function handleOutsidePointerDown(event: PointerEvent) {
  if (!isOpen.value || !containerRef.value) return
  if (!containerRef.value.contains(event.target as Node)) {
    closeDropdown()
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', handleOutsidePointerDown)
})

onUnmounted(() => {
  document.removeEventListener('pointerdown', handleOutsidePointerDown)
  if (searchTimer) clearTimeout(searchTimer)
  abortController?.abort()
})
</script>

<template>
  <div ref="containerRef" class="relative w-full">
    <div class="relative flex items-center">
      <HugeiconsIcon
        :icon="Search01Icon"
        :size="compact ? 14 : 15"
        class="absolute left-3 text-muted-foreground pointer-events-none"
      />
      <Input
        :model-value="query"
        :placeholder="placeholder"
        :class="[
          'w-full pl-9 pr-9 text-xs bg-background',
          compact ? 'h-8' : 'h-9',
        ]"
        autocomplete="off"
        @focus="openDropdown"
        @click="openDropdown"
        @update:model-value="handleInput"
        @keydown="handleKeydown"
      />
      <div class="absolute right-2.5 flex items-center">
        <HugeiconsIcon
          v-if="loading"
          :icon="Loading03Icon"
          :size="14"
          class="text-muted-foreground animate-spin"
        />
        <button
          v-else-if="query.length > 0"
          type="button"
          class="rounded p-0.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          aria-label="Hapus pencarian"
          @mousedown.prevent
          @click="clearQuery"
        >
          <HugeiconsIcon :icon="Cancel01Icon" :size="13" />
        </button>
      </div>
    </div>

    <!-- Full-Width Stay-Open Results Dropdown -->
    <div
      v-if="isOpen"
      class="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-xl border bg-popover text-popover-foreground shadow-lg overflow-hidden"
    >
      <div class="max-h-60 overflow-y-auto divide-y divide-border/50">
        <div
          v-if="loading && results.length === 0"
          class="px-4 py-6 text-xs text-muted-foreground text-center"
        >
          Mencari produk...
        </div>

        <div
          v-else-if="results.length === 0"
          class="px-4 py-6 text-xs text-muted-foreground text-center"
        >
          Tidak ada produk yang cocok dengan pencarian.
        </div>

        <div
          v-for="(opt, idx) in results"
          :key="opt.product_variant_unit_id"
          role="option"
          :aria-selected="isSelected(opt.product_variant_unit_id)"
          :class="[
            'w-full px-3.5 py-2.5 text-left transition-colors flex items-center justify-between gap-3 text-xs',
            isSelected(opt.product_variant_unit_id)
              ? 'bg-primary/5 cursor-default'
              : idx === activeIndex
                ? 'bg-muted/70 cursor-pointer'
                : 'hover:bg-muted/50 cursor-pointer',
          ]"
          @mouseenter="activeIndex = idx"
          @mousedown.prevent
          @click="selectOption(opt)"
        >
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5 min-w-0">
              <p class="font-medium text-foreground truncate">
                {{ opt.product_name }}
              </p>
              <span
                v-if="opt.variant_name"
                class="text-[11px] text-muted-foreground shrink-0"
              >
                · {{ opt.variant_name }}
              </span>
            </div>
            <p class="text-[11px] text-muted-foreground tabular-nums truncate mt-0.5">
              {{ opt.sku || 'Tanpa SKU' }} · {{ opt.unit_name }} · {{ formatRupiah(opt.default_price) }}
            </p>
          </div>

          <div class="shrink-0 flex items-center gap-1.5">
            <template v-if="isSelected(opt.product_variant_unit_id)">
              <Badge
                variant="secondary"
                class="text-[10px] gap-1 bg-primary/15 text-primary"
              >
                <HugeiconsIcon :icon="Tick02Icon" :size="11" />
                Terpilih
              </Badge>
              <button
                type="button"
                class="inline-flex items-center rounded-md border border-destructive/30 px-2 py-0.5 text-[10px] font-medium text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                @mousedown.prevent
                @click.stop="removeOption(opt.product_variant_unit_id)"
              >
                Batal
              </button>
            </template>
            <Badge v-else variant="outline" class="text-[10px] font-normal">
              + Tambah
            </Badge>
          </div>
        </div>
      </div>

      <!-- Footer Hint Bar -->
      <div class="px-3.5 py-2 border-t bg-muted/30 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span class="truncate tabular-nums">
          <template v-if="results.length >= 20">
            Menampilkan 20 produk teratas · ketik lebih spesifik untuk mempersempit
          </template>
          <template v-else>
            {{ results.length }} produk ditemukan · {{ selectedCount }} dipilih
          </template>
        </span>
        <button
          type="button"
          class="shrink-0 font-medium text-foreground hover:underline"
          @mousedown.prevent
          @click="closeDropdown"
        >
          Selesai
        </button>
      </div>
    </div>
  </div>
</template>
