<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  ArrowRight01Icon,
  CheckmarkCircle02Icon,
  ClipboardIcon,
  Invoice01Icon,
  MoneyBag02Icon,
  TruckDeliveryIcon,
} from '@hugeicons/core-free-icons'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useMerchantFormat } from '@/core/composables/useMerchantFormat'
import { cn } from '@/lib/utils'
import type { DashboardCapabilities, DashboardPurchaseData } from '../types/dashboard.types'
import DashboardKpiCard from './DashboardKpiCard.vue'
import DashboardRankedBarCard, { type RankedBarRow } from './DashboardRankedBarCard.vue'
import PurchasePipelineDonutChart from './PurchasePipelineDonutChart.vue'
import PurchaseTrendChart from './PurchaseTrendChart.vue'

const props = defineProps<{
  data: DashboardPurchaseData
  capabilities: DashboardCapabilities
}>()

const router = useRouter()
const { formatCurrency, formatDate } = useMerchantFormat()
const opsTab = ref('receipts')

const topSupplierRows = computed<RankedBarRow[]>(() =>
  props.data.charts.top_suppliers.map((item) => ({
    key: String(item.supplier_id),
    label: item.supplier_name,
    value: item.total_amount,
    formattedValue: formatCurrency(item.total_amount),
    secondaryText: `${item.order_count} PO`,
  })),
)
</script>

<template>
  <div class="flex flex-col gap-5">
    <!-- 4 Kartu KPI Pembelian -->
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <DashboardKpiCard
        title="Total Nilai Pembelian"
        :value="formatCurrency(data.kpis.total_purchase_amount)"
        :delta-pct="data.kpis.previous_purchase_pct"
        subtitle="PO disetujui pada periode aktif"
        :icon="MoneyBag02Icon"
        tone="success"
        featured
      />

      <DashboardKpiCard
        title="PO Menunggu Barang"
        :value="`${data.kpis.open_po_count} PO`"
        :subtitle="`Nilai ${formatCurrency(data.kpis.open_po_amount)}`"
        :icon="TruckDeliveryIcon"
        tone="info"
        action-label="Penerimaan"
        @action="router.push({ name: 'purchase.goods-receipts.index' })"
      />

      <DashboardKpiCard
        title="Menunggu Persetujuan"
        :value="`${data.kpis.pending_approval_count} Dokumen`"
        subtitle="PR diajukan & PO pending approval"
        :icon="ClipboardIcon"
        tone="warning"
        action-label="Purchase Order"
        @action="router.push({ name: 'purchase.orders.index' })"
      />

      <DashboardKpiCard
        v-if="capabilities.purchase_payable && data.kpis.outstanding_payable !== null"
        title="Hutang Supplier (AP)"
        :value="formatCurrency(data.kpis.outstanding_payable)"
        :subtitle="(data.kpis.overdue_invoices_count ?? 0) > 0 ? `${data.kpis.overdue_invoices_count} faktur lewat jatuh tempo` : 'Tidak ada faktur jatuh tempo'"
        :icon="Invoice01Icon"
        :tone="(data.kpis.overdue_invoices_count ?? 0) > 0 ? 'destructive' : 'accent'"
        action-label="Pembayaran"
        @action="router.push({ name: 'purchase.payments.index' })"
      />
      <DashboardKpiCard
        v-else
        title="Supplier Aktif"
        :value="`${data.charts.top_suppliers.length} Supplier`"
        subtitle="Supplier utama pada periode ini"
        :icon="Invoice01Icon"
        tone="accent"
        action-label="Daftar Supplier"
        @action="router.push({ name: 'partner.suppliers.index' })"
      />
    </div>

    <!-- Row Grafik Pembelian -->
    <div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12">
      <div class="md:col-span-2 xl:col-span-6">
        <PurchaseTrendChart :data="data.charts.purchase_trend" />
      </div>
      <div class="xl:col-span-3">
        <PurchasePipelineDonutChart :items="data.charts.po_pipeline" />
      </div>
      <div class="xl:col-span-3">
        <DashboardRankedBarCard
          title="Top 5 Supplier"
          description="Nilai belanja terbesar"
          :items="topSupplierRows"
          empty-text="Belum ada transaksi supplier."
          bar-class="bg-chart-2"
        />
      </div>
    </div>

    <!-- Row Bawah: Faktur Jatuh Tempo (AP) + Antrean Penerimaan / Approval -->
    <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <Card
        v-if="capabilities.purchase_payable"
        class="flex flex-col shadow-xs transition-colors hover:border-foreground/15 lg:col-span-6"
      >
        <CardHeader class="flex flex-row items-center justify-between gap-2 pb-3">
          <div class="flex flex-col gap-0.5">
            <CardTitle class="text-sm font-semibold">
              Faktur Supplier Belum Lunas
            </CardTitle>
            <CardDescription class="text-xs">
              Diurutkan dari tanggal jatuh tempo terdekat
            </CardDescription>
          </div>
          <Button
            variant="ghost"
            size="sm"
            class="h-7 text-xs"
            @click="router.push({ name: 'purchase.invoices.index' })"
          >
            <span>Semua Faktur</span>
            <HugeiconsIcon :icon="ArrowRight01Icon" data-icon="inline-end" />
          </Button>
        </CardHeader>

        <CardContent class="flex-1">
          <div
            v-if="!data.queues.due_invoices.length"
            class="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed py-8 text-center"
          >
            <div class="flex size-9 items-center justify-center rounded-full bg-success/10 text-success">
              <HugeiconsIcon :icon="CheckmarkCircle02Icon" class="size-4" />
            </div>
            <span class="text-xs text-muted-foreground">Tidak ada hutang faktur supplier yang belum lunas.</span>
          </div>

          <div v-else class="flex flex-col gap-1">
            <div
              v-for="inv in data.queues.due_invoices"
              :key="inv.id"
              class="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 -mx-2.5 transition-colors hover:bg-muted/40"
            >
              <div class="flex min-w-0 flex-col">
                <div class="flex items-center gap-2">
                  <span class="truncate text-xs font-semibold tabular-nums">{{ inv.document_number }}</span>
                  <Badge
                    v-if="inv.days_overdue > 0"
                    variant="destructive"
                    class="px-1.5 py-0 text-[10px] tabular-nums"
                  >
                    Lewat {{ inv.days_overdue }}h
                  </Badge>
                </div>
                <span class="truncate text-[11px] text-muted-foreground">
                  {{ inv.supplier_name }} · Jatuh tempo {{ formatDate(inv.due_date) }}
                </span>
              </div>
              <div class="flex shrink-0 flex-col items-end tabular-nums">
                <span class="text-xs font-semibold text-foreground">
                  {{ formatCurrency(inv.balance_amount) }}
                </span>
                <span class="text-[11px] text-muted-foreground">
                  {{ inv.payment_status_label }}
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card :class="cn('flex flex-col shadow-xs transition-colors hover:border-foreground/15', capabilities.purchase_payable ? 'lg:col-span-6' : 'lg:col-span-12')">
        <CardHeader class="flex flex-row items-center justify-between gap-2 pb-3">
          <div class="flex flex-col gap-0.5">
            <CardTitle class="text-sm font-semibold">
              Antrean Pengadaan
            </CardTitle>
            <CardDescription class="text-xs">
              PO menunggu barang & dokumen perlu persetujuan
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent class="flex-1">
          <Tabs v-model="opsTab" class="flex flex-col gap-3">
            <TabsList class="w-fit">
              <TabsTrigger value="receipts" class="text-xs">
                Tunggu Barang ({{ data.queues.pending_receipts.length }})
              </TabsTrigger>
              <TabsTrigger value="approvals" class="text-xs">
                Perlu Approval ({{ data.queues.pending_approvals.length }})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="receipts" class="m-0">
              <div v-if="!data.queues.pending_receipts.length" class="rounded-lg border border-dashed py-8 text-center text-xs text-muted-foreground">
                Tidak ada PO yang menunggu penerimaan barang.
              </div>
              <div v-else class="flex flex-col gap-1">
                <div
                  v-for="po in data.queues.pending_receipts"
                  :key="po.id"
                  class="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 -mx-2.5 transition-colors hover:bg-muted/40"
                >
                  <div class="flex min-w-0 flex-col">
                    <div class="flex items-center gap-2">
                      <span class="truncate text-xs font-semibold tabular-nums">{{ po.document_number }}</span>
                      <Badge variant="outline" class="px-1.5 py-0 text-[10px]">
                        {{ po.status_label }}
                      </Badge>
                    </div>
                    <span class="truncate text-[11px] text-muted-foreground">
                      {{ po.supplier_name }} · {{ po.warehouse_name }}
                      <span v-if="po.expected_date"> · Est. {{ formatDate(po.expected_date) }}</span>
                    </span>
                  </div>
                  <span class="shrink-0 text-xs font-semibold tabular-nums">
                    {{ formatCurrency(po.grand_total) }}
                  </span>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="approvals" class="m-0">
              <div v-if="!data.queues.pending_approvals.length" class="rounded-lg border border-dashed py-8 text-center text-xs text-muted-foreground">
                Tidak ada PR atau PO yang menunggu persetujuan.
              </div>
              <div v-else class="flex flex-col gap-1">
                <div
                  v-for="doc in data.queues.pending_approvals"
                  :key="`${doc.type}-${doc.id}`"
                  class="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 -mx-2.5 transition-colors hover:bg-muted/40"
                >
                  <div class="flex min-w-0 flex-col">
                    <div class="flex items-center gap-2">
                      <Badge variant="secondary" class="px-1.5 py-0 text-[10px]">
                        {{ doc.type === 'purchase_order' ? 'PO' : 'PR' }}
                      </Badge>
                      <span class="truncate text-xs font-semibold tabular-nums">{{ doc.document_number }}</span>
                    </div>
                    <span class="truncate text-[11px] text-muted-foreground">
                      {{ doc.label }} · {{ formatDate(doc.date) }}
                    </span>
                  </div>
                  <span v-if="doc.amount !== null" class="shrink-0 text-xs font-semibold tabular-nums">
                    {{ formatCurrency(doc.amount) }}
                  </span>
                  <Badge v-else variant="outline" class="shrink-0 text-[10px]">
                    {{ doc.status_label }}
                  </Badge>
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
