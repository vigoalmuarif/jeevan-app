<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { router } from "@/core/router/route";
import { toast } from "vue-sonner";
import { normalizeError } from "@/lib/errors";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import ServerComboBox from "@/components/server-combobox/ServerComboBox.vue";

import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
} from "@/components/ui/field";

import { branchService } from "../../services/branch.service";
import { regionService } from "../../services/region.service";
import { useWilayah } from "@/core/composables/useWilayah";
import type { ComboboxFetcher, ComboboxOption } from "@/core/composables/useComboBox";

import type {
  BranchPayload,
  BranchEditResponse,
} from "@/core/types/branch.types";
import type { WarehouseInfo } from "@/core/types/warehouse.types";
import type { WilayahKelurahan } from "@/core/types/wilayah.types";

import {
  Store,
  Warehouse,
  MapPin,
  Receipt,
  ArrowLeft,
  Building2,
} from "@lucide/vue";

const route = useRoute();
const isEdit = computed(() => !!route.params.slug);

const loading = ref(false);
const loadingFetch = ref(false);
const errors = ref<Record<string, string>>({});
const generalError = ref("");

const initialRegionOption = ref<ComboboxOption | null>(null);
const connectedWarehouses = ref<WarehouseInfo[]>([]);
const showAdvancedPosSource = ref(false);

const systemOutletWarehouse = computed(() =>
  connectedWarehouses.value.find((w) => w.is_system_outlet),
);
const physicalWarehouses = computed(() =>
  connectedWarehouses.value.filter((w) => !w.is_system_outlet),
);
const posStockSourceLabel = computed(() => {
  const primary = connectedWarehouses.value.find((w) => w.id === branch.value.primary_warehouse_id);
  if (!primary || primary.is_system_outlet) {
    return "Stok Outlet (Otomatis)";
  }
  return `Gudang: ${primary.name} (${primary.code})`;
});

const initialBranch: BranchPayload = {
  code: "",
  name: "",
  email: "",
  phone: "",
  province_code: "",
  regency_code: "",
  district_code: "",
  village_code: "",
  postal_code: "",
  address: "",
  receipt_header: "",
  receipt_footer: "",
  is_active: true,
  is_main: false,
  region_id: null,
  warehouse_ids: [],
  primary_warehouse_id: null,
};

const branch = ref<BranchPayload>({ ...initialBranch });
const isMainOriginal = ref(false);

const { selected, fetcher, onKelurahanSelect } = useWilayah();

/**
 * Fetcher ServerComboBox untuk mencari regional operasional aktif
 */
const fetchRegionOptions: ComboboxFetcher = async (query = "") => {
  try {
    const data = await regionService.options();
    const activeRegions = (data || []).filter((r) => r.is_active);
    const list = activeRegions.map((r) => ({
      id: r.id,
      name: `${r.name} (${r.code})`,
      region_name: r.name,
      code: r.code,
      type: r.type,
    }));

    if (!query) return list;
    const q = query.toLowerCase();
    return list.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q)
    );
  } catch (err) {
    console.error("Gagal memuat options regional:", err);
    return [];
  }
};

async function fetchBranchBySlug() {
  loadingFetch.value = true;
  generalError.value = "";

  try {
    const res = await branchService.edit(route.params.slug as string);
    syncBranchResponse(res.data);
  } catch (err) {
    generalError.value = normalizeError(err).message;
  } finally {
    loadingFetch.value = false;
  }
}

function syncBranchResponse(data: BranchEditResponse) {
  branch.value.code = data.code;
  branch.value.name = data.name;
  branch.value.email = data.email ?? "";
  branch.value.phone = data.phone ?? "";
  branch.value.province_code = data.address?.province?.kode ?? "";
  branch.value.regency_code = data.address?.regency?.kode ?? "";
  branch.value.district_code = data.address?.district?.kode ?? "";
  branch.value.village_code = data.address?.village?.kode ?? "";
  branch.value.postal_code = data.address?.postal_code ?? "";
  branch.value.address = data.address?.street ?? "";
  branch.value.receipt_header = data.receipt_header ?? "";
  branch.value.receipt_footer = data.receipt_footer ?? "";
  branch.value.is_active = data.is_active;
  branch.value.is_main = data.is_main;
  branch.value.region_id = data.region_id ?? null;

  if (data.region) {
    initialRegionOption.value = {
      id: data.region.id,
      name: `${data.region.name} (${data.region.code})`,
      region_name: data.region.name,
      code: data.region.code,
      type: data.region.type,
    };
  }

  connectedWarehouses.value = data.warehouses ?? [];
  branch.value.warehouse_ids = (data.warehouses ?? []).map((w) => w.id);
  branch.value.primary_warehouse_id =
    data.primary_warehouse_id ?? (data.warehouses?.[0]?.id ?? null);
  const currentPrimary = connectedWarehouses.value.find(
    (w) => w.id === branch.value.primary_warehouse_id,
  );
  showAdvancedPosSource.value = Boolean(currentPrimary && !currentPrimary.is_system_outlet);

  selected.value = {
    village_code: data.address?.village?.kode,
    village_name: data.address?.village?.nama,
    district_code: data.address?.district?.kode,
    district_name: data.address?.district?.nama,
    regency_code: data.address?.regency?.kode,
    regency_name: data.address?.regency?.nama,
    province_code: data.address?.province?.kode,
    province_name: data.address?.province?.nama,
  };

  isMainOriginal.value = data.is_main;
}

function handleIsMainChange() {
  if (isMainOriginal.value && !branch.value.is_active) {
    branch.value.is_active = true;
    toast.warning(
      "Cabang Utama tidak dapat dinonaktifkan. Silakan tetapkan cabang lain terlebih dahulu sebagai cabang utama.",
    );
    return;
  }
}

watch(selected, (val) => {
  if (val) {
    branch.value.province_code = (val.province_code as string) || "";
    branch.value.regency_code = (val.regency_code as string) || "";
    branch.value.district_code = (val.district_code as string) || "";
    branch.value.village_code = (val.village_code as string) || "";
  }
});

async function handleSubmit() {
  loading.value = true;
  errors.value = {};
  generalError.value = "";

  try {
    if (isEdit.value) {
      await branchService.update(branch.value, route.params.slug as string);
      toast.success("Profil cabang berhasil diperbarui 🎉");
      router.push({ name: "operational.branches.index" });
    } else {
      await branchService.store(branch.value);
      router.push({
        name: "operational.branches.index",
        query: { isCreated: "true" },
      });
    }
  } catch (err) {
    const error = normalizeError(err);
    if (error.status === 422) {
      errors.value = error.errors;
      toast.error("Mohon periksa kembali isian form yang belum sesuai.");
    } else {
      generalError.value = error.message;
      toast.error(error.message);
    }
  } finally {
    loading.value = false;
  }
}

onMounted(async () => {
  if (isEdit.value) {
    await fetchBranchBySlug();
  }
});
</script>

<template>
  <div class="max-w-4xl mx-auto space-y-6 pb-16">
    <!-- Top Action & Navigation -->
    <div class="flex items-center justify-between gap-4">
      <div class="flex items-center gap-3">
        <RouterLink
          :to="{ name: 'operational.branches.index' }"
          class="inline-flex size-9 items-center justify-center rounded-lg border bg-card hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft class="size-4" />
        </RouterLink>
        <div>
          <h1 class="text-2xl font-bold tracking-tight">
            {{ isEdit ? "Ubah Profil Cabang" : "Tambah Cabang Baru" }}
          </h1>
          <p class="text-xs text-muted-foreground">
            {{
              isEdit
                ? `Kelola data operasional, wilayah, dan penugasan gudang utama untuk ${branch.name || 'cabang ini'}.`
                : "Daftarkan outlet cabang baru, cakupan regional, dan alokasi gudang kasir."
            }}
          </p>
        </div>
      </div>
    </div>

    <!-- Alert Error Global -->
    <Alert variant="destructive" v-if="generalError">
      <AlertTitle>Terjadi Kendala</AlertTitle>
      <AlertDescription>{{ generalError }}</AlertDescription>
    </Alert>

    <!-- Loading State Fetch Detail -->
    <div
      v-if="loadingFetch"
      class="min-h-[40vh] flex flex-col items-center justify-center gap-3 rounded-2xl border bg-card p-12"
    >
      <Spinner class="size-8 text-primary" />
      <p class="text-sm text-muted-foreground">Memuat data cabang...</p>
    </div>

    <!-- Form Body -->
    <form v-else @submit.prevent="handleSubmit" class="space-y-6">
      <!-- 1. Identitas & Status Cabang -->
      <Card>
        <CardHeader class="pb-4">
          <div class="flex items-center gap-2">
            <Store class="size-5 text-primary" />
            <CardTitle class="text-base font-semibold">Identitas & Status Cabang</CardTitle>
          </div>
          <CardDescription class="text-xs">
            Kode unik cabang digunakan sebagai prefix nomor nota/faktur transaksi POS.
          </CardDescription>
        </CardHeader>
        <CardContent class="space-y-5">
          <FieldSet>
            <!-- Switch Status Bar -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl bg-muted/40 p-4 border mb-5">
              <!-- Switch HQ / Main Branch -->
              <Field orientation="horizontal" class="items-center justify-between">
                <FieldContent class="space-y-0.5">
                  <FieldLabel for="isMain">Cabang Utama (HQ)</FieldLabel>
                  <FieldDescription>Pusat operasional utama bisnis merchant</FieldDescription>
                </FieldContent>
                <Badge
                  v-if="isMainOriginal"
                  variant="secondary"
                  class="bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20 text-xs"
                >
                  HQ Aktif
                </Badge>
                <Switch
                  v-else
                  id="isMain"
                  v-model="branch.is_main"
                  @update:model-value="handleIsMainChange"
                />
              </Field>

              <!-- Switch Status Aktif -->
              <Field orientation="horizontal" class="items-center justify-between">
                <FieldContent class="space-y-0.5">
                  <FieldLabel for="isActive">Status Operasional</FieldLabel>
                  <FieldDescription>Izinkan cabang menerima transaksi kasir</FieldDescription>
                </FieldContent>
                <Switch
                  id="isActive"
                  v-model="branch.is_active"
                  @update:model-value="handleIsMainChange"
                />
              </Field>
            </div>

            <!-- Input Identitas Grid -->
            <FieldGroup class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <!-- Kode Cabang -->
              <Field :data-invalid="!!errors.code">
                <FieldLabel for="branch-code" required>Kode Cabang</FieldLabel>
                <Input
                  id="branch-code"
                  v-model="branch.code"
                  placeholder="misal: SBY01"
                  class="uppercase font-mono text-sm"
                  @input="branch.code = ($event.target as HTMLInputElement).value.toUpperCase()"
                  :aria-invalid="!!errors.code"
                />
                <FieldDescription>Prefix unik untuk transaksi di cabang ini.</FieldDescription>
                <FieldError v-if="errors.code">{{ errors.code }}</FieldError>
              </Field>

              <!-- Nama Cabang -->
              <Field :data-invalid="!!errors.name">
                <FieldLabel for="branch-name" required>Nama Cabang</FieldLabel>
                <Input
                  id="branch-name"
                  v-model="branch.name"
                  placeholder="misal: Cabang Surabaya Gubeng"
                  class="text-sm"
                  :aria-invalid="!!errors.name"
                />
                <FieldError v-if="errors.name">{{ errors.name }}</FieldError>
              </Field>

              <!-- Email Cabang -->
              <Field :data-invalid="!!errors.email">
                <FieldLabel for="branch-email" optional>Email Cabang</FieldLabel>
                <Input
                  id="branch-email"
                  v-model="branch.email"
                  type="email"
                  placeholder="outlet.sby@bisnis.com"
                  class="text-sm"
                  :aria-invalid="!!errors.email"
                />
                <FieldError v-if="errors.email">{{ errors.email }}</FieldError>
              </Field>

              <!-- Nomor Telepon -->
              <Field :data-invalid="!!errors.phone">
                <FieldLabel for="branch-phone" optional>Nomor Telepon</FieldLabel>
                <Input
                  id="branch-phone"
                  v-model="branch.phone"
                  placeholder="misal: 081234567890"
                  class="text-sm font-mono"
                  :aria-invalid="!!errors.phone"
                />
                <FieldError v-if="errors.phone">{{ errors.phone }}</FieldError>
              </Field>
            </FieldGroup>
          </FieldSet>
        </CardContent>
      </Card>

      <!-- 2. Regional Operasional (Menggunakan Field + ServerComboBox) -->
      <Card>
        <CardHeader class="pb-4">
          <div class="flex items-center gap-2">
            <Building2 class="size-5 text-primary" />
            <CardTitle class="text-base font-semibold">Cakupan Regional Operasional</CardTitle>
          </div>
          <CardDescription class="text-xs">
            Yurisdiksi logistik cabang. Cabang hanya dapat dilayani oleh gudang yang mencakup regional yang sama.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FieldSet>
            <Field :data-invalid="!!errors.region_id" class="max-w-lg">
              <FieldLabel required>Regional Cabang</FieldLabel>
              <ServerComboBox
                v-model="branch.region_id"
                :fetcher="fetchRegionOptions"
                value-key="id"
                label-key="name"
                placeholder="Cari dan pilih regional operasional..."
                search-placeholder="Ketik nama atau kode regional..."
                empty-text="Regional aktif tidak ditemukan."
                :initial-option="initialRegionOption"
                :aria-invalid="!!errors.region_id"
                @select="initialRegionOption = $event as ComboboxOption | null"
              >
                <template #option="{ option }">
                  <div class="flex items-center justify-between w-full py-0.5">
                    <div class="flex flex-col">
                      <span class="font-medium text-xs text-foreground">{{ (option as any).region_name || option.name }}</span>
                      <span class="text-[11px] text-muted-foreground font-mono">Kode: {{ (option as any).code }}</span>
                    </div>
                    <Badge variant="outline" class="text-[10px] uppercase font-mono tracking-wider">
                      {{ (option as any).type || 'Regional' }}
                    </Badge>
                  </div>
                </template>
              </ServerComboBox>
              <FieldDescription>Pencarian dinamis regional aktif milik merchant.</FieldDescription>
              <FieldError v-if="errors.region_id">{{ errors.region_id }}</FieldError>
            </Field>
          </FieldSet>
        </CardContent>
      </Card>

      <!-- 3. Lokasi & Alamat Fisik (Menggunakan Field & Layout Clean) -->
      <Card>
        <CardHeader class="pb-4">
          <div class="flex items-center gap-2">
            <MapPin class="size-5 text-primary" />
            <CardTitle class="text-base font-semibold">Lokasi & Alamat Fisik</CardTitle>
          </div>
          <CardDescription class="text-xs">
            Detail lokasi fisik cabang untuk keperluan pengiriman barang dan koordinasi antar outlet.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FieldSet class="space-y-4">
            <!-- Row 1: Kelurahan / Desa -->
            <Field :data-invalid="!!errors.village_code">
              <FieldLabel required>Kelurahan / Desa</FieldLabel>
              <ServerComboBox
                v-model="branch.village_code"
                :fetcher="fetcher"
                value-key="village_code"
                label-key="village_name"
                placeholder="Ketik nama kelurahan atau desa..."
                search-placeholder="Cari kelurahan/desa di Indonesia..."
                :initialOption="selected"
                @select="onKelurahanSelect($event as WilayahKelurahan | null)"
              >
                <template #option="{ option }">
                  <div class="flex flex-col py-0.5">
                    <span class="font-medium text-xs text-foreground">{{ option.village_name }}</span>
                    <span class="text-[11px] text-muted-foreground">
                      Kec. {{ option.district_name }}, {{ option.regency_name }}, {{ option.province_name }}
                    </span>
                  </div>
                </template>
              </ServerComboBox>
              <FieldError v-if="errors.village_code">{{ errors.village_code }}</FieldError>
            </Field>

            <!-- Row 2: Hierarki Administratif Wilayah Otomatis (Grid 3 Kolom Seimbang) -->
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field>
                <FieldLabel class="text-muted-foreground">Kecamatan</FieldLabel>
                <Input
                  :value="selected.district_name || '—'"
                  disabled
                  class="bg-muted/40 font-medium text-xs h-9 cursor-not-allowed"
                />
              </Field>
              <Field>
                <FieldLabel class="text-muted-foreground">Kabupaten / Kota</FieldLabel>
                <Input
                  :value="selected.regency_name || '—'"
                  disabled
                  class="bg-muted/40 font-medium text-xs h-9 cursor-not-allowed"
                />
              </Field>
              <Field>
                <FieldLabel class="text-muted-foreground">Provinsi</FieldLabel>
                <Input
                  :value="selected.province_name || '—'"
                  disabled
                  class="bg-muted/40 font-medium text-xs h-9 cursor-not-allowed"
                />
              </Field>
            </div>

            <!-- Row 3: Detail Alamat Jalan (Textarea Full-Width) -->
            <Field :data-invalid="!!errors.address">
              <FieldLabel for="street-address" required>Detail Alamat Jalan & Nomor Bangunan</FieldLabel>
              <Textarea
                id="street-address"
                v-model="branch.address"
                placeholder="misal: Jl. Raya Gubeng No. 123, Blok A-2, Dekat Stasiun Gubeng..."
                rows="3"
                class="w-full text-sm resize-none min-h-[84px] leading-relaxed"
                :aria-invalid="!!errors.address"
              />
              <FieldError v-if="errors.address">{{ errors.address }}</FieldError>
            </Field>

            <!-- Row 4: Kode Pos -->
            <Field :data-invalid="!!errors.postal_code" class="max-w-xs">
              <FieldLabel for="postal-code" optional>Kode Pos</FieldLabel>
              <Input
                id="postal-code"
                v-model="branch.postal_code"
                placeholder="misal: 60281"
                class="font-mono text-sm"
                :aria-invalid="!!errors.postal_code"
              />
              <FieldError v-if="errors.postal_code">{{ errors.postal_code }}</FieldError>
            </Field>
          </FieldSet>
        </CardContent>
      </Card>

      <!-- 4. Stok Outlet & Pengaturan Gudang Cabang -->
      <Card>
        <CardHeader class="pb-4">
          <div class="flex items-center gap-2">
            <Warehouse class="size-5 text-primary" />
            <CardTitle class="text-base font-semibold">Stok Outlet &amp; Pengaturan Gudang</CardTitle>
          </div>
          <CardDescription class="text-xs">
            Setiap cabang otomatis memiliki lokasi Stok Outlet sendiri tanpa perlu membuat gudang.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <!-- JIKA MODE CREATE: Tampilkan Banner Edukasi Otomatisasi -->
          <div v-if="!isEdit" class="rounded-xl border border-primary/20 bg-primary/5 p-4 flex items-start gap-3.5">
            <div class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Warehouse class="size-5" />
            </div>
            <div class="space-y-1">
              <h4 class="text-sm font-semibold text-foreground">
                Stok Outlet Otomatis Aktif
              </h4>
              <p class="text-xs text-muted-foreground leading-relaxed">
                Saat cabang <strong>{{ branch.name || 'Cabang Baru' }}</strong> disimpan, sistem otomatis menyiapkan
                <strong>Stok Outlet</strong> bawaan untuk kasir POS &amp; penerimaan barang tanpa perlu membuat gudang terpisah.
              </p>
            </div>
          </div>

          <!-- JIKA MODE EDIT -->
          <div v-else class="space-y-4">
            <!-- Ringkasan Stok Outlet Bawaan -->
            <div class="rounded-xl border bg-emerald-500/5 border-emerald-500/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div class="flex items-start gap-3">
                <div class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                  <Store class="size-5" />
                </div>
                <div class="space-y-1">
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="text-sm font-semibold text-foreground">
                      {{ systemOutletWarehouse?.name || branch.name || 'Stok Outlet' }}
                    </span>
                    <span
                      v-if="systemOutletWarehouse?.code"
                      class="font-mono text-[11px] text-muted-foreground"
                    >
                      ({{ systemOutletWarehouse.code }})
                    </span>
                    <Badge class="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-[10px]">
                      Stok Outlet Bawaan
                    </Badge>
                  </div>
                  <p class="text-xs text-muted-foreground">
                    Sumber stok kasir POS saat ini: <strong class="text-foreground">{{ posStockSourceLabel }}</strong>
                  </p>
                </div>
              </div>

              <RouterLink
                v-if="physicalWarehouses.length === 0"
                :to="{ name: 'operational.warehouses.create' }"
                class="text-xs font-medium text-primary hover:underline shrink-0"
              >
                + Tambah Gudang Cabang (Opsional)
              </RouterLink>
            </div>

            <!-- Jika cabang punya gudang fisik tambahan: tampilkan daftar & pengaturan lanjutan POS -->
            <template v-if="physicalWarehouses.length > 0">
              <div class="space-y-2 pt-2 border-t">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-medium text-foreground">Gudang Cabang Terhubung ({{ physicalWarehouses.length }}):</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    class="h-7 text-xs text-primary"
                    @click="showAdvancedPosSource = !showAdvancedPosSource"
                  >
                    {{ showAdvancedPosSource ? "Sembunyikan Pengaturan Lanjutan" : "Pengaturan Lanjutan (Titik Potong POS)" }}
                  </Button>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div
                    v-for="wh in physicalWarehouses"
                    :key="wh.id"
                    class="flex items-center justify-between p-3 rounded-lg border text-xs"
                    :class="wh.id === branch.primary_warehouse_id ? 'bg-emerald-500/5 border-emerald-500/30' : 'bg-muted/30'"
                  >
                    <div class="flex items-center gap-2.5">
                      <Warehouse class="size-4 text-muted-foreground" />
                      <div>
                        <span class="font-medium text-foreground">{{ wh.name }}</span>
                        <span class="font-mono text-[11px] text-muted-foreground ml-1">({{ wh.code }})</span>
                      </div>
                    </div>
                    <Badge
                      v-if="wh.id === branch.primary_warehouse_id"
                      class="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 text-[10px]"
                    >
                      Titik Potong POS
                    </Badge>
                    <Badge
                      v-else
                      variant="outline"
                      class="text-muted-foreground text-[10px]"
                    >
                      Gudang Cabang
                    </Badge>
                  </div>
                </div>
              </div>

              <!-- Pengaturan Lanjutan: Override Titik Potong Stok Kasir POS -->
              <div v-if="showAdvancedPosSource" class="rounded-xl border bg-muted/20 p-4 space-y-3">
                <FieldSet>
                  <Field :data-invalid="!!errors.primary_warehouse_id" class="max-w-md">
                    <FieldLabel for="primary-warehouse">Pengaturan Lanjutan: Titik Potong Stok Kasir (POS)</FieldLabel>
                    <Select
                      :model-value="branch.primary_warehouse_id ? String(branch.primary_warehouse_id) : ''"
                      @update:model-value="branch.primary_warehouse_id = $event ? Number($event) : null"
                    >
                      <SelectTrigger id="primary-warehouse" class="text-sm bg-background">
                        <SelectValue placeholder="Pilih sumber stok kasir POS..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem
                          v-for="wh in connectedWarehouses"
                          :key="wh.id"
                          :value="String(wh.id)"
                        >
                          {{ wh.is_system_outlet ? `Stok Outlet — ${wh.name} (Default)` : `Gudang: ${wh.name} (${wh.code})` }}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <FieldDescription>
                      Default menggunakan Stok Outlet. Alihkan ke Gudang Cabang hanya jika kasir langsung memotong stok gudang (mis. toko bahan bangunan/grosir).
                    </FieldDescription>
                    <FieldError v-if="errors.primary_warehouse_id">{{ errors.primary_warehouse_id }}</FieldError>
                  </Field>
                </FieldSet>
              </div>
            </template>
          </div>
        </CardContent>
      </Card>

      <!-- 5. Teks Struk Bukti Transaksi Kasir (Menggunakan Field Sejajar & Simetris) -->
      <Card>
        <CardHeader class="pb-4">
          <div class="flex items-center gap-2">
            <Receipt class="size-5 text-primary" />
            <CardTitle class="text-base font-semibold">Teks Struk Bukti Transaksi Kasir</CardTitle>
          </div>
          <CardDescription class="text-xs">
            Teks header dan footer khusus yang akan tercetak otomatis pada kertas bukti pembayaran kasir POS.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FieldSet>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
              <!-- Kolom 1: Header Struk -->
              <Field class="flex flex-col">
                <FieldLabel for="receipt-header" optional>Header Struk Kasir</FieldLabel>
                <FieldDescription class="min-h-[16px]">
                  Tercetak di bagian paling atas nota pembayaran.
                </FieldDescription>
                <Textarea
                  id="receipt-header"
                  v-model="branch.receipt_header"
                  placeholder="Selamat Datang di Jeevan POS&#10;IG: @toko_kami&#10;WiFi: TokoGratis123"
                  class="w-full h-28 text-xs font-mono resize-none leading-relaxed"
                />
              </Field>

              <!-- Kolom 2: Footer Struk (Sejajar dan Dimensi Sama Persis) -->
              <Field class="flex flex-col">
                <FieldLabel for="receipt-footer" optional>Footer Struk Kasir</FieldLabel>
                <FieldDescription class="min-h-[16px]">
                  Tercetak di bagian paling bawah nota pembayaran.
                </FieldDescription>
                <Textarea
                  id="receipt-footer"
                  v-model="branch.receipt_footer"
                  placeholder="Barang yang dibeli tidak dapat ditukar.&#10;Kritik & Saran: 0812-3456-7890&#10;Terima kasih atas kunjungan Anda!"
                  class="w-full h-28 text-xs font-mono resize-none leading-relaxed"
                />
              </Field>
            </div>
          </FieldSet>
        </CardContent>
      </Card>

      <!-- Action Buttons Bar -->
      <div class="flex items-center justify-end gap-3 pt-2">
        <RouterLink :to="{ name: 'operational.branches.index' }" as-child>
          <Button variant="outline" type="button" :disabled="loading">
            Batal
          </Button>
        </RouterLink>
        <Button type="submit" :disabled="loading">
          <Spinner v-if="loading" class="mr-2" />
          {{ loading ? "Menyimpan..." : isEdit ? "Simpan Perubahan" : "Simpan Cabang" }}
        </Button>
      </div>
    </form>
  </div>
</template>
