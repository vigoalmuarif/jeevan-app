<script setup lang="ts">
import { computed } from 'vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  ArrowDataTransferHorizontalIcon,
  Building02Icon,
  Calendar02Icon,
  RefreshIcon,
} from '@hugeicons/core-free-icons'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DatePicker } from '@/components/ui/date-picker'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type {
  DashboardBranchOption,
  DashboardPeriodMeta,
  DashboardPreset,
  DashboardViewKey,
  DashboardWarehouseOption,
} from '../types/dashboard.types'
import { formatDateRangeBadge } from '../utils/chart-format'

const props = defineProps<{
  activeView: DashboardViewKey | null
  preset: DashboardPreset
  dateFrom: string | null
  dateTo: string | null
  branchId: number | null
  warehouseId: number | null
  branches: DashboardBranchOption[]
  warehouses: DashboardWarehouseOption[]
  periodMeta?: DashboardPeriodMeta | null
  lastUpdatedLabel?: string | null
  loading?: boolean
}>()

const emit = defineEmits<{
  'update:preset': [value: DashboardPreset]
  'update:dateFrom': [value: string | null]
  'update:dateTo': [value: string | null]
  'update:branchId': [value: number | null]
  'update:warehouseId': [value: number | null]
  applyCustom: []
  refresh: []
}>()

const presetOptions: Array<{ value: DashboardPreset; label: string }> = [
  { value: 'today', label: 'Hari Ini' },
  { value: '7d', label: '7 Hari' },
  { value: '30d', label: '30 Hari' },
  { value: 'this_month', label: 'Bulan Ini' },
  { value: 'custom', label: 'Custom' },
]

const showBranchSelector = computed(
  () => (props.activeView === 'sales' || props.activeView === 'purchase') && props.branches.length > 1,
)

const showWarehouseSelector = computed(
  () => props.activeView === 'inventory' && props.warehouses.length > 1,
)

const outletWarehouses = computed(() => props.warehouses.filter((w) => w.is_system_outlet))
const physicalWarehouses = computed(() => props.warehouses.filter((w) => !w.is_system_outlet))

const periodRangeText = computed<string | null>(() => {
  if (!props.periodMeta) return null
  return formatDateRangeBadge(props.periodMeta.date_from, props.periodMeta.date_to)
})

const branchSelectValue = computed({
  get: () => (props.branchId !== null ? String(props.branchId) : 'all'),
  set: (val: string) => {
    emit('update:branchId', val === 'all' ? null : Number(val))
  },
})

const warehouseSelectValue = computed({
  get: () => (props.warehouseId !== null ? String(props.warehouseId) : 'all'),
  set: (val: string) => {
    emit('update:warehouseId', val === 'all' ? null : Number(val))
  },
})

function onPresetUpdate(val: string | number): void {
  emit('update:preset', String(val) as DashboardPreset)
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center justify-between gap-2.5">
      <!-- Preset Periode berbasis shadcn-vue Tabs -->
      <div class="flex flex-wrap items-center gap-2">
        <Tabs :model-value="preset" @update:model-value="onPresetUpdate">
          <TabsList class="h-8">
            <TabsTrigger
              v-for="opt in presetOptions"
              :key="opt.value"
              :value="opt.value"
              class="h-7 px-2.5 text-xs"
            >
              {{ opt.label }}
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <Badge
          v-if="periodRangeText"
          variant="outline"
          class="hidden h-7 gap-1.5 px-2.5 text-[11px] font-normal text-muted-foreground tabular-nums sm:inline-flex"
        >
          <HugeiconsIcon :icon="Calendar02Icon" class="size-3" />
          <span>{{ periodRangeText }}</span>
        </Badge>
      </div>

      <!-- Filter Cabang / Gudang + Timestamp + Refresh -->
      <div class="flex flex-wrap items-center gap-2">
        <span
          v-if="lastUpdatedLabel"
          class="hidden text-[11px] text-muted-foreground tabular-nums xl:inline"
        >
          Diperbarui {{ lastUpdatedLabel }}
        </span>

        <Select v-if="showBranchSelector" v-model="branchSelectValue">
          <SelectTrigger class="h-8 w-48 text-xs">
            <div class="flex items-center gap-1.5 truncate">
              <HugeiconsIcon :icon="Building02Icon" class="size-3.5 shrink-0 text-muted-foreground" />
              <SelectValue placeholder="Semua Cabang" />
            </div>
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="all">
                Semua Cabang ({{ branches.length }})
              </SelectItem>
              <SelectItem v-for="b in branches" :key="b.id" :value="String(b.id)">
                {{ b.name }}
              </SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>

        <Select v-if="showWarehouseSelector" v-model="warehouseSelectValue">
          <SelectTrigger class="h-8 w-52 text-xs">
            <div class="flex items-center gap-1.5 truncate">
              <HugeiconsIcon :icon="ArrowDataTransferHorizontalIcon" class="size-3.5 shrink-0 text-muted-foreground" />
              <SelectValue placeholder="Semua Lokasi Stok" />
            </div>
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="all">
                Semua Lokasi Stok ({{ warehouses.length }})
              </SelectItem>
            </SelectGroup>
            <SelectGroup v-if="physicalWarehouses.length">
              <SelectLabel>Gudang Fisik</SelectLabel>
              <SelectItem v-for="w in physicalWarehouses" :key="w.id" :value="String(w.id)">
                {{ w.name }}
              </SelectItem>
            </SelectGroup>
            <SelectGroup v-if="outletWarehouses.length">
              <SelectLabel>Outlet / Etalase</SelectLabel>
              <SelectItem v-for="w in outletWarehouses" :key="w.id" :value="String(w.id)">
                {{ w.name }}
              </SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>

        <Button
          type="button"
          variant="outline"
          size="sm"
          class="h-8 text-xs"
          :disabled="loading"
          @click="emit('refresh')"
        >
          <Spinner v-if="loading" data-icon="inline-start" />
          <HugeiconsIcon v-else :icon="RefreshIcon" data-icon="inline-start" />
          <span>Muat Ulang</span>
        </Button>
      </div>
    </div>

    <!-- Rentang Custom DatePicker -->
    <div
      v-if="preset === 'custom'"
      class="flex flex-wrap items-center gap-2 rounded-xl border bg-card px-3.5 py-2.5 shadow-xs"
    >
      <span class="text-xs font-medium text-muted-foreground">Rentang Tanggal:</span>
      <div class="w-48">
        <DatePicker
          :model-value="dateFrom"
          placeholder="Tanggal mulai"
          class="h-8 text-xs"
          @update:model-value="emit('update:dateFrom', $event)"
        />
      </div>
      <span class="text-xs text-muted-foreground">s/d</span>
      <div class="w-48">
        <DatePicker
          :model-value="dateTo"
          placeholder="Tanggal akhir"
          :min-date="dateFrom ?? undefined"
          class="h-8 text-xs"
          @update:model-value="emit('update:dateTo', $event)"
        />
      </div>
      <Button
        type="button"
        size="sm"
        class="h-8 text-xs"
        :disabled="!dateFrom || !dateTo || loading"
        @click="emit('applyCustom')"
      >
        Terapkan
      </Button>
    </div>
  </div>
</template>
