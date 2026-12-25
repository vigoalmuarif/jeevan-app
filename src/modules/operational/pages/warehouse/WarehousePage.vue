<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useDataTable } from "@/core/composables/useDataTable";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Add01Icon, WarehouseIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/vue";
import type { DataTableFilterDef } from "@/core/types/data-table.types";
import { warehouseColumns } from "../../config/warehouse-columns.ts";
import DataTableToolbar from "@/components/data-table/DataTableToolbar.vue";
import DataTable from "@/components/data-table/DataTable.vue";
import DataTablePagination from "@/components/data-table/DataTablePagination.vue";
import type { WarehouseInfo } from "@/core/types/warehouse.types.ts";
import { toast } from "vue-sonner";
import { useCan } from "@/core/composables/useCan.ts";
import { warehouseService } from "../../services/warehouse.service.ts";
import { normalizeError } from "@/lib/errors.ts";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import { useRoute } from "vue-router";
import { onMounted } from "vue";
import { branchService } from "../../services/branch.service.ts";
import type { BranchCombobox } from "@/core/types/branch.types.ts";

const route = useRoute();
const { can } = useCan();

const statusFilter = ref<string>();
const branchFilter = ref<number | undefined>();
const selectedWarehouse = ref<WarehouseInfo>();
const branches = ref<BranchCombobox[]>();
const showDetailDialog = ref(false);
const showDeleteDialog = ref(false);
const deleteLoading = ref(false);
const loadingFetchBranch = ref(false);

const flashCreated = ref(route.query.isCreated);

const columnsAlt = warehouseColumns({
  onDelete: (warehouse) => {
    if (!can("core.warehouse.delete")) {
      return toast.warning("Whoops!, kamu tidak memiliki akses untuk menghapus data 😊");
    }
    selectedWarehouse.value = warehouse;
    showDeleteDialog.value = true;
  },
  onEdit: (warehouse) => {
    // RouterLink di menu aksi mengarahkan langsung ke halaman edit
  },
  onDetail: (warehouse) => {
    selectedWarehouse.value = warehouse;
    showDetailDialog.value = true;
  },
});

const filters: DataTableFilterDef[] = [
  {
    id: "is_active",
    label: "Status",
    value: statusFilter,
    format: (v) => (v === "1" ? "Aktif" : "Nonaktif"),
  },
  {
    id: "branch_id",
    label: "Cabang",
    value: branchFilter,
    format: (v) => {
      const branch = branches?.value?.find((b) => b.id === v);
      return branch
        ? String(`${branch.name} (${branch.code})`.replace("Cabang", ""))
        : "-";
    },
  },
];

const handleDelete = async () => {
  if (!selectedWarehouse.value) return;
  deleteLoading.value = true;

  try {
    await warehouseService.delete(selectedWarehouse.value.id);
    toast.success(
      `Gudang ${selectedWarehouse.value.name} berhasil dihapus 🎉`,
    );
    selectedWarehouse.value = undefined;
    showDeleteDialog.value = false;
    refetch();
  } catch (err) {
    const error = normalizeError(err);
    toast.error(error.message);
  } finally {
    deleteLoading.value = false;
  }
};

const {
  table,
  refetch,
  loading,
  total,
  search,
  clearFilter,
  clearAllFilters,
} = useDataTable({
  endpoint: "/warehouses",
  columns: columnsAlt,
  filters,
});

const formattedTotal = computed(() => new Intl.NumberFormat("id-ID").format(total.value));

const fetchBranches = async () => {
  loadingFetchBranch.value = true;
  try {
    const res = await branchService.combobox();
    branches.value = res.data;
  } catch (e) {
    toast.error("Gagal memuat cabang");
  } finally {
    loadingFetchBranch.value = false;
  }
};

fetchBranches();

onMounted(() => {
  if (flashCreated.value === "true") {
    toast.success("Gudang berhasil ditambahkan 🎉");
  }
});
</script>

<template>
  <main class="flex flex-col gap-6">
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div class="flex items-start gap-3">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <HugeiconsIcon :icon="WarehouseIcon" aria-hidden="true" />
        </div>
        <div class="flex flex-col gap-1">
          <h1 class="text-2xl font-semibold tracking-tight">Gudang</h1>
          <p class="text-sm text-muted-foreground">Kelola gudang fisik opsional (Gudang Cabang dan Gudang Pusat/DC). Stok masing-masing outlet sudah dikelola otomatis lewat menu Cabang.</p>
        </div>
      </div>
      <div class="flex items-center justify-between gap-3 sm:justify-end">
        <p class="text-sm text-muted-foreground" aria-live="polite"><span class="font-medium text-foreground">{{ formattedTotal }}</span> gudang</p>
        <RouterLink
          v-if="can('core.warehouse.create')"
          :to="{ name: 'operational.warehouses.create' }"
          as-child
        >
          <Button><HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" /> Tambah Gudang</Button>
        </RouterLink>
      </div>
    </header>

    <DataTableToolbar
      v-model:search="search"
      :table="table"
      :filters="filters"
      :on-clear-filter="clearFilter"
      :on-clear-all="clearAllFilters"
      :refresh="refetch"
      :loading="loading"
    >
      <template #filters>
        <Select v-model="statusFilter">
          <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="1">Aktif</SelectItem>
            <SelectItem value="0">Nonaktif</SelectItem>
          </SelectContent>
        </Select>
        <Select v-model="branchFilter" :disabled="loadingFetchBranch">
          <SelectTrigger>
            <SelectValue :placeholder="loadingFetchBranch ? 'Memuat cabang' : 'Filter Cabang'" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="branch in branches" :key="branch.id" :value="branch.id">
              {{ branch.name + " (" + branch.code + ")" }}
            </SelectItem>
          </SelectContent>
        </Select>
      </template>
    </DataTableToolbar>

    <!-- <div
      v-if="loading"
      class="rounded-xl border border-dashed bg-muted/20 px-6 py-12 text-center"
    >
      <div class="mx-auto flex max-w-md flex-col items-center gap-3">
        <div class="flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <HugeiconsIcon :icon="WarehouseIcon" class="size-6" aria-hidden="true" />
        </div>
        <div class="space-y-1.5">
          <h2 class="text-base font-semibold text-foreground">Belum ada gudang fisik</h2>
          <p class="text-xs leading-relaxed text-muted-foreground">
            Setiap cabang/outlet Anda sudah otomatis memiliki <strong>Stok Outlet</strong> sendiri untuk transaksi kasir POS &amp; pembelian. Buat gudang hanya jika Anda memiliki ruang penyimpanan terpisah atau gudang pusat (DC).
          </p>
        </div>
        <RouterLink
          v-if="can('core.warehouse.create')"
          :to="{ name: 'operational.warehouses.create' }"
          as-child
          class="mt-1"
        >
          <Button size="sm">
            <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" /> Tambah Gudang
          </Button>
        </RouterLink>
      </div>
    </div> -->

    <div>
      <DataTable :table="table" :loading="loading" />
      <DataTablePagination :table="table" :total="total" />
    </div>

    <!-- Dialog Detail Gudang -->
    <Dialog v-model:open="showDetailDialog">
      <DialogContent class="sm:max-w-lg">
        <DialogHeader>
          <div class="flex items-center gap-2">
            <DialogTitle>Detail Informasi Gudang</DialogTitle>
            <Badge
              variant="outline"
              :class="selectedWarehouse?.is_active ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'"
            >
              {{ selectedWarehouse?.is_active ? 'Aktif' : 'Nonaktif' }}
            </Badge>
          </div>
          <DialogDescription>
            Rincian kepemilikan cabang, peran lokasi (Stok Outlet / Gudang Cabang / Pusat), dan cakupan regional.
          </DialogDescription>
        </DialogHeader>

        <div v-if="selectedWarehouse" class="space-y-4 py-2 text-sm">
          <!-- Header Card Info -->
          <div class="rounded-lg border bg-muted/30 p-4 space-y-2">
            <div class="flex items-center justify-between">
              <span class="font-semibold text-base text-foreground">{{ selectedWarehouse.name }}</span>
              <span class="font-mono text-xs px-2.5 py-1 rounded bg-background border font-semibold">
                {{ selectedWarehouse.code }}
              </span>
            </div>
            <div class="flex items-center gap-2 pt-0.5">
              <Badge
                variant="outline"
                class="font-medium"
                :class="{
                  'bg-emerald-50 text-emerald-700 border-emerald-200': selectedWarehouse.category === 'branch_primary',
                  'bg-sky-50 text-sky-700 border-sky-200': selectedWarehouse.category === 'branch_secondary',
                  'bg-purple-50 text-purple-700 border-purple-200': selectedWarehouse.category === 'central_multi_region',
                  'bg-slate-100 text-slate-700 border-slate-200': !selectedWarehouse.category || selectedWarehouse.category === 'independent_regional'
                }"
              >
                {{ selectedWarehouse.category_label || (selectedWarehouse.is_main ? 'Stok Outlet (POS)' : 'Gudang Cabang') }}
              </Badge>
              <span v-if="selectedWarehouse.is_main" class="text-xs text-muted-foreground">
                (Titik potong stok transaksi kasir POS)
              </span>
            </div>
          </div>

          <!-- Grid Info Kepemilikan -->
          <div class="grid grid-cols-2 gap-3">
            <div class="rounded-lg border p-3 space-y-1">
              <span class="text-xs text-muted-foreground font-medium">Cabang Pemilik</span>
              <p class="font-medium text-foreground">
                {{ selectedWarehouse.branch_name ? `${selectedWarehouse.branch_name} (${selectedWarehouse.branch_code || ''})` : 'Gudang Mandiri / Pusat' }}
              </p>
            </div>

            <div class="rounded-lg border p-3 space-y-1">
              <span class="text-xs text-muted-foreground font-medium">Peran Lokasi</span>
              <p class="font-medium" :class="selectedWarehouse.is_main ? 'text-emerald-600 font-semibold' : 'text-muted-foreground'">
                {{ selectedWarehouse.is_main ? 'Stok Outlet (POS)' : (selectedWarehouse.branch_name ? 'Gudang Cabang' : 'Gudang Pusat (DC)') }}
              </p>
            </div>
          </div>

          <!-- Regional yang Dilayani -->
          <div class="rounded-lg border p-3 space-y-2">
            <span class="text-xs text-muted-foreground font-medium">Regional yang Dilayani</span>
            <div v-if="selectedWarehouse.regions && selectedWarehouse.regions.length > 0" class="flex flex-wrap gap-1.5">
              <Badge
                v-for="reg in selectedWarehouse.regions"
                :key="reg.id"
                variant="secondary"
                class="text-xs"
              >
                {{ reg.name }} ({{ reg.code }})
              </Badge>
            </div>
            <p v-else class="text-xs text-muted-foreground italic">Belum ada regional terdaftar</p>
          </div>

          <!-- Kontak & Alamat -->
          <div class="rounded-lg border p-3 space-y-2">
            <div class="flex items-center justify-between text-xs">
              <span class="text-muted-foreground font-medium">Nomor Telepon:</span>
              <span class="text-foreground font-medium">{{ selectedWarehouse.phone || '-' }}</span>
            </div>
            <div class="space-y-1 text-xs">
              <span class="text-muted-foreground font-medium">Alamat Fisik:</span>
              <p class="text-foreground">{{ selectedWarehouse.address || '-' }}</p>
            </div>
          </div>
        </div>

        <DialogFooter class="flex sm:justify-between items-center gap-2">
          <Button variant="outline" @click="showDetailDialog = false">
            Tutup
          </Button>
          <RouterLink
            v-if="selectedWarehouse && can('core.warehouse.update')"
            :to="{ name: 'operational.warehouses.edit', params: { id: selectedWarehouse.id } }"
            as-child
          >
            <Button>Ubah Gudang</Button>
          </RouterLink>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- Dialog Konfirmasi Hapus -->
    <AlertDialog v-model:open="showDeleteDialog">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus Gudang?</AlertDialogTitle>
          <AlertDialogDescription>
            Gudang
            <span class="text-destructive font-semibold">{{
              selectedWarehouse?.name
            }}</span>
            akan dihapus dari sistem. Pastikan tidak ada stok atau transfer aktif yang terkait dengan gudang ini.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="deleteLoading">Batal</AlertDialogCancel>
          <Button
            variant="destructive"
            @click="handleDelete"
            :disabled="deleteLoading"
          >
            <Spinner v-if="deleteLoading" />
            {{ deleteLoading ? "Menghapus..." : "Ya, Hapus" }}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </main>
</template>
