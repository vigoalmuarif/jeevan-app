<script setup lang="ts">
import { ref, watch } from 'vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Pencil, Plus, Save, Settings2, Trash2, X } from '@lucide/vue'
import { toast } from 'vue-sonner'
import { salesService } from '../../../services/sales.service'
import type { KitchenStation, PosCategoryOption } from '../../../types/sales.types'
import { extractApiError } from '../../../utils/format'

const props = defineProps<{
  open: boolean
  branchId: number | null
  stations: KitchenStation[]
  categories: PosCategoryOption[]
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  changed: []
}>()

const editingStationId = ref<number | null>(null)
const stationCode = ref('')
const stationName = ref('')
const stationIsDefault = ref(false)
const stationCategoryIds = ref<number[]>([])
const submitting = ref(false)
const deletingId = ref<number | null>(null)

function resetForm() {
  editingStationId.value = null
  stationCode.value = ''
  stationName.value = ''
  stationIsDefault.value = false
  stationCategoryIds.value = []
}

function startEdit(station: KitchenStation) {
  editingStationId.value = station.id
  stationCode.value = station.code
  stationName.value = station.name
  stationIsDefault.value = station.is_default
  stationCategoryIds.value = [...station.category_ids]
}

function toggleCategory(catId: number) {
  if (stationCategoryIds.value.includes(catId)) {
    stationCategoryIds.value = stationCategoryIds.value.filter((id) => id !== catId)
  } else {
    stationCategoryIds.value = [...stationCategoryIds.value, catId]
  }
}

async function handleSubmit() {
  if (!props.branchId || !stationCode.value.trim() || !stationName.value.trim()) return
  submitting.value = true
  try {
    if (editingStationId.value) {
      const res = await salesService.updateKdsStation(editingStationId.value, {
        code: stationCode.value.trim(),
        name: stationName.value.trim(),
        is_default: stationIsDefault.value,
        category_ids: stationCategoryIds.value,
      })
      toast.success(res.message || 'Station berhasil diperbarui.')
    } else {
      const res = await salesService.createKdsStation({
        branch_id: props.branchId,
        code: stationCode.value.trim(),
        name: stationName.value.trim(),
        is_default: stationIsDefault.value,
        category_ids: stationCategoryIds.value,
      })
      toast.success(res.message || 'Station berhasil ditambahkan.')
    }
    resetForm()
    emit('changed')
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal menyimpan station dapur.'))
  } finally {
    submitting.value = false
  }
}

async function handleDelete(station: KitchenStation) {
  deletingId.value = station.id
  try {
    await salesService.deleteKdsStation(station.id)
    if (editingStationId.value === station.id) resetForm()
    toast.success(`Station ${station.name} dihapus.`)
    emit('changed')
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal menghapus station.'))
  } finally {
    deletingId.value = null
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) resetForm()
  },
)
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-xl p-0 gap-0 overflow-hidden flex flex-col max-h-[88vh]">
      <!-- Header -->
      <DialogHeader class="px-6 py-4 pr-11 border-b bg-zinc-50/60 dark:bg-zinc-900/60 shrink-0">
        <div class="flex items-center gap-3">
          <div class="h-9 w-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Settings2 class="w-4.5 h-4.5" />
          </div>
          <div class="min-w-0">
            <DialogTitle class="text-base font-semibold tracking-tight leading-tight">
              Kelola Station Dapur & Bar
            </DialogTitle>
            <DialogDescription class="text-xs mt-0.5">
              Arahkan kategori menu ke station spesifik (mis. Makanan → Dapur, Minuman → Bar).
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <!-- Scrollable Body -->
      <div class="flex-1 overflow-y-auto min-h-0 px-6 py-4 space-y-5">
        <!-- Existing Stations -->
        <div v-if="stations.length > 0" class="space-y-2">
          <p class="text-xs font-semibold text-foreground">
            Station Aktif ({{ stations.length }})
          </p>
          <div
            v-for="st in stations"
            :key="st.id"
            class="flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs transition-colors"
            :class="
              editingStationId === st.id
                ? 'border-primary bg-primary/5'
                : 'border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40 hover:bg-zinc-100/60 dark:hover:bg-zinc-800/40'
            "
          >
            <div class="min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="text-sm font-semibold text-foreground">{{ st.name }}</span>
                <span class="rounded-md bg-zinc-200/70 dark:bg-zinc-800 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {{ st.code }}
                </span>
                <span
                  v-if="st.is_default"
                  class="rounded-md bg-primary/10 text-primary px-2 py-0.5 text-[11px] font-semibold"
                >
                  Default
                </span>
              </div>
              <p class="text-xs text-muted-foreground mt-0.5">
                {{ st.category_ids.length }} kategori produk terhubung
              </p>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                class="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground"
                title="Edit station"
                @click="startEdit(st)"
              >
                <Pencil class="w-3.5 h-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                class="h-8 w-8 rounded-lg text-muted-foreground hover:text-destructive"
                title="Hapus station"
                :disabled="deletingId === st.id"
                @click="handleDelete(st)"
              >
                <Trash2 class="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        </div>

        <!-- Create / Edit Form -->
        <div class="space-y-4 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 p-4 bg-card">
          <div class="flex items-center justify-between gap-2">
            <p class="text-sm font-semibold text-foreground">
              {{ editingStationId ? 'Edit Station' : 'Tambah Station Baru' }}
            </p>
            <Button
              v-if="editingStationId"
              type="button"
              variant="ghost"
              size="sm"
              class="h-7 px-2 text-xs gap-1 text-muted-foreground"
              @click="resetForm"
            >
              <X class="w-3.5 h-3.5" />
              Batal Edit
            </Button>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="space-y-1.5">
              <Label class="text-xs font-medium">Kode Station</Label>
              <Input
                v-model="stationCode"
                placeholder="KITCHEN / BAR"
                class="h-9 rounded-lg text-xs uppercase"
              />
            </div>
            <div class="space-y-1.5">
              <Label class="text-xs font-medium">Nama Station</Label>
              <Input
                v-model="stationName"
                placeholder="Dapur Utama / Coffee Bar"
                class="h-9 rounded-lg text-xs"
              />
            </div>
          </div>

          <div class="flex items-center justify-between rounded-xl bg-zinc-50 dark:bg-zinc-900/60 px-3.5 py-2.5">
            <div>
              <Label for="kds-st-default" class="text-xs font-medium cursor-pointer">
                Station Default (Fallback)
              </Label>
              <p class="text-[11px] text-muted-foreground mt-0.5">
                Menerima menu yang kategorinya belum dipetakan ke station lain.
              </p>
            </div>
            <Switch id="kds-st-default" v-model="stationIsDefault" />
          </div>

          <div v-if="categories.length > 0" class="space-y-2">
            <Label class="text-xs font-medium">Kategori Produk yang Diarahkan</Label>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="cat in categories"
                :key="cat.id"
                type="button"
                class="rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors"
                :class="
                  stationCategoryIds.includes(cat.id)
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-zinc-200 dark:border-zinc-800 bg-background text-muted-foreground hover:text-foreground hover:bg-zinc-50 dark:hover:bg-zinc-800'
                "
                @click="toggleCategory(cat.id)"
              >
                {{ cat.name }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Full-Bleed Footer -->
      <div class="px-6 py-3.5 border-t bg-zinc-50/60 dark:bg-zinc-900/60 flex items-center justify-between gap-3 shrink-0">
        <Button variant="outline" size="sm" class="h-8 rounded-lg text-xs font-medium" @click="emit('update:open', false)">
          Tutup
        </Button>
        <Button
          size="sm"
          class="h-8 rounded-lg text-xs font-medium gap-1.5"
          :disabled="submitting || !stationCode.trim() || !stationName.trim()"
          @click="handleSubmit"
        >
          <Save v-if="editingStationId" class="w-3.5 h-3.5" />
          <Plus v-else class="w-3.5 h-3.5" />
          {{ editingStationId ? 'Simpan Perubahan' : 'Tambah Station' }}
        </Button>
      </div>
    </DialogContent>
  </Dialog>
</template>
