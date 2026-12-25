<script setup lang="ts">
import { computed } from 'vue'
import {
  CancelCircleIcon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  Edit01Icon,
  File01Icon,
  SecurityCheckIcon,
  UserIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  Stepper,
  StepperDescription,
  StepperIndicator,
  StepperItem,
  StepperSeparator,
  StepperTitle,
  StepperTrigger,
} from '@/components/ui/stepper'
import type { GoodsReceipt } from '../types/goods-receipt.types'
import { formatIndonesianDateTime } from '../utils/purchase-format'

type StepTone = 'completed' | 'active' | 'error' | 'inactive'

interface AuditStepperItem {
  key: string
  title: string
  actor: string
  timestamp?: string | null
  note?: string | null
  tone: StepTone
  icon: unknown
}

const props = defineProps<{
  receipt: GoodsReceipt
}>()

const auditSteps = computed<AuditStepperItem[]>(() => {
  const gr = props.receipt
  const items: AuditStepperItem[] = []

  // 1. Pembuat (Creator)
  items.push({
    key: 'created',
    title: 'Dibuat',
    actor: gr.created_by_name || 'Sistem',
    timestamp: gr.created_at ? formatIndonesianDateTime(gr.created_at) : null,
    tone: 'completed',
    icon: UserIcon,
  })

  // 2. Diubah Terakhir (hanya bila benar-benar ada revisi sebelum posting)
  if (gr.updated_by_name && gr.updated_at && gr.updated_at !== gr.created_at) {
    items.push({
      key: 'updated',
      title: 'Diubah Terakhir',
      actor: gr.updated_by_name,
      timestamp: formatIndonesianDateTime(gr.updated_at),
      tone: 'completed',
      icon: Edit01Icon,
    })
  }

  // 3. Posting & Mutasi Stok
  if (gr.posted_at || gr.status === 'posted' || gr.status === 'voided') {
    items.push({
      key: 'posted',
      title: 'Diposting',
      actor: gr.posted_by_name || '—',
      timestamp: gr.posted_at ? formatIndonesianDateTime(gr.posted_at) : null,
      tone: gr.posted_at || gr.status === 'posted' || gr.status === 'voided' ? 'completed' : 'active',
      icon: CheckmarkCircle02Icon,
    })
  } else {
    items.push({
      key: 'posting-pending',
      title: 'Posting Stok',
      actor: 'Menunggu posting ke gudang',
      tone: 'active',
      icon: Clock01Icon,
    })
  }

  // 4. Pembatalan (Void) atau Status Penagihan Faktur
  if (gr.status === 'voided') {
    items.push({
      key: 'voided',
      title: 'Dibatalkan (Void)',
      actor: gr.voided_by_name || '—',
      timestamp: gr.voided_at ? formatIndonesianDateTime(gr.voided_at) : null,
      note: gr.void_reason || null,
      tone: 'error',
      icon: CancelCircleIcon,
    })
  } else if (gr.is_invoiced) {
    items.push({
      key: 'invoiced',
      title: 'Difakturkan',
      actor: gr.purchase_invoice_number || 'Sudah ditautkan ke faktur',
      tone: 'completed',
      icon: File01Icon,
    })
  } else {
    items.push({
      key: 'invoicing-pending',
      title: 'Penagihan Faktur',
      actor: gr.status === 'posted' ? 'Siap difakturkan' : 'Menunggu posting',
      tone: gr.status === 'posted' ? 'active' : 'inactive',
      icon: File01Icon,
    })
  }

  return items
})

const currentStepValue = computed(() => {
  const idx = auditSteps.value.findIndex(item => item.tone === 'active' || item.tone === 'error')
  return idx >= 0 ? idx + 1 : auditSteps.value.length + 1
})

function indicatorClass(tone: StepTone): string {
  switch (tone) {
    case 'completed':
      return 'border-primary bg-primary text-primary-foreground'
    case 'active':
      return 'border-primary bg-primary/10 text-primary ring-4 ring-primary/15'
    case 'error':
      return 'border-destructive bg-destructive/10 text-destructive'
    default:
      return 'border-border bg-muted text-muted-foreground'
  }
}

function separatorClass(tone: StepTone): string {
  if (tone === 'completed') return 'bg-primary'
  if (tone === 'error') return 'bg-destructive/50'
  return 'bg-muted'
}
</script>

<template>
  <section class="overflow-hidden rounded-xl border bg-card">
    <header class="flex flex-wrap items-center justify-between gap-2 border-b bg-primary/5 px-4 py-2.5">
      <div class="flex items-center gap-2">
        <HugeiconsIcon :icon="SecurityCheckIcon" class="size-4 text-primary" aria-hidden="true" />
        <h3 class="text-sm font-semibold">Jejak Audit Dokumen</h3>
      </div>
    </header>

    <Stepper
      :model-value="currentStepValue"
      :linear="false"
      class="flex w-full items-start gap-2 overflow-x-auto px-4 py-4"
    >
      <StepperItem
        v-for="(item, idx) in auditSteps"
        :key="item.key"
        :step="idx + 1"
        class="relative flex min-w-[140px] flex-1 flex-col items-center justify-start gap-2"
      >
        <StepperSeparator
          v-if="idx < auditSteps.length - 1"
          class="absolute top-4 right-[calc(-50%+20px)] left-[calc(50%+20px)] block h-0.5 shrink-0 rounded-full"
          :class="separatorClass(item.tone)"
        />

        <StepperTrigger tabindex="-1" class="pointer-events-none z-10 flex flex-col items-center rounded-full p-0">
          <StepperIndicator class="size-8 shrink-0 border" :class="indicatorClass(item.tone)">
            <HugeiconsIcon :icon="item.icon" class="size-4" aria-hidden="true" />
          </StepperIndicator>
        </StepperTrigger>

        <div class="flex flex-col items-center gap-0.5 text-center">
          <StepperTitle class="text-xs font-semibold leading-tight text-foreground">
            {{ item.title }}
          </StepperTitle>
          <StepperDescription class="flex flex-col items-center gap-0.5 text-[11px] leading-snug text-muted-foreground">
            <span class="font-medium text-foreground/90">{{ item.actor }}</span>
            <span v-if="item.timestamp" class="tabular-nums">{{ item.timestamp }}</span>
            <span v-if="item.note" class="line-clamp-2 italic text-muted-foreground">
              "{{ item.note }}"
            </span>
          </StepperDescription>
        </div>
      </StepperItem>
    </Stepper>
  </section>
</template>
