<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useRouter } from "vue-router";
import {
  Check,
  Copy,
  ExternalLink,
  Package,
  Pencil,
  RefreshCw,
  Search,
} from "@lucide/vue";
import { toast } from "vue-sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import { normalizeError } from "@/lib/errors";
import { useCan } from "@/core/composables/useCan";
import { supplierService } from "../../services/supplier.service";
import type {
  Supplier,
  SupplierListItem,
  SupplierProductItem,
} from "@/core/types/supplier.types";

const props = defineProps<{
  selectedSupplier?: SupplierListItem;
}>();

const router = useRouter();
const { can } = useCan();
const open = defineModel<boolean>("open", { default: false });
const activeTab = ref<"info" | "products">("info");
const supplier = ref<Supplier | null>(null);
const loading = ref(false);
const errorMessage = ref("");
const copiedKey = ref<string | null>(null);
let requestSequence = 0;
let copyTimer: ReturnType<typeof setTimeout> | null = null;

// Server-side lazy-loaded products state
const productsLoaded = ref(false);
const productsLoading = ref(false);
const productsLoadingMore = ref(false);
const productsError = ref("");
const productsSearch = ref("");
const products = ref<SupplierProductItem[]>([]);
const productsPage = ref(1);
const productsLastPage = ref(1);
const productsTotal = ref(0);
let productsRequestSeq = 0;
let searchTimer: ReturnType<typeof setTimeout> | null = null;

const initials = computed(() => {
  const words =
    (supplier.value?.name || props.selectedSupplier?.name || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
  return (
    words
      .slice(0, 2)
      .map((w) => w.charAt(0).toUpperCase())
      .join("") || "S"
  );
});

const supplierAddress = computed(() => {
  if (!supplier.value) return "";
  return [
    supplier.value.address,
    supplier.value.region?.nama,
    supplier.value.postal_code,
  ]
    .filter((part) => typeof part === "string" && part.trim().length > 0)
    .join(", ");
});

const hasMoreProducts = computed(() => productsPage.value < productsLastPage.value);
const badgeProductCount = computed(() =>
  productsLoaded.value && !productsSearch.value.trim()
    ? productsTotal.value
    : supplier.value?.products_count ?? props.selectedSupplier?.products_count ?? 0,
);

function hasText(value?: string | number | null): boolean {
  return value !== null && value !== undefined && String(value).trim() !== "";
}

function formatDate(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function formatRupiah(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

async function copyValue(key: string, value: string, label: string) {
  try {
    await navigator.clipboard.writeText(value);
    copiedKey.value = key;
    toast.success(`${label} berhasil disalin.`);
    if (copyTimer) clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      copiedKey.value = null;
    }, 1800);
  } catch {
    toast.error("Gagal menyalin ke clipboard.");
  }
}

function goToEdit() {
  if (!supplier.value) return;
  open.value = false;
  void router.push({
    name: "partner.suppliers.edit",
    params: { id: supplier.value.id },
  });
}

function openProductInNewTab(productId: number) {
  const resolved = router.resolve({
    name: "products.edit",
    params: { productId },
  });
  window.open(resolved.href, "_blank", "noopener,noreferrer");
}

function resetProductsState() {
  productsRequestSeq += 1;
  productsLoaded.value = false;
  productsLoading.value = false;
  productsLoadingMore.value = false;
  productsError.value = "";
  productsSearch.value = "";
  products.value = [];
  productsPage.value = 1;
  productsLastPage.value = 1;
  productsTotal.value = 0;
  if (searchTimer) {
    clearTimeout(searchTimer);
    searchTimer = null;
  }
}

async function fetchSupplier(): Promise<void> {
  const supplierId = props.selectedSupplier?.id;
  const currentRequest = ++requestSequence;

  supplier.value = null;
  errorMessage.value = "";

  if (!supplierId) {
    errorMessage.value = "Data pemasok tidak ditemukan.";
    return;
  }

  loading.value = true;
  try {
    const response = await supplierService.edit(supplierId);
    if (currentRequest === requestSequence && open.value) {
      supplier.value = response.data;
    }
  } catch (error) {
    if (currentRequest === requestSequence && open.value) {
      errorMessage.value = normalizeError(error).message;
    }
  } finally {
    if (currentRequest === requestSequence) {
      loading.value = false;
    }
  }
}

async function fetchSupplierProducts(page = 1, append = false): Promise<void> {
  const supplierId = props.selectedSupplier?.id;
  if (!supplierId) return;

  const currentSeq = ++productsRequestSeq;
  productsError.value = "";
  if (append) productsLoadingMore.value = true;
  else productsLoading.value = true;

  try {
    const res = await supplierService.getProducts(supplierId, {
      search: productsSearch.value.trim() || undefined,
      page,
      per_page: 10,
    });
    if (currentSeq !== productsRequestSeq || !open.value) return;

    products.value = append ? [...products.value, ...res.data] : res.data;
    productsPage.value = res.meta.current_page;
    productsLastPage.value = res.meta.last_page;
    productsTotal.value = res.meta.total;
    productsLoaded.value = true;
  } catch (error) {
    if (currentSeq !== productsRequestSeq || !open.value) return;
    productsError.value = normalizeError(error).message;
  } finally {
    if (currentSeq === productsRequestSeq) {
      productsLoading.value = false;
      productsLoadingMore.value = false;
    }
  }
}

function selectTab(tab: "info" | "products") {
  activeTab.value = tab;
  if (tab === "products" && !productsLoaded.value && !productsLoading.value) {
    void fetchSupplierProducts(1, false);
  }
}

watch(productsSearch, () => {
  if (activeTab.value !== "products" || !open.value) return;
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    void fetchSupplierProducts(1, false);
  }, 300);
});

watch([open, () => props.selectedSupplier?.id], ([isOpen]) => {
  activeTab.value = "info";
  copiedKey.value = null;
  resetProductsState();
  if (isOpen) {
    void fetchSupplier();
    return;
  }

  requestSequence += 1;
  loading.value = false;
  supplier.value = null;
  errorMessage.value = "";
});

onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer);
  if (copyTimer) clearTimeout(copyTimer);
});
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      class="flex max-h-[88dvh] max-w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
    >
      <!-- EXECUTIVE HEADER -->
      <DialogHeader class="shrink-0 px-6 pb-4 pt-5 pr-12 text-left">
        <div class="flex items-start justify-between gap-4">
          <div class="flex min-w-0 items-center gap-3.5">
            <div
              class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-sm font-semibold text-primary"
            >
              {{ initials }}
            </div>
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <DialogTitle class="truncate text-base font-semibold tracking-tight text-foreground sm:text-lg">
                  {{ supplier?.name || selectedSupplier?.name || "Detail Pemasok" }}
                </DialogTitle>
                <Badge
                  v-if="supplier"
                  variant="outline"
                  class="h-5 px-2 text-[11px] font-medium"
                  :class="
                    supplier.is_active
                      ? 'border-emerald-200/80 bg-emerald-50 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-400'
                      : 'border-border/70 bg-muted/60 text-muted-foreground'
                  "
                >
                  {{ supplier.is_active ? "Aktif" : "Nonaktif" }}
                </Badge>
              </div>
              <DialogDescription class="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span v-if="supplier?.code || selectedSupplier?.code">
                  Kode {{ supplier?.code || selectedSupplier?.code }}
                </span>
                <span v-if="supplier?.contact_person">·</span>
                <span v-if="supplier?.contact_person">
                  PIC: {{ supplier.contact_person }}
                </span>
              </DialogDescription>
            </div>
          </div>

          <Button
            v-if="supplier && can('partner.supplier.update')"
            type="button"
            variant="outline"
            size="sm"
            class="hidden h-8 shrink-0 gap-1.5 text-xs sm:inline-flex"
            @click="goToEdit"
          >
            <Pencil class="size-3.5" />
            Ubah
          </Button>
        </div>

        <!-- 3-METRIC QUICK SUMMARY STRIP -->
        <div
          v-if="!loading && supplier"
          class="mt-4 grid grid-cols-3 divide-x divide-border/70 rounded-xl border border-border/70 bg-muted/30 py-2.5"
        >
          <button
            type="button"
            class="flex flex-col items-start px-3.5 text-left transition hover:opacity-80"
            @click="selectTab('products')"
          >
            <span class="text-[11px] text-muted-foreground">Total Barang</span>
            <span class="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
              {{ badgeProductCount }} barang
            </span>
          </button>
          <div class="flex flex-col px-3.5">
            <span class="text-[11px] text-muted-foreground">Termin Bayar</span>
            <span class="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
              {{
                supplier.payment_term_days != null
                  ? `${supplier.payment_term_days} hari`
                  : "Tunai"
              }}
            </span>
          </div>
          <div class="flex min-w-0 flex-col px-3.5">
            <span class="text-[11px] text-muted-foreground">Telepon</span>
            <span class="mt-0.5 truncate text-sm font-semibold text-foreground">
              {{ hasText(supplier.phone) ? supplier.phone : "—" }}
            </span>
          </div>
        </div>
      </DialogHeader>

      <!-- SINGLE CLEAN UNDERLINE TAB BAR -->
      <nav
        v-if="!loading && supplier"
        aria-label="Navigasi detail pemasok"
        class="flex shrink-0 items-center gap-1 border-b border-border/75 px-6"
      >
        <button
          type="button"
          class="inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-xs font-medium transition-colors sm:text-sm"
          :class="
            activeTab === 'info'
              ? 'border-primary text-foreground'
              : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground'
          "
          @click="selectTab('info')"
        >
          Informasi Pemasok
        </button>
        <button
          type="button"
          class="inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-xs font-medium transition-colors sm:text-sm"
          :class="
            activeTab === 'products'
              ? 'border-primary text-foreground'
              : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground'
          "
          @click="selectTab('products')"
        >
          <Package class="size-3.5" />
          <span>Daftar Barang</span>
          <span
            class="rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums"
            :class="
              activeTab === 'products'
                ? 'bg-primary/10 text-primary'
                : 'bg-muted text-muted-foreground'
            "
          >
            {{ badgeProductCount }}
          </span>
        </button>
      </nav>

      <!-- BODY -->
      <div class="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        <!-- LOADING SKELETON -->
        <div v-if="loading" class="space-y-5" aria-label="Memuat detail pemasok">
          <Skeleton class="h-14 w-full rounded-xl" />
          <div class="grid gap-6 sm:grid-cols-2">
            <div v-for="col in 2" :key="col" class="space-y-3.5">
              <Skeleton class="h-3.5 w-28" />
              <div v-for="row in 4" :key="row" class="space-y-1.5">
                <Skeleton class="h-3 w-20" />
                <Skeleton class="h-4 w-44" />
              </div>
            </div>
          </div>
        </div>

        <!-- ERROR STATE -->
        <Alert v-else-if="errorMessage" variant="destructive">
          <AlertTitle>Detail pemasok belum dapat dimuat</AlertTitle>
          <AlertDescription class="flex flex-wrap items-center justify-between gap-2">
            <span>{{ errorMessage }}</span>
            <Button variant="outline" size="sm" @click="fetchSupplier">
              Coba lagi
            </Button>
          </AlertDescription>
        </Alert>

        <!-- TAB 1: CLEAN KEY-VALUE SECTIONS (No Heavy Card-in-Card Clutter) -->
        <div v-else-if="supplier && activeTab === 'info'" class="space-y-6">
          <div class="grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2">
            <!-- Section: Kontak & Alamat -->
            <section class="space-y-3.5">
              <h3 class="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                Kontak &amp; Alamat
              </h3>
              <dl class="space-y-3 text-sm">
                <div>
                  <dt class="text-xs text-muted-foreground">Penanggung Jawab</dt>
                  <dd
                    class="mt-0.5 font-medium"
                    :class="hasText(supplier.contact_person) ? 'text-foreground' : 'text-muted-foreground/60'"
                  >
                    {{ hasText(supplier.contact_person) ? supplier.contact_person : "—" }}
                  </dd>
                </div>

                <div>
                  <dt class="text-xs text-muted-foreground">Nomor Telepon</dt>
                  <dd class="mt-0.5 flex items-center gap-2">
                    <template v-if="hasText(supplier.phone)">
                      <a
                        :href="`tel:${supplier.phone}`"
                        class="font-medium text-primary underline-offset-4 hover:underline"
                      >
                        {{ supplier.phone }}
                      </a>
                      <button
                        type="button"
                        class="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground"
                        title="Salin nomor telepon"
                        @click="copyValue('phone', String(supplier.phone), 'Nomor telepon')"
                      >
                        <Check v-if="copiedKey === 'phone'" class="size-3.5 text-emerald-600" />
                        <Copy v-else class="size-3" />
                      </button>
                    </template>
                    <span v-else class="font-medium text-muted-foreground/60">—</span>
                  </dd>
                </div>

                <div>
                  <dt class="text-xs text-muted-foreground">Email</dt>
                  <dd class="mt-0.5">
                    <a
                      v-if="hasText(supplier.email)"
                      :href="`mailto:${supplier.email}`"
                      class="break-all font-medium text-primary underline-offset-4 hover:underline"
                    >
                      {{ supplier.email }}
                    </a>
                    <span v-else class="font-medium text-muted-foreground/60">—</span>
                  </dd>
                </div>

                <div>
                  <dt class="text-xs text-muted-foreground">Alamat</dt>
                  <dd
                    class="mt-0.5 leading-relaxed font-medium"
                    :class="hasText(supplierAddress) ? 'text-foreground' : 'text-muted-foreground/60'"
                  >
                    {{ hasText(supplierAddress) ? supplierAddress : "—" }}
                  </dd>
                </div>

                <div>
                  <dt class="text-xs text-muted-foreground">NPWP</dt>
                  <dd
                    class="mt-0.5 font-medium"
                    :class="hasText(supplier.tax_id) ? 'text-foreground' : 'text-muted-foreground/60'"
                  >
                    {{ hasText(supplier.tax_id) ? supplier.tax_id : "—" }}
                  </dd>
                </div>
              </dl>
            </section>

            <!-- Section: Pembayaran & Rekening -->
            <section class="space-y-3.5">
              <h3 class="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                Pembayaran &amp; Rekening
              </h3>
              <dl class="space-y-3 text-sm">
                <div>
                  <dt class="text-xs text-muted-foreground">Jatuh Tempo Pembayaran</dt>
                  <dd
                    class="mt-0.5 font-medium"
                    :class="supplier.payment_term_days != null ? 'text-foreground' : 'text-muted-foreground/60'"
                  >
                    {{
                      supplier.payment_term_days != null
                        ? `${supplier.payment_term_days} hari`
                        : "—"
                    }}
                  </dd>
                </div>

                <div>
                  <dt class="text-xs text-muted-foreground">Nama Bank</dt>
                  <dd
                    class="mt-0.5 font-medium"
                    :class="hasText(supplier.bank_name) ? 'text-foreground' : 'text-muted-foreground/60'"
                  >
                    {{ hasText(supplier.bank_name) ? supplier.bank_name : "—" }}
                  </dd>
                </div>

                <div>
                  <dt class="text-xs text-muted-foreground">Nama Pemilik Rekening</dt>
                  <dd
                    class="mt-0.5 font-medium"
                    :class="hasText(supplier.bank_account_name) ? 'text-foreground' : 'text-muted-foreground/60'"
                  >
                    {{ hasText(supplier.bank_account_name) ? supplier.bank_account_name : "—" }}
                  </dd>
                </div>

                <div>
                  <dt class="text-xs text-muted-foreground">Nomor Rekening</dt>
                  <dd class="mt-0.5 flex items-center gap-2">
                    <template v-if="hasText(supplier.bank_account_number)">
                      <span class="font-medium tabular-nums text-foreground">
                        {{ supplier.bank_account_number }}
                      </span>
                      <button
                        type="button"
                        class="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground"
                        title="Salin nomor rekening"
                        @click="
                          copyValue(
                            'bank',
                            String(supplier.bank_account_number),
                            'Nomor rekening',
                          )
                        "
                      >
                        <Check v-if="copiedKey === 'bank'" class="size-3.5 text-emerald-600" />
                        <Copy v-else class="size-3" />
                      </button>
                    </template>
                    <span v-else class="font-medium text-muted-foreground/60">—</span>
                  </dd>
                </div>
              </dl>
            </section>
          </div>

          <!-- Section: Catatan -->
          <section class="border-t border-border/70 pt-4">
            <h3 class="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              Catatan
            </h3>
            <p
              v-if="hasText(supplier.notes)"
              class="mt-2 whitespace-pre-wrap rounded-xl border border-border/70 bg-muted/25 px-3.5 py-2.5 text-sm leading-relaxed text-foreground"
            >
              {{ supplier.notes }}
            </p>
            <p v-else class="mt-1.5 text-sm text-muted-foreground/60">—</p>
          </section>
        </div>

        <!-- TAB 2: DAFTAR BARANG (Lazy-Loaded Server-Side) -->
        <div v-else-if="supplier && activeTab === 'products'" class="space-y-4">
          <div class="flex items-center gap-2">
            <div class="relative flex-1">
              <Search class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                v-model="productsSearch"
                placeholder="Cari nama barang atau kode produk (SKU)..."
                class="h-9 pl-9 text-xs"
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="icon"
              class="size-9 shrink-0"
              :disabled="productsLoading"
              title="Muat ulang daftar barang"
              @click="fetchSupplierProducts(1, false)"
            >
              <RefreshCw class="size-3.5" :class="productsLoading ? 'animate-spin' : ''" />
            </Button>
          </div>

          <Alert v-if="productsError" variant="destructive">
            <AlertTitle>Gagal memuat daftar barang</AlertTitle>
            <AlertDescription class="flex items-center justify-between gap-2">
              <span>{{ productsError }}</span>
              <Button variant="outline" size="sm" @click="fetchSupplierProducts(1, false)">
                Coba lagi
              </Button>
            </AlertDescription>
          </Alert>

          <div v-else-if="productsLoading" class="space-y-2.5">
            <div
              v-for="n in 4"
              :key="n"
              class="flex items-center justify-between gap-3 rounded-xl border border-border/70 p-3.5"
            >
              <div class="space-y-1.5">
                <Skeleton class="h-4 w-48" />
                <Skeleton class="h-3 w-32" />
              </div>
              <Skeleton class="h-4 w-24" />
            </div>
          </div>

          <div
            v-else-if="products.length === 0"
            class="flex flex-col items-center justify-center rounded-xl border border-dashed bg-muted/20 px-4 py-12 text-center"
          >
            <div class="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Package class="size-5" />
            </div>
            <p class="mt-3 text-sm font-medium text-foreground">
              {{ productsSearch.trim() ? "Barang tidak ditemukan" : "Belum ada barang terhubung" }}
            </p>
            <p class="mt-1 max-w-sm text-xs text-muted-foreground">
              {{
                productsSearch.trim()
                  ? `Tidak ada barang yang cocok dengan "${productsSearch.trim()}".`
                  : "Hubungkan pemasok ini melalui halaman Tambah atau Ubah Produk."
              }}
            </p>
          </div>

          <div v-else class="divide-y divide-border/70 overflow-hidden rounded-xl border border-border/80">
            <div
              v-for="item in products"
              :key="item.id"
              class="flex flex-col justify-between gap-2.5 bg-card px-4 py-3 transition-colors hover:bg-muted/25 sm:flex-row sm:items-center"
            >
              <div class="min-w-0 space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="truncate text-sm font-semibold text-foreground">
                    {{ item.name }}
                  </span>
                  <Badge
                    v-if="item.default_sku"
                    variant="outline"
                    class="h-4.5 px-1.5 text-[10px] font-medium text-muted-foreground"
                  >
                    {{ item.default_sku }}
                  </Badge>
                  <Badge
                    variant="outline"
                    class="h-4.5 px-1.5 text-[10px] font-medium"
                    :class="
                      item.is_active
                        ? 'border-emerald-200/80 bg-emerald-50 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-400'
                        : 'border-border/70 bg-muted/60 text-muted-foreground'
                    "
                  >
                    {{ item.is_active ? "Aktif" : "Nonaktif" }}
                  </Badge>
                </div>
                <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                  <span v-if="item.brand_name">{{ item.brand_name }}</span>
                  <span v-if="item.brand_name && item.categories.length">·</span>
                  <span v-if="item.categories.length">{{ item.categories.join(", ") }}</span>
                  <span v-if="item.variants_count > 1">· {{ item.variants_count }} varian</span>
                  <span v-if="item.base_unit_name">· Satuan {{ item.base_unit_name }}</span>
                </div>
              </div>

              <div class="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                <div class="text-left sm:text-right">
                  <p class="text-xs font-semibold tabular-nums text-foreground">
                    {{ formatRupiah(item.default_price) }}
                  </p>
                  <p class="text-[11px] tabular-nums text-muted-foreground">
                    Modal {{ formatRupiah(item.cost) }}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  class="size-8 text-muted-foreground hover:text-foreground"
                  title="Buka halaman produk di tab baru"
                  @click="openProductInNewTab(item.id)"
                >
                  <ExternalLink class="size-3.5" />
                </Button>
              </div>
            </div>
          </div>

          <div
            v-if="!productsLoading && products.length > 0"
            class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"
          >
            <span class="tabular-nums">
              Menampilkan <strong>{{ products.length }}</strong> dari
              <strong>{{ productsTotal }}</strong> barang
            </span>
            <Button
              v-if="hasMoreProducts"
              type="button"
              variant="outline"
              size="sm"
              class="h-8 text-xs"
              :disabled="productsLoadingMore"
              @click="fetchSupplierProducts(productsPage + 1, true)"
            >
              <Spinner v-if="productsLoadingMore" class="mr-1.5 size-3.5" />
              {{ productsLoadingMore ? "Memuat…" : "Muat Barang Lainnya" }}
            </Button>
          </div>
        </div>
      </div>

      <!-- CLEAN PROPORTIONAL FOOTER -->
      <div
        class="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-border/75 bg-muted/20 px-6 py-3"
      >
        <span class="text-[11px] text-muted-foreground">
          <template v-if="supplier?.updated_at">
            Diperbarui {{ formatDate(supplier.updated_at) }}
          </template>
        </span>
        <div class="flex items-center gap-2">
          <Button
            v-if="supplier && can('partner.supplier.update')"
            type="button"
            variant="outline"
            size="sm"
            class="h-8 gap-1.5 text-xs sm:hidden"
            @click="goToEdit"
          >
            <Pencil class="size-3.5" />
            Ubah
          </Button>
          <DialogClose as-child>
            <Button type="button" variant="outline" size="sm" class="h-8 text-xs" :disabled="loading">
              Tutup
            </Button>
          </DialogClose>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
