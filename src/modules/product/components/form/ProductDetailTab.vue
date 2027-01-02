<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { HugeiconsIcon } from "@hugeicons/vue";
import {
  Add01Icon,
  Cancel01Icon,
  CubeIcon,
  Delete02Icon,
  DeliveryTruck01Icon,
  DollarCircleIcon,
  Image01Icon,
  PackageIcon,
  RulerIcon,
  SparklesIcon,
  Tag01Icon,
  Upload01Icon,
} from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from "@/components/ui/number-field";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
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
  SelectedSupplierItem,
  Unit,
} from "@/core/types/product.types";
import { useMerchantStore } from "@/core/stores/merchant.store";
import { brandService } from "../../services/brand.service";
import { categoryService } from "../../services/category.service";
import { supplierService } from "@/modules/partner/services/supplier.service";
import { taxService } from "@/modules/settings/services/tax.service";
import type { TaxItem } from "@/modules/settings/types/tax.types";
import ProductVariantsTab, { type VariantDraft } from "./ProductVariantsTab.vue";
import PriceMarginPopover from "./PriceMarginPopover.vue";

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
  send_to_kitchen: boolean;
  is_taxable: boolean;
  tax_id: number | null;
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
  productUpdated: [product: Product];
  addSupplier: [supplier: SelectedSupplierItem];
  removeSupplier: [supplierId: number];
  selectImages: [event: Event];
  removeExistingImage: [image: ProductImage];
  removeSelectedImage: [index: number];
}>();

const supplierPickerValue = ref<number | null>(null);
const isDraggingImages = ref(false);
const merchantStore = useMerchantStore();
const hasKitchenDisplayModule = computed(() => merchantStore.hasModule("kitchen_display"));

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
    value: "semi_finished" as const,
    label: "Barang Setengah Jadi",
    desc: "Olahan dapur / sub-resep",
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

const skuError = computed(
  () => messageFor("sku") || messageFor("variants.0.sku"),
);

const baseUnitError = computed(
  () => messageFor("base_unit_id") || messageFor("variants.0.base_unit_id"),
);

const canChangeType = computed(
  () => !props.isEdit || Boolean(props.managedProduct?.can_change_type),
);

const typeLockReason = computed(
  () =>
    props.managedProduct?.type_lock_reason ||
    "Jenis produk tidak dapat diubah karena sudah digunakan pada stok, resep, paket, atau transaksi.",
);

function selectProductType(
  type: "product" | "raw_material" | "semi_finished" | "service",
) {
  if (!canChangeType.value) return;
  props.form.type = type;
  if (type === "service") {
    props.form.track_stock = false;
    props.form.can_be_sold = true;
    props.form.can_be_purchased = false;
    if (!props.isEdit) {
      emit("update:mode", "simple");
    }
  } else if (type === "raw_material") {
    props.form.can_be_sold = false;
    props.form.can_be_purchased = true;
    props.form.track_stock = true;
  } else if (type === "semi_finished") {
    props.form.can_be_sold = false;
    props.form.can_be_purchased = false;
    props.form.track_stock = true;
  } else {
    props.form.can_be_sold = true;
    props.form.can_be_purchased = true;
    props.form.track_stock = true;
  }
}

const salesTaxes = ref<TaxItem[]>([]);

onMounted(async () => {
  try {
    salesTaxes.value = await taxService.options("sales");
  } catch {
    salesTaxes.value = [];
  }
});

const taxSelectOptions = computed(() => [
  { value: "manual", label: "Tarif Manual" },
  ...salesTaxes.value.map((tax) => ({
    value: String(tax.id),
    label: `${tax.name} (${tax.rate}% · ${tax.type === "inclusive" ? "Inklusif" : "Eksklusif"})`,
  })),
]);

const selectedTaxOptionValue = computed(() =>
  props.form.tax_id !== null && props.form.tax_id !== undefined
    ? String(props.form.tax_id)
    : "manual",
);

function handleSelectTaxMaster(val: string | number) {
  const key = String(val);
  if (key === "manual") {
    props.form.tax_id = null;
    return;
  }
  const taxId = Number(key);
  const picked = salesTaxes.value.find((t) => t.id === taxId);
  props.form.tax_id = Number.isFinite(taxId) ? taxId : null;
  if (picked) {
    props.form.tax_rate = Number(picked.rate);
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
    <div class="min-w-0 space-y-6 lg:col-span-8">
      <!-- 1. IDENTITAS PRODUK -->
      <section class="rounded-2xl border border-border/75 bg-card p-5 shadow-2xs sm:p-6">
        <div class="mb-5 flex items-center justify-between gap-3">
          <div>
            <h2 class="flex items-center gap-2 text-base font-semibold leading-snug tracking-tight text-foreground">
              <HugeiconsIcon :icon="PackageIcon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
              Identitas Produk
            </h2>
            <p class="mt-1 text-sm leading-relaxed text-muted-foreground">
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
                  : form.type === "semi_finished"
                    ? "Barang Setengah Jadi"
                    : "Produk Jadi"
            }}
          </Badge>
        </div>

        <div class="space-y-5">
          <!-- Jenis Produk Segmented Cards (Create & Edit mode; terkunci otomatis jika sudah pernah dipakai) -->
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <FieldLabel>Jenis Produk</FieldLabel>
              <span
                v-if="isEdit && !canChangeType"
                class="text-[11px] font-medium text-muted-foreground"
              >
                Terkunci
              </span>
            </div>
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
              <button
                v-for="item in productTypes"
                :key="item.value"
                type="button"
                :disabled="!canChangeType"
                :aria-pressed="form.type === item.value"
                class="flex flex-col items-start rounded-xl border px-3.5 py-2.5 text-left transition-all disabled:cursor-not-allowed"
                :class="
                  form.type === item.value
                    ? 'border-primary/70 bg-primary/[0.06] ring-1 ring-primary/20 dark:bg-primary/15'
                    : canChangeType
                      ? 'border-border/80 bg-muted/35 hover:border-border hover:bg-muted/60'
                      : 'border-border/60 bg-muted/20 opacity-55'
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
            <p
              v-if="isEdit"
              class="text-xs leading-relaxed text-muted-foreground"
            >
              {{
                canChangeType
                  ? "Jenis produk masih dapat diubah karena belum digunakan pada stok, resep, paket, atau transaksi."
                  : typeLockReason
              }}
            </p>
            <FieldError v-if="messageFor('type')">
              {{ messageFor("type") }}
            </FieldError>
          </div>

          <Field :data-invalid="!!messageFor('name')">
            <FieldLabel for="product-name" required>Nama Produk</FieldLabel>
            <Input
              id="product-name"
              v-model="form.name"
              required
              maxlength="255"
              autofocus
              placeholder="Contoh: Kopi Susu Aren 250ml"
            />
            <FieldError v-if="messageFor('name')">
              {{ messageFor("name") }}
            </FieldError>
          </Field>

          <Field>
            <FieldLabel for="product-description" optional>Deskripsi</FieldLabel>
            <Textarea
              id="product-description"
              v-model="form.description"
              rows="2"
              placeholder="Catatan singkat, komposisi, atau informasi tambahan produk..."
              class="resize-none"
            />
          </Field>
        </div>
      </section>

      <!-- 2. HARGA, SKU & VARIAN -->
      <section
        v-if="!isEdit && (mode === 'simple' || form.type === 'service')"
        class="rounded-2xl border border-border/75 bg-card p-5 shadow-2xs sm:p-6"
      >
        <div class="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0 flex-1">
            <h2 class="flex items-center gap-2 text-base font-semibold leading-snug tracking-tight text-foreground">
              <HugeiconsIcon :icon="DollarCircleIcon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
              Harga, SKU &amp; Satuan
            </h2>
            <p class="mt-1 text-sm leading-relaxed text-muted-foreground">
              Atur kode SKU, satuan dasar, biaya modal, dan harga jual standar.
            </p>
          </div>

          <div
            v-if="form.type !== 'service'"
            class="inline-flex shrink-0 items-center rounded-lg border border-border/70 bg-muted/50 p-0.5"
          >
            <button
              type="button"
              :aria-pressed="mode === 'simple'"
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
              :aria-pressed="mode === 'variants'"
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
          <Field :data-invalid="!!skuError">
            <div class="flex items-center justify-between gap-2">
              <FieldLabel for="sku" required>Kode Produk (SKU)</FieldLabel>
              <button
                type="button"
                class="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                @click="generateAutoSku"
              >
                <HugeiconsIcon :icon="SparklesIcon" class="size-3" aria-hidden="true" />
                Buat Otomatis
              </button>
            </div>
            <Input
              id="sku"
              v-model="form.sku"
              required
              maxlength="255"
              placeholder="Contoh: KOP-ARN-250"
              :aria-invalid="!!skuError"
            />
            <FieldError v-if="skuError">{{ skuError }}</FieldError>
          </Field>

          <Field :data-invalid="!!baseUnitError">
            <FieldLabel for="base-unit" required>Satuan Dasar</FieldLabel>
            <div v-if="loadingUnits" class="flex h-8 items-center gap-2 rounded-lg border px-3 text-xs text-muted-foreground">
              <Spinner class="size-3.5" /> Memuat satuan…
            </div>
            <ComboboxSelect
              v-else
              id="base-unit"
              v-model="form.base_unit_id"
              :options="baseUnitOptions"
              placeholder="Pilih satuan (Pcs, Cup, Kg...)"
              search-placeholder="Cari satuan..."
              :aria-invalid="!!baseUnitError"
            />
            <FieldError v-if="baseUnitError">{{ baseUnitError }}</FieldError>
          </Field>

          <Field>
            <FieldLabel for="cost">Harga Modal (HPP)</FieldLabel>
            <MoneyInput id="cost" v-model="form.cost" />
          </Field>

          <Field>
            <div class="flex items-center justify-between gap-2">
              <FieldLabel for="default-price">Harga Jual Dasar</FieldLabel>
              <PriceMarginPopover
                :cost="form.cost"
                @apply="form.default_price = $event"
              />
            </div>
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
            <FieldLabel for="barcode" optional>Barcode</FieldLabel>
            <Input
              id="barcode"
              v-model="form.barcode"
              placeholder="Scan atau ketik kode barcode..."
              :aria-invalid="!!(messageFor('variants.0.barcode') || messageFor('barcode'))"
            />
            <FieldError v-if="messageFor('variants.0.barcode') || messageFor('barcode')">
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
            <div class="flex items-center gap-2.5">
              <HugeiconsIcon :icon="RulerIcon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
              <div>
                <p class="text-sm font-semibold leading-snug text-foreground">
                  Satuan Tambahan / Konversi
                  <span
                    v-if="(form.variants[0]?.additional_units.length ?? 0) > 0"
                    class="ml-1 text-primary"
                  >
                    ({{ form.variants[0]?.additional_units.length }})
                  </span>
                </p>
                <p class="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  Opsional — misal jual per Dus (1 Dus = 12 Pcs) atau Lusin.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              @click="addSimpleAdditionalUnit"
            >
              <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" aria-hidden="true" />
              Tambah Satuan
            </Button>
          </div>

          <div
            v-if="(form.variants[0]?.additional_units.length ?? 0) > 0"
            class="mt-3 flex flex-col gap-3"
          >
            <div
              v-for="(extra, idx) in form.variants[0]?.additional_units ?? []"
              :key="idx"
              class="flex flex-col gap-3 rounded-lg border border-border/75 bg-card p-3.5"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-semibold text-muted-foreground">
                  Satuan Tambahan #{{ idx + 1 }}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  class="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  aria-label="Hapus satuan tambahan"
                  @click="removeSimpleAdditionalUnit(idx)"
                >
                  <HugeiconsIcon :icon="Delete02Icon" aria-hidden="true" />
                </Button>
              </div>
              <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                <Field :data-invalid="!!messageFor(`variants.0.additional_units.${idx}.unit_id`)">
                  <FieldLabel required>Satuan</FieldLabel>
                  <ComboboxSelect
                    v-model="extra.unit_id"
                    :options="
                      units
                        .filter(
                          (u) =>
                            u.id !== Number(form.base_unit_id) &&
                            !(form.variants[0]?.additional_units ?? []).some(
                              (other, otherIdx) =>
                                otherIdx !== idx && Number(other.unit_id) === u.id,
                            ),
                        )
                        .map((u) => ({ value: u.id, label: `${u.name} (${u.code})` }))
                    "
                    placeholder="Pilih satuan"
                    search-placeholder="Cari satuan..."
                  />
                  <FieldError v-if="messageFor(`variants.0.additional_units.${idx}.unit_id`)">
                    {{ messageFor(`variants.0.additional_units.${idx}.unit_id`) }}
                  </FieldError>
                </Field>
                <Field :data-invalid="!!messageFor(`variants.0.additional_units.${idx}.conversion_value`)">
                  <FieldLabel required>Isi Konversi</FieldLabel>
                  <NumberField
                    :model-value="extra.conversion_value === '' ? undefined : Number(extra.conversion_value)"
                    :min="0"
                    :step="1"
                    :format-options="{ maximumFractionDigits: 4 }"
                    locale="id-ID"
                    @update:model-value="
                      (val) => {
                        extra.conversion_value =
                          val === undefined || Number.isNaN(val) ? '' : val;
                      }
                    "
                  >
                    <NumberFieldContent>
                      <NumberFieldDecrement />
                      <NumberFieldInput placeholder="12" class="tabular-nums" />
                      <NumberFieldIncrement />
                    </NumberFieldContent>
                  </NumberField>
                  <FieldDescription class="text-xs">
                    1
                    {{ units.find((u) => u.id === Number(extra.unit_id))?.code || "Satuan" }}
                    = ?
                    {{ units.find((u) => u.id === Number(form.base_unit_id))?.code || "Dasar" }}
                  </FieldDescription>
                  <FieldError v-if="messageFor(`variants.0.additional_units.${idx}.conversion_value`)">
                    {{ messageFor(`variants.0.additional_units.${idx}.conversion_value`) }}
                  </FieldError>
                </Field>
                <Field>
                  <FieldLabel>Harga Modal (HPP)</FieldLabel>
                  <MoneyInput v-model="extra.cost" />
                </Field>
                <Field>
                  <div class="flex items-center justify-between gap-2">
                    <FieldLabel>Harga Jual</FieldLabel>
                    <PriceMarginPopover
                      :cost="extra.cost"
                      @apply="extra.default_price = $event"
                    />
                  </div>
                  <MoneyInput v-model="extra.default_price" />
                </Field>
                <Field :data-invalid="!!messageFor(`variants.0.additional_units.${idx}.barcode`)">
                  <FieldLabel optional>Barcode</FieldLabel>
                  <Input
                    v-model="extra.barcode"
                    placeholder="Scan atau ketik barcode..."
                    :aria-invalid="!!messageFor(`variants.0.additional_units.${idx}.barcode`)"
                  />
                  <FieldError v-if="messageFor(`variants.0.additional_units.${idx}.barcode`)">
                    {{ messageFor(`variants.0.additional_units.${idx}.barcode`) }}
                  </FieldError>
                </Field>
              </div>
            </div>
            <FieldError v-if="messageFor('variants.0.additional_units')">
              {{ messageFor("variants.0.additional_units") }}
            </FieldError>
          </div>
        </div>
      </section>

      <!-- MULTI-VARIANT OR EDIT VARIANTS -->
      <div v-else class="min-w-0 space-y-3">
        <ProductVariantsTab
          :form="form"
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
          @product-updated="emit('productUpdated', $event)"
        />
      </div>

      <!-- 3. MEDIA / FOTO PRODUK -->
      <section class="rounded-2xl border border-border/75 bg-card p-5 shadow-2xs sm:p-6">
        <div class="mb-4 flex items-center justify-between gap-2">
          <div>
            <h2 class="flex items-center gap-2 text-base font-semibold leading-snug tracking-tight text-foreground">
              <HugeiconsIcon :icon="Image01Icon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
              Foto Produk
            </h2>
            <p class="mt-1 text-sm leading-relaxed text-muted-foreground">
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
              <HugeiconsIcon :icon="Cancel01Icon" class="size-3.5" aria-hidden="true" />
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
              <HugeiconsIcon :icon="Cancel01Icon" class="size-3.5" aria-hidden="true" />
            </button>
          </div>

          <!-- Upload Slot -->
          <label
            v-if="imageCount < 5"
            for="product-images-input"
            class="relative flex aspect-square cursor-pointer flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl border border-dashed text-center transition-all"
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
              <HugeiconsIcon :icon="Upload01Icon" class="size-4" aria-hidden="true" />
            </div>
            <span class="px-2 text-[11px] font-medium">Unggah Foto</span>
            <input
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

    <!-- SECONDARY RIGHT SIDEBAR (35%) -->
    <aside class="min-w-0 space-y-6 lg:col-span-4">
      <!-- A. STATUS & VISIBILITAS -->
      <section class="rounded-2xl border border-border/75 bg-card p-5 shadow-2xs">
        <div class="mb-4 space-y-1">
          <h3 class="flex items-center gap-2 text-base font-semibold leading-snug tracking-tight text-foreground">
            Status &amp; Visibilitas
          </h3>
          <p class="text-sm leading-relaxed text-muted-foreground">
            Atur kanal penjualan, pembelian, dan status aktif.
          </p>
        </div>
        <div class="space-y-4">
          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel for="product-can-be-sold" class="cursor-pointer">
                Tampilkan di Kasir
              </FieldLabel>
              <FieldDescription class="text-xs">
                Matikan jika barang ini hanya untuk pemakaian internal atau bahan baku dapur.
              </FieldDescription>
            </FieldContent>
            <Switch id="product-can-be-sold" v-model="form.can_be_sold" />
          </Field>

          <Separator />
          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel for="product-can-be-purchased" class="cursor-pointer">
                Dapat Dibeli (PR &amp; PO)
              </FieldLabel>
              <FieldDescription class="text-xs">
                Matikan jika produk ini hasil racikan/resep sendiri dan tidak dibeli langsung dari supplier.
              </FieldDescription>
            </FieldContent>
            <Switch id="product-can-be-purchased" v-model="form.can_be_purchased" />
          </Field>

          <template v-if="hasKitchenDisplayModule && form.can_be_sold">
            <Separator />
            <Field orientation="horizontal">
              <FieldContent>
                <FieldLabel for="product-send-to-kitchen" class="cursor-pointer">
                  Kirim ke Dapur (KDS)
                </FieldLabel>
                <FieldDescription class="text-xs">
                  Matikan untuk produk non-dapur (mis. rokok, minuman kemasan, merchandise) agar tidak masuk ke layar KDS.
                </FieldDescription>
              </FieldContent>
              <Switch id="product-send-to-kitchen" v-model="form.send_to_kitchen" />
            </Field>
          </template>

          <template v-if="isEdit">
            <Separator />
            <Field orientation="horizontal">
              <FieldContent>
                <FieldLabel for="product-active" class="cursor-pointer">
                  Status Produk Aktif
                </FieldLabel>
                <FieldDescription class="text-xs">
                  Nonaktifkan untuk menyembunyikan dari transaksi baru.
                </FieldDescription>
              </FieldContent>
              <Switch id="product-active" v-model="form.is_active" />
            </Field>
          </template>
        </div>
      </section>

      <!-- B. ORGANISASI KATALOG -->
      <section class="rounded-2xl border border-border/75 bg-card p-5 shadow-2xs">
        <div class="mb-4 space-y-1">
          <h3 class="flex items-center gap-2 text-base font-semibold leading-snug tracking-tight text-foreground">
            <HugeiconsIcon :icon="Tag01Icon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
            Organisasi Katalog
          </h3>
          <p class="text-sm leading-relaxed text-muted-foreground">
            Kelompokkan produk berdasarkan kategori dan merek.
          </p>
        </div>
        <div class="space-y-4">
          <Field :data-invalid="!!messageFor('category_ids')">
            <FieldLabel>Kategori</FieldLabel>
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
            <FieldError v-if="messageFor('category_ids')">
              {{ messageFor("category_ids") }}
            </FieldError>
          </Field>

          <Field :data-invalid="!!messageFor('brand_id')">
            <FieldLabel for="product-brand" optional>Merek</FieldLabel>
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
            <FieldError v-if="messageFor('brand_id')">
              {{ messageFor("brand_id") }}
            </FieldError>
          </Field>
        </div>
      </section>

      <!-- C. STOK & PAJAK -->
      <section class="rounded-2xl border border-border/75 bg-card p-5 shadow-2xs">
        <div class="mb-4 space-y-1">
          <h3 class="flex items-center gap-2 text-base font-semibold leading-snug tracking-tight text-foreground">
            <HugeiconsIcon :icon="CubeIcon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
            Persediaan &amp; Pajak
          </h3>
          <p class="text-sm leading-relaxed text-muted-foreground">
            Pengaturan pelacakan stok, berat, dan tarif PPN.
          </p>
        </div>
        <div class="space-y-4">
          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel for="track-stock" class="cursor-pointer">
                Pantau Stok Barang
              </FieldLabel>
              <FieldDescription class="text-xs">
                {{
                  form.type === "service"
                    ? "Jasa tidak menyimpan stok fisik."
                    : "Catat jumlah stok dan pengingat saat hampir habis."
                }}
              </FieldDescription>
            </FieldContent>
            <Switch
              id="track-stock"
              v-model="form.track_stock"
              :disabled="form.type === 'service'"
            />
          </Field>

          <div v-if="form.track_stock || form.type !== 'service'" class="flex flex-col gap-4">
            <Field v-if="form.track_stock" :data-invalid="!!messageFor('min_stock')">
              <FieldLabel for="min-stock">Batas Stok Minimum</FieldLabel>
              <NumberField
                id="min-stock"
                :model-value="form.min_stock === '' ? undefined : Number(form.min_stock)"
                :min="0"
                :step="1"
                :format-options="{ maximumFractionDigits: 4 }"
                locale="id-ID"
                @update:model-value="
                  (val) => {
                    form.min_stock =
                      val === undefined || Number.isNaN(val) ? '' : val;
                  }
                "
              >
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput placeholder="0" class="tabular-nums" />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
              <FieldError v-if="messageFor('min_stock')">
                {{ messageFor("min_stock") }}
              </FieldError>
            </Field>
            <Field :data-invalid="!!messageFor('weight')">
              <FieldLabel for="weight">Berat (kg)</FieldLabel>
              <NumberField
                id="weight"
                :model-value="form.weight === '' ? undefined : Number(form.weight)"
                :min="0"
                :step="0.1"
                :format-options="{ maximumFractionDigits: 3 }"
                locale="id-ID"
                @update:model-value="
                  (val) => {
                    form.weight =
                      val === undefined || Number.isNaN(val) ? '' : val;
                  }
                "
              >
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput placeholder="0" class="tabular-nums" />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
              <FieldError v-if="messageFor('weight')">
                {{ messageFor("weight") }}
              </FieldError>
            </Field>
          </div>

          <Separator />

          <div class="space-y-3">
            <Field orientation="horizontal">
              <FieldLabel for="taxable" class="cursor-pointer">
                Kena Pajak (PPN / PB1)
              </FieldLabel>
              <Switch id="taxable" v-model="form.is_taxable" />
            </Field>
            <Field v-if="form.is_taxable && salesTaxes.length > 0" :data-invalid="!!messageFor('tax_id')">
              <FieldLabel>Master Pajak</FieldLabel>
              <ComboboxSelect
                :model-value="selectedTaxOptionValue"
                :options="taxSelectOptions"
                placeholder="Pilih master pajak..."
                @update:model-value="handleSelectTaxMaster"
              />
              <FieldDescription>
                Pilih dari Master Pajak atau gunakan Tarif Manual di bawah.
              </FieldDescription>
              <FieldError v-if="messageFor('tax_id')">
                {{ messageFor("tax_id") }}
              </FieldError>
            </Field>
            <Field v-if="form.is_taxable" :data-invalid="!!messageFor('tax_rate')">
              <FieldLabel for="tax-rate">Persentase Pajak (%)</FieldLabel>
              <NumberField
                id="tax-rate"
                :model-value="form.tax_rate === '' ? undefined : Number(form.tax_rate)"
                :min="0"
                :max="100"
                :step="0.5"
                :disabled="form.tax_id !== null"
                :format-options="{ maximumFractionDigits: 2 }"
                locale="id-ID"
                @update:model-value="
                  (val) => {
                    form.tax_rate =
                      val === undefined || Number.isNaN(val) ? '' : val;
                  }
                "
              >
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput placeholder="11" class="tabular-nums" />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
              <FieldError v-if="messageFor('tax_rate')">
                {{ messageFor("tax_rate") }}
              </FieldError>
            </Field>
          </div>
        </div>
      </section>

      <!-- D. PEMASOK (OPSIONAL) -->
      <section
        v-if="form.type !== 'service'"
        class="rounded-2xl border border-border/75 bg-card p-5 shadow-2xs"
      >
        <div class="mb-4 space-y-1">
          <div class="flex items-center justify-between gap-2">
            <h3 class="flex items-center gap-2 text-base font-semibold leading-snug tracking-tight text-foreground">
              <HugeiconsIcon :icon="DeliveryTruck01Icon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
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
          <p class="text-sm leading-relaxed text-muted-foreground">
            Hubungkan pemasok utama untuk kebutuhan pembelian.
          </p>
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
          <FieldError v-if="messageFor('supplier_ids')">
            {{ messageFor("supplier_ids") }}
          </FieldError>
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
              <HugeiconsIcon :icon="Cancel01Icon" class="size-3" aria-hidden="true" />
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
