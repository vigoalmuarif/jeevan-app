<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { onBeforeRouteLeave, useRoute, useRouter } from "vue-router";
import {
  ArrowLeft,
  Boxes,
  CheckCircle2,
  CircleDollarSign,
  Images,
  Layers,
  Package,
  SlidersHorizontal,
  Store,
  Truck,
} from "@lucide/vue";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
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
} from "../../composables/useProductFormLookups";
import ProductGeneralTab from "../../components/form/ProductGeneralTab.vue";
import ProductSuppliersTab, {
  type SelectedSupplierItem,
} from "../../components/form/ProductSuppliersTab.vue";
import ProductVariantsTab, {
  createEmptyVariantDraft,
  toVariantPayload,
  type VariantDraft,
} from "../../components/form/ProductVariantsTab.vue";
import ProductInventoryTab from "../../components/form/ProductInventoryTab.vue";
import ProductBranchesTab from "../../components/form/ProductBranchesTab.vue";
import ProductPricingTab from "../../components/form/ProductPricingTab.vue";
import ProductModifiersTab from "../../components/form/ProductModifiersTab.vue";
import ProductMediaTab from "../../components/form/ProductMediaTab.vue";
import { modifierGroupService } from "../../services/modifier-group.service";

type FormDraft = {
  type: "product" | "service";
  name: string;
  description: string;
  brand_id: number | "";
  category_ids: number[];
  supplier_ids: number[];
  track_stock: boolean;
  can_be_sold: boolean;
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
};

const route = useRoute();
const router = useRouter();

const productId = computed(() => Number(route.params.productId) || null);
const isEdit = computed(() => productId.value !== null);
const loading = ref(false);
const pageLoading = ref(false);
const errors = ref<Record<string, string>>({});
const generalError = ref("");
const activeTab = ref<string>("general");
const mode = ref<"simple" | "variants">("simple");

const {
  units,
  branches,
  priceLists,
  lookupError,
  loadingUnits,
  loadingBranches,
  loadingPricing,
  ensureTabLookups,
} = useProductFormLookups();

watch(lookupError, (message) => {
  if (message) generalError.value ||= message;
});

const managedProduct = ref<Product>();
const selectedSuppliers = ref<SelectedSupplierItem[]>([]);
const selectedModifierGroupIds = ref<number[]>([]);
const branchesTabRef = ref<InstanceType<typeof ProductBranchesTab> | null>(null);
const selectedImages = ref<Array<{ file: File; preview: string }>>([]);
const removedImageIds = ref<number[]>([]);
const imageError = ref("");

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

const tabErrors = computed(() => {
  const errs = errors.value;
  return {
    general: Boolean(
      errs.name ||
        errs.type ||
        errs.brand_id ||
        errs.category_ids ||
        errs.description ||
        errs.can_be_sold,
    ),
    suppliers: Boolean(
      errs.supplier_ids ||
        Object.keys(errs).some((k) => k.startsWith("supplier_ids.")),
    ),
    variants: Boolean(
      errs.sku ||
        errs.base_unit_id ||
        errs.barcode ||
        errs.cost ||
        errs.default_price ||
        errs.variants ||
        Object.keys(errs).some((k) => k.startsWith("variants.")),
    ),
    inventory: Boolean(errs.track_stock || errs.min_stock || errs.weight),
    branches: false,
    pricing: Boolean(errs.is_taxable || errs.tax_rate),
    media: Boolean(
      imageError.value ||
        imageServerError.value ||
        Object.keys(errs).some(
          (k) =>
            k.startsWith("images.") ||
            k === "images" ||
            k === "remove_image_ids",
        ),
    ),
  };
});

const freshForm = (): FormDraft => ({
  type: "product",
  name: "",
  description: "",
  brand_id: "",
  category_ids: [],
  supplier_ids: [],
  track_stock: true,
  can_be_sold: true,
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
});

const form = ref<FormDraft>(freshForm());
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
      form.value.type === "product"
        ? [...form.value.supplier_ids].map(Number).sort((a, b) => a - b)
        : [],
    track_stock: form.value.type === "service" ? false : form.value.track_stock,
    can_be_sold: form.value.can_be_sold,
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

const isDirty = computed(() => {
  if (!isEdit.value) return true;
  if (!initialSnapshot.value) return false;
  return hasMediaChanges.value || serializeEditSnapshot() !== initialSnapshot.value;
});

const isInstantSaveTab = computed(
  () =>
    isEdit.value &&
    ["variants", "branches", "pricing", "modifiers"].includes(activeTab.value),
);

function handleBeforeUnload(event: BeforeUnloadEvent) {
  if (isEdit.value && isDirty.value && !bypassLeaveGuard.value) {
    event.preventDefault();
    event.returnValue = "";
  }
}

onMounted(() => {
  window.addEventListener("beforeunload", handleBeforeUnload);
});

onBeforeUnmount(() => {
  window.removeEventListener("beforeunload", handleBeforeUnload);
});

onBeforeRouteLeave(() => {
  if (isEdit.value && isDirty.value && !bypassLeaveGuard.value) {
    return window.confirm(
      "Masih ada perubahan yang belum disimpan. Yakin ingin meninggalkan halaman ini?",
    );
  }
  return true;
});

function messageFor(key: string) {
  return errors.value[key] ?? "";
}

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
  managedProduct.value = undefined;
  initialSnapshot.value = "";
  bypassLeaveGuard.value = false;
  form.value = freshForm();
  mode.value = "simple";
  errors.value = {};
  generalError.value = "";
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
    void ensureTabLookups(activeTab.value);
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
    void ensureTabLookups(activeTab.value);
    pageLoading.value = false;
  }
}

async function refreshManagedProduct() {
  if (!managedProduct.value) return;
  managedProduct.value = await productService.show(managedProduct.value.id);
  await branchesTabRef.value?.refreshAvailability();
}

watch(() => route.params.productId, loadPage, { immediate: true });
watch(activeTab, (tab) => {
  void ensureTabLookups(tab);
});

async function submit() {
  loading.value = true;
  errors.value = {};
  generalError.value = "";
  const common = {
    type: form.value.type,
    name: form.value.name.trim(),
    description: form.value.description.trim() || undefined,
    brand_id: form.value.brand_id === "" ? null : Number(form.value.brand_id),
    category_ids: form.value.category_ids.map(Number),
    supplier_ids:
      form.value.type === "product" ? form.value.supplier_ids.map(Number) : [],
    track_stock: form.value.type === "service" ? false : form.value.track_stock,
    can_be_sold: form.value.can_be_sold,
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
            }
          : { ...common, variants: form.value.variants.map(toVariantPayload) };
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
    }
    toast.success(
      `Produk ${product.name} berhasil ${isEdit.value ? "diperbarui" : "ditambahkan"}.`,
    );
    bypassLeaveGuard.value = true;
    await router.push({ name: "products.index" });
  } catch (error) {
    const normalized = normalizeError(error);
    if (normalized.status === 422) {
      errors.value = normalized.errors;
      generalError.value = normalized.message;
      if (tabErrors.value.general) activeTab.value = "general";
      else if (tabErrors.value.suppliers) activeTab.value = "suppliers";
      else if (tabErrors.value.variants) activeTab.value = "variants";
      else if (tabErrors.value.inventory) activeTab.value = "inventory";
      else if (tabErrors.value.pricing) activeTab.value = "pricing";
      else if (tabErrors.value.media) activeTab.value = "media";
    } else {
      generalError.value = normalized.message;
    }
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <main class="mx-auto flex w-full max-w-7xl flex-col gap-6 pb-12">
    <header class="flex flex-wrap items-center justify-between gap-4">
      <div class="flex items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          class="size-9 p-0"
          @click="router.push({ name: 'products.index' })"
        >
          <ArrowLeft class="size-4" />
        </Button>
        <div>
          <h1 class="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <Package class="size-6 text-primary" />
            {{ isEdit ? "Ubah Produk" : "Tambah Produk Baru" }}
          </h1>
          <p class="mt-1 text-sm text-muted-foreground">
            Lengkapi informasi katalog, varian satuan, stok gudang, dan ketersediaan cabang.
          </p>
        </div>
      </div>
      <div
        v-if="isEdit && managedProduct"
        class="flex flex-wrap items-center gap-2"
      >
        <span
          class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium"
          :class="
            form.can_be_sold
              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
              : 'bg-amber-500/10 text-amber-700 dark:text-amber-400'
          "
        >
          {{ form.can_be_sold ? "Siap Dijual (POS)" : "Internal (Gudang Only)" }}
        </span>
        <div class="rounded-full border px-3 py-1 text-xs font-medium text-muted-foreground">
          {{ managedProduct.variants?.length ?? 0 }} varian · {{ imageCount }}/5 gambar
        </div>
      </div>
    </header>

    <div
      v-if="pageLoading"
      class="flex min-h-60 items-center justify-center gap-3 rounded-xl border bg-card text-sm text-muted-foreground"
    >
      <Spinner /> Memuat data produk…
    </div>
    <Alert v-if="generalError" variant="destructive">
      <AlertTitle>{{
        pageLoading ? "Memuat data produk" : "Gagal memuat atau menyimpan"
      }}</AlertTitle>
      <AlertDescription>{{ generalError }}</AlertDescription>
    </Alert>

    <form v-if="!pageLoading" class="space-y-6" @submit.prevent="submit">
      <Tabs v-model="activeTab" class="w-full space-y-6">
        <div
          class="flex items-center overflow-x-auto py-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
        >
          <TabsList
            class="inline-flex h-auto items-center justify-start gap-1 rounded-xl border border-border/60 bg-muted/60 p-1.5 text-muted-foreground"
          >
            <TabsTrigger
              value="general"
              class="group inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-medium transition-all hover:text-foreground data-[state=active]:border data-[state=active]:border-border/50 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm data-[state=active]:after:hidden sm:text-sm"
            >
              <Package class="size-4 shrink-0 transition-colors group-data-[state=active]:text-primary" />
              <span>Informasi Umum</span>
              <span v-if="tabErrors.general" class="size-1.5 shrink-0 rounded-full bg-destructive" />
            </TabsTrigger>

            <TabsTrigger
              value="suppliers"
              class="group inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-medium transition-all hover:text-foreground data-[state=active]:border data-[state=active]:border-border/50 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm data-[state=active]:after:hidden sm:text-sm"
            >
              <Truck class="size-4 shrink-0 transition-colors group-data-[state=active]:text-primary" />
              <span>Pemasok</span>
              <span
                v-if="form.type === 'product' && form.supplier_ids.length"
                class="rounded-full bg-muted-foreground/15 px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground group-data-[state=active]:bg-primary/10 group-data-[state=active]:text-primary"
              >
                {{ form.supplier_ids.length }}
              </span>
              <span v-if="tabErrors.suppliers" class="size-1.5 shrink-0 rounded-full bg-destructive" />
            </TabsTrigger>

            <TabsTrigger
              value="variants"
              class="group inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-medium transition-all hover:text-foreground data-[state=active]:border data-[state=active]:border-border/50 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm data-[state=active]:after:hidden sm:text-sm"
            >
              <Layers class="size-4 shrink-0 transition-colors group-data-[state=active]:text-primary" />
              <span>{{ isEdit ? "Varian & Satuan" : "Varian / SKU" }}</span>
              <span v-if="tabErrors.variants" class="size-1.5 shrink-0 rounded-full bg-destructive" />
            </TabsTrigger>

            <TabsTrigger
              value="inventory"
              class="group inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-medium transition-all hover:text-foreground data-[state=active]:border data-[state=active]:border-border/50 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm data-[state=active]:after:hidden sm:text-sm"
            >
              <Boxes class="size-4 shrink-0 transition-colors group-data-[state=active]:text-primary" />
              <span>Stok & Gudang</span>
              <span v-if="tabErrors.inventory" class="size-1.5 shrink-0 rounded-full bg-destructive" />
            </TabsTrigger>

            <TabsTrigger
              value="branches"
              class="group inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-medium transition-all hover:text-foreground data-[state=active]:border data-[state=active]:border-border/50 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm data-[state=active]:after:hidden sm:text-sm"
            >
              <Store class="size-4 shrink-0 transition-colors group-data-[state=active]:text-primary" />
              <span>Cabang</span>
              <span v-if="tabErrors.branches" class="size-1.5 shrink-0 rounded-full bg-destructive" />
            </TabsTrigger>

            <TabsTrigger
              value="pricing"
              class="group inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-medium transition-all hover:text-foreground data-[state=active]:border data-[state=active]:border-border/50 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm data-[state=active]:after:hidden sm:text-sm"
            >
              <CircleDollarSign class="size-4 shrink-0 transition-colors group-data-[state=active]:text-primary" />
              <span>Harga & Pajak</span>
              <span v-if="tabErrors.pricing" class="size-1.5 shrink-0 rounded-full bg-destructive" />
            </TabsTrigger>

            <TabsTrigger
              value="modifiers"
              class="group inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-medium transition-all hover:text-foreground data-[state=active]:border data-[state=active]:border-border/50 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm data-[state=active]:after:hidden sm:text-sm"
            >
              <SlidersHorizontal class="size-4 shrink-0 transition-colors group-data-[state=active]:text-primary" />
              <span>Modifier</span>
              <span
                v-if="selectedModifierGroupIds.length > 0"
                class="rounded-full bg-muted-foreground/15 px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground group-data-[state=active]:bg-primary/10 group-data-[state=active]:text-primary"
              >
                {{ selectedModifierGroupIds.length }}
              </span>
            </TabsTrigger>

            <TabsTrigger
              value="media"
              class="group inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-medium transition-all hover:text-foreground data-[state=active]:border data-[state=active]:border-border/50 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm data-[state=active]:after:hidden sm:text-sm"
            >
              <Images class="size-4 shrink-0 transition-colors group-data-[state=active]:text-primary" />
              <span>Gambar</span>
              <span
                class="rounded-full bg-muted-foreground/15 px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground group-data-[state=active]:bg-primary/10 group-data-[state=active]:text-primary"
              >
                {{ imageCount }}/5
              </span>
              <span v-if="tabErrors.media" class="size-1.5 shrink-0 rounded-full bg-destructive" />
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="general" class="space-y-6">
          <ProductGeneralTab
            :form="form"
            :is-edit="isEdit"
            :managed-product="managedProduct"
            :errors="errors"
            @next="activeTab = 'suppliers'"
          />
        </TabsContent>

        <TabsContent value="suppliers" class="space-y-6">
          <ProductSuppliersTab
            :product-type="form.type"
            :supplier-ids="form.supplier_ids"
            :selected-suppliers="selectedSuppliers"
            :error-message="messageFor('supplier_ids')"
            @add="addSelectedSupplier"
            @remove="removeSelectedSupplier"
            @prev="activeTab = 'general'"
            @next="activeTab = 'variants'"
          />
        </TabsContent>

        <TabsContent value="variants" class="space-y-6">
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
            @update:mode="mode = $event"
            @update:errors="errors = $event"
            @refresh-product="refreshManagedProduct"
            @prev="activeTab = 'suppliers'"
            @next="activeTab = 'inventory'"
          />
        </TabsContent>

        <TabsContent value="inventory" class="space-y-6">
          <ProductInventoryTab
            :form="form"
            :errors="errors"
            @prev="activeTab = 'variants'"
            @next="activeTab = 'branches'"
          />
        </TabsContent>

        <TabsContent value="branches" class="space-y-6">
          <ProductBranchesTab
            ref="branchesTabRef"
            :is-edit="isEdit"
            :can-be-sold="form.can_be_sold"
            :product-id="productId"
            :active-variants="activeVariants"
            :branches="branches"
            :loading-branches="loadingBranches"
            @prev="activeTab = 'inventory'"
            @next="activeTab = 'pricing'"
          />
        </TabsContent>

        <TabsContent value="pricing" class="space-y-6">
          <ProductPricingTab
            :form="form"
            :is-edit="isEdit"
            :product-id="productId"
            :active-variants="activeVariants"
            :branches="branches"
            :price-lists="priceLists"
            :loading-pricing="loadingPricing"
            :errors="errors"
            @refresh-product="refreshManagedProduct"
            @price-list-created="handlePriceListCreated"
            @prev="activeTab = 'branches'"
            @next="activeTab = 'modifiers'"
          />
        </TabsContent>

        <TabsContent value="modifiers" class="space-y-6">
          <ProductModifiersTab
            v-model="selectedModifierGroupIds"
            :is-edit="isEdit"
            :product-id="productId"
            @prev="activeTab = 'pricing'"
            @next="activeTab = 'media'"
          />
        </TabsContent>

        <TabsContent value="media" class="space-y-6">
          <ProductMediaTab
            :existing-images="existingImages"
            :selected-images="selectedImages"
            :image-count="imageCount"
            :image-error="imageError"
            :image-server-error="imageServerError"
            :images-field-error="messageFor('images')"
            @select-images="onImagesSelected"
            @remove-existing="removeExistingImage"
            @remove-selected="removeSelectedImage"
            @prev="activeTab = 'modifiers'"
          />
        </TabsContent>
      </Tabs>

      <!-- STICKY ACTION BAR -->
      <div
        class="sticky bottom-0 z-20 -mx-4 flex flex-wrap items-center justify-between gap-3 rounded-b-xl border-t bg-background/95 px-4 py-4 shadow-lg backdrop-blur sm:-mx-6 sm:px-6"
      >
        <div class="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span class="font-medium text-foreground">
            {{ form.name || "Produk Baru" }}
          </span>
          <span>·</span>
          <span>
            {{
              form.type === "service"
                ? "Jasa"
                : form.can_be_sold
                  ? "Produk Fisik (Dijual)"
                  : "Barang Internal"
            }}
          </span>
          <template v-if="isEdit">
            <span
              v-if="isDirty"
              class="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400"
            >
              <span class="size-1.5 animate-pulse rounded-full bg-amber-500" />
              Perubahan belum disimpan
            </span>
            <span
              v-else
              class="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400"
            >
              <CheckCircle2 class="size-3.5" />
              Tersimpan
            </span>
            <span
              v-if="isInstantSaveTab && !isDirty"
              class="hidden text-xs text-muted-foreground lg:inline"
            >
              · Perubahan pada tab ini tersimpan langsung per aksi
            </span>
          </template>
        </div>
        <div class="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            :disabled="loading"
            @click="router.push({ name: 'products.index' })"
          >
            {{ isEdit && !isDirty ? "Kembali" : "Batal" }}
          </Button>
          <Button
            type="submit"
            :disabled="loading || pageLoading || (isEdit && !isDirty)"
          >
            <Spinner v-if="loading" />
            {{
              loading
                ? "Menyimpan…"
                : isEdit
                  ? "Simpan perubahan"
                  : "Simpan produk"
            }}
          </Button>
        </div>
      </div>
    </form>
  </main>
</template>