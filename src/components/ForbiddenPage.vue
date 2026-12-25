<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { ArrowRight, Crown, Lock, ShieldAlert, Sparkles } from '@lucide/vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { useLoadingStore } from '@/core/stores/loading.store'

const route = useRoute()
const loadingStore = useLoadingStore()

const reason = computed(() => String(route.query.reason ?? 'permission'))
const lockedModuleCode = computed(() => {
  const raw = route.query.module
  return typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : null
})

const MODULE_LABELS: Record<string, { name: string; benefit: string }> = {
  sales: {
    name: 'POS & Penjualan',
    benefit: 'Kelola kasir, meja, KDS dapur, dan laporan penjualan harian secara real-time.',
  },
  inventory: {
    name: 'Inventori & Stok',
    benefit: 'Pantau mutasi stok, batch kedaluwarsa, stock opname, dan transfer antar cabang.',
  },
  purchase: {
    name: 'Pembelian & Supplier',
    benefit: 'Atur purchase request, purchase order, penerimaan barang, faktur, dan retur pembelian.',
  },
  product: {
    name: 'Produk & Resep',
    benefit: 'Kelola katalog produk, varian, harga per channel, dan resep/BOM bahan baku.',
  },
  reservation: {
    name: 'Reservasi Meja',
    benefit: 'Terima booking meja tamu dan kelola daftar tunggu langsung terhubung ke kasir.',
  },
  loyalty_program: {
    name: 'Program Loyalitas',
    benefit: 'Tingkatkan repeat order dengan poin pelanggan, tier member, dan voucher.',
  },
  whatsapp_notification: {
    name: 'Notifikasi WhatsApp',
    benefit: 'Kirim struk digital dan notifikasi pesanan otomatis via WhatsApp.',
  },
}

const moduleInfo = computed(() => {
  if (!lockedModuleCode.value) return null
  return (
    MODULE_LABELS[lockedModuleCode.value] ?? {
      name: lockedModuleCode.value
        .replace(/[_-]+/g, ' ')
        .replace(/\b\w/g, c => c.toUpperCase()),
      benefit: 'Aktifkan modul ini melalui upgrade paket langganan, paket industri, atau add-on.',
    }
  )
})

onMounted(() => {
  loadingStore.hide()
})
</script>

<template>
  <div class="flex min-h-screen items-center justify-center bg-muted/20 p-4">
    <!-- Upgrade Prompt Card for Locked Modules -->
    <Card v-if="reason === 'module'" class="w-full max-w-lg shadow-sm">
      <CardHeader class="space-y-3 text-center">
        <div class="mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <Crown class="size-7" />
        </div>
        <div class="flex justify-center">
          <Badge variant="outline" class="gap-1.5 border-primary/30 bg-primary/5 text-primary">
            <Sparkles class="size-3.5" />
            Fitur Paket Lanjutan
          </Badge>
        </div>
        <CardTitle class="text-xl font-bold tracking-tight">
          {{ moduleInfo ? `Modul ${moduleInfo.name} Belum Aktif` : 'Modul Belum Termasuk di Paket Anda' }}
        </CardTitle>
        <CardDescription class="text-sm leading-relaxed">
          {{
            moduleInfo?.benefit
              ?? 'Fitur ini tidak tersedia pada paket langganan aktif saat ini. Anda dapat mengaktifkannya dengan mengajukan upgrade paket, paket industri, atau add-on.'
          }}
        </CardDescription>
      </CardHeader>

      <CardContent>
        <div class="rounded-lg border bg-muted/30 p-4 text-xs text-muted-foreground space-y-1.5">
          <div class="flex items-center gap-2 font-medium text-foreground">
            <Lock class="size-3.5 text-primary" />
            Cara mengaktifkan modul ini:
          </div>
          <p>
            Buka menu <strong>Pengaturan → Langganan &amp; Paket</strong> untuk membandingkan paket dan mengajukan aktivasi modul ke tim operator kami.
          </p>
        </div>
      </CardContent>

      <CardFooter class="flex flex-col gap-2 sm:flex-row sm:justify-center">
        <Button as-child class="w-full sm:w-auto">
          <RouterLink :to="{ path: '/settings', query: { tab: 'subscription' } }">
            Lihat Paket &amp; Upgrade
            <ArrowRight class="ml-1.5 size-4" />
          </RouterLink>
        </Button>
        <Button as-child variant="outline" class="w-full sm:w-auto">
          <RouterLink :to="{ name: 'dashboard' }">Kembali ke Dashboard</RouterLink>
        </Button>
      </CardFooter>
    </Card>

    <!-- Standard Permission Denied Card -->
    <Card v-else class="w-full max-w-md shadow-sm">
      <CardHeader class="space-y-3 text-center">
        <div class="mx-auto flex size-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <ShieldAlert class="size-7" />
        </div>
        <CardTitle class="text-xl font-bold tracking-tight">Akses Ditolak</CardTitle>
        <CardDescription class="text-sm">
          Anda tidak memiliki izin untuk mengakses halaman ini. Hubungi pemilik toko atau admin untuk penyesuaian hak akses peran.
        </CardDescription>
      </CardHeader>
      <CardFooter class="flex justify-center">
        <Button as-child>
          <RouterLink :to="{ name: 'dashboard' }">Kembali ke Dashboard</RouterLink>
        </Button>
      </CardFooter>
    </Card>
  </div>
</template>
