<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { Info, Plus, Trash2, X } from '@lucide/vue'
import ServerComboBox from '@/components/server-combobox/ServerComboBox.vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { DatePicker } from '@/components/ui/date-picker'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
import { normalizeError } from '@/lib/errors'
import { toast } from 'vue-sonner'
import { stockRequestService } from '../../services/stock-request.service'
import { stockTransferService } from '../../services/stock-transfer.service'
import type {
  ApprovedStockRequestOption,
  StockTransferItemUnitOption,
  StockTransferOptions,
  StockTransferProductOption,
} from '../../types/stock-transfer.types'

interface FormLine {
  uid: number
  stock_request_item_id?: number | null
  max_remaining_unit_quantity?: number | null
  product_variant_id: number | null
  product_label: string
  initial_option: StockTransferProductOption | null
  unit_id: number | null
  unit_quantity: number | undefined
  notes: string
  source_stock_quantity: number
  destination_stock_quantity: number | null
  available_units: StockTransferItemUnitOption[]
}

const props = defineProps<{
  open: boolean
  transferId?: number
  options: StockTransferOptions
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  saved: []
}>()

const loadingDetail = ref(false)
const saving = ref(false)
const linkedRequestNumber = ref<string | null>(null)
const approvedRequests = ref<ApprovedStockRequestOption[]>([])
const loadingRequests = ref(false)
const requestsError = ref('')
const selectedRequestId = ref<string>('')
const serverError = ref('')
const fieldErrors = ref<Record<string, string>>({})

let nextUid = 1

function todayIso(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const form = reactive({
  from_warehouse_id: '' as string,
  to_warehouse_id: '' as string,
  transfer_date: todayIso(),
  notes: '',
})

const lines = ref<FormLine[]>([])

const isEdit = computed(() => Boolean(props.transferId))
const isLockedForRequest = computed(() => isEdit.value && Boolean(linkedRequestNumber.value))
const selectedRequest = computed<ApprovedStockRequestOption | null>(
  () => approvedRequests.value.find(r => String(r.id) === selectedRequestId.value) ?? null,
)
const isPullFromRequest = computed(() => !isEdit.value && Boolean(selectedRequest.value))

const fromWarehouseChoices = computed(() => {
  const base = props.options.from_warehouses.length > 0
    ? props.options.from_warehouses
    : props.options.warehouses
  if (isPullFromRequest.value && form.to_warehouse_id) {
    return base.filter(w => String(w.id) !== form.to_warehouse_id)
  }
  return base
})

const selectedFromWarehouse = computed(
  () => fromWarehouseChoices.value.find(w => String(w.id) === form.from_warehouse_id) ?? null,
)

const requiresRequestForSelectedDc = computed(
  () =>
    !isEdit.value &&
    !isPullFromRequest.value &&
    Boolean(props.options.settings?.transfer_require_request_from_dc) &&
    selectedFromWarehouse.value?.type === 'distribution_center',
)

const toWarehouseChoices = computed(() => {
  const fromId = form.from_warehouse_id
  return props.options.warehouses.filter(w => String(w.id) !== fromId)
})

const productParams = computed(() => ({
  warehouse_id: form.from_warehouse_id ? Number(form.from_warehouse_id) : undefined,
  destination_warehouse_id: form.to_warehouse_id ? Number(form.to_warehouse_id) : undefined,
}))

const qtyFmt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })

function createEmptyLine(): FormLine {
  return {
    uid: nextUid++,
    product_variant_id: null,
    product_label: '',
    initial_option: null,
    unit_id: null,
    unit_quantity: 1,
    notes: '',
    source_stock_quantity: 0,
    destination_stock_quantity: null,
    available_units: [],
  }
}

function selectedVariantIdsExcluding(line: FormLine): number[] {
  return lines.value
    .filter(other => other.uid !== line.uid && other.product_variant_id !== null)
    .map(other => Number(other.product_variant_id))
}

function resetForm() {
  linkedRequestNumber.value = null
  selectedRequestId.value = ''
  requestsError.value = ''
  serverError.value = ''
  fieldErrors.value = {}
  form.from_warehouse_id = ''
  form.to_warehouse_id = ''
  form.transfer_date = todayIso()
  form.notes = ''
  lines.value = [createEmptyLine()]
}

async function loadApprovedRequests() {
  loadingRequests.value = true
  requestsError.value = ''
  try {
    approvedRequests.value = await stockTransferService.getApprovedRequests()
  } catch (err) {
    approvedRequests.value = []
    requestsError.value = normalizeError(err).message || 'Gagal memuat daftar Permintaan Stok.'
  } finally {
    loadingRequests.value = false
  }
}

async function refreshPulledSourceStocks(fromWarehouseId: number, requestId: number) {
  try {
    const list = await stockTransferService.getApprovedRequests({ from_warehouse_id: fromWarehouseId })
    const matched = list.find(r => r.id === requestId)
    if (!matched) return
    const stockByItemId = new Map(matched.items.map(it => [it.stock_request_item_id, it.source_stock_quantity ?? 0]))
    for (const line of lines.value) {
      if (line.stock_request_item_id && stockByItemId.has(line.stock_request_item_id)) {
        line.source_stock_quantity = Number(stockByItemId.get(line.stock_request_item_id) ?? 0)
      }
    }
  } catch {
    // Abaikan error refresh stok opsional
  }
}

function applyApprovedRequest(req: ApprovedStockRequestOption) {
  selectedRequestId.value = String(req.id)
  serverError.value = ''
  fieldErrors.value = {}
  form.to_warehouse_id = String(req.destination_warehouse_id)

  const eligibleFrom = (props.options.from_warehouses.length > 0
    ? props.options.from_warehouses
    : props.options.warehouses
  ).filter(w => w.id !== req.destination_warehouse_id)

  if (req.source_warehouse_id && eligibleFrom.some(w => w.id === req.source_warehouse_id)) {
    form.from_warehouse_id = String(req.source_warehouse_id)
  } else if (form.from_warehouse_id === String(req.destination_warehouse_id)) {
    form.from_warehouse_id = ''
  } else if (!form.from_warehouse_id && eligibleFrom.length === 1) {
    form.from_warehouse_id = String(eligibleFrom[0]!.id)
  }

  if (!form.notes.trim()) {
    form.notes = `Pengiriman sesuai permintaan ${req.document_number}`
  }

  lines.value = req.items.map((item) => {
    const variantSuffix = item.variant_name ? ` / ${item.variant_name}` : ''
    const skuSuffix = item.sku ? ` · ${item.sku}` : ''
    const label = `${item.product_name}${variantSuffix}${skuSuffix}`
    const unitOption: StockTransferItemUnitOption = {
      unit_id: item.unit_id,
      unit_name: item.unit_name,
      unit_code: item.unit_code,
      conversion_rate: item.conversion_rate,
      is_base: item.conversion_rate === 1,
      unit_cost: null,
    }
    return {
      uid: nextUid++,
      stock_request_item_id: item.stock_request_item_id,
      max_remaining_unit_quantity: item.remaining_unit_quantity,
      product_variant_id: item.product_variant_id,
      product_label: label,
      initial_option: null,
      unit_id: item.unit_id,
      unit_quantity: item.remaining_unit_quantity,
      notes: item.notes ?? '',
      source_stock_quantity: Number(item.source_stock_quantity ?? 0),
      destination_stock_quantity: null,
      available_units: [unitOption],
    }
  })

  if (form.from_warehouse_id) {
    void refreshPulledSourceStocks(Number(form.from_warehouse_id), req.id)
  }
}

function onSelectApprovedRequest(val: unknown) {
  const idStr = val ? String(val) : ''
  if (!idStr) {
    clearApprovedRequest()
    return
  }
  const req = approvedRequests.value.find(r => String(r.id) === idStr)
  if (req) {
    applyApprovedRequest(req)
  }
}

function clearApprovedRequest() {
  selectedRequestId.value = ''
  form.to_warehouse_id = ''
  form.notes = ''
  lines.value = [createEmptyLine()]
}

async function loadDetail(id: number) {
  loadingDetail.value = true
  serverError.value = ''
  fieldErrors.value = {}
  try {
    const detail = await stockTransferService.show(id)
    linkedRequestNumber.value = detail.stock_request_number ?? null
    form.from_warehouse_id = String(detail.from_warehouse_id)
    form.to_warehouse_id = String(detail.to_warehouse_id)
    form.transfer_date = detail.transfer_date ? detail.transfer_date.slice(0, 10) : todayIso()
    form.notes = detail.notes ?? ''

    lines.value = detail.items.map((item) => {
      const fallbackUnits: StockTransferItemUnitOption[] = item.available_units.length > 0
        ? item.available_units
        : [{
            unit_id: item.unit_id,
            unit_name: item.unit_name ?? '',
            unit_code: item.unit_code ?? '',
            conversion_rate: Number(item.conversion_rate || 1),
            is_base: Number(item.conversion_rate || 1) === 1,
            unit_cost: item.unit_cost,
          }]

      const variantSuffix = item.variant_name ? ` / ${item.variant_name}` : ''
      const skuSuffix = item.sku ? ` · ${item.sku}` : ''
      const label = `${item.product_name ?? 'Produk'}${variantSuffix}${skuSuffix}`

      return {
        uid: nextUid++,
        product_variant_id: item.product_variant_id,
        product_label: label,
        initial_option: {
          product_variant_id: item.product_variant_id,
          product_name: item.product_name ?? 'Produk',
          variant_name: item.variant_name ?? null,
          sku: item.sku ?? '',
          label,
          stock_quantity: Number(item.source_stock_quantity ?? 0),
          source_stock_quantity: Number(item.source_stock_quantity ?? 0),
          destination_stock_quantity: item.destination_stock_quantity ?? null,
          units: fallbackUnits,
        },
        unit_id: item.unit_id,
        unit_quantity: Number(item.unit_quantity),
        notes: item.notes ?? '',
        source_stock_quantity: Number(item.source_stock_quantity ?? 0),
        destination_stock_quantity: item.destination_stock_quantity ?? null,
        available_units: fallbackUnits,
      }
    })
  } catch (err) {
    toast.error(normalizeError(err).message || 'Gagal memuat detail transfer stok.')
    emit('update:open', false)
  } finally {
    loadingDetail.value = false
  }
}

watch(
  () => [props.open, props.transferId] as const,
  ([isOpen, id]) => {
    if (!isOpen) return
    if (id) {
      void loadDetail(id)
    } else {
      resetForm()
      void loadApprovedRequests()
    }
  },
  { immediate: true },
)

watch(
  () => form.from_warehouse_id,
  (newFrom, oldFrom) => {
    if (!props.open || loadingDetail.value || isLockedForRequest.value) return
    if (isPullFromRequest.value && selectedRequest.value) {
      if (newFrom && newFrom !== oldFrom) {
        void refreshPulledSourceStocks(Number(newFrom), selectedRequest.value.id)
      }
      return
    }
    if (oldFrom && newFrom !== oldFrom) {
      if (form.to_warehouse_id === newFrom) {
        form.to_warehouse_id = ''
      }
      lines.value = [createEmptyLine()]
    }
  },
)

function addLine() {
  lines.value.push(createEmptyLine())
}

function removeLine(idx: number) {
  if (lines.value.length <= 1) return
  lines.value.splice(idx, 1)
}

function onSelectProduct(line: FormLine, option: StockTransferProductOption | null) {
  if (!option) {
    line.product_variant_id = null
    line.product_label = ''
    line.initial_option = null
    line.unit_id = null
    line.source_stock_quantity = 0
    line.destination_stock_quantity = null
    line.available_units = []
    return
  }

  const duplicate = lines.value.some(
    other => other.uid !== line.uid && other.product_variant_id === option.product_variant_id,
  )
  if (duplicate) {
    toast.error('Produk / varian ini sudah ada pada daftar transfer.')
    return
  }

  line.product_variant_id = option.product_variant_id
  line.product_label = option.label
  line.initial_option = option
  line.source_stock_quantity = Number(option.source_stock_quantity ?? option.stock_quantity ?? 0)
  line.destination_stock_quantity = option.destination_stock_quantity
  line.available_units = option.units

  const baseUnit = option.units.find(u => u.is_base) ?? option.units[0]
  line.unit_id = baseUnit ? baseUnit.unit_id : null
}

function getSelectedUnit(line: FormLine): StockTransferItemUnitOption | undefined {
  return line.available_units.find(u => u.unit_id === line.unit_id)
}

function getBaseUnitCode(line: FormLine): string {
  return line.available_units.find(u => u.is_base)?.unit_code
    ?? getSelectedUnit(line)?.unit_code
    ?? ''
}

function getLineBaseQty(line: FormLine): number {
  const unit = getSelectedUnit(line)
  const qty = Number(line.unit_quantity ?? 0)
  const rate = Number(unit?.conversion_rate ?? 1)
  return qty * rate
}

function exceedsSourceStock(line: FormLine): boolean {
  if (!line.product_variant_id) return false
  return getLineBaseQty(line) > Number(line.source_stock_quantity ?? 0)
}

async function handleSubmit() {
  serverError.value = ''
  fieldErrors.value = {}

  if (!form.transfer_date) {
    serverError.value = 'Tanggal transfer wajib diisi.'
    return
  }

  if (isLockedForRequest.value && props.transferId) {
    saving.value = true
    try {
      await stockTransferService.update(props.transferId, {
        transfer_date: form.transfer_date,
        notes: form.notes.trim() || null,
      })
      toast.success('Catatan/tanggal draft transfer berhasil diperbarui.')
      emit('update:open', false)
      emit('saved')
    } catch (err) {
      const normalized = normalizeError(err)
      serverError.value = normalized.message
      fieldErrors.value = normalized.errors
    } finally {
      saving.value = false
    }
    return
  }

  if (!form.from_warehouse_id || !form.to_warehouse_id) {
    serverError.value = 'Gudang asal dan gudang tujuan wajib dipilih.'
    return
  }
  if (form.from_warehouse_id === form.to_warehouse_id) {
    serverError.value = 'Gudang tujuan harus berbeda dari gudang asal.'
    return
  }

  const validLines = lines.value.filter(l => l.product_variant_id && l.unit_id && Number(l.unit_quantity ?? 0) > 0)
  if (validLines.length === 0 || validLines.length !== lines.value.length) {
    serverError.value = 'Pastikan setiap baris memiliki produk, satuan, dan jumlah lebih dari 0.'
    return
  }

  if (isPullFromRequest.value && selectedRequest.value) {
    const overLine = validLines.find(
      l => l.max_remaining_unit_quantity != null && Number(l.unit_quantity ?? 0) > l.max_remaining_unit_quantity + 0.0001,
    )
    if (overLine) {
      serverError.value = `Jumlah kirim "${overLine.product_label}" melebihi sisa permintaan (${qtyFmt.format(overLine.max_remaining_unit_quantity ?? 0)}).`
      return
    }

    saving.value = true
    try {
      const res = await stockRequestService.convertToTransfer(selectedRequest.value.id, {
        from_warehouse_id: Number(form.from_warehouse_id),
        transfer_date: form.transfer_date,
        notes: form.notes.trim() || undefined,
        items: validLines.map(l => ({
          stock_request_item_id: l.stock_request_item_id!,
          unit_quantity: Number(l.unit_quantity),
          notes: l.notes.trim() || undefined,
        })),
      })
      toast.success(res.message || `Draft transfer dari ${selectedRequest.value.document_number} berhasil dibuat.`)
      emit('update:open', false)
      emit('saved')
    } catch (err) {
      const normalized = normalizeError(err)
      serverError.value = normalized.message
      fieldErrors.value = normalized.errors
    } finally {
      saving.value = false
    }
    return
  }

  saving.value = true
  try {
    const payload = {
      from_warehouse_id: Number(form.from_warehouse_id),
      to_warehouse_id: Number(form.to_warehouse_id),
      transfer_date: form.transfer_date,
      notes: form.notes.trim() || null,
      items: validLines.map(l => ({
        product_variant_id: Number(l.product_variant_id),
        unit_id: Number(l.unit_id),
        unit_quantity: String(l.unit_quantity),
        notes: l.notes.trim() || null,
      })),
    }

    if (props.transferId) {
      await stockTransferService.update(props.transferId, payload)
      toast.success('Draft transfer stok berhasil diperbarui.')
    } else {
      await stockTransferService.store(payload)
      toast.success('Draft transfer stok berhasil dibuat.')
    }

    emit('update:open', false)
    emit('saved')
  } catch (err) {
    const normalized = normalizeError(err)
    serverError.value = normalized.message
    fieldErrors.value = normalized.errors
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="val => emit('update:open', val)">
    <DialogContent class="sm:max-w-6xl max-h-[92vh] flex flex-col p-0 overflow-hidden">
      <DialogHeader class="px-6 pt-6 pb-4 border-b border-border/60 shrink-0">
        <DialogTitle>
          {{ isEdit ? 'Ubah Draft Transfer Stok' : 'Buat Transfer Stok Baru' }}
        </DialogTitle>
        <DialogDescription>
          Pilih gudang pengirim, gudang penerima, tanggal transfer, dan barang yang akan dipindahkan.
        </DialogDescription>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        <div v-if="loadingDetail" class="py-12 text-center text-sm text-muted-foreground">
          Memuat detail draft transfer stok...
        </div>

        <template v-else>
          <Alert v-if="isLockedForRequest" class="border-blue-500/40 bg-blue-500/5">
            <Info class="size-4 text-blue-600 dark:text-blue-400" />
            <AlertTitle>Terhubung ke Permintaan Stok {{ linkedRequestNumber }}</AlertTitle>
            <AlertDescription>
              Gudang asal, gudang tujuan, dan daftar barang dikunci agar kuota pemenuhan Permintaan Stok tetap sinkron. Anda tetap dapat memperbarui tanggal transfer atau catatan, atau hapus draft ini lalu buat ulang dari Permintaan Stok.
            </AlertDescription>
          </Alert>

          <!-- Pull Mode: Ambil dari Permintaan Stok yang Disetujui -->
          <div
            v-if="!isEdit"
            class="rounded-xl border border-border/80 bg-muted/25 p-3.5 space-y-2"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p class="text-xs font-semibold text-foreground">Ambil dari Permintaan Stok (Opsional)</p>
                <p class="text-[11px] text-muted-foreground">
                  Tarik item dari Permintaan Stok yang sudah disetujui agar progres pemenuhan otomatis tercatat, atau kosongkan untuk transfer manual.
                </p>
              </div>
              <Button
                v-if="isPullFromRequest"
                type="button"
                variant="ghost"
                size="sm"
                class="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                @click="clearApprovedRequest"
              >
                <X class="mr-1 size-3.5" />
                Lepas Tautan
              </Button>
            </div>

            <div
              v-if="!loadingRequests && requestsError"
              class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive"
            >
              <span>{{ requestsError }}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                class="h-7 px-2.5 text-xs"
                @click="loadApprovedRequests"
              >
                Muat Ulang
              </Button>
            </div>

            <div
              v-else-if="!loadingRequests && approvedRequests.length === 0"
              class="rounded-lg border border-dashed border-border/70 bg-background/60 px-3 py-2 text-xs text-muted-foreground"
            >
              Belum ada Permintaan Stok berstatus Disetujui atau Dikirim Sebagian yang masih memiliki sisa pemenuhan. Anda dapat langsung membuat transfer manual di bawah.
            </div>

            <Select
              v-else
              :model-value="selectedRequestId"
              :disabled="loadingRequests"
              @update:model-value="onSelectApprovedRequest"
            >
              <SelectTrigger class="w-full bg-background">
                <SelectValue :placeholder="loadingRequests ? 'Memuat permintaan stok disetujui...' : 'Pilih Permintaan Stok yang disetujui (opsional)...'" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="req in approvedRequests"
                  :key="req.id"
                  :value="String(req.id)"
                >
                  {{ req.document_number }} · {{ req.branch_name || '-' }} → {{ req.destination_warehouse_name || '-' }} ({{ req.items.length }} item)
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Alert v-if="requiresRequestForSelectedDc" class="border-amber-500/40 bg-amber-500/10">
            <Info class="size-4 text-amber-600 dark:text-amber-400" />
            <AlertTitle>Kebijakan Gudang Pusat (DC) Aktif</AlertTitle>
            <AlertDescription>
              Pengiriman keluar dari Gudang Pusat (DC) mewajibkan referensi Permintaan Stok yang disetujui. Silakan pilih dokumen pada kolom "Ambil dari Permintaan Stok" di atas.
            </AlertDescription>
          </Alert>

          <Alert v-if="serverError" variant="destructive">
            <AlertTitle>Terjadi Kesalahan</AlertTitle>
            <AlertDescription>{{ serverError }}</AlertDescription>
          </Alert>

          <!-- Header Fields -->
          <div class="grid grid-cols-1 gap-4 md:grid-cols-4">
            <div class="space-y-1.5">
              <Label>Gudang Asal (Pengirim)</Label>
              <Select
                v-model="form.from_warehouse_id"
                :disabled="isLockedForRequest"
              >
                <SelectTrigger class="w-full">
                  <SelectValue placeholder="Pilih gudang asal..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="w in fromWarehouseChoices"
                    :key="w.id"
                    :value="String(w.id)"
                  >
                    {{ w.name }}
                    <span v-if="w.role_label" class="text-xs text-muted-foreground"> ({{ w.role_label }})</span>
                  </SelectItem>
                </SelectContent>
              </Select>
              <p v-if="fieldErrors.from_warehouse_id" class="text-xs text-destructive">
                {{ fieldErrors.from_warehouse_id }}
              </p>
            </div>

            <div class="space-y-1.5">
              <Label>Gudang Tujuan (Penerima)</Label>
              <Select
                v-model="form.to_warehouse_id"
                :disabled="(!form.from_warehouse_id && !isPullFromRequest) || isLockedForRequest || isPullFromRequest"
              >
                <SelectTrigger class="w-full">
                  <SelectValue placeholder="Pilih gudang tujuan..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="w in toWarehouseChoices"
                    :key="w.id"
                    :value="String(w.id)"
                  >
                    {{ w.name }}
                    <span v-if="w.role_label" class="text-xs text-muted-foreground"> ({{ w.role_label }})</span>
                  </SelectItem>
                </SelectContent>
              </Select>
              <p v-if="fieldErrors.to_warehouse_id" class="text-xs text-destructive">
                {{ fieldErrors.to_warehouse_id }}
              </p>
            </div>

            <div class="space-y-1.5">
              <Label>Tanggal Transfer</Label>
              <DatePicker
                v-model="form.transfer_date"
                :clearable="false"
              />
              <p v-if="fieldErrors.transfer_date" class="text-xs text-destructive">
                {{ fieldErrors.transfer_date }}
              </p>
            </div>

            <div class="space-y-1.5">
              <Label>Catatan</Label>
              <Input
                v-model="form.notes"
                placeholder="Opsional (mis. Pengiriman rutin)"
              />
            </div>
          </div>

          <!-- Items Table -->
          <div class="space-y-3">
            <div class="flex items-center justify-between">
              <div>
                <h3 class="text-sm font-semibold text-foreground">Daftar Barang Transfer</h3>
                <p class="text-xs text-muted-foreground">
                  Cari berdasarkan nama produk, SKU, atau barcode pada gudang asal yang dipilih.
                </p>
              </div>
              <Button
                v-if="!isLockedForRequest && !isPullFromRequest"
                type="button"
                variant="outline"
                size="sm"
                :disabled="!form.from_warehouse_id"
                @click="addLine"
              >
                <Plus class="mr-1.5 size-4" />
                Tambah Baris
              </Button>
            </div>

            <div class="overflow-x-auto rounded-lg border border-border/70">
              <table class="w-full table-fixed text-sm">
                <thead class="bg-muted/50 text-xs text-muted-foreground">
                  <tr class="border-b border-border/60">
                    <th class="w-[360px] px-3 py-2.5 text-left font-medium">Produk / Varian</th>
                    <th class="w-[120px] px-3 py-2.5 text-right font-medium">Stok Asal</th>
                    <th class="w-[150px] px-3 py-2.5 text-left font-medium">Satuan</th>
                    <th class="w-[160px] px-3 py-2.5 text-left font-medium">Jumlah</th>
                    <th class="w-[180px] px-3 py-2.5 text-left font-medium">Catatan Item</th>
                    <th class="w-[52px] px-2 py-2.5 text-center font-medium"></th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-border/50">
                  <tr v-for="(line, idx) in lines" :key="line.uid" class="align-top">
                    <td class="px-3 py-2.5">
                      <template v-if="isLockedForRequest || isPullFromRequest">
                        <div class="text-sm font-medium text-foreground">{{ line.product_label }}</div>
                        <div v-if="isPullFromRequest && line.max_remaining_unit_quantity != null" class="mt-0.5 text-xs text-muted-foreground tabular-nums">
                          Sisa kuota permintaan: {{ qtyFmt.format(line.max_remaining_unit_quantity) }} {{ line.available_units[0]?.unit_code ?? '' }}
                        </div>
                      </template>
                      <template v-else>
                        <ServerComboBox
                          :key="`transfer-item-${line.uid}-${form.from_warehouse_id || 'none'}-${form.to_warehouse_id || 'none'}`"
                          :model-value="line.product_variant_id ?? undefined"
                          :fetcher="stockTransferService.searchProductOptions"
                          :params="productParams"
                          value-key="product_variant_id"
                          label-key="label"
                          :initial-option="line.initial_option"
                          :exclude-values="selectedVariantIdsExcluding(line)"
                          :disabled="!form.from_warehouse_id"
                          class="w-full max-w-full min-w-0"
                          placeholder="Cari nama, SKU, atau barcode..."
                          search-placeholder="Ketik nama produk, SKU, atau barcode..."
                          @select="(opt) => onSelectProduct(line, opt as StockTransferProductOption | null)"
                        />
                      </template>
                      <div v-if="line.destination_stock_quantity !== null && line.product_variant_id" class="mt-1 text-xs text-muted-foreground tabular-nums">
                        Stok gudang tujuan saat ini: {{ qtyFmt.format(line.destination_stock_quantity) }} {{ getBaseUnitCode(line) }}
                      </div>
                      <p v-if="fieldErrors[`items.${idx}.product_variant_id`]" class="mt-1 text-xs text-destructive">
                        {{ fieldErrors[`items.${idx}.product_variant_id`] }}
                      </p>
                    </td>

                    <td class="px-3 py-3 text-right tabular-nums">
                      <template v-if="line.product_variant_id">
                        <span
                          class="font-medium"
                          :class="exceedsSourceStock(line) ? 'text-amber-600 dark:text-amber-400' : 'text-foreground'"
                        >
                          {{ qtyFmt.format(line.source_stock_quantity) }}
                        </span>
                        <span class="ml-1 text-xs text-muted-foreground">{{ getBaseUnitCode(line) }}</span>
                      </template>
                      <span v-else class="text-muted-foreground">-</span>
                    </td>

                    <td class="px-3 py-2.5">
                      <Select
                        :model-value="line.unit_id ? String(line.unit_id) : ''"
                        :disabled="isLockedForRequest || isPullFromRequest || !line.product_variant_id"
                        @update:model-value="val => line.unit_id = Number(val)"
                      >
                        <SelectTrigger class="w-full">
                          <SelectValue placeholder="Satuan..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem
                            v-for="u in line.available_units"
                            :key="u.unit_id"
                            :value="String(u.unit_id)"
                          >
                            {{ u.unit_code }} — {{ u.unit_name }}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      <p v-if="fieldErrors[`items.${idx}.unit_id`]" class="mt-1 text-xs text-destructive">
                        {{ fieldErrors[`items.${idx}.unit_id`] }}
                      </p>
                    </td>

                    <td class="px-3 py-2.5">
                      <NumberField
                        :model-value="line.unit_quantity"
                        :min="0.0001"
                        :max="isPullFromRequest && line.max_remaining_unit_quantity != null ? line.max_remaining_unit_quantity : undefined"
                        :step="1"
                        :step-snapping="false"
                        :format-options="{ maximumFractionDigits: 4 }"
                        locale="id-ID"
                        :disabled="isLockedForRequest || !line.unit_id"
                        @update:model-value="val => line.unit_quantity = val"
                      >
                        <NumberFieldContent>
                          <NumberFieldDecrement />
                          <NumberFieldInput class="tabular-nums" />
                          <NumberFieldIncrement />
                        </NumberFieldContent>
                      </NumberField>
                      <div
                        v-if="getSelectedUnit(line) && !getSelectedUnit(line)?.is_base"
                        class="mt-1 text-xs text-muted-foreground tabular-nums"
                      >
                        = {{ qtyFmt.format(getLineBaseQty(line)) }} {{ getBaseUnitCode(line) }}
                      </div>
                      <div
                        v-if="exceedsSourceStock(line)"
                        class="mt-1 text-xs text-amber-600 dark:text-amber-400"
                      >
                        Melebihi stok asal saat ini
                      </div>
                      <p v-if="fieldErrors[`items.${idx}.unit_quantity`]" class="mt-1 text-xs text-destructive">
                        {{ fieldErrors[`items.${idx}.unit_quantity`] }}
                      </p>
                    </td>

                    <td class="px-3 py-2.5">
                      <Input
                        v-model="line.notes"
                        :disabled="isLockedForRequest"
                        placeholder="Catatan baris..."
                      />
                    </td>

                    <td class="px-2 py-2.5 text-center">
                      <Button
                        v-if="!isLockedForRequest"
                        type="button"
                        variant="ghost"
                        size="icon"
                        class="text-muted-foreground hover:text-destructive"
                        :disabled="lines.length <= 1"
                        aria-label="Hapus baris"
                        @click="removeLine(idx)"
                      >
                        <Trash2 class="size-4" />
                      </Button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </template>
      </div>

      <DialogFooter class="px-6 py-4 mx-0 mb-0 border-t border-border/60 bg-muted/20 shrink-0">
        <Button
          type="button"
          variant="outline"
          :disabled="saving"
          @click="emit('update:open', false)"
        >
          Batal
        </Button>
        <Button
          type="button"
          :disabled="saving || loadingDetail"
          @click="handleSubmit"
        >
          {{ saving ? 'Menyimpan...' : (isEdit ? 'Simpan Perubahan' : 'Simpan Draft') }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
