<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Ban, CheckCircle2, Clock, Search, X } from '@lucide/vue'
import { salesService } from '../services/sales.service'
import type { PosSoldOutMenuItem } from '../types/sales.types'
import { extractApiError } from '../utils/format'

const props = defineProps<{
  open: boolean
  branchId: number | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  toggled: [payload: { product_variant_id: number; is_sold_out: boolean }]
}>()

const loading = ref(false)
const items = ref<PosSoldOutMenuItem[]>([])
const searchQuery = ref('')
const activeTab = ref<'all' | 'sold_out' | 'available'>('all')
const togglingId = ref<number | null>(null)

let searchTimer: ReturnType<typeof setTimeout> | null = null

const soldOutCount = computed(() => items.value.filter((i) => i.is_sold_out).length)
const availableCount = computed(() => items.value.filter((i) => !i.is_sold_out).length)

const filteredItems = computed(() => {
  if (activeTab.value === 'sold_out') return items.value.filter((i) => i.is_sold_out)
  if (activeTab.value === 'available') return items.value.filter((i) => !i.is_sold_out)
  return items.value
})

async function loadMenu() {
  if (!props.branchId) return
  loading.value = true
  try {
    items.value = await salesService.getSoldOutMenu({
      branch_id: props.branchId,
      search: searchQuery.value.trim() || undefined,
    })
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal memuat daftar menu cabang.'))
  } finally {
    loading.value = false
  }
}

/**
 * Switch semantics: ON (true) = Tersedia (bisa dipesan), OFF (false) = Habis Hari Ini (86).
 */
async function handleAvailabilityChange(item: PosSoldOutMenuItem, isAvailable: boolean) {
  if (!props.branchId || togglingId.value === item.product_variant_id) return
  const nextSoldOut = !isAvailable
  togglingId.value = item.product_variant_id
  const prev = item.is_sold_out
  item.is_sold_out = nextSoldOut
  try {
    const res = await salesService.toggleSoldOut({
      branch_id: props.branchId,
      product_variant_id: item.product_variant_id,
      is_sold_out: nextSoldOut,
    })
    toast.success(
      res.message ||
        (nextSoldOut
          ? `"${item.product_name}" dimatikan (Habis Hari Ini).`
          : `"${item.product_name}" diaktifkan kembali (Tersedia).`),
    )
    emit('toggled', {
      product_variant_id: item.product_variant_id,
      is_sold_out: nextSoldOut,
    })
  } catch (err) {
    item.is_sold_out = prev
    toast.error(extractApiError(err, 'Gagal mengubah ketersediaan menu.'))
  } finally {
    togglingId.value = null
  }
}

watch(
  () => [props.open, props.branchId] as const,
  ([open, bid]) => {
    if (!open || !bid) return
    searchQuery.value = ''
    activeTab.value = 'all'
    void loadMenu()
  },
)

watch(searchQuery, () => {
  if (!props.open) return
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    void loadMenu()
  }, 250)
})
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-xl max-h-[86vh] flex flex-col p-0 gap-0 overflow-hidden">
      <!-- Clean Header -->
      <DialogHeader class="px-5 py-4 pr-11 border-b bg-muted/20 shrink-0 text-left">
        <div class="flex items-start gap-3">
          <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400">
            <Ban class="w-4 h-4" />
          </div>
          <div class="min-w-0">
            <DialogTitle class="text-sm font-semibold tracking-tight text-foreground">
              Ketersediaan Menu (Quick 86)
            </DialogTitle>
            <DialogDescription class="text-xs mt-0.5 leading-relaxed">
              Matikan tombol untuk menandai menu habis hari ini agar tidak bisa dipesan di kasir.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <!-- Search & Segmented Filter Tabs -->
      <div class="px-5 py-3 border-b bg-background space-y-2.5 shrink-0">
        <div class="relative">
          <Search class="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            v-model="searchQuery"
            placeholder="Cari nama menu, varian, atau SKU..."
            class="h-9 pl-8.5 pr-8 text-xs bg-muted/20 focus:bg-background"
          />
          <button
            v-if="searchQuery"
            type="button"
            class="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            @click="searchQuery = ''"
          >
            <X class="w-3.5 h-3.5" />
          </button>
        </div>

        <div class="grid grid-cols-3 gap-1 rounded-xl bg-muted/60 p-1 border border-border/60">
          <button
            type="button"
            class="flex items-center justify-center gap-1.5 rounded-lg py-1.5 px-2 text-[11px] font-medium transition-all"
            :class="
              activeTab === 'all'
                ? 'bg-background text-foreground shadow-2xs font-semibold'
                : 'text-muted-foreground hover:text-foreground'
            "
            @click="activeTab = 'all'"
          >
            <span>Semua</span>
            <span class="text-[10px] opacity-75 tabular-nums">({{ items.length }})</span>
          </button>
          <button
            type="button"
            class="flex items-center justify-center gap-1.5 rounded-lg py-1.5 px-2 text-[11px] font-medium transition-all"
            :class="
              activeTab === 'available'
                ? 'bg-background text-emerald-700 dark:text-emerald-300 shadow-2xs font-semibold'
                : 'text-muted-foreground hover:text-foreground'
            "
            @click="activeTab = 'available'"
          >
            <span class="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            <span>Tersedia</span>
            <span class="text-[10px] opacity-75 tabular-nums">({{ availableCount }})</span>
          </button>
          <button
            type="button"
            class="flex items-center justify-center gap-1.5 rounded-lg py-1.5 px-2 text-[11px] font-medium transition-all"
            :class="
              activeTab === 'sold_out'
                ? 'bg-background text-rose-700 dark:text-rose-300 shadow-2xs font-semibold'
                : 'text-muted-foreground hover:text-foreground'
            "
            @click="activeTab = 'sold_out'"
          >
            <span class="h-1.5 w-1.5 rounded-full bg-rose-500" />
            <span>Habis</span>
            <span class="text-[10px] opacity-75 tabular-nums">({{ soldOutCount }})</span>
          </button>
        </div>
      </div>

      <!-- Scrollable Menu List -->
      <div class="flex-1 overflow-y-auto min-h-[260px] divide-y divide-border/60">
        <div v-if="loading" class="p-5 space-y-2.5">
          <Skeleton v-for="i in 5" :key="i" class="h-13 rounded-xl" />
        </div>

        <div
          v-else-if="filteredItems.length === 0"
          class="py-14 px-6 text-center text-xs text-muted-foreground space-y-2"
        >
          <CheckCircle2 class="w-8 h-8 mx-auto text-emerald-500/60" />
          <p class="font-medium text-foreground/80">
            {{
              activeTab === 'sold_out'
                ? 'Semua menu masih tersedia hari ini'
                : 'Tidak ada menu yang cocok dengan pencarian'
            }}
          </p>
        </div>

        <div
          v-else
          v-for="item in filteredItems"
          :key="item.product_variant_id"
          class="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-muted/25"
          :class="item.is_sold_out ? 'bg-rose-500/[0.03]' : ''"
        >
          <div class="flex items-start gap-2.5 min-w-0 flex-1">
            <span
              class="mt-1.5 h-2 w-2 rounded-full shrink-0 transition-colors"
              :class="item.is_sold_out ? 'bg-rose-500' : 'bg-emerald-500'"
            />
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span
                  class="text-xs font-semibold truncate"
                  :class="item.is_sold_out ? 'text-muted-foreground line-through' : 'text-foreground'"
                >
                  {{ item.product_name }}
                </span>
                <span v-if="item.variant_name" class="text-xs text-muted-foreground truncate">
                  · {{ item.variant_name }}
                </span>
                <Badge v-if="!item.track_stock" variant="secondary" class="text-[9px] h-4 px-1.5 font-medium">
                  Non-Stok
                </Badge>
              </div>
              <p v-if="item.sku" class="text-[11px] font-mono text-muted-foreground mt-0.5">
                {{ item.sku }}
              </p>
            </div>
          </div>

          <!-- Availability Control: ON = Tersedia, OFF = Habis -->
          <div class="flex items-center gap-3 shrink-0">
            <Badge
              variant="outline"
              class="text-[10px] font-semibold w-[74px] justify-center"
              :class="
                item.is_sold_out
                  ? 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                  : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              "
            >
              {{ item.is_sold_out ? 'Habis' : 'Tersedia' }}
            </Badge>
            <Switch
              :model-value="!item.is_sold_out"
              :disabled="togglingId === item.product_variant_id"
              :aria-label="`Ketersediaan ${item.product_name}`"
              @update:model-value="(val) => handleAvailabilityChange(item, Boolean(val))"
            />
          </div>
        </div>
      </div>

      <!-- Clean Full-Bleed Footer -->
      <div class="px-5 py-3.5 border-t bg-muted/25 flex items-center justify-between gap-3 shrink-0">
        <span class="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Clock class="w-3.5 h-3.5 shrink-0" />
          <span>Status habis otomatis aktif kembali besok</span>
        </span>
        <Button type="button" size="sm" class="h-8.5 px-4 text-xs" @click="emit('update:open', false)">
          Selesai
        </Button>
      </div>
    </DialogContent>
  </Dialog>
</template>
