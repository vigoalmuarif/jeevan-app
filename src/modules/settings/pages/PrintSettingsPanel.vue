<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  Add01Icon,
  Copy01Icon,
  Delete02Icon,
  Edit02Icon,
  Location01Icon,
  PrinterIcon,
  SparklesIcon,
  StarIcon,
  UserCheck01Icon,
} from '@hugeicons/core-free-icons'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuthStore } from '@/core/stores/auth.store'
import { printTemplateService } from '../services/print-template.service'
import type {
  PrintAssignmentListResponse,
  PrintAssignmentLocationOption,
  PrintCatalogResponse,
  PrintDocumentType,
  PrintScopeType,
  PrintTemplateAssignmentItem,
  PrintTemplateItem,
} from '../types/print-template.types'
import PrintTemplateFormDialog from '../components/PrintTemplateFormDialog.vue'
import PrintAssignmentDialog from '../components/PrintAssignmentDialog.vue'
import SettingsPanelSkeleton from '../components/SettingsPanelSkeleton.vue'
import SettingsPanelState, { type SettingsStateKind } from '../components/SettingsPanelState.vue'

const PrintSignersTab = defineAsyncComponent({
  loader: () => import('../components/PrintSignersTab.vue'),
  loadingComponent: SettingsPanelSkeleton,
  delay: 120,
})

const auth = useAuthStore()
const canUpdate = computed(() => auth.hasRole('owner') || auth.hasPermission('core.setting.update'))

const activeSubTab = ref<'gallery' | 'assignments' | 'signers'>('gallery')
const loading = ref(true)
const seeding = ref(false)
const loadError = ref<string | null>(null)
const errorKind = ref<Exclude<SettingsStateKind, 'empty'> | null>(null)

const catalog = ref<PrintCatalogResponse | null>(null)
const templates = ref<PrintTemplateItem[]>([])

const assignmentsLoading = ref(false)
const assignmentsLoaded = ref(false)
const assignmentsData = ref<PrintAssignmentListResponse>({
  items: [],
  branches: [],
  warehouses: [],
})

const filterCategory = ref<string>('all')
const assignmentDocType = ref<PrintDocumentType>('pos_receipt')
const assignmentScopeType = ref<PrintScopeType>('branch')

// Dialogs
const formDialogOpen = ref(false)
const editingTemplate = ref<PrintTemplateItem | null>(null)

const assignmentDialogOpen = ref(false)
const activeLocation = ref<PrintAssignmentLocationOption | null>(null)
const activeAssignment = ref<PrintTemplateAssignmentItem | null>(null)

const deleteTarget = ref<PrintTemplateItem | null>(null)
const deleting = ref(false)
const deleteDialogOpen = computed({
  get: () => deleteTarget.value !== null,
  set: (val: boolean) => {
    if (!val) deleteTarget.value = null
  },
})

const filteredTemplates = computed(() => {
  if (filterCategory.value === 'all') return templates.value
  return templates.value.filter((t) => t.category === filterCategory.value)
})

const assignmentLocations = computed<PrintAssignmentLocationOption[]>(() =>
  assignmentScopeType.value === 'branch'
    ? assignmentsData.value.branches
    : assignmentsData.value.warehouses,
)

const selectedAssignmentDocLabel = computed(
  () =>
    catalog.value?.document_types.find((d) => d.value === assignmentDocType.value)?.label ??
    assignmentDocType.value,
)

const merchantDefaultForAssignmentDoc = computed(() =>
  templates.value.find(
    (t) => t.document_type === assignmentDocType.value && t.is_default && t.is_active,
  ),
)

function findAssignmentForLocation(locationId: number): PrintTemplateAssignmentItem | null {
  return (
    assignmentsData.value.items.find(
      (a) =>
        a.document_type === assignmentDocType.value &&
        a.scope_type === assignmentScopeType.value &&
        a.scope_id === locationId,
    ) ?? null
  )
}

async function loadGallery() {
  loading.value = true
  loadError.value = null
  errorKind.value = null
  try {
    const [catRes, listRes] = await Promise.all([
      printTemplateService.catalog(),
      printTemplateService.list({ per_page: 100 }),
    ])
    catalog.value = catRes
    templates.value = listRes.data
  } catch (err: unknown) {
    const axiosErr = err as {
      response?: { status?: number; data?: { message?: string; error?: { code?: string } } }
    }
    const status = axiosErr.response?.status
    const code = axiosErr.response?.data?.error?.code
    if (status === 403 && code === 'MODULE_NOT_ENTITLED') {
      errorKind.value = 'module_unavailable'
      loadError.value = 'Modul Pengaturan tidak aktif pada paket langganan Anda.'
    } else if (status === 403) {
      errorKind.value = 'permission_denied'
      loadError.value = 'Anda tidak memiliki izin untuk melihat pengaturan cetakan.'
    } else {
      errorKind.value = 'recoverable'
      loadError.value = axiosErr.response?.data?.message || 'Gagal memuat pengaturan cetakan.'
    }
  } finally {
    loading.value = false
  }
}

async function loadAssignments() {
  assignmentsLoading.value = true
  try {
    assignmentsData.value = await printTemplateService.listAssignments()
    assignmentsLoaded.value = true
  } catch (err: unknown) {
    const axiosErr = err as { response?: { data?: { message?: string } } }
    toast.error(axiosErr.response?.data?.message || 'Gagal memuat penugasan lokasi.')
  } finally {
    assignmentsLoading.value = false
  }
}

async function reloadCurrent() {
  await loadGallery()
  if (assignmentsLoaded.value) {
    await loadAssignments()
  }
}

watch(activeSubTab, (tab) => {
  if (tab === 'assignments' && !assignmentsLoaded.value && !assignmentsLoading.value) {
    void loadAssignments()
  }
})

async function handleSeedDefaults() {
  seeding.value = true
  try {
    await printTemplateService.seedDefaults()
    toast.success('Preset template cetakan standar berhasil dimuat.')
    await reloadCurrent()
  } catch (err: unknown) {
    const axiosErr = err as { response?: { data?: { message?: string } } }
    toast.error(axiosErr.response?.data?.message || 'Gagal memuat preset default.')
  } finally {
    seeding.value = false
  }
}

function openCreateDialog() {
  editingTemplate.value = null
  formDialogOpen.value = true
}

function openEditDialog(item: PrintTemplateItem) {
  editingTemplate.value = item
  formDialogOpen.value = true
}

async function handleDuplicate(item: PrintTemplateItem) {
  try {
    await printTemplateService.duplicate(item.id)
    toast.success(`Template "${item.name}" berhasil diduplikasi.`)
    await reloadCurrent()
  } catch (err: unknown) {
    const axiosErr = err as { response?: { data?: { message?: string } } }
    toast.error(axiosErr.response?.data?.message || 'Gagal menduplikasi template.')
  }
}

async function handleSetDefault(item: PrintTemplateItem) {
  try {
    await printTemplateService.setDefault(item.id)
    toast.success(`"${item.name}" dijadikan default merchant.`)
    await reloadCurrent()
  } catch (err: unknown) {
    const axiosErr = err as { response?: { data?: { message?: string } } }
    toast.error(axiosErr.response?.data?.message || 'Gagal menetapkan default.')
  }
}

async function confirmDelete() {
  if (!deleteTarget.value) return
  deleting.value = true
  try {
    await printTemplateService.remove(deleteTarget.value.id)
    toast.success('Template berhasil dihapus.')
    deleteTarget.value = null
    await reloadCurrent()
  } catch (err: unknown) {
    const axiosErr = err as { response?: { data?: { message?: string } } }
    toast.error(axiosErr.response?.data?.message || 'Template tidak dapat dihapus.')
  } finally {
    deleting.value = false
  }
}

function openAssignmentModal(location: PrintAssignmentLocationOption) {
  activeLocation.value = location
  activeAssignment.value = findAssignmentForLocation(location.id)
  assignmentDialogOpen.value = true
}

async function handleUnassign(assignment: PrintTemplateAssignmentItem) {
  try {
    await printTemplateService.removeAssignment(assignment.id)
    toast.success('Penugasan dilepas — lokasi kembali mengikuti Default Merchant.')
    await loadAssignments()
  } catch (err: unknown) {
    const axiosErr = err as { response?: { data?: { message?: string } } }
    toast.error(axiosErr.response?.data?.message || 'Gagal melepas penugasan.')
  }
}

onMounted(() => {
  void loadGallery()
})
</script>

<template>
  <div class="flex flex-col gap-4">
    <SettingsPanelState
      v-if="loadError && errorKind"
      :kind="errorKind"
      :message="loadError"
      @retry="loadGallery"
    />

    <template v-else>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <Tabs v-model="activeSubTab">
          <TabsList class="flex w-fit flex-wrap gap-1">
            <TabsTrigger value="gallery" class="gap-1.5">
              <HugeiconsIcon :icon="PrinterIcon" class="size-4" aria-hidden="true" />
              Galeri Template ({{ templates.length }})
            </TabsTrigger>
            <TabsTrigger value="assignments" class="gap-1.5">
              <HugeiconsIcon :icon="Location01Icon" class="size-4" aria-hidden="true" />
              Penugasan Lokasi
              <span v-if="assignmentsLoaded" class="tabular-nums">({{ assignmentsData.items.length }})</span>
            </TabsTrigger>
            <TabsTrigger value="signers" class="gap-1.5">
              <HugeiconsIcon :icon="UserCheck01Icon" class="size-4" aria-hidden="true" />
              Penandatangan
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div v-if="canUpdate && activeSubTab === 'gallery'" class="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            :disabled="seeding || loading"
            @click="handleSeedDefaults"
          >
            <Spinner v-if="seeding" data-icon="inline-start" />
            <HugeiconsIcon v-else :icon="SparklesIcon" data-icon="inline-start" aria-hidden="true" />
            Muat Preset Standar
          </Button>
          <Button size="sm" :disabled="loading" @click="openCreateDialog">
            <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" aria-hidden="true" />
            Buat Template
          </Button>
        </div>
      </div>

      <!-- Sub-Tab 1: Galeri Template -->
      <div v-if="activeSubTab === 'gallery'" class="flex flex-col gap-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="text-xs text-muted-foreground">
            Kelola template struk &amp; dokumen yang dapat dipakai ulang lalu ditugaskan per Cabang atau Gudang.
          </p>
          <Select v-model="filterCategory">
            <SelectTrigger class="w-48">
              <SelectValue placeholder="Semua Kategori" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">Semua Kategori</SelectItem>
                <SelectItem value="sales">Penjualan &amp; POS</SelectItem>
                <SelectItem value="purchase">Pembelian</SelectItem>
                <SelectItem value="inventory">Inventori &amp; Gudang</SelectItem>
                <SelectItem value="finance">Kas &amp; Bank</SelectItem>
                <SelectItem value="product">Produk &amp; Label</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>

        <div v-if="loading" class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <Skeleton v-for="n in 6" :key="n" class="h-40 rounded-xl" />
        </div>

        <SettingsPanelState
          v-else-if="filteredTemplates.length === 0"
          kind="empty"
          title="Belum ada template cetakan"
          message="Muat preset standar untuk membuat template siap pakai atau buat template kustom baru."
        >
          <template v-if="canUpdate">
            <Button variant="outline" size="sm" :disabled="seeding" @click="handleSeedDefaults">
              <Spinner v-if="seeding" data-icon="inline-start" />
              Muat Preset Standar
            </Button>
            <Button size="sm" @click="openCreateDialog">
              <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" aria-hidden="true" />
              Buat Template
            </Button>
          </template>
        </SettingsPanelState>

        <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <Card
            v-for="item in filteredTemplates"
            :key="item.id"
            class="flex flex-col justify-between transition-colors hover:border-primary/40"
          >
            <CardHeader class="pb-2">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <CardTitle class="truncate text-sm font-semibold">{{ item.name }}</CardTitle>
                  <CardDescription class="mt-0.5 text-xs">
                    {{ item.document_type_label }}
                  </CardDescription>
                </div>
                <Badge v-if="item.is_default" variant="default" class="shrink-0 text-[10px]">
                  Default
                </Badge>
              </div>
            </CardHeader>

            <CardContent class="flex flex-col gap-3 pt-1">
              <div class="flex flex-wrap gap-1.5">
                <Badge variant="secondary" class="text-[10px]">{{ item.paper_size_label }}</Badge>
                <Badge variant="outline" class="text-[10px]">{{ item.layout_variant_label }}</Badge>
                <Badge
                  v-if="item.config.behavior.auto_print"
                  variant="secondary"
                  class="text-[10px]"
                >
                  Auto-Print
                </Badge>
                <Badge v-if="item.assignments_count > 0" variant="secondary" class="text-[10px] tabular-nums">
                  {{ item.assignments_count }} lokasi
                </Badge>
              </div>

              <div v-if="canUpdate" class="flex flex-wrap items-center gap-1.5 border-t pt-2">
                <Button variant="outline" size="sm" class="h-7 px-2.5 text-xs" @click="openEditDialog(item)">
                  <HugeiconsIcon :icon="Edit02Icon" data-icon="inline-start" aria-hidden="true" />
                  Edit
                </Button>
                <Button variant="ghost" size="sm" class="h-7 px-2 text-xs" @click="handleDuplicate(item)">
                  <HugeiconsIcon :icon="Copy01Icon" data-icon="inline-start" aria-hidden="true" />
                  Duplikasi
                </Button>
                <Button
                  v-if="!item.is_default"
                  variant="ghost"
                  size="sm"
                  class="h-7 px-2 text-xs"
                  @click="handleSetDefault(item)"
                >
                  <HugeiconsIcon :icon="StarIcon" data-icon="inline-start" aria-hidden="true" />
                  Default
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  class="ml-auto size-7 text-destructive hover:text-destructive"
                  @click="deleteTarget = item"
                >
                  <HugeiconsIcon :icon="Delete02Icon" class="size-3.5" aria-hidden="true" />
                  <span class="sr-only">Hapus template</span>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <!-- Sub-Tab 2: Penugasan Cabang & Gudang -->
      <div v-else-if="activeSubTab === 'assignments'" class="flex flex-col gap-4">
        <div class="flex flex-wrap items-center gap-3">
          <Select v-model="assignmentScopeType">
            <SelectTrigger class="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="branch">Per Cabang</SelectItem>
                <SelectItem value="warehouse">Per Gudang</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>

          <Select v-model="assignmentDocType">
            <SelectTrigger class="w-64">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem
                  v-for="doc in catalog?.document_types ?? []"
                  :key="doc.value"
                  :value="doc.value"
                >
                  {{ doc.label }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>

          <p class="text-xs text-muted-foreground">
            Default Merchant:
            <strong class="text-foreground">
              {{ merchantDefaultForAssignmentDoc?.name || 'Default Sistem Bawaan' }}
            </strong>
          </p>
        </div>

        <div v-if="assignmentsLoading" class="flex flex-col gap-2.5 rounded-lg border p-4">
          <Skeleton v-for="i in 4" :key="i" class="h-11 w-full" />
        </div>

        <Card v-else>
          <CardContent class="overflow-x-auto p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{{ assignmentScopeType === 'branch' ? 'Cabang' : 'Gudang' }}</TableHead>
                  <TableHead>Template Aktif</TableHead>
                  <TableHead>Override Khusus</TableHead>
                  <TableHead class="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow v-if="assignmentLocations.length === 0">
                  <TableCell colspan="4" class="py-8 text-center text-muted-foreground">
                    Belum ada data {{ assignmentScopeType === 'branch' ? 'cabang' : 'gudang' }}.
                  </TableCell>
                </TableRow>
                <TableRow v-for="loc in assignmentLocations" :key="loc.id">
                  <TableCell>
                    <div class="font-medium text-foreground">{{ loc.name }}</div>
                    <div v-if="loc.code" class="text-xs text-muted-foreground">{{ loc.code }}</div>
                  </TableCell>
                  <TableCell>
                    <template v-if="findAssignmentForLocation(loc.id)">
                      <div class="flex flex-wrap items-center gap-1.5">
                        <span class="font-medium text-foreground">
                          {{ findAssignmentForLocation(loc.id)?.template_name }}
                        </span>
                        <Badge variant="secondary" class="text-[10px]">
                          {{ findAssignmentForLocation(loc.id)?.paper_size }}
                        </Badge>
                      </div>
                    </template>
                    <span v-else class="text-muted-foreground">Mengikuti Default Merchant</span>
                  </TableCell>
                  <TableCell>
                    <template v-if="findAssignmentForLocation(loc.id)">
                      <Badge
                        v-if="Object.keys(findAssignmentForLocation(loc.id)?.overrides ?? {}).length > 0"
                        variant="outline"
                        class="text-[10px]"
                      >
                        Ada Override Lokasi
                      </Badge>
                      <span v-else class="text-muted-foreground">—</span>
                    </template>
                    <span v-else class="text-muted-foreground">—</span>
                  </TableCell>
                  <TableCell class="text-right">
                    <div class="flex items-center justify-end gap-1.5 whitespace-nowrap">
                      <Button
                        v-if="canUpdate"
                        variant="outline"
                        size="sm"
                        class="h-7 px-2.5 text-xs"
                        @click="openAssignmentModal(loc)"
                      >
                        {{ findAssignmentForLocation(loc.id) ? 'Ubah' : 'Tugaskan' }}
                      </Button>
                      <Button
                        v-if="canUpdate && findAssignmentForLocation(loc.id)"
                        variant="ghost"
                        size="sm"
                        class="h-7 px-2 text-xs text-destructive hover:text-destructive"
                        @click="handleUnassign(findAssignmentForLocation(loc.id)!)"
                      >
                        Lepas
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <!-- Sub-Tab 3: Penandatangan (PIC & Staf) -->
      <KeepAlive v-else>
        <PrintSignersTab :can-update="canUpdate" />
      </KeepAlive>
    </template>

    <PrintTemplateFormDialog
      v-model:open="formDialogOpen"
      :catalog="catalog"
      :editing-template="editingTemplate"
      @saved="reloadCurrent"
    />

    <PrintAssignmentDialog
      v-model:open="assignmentDialogOpen"
      :document-type="assignmentDocType"
      :document-type-label="selectedAssignmentDocLabel"
      :scope-type="assignmentScopeType"
      :location="activeLocation"
      :templates="templates"
      :existing-assignment="activeAssignment"
      @saved="loadAssignments"
    />

    <AlertDialog v-model:open="deleteDialogOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus Template Cetakan?</AlertDialogTitle>
          <AlertDialogDescription>
            Template <strong>{{ deleteTarget?.name }}</strong> akan dihapus secara permanen.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="deleting">Batal</AlertDialogCancel>
          <AlertDialogAction
            class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            :disabled="deleting"
            @click.prevent="confirmDelete"
          >
            <Spinner v-if="deleting" data-icon="inline-start" />
            Hapus Template
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
