<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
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
import Spinner from '@/components/ui/spinner/Spinner.vue'
import { reservationService } from '../../services/reservation.service'
import type { DiningTable } from '../../types/sales.types'
import type { ReservationDepositStatus, TableReservation } from '../../types/reservation.types'
import { extractApiError } from '../../utils/format'

const props = defineProps<{
  open: boolean
  branchId: number | null
  tables: DiningTable[]
  defaultDate: string
  editing?: TableReservation | null
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'saved'): void
}>()

const submitting = ref(false)
const guestName = ref('')
const guestPhone = ref('')
const guestCount = ref(2)
const reservedDate = ref('')
const reservedTime = ref('19:00')
const durationMinutes = ref(90)
const selectedTableId = ref<string>('none')
const status = ref<'pending' | 'confirmed'>('confirmed')
const depositAmount = ref(0)
const depositStatus = ref<ReservationDepositStatus>('none')
const notes = ref('')

const isEditing = computed(() => Boolean(props.editing))

const activeTables = computed(() => props.tables.filter((t) => t.is_active))

function toLocalDateAndTime(iso: string): { date: string; time: string } {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) {
    return { date: props.defaultDate, time: '19:00' }
  }
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return { date: `${y}-${m}-${day}`, time: `${hh}:${mm}` }
}

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return
    if (props.editing) {
      const dt = toLocalDateAndTime(props.editing.reserved_at)
      guestName.value = props.editing.guest_name
      guestPhone.value = props.editing.guest_phone ?? ''
      guestCount.value = props.editing.guest_count
      reservedDate.value = dt.date
      reservedTime.value = dt.time
      durationMinutes.value = props.editing.duration_minutes
      selectedTableId.value = props.editing.dining_table_id
        ? String(props.editing.dining_table_id)
        : 'none'
      status.value = props.editing.status === 'pending' ? 'pending' : 'confirmed'
      depositAmount.value = props.editing.deposit_amount
      depositStatus.value = props.editing.deposit_status
      notes.value = props.editing.notes ?? ''
    } else {
      guestName.value = ''
      guestPhone.value = ''
      guestCount.value = 2
      reservedDate.value = props.defaultDate
      reservedTime.value = '19:00'
      durationMinutes.value = 90
      selectedTableId.value = 'none'
      status.value = 'confirmed'
      depositAmount.value = 0
      depositStatus.value = 'none'
      notes.value = ''
    }
  },
)

watch(depositAmount, (val) => {
  if (Number(val) > 0 && depositStatus.value === 'none') {
    depositStatus.value = 'unpaid'
  } else if (Number(val) <= 0) {
    depositStatus.value = 'none'
  }
})

async function handleSubmit() {
  if (!props.branchId) {
    toast.warning('Pilih cabang terlebih dahulu.')
    return
  }
  if (!guestName.value.trim()) {
    toast.warning('Nama tamu wajib diisi.')
    return
  }
  if (!reservedDate.value || !reservedTime.value) {
    toast.warning('Tanggal dan jam kedatangan wajib diisi.')
    return
  }

  submitting.value = true
  try {
    const payload = {
      branch_id: props.branchId,
      dining_table_id: selectedTableId.value === 'none' ? null : Number(selectedTableId.value),
      guest_name: guestName.value.trim(),
      guest_phone: guestPhone.value.trim() || null,
      guest_count: Math.max(1, Number(guestCount.value) || 1),
      reserved_at: `${reservedDate.value} ${reservedTime.value}:00`,
      duration_minutes: Math.max(15, Number(durationMinutes.value) || 90),
      status: status.value,
      deposit_amount: Math.max(0, Number(depositAmount.value) || 0),
      deposit_status: Number(depositAmount.value) > 0 ? depositStatus.value : 'none',
      notes: notes.value.trim() || null,
    }

    if (props.editing) {
      const res = await reservationService.updateReservation(props.editing.id, payload)
      toast.success(res.message)
    } else {
      const res = await reservationService.createReservation(payload)
      toast.success(res.message)
    }

    emit('update:open', false)
    emit('saved')
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal menyimpan reservasi meja.'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-[540px] max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden">
      <DialogHeader class="px-6 py-4 border-b shrink-0">
        <DialogTitle>{{ isEditing ? 'Ubah Reservasi Meja' : 'Buat Reservasi Meja' }}</DialogTitle>
        <DialogDescription>
          Sistem otomatis mendeteksi bentrok jadwal apabila meja sudah dipilih.
        </DialogDescription>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto px-6 py-4 space-y-4">
        <div class="grid gap-3.5 sm:grid-cols-2">
          <div class="min-w-0 space-y-1.5">
            <Label for="rsv-guest-name">Nama Tamu *</Label>
            <Input id="rsv-guest-name" v-model="guestName" class="w-full" placeholder="Contoh: Budi Santoso" />
          </div>
          <div class="min-w-0 space-y-1.5">
            <Label for="rsv-guest-phone">No. HP / WhatsApp</Label>
            <Input id="rsv-guest-phone" v-model="guestPhone" class="w-full" placeholder="0812xxxxxxxx" />
          </div>
        </div>

        <div class="grid gap-3.5 sm:grid-cols-3">
          <div class="min-w-0 space-y-1.5">
            <Label for="rsv-date">Tanggal *</Label>
            <Input id="rsv-date" v-model="reservedDate" type="date" class="w-full tabular-nums" />
          </div>
          <div class="min-w-0 space-y-1.5">
            <Label for="rsv-time">Jam Kedatangan *</Label>
            <Input id="rsv-time" v-model="reservedTime" type="time" class="w-full tabular-nums" />
          </div>
          <div class="min-w-0 space-y-1.5">
            <Label for="rsv-pax">Jumlah Tamu (Pax) *</Label>
            <Input id="rsv-pax" v-model.number="guestCount" type="number" min="1" max="200" class="w-full tabular-nums" />
          </div>
        </div>

        <div class="grid gap-3.5 sm:grid-cols-2">
          <div class="min-w-0 space-y-1.5">
            <Label>Pilih Meja (Opsional)</Label>
            <Select v-model="selectedTableId">
              <SelectTrigger class="w-full">
                <SelectValue placeholder="Tentukan saat check-in" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Belum ditentukan (assign nanti)</SelectItem>
                <SelectItem v-for="t in activeTables" :key="t.id" :value="String(t.id)">
                  {{ t.code }} — {{ t.name }} ({{ t.capacity }} pax{{ t.area_name ? ` · ${t.area_name}` : '' }})
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div class="min-w-0 space-y-1.5">
            <Label>Estimasi Durasi</Label>
            <Select
              :model-value="String(durationMinutes)"
              @update:model-value="(v) => (durationMinutes = Number(v))"
            >
              <SelectTrigger class="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="60">60 Menit (1 Jam)</SelectItem>
                <SelectItem value="90">90 Menit (1.5 Jam)</SelectItem>
                <SelectItem value="120">120 Menit (2 Jam)</SelectItem>
                <SelectItem value="180">180 Menit (3 Jam)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div class="grid gap-3.5" :class="isEditing ? 'sm:grid-cols-2' : 'sm:grid-cols-3'">
          <div v-if="!isEditing" class="min-w-0 space-y-1.5">
            <Label>Status Awal</Label>
            <Select v-model="status">
              <SelectTrigger class="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="confirmed">Terkonfirmasi</SelectItem>
                <SelectItem value="pending">Menunggu Konfirmasi</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div class="min-w-0 space-y-1.5">
            <Label for="rsv-deposit">DP / Deposit (Rp)</Label>
            <Input
              id="rsv-deposit"
              v-model.number="depositAmount"
              type="number"
              min="0"
              step="10000"
              class="w-full tabular-nums"
            />
          </div>
          <div class="min-w-0 space-y-1.5">
            <Label>Status DP</Label>
            <Select v-model="depositStatus" :disabled="depositAmount <= 0">
              <SelectTrigger class="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Tanpa DP</SelectItem>
                <SelectItem value="unpaid">Belum Dibayar</SelectItem>
                <SelectItem value="paid">Sudah Dibayar</SelectItem>
                <SelectItem value="refunded">Dikembalikan</SelectItem>
                <SelectItem value="forfeited">Hangus</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div class="space-y-1.5">
          <Label for="rsv-notes">Catatan Khusus</Label>
          <Textarea
            id="rsv-notes"
            v-model="notes"
            rows="2"
            class="w-full"
            placeholder="Contoh: Ulang tahun, minta kursi bayi, area bebas asap rokok..."
          />
        </div>
      </div>

      <DialogFooter class="mx-0 mb-0 px-6 py-4 border-t shrink-0 bg-muted/40">
        <Button variant="outline" :disabled="submitting" @click="emit('update:open', false)">
          Batal
        </Button>
        <Button :disabled="submitting" @click="handleSubmit">
          <Spinner v-if="submitting" class="mr-2 size-4" />
          {{ isEditing ? 'Simpan Perubahan' : 'Buat Reservasi' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
