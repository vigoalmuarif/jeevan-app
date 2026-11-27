<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Check, ExternalLink, Search, SlidersHorizontal } from '@lucide/vue'
import { toast } from 'vue-sonner'
import type { ModifierGroup } from '@/core/types/product.types'
import { modifierGroupService } from '../../services/modifier-group.service'

const props = defineProps<{
  isEdit: boolean
  productId: number | null
  modelValue: number[]
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: number[]): void
  (e: 'saved', groups: ModifierGroup[]): void
  (e: 'prev'): void
  (e: 'next'): void
}>()

const router = useRouter()
const allGroups = ref<ModifierGroup[]>([])
const loading = ref(true)
const saving = ref(false)
const search = ref('')
const localSelected = ref<number[]>([...props.modelValue])

watch(
  () => props.modelValue,
  (val) => {
    localSelected.value = [...val]
  },
)

const filteredGroups = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q) return allGroups.value
  return allGroups.value.filter(
    (g) =>
      g.name.toLowerCase().includes(q) ||
      (g.options ?? []).some((o) => o.name.toLowerCase().includes(q)),
  )
})

const hasUnsavedChanges = computed(() => {
  const a = [...localSelected.value].sort((x, y) => x - y).join(',')
  const b = [...props.modelValue].sort((x, y) => x - y).join(',')
  return a !== b
})

function formatRupiah(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value)
}

function toggleGroup(groupId: number) {
  const next = localSelected.value.includes(groupId)
    ? localSelected.value.filter((id) => id !== groupId)
    : [...localSelected.value, groupId]
  localSelected.value = next
  if (!props.isEdit) {
    emit('update:modelValue', next)
  }
}

async function saveProductModifiers() {
  if (!props.isEdit || !props.productId) return
  saving.value = true
  try {
    const res = await modifierGroupService.syncProductGroups(props.productId, localSelected.value)
    emit('update:modelValue', [...localSelected.value])
    emit('saved', res.data)
    toast.success(res.message || 'Modifier produk berhasil disimpan.')
  } catch {
    toast.error('Gagal menyimpan modifier produk.')
  } finally {
    saving.value = false
  }
}

onMounted(async () => {
  loading.value = true
  try {
    const res = await modifierGroupService.list({ is_active: true, per_page: 100 })
    allGroups.value = res.data
  } catch {
    toast.error('Gagal memuat daftar grup modifier.')
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <Card class="rounded-2xl border-border/80 shadow-xs">
    <CardHeader class="flex flex-row flex-wrap items-start justify-between gap-3">
      <div>
        <CardTitle class="text-base font-semibold flex items-center gap-2">
          <SlidersHorizontal class="w-4 h-4 text-primary" />
          <span>Modifier & Topping Produk</span>
        </CardTitle>
        <CardDescription class="text-xs mt-1">
          Pilih grup modifier (seperti Level Gula, Level Es, Extra Topping) yang akan muncul saat produk ini dipilih di Kasir POS.
        </CardDescription>
      </div>
      <div class="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          class="h-8 text-xs gap-1.5"
          @click="router.push({ name: 'products.modifiers.index' })"
        >
          <ExternalLink class="w-3.5 h-3.5" />
          Kelola Grup Modifier
        </Button>
        <Button
          v-if="isEdit"
          type="button"
          size="sm"
          class="h-8 text-xs"
          :disabled="saving || !hasUnsavedChanges"
          @click="saveProductModifiers"
        >
          {{ saving ? 'Menyimpan...' : 'Simpan Modifier' }}
        </Button>
      </div>
    </CardHeader>

    <CardContent class="space-y-4">
      <div class="relative max-w-sm">
        <Search class="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          v-model="search"
          placeholder="Cari grup atau opsi modifier..."
          class="pl-9 h-9 text-xs bg-background"
        />
      </div>

      <div v-if="loading" class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Skeleton v-for="n in 4" :key="n" class="h-24 rounded-xl" />
      </div>

      <div
        v-else-if="filteredGroups.length === 0"
        class="rounded-xl border border-dashed bg-muted/20 py-10 px-4 text-center"
      >
        <p class="text-sm font-medium text-foreground">Belum ada grup modifier aktif</p>
        <p class="text-xs text-muted-foreground mt-1">
          Buat grup modifier terlebih dahulu pada menu Produk → Modifier & Topping.
        </p>
      </div>

      <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <button
          v-for="group in filteredGroups"
          :key="group.id"
          type="button"
          class="group flex flex-col gap-2 rounded-xl border p-3.5 text-left transition-all"
          :class="
            localSelected.includes(group.id)
              ? 'border-primary bg-primary/5 ring-1 ring-primary/25 shadow-2xs'
              : 'border-border/80 bg-card hover:border-foreground/30 hover:bg-muted/30'
          "
          @click="toggleGroup(group.id)"
        >
          <div class="flex items-start justify-between gap-2 w-full">
            <div class="min-w-0">
              <p class="text-sm font-semibold text-foreground truncate">{{ group.name }}</p>
              <div class="flex items-center gap-1.5 mt-1">
                <Badge :variant="group.is_required ? 'default' : 'outline'" class="h-4 px-1.5 text-[10px]">
                  {{ group.is_required ? 'Wajib' : 'Opsional' }}
                </Badge>
                <Badge variant="secondary" class="h-4 px-1.5 text-[10px]">
                  {{ group.selection_type === 'single' ? 'Pilih 1' : 'Pilih Banyak' }}
                </Badge>
              </div>
            </div>
            <span
              class="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors"
              :class="
                localSelected.includes(group.id)
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-muted-foreground/40 bg-background'
              "
            >
              <Check v-if="localSelected.includes(group.id)" class="h-3.5 w-3.5 stroke-[3]" />
            </span>
          </div>

          <div class="flex flex-wrap gap-1 pt-0.5">
            <span
              v-for="opt in (group.options || []).slice(0, 6)"
              :key="opt.id"
              class="inline-flex items-center gap-1 rounded-md border bg-background/80 px-1.5 py-0.5 text-[10px] text-muted-foreground"
            >
              <span class="text-foreground font-medium">{{ opt.name }}</span>
              <span v-if="opt.price_adjustment > 0" class="tabular-nums">+{{ formatRupiah(opt.price_adjustment) }}</span>
            </span>
          </div>
        </button>
      </div>

      <div class="flex items-center justify-between pt-4 border-t">
        <Button type="button" variant="outline" size="sm" @click="emit('prev')">
          Sebelumnya
        </Button>
        <Button type="button" variant="outline" size="sm" @click="emit('next')">
          Lanjut ke Gambar
        </Button>
      </div>
    </CardContent>
  </Card>
</template>
