<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { AlertCircle, Search, ShieldCheck, ShieldPlus } from '@lucide/vue'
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
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { normalizeError } from '@/lib/errors'
import { roleService } from '../services/role.service'
import type { PermissionGroup, RoleItem } from '../types/role.types'

const props = defineProps<{
  open: boolean
  editingRole: RoleItem | null
  permissionGroups: PermissionGroup[]
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  saved: [role: RoleItem]
}>()

const saving = ref(false)
const generalError = ref('')
const errors = ref<Record<string, string>>({})
const permSearch = ref('')
const slugTouched = ref(false)

const form = reactive<{
  display_name: string
  name: string
  description: string
  permissions: string[]
}>({
  display_name: '',
  name: '',
  description: '',
  permissions: [],
})

const isEdit = computed(() => props.editingRole !== null)
const isDefaultRole = computed(() => Boolean(props.editingRole?.is_default))

const allPermissionNames = computed(() =>
  props.permissionGroups.flatMap((g) => g.permissions.map((p) => p.name)),
)

const filteredGroups = computed(() => {
  const q = permSearch.value.trim().toLowerCase()
  if (!q) return props.permissionGroups

  return props.permissionGroups
    .map((group) => {
      const groupMatches =
        group.label.toLowerCase().includes(q) || group.group.toLowerCase().includes(q)
      const perms = groupMatches
        ? group.permissions
        : group.permissions.filter(
            (p) =>
              p.display_name.toLowerCase().includes(q) ||
              p.name.toLowerCase().includes(q) ||
              (p.description ?? '').toLowerCase().includes(q),
          )
      return { ...group, permissions: perms }
    })
    .filter((g) => g.permissions.length > 0)
})

const selectedSet = computed(() => new Set(form.permissions))

const canUsePosPreview = computed(() =>
  form.permissions.some((p) =>
    p === 'sales.create' || p === 'sales.void' || p === 'sales.shift.manage',
  ),
)

watch(
  () => [props.open, props.editingRole] as const,
  ([isOpen, role]) => {
    if (!isOpen) return
    generalError.value = ''
    errors.value = {}
    permSearch.value = ''

    if (role) {
      slugTouched.value = true
      form.display_name = role.display_name
      form.name = role.name
      form.description = role.description ?? ''
      form.permissions = (role.permissions ?? []).map((p) => p.name)
    } else {
      slugTouched.value = false
      form.display_name = ''
      form.name = ''
      form.description = ''
      form.permissions = []
    }
  },
  { immediate: true },
)

watch(
  () => form.display_name,
  (val) => {
    if (!isEdit.value && !slugTouched.value) {
      form.name = val
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s_-]/g, '')
        .replace(/\s+/g, '_')
        .slice(0, 60)
    }
  },
)

function sanitizeSlugInput() {
  slugTouched.value = true
  form.name = form.name
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_-]/g, '')
}

function togglePermission(name: string, checked: boolean | 'indeterminate') {
  const isChecked = checked === true
  if (isChecked && !selectedSet.value.has(name)) {
    form.permissions = [...form.permissions, name]
  } else if (!isChecked) {
    form.permissions = form.permissions.filter((p) => p !== name)
  }
}

function groupSelectedCount(group: PermissionGroup): number {
  return group.permissions.filter((p) => selectedSet.value.has(p.name)).length
}

function isGroupAllSelected(group: PermissionGroup): boolean {
  return group.permissions.length > 0 && groupSelectedCount(group) === group.permissions.length
}

function isGroupIndeterminate(group: PermissionGroup): boolean {
  const count = groupSelectedCount(group)
  return count > 0 && count < group.permissions.length
}

function toggleGroup(group: PermissionGroup, checked: boolean | 'indeterminate') {
  const names = group.permissions.map((p) => p.name)
  if (checked === true) {
    const merged = new Set([...form.permissions, ...names])
    form.permissions = Array.from(merged)
  } else {
    const removeSet = new Set(names)
    form.permissions = form.permissions.filter((p) => !removeSet.has(p))
  }
}

function selectAllPermissions() {
  form.permissions = [...allPermissionNames.value]
}

function clearAllPermissions() {
  form.permissions = []
}

async function handleSubmit() {
  generalError.value = ''
  errors.value = {}
  saving.value = true

  try {
    let saved: RoleItem
    if (isEdit.value && props.editingRole) {
      saved = await roleService.update(props.editingRole.id, {
        name: isDefaultRole.value ? undefined : form.name.trim(),
        display_name: form.display_name.trim(),
        description: form.description.trim() || null,
        permissions: form.permissions,
      })
      toast.success('Role dan hak akses berhasil diperbarui.')
    } else {
      saved = await roleService.create({
        name: form.name.trim(),
        display_name: form.display_name.trim(),
        description: form.description.trim() || null,
        permissions: form.permissions,
      })
      toast.success('Role baru berhasil dibuat.')
    }

    emit('saved', saved)
    emit('update:open', false)
  } catch (err) {
    const normalized = normalizeError(err)
    if (Object.keys(normalized.errors).length > 0) {
      errors.value = { ...normalized.errors }
      generalError.value = normalized.errors.role ?? normalized.message ?? 'Periksa kembali data yang diinput.'
    } else {
      generalError.value = normalized.message ?? 'Gagal menyimpan role.'
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
      <DialogHeader class="border-b px-6 py-4">
        <div class="flex items-center gap-2.5">
          <div class="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <ShieldCheck v-if="isEdit" class="size-5" />
            <ShieldPlus v-else class="size-5" />
          </div>
          <div>
            <DialogTitle class="text-base font-semibold">
              {{ isEdit ? 'Ubah Role & Matriks Hak Akses' : 'Tambah Role Kustom' }}
            </DialogTitle>
            <DialogDescription class="text-xs">
              Tetapkan identitas role dan pilih izin akses spesifik per modul untuk merchant ini.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <form class="flex min-h-0 flex-1 flex-col overflow-hidden" novalidate @submit.prevent="handleSubmit">
        <div class="flex-1 space-y-5 overflow-y-auto px-6 py-5">
        <Alert v-if="generalError" variant="destructive">
          <AlertCircle class="size-4" />
          <AlertTitle>Gagal Menyimpan</AlertTitle>
          <AlertDescription>{{ generalError }}</AlertDescription>
        </Alert>

        <!-- Identitas Role -->
        <div class="grid gap-4 sm:grid-cols-2">
          <Field :data-invalid="!!errors.display_name">
            <FieldLabel for="role-display-name">
              Nama Role <span class="text-destructive">*</span>
            </FieldLabel>
            <Input
              id="role-display-name"
              v-model="form.display_name"
              placeholder="Contoh: Supervisor Outlet"
              required
              :disabled="saving"
            />
            <FieldError v-if="errors.display_name">{{ errors.display_name }}</FieldError>
          </Field>

          <Field :data-invalid="!!errors.name">
            <FieldLabel for="role-name">
              Kode Role (Slug) <span class="text-destructive">*</span>
            </FieldLabel>
            <Input
              id="role-name"
              v-model="form.name"
              placeholder="Contoh: supervisor_outlet"
              required
              :disabled="saving || isDefaultRole"
              @input="sanitizeSlugInput"
            />
            <FieldError v-if="errors.name">{{ errors.name }}</FieldError>
            <p v-if="isDefaultRole" class="text-xs text-muted-foreground">
              Kode role bawaan sistem terkunci, namun nama tampilan &amp; izinnya dapat disesuaikan.
            </p>
          </Field>
        </div>

        <Field :data-invalid="!!errors.description">
          <FieldLabel for="role-desc">Deskripsi</FieldLabel>
          <Textarea
            id="role-desc"
            v-model="form.description"
            rows="2"
            placeholder="Jelaskan tanggung jawab utama role ini..."
            :disabled="saving"
          />
          <FieldError v-if="errors.description">{{ errors.description }}</FieldError>
        </Field>

        <!-- Matriks Permission -->
        <div class="space-y-3 rounded-xl border p-4">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="text-sm font-semibold">Matriks Hak Akses</h3>
              <Badge variant="secondary" class="tabular-nums text-xs">
                {{ form.permissions.length }} / {{ allPermissionNames.length }} dipilih
              </Badge>
              <Badge
                v-if="canUsePosPreview"
                variant="outline"
                class="border-emerald-200 bg-emerald-50 text-[11px] font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
              >
                Mendukung Kasir &amp; PIN POS
              </Badge>
            </div>
            <div class="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                class="h-7 text-xs"
                :disabled="saving"
                @click="selectAllPermissions"
              >
                Pilih Semua
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                class="h-7 text-xs"
                :disabled="saving"
                @click="clearAllPermissions"
              >
                Bersihkan
              </Button>
            </div>
          </div>

          <div class="relative">
            <Search class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              v-model="permSearch"
              placeholder="Cari modul atau izin (mis. sales, stok, purchase)..."
              class="pl-9"
            />
          </div>

          <div v-if="filteredGroups.length === 0" class="py-8 text-center text-xs text-muted-foreground">
            Tidak ada izin yang cocok dengan pencarian.
          </div>

          <div v-else class="space-y-3">
            <div
              v-for="group in filteredGroups"
              :key="group.group"
              class="overflow-hidden rounded-lg border"
            >
              <label
                class="flex cursor-pointer items-center justify-between gap-3 bg-muted/40 px-3.5 py-2.5 text-sm font-medium"
              >
                <div class="flex items-center gap-2.5">
                  <Checkbox
                    :model-value="
                      isGroupAllSelected(group)
                        ? true
                        : isGroupIndeterminate(group)
                          ? 'indeterminate'
                          : false
                    "
                    :disabled="saving"
                    @update:model-value="toggleGroup(group, $event)"
                  />
                  <span>{{ group.label }}</span>
                </div>
                <span class="text-xs font-normal tabular-nums text-muted-foreground">
                  {{ groupSelectedCount(group) }} / {{ group.permissions.length }}
                </span>
              </label>

              <div class="grid gap-2 p-3 sm:grid-cols-2">
                <label
                  v-for="perm in group.permissions"
                  :key="perm.id"
                  class="flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2 text-sm transition-colors hover:bg-muted/40"
                  :class="selectedSet.has(perm.name) ? 'border-primary/40 bg-primary/5' : 'border-transparent'"
                >
                  <Checkbox
                    :model-value="selectedSet.has(perm.name)"
                    :disabled="saving"
                    class="mt-0.5"
                    @update:model-value="togglePermission(perm.name, $event)"
                  />
                  <div class="min-w-0 flex-1">
                    <p class="truncate font-medium leading-tight">{{ perm.display_name }}</p>
                    <p class="truncate text-[11px] text-muted-foreground">{{ perm.name }}</p>
                  </div>
                </label>
              </div>
            </div>
          </div>
        </div>
        </div>

        <div class="flex items-center justify-end gap-2 border-t bg-muted/20 px-6 py-3.5">
          <Button type="button" variant="outline" :disabled="saving" @click="emit('update:open', false)">
            Batal
          </Button>
          <Button type="submit" :disabled="saving">
            <Spinner v-if="saving" class="mr-2 size-4" />
            {{ isEdit ? 'Simpan Perubahan' : 'Buat Role' }}
          </Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
</template>
