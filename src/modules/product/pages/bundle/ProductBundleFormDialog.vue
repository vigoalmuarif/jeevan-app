<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { isAxiosError } from 'axios'
import { toast } from 'vue-sonner'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { MoneyInput } from '@/components/ui/input-group'
import MultiSelectCombobox from '@/components/ui/combobox/MultiSelectCombobox.vue'
import type { ComboboxOption } from '@/components/ui/combobox/ComboboxSelect.vue'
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Add01Icon, Delete02Icon } from '@hugeicons/core-free-icons'
import { branchService } from '@/modules/operational/services/branch.service'
import type { BranchCombobox } from '@/core/types/branch.types'
import { bundleService } from '../../services/bundle.service'
import BundleComponentSearchBar from './BundleComponentSearchBar.vue'
import type {
  BundleComponentSearchOption,
  BundleDiscountType,
  BundlePricingMode,
  BundleType,
  ProductBundle,
  ProductBundlePayload,
} from '../../types/bundle.types'

interface FixedRowDraft {
  product_variant_unit_id: number
  product_name: string
  variant_name: string | null
  unit_name: string
  default_price: number
  quantity: number
}

interface GroupOptionDraft {
  product_variant_unit_id: number
  product_name: string
  variant_name: string | null
  unit_name: string
  default_price: number
  quantity: number
  upcharge_amount: number
  is_default: boolean
}

interface GroupDraft {
  name: string
  min_select: number
  max_select: number
  options: GroupOptionDraft[]
}

const props = defineProps<{
  open: boolean
  bundle: ProductBundle | null
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'saved'): void
}>()

const isEdit = computed(() => props.bundle !== null)

const name = ref('')
const sku = ref('')
const barcode = ref('')
const description = ref('')
const bundleType = ref<BundleType>('fixed')
const pricingMode = ref<BundlePricingMode>('fixed_price')
const price = ref<number>(0)
const discountType = ref<BundleDiscountType>('percentage')
const discountValue = ref<number>(10)
const isActive = ref(true)
const selectedBranchIds = ref<number[]>([])

const fixedItems = ref<FixedRowDraft[]>([])
const groups = ref<GroupDraft[]>([])

const branches = ref<BranchCombobox[]>([])
const branchComboboxOptions = computed<ComboboxOption[]>(() =>
  branches.value.map((b) => ({
    value: b.id,
    label: b.name,
  })),
)

const fixedSelectedIds = computed<number[]>(() =>
  fixedItems.value.map((item) => item.product_variant_unit_id),
)

const submitting = ref(false)
const fieldErrors = ref<Record<string, string>>({})

function formatRupiah(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Math.round(value))
}

function getGroupSelectedIds(grp: GroupDraft): number[] {
  return grp.options.map((opt) => opt.product_variant_unit_id)
}

async function loadBranches() {
  if (branches.value.length > 0) return
  try {
    const res = await branchService.combobox()
    branches.value = res.data ?? []
  } catch {
    branches.value = []
  }
}

function handleBranchModelUpdate(values: Array<string | number>) {
  selectedBranchIds.value = values.map((v) => Number(v)).filter((id) => Number.isFinite(id) && id > 0)
}

function resetForm() {
  fieldErrors.value = {}

  if (props.bundle) {
    name.value = props.bundle.name
    sku.value = props.bundle.sku ?? ''
    barcode.value = props.bundle.barcode ?? ''
    description.value = props.bundle.description ?? ''
    bundleType.value = props.bundle.bundle_type
    pricingMode.value = props.bundle.pricing_mode
    price.value = props.bundle.price
    discountType.value = props.bundle.discount_type ?? 'percentage'
    discountValue.value = props.bundle.discount_value
    isActive.value = props.bundle.is_active
    selectedBranchIds.value = [...props.bundle.branch_ids]
    fixedItems.value = props.bundle.fixed_items.map((item) => ({
      product_variant_unit_id: item.product_variant_unit_id,
      product_name: item.product_name,
      variant_name: item.variant_name,
      unit_name: item.unit_name,
      default_price: item.default_price,
      quantity: item.quantity,
    }))
    groups.value = props.bundle.groups.map((grp) => ({
      name: grp.name,
      min_select: grp.min_select,
      max_select: grp.max_select,
      options: grp.options.map((opt) => ({
        product_variant_unit_id: opt.product_variant_unit_id,
        product_name: opt.product_name,
        variant_name: opt.variant_name,
        unit_name: opt.unit_name,
        default_price: opt.default_price,
        quantity: opt.quantity,
        upcharge_amount: opt.upcharge_amount,
        is_default: opt.is_default,
      })),
    }))
  } else {
    name.value = ''
    sku.value = ''
    barcode.value = ''
    description.value = ''
    bundleType.value = 'fixed'
    pricingMode.value = 'fixed_price'
    price.value = 0
    discountType.value = 'percentage'
    discountValue.value = 10
    isActive.value = true
    selectedBranchIds.value = branches.value.map((b) => b.id)
    fixedItems.value = []
    groups.value = [
      {
        name: 'Pilihan 1',
        min_select: 1,
        max_select: 1,
        options: [],
      },
    ]
  }
}

watch(
  () => props.open,
  async (isOpen) => {
    if (!isOpen) return
    await loadBranches()
    resetForm()
  },
)

function addFixedComponent(opt: BundleComponentSearchOption) {
  const alreadyExists = fixedItems.value.some(
    (item) => item.product_variant_unit_id === opt.product_variant_unit_id,
  )
  if (alreadyExists) return

  fixedItems.value.push({
    product_variant_unit_id: opt.product_variant_unit_id,
    product_name: opt.product_name,
    variant_name: opt.variant_name,
    unit_name: opt.unit_name,
    default_price: opt.default_price,
    quantity: 1,
  })
}

function removeFixedComponent(index: number) {
  fixedItems.value.splice(index, 1)
}

function removeFixedComponentByUnitId(productVariantUnitId: number) {
  const idx = fixedItems.value.findIndex(
    (item) => item.product_variant_unit_id === productVariantUnitId,
  )
  if (idx !== -1) {
    fixedItems.value.splice(idx, 1)
  }
}

function addGroup() {
  groups.value.push({
    name: `Pilihan ${groups.value.length + 1}`,
    min_select: 1,
    max_select: 1,
    options: [],
  })
}

function removeGroup(index: number) {
  groups.value.splice(index, 1)
}

function addOptionToGroup(groupIndex: number, opt: BundleComponentSearchOption) {
  const grp = groups.value[groupIndex]
  if (!grp) return

  const alreadyExists = grp.options.some(
    (o) => o.product_variant_unit_id === opt.product_variant_unit_id,
  )
  if (alreadyExists) return

  grp.options.push({
    product_variant_unit_id: opt.product_variant_unit_id,
    product_name: opt.product_name,
    variant_name: opt.variant_name,
    unit_name: opt.unit_name,
    default_price: opt.default_price,
    quantity: 1,
    upcharge_amount: 0,
    is_default: grp.options.length === 0,
  })
}

function removeOptionFromGroup(groupIndex: number, optIndex: number) {
  const grp = groups.value[groupIndex]
  if (!grp) return
  grp.options.splice(optIndex, 1)
  if (grp.options.length > 0 && !grp.options.some((o) => o.is_default)) {
    const first = grp.options[0]
    if (first) first.is_default = true
  }
}

function removeOptionFromGroupByUnitId(groupIndex: number, productVariantUnitId: number) {
  const grp = groups.value[groupIndex]
  if (!grp) return
  const optIdx = grp.options.findIndex(
    (o) => o.product_variant_unit_id === productVariantUnitId,
  )
  if (optIdx !== -1) {
    removeOptionFromGroup(groupIndex, optIdx)
  }
}

const estimatedNormalTotal = computed(() => {
  if (bundleType.value === 'fixed') {
    return fixedItems.value.reduce((sum, i) => sum + Math.round(i.default_price * i.quantity), 0)
  }
  return groups.value.reduce((sum, grp) => {
    const defaults = grp.options.filter((o) => o.is_default)
    const picked = defaults.length > 0 ? defaults : grp.options.slice(0, Math.max(1, grp.min_select))
    return (
      sum +
      picked
        .slice(0, Math.max(1, grp.min_select))
        .reduce((s, o) => s + Math.round(o.default_price * o.quantity) + o.upcharge_amount, 0)
    )
  }, 0)
})

async function handleSubmit() {
  fieldErrors.value = {}

  if (!name.value.trim()) {
    fieldErrors.value.name = 'Nama paket wajib diisi.'
    return
  }
  if (!sku.value.trim()) {
    fieldErrors.value.sku = 'Kode / SKU paket wajib diisi.'
    return
  }
  if (bundleType.value === 'fixed' && fixedItems.value.length === 0) {
    fieldErrors.value.items = 'Tambahkan minimal 1 produk isi paket.'
    return
  }
  if (bundleType.value === 'configurable') {
    if (groups.value.length === 0) {
      fieldErrors.value.groups = 'Tambahkan minimal 1 grup pilihan.'
      return
    }
    for (let i = 0; i < groups.value.length; i++) {
      const grp = groups.value[i]
      if (!grp || !grp.name.trim()) {
        fieldErrors.value.groups = `Nama grup ke-${i + 1} wajib diisi.`
        return
      }
      if (grp.options.length === 0) {
        fieldErrors.value.groups = `Grup "${grp.name}" wajib memiliki minimal 1 opsi produk.`
        return
      }
      if (grp.max_select < grp.min_select) {
        fieldErrors.value.groups = `Batas maksimal pilih pada grup "${grp.name}" tidak boleh kurang dari minimal pilih.`
        return
      }
    }
  }

  const payload: ProductBundlePayload = {
    name: name.value.trim(),
    sku: sku.value.trim(),
    barcode: barcode.value.trim() || null,
    description: description.value.trim() || null,
    bundle_type: bundleType.value,
    pricing_mode: pricingMode.value,
    price: pricingMode.value === 'fixed_price' ? price.value : 0,
    discount_type: pricingMode.value === 'sum_minus_discount' ? discountType.value : null,
    discount_value: pricingMode.value === 'sum_minus_discount' ? discountValue.value : 0,
    is_active: isActive.value,
    branch_ids: selectedBranchIds.value,
    ...(bundleType.value === 'fixed'
      ? {
          items: fixedItems.value.map((item, idx) => ({
            product_variant_unit_id: item.product_variant_unit_id,
            quantity: item.quantity,
            sort_order: idx,
          })),
        }
      : {
          groups: groups.value.map((grp, gIdx) => ({
            name: grp.name.trim(),
            min_select: grp.min_select,
            max_select: grp.max_select,
            sort_order: gIdx,
            options: grp.options.map((opt, oIdx) => ({
              product_variant_unit_id: opt.product_variant_unit_id,
              quantity: opt.quantity,
              upcharge_amount: opt.upcharge_amount,
              is_default: opt.is_default,
              sort_order: oIdx,
            })),
          })),
        }),
  }

  submitting.value = true
  try {
    if (isEdit.value && props.bundle) {
      const res = await bundleService.update(props.bundle.id, payload)
      toast.success(res.message || 'Paket produk berhasil diperbarui.')
    } else {
      const res = await bundleService.create(payload)
      toast.success(res.message || 'Paket produk berhasil dibuat.')
    }
    emit('saved')
    emit('update:open', false)
  } catch (err) {
    if (isAxiosError(err) && err.response?.status === 422) {
      const details = err.response.data?.error?.details ?? err.response.data?.errors ?? {}
      const mapped: Record<string, string> = {}
      for (const [k, v] of Object.entries(details)) {
        mapped[k] = Array.isArray(v) ? String(v[0]) : String(v)
      }
      fieldErrors.value = mapped
      toast.error(err.response.data?.error?.message || 'Periksa kembali isian formulir paket.')
    } else {
      toast.error('Gagal menyimpan paket produk. Silakan coba lagi.')
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-3xl p-0 gap-0 overflow-hidden flex flex-col max-h-[90vh]">
      <DialogHeader class="px-6 py-4 pr-10 border-b bg-muted/20 shrink-0">
        <DialogTitle class="text-base font-semibold tracking-tight">
          {{ isEdit ? 'Ubah Paket & Combo' : 'Buat Paket & Combo Baru' }}
        </DialogTitle>
        <DialogDescription class="text-xs text-muted-foreground">
          Stok masing-masing produk isi paket akan terpotong otomatis dari gudang cabang saat transaksi selesai.
        </DialogDescription>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto min-h-0 px-6 py-5 space-y-5">
        <!-- Info Utama -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
          <div class="space-y-1.5 sm:col-span-2">
            <Label for="bundle-name" class="text-xs font-medium">
              Nama Paket <span class="text-destructive">*</span>
            </Label>
            <Input
              id="bundle-name"
              v-model="name"
              placeholder="Contoh: Paket Lebaran / Paket Sarapan / Combo Hemat"
              class="h-9 w-full text-xs"
            />
            <p v-if="fieldErrors.name" class="text-[11px] text-destructive">{{ fieldErrors.name }}</p>
          </div>

          <div class="space-y-1.5">
            <Label for="bundle-sku" class="text-xs font-medium">
              Kode / SKU <span class="text-destructive">*</span>
            </Label>
            <Input id="bundle-sku" v-model="sku" placeholder="Contoh: PKT-001" class="h-9 w-full text-xs" />
            <p v-if="fieldErrors.sku" class="text-[11px] text-destructive">{{ fieldErrors.sku }}</p>
          </div>

          <div class="space-y-1.5">
            <Label for="bundle-barcode" class="text-xs font-medium">Barcode (Opsional)</Label>
            <Input
              id="bundle-barcode"
              v-model="barcode"
              placeholder="Scan atau ketik barcode"
              class="h-9 w-full text-xs"
            />
            <p v-if="fieldErrors.barcode" class="text-[11px] text-destructive">{{ fieldErrors.barcode }}</p>
          </div>

          <div class="space-y-1.5 sm:col-span-2">
            <Label class="text-xs font-medium">Jenis Paket</Label>
            <Select v-model="bundleType">
              <SelectTrigger class="w-full data-[size=default]:h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="fixed">Paket Tetap (1-klik di Kasir)</SelectItem>
                <SelectItem value="configurable">Paket Pilihan / Combo (Kasir pilih isi)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <Separator />

        <!-- Builder Isi Paket Tetap -->
        <div v-if="bundleType === 'fixed'" class="space-y-3">
          <div class="flex items-center justify-between gap-2">
            <div>
              <Label class="text-xs font-semibold text-foreground">Isi Produk Paket</Label>
              <p class="text-[11px] text-muted-foreground">
                Cari lalu klik beberapa produk beruntun untuk langsung masuk ke daftar.
              </p>
            </div>
            <Badge variant="secondary" class="text-[11px] tabular-nums shrink-0">
              {{ fixedItems.length }} produk
            </Badge>
          </div>

          <!-- Full-Width Multi-Click Search Bar -->
          <BundleComponentSearchBar
            :selected-ids="fixedSelectedIds"
            placeholder="Cari nama produk, SKU, atau scan barcode untuk menambahkan..."
            @select="addFixedComponent"
            @remove="removeFixedComponentByUnitId"
          />

          <p v-if="fieldErrors.items" class="text-[11px] text-destructive">{{ fieldErrors.items }}</p>

          <!-- Empty Fixed Items -->
          <div
            v-if="fixedItems.length === 0"
            class="rounded-xl border border-dashed bg-muted/15 py-6 px-4 text-center text-xs text-muted-foreground"
          >
            Belum ada isi paket. Gunakan kolom pencarian di atas untuk memilih produk.
          </div>

          <!-- Selected Fixed Items Table -->
          <div v-else class="rounded-xl border overflow-hidden bg-background">
            <Table>
              <TableHeader>
                <TableRow class="bg-muted/30 hover:bg-muted/30">
                  <TableHead class="h-8 text-[11px] font-medium">Produk & Satuan</TableHead>
                  <TableHead class="h-8 text-[11px] font-medium text-right w-28">Harga Normal</TableHead>
                  <TableHead class="h-8 text-[11px] font-medium text-center w-32">Jumlah</TableHead>
                  <TableHead class="h-8 text-[11px] font-medium text-right w-32">Subtotal</TableHead>
                  <TableHead class="h-8 w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow v-for="(item, idx) in fixedItems" :key="item.product_variant_unit_id">
                  <TableCell class="py-2.5">
                    <p class="text-xs font-medium text-foreground leading-snug">
                      {{ item.product_name }}
                      <span v-if="item.variant_name" class="text-muted-foreground font-normal">
                        · {{ item.variant_name }}
                      </span>
                    </p>
                    <p class="text-[11px] text-muted-foreground mt-0.5">
                      Satuan: {{ item.unit_name }}
                    </p>
                  </TableCell>
                  <TableCell class="py-2.5 text-right text-xs text-muted-foreground tabular-nums">
                    {{ formatRupiah(item.default_price) }}
                  </TableCell>
                  <TableCell class="py-2.5">
                    <NumberField v-model="item.quantity" class="w-full" :min="0.01" :step="1">
                      <NumberFieldContent>
                        <NumberFieldDecrement />
                        <NumberFieldInput class="h-8 text-xs tabular-nums" />
                        <NumberFieldIncrement />
                      </NumberFieldContent>
                    </NumberField>
                  </TableCell>
                  <TableCell class="py-2.5 text-right text-xs font-medium text-foreground tabular-nums">
                    {{ formatRupiah(item.default_price * item.quantity) }}
                  </TableCell>
                  <TableCell class="py-2.5 text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      class="h-8 w-8 p-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                      @click="removeFixedComponent(idx)"
                    >
                      <HugeiconsIcon :icon="Delete02Icon" :size="15" />
                    </Button>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </div>

        <!-- Builder Grup Pilihan (Combo) -->
        <div v-else class="space-y-3">
          <div class="flex items-center justify-between gap-2">
            <div>
              <Label class="text-xs font-semibold text-foreground">Grup Pilihan Combo</Label>
              <p class="text-[11px] text-muted-foreground">
                Atur grup pilihan yang dapat dipilih kasir saat transaksi.
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" class="h-8 text-xs gap-1.5" @click="addGroup">
              <HugeiconsIcon :icon="Add01Icon" :size="14" />
              Tambah Grup
            </Button>
          </div>

          <p v-if="fieldErrors.groups" class="text-[11px] text-destructive">{{ fieldErrors.groups }}</p>

          <div
            v-for="(grp, gIdx) in groups"
            :key="gIdx"
            class="rounded-xl border p-4 space-y-3 bg-card"
          >
            <div class="flex items-start gap-2">
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1 items-start">
                <div class="space-y-1">
                  <Label class="text-[11px] font-medium">Nama Grup</Label>
                  <Input v-model="grp.name" placeholder="Mis. Pilih Makanan" class="h-9 w-full text-xs" />
                </div>
                <div class="space-y-1">
                  <Label class="text-[11px] font-medium">Minimal Pilih</Label>
                  <NumberField v-model="grp.min_select" class="w-full" :min="0" :max="99" :step="1">
                    <NumberFieldContent>
                      <NumberFieldDecrement />
                      <NumberFieldInput class="h-9 text-xs tabular-nums" />
                      <NumberFieldIncrement />
                    </NumberFieldContent>
                  </NumberField>
                </div>
                <div class="space-y-1">
                  <Label class="text-[11px] font-medium">Maksimal Pilih</Label>
                  <NumberField v-model="grp.max_select" class="w-full" :min="1" :max="99" :step="1">
                    <NumberFieldContent>
                      <NumberFieldDecrement />
                      <NumberFieldInput class="h-9 text-xs tabular-nums" />
                      <NumberFieldIncrement />
                    </NumberFieldContent>
                  </NumberField>
                </div>
              </div>
              <Button
                v-if="groups.length > 1"
                type="button"
                variant="ghost"
                size="sm"
                class="h-9 w-9 p-0 mt-5 text-destructive hover:text-destructive hover:bg-destructive/10 shrink-0"
                @click="removeGroup(gIdx)"
              >
                <HugeiconsIcon :icon="Delete02Icon" :size="15" />
              </Button>
            </div>

            <!-- Inline Full-Width Search Bar for Group Options -->
            <div class="space-y-1.5">
              <div class="flex items-center justify-between">
                <span class="text-[11px] font-medium text-muted-foreground">Opsi Produk</span>
                <span class="text-[11px] text-muted-foreground tabular-nums">
                  {{ grp.options.length }} opsi terpilih
                </span>
              </div>
              <BundleComponentSearchBar
                :compact="true"
                :selected-ids="getGroupSelectedIds(grp)"
                placeholder="Cari dan klik produk untuk ditambahkan ke grup ini..."
                @select="addOptionToGroup(gIdx, $event)"
                @remove="removeOptionFromGroupByUnitId(gIdx, $event)"
              />
            </div>

            <!-- Empty Group Options -->
            <div
              v-if="grp.options.length === 0"
              class="rounded-lg border border-dashed bg-muted/15 py-4 px-3 text-center text-[11px] text-muted-foreground"
            >
              Belum ada opsi produk di grup ini. Gunakan kolom pencarian di atas untuk memilih.
            </div>

            <!-- Options Table -->
            <div v-else class="rounded-lg border overflow-hidden bg-background">
              <Table>
                <TableHeader>
                  <TableRow class="bg-muted/30 hover:bg-muted/30">
                    <TableHead class="h-8 text-[11px] font-medium">Produk & Satuan</TableHead>
                    <TableHead class="h-8 text-[11px] font-medium text-center w-28">Jumlah</TableHead>
                    <TableHead class="h-8 text-[11px] font-medium w-44">Biaya Tambahan (Upcharge)</TableHead>
                    <TableHead class="h-8 w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow v-for="(opt, oIdx) in grp.options" :key="opt.product_variant_unit_id">
                    <TableCell class="py-2">
                      <p class="text-xs font-medium text-foreground leading-snug">
                        {{ opt.product_name }}
                        <span v-if="opt.variant_name" class="text-muted-foreground font-normal">
                          · {{ opt.variant_name }}
                        </span>
                      </p>
                      <p class="text-[11px] text-muted-foreground tabular-nums mt-0.5">
                        {{ opt.unit_name }} · Normal {{ formatRupiah(opt.default_price) }}
                      </p>
                    </TableCell>
                    <TableCell class="py-2">
                      <NumberField v-model="opt.quantity" class="w-full" :min="0.01" :step="1">
                        <NumberFieldContent>
                          <NumberFieldDecrement />
                          <NumberFieldInput class="h-8 text-xs tabular-nums" />
                          <NumberFieldIncrement />
                        </NumberFieldContent>
                      </NumberField>
                    </TableCell>
                    <TableCell class="py-2">
                      <MoneyInput
                        v-model="opt.upcharge_amount"
                        class="h-8 w-full"
                        input-class="text-xs"
                        placeholder="0"
                      />
                    </TableCell>
                    <TableCell class="py-2 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        class="h-8 w-8 p-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                        @click="removeOptionFromGroup(gIdx, oIdx)"
                      >
                        <HugeiconsIcon :icon="Delete02Icon" :size="14" />
                      </Button>
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </div>
        </div>

        <Separator />

        <!-- Pengaturan Harga Paket (ditempatkan di bawah isi produk agar estimasi harga normal terlihat dahulu) -->
        <div class="rounded-xl border bg-muted/20 p-4 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <Label class="text-xs font-semibold text-foreground">Pengaturan Harga Paket</Label>
              <p class="text-[11px] text-muted-foreground">
                Tentukan harga jual atau potongan paket berdasarkan isi produk di atas.
              </p>
            </div>
            <div class="rounded-lg border border-dashed bg-background/80 px-3 py-1.5 text-right">
              <p class="text-[10px] text-muted-foreground">Estimasi total harga normal</p>
              <p class="text-sm font-semibold text-foreground tabular-nums">
                {{ formatRupiah(estimatedNormalTotal) }}
              </p>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div class="space-y-1.5">
              <Label class="text-xs font-medium">Cara Penentuan Harga</Label>
              <Select v-model="pricingMode">
                <SelectTrigger class="w-full data-[size=default]:h-9 text-xs bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="fixed_price">Harga Paket Tetap</SelectItem>
                  <SelectItem value="sum_minus_discount">Diskon dari Total Harga Komponen</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div v-if="pricingMode === 'fixed_price'" class="space-y-1.5">
              <Label class="text-xs font-medium">
                Harga Jual Paket <span class="text-destructive">*</span>
              </Label>
              <MoneyInput v-model="price" class="h-9 w-full bg-background" input-class="text-xs" placeholder="0" />
              <p v-if="fieldErrors.price" class="text-[11px] text-destructive">{{ fieldErrors.price }}</p>
              <p
                v-else-if="estimatedNormalTotal > 0 && price > 0 && price < estimatedNormalTotal"
                class="text-[11px] text-emerald-600 tabular-nums"
              >
                Hemat {{ formatRupiah(estimatedNormalTotal - price) }} dari harga normal
              </p>
            </div>

            <div v-else class="space-y-1.5">
              <Label class="text-xs font-medium">Jenis Potongan Paket</Label>
              <Select v-model="discountType">
                <SelectTrigger class="w-full data-[size=default]:h-9 text-xs bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="percentage">Persentase (%)</SelectItem>
                  <SelectItem value="fixed">Nominal Potongan (Rp)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div v-if="pricingMode === 'sum_minus_discount'" class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div class="space-y-1.5">
              <Label class="text-xs font-medium">
                {{ discountType === 'percentage' ? 'Persentase Diskon (%)' : 'Nominal Diskon (Rp)' }}
              </Label>
              <NumberField
                v-if="discountType === 'percentage'"
                v-model="discountValue"
                class="w-full"
                :min="0"
                :max="100"
                :step="1"
              >
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput class="h-9 text-xs tabular-nums bg-background" />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
              <MoneyInput
                v-else
                v-model="discountValue"
                class="h-9 w-full bg-background"
                input-class="text-xs"
                placeholder="0"
              />
              <p v-if="fieldErrors.discount_value" class="text-[11px] text-destructive">
                {{ fieldErrors.discount_value }}
              </p>
            </div>
          </div>
        </div>

        <Separator />

        <!-- Ketersediaan Cabang & Status -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
          <div class="space-y-1.5">
            <Label class="text-xs font-medium">Tersedia di Cabang</Label>
            <MultiSelectCombobox
              :model-value="selectedBranchIds"
              :options="branchComboboxOptions"
              placeholder="Pilih cabang aktif..."
              search-placeholder="Cari nama cabang..."
              empty-text="Cabang tidak ditemukan."
              selected-label="cabang dipilih"
              :max-visible-chips="2"
              side="top"
              @update:model-value="handleBranchModelUpdate"
            />
          </div>

          <div class="space-y-1.5">
            <Label class="text-xs font-medium">Status Paket</Label>
            <div class="flex items-center justify-between rounded-lg border px-3 h-9 bg-background">
              <span class="text-xs text-foreground">Aktif di Kasir POS</span>
              <Switch v-model="isActive" />
            </div>
          </div>
        </div>
      </div>

      <!-- Footer -->
      <div class="px-6 py-3.5 border-t bg-muted/25 flex items-center justify-between gap-3 shrink-0">
        <Button type="button" variant="outline" class="h-9" :disabled="submitting" @click="emit('update:open', false)">
          Batal
        </Button>
        <Button type="button" class="h-9" :disabled="submitting" @click="handleSubmit">
          {{ submitting ? 'Menyimpan...' : isEdit ? 'Simpan Perubahan' : 'Simpan Paket' }}
        </Button>
      </div>
    </DialogContent>
  </Dialog>
</template>
