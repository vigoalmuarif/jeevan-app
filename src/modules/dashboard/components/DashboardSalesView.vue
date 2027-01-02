<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  Alert02Icon,
  AnalyticsUpIcon,
  ArrowRight01Icon,
  Calendar02Icon,
  CheckmarkCircle02Icon,
  MoneyBag02Icon,
  QrCodeIcon,
  ShoppingCart01Icon,
  Store01Icon,
  Wallet01Icon,
} from '@hugeicons/core-free-icons'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useMerchantFormat } from '@/core/composables/useMerchantFormat'
import { cn } from '@/lib/utils'
import type {
  DashboardCapabilities,
  DashboardSalesData,
  TopProductsSortBy,
} from '../types/dashboard.types'
import DashboardKpiCard from './DashboardKpiCard.vue'
import DashboardRankedBarCard, { type RankedBarRow } from './DashboardRankedBarCard.vue'
import PaymentMethodDonutChart from './PaymentMethodDonutChart.vue'
import PeakHoursBarChart from './PeakHoursBarChart.vue'
import SalesTrendAreaChart from './SalesTrendAreaChart.vue'

const props = defineProps<{
  data: DashboardSalesData
  capabilities: DashboardCapabilities
  topProductsBy: TopProductsSortBy
}>()

const emit = defineEmits<{
  'update:topProductsBy': [value: TopProductsSortBy]
  openInventoryTab: []
}>()

const router = useRouter()
const { formatCurrency, formatDateTime } = useMerchantFormat()

const topProductRows = computed<RankedBarRow[]>(() =>
  props.data.charts.top_products.map((item) => ({
    key: String(item.product_variant_id),
    label: item.variant_name ? `${item.product_name} — ${item.variant_name}` : item.product_name,
    sublabel: item.sku ?? undefined,
    value: props.topProductsBy === 'quantity' ? item.quantity_sold : item.net_revenue,
    formattedValue:
      props.topProductsBy === 'quantity'
        ? `${Number(item.quantity_sold).toLocaleString('id-ID')} terjual`
        : formatCurrency(item.net_revenue),
    secondaryText:
      props.topProductsBy === 'quantity'
        ? formatCurrency(item.net_revenue)
        : `${Number(item.quantity_sold).toLocaleString('id-ID')} terjual`,
  })),
)

const branchOrChannelRows = computed<RankedBarRow[]>(() =>
  props.data.charts.branch_or_channel.items.map((item) => ({
    key: item.key,
    label: item.label,
    value: item.net_sales,
    formattedValue: formatCurrency(item.net_sales),
    secondaryText: `${item.transaction_count} nota · ${item.percentage.toFixed(0)}%`,
  })),
)

function statusBadgeVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (status === 'completed') return 'secondary'
  if (status === 'voided') return 'destructive'
  return 'outline'
}

function handleTopSortChange(val: string | number): void {
  emit('update:topProductsBy', String(val) === 'quantity' ? 'quantity' : 'revenue')
}
</script>

<template>
  <div class="flex flex-col gap-5">
    <!-- 4 Kartu KPI Utama -->
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <DashboardKpiCard
        title="Penjualan Bersih"
        :value="formatCurrency(data.kpis.net_sales)"
        :delta-pct="data.kpis.comparison.net_sales_pct"
        :subtitle="data.kpis.returns_total > 0 ? `Retur ${formatCurrency(data.kpis.returns_total)}` : 'vs periode sebelumnya'"
        :icon="MoneyBag02Icon"
        tone="success"
        featured
      />

      <DashboardKpiCard
        v-if="capabilities.sales_profit && data.kpis.gross_profit !== null"
        title="Estimasi Laba Kotor"
        :value="formatCurrency(data.kpis.gross_profit)"
        :delta-pct="data.kpis.comparison.gross_profit_pct"
        :subtitle="`Margin ${(data.kpis.gross_margin_pct ?? 0).toFixed(1)}%`"
        :icon="AnalyticsUpIcon"
        tone="info"
      />
      <DashboardKpiCard
        v-else
        title="Rata-rata Transaksi (AOV)"
        :value="formatCurrency(data.kpis.average_order_value)"
        :delta-pct="data.kpis.comparison.aov_pct"
        subtitle="Nilai rata-rata per nota"
        :icon="AnalyticsUpIcon"
        tone="info"
      />

      <DashboardKpiCard
        title="Transaksi Selesai"
        :value="data.kpis.transaction_count.toLocaleString('id-ID')"
        :delta-pct="data.kpis.comparison.transaction_count_pct"
        :subtitle="capabilities.sales_profit ? `AOV ${formatCurrency(data.kpis.average_order_value)}` : (data.kpis.voided_count > 0 ? `${data.kpis.voided_count} dibatalkan` : 'Semua nota selesai')"
        :icon="ShoppingCart01Icon"
        tone="accent"
      />

      <DashboardKpiCard
        v-if="capabilities.finance && data.kpis.total_cash_bank_balance !== null"
        title="Saldo Kas & Bank"
        :value="formatCurrency(data.kpis.total_cash_bank_balance)"
        :subtitle="`${data.kpis.open_shifts_count} shift kasir aktif`"
        :icon="Wallet01Icon"
        tone="warning"
        action-label="Kas & Bank"
        @action="router.push({ name: 'finance.cash_bank.index' })"
      />
      <DashboardKpiCard
        v-else
        title="Shift Kasir Aktif"
        :value="String(data.kpis.open_shifts_count)"
        subtitle="Siap melayani transaksi POS"
        :icon="Store01Icon"
        tone="warning"
        action-label="Buka Kasir POS"
        @action="router.push({ name: 'sales.pos' })"
      />
    </div>

    <!-- Strip Ringkas Operasional F&B (khusus merchant F&B) -->
    <div
      v-if="capabilities.fnb_ops && data.fnb_ops"
      class="grid grid-cols-1 gap-3 sm:grid-cols-3"
    >
      <div class="flex items-center justify-between rounded-xl border bg-card px-4 py-3 shadow-xs transition-colors hover:border-foreground/15">
        <div class="flex items-center gap-3">
          <div class="flex size-9 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
            <HugeiconsIcon :icon="Store01Icon" class="size-4" />
          </div>
          <div class="flex flex-col">
            <span class="text-xs text-muted-foreground">Okupansi Meja</span>
            <span class="text-sm font-semibold text-foreground tabular-nums">
              {{ data.fnb_ops.occupied_tables }} / {{ data.fnb_ops.total_tables }} terisi
            </span>
          </div>
        </div>
        <Button variant="ghost" size="sm" class="h-7 text-xs" @click="router.push({ name: 'sales.tables.index' })">
          Denah
        </Button>
      </div>

      <div class="flex items-center justify-between rounded-xl border bg-card px-4 py-3 shadow-xs transition-colors hover:border-foreground/15">
        <div class="flex items-center gap-3">
          <div class="flex size-9 items-center justify-center rounded-lg border border-warning/35 bg-warning/15 text-warning">
            <HugeiconsIcon :icon="QrCodeIcon" class="size-4" />
          </div>
          <div class="flex flex-col">
            <span class="text-xs text-muted-foreground">Pesanan QR Menunggu</span>
            <span class="text-sm font-semibold text-foreground tabular-nums">
              {{ data.fnb_ops.pending_qr_orders }} pesanan
            </span>
          </div>
        </div>
        <Button variant="ghost" size="sm" class="h-7 text-xs" @click="router.push({ name: 'sales.qr_orders.index' })">
          Tinjau
        </Button>
      </div>

      <div class="flex items-center justify-between rounded-xl border bg-card px-4 py-3 shadow-xs transition-colors hover:border-foreground/15">
        <div class="flex items-center gap-3">
          <div class="flex size-9 items-center justify-center rounded-lg border border-chart-2/25 bg-chart-2/12 text-chart-2">
            <HugeiconsIcon :icon="Calendar02Icon" class="size-4" />
          </div>
          <div class="flex flex-col">
            <span class="text-xs text-muted-foreground">Reservasi Hari Ini</span>
            <span class="text-sm font-semibold text-foreground tabular-nums">
              {{ data.fnb_ops.today_reservations }} jadwal aktif
            </span>
          </div>
        </div>
        <Button variant="ghost" size="sm" class="h-7 text-xs" @click="router.push({ name: 'sales.reservations.index' })">
          Lihat
        </Button>
      </div>
    </div>

    <!-- Row Grafik Utama: Area Tren (8 kol) + Donut Metode Pembayaran (4 kol) -->
    <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div class="lg:col-span-8">
        <SalesTrendAreaChart
          :data="data.charts.sales_trend"
          :can-view-profit="capabilities.sales_profit"
          :granularity="data.period.granularity"
        />
      </div>
      <div class="lg:col-span-4">
        <PaymentMethodDonutChart :items="data.charts.payment_methods" />
      </div>
    </div>

    <!-- Row Analitik Operasional: proporsi lega di laptop (md: 2 kolom, xl: 12 kolom 5+4+3) -->
    <div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12">
      <div class="md:col-span-2 xl:col-span-5">
        <PeakHoursBarChart :items="data.charts.peak_hours" />
      </div>

      <div class="xl:col-span-4">
        <DashboardRankedBarCard
          title="Produk Terlaris"
          description="Top 5 produk pada periode aktif"
          :items="topProductRows"
          empty-text="Belum ada produk terjual."
          bar-class="bg-chart-1"
        >
          <template #header-action>
            <Tabs :model-value="topProductsBy" @update:model-value="handleTopSortChange">
              <TabsList class="h-7">
                <TabsTrigger value="revenue" class="h-6 px-2 text-[11px]">
                  Omzet
                </TabsTrigger>
                <TabsTrigger value="quantity" class="h-6 px-2 text-[11px]">
                  Qty
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </template>
        </DashboardRankedBarCard>
      </div>

      <div class="xl:col-span-3">
        <DashboardRankedBarCard
          :title="data.charts.branch_or_channel.mode === 'branches' ? 'Performa Cabang' : 'Channel & Tipe Pesanan'"
          :description="data.charts.branch_or_channel.mode === 'branches' ? 'Kontribusi omzet antar cabang' : 'Distribusi tipe pesanan'"
          :items="branchOrChannelRows"
          empty-text="Belum ada data channel."
          bar-class="bg-chart-2"
        />
      </div>
    </div>

    <!-- Row Bawah: Peringatan Stok Ringkas (jika punya inventory) + Transaksi Terbaru -->
    <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <Card
        v-if="capabilities.inventory"
        class="flex flex-col shadow-xs transition-colors hover:border-foreground/15 lg:col-span-5"
      >
        <CardHeader class="flex flex-row items-center justify-between gap-2 pb-3">
          <div class="flex flex-col gap-0.5">
            <CardTitle class="flex items-center gap-2 text-sm font-semibold">
              <HugeiconsIcon :icon="Alert02Icon" class="size-4 text-destructive" />
              <span>Peringatan Stok Menipis</span>
              <Badge v-if="(data.kpis.low_stock_count ?? 0) > 0" variant="destructive" class="text-[11px] tabular-nums">
                {{ data.kpis.low_stock_count }}
              </Badge>
            </CardTitle>
            <CardDescription class="text-xs">
              Varian di bawah batas stok minimum
            </CardDescription>
          </div>
          <Button variant="ghost" size="sm" class="h-7 text-xs" @click="emit('openInventoryTab')">
            <span>Detail</span>
            <HugeiconsIcon :icon="ArrowRight01Icon" data-icon="inline-end" />
          </Button>
        </CardHeader>

        <CardContent class="flex-1">
          <div
            v-if="!data.low_stock_preview.length"
            class="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed py-8 text-center"
          >
            <div class="flex size-9 items-center justify-center rounded-full bg-success/10 text-success">
              <HugeiconsIcon :icon="CheckmarkCircle02Icon" class="size-4" />
            </div>
            <p class="text-xs text-muted-foreground">
              Semua stok terpantau aman di atas batas minimum.
            </p>
          </div>

          <div v-else class="flex flex-col gap-1">
            <div
              v-for="item in data.low_stock_preview"
              :key="`${item.warehouse_id}-${item.product_variant_id}`"
              class="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 -mx-2.5 transition-colors hover:bg-muted/40"
            >
              <div class="flex min-w-0 flex-col">
                <span class="truncate text-xs font-medium text-foreground">
                  {{ item.product_name }}
                  <span v-if="item.variant_name" class="text-muted-foreground">— {{ item.variant_name }}</span>
                </span>
                <span class="truncate text-[11px] text-muted-foreground">
                  {{ item.warehouse_name }} · Min {{ item.min_quantity }} {{ item.unit_name }}
                </span>
              </div>
              <div class="flex shrink-0 items-center gap-2">
                <span class="text-xs font-semibold text-foreground tabular-nums">
                  {{ item.quantity }} {{ item.unit_name }}
                </span>
                <Badge
                  :variant="item.status === 'out_of_stock' ? 'destructive' : 'outline'"
                  class="text-[10px]"
                >
                  {{ item.status === 'out_of_stock' ? 'Habis' : 'Menipis' }}
                </Badge>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card :class="cn('flex flex-col shadow-xs transition-colors hover:border-foreground/15', capabilities.inventory ? 'lg:col-span-7' : 'lg:col-span-12')">
        <CardHeader class="flex flex-row items-center justify-between gap-2 pb-3">
          <div class="flex flex-col gap-0.5">
            <CardTitle class="text-sm font-semibold">
              Aktivitas Transaksi Terbaru
            </CardTitle>
            <CardDescription class="text-xs">
              8 nota terakhir pada cabang yang dapat diakses
            </CardDescription>
          </div>
          <Button
            variant="ghost"
            size="sm"
            class="h-7 text-xs"
            @click="router.push({ name: 'sales.transactions.index' })"
          >
            <span>Semua Transaksi</span>
            <HugeiconsIcon :icon="ArrowRight01Icon" data-icon="inline-end" />
          </Button>
        </CardHeader>

        <CardContent class="flex-1">
          <div
            v-if="!data.recent_transactions.length"
            class="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed py-8 text-center"
          >
            <div class="flex size-10 items-center justify-center rounded-full border border-chart-1/25 bg-chart-1/12 text-chart-1">
              <HugeiconsIcon :icon="ShoppingCart01Icon" class="size-4" />
            </div>
            <div class="flex flex-col gap-0.5">
              <span class="text-xs font-medium text-foreground">Belum ada transaksi tercatat</span>
              <span class="text-[11px] text-muted-foreground">Mulai transaksi pertama Anda dari layar Kasir POS.</span>
            </div>
            <Button size="sm" variant="outline" class="h-8 text-xs" @click="router.push({ name: 'sales.pos' })">
              <HugeiconsIcon :icon="Store01Icon" data-icon="inline-start" />
              <span>Buka Kasir POS</span>
            </Button>
          </div>

          <div v-else class="flex flex-col gap-1">
            <div
              v-for="tx in data.recent_transactions"
              :key="tx.id"
              class="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 -mx-2.5 transition-colors hover:bg-muted/40"
            >
              <div class="flex min-w-0 items-center gap-3">
                <div
                  :class="cn(
                    'flex size-8 shrink-0 items-center justify-center rounded-full border text-xs',
                    tx.status === 'completed' && 'border-success/25 bg-success/10 text-success',
                    tx.status === 'voided' && 'border-destructive/25 bg-destructive/10 text-destructive',
                    tx.status !== 'completed' && tx.status !== 'voided' && 'border-border bg-muted text-muted-foreground',
                  )"
                >
                  <HugeiconsIcon :icon="ShoppingCart01Icon" class="size-3.5" />
                </div>
                <div class="flex min-w-0 flex-col">
                  <div class="flex items-center gap-2">
                    <span class="truncate text-xs font-semibold text-foreground tabular-nums">
                      {{ tx.transaction_number }}
                    </span>
                    <Badge :variant="statusBadgeVariant(tx.status)" class="px-1.5 py-0 text-[10px]">
                      {{ tx.status_label }}
                    </Badge>
                  </div>
                  <span class="truncate text-[11px] text-muted-foreground">
                    {{ formatDateTime(tx.sold_at) }} · {{ tx.branch_name }} · {{ tx.order_type_label }}
                  </span>
                </div>
              </div>
              <div class="flex shrink-0 flex-col items-end">
                <span class="text-xs font-semibold text-foreground tabular-nums">
                  {{ formatCurrency(tx.grand_total) }}
                </span>
                <span class="text-[11px] text-muted-foreground">
                  {{ tx.customer_name || tx.cashier_name }}
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
