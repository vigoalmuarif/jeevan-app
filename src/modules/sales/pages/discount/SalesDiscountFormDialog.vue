<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Separator } from '@/components/ui/separator'
import { MoneyInput } from '@/components/ui/input-group'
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { discountService } from '../../services/discount.service'
import type {
  DiscountScope,
  PosBranchOption,
  SalesDiscount,
  SalesOrderType,
} from '../../types/sales.types'
import { extractApiError } from '../../utils/format'

const props = defineProps<{
  open: boolean
  editing: SalesDiscount | null
  branches: PosBranchOption[]
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'saved'): void
}>()

const saving = ref(false)
const fieldErrors = ref<Record<string, string[]>>({})

const form = reactive({
  code: '',
  name: '',
  description: '',
  scope: 'both' as DiscountScope,
  discount_type: 'percentage' as 'percentage' | 'fixed',
  discount_value: 10 as number | '',
  max_discount_amount: '' as number | '',
  min_order_amount: '' as number | '',
  requires_pin: false,
  requires_reason: false,
  branch_ids: [] as number[],
  order_types: [] as SalesOrderType[],
  is_active: true,
  sort_order: 0,
})

const ORDER_TYPE_OPTIONS: Array<{ value: SalesOrderType; label: string }> = [
  { value: 'retail', label: 'Reguler / Retail' },
  { value: 'dine_in', label: 'Dine-in' },
  { value: 'takeaway', label: 'Takeaway' },
  { value: 'delivery', label: 'Delivery' },
]

const isEditing = computed(() => Boolean(props.editing))

function resetForm() {
  fieldErrors.value = {}
  if (props.editing) {
    form.code = props.editing.code
    form.name = props.editing.name
    form.description = props.editing.description ?? ''
    form.scope = props.editing.scope
    form.discount_type = props.editing.discount_type
    form.discount_value = Number(props.editing.discount_value)
    form.max_discount_amount = props.editing.max_discount_amount ?? ''
    form.min_order_amount = props.editing.min_order_amount ?? ''
    form.requires_pin = Boolean(props.editing.requires_pin)
    form.requires_reason = Boolean(props.editing.requires_reason)
    form.branch_ids = Array.isArray(props.editing.branch_ids) ? [...props.editing.branch_ids] : []
    form.order_types = Array.isArray(props.editing.order_types) ? [...props.editing.order_types] : []
    form.is_active = Boolean(props.editing.is_active)
    form.sort_order = Number(props.editing.sort_order ?? 0)
  } else {
    form.code = ''
    form.name = ''
    form.description = ''
    form.scope = 'both'
    form.discount_type = 'percentage'
    form.discount_value = 10
    form.max_discount_amount = ''
    form.min_order_amount = ''
    form.requires_pin = false
    form.requires_reason = false
    form.branch_ids = []
    form.order_types = []
    form.is_active = true
    form.sort_order = 0
  }
}

watch(
  () => [props.open, props.editing],
  ([isOpen]) => {
    if (isOpen) resetForm()
  },
  { immediate: true },
)

function toggleBranch(branchId: number) {
  if (form.branch_ids.includes(branchId)) {
    form.branch_ids = form.branch_ids.filter((id) => id !== branchId)
  } else {
    form.branch_ids = [...form.branch_ids, branchId]
  }
}

function toggleOrderType(type: SalesOrderType) {
  if (form.order_types.includes(type)) {
    form.order_types = form.order_types.filter((t) => t !== type)
  } else {
    form.order_types = [...form.order_types, type]
  }
}

function firstError(field: string): string | null {
  return fieldErrors.value[field]?.[0] ?? null
}

async function handleSubmit() {
  saving.value = true
  fieldErrors.value = {}
  try {
    const payload = {
      code: form.code.trim().toUpperCase(),
      name: form.name.trim(),
      description: form.description.trim() || null,
      scope: form.scope,
      discount_type: form.discount_type,
      discount_value: Number(form.discount_value || 0),
      max_discount_amount:
        form.discount_type === 'percentage' && form.max_discount_amount !== '' && Number(form.max_discount_amount) > 0
          ? Number(form.max_discount_amount)
          : null,
      min_order_amount:
        form.min_order_amount !== '' && Number(form.min_order_amount) > 0
          ? Number(form.min_order_amount)
          : null,
      requires_pin: form.requires_pin,
      requires_reason: form.requires_reason,
      branch_ids: form.branch_ids.length > 0 ? form.branch_ids : null,
      order_types: form.order_types.length > 0 ? form.order_types : null,
      is_active: form.is_active,
      sort_order: Number(form.sort_order || 0),
    }

    if (props.editing) {
      const res = await discountService.update(props.editing.id, payload)
      toast.success(res.message || 'Master diskon berhasil diperbarui.')
    } else {
      const res = await discountService.create(payload)
      toast.success(res.message || 'Master diskon berhasil dibuat.')
    }

    emit('saved')
    emit('update:open', false)
  } catch (err: unknown) {
    const maybeAxios = err as { response?: { status?: number; data?: { errors?: Record<string, string[]> } } }
    if (maybeAxios?.response?.status === 422 && maybeAxios.response.data?.errors) {
      fieldErrors.value = maybeAxios.response.data.errors
    }
    toast.error(extractApiError(err, 'Gagal menyimpan master diskon.'))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-xl p-0 gap-0 overflow-hidden max-h-[90vh] flex flex-col">
      <DialogHeader class="px-6 py-4 border-b bg-muted/30 shrink-0">
        <DialogTitle class="text-base font-semibold tracking-tight">
          {{ isEditing ? 'Ubah Master Diskon' : 'Tambah Master Diskon' }}
        </DialogTitle>
        <DialogDescription class="text-xs">
          Pilihan diskon yang bisa langsung dipakai kasir saat transaksi, lengkap dengan batas potongan dan izin PIN.
        </DialogDescription>
      </DialogHeader>

      <form class="flex-1 overflow-y-auto px-6 py-5 space-y-5" @submit.prevent="handleSubmit">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
          <div class="space-y-1.5">
            <Label for="disc-code" class="text-xs font-medium">Kode Diskon *</Label>
            <Input
              id="disc-code"
              v-model="form.code"
              placeholder="Contoh: STAFF20"
              class="h-9 w-full text-xs uppercase font-sans tracking-tight"
              :aria-invalid="Boolean(firstError('code'))"
              required
            />
            <p v-if="firstError('code')" class="text-[11px] text-destructive">{{ firstError('code') }}</p>
          </div>
          <div class="sm:col-span-2 space-y-1.5">
            <Label for="disc-name" class="text-xs font-medium">Nama Diskon *</Label>
            <Input
              id="disc-name"
              v-model="form.name"
              placeholder="Contoh: Diskon Karyawan 20%"
              class="h-9 w-full text-xs"
              :aria-invalid="Boolean(firstError('name'))"
              required
            />
            <p v-if="firstError('name')" class="text-[11px] text-destructive">{{ firstError('name') }}</p>
          </div>
        </div>

        <div class="space-y-1.5">
          <Label for="disc-desc" class="text-xs font-medium">Deskripsi Singkat</Label>
          <Textarea
            id="disc-desc"
            v-model="form.description"
            rows="2"
            placeholder="Catatan syarat penggunaan diskon untuk panduan kasir..."
            class="w-full text-xs resize-none"
          />
        </div>

        <Separator />

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
          <div class="space-y-1.5">
            <Label class="text-xs font-medium">Cakupan Diskon *</Label>
            <Select v-model="form.scope">
              <SelectTrigger class="w-full data-[size=default]:h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="both">Item &amp; Nota</SelectItem>
                <SelectItem value="order">Per Nota</SelectItem>
                <SelectItem value="item">Per Item</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div class="space-y-1.5">
            <Label class="text-xs font-medium">Tipe Potongan *</Label>
            <Select v-model="form.discount_type">
              <SelectTrigger class="w-full data-[size=default]:h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="percentage">Persentase (%)</SelectItem>
                <SelectItem value="fixed">Nominal (Rp)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div class="space-y-1.5">
            <Label class="text-xs font-medium">
              {{ form.discount_type === 'percentage' ? 'Nilai (%) *' : 'Nilai Nominal (Rp) *' }}
            </Label>
            <NumberField
              v-if="form.discount_type === 'percentage'"
              class="w-full"
              :model-value="Number(form.discount_value || 0)"
              :min="0.01"
              :max="100"
              :step="1"
              @update:model-value="(val) => { form.discount_value = val ?? 0 }"
            >
              <NumberFieldContent>
                <NumberFieldDecrement />
                <NumberFieldInput class="h-9 text-xs tabular-nums" />
                <NumberFieldIncrement />
              </NumberFieldContent>
            </NumberField>
            <MoneyInput
              v-else
              v-model="form.discount_value"
              class="h-9 w-full"
              input-class="text-xs"
              placeholder="10.000"
              :aria-invalid="Boolean(firstError('discount_value'))"
            />
            <p v-if="firstError('discount_value')" class="text-[11px] text-destructive">
              {{ firstError('discount_value') }}
            </p>
          </div>
        </div>

        <div
          :class="
            form.discount_type === 'percentage'
              ? 'grid grid-cols-1 sm:grid-cols-2 gap-4 items-start'
              : 'grid grid-cols-1 gap-4 items-start'
          "
        >
          <div v-if="form.discount_type === 'percentage'" class="space-y-1.5">
            <Label class="text-xs font-medium">Maksimal Potongan (Opsional)</Label>
            <MoneyInput
              v-model="form.max_discount_amount"
              class="h-9 w-full"
              input-class="text-xs"
              placeholder="Tanpa batas"
            />
            <p class="text-[11px] text-muted-foreground">Batas atas rupiah untuk diskon persentase.</p>
          </div>

          <div class="space-y-1.5">
            <Label class="text-xs font-medium">Minimal Belanja (Opsional)</Label>
            <MoneyInput
              v-model="form.min_order_amount"
              class="h-9 w-full"
              input-class="text-xs"
              placeholder="Tanpa minimal"
            />
            <p class="text-[11px] text-muted-foreground">Berlaku saat diskon dipakai untuk keseluruhan nota.</p>
          </div>
        </div>

        <Separator />

        <div class="space-y-3">
          <p class="text-xs font-semibold text-foreground">Keamanan &amp; Batas Kasir</p>
          <div class="flex items-center justify-between gap-3">
            <div>
              <Label for="disc-req-pin" class="text-xs font-medium cursor-pointer">Wajib PIN Supervisor</Label>
              <p class="text-[11px] text-muted-foreground">Kasir harus memasukkan PIN 6 digit Owner/Supervisor saat pembayaran.</p>
            </div>
            <Switch id="disc-req-pin" v-model="form.requires_pin" />
          </div>
          <div class="flex items-center justify-between gap-3">
            <div>
              <Label for="disc-req-reason" class="text-xs font-medium cursor-pointer">Wajib Pilih / Isi Alasan Diskon</Label>
              <p class="text-[11px] text-muted-foreground">Kasir wajib memilih atau menulis alasan agar tercatat di laporan transaksi.</p>
            </div>
            <Switch id="disc-req-reason" v-model="form.requires_reason" />
          </div>
          <div class="flex items-center justify-between gap-3">
            <div>
              <Label for="disc-active" class="text-xs font-medium cursor-pointer">Status Aktif</Label>
              <p class="text-[11px] text-muted-foreground">Diskon nonaktif tidak tampil di layar kasir POS.</p>
            </div>
            <Switch id="disc-active" v-model="form.is_active" />
          </div>
        </div>

        <Separator />

        <div class="space-y-3">
          <div v-if="branches.length > 0" class="space-y-1.5">
            <Label class="text-xs font-medium">Batasi Cabang (Kosongkan = Semua Cabang)</Label>
            <div class="flex flex-wrap gap-1.5">
              <Button
                v-for="b in branches"
                :key="b.id"
                type="button"
                size="xs"
                :variant="form.branch_ids.includes(b.id) ? 'default' : 'outline'"
                class="rounded-full text-[11px]"
                @click="toggleBranch(b.id)"
              >
                {{ b.name }}
              </Button>
            </div>
          </div>

          <div class="space-y-1.5">
            <Label class="text-xs font-medium">Batasi Tipe Pesanan (Kosongkan = Semua Tipe)</Label>
            <div class="flex flex-wrap gap-1.5">
              <Button
                v-for="ot in ORDER_TYPE_OPTIONS"
                :key="ot.value"
                type="button"
                size="xs"
                :variant="form.order_types.includes(ot.value) ? 'default' : 'outline'"
                class="rounded-full text-[11px]"
                @click="toggleOrderType(ot.value)"
              >
                {{ ot.label }}
              </Button>
            </div>
          </div>
        </div>
      </form>

      <DialogFooter class="mx-0 mb-0 rounded-none px-6 py-4 border-t bg-muted/30 shrink-0 sm:items-center gap-2.5">
        <Button type="button" variant="outline" class="h-9 px-4" :disabled="saving" @click="emit('update:open', false)">
          Batal
        </Button>
        <Button type="button" class="h-9 px-5" :disabled="saving" @click="handleSubmit">
          {{ saving ? 'Menyimpan...' : isEditing ? 'Simpan Perubahan' : 'Simpan Diskon' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
