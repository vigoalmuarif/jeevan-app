<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { Alert02Icon, CheckmarkCircleIcon, WarehouseIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { DatePicker } from '@/components/ui/date-picker'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useStockLocationOptions } from '@/core/composables/useStockLocationOptions'
import { useMerchantStore } from '@/core/stores/merchant.store'
import { normalizeError } from '@/lib/errors'
import { toast } from 'vue-sonner'
import { stockOpnameService } from '../../services/stock-opname.service'
import type {
  StockOpnameCountMode,
  StockOpnameCreatePayload,
  StockOpnameDetail,
  StockOpnameOptions,
  StockOpnameReconciliationMode,
  StockOpnameType,
} from '../../types/stock-opname.types'

const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  options: StockOpnameOptions
}>()
const emit = defineEmits<{
  created: [primary: StockOpnameDetail, createdList: StockOpnameDetail[]]
}>()

function todayIso(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const form = reactive<{
  branch_id: string
  create_for_branch_locations: boolean
  warehouse_ids: number[]
  warehouse_id: string
  opname_date: string
  opname_type: StockOpnameType
  count_mode: StockOpnameCountMode
  reconciliation_mode: StockOpnameReconciliationMode
  category_ids: number[]
  product_types: string[]
  include_zero_stock: boolean
  include_unstocked_catalog: boolean
  assigned_to: string
  notes: string
  auto_start: boolean
}>({
  branch_id: '__all__',
  create_for_branch_locations: false,
  warehouse_ids: [],
  warehouse_id: '',
  opname_date: todayIso(),
  opname_type: 'full',
  count_mode: 'guided',
  reconciliation_mode: 'delta_from_count_time',
  category_ids: [],
  product_types: [],
  include_zero_stock: false,
  include_unstocked_catalog: false,
  assigned_to: '__none__',
  notes: '',
  auto_start: true,
})

const loading = ref(false)
const generalError = ref('')
const errors = ref<Record<string, string>>({})
const merchantStore = useMerchantStore()

const visibleWarehouses = computed(() => {
  return props.options.warehouses.filter((warehouse) => {
    if (!form.branch_id || form.branch_id === '__all__') return true
    if (form.branch_id === '__dc__') {
      return !warehouse.branch_ids?.length && warehouse.branch_id === null
    }
    const ids = warehouse.branch_ids?.length
      ? warehouse.branch_ids.map(String)
      : (warehouse.branch_id !== null ? [String(warehouse.branch_id)] : [])
    return ids.includes(form.branch_id)
  })
})

const hasDcWarehouses = computed(() =>
  props.options.warehouses.some(w => !w.branch_ids?.length && w.branch_id === null),
)

const {
  hasPhysicalWarehouses,
  outletLocations,
  physicalWarehouses,
  locationLabel,
  formatOptionLabel,
  resolveDefaultLocationId,
} = useStockLocationOptions(
  () => visibleWarehouses.value,
  () => props.options.has_physical_warehouses,
)

const canCreateBranchBundle = computed(() => {
  if (!form.branch_id || form.branch_id === '__all__' || form.branch_id === '__dc__') {
    return false
  }
  return visibleWarehouses.value.length >= 2
})

const selectedWarehouseMeta = computed(() =>
  props.options.warehouses.find(w => String(w.id) === form.warehouse_id) ?? null,
)

const productTypeOptions = [
  { value: 'product', label: 'Produk Jadi' },
  { value: 'raw_material', label: 'Bahan Baku' },
  { value: 'semi_finished', label: 'Setengah Jadi' },
]

watch(open, (isOpen) => {
  if (!isOpen) return
  generalError.value = ''
  errors.value = {}
  form.opname_date = todayIso()
  form.opname_type = 'full'
  form.count_mode = 'guided'
  form.reconciliation_mode = 'delta_from_count_time'
  form.create_for_branch_locations = false
  form.category_ids = []
  form.product_types = []
  form.include_zero_stock = false
  form.include_unstocked_catalog = false
  form.assigned_to = '__none__'
  form.notes = ''
  form.auto_start = true

  const defaultBranchId = merchantStore.activeBranch?.id ?? null
  if (defaultBranchId && props.options.branches.some(b => b.id === defaultBranchId)) {
    form.branch_id = String(defaultBranchId)
  } else if (props.options.branches.length === 1) {
    form.branch_id = String(props.options.branches[0]!.id)
  } else {
    form.branch_id = '__all__'
  }

  form.warehouse_id = resolveDefaultLocationId(defaultBranchId)
  form.warehouse_ids = visibleWarehouses.value.map(w => w.id)
})

watch(() => form.branch_id, () => {
  if (!visibleWarehouses.value.some(w => String(w.id) === form.warehouse_id)) {
    form.warehouse_id = resolveDefaultLocationId(merchantStore.activeBranch?.id ?? null)
  }
  if (!canCreateBranchBundle.value) {
    form.create_for_branch_locations = false
  }
  form.warehouse_ids = visibleWarehouses.value.map(w => w.id)
})

function toggleCategory(categoryId: number, checked: boolean | 'indeterminate') {
  if (checked === true) {
    if (!form.category_ids.includes(categoryId)) form.category_ids.push(categoryId)
  } else {
    form.category_ids = form.category_ids.filter(id => id !== categoryId)
  }
}

function toggleProductType(typeValue: string, checked: boolean | 'indeterminate') {
  if (checked === true) {
    if (!form.product_types.includes(typeValue)) form.product_types.push(typeValue)
  } else {
    form.product_types = form.product_types.filter(t => t !== typeValue)
  }
}

function toggleBundleWarehouse(warehouseId: number, checked: boolean | 'indeterminate') {
  if (checked === true) {
    if (!form.warehouse_ids.includes(warehouseId)) form.warehouse_ids.push(warehouseId)
  } else {
    form.warehouse_ids = form.warehouse_ids.filter(id => id !== warehouseId)
  }
}

async function handleSubmit() {
  errors.value = {}
  generalError.value = ''

  if (form.create_for_branch_locations) {
    if (!form.warehouse_ids.length) {
      errors.value.warehouse_ids = 'Pilih minimal satu lokasi pada cabang ini.'
      return
    }
  } else if (!form.warehouse_id) {
    errors.value.warehouse_id = `${locationLabel.value} wajib dipilih.`
    return
  }

  const payload: StockOpnameCreatePayload = {
    create_for_branch_locations: form.create_for_branch_locations,
    branch_id: form.create_for_branch_locations ? Number(form.branch_id) : undefined,
    warehouse_ids: form.create_for_branch_locations ? form.warehouse_ids : undefined,
    warehouse_id: form.create_for_branch_locations ? undefined : Number(form.warehouse_id),
    opname_date: form.opname_date,
    opname_type: form.opname_type,
    count_mode: form.count_mode,
    reconciliation_mode: form.reconciliation_mode,
    scope_filters: {
      category_ids: form.category_ids.length ? form.category_ids : undefined,
      product_types: form.product_types.length ? form.product_types : undefined,
      include_zero_stock: form.include_zero_stock,
      include_unstocked_catalog: form.include_unstocked_catalog,
    },
    assigned_to: form.assigned_to !== '__none__' ? Number(form.assigned_to) : null,
    notes: form.notes.trim() || null,
    auto_start: form.auto_start,
  }

  loading.value = true
  try {
    const result = await stockOpnameService.store(payload)
    toast.success(
      result.created_opnames.length > 1
        ? `${result.created_opnames.length} sesi Stock Opname cabang berhasil dibuat.`
        : `Sesi ${result.opname.document_number} berhasil dibuat.`,
    )
    open.value = false
    emit('created', result.opname, result.created_opnames)
  } catch (err) {
    const normalized = normalizeError(err)
    if (Object.keys(normalized.errors).length > 0) {
      errors.value = normalized.errors
    }
    generalError.value = normalized.message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-w-4xl p-0 gap-0 overflow-hidden flex flex-col max-h-[90vh]">
      <DialogHeader class="px-5 py-4 pr-10 border-b bg-muted/20 shrink-0">
        <DialogTitle class="flex items-center gap-2 text-base">
          <HugeiconsIcon :icon="WarehouseIcon" class="size-4 text-primary" />
          Buat Sesi Stock Opname
        </DialogTitle>
        <DialogDescription>
          Pilih lokasi stok (Etalase Outlet atau Gudang), cakupan item, dan metode hitung fisik.
        </DialogDescription>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto min-h-0 px-5 py-4 space-y-4">
        <Alert v-if="generalError" variant="destructive">
          <HugeiconsIcon :icon="Alert02Icon" class="size-4" />
          <AlertTitle>Gagal membuat sesi opname</AlertTitle>
          <AlertDescription>{{ generalError }}</AlertDescription>
        </Alert>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field v-if="options.branches.length > 0 || hasDcWarehouses">
            <FieldLabel>Filter Cabang / Pusat</FieldLabel>
            <Select v-model="form.branch_id">
              <SelectTrigger>
                <SelectValue placeholder="Pilih cabang" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">Semua Cabang &amp; Gudang</SelectItem>
                <SelectItem v-if="hasDcWarehouses" value="__dc__">Gudang Pusat (DC) Saja</SelectItem>
                <SelectItem v-for="branch in options.branches" :key="branch.id" :value="String(branch.id)">
                  {{ branch.name }}
                </SelectItem>
              </SelectContent>
            </Select>
          </Field>

          <Field>
            <FieldLabel>Tanggal Opname</FieldLabel>
            <DatePicker v-model="form.opname_date" />
            <FieldError v-if="errors.opname_date">{{ errors.opname_date }}</FieldError>
          </Field>
        </div>

        <div
          v-if="canCreateBranchBundle"
          class="flex items-center justify-between gap-3 rounded-lg border bg-muted/30 px-3.5 py-2.5"
        >
          <div class="space-y-0.5">
            <p class="text-sm font-medium">Buat Paket Opname Cabang (Etalase + Gudang)</p>
            <p class="text-xs text-muted-foreground">
              Membuat sesi opname terpisah untuk Etalase dan Gudang pada cabang yang sama dengan stok tetap independen.
            </p>
          </div>
          <Switch v-model="form.create_for_branch_locations" />
        </div>

        <Field v-if="form.create_for_branch_locations">
          <FieldLabel>Lokasi dalam Paket Cabang</FieldLabel>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label
              v-for="wh in visibleWarehouses"
              :key="wh.id"
              class="flex items-center gap-2.5 rounded-lg border px-3 py-2 cursor-pointer hover:bg-muted/40"
            >
              <Checkbox
                :model-value="form.warehouse_ids.includes(wh.id)"
                @update:model-value="(val) => toggleBundleWarehouse(wh.id, val)"
              />
              <div class="min-w-0 flex-1">
                <p class="text-sm font-medium truncate">{{ wh.name }}</p>
                <p class="text-[11px] text-muted-foreground">
                  {{ wh.is_system_outlet ? 'Etalase / Outlet' : 'Gudang Cabang' }}
                </p>
              </div>
            </label>
          </div>
          <FieldError v-if="errors.warehouse_ids">{{ errors.warehouse_ids }}</FieldError>
        </Field>

        <Field v-else>
          <FieldLabel>{{ locationLabel }}</FieldLabel>
          <Select v-model="form.warehouse_id">
            <SelectTrigger>
              <SelectValue :placeholder="`Pilih ${locationLabel.toLowerCase()}`" />
            </SelectTrigger>
            <SelectContent>
              <template v-if="hasPhysicalWarehouses">
                <SelectGroup v-if="outletLocations.length > 0">
                  <SelectLabel>Etalase / Outlet (Area Jual)</SelectLabel>
                  <SelectItem v-for="wh in outletLocations" :key="wh.id" :value="String(wh.id)">
                    {{ formatOptionLabel(wh) }}
                  </SelectItem>
                </SelectGroup>
                <SelectSeparator v-if="outletLocations.length > 0 && physicalWarehouses.length > 0" />
                <SelectGroup v-if="physicalWarehouses.length > 0">
                  <SelectLabel>Gudang Fisik (Gudang Cabang &amp; Pusat)</SelectLabel>
                  <SelectItem v-for="wh in physicalWarehouses" :key="wh.id" :value="String(wh.id)">
                    {{ formatOptionLabel(wh) }}
                  </SelectItem>
                </SelectGroup>
              </template>
              <template v-else>
                <SelectItem v-for="wh in visibleWarehouses" :key="wh.id" :value="String(wh.id)">
                  {{ formatOptionLabel(wh) }}
                </SelectItem>
              </template>
            </SelectContent>
          </Select>
          <p v-if="selectedWarehouseMeta" class="text-xs text-muted-foreground mt-1">
            <Badge variant="outline" class="mr-1.5 text-[10px]">
              {{ selectedWarehouseMeta.is_system_outlet ? 'Etalase / Outlet' : (selectedWarehouseMeta.warehouse_role === 'distribution_center' ? 'Gudang Pusat (DC)' : 'Gudang Cabang') }}
            </Badge>
            Stok dan batch di lokasi ini dihitung secara independen.
          </p>
          <FieldError v-if="errors.warehouse_id">{{ errors.warehouse_id }}</FieldError>
        </Field>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field>
            <FieldLabel>Tipe / Cakupan Opname</FieldLabel>
            <Select v-model="form.opname_type">
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem v-for="opt in options.opname_types" :key="opt.value" :value="opt.value">
                  {{ opt.label }}
                </SelectItem>
              </SelectContent>
            </Select>
            <p class="text-[11px] text-muted-foreground mt-1">
              {{ options.opname_types.find(o => o.value === form.opname_type)?.description }}
            </p>
          </Field>

          <Field>
            <FieldLabel>Mode Hitung</FieldLabel>
            <Select v-model="form.count_mode">
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem v-for="opt in options.count_modes" :key="opt.value" :value="opt.value">
                  {{ opt.label }}
                </SelectItem>
              </SelectContent>
            </Select>
            <p class="text-[11px] text-muted-foreground mt-1">
              {{ options.count_modes.find(o => o.value === form.count_mode)?.description }}
            </p>
          </Field>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field>
            <FieldLabel>Mode Rekonsiliasi Transaksi Live</FieldLabel>
            <Select v-model="form.reconciliation_mode">
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem v-for="opt in options.reconciliation_modes" :key="opt.value" :value="opt.value">
                  {{ opt.label }}
                </SelectItem>
              </SelectContent>
            </Select>
            <p class="text-[11px] text-muted-foreground mt-1">
              {{ options.reconciliation_modes.find(o => o.value === form.reconciliation_mode)?.description }}
            </p>
          </Field>

          <Field>
            <FieldLabel>Petugas Penghitung (Opsional)</FieldLabel>
            <Select v-model="form.assigned_to">
              <SelectTrigger>
                <SelectValue placeholder="Siapa saja yang berwenang" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">Tidak ditentukan</SelectItem>
                <SelectItem v-for="u in options.assignees" :key="u.id" :value="String(u.id)">
                  {{ u.name }}
                </SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </div>

        <div v-if="form.opname_type !== 'partial'" class="rounded-lg border p-3.5 space-y-3 bg-muted/15">
          <p class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Filter Cakupan Snapshot</p>

          <div v-if="form.opname_type === 'cycle' && options.categories.length > 0" class="space-y-1.5">
            <p class="text-xs font-medium">Kategori Produk (Opsional — kosongkan untuk semua kategori)</p>
            <div class="flex flex-wrap gap-2 max-h-28 overflow-y-auto">
              <label
                v-for="cat in options.categories"
                :key="cat.id"
                class="inline-flex items-center gap-1.5 rounded-md border bg-background px-2.5 py-1 text-xs cursor-pointer"
              >
                <Checkbox
                  :model-value="form.category_ids.includes(cat.id)"
                  @update:model-value="(val) => toggleCategory(cat.id, val)"
                />
                <span>{{ cat.name }}</span>
              </label>
            </div>
          </div>

          <div class="space-y-1.5">
            <p class="text-xs font-medium">Jenis Item</p>
            <div class="flex flex-wrap gap-2">
              <label
                v-for="pt in productTypeOptions"
                :key="pt.value"
                class="inline-flex items-center gap-1.5 rounded-md border bg-background px-2.5 py-1 text-xs cursor-pointer"
              >
                <Checkbox
                  :model-value="form.product_types.includes(pt.value)"
                  @update:model-value="(val) => toggleProductType(pt.value, val)"
                />
                <span>{{ pt.label }}</span>
              </label>
            </div>
          </div>

          <div class="flex flex-wrap gap-4 pt-1">
            <label class="inline-flex items-center gap-2 text-xs cursor-pointer">
              <Checkbox v-model="form.include_zero_stock" />
              <span>Sertakan produk bersaldo 0</span>
            </label>
            <label class="inline-flex items-center gap-2 text-xs cursor-pointer">
              <Checkbox v-model="form.include_unstocked_catalog" />
              <span>Sertakan katalog belum pernah bermutasi</span>
            </label>
          </div>
        </div>

        <Field>
          <FieldLabel>Catatan Sesi (Opsional)</FieldLabel>
          <Textarea v-model="form.notes" rows="2" placeholder="Mis. Opname akhir bulan rak minuman & bahan baku..." />
        </Field>

        <div class="flex items-center justify-between gap-3 rounded-lg border bg-primary/5 px-3.5 py-2.5">
          <div class="space-y-0.5">
            <p class="text-sm font-medium flex items-center gap-1.5">
              <HugeiconsIcon :icon="CheckmarkCircleIcon" class="size-4 text-primary" />
              Langsung Mulai Hitung Setelah Dibuat
            </p>
            <p class="text-xs text-muted-foreground">
              Otomatis mengambil snapshot stok &amp; batch sehingga lembar hitung langsung siap diisi.
            </p>
          </div>
          <Switch v-model="form.auto_start" />
        </div>
      </div>

      <div class="px-5 py-3.5 border-t bg-muted/25 flex items-center justify-between gap-3 shrink-0">
        <Button type="button" variant="outline" :disabled="loading" @click="open = false">
          Batal
        </Button>
        <Button type="button" :disabled="loading" @click="handleSubmit">
          <Spinner v-if="loading" class="mr-2 size-4" />
          {{ form.auto_start ? 'Buat & Mulai Hitung' : 'Simpan Draft' }}
        </Button>
      </div>
    </DialogContent>
  </Dialog>
</template>
