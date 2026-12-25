<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import {
  Boxes,
  Loader2,
  RotateCcw,
  Save,
  ShieldCheck,
} from '@lucide/vue'
import { toast } from 'vue-sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { normalizeError } from '@/lib/errors'
import {
  inventorySettingsService,
  type InventorySettingsPayload,
} from '../../services/inventory-settings.service'

type InventorySettingsSection = 'workflow' | 'stock'

const activeSection = ref<InventorySettingsSection>('workflow')
const loading = ref(false)
const saving = ref(false)
const initialSnapshot = ref('')

const form = reactive<InventorySettingsPayload>({
  allow_negative_stock: false,
  block_expired_sale: false,
  expiry_critical_days: 7,
  expiry_warning_days: 30,
  request_separate_approver: false,
  transfer_require_request_from_dc: false,
})

const navItems: Array<{
  key: InventorySettingsSection
  label: string
  description: string
  icon: typeof ShieldCheck
}> = [
  {
    key: 'workflow',
    label: 'Alur Permintaan & Transfer',
    description: 'Maker-checker & aturan DC',
    icon: ShieldCheck,
  },
  {
    key: 'stock',
    label: 'Stok & Kedaluwarsa',
    description: 'Stok negatif & ambang batch',
    icon: Boxes,
  },
]

function serializeForm(): string {
  return JSON.stringify({
    allow_negative_stock: Boolean(form.allow_negative_stock),
    block_expired_sale: Boolean(form.block_expired_sale),
    expiry_critical_days: Number(form.expiry_critical_days) || 7,
    expiry_warning_days: Number(form.expiry_warning_days) || 30,
    request_separate_approver: Boolean(form.request_separate_approver),
    transfer_require_request_from_dc: Boolean(form.transfer_require_request_from_dc),
  })
}

const isDirty = computed(() => initialSnapshot.value !== '' && serializeForm() !== initialSnapshot.value)

function applyPayload(data: InventorySettingsPayload) {
  form.allow_negative_stock = Boolean(data.allow_negative_stock)
  form.block_expired_sale = Boolean(data.block_expired_sale)
  form.expiry_critical_days = Number(data.expiry_critical_days ?? 7)
  form.expiry_warning_days = Number(data.expiry_warning_days ?? 30)
  form.request_separate_approver = Boolean(data.request_separate_approver)
  form.transfer_require_request_from_dc = Boolean(data.transfer_require_request_from_dc)
  initialSnapshot.value = serializeForm()
}

async function fetchSettings() {
  loading.value = true
  try {
    const data = await inventorySettingsService.get()
    applyPayload(data)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    loading.value = false
  }
}

function handleReset() {
  if (!initialSnapshot.value) return
  try {
    applyPayload(JSON.parse(initialSnapshot.value) as InventorySettingsPayload)
  } catch {
    void fetchSettings()
  }
}

async function handleSave() {
  saving.value = true
  try {
    const critical = Math.max(1, Number(form.expiry_critical_days) || 7)
    const warning = Math.max(critical, Number(form.expiry_warning_days) || 30)
    const saved = await inventorySettingsService.update({
      allow_negative_stock: Boolean(form.allow_negative_stock),
      block_expired_sale: Boolean(form.block_expired_sale),
      expiry_critical_days: critical,
      expiry_warning_days: warning,
      request_separate_approver: Boolean(form.request_separate_approver),
      transfer_require_request_from_dc: Boolean(form.transfer_require_request_from_dc),
    })
    applyPayload(saved)
    toast.success('Pengaturan inventori berhasil disimpan.')
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    saving.value = false
  }
}

onMounted(fetchSettings)
</script>

<template>
  <div v-if="loading" class="flex items-center justify-center rounded-xl border bg-card py-16 text-sm text-muted-foreground">
    <Loader2 class="mr-2 size-5 animate-spin" />
    Memuat pengaturan inventori...
  </div>

  <div v-else class="grid items-start gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
    <nav aria-label="Kategori Pengaturan Inventori" class="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0 lg:sticky lg:top-4">
      <button
        v-for="item in navItems"
        :key="item.key"
        type="button"
        class="group flex shrink-0 items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all lg:w-full"
        :class="
          activeSection === item.key
            ? 'border-primary/25 bg-primary/5 text-foreground shadow-xs'
            : 'border-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground'
        "
        @click="activeSection = item.key"
      >
        <div
          class="flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors"
          :class="
            activeSection === item.key
              ? 'bg-primary text-primary-foreground'
              : 'bg-muted text-muted-foreground group-hover:text-foreground'
          "
        >
          <component :is="item.icon" class="size-4" />
        </div>
        <div class="min-w-0 flex-1">
          <div class="flex items-center justify-between gap-2">
            <span class="truncate text-sm font-medium">{{ item.label }}</span>
            <span
              v-if="isDirty && activeSection === item.key"
              class="size-2 shrink-0 rounded-full bg-amber-500"
              title="Ada perubahan belum disimpan"
            />
          </div>
          <p class="hidden truncate text-[11px] text-muted-foreground lg:block">
            {{ item.description }}
          </p>
        </div>
      </button>
    </nav>

    <div class="min-w-0">
      <form class="overflow-hidden rounded-xl border bg-card shadow-xs" @submit.prevent="handleSave">
        <div v-if="activeSection === 'workflow'">
          <div class="border-b px-6 py-5">
            <h3 class="text-base font-semibold tracking-tight">Alur Permintaan &amp; Transfer</h3>
            <p class="mt-1 text-xs text-muted-foreground">
              Sesuaikan tingkat kontrol perpindahan stok agar bisnis kecil tetap ringkas dan bisnis multi-cabang tetap terkendali.
            </p>
          </div>

          <div class="divide-y px-6">
            <div class="flex items-center justify-between gap-6 py-4">
              <div class="space-y-0.5">
                <div class="flex items-center gap-2">
                  <p class="text-sm font-medium">Pemisahan Wewenang Permintaan Stok (Maker-Checker)</p>
                  <Badge variant="outline" class="text-[10px] font-normal">Kontrol Audit</Badge>
                </div>
                <p class="text-xs text-muted-foreground">
                  Pembuat atau pengaju Permintaan Stok tidak diperbolehkan menyetujui permohonannya sendiri. Cocok untuk multi-cabang / tim ≥ 2 orang; biarkan nonaktif untuk UMKM.
                </p>
              </div>
              <Switch v-model="form.request_separate_approver" />
            </div>

            <div class="flex items-center justify-between gap-6 py-4">
              <div class="space-y-0.5">
                <div class="flex items-center gap-2">
                  <p class="text-sm font-medium">Transfer dari Gudang Pusat Wajib dari Permintaan Stok</p>
                  <Badge variant="outline" class="text-[10px] font-normal">Skala Menengah-Besar</Badge>
                </div>
                <p class="text-xs text-muted-foreground">
                  Bila aktif, pengiriman keluar dari Gudang Pusat (DC) harus ditarik dari Permintaan Stok yang disetujui. Transfer antar cabang atau retur ke gudang tetap dapat dibuat manual.
                </p>
              </div>
              <Switch v-model="form.transfer_require_request_from_dc" />
            </div>
          </div>
        </div>

        <div v-else>
          <div class="border-b px-6 py-5">
            <h3 class="text-base font-semibold tracking-tight">Stok &amp; Kedaluwarsa</h3>
            <p class="mt-1 text-xs text-muted-foreground">
              Atur toleransi stok minus serta ambang peringatan batch produk mendekati tanggal kedaluwarsa.
            </p>
          </div>

          <div class="p-6 space-y-6">
            <div class="divide-y -my-2">
              <div class="flex items-center justify-between gap-6 py-4">
                <div class="space-y-0.5">
                  <p class="text-sm font-medium">Izinkan Stok Negatif</p>
                  <p class="text-xs text-muted-foreground">
                    Mengizinkan transaksi keluar atau penjualan POS saat saldo stok di sistem kurang dari jumlah keluar.
                  </p>
                </div>
                <Switch v-model="form.allow_negative_stock" />
              </div>

              <div class="flex items-center justify-between gap-6 py-4">
                <div class="space-y-0.5">
                  <p class="text-sm font-medium">Blokir Penjualan Batch Kedaluwarsa</p>
                  <p class="text-xs text-muted-foreground">
                    Mencegah kasir POS menjual stok dari batch yang sudah melewati tanggal kedaluwarsa.
                  </p>
                </div>
                <Switch v-model="form.block_expired_sale" />
              </div>
            </div>

            <div class="grid gap-5 border-t pt-5 sm:grid-cols-2">
              <Field>
                <FieldLabel>Batas Kritis Kedaluwarsa (Hari)</FieldLabel>
                <Input
                  v-model.number="form.expiry_critical_days"
                  type="number"
                  min="1"
                  max="365"
                />
                <p class="text-[11px] text-muted-foreground">Ditandai merah/kritis bila sisa hari ≤ nilai ini.</p>
              </Field>

              <Field>
                <FieldLabel>Batas Peringatan Kedaluwarsa (Hari)</FieldLabel>
                <Input
                  v-model.number="form.expiry_warning_days"
                  type="number"
                  min="1"
                  max="730"
                />
                <p class="text-[11px] text-muted-foreground">Harus ≥ batas kritis kedaluwarsa.</p>
              </Field>
            </div>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/20 px-6 py-4">
          <div class="flex items-center gap-2 text-xs">
            <template v-if="isDirty">
              <span class="size-2 rounded-full bg-amber-500" />
              <span class="font-medium text-foreground">Ada perubahan yang belum disimpan</span>
            </template>
            <span v-else class="text-muted-foreground">
              Semua perubahan pengaturan telah tersimpan.
            </span>
          </div>

          <div class="flex items-center gap-2">
            <Button
              v-if="isDirty"
              type="button"
              variant="ghost"
              size="sm"
              :disabled="saving"
              @click="handleReset"
            >
              <RotateCcw class="mr-1.5 size-3.5" />
              Batalkan
            </Button>
            <Button type="submit" size="sm" :disabled="saving || !isDirty">
              <Loader2 v-if="saving" class="mr-1.5 size-4 animate-spin" />
              <Save v-else class="mr-1.5 size-4" />
              Simpan Perubahan
            </Button>
          </div>
        </div>
      </form>
    </div>
  </div>
</template>
