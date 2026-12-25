<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import {
  CheckCircle2,
  Download,
  FileText,
  Plus,
  Truck,
  XCircle,
} from "@lucide/vue";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DateRangePicker,
  type DateRangePreset,
} from "@/components/ui/date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import DataTable from "@/components/data-table/DataTable.vue";
import DataTablePagination from "@/components/data-table/DataTablePagination.vue";
import DataTableToolbar from "@/components/data-table/DataTableToolbar.vue";
import { useCan } from "@/core/composables/useCan";
import { useDataTable } from "@/core/composables/useDataTable";
import type { DataTableFilterDef } from "@/core/types/data-table.types";
import { normalizeError } from "@/lib/errors";
import { toast } from "vue-sonner";
import {
  STOCK_TRANSFER_STATUS_META,
  stockTransferColumns,
} from "../../config/stock-transfer-columns";
import { stockTransferService } from "../../services/stock-transfer.service";
import type {
  StockTransferListItem,
  StockTransferOptions,
  StockTransferStatus,
  StockTransferSummary,
} from "../../types/stock-transfer.types";
import StockTransferDetailDialog from "./StockTransferDetailDialog.vue";
import StockTransferFormDialog from "./StockTransferFormDialog.vue";

const route = useRoute();
const { can } = useCan();

const options = ref<StockTransferOptions>({
  warehouses: [],
  from_warehouses: [],
  can_view_cost: false,
});
const optionsLoading = ref(false);
const exporting = ref(false);

const summary = ref<StockTransferSummary | null>(null);
const summaryLoading = ref(false);

const showForm = ref(false);
const showDetail = ref(false);
const showDeleteDialog = ref(false);
const deleting = ref(false);
const selected = ref<StockTransferListItem>();
const deleteTarget = ref<StockTransferListItem | null>(null);
const detailId = ref<number>();

const dateFromFilter = ref<string>();
const dateToFilter = ref<string>();
const fromWarehouseFilter = ref<string>();
const toWarehouseFilter = ref<string>();
const statusFilter = ref<string>();

const intFmt = new Intl.NumberFormat("id-ID");

function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const datePresets = computed<DateRangePreset[]>(() => {
  const today = new Date();
  const todayIso = toLocalIsoDate(today);
  const monthStartIso = toLocalIsoDate(
    new Date(today.getFullYear(), today.getMonth(), 1),
  );
  const d7 = new Date(today);
  d7.setDate(d7.getDate() - 6);
  const d30 = new Date(today);
  d30.setDate(d30.getDate() - 29);

  return [
    { label: "Hari Ini", from: todayIso, to: todayIso },
    { label: "7 Hari Terakhir", from: toLocalIsoDate(d7), to: todayIso },
    { label: "30 Hari Terakhir", from: toLocalIsoDate(d30), to: todayIso },
    { label: "Bulan Ini", from: monthStartIso, to: todayIso },
    { label: "Semua Tanggal", from: null, to: null },
  ];
});

const filters: DataTableFilterDef[] = [
  { id: "date_from", label: "Dari", value: dateFromFilter, format: (v) => v },
  { id: "date_to", label: "Sampai", value: dateToFilter, format: (v) => v },
  {
    id: "from_warehouse_id",
    label: "Gudang Asal",
    value: fromWarehouseFilter,
    format: (v) =>
      options.value.warehouses.find((w) => String(w.id) === v)?.name ?? v,
  },
  {
    id: "to_warehouse_id",
    label: "Gudang Tujuan",
    value: toWarehouseFilter,
    format: (v) =>
      options.value.warehouses.find((w) => String(w.id) === v)?.name ?? v,
  },
  {
    id: "status",
    label: "Status",
    value: statusFilter,
    format: (v) =>
      STOCK_TRANSFER_STATUS_META[v as StockTransferStatus]?.label ?? v,
  },
];

const columns = stockTransferColumns({
  onShow: openDetail,
  onEdit: (row) => {
    selected.value = row;
    showForm.value = true;
  },
  onDelete: (row) => {
    deleteTarget.value = row;
    showDeleteDialog.value = true;
  },
});

const { table, refetch, loading, total, search, clearFilter, clearAllFilters } =
  useDataTable({
    endpoint: "/stock-transfers",
    columns,
    filters,
  });

const formattedTotal = computed(() => intFmt.format(total.value));

function buildActiveFilterParams(): Record<string, string> {
  const params: Record<string, string> = {};
  if (search.value.trim()) params["filter[search]"] = search.value.trim();
  if (dateFromFilter.value) params["filter[date_from]"] = dateFromFilter.value;
  if (dateToFilter.value) params["filter[date_to]"] = dateToFilter.value;
  if (fromWarehouseFilter.value)
    params["filter[from_warehouse_id]"] = fromWarehouseFilter.value;
  if (toWarehouseFilter.value)
    params["filter[to_warehouse_id]"] = toWarehouseFilter.value;
  if (statusFilter.value) params["filter[status]"] = statusFilter.value;
  return params;
}

async function loadOptions() {
  optionsLoading.value = true;
  try {
    options.value = await stockTransferService.getOptions();
  } catch (err) {
    toast.error(normalizeError(err).message || "Gagal memuat opsi gudang.");
  } finally {
    optionsLoading.value = false;
  }
}

async function loadSummary() {
  summaryLoading.value = true;
  try {
    summary.value = await stockTransferService.getSummary(
      buildActiveFilterParams(),
    );
  } catch {
    // Non-fatal; KPI cards fall back to dashes
  } finally {
    summaryLoading.value = false;
  }
}

function refreshAll() {
  refetch();
  void loadSummary();
}

function openCreate() {
  selected.value = undefined;
  showForm.value = true;
}

function openDetail(row: StockTransferListItem) {
  detailId.value = row.id;
  showDetail.value = true;
}

function handleEditFromDetail(transferId: number) {
  showDetail.value = false;
  selected.value = { id: transferId } as StockTransferListItem;
  showForm.value = true;
}

async function confirmDelete() {
  if (!deleteTarget.value) return;
  deleting.value = true;
  try {
    await stockTransferService.destroy(deleteTarget.value.id);
    toast.success("Draft transfer stok berhasil dihapus.");
    showDeleteDialog.value = false;
    deleteTarget.value = null;
    refreshAll();
  } catch (err) {
    toast.error(
      normalizeError(err).message || "Gagal menghapus draft transfer stok.",
    );
  } finally {
    deleting.value = false;
  }
}

async function handleExportCsv() {
  exporting.value = true;
  try {
    await stockTransferService.exportCsv(buildActiveFilterParams());
    toast.success("File CSV transfer stok berhasil diunduh.");
  } catch (err) {
    toast.error(
      normalizeError(err).message || "Gagal mengekspor transfer stok.",
    );
  } finally {
    exporting.value = false;
  }
}

function toggleStatusQuickFilter(target?: StockTransferStatus) {
  if (!target) {
    statusFilter.value = undefined;
    return;
  }
  statusFilter.value = statusFilter.value === target ? undefined : target;
}

let summarySearchTimer: ReturnType<typeof setTimeout> | null = null;
watch(search, () => {
  if (summarySearchTimer) clearTimeout(summarySearchTimer);
  summarySearchTimer = setTimeout(() => {
    void loadSummary();
  }, 300);
});

watch(
  [
    dateFromFilter,
    dateToFilter,
    fromWarehouseFilter,
    toWarehouseFilter,
    statusFilter,
  ],
  () => {
    void loadSummary();
  },
);

onMounted(() => {
  void loadOptions();
  void loadSummary();

  const highlight = Number(route.query.highlight ?? route.query.id ?? 0);
  if (highlight > 0) {
    detailId.value = highlight;
    showDetail.value = true;
  }
});
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <div
      class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div class="space-y-1">
        <div class="flex items-center gap-2.5">
          <h1 class="text-2xl font-bold tracking-tight text-foreground">
            Transfer Stok
          </h1>
          <span
            class="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground tabular-nums"
          >
            {{ formattedTotal }}
          </span>
        </div>
        <p class="text-sm text-muted-foreground">
          Perpindahan persediaan dua langkah antar gudang dengan HPP terkunci
          saat pengiriman dan penerimaan terverifikasi.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          :disabled="exporting || loading"
          @click="handleExportCsv"
        >
          <Download class="mr-2 size-4" />
          {{ exporting ? "Mengekspor..." : "Export CSV" }}
        </Button>
        <Button v-if="can('inventory.transfer.create')" @click="openCreate">
          <Plus class="mr-2 size-4" />
          Buat Transfer
        </Button>
      </div>
    </div>

    <!-- KPI Cards -->
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <button
        type="button"
        class="rounded-xl border border-border/70 bg-card p-4 text-left shadow-2xs transition-colors hover:border-primary/40"
        :class="{ 'ring-2 ring-primary/30 border-primary/50': !statusFilter }"
        @click="toggleStatusQuickFilter(undefined)"
      >
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground"
            >Total Dokumen</span
          >
          <FileText class="size-4 text-muted-foreground" />
        </div>
        <div
          class="mt-2 text-2xl font-bold tracking-tight text-foreground tabular-nums"
        >
          {{
            summaryLoading ? "..." : intFmt.format(summary?.total_count ?? 0)
          }}
        </div>
        <p class="mt-1 text-xs text-muted-foreground tabular-nums">
          Draft:
          {{
            summaryLoading ? "..." : intFmt.format(summary?.draft_count ?? 0)
          }}
        </p>
      </button>

      <button
        type="button"
        class="rounded-xl border border-border/70 bg-card p-4 text-left shadow-2xs transition-colors hover:border-amber-500/40"
        :class="{
          'ring-2 ring-amber-500/30 border-amber-500/50':
            statusFilter === 'shipped',
        }"
        @click="toggleStatusQuickFilter('shipped')"
      >
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground"
            >Dalam Pengiriman</span
          >
          <Truck class="size-4 text-amber-600 dark:text-amber-400" />
        </div>
        <div
          class="mt-2 text-2xl font-bold tracking-tight text-foreground tabular-nums"
        >
          {{
            summaryLoading ? "..." : intFmt.format(summary?.shipped_count ?? 0)
          }}
        </div>
        <p class="mt-1 text-xs text-muted-foreground">
          Menunggu konfirmasi gudang tujuan
        </p>
      </button>

      <button
        type="button"
        class="rounded-xl border border-border/70 bg-card p-4 text-left shadow-2xs transition-colors hover:border-emerald-500/40"
        :class="{
          'ring-2 ring-emerald-500/30 border-emerald-500/50':
            statusFilter === 'received',
        }"
        @click="toggleStatusQuickFilter('received')"
      >
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground"
            >Diterima</span
          >
          <CheckCircle2 class="size-4 text-emerald-600 dark:text-emerald-400" />
        </div>
        <div
          class="mt-2 text-2xl font-bold tracking-tight text-foreground tabular-nums"
        >
          {{
            summaryLoading ? "..." : intFmt.format(summary?.received_count ?? 0)
          }}
        </div>
        <p class="mt-1 text-xs text-muted-foreground tabular-nums">
          Selisih terima:
          {{
            summaryLoading ? "..." : intFmt.format(summary?.variance_count ?? 0)
          }}
        </p>
      </button>

      <button
        type="button"
        class="rounded-xl border border-border/70 bg-card p-4 text-left shadow-2xs transition-colors hover:border-destructive/40"
        :class="{
          'ring-2 ring-destructive/30 border-destructive/50':
            statusFilter === 'cancelled',
        }"
        @click="toggleStatusQuickFilter('cancelled')"
      >
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground"
            >Dibatalkan</span
          >
          <XCircle class="size-4 text-destructive" />
        </div>
        <div
          class="mt-2 text-2xl font-bold tracking-tight text-foreground tabular-nums"
        >
          {{
            summaryLoading
              ? "..."
              : intFmt.format(summary?.cancelled_count ?? 0)
          }}
        </div>
        <p class="mt-1 text-xs text-muted-foreground">
          Draft atau batal saat pengiriman
        </p>
      </button>
    </div>

    <!-- Table & Toolbar -->
    <div class="space-y-4">
      <DataTableToolbar
        v-model:search="search"
        :table="table"
        search-placeholder="Cari nomor dokumen, permintaan stok, gudang, catatan..."
        :filters="filters"
        :on-clear-filter="clearFilter"
        :on-clear-all="clearAllFilters"
        :refresh="refreshAll"
        :loading="loading || optionsLoading"
      >
        <template #filters>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <DateRangePicker
              v-model:date-from="dateFromFilter"
              v-model:date-to="dateToFilter"
              :presets="datePresets"
            />

            <Select
              :model-value="fromWarehouseFilter ?? 'all'"
              :disabled="optionsLoading"
              @update:model-value="
                (val) =>
                  (fromWarehouseFilter =
                    val === 'all' ? undefined : String(val))
              "
            >
              <SelectTrigger class="w-full">
                <SelectValue placeholder="Semua Gudang Asal" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Gudang Asal</SelectItem>
                <SelectItem
                  v-for="w in options.warehouses"
                  :key="w.id"
                  :value="String(w.id)"
                >
                  {{ w.name }}
                  <span
                    v-if="w.role_label"
                    class="text-xs text-muted-foreground"
                  >
                    ({{ w.role_label }})</span
                  >
                </SelectItem>
              </SelectContent>
            </Select>

            <Select
              :model-value="toWarehouseFilter ?? 'all'"
              :disabled="optionsLoading"
              @update:model-value="
                (val) =>
                  (toWarehouseFilter = val === 'all' ? undefined : String(val))
              "
            >
              <SelectTrigger class="w-full">
                <SelectValue placeholder="Semua Gudang Tujuan" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Gudang Tujuan</SelectItem>
                <SelectItem
                  v-for="w in options.warehouses"
                  :key="w.id"
                  :value="String(w.id)"
                >
                  {{ w.name }}
                  <span
                    v-if="w.role_label"
                    class="text-xs text-muted-foreground"
                  >
                    ({{ w.role_label }})</span
                  >
                </SelectItem>
              </SelectContent>
            </Select>

            <Select
              :model-value="statusFilter ?? 'all'"
              @update:model-value="
                (val) =>
                  (statusFilter = val === 'all' ? undefined : String(val))
              "
            >
              <SelectTrigger class="w-full">
                <SelectValue placeholder="Semua Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Status</SelectItem>
                <SelectItem
                  v-for="(meta, key) in STOCK_TRANSFER_STATUS_META"
                  :key="key"
                  :value="key"
                >
                  {{ meta.label }}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </template>
      </DataTableToolbar>

      <DataTable
        :table="table"
        :loading="loading"
        empty-text="Belum ada data transfer stok."
      />

      <DataTablePagination :table="table" :total="total" />
    </div>

    <!-- Form Dialog -->
    <StockTransferFormDialog
      v-model:open="showForm"
      :transfer-id="selected?.id"
      :options="options"
      @saved="refreshAll"
    />

    <!-- Detail Dialog -->
    <StockTransferDetailDialog
      v-model:open="showDetail"
      :transfer-id="detailId"
      @changed="refreshAll"
      @edit="handleEditFromDetail"
    />

    <!-- Delete Confirmation AlertDialog -->
    <AlertDialog v-model:open="showDeleteDialog">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus Draft Transfer Stok?</AlertDialogTitle>
          <AlertDialogDescription>
            Draft
            <span class="font-semibold text-foreground">{{
              deleteTarget?.document_number
            }}</span>
            akan dihapus secara permanen.
            <template v-if="deleteTarget?.stock_request_number">
              Karena dokumen ini terhubung ke Permintaan Stok
              <span class="font-semibold text-foreground">{{
                deleteTarget.stock_request_number
              }}</span
              >, kuota pemenuhan pada permintaan terkait akan dikembalikan
              otomatis.
            </template>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="deleting">Batal</AlertDialogCancel>
          <Button
            variant="destructive"
            :disabled="deleting"
            @click="confirmDelete"
          >
            {{ deleting ? "Menghapus..." : "Ya, Hapus Draft" }}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
