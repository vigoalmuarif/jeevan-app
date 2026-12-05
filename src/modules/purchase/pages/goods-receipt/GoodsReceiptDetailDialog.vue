<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  Alert02Icon,
  Calendar02Icon,
  CancelCircleIcon,
  CheckmarkCircleIcon,
  CreditCardIcon,
  DeliveryTruck01Icon,
  File01Icon,
  PackageCheck,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCan } from "@/core/composables/useCan";
import PurchaseAttachmentsPanel from "../../components/PurchaseAttachmentsPanel.vue";
import PurchasePdfActions from "../../components/PurchasePdfActions.vue";
import type { GoodsReceipt } from "../../types/goods-receipt.types";

const open = defineModel<boolean>("open", { default: false });
const props = defineProps<{ receipt?: GoodsReceipt }>();
const emit = defineEmits<{
  post: [receipt: GoodsReceipt];
  void: [receipt: GoodsReceipt];
  createReturn: [receipt: GoodsReceipt];
  createInvoice: [receipt: GoodsReceipt];
}>();
const { can } = useCan();

const activeTab = ref<"items" | "returns">("items");

watch(open, (isOpen) => {
  if (isOpen) {
    activeTab.value = "items";
  }
});

const currencyFormat = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});
const quantityFormat = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 4,
});
const dateFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" });
const dateTimeFormat = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
});

function formatDateOnly(value: string | null | undefined): string {
  if (!value) return "—";
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? value : dateFormat.format(parsed);
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : dateTimeFormat.format(parsed);
}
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
const statusLabel = computed(
  () => statusLabels[props.receipt?.status ?? "draft"],
);
const itemDiscountTotal = computed(() =>
  (props.receipt?.items ?? []).reduce(
    (sum, item) => sum + (Number(item.discount_amount) || 0),
    0,
  ),
);
const grossSubtotal = computed(
  () => (Number(props.receipt?.items_subtotal) || 0) + itemDiscountTotal.value,
);
const statusIcon = computed(() => {
  switch (props.receipt?.status) {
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
          <div class="min-w-0 space-y-1">
            <DialogTitle class="truncate"
              >Penerimaan {{ receipt?.document_number }}</DialogTitle
            >
            <DialogDescription
              >Rincian penerimaan barang masuk, mutasi retur fisik, dan nilai kalkulasi sistem.</DialogDescription
            >
          </div>
        </div>
      </DialogHeader>

      <div
        v-if="receipt"
        class="min-h-0 min-w-0 flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-6"
      >
        <!-- Alert Pembatalan / Void -->
        <Alert v-if="receipt.status === 'voided'" variant="destructive">
          <HugeiconsIcon :icon="CancelCircleIcon" aria-hidden="true" />
          <AlertTitle>Penerimaan dibatalkan</AlertTitle>
          <AlertDescription>Penerimaan ini telah dibatalkan (void) dan mutasi stok fisiknya telah dibalik.</AlertDescription>
        </Alert>

        <!-- Alert Retur Pembelian jika ada barang yang diretur -->
        <Alert
          v-if="receipt.has_returns"
          class="border-amber-500/30 bg-amber-500/5 text-amber-900 dark:text-amber-200"
        >
          <HugeiconsIcon :icon="RotateCcw" class="size-5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <AlertTitle>Terdapat Retur Pembelian</AlertTitle>
          <AlertDescription class="flex flex-wrap items-center justify-between gap-2 mt-1">
            <span>
              Sebanyak <strong>{{ quantityFormat.format(Number(receipt.total_returned_quantity)) }}</strong> barang telah dikembalikan ke supplier. Sisa stok bersih di gudang: <strong>{{ quantityFormat.format(Number(receipt.remaining_returnable_quantity)) }}</strong>.
            </span>
            <Button
              variant="outline"
              size="sm"
              class="border-amber-500/40 text-amber-800 dark:text-amber-300 hover:bg-amber-500/10 h-7 text-xs gap-1.5"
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
                <p class="mt-0.5 truncate text-sm font-medium">
                  {{ dateFormat.format(new Date(receipt.receipt_date)) }}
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

            <!-- Jejak Audit Dokumen -->
            <div class="col-span-full grid grid-cols-1 gap-3 border-t pt-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
              <div class="min-w-0">
                <p class="text-muted-foreground">Dibuat Oleh</p>
                <p class="mt-0.5 truncate font-medium text-foreground">
                  {{ receipt.created_by_name || "—" }}
                </p>
                <p class="text-[11px] text-muted-foreground tabular-nums">
                  {{ formatDateTime(receipt.created_at) }}
                </p>
              </div>

              <div v-if="receipt.posted_at" class="min-w-0">
                <p class="text-muted-foreground">Diposting Oleh</p>
                <p class="mt-0.5 truncate font-medium text-emerald-600 dark:text-emerald-400">
                  {{ receipt.posted_by_name || "—" }}
                </p>
                <p class="text-[11px] text-muted-foreground tabular-nums">
                  {{ formatDateTime(receipt.posted_at) }}
                </p>
              </div>

              <div v-if="receipt.voided_at" class="min-w-0">
                <p class="text-muted-foreground">Dibatalkan Oleh</p>
                <p class="mt-0.5 truncate font-medium text-destructive">
                  {{ receipt.voided_by_name || "—" }}
                </p>
                <p class="text-[11px] text-muted-foreground tabular-nums">
                  {{ formatDateTime(receipt.voided_at) }}
                </p>
              </div>

              <div
                v-if="receipt.updated_by_name && receipt.updated_at !== receipt.created_at"
                class="min-w-0"
              >
                <p class="text-muted-foreground">Diubah Terakhir</p>
                <p class="mt-0.5 truncate font-medium text-foreground">
                  {{ receipt.updated_by_name }}
                </p>
                <p class="text-[11px] text-muted-foreground tabular-nums">
                  {{ formatDateTime(receipt.updated_at) }}
                </p>
              </div>
            </div>
          </div>
        </section>

        <!-- TABS: Pemisah Item Penerimaan dan Item Retur -->
        <Tabs v-model="activeTab" class="w-full min-w-0 mb-5 md:mb-0">
          <TabsList
            variant="line"
            class="grid h-auto w-full grid-cols-2 rounded-none border-b sm:flex sm:w-fit space-x-4"
          >
            <TabsTrigger value="items" class="min-w-0">
              <HugeiconsIcon
                :icon="PackageCheck"
                data-icon="inline-start"
                aria-hidden="true"
              />
              Item Penerimaan Barang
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
              Item Retur Pembelian
              <Badge
                v-if="receipt.returns && receipt.returns.length > 0"
                variant="secondary"
                class="ml-1 px-1.5 py-0 text-[10px]"
              >
                {{ receipt.returns.length }}
              </Badge>
            </TabsTrigger>
          </TabsList>

          <!-- TAB 1: ITEM PENERIMAAN BARANG -->
          <TabsContent value="items" class="mt-4 min-w-0 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 class="text-sm font-semibold text-foreground">Daftar Barang Masuk</h4>
                <p class="text-xs text-muted-foreground">
                  Rincian kuantitas fisik yang diterima dari supplier beserta kuantitas bersih setelah retur.
                </p>
              </div>
              <div v-if="receipt.has_returns" class="flex items-center gap-2 text-xs">
                <span class="inline-flex size-2 rounded-full bg-amber-500"></span>
                <span class="text-muted-foreground">Barang dengan tanda <strong class="text-amber-700 dark:text-amber-400">Diretur</strong> memiliki mutasi pengembalian ke supplier.</span>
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
                          <template v-if="batch.expiry_date"> · Exp {{ formatDateOnly(batch.expiry_date) }}</template>
                          ({{ quantityFormat.format(Number(batch.unit_quantity)) }})
                        </Badge>
                      </div>
                    </td>
                    <td class="p-3.5 text-muted-foreground">
                      {{ item.unit_name }} ({{ item.unit_code }})
                    </td>
                    <td class="p-3.5">
                      <!-- Tampilan kuantitas jika ada retur -->
                      <div v-if="Number(item.returned_quantity) > 0" class="space-y-1">
                        <div class="flex items-center gap-1.5">
                          <span class="text-xs font-medium text-muted-foreground line-through">
                            {{ quantityFormat.format(Number(item.unit_quantity)) }}
                          </span>
                          <span class="font-bold text-emerald-600 dark:text-emerald-400">
                            {{ quantityFormat.format(Number(item.net_quantity)) }} {{ item.unit_name }}
                          </span>
                        </div>
                        <div>
                          <Badge variant="outline" class="border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400 px-1 py-0 text-[10px]">
                            Diretur: {{ quantityFormat.format(Number(item.returned_quantity)) }}
                          </Badge>
                        </div>
                      </div>

                      <!-- Kuantitas normal jika tidak ada retur -->
                      <div v-else>
                        <div class="font-medium text-foreground">
                          {{ quantityFormat.format(Number(item.unit_quantity)) }}
                          <span class="text-xs text-muted-foreground ml-1">
                            {{ item.unit_name }}
                          </span>
                        </div>
                        <div class="text-[11px] text-muted-foreground">
                          → {{ quantityFormat.format(Number(item.base_quantity)) }} dasar
                        </div>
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
              <div class="max-w-md space-y-2 text-xs text-muted-foreground">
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

              <section class="w-full sm:w-80 overflow-hidden rounded-xl border bg-card p-4 space-y-2.5 text-sm shadow-sm tabular-nums">
                <h4 class="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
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
                <div v-if="Number(receipt.landed_cost_amount ?? 0) > 0" class="flex justify-between text-muted-foreground">
                  <span>Landed Cost (Masuk HPP)</span>
                  <span class="font-medium text-foreground">+{{ currencyFormat.format(Number(receipt.landed_cost_amount)) }}</span>
                </div>
                <div class="flex justify-between items-center border-t pt-2.5 font-bold text-base text-foreground">
                  <span>Total Nilai</span>
                  <span class="text-primary">{{ currencyFormat.format(Number(receipt.grand_total)) }}</span>
                </div>
              </section>
            </div>
          </TabsContent>

          <!-- TAB 2: ITEM & DOKUMEN RETUR -->
          <TabsContent value="returns" class="mt-4 min-w-0 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 class="text-sm font-semibold text-foreground">Riwayat Dokumen & Item Retur</h4>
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
                Seluruh barang dari penerimaan ini masih tersimpan penuh di gudang ({{ quantityFormat.format(Number(receipt.remaining_returnable_quantity)) }} item) dan belum pernah diajukan pengembalian ke supplier.
              </p>
              <Button
                v-if="receipt?.status === 'posted' && can('purchase.return.create')"
                variant="secondary"
                size="sm"
                class="mt-4 gap-1.5"
                @click="emit('createReturn', receipt)"
              >
                <HugeiconsIcon :icon="RotateCcw" class="size-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                Buat Retur dari Penerimaan Ini
              </Button>
            </div>

            <!-- Ada Retur: Tampilkan Metrik & Rincian Item per Dokumen Retur -->
            <div v-else class="space-y-4">
              <!-- Kartu Metrik Ringkasan Retur -->
              <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div class="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 shadow-sm">
                  <div class="flex items-center justify-between">
                    <p class="text-xs font-medium text-amber-700 dark:text-amber-400">Total Barang Diretur</p>
                    <HugeiconsIcon :icon="RotateCcw" class="size-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  </div>
                  <p class="mt-2 text-2xl font-bold tracking-tight text-amber-700 dark:text-amber-400">
                    {{ quantityFormat.format(Number(receipt.total_returned_quantity)) }}
                  </p>
                  <p class="mt-0.5 text-[11px] text-amber-700/80 dark:text-amber-400/80">Kuantitas fisik telah keluar dari stok gudang</p>
                </div>

                <div class="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 shadow-sm">
                  <div class="flex items-center justify-between">
                    <p class="text-xs font-medium text-emerald-700 dark:text-emerald-400">Sisa Stok Bersih di Gudang</p>
                    <HugeiconsIcon :icon="PackageCheck" class="size-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  </div>
                  <p class="mt-2 text-2xl font-bold tracking-tight text-emerald-700 dark:text-emerald-400">
                    {{ quantityFormat.format(Number(receipt.remaining_returnable_quantity)) }}
                  </p>
                  <p class="mt-0.5 text-[11px] text-emerald-700/80 dark:text-emerald-400/80">Stok fisik yang masih aktif dan dapat digunakan</p>
                </div>

                <div class="rounded-xl border bg-card p-4 shadow-sm">
                  <div class="flex items-center justify-between">
                    <p class="text-xs font-medium text-muted-foreground">Dokumen Retur Terbit</p>
                    <HugeiconsIcon :icon="File01Icon" class="size-4 text-muted-foreground" aria-hidden="true" />
                  </div>
                  <p class="mt-2 text-2xl font-bold tracking-tight text-foreground">
                    {{ receipt.returns.length }}
                  </p>
                  <p class="mt-0.5 text-[11px] text-muted-foreground">Surat jalan & berita acara pengembalian</p>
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
                    <div class="flex size-7 items-center justify-center rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-400">
                      <HugeiconsIcon :icon="RotateCcw" class="size-4" aria-hidden="true" />
                    </div>
                    <div>
                      <span class="font-semibold text-foreground text-sm">{{ ret.document_number }}</span>
                      <span class="ml-2 text-xs text-muted-foreground tabular-nums">· {{ formatDateOnly(ret.return_date) }}</span>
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
                        <td class="p-3.5 text-right font-bold text-amber-700 dark:text-amber-400">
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
        </Tabs>

        <PurchaseAttachmentsPanel
          v-if="receipt"
          class="mt-5"
          document-type="goods_receipt"
          :document-id="receipt.id"
          :can-upload="can('purchase.receipt.update')"
          :can-delete="can('purchase.receipt.update')"
          title="Lampiran Surat Jalan & Foto Penerimaan"
        />
      </div>

      <div class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t bg-muted/25 px-4 py-3.5 sm:px-6">
        <Button variant="outline" @click="open = false">Tutup</Button>

        <div class="flex flex-wrap items-center gap-2">
          <PurchasePdfActions
            type="receipt"
            :document-id="receipt?.id"
            :document-number="receipt?.document_number"
          />
          <!-- Tombol Aksi Cepat Buat Faktur Pembelian -->
          <Button
            v-if="receipt?.status === 'posted' && can('purchase.invoice.create') && can('purchase.invoice.view')"
            variant="outline"
            class="gap-1.5"
            @click="emit('createInvoice', receipt)"
          >
            <HugeiconsIcon :icon="File01Icon" class="size-4" aria-hidden="true" />
            Buat Faktur
          </Button>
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
            @click="emit('void', receipt)"
          >
            Batalkan (void)
          </Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
