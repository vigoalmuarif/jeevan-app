<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ArrowDownCircle, ArrowUpCircle, Lock, Plus, RefreshCw } from '@lucide/vue'
import { salesService } from '../../services/sales.service'
import OpenShiftDialog from '../../components/OpenShiftDialog.vue'
import CloseShiftDialog from '../../components/CloseShiftDialog.vue'
import type {
  CashierShift,
  CashierShiftSummary,
  CashMovementType,
  PaginatedMeta,
  PosBranchOption,
} from '../../types/sales.types'
import { extractApiError, formatDateTime, formatRupiah } from '../../utils/format'

const loading = ref(false)
const errorMessage = ref('')
const shifts = ref<CashierShift[]>([])
const branches = ref<PosBranchOption[]>([])
const meta = ref<PaginatedMeta>({ current_page: 1, per_page: 15, total: 0, last_page: 1 })
const page = ref(1)

const openDialog = ref(false)
const closeDialog = ref(false)
const activeCloseShift = ref<CashierShift | null>(null)
const activeCloseSummary = ref<CashierShiftSummary | null>(null)

const movementDialog = ref(false)
const movementShiftId = ref<number | null>(null)
const movementType = ref<CashMovementType>('cash_in')
const movementAmount = ref<number>(0)
const movementReason = ref('')
const movementSubmitting = ref(false)
const movementError = ref('')

async function loadAll() {
  loading.value = true
  errorMessage.value = ''
  try {
    const [opts, listRes] = await Promise.all([
      salesService.getPosOptions(),
      salesService.listShifts({ page: page.value, per_page: 15 }),
    ])
    branches.value = opts.branches
    shifts.value = listRes.data
    meta.value = listRes.meta
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Gagal memuat daftar shift kasir.')
  } finally {
    loading.value = false
  }
}

async function promptClose(shift: CashierShift) {
  try {
    const detail = await salesService.showShift(shift.id)
    activeCloseShift.value = detail.data
    activeCloseSummary.value = detail.summary
    closeDialog.value = true
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Gagal memuat ringkasan shift.')
  }
}

function promptMovement(shift: CashierShift, type: CashMovementType) {
  movementShiftId.value = shift.id
  movementType.value = type
  movementAmount.value = 0
  movementReason.value = ''
  movementError.value = ''
  movementDialog.value = true
}

async function submitMovement() {
  if (!movementShiftId.value) return
  movementSubmitting.value = true
  movementError.value = ''
  try {
    await salesService.addShiftMovement(movementShiftId.value, {
      type: movementType.value,
      amount: Number(movementAmount.value || 0),
      reason: movementReason.value.trim(),
    })
    movementDialog.value = false
    await loadAll()
  } catch (err) {
    movementError.value = extractApiError(err, 'Gagal mencatat mutasi kas.')
  } finally {
    movementSubmitting.value = false
  }
}

onMounted(loadAll)
</script>

<template>
  <div class="space-y-6 p-6">
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold tracking-tight">Shift Kasir</h1>
        <p class="text-sm text-muted-foreground">
          Kelola sesi buka/tutup laci kasir, mutasi kas masuk/keluar, dan rekonsiliasi selisih kas.
        </p>
      </div>
      <div class="flex gap-2">
        <Button variant="outline" size="sm" :disabled="loading" @click="loadAll">
          <RefreshCw class="w-4 h-4 mr-1.5" :class="{ 'animate-spin': loading }" />
          Muat Ulang
        </Button>
        <Button size="sm" @click="openDialog = true">
          <Plus class="w-4 h-4 mr-1.5" />
          Buka Shift Baru
        </Button>
      </div>
    </div>

    <div v-if="errorMessage" class="p-4 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive text-sm">
      {{ errorMessage }}
    </div>

    <div class="rounded-lg border bg-card overflow-x-auto">
      <table class="w-full text-sm">
        <thead class="bg-muted/40 border-b">
          <tr class="text-left">
            <th class="p-3 font-medium">No. Shift</th>
            <th class="p-3 font-medium">Cabang & Kasir</th>
            <th class="p-3 font-medium">Waktu Buka / Tutup</th>
            <th class="p-3 font-medium text-right">Modal Awal</th>
            <th class="p-3 font-medium text-right">Expected / Aktual</th>
            <th class="p-3 font-medium text-right">Selisih</th>
            <th class="p-3 font-medium">Status</th>
            <th class="p-3 font-medium text-right">Aksi</th>
          </tr>
        </thead>
        <tbody v-if="loading">
          <tr v-for="n in 4" :key="n" class="border-b">
            <td colspan="8" class="p-4">
              <div class="h-5 bg-muted animate-pulse rounded w-full" />
            </td>
          </tr>
        </tbody>
        <tbody v-else-if="shifts.length === 0">
          <tr>
            <td colspan="8" class="p-10 text-center text-muted-foreground">
              Belum ada shift kasir yang dibuka.
            </td>
          </tr>
        </tbody>
        <tbody v-else>
          <tr v-for="shift in shifts" :key="shift.id" class="border-b hover:bg-muted/20">
            <td class="p-3 font-mono font-medium">{{ shift.shift_number }}</td>
            <td class="p-3">
              <div class="font-medium">{{ shift.branch?.name || '-' }}</div>
              <div class="text-xs text-muted-foreground">{{ shift.user?.name || '-' }}</div>
            </td>
            <td class="p-3 text-xs text-muted-foreground space-y-0.5">
              <div>Buka: {{ formatDateTime(shift.opened_at) }}</div>
              <div v-if="shift.closed_at">Tutup: {{ formatDateTime(shift.closed_at) }}</div>
            </td>
            <td class="p-3 text-right">{{ formatRupiah(shift.opening_cash) }}</td>
            <td class="p-3 text-right">
              <div v-if="shift.status === 'closed'">
                <div>Exp: {{ formatRupiah(shift.expected_cash) }}</div>
                <div class="text-xs text-muted-foreground">Akt: {{ formatRupiah(shift.actual_cash) }}</div>
              </div>
              <span v-else class="text-muted-foreground">-</span>
            </td>
            <td class="p-3 text-right font-medium">
              <span
                v-if="shift.variance !== null"
                :class="shift.variance === 0 ? 'text-emerald-600' : shift.variance > 0 ? 'text-blue-600' : 'text-destructive'"
              >
                {{ shift.variance >= 0 ? '+' : '' }}{{ formatRupiah(shift.variance) }}
              </span>
              <span v-else class="text-muted-foreground">-</span>
            </td>
            <td class="p-3">
              <Badge :variant="shift.status === 'open' ? 'default' : 'secondary'">
                {{ shift.status_label }}
              </Badge>
            </td>
            <td class="p-3 text-right">
              <div v-if="shift.status === 'open'" class="flex justify-end gap-1.5">
                <Button size="sm" variant="outline" title="Kas Masuk" @click="promptMovement(shift, 'cash_in')">
                  <ArrowDownCircle class="w-3.5 h-3.5 text-emerald-600" />
                </Button>
                <Button size="sm" variant="outline" title="Kas Keluar" @click="promptMovement(shift, 'cash_out')">
                  <ArrowUpCircle class="w-3.5 h-3.5 text-destructive" />
                </Button>
                <Button size="sm" variant="destructive" @click="promptClose(shift)">
                  <Lock class="w-3.5 h-3.5 mr-1" />
                  Tutup
                </Button>
              </div>
              <span v-else class="text-xs text-muted-foreground">Selesai</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <OpenShiftDialog
      v-model:open="openDialog"
      :branches="branches"
      :default-branch-id="branches[0]?.id ?? null"
      @opened="loadAll"
    />

    <CloseShiftDialog
      v-model:open="closeDialog"
      :shift="activeCloseShift"
      :summary="activeCloseSummary"
      @closed="loadAll"
    />

    <Dialog v-model:open="movementDialog">
      <DialogContent class="max-w-md">
        <DialogHeader>
          <DialogTitle>{{ movementType === 'cash_in' ? 'Catat Kas Masuk' : 'Catat Kas Keluar' }}</DialogTitle>
          <DialogDescription>
            Mutasi kas manual ini akan memengaruhi perhitungan kas akhir saat tutup shift.
          </DialogDescription>
        </DialogHeader>
        <form class="space-y-4" @submit.prevent="submitMovement">
          <div v-if="movementError" class="p-3 rounded bg-destructive/10 text-destructive text-sm">
            {{ movementError }}
          </div>
          <div class="space-y-1.5">
            <Label for="mov-amount">Nominal (Rp)</Label>
            <Input id="mov-amount" v-model.number="movementAmount" type="number" min="1" step="500" required />
          </div>
          <div class="space-y-1.5">
            <Label for="mov-reason">Keterangan</Label>
            <Input
              id="mov-reason"
              v-model="movementReason"
              placeholder="Contoh: Tambah uang kembalian / beli kebutuhan toko"
              required
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" @click="movementDialog = false">Batal</Button>
            <Button type="submit" :disabled="movementSubmitting">
              {{ movementSubmitting ? 'Menyimpan...' : 'Simpan Mutasi' }}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </div>
</template>
