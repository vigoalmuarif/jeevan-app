<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from "vue";
import {
  Boxes,
  CircleDollarSign,
  Images,
  Package,
  Plus,
  Ruler,
  Sparkles,
  Tag,
  Trash2,
  Truck,
  Upload,
  X,
} from "@lucide/vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import MoneyInput from "@/components/ui/input-group/MoneyInput.vue";
import ComboboxSelect from "@/components/ui/combobox/ComboboxSelect.vue";
import ServerComboBox from "@/components/server-combobox/ServerComboBox.vue";
import ServerMultiComboBox from "@/components/server-combobox/ServerMultiComboBox.vue";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import type { ComboboxFetcher } from "@/core/composables/useComboBox";
import type {
  Product,
  ProductImage,
  ProductVariant,
  Unit,
} from "@/core/types/product.types";
import { brandService } from "../../services/brand.service";
import { categoryService } from "../../services/category.service";
import { supplierService } from "@/modules/partner/services/supplier.service";
import type { SelectedSupplierItem } from "./ProductSuppliersTab.vue";
import type { VariantDraft } from "./ProductVariantsTab.vue";

const AsyncProductVariantsTab = defineAsyncComponent(
  () => import("./ProductVariantsTab.vue"),
);

export interface ProductDetailFormState {
  type: "product" | "raw_material" | "semi_finished" | "service";
  name: string;
  description: string;
  brand_id: number | "";
  category_ids: number[];
  supplier_ids: number[];
  track_stock: boolean;
  can_be_sold: boolean;
  can_be_purchased: boolean;
  is_taxable: boolean;
  tax_rate: number | "";
  min_stock: number | "";
  weight: number | "";
  is_active: boolean;
  sku: string;
  base_unit_id: number | "";
  barcode: string;
  cost: number | "";
  default_price: number | "";
  variants: VariantDraft[];
}

const props = defineProps<{
  form: ProductDetailFormState;
  mode: "simple" | "variants";
  isEdit: boolean;
  managedProduct?: Product;
  activeVariants: ProductVariant[];
  inactiveVariants: ProductVariant[];
  units: Unit[];
  loadingUnits: boolean;
  selectedSuppliers: SelectedSupplierItem[];
  existingImages: ProductImage[];
  selectedImages: Array<{ file: File; preview: string }>;
  imageCount: number;
  imageError: string;
  imageServerError: string;
  errors: Record<string, string>;
}>();

const emit = defineEmits<{
  "update:mode": [value: "simple" | "variants"];
  "update:errors": [value: Record<string, string>];
  refreshProduct: [];
  addSupplier: [supplier: SelectedSupplierItem];
  removeSupplier: [supplierId: number];
  selectImages: [event: Event];
  removeExistingImage: [image: ProductImage];
  removeSelectedImage: [index: number];
}>();

const showAdditionalUnits = ref(false);
const supplierPickerValue = ref<number | null>(null);
const isDraggingImages = ref(false);

const productTypes = [
  {
    value: "product" as const,
    label: "Produk Jadi / Menu",
    desc: "Barang dagang atau menu F&B",
  },
  {
    value: "raw_material" as const,
    label: "Bahan Baku",
    desc: "Bahan produksi & resep",
  },
  {
    value: "service" as const,
    label: "Jasa / Layanan",
    desc: "Tanpa stok fisik gudang",
  },
];

const brandFetcher: ComboboxFetcher = async (search, params, options) =>
  (await brandService.search(search, params, options)) as unknown as Record<
    string,
    unknown
  >[];

const categoryFetcher: ComboboxFetcher = async (search, params, options) =>
  (await categoryService.search(search, params, options)) as unknown as Record<
    string,
    unknown
  >[];

const supplierFetcher: ComboboxFetcher = async (search, params, options) =>
  (await supplierService.search(search, params, options)) as unknown as Record<
    string,
    unknown
  >[];

const brandModel = computed<number | null>({
  get: () => (props.form.brand_id === "" ? null : Number(props.form.brand_id)),
  set: (value) => {
    props.form.brand_id =
      value === null || value === undefined ? "" : Number(value);
  },
});

const profitMetrics = computed(() => {
  const price = Number(props.form.default_price || 0);
  const cost = Number(props.form.cost || 0);
  if (price <= 0) return null;
  const profit = price - cost;
  const margin = (profit / price) * 100;
  return {
    profit,
    margin,
    isPositive: profit > 0,
    isNegative: profit < 0,
  };
});

const baseUnitOptions = computed(() => {
  const extraIds = new Set(
    (props.form.variants[0]?.additional_units ?? []).map((u) =>
      Number(u.unit_id),
    ),
  );
  return props.units
    .filter((unit) => !extraIds.has(unit.id))
    .map((unit) => ({
      value: unit.id,
      label: `${unit.name} (${unit.code})`,
    }));
});

function formatRupiah(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

function messageFor(key: string) {
  return props.errors[key] ?? "";
}

function selectProductType(
  type: "product" | "raw_material" | "service",
) {
  if (props.isEdit) return;
  props.form.type = type;
  if (type === "service") {
    props.form.track_stock = false;
    emit("update:mode", "simple");
  } else if (type === "raw_material") {
    props.form.can_be_sold = false;
    props.form.track_stock = true;
  } else {
    props.form.can_be_sold = true;
    props.form.track_stock = true;
  }
}

function generateAutoSku() {
  const cleaned = props.form.name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, "")
    .split(/\s+/)
    .filter(Boolean);

  const prefix =
    cleaned.length >= 2
      ? `${cleaned[0]!.slice(0, 3)}-${cleaned[1]!.slice(0, 3)}`
      : cleaned.length === 1
        ? cleaned[0]!.slice(0, 6)
        : "PRD";

  const suffix = String(Math.floor(100 + Math.random() * 900));
  props.form.sku = `${prefix}-${suffix}`;
}

function addSimpleAdditionalUnit() {
  const master = props.form.variants[0];
  if (!master) return;
  showAdditionalUnits.value = true;
  master.additional_units.push({
    unit_id: "",
    conversion_value: "",
    barcode: "",
    cost: 0,
    default_price: 0,
  });
}

function removeSimpleAdditionalUnit(index: number) {
  props.form.variants[0]?.additional_units.splice(index, 1);
}

function handleSupplierSelect(option: Record<string, unknown> | null) {
  if (!option) return;
  const id = Number(option.id);
  if (!Number.isFinite(id)) return;
  emit("addSupplier", {
    id,
    code: typeof option.code === "string" ? option.code : undefined,
    name: String(option.name ?? ""),
    contact_person:
      typeof option.contact_person === "string" ? option.contact_person : null,
    phone: typeof option.phone === "string" ? option.phone : null,
    email: typeof option.email === "string" ? option.email : null,
    address: typeof option.address === "string" ? option.address : null,
  });
  supplierPickerValue.value = null;
}

function onDropImages(event: DragEvent) {
  isDraggingImages.value = false;
  if (props.imageCount >= 5) return;
  const files = event.dataTransfer?.files;
  if (!files || files.length === 0) return;
  const fakeInput = { files, value: "" } as unknown as HTMLInputElement;
  emit("selectImages", { target: fakeInput } as unknown as Event);
}
</script>

<template>
  <div class="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
    <!-- PRIMARY LEFT COLUMN (65%) -->
    <div class="space-y-6 lg:col-span-8">
      <!-- 1. IDENTITAS PRODUK -->
      <section class="rounded-2xl border border-border/75 bg-card p-5 shadow-2xs sm:p-6">
        <div class="mb-5 flex items-center justify-between gap-3">
          <div>
            <h2 class="flex items-center gap-2 text-sm font-semibold text-foreground sm:text-base">
              <Package class="size-4 text-primary" />
              Identitas Produk
            </h2>
            <p class="mt-0.5 text-xs text-muted-foreground">
              Nama, jenis, dan deskripsi yang tampil di katalog & kasir POS.
            </p>
          </div>
          <Badge
            v-if="isEdit"
            variant="secondary"
            class="text-[11px] font-medium"
          >
            {{
              form.type === "service"
                ? "Jasa"
                : form.type === "raw_material"
                  ? "Bahan Baku"
                  : "Produk Jadi"
            }}
          </Badge>
        </div>

        <div class="space-y-5">
          <!-- Jenis Produk Segmented Cards (Create mode) -->
          <div v-if="!isEdit" class="space-y-2">
            <FieldLabel class="text-xs font-medium text-muted-foreground">
              Jenis Produk
            </FieldLabel>
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                v-for="item in productTypes"
                :key="item.value"
                type="button"
                class="flex flex-col items-start rounded-xl border px-3.5 py-2.5 text-left transition-all"
                :class="
                  form.type === item.value
                    ? 'border-primary/70 bg-primary/[0.06] ring-1 ring-primary/20 dark:bg-primary/15'
                    : 'border-border/80 bg-muted/35 hover:border-border hover:bg-muted/60'
                "
                @click="selectProductType(item.value)"
              >
                <span class="text-xs font-semibold text-foreground">
                  {{ item.label }}
                </span>
                <span class="mt-0.5 text-[11px] text-muted-foreground">
                  {{ item.desc }}
                </span>
              </button>
            </div>
          </div>

          <Field :data-invalid="!!messageFor('name')">
            <FieldLabel for="product-name" class="text-xs font-medium">
              Nama Produk <span class="text-destructive">*</span>
            </FieldLabel>
            <Input
              id="product-name"
              v-model="form.name"
              required
              maxlength="255"
              autofocus
              placeholder="Contoh: Kopi Susu Aren 250ml"
              class="h-10 text-sm"
            />
            <FieldError>{{ messageFor("name") }}</FieldError>
          </Field>

          <Field>
            <FieldLabel for="product-description" class="text-xs font-medium">
              Deskripsi <span class="font-normal text-muted-foreground">(opsional)</span>
            </FieldLabel>
            <Textarea
              id="product-description"
              v-model="form.description"
              rows="2"
              placeholder="Catatan singkat, komposisi, atau informasi tambahan produk..."
              class="resize-none text-sm"
            />
          </Field>
        </div>
      </section>

      <!-- 2. HARGA, SKU & VARIAN -->
      <section
        v-if="!isEdit && (mode === 'simple' || form.type === 'service')"
        class="rounded-2xl border border-border/75 bg-card p-5 shadow-2xs sm:p-6"
      >
        <div class="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="flex items-center gap-2 text-sm font-semibold text-foreground sm:text-base">
              <CircleDollarSign class="size-4 text-primary" />
              Harga, SKU &amp; Satuan
            </h2>
            <p class="mt-0.5 text-xs text-muted-foreground">
              Atur kode SKU, satuan dasar, biaya modal, dan harga jual standar.
            </p>
          </div>

          <div
            v-if="form.type !== 'service'"
            class="inline-flex items-center rounded-lg border border-border/70 bg-muted/50 p-0.5"
          >
            <button
              type="button"
              class="rounded-md px-2.5 py-1 text-xs font-medium transition-all"
              :class="
                mode === 'simple'
                  ? 'bg-card text-foreground shadow-2xs ring-1 ring-border/70'
                  : 'text-muted-foreground hover:text-foreground'
              "
              @click="emit('update:mode', 'simple')"
            >
              Sederhana
            </button>
            <button
              type="button"
              class="rounded-md px-2.5 py-1 text-xs font-medium transition-all"
              :class="
                mode === 'variants'
                  ? 'bg-card text-foreground shadow-2xs ring-1 ring-border/70'
                  : 'text-muted-foreground hover:text-foreground'
              "
              @click="emit('update:mode', 'variants')"
            >
              Multi-Varian
            </button>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field :data-invalid="!!messageFor('sku')">
            <div class="flex items-center justify-between">
              <FieldLabel for="sku" class="text-xs font-medium">
                Kode Produk (SKU) <span class="text-destructive">*</span>
              </FieldLabel>
              <button
                type="button"
                class="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                @click="generateAutoSku"
              >
                <Sparkles class="size-3" />
                Buat Otomatis
              </button>
            </div>
            <Input
              id="sku"
              v-model="form.sku"
              required
              maxlength="255"
              placeholder="Contoh: KOP-ARN-250"
              class="h-10 text-sm"
            />
            <FieldError>{{ messageFor("sku") }}</FieldError>
          </Field>

          <Field :data-invalid="!!messageFor('base_unit_id')">
            <FieldLabel for="base-unit" class="text-xs font-medium">
              Satuan Dasar <span class="text-destructive">*</span>
            </FieldLabel>
            <div v-if="loadingUnits" class="flex h-10 items-center gap-2 rounded-md border px-3 text-xs text-muted-foreground">
              <Spinner class="size-3.5" /> Memuat satuan…
            </div>
            <ComboboxSelect
              v-else
              id="base-unit"
              v-model="form.base_unit_id"
              :options="baseUnitOptions"
              placeholder="Pilih satuan (Pcs, Cup, Kg...)"
              search-placeholder="Cari satuan..."
            />
            <FieldError>{{ messageFor("base_unit_id") }}</FieldError>
          </Field>

          <Field>
            <FieldLabel for="cost" class="text-xs font-medium">
              Harga Modal (HPP)
            </FieldLabel>
            <MoneyInput id="cost" v-model="form.cost" />
          </Field>

          <Field>
            <FieldLabel for="default-price" class="text-xs font-medium">
              Harga Jual Dasar
            </FieldLabel>
            <MoneyInput id="default-price" v-model="form.default_price" />
          </Field>
        </div>

        <!-- Live Profit & Margin Indicator -->
        <div
          v-if="profitMetrics"
          class="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
          :class="
            profitMetrics.isNegative
              ? 'border-rose-200/80 bg-rose-50/70 text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-400'
              : 'border-emerald-200/80 bg-emerald-50/70 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-400'
          "
        >
          <span class="font-medium">
            Estimasi Keuntungan:
            <strong class="tabular-nums">{{ formatRupiah(profitMetrics.profit) }}</strong>
          </span>
          <Badge
            variant="outline"
            class="h-5 px-2 text-[11px] font-semibold tabular-nums"
            :class="
              profitMetrics.isNegative
                ? 'border-rose-300/80 bg-background/80 text-rose-700 dark:border-rose-500/30 dark:text-rose-400'
                : 'border-emerald-300/80 bg-background/80 text-emerald-700 dark:border-emerald-500/30 dark:text-emerald-400'
            "
          >
            Margin {{ profitMetrics.margin.toFixed(1) }}%
          </Badge>
        </div>

        <div class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field :data-invalid="!!(messageFor('variants.0.barcode') || messageFor('barcode'))">
            <FieldLabel for="barcode" class="text-xs font-medium">
              Barcode <span class="font-normal text-muted-foreground">(opsional)</span>
            </FieldLabel>
            <Input
              id="barcode"
              v-model="form.barcode"
              placeholder="Scan atau ketik kode barcode..."
              class="h-10 text-sm"
            />
            <FieldError>
              {{ messageFor("variants.0.barcode") || messageFor("barcode") }}
            </FieldError>
          </Field>
        </div>

        <!-- Collapsible Satuan Tambahan (Multi-Satuan untuk Produk Sederhana) -->
        <div
          v-if="form.type !== 'service'"
          class="mt-5 rounded-xl border border-border/70 bg-muted/20 p-3.5"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <Ruler class="size-4 text-primary" />
              <div>
                <p class="text-xs font-semibold text-foreground">
                  Satuan Tambahan / Konversi
                  <span
                    v-if="(form.variants[0]?.additional_units.length ?? 0) > 0"
                    class="ml-1 text-primary"
                  >
                    ({{ form.variants[0]?.additional_units.length }})
                  </span>
                </p>
                <p class="text-[11px] text-muted-foreground">
                  Opsional — misal jual per Dus (1 Dus = 12 Pcs) atau Lusin.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              class="h-8 text-xs"
              @click="addSimpleAdditionalUnit"
            >
              <Plus class="mr-1 size-3.5" />
              Tambah Satuan
            </Button>
          </div>

          <div
            v-if="showAdditionalUnits && (form.variants[0]?.additional_units.length ?? 0) > 0"
            class="mt-3 space-y-2.5"
          >
            <div
              v-for="(extra, idx) in form.variants[0]?.additional_units ?? []"
              :key="idx"
              class="grid grid-cols-1 gap-2.5 rounded-lg border border-border/75 bg-card p-3 sm:grid-cols-12 sm:items-end"
            >
              <Field class="sm:col-span-3">
                <FieldLabel class="text-[11px]">Satuan</FieldLabel>
                <ComboboxSelect
                  v-model="extra.unit_id"
                  :options="
                    units
                      .filter((u) => u.id !== Number(form.base_unit_id))
                      .map((u) => ({ value: u.id, label: `${u.name} (${u.code})` }))
                  "
                  placeholder="Pilih"
                  search-placeholder="Cari..."
                />
              </Field>
              <Field class="sm:col-span-2">
                <FieldLabel class="text-[11px]">Isi (Konversi)</FieldLabel>
                <Input
                  v-model.number="extra.conversion_value"
                  type="number"
                  min="0.0001"
                  step="any"
                  placeholder="12"
                  class="h-9 text-xs tabular-nums"
                />
              </Field>
              <Field class="sm:col-span-3">
                <FieldLabel class="text-[11px]">HPP Satuan</FieldLabel>
                <MoneyInput v-model="extra.cost" />
              </Field>
              <Field class="sm:col-span-3">
                <FieldLabel class="text-[11px]">Harga Jual</FieldLabel>
                <MoneyInput v-model="extra.default_price" />
              </Field>
              <div class="flex justify-end sm:col-span-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  class="size-9 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  @click="removeSimpleAdditionalUnit(idx)"
                >
                  <Trash2 class="size-4" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- MULTI-VARIANT OR EDIT VARIANTS (Lazy Async Component) -->
      <div v-else class="space-y-3">
        <Suspense>
          <AsyncProductVariantsTab
            :form="form as any"
            :mode="mode"
            :is-edit="isEdit"
            :managed-product="managedProduct"
            :active-variants="activeVariants"
            :inactive-variants="inactiveVariants"
            :units="units"
            :loading-units="loadingUnits"
            :errors="errors"
            @update:mode="emit('update:mode', $event)"
            @update:errors="emit('update:errors', $event)"
            @refresh-product="emit('refreshProduct')"
          />
          <template #fallback>
            <div class="flex h-40 items-center justify-center gap-2 rounded-2xl border bg-card text-xs text-muted-foreground">
              <Spinner class="size-4" /> Memuat editor varian &amp; satuan…
            </div>
          </template>
        </Suspense>
      </div>

      <!-- 3. MEDIA / FOTO PRODUK -->
      <section class="rounded-2xl border border-border/75 bg-card p-5 shadow-2xs sm:p-6">
        <div class="mb-4 flex items-center justify-between gap-2">
          <div>
            <h2 class="flex items-center gap-2 text-sm font-semibold text-foreground sm:text-base">
              <Images class="size-4 text-primary" />
              Foto Produk
            </h2>
            <p class="mt-0.5 text-xs text-muted-foreground">
              Format JPG, PNG, atau WEBP (maks. 5 MB per gambar). Gambar pertama menjadi sampul utama.
            </p>
          </div>
          <Badge variant="outline" class="text-[11px] tabular-nums">
            {{ imageCount }}/5
          </Badge>
        </div>

        <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
          <!-- Existing Images -->
          <div
            v-for="(image, idx) in existingImages"
            :key="`existing-${image.id}`"
            class="group relative aspect-square overflow-hidden rounded-xl border bg-muted"
          >
            <img
              :src="image.url"
              :alt="image.original_name || 'Gambar produk'"
              class="size-full object-cover"
              loading="lazy"
            />
            <span
              v-if="idx === 0"
              class="absolute left-1.5 top-1.5 rounded-md border border-border/60 bg-card/90 px-1.5 py-0.5 text-[10px] font-medium text-foreground shadow-2xs backdrop-blur-xs"
            >
              Utama
            </span>
            <button
              type="button"
              class="absolute right-1.5 top-1.5 flex size-6 items-center justify-center rounded-full bg-destructive text-destructive-foreground opacity-90 shadow-xs transition hover:opacity-100"
              :aria-label="`Hapus ${image.original_name || 'gambar produk'}`"
              @click="emit('removeExistingImage', image)"
            >
              <X class="size-3.5" />
            </button>
          </div>

          <!-- Newly Selected Images -->
          <div
            v-for="(image, index) in selectedImages"
            :key="`selected-${image.preview}`"
            class="group relative aspect-square overflow-hidden rounded-xl border bg-muted"
          >
            <img
              :src="image.preview"
              :alt="image.file.name"
              class="size-full object-cover"
            />
            <span
              v-if="existingImages.length === 0 && index === 0"
              class="absolute left-1.5 top-1.5 rounded-md border border-border/60 bg-card/90 px-1.5 py-0.5 text-[10px] font-medium text-foreground shadow-2xs backdrop-blur-xs"
            >
              Utama
            </span>
            <button
              type="button"
              class="absolute right-1.5 top-1.5 flex size-6 items-center justify-center rounded-full bg-destructive text-destructive-foreground opacity-90 shadow-xs transition hover:opacity-100"
              :aria-label="`Hapus ${image.file.name}`"
              @click="emit('removeSelectedImage', index)"
            >
              <X class="size-3.5" />
            </button>
          </div>

          <!-- Upload Slot -->
          <label
            v-if="imageCount < 5"
            for="product-images-input"
            class="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed text-center transition-all"
            :class="
              isDraggingImages
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border/80 bg-muted/20 text-muted-foreground hover:border-primary/50 hover:bg-primary/[0.03] hover:text-foreground'
            "
            @dragover.prevent="isDraggingImages = true"
            @dragleave.prevent="isDraggingImages = false"
            @drop.prevent="onDropImages"
          >
            <div class="flex size-8 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Upload class="size-4" />
            </div>
            <span class="px-2 text-[11px] font-medium">Unggah Foto</span>
            <Input
              id="product-images-input"
              class="sr-only"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              @change="(event: Event) => emit('selectImages', event)"
            />
          </label>
        </div>

        <FieldError v-if="imageError || imageServerError" class="mt-2">
          {{ imageError || imageServerError }}
        </FieldError>
      </section>
    </div>

    <!-- SECONDARY RIGHT SIDEBAR (35% STICKY) -->
    <aside class="space-y-5 lg:sticky lg:top-20 lg:col-span-4">
      <!-- A. STATUS & VISIBILITAS -->
      <section class="rounded-2xl border border-border/75 bg-card p-5 shadow-2xs">
        <h3 class="mb-3.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Status &amp; Visibilitas
        </h3>
        <div class="space-y-4">
          <div class="flex items-start justify-between gap-3">
            <div class="space-y-0.5">
              <FieldLabel
                for="product-can-be-sold"
                class="cursor-pointer text-sm font-medium text-foreground"
              >
                Tampilkan di Kasir
              </FieldLabel>
              <p class="text-[11px] leading-relaxed text-muted-foreground">
                Matikan jika barang ini hanya untuk pemakaian internal atau bahan baku dapur.
              </p>
            </div>
            <Switch id="product-can-be-sold" v-model="form.can_be_sold" />
          </div>

          <Separator />
          <div class="flex items-start justify-between gap-3">
            <div class="space-y-0.5">
              <FieldLabel
                for="product-can-be-purchased"
                class="cursor-pointer text-sm font-medium text-foreground"
              >
                Dapat Dibeli (PR &amp; PO)
              </FieldLabel>
              <p class="text-[11px] leading-relaxed text-muted-foreground">
                Matikan jika produk ini hasil racikan/resep sendiri dan tidak dibeli langsung dari supplier.
              </p>
            </div>
            <Switch id="product-can-be-purchased" v-model="form.can_be_purchased" />
          </div>

          <template v-if="isEdit">
            <Separator />
            <div class="flex items-start justify-between gap-3">
              <div class="space-y-0.5">
                <FieldLabel
                  for="product-active"
                  class="cursor-pointer text-sm font-medium text-foreground"
                >
                  Status Produk Aktif
                </FieldLabel>
                <p class="text-[11px] text-muted-foreground">
                  Nonaktifkan untuk menyembunyikan dari transaksi baru.
                </p>
              </div>
              <Switch id="product-active" v-model="form.is_active" />
            </div>
          </template>
        </div>
      </section>

      <!-- B. ORGANISASI KATALOG -->
      <section class="rounded-2xl border border-border/75 bg-card p-5 shadow-2xs">
        <h3 class="mb-3.5 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          <Tag class="size-3.5 text-primary" />
          Organisasi Katalog
        </h3>
        <div class="space-y-4">
          <Field :data-invalid="!!messageFor('category_ids')">
            <FieldLabel class="text-xs font-medium">Kategori</FieldLabel>
            <ServerMultiComboBox
              v-model="form.category_ids"
              :fetcher="categoryFetcher"
              :params="{ filter: { is_active: 1 } }"
              :initial-options="managedProduct?.categories ?? []"
              placeholder="Pilih kategori..."
              search-placeholder="Cari kategori..."
              empty-text="Kategori tidak ditemukan."
              selected-label="kategori dipilih"
              :aria-invalid="!!messageFor('category_ids')"
            />
            <FieldError>{{ messageFor("category_ids") }}</FieldError>
          </Field>

          <Field :data-invalid="!!messageFor('brand_id')">
            <FieldLabel for="product-brand" class="text-xs font-medium">
              Merek <span class="font-normal text-muted-foreground">(opsional)</span>
            </FieldLabel>
            <ServerComboBox
              v-model="brandModel"
              :fetcher="brandFetcher"
              :params="{ filter: { is_active: 1 } }"
              :initial-option="managedProduct?.brand ?? null"
              placeholder="Tanpa merek"
              search-placeholder="Cari merek..."
              empty-text="Merek tidak ditemukan."
              :aria-invalid="!!messageFor('brand_id')"
            />
            <FieldError>{{ messageFor("brand_id") }}</FieldError>
          </Field>
        </div>
      </section>

      <!-- C. STOK & PAJAK -->
      <section class="rounded-2xl border border-border/75 bg-card p-5 shadow-2xs">
        <h3 class="mb-3.5 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          <Boxes class="size-3.5 text-primary" />
          Persediaan &amp; Pajak
        </h3>
        <div class="space-y-4">
          <div class="flex items-start justify-between gap-3">
            <div class="space-y-0.5">
              <FieldLabel
                for="track-stock"
                class="cursor-pointer text-sm font-medium text-foreground"
              >
                Pantau Stok Barang
              </FieldLabel>
              <p class="text-[11px] text-muted-foreground">
                {{
                  form.type === "service"
                    ? "Jasa tidak menyimpan stok fisik."
                    : "Catat jumlah stok dan pengingat saat hampir habis."
                }}
              </p>
            </div>
            <Switch
              id="track-stock"
              v-model="form.track_stock"
              :disabled="form.type === 'service'"
            />
          </div>

          <div v-if="form.track_stock || form.type !== 'service'" class="grid grid-cols-2 gap-3">
            <Field v-if="form.track_stock" :data-invalid="!!messageFor('min_stock')">
              <FieldLabel for="min-stock" class="text-[11px] font-medium">
                Batas Stok Minimum
              </FieldLabel>
              <Input
                id="min-stock"
                v-model.number="form.min_stock"
                type="number"
                min="0"
                step="any"
                placeholder="0"
                class="h-9 text-xs tabular-nums"
              />
              <FieldError>{{ messageFor("min_stock") }}</FieldError>
            </Field>
            <Field :data-invalid="!!messageFor('weight')">
              <FieldLabel for="weight" class="text-[11px] font-medium">
                Berat (kg)
              </FieldLabel>
              <Input
                id="weight"
                v-model.number="form.weight"
                type="number"
                min="0"
                step="any"
                placeholder="0"
                class="h-9 text-xs tabular-nums"
              />
              <FieldError>{{ messageFor("weight") }}</FieldError>
            </Field>
          </div>

          <Separator />

          <div class="space-y-3">
            <div class="flex items-center justify-between gap-3">
              <FieldLabel
                for="taxable"
                class="cursor-pointer text-sm font-medium text-foreground"
              >
                Kena Pajak (PPN)
              </FieldLabel>
              <Switch id="taxable" v-model="form.is_taxable" />
            </div>
            <Field v-if="form.is_taxable" :data-invalid="!!messageFor('tax_rate')">
              <FieldLabel for="tax-rate" class="text-[11px] font-medium">
                Persentase PPN (%)
              </FieldLabel>
              <Input
                id="tax-rate"
                v-model.number="form.tax_rate"
                type="number"
                min="0"
                max="100"
                step="0.01"
                required
                placeholder="11"
                class="h-9 text-xs tabular-nums"
              />
              <FieldError>{{ messageFor("tax_rate") }}</FieldError>
            </Field>
          </div>
        </div>
      </section>

      <!-- D. PEMASOK (OPSIONAL) -->
      <section
        v-if="form.type !== 'service'"
        class="rounded-2xl border border-border/75 bg-card p-5 shadow-2xs"
      >
        <div class="mb-3.5 flex items-center justify-between gap-2">
          <h3 class="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            <Truck class="size-3.5 text-primary" />
            Pemasok
          </h3>
          <Badge
            v-if="selectedSuppliers.length > 0"
            variant="secondary"
            class="h-5 px-1.5 text-[10px]"
          >
            {{ selectedSuppliers.length }}
          </Badge>
        </div>

        <Field :data-invalid="!!messageFor('supplier_ids')">
          <ServerComboBox
            v-model="supplierPickerValue"
            :fetcher="supplierFetcher"
            :params="{ filter: { is_active: 1 } }"
            :exclude-values="form.supplier_ids"
            placeholder="Hubungkan pemasok..."
            search-placeholder="Cari nama/kode pemasok..."
            empty-text="Pemasok tidak ditemukan."
            @select="handleSupplierSelect"
          />
          <FieldError>{{ messageFor("supplier_ids") }}</FieldError>
        </Field>

        <div v-if="selectedSuppliers.length > 0" class="mt-3 flex flex-wrap gap-1.5">
          <span
            v-for="supplier in selectedSuppliers"
            :key="supplier.id"
            class="inline-flex items-center gap-1.5 rounded-lg border bg-muted/40 px-2.5 py-1 text-xs font-medium text-foreground"
          >
            <span class="max-w-[160px] truncate">{{ supplier.name }}</span>
            <button
              type="button"
              class="rounded-full p-0.5 text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
              :aria-label="`Hapus pemasok ${supplier.name}`"
              @click="emit('removeSupplier', supplier.id)"
            >
              <X class="size-3" />
            </button>
          </span>
        </div>
        <p v-else class="mt-2 text-[11px] text-muted-foreground">
          Opsional. Jika dikosongkan, produk ini dapat dipesan dari pemasok mana saja.
        </p>
      </section>
    </aside>
  </div>
</template>
