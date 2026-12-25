<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { useCan } from '@/core/composables/useCan'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@/components/ui/number-field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Add01Icon,
  CancelCircleIcon,
  Copy01Icon,
  Download01Icon,
  Search01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { voucherService } from '../../services/voucher.service'
import type { PaginatedMeta } from '../../types/sales.types'
import type { Voucher, VoucherCodeItem } from '../../types/voucher.types'
import { extractApiError } from '../../utils/format'

const props = defineProps<{
  open: boolean
  voucher: Voucher | null
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'changed'): void
}>()

const { can } = useCan()
const canManage = computed(() => can('sales.voucher.manage'))

const loading = ref(false)
const generating = ref(false)
const exporting = ref(false)
const search = ref('')
const statusFilter = ref<string>('all')
const page = ref(1)
const codes = ref<VoucherCodeItem[]>([])
const meta = ref<PaginatedMeta>({ current_page: 1, per_page: 20, total: 0, last_page: 1 })
const addCount = ref(20)

let searchTimer: ReturnType<typeof setTimeout> | null = null

async function fetchCodes(targetPage = 1) {
  if (!props.voucher) return
  loading.value = true
  try {
    const res = await voucherService.listCodes(props.voucher.id, {
      search: search.value.trim() || undefined,
      status: statusFilter.value !== 'all' ? statusFilter.value : undefined,
      page: targetPage,
      per_page: 20,
    })
    codes.value = res.data
    meta.value = res.meta
    page.value = res.meta.current_page
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal memuat daftar kode voucher.'))
  } finally {
    loading.value = false
  }
}

watch(
  () => [props.open, props.voucher?.id] as const,
  ([isOpen, vid]) => {
    if (isOpen && vid) {
      search.value = ''
      statusFilter.value = 'all'
      page.value = 1
      void fetchCodes(1)
    }
  },
)

watch(search, () => {
  if (!props.open) return
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => void fetchCodes(1), 300)
})

watch(statusFilter, () => {
  if (!props.open) return
  void fetchCodes(1)
})

async function handleGenerateMore() {
  if (!props.voucher || generating.value) return
  generating.value = true
  try {
    const res = await voucherService.generateCodes(props.voucher.id, {
      count: Math.max(1, Math.min(1000, Number(addCount.value || 10))),
    })
    toast.success(res.message || 'Kode unik baru berhasil dibuat.')
    emit('changed')
    await fetchCodes(1)
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal membuat kode unik baru.'))
  } finally {
    generating.value = false
  }
}

async function handleCopy(code: string) {
  try {
    await navigator.clipboard.writeText(code)
    toast.success(`Kode ${code} disalin.`)
  } catch {
    toast.error('Gagal menyalin kode.')
  }
}

async function handleVoidCode(item: VoucherCodeItem) {
  if (!props.voucher) return
  try {
    await voucherService.voidCode(props.voucher.id, item.id)
    toast.success(`Kode ${item.code} dinonaktifkan.`)
    emit('changed')
    await fetchCodes(page.value)
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal menonaktifkan kode voucher.'))
  }
}

async function handleExportCsv() {
  if (!props.voucher || exporting.value) return
  exporting.value = true
  try {
    await voucherService.downloadCodesCsv(
      props.voucher.id,
      statusFilter.value !== 'all' ? statusFilter.value : undefined,
    )
    toast.success('Daftar kode voucher berhasil diunduh (CSV).')
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal mengunduh CSV kode voucher.'))
  } finally {
    exporting.value = false
  }
}

function statusBadgeClass(status: string): string {
  if (status === 'available') return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
  if (status === 'redeemed') return 'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300'
  return 'border-border bg-muted text-muted-foreground'
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-2xl p-0 gap-0 overflow-hidden max-h-[90vh] flex flex-col">
      <DialogHeader class="px-6 py-4 border-b bg-muted/30 shrink-0">
        <DialogTitle class="text-base font-semibold tracking-tight">
          Daftar Kode Unik — {{ voucher?.name }}
        </DialogTitle>
        <DialogDescription class="text-xs">
          Kelola kode sekali pakai, salin kode untuk dibagikan ke pelanggan, tambah kode baru, atau unduh daftar ke CSV.
        </DialogDescription>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto px-6 py-4 space-y-4">
        <!-- Toolbar Cari, Filter & Export -->
        <div class="flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
          <div class="flex items-center gap-2 flex-1">
            <div class="relative flex-1 max-w-xs">
              <HugeiconsIcon
                :icon="Search01Icon"
                class="size-4 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <Input
                v-model="search"
                placeholder="Cari kode..."
                class="h-9 pl-8 text-xs"
              />
            </div>
            <Select v-model="statusFilter">
              <SelectTrigger class="w-[140px] data-[size=default]:h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Status</SelectItem>
                <SelectItem value="available">Tersedia</SelectItem>
                <SelectItem value="redeemed">Terpakai</SelectItem>
                <SelectItem value="voided">Dinonaktifkan</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            class="h-9 text-xs shrink-0"
            :disabled="exporting"
            @click="handleExportCsv"
          >
            <HugeiconsIcon :icon="Download01Icon" class="size-4 mr-1.5" />
            {{ exporting ? 'Mengunduh...' : 'Unduh CSV' }}
          </Button>
        </div>

        <!-- Tambah Batch Kode Baru -->
        <div
          v-if="canManage"
          class="rounded-xl border bg-muted/20 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div class="space-y-0.5">
            <Label class="text-xs font-medium">Tambah Kode Unik Baru</Label>
            <p class="text-[11px] text-muted-foreground">
              Tambahkan stok kode baru dengan awalan <strong>{{ voucher?.code_prefix || 'VCR' }}-</strong> (maks. 1.000 per buat).
            </p>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <NumberField v-model="addCount" class="w-28" :min="1" :max="1000">
              <NumberFieldContent>
                <NumberFieldDecrement />
                <NumberFieldInput class="h-8 text-xs tabular-nums" />
                <NumberFieldIncrement />
              </NumberFieldContent>
            </NumberField>
            <Button
              type="button"
              size="sm"
              class="h-8 text-xs"
              :disabled="generating"
              @click="handleGenerateMore"
            >
              <HugeiconsIcon :icon="Add01Icon" class="size-3.5 mr-1" />
              {{ generating ? 'Membuat...' : 'Buat Kode' }}
            </Button>
          </div>
        </div>

        <!-- Tabel Kode -->
        <div class="rounded-xl border overflow-hidden">
          <div v-if="loading" class="py-10 text-center text-xs text-muted-foreground">
            Memuat daftar kode...
          </div>
          <div v-else-if="codes.length === 0" class="py-10 text-center text-xs text-muted-foreground">
            Tidak ada kode voucher yang cocok.
          </div>
          <div v-else class="divide-y">
            <div
              v-for="item in codes"
              :key="item.id"
              class="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs hover:bg-muted/30"
            >
              <div class="flex items-center gap-2.5 min-w-0">
                <span class="font-semibold tracking-tight text-foreground tabular-nums">
                  {{ item.code }}
                </span>
                <Badge variant="outline" :class="['text-[10px] font-medium', statusBadgeClass(item.status)]">
                  {{ item.status_label }}
                </Badge>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  class="h-7 px-2 text-[11px]"
                  @click="handleCopy(item.code)"
                >
                  <HugeiconsIcon :icon="Copy01Icon" class="size-3.5 mr-1" />
                  Salin
                </Button>
                <Button
                  v-if="canManage && item.status === 'available'"
                  type="button"
                  variant="ghost"
                  size="xs"
                  class="h-7 px-2 text-[11px] text-destructive hover:text-destructive"
                  @click="handleVoidCode(item)"
                >
                  <HugeiconsIcon :icon="CancelCircleIcon" class="size-3.5 mr-1" />
                  Nonaktifkan
                </Button>
              </div>
            </div>
          </div>
        </div>

        <!-- Pagination Sederhana -->
        <div
          v-if="meta.last_page > 1"
          class="flex items-center justify-between text-xs text-muted-foreground"
        >
          <span class="tabular-nums">Total {{ meta.total }} kode (Halaman {{ meta.current_page }} / {{ meta.last_page }})</span>
          <div class="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="xs"
              :disabled="page <= 1 || loading"
              @click="fetchCodes(page - 1)"
            >
              Sebelumnya
            </Button>
            <Button
              type="button"
              variant="outline"
              size="xs"
              :disabled="page >= meta.last_page || loading"
              @click="fetchCodes(page + 1)"
            >
              Berikutnya
            </Button>
          </div>
        </div>
      </div>

      <DialogFooter class="mx-0 mb-0 rounded-none px-6 py-4 border-t bg-muted/30 shrink-0 sm:items-center">
        <Button type="button" variant="outline" class="h-9 px-4" @click="emit('update:open', false)">
          Tutup
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
