<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Separator } from '@/components/ui/separator'
import { Plus, Trash2, Star } from '@lucide/vue'
import { toast } from 'vue-sonner'
import type { ModifierGroup } from '@/core/types/product.types'
import { modifierGroupService } from '../../services/modifier-group.service'

const props = defineProps<{
  open: boolean
  editingGroup: ModifierGroup | null
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'saved', group: ModifierGroup): void
}>()

interface OptionDraft {
  id?: number
  name: string
  price_adjustment: number
  is_default: boolean
  is_active: boolean
}

const name = ref('')
const selectionType = ref<'single' | 'multiple'>('single')
const isRequired = ref(false)
const minSelect = ref(0)
const maxSelect = ref<number | ''>('')
const isActive = ref(true)
const options = ref<OptionDraft[]>([])
const submitting = ref(false)
const errorMessage = ref('')

const isEdit = computed(() => Boolean(props.editingGroup))

function resetForm() {
  errorMessage.value = ''
  if (props.editingGroup) {
    name.value = props.editingGroup.name
    selectionType.value = props.editingGroup.selection_type
    isRequired.value = props.editingGroup.is_required
    minSelect.value = props.editingGroup.min_select
    maxSelect.value = props.editingGroup.max_select ?? ''
    isActive.value = props.editingGroup.is_active
    options.value = (props.editingGroup.options ?? []).map((o) => ({
      id: o.id,
      name: o.name,
      price_adjustment: Number(o.price_adjustment || 0),
      is_default: Boolean(o.is_default),
      is_active: Boolean(o.is_active),
    }))
  } else {
    name.value = ''
    selectionType.value = 'single'
    isRequired.value = false
    minSelect.value = 0
    maxSelect.value = ''
    isActive.value = true
    options.value = [
      { name: '', price_adjustment: 0, is_default: false, is_active: true },
    ]
  }
}

watch(
  () => [props.open, props.editingGroup?.id],
  ([isOpen]) => {
    if (isOpen) resetForm()
  },
  { immediate: true },
)

function addOptionRow() {
  options.value.push({
    name: '',
    price_adjustment: 0,
    is_default: false,
    is_active: true,
  })
}

function removeOptionRow(index: number) {
  if (options.value.length <= 1) return
  options.value.splice(index, 1)
}

function toggleDefaultOption(index: number) {
  if (selectionType.value === 'single') {
    options.value.forEach((opt, i) => {
      opt.is_default = i === index ? !opt.is_default : false
    })
  } else {
    options.value[index]!.is_default = !options.value[index]!.is_default
  }
}

async function handleSubmit() {
  errorMessage.value = ''
  const trimmedName = name.value.trim()
  if (!trimmedName) {
    errorMessage.value = 'Nama grup modifier wajib diisi.'
    return
  }

  const validOptions = options.value
    .map((o, idx) => ({
      id: o.id,
      name: o.name.trim(),
      price_adjustment: Math.max(0, Number(o.price_adjustment || 0)),
      is_default: Boolean(o.is_default),
      sort_order: idx,
      is_active: Boolean(o.is_active),
    }))
    .filter((o) => o.name.length > 0)

  if (validOptions.length === 0) {
    errorMessage.value = 'Minimal harus ada 1 opsi pilihan yang diisi.'
    return
  }

  submitting.value = true
  try {
    const payload = {
      name: trimmedName,
      selection_type: selectionType.value,
      is_required: isRequired.value,
      min_select: isRequired.value ? Math.max(1, Number(minSelect.value || 1)) : Math.max(0, Number(minSelect.value || 0)),
      max_select:
        selectionType.value === 'single'
          ? 1
          : maxSelect.value === ''
            ? null
            : Math.max(1, Number(maxSelect.value)),
      is_active: isActive.value,
      options: validOptions,
    }

    const res = props.editingGroup
      ? await modifierGroupService.update(props.editingGroup.id, payload)
      : await modifierGroupService.create(payload)

    toast.success(res.message || 'Grup modifier berhasil disimpan.')
    emit('saved', res.data)
    emit('update:open', false)
  } catch (err: any) {
    errorMessage.value = err?.response?.data?.message || 'Gagal menyimpan grup modifier.'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-xl p-0 gap-0 overflow-hidden max-h-[90vh] flex flex-col">
      <DialogHeader class="px-5 pt-5 pb-4 border-b bg-muted/20 shrink-0">
        <DialogTitle class="text-base font-semibold">
          {{ isEdit ? 'Ubah Grup Modifier' : 'Tambah Grup Modifier Baru' }}
        </DialogTitle>
        <DialogDescription class="text-xs">
          Atur pilihan kustomisasi menu seperti Level Gula, Level Es, atau Extra Topping beserta tambahan harganya.
        </DialogDescription>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto px-5 py-4 space-y-5 min-h-0">
        <div
          v-if="errorMessage"
          class="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          {{ errorMessage }}
        </div>

        <!-- Nama & Tipe Pilihan -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div class="space-y-1.5 sm:col-span-2">
            <Label class="text-xs font-semibold">Nama Grup Modifier</Label>
            <Input
              v-model="name"
              placeholder="Contoh: Level Gula, Level Es, Extra Topping"
              class="h-9 text-sm"
            />
          </div>

          <div class="space-y-1.5">
            <Label class="text-xs font-semibold">Tipe Pilihan</Label>
            <div class="grid grid-cols-2 gap-1.5 rounded-xl bg-muted/70 p-1 border">
              <button
                type="button"
                class="rounded-lg py-1.5 text-xs font-medium transition-all"
                :class="
                  selectionType === 'single'
                    ? 'bg-background text-foreground shadow-xs font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                "
                @click="selectionType = 'single'"
              >
                Pilih Satu (Single)
              </button>
              <button
                type="button"
                class="rounded-lg py-1.5 text-xs font-medium transition-all"
                :class="
                  selectionType === 'multiple'
                    ? 'bg-background text-foreground shadow-xs font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                "
                @click="selectionType = 'multiple'"
              >
                Pilih Banyak (Multi)
              </button>
            </div>
          </div>

          <div v-if="selectionType === 'multiple'" class="grid grid-cols-2 gap-2">
            <div class="space-y-1.5">
              <Label class="text-xs font-semibold">Min. Pilih</Label>
              <Input v-model.number="minSelect" type="number" min="0" max="50" class="h-9 text-xs" />
            </div>
            <div class="space-y-1.5">
              <Label class="text-xs font-semibold">Maks. Pilih</Label>
              <Input
                v-model="maxSelect"
                type="number"
                min="1"
                max="50"
                placeholder="Bebas"
                class="h-9 text-xs"
              />
            </div>
          </div>
        </div>

        <!-- Switches -->
        <div class="flex flex-wrap items-center gap-6 rounded-xl border bg-muted/20 px-4 py-3">
          <div class="flex items-center gap-2.5">
            <Switch id="mod-required" v-model="isRequired" />
            <Label for="mod-required" class="text-xs font-medium cursor-pointer">
              Wajib dipilih di kasir
            </Label>
          </div>
          <div class="flex items-center gap-2.5">
            <Switch id="mod-active" v-model="isActive" />
            <Label for="mod-active" class="text-xs font-medium cursor-pointer">
              Aktif
            </Label>
          </div>
        </div>

        <Separator />

        <!-- Daftar Opsi -->
        <div class="space-y-2.5">
          <div class="flex items-center justify-between">
            <div>
              <h4 class="text-xs font-semibold text-foreground">Daftar Pilihan Opsi</h4>
              <p class="text-[11px] text-muted-foreground">
                Klik ikon bintang untuk menjadikan opsi terpilih otomatis (default).
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" class="h-7 text-xs gap-1" @click="addOptionRow">
              <Plus class="w-3.5 h-3.5" />
              Tambah Opsi
            </Button>
          </div>

          <div class="space-y-2">
            <div
              v-for="(opt, idx) in options"
              :key="idx"
              class="flex items-center gap-2 rounded-xl border bg-card p-2"
            >
              <button
                type="button"
                class="p-1.5 rounded-lg transition shrink-0"
                :class="
                  opt.is_default
                    ? 'text-amber-500 bg-amber-500/10'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                "
                title="Jadikan pilihan default"
                @click="toggleDefaultOption(idx)"
              >
                <Star class="w-3.5 h-3.5" :class="opt.is_default ? 'fill-current' : ''" />
              </button>
              <Input
                v-model="opt.name"
                placeholder="Nama opsi (misal: Less Sugar, Oat Milk)"
                class="h-8 flex-1 text-xs"
              />
              <div class="relative w-32 shrink-0">
                <span class="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">+Rp</span>
                <Input
                  v-model.number="opt.price_adjustment"
                  type="number"
                  min="0"
                  step="500"
                  class="h-8 pl-9 text-xs tabular-nums text-right"
                  placeholder="0"
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                class="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                :disabled="options.length <= 1"
                @click="removeOptionRow(idx)"
              >
                <Trash2 class="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      <DialogFooter class="mx-0 mb-0 px-5 py-3.5 border-t bg-muted/30 shrink-0 flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" :disabled="submitting" @click="emit('update:open', false)">
          Batal
        </Button>
        <Button type="button" size="sm" :disabled="submitting" @click="handleSubmit">
          {{ submitting ? 'Menyimpan...' : isEdit ? 'Simpan Perubahan' : 'Buat Grup Modifier' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
