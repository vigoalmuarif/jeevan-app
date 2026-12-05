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
  ShoppingBag01Icon,
  UnavailableIcon,
  WarehouseIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCan } from "@/core/composables/useCan";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import PurchaseApprovalTimeline from "../../components/PurchaseApprovalTimeline.vue";
import PurchasePdfActions from "../../components/PurchasePdfActions.vue";
import type { PurchaseOrder } from "../../types/purchase-order.types";

const open = defineModel<boolean>("open", { default: false });
const props = defineProps<{ order?: PurchaseOrder }>();
const emit = defineEmits<{
  submit: [order: PurchaseOrder];
  approve: [order: PurchaseOrder];
  reject: [order: PurchaseOrder];
  requestRevision: [order: PurchaseOrder];
  cancel: [order: PurchaseOrder];
  closeOrder: [order: PurchaseOrder];
  receive: [order: PurchaseOrder];
}>();

const { can } = useCan();
const activeTab = ref("items");
const grStatusLabels: Record<string, string> = {
  draft: "Draft",
  posted: "Diposting",
  voided: "Dibatalkan",
};

watch([open, () => props.order?.id], ([isOpen]) => {
  if (isOpen) activeTab.value = "items";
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
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? value : dateFormat.format(parsed);
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : dateTimeFormat.format(parsed);
}

const statusLabels: Record<string, string> = {
  draft: "Draft",
  pending_approval: "Menunggu Persetujuan",
  revision_requested: "Perlu Revisi",
  approved: "Disetujui",
  rejected: "Ditolak",
  partially_received: "Diterima Sebagian",
  received: "Diterima Penuh",
  closed: "Ditutup",
  cancelled: "Dibatalkan",
};

const statusVariants: Record<
  string,
  "secondary" | "default" | "destructive" | "outline"
> = {
  draft: "secondary",
  pending_approval: "outline",
  revision_requested: "outline",
  approved: "default",
  rejected: "destructive",
  partially_received: "outline",
  received: "default",
  closed: "secondary",
  cancelled: "destructive",
};

const statusLabel = computed(() =>
  props.order ? (statusLabels[props.order.status] ?? props.order.status) : "",
);
const itemDiscountTotal = computed(() =>
  (props.order?.items ?? []).reduce(
    (sum, item) => sum + (Number(item.discount_amount) || 0),
    0,
  ),
);
const grossSubtotal = computed(
  () => (Number(props.order?.items_subtotal) || 0) + itemDiscountTotal.value,
);
const statusIcon = computed(() => {
  switch (props.order?.status) {
    case "approved":
    case "received":
      return CheckmarkCircleIcon;
    case "cancelled":
      return CancelCircleIcon;
    case "closed":
      return UnavailableIcon;
    default:
      return Alert02Icon;
  }
});
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      class="flex h-[94dvh] max-h-[97dvh] w-[calc(100vw-0.5rem)] max-w-[calc(100vw-0.5rem)] flex-col gap-0 overflow-hidden p-0 sm:w-[calc(100vw-2rem)] sm:max-w-6xl"
    >
      <DialogHeader class="shrink-0 border-b bg-muted/20 px-4 py-4 pr-12 sm:px-6 sm:py-5">
        <div class="flex items-center gap-3">
          <div
            class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
          >
            <HugeiconsIcon :icon="ShoppingBag01Icon" aria-hidden="true" />
          </div>
          <div class="min-w-0 space-y-1">
            <DialogTitle class="truncate">
              Purchase Order {{ order?.document_number }}
            </DialogTitle>
            <DialogDescription>
              Detail komitmen pesanan ke supplier dan status pemenuhan barang.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <template v-if="order">
        <div
          class="min-h-0 min-w-0 flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-6"
        >
          <!-- Banner Pembatalan / Penolakan -->
          <div
            v-if="order.status === 'cancelled' || order.status === 'rejected'"
            class="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
          >
            <HugeiconsIcon
              :icon="CancelCircleIcon"
              class="mt-0.5 size-5 shrink-0"
              aria-hidden="true"
            />
            <div>
              <p class="font-medium">
                {{ order.status === 'rejected' ? 'Purchase Order Ditolak' : 'Purchase Order Dibatalkan' }}
              </p>
              <p v-if="order.reject_reason || order.cancel_reason" class="mt-0.5 text-xs">
                Alasan: {{ order.reject_reason || order.cancel_reason }}
              </p>
            </div>
          </div>

          <!-- Timeline Multi-Level Approval & Catatan Revisi -->
          <PurchaseApprovalTimeline
            :steps="order.approval_steps"
            :revision-notes="order.revision_notes"
          />

          <!-- Banner Retur Pembelian jika ada barang yang diretur dari penerimaan PO ini -->
          <div
            v-if="order.has_returns"
            class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5 text-sm text-amber-900 dark:text-amber-200"
          >
            <div class="flex items-center gap-2.5">
              <HugeiconsIcon
                :icon="RotateCcw"
                class="size-5 shrink-0 text-amber-600 dark:text-amber-400"
                aria-hidden="true"
              />
              <span>
                Terdapat <strong>{{ quantityFormat.format(Number(order.total_returned_items)) }}</strong> barang yang telah diretur ke supplier dari penerimaan PO ini.
              </span>
            </div>
            <Badge variant="outline" class="border-amber-500/40 text-amber-700 dark:text-amber-300 text-xs">
              Fulfillment Terpengaruh Retur
            </Badge>
          </div>

          <!-- Header Dokumen -->
          <section class="overflow-hidden rounded-xl border">
            <header class="bg-primary/5 px-4 py-3">
              <h3 class="text-sm font-semibold">Informasi Purchase Order</h3>
              <p class="text-xs text-muted-foreground">
                Ringkasan status, supplier, gudang, jadwal pengiriman, dan ketentuan pembayaran.
              </p>
            </header>
            <div
              class="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3"
            >
              <div class="flex min-w-0 items-center gap-3">
                <HugeiconsIcon
                  :icon="statusIcon"
                  class="size-6 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <div class="min-w-0">
                  <p class="text-xs text-muted-foreground">Status Dokumen</p>
                  <Badge
                    :variant="statusVariants[order.status] ?? 'outline'"
                    class="mt-1"
                  >
                    {{ statusLabel }}
                  </Badge>
                </div>
              </div>

              <div class="flex min-w-0 items-center gap-3">
                <HugeiconsIcon
                  :icon="Calendar02Icon"
                  class="size-6 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <div class="min-w-0">
                  <p class="text-xs text-muted-foreground">Tanggal Pesanan</p>
                  <p class="truncate text-sm font-medium tabular-nums">
                    {{ formatDateOnly(order.order_date) }}
                  </p>
                </div>
              </div>

              <div class="flex min-w-0 items-center gap-3">
                <HugeiconsIcon
                  :icon="Calendar02Icon"
                  class="size-6 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <div class="min-w-0">
                  <p class="text-xs text-muted-foreground">
                    Ekspektasi Pengiriman
                  </p>
                  <p class="truncate text-sm font-medium tabular-nums">
                    {{ formatDateOnly(order.expected_date) }}
                  </p>
                </div>
              </div>

              <div class="flex min-w-0 items-center gap-3">
                <HugeiconsIcon
                  :icon="DeliveryTruck01Icon"
                  class="size-6 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <div class="min-w-0">
                  <p class="text-xs text-muted-foreground">Supplier</p>
                  <p
                    class="truncate text-sm font-medium"
                    :title="order.supplier_name"
                  >
                    {{ order.supplier_name }}
                  </p>
                </div>
              </div>

              <div class="flex min-w-0 items-center gap-3">
                <HugeiconsIcon
                  :icon="WarehouseIcon"
                  class="size-6 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <div class="min-w-0">
                  <p class="text-xs text-muted-foreground">Gudang Tujuan</p>
                  <p
                    class="truncate text-sm font-medium"
                    :title="order.warehouse_name"
                  >
                    {{ order.warehouse_name }}
                  </p>
                </div>
              </div>

              <div class="flex min-w-0 items-center gap-3">
                <HugeiconsIcon
                  :icon="CreditCardIcon"
                  class="size-6 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <div class="min-w-0">
                  <p class="text-xs text-muted-foreground">Syarat Pembayaran</p>
                  <p class="text-sm font-medium">
                    {{
                      order.payment_term_days > 0
                        ? `Tempo ${order.payment_term_days} hari`
                        : "Tunai / Cash"
                    }}
                  </p>
                </div>
              </div>

              <div
                v-if="order.notes"
                class="col-span-full flex min-w-0 items-start gap-3 border-t pt-3"
              >
                <HugeiconsIcon
                  :icon="File01Icon"
                  class="mt-0.5 size-6 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <div class="min-w-0">
                  <p class="text-xs text-muted-foreground">Catatan</p>
                  <p class="whitespace-pre-wrap text-sm text-foreground">
                    {{ order.notes }}
                  </p>
                </div>
              </div>

              <div
                v-if="order.purchase_requests?.length"
                class="col-span-full flex min-w-0 items-start gap-3 border-t pt-3"
              >
                <HugeiconsIcon
                  :icon="File01Icon"
                  class="mt-0.5 size-6 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <div class="min-w-0">
                  <p class="text-xs text-muted-foreground">
                    Sumber Purchase Request
                  </p>
                  <div class="mt-1 flex flex-wrap items-center gap-1.5">
                    <Badge
                      v-for="request in order.purchase_requests"
                      :key="request.id"
                      variant="outline"
                    >
                      {{ request.document_number }}
                    </Badge>
                  </div>
                </div>
              </div>

              <!-- Jejak Audit Dokumen -->
              <div
                class="col-span-full grid grid-cols-1 gap-3 border-t pt-3 text-xs sm:grid-cols-2 lg:grid-cols-4"
              >
                <div class="min-w-0">
                  <p class="text-muted-foreground">Dibuat Oleh</p>
                  <p class="mt-0.5 truncate font-medium text-foreground">
                    {{ order.created_by_name || "—" }}
                  </p>
                  <p class="text-[11px] text-muted-foreground tabular-nums">
                    {{ formatDateTime(order.created_at) }}
                  </p>
                </div>

                <div v-if="order.submitted_at" class="min-w-0">
                  <p class="text-muted-foreground">Diajukan Oleh</p>
                  <p class="mt-0.5 truncate font-medium text-foreground">
                    {{ order.submitted_by_name || "—" }}
                  </p>
                  <p class="text-[11px] text-muted-foreground tabular-nums">
                    {{ formatDateTime(order.submitted_at) }}
                  </p>
                </div>

                <div v-if="order.approved_at" class="min-w-0">
                  <p class="text-muted-foreground">Disetujui Oleh</p>
                  <p class="mt-0.5 truncate font-medium text-emerald-600 dark:text-emerald-400">
                    {{ order.approved_by_name || "—" }}
                  </p>
                  <p class="text-[11px] text-muted-foreground tabular-nums">
                    {{ formatDateTime(order.approved_at) }}
                  </p>
                </div>

                <div v-if="order.rejected_at" class="min-w-0">
                  <p class="text-muted-foreground">Ditolak Oleh</p>
                  <p class="mt-0.5 truncate font-medium text-destructive">
                    {{ order.rejected_by_name || "—" }}
                  </p>
                  <p class="text-[11px] text-muted-foreground tabular-nums">
                    {{ formatDateTime(order.rejected_at) }}
                  </p>
                </div>

                <div v-if="order.cancelled_at" class="min-w-0">
                  <p class="text-muted-foreground">Dibatalkan Oleh</p>
                  <p class="mt-0.5 truncate font-medium text-destructive">
                    {{ order.cancelled_by_name || "—" }}
                  </p>
                  <p class="text-[11px] text-muted-foreground tabular-nums">
                    {{ formatDateTime(order.cancelled_at) }}
                  </p>
                </div>

                <div
                  v-if="order.updated_by_name && order.updated_at !== order.created_at"
                  class="min-w-0"
                >
                  <p class="text-muted-foreground">Diubah Terakhir</p>
                  <p class="mt-0.5 truncate font-medium text-foreground">
                    {{ order.updated_by_name }}
                  </p>
                  <p class="text-[11px] text-muted-foreground tabular-nums">
                    {{ formatDateTime(order.updated_at) }}
                  </p>
                </div>
              </div>
            </div>
          </section>

          <Tabs v-model="activeTab" class="min-w-0">
            <TabsList class="w-full justify-start sm:w-fit">
              <TabsTrigger value="items">Item Produk</TabsTrigger>
              <TabsTrigger value="receipts">
                Riwayat Penerimaan
                <Badge
                  v-if="order.goods_receipts?.length"
                  variant="secondary"
                  class="ml-1.5 px-1.5 py-0 text-[10px]"
                >
                  {{ order.goods_receipts.length }}
                </Badge>
              </TabsTrigger>
            </TabsList>

            <!-- Tabel Item -->
            <TabsContent value="items" class="mt-2 min-w-0">
              <section class="overflow-hidden rounded-xl border">
                <header class="bg-primary/5 px-4 py-3">
                  <h3 class="text-sm font-semibold">Daftar Barang Pesanan & Status Pemenuhan</h3>
                  <p class="text-xs text-muted-foreground">
                    Rincian kuantitas dipesan, riwayat penerimaan, mutasi retur, dan sisa yang belum dipenuhi.
                  </p>
                </header>
                <div class="overflow-x-auto">
                  <table class="w-full text-left text-sm min-w-[950px]">
                    <thead class="border-b bg-muted/40 text-xs text-muted-foreground">
                      <tr>
                        <th class="p-3">Produk / Varian</th>
                        <th class="p-3 text-right">Dipesan</th>
                        <th class="p-3 text-right">Diterima & Retur</th>
                        <th class="p-3 text-right">Sisa Pesanan</th>
                        <th class="p-3 text-right">Harga Satuan</th>
                        <th class="p-3 text-right">Diskon</th>
                        <th class="p-3 text-right">Pajak</th>
                        <th class="p-3 text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y">
                      <tr
                        v-for="item in order.items"
                        :key="item.id"
                        class="hover:bg-muted/20"
                      >
                        <td class="p-3">
                          <p class="font-medium text-foreground">
                            {{ item.product_name }}
                          </p>
                          <p class="text-xs text-muted-foreground">
                            {{
                              item.variant_name ? `${item.variant_name} · ` : ""
                            }}SKU: {{ item.sku }}
                          </p>
                          <p
                            v-if="item.notes"
                            class="mt-0.5 text-xs italic text-muted-foreground"
                          >
                            {{ item.notes }}
                          </p>
                        </td>
                        <td class="p-3 text-right whitespace-nowrap tabular-nums">
                          <span class="font-medium text-foreground">
                            {{ quantityFormat.format(Number(item.unit_quantity)) }}
                          </span>
                          <span class="text-xs text-muted-foreground ml-1">
                            {{ item.unit_code }}
                          </span>
                        </td>

                        <!-- Kolom Diterima & Retur -->
                        <td class="p-3 text-right whitespace-nowrap tabular-nums">
                          <template v-if="Number(item.returned_unit_quantity) > 0">
                            <div class="font-medium text-foreground">
                              {{
                                quantityFormat.format(
                                  Number(
                                    item.received_unit_quantity ??
                                      Number(item.received_base_quantity) / (Number(item.conversion_rate) || 1),
                                  ),
                                )
                              }}
                              {{ item.unit_code }} (masuk)
                            </div>
                            <div class="mt-0.5 flex items-center justify-end gap-1.5 text-xs">
                              <Badge
                                variant="outline"
                                class="border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400 px-1 py-0 text-[10px]"
                              >
                                -{{ quantityFormat.format(Number(item.returned_unit_quantity)) }} {{ item.unit_code }} retur
                              </Badge>
                              <span class="font-semibold text-emerald-600 dark:text-emerald-400">
                                = {{ quantityFormat.format(Number(item.net_received_unit_quantity)) }} {{ item.unit_code }} bersih
                              </span>
                            </div>
                          </template>
                          <template v-else>
                            <span
                              :class="
                                Number(item.received_base_quantity) > 0
                                  ? 'text-primary font-medium'
                                  : 'text-muted-foreground'
                              "
                            >
                              {{
                                quantityFormat.format(
                                  Number(
                                    item.received_unit_quantity ??
                                      Number(item.received_base_quantity) / (Number(item.conversion_rate) || 1),
                                  ),
                                )
                              }}
                              {{ item.unit_code }}
                            </span>
                          </template>
                        </td>

                        <!-- Kolom Sisa Pesanan -->
                        <td class="p-3 text-right whitespace-nowrap tabular-nums">
                          <span
                            :class="
                              Number(item.remaining_base_quantity) > 0
                                ? 'text-amber-600 dark:text-amber-400 font-medium'
                                : 'text-muted-foreground'
                            "
                          >
                            {{
                              quantityFormat.format(
                                Number(item.remaining_unit_quantity),
                              )
                            }}
                            {{ item.unit_code }}
                          </span>
                        </td>
                        <td class="p-3 text-right whitespace-nowrap tabular-nums">
                          {{ currencyFormat.format(Number(item.unit_price)) }}
                        </td>
                        <td
                          class="p-3 text-right whitespace-nowrap text-muted-foreground tabular-nums"
                        >
                          {{
                            Number(item.discount_amount) > 0
                              ? currencyFormat.format(Number(item.discount_amount))
                              : "—"
                          }}
                        </td>
                        <td
                          class="p-3 text-right whitespace-nowrap text-muted-foreground tabular-nums"
                        >
                          {{ Number(item.tax_rate) > 0 ? `${item.tax_rate}%` : "—" }}
                        </td>
                        <td class="p-3 text-right whitespace-nowrap font-medium tabular-nums">
                          {{ currencyFormat.format(Number(item.line_total)) }}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              <!-- Ringkasan Biaya -->
              <div class="mt-4 flex justify-end">
                <div
                  class="flex flex-col gap-1.5 w-full max-w-xs rounded-lg border bg-muted/20 p-3 text-sm tabular-nums"
                >
                  <div class="flex justify-between text-muted-foreground">
                    <span>{{ itemDiscountTotal > 0 ? 'Subtotal Bruto:' : 'Subtotal Item:' }}</span>
                    <span>{{
                      currencyFormat.format(grossSubtotal)
                    }}</span>
                  </div>
                  <div
                    v-if="itemDiscountTotal > 0"
                    class="flex justify-between text-destructive"
                  >
                    <span>Diskon Per Item:</span>
                    <span>-{{
                      currencyFormat.format(itemDiscountTotal)
                    }}</span>
                  </div>
                  <div
                    v-if="Number(order.discount_amount) > 0"
                    class="flex justify-between text-destructive"
                  >
                    <span>Diskon Dokumen:</span>
                    <span>-{{
                      currencyFormat.format(Number(order.discount_amount))
                    }}</span>
                  </div>
                  <div
                    v-if="Number(order.tax_amount) > 0"
                    class="flex justify-between text-muted-foreground"
                  >
                    <span>Pajak:</span>
                    <span>{{
                      currencyFormat.format(Number(order.tax_amount))
                    }}</span>
                  </div>
                  <div
                    class="flex justify-between border-t pt-1.5 font-semibold text-foreground"
                  >
                    <span>Total Tagihan Pesanan:</span>
                    <span class="text-primary">{{
                      currencyFormat.format(Number(order.grand_total))
                    }}</span>
                  </div>
                </div>
              </div>
            </TabsContent>

            <!-- Riwayat Penerimaan -->
            <TabsContent value="receipts" class="mt-2 min-w-0">
              <div v-if="order.goods_receipts?.length" class="space-y-3">
                <h4 class="text-sm font-semibold flex items-center gap-2">
                  <HugeiconsIcon
                    :icon="PackageCheck"
                    class="size-4 text-primary"
                    aria-hidden="true"
                  />
                  Riwayat Penerimaan Barang ({{ order.goods_receipts.length }})
                </h4>
                <div class="divide-y rounded-lg border text-sm">
                  <div
                    v-for="gr in order.goods_receipts"
                    :key="gr.id"
                    class="flex items-center justify-between p-3 hover:bg-muted/10"
                  >
                    <div>
                      <span class="font-medium text-foreground">{{
                        gr.document_number
                      }}</span>
                      <span class="ml-2 text-xs text-muted-foreground tabular-nums">
                        Tanggal: {{ formatDateOnly(gr.receipt_date) }}
                      </span>
                    </div>
                    <div class="flex items-center gap-2">
                      <Badge
                        v-if="gr.has_returns"
                        variant="outline"
                        class="border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400 text-xs"
                      >
                        <HugeiconsIcon :icon="RotateCcw" class="mr-1 size-3" aria-hidden="true" />
                        Terdapat Retur
                      </Badge>
                      <Badge variant="outline">{{ grStatusLabels[gr.status] ?? gr.status }}</Badge>
                    </div>
                  </div>
                </div>
              </div>
              <div v-else class="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                Belum ada riwayat penerimaan barang.
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </template>

      <div
        class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t bg-muted/25 px-4 py-3.5 sm:px-6"
      >
        <Button variant="outline" @click="open = false">Tutup</Button>

        <div class="flex flex-wrap items-center gap-2">
          <PurchasePdfActions
            type="order"
            :document-id="order?.id"
            :document-number="order?.document_number"
          />
          <!-- Draft / Perlu Revisi: Ajukan PO -->
          <Button
            v-if="
              (order?.status === 'draft' || order?.status === 'revision_requested') &&
              (can('purchase.order.create') || can('purchase.order.update') || can('purchase.order.approve'))
            "
            @click="emit('submit', order!)"
          >
            <HugeiconsIcon
              :icon="CheckmarkCircleIcon"
              data-icon="inline-start"
              aria-hidden="true"
            />
            {{ order?.status === 'revision_requested' ? 'Ajukan Ulang' : 'Ajukan PO' }}
          </Button>

          <!-- Pending Approval: Setujui Level Ini, Minta Revisi, Tolak -->
          <template v-if="order?.status === 'pending_approval' && can('purchase.order.approve') && order.can_current_user_approve !== false">
            <Button @click="emit('approve', order!)">
              <HugeiconsIcon
                :icon="CheckmarkCircleIcon"
                data-icon="inline-start"
                aria-hidden="true"
              />
              Setujui{{ order.current_approval_step ? ` (Lv.${order.current_approval_step.level})` : '' }}
            </Button>
            <Button variant="outline" @click="emit('requestRevision', order!)">
              <HugeiconsIcon
                :icon="RotateCcw"
                data-icon="inline-start"
                aria-hidden="true"
              />
              Minta Revisi
            </Button>
            <Button variant="destructive" @click="emit('reject', order!)">
              <HugeiconsIcon
                :icon="CancelCircleIcon"
                data-icon="inline-start"
                aria-hidden="true"
              />
              Tolak
            </Button>
          </template>

          <!-- Approved / Partially Received: Terima Barang shortcut -->
          <Button
            v-if="
              (order?.status === 'approved' ||
                order?.status === 'partially_received') &&
              can('purchase.receipt.create') &&
              can('purchase.receipt.view')
            "
            @click="emit('receive', order!)"
          >
            <HugeiconsIcon
              :icon="PackageCheck"
              data-icon="inline-start"
              aria-hidden="true"
            />
            Terima Barang
          </Button>

          <!-- Approved / Partially Received: Tutup PO -->
          <Button
            v-if="
              (order?.status === 'approved' ||
                order?.status === 'partially_received') &&
              can('purchase.order.close')
            "
            variant="outline"
            @click="emit('closeOrder', order!)"
          >
            <HugeiconsIcon
              :icon="UnavailableIcon"
              data-icon="inline-start"
              aria-hidden="true"
            />
            Tutup PO
          </Button>

          <!-- Draft, Pending Approval, Revision Requested, or Approved without receipt: Batalkan -->
          <Button
            v-if="
              (order?.status === 'draft' ||
                order?.status === 'pending_approval' ||
                order?.status === 'revision_requested' ||
                order?.status === 'approved') &&
              can('purchase.order.cancel')
            "
            variant="destructive"
            @click="emit('cancel', order!)"
          >
            <HugeiconsIcon
              :icon="CancelCircleIcon"
              data-icon="inline-start"
              aria-hidden="true"
            />
            Batalkan PO
          </Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
