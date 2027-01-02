<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  Alert02Icon,
  ArrowRight01Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  DeliveryBox01Icon,
  PackageIcon,
  TruckDeliveryIcon,
} from '@hugeicons/core-free-icons'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useMerchantFormat } from '@/core/composables/useMerchantFormat'
import type { DashboardCapabilities, DashboardInventoryData } from '../types/dashboard.types'
import DashboardKpiCard from './DashboardKpiCard.vue'
import DashboardRankedBarCard, { type RankedBarRow } from './DashboardRankedBarCard.vue'
import StockHealthDonutChart from './StockHealthDonutChart.vue'
import StockMovementChart from './StockMovementChart.vue'

const props = defineProps<{
  data: DashboardInventoryData
  capabilities: DashboardCapabilities
}>()

const router = useRouter()
const { formatCurrency, formatDate } = useMerchantFormat()
const alertTab = ref('low_stock')
const queueTab = ref('transfers')

const totalAlerts = computed(
  () => props.data.kpis.low_stock_count + props.data.kpis.out_of_stock_count,
)

const totalPendingTasks = computed(
  () =>
    props.data.kpis.pending_requests_count
    + props.data.kpis.in_transit_transfers_count
    + props.data.kpis.active_opnames_count,
)

const fastMovingRows = computed<RankedBarRow[]>(() =>
  props.data.charts.fast_moving.map((item) => ({
    key: String(item.product_variant_id),
    label: item.variant_name ? `${item.product_name} — ${item.variant_name}` : item.product_name,
    sublabel: item.sku ?? undefined,
    value: item.quantity_out,
    formattedValue: `${Number(item.quantity_out).toLocaleString('id-ID')} ${item.unit_name}`,
  })),
)
</script>

<template>
  <div class="flex flex-col gap-5">
    <!-- 4 Kartu KPI Gudang -->
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <DashboardKpiCard
        v-if="capabilities.inventory_value && data.kpis.total_stock_value !== null"
        title="Estimasi Nilai Persediaan"
        :value="formatCurrency(data.kpis.total_stock_value)"
        :subtitle="`${data.kpis.active_sku_count.toLocaleString('id-ID')} SKU · ${data.kpis.total_stock_quantity.toLocaleString('id-ID')} unit`"
        :icon="PackageIcon"
        tone="success"
        featured
        action-label="Stok Gudang"
        @action="router.push({ name: 'inventory.warehouse-stocks.index' })"
      />
      <DashboardKpiCard
        v-else
        title="SKU & Total Kuantitas"
        :value="`${data.kpis.active_sku_count.toLocaleString('id-ID')} SKU`"
        :subtitle="`Total saldo ${data.kpis.total_stock_quantity.toLocaleString('id-ID')} unit`"
        :icon="PackageIcon"
        tone="success"
        featured
        action-label="Stok Gudang"
        @action="router.push({ name: 'inventory.warehouse-stocks.index' })"
      />

      <DashboardKpiCard
        title="Stok Menipis & Habis"
        :value="totalAlerts.toLocaleString('id-ID')"
        :subtitle="`${data.kpis.out_of_stock_count} habis · ${data.kpis.low_stock_count} menipis`"
        :icon="Alert02Icon"
        :tone="totalAlerts > 0 ? 'destructive' : 'success'"
      />

      <DashboardKpiCard
        title="Batch Kedaluwarsa (H+30)"
        :value="data.kpis.expiring_batches_count.toLocaleString('id-ID')"
        subtitle="Batch aktif berisiko kedaluwarsa"
        :icon="Clock01Icon"
        :tone="data.kpis.expiring_batches_count > 0 ? 'warning' : 'accent'"
        action-label="Lihat Batch"
        @action="router.push({ name: 'inventory.stock-batches.index' })"
      />

      <DashboardKpiCard
        title="Antrean Tugas Gudang"
        :value="totalPendingTasks.toLocaleString('id-ID')"
        :subtitle="`${data.kpis.in_transit_transfers_count} kirim · ${data.kpis.pending_requests_count} minta · ${data.kpis.active_opnames_count} opname`"
        :icon="TruckDeliveryIcon"
        tone="info"
        action-label="Transfer"
        @action="router.push({ name: 'inventory.stock-transfers.index' })"
      />
    </div>

    <!-- Row Grafik Gudang: lega di semua ukuran layar -->
    <div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12">
      <div class="md:col-span-2 xl:col-span-6">
        <StockMovementChart :data="data.charts.stock_movements" />
      </div>
      <div class="xl:col-span-3">
        <StockHealthDonutChart :items="data.charts.stock_health" />
      </div>
      <div class="xl:col-span-3">
        <DashboardRankedBarCard
          title="Fast-Moving"
          description="Top 5 barang keluar terbanyak"
          :items="fastMovingRows"
          empty-text="Belum ada barang keluar."
          bar-class="bg-chart-4"
        />
      </div>
    </div>

    <!-- Row Bawah: Peringatan Stok & Batch (7 kol) + Antrean Dokumen Gudang (5 kol) -->
    <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <Card class="flex flex-col shadow-xs transition-colors hover:border-foreground/15 lg:col-span-7">
        <CardHeader class="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
          <div class="flex flex-col gap-0.5">
            <CardTitle class="text-sm font-semibold">
              Peringatan Stok & Batch
            </CardTitle>
            <CardDescription class="text-xs">
              Prioritas restock & pengawasan kedaluwarsa FEFO
            </CardDescription>
          </div>
          <Button
            variant="ghost"
            size="sm"
            class="h-7 text-xs"
            @click="router.push({ name: alertTab === 'low_stock' ? 'inventory.warehouse-stocks.index' : 'inventory.stock-batches.index' })"
          >
            <span>Buka Halaman</span>
            <HugeiconsIcon :icon="ArrowRight01Icon" data-icon="inline-end" />
          </Button>
        </CardHeader>

        <CardContent class="flex-1">
          <Tabs v-model="alertTab" class="flex flex-col gap-3">
            <TabsList class="w-fit">
              <TabsTrigger value="low_stock" class="gap-1.5 text-xs">
                <span>Stok Menipis</span>
                <Badge v-if="totalAlerts > 0" variant="destructive" class="px-1.5 py-0 text-[10px] tabular-nums">
                  {{ totalAlerts }}
                </Badge>
              </TabsTrigger>
              <TabsTrigger value="expiring" class="gap-1.5 text-xs">
                <span>Segera Kedaluwarsa</span>
                <Badge v-if="data.kpis.expiring_batches_count > 0" variant="secondary" class="px-1.5 py-0 text-[10px] tabular-nums">
                  {{ data.kpis.expiring_batches_count }}
                </Badge>
              </TabsTrigger>
            </TabsList>

            <TabsContent value="low_stock" class="m-0">
              <div
                v-if="!data.alerts.low_stocks.length"
                class="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed py-8 text-center"
              >
                <div class="flex size-9 items-center justify-center rounded-full bg-success/10 text-success">
                  <HugeiconsIcon :icon="CheckmarkCircle02Icon" class="size-4" />
                </div>
                <span class="text-xs text-muted-foreground">Tidak ada produk di bawah batas minimum.</span>
              </div>
              <div v-else class="flex flex-col gap-1">
                <div
                  v-for="item in data.alerts.low_stocks"
                  :key="`${item.warehouse_id}-${item.product_variant_id}`"
                  class="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 -mx-2.5 transition-colors hover:bg-muted/40"
                >
                  <div class="flex min-w-0 flex-col">
                    <span class="truncate text-xs font-medium text-foreground">
                      {{ item.product_name }}
                      <span v-if="item.variant_name" class="text-muted-foreground">— {{ item.variant_name }}</span>
                    </span>
                    <span class="truncate text-[11px] text-muted-foreground">
                      {{ item.warehouse_name }}
                      <span v-if="item.is_system_outlet"> (Outlet)</span>
                      · Min {{ item.min_quantity }} {{ item.unit_name }}
                    </span>
                  </div>
                  <div class="flex shrink-0 items-center gap-2">
                    <span class="text-xs font-semibold tabular-nums">
                      {{ item.quantity }} {{ item.unit_name }}
                    </span>
                    <Badge :variant="item.status === 'out_of_stock' ? 'destructive' : 'outline'" class="text-[10px]">
                      {{ item.status === 'out_of_stock' ? 'Habis' : 'Menipis' }}
                    </Badge>
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="expiring" class="m-0">
              <div
                v-if="!data.alerts.expiring_batches.length"
                class="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed py-8 text-center"
              >
                <div class="flex size-9 items-center justify-center rounded-full bg-success/10 text-success">
                  <HugeiconsIcon :icon="CheckmarkCircle02Icon" class="size-4" />
                </div>
                <span class="text-xs text-muted-foreground">Tidak ada batch mendekati kedaluwarsa dalam 30 hari.</span>
              </div>
              <div v-else class="flex flex-col gap-1">
                <div
                  v-for="batch in data.alerts.expiring_batches"
                  :key="batch.id"
                  class="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 -mx-2.5 transition-colors hover:bg-muted/40"
                >
                  <div class="flex min-w-0 flex-col">
                    <span class="truncate text-xs font-medium text-foreground">
                      {{ batch.product_name }}
                      <span v-if="batch.variant_name" class="text-muted-foreground">— {{ batch.variant_name }}</span>
                    </span>
                    <span class="truncate text-[11px] text-muted-foreground">
                      Batch {{ batch.batch_number }} · {{ batch.warehouse_name }} · Sisa {{ batch.qty_remaining }}
                    </span>
                  </div>
                  <div class="flex shrink-0 items-center gap-2">
                    <span class="text-xs text-muted-foreground tabular-nums">
                      {{ formatDate(batch.expiry_date) }}
                    </span>
                    <Badge :variant="batch.status === 'expired' ? 'destructive' : 'outline'" class="text-[10px] tabular-nums">
                      {{ batch.days_remaining < 0 ? `Lewat ${Math.abs(batch.days_remaining)}h` : `${batch.days_remaining}h lagi` }}
                    </Badge>
                  </div>
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <Card class="flex flex-col shadow-xs transition-colors hover:border-foreground/15 lg:col-span-5">
        <CardHeader class="flex flex-row items-center justify-between gap-2 pb-3">
          <div class="flex flex-col gap-0.5">
            <CardTitle class="flex items-center gap-1.5 text-sm font-semibold">
              <HugeiconsIcon :icon="DeliveryBox01Icon" class="size-4 text-primary" />
              <span>Antrean Dokumen Gudang</span>
            </CardTitle>
            <CardDescription class="text-xs">
              Transfer, permintaan cabang, dan opname aktif
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent class="flex-1">
          <Tabs v-model="queueTab" class="flex flex-col gap-3">
            <TabsList class="w-fit">
              <TabsTrigger value="transfers" class="text-xs">
                Transfer ({{ data.queues.pending_transfers.length }})
              </TabsTrigger>
              <TabsTrigger value="requests" class="text-xs">
                Permintaan ({{ data.queues.pending_requests.length }})
              </TabsTrigger>
              <TabsTrigger value="opnames" class="text-xs">
                Opname ({{ data.queues.active_opnames.length }})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="transfers" class="m-0">
              <div v-if="!data.queues.pending_transfers.length" class="rounded-lg border border-dashed py-8 text-center text-xs text-muted-foreground">
                Tidak ada transfer stok tertunda.
              </div>
              <div v-else class="flex flex-col gap-1">
                <div
                  v-for="trf in data.queues.pending_transfers"
                  :key="trf.id"
                  class="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 -mx-2.5 transition-colors hover:bg-muted/40"
                >
                  <div class="flex min-w-0 flex-col">
                    <span class="truncate text-xs font-semibold tabular-nums">{{ trf.document_number }}</span>
                    <span class="truncate text-[11px] text-muted-foreground">
                      {{ trf.from_warehouse_name }} → {{ trf.to_warehouse_name }}
                    </span>
                  </div>
                  <Badge :variant="trf.status === 'shipped' ? 'default' : 'secondary'" class="shrink-0 text-[10px]">
                    {{ trf.status_label }}
                  </Badge>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="requests" class="m-0">
              <div v-if="!data.queues.pending_requests.length" class="rounded-lg border border-dashed py-8 text-center text-xs text-muted-foreground">
                Tidak ada permintaan stok tertunda.
              </div>
              <div v-else class="flex flex-col gap-1">
                <div
                  v-for="req in data.queues.pending_requests"
                  :key="req.id"
                  class="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 -mx-2.5 transition-colors hover:bg-muted/40"
                >
                  <div class="flex min-w-0 flex-col">
                    <span class="truncate text-xs font-semibold tabular-nums">{{ req.document_number }}</span>
                    <span class="truncate text-[11px] text-muted-foreground">
                      {{ req.branch_name }} · {{ req.destination_warehouse_name }}
                    </span>
                  </div>
                  <Badge variant="outline" class="shrink-0 text-[10px]">
                    {{ req.status_label }}
                  </Badge>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="opnames" class="m-0">
              <div v-if="!data.queues.active_opnames.length" class="rounded-lg border border-dashed py-8 text-center text-xs text-muted-foreground">
                Tidak ada sesi stock opname berjalan.
              </div>
              <div v-else class="flex flex-col gap-1">
                <div
                  v-for="op in data.queues.active_opnames"
                  :key="op.id"
                  class="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 -mx-2.5 transition-colors hover:bg-muted/40"
                >
                  <div class="flex min-w-0 flex-col">
                    <span class="truncate text-xs font-semibold tabular-nums">{{ op.document_number }}</span>
                    <span class="truncate text-[11px] text-muted-foreground">
                      {{ op.warehouse_name }} · {{ formatDate(op.opname_date) }}
                    </span>
                  </div>
                  <Badge variant="secondary" class="shrink-0 text-[10px]">
                    {{ op.status_label }}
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
