<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  Alert02Icon,
  Edit01Icon,
  File02Icon,
  LockIcon,
  RefreshIcon,
  Search01Icon,
  SparklesIcon,
  Store01Icon,
} from '@hugeicons/core-free-icons'
import { toast } from 'vue-sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import ComboboxSelect from '@/components/ui/combobox/ComboboxSelect.vue'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { useAuthStore } from '@/core/stores/auth.store'
import { normalizeError } from '@/lib/errors'
import DocumentSeriesFormDialog from '../components/DocumentSeriesFormDialog.vue'
import { generalSettingService } from '../services/general-setting.service'
import type {
  DefaultPriceRoundingStep,
  DefaultPricingMethod,
  DocumentNumberSeriesItem,
  DocumentSeriesModule,
  GeneralDateFormat,
  GeneralRoundingMode,
  GeneralSettingData,
} from '../types/general-setting.types'
import {
  ROUNDING_STEP_OPTIONS,
  calculateSellingPriceFromCost,
  computeProfitSummary,
  setMerchantPricingDefaults,
} from '@/modules/product/utils/pricingCalculator'

type SectionKey = 'profile' | 'document-series'

type PanelErrorState =
  | { kind: 'permission_denied'; message: string }
  | { kind: 'module_unavailable'; message: string }
  | { kind: 'recoverable'; message: string }
  | null

const ALL_MODULES = '__all__'

const auth = useAuthStore()
const canUpdate = computed(() => auth.hasRole('owner') || auth.hasPermission('core.setting.update'))

const activeSection = ref<SectionKey>('profile')

const navItems: Array<{
  key: SectionKey
  label: string
  description: string
  icon: typeof Store01Icon
}> = [
  {
    key: 'profile',
    label: 'Profil & Regional',
    description: 'Identitas, NPWP, mata uang',
    icon: Store01Icon,
  },
  {
    key: 'document-series',
    label: 'Penomoran Dokumen',
    description: 'Prefix POS, PO, GR & Stok',
    icon: File02Icon,
  },
]

// General Profile state
const profileLoading = ref(true)
const profileSaving = ref(false)
const profileError = ref<PanelErrorState>(null)
const formGeneralError = ref('')
const formErrors = ref<Record<string, string>>({})

const profileForm = reactive<{
  name: string
  legal_name: string
  tax_number: string
  email: string
  phone: string
  website: string
  address: string
  postal_code: string
  timezone: string
  currency: string
  locale: 'id' | 'en'
  date_format: GeneralDateFormat
  fiscal_year_start_month: number
  currency_decimal_places: 0 | 2
  rounding_mode: GeneralRoundingMode
  default_pricing_method: DefaultPricingMethod
  default_pricing_percent: number
  default_price_rounding_step: DefaultPriceRoundingStep
}>({
  name: '',
  legal_name: '',
  tax_number: '',
  email: '',
  phone: '',
  website: '',
  address: '',
  postal_code: '',
  timezone: 'Asia/Jakarta',
  currency: 'IDR',
  locale: 'id',
  date_format: 'd M Y',
  fiscal_year_start_month: 1,
  currency_decimal_places: 0,
  rounding_mode: 'nearest',
  default_pricing_method: 'markup',
  default_pricing_percent: 25,
  default_price_rounding_step: 500,
})

const timezoneOptions = [
  { value: 'Asia/Jakarta', label: 'WIB — Asia/Jakarta (UTC+7)' },
  { value: 'Asia/Makassar', label: 'WITA — Asia/Makassar (UTC+8)' },
  { value: 'Asia/Jayapura', label: 'WIT — Asia/Jayapura (UTC+9)' },
  { value: 'Asia/Singapore', label: 'SGT — Asia/Singapore (UTC+8)' },
  { value: 'UTC', label: 'UTC (UTC+0)' },
] as const

const currencyOptions = [
  { value: 'IDR', label: 'IDR — Rupiah Indonesia (Rp)' },
  { value: 'USD', label: 'USD — US Dollar ($)' },
  { value: 'SGD', label: 'SGD — Singapore Dollar (S$)' },
  { value: 'MYR', label: 'MYR — Malaysian Ringgit (RM)' },
  { value: 'EUR', label: 'EUR — Euro (€)' },
] as const

const localeOptions = [
  { value: 'id', label: 'Bahasa Indonesia (id)' },
  { value: 'en', label: 'English (en)' },
] as const

const dateFormatOptions = [
  { value: 'd M Y', label: '15 Des 2026 (d M Y)' },
  { value: 'd/m/Y', label: '15/12/2026 (d/m/Y)' },
  { value: 'Y-m-d', label: '2026-12-15 (Y-m-d)' },
  { value: 'm/d/Y', label: '12/15/2026 (m/d/Y)' },
] as const

const monthOptions = [
  { value: '1', label: 'Januari' },
  { value: '2', label: 'Februari' },
  { value: '3', label: 'Maret' },
  { value: '4', label: 'April' },
  { value: '5', label: 'Mei' },
  { value: '6', label: 'Juni' },
  { value: '7', label: 'Juli' },
  { value: '8', label: 'Agustus' },
  { value: '9', label: 'September' },
  { value: '10', label: 'Oktober' },
  { value: '11', label: 'November' },
  { value: '12', label: 'Desember' },
] as const

const decimalOptions = [
  { value: '0', label: 'Tanpa Desimal (0 — standar IDR)' },
  { value: '2', label: '2 Angka Desimal (0,00)' },
] as const

const roundingOptions = [
  { value: 'nearest', label: 'Pembulatan Terdekat (Standard)' },
  { value: 'up', label: 'Pembulatan ke Atas (Ceil)' },
  { value: 'down', label: 'Pembulatan ke Bawah (Floor)' },
] as const

const pricingMethodOptions = [
  { value: 'markup', label: 'Markup (% dari HPP) — Direkomendasikan' },
  { value: 'margin', label: 'Target Gross Margin (% dari Harga Jual)' },
] as const

const pricingSimulation = computed(() => {
  const sampleCost = 10000
  const price = calculateSellingPriceFromCost(
    sampleCost,
    Number(profileForm.default_pricing_percent),
    profileForm.default_pricing_method,
    profileForm.default_price_rounding_step,
  )
  if (price === null) return null
  const summary = computeProfitSummary(sampleCost, price)
  return { sampleCost, price, summary }
})

const idrFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})

// Document Series state
const seriesLoading = ref(true)
const seriesSeeding = ref(false)
const seriesTogglingId = ref<number | null>(null)
const seriesError = ref<PanelErrorState>(null)
const seriesList = ref<DocumentNumberSeriesItem[]>([])
const seriesSearch = ref('')
const moduleFilter = ref<DocumentSeriesModule | typeof ALL_MODULES>(ALL_MODULES)
const seriesDialogOpen = ref(false)
const editingSeries = ref<DocumentNumberSeriesItem | null>(null)

const moduleOptions = [
  { value: ALL_MODULES, label: 'Semua Modul' },
  { value: 'sales', label: 'Penjualan & POS' },
  { value: 'purchase', label: 'Pembelian' },
  { value: 'inventory', label: 'Inventori' },
]

const resetPeriodLabel: Record<string, string> = {
  daily: 'Harian',
  monthly: 'Bulanan',
  yearly: 'Tahunan',
  never: 'Berlanjut',
}

function mapErrorState(err: unknown, fallback: string): PanelErrorState {
  const normalized = normalizeError(err)
  if (normalized.type === 'forbidden') {
    if (normalized.errorCode === 'MODULE_NOT_ENTITLED') {
      return {
        kind: 'module_unavailable',
        message: normalized.message || 'Modul Pengaturan tidak tersedia pada paket aktif.',
      }
    }
    return {
      kind: 'permission_denied',
      message: normalized.message || 'Anda tidak memiliki izin untuk mengakses pengaturan ini.',
    }
  }
  return {
    kind: 'recoverable',
    message: normalized.message || fallback,
  }
}

function hydrateProfile(data: GeneralSettingData) {
  profileForm.name = data.name ?? ''
  profileForm.legal_name = data.legal_name ?? ''
  profileForm.tax_number = data.tax_number ?? ''
  profileForm.email = data.email ?? ''
  profileForm.phone = data.phone ?? ''
  profileForm.website = data.website ?? ''
  profileForm.address = data.address ?? ''
  profileForm.postal_code = data.postal_code ?? ''
  profileForm.timezone = data.timezone || 'Asia/Jakarta'
  profileForm.currency = data.currency || 'IDR'
  profileForm.locale = data.locale || 'id'
  profileForm.date_format = data.date_format || 'd M Y'
  profileForm.fiscal_year_start_month = Number(data.fiscal_year_start_month || 1)
  profileForm.currency_decimal_places = data.currency_decimal_places === 2 ? 2 : 0
  profileForm.rounding_mode = data.rounding_mode || 'nearest'
  profileForm.default_pricing_method = data.default_pricing_method === 'margin' ? 'margin' : 'markup'
  profileForm.default_pricing_percent = Number(data.default_pricing_percent ?? 25)
  profileForm.default_price_rounding_step = ([0, 100, 500, 1000].includes(Number(data.default_price_rounding_step))
    ? Number(data.default_price_rounding_step)
    : 500) as DefaultPriceRoundingStep
  setMerchantPricingDefaults({
    method: profileForm.default_pricing_method,
    percent: profileForm.default_pricing_percent,
    roundingStep: profileForm.default_price_rounding_step,
  })
}

async function fetchProfile() {
  profileLoading.value = true
  profileError.value = null
  try {
    const data = await generalSettingService.getGeneral()
    hydrateProfile(data)
  } catch (err) {
    profileError.value = mapErrorState(err, 'Gagal memuat pengaturan umum merchant.')
  } finally {
    profileLoading.value = false
  }
}

async function saveProfile() {
  formErrors.value = {}
  formGeneralError.value = ''

  if (!profileForm.name.trim()) {
    formErrors.value.name = 'Nama usaha wajib diisi.'
    return
  }
  if (!profileForm.email.trim()) {
    formErrors.value.email = 'Email merchant wajib diisi.'
    return
  }
  if (
    profileForm.default_pricing_method === 'margin' &&
    Number(profileForm.default_pricing_percent) >= 100
  ) {
    formErrors.value.default_pricing_percent = 'Target margin default harus kurang dari 100%.'
    return
  }

  profileSaving.value = true
  try {
    const updated = await generalSettingService.updateGeneral({
      name: profileForm.name.trim(),
      legal_name: profileForm.legal_name.trim() || null,
      tax_number: profileForm.tax_number.trim() || null,
      email: profileForm.email.trim(),
      phone: profileForm.phone.trim() || null,
      website: profileForm.website.trim() || null,
      address: profileForm.address.trim() || null,
      postal_code: profileForm.postal_code.trim() || null,
      timezone: profileForm.timezone,
      currency: profileForm.currency,
      locale: profileForm.locale,
      date_format: profileForm.date_format,
      fiscal_year_start_month: profileForm.fiscal_year_start_month,
      currency_decimal_places: profileForm.currency_decimal_places,
      rounding_mode: profileForm.rounding_mode,
      default_pricing_method: profileForm.default_pricing_method,
      default_pricing_percent: Number(profileForm.default_pricing_percent || 0),
      default_price_rounding_step: profileForm.default_price_rounding_step,
    })
    hydrateProfile(updated)
    toast.success('Pengaturan umum merchant berhasil disimpan.')
  } catch (err) {
    const normalized = normalizeError(err)
    if (normalized.type === 'validation') {
      formErrors.value = normalized.errors
    }
    formGeneralError.value = normalized.message
    toast.error(normalized.message)
  } finally {
    profileSaving.value = false
  }
}

async function fetchSeries() {
  seriesLoading.value = true
  seriesError.value = null
  try {
    seriesList.value = await generalSettingService.listDocumentSeries({
      module: moduleFilter.value === ALL_MODULES ? '' : moduleFilter.value,
      search: seriesSearch.value,
    })
  } catch (err) {
    seriesError.value = mapErrorState(err, 'Gagal memuat seri penomoran dokumen.')
  } finally {
    seriesLoading.value = false
  }
}

let seriesSearchTimer: ReturnType<typeof setTimeout> | null = null
watch(seriesSearch, () => {
  if (seriesSearchTimer) clearTimeout(seriesSearchTimer)
  seriesSearchTimer = setTimeout(() => {
    void fetchSeries()
  }, 300)
})
watch(moduleFilter, () => {
  void fetchSeries()
})

async function handleSeedSeries() {
  seriesSeeding.value = true
  try {
    await generalSettingService.seedDocumentSeries()
    toast.success('Seri penomoran dokumen default berhasil disinkronkan.')
    await fetchSeries()
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    seriesSeeding.value = false
  }
}

async function handleToggleSeriesActive(item: DocumentNumberSeriesItem, nextActive: boolean) {
  seriesTogglingId.value = item.id
  try {
    await generalSettingService.updateDocumentSeries(item.id, { is_active: nextActive })
    toast.success(`Format kustom "${item.name}" ${nextActive ? 'diaktifkan' : 'dinonaktifkan'}.`)
    await fetchSeries()
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    seriesTogglingId.value = null
  }
}

onMounted(() => {
  void Promise.all([fetchProfile(), fetchSeries()])
})
</script>

<template>
  <div class="grid items-start gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
    <nav aria-label="Kategori Pengaturan Umum" class="flex gap-1.5 overflow-x-auto pb-1 lg:sticky lg:top-4 lg:flex-col lg:overflow-visible lg:pb-0">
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
          class="flex size-8 shrink-0 items-center justify-center rounded-lg border transition-colors"
          :class="
            activeSection === item.key
              ? 'border-primary/20 bg-primary/10 text-primary'
              : 'border-border bg-background text-muted-foreground'
          "
        >
          <HugeiconsIcon :icon="item.icon" class="size-4" aria-hidden="true" />
        </div>
        <div class="min-w-0">
          <div class="truncate text-sm font-medium">{{ item.label }}</div>
          <div class="truncate text-[11px] text-muted-foreground">{{ item.description }}</div>
        </div>
      </button>
    </nav>

    <!-- Section 1: Profil & Regional Merchant -->
    <Card v-if="activeSection === 'profile'">
      <CardHeader class="flex flex-col gap-3 border-b md:flex-row md:items-center md:justify-between md:gap-4">
        <div class="min-w-0 flex-1 space-y-1">
          <CardTitle class="flex items-center gap-2 text-lg">
            <HugeiconsIcon :icon="Store01Icon" class="size-5 shrink-0 text-primary" aria-hidden="true" />
            Profil &amp; Pengaturan Regional Merchant
          </CardTitle>
          <CardDescription>
            Identitas resmi perusahaan, NPWP, zona waktu, mata uang, tahun fiskal, dan kebijakan pembulatan transaksi.
          </CardDescription>
        </div>

        <div v-if="canUpdate && !profileError && !profileLoading" class="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            size="sm"
            class="h-8 whitespace-nowrap"
            :disabled="profileSaving"
            @click="saveProfile"
          >
            <Spinner v-if="profileSaving" class="size-4" />
            Simpan Pengaturan
          </Button>
        </div>
      </CardHeader>

      <CardContent class="space-y-5">
        <div
          v-if="profileError"
          class="flex flex-col items-center justify-center rounded-xl border border-dashed p-10 text-center"
        >
          <div class="mb-3 rounded-full bg-muted p-3">
            <HugeiconsIcon
              :icon="profileError.kind === 'recoverable' ? Alert02Icon : LockIcon"
              class="size-6 text-muted-foreground"
              aria-hidden="true"
            />
          </div>
          <h3 class="text-base font-semibold">
            {{
              profileError.kind === 'module_unavailable'
                ? 'Modul Tidak Tersedia'
                : profileError.kind === 'permission_denied'
                  ? 'Akses Ditolak'
                  : 'Gagal Memuat Pengaturan Umum'
            }}
          </h3>
          <p class="mt-1 max-w-md text-sm text-muted-foreground">{{ profileError.message }}</p>
          <Button
            v-if="profileError.kind === 'recoverable'"
            type="button"
            variant="outline"
            size="sm"
            class="mt-4"
            @click="fetchProfile"
          >
            <HugeiconsIcon :icon="RefreshIcon" class="size-4" aria-hidden="true" />
            Coba Lagi
          </Button>
        </div>

        <div v-else-if="profileLoading" class="space-y-3">
          <Skeleton v-for="i in 5" :key="i" class="h-11 w-full" />
        </div>

        <form v-else class="space-y-6" @submit.prevent="saveProfile">
          <Alert v-if="formGeneralError" variant="destructive">
            <HugeiconsIcon :icon="Alert02Icon" class="size-4" aria-hidden="true" />
            <AlertTitle>Pengaturan belum tersimpan</AlertTitle>
            <AlertDescription>{{ formGeneralError }}</AlertDescription>
          </Alert>

          <section class="space-y-4">
            <div>
              <h3 class="text-sm font-semibold">Identitas Usaha</h3>
              <p class="text-xs text-muted-foreground">Digunakan pada kop dokumen cetak, faktur, dan informasi resmi merchant.</p>
            </div>

            <div class="grid gap-4 sm:grid-cols-2">
              <Field :data-invalid="!!formErrors.name">
                <FieldLabel for="gen-name" required>Nama Usaha / Brand</FieldLabel>
                <Input
                  id="gen-name"
                  v-model="profileForm.name"
                  maxlength="150"
                  :disabled="!canUpdate || profileSaving"
                  :aria-invalid="!!formErrors.name"
                />
                <FieldError v-if="formErrors.name">{{ formErrors.name }}</FieldError>
              </Field>

              <Field :data-invalid="!!formErrors.legal_name">
                <FieldLabel for="gen-legal" optional>Nama Badan Usaha (PT / CV)</FieldLabel>
                <Input
                  id="gen-legal"
                  v-model="profileForm.legal_name"
                  placeholder="Contoh: PT Jeevan Nusantara"
                  maxlength="150"
                  :disabled="!canUpdate || profileSaving"
                  :aria-invalid="!!formErrors.legal_name"
                />
                <FieldError v-if="formErrors.legal_name">{{ formErrors.legal_name }}</FieldError>
              </Field>

              <Field :data-invalid="!!formErrors.tax_number">
                <FieldLabel for="gen-npwp" optional>NPWP / Tax ID</FieldLabel>
                <Input
                  id="gen-npwp"
                  v-model="profileForm.tax_number"
                  placeholder="01.234.567.8-901.000"
                  maxlength="40"
                  class="tabular-nums"
                  :disabled="!canUpdate || profileSaving"
                  :aria-invalid="!!formErrors.tax_number"
                />
                <FieldError v-if="formErrors.tax_number">{{ formErrors.tax_number }}</FieldError>
              </Field>

              <Field :data-invalid="!!formErrors.email">
                <FieldLabel for="gen-email" required>Email Resmi</FieldLabel>
                <Input
                  id="gen-email"
                  v-model="profileForm.email"
                  type="email"
                  maxlength="150"
                  :disabled="!canUpdate || profileSaving"
                  :aria-invalid="!!formErrors.email"
                />
                <FieldError v-if="formErrors.email">{{ formErrors.email }}</FieldError>
              </Field>

              <Field :data-invalid="!!formErrors.phone">
                <FieldLabel for="gen-phone" optional>Telepon / WhatsApp</FieldLabel>
                <Input
                  id="gen-phone"
                  v-model="profileForm.phone"
                  placeholder="081234567890"
                  maxlength="32"
                  class="tabular-nums"
                  :disabled="!canUpdate || profileSaving"
                  :aria-invalid="!!formErrors.phone"
                />
                <FieldError v-if="formErrors.phone">{{ formErrors.phone }}</FieldError>
              </Field>

              <Field :data-invalid="!!formErrors.website">
                <FieldLabel for="gen-website" optional>Website</FieldLabel>
                <Input
                  id="gen-website"
                  v-model="profileForm.website"
                  placeholder="https://tokoanda.id"
                  maxlength="160"
                  :disabled="!canUpdate || profileSaving"
                  :aria-invalid="!!formErrors.website"
                />
                <FieldError v-if="formErrors.website">{{ formErrors.website }}</FieldError>
              </Field>
            </div>

            <div class="grid gap-4 sm:grid-cols-3">
              <Field :data-invalid="!!formErrors.address" class="sm:col-span-2">
                <FieldLabel for="gen-address" optional>Alamat Kantor Pusat</FieldLabel>
                <Textarea
                  id="gen-address"
                  v-model="profileForm.address"
                  rows="2"
                  maxlength="500"
                  placeholder="Alamat lengkap perusahaan..."
                  :disabled="!canUpdate || profileSaving"
                  :aria-invalid="!!formErrors.address"
                />
                <FieldError v-if="formErrors.address">{{ formErrors.address }}</FieldError>
              </Field>

              <Field :data-invalid="!!formErrors.postal_code">
                <FieldLabel for="gen-postal" optional>Kode Pos</FieldLabel>
                <Input
                  id="gen-postal"
                  v-model="profileForm.postal_code"
                  placeholder="10220"
                  maxlength="20"
                  class="tabular-nums"
                  :disabled="!canUpdate || profileSaving"
                  :aria-invalid="!!formErrors.postal_code"
                />
                <FieldError v-if="formErrors.postal_code">{{ formErrors.postal_code }}</FieldError>
              </Field>
            </div>
          </section>

          <section class="space-y-4 border-t pt-5">
            <div>
              <h3 class="text-sm font-semibold">Lokalisasi, Mata Uang &amp; Tahun Fiskal</h3>
              <p class="text-xs text-muted-foreground">Mengatur format tanggal, zona waktu server dokumen, serta pembulatan nominal.</p>
            </div>

            <div class="grid gap-4 sm:grid-cols-2">
              <Field :data-invalid="!!formErrors.timezone">
                <FieldLabel required>Zona Waktu</FieldLabel>
                <Select
                  :model-value="profileForm.timezone"
                  :disabled="!canUpdate || profileSaving"
                  @update:model-value="(val) => { profileForm.timezone = String(val) }"
                >
                  <SelectTrigger class="w-full" :aria-invalid="!!formErrors.timezone">
                    <SelectValue placeholder="Pilih zona waktu..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem v-for="opt in timezoneOptions" :key="opt.value" :value="opt.value">
                      {{ opt.label }}
                    </SelectItem>
                  </SelectContent>
                </Select>
                <FieldError v-if="formErrors.timezone">{{ formErrors.timezone }}</FieldError>
              </Field>

              <Field :data-invalid="!!formErrors.currency">
                <FieldLabel required>Mata Uang Utama</FieldLabel>
                <Select
                  :model-value="profileForm.currency"
                  :disabled="!canUpdate || profileSaving"
                  @update:model-value="(val) => { profileForm.currency = String(val) }"
                >
                  <SelectTrigger class="w-full" :aria-invalid="!!formErrors.currency">
                    <SelectValue placeholder="Pilih mata uang..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem v-for="opt in currencyOptions" :key="opt.value" :value="opt.value">
                      {{ opt.label }}
                    </SelectItem>
                  </SelectContent>
                </Select>
                <FieldError v-if="formErrors.currency">{{ formErrors.currency }}</FieldError>
              </Field>

              <Field :data-invalid="!!formErrors.locale">
                <FieldLabel required>Bahasa / Locale</FieldLabel>
                <Select
                  :model-value="profileForm.locale"
                  :disabled="!canUpdate || profileSaving"
                  @update:model-value="(val) => { profileForm.locale = String(val) as 'id' | 'en' }"
                >
                  <SelectTrigger class="w-full" :aria-invalid="!!formErrors.locale">
                    <SelectValue placeholder="Pilih bahasa..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem v-for="opt in localeOptions" :key="opt.value" :value="opt.value">
                      {{ opt.label }}
                    </SelectItem>
                  </SelectContent>
                </Select>
                <FieldError v-if="formErrors.locale">{{ formErrors.locale }}</FieldError>
              </Field>

              <Field :data-invalid="!!formErrors.date_format">
                <FieldLabel required>Format Tanggal Dokumen</FieldLabel>
                <Select
                  :model-value="profileForm.date_format"
                  :disabled="!canUpdate || profileSaving"
                  @update:model-value="(val) => { profileForm.date_format = String(val) as GeneralDateFormat }"
                >
                  <SelectTrigger class="w-full" :aria-invalid="!!formErrors.date_format">
                    <SelectValue placeholder="Pilih format tanggal..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem v-for="opt in dateFormatOptions" :key="opt.value" :value="opt.value">
                      {{ opt.label }}
                    </SelectItem>
                  </SelectContent>
                </Select>
                <FieldError v-if="formErrors.date_format">{{ formErrors.date_format }}</FieldError>
              </Field>

              <Field :data-invalid="!!formErrors.fiscal_year_start_month">
                <FieldLabel required>Awal Tahun Buku / Fiskal</FieldLabel>
                <Select
                  :model-value="String(profileForm.fiscal_year_start_month)"
                  :disabled="!canUpdate || profileSaving"
                  @update:model-value="(val) => { profileForm.fiscal_year_start_month = Number(val) }"
                >
                  <SelectTrigger class="w-full" :aria-invalid="!!formErrors.fiscal_year_start_month">
                    <SelectValue placeholder="Pilih bulan awal..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem v-for="opt in monthOptions" :key="opt.value" :value="opt.value">
                      {{ opt.label }}
                    </SelectItem>
                  </SelectContent>
                </Select>
                <FieldDescription>Umumnya Januari (1 Jan – 31 Des).</FieldDescription>
                <FieldError v-if="formErrors.fiscal_year_start_month">{{ formErrors.fiscal_year_start_month }}</FieldError>
              </Field>

              <Field :data-invalid="!!formErrors.currency_decimal_places">
                <FieldLabel required>Presisi Desimal Mata Uang</FieldLabel>
                <Select
                  :model-value="String(profileForm.currency_decimal_places)"
                  :disabled="!canUpdate || profileSaving"
                  @update:model-value="(val) => { profileForm.currency_decimal_places = Number(val) === 2 ? 2 : 0 }"
                >
                  <SelectTrigger class="w-full" :aria-invalid="!!formErrors.currency_decimal_places">
                    <SelectValue placeholder="Pilih presisi..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem v-for="opt in decimalOptions" :key="opt.value" :value="opt.value">
                      {{ opt.label }}
                    </SelectItem>
                  </SelectContent>
                </Select>
                <FieldError v-if="formErrors.currency_decimal_places">{{ formErrors.currency_decimal_places }}</FieldError>
              </Field>

              <Field :data-invalid="!!formErrors.rounding_mode" class="sm:col-span-2">
                <FieldLabel required>Aturan Pembulatan Nominal</FieldLabel>
                <Select
                  :model-value="profileForm.rounding_mode"
                  :disabled="!canUpdate || profileSaving"
                  @update:model-value="(val) => { profileForm.rounding_mode = String(val) as GeneralRoundingMode }"
                >
                  <SelectTrigger class="w-full" :aria-invalid="!!formErrors.rounding_mode">
                    <SelectValue placeholder="Pilih aturan pembulatan..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem v-for="opt in roundingOptions" :key="opt.value" :value="opt.value">
                      {{ opt.label }}
                    </SelectItem>
                  </SelectContent>
                </Select>
                <FieldError v-if="formErrors.rounding_mode">{{ formErrors.rounding_mode }}</FieldError>
              </Field>
            </div>
          </section>

          <!-- Subsection: Standar Perhitungan Harga Jual Produk -->
          <section class="space-y-4 border-t pt-6">
            <div>
              <h3 class="text-sm font-semibold text-foreground">Standar Perhitungan Harga Jual Produk</h3>
              <p class="text-xs text-muted-foreground">
                Menjadi nilai awal kalkulator harga jual pada form produk &amp; satuan tambahan untuk seluruh staf merchant ini. Harga tetap dapat diedit manual per produk.
              </p>
            </div>

            <div class="grid gap-4 sm:grid-cols-3">
              <Field :data-invalid="!!formErrors.default_pricing_method" class="sm:col-span-3 md:col-span-1">
                <FieldLabel required>Metode Default</FieldLabel>
                <Select
                  :model-value="profileForm.default_pricing_method"
                  :disabled="!canUpdate || profileSaving"
                  @update:model-value="(val) => { profileForm.default_pricing_method = String(val) as DefaultPricingMethod }"
                >
                  <SelectTrigger class="w-full" :aria-invalid="!!formErrors.default_pricing_method">
                    <SelectValue placeholder="Pilih metode..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem v-for="opt in pricingMethodOptions" :key="opt.value" :value="opt.value">
                      {{ opt.label }}
                    </SelectItem>
                  </SelectContent>
                </Select>
                <FieldError v-if="formErrors.default_pricing_method">{{ formErrors.default_pricing_method }}</FieldError>
              </Field>

              <Field :data-invalid="!!formErrors.default_pricing_percent">
                <FieldLabel required>
                  {{ profileForm.default_pricing_method === 'markup' ? 'Markup Default (%)' : 'Target Margin Default (%)' }}
                </FieldLabel>
                <div class="relative">
                  <Input
                    :model-value="String(profileForm.default_pricing_percent)"
                    type="number"
                    min="0"
                    :max="profileForm.default_pricing_method === 'margin' ? '99.9' : '1000'"
                    step="0.5"
                    class="pr-8 tabular-nums"
                    :disabled="!canUpdate || profileSaving"
                    :aria-invalid="!!formErrors.default_pricing_percent"
                    @update:model-value="(val) => { profileForm.default_pricing_percent = val === '' ? 0 : Number(val) }"
                  />
                  <span class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">%</span>
                </div>
                <FieldError v-if="formErrors.default_pricing_percent">{{ formErrors.default_pricing_percent }}</FieldError>
              </Field>

              <Field :data-invalid="!!formErrors.default_price_rounding_step">
                <FieldLabel required>Pembulatan Harga Default</FieldLabel>
                <Select
                  :model-value="String(profileForm.default_price_rounding_step)"
                  :disabled="!canUpdate || profileSaving"
                  @update:model-value="(val) => { profileForm.default_price_rounding_step = Number(val) as DefaultPriceRoundingStep }"
                >
                  <SelectTrigger class="w-full" :aria-invalid="!!formErrors.default_price_rounding_step">
                    <SelectValue placeholder="Pilih pembulatan..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem v-for="opt in ROUNDING_STEP_OPTIONS" :key="opt.value" :value="String(opt.value)">
                      {{ opt.label }}
                    </SelectItem>
                  </SelectContent>
                </Select>
                <FieldError v-if="formErrors.default_price_rounding_step">{{ formErrors.default_price_rounding_step }}</FieldError>
              </Field>
            </div>

            <div
              v-if="pricingSimulation && pricingSimulation.summary"
              class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-800 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300"
            >
              <span>
                Simulasi: HPP <strong class="tabular-nums">{{ idrFormatter.format(pricingSimulation.sampleCost) }}</strong>
                → Harga Jual <strong class="tabular-nums">{{ idrFormatter.format(pricingSimulation.price) }}</strong>
              </span>
              <span class="tabular-nums text-emerald-700 dark:text-emerald-400">
                Profit {{ idrFormatter.format(pricingSimulation.summary.profit) }} · Margin {{ pricingSimulation.summary.marginPercent.toFixed(1) }}%
              </span>
            </div>
          </section>
        </form>
      </CardContent>
    </Card>

    <!-- Section 2: Penomoran Dokumen -->
    <Card v-else>
      <CardHeader class="flex flex-col gap-3 border-b md:flex-row md:items-center md:justify-between md:gap-4">
        <div class="min-w-0 flex-1 space-y-1">
          <CardTitle class="flex items-center gap-2 text-lg">
            <HugeiconsIcon :icon="File02Icon" class="size-5 shrink-0 text-primary" aria-hidden="true" />
            Penomoran Dokumen Otomatis
          </CardTitle>
          <CardDescription>
            Sesuaikan prefix, pemisah, format tanggal, periode reset, dan panjang digit untuk transaksi POS, Pembelian, dan Inventori.
          </CardDescription>
        </div>

        <div v-if="canUpdate && !seriesError" class="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
          <Button
            type="button"
            variant="outline"
            size="sm"
            class="h-8 whitespace-nowrap"
            :disabled="seriesSeeding || seriesLoading"
            @click="handleSeedSeries"
          >
            <Spinner v-if="seriesSeeding" class="size-4" />
            <HugeiconsIcon v-else :icon="SparklesIcon" class="size-4" aria-hidden="true" />
            Sinkronkan Default
          </Button>
        </div>
      </CardHeader>

      <CardContent class="space-y-4">
        <div
          v-if="seriesError"
          class="flex flex-col items-center justify-center rounded-xl border border-dashed p-10 text-center"
        >
          <div class="mb-3 rounded-full bg-muted p-3">
            <HugeiconsIcon
              :icon="seriesError.kind === 'recoverable' ? Alert02Icon : LockIcon"
              class="size-6 text-muted-foreground"
              aria-hidden="true"
            />
          </div>
          <h3 class="text-base font-semibold">
            {{
              seriesError.kind === 'module_unavailable'
                ? 'Modul Tidak Tersedia'
                : seriesError.kind === 'permission_denied'
                  ? 'Akses Ditolak'
                  : 'Gagal Memuat Penomoran Dokumen'
            }}
          </h3>
          <p class="mt-1 max-w-md text-sm text-muted-foreground">{{ seriesError.message }}</p>
          <Button
            v-if="seriesError.kind === 'recoverable'"
            type="button"
            variant="outline"
            size="sm"
            class="mt-4"
            @click="fetchSeries"
          >
            <HugeiconsIcon :icon="RefreshIcon" class="size-4" aria-hidden="true" />
            Coba Lagi
          </Button>
        </div>

        <template v-else>
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div class="relative w-full sm:max-w-xs">
              <HugeiconsIcon
                :icon="Search01Icon"
                class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                v-model="seriesSearch"
                placeholder="Cari dokumen atau prefix..."
                class="pl-9"
              />
            </div>

            <div class="w-48">
              <ComboboxSelect
                :model-value="moduleFilter"
                :options="moduleOptions"
                placeholder="Modul"
                @update:model-value="(val) => { moduleFilter = String(val) as DocumentSeriesModule | typeof ALL_MODULES }"
              />
            </div>
          </div>

          <div v-if="seriesLoading" class="space-y-2.5 rounded-lg border p-4">
            <Skeleton v-for="i in 5" :key="i" class="h-11 w-full" />
          </div>

          <div
            v-else-if="seriesList.length === 0"
            class="flex flex-col items-center justify-center rounded-xl border border-dashed p-10 text-center"
          >
            <div class="mb-3 rounded-full bg-primary/10 p-3 text-primary">
              <HugeiconsIcon :icon="File02Icon" class="size-6" aria-hidden="true" />
            </div>
            <h3 class="text-base font-semibold">Tidak ada seri dokumen yang cocok</h3>
            <p class="mt-1 max-w-md text-sm text-muted-foreground">
              Coba ubah filter modul atau kata kunci pencarian.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              class="mt-4"
              @click="seriesSearch = ''; moduleFilter = ALL_MODULES"
            >
              Reset Filter
            </Button>
          </div>

          <div v-else class="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Jenis Dokumen</TableHead>
                  <TableHead>Modul</TableHead>
                  <TableHead>Pratinjau Nomor</TableHead>
                  <TableHead>Reset</TableHead>
                  <TableHead class="text-right">Digit</TableHead>
                  <TableHead>Aktif</TableHead>
                  <TableHead v-if="canUpdate" class="w-20 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow v-for="item in seriesList" :key="item.id">
                  <TableCell>
                    <div class="font-medium">{{ item.name }}</div>
                    <p class="text-xs text-muted-foreground">Prefix: {{ item.prefix }}</p>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{{ item.module_label }}</Badge>
                  </TableCell>
                  <TableCell class="font-medium tabular-nums">
                    {{ item.preview_number }}
                  </TableCell>
                  <TableCell>
                    <span class="text-sm text-muted-foreground">
                      {{ resetPeriodLabel[item.reset_period] ?? item.reset_period }}
                    </span>
                  </TableCell>
                  <TableCell class="text-right tabular-nums text-muted-foreground">
                    {{ item.padding_length }}
                  </TableCell>
                  <TableCell>
                    <Switch
                      v-if="canUpdate"
                      :model-value="item.is_active"
                      :disabled="seriesTogglingId === item.id"
                      @update:model-value="(val) => handleToggleSeriesActive(item, Boolean(val))"
                    />
                    <Badge v-else :variant="item.is_active ? 'default' : 'secondary'">
                      {{ item.is_active ? 'Aktif' : 'Standar' }}
                    </Badge>
                  </TableCell>
                  <TableCell v-if="canUpdate" class="text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      class="h-8"
                      @click="editingSeries = item; seriesDialogOpen = true"
                    >
                      <HugeiconsIcon :icon="Edit01Icon" class="size-4" aria-hidden="true" />
                      Ubah
                    </Button>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </template>
      </CardContent>
    </Card>
  </div>

  <DocumentSeriesFormDialog
    :open="seriesDialogOpen"
    :editing-series="editingSeries"
    @update:open="seriesDialogOpen = $event"
    @saved="fetchSeries()"
  />
</template>
