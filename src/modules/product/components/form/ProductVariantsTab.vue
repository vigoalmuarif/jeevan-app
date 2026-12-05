<script lang="ts">
import type { ProductVariantPayload } from "../../services/product.service";

export type UnitDraft = {
  unit_id: number | "";
  conversion_value: number | "";
  barcode: string;
  cost: number | "";
  default_price: number | "";
};

export type VariantDraft = {
  sku: string;
  name: string;
  base_unit_id: number | "";
  barcode: string;
  cost: number | "";
  default_price: number | "";
  additional_units: UnitDraft[];
  images: Array<{ file: File; preview: string }>;
};

export const createEmptyVariantDraft = (): VariantDraft => ({
  sku: "",
  name: "",
  base_unit_id: "",
  barcode: "",
  cost: 0,
  default_price: 0,
  additional_units: [],
  images: [],
});

export function toVariantPayload(
  variant: VariantDraft,
  index: number,
): ProductVariantPayload {
  return {
    sku: variant.sku.trim(),
    name: variant.name.trim() || undefined,
    is_default: index === 0,
    base_unit_id: Number(variant.base_unit_id),
    barcode: variant.barcode.trim() || undefined,
    cost: Number(variant.cost || 0),
    default_price: Number(variant.default_price || 0),
    additional_units: variant.additional_units.map((unit) => ({
      unit_id: Number(unit.unit_id),
      conversion_value: Number(unit.conversion_value),
      barcode: unit.barcode.trim() || undefined,
      cost: Number(unit.cost || 0),
      default_price: Number(unit.default_price || 0),
    })),
    images: variant.images.map((image) => image.file),
  };
}
</script>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  Barcode,
  Boxes,
  CircleDollarSign,
  Images,
  Layers,
  Ruler,
  Tag,
} from "@lucide/vue";
import { toast } from "vue-sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/input-group";
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from "@/components/ui/number-field";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import ComboboxSelect from "@/components/ui/combobox/ComboboxSelect.vue";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import { normalizeError } from "@/lib/errors";
import { useCan } from "@/core/composables/useCan";
import type { Product, ProductVariant, Unit } from "@/core/types/product.types";
import { productService } from "../../services/product.service";

export interface VariantsFormState {
  type: "product" | "raw_material" | "semi_finished" | "service";
  sku: string;
  base_unit_id: number | "";
  barcode: string;
  cost: number | "";
  default_price: number | "";
  variants: VariantDraft[];
}

const props = defineProps<{
  form: VariantsFormState;
  mode: "simple" | "variants";
  isEdit: boolean;
  managedProduct?: Product;
  activeVariants: ProductVariant[];
  inactiveVariants: ProductVariant[];
  units: Unit[];
  loadingUnits: boolean;
  errors: Record<string, string>;
}>();

const emit = defineEmits<{
  "update:mode": [value: "simple" | "variants"];
  "update:errors": [value: Record<string, string>];
  refreshProduct: [];
  prev: [];
  next: [];
}>();

const { can } = useCan();

const newVariantDraft = ref<VariantDraft>(createEmptyVariantDraft());
const addVariantDialogOpen = ref(false);
const addingVariant = ref(false);
const savingUnitId = ref<number | null>(null);
const savingNewVariantId = ref<number | null>(null);
const variantStatusBusy = ref(false);
const unitDrafts = ref<Record<number, UnitDraft>>({});

const sharedUnitDraft = computed(() => {
  const draft = props.form.variants[0];
  if (!draft) throw new Error("Product form must keep a default variant.");
  return draft;
});

function messageFor(key: string) {
  return props.errors[key] ?? "";
}

function variantBarcodeError(index: number) {
  return messageFor(`variants.${index}.barcode`) || messageFor("barcode");
}

function additionalUnitBarcodeError(variantIndex: number, unitIndex: number) {
  return messageFor(
    `variants.${variantIndex}.additional_units.${unitIndex}.barcode`,
  );
}

function baseUnitCode(variant: ProductVariant) {
  return (
    variant.units.find((unit) => unit.is_base)?.unit.code ?? "satuan dasar"
  );
}

function largestAdditionalUnit(variant: ProductVariant) {
  let largest: ProductVariant["units"][number] | null = null;
  for (const unit of variant.units) {
    if (unit.is_base) continue;
    const conv = Number(unit.conversion_value) || 0;
    if (conv <= 1) continue;
    if (!largest || conv > (Number(largest.conversion_value) || 0)) {
      largest = unit;
    }
  }
  return largest;
}

function syncBaseUnitFromUnit(
  variant: ProductVariant,
  sourceUnit: ProductVariant["units"][number],
) {
  if (sourceUnit.is_base) return;
  const largest = largestAdditionalUnit(variant);
  if (!largest || largest.id !== sourceUnit.id) return;
  const baseUnit = variant.units.find((u) => u.is_base);
  const conv = Number(sourceUnit.conversion_value) || 0;
  if (!baseUnit || conv <= 0) return;

  const unitCost = Number(sourceUnit.cost) || 0;
  const unitPrice = Number(sourceUnit.default_price) || 0;
  baseUnit.cost = Math.round((unitCost / conv) * 100) / 100;
  baseUnit.default_price = Math.round((unitPrice / conv) * 100) / 100;
}

const conversionFormat = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 4,
});
const currencyFormat = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

function formatConversion(value: number | string | null | undefined): string {
  const num = Number(value);
  return Number.isFinite(num) ? conversionFormat.format(num) : "0";
}

function formatRupiah(value: number | string | null | undefined): string {
  const num = Number(value);
  return Number.isFinite(num) ? currencyFormat.format(num) : currencyFormat.format(0);
}

function resetNewVariantDraft() {
  newVariantDraft.value.images.forEach((image) =>
    URL.revokeObjectURL(image.preview),
  );
  const sharedUnits = props.managedProduct?.units ?? [];
  const baseUnit = sharedUnits.find((unit) => unit.is_base);
  newVariantDraft.value = {
    ...createEmptyVariantDraft(),
    base_unit_id: baseUnit?.unit.id ?? "",
    additional_units: sharedUnits
      .filter((unit) => !unit.is_base)
      .map((unit) => ({
        unit_id: unit.unit.id,
        conversion_value: unit.conversion_value,
        barcode: "",
        cost: 0,
        default_price: 0,
      })),
  };
}

watch(
  () => props.managedProduct,
  () => {
    unitDrafts.value = {};
    resetNewVariantDraft();
  },
  { immediate: true },
);

function addVariant() {
  const sharedBase = props.form.variants[0]?.base_unit_id ?? "";
  const sharedUnits = props.form.variants[0]?.additional_units ?? [];
  props.form.variants.push({
    ...createEmptyVariantDraft(),
    base_unit_id: sharedBase,
    additional_units: sharedUnits.map((unit) => ({
      unit_id: unit.unit_id,
      conversion_value: unit.conversion_value,
      barcode: "",
      cost: 0,
      default_price: 0,
    })),
  });
}

function removeVariantDraft(index: number) {
  if (props.form.variants.length <= 1) return;
  props.form.variants[index]?.images.forEach((image) =>
    URL.revokeObjectURL(image.preview),
  );
  props.form.variants.splice(index, 1);
}

function syncSharedUnitDefinitions() {
  const master = props.form.variants[0];
  if (!master) return;
  master.additional_units = master.additional_units.filter(
    (unit) =>
      unit.unit_id === "" ||
      master.base_unit_id === "" ||
      Number(unit.unit_id) !== Number(master.base_unit_id),
  );
  for (const variant of props.form.variants.slice(1)) {
    const previousUnits = variant.additional_units;
    variant.base_unit_id = master.base_unit_id;
    variant.additional_units = master.additional_units
      .filter((unit) => Number(unit.unit_id) !== Number(master.base_unit_id))
      .map((sharedUnit, index) => {
        const metadata =
          previousUnits.find((unit) => unit.unit_id === sharedUnit.unit_id) ??
          previousUnits[index];
        return {
          unit_id: sharedUnit.unit_id,
          conversion_value: sharedUnit.conversion_value,
          barcode: metadata?.barcode ?? "",
          cost: metadata?.cost ?? 0,
          default_price: metadata?.default_price ?? 0,
        };
      });
  }
}

function removeSharedAdditionalUnit(index: number) {
  props.form.variants[0]?.additional_units.splice(index, 1);
  syncSharedUnitDefinitions();
}

function addAdditionalUnit(variant: VariantDraft) {
  variant.additional_units.push({
    unit_id: "",
    conversion_value: "",
    barcode: "",
    cost: 0,
    default_price: 0,
  });
  if (
    props.mode === "variants" &&
    props.form.type === "product" &&
    variant === props.form.variants[0]
  ) {
    syncSharedUnitDefinitions();
  }
}

function onVariantImagesSelected(event: Event, variant: VariantDraft) {
  const input = event.target as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  if (variant.images.length + files.length > 5) {
    toast.error("Maksimal lima gambar untuk satu varian.");
    input.value = "";
    return;
  }
  const invalid = files.find(
    (file) =>
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 5 * 1024 * 1024,
  );
  if (invalid) {
    toast.error(`${invalid.name}: gunakan JPG, PNG, atau WEBP maksimal 5 MB.`);
    input.value = "";
    return;
  }
  variant.images.push(
    ...files.map((file) => ({ file, preview: URL.createObjectURL(file) })),
  );
  input.value = "";
}

function removeVariantDraftImage(variant: VariantDraft, index: number) {
  const [image] = variant.images.splice(index, 1);
  if (image) URL.revokeObjectURL(image.preview);
}

async function onSavedVariantImageSelected(event: Event, variantId: number) {
  const input = event.target as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  const current =
    props.activeVariants.find((variant) => variant.id === variantId)?.images
      ?.length ?? 0;
  if (current + files.length > 5) {
    toast.error("Maksimal lima gambar untuk satu varian.");
    input.value = "";
    return;
  }
  const invalid = files.find(
    (file) =>
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 5 * 1024 * 1024,
  );
  if (invalid) {
    toast.error(`${invalid.name}: gunakan JPG, PNG, atau WEBP maksimal 5 MB.`);
    input.value = "";
    return;
  }
  if (!props.managedProduct || files.length === 0) return;
  try {
    await productService.updateVariantImages(
      props.managedProduct.id,
      variantId,
      files,
    );
    emit("refreshProduct");
    toast.success("Gambar varian berhasil ditambahkan.");
  } catch (error) {
    toast.error(normalizeError(error).message);
  } finally {
    input.value = "";
  }
}

async function removeSavedVariantImage(variantId: number, imageId: number) {
  if (!props.managedProduct) return;
  try {
    await productService.updateVariantImages(
      props.managedProduct.id,
      variantId,
      [],
      [imageId],
    );
    emit("refreshProduct");
    toast.success("Gambar varian dihapus.");
  } catch (error) {
    toast.error(normalizeError(error).message);
  }
}

function startAddingVariantUnit(variantId: number) {
  unitDrafts.value[variantId] = {
    unit_id: "",
    conversion_value: "",
    barcode: "",
    cost: 0,
    default_price: 0,
  };
}

function cancelAddingVariantUnit(variantId: number) {
  delete unitDrafts.value[variantId];
}

async function saveVariantUnit(variantId: number) {
  if (!props.managedProduct) return;
  const draft = unitDrafts.value[variantId];
  if (!draft || draft.unit_id === "" || Number(draft.conversion_value) <= 0) {
    toast.error("Pilih satuan dan isi konversi lebih besar dari nol.");
    return;
  }
  savingNewVariantId.value = variantId;
  try {
    await productService.addVariantUnit(variantId, {
      unit_id: Number(draft.unit_id),
      conversion_value: Number(draft.conversion_value),
      barcode: draft.barcode.trim() || undefined,
      cost: Number(draft.cost || 0),
      default_price: Number(draft.default_price || 0),
    });

    // Jika satuan baru adalah satuan terbesar, otomatis hitung & simpan harga satuan dasar
    const targetVariant = props.activeVariants.find((v) => v.id === variantId);
    const baseUnit = targetVariant?.units.find((u) => u.is_base);
    const currentLargestConv = Number(
      targetVariant ? largestAdditionalUnit(targetVariant)?.conversion_value ?? 1 : 1,
    );
    const newConv = Number(draft.conversion_value);
    const newCost = Number(draft.cost || 0);
    const newPrice = Number(draft.default_price || 0);
    if (baseUnit && newConv >= currentLargestConv && newConv > 1 && (newCost > 0 || newPrice > 0)) {
      await productService.updateVariantUnit(baseUnit.id, {
        conversion_value: Number(baseUnit.conversion_value ?? 1),
        barcode: baseUnit.barcode || null,
        cost: newCost > 0 ? Math.round((newCost / newConv) * 100) / 100 : Number(baseUnit.cost || 0),
        default_price: newPrice > 0 ? Math.round((newPrice / newConv) * 100) / 100 : Number(baseUnit.default_price || 0),
      });
    }

    delete unitDrafts.value[variantId];
    emit("refreshProduct");
    toast.success("Satuan konversi berhasil ditambahkan.");
  } catch (error) {
    const normalized = normalizeError(error);
    if (normalized.status === 422) emit("update:errors", normalized.errors);
    else toast.error(normalized.message);
  } finally {
    savingNewVariantId.value = null;
  }
}

async function updateSavedVariantUnit(
  variant: ProductVariant,
  unit: ProductVariant["units"][number],
) {
  savingUnitId.value = unit.id;
  try {
    await productService.updateVariantUnit(unit.id, {
      conversion_value: Number(unit.conversion_value),
      barcode: unit.barcode || null,
      cost: Number(unit.cost || 0),
      default_price: Number(unit.default_price || 0),
    });

    // Jika yang disimpan adalah satuan terbesar, sinkronkan juga satuan dasar ke backend
    const largest = largestAdditionalUnit(variant);
    const baseUnit = variant.units.find((u) => u.is_base);
    if (!unit.is_base && largest && largest.id === unit.id && baseUnit) {
      syncBaseUnitFromUnit(variant, unit);
      await productService.updateVariantUnit(baseUnit.id, {
        conversion_value: Number(baseUnit.conversion_value ?? 1),
        barcode: baseUnit.barcode || null,
        cost: Number(baseUnit.cost || 0),
        default_price: Number(baseUnit.default_price || 0),
      });
    }

    emit("refreshProduct");
    toast.success("Satuan, konversi, dan harga berhasil diperbarui.");
  } catch (error) {
    const normalized = normalizeError(error);
    if (normalized.status === 422) emit("update:errors", normalized.errors);
    else toast.error(normalized.message);
  } finally {
    savingUnitId.value = null;
  }
}

async function deleteSavedVariantUnit(unitId: number) {
  if (
    !window.confirm(
      "Hapus satuan tambahan ini dari varian? Riwayat stok yang sudah tercatat tetap menggunakan konversi saat transaksi.",
    )
  )
    return;
  savingUnitId.value = unitId;
  try {
    await productService.deleteVariantUnit(unitId);
    emit("refreshProduct");
    toast.success("Satuan tambahan berhasil dihapus.");
  } catch (error) {
    toast.error(normalizeError(error).message);
  } finally {
    savingUnitId.value = null;
  }
}

async function submitNewVariant() {
  if (!props.managedProduct) return;
  emit("update:errors", {});
  addingVariant.value = true;
  try {
    await productService.addVariant(
      props.managedProduct.id,
      toVariantPayload(newVariantDraft.value, 1),
    );
    resetNewVariantDraft();
    emit("refreshProduct");
    addVariantDialogOpen.value = false;
    toast.success("Varian berhasil ditambahkan.");
  } catch (error) {
    const normalized = normalizeError(error);
    if (normalized.status === 422) emit("update:errors", normalized.errors);
    else toast.error(normalized.message);
  } finally {
    addingVariant.value = false;
  }
}

async function deactivateVariant(variantId: number) {
  if (!props.managedProduct) return;
  if (
    !window.confirm(
      "Nonaktifkan varian ini? Varian tidak akan dapat dipilih untuk transaksi baru.",
    )
  )
    return;
  variantStatusBusy.value = true;
  try {
    await productService.deactivateVariant(props.managedProduct.id, variantId);
    emit("refreshProduct");
    toast.success("Varian berhasil dinonaktifkan.");
  } catch (error) {
    toast.error(normalizeError(error).message);
  } finally {
    variantStatusBusy.value = false;
  }
}

async function reactivateVariant(variantId: number) {
  if (!props.managedProduct) return;
  variantStatusBusy.value = true;
  try {
    await productService.setVariantActive(
      props.managedProduct.id,
      variantId,
      true,
    );
    emit("refreshProduct");
    toast.success("Varian berhasil diaktifkan kembali.");
  } catch (error) {
    toast.error(normalizeError(error).message);
  } finally {
    variantStatusBusy.value = false;
  }
}
</script>

<template>
  <div class="space-y-6">
    <div
      v-if="loadingUnits"
      class="flex items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground"
    >
      <Spinner class="size-3.5" /> Memuat daftar satuan…
    </div>

    <template v-if="!isEdit">
      <section class="space-y-4 rounded-2xl border border-border/75 bg-card p-5 shadow-2xs sm:p-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 class="flex items-center gap-2 font-medium">
              <Layers class="size-4 text-primary" />
              {{
                form.type === "service"
                  ? "SKU dan satuan"
                  : "Varian dan satuan"
              }}
            </h3>
            <p class="text-sm text-muted-foreground">
              {{
                form.type === "service"
                  ? "Jasa tetap memerlukan SKU dan satuan transaksi."
                  : "Produk sederhana tetap memiliki satu varian default."
              }}
            </p>
          </div>
          <div v-if="form.type === 'product'" class="flex gap-2">
            <Button
              type="button"
              size="sm"
              :variant="mode === 'simple' ? 'default' : 'outline'"
              @click="emit('update:mode', 'simple')"
            >
              Sederhana
            </Button>
            <Button
              type="button"
              size="sm"
              :variant="mode === 'variants' ? 'default' : 'outline'"
              @click="emit('update:mode', 'variants')"
            >
              Multi-varian
            </Button>
          </div>
        </div>

        <template v-if="mode === 'simple' || form.type === 'service'">
          <div class="grid gap-4 sm:grid-cols-2">
            <Field :data-invalid="!!messageFor('sku')">
              <FieldLabel for="sku">SKU</FieldLabel>
              <Input
                id="sku"
                v-model="form.sku"
                required
                maxlength="255"
                placeholder="KOPI-ARB-250"
              />
              <FieldError>{{ messageFor("sku") }}</FieldError>
            </Field>
            <Field :data-invalid="!!messageFor('base_unit_id')">
              <FieldLabel for="base-unit">Satuan dasar</FieldLabel>
              <ComboboxSelect
                id="base-unit"
                v-model="form.base_unit_id"
                :options="
                  units
                    .filter(
                      (unit) =>
                        !form.variants[0]?.additional_units.some(
                          (extra) => Number(extra.unit_id) === unit.id,
                        ),
                    )
                    .map((unit) => ({
                      value: unit.id,
                      label: `${unit.name} (${unit.code})`,
                    }))
                "
                placeholder="Pilih satuan"
                search-placeholder="Cari satuan..."
              />
              <FieldError>{{ messageFor("base_unit_id") }}</FieldError>
            </Field>
            <Field :data-invalid="!!variantBarcodeError(0)">
              <FieldLabel for="barcode">Barcode (opsional)</FieldLabel>
              <Input
                id="barcode"
                v-model="form.barcode"
                :aria-invalid="!!variantBarcodeError(0)"
              />
              <FieldError>{{ variantBarcodeError(0) }}</FieldError>
            </Field>
            <Field>
              <FieldLabel for="cost">Biaya referensi / HPP awal</FieldLabel>
              <MoneyInput id="cost" v-model="form.cost" />
            </Field>
            <Field>
              <FieldLabel for="default-price">Harga jual dasar</FieldLabel>
              <MoneyInput id="default-price" v-model="form.default_price" />
            </Field>
          </div>

          <div class="space-y-3 rounded-xl border border-border/75 bg-card p-3.5">
            <div class="flex items-center justify-between gap-3">
              <div>
                <p class="flex items-center gap-2 text-sm font-medium">
                  <Ruler class="size-4 text-primary" />Satuan tambahan
                </p>
                <p class="text-xs text-muted-foreground">
                  Contoh: 1 dus = 12 pcs. Harga dan barcode dapat diatur untuk
                  setiap satuan.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                @click="addAdditionalUnit(sharedUnitDraft)"
              >
                Tambah satuan
              </Button>
            </div>
            <div
              v-for="(extra, extraIndex) in sharedUnitDraft.additional_units"
              :key="extraIndex"
              class="grid gap-3 rounded-md bg-muted/30 p-3 sm:grid-cols-2"
            >
              <Field>
                <FieldLabel>Satuan tambahan</FieldLabel>
                <ComboboxSelect
                  v-model="extra.unit_id"
                  :options="
                    units
                      .filter((unit) => unit.id !== form.base_unit_id)
                      .map((unit) => ({
                        value: unit.id,
                        label: `${unit.name} (${unit.code})`,
                      }))
                  "
                  placeholder="Pilih satuan"
                  search-placeholder="Cari satuan..."
                />
              </Field>
              <Field>
                <FieldLabel>Konversi ke satuan dasar</FieldLabel>
                <div class="flex items-center gap-2">
                  <span class="shrink-0 text-sm">
                    1
                    {{
                      units.find((unit) => unit.id === extra.unit_id)?.code ||
                      "satuan"
                    }}
                    =
                  </span>
                  <Input
                    v-model.number="extra.conversion_value"
                    type="number"
                    min="0.0001"
                    step="any"
                    required
                  />
                  <span class="text-sm">
                    {{
                      units.find((unit) => unit.id === form.base_unit_id)
                        ?.code || "dasar"
                    }}
                  </span>
                </div>
              </Field>
              <Field>
                <FieldLabel>Harga jual satuan</FieldLabel>
                <MoneyInput v-model="extra.default_price" />
              </Field>
              <Field :data-invalid="!!additionalUnitBarcodeError(0, extraIndex)">
                <FieldLabel>Barcode (opsional)</FieldLabel>
                <Input
                  v-model="extra.barcode"
                  :aria-invalid="!!additionalUnitBarcodeError(0, extraIndex)"
                />
                <FieldError>
                  {{ additionalUnitBarcodeError(0, extraIndex) }}
                </FieldError>
              </Field>
              <div class="flex items-end">
                <Button
                  type="button"
                  variant="ghost"
                  class="text-destructive"
                  @click="sharedUnitDraft.additional_units.splice(extraIndex, 1)"
                >
                  Hapus satuan
                </Button>
              </div>
            </div>
          </div>

          <div class="space-y-2 rounded-md border bg-muted/20 p-3">
            <div class="flex items-center justify-between">
              <div>
                <p class="flex items-center gap-2 text-sm font-medium">
                  <Images class="size-4 text-primary" />Gambar varian default
                </p>
                <p class="text-xs text-muted-foreground">
                  Opsional, maksimal lima gambar untuk varian ini.
                </p>
              </div>
              <label
                class="inline-flex cursor-pointer items-center rounded-md border bg-background px-3 py-1.5 text-sm hover:bg-muted"
              >
                Tambah gambar
                <Input
                  type="file"
                  class="sr-only"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  :disabled="sharedUnitDraft.images.length >= 5"
                  @change="onVariantImagesSelected($event, sharedUnitDraft)"
                />
              </label>
            </div>
            <div
              v-if="sharedUnitDraft.images.length"
              class="grid grid-cols-5 gap-2"
            >
              <div
                v-for="(image, imageIndex) in sharedUnitDraft.images"
                :key="image.preview"
                class="relative aspect-square overflow-hidden rounded-md border"
              >
                <img
                  :src="image.preview"
                  :alt="image.file.name"
                  class="size-full object-cover"
                />
                <button
                  type="button"
                  class="absolute right-1 top-1 rounded-full bg-background/90 px-1.5 text-sm"
                  aria-label="Hapus gambar varian"
                  @click="removeVariantDraftImage(sharedUnitDraft, imageIndex)"
                >
                  ×
                </button>
              </div>
            </div>
          </div>
        </template>

        <template v-else-if="form.type === 'product'">
          <section
            v-if="sharedUnitDraft"
            class="space-y-4 rounded-lg border border-primary/20 bg-primary/[0.03] p-4"
          >
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="flex gap-3">
                <div class="rounded-md bg-primary/10 p-2 text-primary">
                  <Ruler class="size-5" />
                </div>
                <div>
                  <h4 class="flex items-center gap-2 font-semibold">
                    Satuan dan konversi produk
                    <span
                      class="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary"
                    >
                      {{ form.variants.length }} varian
                    </span>
                  </h4>
                  <p class="mt-1 text-sm text-muted-foreground">
                    Atur sekali di sini. Satuan dasar dan rasio konversi yang
                    sama akan digunakan oleh semua varian.
                  </p>
                </div>
              </div>
            </div>
            <div
              v-if="form.variants.length > 1"
              class="flex gap-2 rounded-md border border-blue-500/20 bg-blue-500/5 p-3 text-sm"
            >
              <Boxes class="mt-0.5 size-4 shrink-0 text-blue-600" />
              <p>
                <strong>Produk memiliki {{ form.variants.length }} varian.</strong>
                Jangan atur konversi per varian. Semua varian memakai satuan dan
                rasio yang ditentukan di bagian ini; SKU, barcode, HPP, dan
                harga tetap dapat berbeda per varian.
              </p>
            </div>
            <Field
              :data-invalid="!!messageFor('variants.0.base_unit_id')"
              class="max-w-md"
            >
              <FieldLabel>Satuan dasar bersama</FieldLabel>
              <ComboboxSelect
                v-model="sharedUnitDraft.base_unit_id"
                :options="
                  units
                    .filter(
                      (unit) =>
                        !sharedUnitDraft.additional_units.some(
                          (extra) => Number(extra.unit_id) === unit.id,
                        ),
                    )
                    .map((unit) => ({
                      value: unit.id,
                      label: `${unit.name} (${unit.code})`,
                    }))
                "
                placeholder="Pilih satuan dasar"
                search-placeholder="Cari satuan..."
                @update:model-value="syncSharedUnitDefinitions"
              />
              <FieldError>
                {{ messageFor("variants.0.base_unit_id") }}
              </FieldError>
            </Field>
            <div class="space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p class="flex items-center gap-2 text-sm font-medium">
                    <Ruler class="size-4 text-muted-foreground" />Satuan
                    tambahan bersama
                  </p>
                  <p class="text-xs text-muted-foreground">
                    Rasio konversi di bawah berlaku untuk semua varian.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  @click="addAdditionalUnit(sharedUnitDraft)"
                >
                  Tambah satuan
                </Button>
              </div>
              <div
                v-if="!sharedUnitDraft.additional_units.length"
                class="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground"
              >
                Belum ada satuan tambahan. Tambahkan jika produk dijual dalam
                kemasan lain.
              </div>
              <div
                v-for="(extra, extraIndex) in sharedUnitDraft.additional_units"
                :key="extraIndex"
                class="grid gap-3 rounded-xl border border-border/75 bg-card p-3.5 sm:grid-cols-[minmax(180px,1fr)_minmax(220px,1fr)_auto] sm:items-end"
              >
                <Field>
                  <FieldLabel>Satuan tambahan</FieldLabel>
                  <ComboboxSelect
                    v-model="extra.unit_id"
                    :options="
                      units
                        .filter(
                          (unit) =>
                            unit.id !== sharedUnitDraft.base_unit_id &&
                            !sharedUnitDraft.additional_units.some(
                              (other, index) =>
                                index !== extraIndex &&
                                Number(other.unit_id) === unit.id,
                            ),
                        )
                        .map((unit) => ({
                          value: unit.id,
                          label: `${unit.name} (${unit.code})`,
                        }))
                    "
                    placeholder="Pilih satuan"
                    search-placeholder="Cari satuan..."
                    @update:model-value="syncSharedUnitDefinitions"
                  />
                </Field>
                <Field>
                  <FieldLabel>Konversi ke satuan dasar</FieldLabel>
                  <div class="flex items-center gap-2">
                    <span class="shrink-0 text-sm">
                      1
                      {{
                        units.find((unit) => unit.id === extra.unit_id)?.code ||
                        "satuan"
                      }}
                      =
                    </span>
                    <Input
                      v-model.number="extra.conversion_value"
                      type="number"
                      min="0.0001"
                      step="any"
                      required
                      @update:model-value="syncSharedUnitDefinitions"
                    />
                    <span class="text-sm">
                      {{
                        units.find(
                          (unit) => unit.id === sharedUnitDraft.base_unit_id,
                        )?.code || "dasar"
                      }}
                    </span>
                  </div>
                </Field>
                <Button
                  type="button"
                  variant="ghost"
                  class="text-destructive"
                  @click="removeSharedAdditionalUnit(extraIndex)"
                >
                  Hapus
                </Button>
              </div>
              <FieldError>
                {{ messageFor("variants.0.additional_units") }}
              </FieldError>
            </div>
          </section>

          <div
            v-for="(variant, index) in form.variants"
            :key="index"
            class="space-y-4 rounded-md bg-muted/40 p-4"
          >
            <div class="flex items-center justify-between">
              <h4 class="flex items-center gap-2 font-medium">
                <Tag class="size-4 text-primary" />
                Varian {{ index + 1 }}
                <span v-if="index === 0" class="text-xs text-muted-foreground">
                  (default)
                </span>
              </h4>
              <Button
                v-if="form.variants.length > 1"
                type="button"
                variant="ghost"
                size="sm"
                @click="removeVariantDraft(index)"
              >
                Hapus
              </Button>
            </div>
            <div class="grid gap-4 sm:grid-cols-2">
              <Field :data-invalid="!!messageFor(`variants.${index}.sku`)">
                <FieldLabel>SKU</FieldLabel>
                <Input
                  v-model="variant.sku"
                  required
                  placeholder="SKU varian"
                />
                <FieldError>
                  {{ messageFor(`variants.${index}.sku`) }}
                </FieldError>
              </Field>
              <Field>
                <FieldLabel>Nama / opsi varian</FieldLabel>
                <Input v-model="variant.name" placeholder="Contoh: 250 gram" />
              </Field>
              <Field :data-invalid="!!variantBarcodeError(index)">
                <FieldLabel>Barcode (opsional)</FieldLabel>
                <Input
                  v-model="variant.barcode"
                  :aria-invalid="!!variantBarcodeError(index)"
                />
                <FieldError>{{ variantBarcodeError(index) }}</FieldError>
              </Field>
              <Field>
                <FieldLabel>Biaya referensi / HPP awal</FieldLabel>
                <MoneyInput v-model="variant.cost" />
              </Field>
              <Field>
                <FieldLabel>Harga jual dasar</FieldLabel>
                <MoneyInput v-model="variant.default_price" />
              </Field>
            </div>

            <div
              v-if="variant.additional_units.length"
              class="space-y-3 rounded-xl border border-border/75 bg-card p-3.5"
            >
              <div>
                <p class="flex items-center gap-2 text-sm font-medium">
                  <CircleDollarSign class="size-4 text-primary" />Harga dan
                  barcode satuan tambahan
                </p>
                <p class="text-xs text-muted-foreground">
                  Nilai ini khusus untuk varian {{ index + 1 }}. Rasio konversi
                  mengikuti definisi produk di atas.
                </p>
              </div>
              <div
                v-for="(extra, extraIndex) in variant.additional_units"
                :key="extraIndex"
                class="grid gap-3 rounded-md bg-muted/30 p-3 sm:grid-cols-2"
              >
                <div class="flex items-center gap-2 text-sm font-medium">
                  <Ruler class="size-4 text-muted-foreground" />
                  {{ units.find((unit) => unit.id === extra.unit_id)?.name }} ·
                  1
                  {{ units.find((unit) => unit.id === extra.unit_id)?.code }} =
                  {{ extra.conversion_value }}
                  {{
                    units.find((unit) => unit.id === variant.base_unit_id)?.code
                  }}
                </div>
                <Field>
                  <FieldLabel>HPP satuan ini</FieldLabel>
                  <MoneyInput v-model="extra.cost" />
                </Field>
                <Field>
                  <FieldLabel>Harga jual satuan ini</FieldLabel>
                  <MoneyInput v-model="extra.default_price" />
                </Field>
                <Field
                  :data-invalid="
                    !!additionalUnitBarcodeError(index, extraIndex)
                  "
                >
                  <FieldLabel class="flex items-center gap-2">
                    <Barcode class="size-4 text-muted-foreground" />Barcode
                    (opsional)
                  </FieldLabel>
                  <Input
                    v-model="extra.barcode"
                    :aria-invalid="
                      !!additionalUnitBarcodeError(index, extraIndex)
                    "
                  />
                  <FieldError>
                    {{ additionalUnitBarcodeError(index, extraIndex) }}
                  </FieldError>
                </Field>
              </div>
            </div>

            <div class="space-y-2 rounded-xl border border-border/75 bg-card p-3.5">
              <div class="flex items-center justify-between">
                <div>
                  <p class="flex items-center gap-2 text-sm font-medium">
                    <Images class="size-4 text-primary" />Gambar varian
                  </p>
                  <p class="text-xs text-muted-foreground">
                    Opsional, maksimal 5 gambar per varian.
                  </p>
                </div>
                <label
                  class="inline-flex cursor-pointer items-center rounded-md border px-3 py-1.5 text-sm hover:bg-muted"
                >
                  Tambah gambar
                  <Input
                    type="file"
                    class="sr-only"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    :disabled="variant.images.length >= 5"
                    @change="onVariantImagesSelected($event, variant)"
                  />
                </label>
              </div>
              <div
                v-if="variant.images.length"
                class="grid grid-cols-5 gap-2"
              >
                <div
                  v-for="(image, imageIndex) in variant.images"
                  :key="image.preview"
                  class="relative aspect-square overflow-hidden rounded-md border"
                >
                  <img
                    :src="image.preview"
                    :alt="image.file.name"
                    class="size-full object-cover"
                  />
                  <button
                    type="button"
                    class="absolute right-1 top-1 rounded-full bg-background/90 px-1.5 text-sm"
                    aria-label="Hapus gambar varian"
                    @click="removeVariantDraftImage(variant, imageIndex)"
                  >
                    ×
                  </button>
                </div>
              </div>
            </div>
          </div>

          <Button type="button" variant="outline" @click="addVariant">
            Tambah varian
          </Button>
          <FieldError>{{ messageFor("variants") }}</FieldError>
        </template>
      </section>
    </template>

    <template v-else>
      <section
        v-if="isEdit && activeVariants.length"
        class="space-y-4 rounded-2xl border border-border/75 bg-card p-5 shadow-2xs sm:p-6"
      >
        <div>
          <h3 class="flex items-center gap-2 font-medium">
            <Layers class="size-4 text-primary" />Varian tersimpan
          </h3>
          <p class="text-sm text-muted-foreground">
            Varian yang dinonaktifkan tidak dapat dipilih untuk transaksi baru.
          </p>
        </div>

        <div
          v-for="variant in activeVariants"
          :key="variant.id"
          class="space-y-3 rounded-md bg-muted/30 p-3"
        >
          <div>
            <p class="font-medium">
              {{ variant.sku
              }}<span v-if="variant.name"> · {{ variant.name }}</span>
            </p>
            <p class="text-xs text-muted-foreground tabular-nums">
              {{
                variant.units
                  ?.map(
                    (item) =>
                      `${item.unit.code}${item.is_base ? " (dasar)" : ` × ${formatConversion(item.conversion_value)}`}`,
                  )
                  .join(", ")
              }}
              ·
              {{ form.type === "raw_material" ? "HPP dasar" : "Harga dasar" }}
              {{
                formatRupiah(
                  form.type === "raw_material"
                    ? variant.units.find((item) => item.is_base)?.cost
                    : variant.units.find((item) => item.is_base)?.default_price,
                )
              }}
            </p>
          </div>
          <Button
            v-if="activeVariants.length > 1 && can('product.delete')"
            type="button"
            size="sm"
            variant="outline"
            :disabled="variantStatusBusy"
            @click="deactivateVariant(variant.id)"
          >
            Nonaktifkan varian
          </Button>

          <div class="space-y-3 rounded-xl border border-border/80 bg-card p-3.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p class="flex items-center gap-2 text-sm font-medium">
                  <Ruler class="size-4 text-primary" />Satuan dan konversi
                  produk
                </p>
                <p class="text-xs text-muted-foreground">
                  Konversi diatur sekali dan berlaku sama untuk semua varian
                  produk.
                </p>
              </div>
              <Button
                v-if="
                  variant.is_default &&
                  can('product.create') &&
                  !unitDrafts[variant.id]
                "
                type="button"
                size="sm"
                variant="outline"
                @click="startAddingVariantUnit(variant.id)"
              >
                Tambah satuan produk
              </Button>
            </div>

            <div
              v-for="variantUnit in variant.units"
              :key="variantUnit.id"
              class="flex flex-col gap-3 rounded-xl border border-border/60 bg-muted/30 p-3.5"
            >
              <div class="flex flex-wrap items-center justify-between gap-2.5">
                <div class="min-w-0">
                  <p class="truncate text-sm font-medium">
                    {{ variantUnit.unit.name }}
                    <span class="text-muted-foreground">
                      ({{ variantUnit.unit.code }})
                    </span>
                  </p>
                  <p class="text-xs text-muted-foreground">
                    {{ variantUnit.is_base ? "Satuan dasar" : "Satuan tambahan" }}
                  </p>
                </div>

                <div
                  v-if="variantUnit.is_base"
                  class="flex items-center gap-2 text-xs text-muted-foreground tabular-nums"
                >
                  <span>1 {{ variantUnit.unit.code }} = 1 {{ variantUnit.unit.code }}</span>
                  <Button
                    v-if="largestAdditionalUnit(variant) && can('product.update')"
                    type="button"
                    variant="ghost"
                    size="xs"
                    class="text-primary hover:text-primary"
                    :disabled="savingUnitId === variantUnit.id"
                    @click="syncBaseUnitFromUnit(variant, largestAdditionalUnit(variant)!)"
                  >
                    Hitung dari {{ largestAdditionalUnit(variant)?.unit.code }}
                  </Button>
                </div>
                <div v-else-if="variant.is_default" class="flex flex-wrap items-center gap-1.5">
                  <span class="shrink-0 text-xs text-muted-foreground">
                    1 {{ variantUnit.unit.code }} =
                  </span>
                  <NumberField
                    class="w-32 shrink-0"
                    :model-value="Number(variantUnit.conversion_value) || undefined"
                    :min="0"
                    :step="1"
                    :format-options="{ maximumFractionDigits: 4 }"
                    locale="id-ID"
                    @update:model-value="
                      (val) => {
                        variantUnit.conversion_value =
                          val === undefined || Number.isNaN(val) ? 0 : val;
                        syncBaseUnitFromUnit(variant, variantUnit);
                      }
                    "
                  >
                    <NumberFieldContent class="bg-card">
                      <NumberFieldDecrement />
                      <NumberFieldInput placeholder="1" class="tabular-nums" />
                      <NumberFieldIncrement />
                    </NumberFieldContent>
                  </NumberField>
                  <span class="inline-flex h-8 shrink-0 items-center rounded-lg border border-border/70 bg-card px-2 text-xs font-medium text-muted-foreground">
                    {{ baseUnitCode(variant) }}
                  </span>
                </div>
                <div v-else class="text-xs text-muted-foreground tabular-nums">
                  1 {{ variantUnit.unit.code }} =
                  {{ formatConversion(variantUnit.conversion_value) }}
                  {{ baseUnitCode(variant) }}
                </div>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field class="min-w-0">
                  <FieldLabel class="text-xs">HPP / Biaya Referensi</FieldLabel>
                  <MoneyInput
                    :model-value="variantUnit.cost"
                    allow-decimal
                    class="bg-card"
                    :disabled="!can('product.update') || savingUnitId === variantUnit.id"
                    @update:model-value="
                      (val) => {
                        variantUnit.cost = val === '' ? 0 : val;
                        syncBaseUnitFromUnit(variant, variantUnit);
                      }
                    "
                  />
                </Field>
                <Field class="min-w-0">
                  <FieldLabel class="text-xs">Harga Jual</FieldLabel>
                  <MoneyInput
                    :model-value="variantUnit.default_price"
                    class="bg-card"
                    :disabled="!can('product.update') || savingUnitId === variantUnit.id"
                    @update:model-value="
                      (val) => {
                        variantUnit.default_price = val === '' ? 0 : val;
                        syncBaseUnitFromUnit(variant, variantUnit);
                      }
                    "
                  />
                </Field>
              </div>

              <div class="flex flex-wrap items-center justify-end gap-2 border-t border-border/50 pt-2.5">
                <Button
                  v-if="!variantUnit.is_base && variant.is_default && can('product.delete')"
                  type="button"
                  size="sm"
                  variant="ghost"
                  class="text-destructive hover:bg-destructive/10"
                  :disabled="savingUnitId === variantUnit.id"
                  @click="deleteSavedVariantUnit(variantUnit.id)"
                >
                  Hapus
                </Button>
                <Button
                  v-if="can('product.update')"
                  type="button"
                  size="sm"
                  variant="outline"
                  :disabled="
                    savingUnitId === variantUnit.id ||
                    (!variantUnit.is_base && Number(variantUnit.conversion_value) <= 0)
                  "
                  @click="updateSavedVariantUnit(variant, variantUnit)"
                >
                  <Spinner v-if="savingUnitId === variantUnit.id" data-icon="inline-start" />
                  Simpan Perubahan
                </Button>
              </div>
            </div>

            <template v-if="variant.is_default && unitDrafts[variant.id]">
              <div
                v-for="draft in [unitDrafts[variant.id]!]"
                :key="variant.id"
                class="grid grid-cols-1 gap-3.5 rounded-xl border border-dashed border-border/80 bg-muted/20 p-3.5 sm:grid-cols-2"
              >
                <Field class="min-w-0">
                  <FieldLabel class="text-xs">Satuan tambahan</FieldLabel>
                  <ComboboxSelect
                    v-model="draft.unit_id"
                    :options="
                      units
                        .filter(
                          (unit) =>
                            !variant.units.some(
                              (item) => item.unit.id === unit.id,
                            ) &&
                            !variant.units.some(
                              (item) =>
                                item.is_base && item.unit.id === unit.id,
                            ),
                        )
                        .map((unit) => ({
                          value: unit.id,
                          label: `${unit.name} (${unit.code})`,
                        }))
                    "
                    placeholder="Pilih satuan"
                    search-placeholder="Cari satuan..."
                  />
                </Field>
                <Field class="min-w-0">
                  <FieldLabel class="text-xs">Konversi ke satuan dasar</FieldLabel>
                  <div class="flex items-center gap-1.5">
                    <span class="shrink-0 text-xs text-muted-foreground">
                      1
                      {{
                        units.find((unit) => unit.id === draft.unit_id)?.code ||
                        "satuan"
                      }}
                      =
                    </span>
                    <NumberField
                      class="min-w-0 flex-1"
                      :model-value="
                        draft.conversion_value === ''
                          ? undefined
                          : Number(draft.conversion_value)
                      "
                      :min="0"
                      :step="1"
                      :format-options="{ maximumFractionDigits: 4 }"
                      locale="id-ID"
                      @update:model-value="
                        (val) => {
                          draft.conversion_value =
                            val === undefined || Number.isNaN(val) ? '' : val;
                        }
                      "
                    >
                      <NumberFieldContent class="bg-card">
                        <NumberFieldDecrement />
                        <NumberFieldInput placeholder="12" class="tabular-nums" />
                        <NumberFieldIncrement />
                      </NumberFieldContent>
                    </NumberField>
                    <span class="inline-flex h-8 shrink-0 items-center rounded-lg border border-border/70 bg-muted/40 px-2 text-xs font-medium text-muted-foreground">
                      {{ baseUnitCode(variant) }}
                    </span>
                  </div>
                </Field>
                <Field class="min-w-0">
                  <FieldLabel class="text-xs">Biaya referensi</FieldLabel>
                  <MoneyInput v-model="draft.cost" class="bg-card" />
                </Field>
                <Field class="min-w-0">
                  <FieldLabel class="text-xs">Harga jual</FieldLabel>
                  <MoneyInput v-model="draft.default_price" class="bg-card" />
                </Field>
                <div class="flex items-center justify-end gap-2 border-t border-border/60 pt-2.5 sm:col-span-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    :disabled="savingNewVariantId === variant.id"
                    @click="cancelAddingVariantUnit(variant.id)"
                  >
                    Batal
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    :disabled="
                      savingNewVariantId === variant.id ||
                      draft.unit_id === '' ||
                      Number(draft.conversion_value) <= 0
                    "
                    @click="saveVariantUnit(variant.id)"
                  >
                    <Spinner v-if="savingNewVariantId === variant.id" data-icon="inline-start" />
                    Simpan Satuan
                  </Button>
                </div>
              </div>
            </template>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <div
              v-for="image in variant.images || []"
              :key="image.id"
              class="group relative size-16 overflow-hidden rounded-md border"
            >
              <img
                :src="image.url"
                :alt="image.original_name || 'Gambar varian'"
                class="size-full object-cover"
              />
              <button
                v-if="can('product.update')"
                type="button"
                class="absolute right-0 top-0 bg-background/90 px-1 text-xs opacity-0 group-hover:opacity-100"
                :aria-label="`Hapus ${image.original_name || 'gambar varian'}`"
                @click="removeSavedVariantImage(variant.id, image.id)"
              >
                ×
              </button>
            </div>
            <label
              v-if="can('product.update') && (variant.images?.length || 0) < 5"
              class="flex size-16 cursor-pointer items-center justify-center rounded-md border border-dashed text-xl text-muted-foreground hover:bg-background"
              :aria-label="`Tambah gambar untuk ${variant.sku}`"
            >
              +
              <Input
                type="file"
                class="sr-only"
                accept="image/jpeg,image/png,image/webp"
                multiple
                @change="onSavedVariantImageSelected($event, variant.id)"
              />
            </label>
            <span
              v-if="!variant.images?.length"
              class="text-xs text-muted-foreground"
            >
              Belum ada gambar khusus varian.
            </span>
          </div>
        </div>
      </section>

      <section
        v-if="isEdit && inactiveVariants.length"
        class="space-y-3 rounded-2xl border border-dashed border-border/75 bg-card/70 p-5 shadow-2xs sm:p-6"
      >
        <div>
          <h3 class="flex items-center gap-2 font-medium">
            <Layers class="size-4 text-muted-foreground" />Varian nonaktif
          </h3>
          <p class="text-sm text-muted-foreground">
            Varian ini tidak tersedia untuk transaksi baru. Aktifkan kembali
            kapan saja.
          </p>
        </div>
        <div
          v-for="variant in inactiveVariants"
          :key="variant.id"
          class="flex flex-wrap items-center justify-between gap-3 rounded-md bg-muted/30 p-3"
        >
          <div>
            <p class="font-medium">
              {{ variant.sku
              }}<span v-if="variant.name"> · {{ variant.name }}</span>
            </p>
            <p class="text-xs text-muted-foreground">
              Nonaktif · tidak ditawarkan pada transaksi baru
            </p>
          </div>
          <Button
            v-if="can('product.update')"
            type="button"
            size="sm"
            variant="outline"
            :disabled="variantStatusBusy"
            @click="reactivateVariant(variant.id)"
          >
            Aktifkan kembali
          </Button>
        </div>
      </section>

      <section
        v-if="isEdit && form.type === 'product' && can('product.create')"
        class="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-dashed border-border/75 bg-card p-5 shadow-2xs sm:p-6"
      >
        <div class="space-y-1">
          <h3 class="flex items-center gap-2 font-medium">
            <Tag class="size-4 text-primary" />Tambah varian
          </h3>
          <p class="text-sm text-muted-foreground">
            Tambahkan pilihan varian tanpa memperpanjang formulir produk.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          @click="addVariantDialogOpen = true"
        >
          Tambah varian
        </Button>
      </section>

      <Dialog v-model:open="addVariantDialogOpen">
        <DialogContent
          class="max-h-[90dvh] w-[calc(100vw-2rem)] min-w-0 overflow-x-hidden overflow-y-auto sm:max-w-3xl"
        >
          <DialogHeader>
            <DialogTitle class="flex items-center gap-2">
              <Tag class="size-4 text-primary" />Tambah varian
            </DialogTitle>
            <DialogDescription>
              Tambahkan SKU, barcode, HPP, dan harga awal. Satuan dasar dan
              konversi mengikuti produk.
            </DialogDescription>
          </DialogHeader>
          <div class="grid min-w-0 gap-3 sm:grid-cols-2">
            <Field :data-invalid="!!messageFor('sku')">
              <FieldLabel>SKU</FieldLabel>
              <Input
                v-model="newVariantDraft.sku"
                :aria-invalid="!!messageFor('sku')"
                placeholder="SKU varian"
              />
              <FieldError>{{ messageFor("sku") }}</FieldError>
            </Field>
            <Field>
              <FieldLabel>Nama / opsi varian</FieldLabel>
              <Input
                v-model="newVariantDraft.name"
                placeholder="Contoh: 500 gram"
              />
            </Field>
            <Field :data-invalid="!!messageFor('base_unit_id')">
              <FieldLabel>Satuan dasar produk (bersama)</FieldLabel>
              <div class="flex h-10 items-center text-sm text-muted-foreground">
                {{
                  managedProduct?.units?.find((unit) => unit.is_base)?.unit
                    .name || "Belum dikonfigurasi"
                }}
                (bersama untuk semua varian)
              </div>
              <FieldError>{{ messageFor("base_unit_id") }}</FieldError>
            </Field>
            <Field
              :data-invalid="
                !!(messageFor('barcode') || messageFor('variants.0.barcode'))
              "
            >
              <FieldLabel>Barcode (opsional)</FieldLabel>
              <Input
                v-model="newVariantDraft.barcode"
                :aria-invalid="
                  !!(messageFor('barcode') || messageFor('variants.0.barcode'))
                "
              />
              <FieldError>
                {{ messageFor("barcode") || messageFor("variants.0.barcode") }}
              </FieldError>
            </Field>
            <Field>
              <FieldLabel>Biaya referensi / HPP awal</FieldLabel>
              <MoneyInput v-model="newVariantDraft.cost" />
            </Field>
            <Field>
              <FieldLabel>Harga jual dasar</FieldLabel>
              <MoneyInput v-model="newVariantDraft.default_price" />
            </Field>
          </div>

          <div class="min-w-0 space-y-3 rounded-xl border border-border/75 bg-card p-3.5">
            <div class="flex items-center justify-between gap-3">
              <div>
                <p class="flex items-center gap-2 text-sm font-medium">
                  <CircleDollarSign class="size-4 text-primary" />Harga dan
                  barcode satuan tambahan
                </p>
                <p class="text-xs text-muted-foreground">
                  Rasio konversi produk sama untuk semua varian; harga dan
                  barcode pada varian baru ini dapat diatur terpisah.
                </p>
              </div>
            </div>
            <div
              v-for="(extra, extraIndex) in newVariantDraft.additional_units"
              :key="extraIndex"
              class="grid min-w-0 gap-3 rounded-md bg-muted/30 p-3 sm:grid-cols-2"
            >
              <div class="min-w-0 break-words text-sm font-medium">
                {{
                  units.find((unit) => unit.id === extra.unit_id)?.name ||
                  "Satuan"
                }}
                ({{ units.find((unit) => unit.id === extra.unit_id)?.code }})
              </div>
              <div
                class="min-w-0 break-words text-sm text-muted-foreground"
              >
                1 {{ units.find((unit) => unit.id === extra.unit_id)?.code }} =
                {{ extra.conversion_value }}
                {{
                  units.find(
                    (unit) => unit.id === newVariantDraft.base_unit_id,
                  )?.code
                }}
              </div>
              <Field>
                <FieldLabel>Harga jual satuan</FieldLabel>
                <MoneyInput v-model="extra.default_price" />
              </Field>
              <Field>
                <FieldLabel class="flex items-center gap-2">
                  <Barcode class="size-4 text-muted-foreground" />Barcode
                  (opsional)
                </FieldLabel>
                <Input v-model="extra.barcode" />
              </Field>
            </div>
          </div>

          <div class="min-w-0 space-y-2 rounded-md border bg-muted/20 p-3">
            <div class="flex items-center justify-between">
              <div>
                <p class="flex items-center gap-2 text-sm font-medium">
                  <Images class="size-4 text-primary" />Gambar varian
                </p>
                <p class="text-xs text-muted-foreground">
                  Maksimal 5 gambar, JPG/PNG/WEBP hingga 5 MB.
                </p>
              </div>
              <label
                class="inline-flex cursor-pointer items-center rounded-md border bg-background px-3 py-1.5 text-sm hover:bg-muted"
              >
                Tambah gambar
                <Input
                  type="file"
                  class="sr-only"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  :disabled="newVariantDraft.images.length >= 5"
                  @change="onVariantImagesSelected($event, newVariantDraft)"
                />
              </label>
            </div>
            <div
              v-if="newVariantDraft.images.length"
              class="grid grid-cols-2 gap-2 sm:grid-cols-5"
            >
              <div
                v-for="(image, imageIndex) in newVariantDraft.images"
                :key="image.preview"
                class="relative aspect-square overflow-hidden rounded-md border"
              >
                <img
                  :src="image.preview"
                  :alt="image.file.name"
                  class="size-full object-cover"
                />
                <button
                  type="button"
                  class="absolute right-1 top-1 rounded-full bg-background/90 px-1.5 text-sm"
                  aria-label="Hapus gambar varian"
                  @click="removeVariantDraftImage(newVariantDraft, imageIndex)"
                >
                  ×
                </button>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              :disabled="addingVariant"
              @click="addVariantDialogOpen = false"
            >
              Batal
            </Button>
            <Button
              type="button"
              :disabled="
                addingVariant ||
                !newVariantDraft.sku.trim() ||
                !newVariantDraft.base_unit_id
              "
              @click="submitNewVariant"
            >
              <Spinner v-if="addingVariant" />{{
                addingVariant ? "Menambahkan…" : "Simpan varian"
              }}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </template>
  </div>
</template>
