<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { HugeiconsIcon } from '@hugeicons/vue'
import { FloppyDiskIcon, Location01Icon } from '@hugeicons/core-free-icons'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { printTemplateService } from '../services/print-template.service'
import PrintSignatureListEditor from './PrintSignatureListEditor.vue'
import type {
  PrintAssignmentLocationOption,
  PrintDocumentType,
  PrintScopeType,
  PrintSignatureInput,
  PrintSignatureSlot,
  PrintTemplateAssignmentItem,
  PrintTemplateItem,
  PrintTemplatePartialConfig,
} from '../types/print-template.types'

const props = defineProps<{
  open: boolean
  documentType: PrintDocumentType
  documentTypeLabel: string
  scopeType: PrintScopeType
  location: PrintAssignmentLocationOption | null
  templates: PrintTemplateItem[]
  existingAssignment: PrintTemplateAssignmentItem | null
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'saved'): void
}>()

const submitting = ref(false)
const form = reactive({
  print_template_id: '',
  override_header_text: '',
  override_footer_text: '',
  override_auto_print: 'inherit' as 'inherit' | 'on' | 'off',
  override_auto_print_kot: false,
  has_kot_override: false,
  override_signatures: [] as PrintSignatureSlot[],
})

const supportsSignatureOverride = computed(
  () =>
    !['pos_receipt', 'pos_prebill', 'pos_kot', 'shift_report', 'barcode_label'].includes(
      props.documentType,
    ),
)

function normalizeSigSlots(raw: PrintSignatureInput[] | undefined): PrintSignatureSlot[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((item): PrintSignatureSlot | null => {
      if (typeof item === 'string') {
        return item.trim()
          ? { label: item.trim(), source: 'blank', name: null, title: null, image_url: null }
          : null
      }
      if (item && typeof item === 'object') {
        const hasManual = Boolean(item.name || item.title || item.image_url)
        return {
          label: item.label ?? '',
          source: item.source ?? (hasManual ? 'manual' : 'blank'),
          name: item.name ?? null,
          title: item.title ?? null,
          image_url: item.image_url ?? null,
        }
      }
      return null
    })
    .filter((s): s is PrintSignatureSlot => s !== null)
    .slice(0, 4)
}

const matchingTemplates = computed(() =>
  props.templates.filter((t) => t.document_type === props.documentType && t.is_active),
)

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return
    if (props.existingAssignment) {
      form.print_template_id = String(props.existingAssignment.print_template_id)
      const ov = props.existingAssignment.overrides ?? {}
      form.override_header_text = (ov.branding?.header_lines ?? []).join('\n')
      form.override_footer_text = (ov.branding?.footer_lines ?? []).join('\n')
      if (ov.behavior?.auto_print === true) {
        form.override_auto_print = 'on'
      } else if (ov.behavior?.auto_print === false) {
        form.override_auto_print = 'off'
      } else {
        form.override_auto_print = 'inherit'
      }
      form.has_kot_override = ov.behavior?.auto_print_kot !== undefined
      form.override_auto_print_kot = Boolean(ov.behavior?.auto_print_kot)
      form.override_signatures = normalizeSigSlots(ov.signatures)
    } else {
      const defTpl =
        matchingTemplates.value.find((t) => t.is_default) ?? matchingTemplates.value[0]
      form.print_template_id = defTpl ? String(defTpl.id) : ''
      form.override_header_text = ''
      form.override_footer_text = ''
      form.override_auto_print = 'inherit'
      form.has_kot_override = false
      form.override_auto_print_kot = false
      form.override_signatures = []
    }
  },
)

function parseLines(raw: string): string[] {
  return raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 5)
}

async function handleSave() {
  if (!props.location || !form.print_template_id) {
    toast.error('Pilih template terlebih dahulu.')
    return
  }

  submitting.value = true
  try {
    const overrides: PrintTemplatePartialConfig = {}
    const headers = parseLines(form.override_header_text)
    const footers = parseLines(form.override_footer_text)
    if (headers.length > 0 || footers.length > 0) {
      overrides.branding = {}
      if (headers.length > 0) overrides.branding.header_lines = headers
      if (footers.length > 0) overrides.branding.footer_lines = footers
    }

    if (form.override_auto_print !== 'inherit' || form.has_kot_override) {
      overrides.behavior = {}
      if (form.override_auto_print !== 'inherit') {
        overrides.behavior.auto_print = form.override_auto_print === 'on'
      }
      if (form.has_kot_override) {
        overrides.behavior.auto_print_kot = form.override_auto_print_kot
      }
    }

    const validSigs = form.override_signatures
      .filter((s) => s.label.trim() !== '')
      .map((s) => ({
        label: s.label.trim(),
        source: s.source ?? (s.name || s.title || s.image_url ? 'manual' : 'blank'),
        name: s.name?.trim() || null,
        title: s.title?.trim() || null,
        image_url: s.image_url?.trim() || null,
      }))
    if (supportsSignatureOverride.value && validSigs.length > 0) {
      overrides.signatures = validSigs
    }

    await printTemplateService.upsertAssignment({
      document_type: props.documentType,
      scope_type: props.scopeType,
      scope_id: props.location.id,
      print_template_id: Number(form.print_template_id),
      overrides,
    })

    toast.success(`Penugasan template untuk ${props.location.name} berhasil disimpan.`)
    emit('saved')
    emit('update:open', false)
  } catch (err: unknown) {
    const axiosErr = err as { response?: { data?: { message?: string } } }
    toast.error(axiosErr.response?.data?.message || 'Gagal menyimpan penugasan template.')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent
      class="p-0 gap-0 overflow-hidden sm:max-w-md max-h-[90vh] flex flex-col"
      @interact-outside.prevent
    >
      <DialogHeader class="px-6 pt-5 pb-4 pr-12 border-b bg-muted/20 shrink-0">
        <DialogTitle class="flex items-center gap-2 text-base font-semibold">
          <HugeiconsIcon :icon="Location01Icon" class="size-5 text-primary" aria-hidden="true" />
          <span>Atur Template Lokasi</span>
        </DialogTitle>
        <DialogDescription class="text-xs">
          {{ scopeType === 'branch' ? 'Cabang' : 'Gudang' }}:
          <strong class="text-foreground">{{ location?.name }}</strong> · {{ documentTypeLabel }}
        </DialogDescription>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto px-6 py-5 space-y-4 min-h-0">
        <div class="space-y-1.5">
          <Label class="text-xs font-semibold">Pilih Template</Label>
          <Select v-model="form.print_template_id">
            <SelectTrigger class="w-full text-xs">
              <SelectValue placeholder="Pilih template aktif..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="tpl in matchingTemplates" :key="tpl.id" :value="String(tpl.id)">
                {{ tpl.name }} ({{ tpl.paper_size }})
              </SelectItem>
            </SelectContent>
          </Select>
          <p v-if="matchingTemplates.length === 0" class="text-[11px] text-destructive">
            Belum ada template aktif untuk dokumen ini. Buat template terlebih dahulu di tab Galeri Template.
          </p>
        </div>

        <div class="rounded-lg border p-3.5 space-y-3 bg-muted/20">
          <p class="text-xs font-semibold">Override Khusus Lokasi (Opsional)</p>
          <p class="text-[11px] text-muted-foreground">
            Kosongkan jika ingin tetap mengikuti teks bawaan template.
          </p>

          <div class="space-y-1.5">
            <Label class="text-[11px]">Override Header Lokasi</Label>
            <Textarea
              v-model="form.override_header_text"
              rows="2"
              placeholder="Mis. Outlet Khusus Dine-In"
              class="text-xs resize-none bg-background"
            />
          </div>

          <div class="space-y-1.5">
            <Label class="text-[11px]">Override Footer Lokasi (mis. Wi-Fi / IG Cabang)</Label>
            <Textarea
              v-model="form.override_footer_text"
              rows="2"
              placeholder="Mis. Wi-Fi: CafeSudirman / Pass: kopi2027"
              class="text-xs resize-none bg-background"
            />
          </div>

          <div class="space-y-1.5">
            <Label class="text-[11px]">Override Auto-Print Lokasi</Label>
            <Select v-model="form.override_auto_print">
              <SelectTrigger class="w-full h-8 text-xs bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="inherit">Ikuti Template</SelectItem>
                <SelectItem value="on">Aktifkan Auto-Print</SelectItem>
                <SelectItem value="off">Nonaktifkan Auto-Print</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div v-if="documentType === 'pos_receipt'" class="flex items-center justify-between pt-1">
            <Label class="text-[11px]">Override Auto-Print KOT Dapur</Label>
            <div class="flex items-center gap-2">
              <Switch
                :model-value="form.has_kot_override && form.override_auto_print_kot"
                @update:model-value="
                  (val) => {
                    form.has_kot_override = true
                    form.override_auto_print_kot = Boolean(val)
                  }
                "
              />
            </div>
          </div>
          <div v-if="supportsSignatureOverride" class="pt-1">
            <PrintSignatureListEditor v-model="form.override_signatures" compact />
          </div>
        </div>
      </div>

      <DialogFooter class="mx-0 mb-0 px-6 py-3.5 rounded-none border-t bg-muted/30 shrink-0 flex flex-row items-center justify-end gap-2">
        <Button
          variant="outline"
          size="sm"
          class="h-9 px-4 text-xs"
          :disabled="submitting"
          @click="emit('update:open', false)"
        >
          Batal
        </Button>
        <Button
          size="sm"
          class="h-9 px-4 text-xs font-semibold"
          :disabled="submitting || matchingTemplates.length === 0"
          @click="handleSave"
        >
          <HugeiconsIcon :icon="FloppyDiskIcon" class="size-4 mr-1.5" aria-hidden="true" />
          {{ submitting ? 'Menyimpan...' : 'Simpan Penugasan' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
