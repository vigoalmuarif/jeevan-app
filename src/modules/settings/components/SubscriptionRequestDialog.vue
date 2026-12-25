<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Alert02Icon, Clock01Icon } from '@hugeicons/core-free-icons'
import { toast } from 'vue-sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@/components/ui/number-field'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { normalizeError } from '@/lib/errors'
import { subscriptionService } from '../services/subscription.service'
import type {
  BillingCycle,
  CatalogAddonItem,
  CatalogIndustryPackageItem,
  CatalogPlanItem,
  OverageWarningItem,
  SubscriptionChangeRequestItem,
  UsageMetricItem,
} from '../types/subscription.types'

export type RequestDialogTarget =
  | { kind: 'plan'; plan: CatalogPlanItem; billingCycle: BillingCycle; isDowngrade: boolean }
  | { kind: 'addon'; addon: CatalogAddonItem; action: 'addon_purchase' | 'addon_deactivate'; billingCycle: BillingCycle }
  | { kind: 'package'; pkg: CatalogIndustryPackageItem; action: 'package_subscribe' | 'package_unsubscribe'; billingCycle: BillingCycle }

const props = defineProps<{
  open: boolean
  target: RequestDialogTarget | null
  usage: UsageMetricItem[]
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  submitted: [request: SubscriptionChangeRequestItem]
}>()

const quantity = ref(1)
const notes = ref('')
const submitting = ref(false)

watch(
  () => [props.open, props.target] as const,
  ([isOpen]) => {
    if (isOpen) {
      quantity.value = 1
      notes.value = ''
    }
  },
)

const isQuantityAddon = computed(() => {
  return props.target?.kind === 'addon'
    && props.target.action === 'addon_purchase'
    && props.target.addon.type !== 'module'
})

const dialogTitle = computed(() => {
  if (!props.target) return 'Ajukan Perubahan Langganan'
  if (props.target.kind === 'plan') {
    return props.target.isDowngrade
      ? `Ajukan Downgrade ke ${props.target.plan.name}`
      : `Ajukan Upgrade ke ${props.target.plan.name}`
  }
  if (props.target.kind === 'addon') {
    return props.target.action === 'addon_purchase'
      ? `Ajukan Add-on: ${props.target.addon.name}`
      : `Ajukan Nonaktifkan Add-on: ${props.target.addon.name}`
  }
  return props.target.action === 'package_subscribe'
    ? `Ajukan Paket Industri: ${props.target.pkg.name}`
    : `Ajukan Berhenti Paket Industri: ${props.target.pkg.name}`
})

const cycleLabel = computed(() => {
  if (!props.target) return ''
  return props.target.billingCycle === 'yearly' ? 'Tahunan' : 'Bulanan'
})

const estimatedPrice = computed(() => {
  if (!props.target) return 0
  const cycle = props.target.billingCycle
  if (props.target.kind === 'plan') {
    return props.target.plan.prices[cycle]?.price ?? 0
  }
  if (props.target.kind === 'addon') {
    if (props.target.action === 'addon_deactivate') return 0
    const unit = props.target.addon.prices[cycle]?.price ?? 0
    const qty = Math.max(1, Math.round(Number(quantity.value) || 1))
    return Math.round(unit * 100 * qty) / 100
  }
  if (props.target.action === 'package_unsubscribe') return 0
  return props.target.pkg.prices[cycle]?.price ?? 0
})

const downgradeWarnings = computed<OverageWarningItem[]>(() => {
  if (!props.target || props.target.kind !== 'plan' || !props.target.isDowngrade) {
    return []
  }

  const targetLimits = props.target.plan.limits
  const warnings: OverageWarningItem[] = []

  for (const metric of props.usage) {
    const base = targetLimits[metric.key]
    if (base === undefined || base === -1) continue
    const targetEffective = base + metric.extra_limit
    if (metric.used > targetEffective) {
      warnings.push({
        key: metric.key,
        label: metric.label,
        used: metric.used,
        target_limit: targetEffective,
        severity: metric.key === 'max_transactions_per_month' ? 'info' : 'warning',
      })
    }
  }

  return warnings
})

function formatIdr(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount)
}

async function handleSubmit() {
  if (!props.target || submitting.value) return
  submitting.value = true

  try {
    let created: SubscriptionChangeRequestItem
    const trimmedNotes = notes.value.trim() || null
    const safeQty = Math.max(1, Math.round(Number(quantity.value) || 1))

    if (props.target.kind === 'plan') {
      created = await subscriptionService.requestPlanChange({
        plan_id: props.target.plan.id,
        billing_cycle: props.target.billingCycle,
        notes: trimmedNotes,
      })
    } else if (props.target.kind === 'addon') {
      created = await subscriptionService.requestAddonChange({
        action: props.target.action,
        addon_id: props.target.addon.id,
        quantity: isQuantityAddon.value ? safeQty : 1,
        billing_cycle: props.target.billingCycle,
        notes: trimmedNotes,
      })
    } else {
      created = await subscriptionService.requestIndustryPackageChange({
        action: props.target.action,
        industry_package_id: props.target.pkg.id,
        billing_cycle: props.target.billingCycle,
        notes: trimmedNotes,
      })
    }

    toast.success('Pengajuan berhasil dikirim dan menunggu persetujuan operator.')
    emit('submitted', created)
    emit('update:open', false)
  } catch (err) {
    toast.error(normalizeError(err).message)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-lg p-0 gap-0 overflow-hidden flex flex-col max-h-[85vh]">
      <DialogHeader class="px-5 py-4 pr-10 border-b bg-muted/20 shrink-0 text-left">
        <DialogTitle class="text-base font-semibold leading-snug">
          {{ dialogTitle }}
        </DialogTitle>
        <DialogDescription class="text-xs text-muted-foreground">
          Pengajuan akan tersimpan dengan status menunggu persetujuan operator platform sebelum diterapkan.
        </DialogDescription>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto min-h-0 px-5 py-4 space-y-4">
        <div class="rounded-lg border bg-muted/30 p-4 space-y-2.5">
          <div class="flex items-center justify-between gap-2 text-sm">
            <span class="text-muted-foreground">Status Awal</span>
            <Badge variant="outline" class="gap-1.5 border-amber-300 bg-amber-50 text-amber-700">
              <HugeiconsIcon :icon="Clock01Icon" class="size-3.5" aria-hidden="true" />
              Menunggu Persetujuan Operator
            </Badge>
          </div>
          <div class="flex items-center justify-between gap-2 text-sm">
            <span class="text-muted-foreground">Siklus Tagihan</span>
            <span class="font-medium">{{ cycleLabel }}</span>
          </div>
          <div class="flex items-center justify-between gap-2 text-sm">
            <span class="text-muted-foreground">Estimasi Biaya</span>
            <span class="font-semibold tabular-nums">
              {{ estimatedPrice > 0 ? formatIdr(estimatedPrice) : 'Rp0 / Gratis' }}
            </span>
          </div>
        </div>

        <Field v-if="isQuantityAddon">
          <FieldLabel>Jumlah Unit</FieldLabel>
          <NumberField
            v-model="quantity"
            :min="1"
            :max="1000"
            class="max-w-40"
          >
            <NumberFieldContent>
              <NumberFieldDecrement />
              <NumberFieldInput class="tabular-nums" />
              <NumberFieldIncrement />
            </NumberFieldContent>
          </NumberField>
          <FieldDescription
            v-if="target?.kind === 'addon' && target.addon.type === 'bundle' && target.addon.bundle_quantity"
          >
            1 paket menambah {{ target.addon.bundle_quantity.toLocaleString('id-ID') }} kuota
            (total +{{ (target.addon.bundle_quantity * Math.max(1, Math.round(Number(quantity) || 1))).toLocaleString('id-ID') }}).
          </FieldDescription>
        </Field>

        <Alert v-if="downgradeWarnings.length > 0" variant="destructive" class="border-amber-300 bg-amber-50 text-amber-900">
          <HugeiconsIcon :icon="Alert02Icon" class="size-4 text-amber-600" aria-hidden="true" />
          <AlertTitle class="text-sm font-semibold text-amber-900">
            Peringatan Kuota Melebihi Batas Paket Tujuan
          </AlertTitle>
          <AlertDescription class="mt-1 space-y-1 text-xs text-amber-800">
            <p>
              Pengajuan downgrade tetap dapat dikirim. Daftar kuota berikut akan diteruskan ke operator sebagai catatan peninjauan:
            </p>
            <ul class="list-disc pl-4 space-y-0.5 tabular-nums">
              <li v-for="w in downgradeWarnings" :key="w.key">
                <strong>{{ w.label }}:</strong> terpakai {{ w.used.toLocaleString('id-ID') }} dari batas {{ w.target_limit.toLocaleString('id-ID') }}
              </li>
            </ul>
          </AlertDescription>
        </Alert>

        <Field>
          <FieldLabel>Catatan untuk Operator (Opsional)</FieldLabel>
          <Textarea
            v-model="notes"
            rows="3"
            maxlength="500"
            placeholder="Contoh: Mohon aktifkan mulai tanggal 1 bulan depan atau hubungi kami via WhatsApp..."
          />
        </Field>
      </div>

      <div class="px-5 py-3.5 border-t bg-muted/25 flex items-center justify-between gap-3 shrink-0">
        <Button
          type="button"
          variant="outline"
          class="h-9"
          :disabled="submitting"
          @click="emit('update:open', false)"
        >
          Batal
        </Button>
        <Button
          type="button"
          class="h-9"
          :disabled="submitting"
          @click="handleSubmit"
        >
          <Spinner v-if="submitting" class="mr-2 size-4" />
          Kirim Pengajuan
        </Button>
      </div>
    </DialogContent>
  </Dialog>
</template>
