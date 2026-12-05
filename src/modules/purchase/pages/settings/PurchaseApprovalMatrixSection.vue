<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { CheckCircle2, GitBranch, Loader2, Pencil, Plus, Trash2 } from '@lucide/vue'
import { toast } from 'vue-sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import ComboboxSelect from '@/components/ui/combobox/ComboboxSelect.vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { normalizeError } from '@/lib/errors'
import {
  purchaseApprovalRuleService,
  type ApprovalDocumentType,
  type PurchaseApprovalRule,
  type PurchaseApprovalRuleOptions,
} from '../../services/purchase-approval-rule.service'

const loading = ref(false)
const saving = ref(false)
const filterDoc = ref<'all' | ApprovalDocumentType>('all')
const rules = ref<PurchaseApprovalRule[]>([])
const options = ref<PurchaseApprovalRuleOptions>({
  document_types: [
    { value: 'purchase_order', label: 'Purchase Order (PO)' },
    { value: 'purchase_request', label: 'Purchase Request (PR)' },
  ],
  roles: [],
  users: [],
  branches: [],
})

const showDialog = ref(false)
const editingId = ref<number | null>(null)
const form = reactive<{
  document_type: ApprovalDocumentType
  branch_id: string
  level: number
  name: string
  min_amount: string
  max_amount: string
  role_id: string
  user_id: string
  is_active: boolean
}>({
  document_type: 'purchase_order',
  branch_id: '',
  level: 1,
  name: '',
  min_amount: '',
  max_amount: '',
  role_id: '',
  user_id: '',
  is_active: true,
})

const currency = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})

const filteredRules = computed(() => {
  if (filterDoc.value === 'all') return rules.value
  return rules.value.filter(r => r.document_type === filterDoc.value)
})

const roleOptions = computed(() => [
  { value: '', label: '— Tidak berdasarkan Role —' },
  ...options.value.roles.map(r => ({ value: String(r.id), label: r.name })),
])

const userOptions = computed(() => [
  { value: '', label: '— Tidak berdasarkan User spesifik —' },
  ...options.value.users.map(u => ({ value: String(u.id), label: `${u.name} (${u.email})` })),
])

const branchOptions = computed(() => [
  { value: '', label: 'Semua Cabang (Global)' },
  ...options.value.branches.map(b => ({ value: String(b.id), label: b.name })),
])

function formatRange(rule: PurchaseApprovalRule): string {
  if (rule.min_amount === null && rule.max_amount === null) return 'Semua Nominal'
  if (rule.min_amount !== null && rule.max_amount === null) return `≥ ${currency.format(rule.min_amount)}`
  if (rule.min_amount === null && rule.max_amount !== null) return `≤ ${currency.format(rule.max_amount)}`
  return `${currency.format(rule.min_amount!)} – ${currency.format(rule.max_amount!)}`
}

async function fetchAll() {
  loading.value = true
  try {
    const [optRes, listRes] = await Promise.all([
      purchaseApprovalRuleService.getOptions(),
      purchaseApprovalRuleService.list(),
    ])
    options.value = optRes
    rules.value = listRes
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    loading.value = false
  }
}

function openCreate() {
  editingId.value = null
  const defaultDoc: ApprovalDocumentType = filterDoc.value === 'purchase_request' ? 'purchase_request' : 'purchase_order'
  form.document_type = defaultDoc
  form.branch_id = ''
  form.level = rules.value.filter(r => r.document_type === defaultDoc).length + 1
  form.name = ''
  form.min_amount = ''
  form.max_amount = ''
  form.role_id = ''
  form.user_id = ''
  form.is_active = true
  showDialog.value = true
}

function openEdit(rule: PurchaseApprovalRule) {
  editingId.value = rule.id
  form.document_type = rule.document_type
  form.branch_id = rule.branch_id ? String(rule.branch_id) : ''
  form.level = rule.level
  form.name = rule.name
  form.min_amount = rule.min_amount !== null ? String(rule.min_amount) : ''
  form.max_amount = rule.max_amount !== null ? String(rule.max_amount) : ''
  form.role_id = rule.role_id ? String(rule.role_id) : ''
  form.user_id = rule.user_id ? String(rule.user_id) : ''
  form.is_active = rule.is_active
  showDialog.value = true
}

async function handleSave() {
  if (!form.name.trim()) {
    toast.error('Nama tahap persetujuan wajib diisi.')
    return
  }
  if (!form.role_id && !form.user_id) {
    toast.error('Pilih minimal satu target approver (Role atau User).')
    return
  }

  saving.value = true
  try {
    const payload = {
      document_type: form.document_type,
      branch_id: form.branch_id ? Number(form.branch_id) : null,
      level: Number(form.level) || 1,
      name: form.name.trim(),
      min_amount: form.min_amount !== '' ? Number(form.min_amount) : null,
      max_amount: form.max_amount !== '' ? Number(form.max_amount) : null,
      role_id: form.role_id ? Number(form.role_id) : null,
      user_id: form.user_id ? Number(form.user_id) : null,
      is_active: form.is_active,
    }

    if (editingId.value) {
      await purchaseApprovalRuleService.update(editingId.value, payload)
      toast.success('Aturan persetujuan diperbarui.')
    } else {
      await purchaseApprovalRuleService.create(payload)
      toast.success('Aturan persetujuan ditambahkan.')
    }
    showDialog.value = false
    await fetchAll()
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    saving.value = false
  }
}

async function handleDelete(rule: PurchaseApprovalRule) {
  if (!confirm(`Hapus aturan persetujuan Level ${rule.level} (${rule.name})?`)) return
  try {
    await purchaseApprovalRuleService.remove(rule.id)
    toast.success('Aturan persetujuan dihapus.')
    await fetchAll()
  } catch (err) {
    toast.error(normalizeError(err).message)
  }
}

onMounted(fetchAll)
</script>

<template>
  <section class="overflow-hidden rounded-xl border bg-card shadow-xs">
    <!-- Header -->
    <div class="flex flex-wrap items-start justify-between gap-4 border-b px-6 py-5">
      <div class="space-y-1">
        <div class="flex items-center gap-2">
          <h3 class="text-base font-semibold tracking-tight">Matriks Persetujuan Berjenjang</h3>
          <Badge variant="secondary" class="gap-1 text-[11px] font-normal">
            <CheckCircle2 class="size-3 text-emerald-600" />
            Tersimpan otomatis
          </Badge>
        </div>
        <p class="text-xs text-muted-foreground">
          Opsional. Jika kosong, PO &amp; PR tetap memakai persetujuan 1-klik. Nominal minimum &amp; maksimum keduanya opsional.
        </p>
      </div>

      <Button type="button" size="sm" @click="openCreate">
        <Plus class="mr-1.5 size-4" />
        Tambah Level
      </Button>
    </div>

    <!-- Filter Bar -->
    <div class="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/20 px-6 py-3">
      <div class="inline-flex rounded-lg border bg-background p-0.5 text-xs">
        <button
          type="button"
          class="rounded-md px-3 py-1 font-medium transition-colors"
          :class="filterDoc === 'all' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'"
          @click="filterDoc = 'all'"
        >
          Semua ({{ rules.length }})
        </button>
        <button
          type="button"
          class="rounded-md px-3 py-1 font-medium transition-colors"
          :class="filterDoc === 'purchase_order' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'"
          @click="filterDoc = 'purchase_order'"
        >
          Purchase Order ({{ rules.filter(r => r.document_type === 'purchase_order').length }})
        </button>
        <button
          type="button"
          class="rounded-md px-3 py-1 font-medium transition-colors"
          :class="filterDoc === 'purchase_request' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'"
          @click="filterDoc = 'purchase_request'"
        >
          Purchase Request ({{ rules.filter(r => r.document_type === 'purchase_request').length }})
        </button>
      </div>
    </div>

    <!-- Body -->
    <div v-if="loading" class="flex items-center justify-center py-12 text-sm text-muted-foreground">
      <Loader2 class="mr-2 size-4 animate-spin" />
      Memuat aturan persetujuan...
    </div>

    <div v-else-if="filteredRules.length === 0" class="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div class="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <GitBranch class="size-5" />
      </div>
      <p class="mt-3 text-sm font-medium">Belum ada aturan persetujuan berjenjang</p>
      <p class="mt-1 max-w-md text-xs text-muted-foreground">
        Saat ini dokumen PO dan PR menggunakan persetujuan 1-klik. Tambahkan level bila ingin mewajibkan persetujuan berjenjang berdasarkan role atau nominal.
      </p>
      <Button type="button" variant="outline" size="sm" class="mt-4" @click="openCreate">
        <Plus class="mr-1.5 size-4" />
        Buat Aturan Pertama
      </Button>
    </div>

    <div v-else class="overflow-x-auto">
      <table class="w-full text-left text-xs">
        <thead class="border-b bg-muted/30 text-muted-foreground">
          <tr>
            <th class="px-6 py-3 font-medium">Dokumen</th>
            <th class="px-4 py-3 font-medium">Level &amp; Nama Tahap</th>
            <th class="px-4 py-3 font-medium">Rentang Nominal</th>
            <th class="px-4 py-3 font-medium">Approver</th>
            <th class="px-4 py-3 font-medium">Cabang</th>
            <th class="px-4 py-3 text-center font-medium">Status</th>
            <th class="px-6 py-3 text-right font-medium">Aksi</th>
          </tr>
        </thead>
        <tbody class="divide-y">
          <tr v-for="rule in filteredRules" :key="rule.id" class="transition-colors hover:bg-muted/20">
            <td class="px-6 py-3">
              <Badge variant="outline" class="font-normal">
                {{ rule.document_type === 'purchase_order' ? 'PO' : 'PR' }}
              </Badge>
            </td>
            <td class="px-4 py-3">
              <div class="flex items-center gap-2">
                <span class="inline-flex size-5 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
                  {{ rule.level }}
                </span>
                <span class="font-medium text-foreground">{{ rule.name }}</span>
              </div>
            </td>
            <td class="px-4 py-3 whitespace-nowrap text-muted-foreground">{{ formatRange(rule) }}</td>
            <td class="px-4 py-3">
              <span v-if="rule.role_name">Role: <strong class="text-foreground">{{ rule.role_name }}</strong></span>
              <span v-if="rule.role_name && rule.user_name"> / </span>
              <span v-if="rule.user_name">User: <strong class="text-foreground">{{ rule.user_name }}</strong></span>
            </td>
            <td class="px-4 py-3 text-muted-foreground">{{ rule.branch_name || 'Semua Cabang' }}</td>
            <td class="px-4 py-3 text-center">
              <Badge :variant="rule.is_active ? 'default' : 'secondary'">
                {{ rule.is_active ? 'Aktif' : 'Nonaktif' }}
              </Badge>
            </td>
            <td class="px-6 py-3 text-right whitespace-nowrap">
              <Button type="button" variant="ghost" size="icon" class="size-7" @click="openEdit(rule)">
                <Pencil class="size-3.5" />
              </Button>
              <Button type="button" variant="ghost" size="icon" class="size-7 text-destructive" @click="handleDelete(rule)">
                <Trash2 class="size-3.5" />
              </Button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <Dialog v-model:open="showDialog">
      <DialogContent class="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{{ editingId ? 'Ubah Aturan Persetujuan' : 'Tambah Aturan Persetujuan' }}</DialogTitle>
          <DialogDescription>
            Tentukan level persetujuan dan target approver. Kosongkan nominal min/max bila berlaku untuk semua nilai.
          </DialogDescription>
        </DialogHeader>

        <div class="grid gap-4 py-2 sm:grid-cols-2">
          <Field>
            <FieldLabel>Jenis Dokumen</FieldLabel>
            <ComboboxSelect
              v-model="form.document_type"
              :options="options.document_types"
              placeholder="Pilih dokumen"
            />
          </Field>

          <Field>
            <FieldLabel>Urutan Level</FieldLabel>
            <Input v-model.number="form.level" type="number" min="1" max="20" />
          </Field>

          <Field class="sm:col-span-2">
            <FieldLabel>Nama Tahap</FieldLabel>
            <Input v-model="form.name" placeholder="Contoh: Persetujuan Supervisor / Manager / Owner" maxlength="100" />
          </Field>

          <Field>
            <FieldLabel>Nominal Minimum (Opsional)</FieldLabel>
            <Input v-model="form.min_amount" type="number" min="0" placeholder="Kosong = tanpa batas bawah" />
          </Field>

          <Field>
            <FieldLabel>Nominal Maksimum (Opsional)</FieldLabel>
            <Input v-model="form.max_amount" type="number" min="0" placeholder="Kosong = tanpa batas atas" />
          </Field>

          <Field>
            <FieldLabel>Target Role (Spatie)</FieldLabel>
            <ComboboxSelect v-model="form.role_id" :options="roleOptions" placeholder="Pilih Role" />
          </Field>

          <Field>
            <FieldLabel>Target User Spesifik (Opsional)</FieldLabel>
            <ComboboxSelect v-model="form.user_id" :options="userOptions" placeholder="Pilih User" />
          </Field>

          <Field class="sm:col-span-2">
            <FieldLabel>Cakupan Cabang</FieldLabel>
            <ComboboxSelect v-model="form.branch_id" :options="branchOptions" placeholder="Semua Cabang" />
          </Field>

          <div class="flex items-center justify-between rounded-lg border p-3 sm:col-span-2">
            <div>
              <p class="text-sm font-medium">Aktifkan Aturan Ini</p>
              <p class="text-xs text-muted-foreground">Nonaktifkan sementara tanpa menghapus konfigurasi.</p>
            </div>
            <Switch v-model="form.is_active" />
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" @click="showDialog = false">Batal</Button>
          <Button type="button" :disabled="saving" @click="handleSave">
            <Loader2 v-if="saving" class="mr-2 size-4 animate-spin" />
            Simpan Aturan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </section>
</template>
