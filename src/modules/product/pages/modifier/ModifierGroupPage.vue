<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useCan } from '@/core/composables/useCan'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Pencil, Plus, Search, SlidersHorizontal, Trash2 } from '@lucide/vue'
import { toast } from 'vue-sonner'
import type { ModifierGroup } from '@/core/types/product.types'
import { modifierGroupService } from '../../services/modifier-group.service'
import ModifierGroupFormDialog from './ModifierGroupFormDialog.vue'

const { can } = useCan()
const canCreate = can('product.create')
const canUpdate = can('product.update')
const canDelete = can('product.delete')

const groups = ref<ModifierGroup[]>([])
const loading = ref(true)
const search = ref('')
const formDialogOpen = ref(false)
const editingGroup = ref<ModifierGroup | null>(null)
const deleteDialogOpen = ref(false)
const pendingDelete = ref<ModifierGroup | null>(null)

function formatRupiah(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value)
}

async function fetchGroups() {
  loading.value = true
  try {
    const res = await modifierGroupService.list({
      search: search.value.trim() || undefined,
      per_page: 50,
    })
    groups.value = res.data
  } catch {
    toast.error('Gagal memuat daftar grup modifier.')
  } finally {
    loading.value = false
  }
}

let searchTimer: ReturnType<typeof setTimeout> | null = null
watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => void fetchGroups(), 250)
})

function openCreate() {
  editingGroup.value = null
  formDialogOpen.value = true
}

function openEdit(group: ModifierGroup) {
  editingGroup.value = group
  formDialogOpen.value = true
}

function requestDelete(group: ModifierGroup) {
  pendingDelete.value = group
  deleteDialogOpen.value = true
}

async function confirmDelete() {
  if (!pendingDelete.value) return
  try {
    const res = await modifierGroupService.remove(pendingDelete.value.id)
    toast.success(res.message || 'Grup modifier berhasil dihapus.')
    await fetchGroups()
  } catch {
    toast.error('Gagal menghapus grup modifier.')
  } finally {
    deleteDialogOpen.value = false
    pendingDelete.value = null
  }
}

onMounted(() => {
  void fetchGroups()
})
</script>

<template>
  <main class="space-y-6 p-4 sm:p-6">
    <!-- Header -->
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-xl font-bold tracking-tight text-foreground">Modifier & Topping</h1>
        <p class="text-xs text-muted-foreground mt-0.5">
          Kelola pilihan kustomisasi menu (Level Gula, Es, Extra Topping) yang dapat dipasang ke produk di Kasir POS.
        </p>
      </div>
      <Button v-if="canCreate" size="sm" class="gap-1.5" @click="openCreate">
        <Plus class="w-4 h-4" />
        Tambah Grup Modifier
      </Button>
    </div>

    <!-- Search Bar -->
    <div class="relative max-w-sm">
      <Search class="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
      <Input
        v-model="search"
        placeholder="Cari nama grup modifier..."
        class="pl-9 h-9 text-sm bg-card"
      />
    </div>

    <!-- Loading Skeleton -->
    <div v-if="loading" class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      <Skeleton v-for="n in 3" :key="n" class="h-44 rounded-2xl" />
    </div>

    <!-- Empty State -->
    <div
      v-else-if="groups.length === 0"
      class="flex flex-col items-center justify-center rounded-2xl border border-dashed bg-muted/20 py-14 px-6 text-center"
    >
      <div class="h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-3">
        <SlidersHorizontal class="w-6 h-6" />
      </div>
      <h3 class="text-sm font-semibold text-foreground">Belum ada grup modifier</h3>
      <p class="text-xs text-muted-foreground max-w-sm mt-1">
        Buat grup seperti "Level Gula", "Level Es", atau "Extra Topping" lalu hubungkan ke produk menu Anda.
      </p>
      <Button v-if="canCreate" size="sm" class="mt-4 gap-1.5" @click="openCreate">
        <Plus class="w-4 h-4" />
        Buat Grup Pertama
      </Button>
    </div>

    <!-- Cards Grid -->
    <div v-else class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      <Card
        v-for="group in groups"
        :key="group.id"
        class="rounded-2xl border-border/80 shadow-xs hover:border-border transition-colors flex flex-col"
      >
        <CardHeader class="pb-3">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <CardTitle class="text-sm font-semibold truncate flex items-center gap-2">
                <span>{{ group.name }}</span>
                <Badge v-if="!group.is_active" variant="secondary" class="text-[10px] h-4 px-1.5">
                  Nonaktif
                </Badge>
              </CardTitle>
              <div class="flex flex-wrap items-center gap-1.5 mt-1.5">
                <Badge :variant="group.is_required ? 'default' : 'outline'" class="text-[10px] h-5 px-1.5">
                  {{ group.is_required ? 'Wajib' : 'Opsional' }}
                </Badge>
                <Badge variant="secondary" class="text-[10px] h-5 px-1.5">
                  {{ group.selection_type === 'single' ? 'Pilih 1' : group.max_select ? `Maks. ${group.max_select}` : 'Pilih Banyak' }}
                </Badge>
                <span class="text-[11px] text-muted-foreground">
                  · {{ group.products_count ?? 0 }} produk
                </span>
              </div>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <Button
                v-if="canUpdate"
                variant="ghost"
                size="icon"
                class="h-7 w-7 text-muted-foreground hover:text-foreground"
                title="Ubah"
                @click="openEdit(group)"
              >
                <Pencil class="w-3.5 h-3.5" />
              </Button>
              <Button
                v-if="canDelete"
                variant="ghost"
                size="icon"
                class="h-7 w-7 text-muted-foreground hover:text-destructive"
                title="Hapus"
                @click="requestDelete(group)"
              >
                <Trash2 class="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent class="pt-0 flex-1">
          <div class="flex flex-wrap gap-1.5">
            <span
              v-for="opt in group.options || []"
              :key="opt.id"
              class="inline-flex items-center gap-1 rounded-lg border bg-muted/40 px-2 py-1 text-[11px]"
            >
              <span class="font-medium text-foreground">{{ opt.name }}</span>
              <span v-if="opt.price_adjustment > 0" class="text-muted-foreground tabular-nums">
                +{{ formatRupiah(opt.price_adjustment) }}
              </span>
            </span>
          </div>
        </CardContent>
      </Card>
    </div>

    <ModifierGroupFormDialog
      v-model:open="formDialogOpen"
      :editing-group="editingGroup"
      @saved="fetchGroups"
    />

    <AlertDialog v-model:open="deleteDialogOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus grup modifier "{{ pendingDelete?.name }}"?</AlertDialogTitle>
          <AlertDialogDescription>
            Grup modifier ini akan dilepas dari semua produk yang menggunakannya. Riwayat transaksi sebelumnya tidak terpengaruh.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Batal</AlertDialogCancel>
          <AlertDialogAction class="bg-destructive text-destructive-foreground hover:bg-destructive/90" @click="confirmDelete">
            Ya, Hapus
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </main>
</template>
