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
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { HugeiconsIcon } from "@hugeicons/vue";
import {
  Add01Icon,
  CubeIcon,
  Delete02Icon,
  DollarCircleIcon,
  Image01Icon,
  Layers01Icon,
  PencilEdit01Icon,
  RulerIcon,
  SparklesIcon,
  Tag01Icon,
} from "@hugeicons/core-free-icons";
import { toast } from "vue-sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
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
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import { normalizeError } from "@/lib/errors";
import { useCan } from "@/core/composables/useCan";
import type { Product, ProductVariant, Unit } from "@/core/types/product.types";
import { productService } from "../../services/product.service";
import PriceMarginPopover from "./PriceMarginPopover.vue";
import {
  ROUNDING_STEP_OPTIONS,
  calculateSellingPriceFromCost,
  computeProfitSummary,
  loadPricingCalcPrefs,
  savePricingCalcPrefs,
  type PricingCalcMethod,
  type RoundingStep,
} from "../../utils/pricingCalculator";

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
  productUpdated: [product: Product];
  prev: [];
  next: [];
}>();

const { can } = useCan();

const newVariantDraft = ref<VariantDraft>(createEmptyVariantDraft());
const addVariantDialogOpen = ref(false);
const addingVariant = ref(false);
const savingUnitId = ref<number | null>(null);
const addUnitDialogOpen = ref(false);
const savingNewUnit = ref(false);
const variantStatusBusy = ref(false);
const editingVariantId = ref<number | null>(null);
const editVariantSku = ref("");
const editVariantName = ref("");
const savingVariantId = ref<number | null>(null);
const confirmActionDialogOpen = ref(false);
const pendingConfirmAction = ref<
  | { kind: "deleteUnit"; id: number; label: string }
  | { kind: "deactivateVariant"; id: number; label: string }
  | null
>(null);

interface AddProductUnitVariantRow {
  variant_id: number;
  sku: string;
  name: string | null;
  base_cost: number;
  base_price: number;
  cost: number | "";
  default_price: number | "";
  barcode: string;
}

const addUnitDraft = ref<{
  unit_id: number | "";
  conversion_value: number | "";
  variants: AddProductUnitVariantRow[];
}>({
  unit_id: "",
  conversion_value: "",
  variants: [],
});

const batchCalcOpen = ref(false);
const initialCalcPrefs = loadPricingCalcPrefs();
const batchCalcMethod = ref<PricingCalcMethod>(initialCalcPrefs.method);
const batchCalcPercent = ref<number | "">(initialCalcPrefs.percent);
const batchCalcRounding = ref<RoundingStep>(initialCalcPrefs.roundingStep);

const defaultVariant = computed(
  () =>
    props.activeVariants.find((variant) => variant.is_default) ??
    props.activeVariants[0] ??
    null,
);

const availableAdditionalUnits = computed(() => {
  const usedIds = new Set(
    (defaultVariant.value?.units ?? []).map((item) => item.unit.id),
  );
  return props.units
    .filter((unit) => !usedIds.has(unit.id))
    .map((unit) => ({
      value: unit.id,
      label: `${unit.name} (${unit.code})`,
    }));
});

function isConversionDirty(variantUnit: ProductVariant["units"][number]) {
  const saved = props.managedProduct?.units?.find(
    (item) => item.unit.id === variantUnit.unit.id,
  );
  if (!saved) return false;
  return (
    Math.abs(
      Number(variantUnit.conversion_value || 0) -
        Number(saved.conversion_value || 0),
    ) > 0.000001
  );
}

onBeforeUnmount(() => {
  newVariantDraft.value.images.forEach((image) =>
    URL.revokeObjectURL(image.preview),
  );
});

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
    props.form.type !== "service" &&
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
    const updated = await productService.updateVariantImages(
      props.managedProduct.id,
      variantId,
      files,
    );
    emit("productUpdated", updated);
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
    const updated = await productService.updateVariantImages(
      props.managedProduct.id,
      variantId,
      [],
      [imageId],
    );
    emit("productUpdated", updated);
    toast.success("Gambar varian dihapus.");
  } catch (error) {
    toast.error(normalizeError(error).message);
  }
}

function openAddUnitDialog() {
  emit("update:errors", {});
  const latestPrefs = loadPricingCalcPrefs();
  batchCalcMethod.value = latestPrefs.method;
  batchCalcPercent.value = latestPrefs.percent;
  batchCalcRounding.value = latestPrefs.roundingStep;
  batchCalcOpen.value = false;
  addUnitDraft.value = {
    unit_id: "",
    conversion_value: "",
    variants: props.activeVariants.map((variant) => {
      const base = variant.units.find((u) => u.is_base);
      return {
        variant_id: variant.id,
        sku: variant.sku,
        name: variant.name ?? null,
        base_cost: Number(base?.cost ?? 0),
        base_price: Number(base?.default_price ?? 0),
        cost: 0,
        default_price: 0,
        barcode: "",
      };
    }),
  };
  addUnitDialogOpen.value = true;
}

function applyBatchMarginOrMarkup() {
  const pct = batchCalcPercent.value === "" ? NaN : Number(batchCalcPercent.value);
  if (Number.isNaN(pct) || pct < 0) {
    toast.error("Masukkan persentase 0 atau lebih.");
    return;
  }
  if (batchCalcMethod.value === "margin" && pct >= 100) {
    toast.error("Target margin harus kurang dari 100%.");
    return;
  }
  const conv = Number(addUnitDraft.value.conversion_value) || 0;
  let updatedCount = 0;
  for (const row of addUnitDraft.value.variants) {
    let rowCost = Number(row.cost || 0);
    if (rowCost <= 0 && row.base_cost > 0 && conv > 0) {
      rowCost = Math.round(row.base_cost * conv * 100) / 100;
      row.cost = rowCost;
    }
    const nextPrice = calculateSellingPriceFromCost(
      rowCost,
      pct,
      batchCalcMethod.value,
      batchCalcRounding.value,
    );
    if (nextPrice !== null) {
      row.default_price = nextPrice;
      updatedCount++;
    }
  }
  if (updatedCount === 0) {
    toast.error("Isi HPP atau rasio konversi terlebih dahulu agar harga jual dapat dihitung.");
    return;
  }
  savePricingCalcPrefs({
    method: batchCalcMethod.value,
    percent: pct,
    roundingStep: batchCalcRounding.value,
  });
  toast.success(
    batchCalcMethod.value === "markup"
      ? `Harga jual dihitung dengan Markup ${pct}% untuk ${updatedCount} varian.`
      : `Harga jual dihitung dengan Target Margin ${pct}% untuk ${updatedCount} varian.`,
  );
}

function autoCalculateAddUnitPrices() {
  const conv = Number(addUnitDraft.value.conversion_value) || 0;
  if (conv <= 0) {
    toast.error("Isi rasio konversi terlebih dahulu untuk menghitung otomatis.");
    return;
  }
  for (const row of addUnitDraft.value.variants) {
    row.cost = Math.round(row.base_cost * conv * 100) / 100;
    row.default_price = Math.round(row.base_price * conv * 100) / 100;
  }
  toast.success("HPP dan harga jual dihitung otomatis dari satuan dasar × konversi.");
}

function copyFirstVariantUnitPrices() {
  const first = addUnitDraft.value.variants[0];
  if (!first) return;
  for (const row of addUnitDraft.value.variants.slice(1)) {
    row.cost = first.cost;
    row.default_price = first.default_price;
  }
  toast.success("HPP dan harga jual disamakan dari varian pertama.");
}

async function submitNewProductUnit() {
  const target = defaultVariant.value;
  if (!props.managedProduct || !target) return;
  const draft = addUnitDraft.value;
  if (draft.unit_id === "" || Number(draft.conversion_value) <= 0) {
    toast.error("Pilih satuan dan isi konversi lebih besar dari nol.");
    return;
  }
  emit("update:errors", {});
  savingNewUnit.value = true;
  try {
    const defaultRow = draft.variants.find((row) => row.variant_id === target.id);
    await productService.addVariantUnit(target.id, {
      unit_id: Number(draft.unit_id),
      conversion_value: Number(draft.conversion_value),
      barcode: defaultRow?.barcode.trim() || undefined,
      cost: Number(defaultRow?.cost || 0),
      default_price: Number(defaultRow?.default_price || 0),
      variant_prices: draft.variants.map((row) => ({
        variant_id: row.variant_id,
        cost: Number(row.cost || 0),
        default_price: Number(row.default_price || 0),
        barcode: row.barcode.trim() || null,
      })),
    });

    addUnitDialogOpen.value = false;
    emit("refreshProduct");
    toast.success(
      props.activeVariants.length > 1
        ? `Satuan konversi berhasil ditambahkan ke ${props.activeVariants.length} varian.`
        : "Satuan konversi berhasil ditambahkan.",
    );
  } catch (error) {
    const normalized = normalizeError(error);
    if (normalized.status === 422) {
      emit("update:errors", normalized.errors);
      const firstErr = Object.values(normalized.errors)[0];
      if (firstErr) toast.error(firstErr);
    } else {
      toast.error(normalized.message);
    }
  } finally {
    savingNewUnit.value = false;
  }
}

async function updateSavedVariantUnit(
  _variant: ProductVariant,
  unit: ProductVariant["units"][number],
) {
  savingUnitId.value = unit.id;
  try {
    await productService.updateVariantUnit(unit.id, {
      conversion_value: Number(unit.conversion_value),
      barcode: unit.barcode?.trim() || null,
      cost: Number(unit.cost || 0),
      default_price: Number(unit.default_price || 0),
    });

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

function deleteSavedVariantUnit(unitId: number, unitLabel = "satuan ini") {
  pendingConfirmAction.value = {
    kind: "deleteUnit",
    id: unitId,
    label: unitLabel,
  };
  confirmActionDialogOpen.value = true;
}

async function executeConfirmedAction() {
  const action = pendingConfirmAction.value;
  if (!action) return;

  if (action.kind === "deleteUnit") {
    savingUnitId.value = action.id;
    try {
      await productService.deleteVariantUnit(action.id);
      confirmActionDialogOpen.value = false;
      pendingConfirmAction.value = null;
      emit("refreshProduct");
      toast.success("Satuan tambahan berhasil dihapus.");
    } catch (error) {
      toast.error(normalizeError(error).message);
    } finally {
      savingUnitId.value = null;
    }
    return;
  }

  if (!props.managedProduct) return;
  variantStatusBusy.value = true;
  try {
    await productService.deactivateVariant(props.managedProduct.id, action.id);
    confirmActionDialogOpen.value = false;
    pendingConfirmAction.value = null;
    emit("refreshProduct");
    toast.success("Varian berhasil dinonaktifkan.");
  } catch (error) {
    toast.error(normalizeError(error).message);
  } finally {
    variantStatusBusy.value = false;
  }
}

async function submitNewVariant() {
  if (!props.managedProduct) return;
  emit("update:errors", {});
  addingVariant.value = true;
  try {
    const updated = await productService.addVariant(
      props.managedProduct.id,
      toVariantPayload(newVariantDraft.value, 1),
    );
    resetNewVariantDraft();
    emit("productUpdated", updated);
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

function startEditingVariant(variant: ProductVariant) {
  emit("update:errors", {});
  editingVariantId.value = variant.id;
  editVariantSku.value = variant.sku;
  editVariantName.value = variant.name ?? "";
}

function cancelEditingVariant() {
  emit("update:errors", {});
  editingVariantId.value = null;
  editVariantSku.value = "";
  editVariantName.value = "";
}

function handleVariantIdentityKeydown(
  event: KeyboardEvent,
  variant: ProductVariant,
) {
  if (event.key === "Enter") {
    event.preventDefault();
    void saveVariantIdentity(variant);
  } else if (event.key === "Escape") {
    event.preventDefault();
    cancelEditingVariant();
  }
}

async function saveVariantIdentity(variant: ProductVariant) {
  if (!props.managedProduct) return;
  const trimmedSku = editVariantSku.value.trim();
  if (!trimmedSku) {
    toast.error("SKU varian tidak boleh kosong.");
    return;
  }
  savingVariantId.value = variant.id;
  emit("update:errors", {});
  try {
    const updated = await productService.updateVariant(
      props.managedProduct.id,
      variant.id,
      {
        sku: trimmedSku,
        name: editVariantName.value.trim() || null,
      },
    );
    cancelEditingVariant();
    emit("productUpdated", updated);
    toast.success("SKU dan nama varian berhasil diperbarui.");
  } catch (error) {
    const normalized = normalizeError(error);
    if (normalized.status === 422) emit("update:errors", normalized.errors);
    else toast.error(normalized.message);
  } finally {
    savingVariantId.value = null;
  }
}

function deactivateVariant(variantId: number, label = "varian ini") {
  if (!props.managedProduct) return;
  pendingConfirmAction.value = {
    kind: "deactivateVariant",
    id: variantId,
    label,
  };
  confirmActionDialogOpen.value = true;
}

async function reactivateVariant(variantId: number) {
  if (!props.managedProduct) return;
  variantStatusBusy.value = true;
  try {
    const updated = await productService.setVariantActive(
      props.managedProduct.id,
      variantId,
      true,
    );
    emit("productUpdated", updated);
    toast.success("Varian berhasil diaktifkan kembali.");
  } catch (error) {
    toast.error(normalizeError(error).message);
  } finally {
    variantStatusBusy.value = false;
  }
}
</script>

<template>
  <div class="min-w-0 space-y-6">
    <div
      v-if="loadingUnits"
      class="flex items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground"
    >
      <Spinner class="size-3.5" /> Memuat daftar satuan…
    </div>

    <template v-if="!isEdit">
      <section class="space-y-4 rounded-2xl border border-border/75 bg-card p-5 shadow-2xs sm:p-6">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0 flex-1">
            <h3 class="flex items-center gap-2 text-base font-semibold leading-snug tracking-tight text-foreground">
              <HugeiconsIcon :icon="Layers01Icon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
              Varian dan Satuan
            </h3>
            <p class="mt-1 text-sm leading-relaxed text-muted-foreground">
              Atur satuan dasar bersama, rasio konversi, serta SKU dan harga masing-masing varian.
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

        <section
          v-if="sharedUnitDraft"
          class="space-y-4 rounded-lg border border-primary/20 bg-primary/[0.03] p-4"
        >
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="flex gap-3">
              <div class="rounded-md bg-primary/10 p-2 text-primary">
                <HugeiconsIcon :icon="RulerIcon" class="size-5" aria-hidden="true" />
              </div>
              <div>
                <h4 class="flex items-center gap-2 text-sm font-semibold leading-snug text-foreground">
                  Satuan dan Konversi Produk
                  <span
                    class="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary"
                  >
                    {{ form.variants.length }} varian
                  </span>
                </h4>
                <p class="mt-0.5 text-xs leading-relaxed text-muted-foreground">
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
            <HugeiconsIcon :icon="CubeIcon" class="mt-0.5 size-4 shrink-0 text-blue-600" aria-hidden="true" />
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
              <FieldLabel required>Satuan Dasar Bersama</FieldLabel>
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
              <FieldError v-if="messageFor('variants.0.base_unit_id')">
                {{ messageFor("variants.0.base_unit_id") }}
              </FieldError>
            </Field>
            <div class="space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p class="flex items-center gap-2 text-sm font-semibold leading-snug text-foreground">
                    <HugeiconsIcon :icon="RulerIcon" class="size-4 shrink-0 text-primary" aria-hidden="true" />Satuan Tambahan Bersama
                  </p>
                  <p class="mt-0.5 text-xs leading-relaxed text-muted-foreground">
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
                class="grid grid-cols-1 gap-3.5 rounded-xl border border-border/75 bg-card p-3.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_auto] sm:items-end"
              >
                <Field
                  :data-invalid="!!messageFor(`variants.0.additional_units.${extraIndex}.unit_id`)"
                  class="min-w-0"
                >
                  <FieldLabel required>Satuan Tambahan</FieldLabel>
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
                  <FieldError v-if="messageFor(`variants.0.additional_units.${extraIndex}.unit_id`)">
                    {{ messageFor(`variants.0.additional_units.${extraIndex}.unit_id`) }}
                  </FieldError>
                </Field>
                <Field
                  :data-invalid="!!messageFor(`variants.0.additional_units.${extraIndex}.conversion_value`)"
                  class="min-w-0"
                >
                  <FieldLabel required>Konversi ke Satuan Dasar</FieldLabel>
                  <div class="flex items-center gap-2">
                    <span class="shrink-0 text-sm">
                      1
                      {{
                        units.find((unit) => unit.id === extra.unit_id)?.code ||
                        "satuan"
                      }}
                      =
                    </span>
                    <NumberField
                      class="min-w-0 flex-1"
                      :model-value="extra.conversion_value === '' ? undefined : Number(extra.conversion_value)"
                      :min="0"
                      :step="1"
                      :format-options="{ maximumFractionDigits: 4 }"
                      locale="id-ID"
                      @update:model-value="
                        (val) => {
                          extra.conversion_value =
                            val === undefined || Number.isNaN(val) ? '' : val;
                          syncSharedUnitDefinitions();
                        }
                      "
                    >
                      <NumberFieldContent class="bg-card">
                        <NumberFieldDecrement />
                        <NumberFieldInput placeholder="12" class="tabular-nums" />
                        <NumberFieldIncrement />
                      </NumberFieldContent>
                    </NumberField>
                    <span class="shrink-0 text-sm">
                      {{
                        units.find(
                          (unit) => unit.id === sharedUnitDraft.base_unit_id,
                        )?.code || "dasar"
                      }}
                    </span>
                  </div>
                  <FieldError v-if="messageFor(`variants.0.additional_units.${extraIndex}.conversion_value`)">
                    {{ messageFor(`variants.0.additional_units.${extraIndex}.conversion_value`) }}
                  </FieldError>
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
              <FieldError v-if="messageFor('variants.0.additional_units')">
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
              <h4 class="flex items-center gap-2 text-sm font-semibold leading-snug text-foreground">
                <HugeiconsIcon :icon="Tag01Icon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
                Varian {{ index + 1 }}
                <span v-if="index === 0" class="text-xs font-normal text-muted-foreground">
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
                <FieldLabel required>Kode SKU</FieldLabel>
                <Input
                  v-model="variant.sku"
                  required
                  placeholder="SKU varian"
                />
                <FieldError v-if="messageFor(`variants.${index}.sku`)">
                  {{ messageFor(`variants.${index}.sku`) }}
                </FieldError>
              </Field>
              <Field>
                <FieldLabel optional>Nama / Opsi Varian</FieldLabel>
                <Input v-model="variant.name" placeholder="Contoh: 250 gram" />
              </Field>
              <Field :data-invalid="!!variantBarcodeError(index)">
                <FieldLabel optional>Barcode</FieldLabel>
                <Input
                  v-model="variant.barcode"
                  :aria-invalid="!!variantBarcodeError(index)"
                />
                <FieldError v-if="variantBarcodeError(index)">
                  {{ variantBarcodeError(index) }}
                </FieldError>
              </Field>
              <Field>
                <FieldLabel>Harga Modal (HPP)</FieldLabel>
                <MoneyInput v-model="variant.cost" />
              </Field>
              <Field>
                <div class="flex items-center justify-between gap-2">
                  <FieldLabel>Harga Jual Dasar</FieldLabel>
                  <PriceMarginPopover
                    :cost="variant.cost"
                    @apply="variant.default_price = $event"
                  />
                </div>
                <MoneyInput v-model="variant.default_price" />
              </Field>
            </div>

            <div
              v-if="variant.additional_units.length"
              class="space-y-3 rounded-xl border border-border/75 bg-card p-3.5"
            >
              <div>
                <p class="flex items-center gap-2 text-sm font-semibold leading-snug text-foreground">
                  <HugeiconsIcon :icon="DollarCircleIcon" class="size-4 shrink-0 text-primary" aria-hidden="true" />Harga dan Barcode Satuan Tambahan
                </p>
                <p class="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  Nilai ini khusus untuk varian {{ index + 1 }}. Rasio konversi
                  mengikuti definisi produk di atas.
                </p>
              </div>
              <div
                v-for="(extra, extraIndex) in variant.additional_units"
                :key="extraIndex"
                class="grid gap-3 rounded-md bg-muted/30 p-3 sm:grid-cols-2"
              >
                <div class="flex items-center gap-2 text-sm font-medium sm:col-span-2">
                  <HugeiconsIcon :icon="RulerIcon" class="size-4 text-muted-foreground" aria-hidden="true" />
                  {{ units.find((unit) => unit.id === extra.unit_id)?.name }} ·
                  1
                  {{ units.find((unit) => unit.id === extra.unit_id)?.code }} =
                  {{ extra.conversion_value }}
                  {{
                    units.find((unit) => unit.id === variant.base_unit_id)?.code
                  }}
                </div>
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
                <Field
                  :data-invalid="
                    !!additionalUnitBarcodeError(index, extraIndex)
                  "
                >
                  <FieldLabel optional>Barcode</FieldLabel>
                  <Input
                    v-model="extra.barcode"
                    :aria-invalid="
                      !!additionalUnitBarcodeError(index, extraIndex)
                    "
                  />
                  <FieldError v-if="additionalUnitBarcodeError(index, extraIndex)">
                    {{ additionalUnitBarcodeError(index, extraIndex) }}
                  </FieldError>
                </Field>
              </div>
            </div>

            <div class="space-y-2 rounded-xl border border-border/75 bg-card p-3.5">
              <div class="flex items-center justify-between">
                <div>
                  <p class="flex items-center gap-2 text-sm font-semibold leading-snug text-foreground">
                    <HugeiconsIcon :icon="Image01Icon" class="size-4 shrink-0 text-primary" aria-hidden="true" />Gambar Varian
                  </p>
                  <p class="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    Opsional, maksimal 5 gambar per varian.
                  </p>
                </div>
                <label
                  class="relative inline-flex cursor-pointer items-center overflow-hidden rounded-md border px-3 py-1.5 text-sm hover:bg-muted"
                >
                  Tambah gambar
                  <input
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
          <FieldError v-if="messageFor('variants')">
            {{ messageFor("variants") }}
          </FieldError>
      </section>
    </template>

    <template v-else>
      <!-- SATUAN & KONVERSI PRODUK TERPUSAT (Product-Level, Edit Mode) -->
      <section
        v-if="isEdit && defaultVariant"
        class="space-y-4 rounded-2xl border border-border/75 bg-card p-5 shadow-2xs sm:p-6"
      >
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0 flex-1">
            <h3 class="flex flex-wrap items-center gap-2 text-base font-semibold leading-snug tracking-tight text-foreground">
              <HugeiconsIcon :icon="RulerIcon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
              Satuan &amp; Konversi Produk
              <Badge
                v-if="activeVariants.length > 1"
                variant="secondary"
                class="h-5 px-2 text-[11px] font-medium tabular-nums"
              >
                Berlaku untuk {{ activeVariants.length }} varian
              </Badge>
            </h3>
            <p class="mt-1 text-sm leading-relaxed text-muted-foreground">
              Atur satuan dasar dan rasio konversi sekali di sini — otomatis diterapkan ke seluruh varian. Harga dan barcode tetap diatur per varian.
            </p>
          </div>
          <Button
            v-if="
              form.type !== 'service' &&
              can('product.create') &&
              availableAdditionalUnits.length > 0
            "
            type="button"
            size="sm"
            variant="outline"
            @click="openAddUnitDialog"
          >
            <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" aria-hidden="true" />
            Tambah Satuan
          </Button>
        </div>

        <div class="divide-y divide-border/60 rounded-xl border border-border/75 bg-muted/20">
          <div
            v-for="productUnit in defaultVariant.units"
            :key="productUnit.id"
            class="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
          >
            <div class="flex min-w-0 items-center gap-2.5">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="truncate text-sm font-medium text-foreground">
                    {{ productUnit.unit.name }}
                    <span class="font-normal text-muted-foreground">
                      ({{ productUnit.unit.code }})
                    </span>
                  </span>
                  <Badge
                    v-if="productUnit.is_base"
                    variant="secondary"
                    class="h-5 px-1.5 text-[10px] font-medium"
                  >
                    Satuan Dasar
                  </Badge>
                </div>
              </div>
            </div>

            <div
              v-if="productUnit.is_base"
              class="text-xs font-medium text-muted-foreground tabular-nums"
            >
              1 {{ productUnit.unit.code }} = 1 {{ productUnit.unit.code }}
            </div>

            <div v-else class="flex flex-wrap items-center gap-2">
              <div class="flex items-center gap-1.5">
                <span class="shrink-0 text-xs text-muted-foreground">
                  1 {{ productUnit.unit.code }} =
                </span>
                <NumberField
                  class="w-28 shrink-0"
                  :model-value="Number(productUnit.conversion_value) || undefined"
                  :min="0"
                  :step="1"
                  :format-options="{ maximumFractionDigits: 4 }"
                  locale="id-ID"
                  :disabled="!can('product.update') || savingUnitId === productUnit.id"
                  @update:model-value="
                    (val) => {
                      productUnit.conversion_value =
                        val === undefined || Number.isNaN(val) ? 0 : val;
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
                  {{ baseUnitCode(defaultVariant) }}
                </span>
              </div>

              <Button
                v-if="can('product.update') && isConversionDirty(productUnit)"
                type="button"
                size="sm"
                :disabled="
                  savingUnitId === productUnit.id ||
                  Number(productUnit.conversion_value) <= 0
                "
                @click="updateSavedVariantUnit(defaultVariant, productUnit)"
              >
                <Spinner v-if="savingUnitId === productUnit.id" data-icon="inline-start" />
                Simpan Rasio
              </Button>

              <Button
                v-if="can('product.delete')"
                type="button"
                size="icon-sm"
                variant="ghost"
                class="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                :aria-label="`Hapus satuan ${productUnit.unit.name}`"
                :disabled="savingUnitId === productUnit.id"
                @click="
                  deleteSavedVariantUnit(
                    productUnit.id,
                    `${productUnit.unit.name} (${productUnit.unit.code})`,
                  )
                "
              >
                <HugeiconsIcon :icon="Delete02Icon" class="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>

        <p
          v-if="defaultVariant.units.length <= 1 && form.type !== 'service'"
          class="text-xs text-muted-foreground"
        >
          Belum ada satuan tambahan. Klik <strong class="font-medium text-foreground">Tambah Satuan</strong> jika produk dijual atau dibeli dalam kemasan lain (mis. Lusin, Dus, Karton).
        </p>
      </section>

      <section
        v-if="isEdit && activeVariants.length"
        class="space-y-4 rounded-2xl border border-border/75 bg-card p-5 shadow-2xs sm:p-6"
      >
        <div>
          <h3 class="flex items-center gap-2 text-base font-semibold leading-snug tracking-tight text-foreground">
            <HugeiconsIcon :icon="Layers01Icon" class="size-4 shrink-0 text-primary" aria-hidden="true" />Varian Tersimpan
          </h3>
          <p class="mt-1 text-sm leading-relaxed text-muted-foreground">
            Varian yang dinonaktifkan tidak dapat dipilih untuk transaksi baru.
          </p>
        </div>

        <div
          v-for="variant in activeVariants"
          :key="variant.id"
          class="space-y-3 rounded-xl border border-border/70 bg-muted/25 p-4"
        >
          <div class="flex flex-wrap items-start justify-between gap-2">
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
                {{ form.type === "raw_material" || form.type === "semi_finished" ? "HPP dasar" : "Harga dasar" }}
                {{
                  formatRupiah(
                    form.type === "raw_material" || form.type === "semi_finished"
                      ? variant.units.find((item) => item.is_base)?.cost
                      : variant.units.find((item) => item.is_base)?.default_price,
                  )
                }}
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <Button
                v-if="can('product.update') && editingVariantId !== variant.id"
                type="button"
                size="sm"
                variant="outline"
                @click="startEditingVariant(variant)"
              >
                <HugeiconsIcon :icon="PencilEdit01Icon" data-icon="inline-start" aria-hidden="true" />
                Ubah SKU / Nama
              </Button>
              <Button
                v-if="activeVariants.length > 1 && can('product.delete')"
                type="button"
                size="sm"
                variant="outline"
                :disabled="variantStatusBusy"
                @click="deactivateVariant(variant.id, variant.name ? `${variant.sku} · ${variant.name}` : variant.sku)"
              >
                Nonaktifkan varian
              </Button>
            </div>
          </div>

          <!-- Inline Edit SKU & Nama Varian -->
          <div
            v-if="editingVariantId === variant.id"
            class="space-y-3.5 rounded-xl border border-primary/30 bg-card p-4 shadow-2xs"
          >
            <div>
              <p class="text-sm font-semibold leading-snug text-foreground">
                Ubah Identitas Varian
              </p>
              <p class="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                Perbarui kode SKU atau label opsi varian. Perubahan langsung tersimpan.
              </p>
            </div>
            <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Field :data-invalid="!!messageFor('sku')" class="min-w-0">
                <FieldLabel :for="`edit-variant-sku-${variant.id}`" required>
                  SKU Varian
                </FieldLabel>
                <Input
                  :id="`edit-variant-sku-${variant.id}`"
                  v-model="editVariantSku"
                  placeholder="Contoh: KOP-ARN-250"
                  :aria-invalid="!!messageFor('sku')"
                  @keydown="handleVariantIdentityKeydown($event, variant)"
                />
                <FieldError v-if="messageFor('sku')">
                  {{ messageFor("sku") }}
                </FieldError>
              </Field>
              <Field :data-invalid="!!messageFor('name')" class="min-w-0">
                <FieldLabel :for="`edit-variant-name-${variant.id}`" optional>
                  Nama / Opsi Varian
                </FieldLabel>
                <Input
                  :id="`edit-variant-name-${variant.id}`"
                  v-model="editVariantName"
                  placeholder="Contoh: 500 gram, Pedas, Large"
                  :aria-invalid="!!messageFor('name')"
                  @keydown="handleVariantIdentityKeydown($event, variant)"
                />
                <FieldError v-if="messageFor('name')">
                  {{ messageFor("name") }}
                </FieldError>
              </Field>
            </div>
            <div class="flex items-center justify-end gap-2 border-t border-border/60 pt-3">
              <Button
                type="button"
                size="sm"
                variant="outline"
                :disabled="savingVariantId === variant.id"
                @click="cancelEditingVariant"
              >
                Batal
              </Button>
              <Button
                type="button"
                size="sm"
                :disabled="savingVariantId === variant.id || !editVariantSku.trim()"
                @click="saveVariantIdentity(variant)"
              >
                <Spinner v-if="savingVariantId === variant.id" data-icon="inline-start" />
                Simpan Perubahan
              </Button>
            </div>
          </div>

          <div class="space-y-3 rounded-xl border border-border/80 bg-card p-3.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="flex items-center gap-2 text-sm font-semibold leading-snug text-foreground">
                <HugeiconsIcon :icon="DollarCircleIcon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
                Harga &amp; Barcode per Satuan
              </p>
              <span class="text-xs text-muted-foreground tabular-nums">
                {{ variant.units.length }} satuan
              </span>
            </div>

            <div
              v-for="variantUnit in variant.units"
              :key="variantUnit.id"
              class="flex flex-col gap-3 rounded-xl border border-border/60 bg-muted/30 p-3.5"
            >
              <div class="flex flex-wrap items-center justify-between gap-2.5">
                <div class="flex min-w-0 flex-wrap items-center gap-2">
                  <p class="truncate text-sm font-medium text-foreground">
                    {{ variantUnit.unit.name }}
                    <span class="font-normal text-muted-foreground">
                      ({{ variantUnit.unit.code }})
                    </span>
                  </p>
                  <Badge
                    v-if="variantUnit.is_base"
                    variant="secondary"
                    class="h-5 px-1.5 text-[10px] font-medium"
                  >
                    Dasar
                  </Badge>
                  <Badge
                    v-else
                    variant="outline"
                    class="h-5 bg-card px-1.5 text-[10px] font-medium text-muted-foreground tabular-nums"
                  >
                    1 {{ variantUnit.unit.code }} = {{ formatConversion(variantUnit.conversion_value) }} {{ baseUnitCode(variant) }}
                  </Badge>
                  <Badge
                    v-if="
                      !variantUnit.is_base &&
                      Number(variantUnit.default_price) <= 0 &&
                      form.type !== 'raw_material' &&
                      form.type !== 'semi_finished'
                    "
                    variant="outline"
                    class="h-5 border-amber-200/80 bg-amber-50 px-1.5 text-[10px] font-medium text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-400"
                  >
                    Harga belum diatur
                  </Badge>
                </div>

                <Button
                  v-if="variantUnit.is_base && largestAdditionalUnit(variant) && can('product.update')"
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

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Field class="min-w-0">
                  <FieldLabel>Harga Modal (HPP)</FieldLabel>
                  <MoneyInput
                    :model-value="variantUnit.cost"
                    allow-decimal
                    class="bg-card"
                    :disabled="!can('product.update') || savingUnitId === variantUnit.id"
                    @update:model-value="
                      (val) => {
                        variantUnit.cost = val === '' ? 0 : val;
                      }
                    "
                  />
                </Field>
                <Field class="min-w-0">
                  <div class="flex items-center justify-between gap-2">
                    <FieldLabel>Harga Jual</FieldLabel>
                    <PriceMarginPopover
                      v-if="can('product.update')"
                      :cost="variantUnit.cost"
                      :disabled="savingUnitId === variantUnit.id"
                      @apply="variantUnit.default_price = $event"
                    />
                  </div>
                  <MoneyInput
                    :model-value="variantUnit.default_price"
                    class="bg-card"
                    :disabled="!can('product.update') || savingUnitId === variantUnit.id"
                    @update:model-value="
                      (val) => {
                        variantUnit.default_price = val === '' ? 0 : val;
                      }
                    "
                  />
                </Field>
                <Field class="min-w-0">
                  <FieldLabel optional>Barcode</FieldLabel>
                  <Input
                    :model-value="variantUnit.barcode ?? ''"
                    placeholder="Scan atau ketik barcode"
                    class="bg-card"
                    :disabled="!can('product.update') || savingUnitId === variantUnit.id"
                    @update:model-value="
                      (val) => {
                        variantUnit.barcode = String(val);
                      }
                    "
                  />
                </Field>
              </div>

              <div
                v-if="can('product.update')"
                class="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-2.5"
              >
                <div class="min-w-0">
                  <template
                    v-if="
                      form.type !== 'raw_material' &&
                      form.type !== 'semi_finished' &&
                      computeProfitSummary(variantUnit.cost, variantUnit.default_price)
                    "
                  >
                    <span
                      v-for="summary in [computeProfitSummary(variantUnit.cost, variantUnit.default_price)!]"
                      :key="variantUnit.id"
                      class="inline-flex items-center gap-1.5 text-xs tabular-nums"
                      :class="
                        summary.isNegative
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      "
                    >
                      <span>Profit {{ formatRupiah(summary.profit) }}</span>
                      <span class="text-muted-foreground">·</span>
                      <span class="font-medium">Margin {{ summary.marginPercent.toFixed(1) }}%</span>
                    </span>
                  </template>
                </div>
                <Button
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
              class="relative flex size-16 cursor-pointer items-center justify-center overflow-hidden rounded-md border border-dashed text-xl text-muted-foreground hover:bg-background"
              :aria-label="`Tambah gambar untuk ${variant.sku}`"
            >
              +
              <input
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
          <h3 class="flex items-center gap-2 text-base font-semibold leading-snug tracking-tight text-foreground">
            <HugeiconsIcon :icon="Layers01Icon" class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />Varian Nonaktif
          </h3>
          <p class="mt-1 text-sm leading-relaxed text-muted-foreground">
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
        v-if="isEdit && form.type !== 'service' && can('product.create')"
        class="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-dashed border-border/75 bg-card p-5 shadow-2xs sm:p-6"
      >
        <div class="space-y-1">
          <h3 class="flex items-center gap-2 text-base font-semibold leading-snug tracking-tight text-foreground">
            <HugeiconsIcon :icon="Tag01Icon" class="size-4 shrink-0 text-primary" aria-hidden="true" />Tambah Varian
          </h3>
          <p class="mt-1 text-sm leading-relaxed text-muted-foreground">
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
          class="flex max-h-[88vh] w-[calc(100vw-2rem)] min-w-0 flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl"
        >
          <DialogHeader class="shrink-0 border-b bg-muted/20 px-6 py-4 pr-10">
            <DialogTitle class="flex items-center gap-2 text-base font-semibold leading-snug tracking-tight text-foreground">
              <HugeiconsIcon :icon="Tag01Icon" class="size-4 shrink-0 text-primary" aria-hidden="true" />Tambah Varian
            </DialogTitle>
            <DialogDescription class="text-sm leading-relaxed text-muted-foreground">
              Tambahkan SKU, barcode, HPP, dan harga awal. Satuan dasar dan
              konversi mengikuti produk.
            </DialogDescription>
          </DialogHeader>
          <div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">
          <div class="grid min-w-0 gap-3.5 sm:grid-cols-2">
            <Field :data-invalid="!!messageFor('sku')">
              <FieldLabel required>SKU Varian</FieldLabel>
              <Input
                v-model="newVariantDraft.sku"
                :aria-invalid="!!messageFor('sku')"
                placeholder="SKU varian"
              />
              <FieldError v-if="messageFor('sku')">
                {{ messageFor("sku") }}
              </FieldError>
            </Field>
            <Field>
              <FieldLabel optional>Nama / Opsi Varian</FieldLabel>
              <Input
                v-model="newVariantDraft.name"
                placeholder="Contoh: 500 gram"
              />
            </Field>
            <Field :data-invalid="!!messageFor('base_unit_id')">
              <FieldLabel>Satuan Dasar Bersama</FieldLabel>
              <div class="flex h-8 items-center text-sm text-muted-foreground">
                {{
                  managedProduct?.units?.find((unit) => unit.is_base)?.unit
                    .name || "Belum dikonfigurasi"
                }}
                (bersama untuk semua varian)
              </div>
              <FieldError v-if="messageFor('base_unit_id')">
                {{ messageFor("base_unit_id") }}
              </FieldError>
            </Field>
            <Field
              :data-invalid="
                !!(messageFor('barcode') || messageFor('variants.0.barcode'))
              "
            >
              <FieldLabel optional>Barcode</FieldLabel>
              <Input
                v-model="newVariantDraft.barcode"
                :aria-invalid="
                  !!(messageFor('barcode') || messageFor('variants.0.barcode'))
                "
              />
              <FieldError v-if="messageFor('barcode') || messageFor('variants.0.barcode')">
                {{ messageFor("barcode") || messageFor("variants.0.barcode") }}
              </FieldError>
            </Field>
            <Field>
              <FieldLabel>Harga Modal (HPP)</FieldLabel>
              <MoneyInput v-model="newVariantDraft.cost" />
            </Field>
            <Field>
              <FieldLabel>Harga Jual Dasar</FieldLabel>
              <MoneyInput v-model="newVariantDraft.default_price" />
            </Field>
          </div>

          <div class="min-w-0 space-y-3 rounded-xl border border-border/75 bg-card p-3.5">
            <div class="flex items-center justify-between gap-3">
              <div>
                <p class="flex items-center gap-2 text-sm font-semibold leading-snug text-foreground">
                  <HugeiconsIcon :icon="DollarCircleIcon" class="size-4 shrink-0 text-primary" aria-hidden="true" />Harga dan Barcode Satuan Tambahan
                </p>
                <p class="mt-0.5 text-xs leading-relaxed text-muted-foreground">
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
                <FieldLabel>Harga Jual Satuan</FieldLabel>
                <MoneyInput v-model="extra.default_price" />
              </Field>
              <Field>
                <FieldLabel optional>Barcode</FieldLabel>
                <Input v-model="extra.barcode" />
              </Field>
            </div>
          </div>

          <div class="min-w-0 space-y-2 rounded-md border bg-muted/20 p-3">
            <div class="flex items-center justify-between">
              <div>
                <p class="flex items-center gap-2 text-sm font-semibold leading-snug text-foreground">
                  <HugeiconsIcon :icon="Image01Icon" class="size-4 shrink-0 text-primary" aria-hidden="true" />Gambar Varian
                </p>
                <p class="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  Maksimal 5 gambar, JPG/PNG/WEBP hingga 5 MB.
                </p>
              </div>
              <label
                class="relative inline-flex cursor-pointer items-center overflow-hidden rounded-md border bg-background px-3 py-1.5 text-sm hover:bg-muted"
              >
                Tambah gambar
                <input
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
          </div>

          <div class="flex shrink-0 items-center justify-between gap-3 border-t bg-muted/25 px-6 py-3.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              :disabled="addingVariant"
              @click="addVariantDialogOpen = false"
            >
              Batal
            </Button>
            <Button
              type="button"
              size="sm"
              :disabled="
                addingVariant ||
                !newVariantDraft.sku.trim() ||
                !newVariantDraft.base_unit_id
              "
              @click="submitNewVariant"
            >
              <Spinner v-if="addingVariant" data-icon="inline-start" />{{
                addingVariant ? "Menambahkan…" : "Simpan varian"
              }}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <!-- DIALOG TAMBAH SATUAN PRODUK (Atomic Multi-Variant Matrix) -->
      <Dialog v-model:open="addUnitDialogOpen">
        <DialogContent
          class="flex max-h-[88vh] w-[calc(100vw-2rem)] min-w-0 flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl"
        >
          <DialogHeader class="shrink-0 border-b bg-muted/20 px-6 py-4 pr-10">
            <DialogTitle class="flex items-center gap-2 text-base font-semibold leading-snug tracking-tight text-foreground">
              <HugeiconsIcon :icon="RulerIcon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
              Tambah Satuan Produk
            </DialogTitle>
            <DialogDescription class="text-sm leading-relaxed text-muted-foreground">
              {{
                activeVariants.length > 1
                  ? `Tentukan rasio konversi bersama serta HPP, harga jual, dan barcode untuk seluruh ${activeVariants.length} varian sekaligus.`
                  : "Tentukan satuan tambahan, rasio konversi, HPP, harga jual, dan barcode produk."
              }}
            </DialogDescription>
          </DialogHeader>

          <div class="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-5">
            <!-- Bagian 1: Definisi Satuan Bersama -->
            <div class="space-y-3 rounded-xl border border-primary/20 bg-primary/[0.03] p-4">
              <div>
                <p class="text-sm font-semibold leading-snug text-foreground">
                  1. Definisi Satuan &amp; Konversi
                </p>
                <p class="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  Rasio ini berlaku seragam untuk semua varian produk.
                </p>
              </div>
              <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Field :data-invalid="!!messageFor('unit_id')" class="min-w-0">
                  <FieldLabel required>Satuan Tambahan</FieldLabel>
                  <ComboboxSelect
                    v-model="addUnitDraft.unit_id"
                    :options="availableAdditionalUnits"
                    placeholder="Pilih satuan (Lusin, Dus...)"
                    search-placeholder="Cari satuan..."
                    :aria-invalid="!!messageFor('unit_id')"
                  />
                  <FieldError v-if="messageFor('unit_id')">
                    {{ messageFor("unit_id") }}
                  </FieldError>
                </Field>
                <Field :data-invalid="!!messageFor('conversion_value')" class="min-w-0">
                  <FieldLabel required>Konversi ke Satuan Dasar</FieldLabel>
                  <div class="flex items-center gap-1.5">
                    <span class="shrink-0 text-xs text-muted-foreground">
                      1
                      {{
                        units.find((u) => u.id === Number(addUnitDraft.unit_id))?.code ||
                        "satuan"
                      }}
                      =
                    </span>
                    <NumberField
                      class="min-w-0 flex-1"
                      :model-value="
                        addUnitDraft.conversion_value === ''
                          ? undefined
                          : Number(addUnitDraft.conversion_value)
                      "
                      :min="0"
                      :step="1"
                      :format-options="{ maximumFractionDigits: 4 }"
                      locale="id-ID"
                      @update:model-value="
                        (val) => {
                          addUnitDraft.conversion_value =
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
                    <span class="inline-flex h-8 shrink-0 items-center rounded-lg border border-border/70 bg-card px-2 text-xs font-medium text-muted-foreground">
                      {{ defaultVariant ? baseUnitCode(defaultVariant) : "dasar" }}
                    </span>
                  </div>
                  <FieldError v-if="messageFor('conversion_value')">
                    {{ messageFor("conversion_value") }}
                  </FieldError>
                </Field>
              </div>
            </div>

            <!-- Bagian 2: Harga & Barcode per Varian -->
            <div class="space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p class="text-sm font-semibold leading-snug text-foreground">
                    2. Harga &amp; Barcode {{ addUnitDraft.variants.length > 1 ? "per Varian" : "Satuan" }}
                  </p>
                  <p class="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    Isi langsung agar semua varian siap dipakai tanpa harga Rp 0.
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    :disabled="Number(addUnitDraft.conversion_value) <= 0"
                    @click="autoCalculateAddUnitPrices"
                  >
                    <HugeiconsIcon :icon="SparklesIcon" data-icon="inline-start" aria-hidden="true" />
                    × Konversi
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    :variant="batchCalcOpen ? 'secondary' : 'outline'"
                    @click="batchCalcOpen = !batchCalcOpen"
                  >
                    Dari HPP (Markup / Margin)
                  </Button>
                  <Button
                    v-if="addUnitDraft.variants.length > 1"
                    type="button"
                    size="xs"
                    variant="ghost"
                    @click="copyFirstVariantUnitPrices"
                  >
                    Samakan dari #1
                  </Button>
                </div>
              </div>

              <!-- Panel Kalkulator Markup / Margin Massal -->
              <div
                v-if="batchCalcOpen"
                class="space-y-3 rounded-xl border border-border/80 bg-muted/30 p-3.5"
              >
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="inline-flex rounded-lg border border-border/75 bg-background p-0.5">
                    <button
                      type="button"
                      class="rounded-md px-2.5 py-1 text-xs font-medium transition-all"
                      :class="
                        batchCalcMethod === 'markup'
                          ? 'bg-primary text-primary-foreground shadow-2xs'
                          : 'text-muted-foreground hover:text-foreground'
                      "
                      @click="batchCalcMethod = 'markup'"
                    >
                      Markup (% HPP)
                    </button>
                    <button
                      type="button"
                      class="rounded-md px-2.5 py-1 text-xs font-medium transition-all"
                      :class="
                        batchCalcMethod === 'margin'
                          ? 'bg-primary text-primary-foreground shadow-2xs'
                          : 'text-muted-foreground hover:text-foreground'
                      "
                      @click="batchCalcMethod = 'margin'"
                    >
                      Target Margin (% Jual)
                    </button>
                  </div>
                  <span class="text-[11px] text-muted-foreground">
                    {{
                      batchCalcMethod === "markup"
                        ? "Rumus: HPP × (1 + %)"
                        : "Rumus: HPP ÷ (1 - %)"
                    }}
                  </span>
                </div>

                <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_auto] sm:items-end">
                  <div class="space-y-1">
                    <label class="text-xs font-medium text-foreground">
                      {{ batchCalcMethod === "markup" ? "Markup (%)" : "Target Margin (%)" }}
                    </label>
                    <div class="relative">
                      <Input
                        :model-value="batchCalcPercent === '' ? '' : String(batchCalcPercent)"
                        type="number"
                        min="0"
                        :max="batchCalcMethod === 'margin' ? '99.9' : undefined"
                        step="0.5"
                        placeholder="25"
                        class="h-8 bg-card pr-7 text-xs tabular-nums"
                        @update:model-value="
                          (val) => {
                            batchCalcPercent = val === '' ? '' : Number(val);
                          }
                        "
                      />
                      <span class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                        %
                      </span>
                    </div>
                  </div>
                  <div class="space-y-1">
                    <label class="text-xs font-medium text-foreground">Pembulatan</label>
                    <Select
                      :model-value="String(batchCalcRounding)"
                      @update:model-value="
                        (val) => {
                          batchCalcRounding = Number(val) as RoundingStep;
                        }
                      "
                    >
                      <SelectTrigger class="h-8 bg-card text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem
                          v-for="opt in ROUNDING_STEP_OPTIONS"
                          :key="opt.value"
                          :value="String(opt.value)"
                          class="text-xs"
                        >
                          {{ opt.label }}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    class="h-8"
                    @click="applyBatchMarginOrMarkup"
                  >
                    {{
                      addUnitDraft.variants.length > 1
                        ? "Terapkan ke Semua"
                        : "Terapkan"
                    }}
                  </Button>
                </div>
              </div>

              <div class="space-y-2.5">
                <div
                  v-for="(row, rowIndex) in addUnitDraft.variants"
                  :key="row.variant_id"
                  class="space-y-2.5 rounded-xl border border-border/75 bg-muted/20 p-3.5"
                >
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-2">
                      <span class="text-sm font-semibold text-foreground">
                        {{ row.sku }}<span v-if="row.name" class="font-normal text-muted-foreground"> · {{ row.name }}</span>
                      </span>
                      <Badge
                        v-if="rowIndex === 0 && addUnitDraft.variants.length > 1"
                        variant="secondary"
                        class="h-5 px-1.5 text-[10px] font-medium"
                      >
                        Default
                      </Badge>
                    </div>
                    <span class="text-xs text-muted-foreground tabular-nums">
                      Dasar: HPP {{ formatRupiah(row.base_cost) }} · Jual {{ formatRupiah(row.base_price) }}
                    </span>
                  </div>

                  <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <Field :data-invalid="!!messageFor(`variant_prices.${rowIndex}.cost`)" class="min-w-0">
                      <FieldLabel>Harga Modal (HPP)</FieldLabel>
                      <MoneyInput v-model="row.cost" allow-decimal class="bg-card" />
                      <FieldError v-if="messageFor(`variant_prices.${rowIndex}.cost`)">
                        {{ messageFor(`variant_prices.${rowIndex}.cost`) }}
                      </FieldError>
                    </Field>
                    <Field :data-invalid="!!messageFor(`variant_prices.${rowIndex}.default_price`)" class="min-w-0">
                      <div class="flex items-center justify-between gap-2">
                        <FieldLabel>Harga Jual</FieldLabel>
                        <PriceMarginPopover
                          :cost="row.cost"
                          label="Hitung"
                          @apply="row.default_price = $event"
                        />
                      </div>
                      <MoneyInput v-model="row.default_price" class="bg-card" />
                      <FieldError v-if="messageFor(`variant_prices.${rowIndex}.default_price`)">
                        {{ messageFor(`variant_prices.${rowIndex}.default_price`) }}
                      </FieldError>
                    </Field>
                    <Field :data-invalid="!!messageFor(`variant_prices.${rowIndex}.barcode`)" class="min-w-0">
                      <FieldLabel optional>Barcode</FieldLabel>
                      <Input
                        v-model="row.barcode"
                        placeholder="Scan / ketik barcode"
                        class="bg-card"
                        :aria-invalid="!!messageFor(`variant_prices.${rowIndex}.barcode`)"
                      />
                      <FieldError v-if="messageFor(`variant_prices.${rowIndex}.barcode`)">
                        {{ messageFor(`variant_prices.${rowIndex}.barcode`) }}
                      </FieldError>
                    </Field>
                  </div>
                  <div
                    v-if="computeProfitSummary(row.cost, row.default_price)"
                    class="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] tabular-nums"
                    :class="
                      computeProfitSummary(row.cost, row.default_price)!.isNegative
                        ? 'border-rose-200/80 bg-rose-50/70 text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-400'
                        : 'border-emerald-200/80 bg-emerald-50/70 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-400'
                    "
                  >
                    <span>
                      Profit
                      <strong>{{ formatRupiah(computeProfitSummary(row.cost, row.default_price)!.profit) }}</strong>
                    </span>
                    <span class="font-medium">
                      Margin {{ computeProfitSummary(row.cost, row.default_price)!.marginPercent.toFixed(1) }}%
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="flex shrink-0 items-center justify-between gap-3 border-t bg-muted/25 px-6 py-3.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              :disabled="savingNewUnit"
              @click="addUnitDialogOpen = false"
            >
              Batal
            </Button>
            <Button
              type="button"
              size="sm"
              :disabled="
                savingNewUnit ||
                addUnitDraft.unit_id === '' ||
                Number(addUnitDraft.conversion_value) <= 0
              "
              @click="submitNewProductUnit"
            >
              <Spinner v-if="savingNewUnit" data-icon="inline-start" />
              {{
                savingNewUnit
                  ? "Menyimpan…"
                  : addUnitDraft.variants.length > 1
                    ? `Simpan untuk ${addUnitDraft.variants.length} Varian`
                    : "Simpan Satuan"
              }}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog v-model:open="confirmActionDialogOpen">
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {{
                pendingConfirmAction?.kind === "deleteUnit"
                  ? "Hapus satuan tambahan?"
                  : "Nonaktifkan varian?"
              }}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {{
                pendingConfirmAction?.kind === "deleteUnit"
                  ? activeVariants.length > 1
                    ? `Satuan tambahan ${pendingConfirmAction.label} akan dihapus dari seluruh ${activeVariants.length} varian produk ini. Riwayat stok yang sudah tercatat tetap menggunakan konversi saat transaksi.`
                    : `Satuan tambahan ${pendingConfirmAction.label} akan dihapus dari produk ini. Riwayat stok yang sudah tercatat tetap menggunakan konversi saat transaksi.`
                  : `Varian ${pendingConfirmAction?.label ?? ""} tidak akan dapat dipilih untuk transaksi baru.`
              }}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              :disabled="savingUnitId !== null || variantStatusBusy"
              @click="pendingConfirmAction = null"
            >
              Batal
            </AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              :disabled="savingUnitId !== null || variantStatusBusy"
              @click="executeConfirmedAction"
            >
              <Spinner
                v-if="savingUnitId !== null || variantStatusBusy"
                data-icon="inline-start"
              />
              {{
                pendingConfirmAction?.kind === "deleteUnit"
                  ? "Hapus Satuan"
                  : "Nonaktifkan Varian"
              }}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </template>
  </div>
</template>
