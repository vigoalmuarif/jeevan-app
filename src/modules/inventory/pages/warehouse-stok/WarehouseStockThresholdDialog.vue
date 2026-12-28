<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Delete03Icon, PreferenceHorizontalIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@/components/ui/number-field'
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

const minQuantity = ref<number | undefined>(0)
const maxQuantity = ref<number | undefined>(0)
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

  const minVal = Number(minQuantity.value ?? 0)
  const maxVal = Number(maxQuantity.value ?? 0)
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
    <DialogContent class="flex max-h-[88dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-md">
      <DialogHeader class="shrink-0 border-b bg-muted/20 px-6 py-4 pr-12">
        <div class="flex items-center gap-3">
          <div class="flex size-9 shrink-0 items-center justify-center rounded-lg border border-primary/15 bg-primary/10 text-primary">
            <HugeiconsIcon :icon="PreferenceHorizontalIcon" class="size-4" aria-hidden="true" />
          </div>
          <div class="flex flex-col gap-0.5 text-left">
            <DialogTitle class="text-base font-semibold leading-tight">
              Atur Batas Stok (Min / Max)
            </DialogTitle>
            <DialogDescription v-if="stockItem" class="text-xs tabular-nums">
              {{ stockItem.product_name }}
              <span v-if="stockItem.variant_name">· {{ stockItem.variant_name }}</span>
              ({{ stockItem.sku }}) · {{ stockItem.warehouse_name }}
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <form class="flex min-h-0 flex-1 flex-col overflow-hidden" @submit.prevent="handleSubmit">
        <div class="flex flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">
          <FieldGroup>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel for="threshold-min" required>Min Stok ({{ baseUnit }})</FieldLabel>
                <NumberField
                  id="threshold-min"
                  :model-value="minQuantity"
                  :min="0"
                  :step="1"
                  :step-snapping="false"
                  :format-options="{ maximumFractionDigits: 4 }"
                  locale="id-ID"
                  class="w-full"
                  @update:model-value="(val) => { minQuantity = val === undefined || Number.isNaN(val) ? undefined : val }"
                >
                  <NumberFieldContent class="bg-background">
                    <NumberFieldDecrement />
                    <NumberFieldInput placeholder="0" class="h-9 text-sm font-medium tabular-nums" />
                    <NumberFieldIncrement />
                  </NumberFieldContent>
                </NumberField>
              </Field>

              <Field>
                <FieldLabel for="threshold-max" required>Max Stok ({{ baseUnit }})</FieldLabel>
                <NumberField
                  id="threshold-max"
                  :model-value="maxQuantity"
                  :min="0"
                  :step="1"
                  :step-snapping="false"
                  :format-options="{ maximumFractionDigits: 4 }"
                  locale="id-ID"
                  class="w-full"
                  @update:model-value="(val) => { maxQuantity = val === undefined || Number.isNaN(val) ? undefined : val }"
                >
                  <NumberFieldContent class="bg-background">
                    <NumberFieldDecrement />
                    <NumberFieldInput placeholder="0" class="h-9 text-sm font-medium tabular-nums" />
                    <NumberFieldIncrement />
                  </NumberFieldContent>
                </NumberField>
              </Field>
            </div>
          </FieldGroup>

          <p class="text-xs leading-relaxed text-muted-foreground">
            Titik pesan ulang (<strong>Min</strong>) memicu status <em>Menipis</em> dan rekomendasi pengadaan otomatis. Target (<strong>Max</strong>) menentukan batas <em>Overstock</em> dan jumlah saran pesan ulang.
          </p>

          <FieldError v-if="errorMessage">{{ errorMessage }}</FieldError>
        </div>

        <div class="flex shrink-0 items-center justify-between gap-3 border-t bg-muted/25 px-6 py-3.5">
          <Button
            v-if="stockItem?.threshold_id"
            type="button"
            variant="ghost"
            size="sm"
            class="h-8 gap-1.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
            :disabled="deleting || saving"
            @click="handleDelete"
          >
            <HugeiconsIcon :icon="Delete03Icon" class="size-3.5" aria-hidden="true" />
            <span>Hapus Aturan</span>
          </Button>
          <div v-else />
          <div class="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" class="h-8 px-4" :disabled="saving || deleting" @click="open = false">
              Batal
            </Button>
            <Button type="submit" size="sm" class="h-8 px-4" :disabled="saving || deleting">
              {{ saving ? 'Menyimpan...' : 'Simpan' }}
            </Button>
          </div>
        </div>
      </form>
    </DialogContent>
  </Dialog>
</template>
