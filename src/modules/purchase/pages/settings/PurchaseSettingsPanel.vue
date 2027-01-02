<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, reactive, ref } from 'vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  File02Icon,
  FloppyDiskIcon,
  GitBranchIcon,
  PercentIcon,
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
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import ComboboxSelect from '@/components/ui/combobox/ComboboxSelect.vue'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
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
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { normalizeError } from '@/lib/errors'
import {
  purchaseSettingsService,
  type PurchaseSettingsPayload,
} from '../../services/purchase-settings.service'
import { taxService } from '@/modules/settings/services/tax.service'
import type { TaxItem } from '@/modules/settings/types/tax.types'
import SettingsPanelSkeleton from '@/modules/settings/components/SettingsPanelSkeleton.vue'
import SettingsPanelState, {
  type SettingsStateKind,
} from '@/modules/settings/components/SettingsPanelState.vue'

const PurchaseApprovalMatrixSection = defineAsyncComponent({
  loader: () => import('./PurchaseApprovalMatrixSection.vue'),
  loadingComponent: SettingsPanelSkeleton,
  delay: 120,
})

type PurchaseSettingsSection = 'workflow' | 'tax' | 'print' | 'approval'
type PanelErrorState = { kind: Exclude<SettingsStateKind, 'empty'>; message: string } | null

const activeSection = ref<PurchaseSettingsSection>('workflow')
const loading = ref(true)
const saving = ref(false)
const errorState = ref<PanelErrorState>(null)
const initialSnapshot = ref('')

const form = reactive<PurchaseSettingsPayload>({
  default_tax_id: null,
  default_tax_rate: 11,
  tax_in_cost: false,
  prices_include_tax: false,
  request_enabled: false,
  separate_approver: false,
  require_po: false,
  price_variance_tolerance_percent: 5,
  block_invoice_on_variance_exceeded: false,
  pr_product_scope: 'branch_soft',
  print: {
    paper_size: 'a4',
    orientation: 'portrait',
    company_name: '',
    address: '',
    phone: '',
    email: '',
    tax_number: '',
    footer_note: 'Dokumen ini dicetak secara otomatis oleh sistem Jeevan.',
  },
})

const tabItems: Array<{
  key: PurchaseSettingsSection
  label: string
  icon: typeof Shield01Icon
}> = [
  { key: 'workflow', label: 'Alur Kerja', icon: Shield01Icon },
  { key: 'tax', label: 'Pajak & 3-Way Match', icon: PercentIcon },
  { key: 'print', label: 'Kop & Cetak PDF', icon: File02Icon },
  { key: 'approval', label: 'Matriks Persetujuan', icon: GitBranchIcon },
]

const paperSizeOptions = [
  { value: 'a4', label: 'A4 (210 × 297 mm)' },
  { value: 'a5', label: 'A5 (148 × 210 mm)' },
  { value: 'letter', label: 'Letter (8.5 × 11 in)' },
]
const orientationOptions = [
  { value: 'portrait', label: 'Portrait (Vertikal)' },
  { value: 'landscape', label: 'Landscape (Horizontal)' },
]

const prProductScopeOptions = [
  { value: 'all', label: 'Semua Produk Stok Aktif (Bebas)' },
  { value: 'branch_soft', label: 'Prioritas Katalog Cabang (Bisa Override)' },
  { value: 'branch_strict', label: 'Ketat Sesuai Katalog Cabang' },
  { value: 'warehouse_type', label: 'Otomatis Berdasarkan Tipe Gudang' },
]

function serializeForm(): string {
  return JSON.stringify({
    default_tax_id: form.default_tax_id ?? null,
    default_tax_rate: Number(form.default_tax_rate) || 0,
    tax_in_cost: Boolean(form.tax_in_cost),
    prices_include_tax: Boolean(form.prices_include_tax),
    request_enabled: Boolean(form.request_enabled),
    separate_approver: Boolean(form.separate_approver),
    require_po: Boolean(form.require_po),
    price_variance_tolerance_percent: Number(form.price_variance_tolerance_percent) || 0,
    block_invoice_on_variance_exceeded: Boolean(form.block_invoice_on_variance_exceeded),
    pr_product_scope: form.pr_product_scope ?? 'branch_soft',
    print: {
      paper_size: form.print.paper_size ?? 'a4',
      orientation: form.print.orientation ?? 'portrait',
      company_name: form.print.company_name ?? '',
      address: form.print.address ?? '',
      phone: form.print.phone ?? '',
      email: form.print.email ?? '',
      tax_number: form.print.tax_number ?? '',
      footer_note: form.print.footer_note ?? '',
    },
  })
}

const isDirty = computed(
  () => initialSnapshot.value !== '' && serializeForm() !== initialSnapshot.value,
)

function applyPayload(data: PurchaseSettingsPayload) {
  form.default_tax_id = data.default_tax_id ?? null
  form.default_tax_rate = Number(data.default_tax_rate ?? 11)
  form.tax_in_cost = Boolean(data.tax_in_cost)
  form.prices_include_tax = Boolean(data.prices_include_tax)
  form.request_enabled = Boolean(data.request_enabled)
  form.separate_approver = Boolean(data.separate_approver)
  form.require_po = Boolean(data.require_po)
  form.price_variance_tolerance_percent = Number(data.price_variance_tolerance_percent ?? 5)
  form.block_invoice_on_variance_exceeded = Boolean(data.block_invoice_on_variance_exceeded)
  form.pr_product_scope = data.pr_product_scope ?? 'branch_soft'
  form.print = {
    paper_size: data.print?.paper_size ?? 'a4',
    orientation: data.print?.orientation ?? 'portrait',
    company_name: data.print?.company_name ?? '',
    address: data.print?.address ?? '',
    phone: data.print?.phone ?? '',
    email: data.print?.email ?? '',
    tax_number: data.print?.tax_number ?? '',
    footer_note:
      data.print?.footer_note ?? 'Dokumen ini dicetak secara otomatis oleh sistem Jeevan.',
  }
  initialSnapshot.value = serializeForm()
}

const purchaseTaxes = ref<TaxItem[]>([])

const purchaseTaxOptions = computed(() => [
  { value: 'manual', label: 'Tarif Manual' },
  ...purchaseTaxes.value.map((t) => ({
    value: String(t.id),
    label: `${t.name} (${t.rate}%)`,
  })),
])

const selectedPurchaseTaxValue = computed(() =>
  form.default_tax_id ? String(form.default_tax_id) : 'manual',
)

function handleSelectPurchaseTax(val: string | number) {
  const key = String(val)
  if (key === 'manual') {
    form.default_tax_id = null
    return
  }
  const taxId = Number(key)
  const picked = purchaseTaxes.value.find((t) => t.id === taxId)
  form.default_tax_id = Number.isFinite(taxId) ? taxId : null
  if (picked) {
    form.default_tax_rate = Number(picked.rate)
  }
}

async function fetchSettings() {
  loading.value = true
  errorState.value = null
  try {
    const [data, taxes] = await Promise.all([
      purchaseSettingsService.get(),
      taxService.options('purchase').catch(() => [] as TaxItem[]),
    ])
    purchaseTaxes.value = taxes
    applyPayload(data)
  } catch (err) {
    const normalized = normalizeError(err)
    if (normalized.type === 'forbidden') {
      errorState.value =
        normalized.errorCode === 'MODULE_NOT_ENTITLED'
          ? {
              kind: 'module_unavailable',
              message: normalized.message || 'Modul Pembelian tidak tersedia pada paket aktif.',
            }
          : {
              kind: 'permission_denied',
              message: normalized.message || 'Anda tidak memiliki izin untuk melihat pengaturan pembelian.',
            }
    } else {
      errorState.value = {
        kind: 'recoverable',
        message: normalized.message || 'Gagal memuat pengaturan pembelian.',
      }
    }
  } finally {
    loading.value = false
  }
}

function handleReset() {
  if (!initialSnapshot.value) return
  try {
    applyPayload(JSON.parse(initialSnapshot.value) as PurchaseSettingsPayload)
  } catch {
    void fetchSettings()
  }
}

async function handleSave() {
  saving.value = true
  try {
    const saved = await purchaseSettingsService.update({
      ...form,
      default_tax_rate: Number(form.default_tax_rate) || 0,
      price_variance_tolerance_percent: Number(form.price_variance_tolerance_percent) || 0,
      print: { ...form.print },
    })
    applyPayload(saved)
    toast.success('Pengaturan pembelian berhasil disimpan.')
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    saving.value = false
  }
}

onMounted(fetchSettings)
</script>

<template>
  <SettingsPanelSkeleton v-if="loading" :rows="4" show-tabs />

  <SettingsPanelState
    v-else-if="errorState"
    :kind="errorState.kind"
    :message="errorState.message"
    @retry="fetchSettings"
  />

  <div v-else class="flex flex-col gap-4">
    <Tabs v-model="activeSection">
      <TabsList class="flex w-fit flex-wrap gap-1">
        <TabsTrigger
          v-for="item in tabItems"
          :key="item.key"
          :value="item.key"
          class="gap-1.5"
        >
          <HugeiconsIcon :icon="item.icon" class="size-4" aria-hidden="true" />
          {{ item.label }}
        </TabsTrigger>
      </TabsList>
    </Tabs>

    <!-- Sections 1–3: Form Kebijakan Pembelian -->
    <form v-if="activeSection !== 'approval'" @submit.prevent="handleSave">
      <Card>
        <!-- 1. Alur Kerja & Kontrol Internal -->
        <template v-if="activeSection === 'workflow'">
          <CardHeader class="border-b">
            <CardTitle class="flex items-center gap-2 text-base">
              <HugeiconsIcon :icon="Shield01Icon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
              Alur Kerja &amp; Kontrol Internal
            </CardTitle>
            <CardDescription>
              Tentukan alur pengadaan barang dan kebijakan pemisahan tugas (Separation of Duties) untuk tim pembelian.
            </CardDescription>
          </CardHeader>

          <CardContent class="flex flex-col divide-y pt-2">
            <div class="flex items-center justify-between gap-6 py-4">
              <div class="flex flex-col gap-0.5">
                <p class="text-sm font-medium">Aktifkan Purchase Request (PR)</p>
                <p class="text-xs text-muted-foreground">
                  Izinkan cabang atau gudang mengajukan permintaan pembelian internal sebelum dibuatkan Purchase Order.
                </p>
              </div>
              <Switch v-model="form.request_enabled" />
            </div>

            <div
              v-if="form.request_enabled"
              class="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div class="flex flex-col gap-0.5">
                <p class="text-sm font-medium">Cakupan Produk pada Purchase Request</p>
                <p class="text-xs text-muted-foreground">
                  Atur produk apa saja yang boleh dipilih saat cabang atau gudang membuat PR. Produk non-jual (bahan baku/operasional) selalu tersedia.
                </p>
              </div>
              <div class="w-full shrink-0 sm:w-80">
                <ComboboxSelect
                  :model-value="form.pr_product_scope ?? 'branch_soft'"
                  :options="prProductScopeOptions"
                  placeholder="Pilih cakupan produk PR"
                  @update:model-value="(val) => { form.pr_product_scope = String(val) as PurchaseSettingsPayload['pr_product_scope'] }"
                />
              </div>
            </div>

            <div class="flex items-center justify-between gap-6 py-4">
              <div class="flex flex-col gap-0.5">
                <p class="text-sm font-medium">Wajib Purchase Order saat Penerimaan Barang (GR)</p>
                <p class="text-xs text-muted-foreground">
                  Menolak pencatatan penerimaan barang langsung tanpa merujuk pada PO yang telah disetujui.
                </p>
              </div>
              <Switch v-model="form.require_po" />
            </div>

            <div class="flex items-center justify-between gap-6 py-4">
              <div class="flex flex-col gap-0.5">
                <div class="flex flex-wrap items-center gap-2">
                  <p class="text-sm font-medium">Maker-Checker (Pemisahan Tugas)</p>
                  <Badge variant="outline" class="text-[10px] font-normal">Kontrol Audit</Badge>
                </div>
                <p class="text-xs text-muted-foreground">
                  Pembuat PR atau PO tidak diperbolehkan menyetujui dokumennya sendiri. Direkomendasikan untuk tim ≥ 2 orang.
                </p>
              </div>
              <Switch v-model="form.separate_approver" />
            </div>
          </CardContent>
        </template>

        <!-- 2. Pajak, Valuasi HPP & 3-Way Matching -->
        <template v-else-if="activeSection === 'tax'">
          <CardHeader class="border-b">
            <CardTitle class="flex items-center gap-2 text-base">
              <HugeiconsIcon :icon="PercentIcon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
              Pajak, Valuasi HPP &amp; 3-Way Matching
            </CardTitle>
            <CardDescription>
              Atur tarif PPN bawaan, perlakuan pajak masukan terhadap HPP, serta batas toleransi selisih harga faktur vs penerimaan.
            </CardDescription>
          </CardHeader>

          <CardContent class="flex flex-col gap-5 pt-5">
            <FieldGroup class="grid gap-5 sm:grid-cols-2">
              <Field v-if="purchaseTaxes.length > 0" class="sm:col-span-2">
                <FieldLabel>Master Pajak Pembelian</FieldLabel>
                <ComboboxSelect
                  :model-value="selectedPurchaseTaxValue"
                  :options="purchaseTaxOptions"
                  placeholder="Pilih master pajak pembelian..."
                  @update:model-value="handleSelectPurchaseTax"
                />
                <FieldDescription>
                  Pilih dari Master Pajak atau gunakan Tarif Manual di bawah.
                </FieldDescription>
              </Field>

              <Field>
                <FieldLabel>Tarif PPN Default (%)</FieldLabel>
                <NumberField
                  :model-value="form.default_tax_rate"
                  :min="0"
                  :max="100"
                  :step="0.5"
                  :disabled="form.default_tax_id !== null"
                  @update:model-value="(val) => { form.default_tax_rate = Number(val ?? 0) }"
                >
                  <NumberFieldContent>
                    <NumberFieldDecrement />
                    <NumberFieldInput class="tabular-nums" />
                    <NumberFieldIncrement />
                  </NumberFieldContent>
                </NumberField>
                <FieldDescription>Otomatis terisi pada item PO dan GR baru.</FieldDescription>
              </Field>

              <Field>
                <FieldLabel>Toleransi Selisih Harga 3-Way Matching (%)</FieldLabel>
                <NumberField
                  :model-value="form.price_variance_tolerance_percent"
                  :min="0"
                  :max="100"
                  :step="0.5"
                  @update:model-value="(val) => { form.price_variance_tolerance_percent = Number(val ?? 0) }"
                >
                  <NumberFieldContent>
                    <NumberFieldDecrement />
                    <NumberFieldInput class="tabular-nums" />
                    <NumberFieldIncrement />
                  </NumberFieldContent>
                </NumberField>
                <FieldDescription>
                  Batas wajar selisih harga faktur supplier dibanding harga penerimaan (GR).
                </FieldDescription>
              </Field>
            </FieldGroup>

            <Separator />

            <div class="flex flex-col divide-y">
              <div class="flex items-center justify-between gap-6 py-4">
                <div class="flex flex-col gap-0.5">
                  <p class="text-sm font-medium">Harga Beli Default Inklusif Pajak</p>
                  <p class="text-xs text-muted-foreground">
                    Harga satuan yang diinput pada PO/GR baru dianggap sudah termasuk PPN.
                  </p>
                </div>
                <Switch v-model="form.prices_include_tax" />
              </div>

              <div class="flex items-center justify-between gap-6 py-4">
                <div class="flex flex-col gap-0.5">
                  <p class="text-sm font-medium">Masukkan Pajak ke HPP (Non-PKP)</p>
                  <p class="text-xs text-muted-foreground">
                    Aktifkan bila PPN masukan tidak dikreditkan sehingga ikut menambah nilai modal/HPP persediaan.
                  </p>
                </div>
                <Switch v-model="form.tax_in_cost" />
              </div>

              <div class="flex items-center justify-between gap-6 py-4">
                <div class="flex flex-col gap-0.5">
                  <p class="text-sm font-medium">Blokir Posting Faktur jika Selisih Melebihi Toleransi</p>
                  <p class="text-xs text-muted-foreground">
                    Mencegah faktur diposting saat selisih harga (PPV) melampaui persentase toleransi di atas.
                  </p>
                </div>
                <Switch v-model="form.block_invoice_on_variance_exceeded" />
              </div>
            </div>
          </CardContent>
        </template>

        <!-- 3. Kop Perusahaan & Cetak PDF -->
        <template v-else-if="activeSection === 'print'">
          <CardHeader class="border-b">
            <CardTitle class="flex items-center gap-2 text-base">
              <HugeiconsIcon :icon="File02Icon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
              Kop Perusahaan &amp; Format Cetak PDF
            </CardTitle>
            <CardDescription>
              Digunakan pada cetakan PDF Purchase Order, Bukti Penerimaan Barang, Faktur, Retur, dan Bukti Pembayaran.
            </CardDescription>
          </CardHeader>

          <CardContent class="flex flex-col gap-5 pt-5">
            <!-- Pratinjau Mini Kop Dokumen -->
            <div class="rounded-xl border border-dashed bg-muted/30 p-4">
              <div class="flex items-start justify-between gap-4 border-b pb-3">
                <div class="flex flex-col gap-0.5">
                  <p class="text-sm font-bold tracking-tight text-foreground">
                    {{ form.print.company_name || 'Nama Perusahaan Anda' }}
                  </p>
                  <p class="text-xs text-muted-foreground">
                    {{ form.print.address || 'Alamat perusahaan akan tampil di sini' }}
                  </p>
                  <p class="text-[11px] text-muted-foreground tabular-nums">
                    <span v-if="form.print.phone">Telp: {{ form.print.phone }}</span>
                    <span v-if="form.print.phone && form.print.email"> · </span>
                    <span v-if="form.print.email">{{ form.print.email }}</span>
                    <span v-if="(form.print.phone || form.print.email) && form.print.tax_number"> · </span>
                    <span v-if="form.print.tax_number">NPWP: {{ form.print.tax_number }}</span>
                    <span v-if="!form.print.phone && !form.print.email && !form.print.tax_number">
                      Kontak &amp; NPWP opsional
                    </span>
                  </p>
                </div>
                <div class="shrink-0 text-right">
                  <Badge variant="secondary" class="text-[10px] uppercase">
                    {{ (form.print.paper_size || 'a4').toUpperCase() }} · {{ form.print.orientation || 'portrait' }}
                  </Badge>
                  <p class="mt-1 text-xs font-semibold text-primary">PURCHASE ORDER</p>
                </div>
              </div>
              <p class="mt-2 text-[10px] italic text-muted-foreground">
                Footer: {{ form.print.footer_note || '—' }}
              </p>
            </div>

            <FieldGroup class="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel>Ukuran Kertas</FieldLabel>
                <ComboboxSelect v-model="form.print.paper_size" :options="paperSizeOptions" placeholder="Pilih ukuran" />
              </Field>
              <Field>
                <FieldLabel>Orientasi</FieldLabel>
                <ComboboxSelect v-model="form.print.orientation" :options="orientationOptions" placeholder="Pilih orientasi" />
              </Field>
              <Field>
                <FieldLabel>Nama Perusahaan di Kop</FieldLabel>
                <Input v-model="form.print.company_name" maxlength="150" placeholder="Nama usaha / PT / CV" />
              </Field>
              <Field>
                <FieldLabel>NPWP (Opsional)</FieldLabel>
                <Input v-model="form.print.tax_number" maxlength="60" placeholder="00.000.000.0-000.000" class="tabular-nums" />
              </Field>
              <Field>
                <FieldLabel>Telepon</FieldLabel>
                <Input v-model="form.print.phone" maxlength="50" placeholder="021-xxxxxxx / 08xx" class="tabular-nums" />
              </Field>
              <Field>
                <FieldLabel>Email</FieldLabel>
                <Input v-model="form.print.email" type="email" maxlength="150" placeholder="purchasing@perusahaan.com" />
              </Field>
              <Field class="sm:col-span-2">
                <FieldLabel>Alamat Perusahaan</FieldLabel>
                <Textarea v-model="form.print.address" rows="2" maxlength="500" placeholder="Alamat lengkap perusahaan" />
              </Field>
              <Field class="sm:col-span-2">
                <FieldLabel>Catatan Kaki (Footer PDF)</FieldLabel>
                <Input v-model="form.print.footer_note" maxlength="500" />
              </Field>
            </FieldGroup>
          </CardContent>
        </template>

        <CardFooter class="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/20 py-3.5">
          <div class="flex items-center gap-2 text-xs">
            <template v-if="isDirty">
              <Badge variant="secondary">Belum disimpan</Badge>
              <span class="text-muted-foreground">Ada perubahan pengaturan pembelian yang belum disimpan.</span>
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
        </CardFooter>
      </Card>
    </form>

    <!-- Section 4: Matriks Persetujuan Berjenjang (Lazy & Cached) -->
    <KeepAlive v-else>
      <PurchaseApprovalMatrixSection />
    </KeepAlive>
  </div>
</template>
