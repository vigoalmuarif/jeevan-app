<script setup lang="ts">
import { computed, ref, onMounted } from "vue";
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
import { Button } from "@/components/ui/button";
import { Add01Icon, GitBranchIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/vue";
import { Store, Building2, Warehouse, CheckCircle2 } from "@lucide/vue";
import type { DataTableFilterDef } from "@/core/types/data-table.types";
import { branchColumns } from "../../config/branch-columns.ts";
import DataTableToolbar from "@/components/data-table/DataTableToolbar.vue";
import DataTable from "@/components/data-table/DataTable.vue";
import DataTablePagination from "@/components/data-table/DataTablePagination.vue";
import type { BranchInfo } from "@/core/types/branch.types.ts";
import type { Region } from "@/core/types/region.types.ts";
import { toast } from "vue-sonner";
import { useCan } from "@/core/composables/useCan.ts";
import { branchService } from "../../services/branch.service.ts";
import { regionService } from "../../services/region.service.ts";
import { normalizeError } from "@/lib/errors.ts";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import { useRoute } from "vue-router";
import BranchDetailDialog from "./BranchDetailDialog.vue";

const route = useRoute();
const { can } = useCan();

const statusFilter = ref<string>();
const regionFilter = ref<string>();
const selectedBranch = ref<BranchInfo>();
const showDeleteDialog = ref(false);
const showDetailDialog = ref(false);
const deleteLoading = ref(false);
const regions = ref<Region[]>([]);
const loadingRegions = ref(false);

const flashCreated = ref(route.query.isCreated);

const columnsAlt = branchColumns({
  onDelete: (branch) => {
    if (!can("core.branch.delete")) {
      return toast.warning("Whoops!, kamu tidak memiliki akses untuk menghapus data 😊");
    }
    selectedBranch.value = branch;
    showDeleteDialog.value = true;
  },
  onEdit: (branch) => {
    // RouterLink di menu aksi mengarahkan langsung ke halaman edit
  },
  onViewDetail: (branch) => {
    selectedBranch.value = branch;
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
    id: "region_id",
    label: "Regional",
    value: regionFilter,
    format: (v) => {
      const reg = regions.value.find((r) => String(r.id) === String(v));
      return reg ? reg.name : "-";
    },
  },
];

const handleDelete = async () => {
  if (!selectedBranch.value) return;
  deleteLoading.value = true;

  try {
    await branchService.delete(selectedBranch.value.id);
    toast.success(`Cabang ${selectedBranch.value.name} berhasil dihapus 🎉`);
    selectedBranch.value = undefined;
    showDeleteDialog.value = false;
    refetch();
  } catch (err) {
    const error = normalizeError(err);
    toast.error(error.message);
  } finally {
    deleteLoading.value = false;
  }
};

const { table, refetch, loading, total, search, clearFilter, clearAllFilters } =
  useDataTable({
    endpoint: "/branches",
    columns: columnsAlt,
    filters,
  });

const formattedTotal = computed(() => new Intl.NumberFormat("id-ID").format(total.value));

// Hitung metrik ringkas dari baris cabang yang sedang aktif dimuat
const branchStats = computed(() => {
  const rows = table.getCoreRowModel().rows.map((r) => r.original as BranchInfo);
  const activeCount = rows.filter((r) => r.is_active).length;
  const mainBranch = rows.find((r) => r.is_main);
  const totalWarehouses = rows.reduce((acc, r) => acc + (r.warehouses_count || 1), 0);

  return {
    active: activeCount,
    mainBranchName: mainBranch ? mainBranch.name : "Belum Ditentukan",
    mainBranchCode: mainBranch ? mainBranch.code : "",
    totalWarehouses,
  };
});

async function fetchRegions() {
  loadingRegions.value = true;
  try {
    regions.value = await regionService.options();
  } catch (e) {
    console.error("Gagal memuat regional", e);
  } finally {
    loadingRegions.value = false;
  }
}

onMounted(async () => {
  await fetchRegions();
  if (flashCreated.value === "true") {
    toast.success("Cabang berhasil ditambahkan 🎉");
  }
});
</script>

<template>
  <main class="flex flex-col gap-6">
    <!-- Header Section -->
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div class="flex items-start gap-3">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <HugeiconsIcon :icon="GitBranchIcon" aria-hidden="true" />
        </div>
        <div class="flex flex-col gap-1">
          <h1 class="text-2xl font-semibold tracking-tight text-foreground">Cabang & Toko</h1>
          <p class="text-sm text-muted-foreground">Kelola unit bisnis fisik, gerai kasir POS, dan alokasi gudang operasional.</p>
        </div>
      </div>
      <div class="flex items-center justify-between gap-3 sm:justify-end">
        <p class="text-sm text-muted-foreground" aria-live="polite"><span class="font-medium text-foreground">{{ formattedTotal }}</span> cabang terdaftar</p>
        <RouterLink
          v-if="can('core.branch.create')"
          :to="{ name: 'operational.branches.create' }"
          as-child
        >
          <Button><HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" /> Tambah Cabang</Button>
        </RouterLink>
      </div>
    </header>

    <!-- KPI Quick Metrics Cards (Modern High-End Layout with Enlarged Icons) -->
    <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <!-- Card 1: Total Cabang -->
      <div class="group relative overflow-hidden rounded-2xl border border-border/70 bg-card p-5 shadow-xs transition-all duration-200 hover:border-foreground/20 hover:shadow-sm">
        <div class="flex items-center justify-between gap-4">
          <div class="flex flex-col">
            <span class="text-xs font-medium uppercase tracking-wider text-muted-foreground">Total Gerai</span>
            <span class="mt-1 text-3xl font-bold tracking-tight text-foreground font-mono">{{ formattedTotal }}</span>
            <span class="mt-1 text-xs text-muted-foreground">Seluruh cabang terdaftar</span>
          </div>
          <div class="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-blue-500/10 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400 transition-transform duration-200 group-hover:scale-105">
            <Store class="size-7 stroke-[1.75]" />
          </div>
        </div>
      </div>

      <!-- Card 2: Status Aktif -->
      <div class="group relative overflow-hidden rounded-2xl border border-border/70 bg-card p-5 shadow-xs transition-all duration-200 hover:border-foreground/20 hover:shadow-sm">
        <div class="flex items-center justify-between gap-4">
          <div class="flex flex-col">
            <span class="text-xs font-medium uppercase tracking-wider text-muted-foreground">Cabang Aktif</span>
            <div class="mt-1 flex items-baseline gap-1.5">
              <span class="text-3xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400 font-mono">{{ branchStats.active }}</span>
              <span class="text-xs text-muted-foreground">/ {{ formattedTotal }}</span>
            </div>
            <span class="mt-1 text-xs text-muted-foreground">Siap transaksi kasir POS</span>
          </div>
          <div class="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400 transition-transform duration-200 group-hover:scale-105">
            <CheckCircle2 class="size-7 stroke-[1.75]" />
          </div>
        </div>
      </div>

      <!-- Card 3: Kantor Pusat (HQ) -->
      <div class="group relative overflow-hidden rounded-2xl border border-border/70 bg-card p-5 shadow-xs transition-all duration-200 hover:border-foreground/20 hover:shadow-sm">
        <div class="flex items-center justify-between gap-4">
          <div class="flex flex-col min-w-0">
            <span class="text-xs font-medium uppercase tracking-wider text-muted-foreground">Kantor Pusat (HQ)</span>
            <span class="mt-1 text-xl font-bold tracking-tight text-foreground truncate" :title="branchStats.mainBranchName">
              {{ branchStats.mainBranchName }}
            </span>
            <span class="mt-1 text-xs text-muted-foreground font-mono truncate">
              {{ branchStats.mainBranchCode ? `Prefix Nota: ${branchStats.mainBranchCode}` : 'Cabang Utama' }}
            </span>
          </div>
          <div class="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400 transition-transform duration-200 group-hover:scale-105">
            <Building2 class="size-7 stroke-[1.75]" />
          </div>
        </div>
      </div>

      <!-- Card 4: Gudang Terhubung -->
      <div class="group relative overflow-hidden rounded-2xl border border-border/70 bg-card p-5 shadow-xs transition-all duration-200 hover:border-foreground/20 hover:shadow-sm">
        <div class="flex items-center justify-between gap-4">
          <div class="flex flex-col">
            <span class="text-xs font-medium uppercase tracking-wider text-muted-foreground">Gudang Terhubung</span>
            <span class="mt-1 text-3xl font-bold tracking-tight text-foreground font-mono">{{ branchStats.totalWarehouses }}</span>
            <span class="mt-1 text-xs text-muted-foreground">Titik potong stok kasir</span>
          </div>
          <div class="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-violet-500/10 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400 transition-transform duration-200 group-hover:scale-105">
            <Warehouse class="size-7 stroke-[1.75]" />
          </div>
        </div>
      </div>
    </section>

    <!-- Toolbar & Filters -->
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
          <SelectTrigger class="h-9 w-[130px]">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="1">Aktif</SelectItem>
            <SelectItem value="0">Nonaktif</SelectItem>
          </SelectContent>
        </Select>

        <Select v-model="regionFilter" :disabled="loadingRegions">
          <SelectTrigger class="h-9 min-w-[150px]">
            <SelectValue :placeholder="loadingRegions ? 'Memuat regional...' : 'Filter Regional'" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="region in regions" :key="region.id" :value="String(region.id)">
              {{ region.name }} ({{ region.code }})
            </SelectItem>
          </SelectContent>
        </Select>
      </template>
    </DataTableToolbar>

    <!-- DataTable & Pagination -->
    <DataTable :table="table" :loading="loading" />
    <DataTablePagination :table="table" :total="total" />

    <!-- Dialog Konfirmasi Hapus Cabang -->
    <AlertDialog v-model:open="showDeleteDialog">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus Cabang?</AlertDialogTitle>
          <AlertDialogDescription>
            Cabang
            <span class="text-destructive font-semibold">{{
              selectedBranch?.name
            }}</span>
            akan dihapus. Pastikan tidak ada transaksi kasir terbuka atau karyawan yang sedang bertugas di cabang ini.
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
            {{ deleteLoading ? "Menghapus..." : "Ya, Hapus Cabang" }}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    <!-- Dialog Detail Cabang (Command Center) -->
    <BranchDetailDialog
      v-model:open="showDetailDialog"
      :branch="selectedBranch ?? null"
    />
  </main>
</template>
