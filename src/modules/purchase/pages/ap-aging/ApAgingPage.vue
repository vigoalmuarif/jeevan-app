<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { FileText, Loader2, RefreshCw } from '@lucide/vue'
import { toast } from 'vue-sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { normalizeError } from '@/lib/errors'
import {
  purchaseApAgingService,
  type ApAgingSummary,
  type ApAgingSupplierRow,
} from '../../services/purchase-ap-aging.service'
import SupplierStatementDialog from './SupplierStatementDialog.vue'

const loading = ref(false)
const asOfDate = ref(new Date().toISOString().slice(0, 10))
const search = ref('')
const summary = ref<ApAgingSummary | null>(null)

const statementOpen = ref(false)
const selectedSupplier = ref<{ id: number; name: string } | null>(null)

const currencyFormat = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})
const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' })

const filteredSuppliers = computed(() => {
  const rows = summary.value?.suppliers ?? []
  const q = search.value.trim().toLowerCase()
  if (!q) return rows
  return rows.filter(
    row =>
      row.supplier_name.toLowerCase().includes(q) ||
      (row.supplier_code ?? '').toLowerCase().includes(q),
  )
})

async function fetchSummary() {
  loading.value = true
  try {
    summary.value = await purchaseApAgingService.getSummary({
      as_of_date: asOfDate.value || undefined,
    })
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    loading.value = false
  }
}

function openStatement(row: ApAgingSupplierRow) {
  selectedSupplier.value = { id: row.supplier_id, name: row.supplier_name }
  statementOpen.value = true
}

onMounted(fetchSummary)
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold tracking-tight">Umur Hutang Supplier (AP Aging)</h1>
        <p class="text-sm text-muted-foreground">
          Ringkasan sisa hutang faktur pembelian berdasarkan umur jatuh tempo dan kartu hutang per supplier.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <Input v-model="asOfDate" type="date" class="w-40" />
        <Button variant="outline" :disabled="loading" @click="fetchSummary">
          <RefreshCw class="mr-2 size-4" :class="{ 'animate-spin': loading }" />
          Muat Ulang
        </Button>
      </div>
    </div>

    <!-- KPI Cards -->
    <div v-if="summary" class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div class="rounded-xl border bg-card p-4 shadow-sm">
        <p class="text-xs font-medium text-muted-foreground">Total Hutang Aktif</p>
        <p class="mt-1 text-xl font-bold text-foreground">
          {{ currencyFormat.format(Number(summary.totals.total_payable)) }}
        </p>
        <p class="mt-1 text-xs text-muted-foreground">
          {{ summary.totals.invoice_count }} faktur &middot; {{ summary.totals.supplier_count }} supplier
        </p>
      </div>
      <div class="rounded-xl border bg-card p-4 shadow-sm">
        <p class="text-xs font-medium text-muted-foreground">Belum Jatuh Tempo</p>
        <p class="mt-1 text-xl font-bold text-emerald-600 dark:text-emerald-400">
          {{ currencyFormat.format(Number(summary.totals.current)) }}
        </p>
        <p class="mt-1 text-xs text-muted-foreground">Per tanggal {{ summary.as_of_date }}</p>
      </div>
      <div class="rounded-xl border bg-card p-4 shadow-sm">
        <p class="text-xs font-medium text-muted-foreground">Total Lewat Jatuh Tempo</p>
        <p class="mt-1 text-xl font-bold text-amber-600 dark:text-amber-400">
          {{ currencyFormat.format(Number(summary.totals.overdue_total)) }}
        </p>
        <p class="mt-1 text-xs text-muted-foreground">Akumulasi 1 hingga &gt;90 hari</p>
      </div>
      <div class="rounded-xl border bg-card p-4 shadow-sm">
        <p class="text-xs font-medium text-muted-foreground">Kritis (&gt; 90 Hari)</p>
        <p class="mt-1 text-xl font-bold text-destructive">
          {{ currencyFormat.format(Number(summary.totals.over_90)) }}
        </p>
        <p class="mt-1 text-xs text-muted-foreground">Prioritas pelunasan segera</p>
      </div>
    </div>

    <!-- Table -->
    <div class="rounded-xl border bg-card shadow-sm">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b p-4">
        <Input
          v-model="search"
          placeholder="Cari nama atau kode supplier..."
          class="max-w-xs"
        />
        <Badge v-if="summary" variant="secondary">
          {{ filteredSuppliers.length }} Supplier
        </Badge>
      </div>

      <div v-if="loading" class="flex items-center justify-center py-14 text-muted-foreground">
        <Loader2 class="mr-2 size-5 animate-spin" />
        Menghitung umur hutang...
      </div>

      <div v-else class="overflow-x-auto">
        <table class="w-full min-w-[960px] text-sm">
          <thead class="bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              <th class="p-3.5">Supplier</th>
              <th class="p-3.5 text-center">Faktur</th>
              <th class="p-3.5">Jatuh Tempo Tertua</th>
              <th class="p-3.5 text-right">Belum Tempo</th>
              <th class="p-3.5 text-right">1–30 Hari</th>
              <th class="p-3.5 text-right">31–60 Hari</th>
              <th class="p-3.5 text-right">61–90 Hari</th>
              <th class="p-3.5 text-right">&gt; 90 Hari</th>
              <th class="p-3.5 text-right">Total Hutang</th>
              <th class="p-3.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody class="divide-y">
            <tr v-if="filteredSuppliers.length === 0">
              <td colspan="10" class="p-10 text-center text-muted-foreground">
                Tidak ada hutang pembelian aktif.
              </td>
            </tr>
            <tr v-for="row in filteredSuppliers" :key="row.supplier_id" class="hover:bg-muted/20">
              <td class="p-3.5">
                <div class="font-medium">{{ row.supplier_name }}</div>
                <div v-if="row.supplier_code" class="text-xs text-muted-foreground">{{ row.supplier_code }}</div>
              </td>
              <td class="p-3.5 text-center">{{ row.invoice_count }}</td>
              <td class="p-3.5 text-xs text-muted-foreground">
                {{ row.oldest_due_date ? dateFormat.format(new Date(row.oldest_due_date)) : '—' }}
              </td>
              <td class="p-3.5 text-right">{{ currencyFormat.format(Number(row.current)) }}</td>
              <td class="p-3.5 text-right">{{ currencyFormat.format(Number(row.days_1_30)) }}</td>
              <td class="p-3.5 text-right">{{ currencyFormat.format(Number(row.days_31_60)) }}</td>
              <td class="p-3.5 text-right">{{ currencyFormat.format(Number(row.days_61_90)) }}</td>
              <td class="p-3.5 text-right font-medium text-destructive">
                {{ currencyFormat.format(Number(row.over_90)) }}
              </td>
              <td class="p-3.5 text-right font-bold">
                {{ currencyFormat.format(Number(row.total_payable)) }}
              </td>
              <td class="p-3.5 text-right">
                <Button size="sm" variant="outline" @click="openStatement(row)">
                  <FileText class="mr-1.5 size-3.5" />
                  Kartu Hutang
                </Button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <SupplierStatementDialog
      v-model:open="statementOpen"
      :supplier-id="selectedSupplier?.id"
      :supplier-name="selectedSupplier?.name"
    />
  </div>
</template>
