<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Building2,
  FolderPlus,
  Pencil,
  Plus,
  QrCode,
  Trash2,
  Users,
  UtensilsCrossed,
} from '@lucide/vue'
import { toast } from 'vue-sonner'
import { salesService } from '../../services/sales.service'
import type {
  DiningArea,
  DiningTable,
  DiningTableShape,
  PosBranchOption,
} from '../../types/sales.types'
import { extractApiError, formatRupiah } from '../../utils/format'
import TableQrDialog from '../qr/TableQrDialog.vue'

const loading = ref(true)
const qrDialogOpen = ref(false)
const selectedQrTable = ref<DiningTable | null>(null)

function openTableQr(table: DiningTable) {
  selectedQrTable.value = table
  qrDialogOpen.value = true
}
const branches = ref<PosBranchOption[]>([])
const selectedBranchId = ref<number | null>(null)
const areas = ref<DiningArea[]>([])
const tables = ref<DiningTable[]>([])
const activeAreaId = ref<number | 'all'>('all')

// Area dialog
const areaDialogOpen = ref(false)
const areaName = ref('')
const areaSubmitting = ref(false)

// Table dialog
const tableDialogOpen = ref(false)
const editingTable = ref<DiningTable | null>(null)
const tableCode = ref('')
const tableName = ref('')
const tableAreaId = ref<string>('none')
const tableCapacity = ref(4)
const tableShape = ref<DiningTableShape>('square')
const tableSubmitting = ref(false)

const filteredTables = computed(() => {
  if (activeAreaId.value === 'all') return tables.value
  return tables.value.filter((t) => t.dining_area_id === activeAreaId.value)
})

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  available: {
    label: 'Tersedia',
    cls: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
  occupied: {
    label: 'Terisi',
    cls: 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  },
  reserved: {
    label: 'Dipesan',
    cls: 'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  },
  cleaning: {
    label: 'Dibersihkan',
    cls: 'border-border bg-muted text-muted-foreground',
  },
}

async function fetchTables() {
  if (!selectedBranchId.value) return
  loading.value = true
  try {
    const res = await salesService.getTables(selectedBranchId.value)
    areas.value = res.areas
    tables.value = res.tables
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal memuat data meja cabang.'))
  } finally {
    loading.value = false
  }
}

watch(selectedBranchId, () => {
  activeAreaId.value = 'all'
  void fetchTables()
})

async function handleCreateArea() {
  if (!selectedBranchId.value || !areaName.value.trim()) return
  areaSubmitting.value = true
  try {
    const res = await salesService.createTableArea({
      branch_id: selectedBranchId.value,
      name: areaName.value.trim(),
    })
    toast.success(res.message || 'Area berhasil ditambahkan.')
    areaName.value = ''
    areaDialogOpen.value = false
    await fetchTables()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal menambahkan area.'))
  } finally {
    areaSubmitting.value = false
  }
}

async function handleDeleteArea(area: DiningArea) {
  try {
    await salesService.deleteTableArea(area.id)
    toast.success(`Area "${area.name}" dihapus.`)
    if (activeAreaId.value === area.id) activeAreaId.value = 'all'
    await fetchTables()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal menghapus area.'))
  }
}

function openCreateTable() {
  editingTable.value = null
  tableCode.value = `T-${String(tables.value.length + 1).padStart(2, '0')}`
  tableName.value = `Meja ${tables.value.length + 1}`
  tableAreaId.value = activeAreaId.value !== 'all' ? String(activeAreaId.value) : 'none'
  tableCapacity.value = 4
  tableShape.value = 'square'
  tableDialogOpen.value = true
}

function openEditTable(table: DiningTable) {
  editingTable.value = table
  tableCode.value = table.code
  tableName.value = table.name
  tableAreaId.value = table.dining_area_id ? String(table.dining_area_id) : 'none'
  tableCapacity.value = table.capacity
  tableShape.value = table.shape
  tableDialogOpen.value = true
}

async function handleSaveTable() {
  if (!selectedBranchId.value || !tableCode.value.trim() || !tableName.value.trim()) return
  tableSubmitting.value = true
  try {
    const areaVal = tableAreaId.value === 'none' ? null : Number(tableAreaId.value)
    if (editingTable.value) {
      const res = await salesService.updateTable(editingTable.value.id, {
        dining_area_id: areaVal,
        code: tableCode.value.trim(),
        name: tableName.value.trim(),
        capacity: tableCapacity.value,
        shape: tableShape.value,
      })
      toast.success(res.message || 'Meja diperbarui.')
    } else {
      const res = await salesService.createTable({
        branch_id: selectedBranchId.value,
        dining_area_id: areaVal,
        code: tableCode.value.trim(),
        name: tableName.value.trim(),
        capacity: tableCapacity.value,
        shape: tableShape.value,
      })
      toast.success(res.message || 'Meja ditambahkan.')
    }
    tableDialogOpen.value = false
    await fetchTables()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal menyimpan meja.'))
  } finally {
    tableSubmitting.value = false
  }
}

async function handleDeleteTable(table: DiningTable) {
  try {
    await salesService.deleteTable(table.id)
    toast.success(`Meja ${table.code} dihapus.`)
    await fetchTables()
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal menghapus meja.'))
  }
}

onMounted(async () => {
  try {
    const opts = await salesService.getPosOptions()
    branches.value = opts.branches
    if (opts.branches.length > 0) {
      selectedBranchId.value = opts.branches[0]!.id
    } else {
      loading.value = false
    }
  } catch {
    loading.value = false
  }
})
</script>

<template>
  <main class="space-y-6 p-4 sm:p-6">
    <!-- Header -->
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-xl font-bold tracking-tight text-foreground">Denah & Meja Restoran</h1>
        <p class="text-xs text-muted-foreground mt-0.5">
          Kelola area ruangan dan daftar meja per cabang untuk fitur Open Bill & Dine-in di Kasir POS.
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <Select
          v-if="branches.length > 0"
          :model-value="selectedBranchId ? String(selectedBranchId) : ''"
          @update:model-value="(val) => (selectedBranchId = Number(val))"
        >
          <SelectTrigger class="h-9 w-[200px] bg-card text-xs">
            <Building2 class="w-3.5 h-3.5 mr-1.5 text-muted-foreground shrink-0" />
            <SelectValue placeholder="Pilih Cabang" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="b in branches" :key="b.id" :value="String(b.id)">
              {{ b.name }}
            </SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" size="sm" class="h-9 gap-1.5" @click="areaDialogOpen = true">
          <FolderPlus class="w-4 h-4" />
          Tambah Area
        </Button>
        <Button size="sm" class="h-9 gap-1.5" @click="openCreateTable">
          <Plus class="w-4 h-4" />
          Tambah Meja
        </Button>
      </div>
    </div>

    <!-- Area Filter Pills -->
    <div class="flex flex-wrap items-center gap-2">
      <button
        type="button"
        class="rounded-full border px-3 py-1 text-xs font-medium transition-colors"
        :class="
          activeAreaId === 'all'
            ? 'border-primary bg-primary text-primary-foreground'
            : 'border-border bg-card text-muted-foreground hover:text-foreground'
        "
        @click="activeAreaId = 'all'"
      >
        Semua Area ({{ tables.length }})
      </button>
      <div
        v-for="area in areas"
        :key="area.id"
        class="inline-flex items-center rounded-full border transition-colors"
        :class="
          activeAreaId === area.id
            ? 'border-primary bg-primary text-primary-foreground'
            : 'border-border bg-card text-muted-foreground hover:text-foreground'
        "
      >
        <button
          type="button"
          class="px-3 py-1 text-xs font-medium"
          @click="activeAreaId = area.id"
        >
          {{ area.name }} ({{ tables.filter((t) => t.dining_area_id === area.id).length }})
        </button>
        <button
          type="button"
          class="pr-2.5 pl-0.5 opacity-60 hover:opacity-100"
          title="Hapus area"
          @click="handleDeleteArea(area)"
        >
          ×
        </button>
      </div>
    </div>

    <!-- Tables Grid -->
    <div v-if="loading" class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
      <Skeleton v-for="n in 6" :key="n" class="h-36 rounded-2xl" />
    </div>

    <div
      v-else-if="filteredTables.length === 0"
      class="flex flex-col items-center justify-center rounded-2xl border border-dashed bg-muted/20 py-14 px-6 text-center"
    >
      <div class="h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-3">
        <UtensilsCrossed class="w-6 h-6" />
      </div>
      <h3 class="text-sm font-semibold">Belum ada meja terdaftar</h3>
      <p class="text-xs text-muted-foreground max-w-sm mt-1">
        Tambahkan meja (misal T-01, T-02, VIP-1) agar kasir dapat membuka Open Bill per meja.
      </p>
      <Button size="sm" class="mt-4 gap-1.5" @click="openCreateTable">
        <Plus class="w-4 h-4" />
        Tambah Meja Pertama
      </Button>
    </div>

    <div v-else class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
      <Card
        v-for="table in filteredTables"
        :key="table.id"
        class="rounded-2xl border-border/80 shadow-xs hover:border-border transition-all"
      >
        <CardContent class="p-4 flex flex-col justify-between gap-3 h-full">
          <div class="flex items-start justify-between gap-2">
            <div>
              <span class="font-mono text-base font-bold text-foreground">{{ table.code }}</span>
              <p class="text-xs text-muted-foreground truncate">{{ table.name }}</p>
            </div>
            <Badge variant="outline" class="h-5 px-1.5 text-[10px]" :class="STATUS_BADGE[table.status]?.cls">
              {{ STATUS_BADGE[table.status]?.label || table.status }}
            </Badge>
          </div>

          <div class="space-y-1 text-[11px] text-muted-foreground">
            <div class="flex items-center gap-1.5">
              <Users class="w-3.5 h-3.5" />
              <span>Kapasitas {{ table.capacity }} orang</span>
            </div>
            <p v-if="table.area_name" class="truncate">Area: {{ table.area_name }}</p>
            <p v-if="table.active_transaction" class="font-semibold text-foreground tabular-nums">
              Bill: {{ formatRupiah(table.active_transaction.grand_total) }}
            </p>
            <p
              v-if="table.upcoming_reservation"
              class="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:text-sky-300 tabular-nums"
            >
              RSV {{ new Date(table.upcoming_reservation.reserved_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) }}
              · {{ table.upcoming_reservation.guest_name }} ({{ table.upcoming_reservation.guest_count }} pax)
            </p>
          </div>

          <div class="flex items-center justify-end gap-1 pt-2 border-t">
            <Button variant="ghost" size="icon" class="h-7 w-7 text-primary" title="QR Self-Order Meja" @click="openTableQr(table)">
              <QrCode class="w-3.5 h-3.5" />
            </Button>
            <Button variant="ghost" size="icon" class="h-7 w-7" title="Ubah meja" @click="openEditTable(table)">
              <Pencil class="w-3.5 h-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              class="h-7 w-7 text-muted-foreground hover:text-destructive"
              title="Hapus meja"
              :disabled="Boolean(table.active_transaction_id)"
              @click="handleDeleteTable(table)"
            >
              <Trash2 class="w-3.5 h-3.5" />
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>

    <!-- Add Area Dialog -->
    <Dialog v-model:open="areaDialogOpen">
      <DialogContent class="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle class="text-base">Tambah Area Ruangan</DialogTitle>
          <DialogDescription class="text-xs">
            Contoh: Indoor AC, Outdoor, Lantai 2, Ruang VIP.
          </DialogDescription>
        </DialogHeader>
        <div class="space-y-2 py-2">
          <Label class="text-xs">Nama Area</Label>
          <Input v-model="areaName" placeholder="Indoor AC" @keyup.enter="handleCreateArea" />
        </div>
        <DialogFooter>
          <Button variant="outline" size="sm" @click="areaDialogOpen = false">Batal</Button>
          <Button size="sm" :disabled="areaSubmitting || !areaName.trim()" @click="handleCreateArea">
            Simpan Area
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- Create/Edit Table Dialog -->
    <Dialog v-model:open="tableDialogOpen">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle class="text-base">
            {{ editingTable ? `Ubah Meja ${editingTable.code}` : 'Tambah Meja Baru' }}
          </DialogTitle>
          <DialogDescription class="text-xs">
            Atur kode, nama, area ruangan, dan kapasitas kursi meja.
          </DialogDescription>
        </DialogHeader>
        <div class="grid grid-cols-2 gap-3 py-2">
          <div class="space-y-1.5">
            <Label class="text-xs">Kode Meja</Label>
            <Input v-model="tableCode" placeholder="T-01" class="font-mono uppercase" />
          </div>
          <div class="space-y-1.5">
            <Label class="text-xs">Kapasitas (Kursi)</Label>
            <Input v-model.number="tableCapacity" type="number" min="1" max="99" />
          </div>
          <div class="space-y-1.5 col-span-2">
            <Label class="text-xs">Nama Meja</Label>
            <Input v-model="tableName" placeholder="Meja 1" />
          </div>
          <div class="space-y-1.5">
            <Label class="text-xs">Area Ruangan</Label>
            <Select v-model="tableAreaId">
              <SelectTrigger class="h-9 text-xs">
                <SelectValue placeholder="Tanpa Area" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Tanpa Area</SelectItem>
                <SelectItem v-for="a in areas" :key="a.id" :value="String(a.id)">
                  {{ a.name }}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div class="space-y-1.5">
            <Label class="text-xs">Bentuk Meja</Label>
            <Select v-model="tableShape">
              <SelectTrigger class="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="square">Kotak</SelectItem>
                <SelectItem value="round">Bulat</SelectItem>
                <SelectItem value="rectangle">Persegi Panjang</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" size="sm" @click="tableDialogOpen = false">Batal</Button>
          <Button size="sm" :disabled="tableSubmitting || !tableCode.trim()" @click="handleSaveTable">
            {{ tableSubmitting ? 'Menyimpan...' : 'Simpan Meja' }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <!-- QR Table Dialog -->
    <TableQrDialog v-model:open="qrDialogOpen" :table="selectedQrTable" />
  </main>
</template>
