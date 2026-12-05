<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { BarChart3, Loader2, RefreshCw } from '@lucide/vue'
import { toast } from 'vue-sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { normalizeError } from '@/lib/errors'
import {
  purchaseAnalyticsService,
  type PurchaseAnalyticsOverview,
} from '../../services/purchase-analytics.service'

const loading = ref(false)
const dateFrom = ref('')
const dateTo = ref('')
const data = ref<PurchaseAnalyticsOverview | null>(null)

const currencyFormat = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})
const numberFormat = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 2,
})

async function fetchOverview() {
  loading.value = true
  try {
    data.value = await purchaseAnalyticsService.getOverview({
      date_from: dateFrom.value || undefined,
      date_to: dateTo.value || undefined,
    })
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    loading.value = false
  }
}

onMounted(fetchOverview)
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <div class="flex items-center gap-2">
          <BarChart3 class="size-6 text-primary" />
          <h1 class="text-2xl font-bold tracking-tight">Analitik Pembelian &amp; Vendor Scorecard</h1>
        </div>
        <p class="mt-1 text-sm text-muted-foreground">
          Evaluasi performa supplier (OTIF, Lead Time, Rasio Retur, Selisih Harga) dan analisis belanja pembelian.
        </p>
      </div>

      <div class="flex flex-wrap items-end gap-2">
        <div>
          <label class="mb-1 block text-xs text-muted-foreground">Dari</label>
          <Input v-model="dateFrom" type="date" class="h-9 w-36 text-xs" />
        </div>
        <div>
          <label class="mb-1 block text-xs text-muted-foreground">Sampai</label>
          <Input v-model="dateTo" type="date" class="h-9 w-36 text-xs" />
        </div>
        <Button variant="outline" :disabled="loading" @click="fetchOverview">
          <RefreshCw class="mr-1.5 size-4" :class="{ 'animate-spin': loading }" />
          Terapkan
        </Button>
      </div>
    </div>

    <div v-if="loading && !data" class="flex items-center justify-center py-16 text-muted-foreground">
      <Loader2 class="mr-2 size-5 animate-spin" />
      Menghitung analitik pembelian...
    </div>

    <template v-else-if="data">
      <!-- KPI Cards -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div class="rounded-xl border bg-card p-4 shadow-sm">
          <p class="text-xs font-medium text-muted-foreground">Total Belanja (Faktur Posted)</p>
          <p class="mt-1 text-xl font-bold">{{ currencyFormat.format(Number(data.kpis.total_spend)) }}</p>
          <p class="mt-1 text-xs text-muted-foreground">
            Diterima (GR): {{ currencyFormat.format(Number(data.kpis.total_received)) }}
          </p>
        </div>
        <div class="rounded-xl border bg-card p-4 shadow-sm">
          <p class="text-xs font-medium text-muted-foreground">Komitmen PO Terbuka</p>
          <p class="mt-1 text-xl font-bold text-primary">{{ currencyFormat.format(Number(data.kpis.open_po_value)) }}</p>
          <p class="mt-1 text-xs text-muted-foreground">{{ data.kpis.open_po_count }} dokumen PO aktif</p>
        </div>
        <div class="rounded-xl border bg-card p-4 shadow-sm">
          <p class="text-xs font-medium text-muted-foreground">Sisa Hutang Aktif</p>
          <p class="mt-1 text-xl font-bold">{{ currencyFormat.format(Number(data.kpis.total_payable)) }}</p>
          <p class="mt-1 text-xs text-destructive">
            Lewat tempo: {{ currencyFormat.format(Number(data.kpis.overdue_payable)) }}
          </p>
        </div>
        <div class="rounded-xl border bg-card p-4 shadow-sm">
          <p class="text-xs font-medium text-muted-foreground">Total Retur &amp; Rasio Retur</p>
          <p class="mt-1 text-xl font-bold">{{ currencyFormat.format(Number(data.kpis.total_returns)) }}</p>
          <p class="mt-1 text-xs text-muted-foreground">
            Rasio retur: {{ numberFormat.format(data.kpis.return_rate_percent) }}%
          </p>
        </div>
      </div>

      <!-- Vendor Performance Scorecard -->
      <section class="rounded-xl border bg-card shadow-sm">
        <div class="border-b px-5 py-4">
          <h2 class="text-base font-semibold">Vendor Performance Scorecard</h2>
          <p class="text-xs text-muted-foreground">
            Skor gabungan dari ketepatan kirim (OTIF 60%) dan kualitas barang / rendahnya retur (40%).
          </p>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full min-w-[960px] text-sm">
            <thead class="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th class="p-3.5">Supplier</th>
                <th class="p-3.5 text-center">GR / Faktur</th>
                <th class="p-3.5 text-right">Total Belanja</th>
                <th class="p-3.5 text-right">Ketepatan Kirim (OTIF)</th>
                <th class="p-3.5 text-right">Rata-rata Lead Time</th>
                <th class="p-3.5 text-right">Rasio Retur</th>
                <th class="p-3.5 text-right">Selisih Harga (PPV)</th>
                <th class="p-3.5 text-center">Skor / Grade</th>
              </tr>
            </thead>
            <tbody class="divide-y">
              <tr v-if="data.vendors.length === 0">
                <td colspan="8" class="p-8 text-center text-muted-foreground">
                  Belum ada data transaksi supplier pada periode ini.
                </td>
              </tr>
              <tr v-for="v in data.vendors" :key="v.supplier_id" class="hover:bg-muted/20">
                <td class="p-3.5">
                  <div class="font-medium">{{ v.supplier_name }}</div>
                  <div v-if="v.supplier_code" class="text-xs text-muted-foreground">{{ v.supplier_code }}</div>
                </td>
                <td class="p-3.5 text-center text-xs text-muted-foreground">
                  {{ v.receipt_count }} GR / {{ v.invoice_count }} PI
                </td>
                <td class="p-3.5 text-right font-semibold">
                  {{ currencyFormat.format(Number(v.total_spend)) }}
                </td>
                <td class="p-3.5 text-right">
                  {{ v.on_time_delivery_rate !== null ? `${numberFormat.format(v.on_time_delivery_rate)}%` : '—' }}
                </td>
                <td class="p-3.5 text-right">
                  {{ v.avg_lead_time_days !== null ? `${numberFormat.format(v.avg_lead_time_days)} hari` : '—' }}
                </td>
                <td class="p-3.5 text-right" :class="v.return_rate_percent > 5 ? 'text-destructive font-medium' : ''">
                  {{ numberFormat.format(v.return_rate_percent) }}%
                </td>
                <td class="p-3.5 text-right text-xs">
                  {{ Number(v.price_variance_total) !== 0 ? currencyFormat.format(Number(v.price_variance_total)) : '—' }}
                </td>
                <td class="p-3.5 text-center">
                  <Badge
                    :variant="v.grade === 'A' ? 'default' : v.grade === 'B' ? 'secondary' : 'destructive'"
                  >
                    {{ v.grade }} ({{ v.score }})
                  </Badge>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Top 10 Purchased Products -->
      <section class="rounded-xl border bg-card shadow-sm">
        <div class="border-b px-5 py-4">
          <h2 class="text-base font-semibold">Top 10 Produk Pembelian Terbesar</h2>
          <p class="text-xs text-muted-foreground">
            Berdasarkan total nilai penerimaan barang (Goods Receipt posted) pada periode terpilih.
          </p>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full min-w-[720px] text-sm">
            <thead class="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th class="p-3.5">Produk / Varian</th>
                <th class="p-3.5">SKU</th>
                <th class="p-3.5 text-right">Total Qty (Dasar)</th>
                <th class="p-3.5 text-right">Rata-rata HPP</th>
                <th class="p-3.5 text-right">Total Nilai Belanja</th>
              </tr>
            </thead>
            <tbody class="divide-y">
              <tr v-if="data.top_products.length === 0">
                <td colspan="5" class="p-8 text-center text-muted-foreground">
                  Belum ada data penerimaan produk pada periode ini.
                </td>
              </tr>
              <tr v-for="p in data.top_products" :key="p.product_variant_id" class="hover:bg-muted/20">
                <td class="p-3.5 font-medium">
                  {{ p.product_name }}{{ p.variant_name ? ` / ${p.variant_name}` : '' }}
                </td>
                <td class="p-3.5 text-xs text-muted-foreground">{{ p.sku }}</td>
                <td class="p-3.5 text-right">{{ numberFormat.format(p.total_base_qty) }}</td>
                <td class="p-3.5 text-right">{{ currencyFormat.format(Number(p.avg_unit_cost)) }}</td>
                <td class="p-3.5 text-right font-semibold">{{ currencyFormat.format(Number(p.total_spend)) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>
