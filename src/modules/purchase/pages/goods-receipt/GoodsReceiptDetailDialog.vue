<script setup lang="ts">
import axios from "axios";
import { computed, onBeforeUnmount, ref, watch } from "vue";
import {
  Alert02Icon,
  Calendar02Icon,
  CancelCircleIcon,
  CheckmarkCircleIcon,
  CreditCardIcon,
  DeliveryTruck01Icon,
  File01Icon,
  PackageCheck,
  RefreshIcon,
  RotateCcw,
  WarehouseIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/vue";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCan } from "@/core/composables/useCan";
import { normalizeError } from "@/lib/errors";
import GoodsReceiptAuditStepper from "../../components/GoodsReceiptAuditStepper.vue";
import PurchaseAttachmentsPanel from "../../components/PurchaseAttachmentsPanel.vue";
import PurchasePdfActions from "../../components/PurchasePdfActions.vue";
import { goodsReceiptService } from "../../services/goods-receipt.service";
import {
  formatIndonesianDate,
  sumScaledMoney,
} from "../../utils/purchase-format";
import type { GoodsReceipt, GoodsReceiptListItem } from "../../types/goods-receipt.types";

const open = defineModel<boolean>("open", { default: false });
const props = defineProps<{
  receiptId?: number;
  initialRow?: GoodsReceiptListItem;
}>();
const emit = defineEmits<{
  post: [receipt: GoodsReceipt];
  void: [receipt: GoodsReceipt];
  createReturn: [receipt: GoodsReceipt];
  createInvoice: [receipt: GoodsReceipt];
}>();
const { can, canAny } = useCan();

const receipt = ref<GoodsReceipt | null>(null);
const loading = ref(false);
const fetchError = ref<string | null>(null);
const activeTab = ref<"items" | "returns" | "attachments">("items");
let fetchSeq = 0;
let abortController: AbortController | null = null;

function cancelInFlightFetch() {
  if (abortController) {
    abortController.abort();
    abortController = null;
  }
}

async function fetchDetail() {
  if (!props.receiptId) return;
  cancelInFlightFetch();
  const controller = new AbortController();
  abortController = controller;
  const seq = ++fetchSeq;
  loading.value = true;
  fetchError.value = null;
  try {
    const loaded = await goodsReceiptService.show(props.receiptId, {
      signal: controller.signal,
    });
    if (seq !== fetchSeq) return;
    receipt.value = loaded;
  } catch (error) {
    if (axios.isCancel(error) || seq !== fetchSeq) return;
    fetchError.value =
      normalizeError(error).message || "Gagal memuat rincian penerimaan barang.";
  } finally {
    if (seq === fetchSeq) {
      loading.value = false;
      abortController = null;
    }
  }
}

watch(
  [open, () => props.receiptId],
  ([isOpen, nextId]) => {
    if (isOpen && nextId) {
      activeTab.value = "items";
      if (receipt.value?.id !== nextId) {
        receipt.value = null;
      }
      void fetchDetail();
    } else if (!isOpen) {
      ++fetchSeq;
      cancelInFlightFetch();
      receipt.value = null;
      fetchError.value = null;
      loading.value = false;
      activeTab.value = "items";
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  ++fetchSeq;
  cancelInFlightFetch();
});

const currencyFormat = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});
const quantityFormat = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 4,
});
const statusLabels: Record<string, string> = {
  draft: "Draft",
  posted: "Diposting",
  voided: "Dibatalkan",
};
const reasonLabels: Record<string, string> = {
  damaged: "Barang Rusak",
  defective: "Barang Cacat",
  expired: "Kadaluarsa",
  wrong_item: "Salah Barang",
  other: "Lainnya",
};
const settlementLabels: Record<string, string> = {
  invoice_deduction: "Potong Faktur",
  cash_refund: "Pengembalian Kas",
  credit_balance: "Saldo Kredit",
};
const headerDocNumber = computed(
  () => receipt.value?.document_number || props.initialRow?.document_number || "",
);
const statusLabel = computed(
  () => (receipt.value ? (statusLabels[receipt.value.status] ?? receipt.value.status) : ""),
);
const itemDiscountTotal = computed(() =>
  sumScaledMoney((receipt.value?.items ?? []).map((item) => item.discount_amount)),
);
const grossSubtotal = computed(() =>
  sumScaledMoney([receipt.value?.items_subtotal, itemDiscountTotal.value]),
);
const statusIcon = computed(() => {
  switch (receipt.value?.status) {
    case "posted":
      return CheckmarkCircleIcon;
    case "voided":
      return CancelCircleIcon;
    default:
      return Alert02Icon;
  }
});
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      class="!flex h-[94dvh] max-h-[97dvh] w-[calc(100vw-0.5rem)] max-w-[calc(100vw-0.5rem)] flex-col gap-0 overflow-hidden p-0 sm:w-[calc(100vw-2rem)] sm:max-w-8xl"
    >
      <DialogHeader class="shrink-0 border-b bg-muted/20 px-4 py-4 pr-12 sm:px-6 sm:py-5">
        <div class="flex items-center gap-3">
          <div
            class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
          >
            <HugeiconsIcon :icon="PackageCheck" aria-hidden="true" />
          </div>
          <div class="min-w-0 flex flex-col gap-1">
            <DialogTitle v-if="headerDocNumber" class="truncate tabular-nums">
              Penerimaan {{ headerDocNumber }}
            </DialogTitle>
            <DialogTitle v-else class="flex items-center">
              <Skeleton class="h-5 w-52" />
            </DialogTitle>
            <DialogDescription
              >Rincian penerimaan barang masuk, mutasi retur fisik, dan nilai kalkulasi sistem.</DialogDescription
            >
          </div>
        </div>
      </DialogHeader>

      <div class="min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        <!-- State: Loading (Semantic Skeleton) -->
        <div
          v-if="loading && !receipt"
          class="flex flex-col gap-5"
          aria-busy="true"
          aria-label="Memuat rincian penerimaan barang"
        >
          <!-- Skeleton Stepper Jejak Audit -->
          <section class="overflow-hidden rounded-xl border bg-card">
            <header class="flex items-center gap-2 border-b bg-muted/20 px-4 py-2.5">
              <Skeleton class="size-4 rounded-sm" />
              <Skeleton class="h-4 w-44" />
            </header>
            <div class="grid grid-cols-2 gap-4 p-4 sm:grid-cols-4">
              <div v-for="idx in 4" :key="idx" class="flex flex-col items-center gap-2">
                <Skeleton class="size-8 rounded-full" />
                <Skeleton class="h-3.5 w-20" />
                <Skeleton class="h-3 w-28" />
                <Skeleton class="h-3 w-24" />
              </div>
            </div>
          </section>

          <!-- Skeleton Informasi Penerimaan Barang -->
          <section class="overflow-hidden rounded-xl border bg-card">
            <header class="flex items-center justify-between border-b bg-muted/20 px-4 py-3">
              <div class="flex flex-col gap-1.5">
                <Skeleton class="h-4 w-48" />
                <Skeleton class="h-3 w-72 max-w-full" />
              </div>
              <Skeleton class="h-5 w-20 rounded-full" />
            </header>
            <div class="grid grid-cols-1 gap-3.5 p-4 sm:grid-cols-2 lg:grid-cols-4">
              <div v-for="idx in 8" :key="idx" class="flex items-center gap-3">
                <Skeleton class="size-5 shrink-0 rounded-md" />
                <div class="flex min-w-0 flex-1 flex-col gap-1.5">
                  <Skeleton class="h-3 w-24" />
                  <Skeleton class="h-4 w-32" />
                </div>
              </div>
            </div>
          </section>

          <!-- Skeleton Tabs & Tabel Item -->
          <div class="flex flex-col gap-4">
            <div class="flex items-center gap-3 border-b pb-2">
              <Skeleton class="h-7 w-40 rounded-md" />
              <Skeleton class="h-7 w-36 rounded-md" />
              <Skeleton class="h-7 w-24 rounded-md" />
            </div>
            <div class="overflow-hidden rounded-xl border bg-card">
              <div class="grid grid-cols-7 gap-3 border-b bg-muted/40 p-3.5">
                <Skeleton class="col-span-2 h-3.5 w-32" />
                <Skeleton class="h-3.5 w-16" />
                <Skeleton class="h-3.5 w-20" />
                <Skeleton class="h-3.5 w-20 justify-self-end" />
                <Skeleton class="h-3.5 w-14 justify-self-end" />
                <Skeleton class="h-3.5 w-20 justify-self-end" />
              </div>
              <div class="divide-y">
                <div v-for="rowIdx in 3" :key="rowIdx" class="grid grid-cols-7 items-center gap-3 p-3.5">
                  <div class="col-span-2 flex flex-col gap-1.5">
                    <Skeleton class="h-4 w-44" />
                    <Skeleton class="h-3 w-28" />
                  </div>
                  <Skeleton class="h-4 w-16" />
                  <Skeleton class="h-4 w-20" />
                  <Skeleton class="h-4 w-20 justify-self-end" />
                  <Skeleton class="h-4 w-14 justify-self-end" />
                  <Skeleton class="h-4 w-24 justify-self-end" />
                </div>
              </div>
            </div>
            <div class="flex justify-end">
              <div class="flex w-full flex-col gap-2.5 rounded-xl border bg-card p-4 sm:w-80">
                <Skeleton class="h-3.5 w-40" />
                <div class="flex justify-between">
                  <Skeleton class="h-3.5 w-24" />
                  <Skeleton class="h-3.5 w-24" />
                </div>
                <div class="flex justify-between">
                  <Skeleton class="h-3.5 w-14" />
                  <Skeleton class="h-3.5 w-20" />
                </div>
                <div class="flex justify-between border-t pt-2.5">
                  <Skeleton class="h-4 w-24" />
                  <Skeleton class="h-4 w-28" />
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- State: Error -->
        <Alert v-else-if="fetchError && !receipt" variant="destructive">
          <HugeiconsIcon :icon="Alert02Icon" aria-hidden="true" />
          <AlertTitle>Gagal Memuat Detail Penerimaan Barang</AlertTitle>
          <AlertDescription class="flex flex-wrap items-center gap-3">
            <span>{{ fetchError }}</span>
            <Button variant="outline" size="sm" @click="fetchDetail">
              <HugeiconsIcon :icon="RefreshIcon" data-icon="inline-start" aria-hidden="true" />
              Coba lagi
            </Button>
          </AlertDescription>
        </Alert>

        <!-- State: Loaded -->
        <div v-else-if="receipt" class="flex flex-col gap-5">
          <!-- Stepper Jejak Audit Dokumen -->
          <GoodsReceiptAuditStepper :receipt="receipt" />
        <!-- Alert Pembatalan / Void -->
        <Alert v-if="receipt.status === 'voided'" variant="destructive">
          <HugeiconsIcon :icon="CancelCircleIcon" aria-hidden="true" />
          <AlertTitle>Penerimaan dibatalkan</AlertTitle>
          <AlertDescription>Penerimaan ini telah dibatalkan (void) dan mutasi stok fisiknya telah dibalik.</AlertDescription>
        </Alert>

        <!-- Alert Retur Pembelian jika ada barang yang diretur -->
        <Alert
          v-if="receipt.has_returns"
          class="border-primary/30 bg-primary/5"
        >
          <HugeiconsIcon :icon="RotateCcw" class="size-5 text-primary" aria-hidden="true" />
          <AlertTitle>Terdapat Retur Pembelian</AlertTitle>
          <AlertDescription class="mt-1 flex flex-wrap items-center justify-between gap-2">
            <span>
              Sebanyak <strong>{{ quantityFormat.format(Number(receipt.total_returned_quantity)) }}</strong> barang telah dikembalikan ke supplier. Sisa qty GR (belum diretur): <strong>{{ quantityFormat.format(Number(receipt.remaining_returnable_quantity)) }}</strong>.
            </span>
            <Button
              variant="outline"
              size="sm"
              class="h-7 gap-1.5 text-xs"
              @click="activeTab = 'returns'"
            >
              Lihat Rincian Retur
              <Badge variant="secondary" class="ml-1 px-1.5 py-0 text-[10px]">
                {{ receipt.returns?.length }} Dokumen
              </Badge>
            </Button>
          </AlertDescription>
        </Alert>

        <!-- Informasi Utama Penerimaan Barang -->
        <section class="overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm">
          <header class="border-b bg-muted/20 px-4 py-3">
            <div class="flex items-center justify-between">
              <div>
                <h3 class="text-sm font-semibold">Informasi Penerimaan Barang</h3>
                <p class="text-xs text-muted-foreground">
                  Status, supplier, gudang penyimpanan, dan referensi penerimaan.
                </p>
              </div>
              <Badge
                :variant="receipt.status === 'voided' ? 'destructive' : receipt.status === 'posted' ? 'default' : 'secondary'"
              >
                {{ statusLabel }}
              </Badge>
            </div>
          </header>
          <div
            class="grid grid-cols-1 gap-3.5 p-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div class="flex min-w-0 items-center gap-3">
              <HugeiconsIcon
                :icon="statusIcon"
                class="size-5 shrink-0 text-primary"
                aria-hidden="true"
              />
              <div class="min-w-0">
                <p class="text-xs text-muted-foreground">Status Dokumen</p>
                <p class="mt-0.5 text-sm font-medium">{{ statusLabel }}</p>
              </div>
            </div>
            <div class="flex min-w-0 items-center gap-3">
              <HugeiconsIcon
                :icon="Calendar02Icon"
                class="size-5 shrink-0 text-primary"
                aria-hidden="true"
              />
              <div class="min-w-0">
                <p class="text-xs text-muted-foreground">Tanggal Penerimaan</p>
                <p class="mt-0.5 truncate text-sm font-medium tabular-nums">
                  {{ formatIndonesianDate(receipt.receipt_date) }}
                </p>
              </div>
            </div>
            <div class="flex min-w-0 items-center gap-3">
              <HugeiconsIcon
                :icon="DeliveryTruck01Icon"
                class="size-5 shrink-0 text-primary"
                aria-hidden="true"
              />
              <div class="min-w-0">
                <p class="text-xs text-muted-foreground">Supplier</p>
                <p
                  class="mt-0.5 truncate text-sm font-medium"
                  :title="receipt.supplier_name ?? ''"
                >
                  {{ receipt.supplier_name || "—" }}
                </p>
              </div>
            </div>
            <div class="flex min-w-0 items-center gap-3">
              <HugeiconsIcon
                :icon="WarehouseIcon"
                class="size-5 shrink-0 text-primary"
                aria-hidden="true"
              />
              <div class="min-w-0">
                <p class="text-xs text-muted-foreground">Gudang Penyimpanan</p>
                <p
                  class="mt-0.5 truncate text-sm font-medium"
                  :title="receipt.warehouse_name ?? ''"
                >
                  {{ receipt.warehouse_name || "—" }}
                </p>
              </div>
            </div>
            <div
              v-if="receipt.branch_name"
              class="flex min-w-0 items-center gap-3"
            >
              <HugeiconsIcon
                :icon="WarehouseIcon"
                class="size-5 shrink-0 text-primary"
                aria-hidden="true"
              />
              <div class="min-w-0">
                <p class="text-xs text-muted-foreground">Cabang</p>
                <p
                  class="mt-0.5 truncate text-sm font-medium"
                  :title="receipt.branch_name"
                >
                  {{ receipt.branch_name }}
                </p>
              </div>
            </div>
            <div
              v-if="receipt.purchase_order"
              class="flex min-w-0 items-center gap-3"
            >
              <HugeiconsIcon
                :icon="File01Icon"
                class="size-5 shrink-0 text-primary"
                aria-hidden="true"
              />
              <div class="min-w-0">
                <p class="text-xs text-muted-foreground">Referensi PO</p>
                <p
                  class="mt-0.5 truncate text-sm font-medium"
                  :title="receipt.purchase_order.document_number"
                >
                  {{ receipt.purchase_order.document_number }}
                </p>
              </div>
            </div>
            <div
              v-if="receipt.purchase_invoice_number"
              class="flex min-w-0 items-center gap-3"
            >
              <HugeiconsIcon
                :icon="File01Icon"
                class="size-5 shrink-0 text-primary"
                aria-hidden="true"
              />
              <div class="min-w-0">
                <p class="text-xs text-muted-foreground">Faktur Pembelian</p>
                <p
                  class="mt-0.5 truncate text-sm font-medium tabular-nums"
                  :title="receipt.purchase_invoice_number"
                >
                  {{ receipt.purchase_invoice_number }}
                </p>
              </div>
            </div>
            <div
              v-if="receipt.delivery_note_number"
              class="flex min-w-0 items-center gap-3"
            >
              <HugeiconsIcon
                :icon="File01Icon"
                class="size-5 shrink-0 text-primary"
                aria-hidden="true"
              />
              <div class="min-w-0">
                <p class="text-xs text-muted-foreground">No. Surat Jalan</p>
                <p
                  class="mt-0.5 truncate text-sm font-medium"
                  :title="receipt.delivery_note_number"
                >
                  {{ receipt.delivery_note_number }}
                </p>
              </div>
            </div>
            <div class="flex min-w-0 items-center gap-3">
              <HugeiconsIcon
                :icon="CreditCardIcon"
                class="size-5 shrink-0 text-primary"
                aria-hidden="true"
              />
              <div class="min-w-0">
                <p class="text-xs text-muted-foreground">Ketentuan Pajak</p>
                <p class="mt-0.5 text-sm font-medium">
                  {{ receipt.is_tax_inclusive ? "Termasuk Pajak" : "Belum Termasuk Pajak" }}
                </p>
              </div>
            </div>
            <div
              v-if="receipt.notes"
              class="flex min-w-0 items-start gap-3 border-t pt-3 sm:col-span-2 lg:col-span-4"
            >
              <HugeiconsIcon
                :icon="File01Icon"
                class="mt-0.5 size-5 shrink-0 text-primary"
                aria-hidden="true"
              />
              <div class="min-w-0">
                <p class="text-xs text-muted-foreground">Catatan</p>
                <p class="whitespace-pre-wrap break-words text-sm">
                  {{ receipt.notes }}
                </p>
              </div>
            </div>
            <div
              v-if="receipt.void_reason"
              class="flex min-w-0 items-start gap-3 border-t pt-3 sm:col-span-2 lg:col-span-4"
            >
              <HugeiconsIcon
                :icon="CancelCircleIcon"
                class="mt-0.5 size-5 shrink-0 text-destructive"
                aria-hidden="true"
              />
              <div class="min-w-0">
                <p class="text-xs text-muted-foreground">Alasan pembatalan</p>
                <p class="whitespace-pre-wrap break-words text-sm">
                  {{ receipt.void_reason }}
                </p>
              </div>
            </div>

          </div>
        </section>

        <!-- TABS: Pemisah Item Penerimaan, Item Retur, dan Lampiran -->
        <Tabs v-model="activeTab" class="w-full min-w-0 mb-5 md:mb-0">
          <TabsList
            variant="line"
            class="grid h-auto w-full grid-cols-3 rounded-none border-b sm:flex sm:w-fit space-x-4"
          >
            <TabsTrigger value="items" class="min-w-0">
              <HugeiconsIcon
                :icon="PackageCheck"
                data-icon="inline-start"
                aria-hidden="true"
              />
              Item Penerimaan
              <Badge variant="secondary" class="ml-1 px-1.5 py-0 text-[10px]">
                {{ receipt.items.length }}
              </Badge>
            </TabsTrigger>

            <TabsTrigger value="returns" class="min-w-0">
              <HugeiconsIcon
                :icon="RotateCcw"
                data-icon="inline-start"
                aria-hidden="true"
              />
              Item Retur
              <Badge
                v-if="receipt.returns && receipt.returns.length > 0"
                variant="secondary"
                class="ml-1 px-1.5 py-0 text-[10px]"
              >
                {{ receipt.returns.length }}
              </Badge>
            </TabsTrigger>

            <TabsTrigger value="attachments" class="min-w-0">
              <HugeiconsIcon
                :icon="File01Icon"
                data-icon="inline-start"
                aria-hidden="true"
              />
              Lampiran
            </TabsTrigger>
          </TabsList>

          <!-- TAB 1: ITEM PENERIMAAN BARANG -->
          <TabsContent value="items" class="mt-4 flex min-w-0 flex-col gap-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 class="text-sm font-semibold text-foreground">Daftar Barang Masuk</h4>
                <p class="text-xs text-muted-foreground">
                  Rincian kuantitas fisik yang diterima dari supplier beserta kuantitas bersih setelah retur.
                </p>
              </div>
              <div v-if="receipt.has_returns" class="flex items-center gap-2 text-xs">
                <span class="inline-flex size-2 rounded-full bg-primary"></span>
                <span class="text-muted-foreground">Barang dengan tanda <strong class="text-foreground">Diretur</strong> memiliki mutasi pengembalian ke supplier.</span>
              </div>
            </div>

            <div class="block w-full min-w-0 max-w-full touch-pan-x overflow-x-auto overscroll-x-contain rounded-xl border bg-card shadow-sm">
              <table class="w-full min-w-[950px] text-sm">
                <thead class="bg-muted/40 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  <tr>
                    <th class="p-3.5">Produk & Varian</th>
                    <th class="p-3.5">Satuan</th>
                    <th class="p-3.5">Kuantitas</th>
                    <th class="p-3.5 text-right">Harga Satuan</th>
                    <th class="p-3.5 text-right">Diskon</th>
                    <th class="p-3.5 text-right">Pajak</th>
                    <th class="p-3.5 text-right">Total Baris</th>
                  </tr>
                </thead>
                <tbody class="divide-y">
                  <tr v-for="item in receipt.items" :key="item.id" class="hover:bg-muted/10 transition-colors">
                    <td class="p-3.5">
                      <div class="font-medium text-foreground">{{ item.product_name }}</div>
                      <div class="text-xs text-muted-foreground">
                        {{ item.variant_name || "Varian" }} · {{ item.sku }}
                      </div>
                      <div v-if="item.batches && item.batches.length > 0" class="mt-1.5 flex flex-wrap gap-1">
                        <Badge
                          v-for="(batch, bIdx) in item.batches"
                          :key="batch.id ?? bIdx"
                          variant="outline"
                          class="text-[10px] font-normal tabular-nums"
                        >
                          Batch {{ batch.batch_number }}
                          <template v-if="batch.expiry_date"> · Exp {{ formatIndonesianDate(batch.expiry_date) }}</template>
                          ({{ quantityFormat.format(Number(batch.unit_quantity)) }})
                        </Badge>
                      </div>
                    </td>
                    <td class="p-3.5 text-muted-foreground">
                      {{ item.unit_name }} ({{ item.unit_code }})
                    </td>
                    <td class="p-3.5">
                      <!-- Tampilan kuantitas jika ada retur -->
                      <div v-if="Number(item.returned_quantity) > 0" class="flex flex-col gap-1">
                        <div class="flex items-center gap-1.5">
                          <span class="text-xs font-medium text-muted-foreground line-through">
                            {{ quantityFormat.format(Number(item.unit_quantity)) }}
                          </span>
                          <span class="font-bold text-primary">
                            {{ quantityFormat.format(Number(item.net_quantity)) }} {{ item.unit_name }}
                          </span>
                        </div>
                        <div>
                          <Badge variant="outline" class="px-1.5 py-0 text-[10px]">
                            Diretur: {{ quantityFormat.format(Number(item.returned_quantity)) }}
                          </Badge>
                        </div>
                      </div>

                      <!-- Kuantitas normal jika tidak ada retur -->
                      <div v-else>
                        <div class="font-medium text-foreground">
                          {{ quantityFormat.format(Number(item.unit_quantity)) }}
                          <span class="ml-1 text-xs text-muted-foreground">
                            {{ item.unit_name }}
                          </span>
                        </div>
                        <div class="text-[11px] text-muted-foreground">
                          → {{ quantityFormat.format(Number(item.base_quantity)) }} dasar
                        </div>
                      </div>

                      <div
                        v-if="item.po_ordered_unit_quantity !== null && item.po_ordered_unit_quantity !== undefined"
                        class="mt-1 text-[11px] text-muted-foreground tabular-nums"
                      >
                        PO: dipesan {{ quantityFormat.format(Number(item.po_ordered_unit_quantity)) }}
                        <template v-if="item.po_remaining_unit_quantity !== null && item.po_remaining_unit_quantity !== undefined">
                          · sisa {{ quantityFormat.format(Number(item.po_remaining_unit_quantity)) }}
                        </template>
                        {{ item.po_unit_code ? ` ${item.po_unit_code}` : '' }}
                      </div>
                    </td>
                    <td class="p-3.5 text-right font-medium tabular-nums">
                      <div>{{ currencyFormat.format(Number(item.unit_price)) }}</div>
                      <div class="text-[11px] font-normal text-muted-foreground">
                        HPP: {{ currencyFormat.format(Number(item.unit_cost)) }}/dasar
                      </div>
                      <div
                        v-if="Number(item.allocated_landed_cost ?? 0) > 0"
                        class="text-[11px] font-normal text-primary"
                      >
                        +LC {{ currencyFormat.format(Number(item.allocated_landed_cost)) }}
                      </div>
                    </td>
                    <td class="p-3.5 text-right text-muted-foreground tabular-nums">
                      {{ currencyFormat.format(Number(item.discount_amount)) }}
                    </td>
                    <td class="p-3.5 text-right text-muted-foreground tabular-nums">
                      {{ Number(item.tax_rate) }}% ·
                      {{ currencyFormat.format(Number(item.tax_amount)) }}
                    </td>
                    <td class="p-3.5 text-right font-bold text-foreground tabular-nums">
                      {{ currencyFormat.format(Number(item.line_total)) }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- Ringkasan Nilai Finansial & Catatan -->
            <div class="flex flex-col sm:flex-row items-start justify-between gap-4 pt-2">
              <div class="flex max-w-md flex-col gap-2 text-xs text-muted-foreground">
                <div class="flex items-start gap-2">
                  <span class="mt-1.5 size-1.5 shrink-0 rounded-full bg-muted-foreground/60" />
                  <p class="leading-relaxed">
                    Stok barang fisik bertambah ke gudang penyimpanan saat status penerimaan <strong>Diposting</strong>.
                  </p>
                </div>
                <div class="flex items-start gap-2">
                  <span class="mt-1.5 size-1.5 shrink-0 rounded-full bg-muted-foreground/60" />
                  <p class="leading-relaxed">
                    Bila terdapat cacat fisik atau salah kirim dari supplier, gunakan tombol <strong>Buat Retur Barang</strong> untuk memotong stok fisik secara akurat.
                  </p>
                </div>
              </div>

              <section class="flex w-full flex-col gap-2.5 overflow-hidden rounded-xl border bg-card p-4 text-sm shadow-sm tabular-nums sm:w-80">
                <h4 class="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Ringkasan Nilai Penerimaan
                </h4>
                <div class="flex justify-between text-muted-foreground">
                  <span>{{ itemDiscountTotal > 0 ? 'Subtotal Bruto' : 'Subtotal Item' }}</span>
                  <span class="font-medium text-foreground">{{ currencyFormat.format(grossSubtotal) }}</span>
                </div>
                <div v-if="itemDiscountTotal > 0" class="flex justify-between text-muted-foreground">
                  <span>Diskon Per Item</span>
                  <span class="font-medium text-destructive">-{{ currencyFormat.format(itemDiscountTotal) }}</span>
                </div>
                <div v-if="Number(receipt.discount_amount) > 0" class="flex justify-between text-muted-foreground">
                  <span>Diskon Dokumen</span>
                  <span class="font-medium text-destructive">-{{ currencyFormat.format(Number(receipt.discount_amount)) }}</span>
                </div>
                <div class="flex justify-between text-muted-foreground">
                  <span>Pajak</span>
                  <span class="font-medium text-foreground">{{ currencyFormat.format(Number(receipt.tax_amount)) }}</span>
                </div>
                <div class="flex items-center justify-between border-t pt-2.5 text-base font-bold text-foreground">
                  <span>Total Nilai</span>
                  <span class="text-primary">{{ currencyFormat.format(Number(receipt.grand_total)) }}</span>
                </div>
                <div v-if="Number(receipt.landed_cost_amount ?? 0) > 0" class="flex justify-between border-t pt-2 text-xs text-muted-foreground">
                  <span>Memo HPP: Landed Cost (di luar total nilai)</span>
                  <span class="font-medium text-foreground">+{{ currencyFormat.format(Number(receipt.landed_cost_amount)) }}</span>
                </div>
              </section>
            </div>
          </TabsContent>

          <!-- TAB 2: ITEM & DOKUMEN RETUR -->
          <TabsContent value="returns" class="mt-4 flex min-w-0 flex-col gap-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 class="text-sm font-semibold text-foreground">Riwayat Dokumen &amp; Item Retur</h4>
                <p class="text-xs text-muted-foreground">
                  Daftar produk penerimaan ini yang telah dikembalikan ke supplier beserta alasan, dokumen retur, dan kuantitas fisiknya.
                </p>
              </div>
              <Button
                v-if="receipt?.status === 'posted' && can('purchase.return.create') && Number(receipt.remaining_returnable_quantity ?? 1) > 0"
                variant="outline"
                size="sm"
                class="gap-1.5 border-primary/30 text-primary hover:bg-primary/5"
                @click="emit('createReturn', receipt)"
              >
                <HugeiconsIcon :icon="RotateCcw" class="size-4" aria-hidden="true" />
                Buat Retur Barang Baru
              </Button>
            </div>

            <!-- Empty State jika belum ada retur -->
            <div
              v-if="!receipt.returns || receipt.returns.length === 0"
              class="flex flex-col items-center justify-center rounded-xl border border-dashed bg-muted/10 p-12 text-center"
            >
              <div class="flex size-14 items-center justify-center rounded-full bg-muted/60 text-muted-foreground">
                <HugeiconsIcon :icon="RotateCcw" class="size-7" aria-hidden="true" />
              </div>
              <h4 class="mt-3 text-sm font-semibold text-foreground">Belum Ada Retur Pembelian</h4>
              <p class="mt-1 max-w-md text-xs text-muted-foreground">
                Belum ada kuantitas yang diretur dari penerimaan ini ({{ quantityFormat.format(Number(receipt.remaining_returnable_quantity)) }} item masih dapat diretur).
              </p>
              <Button
                v-if="receipt?.status === 'posted' && can('purchase.return.create')"
                variant="secondary"
                size="sm"
                class="mt-4 gap-1.5"
                @click="emit('createReturn', receipt)"
              >
                <HugeiconsIcon :icon="RotateCcw" class="size-4 text-primary" aria-hidden="true" />
                Buat Retur dari Penerimaan Ini
              </Button>
            </div>

            <!-- Ada Retur: Tampilkan Metrik & Rincian Item per Dokumen Retur -->
            <div v-else class="flex flex-col gap-4">
              <!-- Kartu Metrik Ringkasan Retur -->
              <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div class="rounded-xl border bg-card p-4 shadow-sm">
                  <div class="flex items-center justify-between">
                    <p class="text-xs font-medium text-muted-foreground">Total Barang Diretur</p>
                    <HugeiconsIcon :icon="RotateCcw" class="size-4 text-destructive" aria-hidden="true" />
                  </div>
                  <p class="mt-2 text-2xl font-bold tracking-tight text-destructive tabular-nums">
                    {{ quantityFormat.format(Number(receipt.total_returned_quantity)) }}
                  </p>
                  <p class="mt-0.5 text-[11px] text-muted-foreground">Kuantitas fisik telah keluar dari stok gudang</p>
                </div>

                <div class="rounded-xl border bg-card p-4 shadow-sm">
                  <div class="flex items-center justify-between">
                    <p class="text-xs font-medium text-muted-foreground">Sisa Qty Penerimaan (Belum Diretur)</p>
                    <HugeiconsIcon :icon="PackageCheck" class="size-4 text-primary" aria-hidden="true" />
                  </div>
                  <p class="mt-2 text-2xl font-bold tracking-tight text-primary tabular-nums">
                    {{ quantityFormat.format(Number(receipt.remaining_returnable_quantity)) }}
                  </p>
                  <p class="mt-0.5 text-[11px] text-muted-foreground">Sisa kuantitas dari penerimaan ini yang masih dapat diretur (bukan saldo stok gudang real-time)</p>
                </div>

                <div class="rounded-xl border bg-card p-4 shadow-sm">
                  <div class="flex items-center justify-between">
                    <p class="text-xs font-medium text-muted-foreground">Dokumen Retur Terbit</p>
                    <HugeiconsIcon :icon="File01Icon" class="size-4 text-muted-foreground" aria-hidden="true" />
                  </div>
                  <p class="mt-2 text-2xl font-bold tracking-tight text-foreground tabular-nums">
                    {{ receipt.returns.length }}
                  </p>
                  <p class="mt-0.5 text-[11px] text-muted-foreground">Surat jalan &amp; berita acara pengembalian</p>
                </div>
              </div>

              <!-- Daftar Dokumen & Rincian Item Retur -->
              <div
                v-for="ret in receipt.returns"
                :key="ret.id"
                class="overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm"
              >
                <!-- Header Dokumen Retur -->
                <div class="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/20 px-4 py-3">
                  <div class="flex flex-wrap items-center gap-2.5">
                    <div class="flex size-7 items-center justify-center rounded-md bg-muted text-foreground">
                      <HugeiconsIcon :icon="RotateCcw" class="size-4" aria-hidden="true" />
                    </div>
                    <div>
                      <span class="text-sm font-semibold text-foreground">{{ ret.document_number }}</span>
                      <span class="ml-2 text-xs text-muted-foreground tabular-nums">· {{ formatIndonesianDate(ret.return_date) }}</span>
                    </div>
                    <Badge
                      :variant="ret.status === 'posted' ? 'default' : ret.status === 'voided' ? 'destructive' : 'secondary'"
                      class="text-[11px]"
                    >
                      {{ statusLabels[ret.status] ?? ret.status }}
                    </Badge>
                    <Badge variant="outline" class="text-[11px] font-normal">
                      {{ settlementLabels[ret.settlement_method] ?? ret.settlement_method }}
                    </Badge>
                  </div>
                  <div class="flex items-center gap-4 text-xs">
                    <div>
                      <span class="text-muted-foreground">Alasan: </span>
                      <span class="font-medium text-foreground">{{ reasonLabels[ret.reason_code] ?? ret.reason_code }}</span>
                    </div>
                    <div class="border-l pl-4">
                      <span class="text-muted-foreground">Total Nilai: </span>
                      <span class="font-bold text-foreground text-sm">{{ currencyFormat.format(Number(ret.grand_total)) }}</span>
                    </div>
                  </div>
                </div>

                <!-- Tabel Item Barang yang Diretur di Dokumen Ini -->
                <div class="block w-full min-w-0 max-w-full touch-pan-x overflow-x-auto overscroll-x-contain">
                  <table class="w-full min-w-[700px] text-sm">
                    <thead class="bg-muted/40 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      <tr>
                        <th class="p-3.5">Produk / Varian</th>
                        <th class="p-3.5">Satuan</th>
                        <th class="p-3.5 text-right">Qty Diretur</th>
                        <th class="p-3.5 text-right">Harga Satuan</th>
                        <th class="p-3.5 text-right">Total Nilai</th>
                        <th class="p-3.5">Keterangan / Alasan</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y">
                      <tr v-for="item in (ret.items || [])" :key="item.id" class="hover:bg-muted/10 transition-colors">
                        <td class="p-3.5">
                          <div class="font-medium text-foreground">{{ item.product_name }}</div>
                          <div class="text-xs text-muted-foreground">{{ item.variant_name || 'Varian' }} · {{ item.sku }}</div>
                        </td>
                        <td class="p-3.5 text-muted-foreground">{{ item.unit_name }} ({{ item.unit_code }})</td>
                        <td class="p-3.5 text-right font-bold text-destructive tabular-nums">
                          {{ quantityFormat.format(Number(item.unit_quantity)) }}
                        </td>
                        <td class="p-3.5 text-right text-muted-foreground">{{ currencyFormat.format(Number(item.unit_price)) }}</td>
                        <td class="p-3.5 text-right font-bold text-foreground">{{ currencyFormat.format(Number(item.line_total)) }}</td>
                        <td class="p-3.5 text-xs text-muted-foreground">
                          {{ item.reason || reasonLabels[ret.reason_code] || '—' }}
                        </td>
                      </tr>
                      <tr v-if="!ret.items || ret.items.length === 0">
                        <td colspan="6" class="p-4 text-center text-xs text-muted-foreground">
                          Rincian baris barang tidak tersedia.
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </TabsContent>

          <!-- TAB 3: LAMPIRAN DOKUMEN (Lazy Mount saat Tab Dipilih) -->
          <TabsContent value="attachments" class="mt-4 min-w-0">
            <PurchaseAttachmentsPanel
              v-if="activeTab === 'attachments'"
              document-type="goods_receipt"
              :document-id="receipt.id"
              :can-upload="receipt.status !== 'voided' && canAny('purchase.receipt.create', 'purchase.receipt.update')"
              :can-delete="receipt.status === 'draft' && canAny('purchase.receipt.update', 'purchase.receipt.delete')"
              title="Lampiran Surat Jalan & Foto Penerimaan"
            />
          </TabsContent>
        </Tabs>
        </div>
      </div>

      <div class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t bg-muted/25 px-4 py-3.5 sm:px-6">
        <Button variant="outline" @click="open = false">Tutup</Button>

        <div v-if="receipt" class="flex flex-wrap items-center gap-2">
          <PurchasePdfActions
            type="receipt"
            :document-id="receipt?.id"
            :document-number="receipt?.document_number"
          />
          <!-- Tombol Aksi Cepat Buat Faktur Pembelian -->
          <Button
            v-if="receipt?.status === 'posted' && !receipt?.is_invoiced && can('purchase.invoice.create') && can('purchase.invoice.view')"
            variant="outline"
            class="gap-1.5"
            @click="emit('createInvoice', receipt)"
          >
            <HugeiconsIcon :icon="File01Icon" class="size-4" aria-hidden="true" />
            Buat Faktur
          </Button>
          <Badge
            v-else-if="receipt?.status === 'posted' && receipt?.is_invoiced"
            variant="outline"
            class="tabular-nums"
          >
            Difakturkan{{ receipt.purchase_invoice_number ? ` · ${receipt.purchase_invoice_number}` : '' }}
          </Badge>
          <!-- Tombol Aksi Cepat Buat Retur Barang -->
          <Button
            v-if="receipt?.status === 'posted' && can('purchase.return.create') && Number(receipt.remaining_returnable_quantity ?? 1) > 0"
            variant="secondary"
            class="gap-1.5"
            @click="emit('createReturn', receipt)"
          >
            <HugeiconsIcon :icon="RotateCcw" class="size-4" aria-hidden="true" />
            Buat Retur Barang
          </Button>

          <Button
            v-if="receipt?.status === 'draft' && can('purchase.receipt.post')"
            @click="emit('post', receipt)"
          >
            Posting
          </Button>
          <Button
            v-if="receipt?.status === 'posted' && can('purchase.receipt.void')"
            variant="destructive"
            :disabled="Boolean(receipt.is_invoiced || receipt.has_returns)"
            :title="
              receipt.is_invoiced
                ? 'GR sudah difakturkan. Batalkan faktur terkait terlebih dahulu.'
                : receipt.has_returns
                  ? 'GR memiliki retur aktif. Batalkan retur terkait terlebih dahulu.'
                  : undefined
            "
            @click="emit('void', receipt)"
          >
            Batalkan (void)
          </Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
