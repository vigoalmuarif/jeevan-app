<script setup lang="ts">
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import ServerComboBox from "@/components/server-combobox/ServerComboBox.vue";
import type { ComboboxFetcher, ComboboxOption } from "@/core/composables/useComboBox";
import { warehouseService } from "../../services/warehouse.service";
import { regionService } from "../../services/region.service";
import { branchService } from "../../services/branch.service";
import { normalizeError } from "@/lib/errors";
import type {
  WarehouseInfo,
  WarehousePayload,
} from "@/core/types/warehouse.types";
import type { Region } from "@/core/types/region.types";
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
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import { computed, onMounted, ref } from "vue";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { toast } from "vue-sonner";
import { router } from "@/core/router/route";
import { useRoute } from "vue-router";

const props = defineProps<{
  selectedWarehouse?: WarehouseInfo;
  id?: number;
}>();

const route = useRoute();

const loading = ref(false);
const loadingFetch = ref(false);
const errors = ref<Record<string, string>>({});
const generalError = ref("");
const regions = ref<Region[]>([]);
const loadingRegions = ref(false);
const initialBranchOption = ref<ComboboxOption | null>(null);
const isEdit = computed(() => route.params.id);

const initialWarehouse: WarehousePayload = {
  code: "",
  name: "",
  phone: "",
  address: "",
  is_active: true,
  branch_id: null,
  is_primary: false,
  region_ids: [],
};

const warehouse = ref<WarehousePayload>({ ...initialWarehouse });

// Fetcher ServerComboBox untuk mencari cabang
const fetchBranchOptions: ComboboxFetcher = async (search: string) => {
  try {
    const res = await branchService.combobox();
    const list = res.data.map((b) => ({
      id: b.id,
      name: `${b.name} (${b.code})`,
      raw_name: b.name,
      code: b.code,
      region_id: b.region_id,
    }));

    if (!search) return list;
    const s = search.toLowerCase();
    return list.filter(
      (b) => b.name.toLowerCase().includes(s) || b.code.toLowerCase().includes(s)
    );
  } catch (err) {
    console.error("Gagal memuat cabang untuk combobox", err);
    return [];
  }
};

function onBranchSelected(option: ComboboxOption | null) {
  if (!option) {
    warehouse.value.branch_id = null;
    warehouse.value.is_primary = false;
    initialBranchOption.value = null;
    return;
  }

  const branchId = Number(option.id);
  warehouse.value.branch_id = branchId;
  initialBranchOption.value = option;

  // Auto-centang regional milik cabang jika belum dicentang
  const regionId = option.region_id as number | undefined;
  if (regionId && !warehouse.value.region_ids.includes(regionId)) {
    warehouse.value.region_ids.push(regionId);
  }
}

function clearBranchSelection() {
  warehouse.value.branch_id = null;
  warehouse.value.is_primary = false;
  initialBranchOption.value = null;
}

async function fetchRegions() {
  loadingRegions.value = true;
  try {
    regions.value = await regionService.options();
  } catch (error) {
    generalError.value = normalizeError(error).message;
  } finally {
    loadingRegions.value = false;
  }
}

async function handleSubmit() {
  loading.value = true;
  errors.value = {};
  generalError.value = "";

  try {
    if (isEdit.value) {
      await warehouseService.update(warehouse.value, route.params.id as string);
      toast.success("Gudang berhasil diperbarui 🎉");
    } else {
      await warehouseService.store(warehouse.value);
      toast.success("Gudang berhasil ditambahkan 🎉");
      router.push({
        name: "operational.warehouses.index",
        query: { isCreated: "true" },
      });
    }
  } catch (err) {
    const error = normalizeError(err);
    if (error.status === 422) {
      errors.value = error.errors;
    } else {
      generalError.value = error.message;
    }
  } finally {
    loading.value = false;
  }
}

const fetchWarehouse = async () => {
  loadingFetch.value = true;
  try {
    const res = await warehouseService.edit(route.params.id as string);
    const assignedBranchId = res.data.branch_id ?? res.data.branches?.[0]?.id ?? null;
    const assignedBranchName = res.data.branch_name ?? res.data.branches?.[0]?.name ?? null;
    const assignedBranchCode = res.data.branch_code ?? res.data.branches?.[0]?.code ?? null;

    warehouse.value = {
      name: res.data.name,
      code: res.data.code,
      phone: res.data.phone ?? "",
      address: res.data.address ?? "",
      is_active: res.data.is_active,
      branch_id: assignedBranchId,
      is_primary: Boolean(res.data.is_primary || res.data.is_main || res.data.branches?.[0]?.is_primary),
      region_ids: res.data.region_ids ?? res.data.regions?.map((region) => region.id) ?? [],
    };

    if (assignedBranchId) {
      initialBranchOption.value = {
        id: assignedBranchId,
        name: assignedBranchName ? `${assignedBranchName} (${assignedBranchCode || ""})` : `Cabang #${assignedBranchId}`,
      };
    }
  } catch (e) {
    toast.error("Gagal mengambil data gudang, coba lagi");
  } finally {
    loadingFetch.value = false;
  }
};

onMounted(async () => {
  await fetchRegions();
  if (isEdit.value) {
    await fetchWarehouse();
  }
});
</script>

<template>
  <form @submit.prevent="handleSubmit()">
    <Card>
      <FieldGroup class="w-full max-w-2xl mx-auto">
        <CardHeader>
          <CardTitle>Form {{ isEdit ? "Ubah" : "Tambah" }} Gudang</CardTitle>
          <CardDescription>
            Kelola data gudang penyimpanan stok fisik, cakupan regional, serta alokasi kepemilikan cabang.
          </CardDescription>
        </CardHeader>
        <FieldSeparator />
        <CardContent>
          <FieldGroup>
            <Alert variant="destructive" v-if="!!generalError">
              <AlertTitle>Error</AlertTitle>
              <AlertDescription>
                {{ generalError }}
              </AlertDescription>
            </Alert>

            <div
              class="min-h-[60vh] flex items-center justify-center"
              v-if="loadingFetch"
            >
              <Spinner class="size-10" />
            </div>

            <template v-else>
              <!-- Bagian 1: Informasi Dasar -->
              <FieldSet>
                <FieldLegend>Informasi Umum</FieldLegend>
                <FieldDescription>
                  Identitas fisik dan status aktif operasional gudang.
                </FieldDescription>
                <FieldGroup>
                  <Field orientation="horizontal">
                    <div class="flex items-center space-x-4">
                      <Switch
                        name="isActive"
                        id="isActive"
                        v-model="warehouse.is_active"
                        key="is_active"
                      />
                      <FieldContent>
                        <FieldLabel for="isActive">Status Gudang Aktif</FieldLabel>
                        <FieldDescription>Gudang nonaktif tidak dapat digunakan untuk mutasi maupun penjualan.</FieldDescription>
                      </FieldContent>
                    </div>
                  </Field>

                  <Field :data-invalid="!!errors.code" orientation="responsive">
                    <FieldLabel for="code">Kode Gudang</FieldLabel>
                    <div class="space-y-2">
                      <Input
                        v-model="warehouse.code"
                        id="code"
                        name="code"
                        placeholder="WH-JKT-001"
                        autocomplete="off"
                        class="md:min-w-80 lg:min-w-90 uppercase"
                        @input="warehouse.code = ($event.target as HTMLInputElement).value.toUpperCase()"
                        aria-invalid
                      />
                      <FieldError v-if="!!errors.code">{{ errors.code }}</FieldError>
                    </div>
                  </Field>

                  <Field :data-invalid="!!errors.name" orientation="responsive">
                    <FieldLabel for="name">Nama Gudang</FieldLabel>
                    <div class="space-y-2">
                      <Input
                        v-model="warehouse.name"
                        id="name"
                        name="name"
                        placeholder="Gudang Utama Surabaya"
                        autocomplete="off"
                        class="md:min-w-80 lg:min-w-90"
                        aria-invalid
                      />
                      <FieldError v-if="!!errors.name">{{ errors.name }}</FieldError>
                    </div>
                  </Field>

                  <Field :data-invalid="!!errors.phone" orientation="responsive">
                    <FieldLabel for="phone" optional>Nomor Telepon</FieldLabel>
                    <div class="space-y-2">
                      <Input
                        v-model="warehouse.phone"
                        id="phone"
                        name="phone"
                        placeholder="081xxxxxx"
                        autocomplete="off"
                        class="md:min-w-80 lg:min-w-90"
                        aria-invalid
                      />
                      <FieldError v-if="!!errors.phone">{{ errors.phone }}</FieldError>
                    </div>
                  </Field>

                  <Field :data-invalid="!!errors.address" orientation="responsive">
                    <FieldLabel for="address">Detail Alamat</FieldLabel>
                    <div class="space-y-2">
                      <Textarea
                        v-model="warehouse.address"
                        id="address"
                        name="address"
                        placeholder="Jl. Pergudangan Margomulyo No. 12"
                        autocomplete="off"
                        class="md:min-w-80 lg:min-w-90"
                        aria-invalid
                      />
                      <FieldError v-if="!!errors.address">{{ errors.address }}</FieldError>
                    </div>
                  </Field>
                </FieldGroup>
              </FieldSet>

              <FieldSeparator />

              <!-- Bagian 2: Kepemilikan & Peran Gudang (ServerComboBox) -->
              <FieldSet>
                <FieldLegend>Kepemilikan & Peran Cabang</FieldLegend>
                <FieldDescription>
                  Hubungkan gudang ini ke cabang tertentu untuk transaksi kasir/toko, atau biarkan kosong sebagai Gudang Mandiri / Pusat Distribusi.
                </FieldDescription>
                <FieldGroup>
                  <Field :data-invalid="!!errors.branch_id" orientation="responsive">
                    <FieldLabel for="branch_id" optional>Cabang Pemilik</FieldLabel>
                    <div class="space-y-2 md:min-w-80 lg:min-w-90">
                      <div class="flex items-center gap-2">
                        <div class="flex-1">
                          <ServerComboBox
                            v-model="warehouse.branch_id"
                            :fetcher="fetchBranchOptions"
                            :initial-option="initialBranchOption"
                            value-key="id"
                            label-key="name"
                            placeholder="Pilih Cabang Pemilik (Opsional)"
                            search-placeholder="Cari cabang..."
                            empty-text="Cabang tidak ditemukan."
                            class="w-full"
                            @select="onBranchSelected"
                          />
                        </div>
                        <Button
                          v-if="warehouse.branch_id"
                          type="button"
                          variant="ghost"
                          size="sm"
                          class="text-xs text-muted-foreground hover:text-foreground shrink-0"
                          @click="clearBranchSelection"
                        >
                          Lepas Cabang
                        </Button>
                      </div>
                      <p v-if="!warehouse.branch_id" class="text-xs text-muted-foreground italic">
                        Tanpa cabang: gudang ini berdiri sebagai Gudang Mandiri / Pusat Distribusi Regional.
                      </p>
                      <FieldError v-if="!!errors.branch_id">{{ errors.branch_id }}</FieldError>
                    </div>
                  </Field>

                  <!-- Switch Gudang Utama (Hanya muncul jika cabang dipilih) -->
                  <div
                    v-if="warehouse.branch_id"
                    class="rounded-lg border bg-muted/30 p-4 space-y-3"
                  >
                    <div class="flex items-center justify-between">
                      <div class="space-y-0.5">
                        <div class="flex items-center gap-2">
                          <label for="isPrimary" class="text-sm font-medium">Gunakan sebagai titik potong stok kasir POS (Opsional)</label>
                          <Badge v-if="warehouse.is_primary" class="bg-emerald-600 text-white text-xs">Titik Potong POS</Badge>
                        </div>
                        <p class="text-xs text-muted-foreground">
                          Secara default kasir memotong Stok Outlet cabang. Aktifkan hanya jika cabang ini langsung memotong stok dari gudang ini (mis. toko bahan bangunan/grosir).
                        </p>
                      </div>
                      <Switch
                        id="isPrimary"
                        name="isPrimary"
                        v-model="warehouse.is_primary"
                      />
                    </div>
                    <FieldError v-if="!!errors.is_primary">{{ errors.is_primary }}</FieldError>
                  </div>
                </FieldGroup>
              </FieldSet>

              <FieldSeparator />

              <!-- Bagian 3: Cakupan Regional -->
              <FieldSet>
                <FieldLegend>Cakupan Regional yang Dilayani</FieldLegend>
                <FieldDescription>
                  Tentukan wilayah operasional gudang. Gudang multi-regional dapat menyuplai banyak wilayah sekaligus (Pusat Distribusi).
                </FieldDescription>
                <FieldGroup>
                  <Field :data-invalid="!!errors.region_ids">
                    <div v-if="loadingRegions" class="text-sm text-muted-foreground">Memuat regional...</div>
                    <div v-else-if="regions.length === 0" class="text-sm text-muted-foreground">
                      Belum ada regional aktif. Tambahkan regional terlebih dahulu di menu Operasional.
                    </div>
                    <div v-else class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <label
                        v-for="region in regions"
                        :key="region.id"
                        class="flex items-center gap-3 rounded-lg border p-3 hover:bg-muted/50 cursor-pointer transition-colors"
                        :class="{ 'border-primary bg-primary/5': warehouse.region_ids.includes(region.id) }"
                      >
                        <input
                          v-model="warehouse.region_ids"
                          type="checkbox"
                          :value="region.id"
                          :disabled="!region.is_active && !warehouse.region_ids.includes(region.id)"
                          class="size-4 accent-primary rounded"
                        />
                        <div class="flex flex-col">
                          <span class="text-sm font-medium">{{ region.name }}</span>
                          <span class="text-xs text-muted-foreground">Kode: {{ region.code }}<span v-if="!region.is_active"> (Nonaktif)</span></span>
                        </div>
                      </label>
                    </div>
                    <FieldError v-if="errors.region_ids">{{ errors.region_ids }}</FieldError>
                  </Field>
                </FieldGroup>
              </FieldSet>
            </template>
          </FieldGroup>
        </CardContent>
        <CardFooter class="justify-end bg-transparent">
          <Button
            type="submit"
            :disabled="loading || loadingFetch"
            class="w-full sm:w-auto min-w-32"
          >
            <Spinner v-if="loading" />
            {{ loading ? "Menyimpan..." : "Simpan Gudang" }}
          </Button>
        </CardFooter>
      </FieldGroup>
    </Card>
  </form>
</template>
