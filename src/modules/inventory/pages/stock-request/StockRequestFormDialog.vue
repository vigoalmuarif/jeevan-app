<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import {
  Add01Icon,
  Delete03Icon,
  SparklesIcon,
  Store01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import ComboboxSelect from '@/components/ui/combobox/ComboboxSelect.vue'
import { DatePicker } from '@/components/ui/date-picker'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@/components/ui/number-field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import ServerComboBox from '@/components/server-combobox/ServerComboBox.vue'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import type { ComboboxFetcher } from '@/core/composables/useComboBox'
import { normalizeError } from '@/lib/errors'
import { toast } from 'vue-sonner'
import { stockRequestService } from '../../services/stock-request.service'
import type {
  StockRequest,
  StockRequestOptions,
  StockRequestPayload,
  StockRequestProductOption,
} from '../../types/stock-request.types'

const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  selectedRequest?: { id: number } | null
  options: StockRequestOptions
}>()
const emit = defineEmits<{ saved: [request: StockRequest] }>()

type DraftItem = {
  selection: string
  product_variant_id: number | null
  unit_id: number | null
  unit_quantity: number | undefined
  notes: string
  current_stock?: number
  source_stock?: number | null
}

type Draft = {
  branch_id: string
  destination_warehouse_id: string
  source_warehouse_id: string
  request_date: string
  expected_date: string | null
  notes: string
  items: DraftItem[]
}

const emptyItem = (): DraftItem => ({
  selection: '',
  product_variant_id: null,
  unit_id: null,
  unit_quantity: undefined,
  notes: '',
})

const initialDraft = (): Draft => ({
  branch_id: '',
  destination_warehouse_id: '',
  source_warehouse_id: '',
  request_date: new Date().toISOString().slice(0, 10),
  expected_date: null,
  notes: '',
  items: [emptyItem()],
})

const form = reactive<Draft>(initialDraft())
const selectedProductOptions = reactive<Record<string, StockRequestProductOption>>({})
const loading = ref(false)
const loadingFetch = ref(false)
const loadingSuggestions = ref(false)
const errors = ref<Record<string, string>>({})
const generalError = ref<string>('')

const numberFormat = new Intl.NumberFormat('id-ID')
const isEdit = computed(() => !!props.selectedRequest?.id)

const branchOptions = computed(() =>
  (props.options?.branches ?? []).map(b => ({
    label: `${b.name}${b.code ? ` (${b.code})` : ''}`,
    value: String(b.id),
  })),
)

const destinationWarehouseOptions = computed(() => {
  const list = props.options?.warehouses ?? []
  const filtered = !form.branch_id
    ? list
    : (() => {
        const bId = Number(form.branch_id)
        const connectedIds = new Set(
          (props.options?.branch_warehouses ?? [])
            .filter(bw => Number(bw.branch_id) === bId)
            .map(bw => Number(bw.warehouse_id)),
        )
        return list.filter(w => connectedIds.has(Number(w.id)))
      })()

  return filtered.map(w => ({
    label: `${w.name}${w.role_label ? ` — ${w.role_label}` : ''}`,
    value: String(w.id),
  }))
})

const sourceWarehousePool = computed(() =>
  props.options?.source_warehouses?.length ? props.options.source_warehouses : (props.options?.warehouses ?? []),
)

const sourceWarehouseOptions = computed(() => [
  { label: 'Pusat / Ditentukan Nanti', value: '' },
  ...sourceWarehousePool.value
    .filter(w => String(w.id) !== form.destination_warehouse_id)
    .map(w => ({
      label: `${w.name}${w.role_label ? ` — ${w.role_label}` : ''}`,
      value: String(w.id),
    })),
])

const isWarehouseBranchMismatch = computed(() => {
  if (!form.destination_warehouse_id || !form.branch_id || !props.options.branch_warehouses?.length) {
    return false
  }
  const wId = Number(form.destination_warehouse_id)
  const bId = Number(form.branch_id)
  return !props.options.branch_warehouses.some(
    bw => Number(bw.warehouse_id) === wId && Number(bw.branch_id) === bId,
  )
})

// Smart default: saat cabang dipilih pada pembuatan Permintaan Stok ke Pusat / Gudang lain,
// prioritaskan Gudang Cabang (!is_primary) sebagai titik penerima default,
// lalu fallback ke Stok Outlet (POS) jika cabang hanya memiliki 1 lokasi.
watch(
  () => form.branch_id,
  (newBranchId) => {
    if (!newBranchId || isEdit.value || loadingFetch.value) return
    const bId = Number(newBranchId)
    const links = props.options.branch_warehouses?.filter(bw => Number(bw.branch_id) === bId) ?? []
    const backroomLink = links.find(bw => !bw.is_primary)
    const primaryLink = links.find(bw => bw.is_primary)
    const chosen = backroomLink ?? primaryLink ?? links[0]
    form.destination_warehouse_id = chosen ? String(chosen.warehouse_id) : ''
  },
)

function getProductUnitsFetcher(item: DraftItem): ComboboxFetcher {
  return (search, params, requestOptions) => {
    return stockRequestService.searchProductOptions(
      search,
      {
        ...params,
        branch_id: form.branch_id ? Number(form.branch_id) : undefined,
        destination_warehouse_id: form.destination_warehouse_id ? Number(form.destination_warehouse_id) : undefined,
        source_warehouse_id: form.source_warehouse_id ? Number(form.source_warehouse_id) : undefined,
        exclude_variant_ids: selectedProductIds(item),
      },
      requestOptions,
    )
  }
}

function findOption(selection: string | null) {
  return selection ? selectedProductOptions[selection] : undefined
}

function getUnits(selection: string | null) {
  const opt = findOption(selection)
  return opt ? opt.units : []
}

function selectedConversionRate(item: DraftItem): number {
  const units = getUnits(item.selection)
  const found = units.find(u => Number(u.unit_id) === Number(item.unit_id))
  return found?.conversion_rate && found.conversion_rate > 0 ? found.conversion_rate : 1
}

function isExceedingSourceStock(item: DraftItem): boolean {
  if (!form.source_warehouse_id || !item.selection) return false
  const opt = findOption(item.selection)
  if (!opt || opt.source_stock === null || opt.source_stock <= 0) return false
  const requestedBase = Number(item.unit_quantity || 0) * selectedConversionRate(item)
  return requestedBase > opt.source_stock
}

function selectedProductIds(currentItem: DraftItem) {
  return form.items
    .filter(item => item !== currentItem && item.product_variant_id)
    .map(item => item.product_variant_id as number)
}

function setSelectedOption(item: DraftItem, option: StockRequestProductOption | null) {
  if (!option) {
    item.selection = ''
    item.product_variant_id = null
    item.unit_id = null
    item.current_stock = 0
    item.source_stock = null
    return
  }
  item.selection = String(option.product_variant_id)
  selectedProductOptions[item.selection] = option
  item.product_variant_id = option.product_variant_id
  item.current_stock = option.destination_stock ?? 0
  item.source_stock = option.source_stock ?? null

  const baseUnit = option.units.find(u => u.is_base) ?? option.units[0]
  item.unit_id = baseUnit?.unit_id ?? null
  if (item.unit_quantity === undefined || item.unit_quantity <= 0) {
    item.unit_quantity = 1
  }
}

function addItem() {
  form.items.push(emptyItem())
}

function removeItem(index: number) {
  if (form.items.length <= 1) return
  form.items.splice(index, 1)
}

const selectedDestinationWarehouseName = computed(() =>
  props.options?.warehouses?.find(w => String(w.id) === form.destination_warehouse_id)?.name,
)

const selectedSourceWarehouseName = computed(() =>
  sourceWarehousePool.value.find(w => String(w.id) === form.source_warehouse_id)?.name,
)

const hasOutOfStockWarning = computed(() => {
  if (!form.source_warehouse_id) return false
  return form.items.some((item) => {
    if (!item.selection) return false
    const opt = findOption(item.selection)
    if (!opt) return false
    return (
      opt.is_assigned_to_source === false
      || (opt.source_stock !== null && opt.source_stock <= 0)
      || isExceedingSourceStock(item)
    )
  })
})

async function loadLowStockSuggestions() {
  if (!form.destination_warehouse_id) {
    toast.error('Pilih gudang tujuan terlebih dahulu.')
    return
  }

  loadingSuggestions.value = true
  try {
    const suggestions = await stockRequestService.getLowStockSuggestions(
      Number(form.destination_warehouse_id),
      form.branch_id ? Number(form.branch_id) : null,
    )

    if (!suggestions || suggestions.length === 0) {
      toast.info('Semua produk di gudang ini masih mencukupi atau sudah memiliki permintaan / kiriman aktif.')
      return
    }

    const existing = form.items.filter(i => i.product_variant_id !== null)
    let addedCount = 0

    for (const sug of suggestions) {
      if (existing.some(e => e.product_variant_id === sug.product_variant_id)) {
        continue
      }

      const selKey = String(sug.product_variant_id)
      selectedProductOptions[selKey] = {
        selection: selKey,
        product_variant_id: sug.product_variant_id,
        product_id: 0,
        product_name: sug.product_name,
        variant_name: sug.variant_name,
        sku: sug.sku,
        destination_stock: sug.current_stock,
        source_stock: null,
        label: `${sug.product_name}${sug.variant_name ? ` / ${sug.variant_name}` : ''} · SKU ${sug.sku}`,
        units: [
          {
            unit_id: sug.unit_id ?? 1,
            unit_name: sug.unit_name || 'Pcs',
            unit_code: sug.unit_code || 'PCS',
            conversion_rate: sug.conversion_rate || 1,
            is_base: true,
            unit_cost: null,
          },
        ],
      }

      const pipelineParts: string[] = []
      if ((sug.in_transit_quantity ?? 0) > 0) pipelineParts.push(`kirim: ${sug.in_transit_quantity}`)
      if ((sug.on_order_quantity ?? 0) > 0) pipelineParts.push(`PO: ${sug.on_order_quantity}`)
      if ((sug.open_request_quantity ?? 0) > 0) pipelineParts.push(`req: ${sug.open_request_quantity}`)
      const extra = pipelineParts.length ? `; dalam proses [${pipelineParts.join(', ')}]` : ''

      existing.push({
        selection: selKey,
        product_variant_id: sug.product_variant_id,
        unit_id: sug.unit_id,
        unit_quantity: sug.suggested_quantity,
        notes: `Stok menipis (sisa: ${sug.current_stock}, min: ${sug.min_quantity}${extra})`,
        current_stock: sug.current_stock,
        source_stock: null,
      })
      addedCount++
    }

    form.items = existing.length > 0 ? existing : [emptyItem()]
    toast.success(
      addedCount > 0
        ? `Berhasil memuat ${addedCount} produk di bawah batas aman.`
        : 'Seluruh item rekomendasi sudah ada di daftar baris.',
    )
  } catch (err) {
    toast.error(normalizeError(err).message || 'Gagal memuat saran stok menipis.')
  } finally {
    loadingSuggestions.value = false
  }
}

async function fetchRequest() {
  if (!props.selectedRequest?.id) return
  loadingFetch.value = true
  try {
    const req = await stockRequestService.show(props.selectedRequest.id)
    form.branch_id = String(req.branch_id)
    form.destination_warehouse_id = String(req.destination_warehouse_id)
    form.source_warehouse_id = req.source_warehouse_id ? String(req.source_warehouse_id) : ''
    form.request_date = req.request_date.slice(0, 10)
    form.expected_date = req.expected_date ? req.expected_date.slice(0, 10) : null
    form.notes = req.notes ?? ''

    form.items = req.items.map((it) => {
      const selKey = String(it.product_variant_id)
      const hydratedUnits = it.available_units && it.available_units.length > 0
        ? it.available_units
        : [
            {
              unit_id: it.unit_id,
              unit_name: it.unit_name ?? '',
              unit_code: it.unit_code ?? '',
              conversion_rate: it.conversion_rate ?? 1,
              is_base: true,
              unit_cost: null,
            },
          ]

      selectedProductOptions[selKey] = {
        selection: selKey,
        product_variant_id: it.product_variant_id,
        product_id: it.product_id ?? 0,
        product_name: it.product_name ?? '',
        product_type: it.product_type,
        variant_name: it.variant_name ?? null,
        sku: it.sku ?? '',
        destination_stock: 0,
        source_stock: null,
        label: `${it.product_name ?? ''}${it.variant_name ? ` / ${it.variant_name}` : ''} · SKU ${it.sku ?? ''}`,
        units: hydratedUnits,
      }

      return {
        selection: selKey,
        product_variant_id: it.product_variant_id,
        unit_id: it.unit_id,
        unit_quantity: Number(it.unit_quantity),
        notes: it.notes ?? '',
      }
    })
  } catch (err) {
    toast.error(normalizeError(err).message || 'Gagal mengambil data permohonan.')
    open.value = false
  } finally {
    loadingFetch.value = false
  }
}

watch(
  open,
  (isOpen) => {
    if (isOpen) {
      generalError.value = ''
      errors.value = {}
      Object.assign(form, initialDraft())
      if (props.selectedRequest?.id) {
        void fetchRequest()
      } else if (props.options.branches?.length === 1 && props.options.branches[0]) {
        form.branch_id = String(props.options.branches[0].id)
      }
    }
  },
  { immediate: true },
)

async function submit() {
  if (isWarehouseBranchMismatch.value) {
    generalError.value = 'Gudang tujuan dan cabang peminta tidak terhubung di sistem.'
    toast.error(generalError.value)
    return
  }

  loading.value = true
  errors.value = {}
  generalError.value = ''

  const payload: StockRequestPayload = {
    branch_id: Number(form.branch_id),
    destination_warehouse_id: Number(form.destination_warehouse_id),
    source_warehouse_id: form.source_warehouse_id ? Number(form.source_warehouse_id) : null,
    request_date: form.request_date,
    expected_date: form.expected_date || null,
    notes: form.notes || null,
    items: form.items
      .filter(i => i.product_variant_id && i.unit_id && Number(i.unit_quantity) > 0)
      .map(i => ({
        product_variant_id: Number(i.product_variant_id),
        unit_id: Number(i.unit_id),
        unit_quantity: Number(i.unit_quantity),
        notes: i.notes || null,
      })),
  }

  try {
    const res = isEdit.value && props.selectedRequest?.id
      ? await stockRequestService.update(props.selectedRequest.id, payload)
      : await stockRequestService.store(payload)

    toast.success(
      isEdit.value
        ? `Draft permohonan ${res.document_number} berhasil diperbarui.`
        : `Permintaan stok ${res.document_number} berhasil dibuat.`,
    )
    emit('saved', res)
    open.value = false
  } catch (err) {
    const parsed = normalizeError(err)
    if (parsed.errors) {
      errors.value = parsed.errors
    }
    generalError.value = parsed.message || 'Gagal menyimpan permohonan stok.'
    toast.error(generalError.value)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      class="flex h-[92dvh] max-h-[96dvh] w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] flex-col gap-0 overflow-hidden p-0 sm:w-[calc(100vw-2rem)] sm:max-w-6xl"
    >
      <DialogHeader class="shrink-0 border-b px-6 py-4 pr-12">
        <div class="flex items-center gap-3">
          <div class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <HugeiconsIcon :icon="Store01Icon" class="size-5" />
          </div>
          <div class="min-w-0 flex flex-col gap-0.5">
            <DialogTitle class="text-lg font-semibold text-foreground">
              {{ isEdit ? 'Ubah Draft Permintaan Stok' : 'Buat Permintaan Stok' }}
            </DialogTitle>
            <DialogDescription class="text-xs text-muted-foreground">
              Ajukan permintaan pasokan stok untuk Gudang Cabang atau Outlet ke Gudang Pusat / cabang penyedia.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <div v-if="loadingFetch" class="flex flex-1 items-center justify-center py-12">
        <Spinner class="size-8 text-primary" />
      </div>

      <form
        v-else
        class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
        @submit.prevent="submit"
      >
        <div class="min-h-0 flex-1 space-y-5 overflow-y-auto overflow-x-hidden px-6 py-5">
          <Alert v-if="generalError" variant="destructive">
            <AlertTitle>Terjadi Kesalahan</AlertTitle>
            <AlertDescription>{{ generalError }}</AlertDescription>
          </Alert>

          <Alert v-if="isWarehouseBranchMismatch" variant="destructive">
            <AlertTitle>Relasi Cabang &amp; Gudang Tidak Valid</AlertTitle>
            <AlertDescription>
              Gudang tujuan yang dipilih tidak terhubung dengan cabang peminta.
            </AlertDescription>
          </Alert>

          <!-- Informasi Permintaan -->
          <section class="rounded-xl border border-border/70 bg-card p-4 sm:p-5">
            <div class="mb-4 border-b pb-3">
              <h3 class="text-sm font-semibold text-foreground">Informasi Permintaan</h3>
              <p class="text-xs text-muted-foreground">
                Tentukan cabang peminta, gudang tujuan, gudang penyedia (opsional), dan tanggal kebutuhan.
              </p>
            </div>
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <Field :data-invalid="!!errors.branch_id">
                <FieldLabel required>Cabang Peminta</FieldLabel>
                <ComboboxSelect
                  v-model="form.branch_id"
                  :options="branchOptions"
                  class="w-full"
                  placeholder="Pilih cabang..."
                />
                <FieldError v-if="errors.branch_id">{{ errors.branch_id }}</FieldError>
              </Field>

              <Field :data-invalid="!!errors.destination_warehouse_id">
                <FieldLabel required>Gudang Tujuan</FieldLabel>
                <ComboboxSelect
                  v-model="form.destination_warehouse_id"
                  :options="destinationWarehouseOptions"
                  class="w-full"
                  placeholder="Pilih gudang tujuan..."
                />
                <FieldError v-if="errors.destination_warehouse_id">{{ errors.destination_warehouse_id }}</FieldError>
              </Field>

              <Field :data-invalid="!!errors.source_warehouse_id">
                <FieldLabel>Gudang Penyedia (Opsional)</FieldLabel>
                <ComboboxSelect
                  v-model="form.source_warehouse_id"
                  :options="sourceWarehouseOptions"
                  class="w-full"
                  placeholder="Pusat / ditentukan nanti"
                />
                <FieldError v-if="errors.source_warehouse_id">{{ errors.source_warehouse_id }}</FieldError>
              </Field>

              <Field :data-invalid="!!errors.request_date">
                <FieldLabel required>Tanggal Permintaan</FieldLabel>
                <DatePicker
                  :model-value="form.request_date"
                  class="h-9 w-full text-xs"
                  @update:model-value="v => form.request_date = v || new Date().toISOString().slice(0, 10)"
                />
                <FieldError v-if="errors.request_date">{{ errors.request_date }}</FieldError>
              </Field>

              <Field :data-invalid="!!errors.expected_date">
                <FieldLabel>Target Butuh</FieldLabel>
                <DatePicker
                  v-model="form.expected_date"
                  clearable
                  :min-date="form.request_date"
                  placeholder="Opsional"
                  class="h-9 w-full text-xs"
                />
                <FieldError v-if="errors.expected_date">{{ errors.expected_date }}</FieldError>
              </Field>
            </div>
          </section>

          <!-- Tabel Barang -->
          <section class="overflow-hidden rounded-xl border border-border/70 bg-card">
            <header class="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/30 px-4 py-3">
              <div>
                <h3 class="text-sm font-semibold text-foreground">Daftar Barang Diminta</h3>
                <p class="text-xs text-muted-foreground">
                  Mendukung produk jadi, bahan baku, dan bahan setengah jadi dengan pilihan multi-satuan.
                </p>
              </div>
              <div class="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  class="h-8 gap-1.5 text-xs"
                  :disabled="!form.destination_warehouse_id || loadingSuggestions"
                  @click="loadLowStockSuggestions"
                >
                  <Spinner v-if="loadingSuggestions" class="size-3.5" />
                  <HugeiconsIcon v-else :icon="SparklesIcon" class="size-3.5 text-amber-600" />
                  Muat Stok Menipis
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  class="h-8 gap-1.5 text-xs"
                  :disabled="!form.destination_warehouse_id"
                  @click="addItem"
                >
                  <HugeiconsIcon :icon="Add01Icon" class="size-3.5" />
                  Tambah Baris
                </Button>
              </div>
            </header>

            <div class="w-full overflow-x-auto">
              <table class="w-full min-w-[940px] table-fixed text-left text-xs">
                <colgroup>
                  <col class="w-[44px]" />
                  <col class="w-[360px]" />
                  <col class="w-[165px]" />
                  <col class="w-[155px]" />
                  <col class="w-auto" />
                  <col class="w-[48px]" />
                </colgroup>
                <thead class="border-b bg-muted/40 font-medium text-muted-foreground">
                  <tr>
                    <th class="px-3 py-2.5 text-center">No</th>
                    <th class="w-[360px] px-3 py-2.5">Produk / Varian</th>
                    <th class="px-3 py-2.5">Satuan</th>
                    <th class="px-3 py-2.5 text-right">Jumlah</th>
                    <th class="px-3 py-2.5">Catatan Item</th>
                    <th class="px-3 py-2.5 text-center"></th>
                  </tr>
                </thead>
                <tbody class="divide-y">
                  <tr
                    v-for="(item, idx) in form.items"
                    :key="idx"
                    class="align-top hover:bg-muted/10"
                  >
                    <td class="px-3 py-3 text-center text-muted-foreground tabular-nums">{{ idx + 1 }}</td>
                    <td class="w-[360px] max-w-[360px] px-3 py-2.5">
                      <ServerComboBox
                        :key="`combobox-${idx}-${form.branch_id || 'all'}-${form.destination_warehouse_id || 'all'}-${form.source_warehouse_id || 'all'}-${selectedProductIds(item).join(',')}`"
                        v-model="item.selection"
                        :fetcher="getProductUnitsFetcher(item)"
                        value-key="selection"
                        label-key="label"
                        :exclude-values="selectedProductIds(item)"
                        :initial-option="findOption(item.selection)"
                        :disabled="!form.destination_warehouse_id"
                        class="w-full max-w-full min-w-0"
                        :placeholder="!form.destination_warehouse_id ? 'Pilih gudang tujuan dahulu...' : 'Cari nama, SKU, atau barcode...'"
                        search-placeholder="Ketik nama produk, SKU, atau barcode..."
                        :aria-invalid="!!errors[`items.${idx}.product_variant_id`]"
                        @select="(opt) => setSelectedOption(item, opt as StockRequestProductOption)"
                      />
                      <div
                        v-if="item.selection && findOption(item.selection)"
                        class="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground"
                      >
                        <span class="inline-flex items-center gap-1 rounded border bg-muted/40 px-1.5 py-0.5 tabular-nums">
                          Stok Tujuan:
                          <strong class="text-foreground">
                            {{ numberFormat.format(findOption(item.selection)?.destination_stock ?? 0) }}
                          </strong>
                        </span>

                        <template v-if="form.source_warehouse_id">
                          <span
                            v-if="findOption(item.selection)?.is_assigned_to_source === false"
                            class="inline-flex items-center rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 font-medium text-amber-700 dark:text-amber-400"
                          >
                            Belum tercatat di Gudang Penyedia
                          </span>
                          <span
                            v-else-if="findOption(item.selection)?.source_stock !== null && findOption(item.selection)?.source_stock! <= 0"
                            class="inline-flex items-center rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 font-medium text-amber-700 dark:text-amber-400"
                          >
                            Stok Penyedia Kosong (0)
                          </span>
                          <span
                            v-else-if="findOption(item.selection)?.source_stock !== null"
                            class="inline-flex items-center gap-1 rounded border bg-muted/40 px-1.5 py-0.5 tabular-nums"
                          >
                            Stok Penyedia:
                            <strong class="text-foreground">
                              {{ numberFormat.format(findOption(item.selection)?.source_stock ?? 0) }}
                            </strong>
                          </span>

                          <span
                            v-if="isExceedingSourceStock(item)"
                            class="inline-flex items-center rounded border border-blue-500/30 bg-blue-500/10 px-1.5 py-0.5 text-blue-700 dark:text-blue-300"
                          >
                            Melebihi stok penyedia (dapat dieskalasi ke PR)
                          </span>
                        </template>
                      </div>
                      <p v-if="errors[`items.${idx}.product_variant_id`]" class="mt-1 text-xs text-destructive">
                        {{ errors[`items.${idx}.product_variant_id`] }}
                      </p>
                    </td>

                    <td class="px-3 py-2.5">
                      <Select
                        :model-value="item.unit_id ? String(item.unit_id) : ''"
                        :disabled="!item.selection"
                        @update:model-value="(val) => { item.unit_id = val ? Number(val) : null }"
                      >
                        <SelectTrigger class="h-9 w-full text-xs">
                          <SelectValue placeholder="Pilih satuan" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem
                            v-for="u in getUnits(item.selection)"
                            :key="u.unit_id"
                            :value="String(u.unit_id)"
                          >
                            {{ u.unit_code }} ({{ u.unit_name }})
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      <p
                        v-if="selectedConversionRate(item) !== 1"
                        class="mt-1 text-[11px] text-muted-foreground tabular-nums"
                      >
                        1 {{ getUnits(item.selection).find(u => Number(u.unit_id) === Number(item.unit_id))?.unit_code }}
                        = {{ numberFormat.format(selectedConversionRate(item)) }} satuan dasar
                      </p>
                    </td>

                    <td class="px-3 py-2.5">
                      <NumberField
                        :model-value="item.unit_quantity"
                        :min="0.0001"
                        :step="1"
                        :step-snapping="false"
                        :format-options="{ maximumFractionDigits: 4 }"
                        locale="id-ID"
                        :disabled="!item.selection"
                        class="w-full"
                        @update:model-value="(val) => { item.unit_quantity = val === undefined || Number.isNaN(val) ? undefined : val }"
                      >
                        <NumberFieldContent class="bg-background">
                          <NumberFieldDecrement />
                          <NumberFieldInput placeholder="0" class="h-9 text-xs font-medium tabular-nums" />
                          <NumberFieldIncrement />
                        </NumberFieldContent>
                      </NumberField>
                      <p v-if="errors[`items.${idx}.unit_quantity`]" class="mt-1 text-xs text-destructive">
                        {{ errors[`items.${idx}.unit_quantity`] }}
                      </p>
                    </td>

                    <td class="px-3 py-2.5">
                      <Input
                        v-model="item.notes"
                        placeholder="Catatan item..."
                        class="h-9 w-full text-xs"
                      />
                    </td>

                    <td class="px-3 py-2.5 text-center">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        class="size-8 text-destructive hover:bg-destructive/10"
                        :disabled="form.items.length <= 1"
                        @click="removeItem(idx)"
                      >
                        <HugeiconsIcon :icon="Delete03Icon" class="size-4" />
                      </Button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div v-if="errors.items" class="border-t bg-destructive/5 px-4 py-2.5 text-xs font-medium text-destructive">
              {{ errors.items }}
            </div>
          </section>

          <!-- Catatan -->
          <section class="rounded-xl border border-border/70 bg-card p-4 sm:p-5">
            <div class="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <Field class="lg:col-span-2" :data-invalid="!!errors.notes">
                <FieldLabel>Catatan / Justifikasi Permintaan</FieldLabel>
                <Textarea
                  v-model="form.notes"
                  placeholder="Contoh: Pasokan mingguan Gudang Cabang atau pengisian stok dari Gudang Pusat..."
                  rows="3"
                  class="resize-none text-xs"
                />
                <FieldError v-if="errors.notes">{{ errors.notes }}</FieldError>
              </Field>

              <div class="flex flex-col justify-between gap-2 rounded-lg border bg-muted/20 p-3.5 text-xs">
                <div class="font-semibold text-foreground">Ringkasan Dokumen</div>
                <div class="space-y-1.5 text-muted-foreground">
                  <div class="flex justify-between gap-2">
                    <span>Total Barang</span>
                    <strong class="text-foreground tabular-nums">{{ form.items.filter(i => i.product_variant_id).length }} varian</strong>
                  </div>
                  <div class="flex justify-between gap-2">
                    <span>Gudang Tujuan</span>
                    <strong class="truncate text-foreground">{{ selectedDestinationWarehouseName || '-' }}</strong>
                  </div>
                  <div class="flex justify-between gap-2">
                    <span>Gudang Penyedia</span>
                    <strong class="truncate text-foreground">{{ selectedSourceWarehouseName || 'Ditentukan Nanti' }}</strong>
                  </div>
                </div>
                <div
                  v-if="hasOutOfStockWarning"
                  class="rounded border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-700 dark:text-amber-300"
                >
                  Sebagian barang tidak mencukupi di gudang penyedia; sisa dapat dialihkan ke Purchase Request setelah disetujui.
                </div>
              </div>
            </div>
          </section>
        </div>

        <DialogFooter class="mx-0 mb-0 flex shrink-0 items-center justify-between border-t bg-muted/20 px-6 py-4">
          <div class="hidden text-xs text-muted-foreground tabular-nums sm:block">
            Total baris aktif: <strong class="text-foreground">{{ form.items.filter(i => i.product_variant_id).length }}</strong>
          </div>
          <div class="flex items-center gap-2">
            <Button type="button" variant="outline" :disabled="loading" @click="open = false">
              Batal
            </Button>
            <Button type="submit" :disabled="loading || loadingFetch">
              <Spinner v-if="loading" class="mr-2 size-4" />
              {{ isEdit ? 'Perbarui Draft' : 'Simpan Draft' }}
            </Button>
          </div>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
