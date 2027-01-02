<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  FloppyDiskIcon,
  PackageIcon,
  RotateClockwiseIcon,
  Shield01Icon,
} from '@hugeicons/core-free-icons'
import { toast } from 'vue-sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@/components/ui/number-field'
import { Separator } from '@/components/ui/separator'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { normalizeError } from '@/lib/errors'
import SettingsPanelSkeleton from '@/modules/settings/components/SettingsPanelSkeleton.vue'
import SettingsPanelState, {
  type SettingsStateKind,
} from '@/modules/settings/components/SettingsPanelState.vue'
import {
  inventorySettingsService,
  type InventorySettingsPayload,
} from '../../services/inventory-settings.service'

type PanelErrorState = { kind: Exclude<SettingsStateKind, 'empty'>; message: string } | null

const loading = ref(true)
const saving = ref(false)
const errorState = ref<PanelErrorState>(null)
const initialSnapshot = ref('')

const form = reactive<InventorySettingsPayload>({
  allow_negative_stock: false,
  block_expired_sale: false,
  expiry_critical_days: 7,
  expiry_warning_days: 30,
  request_separate_approver: false,
  transfer_require_request_from_dc: false,
})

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

const isDirty = computed(
  () => initialSnapshot.value !== '' && serializeForm() !== initialSnapshot.value,
)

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
  errorState.value = null
  try {
    const data = await inventorySettingsService.get()
    applyPayload(data)
  } catch (err) {
    const normalized = normalizeError(err)
    if (normalized.type === 'forbidden') {
      errorState.value =
        normalized.errorCode === 'MODULE_NOT_ENTITLED'
          ? {
              kind: 'module_unavailable',
              message: normalized.message || 'Modul Inventori tidak tersedia pada paket aktif.',
            }
          : {
              kind: 'permission_denied',
              message: normalized.message || 'Anda tidak memiliki izin untuk melihat pengaturan inventori.',
            }
    } else {
      errorState.value = {
        kind: 'recoverable',
        message: normalized.message || 'Gagal memuat pengaturan inventori.',
      }
    }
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
  <SettingsPanelSkeleton v-if="loading" :rows="5" />

  <SettingsPanelState
    v-else-if="errorState"
    :kind="errorState.kind"
    :message="errorState.message"
    @retry="fetchSettings"
  />

  <form v-else class="flex flex-col gap-5" @submit.prevent="handleSave">
    <!-- Card 1: Alur Permintaan & Transfer -->
    <Card>
      <CardHeader class="border-b">
        <CardTitle class="flex items-center gap-2 text-base">
          <HugeiconsIcon :icon="Shield01Icon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
          Alur Permintaan &amp; Transfer Stok
        </CardTitle>
        <CardDescription>
          Sesuaikan tingkat kontrol perpindahan stok agar bisnis kecil tetap ringkas dan bisnis multi-cabang tetap terkendali.
        </CardDescription>
      </CardHeader>

      <CardContent class="flex flex-col divide-y pt-2">
        <div class="flex items-center justify-between gap-6 py-4">
          <div class="flex flex-col gap-0.5">
            <div class="flex flex-wrap items-center gap-2">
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
          <div class="flex flex-col gap-0.5">
            <div class="flex flex-wrap items-center gap-2">
              <p class="text-sm font-medium">Transfer dari Gudang Pusat Wajib dari Permintaan Stok</p>
              <Badge variant="outline" class="text-[10px] font-normal">Skala Menengah-Besar</Badge>
            </div>
            <p class="text-xs text-muted-foreground">
              Bila aktif, pengiriman keluar dari Gudang Pusat (DC) harus ditarik dari Permintaan Stok yang disetujui. Transfer antar cabang atau retur ke gudang tetap dapat dibuat manual.
            </p>
          </div>
          <Switch v-model="form.transfer_require_request_from_dc" />
        </div>
      </CardContent>
    </Card>

    <!-- Card 2: Stok & Kedaluwarsa -->
    <Card>
      <CardHeader class="border-b">
        <CardTitle class="flex items-center gap-2 text-base">
          <HugeiconsIcon :icon="PackageIcon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
          Kebijakan Stok &amp; Kedaluwarsa
        </CardTitle>
        <CardDescription>
          Atur toleransi stok minus serta ambang peringatan batch produk mendekati tanggal kedaluwarsa.
        </CardDescription>
      </CardHeader>

      <CardContent class="flex flex-col gap-5 pt-2">
        <div class="flex flex-col divide-y">
          <div class="flex items-center justify-between gap-6 py-4">
            <div class="flex flex-col gap-0.5">
              <p class="text-sm font-medium">Izinkan Stok Negatif</p>
              <p class="text-xs text-muted-foreground">
                Mengizinkan transaksi keluar atau penjualan POS saat saldo stok di sistem kurang dari jumlah keluar.
              </p>
            </div>
            <Switch v-model="form.allow_negative_stock" />
          </div>

          <div class="flex items-center justify-between gap-6 py-4">
            <div class="flex flex-col gap-0.5">
              <p class="text-sm font-medium">Blokir Penjualan Batch Kedaluwarsa</p>
              <p class="text-xs text-muted-foreground">
                Mencegah kasir POS menjual stok dari batch yang sudah melewati tanggal kedaluwarsa.
              </p>
            </div>
            <Switch v-model="form.block_expired_sale" />
          </div>
        </div>

        <Separator />

        <FieldGroup class="grid gap-5 sm:grid-cols-2">
          <Field>
            <FieldLabel>Batas Kritis Kedaluwarsa (Hari)</FieldLabel>
            <NumberField
              :model-value="form.expiry_critical_days"
              :min="1"
              :max="365"
              @update:model-value="(val) => { form.expiry_critical_days = Number(val ?? 1) }"
            >
              <NumberFieldContent>
                <NumberFieldDecrement />
                <NumberFieldInput class="tabular-nums" />
                <NumberFieldIncrement />
              </NumberFieldContent>
            </NumberField>
            <FieldDescription>Ditandai kritis bila sisa hari ≤ nilai ini.</FieldDescription>
          </Field>

          <Field>
            <FieldLabel>Batas Peringatan Kedaluwarsa (Hari)</FieldLabel>
            <NumberField
              :model-value="form.expiry_warning_days"
              :min="1"
              :max="730"
              @update:model-value="(val) => { form.expiry_warning_days = Number(val ?? 1) }"
            >
              <NumberFieldContent>
                <NumberFieldDecrement />
                <NumberFieldInput class="tabular-nums" />
                <NumberFieldIncrement />
              </NumberFieldContent>
            </NumberField>
            <FieldDescription>Harus ≥ batas kritis kedaluwarsa.</FieldDescription>
          </Field>
        </FieldGroup>
      </CardContent>
    </Card>

    <!-- Anchored Save Bar -->
    <Card>
      <CardContent class="flex flex-wrap items-center justify-between gap-3 py-3.5">
        <div class="flex items-center gap-2 text-xs">
          <template v-if="isDirty">
            <Badge variant="secondary">Belum disimpan</Badge>
            <span class="text-muted-foreground">Ada perubahan pengaturan inventori yang belum disimpan.</span>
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
            <HugeiconsIcon :icon="RotateClockwiseIcon" data-icon="inline-start" aria-hidden="true" />
            Batalkan
          </Button>
          <Button type="submit" size="sm" :disabled="saving || !isDirty">
            <Spinner v-if="saving" data-icon="inline-start" />
            <HugeiconsIcon v-else :icon="FloppyDiskIcon" data-icon="inline-start" aria-hidden="true" />
            Simpan Perubahan
          </Button>
        </div>
      </CardContent>
    </Card>
  </form>
</template>
