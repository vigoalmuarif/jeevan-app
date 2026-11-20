<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import {
  Add01Icon,
  Delete03Icon,
  SparklesIcon,
  Store01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/vue";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import ComboboxSelect from "@/components/ui/combobox/ComboboxSelect.vue";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import ServerComboBox from "@/components/server-combobox/ServerComboBox.vue";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import { normalizeError } from "@/lib/errors";
import { toast } from "vue-sonner";
import type { ComboboxFetcher } from "@/core/composables/useComboBox";
import { stockRequestService } from "../../services/stock-request.service";
import type {
  StockRequest,
  StockRequestOptions,
  StockRequestPayload,
  StockRequestProductOption,
} from "../../types/stock-request.types";

const open = defineModel<boolean>("open", { default: false });
const props = defineProps<{
  selectedRequest?: { id: number } | null;
  options: StockRequestOptions;
}>();
const emit = defineEmits<{ saved: [request: StockRequest] }>();

type DraftItem = {
  selection: string;
  product_variant_id: number | null;
  unit_id: number | null;
  unit_quantity: number | string;
  notes: string;
  current_stock?: number;
  source_stock?: number | null;
};

type Draft = {
  branch_id: string;
  destination_warehouse_id: string;
  source_warehouse_id: string;
  request_date: string;
  expected_date: string;
  notes: string;
  items: DraftItem[];
};

const emptyItem = (): DraftItem => ({
  selection: "",
  product_variant_id: null,
  unit_id: null,
  unit_quantity: "",
  notes: "",
});

const initialDraft = (): Draft => ({
  branch_id: "",
  destination_warehouse_id: "",
  source_warehouse_id: "",
  request_date: new Date().toISOString().slice(0, 10),
  expected_date: "",
  notes: "",
  items: [emptyItem()],
});

const form = reactive<Draft>(initialDraft());
const selectedProductOptions = reactive<Record<string, StockRequestProductOption>>({});
const loading = ref(false);
const loadingFetch = ref(false);
const loadingSuggestions = ref(false);
const errors = ref<Record<string, string[]>>({});
const generalError = ref<string>("");

const numberFormat = new Intl.NumberFormat("id-ID");

const isEdit = computed(() => !!props.selectedRequest?.id);

const branchOptions = computed(() =>
  (props.options?.branches ?? []).map((b) => ({
    label: `${b.name}${b.code ? ` (${b.code})` : ""}`,
    value: String(b.id),
  })),
);

// Filter gudang tujuan hanya yang terhubung dengan cabang yang dipilih
const destinationWarehouseOptions = computed(() => {
  if (!form.branch_id) {
    return (props.options?.warehouses ?? []).map((w) => ({
      label: `${w.name}${w.code ? ` (${w.code})` : ""}`,
      value: String(w.id),
    }));
  }
  const bId = Number(form.branch_id);
  const connectedWarehouseIds = new Set(
    (props.options?.branch_warehouses ?? [])
      .filter((bw) => Number(bw.branch_id) === bId)
      .map((bw) => Number(bw.warehouse_id)),
  );

  return (props.options?.warehouses ?? [])
    .filter((w) => connectedWarehouseIds.has(Number(w.id)))
    .map((w) => ({
      label: `${w.name}${w.code ? ` (${w.code})` : ""}`,
      value: String(w.id),
    }));
});

// Pilihan gudang asal/penyedia (tidak boleh sama dengan gudang tujuan)
const sourceWarehouseOptions = computed(() =>
  (props.options?.warehouses ?? [])
    .filter((w) => String(w.id) !== form.destination_warehouse_id)
    .map((w) => ({
      label: `${w.name}${w.code ? ` (${w.code})` : ""}`,
      value: String(w.id),
    })),
);

// Deteksi ketidaksesuaian relasi cabang & gudang
const isWarehouseBranchMismatch = computed(() => {
  if (!form.destination_warehouse_id || !form.branch_id || !props.options.branch_warehouses?.length) {
    return false;
  }
  const wId = Number(form.destination_warehouse_id);
  const bId = Number(form.branch_id);
  return !props.options.branch_warehouses.some(
    (bw) => Number(bw.warehouse_id) === wId && Number(bw.branch_id) === bId,
  );
});

// Auto-select Primary Warehouse saat Cabang dipilih
watch(
  () => form.branch_id,
  (newBranchId) => {
    if (!newBranchId || isEdit.value) return;
    const bId = Number(newBranchId);
    const primary = props.options.branch_warehouses?.find(
      (bw) => Number(bw.branch_id) === bId && bw.is_primary,
    );
    if (primary) {
      form.destination_warehouse_id = String(primary.warehouse_id);
    } else {
      const first = props.options.branch_warehouses?.find(
        (bw) => Number(bw.branch_id) === bId,
      );
      if (first) {
        form.destination_warehouse_id = String(first.warehouse_id);
      }
    }
  },
);

function getProductUnitsFetcher(item: DraftItem): ComboboxFetcher {
  return (search, params, requestOptions) => {
    return stockRequestService.searchProductOptions(
      search,
      {
        ...params,
        branch_id: form.branch_id ? Number(form.branch_id) : undefined,
        destination_warehouse_id: form.destination_warehouse_id ? Number(form.destination_warehouse_id) : undefined,
        source_warehouse_id: form.source_warehouse_id ? Number(form.source_warehouse_id) : undefined,
        exclude_variant_ids: selectedProductIds(item),
      },
      requestOptions,
    );
  };
}

function findOption(selection: string | null) {
  return selection ? selectedProductOptions[selection] : undefined;
}

function selectedProductIds(currentItem: DraftItem) {
  return form.items
    .filter((item) => item !== currentItem && item.product_variant_id)
    .map((item) => item.product_variant_id as number);
}

function setSelectedOption(item: DraftItem, option: StockRequestProductOption | null) {
  if (!option) {
    item.selection = "";
    item.product_variant_id = null;
    item.unit_id = null;
    item.current_stock = 0;
    item.source_stock = null;
    return;
  }
  item.selection = String(option.product_variant_id);
  selectedProductOptions[item.selection] = option;
  item.product_variant_id = option.product_variant_id;
  item.current_stock = option.destination_stock ?? 0;
  item.source_stock = option.source_stock ?? null;

  const baseUnit = option.units.find((u) => u.is_base) ?? option.units[0];
  item.unit_id = baseUnit?.unit_id ?? null;
}

function getUnits(selection: string | null) {
  const opt = findOption(selection);
  return opt ? opt.units : [];
}

function addItem() {
  form.items.push(emptyItem());
}

function removeItem(index: number) {
  if (form.items.length <= 1) return;
  form.items.splice(index, 1);
}

const selectedDestinationWarehouseName = computed(() => {
  return props.options?.warehouses?.find((w) => String(w.id) === form.destination_warehouse_id)?.name;
});

const selectedSourceWarehouseName = computed(() => {
  return props.options?.warehouses?.find((w) => String(w.id) === form.source_warehouse_id)?.name;
});

const hasOutOfStockWarning = computed(() => {
  if (!form.source_warehouse_id) return false;
  return form.items.some((item) => {
    if (!item.selection) return false;
    const opt = findOption(item.selection);
    if (!opt) return false;
    return (
      opt.is_assigned_to_source === false ||
      (opt.source_stock !== null && opt.source_stock <= 0) ||
      (opt.source_stock !== null && Number(item.unit_quantity) > opt.source_stock)
    );
  });
});

async function loadLowStockSuggestions() {
  if (!form.destination_warehouse_id) {
    toast.error("Pilih gudang tujuan terlebih dahulu.");
    return;
  }

  loadingSuggestions.value = true;
  try {
    const suggestions = await stockRequestService.getLowStockSuggestions(
      Number(form.destination_warehouse_id),
      form.branch_id ? Number(form.branch_id) : null,
    );

    if (!suggestions || suggestions.length === 0) {
      toast.info("Semua produk di gudang ini berada di atas batas stok minimum.");
      return;
    }

    const existing = form.items.filter((i) => i.product_variant_id !== null);

    let addedCount = 0;
    for (const sug of suggestions) {
      if (existing.some((e) => e.product_variant_id === sug.product_variant_id)) {
        continue;
      }

      const selKey = String(sug.product_variant_id);
      const opt: StockRequestProductOption = {
        selection: selKey,
        product_variant_id: sug.product_variant_id,
        product_id: 0,
        product_name: sug.product_name,
        variant_name: sug.variant_name,
        sku: sug.sku,
        destination_stock: sug.current_stock,
        source_stock: null,
        label: `${sug.product_name}${sug.variant_name ? ` / ${sug.variant_name}` : ""} · SKU ${sug.sku}`,
        units: [
          {
            unit_id: sug.unit_id ?? 1,
            unit_name: sug.unit_name || "Pcs",
            unit_code: sug.unit_code || "PCS",
            conversion_rate: sug.conversion_rate || 1,
            is_base: true,
            unit_cost: 0,
          },
        ],
      };
      selectedProductOptions[selKey] = opt;

      existing.push({
        selection: selKey,
        product_variant_id: sug.product_variant_id,
        unit_id: sug.unit_id,
        unit_quantity: sug.suggested_quantity,
        notes: `Rekomendasi stok minimum (sisa: ${sug.current_stock}, min: ${sug.min_quantity})`,
        current_stock: sug.current_stock,
        source_stock: null,
      });
      addedCount++;
    }

    form.items = existing.length > 0 ? existing : [emptyItem()];
    toast.success(`Berhasil menambahkan ${addedCount} barang yang stoknya di bawah batas aman.`);
  } catch (err) {
    const parsed = normalizeError(err);
    toast.error(parsed.message || "Gagal memuat barang stok menipis.");
  } finally {
    loadingSuggestions.value = false;
  }
}

async function fetchRequest() {
  if (!props.selectedRequest?.id) return;
  loadingFetch.value = true;
  try {
    const req = await stockRequestService.show(props.selectedRequest.id);
    form.branch_id = String(req.branch_id);
    form.destination_warehouse_id = String(req.destination_warehouse_id);
    form.source_warehouse_id = req.source_warehouse_id ? String(req.source_warehouse_id) : "";
    form.request_date = req.request_date;
    form.expected_date = req.expected_date ?? "";
    form.notes = req.notes ?? "";

    form.items = req.items.map((it) => {
      const selKey = String(it.product_variant_id);
      const opt: StockRequestProductOption = {
        selection: selKey,
        product_variant_id: it.product_variant_id,
        product_id: it.product_id ?? 0,
        product_name: it.product_name ?? "",
        variant_name: it.variant_name ?? null,
        sku: it.sku ?? "",
        destination_stock: 0,
        source_stock: null,
        label: `${it.product_name ?? ""}${it.variant_name ? ` / ${it.variant_name}` : ""} · SKU ${it.sku ?? ""}`,
        units: [
          {
            unit_id: it.unit_id,
            unit_name: it.unit_name ?? "",
            unit_code: it.unit_code ?? "",
            conversion_rate: it.conversion_rate ?? 1,
            is_base: true,
            unit_cost: 0,
          },
        ],
      };
      selectedProductOptions[selKey] = opt;

      return {
        selection: selKey,
        product_variant_id: it.product_variant_id,
        unit_id: it.unit_id,
        unit_quantity: it.unit_quantity,
        notes: it.notes ?? "",
      };
    });
  } catch (err) {
    const parsed = normalizeError(err);
    toast.error(parsed.message || "Gagal mengambil data permohonan.");
    open.value = false;
  } finally {
    loadingFetch.value = false;
  }
}

watch(
  open,
  (isOpen) => {
    if (isOpen) {
      generalError.value = "";
      errors.value = {};
      Object.assign(form, initialDraft());
      if (props.selectedRequest?.id) {
        fetchRequest();
      } else {
        if (props.options.branches?.length === 1) {
          form.branch_id = String(props.options.branches[0].id);
        }
      }
    }
  },
  { immediate: true },
);

async function submit() {
  if (isWarehouseBranchMismatch.value) {
    generalError.value = "Gudang tujuan dan cabang peminta tidak terhubung di sistem.";
    toast.error("Gudang tujuan dan cabang peminta tidak terhubung.");
    return;
  }

  loading.value = true;
  errors.value = {};
  generalError.value = "";

  const payload: StockRequestPayload = {
    branch_id: Number(form.branch_id),
    destination_warehouse_id: Number(form.destination_warehouse_id),
    source_warehouse_id: form.source_warehouse_id ? Number(form.source_warehouse_id) : null,
    request_date: form.request_date,
    expected_date: form.expected_date || null,
    notes: form.notes || null,
    items: form.items
      .filter((i) => i.product_variant_id && i.unit_id && Number(i.unit_quantity) > 0)
      .map((i) => ({
        product_variant_id: Number(i.product_variant_id),
        unit_id: Number(i.unit_id),
        unit_quantity: Number(i.unit_quantity),
        notes: i.notes || null,
      })),
  };

  try {
    let res: StockRequest;
    if (isEdit.value && props.selectedRequest?.id) {
      res = await stockRequestService.update(props.selectedRequest.id, payload);
      toast.success(`Draft permohonan ${res.document_number} berhasil diperbarui.`);
    } else {
      res = await stockRequestService.store(payload);
      toast.success(`Permintaan stok ${res.document_number} berhasil dibuat.`);
    }
    emit("saved", res);
    open.value = false;
  } catch (err) {
    const parsed = normalizeError(err);
    if (parsed.validationErrors) {
      errors.value = parsed.validationErrors;
    }
    generalError.value = parsed.message || "Gagal menyimpan permohonan stok.";
    toast.error(generalError.value);
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      class="h-[94dvh] max-h-[97dvh] w-[calc(100vw-0.5rem)] max-w-[calc(100vw-0.5rem)] gap-0 overflow-hidden p-0 sm:w-[calc(100vw-2rem)] sm:max-w-7xl flex flex-col"
    >
      <!-- Dialog Header -->
      <DialogHeader class="border-b px-4 py-4 pr-12 sm:px-6 sm:py-5 shrink-0">
        <div class="flex items-center gap-3">
          <div
            class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
          >
            <HugeiconsIcon :icon="Store01Icon" class="size-5" />
          </div>
          <div class="flex flex-col gap-1 min-w-0">
            <DialogTitle class="text-lg font-semibold text-foreground">
              {{ isEdit ? "Ubah Draft Permintaan Stok" : "Buat Permintaan Stok Cabang" }}
            </DialogTitle>
            <DialogDescription class="text-xs text-muted-foreground">
              Ajukan permohonan pengisian stok barang dari cabang ke gudang pusat / penyedia.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <div v-if="loadingFetch" class="flex flex-1 items-center justify-center py-12">
        <Spinner class="h-8 w-8 text-primary" />
      </div>

      <!-- Form Container -->
      <form
        v-else
        class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
        @submit.prevent="submit"
      >
        <div class="min-h-0 flex-1 space-y-6 overflow-y-auto overflow-x-hidden overscroll-y-contain px-4 py-5 pb-10 sm:px-6">
          <Alert v-if="generalError" variant="destructive">
            <AlertTitle>Terjadi Kesalahan</AlertTitle>
            <AlertDescription>{{ generalError }}</AlertDescription>
          </Alert>

          <Alert v-if="isWarehouseBranchMismatch" variant="destructive">
            <AlertTitle>Relasi Cabang &amp; Gudang Tidak Valid</AlertTitle>
            <AlertDescription>
              Gudang tujuan yang dipilih tidak terhubung dengan cabang peminta. Harap pilih gudang yang berada di bawah naungan cabang tersebut.
            </AlertDescription>
          </Alert>

          <!-- Section 1: Informasi Dokumen Permintaan -->
          <section class="shrink-0 overflow-hidden rounded-xl border bg-card">
            <header class="bg-primary/5 px-4 py-3 border-b">
              <h3 class="text-sm font-semibold text-foreground">Informasi Permintaan</h3>
              <p class="text-xs text-muted-foreground">
                Tentukan cabang peminta, gudang kebutuhan, dan jadwal permintaan barang.
              </p>
            </header>
            <div class="p-4 sm:p-5">
              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field :data-invalid="!!errors.branch_id">
                  <FieldLabel required>Cabang Peminta</FieldLabel>
                  <ComboboxSelect
                    v-model="form.branch_id"
                    :options="branchOptions"
                    placeholder="Pilih cabang peminta..."
                  />
                  <FieldError v-if="errors.branch_id">{{ errors.branch_id[0] }}</FieldError>
                </Field>

                <Field :data-invalid="!!errors.destination_warehouse_id">
                  <FieldLabel required>Gudang Kebutuhan (Tujuan Cabang)</FieldLabel>
                  <ComboboxSelect
                    v-model="form.destination_warehouse_id"
                    :options="destinationWarehouseOptions"
                    placeholder="Pilih gudang tujuan..."
                  />
                  <FieldError v-if="errors.destination_warehouse_id">{{ errors.destination_warehouse_id[0] }}</FieldError>
                </Field>

                <Field :data-invalid="!!errors.source_warehouse_id">
                  <FieldLabel>Gudang Penyedia (Asal / Pusat)</FieldLabel>
                  <ComboboxSelect
                    v-model="form.source_warehouse_id"
                    :options="sourceWarehouseOptions"
                    placeholder="Gudang Pusat (Default)..."
                  />
                  <FieldError v-if="errors.source_warehouse_id">{{ errors.source_warehouse_id[0] }}</FieldError>
                </Field>

                <div class="grid grid-cols-2 gap-2">
                  <Field :data-invalid="!!errors.request_date">
                    <FieldLabel required>Tgl Permintaan</FieldLabel>
                    <Input v-model="form.request_date" type="date" class="h-9 text-xs" />
                    <FieldError v-if="errors.request_date">{{ errors.request_date[0] }}</FieldError>
                  </Field>

                  <Field :data-invalid="!!errors.expected_date">
                    <FieldLabel>Target Butuh</FieldLabel>
                    <Input v-model="form.expected_date" type="date" class="h-9 text-xs" />
                    <FieldError v-if="errors.expected_date">{{ errors.expected_date[0] }}</FieldError>
                  </Field>
                </div>
              </div>
            </div>
          </section>

          <!-- Section 2: Tabel Barang Kebutuhan (Menyatu dengan Card Induk) -->
          <section class="min-w-0 shrink-0 overflow-hidden rounded-xl border bg-card">
            <header class="flex min-w-0 flex-wrap items-center justify-between gap-3 bg-muted/40 px-4 py-3 border-b">
              <div class="min-w-0">
                <h3 class="text-sm font-semibold text-foreground">Daftar Barang yang Diminta</h3>
                <p class="text-xs text-muted-foreground">
                  Pilih varian produk, satuan, dan kuantitas yang dibutuhkan.
                </p>
              </div>
              <div class="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  class="gap-1.5 text-xs text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/20"
                  :disabled="!form.destination_warehouse_id || loadingSuggestions"
                  @click="loadLowStockSuggestions"
                >
                  <Spinner v-if="loadingSuggestions" class="h-3.5 w-3.5" />
                  <HugeiconsIcon v-else :icon="SparklesIcon" class="h-3.5 w-3.5" />
                  Muat Barang Stok Menipis
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  class="gap-1.5 text-xs"
                  :disabled="!form.destination_warehouse_id"
                  @click="addItem"
                >
                  <HugeiconsIcon :icon="Add01Icon" class="h-3.5 w-3.5" />
                  Tambah Baris
                </Button>
              </div>
            </header>

            <div class="w-full min-w-0 max-w-full overflow-x-auto overflow-y-visible overscroll-x-contain">
              <table class="w-full min-w-[900px] table-fixed text-left text-xs">
                <colgroup>
                  <col class="w-[5%]" />
                  <col class="w-[42%]" />
                  <col class="w-[18%]" />
                  <col class="w-[12%]" />
                  <col class="w-[18%]" />
                  <col class="w-[5%]" />
                </colgroup>
                <thead class="border-b bg-muted/70 text-left font-medium text-muted-foreground">
                  <tr>
                    <th class="p-3 text-center">No.</th>
                    <th class="p-3">Produk / Varian</th>
                    <th class="p-3">Satuan</th>
                    <th class="p-3 text-right">Jumlah Minta</th>
                    <th class="p-3">Catatan Item</th>
                    <th class="p-3 text-center"></th>
                  </tr>
                </thead>
                <tbody class="divide-y">
                  <tr
                    v-for="(item, idx) in form.items"
                    :key="idx"
                    class="hover:bg-muted/10 align-top"
                  >
                    <td class="p-3 text-center text-muted-foreground">{{ idx + 1 }}</td>
                    <td class="p-3 align-top min-w-[280px]">
                      <ServerComboBox
                        :key="`combobox-${idx}-${form.branch_id || 'all'}-${form.destination_warehouse_id || 'all'}-${form.source_warehouse_id || 'all'}-${selectedProductIds(item).join(',')}`"
                        v-model="item.selection"
                        :fetcher="getProductUnitsFetcher(item)"
                        value-key="selection"
                        label-key="label"
                        :exclude-values="selectedProductIds(item)"
                        :initial-option="findOption(item.selection)"
                        :disabled="!form.destination_warehouse_id"
                        class="w-full min-w-0"
                        :placeholder="!form.destination_warehouse_id ? 'Pilih gudang kebutuhan terlebih dahulu...' : 'Cari produk / varian yang ada di cabang...'"
                        search-placeholder="Ketik nama produk atau SKU..."
                        :aria-invalid="!!errors[`items.${idx}.product_variant_id`]"
                        @select="(opt) => setSelectedOption(item, opt as StockRequestProductOption)"
                      />
                      <div
                        v-if="item.selection && findOption(item.selection)"
                        class="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground"
                      >
                        <span class="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[10px]">
                          Stok Cabang:
                          <strong class="text-foreground">
                            {{ numberFormat.format(findOption(item.selection)?.destination_stock ?? 0) }}
                          </strong>
                        </span>

                        <template v-if="form.source_warehouse_id">
                          <span
                            v-if="findOption(item.selection)?.is_assigned_to_source === false"
                            class="inline-flex items-center gap-1 rounded bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 px-1.5 py-0.5 text-[10px] font-medium"
                          >
                            ⚠️ Belum terdaftar di Gudang Penyuplai
                          </span>
                          <span
                            v-else-if="findOption(item.selection)?.source_stock !== null && findOption(item.selection)?.source_stock! <= 0"
                            class="inline-flex items-center gap-1 rounded bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 px-1.5 py-0.5 text-[10px] font-medium"
                          >
                            ⚠️ Stok Penyuplai Kosong (0)
                          </span>
                          <span
                            v-else-if="findOption(item.selection)?.source_stock !== null"
                            class="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[10px]"
                          >
                            Stok Pusat:
                            <strong class="text-foreground">
                              {{ numberFormat.format(findOption(item.selection)?.source_stock ?? 0) }}
                            </strong>
                          </span>

                          <span
                            v-if="findOption(item.selection)?.source_stock !== null && findOption(item.selection)?.source_stock! > 0 && Number(item.unit_quantity) > findOption(item.selection)?.source_stock!"
                            class="inline-flex items-center gap-1 rounded bg-blue-500/10 border border-blue-500/30 text-blue-700 dark:text-blue-400 px-1.5 py-0.5 text-[10px]"
                          >
                            ℹ️ Permintaan melebihi stok penyuplai
                          </span>
                        </template>
                      </div>
                      <p
                        v-if="errors[`items.${idx}.product_variant_id`]"
                        class="mt-1 text-xs text-destructive"
                      >
                        {{ errors[`items.${idx}.product_variant_id`][0] }}
                      </p>
                    </td>

                    <td class="p-3 align-top min-w-[130px]">
                      <select
                        v-model="item.unit_id"
                        class="h-9 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                        :disabled="!item.selection"
                      >
                        <option
                          v-for="u in getUnits(item.selection)"
                          :key="u.unit_id"
                          :value="u.unit_id"
                        >
                          {{ u.unit_name }} ({{ u.unit_code }})
                        </option>
                      </select>
                    </td>

                    <td class="p-3 align-top min-w-[100px]">
                      <Input
                        v-model="item.unit_quantity"
                        type="number"
                        step="any"
                        min="0.0001"
                        placeholder="0"
                        class="h-9 text-xs text-right font-medium"
                        :disabled="!item.selection"
                      />
                      <p
                        v-if="errors[`items.${idx}.unit_quantity`]"
                        class="mt-1 text-xs text-destructive"
                      >
                        {{ errors[`items.${idx}.unit_quantity`][0] }}
                      </p>
                    </td>

                    <td class="p-3 align-top min-w-[140px]">
                      <Input
                        v-model="item.notes"
                        placeholder="Catatan..."
                        class="h-9 text-xs"
                      />
                    </td>

                    <td class="p-3 text-center align-top">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        class="h-8 w-8 text-destructive hover:bg-destructive/10"
                        :disabled="form.items.length <= 1"
                        @click="removeItem(idx)"
                      >
                        <HugeiconsIcon :icon="Delete03Icon" class="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div v-if="errors.items" class="border-t p-3 bg-destructive/5 text-xs text-destructive font-medium">
              {{ errors.items[0] }}
            </div>
          </section>

          <!-- Section 3: Justifikasi & Catatan Permintaan -->
          <section class="shrink-0 overflow-hidden rounded-xl border bg-card">
            <header class="bg-primary/5 px-4 py-3 border-b flex items-center justify-between">
              <div>
                <h3 class="text-sm font-semibold text-foreground">Catatan & Justifikasi Permintaan</h3>
                <p class="text-xs text-muted-foreground">
                  Berikan alasan atau keterangan permohonan stok untuk diverifikasi oleh gudang penyedia.
                </p>
              </div>
            </header>
            <div class="p-4 sm:p-5">
              <div class="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <Field class="lg:col-span-2" :data-invalid="!!errors.notes">
                  <FieldLabel>Catatan / Alasan Permintaan (Opsional)</FieldLabel>
                  <Textarea
                    v-model="form.notes"
                    placeholder="Contoh: Stok di rak habis karena lonjakan penjualan akhir pekan, persiapan promo payday, atau pesanan khusus pelanggan..."
                    rows="3"
                    class="text-xs resize-none"
                  />
                  <FieldError v-if="errors.notes">{{ errors.notes[0] }}</FieldError>
                </Field>

                <div class="rounded-lg border bg-muted/20 p-3.5 flex flex-col justify-between text-xs space-y-2">
                  <div class="font-semibold text-foreground">Ringkasan Dokumen</div>
                  <div class="space-y-1.5 text-muted-foreground">
                    <div class="flex justify-between">
                      <span>Total Barang:</span>
                      <strong class="text-foreground">{{ form.items.filter(i => i.product_variant_id).length }} varian</strong>
                    </div>
                    <div class="flex justify-between">
                      <span>Gudang Peminta:</span>
                      <strong class="text-foreground">{{ selectedDestinationWarehouseName || '-' }}</strong>
                    </div>
                    <div class="flex justify-between">
                      <span>Gudang Penyedia:</span>
                      <strong class="text-foreground">{{ selectedSourceWarehouseName || 'Gudang Pusat' }}</strong>
                    </div>
                  </div>
                  <div v-if="hasOutOfStockWarning" class="rounded bg-amber-500/10 border border-amber-500/30 p-2 text-[11px] text-amber-700 dark:text-amber-300">
                    ⚠️ Terdapat barang yang stoknya kosong atau terbatas di gudang penyuplai. Permintaan akan diajukan sebagai kebutuhan pengadaan/backorder.
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>

        <!-- Fixed Dialog Footer -->
        <DialogFooter
          class="m-0 border-t bg-muted/20 px-4 py-3 sm:px-6 shrink-0 flex items-center justify-between"
        >
          <div class="text-xs text-muted-foreground hidden sm:block">
            Total barang: <strong class="text-foreground">{{ form.items.filter(i => i.product_variant_id).length }}</strong> baris
          </div>

          <div class="flex items-center gap-2">
            <Button type="button" variant="outline" :disabled="loading" @click="open = false">
              Batal
            </Button>
            <Button type="submit" :disabled="loading || loadingFetch">
              <Spinner v-if="loading" class="mr-2 h-4 w-4" />
              {{ isEdit ? "Perbarui Draft" : "Simpan Permintaan" }}
            </Button>
          </div>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
