<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Alert02Icon, FloppyDiskIcon, Store01Icon } from '@hugeicons/core-free-icons'
import { toast } from 'vue-sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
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
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { useAuthStore } from '@/core/stores/auth.store'
import { useMerchantStore } from '@/core/stores/merchant.store'
import { normalizeError } from '@/lib/errors'
import { generalSettingService } from '../services/general-setting.service'
import type {
  DefaultPriceRoundingStep,
  DefaultPricingMethod,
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
import SettingsPanelState, { type SettingsStateKind } from './SettingsPanelState.vue'

type PanelErrorState = { kind: Exclude<SettingsStateKind, 'empty'>; message: string } | null

const auth = useAuthStore()
const merchantStore = useMerchantStore()
const canUpdate = computed(() => auth.hasRole('owner') || auth.hasPermission('core.setting.update'))

const loading = ref(true)
const saving = ref(false)
const errorState = ref<PanelErrorState>(null)
const formGeneralError = ref('')
const formErrors = ref<Record<string, string>>({})

const form = reactive<{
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
    Number(form.default_pricing_percent),
    form.default_pricing_method,
    form.default_price_rounding_step,
    form.rounding_mode,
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

function mapErrorState(err: unknown): PanelErrorState {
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
      message: normalized.message || 'Anda tidak memiliki izin untuk mengakses pengaturan umum.',
    }
  }
  return {
    kind: 'recoverable',
    message: normalized.message || 'Gagal memuat pengaturan umum merchant.',
  }
}

function hydrateProfile(data: GeneralSettingData) {
  form.name = data.name ?? ''
  form.legal_name = data.legal_name ?? ''
  form.tax_number = data.tax_number ?? ''
  form.email = data.email ?? ''
  form.phone = data.phone ?? ''
  form.website = data.website ?? ''
  form.address = data.address ?? ''
  form.postal_code = data.postal_code ?? ''
  form.timezone = data.timezone || 'Asia/Jakarta'
  form.currency = data.currency || 'IDR'
  form.locale = data.locale || 'id'
  form.date_format = data.date_format || 'd M Y'
  form.fiscal_year_start_month = Number(data.fiscal_year_start_month || 1)
  form.currency_decimal_places = data.currency_decimal_places === 2 ? 2 : 0
  form.rounding_mode = data.rounding_mode || 'nearest'
  form.default_pricing_method = data.default_pricing_method === 'margin' ? 'margin' : 'markup'
  form.default_pricing_percent = Number(data.default_pricing_percent ?? 25)
  form.default_price_rounding_step = ([0, 100, 500, 1000].includes(Number(data.default_price_rounding_step))
    ? Number(data.default_price_rounding_step)
    : 500) as DefaultPriceRoundingStep

  setMerchantPricingDefaults({
    method: form.default_pricing_method,
    percent: form.default_pricing_percent,
    roundingStep: form.default_price_rounding_step,
    roundingMode: form.rounding_mode,
  })

  if (merchantStore.merchant) {
    merchantStore.merchant = {
      ...merchantStore.merchant,
      name: form.name || merchantStore.merchant.name,
      timezone: form.timezone,
      currency: form.currency,
      locale: form.locale,
      date_format: form.date_format,
      fiscal_year_start_month: form.fiscal_year_start_month,
      currency_decimal_places: form.currency_decimal_places,
      rounding_mode: form.rounding_mode,
    }
  }
}

async function fetchProfile() {
  loading.value = true
  errorState.value = null
  try {
    const data = await generalSettingService.getGeneral()
    hydrateProfile(data)
  } catch (err) {
    errorState.value = mapErrorState(err)
  } finally {
    loading.value = false
  }
}

async function saveProfile() {
  formErrors.value = {}
  formGeneralError.value = ''

  if (!form.name.trim()) {
    formErrors.value.name = 'Nama usaha wajib diisi.'
    return
  }
  if (!form.email.trim()) {
    formErrors.value.email = 'Email merchant wajib diisi.'
    return
  }
  if (form.default_pricing_method === 'margin' && Number(form.default_pricing_percent) >= 100) {
    formErrors.value.default_pricing_percent = 'Target margin default harus kurang dari 100%.'
    return
  }

  saving.value = true
  try {
    const updated = await generalSettingService.updateGeneral({
      name: form.name.trim(),
      legal_name: form.legal_name.trim() || null,
      tax_number: form.tax_number.trim() || null,
      email: form.email.trim(),
      phone: form.phone.trim() || null,
      website: form.website.trim() || null,
      address: form.address.trim() || null,
      postal_code: form.postal_code.trim() || null,
      timezone: form.timezone,
      currency: form.currency,
      locale: form.locale,
      date_format: form.date_format,
      fiscal_year_start_month: form.fiscal_year_start_month,
      currency_decimal_places: form.currency_decimal_places,
      rounding_mode: form.rounding_mode,
      default_pricing_method: form.default_pricing_method,
      default_pricing_percent: Number(form.default_pricing_percent || 0),
      default_price_rounding_step: form.default_price_rounding_step,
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
    saving.value = false
  }
}

onMounted(() => {
  void fetchProfile()
})
</script>

<template>
  <SettingsPanelState
    v-if="errorState"
    :kind="errorState.kind"
    :message="errorState.message"
    @retry="fetchProfile"
  />

  <Card v-else>
    <CardHeader class="flex flex-col gap-3 border-b md:flex-row md:items-center md:justify-between md:gap-4">
      <div class="flex min-w-0 flex-1 flex-col gap-1">
        <CardTitle class="flex items-center gap-2 text-base">
          <HugeiconsIcon :icon="Store01Icon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
          Profil &amp; Pengaturan Regional Merchant
        </CardTitle>
        <CardDescription>
          Identitas resmi perusahaan, NPWP, zona waktu, mata uang, tahun fiskal, dan standar perhitungan harga jual.
        </CardDescription>
      </div>

      <div v-if="canUpdate && !loading" class="flex shrink-0 items-center gap-2">
        <Button
          type="button"
          size="sm"
          :disabled="saving"
          @click="saveProfile"
        >
          <Spinner v-if="saving" data-icon="inline-start" />
          <HugeiconsIcon v-else :icon="FloppyDiskIcon" data-icon="inline-start" aria-hidden="true" />
          Simpan Pengaturan
        </Button>
      </div>
    </CardHeader>

    <CardContent class="flex flex-col gap-5 pt-5">
      <div v-if="loading" class="flex flex-col gap-3">
        <Skeleton v-for="i in 5" :key="i" class="h-11 w-full" />
      </div>

      <form v-else class="flex flex-col gap-6" @submit.prevent="saveProfile">
        <Alert v-if="formGeneralError" variant="destructive">
          <HugeiconsIcon :icon="Alert02Icon" class="size-4" aria-hidden="true" />
          <AlertTitle>Pengaturan belum tersimpan</AlertTitle>
          <AlertDescription>{{ formGeneralError }}</AlertDescription>
        </Alert>

        <section class="flex flex-col gap-4">
          <div class="flex flex-col gap-0.5">
            <h3 class="text-sm font-semibold">Identitas Usaha</h3>
            <p class="text-xs text-muted-foreground">
              Digunakan pada kop dokumen cetak, faktur, dan informasi resmi merchant.
            </p>
          </div>

          <FieldGroup class="grid gap-4 sm:grid-cols-2">
            <Field :data-invalid="!!formErrors.name">
              <FieldLabel for="gen-name" required>Nama Usaha / Brand</FieldLabel>
              <Input
                id="gen-name"
                v-model="form.name"
                maxlength="150"
                :disabled="!canUpdate || saving"
                :aria-invalid="!!formErrors.name"
              />
              <FieldError v-if="formErrors.name">{{ formErrors.name }}</FieldError>
            </Field>

            <Field :data-invalid="!!formErrors.legal_name">
              <FieldLabel for="gen-legal" optional>Nama Badan Usaha (PT / CV)</FieldLabel>
              <Input
                id="gen-legal"
                v-model="form.legal_name"
                placeholder="Contoh: PT Jeevan Nusantara"
                maxlength="150"
                :disabled="!canUpdate || saving"
                :aria-invalid="!!formErrors.legal_name"
              />
              <FieldError v-if="formErrors.legal_name">{{ formErrors.legal_name }}</FieldError>
            </Field>

            <Field :data-invalid="!!formErrors.tax_number">
              <FieldLabel for="gen-npwp" optional>NPWP / Tax ID</FieldLabel>
              <Input
                id="gen-npwp"
                v-model="form.tax_number"
                placeholder="01.234.567.8-901.000"
                maxlength="40"
                class="tabular-nums"
                :disabled="!canUpdate || saving"
                :aria-invalid="!!formErrors.tax_number"
              />
              <FieldError v-if="formErrors.tax_number">{{ formErrors.tax_number }}</FieldError>
            </Field>

            <Field :data-invalid="!!formErrors.email">
              <FieldLabel for="gen-email" required>Email Resmi</FieldLabel>
              <Input
                id="gen-email"
                v-model="form.email"
                type="email"
                maxlength="150"
                :disabled="!canUpdate || saving"
                :aria-invalid="!!formErrors.email"
              />
              <FieldError v-if="formErrors.email">{{ formErrors.email }}</FieldError>
            </Field>

            <Field :data-invalid="!!formErrors.phone">
              <FieldLabel for="gen-phone" optional>Telepon / WhatsApp</FieldLabel>
              <Input
                id="gen-phone"
                v-model="form.phone"
                placeholder="081234567890"
                maxlength="32"
                class="tabular-nums"
                :disabled="!canUpdate || saving"
                :aria-invalid="!!formErrors.phone"
              />
              <FieldError v-if="formErrors.phone">{{ formErrors.phone }}</FieldError>
            </Field>

            <Field :data-invalid="!!formErrors.website">
              <FieldLabel for="gen-website" optional>Website</FieldLabel>
              <Input
                id="gen-website"
                v-model="form.website"
                placeholder="https://tokoanda.id"
                maxlength="160"
                :disabled="!canUpdate || saving"
                :aria-invalid="!!formErrors.website"
              />
              <FieldError v-if="formErrors.website">{{ formErrors.website }}</FieldError>
            </Field>
          </FieldGroup>

          <FieldGroup class="grid gap-4 sm:grid-cols-3">
            <Field :data-invalid="!!formErrors.address" class="sm:col-span-2">
              <FieldLabel for="gen-address" optional>Alamat Kantor Pusat</FieldLabel>
              <Textarea
                id="gen-address"
                v-model="form.address"
                rows="2"
                maxlength="500"
                placeholder="Alamat lengkap perusahaan..."
                :disabled="!canUpdate || saving"
                :aria-invalid="!!formErrors.address"
              />
              <FieldError v-if="formErrors.address">{{ formErrors.address }}</FieldError>
            </Field>

            <Field :data-invalid="!!formErrors.postal_code">
              <FieldLabel for="gen-postal" optional>Kode Pos</FieldLabel>
              <Input
                id="gen-postal"
                v-model="form.postal_code"
                placeholder="10220"
                maxlength="20"
                class="tabular-nums"
                :disabled="!canUpdate || saving"
                :aria-invalid="!!formErrors.postal_code"
              />
              <FieldError v-if="formErrors.postal_code">{{ formErrors.postal_code }}</FieldError>
            </Field>
          </FieldGroup>
        </section>

        <Separator />

        <section class="flex flex-col gap-4">
          <div class="flex flex-col gap-0.5">
            <h3 class="text-sm font-semibold">Lokalisasi, Mata Uang &amp; Tahun Fiskal</h3>
            <p class="text-xs text-muted-foreground">
              Mengatur format tanggal, zona waktu server dokumen, serta pembulatan nominal.
            </p>
          </div>

          <FieldGroup class="grid gap-4 sm:grid-cols-2">
            <Field :data-invalid="!!formErrors.timezone">
              <FieldLabel required>Zona Waktu</FieldLabel>
              <Select
                :model-value="form.timezone"
                :disabled="!canUpdate || saving"
                @update:model-value="(val) => { form.timezone = String(val) }"
              >
                <SelectTrigger class="w-full" :aria-invalid="!!formErrors.timezone">
                  <SelectValue placeholder="Pilih zona waktu..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem v-for="opt in timezoneOptions" :key="opt.value" :value="opt.value">
                      {{ opt.label }}
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
              <FieldError v-if="formErrors.timezone">{{ formErrors.timezone }}</FieldError>
            </Field>

            <Field :data-invalid="!!formErrors.currency">
              <FieldLabel required>Mata Uang Utama</FieldLabel>
              <Select
                :model-value="form.currency"
                :disabled="!canUpdate || saving"
                @update:model-value="(val) => { form.currency = String(val) }"
              >
                <SelectTrigger class="w-full" :aria-invalid="!!formErrors.currency">
                  <SelectValue placeholder="Pilih mata uang..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem v-for="opt in currencyOptions" :key="opt.value" :value="opt.value">
                      {{ opt.label }}
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
              <FieldError v-if="formErrors.currency">{{ formErrors.currency }}</FieldError>
            </Field>

            <Field :data-invalid="!!formErrors.locale">
              <FieldLabel required>Bahasa / Locale</FieldLabel>
              <Select
                :model-value="form.locale"
                :disabled="!canUpdate || saving"
                @update:model-value="(val) => { form.locale = String(val) as 'id' | 'en' }"
              >
                <SelectTrigger class="w-full" :aria-invalid="!!formErrors.locale">
                  <SelectValue placeholder="Pilih bahasa..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem v-for="opt in localeOptions" :key="opt.value" :value="opt.value">
                      {{ opt.label }}
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
              <FieldError v-if="formErrors.locale">{{ formErrors.locale }}</FieldError>
            </Field>

            <Field :data-invalid="!!formErrors.date_format">
              <FieldLabel required>Format Tanggal Dokumen</FieldLabel>
              <Select
                :model-value="form.date_format"
                :disabled="!canUpdate || saving"
                @update:model-value="(val) => { form.date_format = String(val) as GeneralDateFormat }"
              >
                <SelectTrigger class="w-full" :aria-invalid="!!formErrors.date_format">
                  <SelectValue placeholder="Pilih format tanggal..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem v-for="opt in dateFormatOptions" :key="opt.value" :value="opt.value">
                      {{ opt.label }}
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
              <FieldError v-if="formErrors.date_format">{{ formErrors.date_format }}</FieldError>
            </Field>

            <Field :data-invalid="!!formErrors.fiscal_year_start_month">
              <FieldLabel required>Awal Tahun Buku / Fiskal</FieldLabel>
              <Select
                :model-value="String(form.fiscal_year_start_month)"
                :disabled="!canUpdate || saving"
                @update:model-value="(val) => { form.fiscal_year_start_month = Number(val) }"
              >
                <SelectTrigger class="w-full" :aria-invalid="!!formErrors.fiscal_year_start_month">
                  <SelectValue placeholder="Pilih bulan awal..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem v-for="opt in monthOptions" :key="opt.value" :value="opt.value">
                      {{ opt.label }}
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
              <FieldDescription>Umumnya Januari (1 Jan – 31 Des).</FieldDescription>
              <FieldError v-if="formErrors.fiscal_year_start_month">{{ formErrors.fiscal_year_start_month }}</FieldError>
            </Field>

            <Field :data-invalid="!!formErrors.currency_decimal_places">
              <FieldLabel required>Presisi Desimal Mata Uang</FieldLabel>
              <Select
                :model-value="String(form.currency_decimal_places)"
                :disabled="!canUpdate || saving"
                @update:model-value="(val) => { form.currency_decimal_places = Number(val) === 2 ? 2 : 0 }"
              >
                <SelectTrigger class="w-full" :aria-invalid="!!formErrors.currency_decimal_places">
                  <SelectValue placeholder="Pilih presisi..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem v-for="opt in decimalOptions" :key="opt.value" :value="opt.value">
                      {{ opt.label }}
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
              <FieldError v-if="formErrors.currency_decimal_places">{{ formErrors.currency_decimal_places }}</FieldError>
            </Field>

            <Field :data-invalid="!!formErrors.rounding_mode" class="sm:col-span-2">
              <FieldLabel required>Aturan Pembulatan Nominal</FieldLabel>
              <Select
                :model-value="form.rounding_mode"
                :disabled="!canUpdate || saving"
                @update:model-value="(val) => { form.rounding_mode = String(val) as GeneralRoundingMode }"
              >
                <SelectTrigger class="w-full" :aria-invalid="!!formErrors.rounding_mode">
                  <SelectValue placeholder="Pilih aturan pembulatan..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem v-for="opt in roundingOptions" :key="opt.value" :value="opt.value">
                      {{ opt.label }}
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
              <FieldError v-if="formErrors.rounding_mode">{{ formErrors.rounding_mode }}</FieldError>
            </Field>
          </FieldGroup>
        </section>

        <Separator />

        <section class="flex flex-col gap-4">
          <div class="flex flex-col gap-0.5">
            <h3 class="text-sm font-semibold text-foreground">Standar Perhitungan Harga Jual Produk</h3>
            <p class="text-xs text-muted-foreground">
              Menjadi nilai awal kalkulator harga jual pada form produk &amp; satuan tambahan. Harga tetap dapat diedit manual per produk.
            </p>
          </div>

          <FieldGroup class="grid gap-4 sm:grid-cols-3">
            <Field :data-invalid="!!formErrors.default_pricing_method" class="sm:col-span-3 md:col-span-1">
              <FieldLabel required>Metode Default</FieldLabel>
              <Select
                :model-value="form.default_pricing_method"
                :disabled="!canUpdate || saving"
                @update:model-value="(val) => { form.default_pricing_method = String(val) as DefaultPricingMethod }"
              >
                <SelectTrigger class="w-full" :aria-invalid="!!formErrors.default_pricing_method">
                  <SelectValue placeholder="Pilih metode..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem v-for="opt in pricingMethodOptions" :key="opt.value" :value="opt.value">
                      {{ opt.label }}
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
              <FieldError v-if="formErrors.default_pricing_method">{{ formErrors.default_pricing_method }}</FieldError>
            </Field>

            <Field :data-invalid="!!formErrors.default_pricing_percent">
              <FieldLabel required>
                {{ form.default_pricing_method === 'markup' ? 'Markup Default (%)' : 'Target Margin Default (%)' }}
              </FieldLabel>
              <NumberField
                :model-value="form.default_pricing_percent"
                :min="0"
                :max="form.default_pricing_method === 'margin' ? 99.5 : 1000"
                :step="0.5"
                :disabled="!canUpdate || saving"
                @update:model-value="(val) => { form.default_pricing_percent = Number(val ?? 0) }"
              >
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput class="tabular-nums" :aria-invalid="!!formErrors.default_pricing_percent" />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
              <FieldError v-if="formErrors.default_pricing_percent">{{ formErrors.default_pricing_percent }}</FieldError>
            </Field>

            <Field :data-invalid="!!formErrors.default_price_rounding_step">
              <FieldLabel required>Pembulatan Harga Default</FieldLabel>
              <Select
                :model-value="String(form.default_price_rounding_step)"
                :disabled="!canUpdate || saving"
                @update:model-value="(val) => { form.default_price_rounding_step = Number(val) as DefaultPriceRoundingStep }"
              >
                <SelectTrigger class="w-full" :aria-invalid="!!formErrors.default_price_rounding_step">
                  <SelectValue placeholder="Pilih pembulatan..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem v-for="opt in ROUNDING_STEP_OPTIONS" :key="opt.value" :value="String(opt.value)">
                      {{ opt.label }}
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
              <FieldError v-if="formErrors.default_price_rounding_step">{{ formErrors.default_price_rounding_step }}</FieldError>
            </Field>
          </FieldGroup>

          <Alert v-if="pricingSimulation && pricingSimulation.summary">
            <AlertDescription class="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span>
                Simulasi: HPP <strong class="tabular-nums">{{ idrFormatter.format(pricingSimulation.sampleCost) }}</strong>
                → Harga Jual <strong class="tabular-nums">{{ idrFormatter.format(pricingSimulation.price) }}</strong>
              </span>
              <span class="tabular-nums text-muted-foreground">
                Profit {{ idrFormatter.format(pricingSimulation.summary.profit) }} · Margin {{ pricingSimulation.summary.marginPercent.toFixed(1) }}%
              </span>
            </AlertDescription>
          </Alert>
        </section>
      </form>
    </CardContent>
  </Card>
</template>
