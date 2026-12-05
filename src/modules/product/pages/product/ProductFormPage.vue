<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import { onBeforeRouteLeave, useRoute, useRouter } from "vue-router";
import {
  ArrowLeft,
  CheckCircle2,
  CircleDollarSign,
  History,
  Package,
  Plus,
  SlidersHorizontal,
  Store,
} from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import { normalizeError } from "@/lib/errors";
import { toast } from "vue-sonner";
import type { Product, ProductImage } from "@/core/types/product.types";
import {
  productService,
  type ProductPayload,
} from "../../services/product.service";
import {
  useProductFormLookups,
  type PriceListItem,
  type ProductFormTab,
} from "../../composables/useProductFormLookups";
import ProductDetailTab, {
  type ProductDetailFormState,
} from "../../components/form/ProductDetailTab.vue";
import {
  createEmptyVariantDraft,
  toVariantPayload,
} from "../../components/form/ProductVariantsTab.vue";
import type { SelectedSupplierItem } from "../../components/form/ProductSuppliersTab.vue";
import { modifierGroupService } from "../../services/modifier-group.service";

const AsyncProductBranchesTab = defineAsyncComponent(
  () => import("../../components/form/ProductBranchesTab.vue"),
);
const AsyncProductModifiersTab = defineAsyncComponent(
  () => import("../../components/form/ProductModifiersTab.vue"),
);
const AsyncProductPricingTab = defineAsyncComponent(
  () => import("../../components/form/ProductPricingTab.vue"),
);

const DRAFT_STORAGE_KEY = "jeevan:product-create-draft:v1";

const route = useRoute();
const router = useRouter();

const productId = computed(() => Number(route.params.productId) || null);
const isEdit = computed(() => productId.value !== null);
const loading = ref(false);
const savingAndContinuing = ref(false);
const pageLoading = ref(false);
const errors = ref<Record<string, string>>({});
const generalError = ref("");
const activeTab = ref<ProductFormTab>("details");
const visitedTabs = ref<Set<ProductFormTab>>(new Set(["details"]));
const mode = ref<"simple" | "variants">("simple");

const {
  units,
  branches,
  priceLists,
  lookupError,
  loadingUnits,
  loadingPricing,
  ensureTabLookups,
} = useProductFormLookups();

watch(lookupError, (message) => {
  if (message) generalError.value ||= message;
});

const managedProduct = ref<Product>();
const selectedSuppliers = ref<SelectedSupplierItem[]>([]);
const selectedModifierGroupIds = ref<number[]>([]);
const createBranchOverrides = ref<Record<number, "include" | "exclude">>({});
const branchesTabRef = ref<{ refreshAvailability?: () => Promise<void> } | null>(
  null,
);
const selectedImages = ref<Array<{ file: File; preview: string }>>([]);
const removedImageIds = ref<number[]>([]);
const imageError = ref("");

// Draft recovery banner state (Create mode)
const recoverableDraft = ref<{ name: string; savedAt: string; data: Record<string, unknown> } | null>(null);
let draftSaveTimer: ReturnType<typeof setTimeout> | null = null;

const imageServerError = computed(
  () =>
    errors.value.images ??
    errors.value.remove_image_ids ??
    Object.entries(errors.value).find(([key]) =>
      key.startsWith("images."),
    )?.[1] ??
    "",
);

const existingImages = computed(() =>
  (managedProduct.value?.images ?? []).filter(
    (image) => !removedImageIds.value.includes(image.id),
  ),
);

const imageCount = computed(
  () => existingImages.value.length + selectedImages.value.length,
);

const activeVariants = computed(
  () =>
    managedProduct.value?.variants?.filter((variant) => variant.is_active) ??
    [],
);

const inactiveVariants = computed(
  () =>
    managedProduct.value?.variants?.filter((variant) => !variant.is_active) ??
    [],
);

const branchOverrideCount = computed(
  () => Object.keys(createBranchOverrides.value).length,
);

const tabErrors = computed(() => {
  const errs = errors.value;
  return {
    details: Boolean(
      errs.name ||
        errs.type ||
        errs.brand_id ||
        errs.category_ids ||
        errs.description ||
        errs.can_be_sold ||
        errs.supplier_ids ||
        errs.sku ||
        errs.base_unit_id ||
        errs.barcode ||
        errs.cost ||
        errs.default_price ||
        errs.variants ||
        errs.track_stock ||
        errs.min_stock ||
        errs.weight ||
        errs.is_taxable ||
        errs.tax_rate ||
        imageError.value ||
        imageServerError.value ||
        Object.keys(errs).some(
          (k) =>
            k.startsWith("variants.") ||
            k.startsWith("supplier_ids.") ||
            k.startsWith("images."),
        ),
    ),
    branches: Boolean(
      errs.branch_overrides ||
        Object.keys(errs).some((k) => k.startsWith("branch_overrides.")),
    ),
    modifiers: false,
    pricing: false,
  };
});

const freshForm = (): ProductDetailFormState => {
  const isRawMaterial = !isEdit.value && route.query.type === "raw_material";
  return {
    type: isRawMaterial ? "raw_material" : "product",
    name: "",
    description: "",
    brand_id: "",
    category_ids: [],
    supplier_ids: [],
    track_stock: true,
    can_be_sold: !isRawMaterial,
    can_be_purchased: true,
    is_taxable: false,
    tax_rate: "",
    min_stock: "",
    weight: "",
    is_active: true,
    sku: "",
    base_unit_id: "",
    barcode: "",
    cost: 0,
    default_price: 0,
    variants: [createEmptyVariantDraft()],
  };
};

const form = ref<ProductDetailFormState>(freshForm());
const initialSnapshot = ref("");
const bypassLeaveGuard = ref(false);

function serializeEditSnapshot() {
  return JSON.stringify({
    type: form.value.type,
    name: form.value.name.trim(),
    description: form.value.description.trim(),
    brand_id: form.value.brand_id === "" ? null : Number(form.value.brand_id),
    category_ids: [...form.value.category_ids].map(Number).sort((a, b) => a - b),
    supplier_ids:
      form.value.type !== "service"
        ? [...form.value.supplier_ids].map(Number).sort((a, b) => a - b)
        : [],
    track_stock: form.value.type === "service" ? false : form.value.track_stock,
    can_be_sold: form.value.can_be_sold,
    can_be_purchased: form.value.can_be_purchased,
    is_taxable: form.value.is_taxable,
    tax_rate:
      form.value.is_taxable && form.value.tax_rate !== ""
        ? Number(form.value.tax_rate)
        : null,
    min_stock:
      form.value.min_stock === "" ? null : Number(form.value.min_stock),
    weight: form.value.weight === "" ? null : Number(form.value.weight),
    is_active: form.value.is_active,
  });
}

const hasMediaChanges = computed(
  () => selectedImages.value.length > 0 || removedImageIds.value.length > 0,
);

const isCreateDirty = computed(() => {
  const f = form.value;
  return Boolean(
    f.name.trim() ||
      f.sku.trim() ||
      f.description.trim() ||
      f.barcode.trim() ||
      Number(f.cost || 0) > 0 ||
      Number(f.default_price || 0) > 0 ||
      f.category_ids.length > 0 ||
      f.supplier_ids.length > 0 ||
      selectedImages.value.length > 0 ||
      selectedModifierGroupIds.value.length > 0 ||
      branchOverrideCount.value > 0,
  );
});

const isDirty = computed(() => {
  if (!isEdit.value) return isCreateDirty.value;
  if (!initialSnapshot.value) return false;
  return hasMediaChanges.value || serializeEditSnapshot() !== initialSnapshot.value;
});

const isInstantSaveTab = computed(
  () =>
    isEdit.value &&
    ["branches", "modifiers", "pricing"].includes(activeTab.value),
);

function selectTab(tab: ProductFormTab) {
  activeTab.value = tab;
  if (!visitedTabs.value.has(tab)) {
    visitedTabs.value = new Set([...visitedTabs.value, tab]);
  }
  void ensureTabLookups(tab);
}

// Draft auto-save (Create mode only)
function persistCreateDraft() {
  if (isEdit.value || !isCreateDirty.value) return;
  try {
    const payload = {
      savedAt: new Date().toISOString(),
      name: form.value.name.trim() || "Produk Tanpa Nama",
      data: {
        form: {
          ...form.value,
          variants: form.value.variants.map((v) => ({ ...v, images: [] })),
        },
        mode: mode.value,
        selectedSuppliers: selectedSuppliers.value,
        selectedModifierGroupIds: selectedModifierGroupIds.value,
        createBranchOverrides: createBranchOverrides.value,
      },
    };
    sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota errors
  }
}

function clearSavedDraft() {
  recoverableDraft.value = null;
  try {
    sessionStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

function checkRecoverableDraft() {
  if (isEdit.value) {
    recoverableDraft.value = null;
    return;
  }
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed?.data?.form) {
      recoverableDraft.value = parsed;
    }
  } catch {
    clearSavedDraft();
  }
}

function restoreSavedDraft() {
  const draft = recoverableDraft.value?.data as Record<string, any> | undefined;
  if (!draft) return;
  if (draft.form) {
    form.value = { ...freshForm(), ...draft.form };
  }
  if (draft.mode === "simple" || draft.mode === "variants") {
    mode.value = draft.mode;
  }
  if (Array.isArray(draft.selectedSuppliers)) {
    selectedSuppliers.value = draft.selectedSuppliers;
  }
  if (Array.isArray(draft.selectedModifierGroupIds)) {
    selectedModifierGroupIds.value = draft.selectedModifierGroupIds;
  }
  if (draft.createBranchOverrides && typeof draft.createBranchOverrides === "object") {
    createBranchOverrides.value = draft.createBranchOverrides;
  }
  recoverableDraft.value = null;
  toast.success("Draft produk berhasil dipulihkan.");
}

watch(
  [form, mode, selectedModifierGroupIds, createBranchOverrides],
  () => {
    if (isEdit.value || pageLoading.value) return;
    if (draftSaveTimer) clearTimeout(draftSaveTimer);
    draftSaveTimer = setTimeout(persistCreateDraft, 500);
  },
  { deep: true },
);

// Keyboard shortcut: Ctrl+S / Cmd+S
function handleKeydown(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
    event.preventDefault();
    if (!loading.value && !pageLoading.value && (!isEdit.value || isDirty.value)) {
      void submit(false);
    }
  }
}

function handleBeforeUnload(event: BeforeUnloadEvent) {
  if (isDirty.value && !bypassLeaveGuard.value) {
    event.preventDefault();
    event.returnValue = "";
  }
}

onMounted(() => {
  window.addEventListener("beforeunload", handleBeforeUnload);
  window.addEventListener("keydown", handleKeydown);
});

onBeforeUnmount(() => {
  window.removeEventListener("beforeunload", handleBeforeUnload);
  window.removeEventListener("keydown", handleKeydown);
  if (draftSaveTimer) clearTimeout(draftSaveTimer);
});

onBeforeRouteLeave(() => {
  if (isDirty.value && !bypassLeaveGuard.value) {
    return window.confirm(
      "Masih ada perubahan yang belum disimpan. Yakin ingin meninggalkan halaman ini?",
    );
  }
  return true;
});

function addSelectedSupplier(supplier: SelectedSupplierItem) {
  if (!form.value.supplier_ids.includes(supplier.id)) {
    form.value.supplier_ids = [...form.value.supplier_ids, supplier.id];
    selectedSuppliers.value = [...selectedSuppliers.value, supplier];
  }
}

function removeSelectedSupplier(supplierId: number) {
  form.value.supplier_ids = form.value.supplier_ids.filter(
    (id) => id !== supplierId,
  );
  selectedSuppliers.value = selectedSuppliers.value.filter(
    (supplier) => supplier.id !== supplierId,
  );
}

function handlePriceListCreated(created: PriceListItem) {
  priceLists.value = [...priceLists.value, created];
}

function clearSelectedImages() {
  selectedImages.value.forEach((image) => URL.revokeObjectURL(image.preview));
  selectedImages.value = [];
  removedImageIds.value = [];
  imageError.value = "";
}

function onImagesSelected(event: Event) {
  imageError.value = "";
  const input = event.target as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  if (imageCount.value + files.length > 5) {
    imageError.value = "Maksimal lima gambar untuk satu produk.";
    input.value = "";
    return;
  }
  const invalidFile = files.find(
    (file) =>
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 5 * 1024 * 1024,
  );
  if (invalidFile) {
    imageError.value = `${invalidFile.name}: gunakan JPG, PNG, atau WEBP maksimal 5 MB per gambar.`;
    input.value = "";
    return;
  }
  selectedImages.value.push(
    ...files.map((file) => ({ file, preview: URL.createObjectURL(file) })),
  );
  input.value = "";
}

function removeSelectedImage(index: number) {
  const [removed] = selectedImages.value.splice(index, 1);
  if (removed) URL.revokeObjectURL(removed.preview);
  imageError.value = "";
}

function removeExistingImage(image: ProductImage) {
  removedImageIds.value.push(image.id);
  imageError.value = "";
}

function resetForm() {
  clearSelectedImages();
  form.value.variants.forEach((variant) =>
    variant.images.forEach((image) => URL.revokeObjectURL(image.preview)),
  );
  selectedSuppliers.value = [];
  selectedModifierGroupIds.value = [];
  createBranchOverrides.value = {};
  managedProduct.value = undefined;
  initialSnapshot.value = "";
  bypassLeaveGuard.value = false;
  form.value = freshForm();
  mode.value = "simple";
  errors.value = {};
  generalError.value = "";
  activeTab.value = "details";
  visitedTabs.value = new Set(["details"]);
}

function hydrateEdit(product: Product) {
  selectedModifierGroupIds.value = (product.modifier_groups ?? []).map((g) => g.id);
  selectedSuppliers.value = (product.suppliers ?? []).map((supplier) => ({
    id: supplier.id,
    code: supplier.code,
    name: supplier.name,
    contact_person: supplier.contact_person ?? null,
    phone: supplier.phone ?? null,
    email: supplier.email ?? null,
    address: supplier.address ?? null,
  }));
  form.value = {
    ...freshForm(),
    type: product.type,
    name: product.name,
    description: product.description ?? "",
    brand_id: product.brand?.id ?? "",
    category_ids: product.categories?.map((category) => category.id) ?? [],
    supplier_ids: product.suppliers?.map((supplier) => supplier.id) ?? [],
    track_stock: product.track_stock,
    can_be_sold: product.can_be_sold !== undefined ? product.can_be_sold : true,
    can_be_purchased: product.can_be_purchased !== undefined ? product.can_be_purchased : true,
    is_taxable: product.is_taxable,
    tax_rate:
      product.tax_rate === null || product.tax_rate === undefined
        ? ""
        : Number(product.tax_rate),
    min_stock:
      product.min_stock === null || product.min_stock === undefined
        ? ""
        : Number(product.min_stock),
    weight:
      product.weight === null || product.weight === undefined
        ? ""
        : Number(product.weight),
    is_active: product.is_active,
  };
  initialSnapshot.value = serializeEditSnapshot();
}

async function loadPage() {
  pageLoading.value = true;
  errors.value = {};
  generalError.value = "";
  clearSelectedImages();
  if (productId.value) {
    managedProduct.value = undefined;
    resetForm();
    void ensureTabLookups("details");
    try {
      const product = await productService.show(productId.value);
      managedProduct.value = product;
      hydrateEdit(product);
    } catch (error) {
      generalError.value = normalizeError(error).message;
    } finally {
      pageLoading.value = false;
    }
  } else {
    resetForm();
    void ensureTabLookups("details");
    checkRecoverableDraft();
    pageLoading.value = false;
  }
}

async function refreshManagedProduct() {
  if (!managedProduct.value) return;
  managedProduct.value = await productService.show(managedProduct.value.id);
  await branchesTabRef.value?.refreshAvailability?.();
}

watch(() => route.params.productId, loadPage, { immediate: true });

async function submit(saveAndAddAnother = false) {
  loading.value = true;
  savingAndContinuing.value = saveAndAddAnother;
  errors.value = {};
  generalError.value = "";

  const common = {
    type: form.value.type,
    name: form.value.name.trim(),
    description: form.value.description.trim() || undefined,
    brand_id: form.value.brand_id === "" ? null : Number(form.value.brand_id),
    category_ids: form.value.category_ids.map(Number),
    supplier_ids:
      form.value.type !== "service" ? form.value.supplier_ids.map(Number) : [],
    track_stock: form.value.type === "service" ? false : form.value.track_stock,
    can_be_sold: form.value.can_be_sold,
    can_be_purchased: form.value.can_be_purchased,
    is_taxable: form.value.is_taxable,
    tax_rate: form.value.is_taxable ? Number(form.value.tax_rate) : null,
    min_stock:
      form.value.min_stock === "" ? null : Number(form.value.min_stock),
    weight: form.value.weight === "" ? null : Number(form.value.weight),
  };

  try {
    let product: Product;
    if (isEdit.value && productId.value) {
      product = await productService.updateWithImages(
        productId.value,
        { ...common, is_active: form.value.is_active },
        selectedImages.value.map((image) => image.file),
        removedImageIds.value,
      );
    } else {
      const branchOverridesList = form.value.can_be_sold
        ? Object.entries(createBranchOverrides.value).map(
            ([branchId, overrideType]) => ({
              branch_id: Number(branchId),
              override_type: overrideType,
            }),
          )
        : [];

      const payload: ProductPayload =
        mode.value === "simple" || form.value.type === "service"
          ? {
              ...common,
              variants: [
                toVariantPayload(
                  {
                    ...createEmptyVariantDraft(),
                    sku: form.value.sku,
                    base_unit_id: form.value.base_unit_id,
                    barcode: form.value.barcode,
                    cost: form.value.cost,
                    default_price: form.value.default_price,
                    additional_units:
                      form.value.variants[0]?.additional_units ?? [],
                    images: form.value.variants[0]?.images ?? [],
                  },
                  0,
                ),
              ],
              ...(branchOverridesList.length > 0
                ? { branch_overrides: branchOverridesList }
                : {}),
            }
          : {
              ...common,
              variants: form.value.variants.map(toVariantPayload),
              ...(branchOverridesList.length > 0
                ? { branch_overrides: branchOverridesList }
                : {}),
            };

      product = await productService.storeWithImages(
        payload,
        selectedImages.value.map((image) => image.file),
      );

      if (selectedModifierGroupIds.value.length > 0) {
        await modifierGroupService.syncProductGroups(
          product.id,
          selectedModifierGroupIds.value,
        );
      }
      clearSavedDraft();
    }

    toast.success(
      `Produk "${product.name}" berhasil ${isEdit.value ? "diperbarui" : "ditambahkan"}.`,
    );

    if (!isEdit.value && saveAndAddAnother) {
      resetForm();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    bypassLeaveGuard.value = true;
    await router.push({ name: "products.index" });
  } catch (error) {
    const normalized = normalizeError(error);
    if (normalized.status === 422) {
      errors.value = normalized.errors;
      generalError.value = normalized.message;
      if (tabErrors.value.details) selectTab("details");
      else if (tabErrors.value.branches) selectTab("branches");
    } else {
      generalError.value = normalized.message;
    }
  } finally {
    loading.value = false;
    savingAndContinuing.value = false;
  }
}

const navTabs = computed(() => {
  const base: Array<{
    id: ProductFormTab;
    label: string;
    icon: typeof Package;
    badge?: string | number | null;
    hasError?: boolean;
  }> = [
    {
      id: "details",
      label: "Detail Produk",
      icon: Package,
      hasError: tabErrors.value.details,
    },
    {
      id: "branches",
      label: "Cabang",
      icon: Store,
      badge: !isEdit.value && branchOverrideCount.value > 0 ? branchOverrideCount.value : null,
      hasError: tabErrors.value.branches,
    },
    {
      id: "modifiers",
      label: "Pilihan & Topping",
      icon: SlidersHorizontal,
      badge:
        selectedModifierGroupIds.value.length > 0
          ? selectedModifierGroupIds.value.length
          : null,
      hasError: tabErrors.value.modifiers,
    },
  ];

  if (isEdit.value) {
    base.push({
      id: "pricing",
      label: "Harga Khusus",
      icon: CircleDollarSign,
      hasError: tabErrors.value.pricing,
    });
  }

  return base;
});
</script>

<template>
  <main class="mx-auto flex w-full max-w-6xl flex-col gap-5 pb-24 sm:pb-12">
    <!-- STICKY EXECUTIVE HEADER -->
    <header
      class="sticky top-0 z-20 -mx-4 border-b border-border/70 bg-background/95 px-4 pt-3 backdrop-blur-md sm:-mx-6 sm:px-6"
    >
      <div class="flex flex-wrap items-center justify-between gap-3 pb-3">
        <div class="flex min-w-0 items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="icon"
            class="size-8 shrink-0 rounded-lg"
            aria-label="Kembali ke daftar produk"
            @click="router.push({ name: 'products.index' })"
          >
            <ArrowLeft class="size-4" />
          </Button>
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="truncate text-lg font-semibold tracking-tight text-foreground sm:text-xl">
                {{ isEdit ? managedProduct?.name || "Ubah Produk" : "Tambah Produk Baru" }}
              </h1>
              <Badge
                v-if="isEdit && managedProduct"
                :variant="form.can_be_sold ? 'secondary' : 'outline'"
                class="hidden h-5 px-2 text-[11px] font-medium sm:inline-flex"
                :class="
                  form.can_be_sold
                    ? 'border border-emerald-200/80 bg-emerald-50 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-400'
                    : 'border-amber-200/80 bg-amber-50 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-400'
                "
              >
                {{ form.can_be_sold ? "Tampil di Kasir" : "Khusus Internal" }}
              </Badge>
              <span
                v-if="isEdit && isDirty"
                class="inline-flex items-center gap-1.5 rounded-full border border-amber-200/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-400"
              >
                <span class="size-1.5 animate-pulse rounded-full bg-amber-500" />
                Belum disimpan
              </span>
              <span
                v-else-if="isEdit && managedProduct && !isDirty"
                class="hidden items-center gap-1 text-[11px] font-medium text-emerald-600 sm:inline-flex dark:text-emerald-400"
              >
                <CheckCircle2 class="size-3.5" />
                Tersimpan
              </span>
            </div>
            <p class="mt-0.5 hidden text-xs text-muted-foreground sm:block">
              {{
                isInstantSaveTab
                  ? "Setiap perubahan di halaman ini langsung tersimpan otomatis."
                  : isEdit
                    ? `${managedProduct?.variants?.length ?? 0} varian · ${imageCount}/5 foto`
                    : "Lengkapi informasi produk dalam satu halaman, atau atur cabang dan pilihan tambahan."
              }}
            </p>
          </div>
        </div>

        <!-- DESKTOP ACTIONS -->
        <div class="hidden items-center gap-2 sm:flex">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            :disabled="loading"
            @click="router.push({ name: 'products.index' })"
          >
            {{ isEdit && !isDirty ? "Kembali" : "Batal" }}
          </Button>
          <Button
            v-if="!isEdit"
            type="button"
            variant="outline"
            size="sm"
            :disabled="loading || pageLoading"
            @click="submit(true)"
          >
            <Spinner v-if="loading && savingAndContinuing" class="mr-1.5 size-3.5" />
            <Plus v-else class="mr-1.5 size-3.5" />
            Simpan &amp; Tambah Lagi
          </Button>
          <Button
            v-if="!isInstantSaveTab || isDirty"
            type="button"
            size="sm"
            title="Simpan (Ctrl+S)"
            :disabled="loading || pageLoading || (isEdit && !isDirty)"
            @click="submit(false)"
          >
            <Spinner v-if="loading && !savingAndContinuing" class="mr-1.5 size-3.5" />
            <span>
              {{
                loading && !savingAndContinuing
                  ? "Menyimpan…"
                  : isEdit
                    ? "Simpan Perubahan"
                    : "Simpan Produk"
              }}
            </span>
          </Button>
        </div>
      </div>

      <!-- CLEAN UNDERLINE TABS (Vercel / GitHub Style) -->
      <nav
        aria-label="Navigasi form produk"
        class="-mb-px flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      >
        <button
          v-for="tab in navTabs"
          :key="tab.id"
          type="button"
          class="group relative inline-flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-2.5 text-xs font-medium whitespace-nowrap transition-colors sm:text-sm"
          :class="
            activeTab === tab.id
              ? 'border-primary text-foreground'
              : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground'
          "
          @click="selectTab(tab.id)"
        >
          <component
            :is="tab.icon"
            class="size-4 shrink-0 transition-colors"
            :class="
              activeTab === tab.id
                ? 'text-primary'
                : 'text-muted-foreground group-hover:text-foreground'
            "
          />
          <span>{{ tab.label }}</span>
          <span
            v-if="tab.badge"
            class="rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums"
            :class="
              activeTab === tab.id
                ? 'bg-primary/10 text-primary'
                : 'bg-muted text-muted-foreground'
            "
          >
            {{ tab.badge }}
          </span>
          <span
            v-if="tab.hasError"
            class="size-1.5 shrink-0 rounded-full bg-destructive"
          />
        </button>
      </nav>
    </header>

    <!-- DRAFT RECOVERY BANNER (Create Mode) -->
    <div
      v-if="!isEdit && recoverableDraft && !pageLoading"
      class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary/[0.03] px-4 py-3 text-xs"
    >
      <div class="flex items-center gap-2.5">
        <History class="size-4 shrink-0 text-primary" />
        <span>
          Data produk yang belum sempat disimpan:
          <strong class="text-foreground">{{ recoverableDraft.name }}</strong>
        </span>
      </div>
      <div class="flex items-center gap-2">
        <Button type="button" variant="ghost" size="sm" class="h-7 text-xs" @click="clearSavedDraft">
          Hapus
        </Button>
        <Button type="button" size="sm" class="h-7 text-xs" @click="restoreSavedDraft">
          Lanjutkan Pengisian
        </Button>
      </div>
    </div>

    <!-- INITIAL PAGE LOADER -->
    <div
      v-if="pageLoading"
      class="flex min-h-64 items-center justify-center gap-3 rounded-2xl border bg-card text-sm text-muted-foreground"
    >
      <Spinner /> Memuat data produk…
    </div>

    <!-- GLOBAL ERROR ALERT -->
    <Alert v-if="generalError" variant="destructive">
      <AlertTitle>{{
        pageLoading ? "Gagal memuat data produk" : "Periksa kembali data produk"
      }}</AlertTitle>
      <AlertDescription>{{ generalError }}</AlertDescription>
    </Alert>

    <!-- MAIN FORM CANVAS (Mount-on-first-visit + v-show for instant tab switching) -->
    <form v-if="!pageLoading" class="space-y-6" @submit.prevent="submit(false)">
      <div v-show="activeTab === 'details'">
        <ProductDetailTab
          :form="form"
          :mode="mode"
          :is-edit="isEdit"
          :managed-product="managedProduct"
          :active-variants="activeVariants"
          :inactive-variants="inactiveVariants"
          :units="units"
          :loading-units="loadingUnits"
          :selected-suppliers="selectedSuppliers"
          :existing-images="existingImages"
          :selected-images="selectedImages"
          :image-count="imageCount"
          :image-error="imageError"
          :image-server-error="imageServerError"
          :errors="errors"
          @update:mode="mode = $event"
          @update:errors="errors = $event"
          @refresh-product="refreshManagedProduct"
          @add-supplier="addSelectedSupplier"
          @remove-supplier="removeSelectedSupplier"
          @select-images="onImagesSelected"
          @remove-existing-image="removeExistingImage"
          @remove-selected-image="removeSelectedImage"
        />
      </div>

      <!-- TAB CABANG: Server-side Lazy Load (only mounts when user clicks Cabang) -->
      <div v-if="visitedTabs.has('branches')" v-show="activeTab === 'branches'">
        <Suspense>
          <AsyncProductBranchesTab
            ref="branchesTabRef"
            v-model:create-overrides="createBranchOverrides"
            :is-edit="isEdit"
            :can-be-sold="form.can_be_sold"
            :product-id="productId"
            :active-variants="activeVariants"
          />
          <template #fallback>
            <div class="flex h-48 items-center justify-center gap-2 rounded-2xl border bg-card text-xs text-muted-foreground">
              <Spinner class="size-4" /> Menyiapkan daftar cabang…
            </div>
          </template>
        </Suspense>
      </div>

      <!-- TAB MODIFIER: Lazy Load + Inline Modal (Zero Data-Loss) -->
      <div v-if="visitedTabs.has('modifiers')" v-show="activeTab === 'modifiers'">
        <Suspense>
          <AsyncProductModifiersTab
            v-model="selectedModifierGroupIds"
            :is-edit="isEdit"
            :product-id="productId"
          />
          <template #fallback>
            <div class="flex h-48 items-center justify-center gap-2 rounded-2xl border bg-card text-xs text-muted-foreground">
              <Spinner class="size-4" /> Memuat grup modifier…
            </div>
          </template>
        </Suspense>
      </div>

      <!-- TAB HARGA KHUSUS (Edit Mode Only, Lazy Load) -->
      <div
        v-if="isEdit && visitedTabs.has('pricing')"
        v-show="activeTab === 'pricing'"
      >
        <Suspense>
          <AsyncProductPricingTab
            :form="form as any"
            :is-edit="isEdit"
            :product-id="productId"
            :active-variants="activeVariants"
            :branches="branches"
            :price-lists="priceLists"
            :loading-pricing="loadingPricing"
            :errors="errors"
            @refresh-product="refreshManagedProduct"
            @price-list-created="handlePriceListCreated"
          />
          <template #fallback>
            <div class="flex h-48 items-center justify-center gap-2 rounded-2xl border bg-card text-xs text-muted-foreground">
              <Spinner class="size-4" /> Memuat daftar harga khusus…
            </div>
          </template>
        </Suspense>
      </div>

      <!-- MOBILE STICKY FOOTER BAR (Hidden on instant-save tabs when no pending edits) -->
      <div
        v-if="!isInstantSaveTab || isDirty"
        class="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-2 border-t bg-background/95 px-4 py-3 shadow-lg backdrop-blur-md sm:hidden"
      >
        <Button
          type="button"
          variant="outline"
          size="sm"
          :disabled="loading"
          @click="router.push({ name: 'products.index' })"
        >
          {{ isEdit && !isDirty ? "Kembali" : "Batal" }}
        </Button>
        <div class="flex items-center gap-2">
          <Button
            v-if="!isEdit"
            type="button"
            variant="outline"
            size="sm"
            :disabled="loading || pageLoading"
            @click="submit(true)"
          >
            + Lagi
          </Button>
          <Button
            type="submit"
            size="sm"
            :disabled="loading || pageLoading || (isEdit && !isDirty)"
          >
            <Spinner v-if="loading && !savingAndContinuing" class="mr-1.5 size-3.5" />
            {{ isEdit ? "Simpan" : "Simpan Produk" }}
          </Button>
        </div>
      </div>
    </form>
  </main>
</template>
