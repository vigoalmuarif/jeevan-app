<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { AlertCircle, BookOpen } from '@lucide/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import type { StockMutationFilterOptions } from '@/core/types/stock-mutation.types'
import { normalizeError } from '@/lib/errors'
import { toast } from 'vue-sonner'
import { stockMutationService } from '../../services/stock-mutation.service'
import StockCardPanel from './StockCardPanel.vue'

const route = useRoute()

const initialWarehouseId = computed<number | null>(() => {
  const raw = route.query.warehouse_id
  return raw && !Number.isNaN(Number(raw)) ? Number(raw) : null
})

const initialVariantId = computed<number | null>(() => {
  const raw = route.query.product_variant_id
  return raw && !Number.isNaN(Number(raw)) ? Number(raw) : null
})

const initialDateFrom = computed<string | null>(() => {
  return typeof route.query.date_from === 'string' && route.query.date_from
    ? route.query.date_from
    : null
})

const initialDateTo = computed<string | null>(() => {
  return typeof route.query.date_to === 'string' && route.query.date_to
    ? route.query.date_to
    : null
})

const filterOptions = ref<StockMutationFilterOptions>({
  branches: [],
  warehouses: [],
  mutation_types: [],
  can_view_cost: false,
  merchant_timezone: 'Asia/Jakarta',
})
const optionsLoading = ref(false)
const optionsFailed = ref(false)

async function loadFilterOptions() {
  optionsLoading.value = true
  optionsFailed.value = false
  try {
    filterOptions.value = await stockMutationService.getFilterOptions()
  } catch (error) {
    optionsFailed.value = true
    toast.error(normalizeError(error).message)
  } finally {
    optionsLoading.value = false
  }
}

onMounted(() => {
  void loadFilterOptions()
})
</script>

<template>
  <main class="flex flex-col gap-6">
    <!-- Header Halaman -->
    <header class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between print:hidden">
      <div class="flex items-start gap-3.5">
        <div class="flex size-11 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary/10 text-primary">
          <BookOpen class="size-5" aria-hidden="true" />
        </div>
        <div class="space-y-0.5">
          <h1 class="text-2xl font-semibold tracking-tight text-foreground">Kartu Stok</h1>
          <p class="text-sm text-muted-foreground">
            Rekap kronologis Saldo Awal, mutasi Masuk/Keluar, jejak batch, dan Saldo Akhir per produk &amp; gudang.
          </p>
        </div>
      </div>
    </header>

    <Alert v-if="optionsFailed" variant="destructive" class="print:hidden">
      <AlertCircle class="size-4" />
      <AlertTitle>Daftar gudang gagal dimuat</AlertTitle>
      <AlertDescription class="flex flex-wrap items-center justify-between gap-3">
        <span>Coba muat ulang pilihan gudang untuk membuka Kartu Stok.</span>
        <Button variant="outline" size="sm" @click="loadFilterOptions">Coba lagi</Button>
      </AlertDescription>
    </Alert>

    <StockCardPanel
      :filter-options="filterOptions"
      :options-loading="optionsLoading"
      :initial-warehouse-id="initialWarehouseId"
      :initial-variant-id="initialVariantId"
      :initial-date-from="initialDateFrom"
      :initial-date-to="initialDateTo"
    />
  </main>
</template>
