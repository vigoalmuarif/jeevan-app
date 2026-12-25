<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import {
  FileText,
  GitBranch,
  Loader2,
  Percent,
  RotateCcw,
  Save,
  ShieldCheck,
} from '@lucide/vue'
import { toast } from 'vue-sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import ComboboxSelect from '@/components/ui/combobox/ComboboxSelect.vue'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { normalizeError } from '@/lib/errors'
import {
  purchaseSettingsService,
  type PurchaseSettingsPayload,
} from '../../services/purchase-settings.service'
import { taxService } from '@/modules/settings/services/tax.service'
import type { TaxItem } from '@/modules/settings/types/tax.types'
import PurchaseApprovalMatrixSection from './PurchaseApprovalMatrixSection.vue'

type PurchaseSettingsSection = 'workflow' | 'tax' | 'print' | 'approval'

const activeSection = ref<PurchaseSettingsSection>('workflow')
const loading = ref(false)
const saving = ref(false)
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

const navItems: Array<{
  key: PurchaseSettingsSection
  label: string
  description: string
  icon: typeof ShieldCheck
}> = [
  {
    key: 'workflow',
    label: 'Alur Kerja & Kontrol',
    description: 'PR, PO & Maker-Checker',
    icon: ShieldCheck,
  },
  {
    key: 'tax',
    label: 'Pajak & 3-Way Match',
    description: 'PPN, HPP & toleransi',
    icon: Percent,
  },
  {
    key: 'print',
    label: 'Kop & Cetak PDF',
    description: 'Identitas & format cetak',
    icon: FileText,
  },
  {
    key: 'approval',
    label: 'Matriks Persetujuan',
    description: 'Approval berjenjang',
    icon: GitBranch,
  },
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

const isDirty = computed(() => initialSnapshot.value !== '' && serializeForm() !== initialSnapshot.value)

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
    footer_note: data.print?.footer_note ?? 'Dokumen ini dicetak secara otomatis oleh sistem Jeevan.',
  }
  initialSnapshot.value = serializeForm()
}

const purchaseTaxes = ref<TaxItem[]>([])

const purchaseTaxOptions = computed(() => [
  { value: 'manual', label: 'Tarif Manual' },
  ...purchaseTaxes.value.map(t => ({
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
  const picked = purchaseTaxes.value.find(t => t.id === taxId)
  form.default_tax_id = Number.isFinite(taxId) ? taxId : null
  if (picked) {
    form.default_tax_rate = Number(picked.rate)
  }
}

async function fetchSettings() {
  loading.value = true
  try {
    const [data, taxes] = await Promise.all([
      purchaseSettingsService.get(),
      taxService.options('purchase').catch(() => [] as TaxItem[]),
    ])
    purchaseTaxes.value = taxes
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
  <div v-if="loading" class="flex items-center justify-center rounded-xl border bg-card py-16 text-sm text-muted-foreground">
    <Loader2 class="mr-2 size-5 animate-spin" />
    Memuat pengaturan pembelian...
  </div>

  <div v-else class="grid items-start gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
    <!-- Left Vertical Sub-Navigation (Horizontal pills on mobile) -->
    <nav aria-label="Kategori Pengaturan Pembelian" class="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0 lg:sticky lg:top-4">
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
              v-if="item.key !== 'approval' && isDirty && activeSection === item.key"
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

    <!-- Right Focused Content Area -->
    <div class="min-w-0">
      <!-- Sections 1-3: Form Kebijakan Pembelian dengan Save Bar Terpadu -->
      <form
        v-if="activeSection !== 'approval'"
        class="overflow-hidden rounded-xl border bg-card shadow-xs"
        @submit.prevent="handleSave"
      >
        <!-- 1. Alur Kerja & Kontrol Internal -->
        <div v-if="activeSection === 'workflow'">
          <div class="border-b px-6 py-5">
            <h3 class="text-base font-semibold tracking-tight">Alur Kerja &amp; Kontrol Internal</h3>
            <p class="mt-1 text-xs text-muted-foreground">
              Tentukan alur pengadaan barang dan kebijakan pemisahan tugas (Separation of Duties) untuk tim pembelian.
            </p>
          </div>

          <div class="divide-y px-6">
            <div class="flex items-center justify-between gap-6 py-4">
              <div class="space-y-0.5">
                <p class="text-sm font-medium">Aktifkan Purchase Request (PR)</p>
                <p class="text-xs text-muted-foreground">
                  Izinkan cabang atau gudang mengajukan permintaan pembelian internal sebelum dibuatkan Purchase Order.
                </p>
              </div>
              <Switch v-model="form.request_enabled" />
            </div>

            <div v-if="form.request_enabled" class="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div class="space-y-0.5">
                <p class="text-sm font-medium">Cakupan Produk pada Purchase Request</p>
                <p class="text-xs text-muted-foreground">
                  Atur produk apa saja yang boleh dipilih saat cabang atau gudang membuat PR. Produk non-jual (bahan baku/operasional) selalu tersedia.
                </p>
              </div>
              <div class="w-full shrink-0 sm:w-80">
                <ComboboxSelect
                  v-model="form.pr_product_scope"
                  :options="prProductScopeOptions"
                  placeholder="Pilih cakupan produk PR"
                />
              </div>
            </div>

            <div class="flex items-center justify-between gap-6 py-4">
              <div class="space-y-0.5">
                <p class="text-sm font-medium">Wajib Purchase Order saat Penerimaan Barang (GR)</p>
                <p class="text-xs text-muted-foreground">
                  Menolak pencatatan penerimaan barang langsung tanpa merujuk pada PO yang telah disetujui.
                </p>
              </div>
              <Switch v-model="form.require_po" />
            </div>

            <div class="flex items-center justify-between gap-6 py-4">
              <div class="space-y-0.5">
                <div class="flex items-center gap-2">
                  <p class="text-sm font-medium">Maker-Checker (Pemisahan Tugas)</p>
                  <Badge variant="outline" class="text-[10px] font-normal">Kontrol Audit</Badge>
                </div>
                <p class="text-xs text-muted-foreground">
                  Pembuat PR atau PO tidak diperbolehkan menyetujui dokumennya sendiri. Direkomendasikan untuk tim ≥ 2 orang.
                </p>
              </div>
              <Switch v-model="form.separate_approver" />
            </div>
          </div>
        </div>

        <!-- 2. Pajak, Valuasi HPP & 3-Way Matching -->
        <div v-else-if="activeSection === 'tax'">
          <div class="border-b px-6 py-5">
            <h3 class="text-base font-semibold tracking-tight">Pajak, Valuasi HPP &amp; 3-Way Matching</h3>
            <p class="mt-1 text-xs text-muted-foreground">
              Atur tarif PPN bawaan, perlakuan pajak masukan terhadap HPP, serta batas toleransi selisih harga faktur vs penerimaan.
            </p>
          </div>

          <div class="p-6 space-y-6">
            <div class="grid gap-5 sm:grid-cols-2">
              <Field v-if="purchaseTaxes.length > 0" class="sm:col-span-2">
                <FieldLabel>Master Pajak Pembelian</FieldLabel>
                <ComboboxSelect
                  :model-value="selectedPurchaseTaxValue"
                  :options="purchaseTaxOptions"
                  placeholder="Pilih master pajak pembelian..."
                  @update:model-value="handleSelectPurchaseTax"
                />
                <p class="text-[11px] text-muted-foreground">
                  Pilih dari Master Pajak atau gunakan Tarif Manual di bawah.
                </p>
              </Field>

              <Field>
                <FieldLabel>Tarif PPN Default (%)</FieldLabel>
                <div class="relative">
                  <Input
                    v-model.number="form.default_tax_rate"
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    :disabled="form.default_tax_id !== null"
                    class="pr-8"
                  />
                  <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">%</span>
                </div>
                <p class="text-[11px] text-muted-foreground">Otomatis terisi pada item PO dan GR baru.</p>
              </Field>

              <Field>
                <FieldLabel>Toleransi Selisih Harga 3-Way Matching (%)</FieldLabel>
                <div class="relative">
                  <Input
                    v-model.number="form.price_variance_tolerance_percent"
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    class="pr-8"
                  />
                  <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">%</span>
                </div>
                <p class="text-[11px] text-muted-foreground">Batas wajar selisih harga faktur supplier dibanding harga penerimaan (GR).</p>
              </Field>
            </div>

            <Separator />

            <div class="divide-y -my-2">
              <div class="flex items-center justify-between gap-6 py-4">
                <div class="space-y-0.5">
                  <p class="text-sm font-medium">Harga Beli Default Inklusif Pajak</p>
                  <p class="text-xs text-muted-foreground">
                    Harga satuan yang diinput pada PO/GR baru dianggap sudah termasuk PPN.
                  </p>
                </div>
                <Switch v-model="form.prices_include_tax" />
              </div>

              <div class="flex items-center justify-between gap-6 py-4">
                <div class="space-y-0.5">
                  <p class="text-sm font-medium">Masukkan Pajak ke HPP (Non-PKP)</p>
                  <p class="text-xs text-muted-foreground">
                    Aktifkan bila PPN masukan tidak dikreditkan sehingga ikut menambah nilai modal/HPP persediaan.
                  </p>
                </div>
                <Switch v-model="form.tax_in_cost" />
              </div>

              <div class="flex items-center justify-between gap-6 py-4">
                <div class="space-y-0.5">
                  <p class="text-sm font-medium">Blokir Posting Faktur jika Selisih Melebihi Toleransi</p>
                  <p class="text-xs text-muted-foreground">
                    Mencegah faktur diposting saat selisih harga (PPV) melampaui persentase toleransi di atas.
                  </p>
                </div>
                <Switch v-model="form.block_invoice_on_variance_exceeded" />
              </div>
            </div>
          </div>
        </div>

        <!-- 3. Kop Perusahaan & Cetak PDF -->
        <div v-else-if="activeSection === 'print'">
          <div class="border-b px-6 py-5">
            <h3 class="text-base font-semibold tracking-tight">Kop Perusahaan &amp; Format Cetak PDF</h3>
            <p class="mt-1 text-xs text-muted-foreground">
              Digunakan pada cetakan PDF Purchase Order, Bukti Penerimaan Barang, Faktur, Retur, dan Bukti Pembayaran.
            </p>
          </div>

          <div class="p-6 space-y-6">
            <!-- Pratinjau Mini Kop Dokumen -->
            <div class="rounded-xl border border-dashed bg-muted/30 p-4">
              <div class="flex items-start justify-between gap-4 border-b pb-3">
                <div class="space-y-0.5">
                  <p class="text-sm font-bold tracking-tight text-foreground">
                    {{ form.print.company_name || 'Nama Perusahaan Anda' }}
                  </p>
                  <p class="text-xs text-muted-foreground">
                    {{ form.print.address || 'Alamat perusahaan akan tampil di sini' }}
                  </p>
                  <p class="text-[11px] text-muted-foreground">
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
                <div class="text-right shrink-0">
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

            <div class="grid gap-4 sm:grid-cols-2">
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
                <Input v-model="form.print.tax_number" maxlength="60" placeholder="00.000.000.0-000.000" />
              </Field>
              <Field>
                <FieldLabel>Telepon</FieldLabel>
                <Input v-model="form.print.phone" maxlength="50" placeholder="021-xxxxxxx / 08xx" />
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
            </div>
          </div>
        </div>

        <!-- Anchored Card Footer Action Bar -->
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

      <!-- Section 4: Matriks Persetujuan Berjenjang (Dedicated Independent CRUD View) -->
      <PurchaseApprovalMatrixSection v-else />
    </div>
  </div>
</template>
