<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { Loader2, Pencil, Plus, RefreshCw, Star, Trash2 } from '@lucide/vue'
import { toast } from 'vue-sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import ComboboxSelect from '@/components/ui/combobox/ComboboxSelect.vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import MoneyInput from '@/components/ui/input-group/MoneyInput.vue'
import ServerComboBox from '@/components/server-combobox/ServerComboBox.vue'
import type { ComboboxFetcher } from '@/core/composables/useComboBox'
import { useCan } from '@/core/composables/useCan'
import { normalizeError } from '@/lib/errors'
import { goodsReceiptService } from '../../services/goods-receipt.service'
import { purchaseOrderService } from '../../services/purchase-order.service'
import {
  supplierCatalogService,
  type SupplierCatalogEntry,
} from '../../services/supplier-catalog.service'
import type { GoodsReceiptProductOption } from '../../types/goods-receipt.types'

const { can } = useCan()
const suppliers = ref<Array<{ id: number; name: string; code: string | null }>>([])
const selectedSupplierId = ref('')
const search = ref('')
const loading = ref(false)
const entries = ref<SupplierCatalogEntry[]>([])

const dialogOpen = ref(false)
const saving = ref(false)
const editingEntry = ref<SupplierCatalogEntry | null>(null)
const selectedProductOption = ref<GoodsReceiptProductOption | undefined>(undefined)

const form = reactive({
  selection: '' as string | null,
  product_id: null as number | null,
  supplier_sku: '',
  contract_price: '' as number | string,
  min_order_qty: '' as number | string,
  lead_time_days: '' as number | string,
  is_preferred: false,
})

const currencyFormat = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})
const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' })

const supplierOptions = computed(() =>
  suppliers.value.map(s => ({
    value: String(s.id),
    label: `${s.name}${s.code ? ` (${s.code})` : ''}`,
  })),
)

const canEdit = computed(() => can('purchase.order.create') || can('purchase.order.update'))

const fetchProducts: ComboboxFetcher = (q, params, opts) =>
  goodsReceiptService.searchProductUnits(q, params, opts)

async function loadSuppliers() {
  try {
    const options = await purchaseOrderService.getOptions()
    suppliers.value = options.suppliers
    if (!selectedSupplierId.value && options.suppliers.length > 0) {
      selectedSupplierId.value = String(options.suppliers[0]!.id)
    }
  } catch (err) {
    toast.error(normalizeError(err).message)
  }
}

async function fetchCatalog() {
  const sid = Number(selectedSupplierId.value)
  if (!sid) {
    entries.value = []
    return
  }
  loading.value = true
  try {
    entries.value = await supplierCatalogService.list(sid, search.value.trim() || undefined)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    loading.value = false
  }
}

function openCreate() {
  editingEntry.value = null
  selectedProductOption.value = undefined
  Object.assign(form, {
    selection: '',
    product_id: null,
    supplier_sku: '',
    contract_price: '',
    min_order_qty: '',
    lead_time_days: '',
    is_preferred: false,
  })
  dialogOpen.value = true
}

function openEdit(entry: SupplierCatalogEntry) {
  editingEntry.value = entry
  selectedProductOption.value = undefined
  Object.assign(form, {
    selection: String(entry.product_id),
    product_id: entry.product_id,
    supplier_sku: entry.supplier_sku ?? '',
    contract_price: entry.contract_price ?? '',
    min_order_qty: entry.min_order_qty ?? '',
    lead_time_days: entry.lead_time_days ?? '',
    is_preferred: entry.is_preferred,
  })
  dialogOpen.value = true
}

function onSelectProduct(option: GoodsReceiptProductOption | null) {
  if (!option) {
    form.product_id = null
    selectedProductOption.value = undefined
    return
  }
  selectedProductOption.value = option
  form.product_id = option.product_id
}

async function handleSave() {
  const sid = Number(selectedSupplierId.value)
  if (!sid || !form.product_id) {
    toast.warning('Pilih supplier dan produk terlebih dahulu.')
    return
  }
  saving.value = true
  try {
    await supplierCatalogService.upsert(sid, {
      product_id: form.product_id,
      supplier_sku: form.supplier_sku.trim() || null,
      contract_price: form.contract_price === '' ? null : Number(form.contract_price),
      min_order_qty: form.min_order_qty === '' ? null : Number(form.min_order_qty),
      lead_time_days: form.lead_time_days === '' ? null : Number(form.lead_time_days),
      is_preferred: form.is_preferred,
    })
    toast.success('Katalog harga supplier berhasil disimpan.')
    dialogOpen.value = false
    await fetchCatalog()
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    saving.value = false
  }
}

async function handleDelete(entry: SupplierCatalogEntry) {
  try {
    await supplierCatalogService.remove(entry.supplier_id, entry.product_id)
    toast.success(`Produk ${entry.product_name} dihapus dari katalog supplier.`)
    await fetchCatalog()
  } catch (err) {
    toast.error(normalizeError(err).message)
  }
}

watch(selectedSupplierId, () => {
  fetchCatalog()
})

onMounted(loadSuppliers)
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold tracking-tight">Katalog Harga Supplier</h1>
        <p class="text-sm text-muted-foreground">
          Kelola harga kontrak, harga beli terakhir, MOQ, dan estimasi lead time pengiriman per supplier.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <Button v-if="canEdit && selectedSupplierId" @click="openCreate">
          <Plus class="mr-1.5 size-4" />
          Tambah Produk Katalog
        </Button>
      </div>
    </div>

    <div class="rounded-xl border bg-card shadow-sm">
      <div class="flex flex-wrap items-end gap-3 border-b p-4">
        <div class="w-full sm:w-72">
          <label class="mb-1 block text-xs font-medium text-muted-foreground">Pilih Supplier</label>
          <ComboboxSelect
            v-model="selectedSupplierId"
            :options="supplierOptions"
            placeholder="Pilih supplier..."
            search-placeholder="Cari supplier..."
          />
        </div>
        <div class="w-full sm:w-64">
          <label class="mb-1 block text-xs font-medium text-muted-foreground">Cari Produk / SKU Supplier</label>
          <Input
            v-model="search"
            placeholder="Ketik nama produk atau SKU..."
            @keyup.enter="fetchCatalog"
          />
        </div>
        <Button variant="outline" :disabled="loading || !selectedSupplierId" @click="fetchCatalog">
          <RefreshCw class="mr-1.5 size-4" :class="{ 'animate-spin': loading }" />
          Muat Ulang
        </Button>
      </div>

      <div v-if="loading" class="flex items-center justify-center py-14 text-muted-foreground">
        <Loader2 class="mr-2 size-5 animate-spin" />
        Memuat katalog supplier...
      </div>

      <div v-else class="overflow-x-auto">
        <table class="w-full min-w-[900px] text-sm">
          <thead class="bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              <th class="p-3.5">Produk</th>
              <th class="p-3.5">SKU Supplier</th>
              <th class="p-3.5 text-right">Harga Kontrak</th>
              <th class="p-3.5 text-right">Harga Beli Terakhir</th>
              <th class="p-3.5 text-right">MOQ</th>
              <th class="p-3.5 text-center">Lead Time</th>
              <th class="p-3.5 text-center">Prioritas</th>
              <th class="p-3.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody class="divide-y">
            <tr v-if="!selectedSupplierId">
              <td colspan="8" class="p-10 text-center text-muted-foreground">
                Pilih supplier untuk menampilkan katalog harganya.
              </td>
            </tr>
            <tr v-else-if="entries.length === 0">
              <td colspan="8" class="p-10 text-center text-muted-foreground">
                Belum ada produk pada katalog supplier ini.
              </td>
            </tr>
            <tr v-for="entry in entries" :key="entry.id" class="hover:bg-muted/20">
              <td class="p-3.5 font-medium">{{ entry.product_name }}</td>
              <td class="p-3.5 text-xs text-muted-foreground">{{ entry.supplier_sku || '—' }}</td>
              <td class="p-3.5 text-right font-semibold text-primary">
                {{ entry.contract_price !== null ? currencyFormat.format(Number(entry.contract_price)) : '—' }}
              </td>
              <td class="p-3.5 text-right">
                <div v-if="entry.last_purchase_price !== null">
                  <div class="font-medium">{{ currencyFormat.format(Number(entry.last_purchase_price)) }}</div>
                  <div v-if="entry.last_purchased_at" class="text-[11px] text-muted-foreground">
                    {{ dateFormat.format(new Date(entry.last_purchased_at)) }}
                  </div>
                </div>
                <span v-else class="text-muted-foreground">—</span>
              </td>
              <td class="p-3.5 text-right">
                {{ entry.min_order_qty !== null ? Number(entry.min_order_qty) : '—' }}
              </td>
              <td class="p-3.5 text-center">
                {{ entry.lead_time_days !== null ? `${entry.lead_time_days} hari` : '—' }}
              </td>
              <td class="p-3.5 text-center">
                <Badge v-if="entry.is_preferred" variant="default" class="gap-1">
                  <Star class="size-3" /> Utama
                </Badge>
                <span v-else class="text-xs text-muted-foreground">—</span>
              </td>
              <td class="p-3.5 text-right">
                <div v-if="canEdit" class="flex justify-end gap-1">
                  <Button size="sm" variant="ghost" @click="openEdit(entry)">
                    <Pencil class="size-3.5" />
                  </Button>
                  <Button size="sm" variant="ghost" class="text-destructive hover:text-destructive" @click="handleDelete(entry)">
                    <Trash2 class="size-3.5" />
                  </Button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <Dialog v-model:open="dialogOpen">
      <DialogContent class="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{{ editingEntry ? `Ubah Katalog: ${editingEntry.product_name}` : 'Tambah Produk ke Katalog Supplier' }}</DialogTitle>
          <DialogDescription>
            Harga kontrak menjadi prioritas utama saat pengisian otomatis harga beli di PO dan GR.
          </DialogDescription>
        </DialogHeader>

        <div class="space-y-4 py-2">
          <Field v-if="!editingEntry">
            <FieldLabel required>Produk</FieldLabel>
            <ServerComboBox
              v-model="form.selection"
              :fetcher="fetchProducts"
              value-key="selection"
              label-key="label"
              placeholder="Cari produk..."
              search-placeholder="Ketik nama produk atau SKU..."
              :initial-option="selectedProductOption"
              @select="onSelectProduct($event as GoodsReceiptProductOption | null)"
            />
          </Field>

          <div class="grid gap-3 sm:grid-cols-2">
            <Field>
              <FieldLabel>SKU Supplier (Opsional)</FieldLabel>
              <Input v-model="form.supplier_sku" maxlength="100" placeholder="Kode barang di supplier" />
            </Field>
            <Field>
              <FieldLabel>Harga Kontrak / Satuan Dasar</FieldLabel>
              <MoneyInput v-model="form.contract_price" placeholder="0" />
            </Field>
            <Field>
              <FieldLabel>Min. Order Qty (MOQ)</FieldLabel>
              <Input v-model="form.min_order_qty" type="number" min="0" step="1" placeholder="Opsional" />
            </Field>
            <Field>
              <FieldLabel>Lead Time (Hari)</FieldLabel>
              <Input v-model="form.lead_time_days" type="number" min="0" step="1" placeholder="Mis. 3" />
            </Field>
          </div>

          <label class="flex items-center gap-2 text-sm cursor-pointer pt-1">
            <Checkbox v-model:checked="form.is_preferred" />
            <span>Jadikan Supplier Utama (Prioritas) untuk produk ini</span>
          </label>
        </div>

        <DialogFooter>
          <Button variant="outline" :disabled="saving" @click="dialogOpen = false">Batal</Button>
          <Button :disabled="saving" @click="handleSave">
            <Loader2 v-if="saving" class="mr-1.5 size-4 animate-spin" />
            Simpan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
