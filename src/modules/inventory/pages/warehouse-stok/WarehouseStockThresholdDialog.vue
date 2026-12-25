<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Trash2 } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { WarehouseStockListItem } from '@/core/types/warehouse-stock.types'
import { normalizeError } from '@/lib/errors'
import { toast } from 'vue-sonner'
import { warehouseStockService } from '../../services/warehouse-stock.service'

const open = defineModel<boolean>('open', { default: false })

const props = defineProps<{
  stockItem?: WarehouseStockListItem | null
}>()

const emit = defineEmits<{
  saved: []
}>()

const minQuantity = ref<number>(0)
const maxQuantity = ref<number>(0)
const saving = ref(false)
const deleting = ref(false)
const errorMessage = ref('')

const baseUnit = computed(() => props.stockItem?.base_unit_code || props.stockItem?.base_unit_name || 'unit')

watch(
  [open, () => props.stockItem],
  ([isOpen, item]) => {
    if (isOpen && item) {
      minQuantity.value = item.min_quantity ?? 0
      maxQuantity.value = item.max_quantity ?? Math.max(item.min_quantity ?? 0, 0)
      errorMessage.value = ''
    }
  },
  { immediate: true },
)

async function handleSubmit() {
  if (!props.stockItem) return

  const minVal = Number(minQuantity.value)
  const maxVal = Number(maxQuantity.value)
  if (Number.isNaN(minVal) || minVal < 0) {
    errorMessage.value = 'Batas minimum stok tidak boleh kurang dari 0.'
    return
  }
  if (Number.isNaN(maxVal) || maxVal < minVal) {
    errorMessage.value = 'Batas maksimum stok harus lebih besar atau sama dengan batas minimum.'
    return
  }

  saving.value = true
  errorMessage.value = ''
  try {
    await warehouseStockService.upsertThreshold({
      warehouse_id: props.stockItem.warehouse_id,
      product_variant_id: props.stockItem.product_variant_id,
      min_quantity: minVal,
      max_quantity: maxVal,
      is_active: true,
    })
    toast.success('Batas stok minimum & maksimum berhasil disimpan.')
    open.value = false
    emit('saved')
  } catch (error) {
    const normalized = normalizeError(error)
    errorMessage.value = normalized.message
    toast.error(normalized.message)
  } finally {
    saving.value = false
  }
}

async function handleDelete() {
  const thresholdId = props.stockItem?.threshold_id
  if (!thresholdId) return

  deleting.value = true
  errorMessage.value = ''
  try {
    await warehouseStockService.deleteThreshold(thresholdId)
    toast.success('Batas stok gudang dihapus.')
    open.value = false
    emit('saved')
  } catch (error) {
    const normalized = normalizeError(error)
    errorMessage.value = normalized.message
    toast.error(normalized.message)
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Atur Batas Stok (Min / Max)</DialogTitle>
        <DialogDescription v-if="stockItem" class="text-xs">
          {{ stockItem.product_name }}
          <span v-if="stockItem.variant_name">· {{ stockItem.variant_name }}</span>
          ({{ stockItem.sku }}) di <strong>{{ stockItem.warehouse_name }}</strong>
        </DialogDescription>
      </DialogHeader>

      <form class="space-y-4" @submit.prevent="handleSubmit">
        <div class="grid grid-cols-2 gap-3">
          <Field>
            <FieldLabel for="threshold-min">Min Stok ({{ baseUnit }})</FieldLabel>
            <Input
              id="threshold-min"
              v-model.number="minQuantity"
              type="number"
              min="0"
              step="any"
              required
            />
          </Field>
          <Field>
            <FieldLabel for="threshold-max">Max Stok ({{ baseUnit }})</FieldLabel>
            <Input
              id="threshold-max"
              v-model.number="maxQuantity"
              type="number"
              min="0"
              step="any"
              required
            />
          </Field>
        </div>

        <p class="text-xs text-muted-foreground leading-relaxed">
          Titik pesan ulang (<strong>Min</strong>) memicu status <em>Menipis</em> dan rekomendasi pengadaan otomatis. Target (<strong>Max</strong>) menentukan batas <em>Overstock</em> dan jumlah saran pesan ulang.
        </p>

        <FieldError v-if="errorMessage">{{ errorMessage }}</FieldError>

        <DialogFooter class="flex items-center justify-between gap-2 pt-2">
          <Button
            v-if="stockItem?.threshold_id"
            type="button"
            variant="ghost"
            size="sm"
            class="text-destructive hover:text-destructive gap-1.5"
            :disabled="deleting || saving"
            @click="handleDelete"
          >
            <Trash2 class="size-3.5" /> Hapus Aturan
          </Button>
          <div v-else />
          <div class="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" :disabled="saving || deleting" @click="open = false">
              Batal
            </Button>
            <Button type="submit" size="sm" :disabled="saving || deleting">
              {{ saving ? 'Menyimpan...' : 'Simpan' }}
            </Button>
          </div>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
