<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { HugeiconsIcon } from "@hugeicons/vue";
import {
  Add01Icon,
  Building03Icon,
  Delete02Icon,
  DollarCircleIcon,
  InformationCircleIcon,
  Layers01Icon,
  LinkSquare01Icon,
  PencilEdit01Icon,
  PercentIcon,
  SparklesIcon,
  Tag01Icon,
} from "@hugeicons/core-free-icons";
import { toast } from "vue-sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import ComboboxSelect from "@/components/ui/combobox/ComboboxSelect.vue";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import MoneyInput from "@/components/ui/input-group/MoneyInput.vue";
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from "@/components/ui/number-field";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCan } from "@/core/composables/useCan";
import type { BranchCombobox } from "@/core/types/branch.types";
import type {
  ProductUnitPrice,
  ProductVariant,
  ProductVariantUnit,
} from "@/core/types/product.types";
import { normalizeError } from "@/lib/errors";
import type { PriceListItem } from "../../composables/useProductFormLookups";
import { productService } from "../../services/product.service";

export interface PricingFormState {
  type: "product" | "raw_material" | "semi_finished" | "service";
  is_taxable: boolean;
  tax_rate: number | "";
}

type RuleKind = "special" | "wholesale";
type PricingMode = "fixed" | "margin" | "follow_center";

interface VariantUnitOption {
  variantId: number;
  variantLabel: string;
  unitId: number;
  unit: ProductVariantUnit;
  label: string;
}

const props = defineProps<{
  form: PricingFormState;
  isEdit: boolean;
  productId: number | null;
  activeVariants: ProductVariant[];
  branches: BranchCombobox[];
  priceLists: PriceListItem[];
  loadingPricing: boolean;
  errors: Record<string, string>;
}>();

const emit = defineEmits<{
  refreshProduct: [];
  priceListCreated: [item: PriceListItem];
  prev: [];
  next: [];
}>();

const router = useRouter();
const { can } = useCan();

const currencyFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 2,
});

// Dialog Add / Edit state
const ruleDialogOpen = ref(false);
const editingPriceId = ref<number | null>(null);
const selectedVariantUnitId = ref<number | "">("");
const ruleKind = ref<RuleKind>("special");
const priceListForRule = ref<number | "">("");
const branchForRule = ref<number | "">("");
const pricingMode = ref<PricingMode>("fixed");
const minQty = ref<number>(1);
const fixedPrice = ref<number | "">("");
const marginPercent = ref<number>(0);
const ruleReason = ref("");
const savingRule = ref(false);
const formError = ref<string | null>(null);

// Inline Quick-Create Price List inside dialog
const showQuickCreatePriceList = ref(false);
const quickPriceListName = ref("");
const creatingPriceList = ref(false);

// Delete confirmation AlertDialog
const deleteDialogOpen = ref(false);
const pendingDelete = ref<{
  variantUnitId: number;
  price: ProductUnitPrice;
  unitLabel: string;
} | null>(null);
const deletingRule = ref(false);

// Computed lookups
const variantUnitOptions = computed<VariantUnitOption[]>(() => {
  const list: VariantUnitOption[] = [];
  for (const variant of props.activeVariants) {
    const variantLabel = variant.name
      ? `${variant.name} (${variant.sku})`
      : variant.sku;
    for (const unit of variant.units) {
      list.push({
        variantId: variant.id,
        variantLabel,
        unitId: unit.id,
        unit,
        label:
          props.activeVariants.length > 1
            ? `${variantLabel} — ${unit.unit.name} (${unit.unit.code})`
            : `${unit.unit.name} (${unit.unit.code})`,
      });
    }
  }
  return list;
});

const selectedVariantUnit = computed<ProductVariantUnit | null>(() => {
  if (selectedVariantUnitId.value === "") return null;
  const id = Number(selectedVariantUnitId.value);
  return variantUnitOptions.value.find((o) => o.unitId === id)?.unit ?? null;
});

const autoMarkupPriceLists = computed(() =>
  props.priceLists.filter(
    (pl) =>
      pl.is_active &&
      pl.default_markup_percent !== null &&
      pl.default_markup_percent !== undefined &&
      Math.abs(Number(pl.default_markup_percent)) > 0.00001,
  ),
);

const totalRulesCount = computed(() =>
  props.activeVariants.reduce(
    (sum, variant) =>
      sum +
      variant.units.reduce(
        (uSum, unit) => uSum + (unit.prices?.length ?? 0),
        0,
      ),
    0,
  ),
);

const selectedPriceListMeta = computed<PriceListItem | null>(() => {
  if (priceListForRule.value === "") return null;
  return (
    props.priceLists.find((p) => p.id === Number(priceListForRule.value)) ??
    null
  );
});

function formatCurrency(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return currencyFormatter.format(0);
  return currencyFormatter.format(Math.round(num));
}

function formatMarkupBadge(markup: number): string {
  const formatted = numberFormatter.format(Math.abs(markup));
  return markup > 0 ? `+${formatted}%` : `-${formatted}%`;
}

/**
 * Kalkulasi harga otomatis daftar harga identik dengan PriceResolverService::formatMarkupPrice()
 */
function computeAutoPrice(
  basePrice: number,
  priceList: PriceListItem,
): number {
  const markup = Number(priceList.default_markup_percent ?? 0);
  const raw = Math.max(0, (basePrice * (100 + markup)) / 100);
  const step = Math.max(0, Number(priceList.rounding_unit ?? 0));
  if (step > 0) {
    const ratio = raw / step;
    let rounded: number;
    if (priceList.rounding_mode === "up") {
      rounded = Math.ceil(ratio - 1e-9) * step;
    } else if (priceList.rounding_mode === "down") {
      rounded = Math.floor(ratio + 1e-9) * step;
    } else {
      rounded = Math.round(ratio) * step;
    }
    return Math.max(0, Math.round(rounded * 100) / 100);
  }
  return Math.round(raw * 100) / 100;
}

function resolveEffectiveUnitPrice(
  unit: ProductVariantUnit,
  rule: Pick<ProductUnitPrice, "pricing_mode" | "price">,
): number {
  if (rule.pricing_mode === "margin") {
    return Math.round(Number(unit.cost) * (1 + Number(rule.price) / 100));
  }
  if (rule.pricing_mode === "follow_center") {
    return Math.round(Number(unit.default_price));
  }
  return Math.round(Number(rule.price));
}

function computeDeltaPercent(
  effectivePrice: number,
  basePrice: number,
): number | null {
  if (!basePrice || basePrice <= 0) return null;
  const pct = ((effectivePrice - basePrice) / basePrice) * 100;
  return Math.round(pct * 10) / 10;
}

function hasManualOverrideForPriceList(
  unit: ProductVariantUnit,
  priceListId: number,
): boolean {
  return (unit.prices ?? []).some(
    (p) =>
      p.price_list_id === priceListId &&
      p.branch_id === null &&
      Number(p.min_qty) <= 1,
  );
}

function getPriceListLabel(priceListId: number | null | undefined): string {
  if (!priceListId) return "Harga Umum";
  return (
    props.priceLists.find((p) => p.id === priceListId)?.name ??
    `Daftar #${priceListId}`
  );
}

function getBranchLabel(branchId: number | null | undefined): string {
  if (!branchId) return "Semua Cabang";
  return (
    props.branches.find((b) => b.id === branchId)?.name ?? `Cabang #${branchId}`
  );
}

function getPricingModeLabel(mode: PricingMode): string {
  if (mode === "margin") return "Margin %";
  if (mode === "follow_center") return "Ikuti Pusat";
  return "Harga Tetap";
}

function sortUnitPrices(prices: ProductUnitPrice[]): ProductUnitPrice[] {
  return [...prices].sort((a, b) => {
    const plA = a.price_list_id ?? 0;
    const plB = b.price_list_id ?? 0;
    if (plA !== plB) return plA - plB;
    const brA = a.branch_id ?? 0;
    const brB = b.branch_id ?? 0;
    if (brA !== brB) return brA - brB;
    return Number(a.min_qty) - Number(b.min_qty);
  });
}

function getSortedUnitPriceRows(variantUnit: ProductVariantUnit) {
  const basePrice = Number(variantUnit.default_price);
  return sortUnitPrices(variantUnit.prices ?? []).map((price) => {
    const effectivePrice = resolveEffectiveUnitPrice(variantUnit, price);
    const deltaPercent = computeDeltaPercent(effectivePrice, basePrice);
    return {
      price,
      effectivePrice,
      deltaPercent,
    };
  });
}

// Live preview inside modal
const selectedAutoPrice = computed<number | null>(() => {
  if (
    !selectedVariantUnit.value ||
    !selectedPriceListMeta.value ||
    !selectedPriceListMeta.value.default_markup_percent
  ) {
    return null;
  }
  return computeAutoPrice(
    Number(selectedVariantUnit.value.default_price),
    selectedPriceListMeta.value,
  );
});

const previewEffectivePrice = computed<number | null>(() => {
  if (!selectedVariantUnit.value) return null;
  if (pricingMode.value === "follow_center") {
    return Math.round(Number(selectedVariantUnit.value.default_price));
  }
  if (pricingMode.value === "margin") {
    const pct = Number(marginPercent.value);
    if (Number.isNaN(pct) || pct < 0) return null;
    return Math.round(Number(selectedVariantUnit.value.cost) * (1 + pct / 100));
  }
  if (fixedPrice.value === "" || Number(fixedPrice.value) < 0) return null;
  return Math.round(Number(fixedPrice.value));
});

const previewDeltaPercent = computed<number | null>(() => {
  if (previewEffectivePrice.value === null || !selectedVariantUnit.value) {
    return null;
  }
  return computeDeltaPercent(
    previewEffectivePrice.value,
    Number(selectedVariantUnit.value.default_price),
  );
});

const previewProfitAmount = computed<number | null>(() => {
  if (previewEffectivePrice.value === null || !selectedVariantUnit.value) {
    return null;
  }
  return previewEffectivePrice.value - Math.round(Number(selectedVariantUnit.value.cost));
});

// Actions
function openCreateDialog(variantUnitId?: number) {
  editingPriceId.value = null;
  formError.value = null;
  showQuickCreatePriceList.value = false;
  quickPriceListName.value = "";
  selectedVariantUnitId.value =
    variantUnitId ?? variantUnitOptions.value[0]?.unitId ?? "";
  ruleKind.value = "special";
  priceListForRule.value = "";
  branchForRule.value = "";
  pricingMode.value = "fixed";
  minQty.value = 1;
  fixedPrice.value = "";
  marginPercent.value = 0;
  ruleReason.value = "";
  ruleDialogOpen.value = true;
}

function openEditDialog(variantUnitId: number, price: ProductUnitPrice) {
  editingPriceId.value = price.id;
  formError.value = null;
  showQuickCreatePriceList.value = false;
  quickPriceListName.value = "";
  selectedVariantUnitId.value = variantUnitId;
  ruleKind.value = Number(price.min_qty) > 1 ? "wholesale" : "special";
  priceListForRule.value = price.price_list_id ?? "";
  branchForRule.value = price.branch_id ?? "";
  pricingMode.value = price.pricing_mode ?? "fixed";
  minQty.value = Number(price.min_qty) || 1;
  if (price.pricing_mode === "margin") {
    marginPercent.value = Number(price.price) || 0;
    fixedPrice.value = "";
  } else if (price.pricing_mode === "fixed") {
    fixedPrice.value = Number(price.price);
    marginPercent.value = 0;
  } else {
    fixedPrice.value = "";
    marginPercent.value = 0;
  }
  ruleReason.value = price.reason ?? "";
  ruleDialogOpen.value = true;
}

function applyAutoPriceToInput() {
  if (selectedAutoPrice.value === null) return;
  pricingMode.value = "fixed";
  fixedPrice.value = Math.round(selectedAutoPrice.value);
}

watch(ruleKind, (kind) => {
  if (kind === "special") {
    minQty.value = 1;
  } else if (minQty.value < 2) {
    minQty.value = 2;
  }
});

async function submitRule() {
  formError.value = null;

  if (selectedVariantUnitId.value === "") {
    formError.value = "Pilih varian dan satuan produk terlebih dahulu.";
    return;
  }

  const effectiveMinQty =
    ruleKind.value === "special" ? 1 : Number(minQty.value);
  if (Number.isNaN(effectiveMinQty) || effectiveMinQty <= 0) {
    formError.value = "Kuantitas minimum harus lebih besar dari 0.";
    return;
  }
  if (ruleKind.value === "wholesale" && effectiveMinQty < 2) {
    formError.value =
      "Harga grosir bertingkat memerlukan kuantitas minimum minimal 2.";
    return;
  }

  let effectivePrice = 0;
  if (pricingMode.value === "fixed") {
    if (fixedPrice.value === "" || Number(fixedPrice.value) < 0) {
      formError.value = "Masukkan nominal harga tetap yang valid (minimal Rp 0).";
      return;
    }
    effectivePrice = Number(fixedPrice.value);
  } else if (pricingMode.value === "margin") {
    if (Number.isNaN(Number(marginPercent.value)) || Number(marginPercent.value) < 0) {
      formError.value = "Masukkan persentase margin yang valid (minimal 0%).";
      return;
    }
    effectivePrice = Number(marginPercent.value);
  } else {
    // follow_center: backend tetap menerima price >= 0, harga aktual mengikuti default_price pusat
    effectivePrice = 0;
  }

  const payload = {
    price_list_id:
      priceListForRule.value === "" ? null : Number(priceListForRule.value),
    branch_id:
      branchForRule.value === "" ? null : Number(branchForRule.value),
    min_qty: effectiveMinQty,
    price: effectivePrice,
    pricing_mode: pricingMode.value,
    reason: ruleReason.value.trim() || undefined,
  };

  savingRule.value = true;
  try {
    const unitId = Number(selectedVariantUnitId.value);
    if (editingPriceId.value !== null) {
      await productService.updateUnitPrice(
        unitId,
        editingPriceId.value,
        payload,
      );
      toast.success("Aturan harga khusus berhasil diperbarui.");
    } else {
      await productService.createUnitPrice(unitId, payload);
      toast.success("Aturan harga khusus berhasil ditambahkan.");
    }
    ruleDialogOpen.value = false;
    emit("refreshProduct");
  } catch (error) {
    const normalized = normalizeError(error);
    formError.value = normalized.message;
    toast.error(normalized.message);
  } finally {
    savingRule.value = false;
  }
}

async function createQuickPriceList() {
  if (!quickPriceListName.value.trim()) {
    toast.error("Nama daftar harga wajib diisi.");
    return;
  }
  creatingPriceList.value = true;
  try {
    const created = await productService.createPriceList({
      name: quickPriceListName.value.trim(),
      is_default: props.priceLists.length === 0,
    });
    emit("priceListCreated", created);
    priceListForRule.value = created.id;
    quickPriceListName.value = "";
    showQuickCreatePriceList.value = false;
    toast.success(`Daftar harga "${created.name}" berhasil dibuat.`);
  } catch (error) {
    toast.error(normalizeError(error).message);
  } finally {
    creatingPriceList.value = false;
  }
}

function askDeleteRule(
  variantUnitId: number,
  price: ProductUnitPrice,
  unitLabel: string,
) {
  pendingDelete.value = { variantUnitId, price, unitLabel };
  deleteDialogOpen.value = true;
}

async function confirmDeleteRule() {
  if (!pendingDelete.value) return;
  deletingRule.value = true;
  try {
    await productService.deleteUnitPrice(
      pendingDelete.value.variantUnitId,
      pendingDelete.value.price.id,
    );
    toast.success("Aturan harga berhasil dihapus.");
    deleteDialogOpen.value = false;
    pendingDelete.value = null;
    emit("refreshProduct");
  } catch (error) {
    toast.error(normalizeError(error).message);
  } finally {
    deletingRule.value = false;
  }
}

function openPriceListsInNewTab() {
  const resolved = router.resolve({ name: "products.price-lists.index" });
  window.open(resolved.href, "_blank", "noopener,noreferrer");
}

watch(
  () => props.productId,
  () => {
    ruleDialogOpen.value = false;
    editingPriceId.value = null;
    formError.value = null;
  },
);
</script>

<template>
  <div class="flex flex-col gap-5">
    <!-- Loading State -->
    <Card v-if="loadingPricing">
      <CardHeader>
        <Skeleton class="h-5 w-48" />
        <Skeleton class="h-4 w-80" />
      </CardHeader>
      <CardContent class="flex flex-col gap-3">
        <Skeleton class="h-20 w-full rounded-xl" />
        <Skeleton class="h-20 w-full rounded-xl" />
      </CardContent>
    </Card>

    <!-- Non-Service Main Content -->
    <template v-else-if="isEdit && activeVariants.length && form.type !== 'service'">
      <!-- Clean Header Overview Card -->
      <Card class="border-border/75 shadow-2xs">
        <CardHeader class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div class="flex items-start gap-3">
            <div class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <HugeiconsIcon :icon="DollarCircleIcon" class="size-5" aria-hidden="true" />
            </div>
            <div class="flex flex-col gap-1">
              <div class="flex flex-wrap items-center gap-2">
                <CardTitle class="text-base font-semibold leading-snug tracking-tight text-foreground">Harga Khusus &amp; Grosir</CardTitle>
                <Badge variant="secondary" class="tabular-nums">
                  {{ totalRulesCount }} aturan aktif
                </Badge>
              </div>
              <CardDescription class="text-sm leading-relaxed text-muted-foreground">
                Atur harga khusus per channel/daftar harga (Member, GoFood, GrabFood), per cabang, atau harga grosir bertingkat sesuai kuantitas beli.
              </CardDescription>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              title="Buka halaman daftar harga di tab browser baru"
              @click="openPriceListsInNewTab"
            >
              Kelola Daftar Harga
              <HugeiconsIcon :icon="LinkSquare01Icon" data-icon="inline-end" aria-hidden="true" />
            </Button>
            <Button
              v-if="can('product.create')"
              type="button"
              size="sm"
              @click="openCreateDialog()"
            >
              <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" aria-hidden="true" />
              Tambah Aturan Harga
            </Button>
          </div>
        </CardHeader>

        <!-- Single Global Auto-Markup Info Strip (Not repeated per variant) -->
        <CardContent v-if="autoMarkupPriceLists.length" class="border-t bg-muted/20 py-2.5">
          <div class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <HugeiconsIcon :icon="SparklesIcon" class="size-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span>Penyesuaian otomatis global aktif:</span>
            <Badge
              v-for="pl in autoMarkupPriceLists"
              :key="pl.id"
              variant="outline"
              class="bg-background font-normal tabular-nums"
            >
              {{ pl.name }} ({{ formatMarkupBadge(Number(pl.default_markup_percent)) }})
            </Badge>
            <span>— berlaku otomatis kecuali Anda menambahkan harga khusus di varian tertentu.</span>
          </div>
        </CardContent>
      </Card>

      <!-- Variant Cards with Inline Rules -->
      <Card
        v-for="variant in activeVariants"
        :key="variant.id"
        class="border-border/75 shadow-2xs"
      >
        <CardHeader class="border-b bg-muted/20 py-3.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <HugeiconsIcon :icon="Tag01Icon" class="size-4 text-primary" aria-hidden="true" />
              <CardTitle class="text-sm font-semibold leading-snug text-foreground">
                {{ variant.name || "Varian Utama" }}
              </CardTitle>
              <Badge variant="outline" class="font-normal tabular-nums">
                SKU {{ variant.sku }}
              </Badge>
            </div>
            <span class="text-xs text-muted-foreground tabular-nums">
              {{ variant.units.length }} satuan aktif
            </span>
          </div>
        </CardHeader>

        <CardContent class="flex flex-col gap-4 pt-4">
          <div
            v-for="(variantUnit, unitIdx) in variant.units"
            :key="variantUnit.id"
            class="flex flex-col gap-3"
          >
            <Separator v-if="unitIdx > 0" />

            <!-- Unit Reference Header -->
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex flex-wrap items-center gap-2.5">
                <Badge variant="secondary" class="text-xs font-semibold">
                  {{ variantUnit.unit.name }} ({{ variantUnit.unit.code }})
                </Badge>
                <div class="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  <span>
                    Harga Dasar:
                    <strong class="font-semibold text-foreground tabular-nums">
                      {{ formatCurrency(variantUnit.default_price) }}
                    </strong>
                  </span>
                  <span class="text-border">•</span>
                  <span>
                    HPP:
                    <strong class="font-medium text-foreground tabular-nums">
                      {{ formatCurrency(variantUnit.cost) }}
                    </strong>
                  </span>
                </div>
              </div>

              <div class="flex items-center gap-2">
                <Popover v-if="autoMarkupPriceLists.length">
                  <PopoverTrigger as-child>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      class="text-xs text-muted-foreground"
                    >
                      <HugeiconsIcon :icon="SparklesIcon" data-icon="inline-start" aria-hidden="true" />
                      Simulasi Otomatis
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="end" class="w-72 p-3">
                    <div class="flex flex-col gap-2">
                      <div class="flex flex-col gap-0.5">
                        <span class="text-xs font-semibold text-foreground">
                          Simulasi Harga Daftar Harga
                        </span>
                        <span class="text-[11px] text-muted-foreground">
                          Hitungan otomatis dari Harga Dasar
                          <strong class="text-foreground tabular-nums">{{
                            formatCurrency(variantUnit.default_price)
                          }}</strong>
                        </span>
                      </div>
                      <Separator />
                      <div class="flex flex-col gap-1.5">
                        <div
                          v-for="pl in autoMarkupPriceLists"
                          :key="pl.id"
                          class="flex items-center justify-between gap-2 text-xs"
                        >
                          <div class="flex items-center gap-1.5 min-w-0">
                            <span class="truncate font-medium text-foreground">
                              {{ pl.name }}
                            </span>
                            <span class="text-muted-foreground tabular-nums">
                              ({{ formatMarkupBadge(Number(pl.default_markup_percent)) }})
                            </span>
                          </div>
                          <div class="flex items-center gap-1.5 shrink-0">
                            <span class="font-semibold text-primary tabular-nums">
                              {{
                                formatCurrency(
                                  computeAutoPrice(
                                    Number(variantUnit.default_price),
                                    pl,
                                  ),
                                )
                              }}
                            </span>
                            <Badge
                              v-if="hasManualOverrideForPriceList(variantUnit, pl.id)"
                              variant="secondary"
                              class="h-4 px-1 text-[10px]"
                            >
                              Override
                            </Badge>
                          </div>
                        </div>
                      </div>
                    </div>
                  </PopoverContent>
                </Popover>

                <Button
                  v-if="can('product.create')"
                  type="button"
                  variant="outline"
                  size="sm"
                  @click="openCreateDialog(variantUnit.id)"
                >
                  <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" aria-hidden="true" />
                  Tambah untuk {{ variantUnit.unit.code }}
                </Button>
              </div>
            </div>

            <!-- Active Custom / Wholesale Rules List -->
            <div
              v-if="variantUnit.prices?.length"
              class="overflow-hidden rounded-xl border border-border/75"
            >
              <div class="hidden grid-cols-12 gap-3 border-b bg-muted/35 px-4 py-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground sm:grid">
                <div class="col-span-3">Daftar Harga / Channel</div>
                <div class="col-span-3">Cabang</div>
                <div class="col-span-2">Tipe &amp; Min. Qty</div>
                <div class="col-span-3 text-right">Harga Efektif</div>
                <div class="col-span-1 text-right">Aksi</div>
              </div>

              <div class="divide-y divide-border/60">
                <div
                  v-for="row in getSortedUnitPriceRows(variantUnit)"
                  :key="row.price.id"
                  class="grid grid-cols-1 items-center gap-2.5 bg-card px-4 py-3 text-sm transition-colors hover:bg-muted/20 sm:grid-cols-12 sm:gap-3"
                >
                  <!-- Price List -->
                  <div class="flex items-center gap-2 sm:col-span-3">
                    <Badge
                      :variant="row.price.price_list_id ? 'default' : 'secondary'"
                      class="font-medium"
                    >
                      {{ getPriceListLabel(row.price.price_list_id) }}
                    </Badge>
                  </div>

                  <!-- Branch -->
                  <div class="flex items-center gap-1.5 text-xs text-muted-foreground sm:col-span-3">
                    <HugeiconsIcon :icon="Building03Icon" class="size-3.5 shrink-0" aria-hidden="true" />
                    <span class="truncate text-foreground">
                      {{ getBranchLabel(row.price.branch_id) }}
                    </span>
                  </div>

                  <!-- Type & Min Qty -->
                  <div class="flex items-center gap-1.5 text-xs sm:col-span-2">
                    <Badge variant="outline" class="font-normal tabular-nums">
                      {{
                        Number(row.price.min_qty) > 1
                          ? `Grosir ≥ ${numberFormatter.format(Number(row.price.min_qty))}`
                          : "Khusus · min. 1"
                      }}
                    </Badge>
                  </div>

                  <!-- Effective Price & Delta -->
                  <div class="flex flex-col items-start gap-0.5 sm:col-span-3 sm:items-end">
                    <div class="flex items-center gap-1.5">
                      <span class="font-semibold text-foreground tabular-nums">
                        {{ formatCurrency(row.effectivePrice) }}
                      </span>
                      <Badge
                        v-if="row.deltaPercent !== null && row.deltaPercent !== 0"
                        variant="outline"
                        class="h-5 px-1.5 text-[10px] font-medium tabular-nums"
                      >
                        {{ formatMarkupBadge(row.deltaPercent) }}
                      </Badge>
                    </div>
                    <span class="text-[11px] text-muted-foreground tabular-nums">
                      {{ getPricingModeLabel(row.price.pricing_mode) }}
                      <template v-if="row.price.pricing_mode === 'margin'">
                        ({{ numberFormatter.format(Number(row.price.price)) }}% dari HPP)
                      </template>
                    </span>
                  </div>

                  <!-- Actions -->
                  <div class="flex items-center justify-end gap-1 sm:col-span-1">
                    <Button
                      v-if="can('product.update')"
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      :aria-label="`Ubah aturan harga ${row.price.id}`"
                      @click="openEditDialog(variantUnit.id, row.price)"
                    >
                      <HugeiconsIcon :icon="PencilEdit01Icon" aria-hidden="true" />
                    </Button>
                    <Button
                      v-if="can('product.delete')"
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      class="text-destructive hover:text-destructive"
                      :aria-label="`Hapus aturan harga ${row.price.id}`"
                      @click="
                        askDeleteRule(
                          variantUnit.id,
                          row.price,
                          `${variantUnit.unit.name} (${variantUnit.unit.code})`,
                        )
                      "
                    >
                      <HugeiconsIcon :icon="Delete02Icon" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Empty Unit State -->
            <div
              v-else
              class="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border/80 bg-muted/15 px-4 py-6 text-center"
            >
              <p class="text-xs font-medium text-foreground">
                Belum ada aturan harga khusus untuk satuan {{ variantUnit.unit.name }}
              </p>
              <p class="text-xs text-muted-foreground">
                Produk ini menggunakan Harga Dasar
                <span class="font-medium text-foreground tabular-nums">{{
                  formatCurrency(variantUnit.default_price)
                }}</span>
                beserta penyesuaian otomatis daftar harga yang aktif.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </template>

    <!-- Service Product Notice -->
    <Alert v-else-if="isEdit && form.type === 'service'" variant="default">
      <HugeiconsIcon :icon="InformationCircleIcon" aria-hidden="true" />
      <AlertTitle>Tidak Berlaku untuk Produk Jasa</AlertTitle>
      <AlertDescription>
        Pengaturan harga khusus channel dan grosir bertingkat hanya berlaku untuk produk fisik.
      </AlertDescription>
    </Alert>

    <!-- Add / Edit Rule Modal (Full-Bleed Scrollable Layout) -->
    <Dialog v-model:open="ruleDialogOpen">
      <DialogContent
        class="flex max-h-[88vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl"
      >
        <DialogHeader class="shrink-0 border-b bg-muted/20 px-6 py-4 pr-10">
          <DialogTitle class="flex items-center gap-2 text-base font-semibold leading-snug tracking-tight text-foreground">
            <HugeiconsIcon :icon="DollarCircleIcon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
            {{
              editingPriceId !== null
                ? "Ubah Aturan Harga Khusus"
                : "Tambah Aturan Harga Khusus"
            }}
          </DialogTitle>
          <DialogDescription class="text-sm leading-relaxed text-muted-foreground">
            Tentukan cakupan channel/cabang, kuantitas minimum, dan harga jual yang diinginkan.
          </DialogDescription>
        </DialogHeader>

        <!-- Scrollable Body -->
        <div class="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-5">
          <!-- Inline Validation Error -->
          <Alert v-if="formError" variant="destructive">
            <HugeiconsIcon :icon="InformationCircleIcon" aria-hidden="true" />
            <AlertTitle>Gagal Menyimpan Aturan</AlertTitle>
            <AlertDescription>{{ formError }}</AlertDescription>
          </Alert>

          <FieldGroup>
            <!-- Target Variant & Unit -->
            <Field :data-disabled="editingPriceId !== null || undefined">
              <FieldLabel required>Varian &amp; Satuan Produk</FieldLabel>
              <ComboboxSelect
                v-model="selectedVariantUnitId"
                :options="
                  variantUnitOptions.map((o) => ({
                    value: o.unitId,
                    label: o.label,
                  }))
                "
                placeholder="Pilih varian & satuan..."
                search-placeholder="Cari satuan..."
                :disabled="editingPriceId !== null"
              />
              <div
                v-if="selectedVariantUnit"
                class="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/25 px-3 py-2 text-xs text-muted-foreground"
              >
                <span>
                  Harga Dasar:
                  <strong class="font-semibold text-foreground tabular-nums">
                    {{ formatCurrency(selectedVariantUnit.default_price) }}
                  </strong>
                </span>
                <span class="text-border">•</span>
                <span>
                  HPP:
                  <strong class="font-medium text-foreground tabular-nums">
                    {{ formatCurrency(selectedVariantUnit.cost) }}
                  </strong>
                </span>
              </div>
            </Field>

            <!-- Rule Kind Selector -->
            <Field>
              <FieldLabel>Jenis Aturan</FieldLabel>
              <Tabs v-model="ruleKind" class="w-full">
                <TabsList class="grid w-full grid-cols-2">
                  <TabsTrigger value="special" class="gap-1.5 text-xs">
                    <HugeiconsIcon :icon="Tag01Icon" class="size-3.5" aria-hidden="true" />
                    Harga Khusus (min. 1)
                  </TabsTrigger>
                  <TabsTrigger value="wholesale" class="gap-1.5 text-xs">
                    <HugeiconsIcon :icon="Layers01Icon" class="size-3.5" aria-hidden="true" />
                    Grosir Bertingkat (min. ≥ 2)
                  </TabsTrigger>
                </TabsList>
              </Tabs>
              <FieldDescription>
                {{
                  ruleKind === "special"
                    ? "Berlaku mulai pembelian 1 satuan untuk channel atau cabang tertentu."
                    : "Otomatis aktif saat pelanggan membeli minimal sejumlah kuantitas grosir."
                }}
              </FieldDescription>
            </Field>

            <!-- Scope: Price List + Branch -->
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field>
                <div class="flex items-center justify-between gap-2">
                  <FieldLabel>Daftar Harga / Channel</FieldLabel>
                  <Button
                    v-if="can('product.create')"
                    type="button"
                    variant="link"
                    size="sm"
                    class="h-auto p-0 text-xs"
                    @click="showQuickCreatePriceList = !showQuickCreatePriceList"
                  >
                    {{ showQuickCreatePriceList ? "Batal" : "+ Daftar baru" }}
                  </Button>
                </div>
                <ComboboxSelect
                  v-model="priceListForRule"
                  :options="[
                    { value: '', label: 'Harga Umum (semua channel)' },
                    ...priceLists.map((list) => ({
                      value: list.id,
                      label: `${list.name}${
                        list.default_markup_percent
                          ? ` (${formatMarkupBadge(Number(list.default_markup_percent))})`
                          : ''
                      }${list.is_default ? ' · Default' : ''}`,
                    })),
                  ]"
                  placeholder="Pilih daftar harga"
                  search-placeholder="Cari daftar harga..."
                />
              </Field>

              <Field>
                <FieldLabel optional>Cabang</FieldLabel>
                <ComboboxSelect
                  v-model="branchForRule"
                  :options="[
                    { value: '', label: 'Semua cabang' },
                    ...branches.map((branch) => ({
                      value: branch.id,
                      label: branch.name,
                    })),
                  ]"
                  placeholder="Semua cabang"
                  search-placeholder="Cari cabang..."
                />
              </Field>
            </div>

            <!-- Optional Inline Quick-Create Price List -->
            <div
              v-if="showQuickCreatePriceList && can('product.create')"
              class="flex flex-col gap-2 rounded-xl border bg-muted/30 p-3 sm:flex-row sm:items-end"
            >
              <Field class="flex-1">
                <FieldLabel required>Nama Daftar Harga Baru</FieldLabel>
                <Input
                  v-model="quickPriceListName"
                  placeholder="Contoh: GoFood, ShopeeFood, Reseller"
                />
              </Field>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                :disabled="creatingPriceList"
                @click="createQuickPriceList"
              >
                <Spinner v-if="creatingPriceList" data-icon="inline-start" />
                Simpan Daftar
              </Button>
            </div>

            <!-- Calm Info Alert for Auto-Markup Price Lists (Replaces confusing amber box) -->
            <Alert
              v-if="
                selectedPriceListMeta?.default_markup_percent &&
                selectedAutoPrice !== null
              "
              variant="info"
            >
              <HugeiconsIcon :icon="InformationCircleIcon" aria-hidden="true" />
              <AlertTitle>
                Info Penyesuaian Otomatis · {{ selectedPriceListMeta.name }} ({{
                  formatMarkupBadge(
                    Number(selectedPriceListMeta.default_markup_percent),
                  )
                }})
              </AlertTitle>
              <AlertDescription class="flex flex-col gap-2">
                <span>
                  Saat ini harga otomatis untuk satuan ini adalah
                  <strong class="font-semibold text-foreground tabular-nums">
                    {{ formatCurrency(selectedAutoPrice) }}
                  </strong>.
                  Menyimpan aturan di sini akan menetapkan harga khusus (override)
                  untuk produk ini saja.
                </span>
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    class="h-7 text-xs"
                    @click="applyAutoPriceToInput"
                  >
                    Gunakan {{ formatCurrency(selectedAutoPrice) }} sebagai awal
                  </Button>
                </div>
              </AlertDescription>
            </Alert>

            <!-- Wholesale Min Qty (NumberField shadcn-vue) -->
            <Field v-if="ruleKind === 'wholesale'">
              <FieldLabel required>Minimum Kuantitas Grosir</FieldLabel>
              <NumberField
                v-model="minQty"
                :min="2"
                :step="1"
              >
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput class="tabular-nums" />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
              <FieldDescription>
                Harga ini berlaku saat pembelian mencapai atau melebihi jumlah tersebut.
              </FieldDescription>
            </Field>

            <!-- Pricing Mode Selector -->
            <Field>
              <FieldLabel>Metode Penentuan Harga</FieldLabel>
              <Tabs v-model="pricingMode" class="w-full">
                <TabsList class="grid w-full grid-cols-3">
                  <TabsTrigger value="fixed" class="gap-1 text-xs">
                    <HugeiconsIcon :icon="DollarCircleIcon" class="size-3.5" aria-hidden="true" />
                    Harga Tetap
                  </TabsTrigger>
                  <TabsTrigger value="margin" class="gap-1 text-xs">
                    <HugeiconsIcon :icon="PercentIcon" class="size-3.5" aria-hidden="true" />
                    Margin (%)
                  </TabsTrigger>
                  <TabsTrigger value="follow_center" class="gap-1 text-xs">
                    <HugeiconsIcon :icon="Building03Icon" class="size-3.5" aria-hidden="true" />
                    Ikuti Pusat
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </Field>

            <!-- Dynamic Price Input based on Pricing Mode -->
            <Field v-if="pricingMode === 'fixed'">
              <FieldLabel required>Harga Jual Khusus</FieldLabel>
              <MoneyInput v-model="fixedPrice" placeholder="0" />
            </Field>

            <Field v-else-if="pricingMode === 'margin'">
              <FieldLabel required>Persentase Margin dari HPP (%)</FieldLabel>
              <NumberField
                v-model="marginPercent"
                :min="0"
                :max="10000"
                :step="1"
              >
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput class="tabular-nums" />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
              <FieldDescription>
                Dihitung otomatis dari HPP satuan ({{
                  formatCurrency(selectedVariantUnit?.cost ?? 0)
                }}).
              </FieldDescription>
            </Field>

            <Alert v-else variant="default">
              <HugeiconsIcon :icon="InformationCircleIcon" aria-hidden="true" />
              <AlertTitle>Mengikuti Harga Pusat</AlertTitle>
              <AlertDescription>
                Harga jual akan selalu mengikuti Harga Dasar pusat ({{
                  formatCurrency(selectedVariantUnit?.default_price ?? 0)
                }}) dan otomatis menyesuaikan jika harga dasar berubah.
              </AlertDescription>
            </Alert>

            <!-- Optional Reason / Notes -->
            <Field>
              <FieldLabel optional>Catatan Internal</FieldLabel>
              <Input
                v-model="ruleReason"
                placeholder="Contoh: Promo khusus member / penyesuaian komisi GoFood"
                maxlength="255"
              />
            </Field>
          </FieldGroup>

          <!-- Live Effective Price Preview Summary -->
          <div
            v-if="selectedVariantUnit && previewEffectivePrice !== null"
            class="flex flex-col gap-2 rounded-xl border bg-muted/30 px-4 py-3"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-medium text-muted-foreground">
                Pratinjau Harga Efektif
              </span>
              <div class="flex items-center gap-2">
                <span class="text-base font-bold text-primary tabular-nums">
                  {{ formatCurrency(previewEffectivePrice) }}
                </span>
                <Badge
                  v-if="previewDeltaPercent !== null && previewDeltaPercent !== 0"
                  variant="secondary"
                  class="text-[11px] tabular-nums"
                >
                  {{ formatMarkupBadge(previewDeltaPercent) }} vs dasar
                </Badge>
              </div>
            </div>
            <div
              v-if="previewProfitAmount !== null"
              class="flex items-center justify-between border-t pt-2 text-xs text-muted-foreground"
            >
              <span>Estimasi Laba Kotor (vs HPP)</span>
              <span
                class="font-medium tabular-nums"
                :class="
                  previewProfitAmount < 0
                    ? 'text-destructive'
                    : 'text-foreground'
                "
              >
                {{ formatCurrency(previewProfitAmount) }}
              </span>
            </div>
          </div>
        </div>

        <!-- Full-Bleed Footer -->
        <div
          class="flex shrink-0 items-center justify-between gap-3 border-t bg-muted/25 px-6 py-3.5"
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            :disabled="savingRule"
            @click="ruleDialogOpen = false"
          >
            Batal
          </Button>
          <Button
            type="button"
            size="sm"
            :disabled="savingRule"
            @click="submitRule"
          >
            <Spinner v-if="savingRule" data-icon="inline-start" />
            {{ editingPriceId !== null ? "Perbarui Aturan" : "Simpan Aturan" }}
          </Button>
        </div>
      </DialogContent>
    </Dialog>

    <!-- Delete Confirmation AlertDialog -->
    <AlertDialog v-model:open="deleteDialogOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus aturan harga khusus?</AlertDialogTitle>
          <AlertDialogDescription>
            Aturan harga
            <strong>{{
              getPriceListLabel(pendingDelete?.price.price_list_id)
            }}</strong>
            ({{ getBranchLabel(pendingDelete?.price.branch_id) }}) untuk satuan
            <strong>{{ pendingDelete?.unitLabel }}</strong> akan dihapus. Produk
            akan kembali menggunakan harga dasar atau penyesuaian otomatis daftar
            harga.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="deletingRule">Batal</AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            :disabled="deletingRule"
            @click="confirmDeleteRule"
          >
            <Spinner v-if="deletingRule" data-icon="inline-start" />
            Hapus Aturan
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
