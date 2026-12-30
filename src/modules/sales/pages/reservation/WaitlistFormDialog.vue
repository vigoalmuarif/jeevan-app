<script setup lang="ts">
import { ref, watch } from 'vue'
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
import Spinner from '@/components/ui/spinner/Spinner.vue'
import { reservationService } from '../../services/reservation.service'
import { extractApiError } from '../../utils/format'

const props = defineProps<{
  open: boolean
  branchId: number | null
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'saved'): void
}>()

const submitting = ref(false)
const guestName = ref('')
const guestPhone = ref('')
const guestCount = ref(2)
const estimatedWaitMinutes = ref<number | undefined>(15)
const notes = ref('')

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return
    guestName.value = ''
    guestPhone.value = ''
    guestCount.value = 2
    estimatedWaitMinutes.value = 15
    notes.value = ''
  },
)

async function handleSubmit() {
  if (!props.branchId) {
    toast.warning('Pilih cabang terlebih dahulu.')
    return
  }
  if (!guestName.value.trim()) {
    toast.warning('Nama tamu wajib diisi.')
    return
  }

  submitting.value = true
  try {
    const res = await reservationService.createWaitlist({
      branch_id: props.branchId,
      guest_name: guestName.value.trim(),
      guest_phone: guestPhone.value.trim() || null,
      guest_count: Math.max(1, Number(guestCount.value) || 1),
      estimated_wait_minutes: estimatedWaitMinutes.value ? Number(estimatedWaitMinutes.value) : null,
      notes: notes.value.trim() || null,
    })
    toast.success(`${res.message} (${res.data.queue_number})`)
    emit('update:open', false)
    emit('saved')
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal menambahkan tamu ke waiting list.'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-[440px] max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden">
      <DialogHeader class="px-6 py-4 border-b shrink-0">
        <DialogTitle>Tambah ke Waiting List</DialogTitle>
        <DialogDescription>
          Catat tamu walk-in yang menunggu meja kosong. Nomor antrian dibuat otomatis.
        </DialogDescription>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto px-6 py-4 space-y-4">
        <div class="space-y-1.5">
          <Label for="wl-guest-name">Nama Tamu *</Label>
          <Input id="wl-guest-name" v-model="guestName" placeholder="Contoh: Ibu Rina" />
        </div>

        <div class="grid gap-3 sm:grid-cols-2">
          <div class="space-y-1.5">
            <Label for="wl-guest-phone">No. HP / WhatsApp</Label>
            <Input id="wl-guest-phone" v-model="guestPhone" placeholder="0812xxxxxxxx" />
          </div>
          <div class="space-y-1.5">
            <Label for="wl-guest-count">Jumlah Tamu (Pax) *</Label>
            <Input id="wl-guest-count" v-model.number="guestCount" type="number" min="1" max="200" />
          </div>
        </div>

        <div class="space-y-1.5">
          <Label for="wl-wait-min">Estimasi Tunggu (Menit)</Label>
          <Input id="wl-wait-min" v-model.number="estimatedWaitMinutes" type="number" min="1" max="360" />
        </div>

        <div class="space-y-1.5">
          <Label for="wl-notes">Catatan</Label>
          <Textarea id="wl-notes" v-model="notes" rows="2" placeholder="Preferensi area indoor/outdoor, dsb." />
        </div>
      </div>

      <DialogFooter class="mx-0 mb-0 px-6 py-4 border-t shrink-0 bg-muted/40">
        <Button variant="outline" :disabled="submitting" @click="emit('update:open', false)">
          Batal
        </Button>
        <Button :disabled="submitting" @click="handleSubmit">
          <Spinner v-if="submitting" class="mr-2 size-4" />
          Tambah Antrian
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
