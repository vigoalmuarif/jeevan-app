<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { AlertCircle, Building2, ShieldCheck, UserPlus, UserRoundPen, Warehouse } from '@lucide/vue'
import { toast } from 'vue-sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { normalizeError } from '@/lib/errors'
import type { BranchCombobox } from '@/core/types/branch.types'
import type { WarehouseOption } from '@/core/types/warehouse.types'
import { staffService } from '../services/staff.service'
import type { StaffItem, StaffRoleOption } from '../types/staff.types'

const open = defineModel<boolean>('open', { default: false })

const props = defineProps<{
  editingStaff: StaffItem | null
  roleOptions: StaffRoleOption[]
  branches: BranchCombobox[]
  warehouses: WarehouseOption[]
}>()

const emit = defineEmits<{
  saved: [staff: StaffItem]
}>()

const saving = ref(false)
const generalError = ref('')
const errors = ref<Record<string, string>>({})
const scrollBodyRef = ref<HTMLElement | null>(null)

const form = reactive<{
  name: string
  username: string
  email: string
  phone: string
  password: string
  password_confirmation: string
  role: string
  is_active: boolean
  is_all_branches: boolean
  branch_ids: number[]
  warehouse_ids: number[]
}>({
  name: '',
  username: '',
  email: '',
  phone: '',
  password: '',
  password_confirmation: '',
  role: 'kasir',
  is_active: true,
  is_all_branches: false,
  branch_ids: [],
  warehouse_ids: [],
})

const isEdit = computed(() => props.editingStaff !== null)

const selectedRoleOption = computed(() =>
  props.roleOptions.find((r) => r.name === form.role) ?? null,
)

const physicalWarehouses = computed(() => {
  const list = Array.isArray(props.warehouses)
    ? props.warehouses
    : Object.values((props.warehouses ?? {}) as Record<string, WarehouseOption>)
  return list.filter((w) => !w.is_system_outlet)
})

watch(
  () => [open.value, props.editingStaff] as const,
  ([isOpen, staff]) => {
    if (!isOpen) return
    generalError.value = ''
    errors.value = {}

    if (staff) {
      form.name = staff.name ?? ''
      form.username = staff.username ?? ''
      form.email = staff.email ?? ''
      form.phone = staff.phone ?? ''
      form.password = ''
      form.password_confirmation = ''
      form.role = staff.role?.name ?? props.roleOptions[0]?.name ?? 'kasir'
      form.is_active = Boolean(staff.is_active)
      form.is_all_branches = Boolean(staff.is_all_branches)
      form.branch_ids = (staff.branches ?? []).map((b) => Number(b.id))
      form.warehouse_ids = (staff.warehouses ?? []).map((w) => Number(w.id))
    } else {
      const defaultRole =
        props.roleOptions.find((r) => r.name === 'kasir')?.name ??
        props.roleOptions[0]?.name ??
        'kasir'
      form.name = ''
      form.username = ''
      form.email = ''
      form.phone = ''
      form.password = ''
      form.password_confirmation = ''
      form.role = defaultRole
      form.is_active = true
      form.is_all_branches = false
      form.branch_ids = props.branches.length === 1 ? [props.branches[0]!.id] : []
      form.warehouse_ids = []
    }
  },
  { immediate: true },
)

function toggleBranch(id: number, checked: boolean | 'indeterminate') {
  const isChecked = checked === true
  if (isChecked && !form.branch_ids.includes(id)) {
    form.branch_ids = [...form.branch_ids, id]
  } else if (!isChecked) {
    form.branch_ids = form.branch_ids.filter((item) => item !== id)
  }
}

function toggleWarehouse(id: number, checked: boolean | 'indeterminate') {
  const isChecked = checked === true
  if (isChecked && !form.warehouse_ids.includes(id)) {
    form.warehouse_ids = [...form.warehouse_ids, id]
  } else if (!isChecked) {
    form.warehouse_ids = form.warehouse_ids.filter((item) => item !== id)
  }
}

function normalizeUsernameInput() {
  form.username = (form.username ?? '')
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_-]/g, '')
}

function closeDialog() {
  open.value = false
}

function scrollToTop() {
  scrollBodyRef.value?.scrollTo({ top: 0, behavior: 'smooth' })
}

async function handleSubmit() {
  generalError.value = ''
  errors.value = {}
  normalizeUsernameInput()

  const localErrors: Record<string, string> = {}
  if (!form.name.trim()) {
    localErrors.name = 'Nama lengkap wajib diisi.'
  }
  if (!form.username.trim()) {
    localErrors.username = 'Username wajib diisi.'
  }
  if (!form.email.trim()) {
    localErrors.email = 'Email wajib diisi.'
  }
  if (!isEdit.value) {
    if (!form.password || form.password.length < 8) {
      localErrors.password = 'Password wajib diisi minimal 8 karakter.'
    }
    if (form.password !== form.password_confirmation) {
      localErrors.password_confirmation = 'Konfirmasi password tidak cocok.'
    }
  }
  if (!form.role) {
    localErrors.role = 'Role wajib dipilih.'
  }
  if (!form.is_all_branches && form.branch_ids.length === 0 && form.warehouse_ids.length === 0) {
    localErrors.branch_ids = 'Pilih minimal 1 cabang atau gudang, atau aktifkan Akses Semua Lokasi.'
  }

  if (Object.keys(localErrors).length > 0) {
    errors.value = localErrors
    generalError.value = Object.values(localErrors)[0] ?? 'Periksa kembali data yang diinput.'
    scrollToTop()
    return
  }

  saving.value = true
  try {
    let saved: StaffItem
    if (isEdit.value && props.editingStaff) {
      saved = await staffService.update(props.editingStaff.id, {
        name: form.name.trim(),
        username: form.username.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        role: form.role,
        is_active: form.is_active,
        is_all_branches: form.is_all_branches,
        branch_ids: form.is_all_branches ? [] : form.branch_ids,
        warehouse_ids: form.is_all_branches ? [] : form.warehouse_ids,
      })
      toast.success('Data staf berhasil diperbarui.')
    } else {
      saved = await staffService.create({
        name: form.name.trim(),
        username: form.username.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        password: form.password,
        password_confirmation: form.password_confirmation,
        role: form.role,
        is_active: form.is_active,
        is_all_branches: form.is_all_branches,
        branch_ids: form.is_all_branches ? [] : form.branch_ids,
        warehouse_ids: form.is_all_branches ? [] : form.warehouse_ids,
      })
      toast.success('Staf baru berhasil ditambahkan.')
    }

    emit('saved', saved)
    closeDialog()
  } catch (err) {
    const normalized = normalizeError(err)
    if (Object.keys(normalized.errors).length > 0) {
      errors.value = { ...normalized.errors }
      generalError.value = normalized.errors.user ?? normalized.message ?? 'Periksa kembali data yang diinput.'
    } else {
      generalError.value = normalized.message ?? 'Gagal menyimpan data staf.'
    }
    scrollToTop()
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
      <DialogHeader class="border-b px-6 py-4">
        <div class="flex items-center gap-2.5">
          <div class="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <UserRoundPen v-if="isEdit" class="size-5" />
            <UserPlus v-else class="size-5" />
          </div>
          <div>
            <DialogTitle class="text-base font-semibold">
              {{ isEdit ? 'Edit Data Staf' : 'Tambah Staf Baru' }}
            </DialogTitle>
            <DialogDescription class="text-xs">
              Atur identitas akun, peran akses, dan cakupan cabang/gudang staf.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <form class="flex min-h-0 flex-1 flex-col overflow-hidden" novalidate @submit.prevent="handleSubmit">
        <div ref="scrollBodyRef" class="flex-1 space-y-5 overflow-y-auto px-6 py-5">
        <Alert v-if="generalError" variant="destructive">
          <AlertCircle class="size-4" />
          <AlertTitle>Gagal Menyimpan</AlertTitle>
          <AlertDescription>{{ generalError }}</AlertDescription>
        </Alert>

        <!-- Identitas Akun -->
        <div class="grid gap-4 sm:grid-cols-2">
          <Field :data-invalid="!!errors.name">
            <FieldLabel for="staff-name">Nama Lengkap <span class="text-destructive">*</span></FieldLabel>
            <Input
              id="staff-name"
              v-model="form.name"
              placeholder="Contoh: Ani Lestari"
              required
              :disabled="saving"
            />
            <FieldError v-if="errors.name">{{ errors.name }}</FieldError>
          </Field>

          <Field :data-invalid="!!errors.username">
            <FieldLabel for="staff-username">Username <span class="text-destructive">*</span></FieldLabel>
            <Input
              id="staff-username"
              v-model="form.username"
              placeholder="Contoh: ani_kasir"
              :disabled="saving"
              @input="normalizeUsernameInput"
            />
            <FieldError v-if="errors.username">{{ errors.username }}</FieldError>
          </Field>

          <Field :data-invalid="!!errors.email">
            <FieldLabel for="staff-email">Email <span class="text-destructive">*</span></FieldLabel>
            <Input
              id="staff-email"
              v-model="form.email"
              type="email"
              placeholder="ani@toko.id"
              required
              :disabled="saving"
            />
            <FieldError v-if="errors.email">{{ errors.email }}</FieldError>
          </Field>

          <Field :data-invalid="!!errors.phone">
            <FieldLabel for="staff-phone">No. Telepon / WhatsApp</FieldLabel>
            <Input
              id="staff-phone"
              v-model="form.phone"
              placeholder="0812xxxxxxxx"
              :disabled="saving"
            />
            <FieldError v-if="errors.phone">{{ errors.phone }}</FieldError>
          </Field>
        </div>

        <!-- Password (hanya saat tambah staf baru) -->
        <div v-if="!isEdit" class="grid gap-4 rounded-lg border bg-muted/30 p-4 sm:grid-cols-2">
          <Field :data-invalid="!!errors.password">
            <FieldLabel for="staff-password">Password <span class="text-destructive">*</span></FieldLabel>
            <Input
              id="staff-password"
              v-model="form.password"
              type="password"
              placeholder="Minimal 8 karakter"
              required
              :disabled="saving"
            />
            <FieldError v-if="errors.password">{{ errors.password }}</FieldError>
          </Field>

          <Field :data-invalid="!!errors.password_confirmation">
            <FieldLabel for="staff-password-confirm">Konfirmasi Password <span class="text-destructive">*</span></FieldLabel>
            <Input
              id="staff-password-confirm"
              v-model="form.password_confirmation"
              type="password"
              placeholder="Ulangi password"
              required
              :disabled="saving"
            />
            <FieldError v-if="errors.password_confirmation">{{ errors.password_confirmation }}</FieldError>
          </Field>
        </div>

        <!-- Peran & Status -->
        <div class="grid gap-4 sm:grid-cols-2">
          <Field :data-invalid="!!errors.role">
            <FieldLabel for="staff-role">Role / Peran <span class="text-destructive">*</span></FieldLabel>
            <Select v-model="form.role" :disabled="saving">
              <SelectTrigger id="staff-role">
                <SelectValue placeholder="Pilih role staf" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="role in roleOptions"
                  :key="role.id"
                  :value="role.name"
                >
                  <div class="flex items-center gap-2">
                    <span>{{ role.display_name }}</span>
                    <span
                      v-if="role.can_use_pos"
                      class="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400"
                    >
                      POS
                    </span>
                  </div>
                </SelectItem>
              </SelectContent>
            </Select>
            <FieldError v-if="errors.role">{{ errors.role }}</FieldError>
            <p v-if="selectedRoleOption" class="mt-1 text-xs text-muted-foreground">
              {{ selectedRoleOption.description || (selectedRoleOption.can_use_pos ? 'Dapat bertransaksi di POS & menggunakan PIN POS.' : 'Role backoffice/gudang (tidak memiliki akses PIN & transaksi POS).') }}
            </p>
          </Field>

          <div class="flex flex-col justify-between rounded-lg border p-3.5">
            <div class="flex items-center justify-between gap-3">
              <div>
                <p class="text-sm font-medium">Status Akun Aktif</p>
                <p class="text-xs text-muted-foreground">
                  Staf nonaktif tidak dapat login ke sistem.
                </p>
              </div>
              <Switch v-model="form.is_active" :disabled="saving" />
            </div>
            <div v-if="selectedRoleOption" class="mt-2.5 flex items-center gap-1.5 text-xs">
              <ShieldCheck class="size-3.5 text-muted-foreground" />
              <Badge v-if="selectedRoleOption.can_use_pos" variant="secondary" class="text-[11px] font-normal">
                Mendukung PIN & Transaksi POS
              </Badge>
              <Badge v-else variant="outline" class="text-[11px] font-normal text-muted-foreground">
                Non-POS (Tanpa PIN POS)
              </Badge>
            </div>
          </div>
        </div>

        <!-- Cakupan Akses Lokasi -->
        <div class="space-y-3 rounded-lg border p-4">
          <div class="flex items-center justify-between gap-3">
            <div>
              <p class="text-sm font-medium">Akses Semua Cabang & Gudang</p>
              <p class="text-xs text-muted-foreground">
                Aktifkan untuk Owner/Manajer agar dapat mengakses seluruh lokasi merchant.
              </p>
            </div>
            <Switch v-model="form.is_all_branches" :disabled="saving" />
          </div>

          <div v-if="!form.is_all_branches" class="space-y-4 border-t pt-4">
            <FieldError v-if="errors.branch_ids">{{ errors.branch_ids }}</FieldError>
            <FieldError v-if="errors.warehouse_ids">{{ errors.warehouse_ids }}</FieldError>

            <!-- Daftar Cabang -->
            <div class="space-y-2">
              <div class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <Building2 class="size-3.5" />
                <span>Cabang / Outlet ({{ form.branch_ids.length }} dipilih)</span>
              </div>
              <div v-if="branches.length === 0" class="text-xs text-muted-foreground">
                Belum ada cabang terdaftar.
              </div>
              <div v-else class="grid gap-2 sm:grid-cols-2">
                <label
                  v-for="branch in branches"
                  :key="branch.id"
                  class="flex cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 text-sm transition-colors hover:bg-muted/50"
                  :class="form.branch_ids.includes(branch.id) ? 'border-primary/50 bg-primary/5' : ''"
                >
                  <Checkbox
                    :model-value="form.branch_ids.includes(branch.id)"
                    :disabled="saving"
                    @update:model-value="toggleBranch(branch.id, $event)"
                  />
                  <div class="min-w-0 flex-1">
                    <p class="truncate font-medium leading-tight">{{ branch.name }}</p>
                    <p v-if="branch.code" class="text-xs text-muted-foreground">{{ branch.code }}</p>
                  </div>
                </label>
              </div>
            </div>

            <!-- Daftar Gudang Fisik -->
            <div v-if="physicalWarehouses.length > 0" class="space-y-2">
              <div class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <Warehouse class="size-3.5" />
                <span>Gudang Langsung ({{ form.warehouse_ids.length }} dipilih)</span>
              </div>
              <div class="grid gap-2 sm:grid-cols-2">
                <label
                  v-for="wh in physicalWarehouses"
                  :key="wh.id"
                  class="flex cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 text-sm transition-colors hover:bg-muted/50"
                  :class="form.warehouse_ids.includes(wh.id) ? 'border-primary/50 bg-primary/5' : ''"
                >
                  <Checkbox
                    :model-value="form.warehouse_ids.includes(wh.id)"
                    :disabled="saving"
                    @update:model-value="toggleWarehouse(wh.id, $event)"
                  />
                  <div class="min-w-0 flex-1">
                    <p class="truncate font-medium leading-tight">{{ wh.name }}</p>
                    <p v-if="wh.code" class="text-xs text-muted-foreground">{{ wh.code }}</p>
                  </div>
                </label>
              </div>
            </div>
          </div>
        </div>
        </div>

        <div class="flex items-center justify-end gap-2 border-t bg-muted/20 px-6 py-3.5">
          <Button type="button" variant="outline" :disabled="saving" @click="closeDialog">
            Batal
          </Button>
          <Button type="submit" :disabled="saving">
            <Spinner v-if="saving" class="mr-2 size-4" />
            {{ isEdit ? 'Simpan Perubahan' : 'Tambah Staf' }}
          </Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
</template>
