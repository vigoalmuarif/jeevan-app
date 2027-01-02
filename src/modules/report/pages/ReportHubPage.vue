<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/core/stores/auth.store'
import { useMerchantStore } from '@/core/stores/merchant.store'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Analytics01Icon,
  ArrowRight01Icon,
  BookOpen01Icon,
  ChartHistogramIcon,
  Clock01Icon,
  CreditCardIcon,
  DiscountTag02Icon,
  FileExportIcon,
  MoneyBag02Icon,
  PackageIcon,
  ReceiptDollarIcon,
  Restaurant01Icon,
  Search01Icon,
  Shield01Icon,
  ShoppingBag02Icon,
  UserCheck01Icon,
  WarehouseIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'

interface ReportCatalogItem {
  key: string
  title: string
  description: string
  routeName: string
  category: 'sales' | 'finance' | 'inventory' | 'purchase' | 'fnb'
  icon: unknown
  module?: string
  anyModules?: string[]
  permission?: string
  exportFormats: string[]
  isNew?: boolean
}

const router = useRouter()
const authStore = useAuthStore()
const merchantStore = useMerchantStore()
const searchQuery = ref('')

const catalog: ReportCatalogItem[] = [
  // Penjualan & Kasir
  {
    key: 'sales.summary',
    title: 'Ringkasan Penjualan',
    description: 'Rekap omzet kotor, diskon, retur, penjualan bersih, HPP, laba kotor, tren harian/bulanan, dan performa cabang.',
    routeName: 'reports.sales.summary',
    category: 'sales',
    icon: Analytics01Icon,
    module: 'sales',
    permission: 'sales.view',
    exportFormats: ['Excel', 'PDF'],
    isNew: true,
  },
  {
    key: 'sales.items',
    title: 'Penjualan per Produk & Kategori',
    description: 'Analisis kuantitas terjual, kontribusi omzet, alokasi diskon nota, HPP, dan margin per produk, varian, atau kategori.',
    routeName: 'reports.sales.items',
    category: 'sales',
    icon: PackageIcon,
    module: 'sales',
    permission: 'sales.view',
    exportFormats: ['Excel', 'PDF'],
    isNew: true,
  },
  {
    key: 'sales.payments',
    title: 'Metode Pembayaran & Channel',
    description: 'Rekonsiliasi penerimaan per metode bayar (Tunai, QRIS, EDC), biaya MDR, net settlement, serta distribusi channel & ojol.',
    routeName: 'reports.sales.payments',
    category: 'sales',
    icon: CreditCardIcon,
    module: 'sales',
    permission: 'sales.view',
    exportFormats: ['Excel', 'PDF'],
  },
  {
    key: 'sales.discounts',
    title: 'Diskon, Promo & Voucher',
    description: 'Audit potongan per sumber (manual, preset, promo otomatis, voucher), otorisasi PIN supervisor, dan alasan override.',
    routeName: 'reports.sales.discounts',
    category: 'sales',
    icon: DiscountTag02Icon,
    module: 'sales',
    permission: 'sales.view',
    exportFormats: ['Excel', 'PDF'],
    isNew: true,
  },
  {
    key: 'sales.shifts',
    title: 'Rekap Shift & Selisih Kasir',
    description: 'Performa omzet per kasir, riwayat tutup shift, serta pemantauan selisih laci kasir (short/over).',
    routeName: 'reports.sales.shifts',
    category: 'sales',
    icon: UserCheck01Icon,
    module: 'sales',
    permission: 'sales.view',
    exportFormats: ['Excel', 'PDF'],
    isNew: true,
  },

  // Keuangan & Pajak
  {
    key: 'sales.taxes',
    title: 'Pajak & Service Charge',
    description: 'Rekap DPP, PPN/PB1 terkumpul per tarif pajak, koreksi pajak retur penjualan, pajak bersih disetor, dan service charge.',
    routeName: 'reports.sales.taxes',
    category: 'finance',
    icon: ReceiptDollarIcon,
    module: 'sales',
    permission: 'sales.view',
    exportFormats: ['Excel', 'PDF'],
    isNew: true,
  },
  {
    key: 'finance.profit_loss',
    title: 'Laba Rugi (Profit & Loss)',
    description: 'Laporan laba rugi operasional per periode & cabang lengkap dengan pendapatan, HPP, beban operasional, dan selisih stok.',
    routeName: 'finance.profit_loss.index',
    category: 'finance',
    icon: MoneyBag02Icon,
    exportFormats: ['CSV'],
  },
  {
    key: 'finance.accounting_export',
    title: 'Export Jurnal Akuntansi',
    description: 'Ekspor jurnal transaksi penjualan, pembelian, dan kas/bank terstruktur untuk impor ke software akuntansi.',
    routeName: 'finance.accounting_export.index',
    category: 'finance',
    icon: FileExportIcon,
    exportFormats: ['CSV'],
  },

  // Inventori
  {
    key: 'inventory.valuation',
    title: 'Valuasi Persediaan & Stok Mati',
    description: 'Nilai aset stok per gudang/outlet & kategori, deteksi stok mati (30/60/90 hari), serta ringkasan stock loss.',
    routeName: 'reports.inventory.valuation',
    category: 'inventory',
    icon: WarehouseIcon,
    module: 'inventory',
    permission: 'inventory.view',
    exportFormats: ['Excel', 'PDF'],
    isNew: true,
  },
  {
    key: 'inventory.stock_card',
    title: 'Kartu Stok',
    description: 'Riwayat keluar-masuk stok, saldo berjalan, dan nilai rata-rata persediaan per produk dan lokasi gudang/outlet.',
    routeName: 'inventory.stock-card.index',
    category: 'inventory',
    icon: BookOpen01Icon,
    module: 'inventory',
    permission: 'inventory.movement.view',
    exportFormats: ['Tabel'],
  },

  // Pembelian
  {
    key: 'purchase.summary',
    title: 'Rekap Pembelian Supplier & Produk',
    description: 'Total pembelian bersih, retur pembelian, sisa hutang periode, dan perbandingan harga beli per supplier & produk.',
    routeName: 'reports.purchase.summary',
    category: 'purchase',
    icon: ShoppingBag02Icon,
    module: 'purchase',
    permission: 'purchase.order.view',
    exportFormats: ['Excel', 'PDF'],
    isNew: true,
  },
  {
    key: 'purchase.ap_aging',
    title: 'Umur Hutang (AP Aging)',
    description: 'Pemantauan jatuh tempo tagihan supplier berdasarkan kelompok umur hutang (belum jatuh tempo, 1-30, 31-60, >60 hari).',
    routeName: 'purchase.ap-aging.index',
    category: 'purchase',
    icon: Clock01Icon,
    module: 'purchase',
    permission: 'purchase.invoice.view',
    exportFormats: ['Tabel'],
  },
  {
    key: 'purchase.analytics',
    title: 'Analitik & Scorecard Pembelian',
    description: 'Evaluasi performa supplier, tren nilai pembelian, ketepatan pengiriman, dan perbandingan harga beli.',
    routeName: 'purchase.analytics.index',
    category: 'purchase',
    icon: ChartHistogramIcon,
    module: 'purchase',
    permission: 'purchase.order.view',
    exportFormats: ['Grafik'],
  },

  // Analitik F&B
  {
    key: 'sales.fnb_analytics',
    title: 'Menu Engineering & Analitik F&B',
    description: 'Matriks BCG 4 kuadran (Stars, Plowhorses, Puzzles, Dogs), heatmap Peak Hours, Table Turnover Time, dan SLA Dapur KDS.',
    routeName: 'reports.sales.fnb_analytics',
    category: 'fnb',
    icon: Restaurant01Icon,
    module: 'sales',
    anyModules: ['table_management', 'kitchen_display'],
    permission: 'sales.view',
    exportFormats: ['Excel', 'PDF'],
    isNew: true,
  },
  {
    key: 'sales.kitchen_voids',
    title: 'Audit Void Dapur',
    description: 'Log anti-fraud pembatalan item yang sudah terkirim ke dapur beserta alasan, kasir, dan otorisasi supervisor.',
    routeName: 'sales.reports.kitchen_voids.index',
    category: 'fnb',
    icon: Shield01Icon,
    module: 'kitchen_display',
    permission: 'sales.view',
    exportFormats: ['CSV'],
  },
]

const categoryMeta: Record<ReportCatalogItem['category'], { title: string; subtitle: string }> = {
  sales: {
    title: 'Penjualan & Kasir',
    subtitle: 'Ringkasan omzet, performa produk/kategori, dan rekonsiliasi pembayaran.',
  },
  finance: {
    title: 'Keuangan & Pajak',
    subtitle: 'Pelaporan pajak PPN/PB1, laba rugi operasional, dan ekspor akuntansi.',
  },
  inventory: {
    title: 'Inventori & Stok',
    subtitle: 'Pelacakan pergerakan dan saldo persediaan lintas gudang & outlet.',
  },
  purchase: {
    title: 'Pembelian & Hutang',
    subtitle: 'Pemantauan jatuh tempo supplier dan evaluasi kinerja pengadaan.',
  },
  fnb: {
    title: 'Operasional & Audit F&B',
    subtitle: 'Pengawasan khusus dapur, pembatalan pesanan, dan kepatuhan operasional.',
  },
}

const categoryOrder: ReportCatalogItem['category'][] = ['sales', 'finance', 'inventory', 'purchase', 'fnb']

function isItemAccessible(item: ReportCatalogItem): boolean {
  if (item.module && !merchantStore.hasModule(item.module)) return false
  if (item.anyModules && !item.anyModules.some((m) => merchantStore.hasModule(m))) return false
  if (item.permission && !authStore.hasPermission(item.permission)) return false
  return true
}

const groupedReports = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const accessible = catalog.filter((item) => {
    if (!isItemAccessible(item)) return false
    if (!q) return true
    return (
      item.title.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q)
    )
  })

  return categoryOrder
    .map((cat) => ({
      key: cat,
      ...categoryMeta[cat],
      items: accessible.filter((i) => i.category === cat),
    }))
    .filter((group) => group.items.length > 0)
})

function openReport(routeName: string) {
  router.push({ name: routeName })
}
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 class="text-2xl font-bold tracking-tight">Pusat Laporan</h1>
        <p class="text-sm text-muted-foreground mt-1">
          Akses seluruh laporan penjualan, pajak, keuangan, inventori, pembelian, dan audit dalam satu tempat.
        </p>
      </div>
      <div class="relative w-full sm:w-72">
        <HugeiconsIcon
          :icon="Search01Icon"
          :size="16"
          class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          v-model="searchQuery"
          placeholder="Cari nama laporan..."
          class="pl-9"
        />
      </div>
    </div>

    <!-- Empty State -->
    <div
      v-if="groupedReports.length === 0"
      class="flex flex-col items-center justify-center rounded-xl border border-dashed py-16 text-center"
    >
      <p class="text-sm font-medium">Tidak ada laporan yang ditemukan</p>
      <p class="text-xs text-muted-foreground mt-1">
        Coba ubah kata kunci pencarian atau periksa hak akses peran Anda.
      </p>
    </div>

    <!-- Grouped Report Cards -->
    <div v-else class="space-y-8">
      <section v-for="group in groupedReports" :key="group.key" class="space-y-3">
        <div>
          <h2 class="text-base font-semibold tracking-tight">{{ group.title }}</h2>
          <p class="text-xs text-muted-foreground">{{ group.subtitle }}</p>
        </div>

        <div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Card
            v-for="item in group.items"
            :key="item.key"
            class="group cursor-pointer transition-all hover:border-primary/50 hover:shadow-sm"
            @click="openReport(item.routeName)"
          >
            <CardHeader class="space-y-3">
              <div class="flex items-start justify-between gap-2">
                <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <HugeiconsIcon :icon="item.icon" :size="20" />
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                  <Badge v-if="item.isNew" variant="secondary" class="text-[10px]">Baru</Badge>
                  <Badge
                    v-for="fmt in item.exportFormats"
                    :key="fmt"
                    variant="outline"
                    class="text-[10px] font-normal"
                  >
                    {{ fmt }}
                  </Badge>
                </div>
              </div>

              <div>
                <CardTitle class="flex items-center justify-between text-base group-hover:text-primary transition-colors">
                  <span>{{ item.title }}</span>
                  <HugeiconsIcon
                    :icon="ArrowRight01Icon"
                    :size="16"
                    class="text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                  />
                </CardTitle>
                <CardDescription class="mt-1.5 line-clamp-2 text-xs leading-relaxed">
                  {{ item.description }}
                </CardDescription>
              </div>
            </CardHeader>
          </Card>
        </div>
      </section>
    </div>
  </div>
</template>
