<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  Edit01Icon,
  File02Icon,
  Search01Icon,
  SparklesIcon,
} from '@hugeicons/core-free-icons'
import { toast } from 'vue-sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import ComboboxSelect from '@/components/ui/combobox/ComboboxSelect.vue'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useAuthStore } from '@/core/stores/auth.store'
import { normalizeError } from '@/lib/errors'
import DocumentSeriesFormDialog from './DocumentSeriesFormDialog.vue'
import SettingsPanelState, { type SettingsStateKind } from './SettingsPanelState.vue'
import { generalSettingService } from '../services/general-setting.service'
import type { DocumentNumberSeriesItem, DocumentSeriesModule } from '../types/general-setting.types'

type PanelErrorState = { kind: Exclude<SettingsStateKind, 'empty'>; message: string } | null

const ALL_MODULES = '__all__'

const auth = useAuthStore()
const canUpdate = computed(() => auth.hasRole('owner') || auth.hasPermission('core.setting.update'))

const loading = ref(true)
const seeding = ref(false)
const togglingId = ref<number | null>(null)
const errorState = ref<PanelErrorState>(null)
const seriesList = ref<DocumentNumberSeriesItem[]>([])
const search = ref('')
const moduleFilter = ref<DocumentSeriesModule | typeof ALL_MODULES>(ALL_MODULES)
const dialogOpen = ref(false)
const editingSeries = ref<DocumentNumberSeriesItem | null>(null)

const moduleOptions = [
  { value: ALL_MODULES, label: 'Semua Modul' },
  { value: 'sales', label: 'Penjualan & POS' },
  { value: 'purchase', label: 'Pembelian' },
  { value: 'inventory', label: 'Inventori' },
  { value: 'finance', label: 'Kas & Bank' },
]

const resetPeriodLabel: Record<string, string> = {
  daily: 'Harian',
  monthly: 'Bulanan',
  yearly: 'Tahunan',
  never: 'Berlanjut',
}

function mapErrorState(err: unknown): PanelErrorState {
  const normalized = normalizeError(err)
  if (normalized.type === 'forbidden') {
    if (normalized.errorCode === 'MODULE_NOT_ENTITLED') {
      return {
        kind: 'module_unavailable',
        message: normalized.message || 'Modul Pengaturan tidak tersedia pada paket aktif.',
      }
    }
    return {
      kind: 'permission_denied',
      message: normalized.message || 'Anda tidak memiliki izin untuk mengakses penomoran dokumen.',
    }
  }
  return {
    kind: 'recoverable',
    message: normalized.message || 'Gagal memuat seri penomoran dokumen.',
  }
}

async function fetchSeries() {
  loading.value = true
  errorState.value = null
  try {
    seriesList.value = await generalSettingService.listDocumentSeries({
      module: moduleFilter.value === ALL_MODULES ? '' : moduleFilter.value,
      search: search.value,
    })
  } catch (err) {
    errorState.value = mapErrorState(err)
  } finally {
    loading.value = false
  }
}

let searchTimer: ReturnType<typeof setTimeout> | null = null
watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    void fetchSeries()
  }, 300)
})
watch(moduleFilter, () => {
  void fetchSeries()
})

async function handleSeedSeries() {
  seeding.value = true
  try {
    await generalSettingService.seedDocumentSeries()
    toast.success('Seri penomoran dokumen default berhasil disinkronkan.')
    await fetchSeries()
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    seeding.value = false
  }
}

async function handleToggleActive(item: DocumentNumberSeriesItem, nextActive: boolean) {
  togglingId.value = item.id
  try {
    await generalSettingService.updateDocumentSeries(item.id, { is_active: nextActive })
    toast.success(`Format kustom "${item.name}" ${nextActive ? 'diaktifkan' : 'dinonaktifkan'}.`)
    await fetchSeries()
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    togglingId.value = null
  }
}

onMounted(() => {
  void fetchSeries()
})

onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer)
})
</script>

<template>
  <SettingsPanelState
    v-if="errorState"
    :kind="errorState.kind"
    :message="errorState.message"
    @retry="fetchSeries"
  />

  <Card v-else>
    <CardHeader class="flex flex-col gap-3 border-b md:flex-row md:items-center md:justify-between md:gap-4">
      <div class="flex min-w-0 flex-1 flex-col gap-1">
        <CardTitle class="flex items-center gap-2 text-base">
          <HugeiconsIcon :icon="File02Icon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
          Penomoran Dokumen Otomatis
        </CardTitle>
        <CardDescription>
          Sesuaikan prefix, pemisah, format tanggal, periode reset, dan panjang digit untuk transaksi POS, Pembelian, dan Inventori.
        </CardDescription>
      </div>

      <div v-if="canUpdate" class="flex shrink-0 items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          :disabled="seeding || loading"
          @click="handleSeedSeries"
        >
          <Spinner v-if="seeding" data-icon="inline-start" />
          <HugeiconsIcon v-else :icon="SparklesIcon" data-icon="inline-start" aria-hidden="true" />
          Sinkronkan Default
        </Button>
      </div>
    </CardHeader>

    <CardContent class="flex flex-col gap-4 pt-5">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div class="relative w-full sm:max-w-xs">
          <HugeiconsIcon
            :icon="Search01Icon"
            class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            v-model="search"
            placeholder="Cari dokumen atau prefix..."
            class="pl-9"
          />
        </div>

        <div class="w-full sm:w-48">
          <ComboboxSelect
            :model-value="moduleFilter"
            :options="moduleOptions"
            placeholder="Modul"
            @update:model-value="(val) => { moduleFilter = String(val) as DocumentSeriesModule | typeof ALL_MODULES }"
          />
        </div>
      </div>

      <div v-if="loading" class="flex flex-col gap-2.5 rounded-lg border p-4">
        <Skeleton v-for="i in 5" :key="i" class="h-11 w-full" />
      </div>

      <SettingsPanelState
        v-else-if="seriesList.length === 0"
        kind="empty"
        title="Tidak ada seri dokumen yang cocok"
        message="Coba ubah filter modul atau kata kunci pencarian."
      >
        <Button
          type="button"
          variant="outline"
          size="sm"
          @click="search = ''; moduleFilter = ALL_MODULES"
        >
          Reset Filter
        </Button>
      </SettingsPanelState>

      <div v-else class="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Jenis Dokumen</TableHead>
              <TableHead>Modul</TableHead>
              <TableHead>Pratinjau Nomor</TableHead>
              <TableHead>Reset</TableHead>
              <TableHead class="text-right">Digit</TableHead>
              <TableHead>Aktif</TableHead>
              <TableHead v-if="canUpdate" class="w-20 text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow v-for="item in seriesList" :key="item.id">
              <TableCell>
                <div class="font-medium">{{ item.name }}</div>
                <p class="text-xs text-muted-foreground">Prefix: {{ item.prefix }}</p>
              </TableCell>
              <TableCell>
                <Badge variant="outline">{{ item.module_label }}</Badge>
              </TableCell>
              <TableCell class="font-medium tabular-nums">
                {{ item.preview_number }}
              </TableCell>
              <TableCell>
                <span class="text-sm text-muted-foreground">
                  {{ resetPeriodLabel[item.reset_period] ?? item.reset_period }}
                </span>
              </TableCell>
              <TableCell class="text-right tabular-nums text-muted-foreground">
                {{ item.padding_length }}
              </TableCell>
              <TableCell>
                <Switch
                  v-if="canUpdate"
                  :model-value="item.is_active"
                  :disabled="togglingId === item.id"
                  @update:model-value="(val) => handleToggleActive(item, Boolean(val))"
                />
                <Badge v-else :variant="item.is_active ? 'default' : 'secondary'">
                  {{ item.is_active ? 'Aktif' : 'Standar' }}
                </Badge>
              </TableCell>
              <TableCell v-if="canUpdate" class="text-right">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  @click="editingSeries = item; dialogOpen = true"
                >
                  <HugeiconsIcon :icon="Edit01Icon" data-icon="inline-start" aria-hidden="true" />
                  Ubah
                </Button>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </CardContent>
  </Card>

  <DocumentSeriesFormDialog
    :open="dialogOpen"
    :editing-series="editingSeries"
    @update:open="dialogOpen = $event"
    @saved="fetchSeries()"
  />
</template>
