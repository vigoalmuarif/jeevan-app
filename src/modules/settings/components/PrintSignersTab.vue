<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { toast } from 'vue-sonner'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  Delete02Icon,
  FloppyDiskIcon,
  Upload01Icon,
  UserCheck01Icon,
  WarehouseIcon,
} from '@hugeicons/core-free-icons'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { resolvePrintAssetUrl } from '@/core/printing/html-renderer'
import { printTemplateService } from '../services/print-template.service'
import type {
  LocationSignerItem,
  PrintScopeType,
  StaffSignerItem,
} from '../types/print-template.types'

defineProps<{
  canUpdate: boolean
}>()

const loading = ref(true)
const branches = ref<LocationSignerItem[]>([])
const warehouses = ref<LocationSignerItem[]>([])
const staff = ref<StaffSignerItem[]>([])

const locationDrafts = reactive<Record<string, { name: string; title: string; image_url: string }>>({})
const staffTitleDrafts = reactive<Record<number, string>>({})

const savingKey = ref<string | null>(null)
const uploadingKey = ref<string | null>(null)

const locFileInputRef = ref<HTMLInputElement | null>(null)
const staffFileInputRef = ref<HTMLInputElement | null>(null)
const activeLocKey = ref<string | null>(null)
const activeStaffId = ref<number | null>(null)

function locKey(scopeType: PrintScopeType, scopeId: number): string {
  return `${scopeType}:${scopeId}`
}

function initDrafts() {
  for (const item of [...branches.value, ...warehouses.value]) {
    const k = locKey(item.scope_type, item.scope_id)
    locationDrafts[k] = {
      name: item.default_signer?.name ?? '',
      title: item.default_signer?.title ?? '',
      image_url: item.default_signer?.image_url ?? '',
    }
  }
  for (const user of staff.value) {
    staffTitleDrafts[user.id] = user.signature_title ?? ''
  }
}

async function loadSigners() {
  loading.value = true
  try {
    const res = await printTemplateService.listSigners()
    branches.value = res.branches
    warehouses.value = res.warehouses
    staff.value = res.staff
    initDrafts()
  } catch {
    toast.error('Gagal memuat daftar penandatangan.')
  } finally {
    loading.value = false
  }
}

function triggerLocationUpload(scopeType: PrintScopeType, scopeId: number) {
  activeLocKey.value = locKey(scopeType, scopeId)
  locFileInputRef.value?.click()
}

async function handleLocationFileChange(event: Event) {
  const target = event.target as HTMLInputElement | null
  const file = target?.files?.[0]
  const key = activeLocKey.value
  if (!file || !key) return

  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    toast.error('Format gambar TTD harus PNG, JPG, atau WebP.')
    if (target) target.value = ''
    return
  }
  if (file.size > 1024 * 1024) {
    toast.error('Ukuran gambar TTD maksimal 1 MB.')
    if (target) target.value = ''
    return
  }

  uploadingKey.value = key
  try {
    const uploaded = await printTemplateService.uploadLogo(file)
    if (locationDrafts[key]) {
      locationDrafts[key].image_url = uploaded.url
    }
    toast.success('Gambar TTD diunggah. Klik Simpan untuk menerapkan.')
  } catch {
    toast.error('Gagal mengunggah gambar TTD.')
  } finally {
    uploadingKey.value = null
    activeLocKey.value = null
    if (target) target.value = ''
  }
}

async function saveLocationSigner(item: LocationSignerItem) {
  const key = locKey(item.scope_type, item.scope_id)
  const draft = locationDrafts[key]
  if (!draft) return

  savingKey.value = key
  try {
    await printTemplateService.updateLocationSigner({
      scope_type: item.scope_type,
      scope_id: item.scope_id,
      name: draft.name.trim() || null,
      title: draft.title.trim() || null,
      image_url: draft.image_url.trim() || null,
    })
    toast.success(`PIC tanda tangan untuk ${item.name} berhasil disimpan.`)
  } catch {
    toast.error('Gagal menyimpan PIC lokasi.')
  } finally {
    savingKey.value = null
  }
}

function triggerStaffUpload(userId: number) {
  activeStaffId.value = userId
  staffFileInputRef.value?.click()
}

async function handleStaffFileChange(event: Event) {
  const target = event.target as HTMLInputElement | null
  const file = target?.files?.[0]
  const userId = activeStaffId.value
  if (!file || !userId) return

  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    toast.error('Format gambar TTD harus PNG, JPG, atau WebP.')
    if (target) target.value = ''
    return
  }
  if (file.size > 1024 * 1024) {
    toast.error('Ukuran gambar TTD maksimal 1 MB.')
    if (target) target.value = ''
    return
  }

  uploadingKey.value = `staff:${userId}`
  try {
    const updated = await printTemplateService.updateStaffSignature(userId, {
      signature_title: staffTitleDrafts[userId] ?? '',
      signatureFile: file,
    })
    const idx = staff.value.findIndex((u) => u.id === userId)
    if (idx !== -1) {
      staff.value[idx] = {
        ...staff.value[idx]!,
        signature_title: updated.signature_title,
        signature_url: updated.signature_url,
      }
    }
    toast.success(`TTD digital ${updated.name} berhasil disimpan.`)
  } catch {
    toast.error('Gagal mengunggah TTD staf.')
  } finally {
    uploadingKey.value = null
    activeStaffId.value = null
    if (target) target.value = ''
  }
}

async function saveStaffTitle(user: StaffSignerItem) {
  savingKey.value = `staff:${user.id}`
  try {
    const updated = await printTemplateService.updateStaffSignature(user.id, {
      signature_title: staffTitleDrafts[user.id] ?? '',
    })
    const idx = staff.value.findIndex((u) => u.id === user.id)
    if (idx !== -1) {
      staff.value[idx] = {
        ...staff.value[idx]!,
        signature_title: updated.signature_title,
      }
    }
    toast.success(`Jabatan TTD ${user.name} disimpan.`)
  } catch {
    toast.error('Gagal menyimpan jabatan staf.')
  } finally {
    savingKey.value = null
  }
}

async function removeStaffSignature(user: StaffSignerItem) {
  savingKey.value = `staff:${user.id}`
  try {
    const updated = await printTemplateService.updateStaffSignature(user.id, {
      remove_signature: true,
    })
    const idx = staff.value.findIndex((u) => u.id === user.id)
    if (idx !== -1) {
      staff.value[idx] = {
        ...staff.value[idx]!,
        signature_url: updated.signature_url,
      }
    }
    toast.success(`Gambar TTD ${user.name} dihapus.`)
  } catch {
    toast.error('Gagal menghapus gambar TTD staf.')
  } finally {
    savingKey.value = null
  }
}

onMounted(() => {
  void loadSigners()
})
</script>

<template>
  <div class="space-y-5">
    <input
      ref="locFileInputRef"
      type="file"
      accept="image/png,image/jpeg,image/webp"
      class="hidden"
      @change="handleLocationFileChange"
    />
    <input
      ref="staffFileInputRef"
      type="file"
      accept="image/png,image/jpeg,image/webp"
      class="hidden"
      @change="handleStaffFileChange"
    />

    <div v-if="loading" class="space-y-4">
      <Skeleton class="h-44 rounded-xl" />
      <Skeleton class="h-44 rounded-xl" />
    </div>

    <template v-else>
      <!-- Bagian 1: PIC Default Cabang & Gudang -->
      <Card>
        <CardHeader class="pb-3">
          <CardTitle class="flex items-center gap-2 text-sm font-semibold">
            <HugeiconsIcon :icon="WarehouseIcon" class="size-4 text-primary" aria-hidden="true" />
            PIC & Tanda Tangan Default per Cabang / Gudang
          </CardTitle>
          <CardDescription class="text-xs">
            Dipakai otomatis oleh kolom tanda tangan bertipe <strong>Otomatis: PIC Cabang / Gudang</strong> di seluruh dokumen milik lokasi tersebut.
          </CardDescription>
        </CardHeader>
        <CardContent class="p-0 overflow-x-auto">
          <table class="w-full text-xs">
            <thead>
              <tr class="border-y bg-muted/40 text-left">
                <th class="py-2.5 px-4 font-semibold">Lokasi</th>
                <th class="py-2.5 px-3 font-semibold">Nama PIC</th>
                <th class="py-2.5 px-3 font-semibold">Jabatan</th>
                <th class="py-2.5 px-3 font-semibold">Gambar TTD</th>
                <th v-if="canUpdate" class="py-2.5 px-4 font-semibold text-right">Simpan</th>
              </tr>
            </thead>
            <tbody class="divide-y">
              <tr v-for="item in [...branches, ...warehouses]" :key="locKey(item.scope_type, item.scope_id)">
                <td class="py-2.5 px-4 whitespace-nowrap">
                  <div class="font-medium text-foreground">{{ item.name }}</div>
                  <div class="text-[11px] text-muted-foreground">
                    {{ item.scope_type === 'branch' ? 'Cabang' : 'Gudang' }}
                    <span v-if="item.code"> · {{ item.code }}</span>
                  </div>
                </td>
                <td class="py-2.5 px-3 min-w-[160px]">
                  <Input
                    v-if="locationDrafts[locKey(item.scope_type, item.scope_id)]"
                    v-model="locationDrafts[locKey(item.scope_type, item.scope_id)]!.name"
                    placeholder="Nama PIC..."
                    class="h-8 text-xs"
                    :disabled="!canUpdate"
                  />
                </td>
                <td class="py-2.5 px-3 min-w-[150px]">
                  <Input
                    v-if="locationDrafts[locKey(item.scope_type, item.scope_id)]"
                    v-model="locationDrafts[locKey(item.scope_type, item.scope_id)]!.title"
                    placeholder="Mis. Kepala Cabang"
                    class="h-8 text-xs"
                    :disabled="!canUpdate"
                  />
                </td>
                <td class="py-2.5 px-3 whitespace-nowrap">
                  <div class="flex items-center gap-2">
                    <div class="h-8 w-20 rounded border bg-white flex items-center justify-center overflow-hidden shrink-0">
                      <img
                        v-if="resolvePrintAssetUrl(locationDrafts[locKey(item.scope_type, item.scope_id)]?.image_url)"
                        :src="resolvePrintAssetUrl(locationDrafts[locKey(item.scope_type, item.scope_id)]?.image_url)!"
                        alt="TTD PIC"
                        class="max-h-full max-w-full object-contain p-0.5"
                      />
                      <span v-else class="text-[9px] text-muted-foreground">Kosong</span>
                    </div>
                    <Button
                      v-if="canUpdate"
                      type="button"
                      variant="outline"
                      size="sm"
                      class="h-7 px-2 text-[11px]"
                      :disabled="uploadingKey === locKey(item.scope_type, item.scope_id)"
                      @click="triggerLocationUpload(item.scope_type, item.scope_id)"
                    >
                      <HugeiconsIcon :icon="Upload01Icon" class="size-3 mr-1" aria-hidden="true" />
                      Upload
                    </Button>
                    <Button
                      v-if="canUpdate && locationDrafts[locKey(item.scope_type, item.scope_id)]?.image_url"
                      type="button"
                      variant="ghost"
                      size="sm"
                      class="h-7 px-1.5 text-destructive"
                      @click="locationDrafts[locKey(item.scope_type, item.scope_id)]!.image_url = ''"
                    >
                      <HugeiconsIcon :icon="Delete02Icon" class="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </td>
                <td v-if="canUpdate" class="py-2.5 px-4 text-right whitespace-nowrap">
                  <Button
                    size="sm"
                    variant="outline"
                    class="h-8 px-3 text-xs"
                    :disabled="savingKey === locKey(item.scope_type, item.scope_id)"
                    @click="saveLocationSigner(item)"
                  >
                    <HugeiconsIcon :icon="FloppyDiskIcon" class="size-3.5 mr-1" aria-hidden="true" />
                    {{ savingKey === locKey(item.scope_type, item.scope_id) ? '...' : 'Simpan' }}
                  </Button>
                </td>
              </tr>
            </tbody>
          </table>
        </CardContent>
      </Card>

      <!-- Bagian 2: TTD Digital Staf -->
      <Card>
        <CardHeader class="pb-3">
          <CardTitle class="flex items-center gap-2 text-sm font-semibold">
            <HugeiconsIcon :icon="UserCheck01Icon" class="size-4 text-primary" aria-hidden="true" />
            Tanda Tangan Digital Staf (Pembuat / Penyetuju Dokumen)
          </CardTitle>
          <CardDescription class="text-xs">
            Dipakai otomatis oleh kolom tanda tangan bertipe <strong>Otomatis: Pembuat Dokumen</strong> dan <strong>Otomatis: Penyetuju Dokumen</strong>.
          </CardDescription>
        </CardHeader>
        <CardContent class="p-0 overflow-x-auto">
          <table class="w-full text-xs">
            <thead>
              <tr class="border-y bg-muted/40 text-left">
                <th class="py-2.5 px-4 font-semibold">Nama Staf</th>
                <th class="py-2.5 px-3 font-semibold">Jabatan Tercetak</th>
                <th class="py-2.5 px-3 font-semibold">Gambar TTD</th>
                <th v-if="canUpdate" class="py-2.5 px-4 font-semibold text-right">Simpan Jabatan</th>
              </tr>
            </thead>
            <tbody class="divide-y">
              <tr v-for="user in staff" :key="user.id">
                <td class="py-2.5 px-4 whitespace-nowrap">
                  <div class="font-medium text-foreground">{{ user.name }}</div>
                  <div class="text-[11px] text-muted-foreground">{{ user.email }}</div>
                </td>
                <td class="py-2.5 px-3 min-w-[180px]">
                  <Input
                    v-model="staffTitleDrafts[user.id]"
                    placeholder="Mis. Admin Gudang / Manager"
                    class="h-8 text-xs"
                    :disabled="!canUpdate"
                  />
                </td>
                <td class="py-2.5 px-3 whitespace-nowrap">
                  <div class="flex items-center gap-2">
                    <div class="h-8 w-20 rounded border bg-white flex items-center justify-center overflow-hidden shrink-0">
                      <img
                        v-if="resolvePrintAssetUrl(user.signature_url)"
                        :src="resolvePrintAssetUrl(user.signature_url)!"
                        alt="TTD Staf"
                        class="max-h-full max-w-full object-contain p-0.5"
                      />
                      <span v-else class="text-[9px] text-muted-foreground">Kosong</span>
                    </div>
                    <Button
                      v-if="canUpdate"
                      type="button"
                      variant="outline"
                      size="sm"
                      class="h-7 px-2 text-[11px]"
                      :disabled="uploadingKey === `staff:${user.id}`"
                      @click="triggerStaffUpload(user.id)"
                    >
                      <HugeiconsIcon :icon="Upload01Icon" class="size-3 mr-1" aria-hidden="true" />
                      {{ uploadingKey === `staff:${user.id}` ? '...' : 'Upload TTD' }}
                    </Button>
                    <Button
                      v-if="canUpdate && user.signature_url"
                      type="button"
                      variant="ghost"
                      size="sm"
                      class="h-7 px-1.5 text-destructive"
                      :disabled="savingKey === `staff:${user.id}`"
                      @click="removeStaffSignature(user)"
                    >
                      <HugeiconsIcon :icon="Delete02Icon" class="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </td>
                <td v-if="canUpdate" class="py-2.5 px-4 text-right whitespace-nowrap">
                  <Button
                    size="sm"
                    variant="outline"
                    class="h-8 px-3 text-xs"
                    :disabled="savingKey === `staff:${user.id}`"
                    @click="saveStaffTitle(user)"
                  >
                    <HugeiconsIcon :icon="FloppyDiskIcon" class="size-3.5 mr-1" aria-hidden="true" />
                    Simpan
                  </Button>
                </td>
              </tr>
            </tbody>
          </table>
        </CardContent>
      </Card>
    </template>
  </div>
</template>
