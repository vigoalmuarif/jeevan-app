<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Alert02Icon, ComputerIcon } from '@hugeicons/core-free-icons'
import { toast } from 'vue-sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { normalizeError } from '@/lib/errors'
import { posDeviceService } from '../../services/pos-device.service'
import type {
  PosDeviceActivateResponse,
  PosDeviceItem,
  PosDevicePairingResponse,
} from '../../types/pos-device.types'
import type { PosBranchOption } from '../../types/sales.types'

const props = defineProps<{
  open: boolean
  editingDevice: PosDeviceItem | null
  branches: PosBranchOption[]
  suggestedNumber: number
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  created: [payload: PosDevicePairingResponse]
  quickRegistered: [payload: PosDeviceActivateResponse]
  updated: [device: PosDeviceItem]
}>()

const branchId = ref<string>('')
const name = ref('')
const code = ref('')
const notes = ref('')
const bindThisBrowser = ref(false)
const saving = ref(false)
const errors = ref<Record<string, string>>({})
const generalError = ref('')

const isEditing = computed(() => props.editingDevice !== null)

watch(
  () => [props.open, props.editingDevice] as const,
  ([isOpen, dev]) => {
    if (!isOpen) return
    errors.value = {}
    generalError.value = ''
    bindThisBrowser.value = false

    if (dev) {
      branchId.value = String(dev.branch_id)
      name.value = dev.name
      code.value = dev.code
      notes.value = dev.notes ?? ''
    } else {
      branchId.value = props.branches[0] ? String(props.branches[0].id) : ''
      name.value = `Kasir ${props.suggestedNumber}`
      code.value = ''
      notes.value = ''
    }
  },
  { immediate: true },
)

async function handleSubmit() {
  errors.value = {}
  generalError.value = ''

  if (!branchId.value) {
    errors.value.branch_id = 'Cabang wajib dipilih.'
    return
  }
  if (name.value.trim().length < 2) {
    errors.value.name = 'Nama perangkat kasir minimal 2 karakter.'
    return
  }

  saving.value = true
  try {
    if (isEditing.value && props.editingDevice) {
      const updated = await posDeviceService.update(props.editingDevice.id, {
        branch_id: Number(branchId.value),
        name: name.value.trim(),
        notes: notes.value.trim() || null,
      })
      toast.success('Data perangkat kasir berhasil diperbarui.')
      emit('updated', updated)
      emit('update:open', false)
    } else if (bindThisBrowser.value) {
      const result = await posDeviceService.quickRegister({
        branch_id: Number(branchId.value),
        name: name.value.trim(),
        code: code.value.trim() || null,
        notes: notes.value.trim() || null,
      })
      toast.success(`Browser ini berhasil didaftarkan sebagai ${result.device.name} (${result.device.code}).`)
      emit('quickRegistered', result)
      emit('update:open', false)
    } else {
      const result = await posDeviceService.create({
        branch_id: Number(branchId.value),
        name: name.value.trim(),
        code: code.value.trim() || null,
        notes: notes.value.trim() || null,
      })
      toast.success(`Slot ${result.device.name} berhasil dibuat.`)
      emit('created', result)
      emit('update:open', false)
    }
  } catch (err) {
    const normalized = normalizeError(err)
    if (normalized.status === 422 && Object.keys(normalized.errors).length > 0) {
      errors.value = normalized.errors
      generalError.value = normalized.errors.device || ''
    } else {
      generalError.value = normalized.message
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-lg">
      <DialogHeader class="pr-8">
        <DialogTitle class="flex items-center gap-2">
          <HugeiconsIcon :icon="ComputerIcon" class="size-5 text-primary" aria-hidden="true" />
          {{ isEditing ? 'Ubah Perangkat Kasir' : 'Tambah Perangkat Kasir' }}
        </DialogTitle>
        <DialogDescription>
          {{
            isEditing
              ? 'Perbarui nama, cabang, atau catatan terminal kasir ini.'
              : 'Buat slot terminal kasir baru (mis. Kasir 1, Kasir 2) lalu aktifkan pada perangkat fisik tujuan.'
          }}
        </DialogDescription>
      </DialogHeader>

      <Alert v-if="generalError" variant="destructive">
        <HugeiconsIcon :icon="Alert02Icon" class="size-4" aria-hidden="true" />
        <AlertTitle class="text-xs font-semibold">Tidak Dapat Menyimpan</AlertTitle>
        <AlertDescription class="text-xs">{{ generalError }}</AlertDescription>
      </Alert>

      <form class="flex flex-col gap-4 py-1" @submit.prevent="handleSubmit">
        <FieldGroup>
          <Field :data-invalid="!!errors.branch_id">
            <FieldLabel for="pos-device-branch">Cabang / Outlet</FieldLabel>
            <Select v-model="branchId" :disabled="saving">
              <SelectTrigger id="pos-device-branch" :aria-invalid="!!errors.branch_id">
                <SelectValue placeholder="Pilih cabang" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem v-for="b in branches" :key="b.id" :value="String(b.id)">
                    {{ b.name }}
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
            <FieldDescription>
              Terminal kasir hanya dapat memproses transaksi untuk cabang ini.
            </FieldDescription>
            <FieldError v-if="errors.branch_id">{{ errors.branch_id }}</FieldError>
          </Field>

          <Field :data-invalid="!!errors.name">
            <FieldLabel for="pos-device-name">Nama Perangkat</FieldLabel>
            <Input
              id="pos-device-name"
              v-model="name"
              type="text"
              placeholder="Contoh: Kasir 1"
              :disabled="saving"
              :aria-invalid="!!errors.name"
            />
            <FieldError v-if="errors.name">{{ errors.name }}</FieldError>
          </Field>

          <Field v-if="!isEditing" :data-invalid="!!errors.code">
            <FieldLabel for="pos-device-code">Kode Perangkat (Opsional)</FieldLabel>
            <Input
              id="pos-device-code"
              v-model="code"
              type="text"
              placeholder="Otomatis: POS-01, POS-02, ..."
              class="uppercase tabular-nums"
              :disabled="saving"
              :aria-invalid="!!errors.code"
            />
            <FieldDescription>Biarkan kosong agar kode dibuat otomatis berurutan.</FieldDescription>
            <FieldError v-if="errors.code">{{ errors.code }}</FieldError>
          </Field>

          <Field :data-invalid="!!errors.notes">
            <FieldLabel for="pos-device-notes">Catatan Lokasi / Perangkat (Opsional)</FieldLabel>
            <Textarea
              id="pos-device-notes"
              v-model="notes"
              rows="2"
              placeholder="Contoh: Tablet meja depan dekat mesin espresso"
              :disabled="saving"
              :aria-invalid="!!errors.notes"
            />
            <FieldError v-if="errors.notes">{{ errors.notes }}</FieldError>
          </Field>

          <div
            v-if="!isEditing"
            class="flex items-center justify-between gap-3 rounded-lg border bg-muted/30 p-3.5"
          >
            <div class="flex flex-col gap-0.5">
              <span class="text-xs font-medium text-foreground">Langsung aktifkan pada browser ini</span>
              <span class="text-[11px] text-muted-foreground">
                Aktifkan bila Anda sedang membuka halaman ini langsung dari komputer/tablet kasir tujuan.
              </span>
            </div>
            <Switch v-model="bindThisBrowser" :disabled="saving" />
          </div>
        </FieldGroup>

        <DialogFooter>
          <Button type="button" variant="outline" :disabled="saving" @click="emit('update:open', false)">
            Batal
          </Button>
          <Button type="submit" :disabled="saving">
            <Spinner v-if="saving" data-icon="inline-start" />
            {{
              isEditing
                ? 'Simpan Perubahan'
                : bindThisBrowser
                  ? 'Buat & Aktifkan Sekarang'
                  : 'Buat & Terbitkan Kode Aktivasi'
            }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
