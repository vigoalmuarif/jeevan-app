<script setup lang="ts">
import { ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Building2, User } from '@lucide/vue'
import { customerService } from '@/modules/partner/services/customer.service'
import type { PosCustomerOption } from '../types/sales.types'
import { extractApiError } from '../utils/format'

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'created', customer: PosCustomerOption): void
}>()

const type = ref<'individual' | 'company'>('individual')
const name = ref('')
const phone = ref('')
const address = ref('')
const submitting = ref(false)
const errorMessage = ref('')

function resetForm() {
  type.value = 'individual'
  name.value = ''
  phone.value = ''
  address.value = ''
  errorMessage.value = ''
}

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) resetForm()
  },
)

async function handleSubmit() {
  if (submitting.value) return
  if (!name.value.trim()) {
    errorMessage.value = 'Nama pelanggan wajib diisi.'
    return
  }

  submitting.value = true
  errorMessage.value = ''
  try {
    const created = await customerService.store({
      name: name.value.trim(),
      type: type.value,
      contact_person: '',
      phone: phone.value.trim(),
      email: '',
      tax_id: '',
      address: address.value.trim(),
      postal_code: '',
      credit_limit: 0,
      payment_term_days: 0,
      notes: '',
      is_active: true,
    })

    toast.success(`Pelanggan "${created.name}" berhasil ditambahkan.`)
    emit('created', {
      id: created.id,
      code: created.code ?? null,
      name: created.name,
      phone: created.phone ?? null,
    })
    emit('update:open', false)
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Gagal menambahkan pelanggan baru.')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent
      class="sm:max-w-md p-0 gap-0 overflow-hidden"
      @pointer-down-outside.prevent
      @interact-outside.prevent
    >
      <DialogHeader class="px-5 pt-5 pb-4 border-b bg-muted/20 space-y-1">
        <DialogTitle class="text-base font-semibold">Tambah Pelanggan Cepat</DialogTitle>
        <DialogDescription class="text-xs">
          Tambahkan pelanggan baru langsung dari kasir dan otomatis pilih untuk transaksi ini.
        </DialogDescription>
      </DialogHeader>

      <div class="p-5 space-y-4">
        <div v-if="errorMessage" class="p-3 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive text-xs font-medium">
          {{ errorMessage }}
        </div>

        <Tabs v-model="type" class="w-full">
          <TabsList class="grid w-full grid-cols-2">
            <TabsTrigger value="individual" class="gap-1.5 text-xs">
              <User class="w-3.5 h-3.5" />
              Perorangan
            </TabsTrigger>
            <TabsTrigger value="company" class="gap-1.5 text-xs">
              <Building2 class="w-3.5 h-3.5" />
              Perusahaan
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div class="space-y-1.5">
          <Label for="quick-customer-name" class="text-xs">Nama Pelanggan <span class="text-destructive">*</span></Label>
          <Input
            id="quick-customer-name"
            v-model="name"
            class="h-10 bg-background"
            placeholder="Contoh: Budi Santoso / Toko Maju"
            @keyup.enter="handleSubmit"
          />
        </div>

        <div class="space-y-1.5">
          <Label for="quick-customer-phone" class="text-xs">No. HP / WhatsApp (Opsional)</Label>
          <Input
            id="quick-customer-phone"
            v-model="phone"
            class="h-10 bg-background"
            placeholder="Contoh: 08123456789"
            @keyup.enter="handleSubmit"
          />
        </div>

        <div class="space-y-1.5">
          <Label for="quick-customer-address" class="text-xs">Alamat (Opsional)</Label>
          <Textarea
            id="quick-customer-address"
            v-model="address"
            rows="2"
            class="resize-none text-xs bg-background"
            placeholder="Alamat pengiriman / domisili pelanggan"
          />
        </div>
      </div>

      <DialogFooter class="mx-0 mb-0 px-5 py-3.5 rounded-none border-t bg-muted/30 gap-2">
        <Button variant="outline" class="h-9 px-4" :disabled="submitting" @click="emit('update:open', false)">
          Batal
        </Button>
        <Button class="h-9 px-4 font-semibold" :disabled="submitting || !name.trim()" @click="handleSubmit">
          {{ submitting ? 'Menyimpan...' : 'Simpan & Pilih' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
