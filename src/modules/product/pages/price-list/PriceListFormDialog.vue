<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Sparkles, Tag } from '@lucide/vue'
import { normalizeError } from '@/lib/errors'
import { priceListService, type PriceList, type PriceRoundingMode } from '../../services/price-list.service'

const props = defineProps<{
  open: boolean
  editing: PriceList | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  saved: [item: PriceList]
}>()

const saving = ref(false)
const name = ref('')
const code = ref('')
const defaultMarkupPercent = ref<string | number>('')
const roundingUnit = ref<string>('0')
const roundingMode = ref<PriceRoundingMode>('up')
const description = ref('')
const isDefault = ref(false)
const isActive = ref(true)

const isEdit = computed(() => Boolean(props.editing))

const QUICK_PRESETS = [
  { name: 'GoFood', code: 'GOFOOD', markup: '20', rounding: '500', mode: 'up' as PriceRoundingMode, desc: 'Markup otomatis +20% (bulat ke atas Rp 500) untuk GoFood' },
  { name: 'ShopeeFood', code: 'SHOPEEFOOD', markup: '25', rounding: '500', mode: 'up' as PriceRoundingMode, desc: 'Markup otomatis +25% (bulat ke atas Rp 500) untuk ShopeeFood' },
  { name: 'GrabFood', code: 'GRABFOOD', markup: '20', rounding: '500', mode: 'up' as PriceRoundingMode, desc: 'Markup otomatis +20% (bulat ke atas Rp 500) untuk GrabFood' },
  { name: 'Online Delivery', code: 'DELIVERY', markup: '20', rounding: '500', mode: 'up' as PriceRoundingMode, desc: 'Satu tarif seragam untuk semua platform delivery' },
  { name: 'Member / VIP', code: 'MEMBER', markup: '-5', rounding: '0', mode: 'nearest' as PriceRoundingMode, desc: 'Diskon otomatis 5% untuk pelanggan member' },
]

function applyPreset(preset: (typeof QUICK_PRESETS)[number]) {
  name.value = preset.name
  code.value = preset.code
  defaultMarkupPercent.value = preset.markup
  roundingUnit.value = preset.rounding
  roundingMode.value = preset.mode
  description.value = preset.desc
}

const hasActiveMarkup = computed(() => {
  const raw = String(defaultMarkupPercent.value ?? '').trim()
  if (raw === '') return false
  const pct = Number(raw)
  return !Number.isNaN(pct) && Math.abs(pct) > 0
})

const PREVIEW_BASE_PRICE = 23000

const previewRawPrice = computed(() => {
  if (!hasActiveMarkup.value) return PREVIEW_BASE_PRICE
  const pct = Number(String(defaultMarkupPercent.value).trim())
  return Math.max(0, Math.round(PREVIEW_BASE_PRICE * (1 + pct / 100)))
})

const previewPrice = computed(() => {
  const raw = previewRawPrice.value
  const step = Number(roundingUnit.value || 0)
  if (!hasActiveMarkup.value || step <= 0) return raw
  const ratio = raw / step
  if (roundingMode.value === 'up') return Math.ceil(ratio - 1e-9) * step
  if (roundingMode.value === 'down') return Math.floor(ratio + 1e-9) * step
  return Math.round(ratio) * step
})

watch(
  () => [props.open, props.editing] as const,
  ([open, item]) => {
    if (!open) return
    if (item) {
      name.value = item.name
      code.value = item.code ?? ''
      defaultMarkupPercent.value =
        item.default_markup_percent !== null && item.default_markup_percent !== undefined
          ? String(item.default_markup_percent)
          : ''
      roundingUnit.value = item.rounding_unit ? String(item.rounding_unit) : '0'
      roundingMode.value = item.rounding_mode ?? 'up'
      description.value = item.description ?? ''
      isDefault.value = Boolean(item.is_default)
      isActive.value = Boolean(item.is_active)
    } else {
      name.value = ''
      code.value = ''
      defaultMarkupPercent.value = ''
      roundingUnit.value = '0'
      roundingMode.value = 'up'
      description.value = ''
      isDefault.value = false
      isActive.value = true
    }
  },
  { immediate: true },
)

async function handleSubmit() {
  if (!name.value.trim()) {
    toast.error('Nama daftar harga wajib diisi.')
    return
  }

  let parsedMarkup: number | null = null
  const rawMarkup = String(defaultMarkupPercent.value ?? '').trim()
  if (rawMarkup !== '') {
    const num = Number(rawMarkup)
    if (Number.isNaN(num) || num < -99 || num > 1000) {
      toast.error('Markup/diskon default harus berupa angka antara -99% hingga 1000%.')
      return
    }
    parsedMarkup = num
  }

  saving.value = true
  try {
    const parsedStep = Number(roundingUnit.value || 0)
    const payload = {
      name: name.value.trim(),
      code: code.value.trim() ? code.value.trim().toUpperCase() : null,
      default_markup_percent: parsedMarkup,
      rounding_unit: parsedMarkup !== null && parsedStep > 0 ? parsedStep : null,
      rounding_mode: parsedMarkup !== null && parsedStep > 0 ? roundingMode.value : null,
      description: description.value.trim() || null,
      is_default: isDefault.value,
      is_active: isActive.value,
    }

    const saved = props.editing
      ? await priceListService.update(props.editing.id, payload)
      : await priceListService.create(payload)

    toast.success(props.editing ? 'Daftar harga berhasil diperbarui.' : 'Daftar harga berhasil dibuat.')
    emit('saved', saved)
    emit('update:open', false)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2">
          <Tag class="w-4 h-4 text-primary" />
          {{ isEdit ? 'Edit Daftar Harga' : 'Buat Daftar Harga Baru' }}
        </DialogTitle>
        <DialogDescription>
          Daftar harga dapat digunakan untuk channel F&amp;B (GoFood, ShopeeFood, GrabFood, Dine-in) maupun tier pelanggan (Grosir, Member).
        </DialogDescription>
      </DialogHeader>

      <div class="space-y-4 py-1">
        <!-- Quick Presets (only on create) -->
        <div v-if="!isEdit" class="space-y-1.5">
          <Label class="text-[11px] text-muted-foreground flex items-center gap-1">
            <Sparkles class="w-3 h-3 text-primary" />
            Isi cepat dari template:
          </Label>
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="preset in QUICK_PRESETS"
              :key="preset.code"
              type="button"
              class="inline-flex items-center gap-1 rounded-full border border-border/80 bg-muted/40 px-2.5 py-1 text-[11px] font-medium hover:border-primary/60 hover:bg-primary/5 transition-colors"
              @click="applyPreset(preset)"
            >
              <span>{{ preset.name }}</span>
              <span class="text-muted-foreground">({{ Number(preset.markup) > 0 ? `+${preset.markup}%` : `${preset.markup}%` }})</span>
            </button>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div class="sm:col-span-2 space-y-1.5">
            <Label for="pl-name" class="text-xs font-semibold">Nama Daftar Harga *</Label>
            <Input
              id="pl-name"
              v-model="name"
              placeholder="Contoh: GoFood, ShopeeFood, Online Delivery"
              class="h-9 text-xs"
            />
          </div>
          <div class="space-y-1.5">
            <Label for="pl-code" class="text-xs font-semibold">Kode (Opsional)</Label>
            <Input
              id="pl-code"
              v-model="code"
              placeholder="GOFOOD"
              class="h-9 text-xs uppercase"
            />
          </div>
        </div>

        <div class="space-y-3 rounded-xl border border-border/80 bg-muted/20 p-3.5">
          <div class="flex items-center justify-between gap-2">
            <Label for="pl-markup" class="text-xs font-semibold">Markup / Diskon Otomatis (%)</Label>
            <Badge variant="outline" class="text-[10px]">Opsional</Badge>
          </div>
          <div class="flex items-center gap-2">
            <Input
              id="pl-markup"
              v-model="defaultMarkupPercent"
              type="number"
              min="-99"
              max="1000"
              step="0.5"
              placeholder="0 (tanpa markup otomatis)"
              class="h-9 w-40 text-xs tabular-nums bg-background"
            />
            <span class="text-xs text-muted-foreground">% dari harga dasar</span>
          </div>

          <!-- Rounding Controls (shown when markup is active) -->
          <div v-if="hasActiveMarkup" class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 border-t border-border/60">
            <div class="space-y-1">
              <Label class="text-[11px] font-medium text-muted-foreground">Pembulatan Harga</Label>
              <Select v-model="roundingUnit">
                <SelectTrigger class="h-8.5 w-full text-xs bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">Tanpa pembulatan</SelectItem>
                  <SelectItem value="100">Kelipatan Rp 100</SelectItem>
                  <SelectItem value="500">Kelipatan Rp 500</SelectItem>
                  <SelectItem value="1000">Kelipatan Rp 1.000</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div v-if="Number(roundingUnit) > 0" class="space-y-1">
              <Label class="text-[11px] font-medium text-muted-foreground">Arah Pembulatan</Label>
              <Select v-model="roundingMode">
                <SelectTrigger class="h-8.5 w-full text-xs bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="up">Ke Atas (disarankan Ojol)</SelectItem>
                  <SelectItem value="nearest">Terdekat</SelectItem>
                  <SelectItem value="down">Ke Bawah</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <p class="text-[11px] text-muted-foreground leading-relaxed">
            Simulasi harga dasar <strong>Rp 23.000</strong> →
            <template v-if="hasActiveMarkup && Number(roundingUnit) > 0 && previewRawPrice !== previewPrice">
              <span class="line-through opacity-75">
                {{ new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(previewRawPrice) }}
              </span>
              →
            </template>
            <strong class="text-foreground">
              {{ new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(previewPrice) }}
            </strong>.
            Gunakan angka negatif (mis. <code>-10</code>) untuk diskon.
          </p>
        </div>

        <div class="space-y-1.5">
          <Label for="pl-desc" class="text-xs font-semibold">Catatan / Deskripsi</Label>
          <Input
            id="pl-desc"
            v-model="description"
            placeholder="Misal: Dipakai untuk order GoFood & GrabFood"
            class="h-9 text-xs"
          />
        </div>

        <div class="flex items-center justify-between gap-4 pt-1">
          <div>
            <Label for="pl-active" class="text-xs font-medium cursor-pointer">Status Aktif</Label>
            <p class="text-[11px] text-muted-foreground">Daftar harga aktif dapat dipilih di Pengaturan POS &amp; Harga Produk.</p>
          </div>
          <Switch id="pl-active" v-model="isActive" />
        </div>
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" size="sm" :disabled="saving" @click="emit('update:open', false)">
          Batal
        </Button>
        <Button type="button" size="sm" :disabled="saving" @click="handleSubmit">
          {{ saving ? 'Menyimpan...' : isEdit ? 'Simpan Perubahan' : 'Buat Daftar Harga' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
