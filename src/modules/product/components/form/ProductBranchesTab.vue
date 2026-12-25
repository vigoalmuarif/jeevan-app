<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { HugeiconsIcon } from "@hugeicons/vue";
import {
  AlertCircleIcon,
  Cancel01Icon,
  RefreshIcon,
  RotateLeft01Icon,
  Search01Icon,
  Store01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { toast } from "vue-sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import { normalizeError } from "@/lib/errors";
import { useCan } from "@/core/composables/useCan";
import type { ProductVariant } from "@/core/types/product.types";
import { branchService } from "@/modules/operational/services/branch.service";
import {
  productService,
  type ProductBranchAvailabilityRow,
} from "../../services/product.service";

const props = defineProps<{
  isEdit: boolean;
  canBeSold: boolean;
  productId: number | null;
  activeVariants: ProductVariant[];
  createOverrides: Record<number, "include" | "exclude">;
}>();

const emit = defineEmits<{
  "update:createOverrides": [value: Record<number, "include" | "exclude">];
}>();

const { can } = useCan();

interface UnifiedBranchRow {
  branch_id: number;
  branch_name: string;
  branch_code: string | null;
  is_main: boolean;
  variants?: ProductBranchAvailabilityRow["variants"];
}

const rows = ref<UnifiedBranchRow[]>([]);
const loading = ref(false);
const loadingMore = ref(false);
const loadError = ref("");
const search = ref("");
const currentPage = ref(1);
const lastPage = ref(1);
const totalBranches = ref(0);
const busyBranchId = ref<number | null>(null);
const selectedVariantId = ref<number | null>(null);

let searchTimer: ReturnType<typeof setTimeout> | null = null;

watch(
  () => props.activeVariants,
  (variants) => {
    if (!variants.length) {
      selectedVariantId.value = null;
      return;
    }
    const stillExists = variants.some((v) => v.id === selectedVariantId.value);
    if (!stillExists) {
      const def = variants.find((v) => v.is_default) ?? variants[0];
      selectedVariantId.value = def?.id ?? null;
    }
  },
  { immediate: true },
);

const hasMore = computed(() => currentPage.value < lastPage.value);

const canMutateEdit = computed(
  () => props.isEdit && can("product.update") && selectedVariantId.value !== null,
);

const createOverrideStats = computed(() => {
  const values = Object.values(props.createOverrides);
  return {
    included: values.filter((v) => v === "include").length,
    excluded: values.filter((v) => v === "exclude").length,
  };
});

async function fetchBranches(page = 1, append = false) {
  if (!props.canBeSold) return;
  loadError.value = "";
  if (append) loadingMore.value = true;
  else loading.value = true;

  try {
    const trimmed = search.value.trim() || undefined;
    if (props.isEdit && props.productId) {
      const res = await productService.branchAvailability(props.productId, {
        search: trimmed,
        page,
        per_page: 20,
      });
      rows.value = append ? [...rows.value, ...res.data] : res.data;
      currentPage.value = res.meta.current_page;
      lastPage.value = res.meta.last_page;
      totalBranches.value = res.meta.total;
    } else {
      const res = await branchService.getData({
        page,
        per_page: 20,
        search: trimmed,
        filter: { is_active: 1 },
        sort: "name",
      });
      const mapped: UnifiedBranchRow[] = (res.data ?? []).map((b) => ({
        branch_id: b.id,
        branch_name: b.name,
        branch_code: b.code ?? null,
        is_main: Boolean(b.is_main),
      }));
      rows.value = append ? [...rows.value, ...mapped] : mapped;
      currentPage.value = res.meta?.current_page ?? page;
      lastPage.value = res.meta?.last_page ?? page;
      totalBranches.value = res.meta?.total ?? rows.value.length;
    }
  } catch (error) {
    const message = normalizeError(error).message;
    if (!append) {
      loadError.value = message;
    }
    toast.error(`Gagal memuat daftar cabang: ${message}`);
  } finally {
    loading.value = false;
    loadingMore.value = false;
  }
}

watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    void fetchBranches(1, false);
  }, 300);
});

watch(
  () => [props.productId, props.canBeSold],
  () => {
    if (props.canBeSold) {
      void fetchBranches(1, false);
    }
  },
);

onMounted(() => {
  if (props.canBeSold) {
    void fetchBranches(1, false);
  }
});

onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer);
});

// Create mode override helpers
function getCreateState(branchId: number): "include" | "exclude" | "inherit" {
  return props.createOverrides[branchId] ?? "inherit";
}

function setCreateState(
  branchId: number,
  state: "include" | "exclude" | "inherit",
) {
  const next = { ...props.createOverrides };
  if (state === "inherit") {
    delete next[branchId];
  } else {
    next[branchId] = state;
  }
  emit("update:createOverrides", next);
}

function applyBulkCreate(state: "include" | "inherit") {
  if (state === "inherit") {
    emit("update:createOverrides", {});
    return;
  }
  const next = { ...props.createOverrides };
  for (const row of rows.value) {
    next[row.branch_id] = "include";
  }
  emit("update:createOverrides", next);
}

// Edit mode override helpers (optimistic UI update)
function getEditVariantState(row: UnifiedBranchRow) {
  if (!selectedVariantId.value || !row.variants) return null;
  return row.variants[String(selectedVariantId.value)] ?? null;
}

async function setEditState(
  row: UnifiedBranchRow,
  override: "include" | "exclude" | "inherit",
) {
  if (!selectedVariantId.value || !canMutateEdit.value) return;
  const variantId = selectedVariantId.value;
  const key = String(variantId);
  const previous = row.variants?.[key] ? { ...row.variants[key] } : null;

  // Optimistic update for instant feel
  if (row.variants) {
    row.variants[key] = {
      is_available:
        override === "include"
          ? true
          : override === "exclude"
            ? false
            : previous?.is_available ?? false,
      source:
        override === "include"
          ? "override_include"
          : override === "exclude"
            ? null
            : previous?.source ?? null,
      override_type: override === "inherit" ? null : override,
    };
  }

  busyBranchId.value = row.branch_id;
  try {
    if (override === "inherit") {
      await productService.clearVariantBranchOverride(row.branch_id, variantId);
    } else {
      await productService.includeVariantAtBranch(
        row.branch_id,
        variantId,
        override,
      );
    }
    // Sync authoritative state for current page
    await fetchBranches(currentPage.value, false);
    toast.success(
      override === "inherit"
        ? `${row.branch_name}: dikembalikan ke pengaturan otomatis.`
        : `${row.branch_name}: produk diatur ${override === "include" ? "dijual" : "tidak dijual"}.`,
    );
  } catch (error) {
    if (row.variants && previous) {
      row.variants[key] = previous;
    }
    toast.error(normalizeError(error).message);
  } finally {
    busyBranchId.value = null;
  }
}

defineExpose({
  refreshAvailability: () => fetchBranches(1, false),
});
</script>

<template>
  <div class="space-y-4">
    <!-- INTERNAL PRODUCT NOTICE -->
    <div
      v-if="!canBeSold"
      class="rounded-2xl border border-amber-500/25 bg-amber-500/[0.04] p-5 text-sm"
    >
      <div class="flex items-start gap-3">
        <HugeiconsIcon :icon="AlertCircleIcon" class="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
        <div class="space-y-1">
          <h3 class="text-sm font-semibold leading-snug text-foreground">
            Barang Khusus Internal (Tidak Tampil di Kasir)
          </h3>
          <p class="text-sm leading-relaxed text-muted-foreground">
            Pengaturan alokasi cabang dinonaktifkan karena opsi
            <strong>Tampilkan di Kasir</strong> sedang dimatikan pada tab Detail Produk.
          </p>
        </div>
      </div>
    </div>

    <!-- ALL BRANCHES SERVER-SIDE CARD -->
    <section
      v-else
      class="overflow-hidden rounded-2xl border border-border/75 bg-card shadow-2xs"
    >
      <!-- Header & Controls -->
      <div class="flex flex-col gap-4 border-b border-border/70 p-5 sm:p-6">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 class="flex items-center gap-2 text-base font-semibold leading-snug tracking-tight text-foreground">
              <HugeiconsIcon :icon="Store01Icon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
              Alokasi Produk per Cabang
              <Badge
                v-if="totalBranches > 0"
                variant="secondary"
                class="h-5 px-2 text-[11px] font-medium tabular-nums"
              >
                {{ totalBranches }} cabang
              </Badge>
            </h2>
            <p class="mt-1 text-sm leading-relaxed text-muted-foreground">
              {{
                isEdit
                  ? "Atur alokasi ketersediaan produk di setiap cabang. Setiap perubahan langsung tersimpan otomatis."
                  : "Secara otomatis, alokasi produk mengikuti pengaturan masing-masing cabang. Anda juga dapat langsung menentukan cabang mana saja yang menjual produk ini."
              }}
            </p>
          </div>

          <!-- Bulk Quick Actions (Create Mode) -->
          <div v-if="!isEdit && rows.length > 0" class="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              class="h-8 text-xs"
              @click="applyBulkCreate('include')"
            >
              <HugeiconsIcon :icon="Tick02Icon" data-icon="inline-start" class="text-emerald-600" aria-hidden="true" />
              Jual di Semua Cabang
            </Button>
            <Button
              v-if="createOverrideStats.included + createOverrideStats.excluded > 0"
              type="button"
              variant="ghost"
              size="sm"
              class="h-8 text-xs text-muted-foreground"
              @click="applyBulkCreate('inherit')"
            >
              <HugeiconsIcon :icon="RotateLeft01Icon" data-icon="inline-start" aria-hidden="true" />
              Kembalikan ke Otomatis
            </Button>
          </div>
        </div>

        <!-- Multi-Variant Selector (Edit Mode Only, when > 1 variant) -->
        <div
          v-if="isEdit && activeVariants.length > 1"
          class="flex flex-wrap items-center gap-2 rounded-xl border bg-muted/25 p-2.5"
        >
          <span class="px-1 text-xs font-medium text-muted-foreground">
            Varian aktif:
          </span>
          <button
            v-for="variant in activeVariants"
            :key="variant.id"
            type="button"
            :aria-pressed="selectedVariantId === variant.id"
            class="rounded-lg border px-2.5 py-1 text-xs font-medium transition-all"
            :class="
              selectedVariantId === variant.id
                ? 'border-primary/70 bg-primary/10 text-primary ring-1 ring-primary/20'
                : 'border-border/70 bg-card text-foreground hover:bg-muted/60'
            "
            @click="selectedVariantId = variant.id"
          >
            {{ variant.sku }}<span v-if="variant.name"> · {{ variant.name }}</span>
          </button>
        </div>

        <!-- Search Bar -->
        <div class="flex items-center gap-2">
          <div class="relative flex-1 sm:max-w-sm">
            <HugeiconsIcon :icon="Search01Icon" class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              v-model="search"
              placeholder="Cari nama atau kode cabang..."
              class="bg-background pl-9"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            class="shrink-0"
            :disabled="loading"
            title="Muat ulang daftar cabang"
            @click="fetchBranches(1, false)"
          >
            <HugeiconsIcon :icon="RefreshIcon" class="size-3.5" :class="loading ? 'animate-spin' : ''" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <!-- Loading Skeletons -->
      <div v-if="loading" class="divide-y divide-border/60 p-5 sm:p-6">
        <div
          v-for="n in 5"
          :key="n"
          class="flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
        >
          <div class="space-y-1.5">
            <Skeleton class="h-4 w-44" />
            <Skeleton class="h-3 w-28" />
          </div>
          <Skeleton class="h-8 w-52 rounded-lg" />
        </div>
      </div>

      <!-- Error State -->
      <div
        v-else-if="loadError && rows.length === 0"
        class="flex flex-col items-center justify-center px-6 py-14 text-center"
      >
        <div class="flex size-11 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <HugeiconsIcon :icon="AlertCircleIcon" class="size-5" aria-hidden="true" />
        </div>
        <p class="mt-3 text-sm font-medium text-foreground">
          Gagal memuat daftar cabang
        </p>
        <p class="mt-1 max-w-sm text-xs text-muted-foreground">
          {{ loadError }}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          class="mt-4 h-8 gap-1.5 text-xs"
          @click="fetchBranches(1, false)"
        >
          <HugeiconsIcon :icon="RefreshIcon" data-icon="inline-start" aria-hidden="true" />
          Coba Lagi
        </Button>
      </div>

      <!-- Empty State -->
      <div
        v-else-if="rows.length === 0"
        class="flex flex-col items-center justify-center px-6 py-14 text-center"
      >
        <div class="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <HugeiconsIcon :icon="Store01Icon" class="size-5" aria-hidden="true" />
        </div>
        <p class="mt-3 text-sm font-medium text-foreground">
          {{ search.trim() ? "Cabang tidak ditemukan" : "Belum ada cabang aktif" }}
        </p>
        <p class="mt-1 max-w-sm text-xs text-muted-foreground">
          {{
            search.trim()
              ? `Tidak ada cabang yang cocok dengan kata kunci "${search.trim()}".`
              : "Tambahkan cabang aktif terlebih dahulu pada menu Operasional → Cabang."
          }}
        </p>
      </div>

      <!-- Branches List -->
      <div v-else class="divide-y divide-border/60">
        <div
          v-for="row in rows"
          :key="row.branch_id"
          class="flex flex-col justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-muted/20 sm:flex-row sm:items-center sm:px-6"
        >
          <!-- Branch Info -->
          <div class="min-w-0 space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="truncate text-sm font-semibold text-foreground">
                {{ row.branch_name }}
              </span>
              <Badge
                v-if="row.branch_code"
                variant="outline"
                class="h-4.5 px-1.5 text-[10px] font-medium text-muted-foreground"
              >
                {{ row.branch_code }}
              </Badge>
              <Badge
                v-if="row.is_main"
                variant="secondary"
                class="h-4.5 px-1.5 text-[10px] font-medium"
              >
                Pusat
              </Badge>
            </div>

            <!-- Status Pill -->
            <div class="flex items-center gap-2 text-xs">
              <template v-if="isEdit">
                <span
                  v-if="getEditVariantState(row)?.is_available"
                  class="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-400"
                >
                  <span class="size-1.5 rounded-full bg-emerald-500" />
                  {{
                    getEditVariantState(row)?.override_type === "include"
                      ? "Dijual di cabang ini"
                      : "Dijual (Otomatis)"
                  }}
                </span>
                <span
                  v-else
                  class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
                  :class="
                    getEditVariantState(row)?.override_type === 'exclude'
                      ? 'border-rose-200/80 bg-rose-50 text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-400'
                      : 'border-border/70 bg-muted/60 text-muted-foreground'
                  "
                >
                  <span
                    class="size-1.5 rounded-full"
                    :class="
                      getEditVariantState(row)?.override_type === 'exclude'
                        ? 'bg-rose-500'
                        : 'bg-muted-foreground/50'
                    "
                  />
                  {{
                    getEditVariantState(row)?.override_type === "exclude"
                      ? "Tidak dijual di cabang ini"
                      : "Belum aktif di cabang ini"
                  }}
                </span>
              </template>
              <template v-else>
                <span
                  v-if="getCreateState(row.branch_id) === 'include'"
                  class="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-400"
                >
                  <span class="size-1.5 rounded-full bg-emerald-500" />
                  Akan dijual di cabang ini
                </span>
                <span
                  v-else-if="getCreateState(row.branch_id) === 'exclude'"
                  class="inline-flex items-center gap-1.5 rounded-full border border-rose-200/80 bg-rose-50 px-2.5 py-0.5 text-[11px] font-medium text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-400"
                >
                  <span class="size-1.5 rounded-full bg-rose-500" />
                  Tidak dijual di cabang ini
                </span>
                <span
                  v-else
                  class="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-muted/60 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground"
                >
                  Mengikuti pengaturan cabang
                </span>
              </template>
            </div>
          </div>

          <!-- 3-State Segmented Action Control (Restrained Executive Palette) -->
          <div class="flex shrink-0 items-center gap-2">
            <Spinner v-if="busyBranchId === row.branch_id" class="size-3.5 text-primary" />

            <!-- Create Mode Controls -->
            <div
              v-if="!isEdit"
              class="inline-flex items-center rounded-lg border border-border/80 bg-muted/40 p-0.5"
            >
              <button
                type="button"
                :aria-pressed="getCreateState(row.branch_id) === 'include'"
                class="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-all"
                :class="
                  getCreateState(row.branch_id) === 'include'
                    ? 'bg-card text-emerald-700 shadow-2xs ring-1 ring-emerald-500/30 dark:text-emerald-400'
                    : 'text-muted-foreground hover:text-foreground'
                "
                @click="setCreateState(row.branch_id, 'include')"
              >
                <HugeiconsIcon :icon="Tick02Icon" class="size-3" aria-hidden="true" />
                Dijual
              </button>
              <button
                type="button"
                :aria-pressed="getCreateState(row.branch_id) === 'inherit'"
                class="rounded-md px-2.5 py-1 text-xs font-medium transition-all"
                :class="
                  getCreateState(row.branch_id) === 'inherit'
                    ? 'bg-card text-foreground shadow-2xs ring-1 ring-border/70'
                    : 'text-muted-foreground hover:text-foreground'
                "
                @click="setCreateState(row.branch_id, 'inherit')"
              >
                Otomatis
              </button>
              <button
                type="button"
                :aria-pressed="getCreateState(row.branch_id) === 'exclude'"
                class="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-all"
                :class="
                  getCreateState(row.branch_id) === 'exclude'
                    ? 'bg-card text-rose-700 shadow-2xs ring-1 ring-rose-500/30 dark:text-rose-400'
                    : 'text-muted-foreground hover:text-foreground'
                "
                @click="setCreateState(row.branch_id, 'exclude')"
              >
                <HugeiconsIcon :icon="Cancel01Icon" class="size-3" aria-hidden="true" />
                Nonaktif
              </button>
            </div>

            <!-- Edit Mode Controls -->
            <div
              v-else-if="canMutateEdit"
              class="inline-flex items-center rounded-lg border border-border/80 bg-muted/40 p-0.5"
            >
              <button
                type="button"
                :aria-pressed="getEditVariantState(row)?.override_type === 'include'"
                :disabled="busyBranchId === row.branch_id"
                class="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-all disabled:opacity-50"
                :class="
                  getEditVariantState(row)?.override_type === 'include'
                    ? 'bg-card text-emerald-700 shadow-2xs ring-1 ring-emerald-500/30 dark:text-emerald-400'
                    : 'text-muted-foreground hover:text-foreground'
                "
                @click="setEditState(row, 'include')"
              >
                <HugeiconsIcon :icon="Tick02Icon" class="size-3" aria-hidden="true" />
                Dijual
              </button>
              <button
                type="button"
                :aria-pressed="!getEditVariantState(row)?.override_type"
                :disabled="busyBranchId === row.branch_id"
                class="rounded-md px-2.5 py-1 text-xs font-medium transition-all disabled:opacity-50"
                :class="
                  !getEditVariantState(row)?.override_type
                    ? 'bg-card text-foreground shadow-2xs ring-1 ring-border/70'
                    : 'text-muted-foreground hover:text-foreground'
                "
                @click="setEditState(row, 'inherit')"
              >
                Otomatis
              </button>
              <button
                type="button"
                :aria-pressed="getEditVariantState(row)?.override_type === 'exclude'"
                :disabled="busyBranchId === row.branch_id"
                class="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-all disabled:opacity-50"
                :class="
                  getEditVariantState(row)?.override_type === 'exclude'
                    ? 'bg-card text-rose-700 shadow-2xs ring-1 ring-rose-500/30 dark:text-rose-400'
                    : 'text-muted-foreground hover:text-foreground'
                "
                @click="setEditState(row, 'exclude')"
              >
                <HugeiconsIcon :icon="Cancel01Icon" class="size-3" aria-hidden="true" />
                Nonaktif
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Footer & Server-Side Load More -->
      <div
        v-if="!loading && rows.length > 0"
        class="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 bg-muted/20 px-5 py-3 text-xs text-muted-foreground sm:px-6"
      >
        <span class="tabular-nums">
          Menampilkan <strong>{{ rows.length }}</strong> dari
          <strong>{{ totalBranches }}</strong> cabang aktif
        </span>
        <Button
          v-if="hasMore"
          type="button"
          variant="outline"
          size="sm"
          class="h-8 text-xs"
          :disabled="loadingMore"
          @click="fetchBranches(currentPage + 1, true)"
        >
          <Spinner v-if="loadingMore" class="mr-1.5 size-3.5" />
          {{ loadingMore ? "Memuat…" : "Muat Cabang Lainnya" }}
        </Button>
      </div>
    </section>
  </div>
</template>
