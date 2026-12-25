<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import {
  Add01Icon,
  Delete03Icon,
  ShoppingBag01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/vue";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import ComboboxSelect from "@/components/ui/combobox/ComboboxSelect.vue";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  MoneyInput,
} from "@/components/ui/input-group";
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from "@/components/ui/number-field";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import ServerComboBox from "@/components/server-combobox/ServerComboBox.vue";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import { useStockLocationOptions } from "@/core/composables/useStockLocationOptions";
import { useMerchantStore } from "@/core/stores/merchant.store";
import { normalizeError } from "@/lib/errors";
import { toast } from "vue-sonner";
import { useCan } from "@/core/composables/useCan";
import type { ComboboxFetcher } from "@/core/composables/useComboBox";
import { purchaseRequestService } from "../../services/purchase-request.service";
import type {
  PurchaseRequest,
  PurchaseRequestItemPayload,
  PurchaseRequestListItem,
  PurchaseRequestOptions,
  PurchaseRequestPayload,
  PurchaseRequestProductOption,
  PurchaseRequestSource,
} from "../../types/purchase-request.types";
import { multiplyMoneyHalfUp, toLocalIsoDate } from "../../utils/purchase-format";

const open = defineModel<boolean>("open", { default: false });
const props = defineProps<{
  selectedRequest?: PurchaseRequestListItem | PurchaseRequest;
  options: PurchaseRequestOptions;
}>();
const emit = defineEmits<{ saved: [request: PurchaseRequest] }>();

let nextRowUid = 1;

type DraftItem = {
  uid: number;
  selection: string | null;
  product_variant_id: number | null;
  unit_id: number | null;
  unit_quantity: number | string;
  on_hand_base_quantity: number | string;
  suggested_supplier_id: number | null;
  estimated_unit_price: number | string;
  priceManual: boolean;
  notes: string;
};

type Draft = {
  warehouse_id: string;
  branch_id: string;
  request_date: string | null;
  required_date: string | null;
  source: PurchaseRequestSource;
  notes: string;
  items: DraftItem[];
};

const emptyItem = (): DraftItem => ({
  uid: nextRowUid++,
  selection: "",
  product_variant_id: null,
  unit_id: null,
  unit_quantity: "",
  on_hand_base_quantity: 0,
  suggested_supplier_id: null,
  estimated_unit_price: "",
  priceManual: false,
  notes: "",
});

const initialDraft = (): Draft => ({
  warehouse_id: "",
  branch_id: "",
  request_date: toLocalIsoDate(),
  required_date: null,
  source: "manual",
  notes: "",
  items: [emptyItem()],
});

const { can } = useCan();
const merchantStore = useMerchantStore();
const {
  hasPhysicalWarehouses,
  locationLabel,
  resolveDefaultLocationId,
} = useStockLocationOptions(
  () => props.options.warehouses,
  () => props.options.has_physical_warehouses,
);
const form = reactive<Draft>(initialDraft());
const selectedProductOptions = reactive<
  Record<string, PurchaseRequestProductOption>
>({});
const loading = ref(false);
const loadingLowStock = ref(false);
const loadingFetch = ref(false);
const loadingFetchError = ref(false);
const includeUnassigned = ref(false);
const stockSnapshotStale = ref(false);
const errors = ref<Record<string, string>>({});
const generalError = ref("");

let hydratingForm = false;

const prProductScope = computed(
  () => props.options.settings.pr_product_scope ?? "branch_soft",
);
const selectedWarehouseType = computed(() => {
  const wh = props.options.warehouses.find(
    (w) => String(w.id) === form.warehouse_id,
  );
  return wh?.type ?? "storage";
});
const canToggleUnassigned = computed(
  () => prProductScope.value === "branch_soft" && Boolean(form.branch_id),
);
const scopeHint = computed(() => {
  if (prProductScope.value === "all") {
    return form.branch_id
      ? "Mode bebas: seluruh produk yang dapat dibeli tampil (katalog cabang diprioritaskan di atas)."
      : "Mode PR Gudang: seluruh produk stok aktif yang dapat dibeli tersedia.";
  }
  if (prProductScope.value === "branch_strict") {
    return form.branch_id
      ? "Mode ketat cabang: hanya produk katalog cabang & bahan/non-jual yang dapat dipilih."
      : "Mode PR Gudang: seluruh produk stok aktif yang dapat dibeli tersedia.";
  }
  if (prProductScope.value === "warehouse_type") {
    return selectedWarehouseType.value === "distribution_center"
      ? "Gudang Distribusi: seluruh produk stok aktif yang dapat dibeli tersedia."
      : "Gudang Penyimpanan: mengikuti katalog cabang terhubung & produk bahan/non-jual.";
  }
  return form.branch_id
    ? "Prioritas katalog cabang & bahan/non-jual (aktifkan toggle untuk memilih produk di luar katalog cabang)."
    : "Mode PR Gudang: seluruh produk stok aktif yang dapat dibeli tersedia.";
});

const isEdit = computed(() => !!props.selectedRequest);
const numberFormat = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 4,
});
const subtotalNumberFormat = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 0,
});
const currencyFormat = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

function itemSubtotal(item: DraftItem): number {
  return multiplyMoneyHalfUp(item.unit_quantity, item.estimated_unit_price);
}

const estimatedTotal = computed(() => {
  const totalCents = form.items.reduce(
    (sum, item) => sum + Math.round(itemSubtotal(item) * 100),
    0,
  );
  return totalCents / 100;
});

const filledItemCount = computed(
  () => form.items.filter((item) => item.product_variant_id !== null).length,
);
const totalRequestedQty = computed(() =>
  form.items.reduce((sum, item) => sum + (Number(item.unit_quantity) || 0), 0),
);
const warehouseOptions = computed(() =>
  props.options.warehouses.map((warehouse) => ({
    value: String(warehouse.id),
    label: `${warehouse.name}${warehouse.code ? ` (${warehouse.code})` : ""}`,
    group: hasPhysicalWarehouses.value
      ? (warehouse.is_system_outlet ? "Outlet" : "Gudang")
      : undefined,
  })),
);
const branchOptions = computed(() => [
  { value: "", label: "Tanpa cabang" },
  ...props.options.branches.map((branch) => ({
    value: String(branch.id),
    label: `${branch.name}${branch.code ? ` (${branch.code})` : ""}`,
  })),
]);
const supplierOptions = computed(() =>
  props.options.suppliers.map((supplier) => ({
    value: String(supplier.id),
    label: `${supplier.name}${supplier.code ? ` (${supplier.code})` : ""}`,
  })),
);

const isWarehouseBranchMismatch = computed(() => {
  if (
    !form.warehouse_id ||
    !form.branch_id ||
    !props.options.branch_warehouses ||
    props.options.branch_warehouses.length === 0
  ) {
    return false;
  }
  const wId = Number(form.warehouse_id);
  const bId = Number(form.branch_id);
  return !props.options.branch_warehouses.some(
    (bw) => Number(bw.warehouse_id) === wId && Number(bw.branch_id) === bId,
  );
});

function getProductUnitsFetcher(item: DraftItem): ComboboxFetcher {
  return (search, params, requestOptions) => {
    return purchaseRequestService.searchProductOptions(
      search,
      {
        ...params,
        warehouse_id: form.warehouse_id || undefined,
        branch_id: form.branch_id || undefined,
        include_unassigned: includeUnassigned.value ? 1 : undefined,
        exclude_variant_ids: selectedProductIds(item),
      },
      requestOptions,
    );
  };
}

function findOption(selection: string | null) {
  return selection ? selectedProductOptions[selection] : undefined;
}

function unitOptions(item: DraftItem) {
  return (findOption(item.selection)?.units ?? []).map((unit) => ({
    value: String(unit.unit_id),
    label: `${unit.unit_name} (${unit.unit_code})`,
  }));
}

function selectedProductIds(item: DraftItem) {
  const selectedIds: number[] = [];
  for (const other of form.items) {
    if (other !== item && other.product_variant_id !== null) {
      selectedIds.push(other.product_variant_id);
    }
  }
  return selectedIds;
}

function resolveDefaultUnitPrice(
  option: PurchaseRequestProductOption,
  unit: { conversion_rate: number; unit_cost: number } | undefined,
): number | "" {
  if (option.suggested_unit_price && option.suggested_unit_price > 0) {
    return multiplyMoneyHalfUp(
      unit?.conversion_rate ?? 1,
      option.suggested_unit_price,
    );
  }
  const cost = Number(unit?.unit_cost ?? 0);
  return Number.isFinite(cost) && cost > 0 ? cost : "";
}

function setSelectedOption(
  item: DraftItem,
  option: PurchaseRequestProductOption | null,
) {
  if (!option) {
    item.selection = "";
    item.product_variant_id = null;
    item.unit_id = null;
    item.on_hand_base_quantity = 0;
    item.suggested_supplier_id = null;
    item.estimated_unit_price = "";
    item.priceManual = false;
    return;
  }
  if (selectedProductIds(item).includes(option.product_variant_id)) {
    item.selection =
      item.product_variant_id === null ? "" : String(item.product_variant_id);
    toast.warning("Produk tersebut sudah ada dalam daftar Purchase Request.");
    return;
  }
  const previousVariantId = item.product_variant_id;
  item.selection = String(option.product_variant_id);
  selectedProductOptions[item.selection] = option;
  item.product_variant_id = option.product_variant_id;
  item.on_hand_base_quantity = option.on_hand_stock ?? 0;
  if (previousVariantId !== option.product_variant_id) {
    item.suggested_supplier_id = option.suggested_supplier_id ?? null;
  } else if (option.suggested_supplier_id && !item.suggested_supplier_id) {
    item.suggested_supplier_id = option.suggested_supplier_id;
  }
  const baseUnit = option.units.find((unit) => unit.is_base) ?? option.units[0];
  item.unit_id = baseUnit?.unit_id ?? null;
  item.estimated_unit_price = resolveDefaultUnitPrice(option, baseUnit);
  item.priceManual = false;
}

function setSelectedUnit(item: DraftItem, value: unknown) {
  const unitId = Number(value);
  item.unit_id = Number.isFinite(unitId) && unitId > 0 ? unitId : null;
  if (item.priceManual) return;

  const option = findOption(item.selection);
  const selectedUnit = option?.units.find(
    (unit) => unit.unit_id === item.unit_id,
  );
  if (!option || !selectedUnit) return;

  const resolved = resolveDefaultUnitPrice(option, selectedUnit);
  if (resolved !== "") {
    item.estimated_unit_price = resolved;
  }
}

function onPriceInput(item: DraftItem, val: number | "") {
  item.estimated_unit_price = val;
  item.priceManual = val !== "";
}

function baseQuantity(item: DraftItem) {
  const conversionRate = findOption(item.selection)?.units.find(
    (unit) => unit.unit_id === item.unit_id,
  )?.conversion_rate;
  return (Number(item.unit_quantity) || 0) * (Number(conversionRate) || 1);
}

function resetForm() {
  hydratingForm = true;
  Object.assign(form, initialDraft());
  Object.keys(selectedProductOptions).forEach(
    (key) => delete selectedProductOptions[key],
  );
  includeUnassigned.value = false;
  stockSnapshotStale.value = false;
  errors.value = {};
  generalError.value = "";
  loadingFetchError.value = false;
  hydratingForm = false;
}

function addItem() {
  form.items.push(emptyItem());
}

async function fillFromLowStock() {
  const warehouseId = Number(form.warehouse_id);
  if (!warehouseId || loadingLowStock.value) {
    toast.warning(`Pilih ${locationLabel.value.toLowerCase()} kebutuhan terlebih dahulu.`);
    return;
  }

  loadingLowStock.value = true;
  try {
    const branchId = form.branch_id ? Number(form.branch_id) : null;
    const suggestions = await purchaseRequestService.getLowStockSuggestions(
      warehouseId,
      branchId,
    );

    if (suggestions.length === 0) {
      toast.info(`Tidak ada produk di bawah stok minimum pada ${locationLabel.value.toLowerCase()} ini.`);
      return;
    }

    const existingVariantIds = new Set(
      form.items
        .map((i) => i.product_variant_id)
        .filter((id): id is number => id !== null),
    );

    const newRows: DraftItem[] = [];
    for (const s of suggestions) {
      if (existingVariantIds.has(s.product_variant_id)) continue;
      selectedProductOptions[String(s.product_variant_id)] = s;
      newRows.push({
        uid: nextRowUid++,
        selection: String(s.product_variant_id),
        product_variant_id: s.product_variant_id,
        unit_id: s.suggested_unit_id,
        unit_quantity: s.suggested_quantity,
        on_hand_base_quantity: s.on_hand_stock,
        suggested_supplier_id: s.suggested_supplier_id,
        estimated_unit_price: s.estimated_unit_price > 0 ? s.estimated_unit_price : "",
        priceManual: false,
        notes: `Stok ${s.on_hand_stock} < Min ${s.min_quantity}`,
      });
    }

    if (newRows.length === 0) {
      toast.info("Seluruh produk stok minimum sudah ada di daftar item.");
      return;
    }

    // Ganti baris pertama jika masih kosong
    if (form.items.length === 1 && form.items[0]?.product_variant_id === null) {
      form.items.splice(0, 1, ...newRows);
    } else {
      form.items.push(...newRows);
    }

    if (form.source !== "stock_request") {
      form.source = "low_stock";
    }
    toast.success(`${newRows.length} item stok minimum berhasil ditambahkan.`);
  } catch (err) {
    toast.error(normalizeError(err).message);
  } finally {
    loadingLowStock.value = false;
  }
}

function removeItem(index: number) {
  if (form.items.length > 1) form.items.splice(index, 1);
}

function itemError(index: number) {
  return (
    errors.value[`items.${index}.unit_quantity`] ??
    errors.value[`items.${index}.unit_id`] ??
    errors.value[`items.${index}.product_variant_id`] ??
    errors.value[`items.${index}.estimated_unit_price`] ??
    errors.value[`items.${index}.suggested_supplier_id`] ??
    errors.value[`items.${index}.on_hand_base_quantity`] ??
    errors.value[`items.${index}.notes`] ??
    ""
  );
}

async function fetchRequest() {
  if (!props.selectedRequest) return;
  hydratingForm = true;
  loadingFetch.value = true;
  loadingFetchError.value = false;
  stockSnapshotStale.value = false;
  generalError.value = "";
  try {
    const pr = await purchaseRequestService.show(props.selectedRequest.id);
    const items = pr.items.map((item) => {
      const selection = String(item.product_variant_id);
      const fallbackUnit = {
        unit_id: item.unit_id,
        unit_name: item.unit_name ?? "Satuan tidak tersedia",
        unit_code: item.unit_code ?? "",
        conversion_rate: Number(item.conversion_rate) || 1,
        is_base: Number(item.conversion_rate) === 1,
        unit_cost: Number(item.estimated_unit_price) || 0,
      };
      const resolvedUnits =
        item.available_units && item.available_units.length > 0
          ? item.available_units
          : [fallbackUnit];

      const option: PurchaseRequestProductOption = {
        selection,
        label: `${item.product_name ?? "Produk tidak tersedia"}${item.variant_name ? ` / ${item.variant_name}` : ""} · SKU ${item.sku ?? "-"}`,
        product_id: 0,
        product_name: item.product_name ?? "Produk tidak tersedia",
        product_variant_id: item.product_variant_id,
        variant_name: item.variant_name,
        sku: item.sku ?? "",
        can_be_sold: item.can_be_sold ?? true,
        on_hand_stock: Number(item.on_hand_base_quantity) || 0,
        suggested_supplier_id: item.suggested_supplier_id,
        units: resolvedUnits,
      };
      selectedProductOptions[selection] = option;
      const hasPrice = item.estimated_unit_price !== null && item.estimated_unit_price !== "";
      return {
        uid: nextRowUid++,
        selection,
        product_variant_id: item.product_variant_id,
        unit_id: item.unit_id,
        unit_quantity: Number(item.unit_quantity),
        on_hand_base_quantity: Number(item.on_hand_base_quantity) || 0,
        suggested_supplier_id: item.suggested_supplier_id,
        estimated_unit_price: hasPrice ? Number(item.estimated_unit_price) : "",
        priceManual: hasPrice,
        notes: item.notes ?? "",
      };
    });

    Object.assign(form, {
      warehouse_id: String(pr.warehouse_id),
      branch_id: pr.branch_id ? String(pr.branch_id) : "",
      request_date: pr.request_date,
      required_date: pr.required_date ?? null,
      source: pr.source ?? "manual",
      notes: pr.notes ?? "",
      items: items.length > 0 ? items : [emptyItem()],
    });
  } catch (error) {
    loadingFetchError.value = true;
    generalError.value = normalizeError(error).message;
  } finally {
    loadingFetch.value = false;
    hydratingForm = false;
  }
}

watch(
  () => form.warehouse_id,
  (nextId, prevId) => {
    if (!open.value || hydratingForm || !prevId || nextId === prevId) return;
    if (form.items.some((i) => i.product_variant_id !== null)) {
      stockSnapshotStale.value = true;
    }
  },
);

watch(open, (isOpen) => {
  if (isOpen) {
    if (props.selectedRequest) {
      void fetchRequest();
    } else {
      resetForm();
      hydratingForm = true;
      const defaultLocationId = resolveDefaultLocationId(merchantStore.activeBranch?.id);
      if (defaultLocationId) {
        form.warehouse_id = defaultLocationId;
      }
      hydratingForm = false;
    }
  } else {
    resetForm();
  }
});

async function submit() {
  if (isWarehouseBranchMismatch.value) {
    generalError.value =
      "Lokasi dan cabang yang dipilih tidak saling terhubung di pengaturan sistem.";
    toast.error("Lokasi dan cabang yang dipilih tidak terhubung.");
    return;
  }

  if (
    form.required_date &&
    form.request_date &&
    form.required_date < form.request_date
  ) {
    errors.value = {
      required_date:
        "Tanggal dibutuhkan tidak boleh lebih awal dari tanggal permintaan.",
    };
    return;
  }

  loading.value = true;
  errors.value = {};
  generalError.value = "";

  const payload: PurchaseRequestPayload = {
    warehouse_id: Number(form.warehouse_id),
    branch_id: form.branch_id ? Number(form.branch_id) : null,
    request_date: form.request_date ?? "",
    required_date: form.required_date || null,
    source: form.source,
    notes: form.notes.trim() ? form.notes : null,
    items: form.items.map(
      (item): PurchaseRequestItemPayload => ({
        product_variant_id: Number(item.product_variant_id),
        unit_id: Number(item.unit_id),
        unit_quantity: Number(item.unit_quantity),
        suggested_supplier_id: item.suggested_supplier_id
          ? Number(item.suggested_supplier_id)
          : null,
        estimated_unit_price:
          item.estimated_unit_price === "" || item.estimated_unit_price === null
            ? null
            : Number(item.estimated_unit_price),
        notes: item.notes || undefined,
      }),
    ),
  };

  try {
    const saved =
      isEdit.value && props.selectedRequest
        ? await purchaseRequestService.update(props.selectedRequest.id, payload)
        : await purchaseRequestService.store(payload);

    emit("saved", saved);
    open.value = false;
  } catch (error) {
    const normalized = normalizeError(error);
    errors.value = normalized.errors;
    generalError.value = normalized.message;
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      class="flex h-[94dvh] max-h-[97dvh] w-[calc(100vw-0.5rem)] max-w-[calc(100vw-0.5rem)] flex-col gap-0 overflow-hidden p-0 sm:w-[calc(100vw-2rem)] sm:max-w-8xl"
    >
      <DialogHeader class="shrink-0 border-b bg-muted/20 px-4 py-4 pr-12 sm:px-6 sm:py-5">
        <div class="flex items-center gap-3">
          <div
            class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
          >
            <HugeiconsIcon :icon="ShoppingBag01Icon" aria-hidden="true" />
          </div>
          <div class="flex min-w-0 flex-col gap-1">
            <DialogTitle>{{
              isEdit
                ? `Ubah Purchase Request ${selectedRequest?.document_number}`
                : "Buat Purchase Request Baru"
            }}</DialogTitle>
            <DialogDescription>
              Ajukan permintaan pembelian barang kebutuhan {{ locationLabel.toLowerCase() }}/cabang sebelum
              proses pemesanan.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <div
        v-if="loadingFetch"
        class="flex min-h-60 flex-1 items-center justify-center px-4 py-5 sm:px-6"
      >
        <Spinner class="size-8" />
      </div>

      <div v-else-if="loadingFetchError" class="flex flex-1 flex-col gap-4 px-4 py-5 sm:px-6">
        <Alert variant="destructive">
          <AlertTitle>Gagal memuat Purchase Request</AlertTitle>
          <AlertDescription>{{ generalError }}</AlertDescription>
        </Alert>
        <div>
          <Button variant="outline" @click="fetchRequest">Coba lagi</Button>
        </div>
      </div>

      <form
        v-else
        class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
        @submit.prevent="submit"
      >
        <div class="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto overflow-x-hidden px-4 py-5 sm:px-6">
          <Alert v-if="generalError" variant="destructive">
            <AlertTitle>Terjadi kesalahan</AlertTitle>
            <AlertDescription>{{ generalError }}</AlertDescription>
          </Alert>

          <!-- Informasi Dokumen -->
          <section class="shrink-0 overflow-hidden rounded-xl border">
            <header class="bg-primary/5 px-4 py-3">
              <h3 class="text-sm font-semibold">Informasi Purchase Request</h3>
              <p class="text-xs text-muted-foreground">
                Tentukan {{ locationLabel.toLowerCase() }} kebutuhan, cabang peminta, dan jadwal permintaan.
              </p>
            </header>
            <div class="p-4">
              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div v-if="isWarehouseBranchMismatch" class="col-span-full">
                  <Alert variant="destructive">
                    <AlertTitle>Kombinasi {{ locationLabel }} dan Cabang Tidak Sesuai</AlertTitle>
                    <AlertDescription>
                      {{ locationLabel }} yang dipilih tidak terhubung dengan cabang peminta di pengaturan cabang &amp; gudang. Daftar produk tidak akan menampilkan barang karena relasi tidak valid.
                    </AlertDescription>
                  </Alert>
                </div>

                <Field :data-invalid="!!errors.warehouse_id">
                  <FieldLabel required>{{ hasPhysicalWarehouses ? 'Lokasi / Gudang Kebutuhan' : 'Outlet Kebutuhan' }}</FieldLabel>
                  <ComboboxSelect
                    v-model="form.warehouse_id"
                    :options="warehouseOptions"
                    :placeholder="`Pilih ${locationLabel.toLowerCase()}`"
                    :search-placeholder="`Cari ${locationLabel.toLowerCase()}...`"
                    :aria-invalid="!!errors.warehouse_id"
                  />
                  <FieldError :errors="[errors.warehouse_id]" />
                </Field>

                <Field
                  v-if="options.branches && options.branches.length > 0"
                  :data-invalid="!!errors.branch_id"
                >
                  <FieldLabel>Cabang Peminta (Opsional)</FieldLabel>
                  <ComboboxSelect
                    v-model="form.branch_id"
                    :options="branchOptions"
                    placeholder="Pilih cabang"
                    search-placeholder="Cari cabang..."
                    :aria-invalid="!!errors.branch_id"
                  />
                  <FieldError :errors="[errors.branch_id]" />
                </Field>

                <Field :data-invalid="!!errors.request_date">
                  <FieldLabel required>Tanggal Permintaan</FieldLabel>
                  <DatePicker
                    v-model="form.request_date"
                    placeholder="Pilih tanggal permintaan"
                    :aria-invalid="!!errors.request_date"
                  />
                  <FieldError :errors="[errors.request_date]" />
                </Field>

                <Field :data-invalid="!!errors.required_date">
                  <FieldLabel>Tanggal Dibutuhkan</FieldLabel>
                  <DatePicker
                    v-model="form.required_date"
                    placeholder="Pilih tanggal dibutuhkan"
                    :min-date="form.request_date || undefined"
                    clearable
                    :aria-invalid="!!errors.required_date"
                  />
                  <FieldError :errors="[errors.required_date]" />
                </Field>
              </div>
            </div>
          </section>

          <!-- Tabel Item Permintaan -->
          <section class="min-w-0 shrink-0 rounded-xl border">
            <header
              class="flex min-w-0 flex-wrap items-center justify-between gap-3 bg-primary/5 px-4 py-3"
            >
              <div class="min-w-0">
                <h3 class="text-sm font-semibold">Item Purchase Request</h3>
                <p class="text-xs text-muted-foreground">
                  {{ scopeHint }}
                </p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <div
                  v-if="canToggleUnassigned"
                  class="inline-flex items-center gap-2 rounded-md border bg-background px-2.5 py-1.5"
                >
                  <Checkbox
                    id="pr-include-unassigned"
                    v-model="includeUnassigned"
                  />
                  <FieldLabel for="pr-include-unassigned" class="cursor-pointer text-xs font-normal">
                    Tampilkan di luar katalog cabang
                  </FieldLabel>
                </div>
                <Button
                  v-if="can('purchase.request.recommend') || can('purchase.request.create') || can('purchase.request.update')"
                  type="button"
                  variant="secondary"
                  size="sm"
                  :disabled="!form.warehouse_id || isWarehouseBranchMismatch || loadingLowStock"
                  @click="fillFromLowStock"
                >
                  <Spinner v-if="loadingLowStock" data-icon="inline-start" />
                  Isi dari Stok Minimum
                </Button>
                <Button type="button" variant="outline" size="sm" @click="addItem">
                  <HugeiconsIcon
                    :icon="Add01Icon"
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  Tambah Item
                </Button>
              </div>
            </header>

            <div
              class="w-full min-w-0 max-w-full overflow-x-auto overflow-y-visible rounded-b-xl border-t overscroll-x-contain"
            >
              <table class="w-full min-w-[1260px] table-fixed text-left text-sm">
                <colgroup>
                  <col class="w-[4%]" />
                  <col class="w-[23%]" />
                  <col class="w-[11%]" />
                  <col class="w-[11%]" />
                  <col class="w-[14%]" />
                  <col class="w-[11%]" />
                  <col class="w-[13%]" />
                  <col class="w-[9%]" />
                  <col class="w-[4%]" />
                </colgroup>
                <thead class="border-b bg-muted/95 text-xs text-muted-foreground">
                  <tr>
                    <th class="w-12 p-3 text-center">No.</th>
                    <th class="p-3">Produk / Varian</th>
                    <th class="p-3">Satuan</th>
                    <th class="p-3 text-center">Jumlah</th>
                    <th class="p-3 text-right">Estimasi Harga</th>
                    <th class="p-3 text-right">Subtotal</th>
                    <th class="p-3">Supplier Usulan</th>
                    <th class="p-3">Catatan Item</th>
                    <th class="p-3 text-center"></th>
                  </tr>
                </thead>
                <tbody class="divide-y">
                  <tr
                    v-for="(item, index) in form.items"
                    :key="item.uid"
                    class="align-top hover:bg-muted/10"
                  >
                    <td class="p-2 text-center align-top text-muted-foreground tabular-nums">
                      {{ index + 1 }}
                    </td>
                    <td class="min-w-0 p-2 align-top">
                      <ServerComboBox
                        :key="`combobox-${item.uid}-${form.branch_id || 'all'}-${form.warehouse_id || 'all'}-${includeUnassigned ? 'unassigned' : 'scoped'}`"
                        v-model="item.selection"
                        :fetcher="getProductUnitsFetcher(item)"
                        value-key="selection"
                        label-key="label"
                        :exclude-values="selectedProductIds(item)"
                        :initial-option="findOption(item.selection)"
                        class="w-full min-w-0"
                        placeholder="Cari produk / SKU..."
                        search-placeholder="Cari nama produk, varian, atau SKU..."
                        :aria-invalid="
                          !!errors[`items.${index}.product_variant_id`]
                        "
                        @select="
                          (opt) =>
                            setSelectedOption(
                              item,
                              opt as PurchaseRequestProductOption,
                            )
                        "
                      />
                      <div
                        v-if="item.selection && findOption(item.selection)"
                        class="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground"
                      >
                        <Badge :variant="findOption(item.selection)?.can_be_sold ? 'secondary' : 'outline'" class="text-[10px]">
                          {{ findOption(item.selection)?.can_be_sold ? "Dijual" : "Non-Jual / Bahan" }}
                        </Badge>
                        <Badge
                          v-if="findOption(item.selection)?.can_be_sold && findOption(item.selection)?.is_in_branch_catalog === false"
                          variant="outline"
                          class="text-[10px]"
                        >
                          Di Luar Katalog Cabang
                        </Badge>
                        <span class="tabular-nums">
                          Stok: <strong class="text-foreground">{{ numberFormat.format(Number(item.on_hand_base_quantity) || 0) }}</strong>
                          <span v-if="stockSnapshotStale" class="ml-1 text-muted-foreground">(disegarkan saat simpan)</span>
                        </span>
                      </div>
                      <p
                        v-if="itemError(index)"
                        class="mt-1 text-xs text-destructive"
                      >
                        {{ itemError(index) }}
                      </p>
                    </td>

                    <td class="min-w-0 p-2 align-top">
                      <ComboboxSelect
                        :model-value="item.unit_id ? String(item.unit_id) : ''"
                        :options="unitOptions(item)"
                        placeholder="Pilih satuan"
                        search-placeholder="Cari satuan..."
                        :disabled="!item.selection"
                        :aria-invalid="!!errors[`items.${index}.unit_id`]"
                        @update:model-value="(val) => setSelectedUnit(item, val)"
                      />
                      <p
                        v-if="baseQuantity(item) > 0"
                        class="mt-1 text-[11px] text-muted-foreground tabular-nums"
                      >
                        = {{ numberFormat.format(baseQuantity(item)) }} satuan
                        dasar
                      </p>
                    </td>

                    <td class="min-w-0 p-2 text-right align-top">
                      <NumberField
                        :model-value="
                          item.unit_quantity === ''
                            ? undefined
                            : Number(item.unit_quantity)
                        "
                        :min="0"
                        :step="1"
                        :format-options="{ maximumFractionDigits: 4 }"
                        locale="id-ID"
                        @update:model-value="
                          (val) =>
                            (item.unit_quantity =
                              val === undefined || Number.isNaN(val) ? '' : val)
                        "
                      >
                        <NumberFieldContent>
                          <NumberFieldDecrement />
                          <NumberFieldInput
                            placeholder="0"
                            class="tabular-nums"
                            :aria-invalid="!!errors[`items.${index}.unit_quantity`]"
                          />
                          <NumberFieldIncrement />
                        </NumberFieldContent>
                      </NumberField>
                    </td>

                    <td class="min-w-0 p-2 text-right align-top">
                      <MoneyInput
                        :model-value="item.estimated_unit_price"
                        class="text-right"
                        placeholder="0"
                        :aria-invalid="!!errors[`items.${index}.estimated_unit_price`]"
                        @update:model-value="val => onPriceInput(item, val)"
                      />
                    </td>

                    <td class="min-w-0 p-2 text-right align-top">
                      <InputGroup class="bg-muted/30">
                        <InputGroupAddon><span>Rp</span></InputGroupAddon>
                        <InputGroupInput
                          :model-value="subtotalNumberFormat.format(itemSubtotal(item))"
                          readonly
                          tabindex="-1"
                          class="text-right font-medium tabular-nums"
                        />
                      </InputGroup>
                    </td>

                    <td class="min-w-0 p-2 align-top">
                      <ComboboxSelect
                        :model-value="
                          item.suggested_supplier_id
                            ? String(item.suggested_supplier_id)
                            : ''
                        "
                        :options="supplierOptions"
                        placeholder="Pilih supplier (opsional)"
                        search-placeholder="Cari supplier..."
                        @update:model-value="
                          (val) =>
                            (item.suggested_supplier_id = val
                              ? Number(val)
                              : null)
                        "
                      />
                    </td>

                    <td class="min-w-0 p-2 align-top">
                      <Input
                        v-model="item.notes"
                        placeholder="Keterangan..."
                      />
                    </td>

                    <td class="p-2 pt-2.5 text-center">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        class="size-8 text-destructive hover:bg-destructive/10"
                        :disabled="form.items.length <= 1"
                        :aria-label="`Hapus baris item ${index + 1}`"
                        @click="removeItem(index)"
                      >
                        <HugeiconsIcon :icon="Delete03Icon" aria-hidden="true" />
                      </Button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <!-- Catatan & Ringkasan PR -->
          <div class="grid min-w-0 shrink-0 grid-cols-1 gap-4 lg:grid-cols-3">
            <section class="flex min-w-0 flex-col overflow-hidden rounded-xl border lg:col-span-2">
              <header class="min-w-0 bg-primary/5 px-4 py-3">
                <h3 class="text-sm font-semibold">Catatan Purchase Request</h3>
                <p class="text-xs text-muted-foreground">
                  Tambahkan alasan permintaan atau informasi penting lainnya.
                </p>
              </header>
              <div class="min-w-0 flex-1 p-4">
                <Field class="h-full min-w-0" :data-invalid="!!errors.notes">
                  <Textarea
                    v-model="form.notes"
                    rows="4"
                    placeholder="Alasan permintaan, target penggunaan, atau informasi penting lainnya..."
                    class="w-full min-w-0 resize-y"
                    :aria-invalid="!!errors.notes"
                  />
                  <FieldError :errors="[errors.notes]" />
                </Field>
              </div>
            </section>

            <section class="flex min-w-0 flex-col overflow-hidden rounded-xl border">
              <header class="min-w-0 bg-primary/5 px-4 py-3">
                <h3 class="text-sm font-semibold">Ringkasan PR</h3>
                <p class="text-xs text-muted-foreground">
                  Estimasi nilai permintaan pembelian.
                </p>
              </header>
              <div class="flex flex-1 flex-col justify-between gap-3 p-4 text-sm">
                <div class="flex flex-col gap-2">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-muted-foreground">Jumlah Item</span>
                    <span class="font-medium tabular-nums">
                      {{ numberFormat.format(filledItemCount) }} item
                    </span>
                  </div>
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-muted-foreground">Total Qty Diminta</span>
                    <span class="font-medium tabular-nums">
                      {{ numberFormat.format(totalRequestedQty) }}
                    </span>
                  </div>
                </div>
                <div class="flex flex-col gap-2">
                  <Separator />
                  <div class="flex items-baseline justify-between gap-2 pt-1">
                    <span class="text-sm font-medium text-muted-foreground">
                      Total Estimasi
                    </span>
                    <span class="text-base font-semibold text-foreground tabular-nums">
                      {{ currencyFormat.format(estimatedTotal) }}
                    </span>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>

        <div class="flex shrink-0 items-center justify-between gap-3 border-t bg-muted/25 px-4 py-3.5 sm:px-6">
          <Button
            type="button"
            variant="outline"
            :disabled="loading"
            @click="open = false"
          >
            Batal
          </Button>
          <Button type="submit" :disabled="loading">
            <Spinner v-if="loading" data-icon="inline-start" />
            {{ isEdit ? "Simpan Perubahan" : "Simpan Draft PR" }}
          </Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
</template>
