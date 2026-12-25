<script setup lang="ts">
import { computed } from 'vue'
import {
  CancelCircleIcon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  PackageCheck,
  RotateClockwiseIcon,
  SecurityCheckIcon,
  SentIcon,
  UnavailableIcon,
  UserIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import {
  Stepper,
  StepperDescription,
  StepperIndicator,
  StepperItem,
  StepperSeparator,
  StepperTitle,
  StepperTrigger,
} from '@/components/ui/stepper'
import type { PurchaseApprovalStep } from '../services/purchase-approval-rule.service'
import type { PurchaseRequest } from '../types/purchase-request.types'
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
  request: PurchaseRequest
}>()

const groupedCycles = computed(() => {
  const list = props.request.approval_steps ?? []
  const map = new Map<number, PurchaseApprovalStep[]>()
  for (const step of list) {
    const arr = map.get(step.cycle) ?? []
    arr.push(step)
    map.set(step.cycle, arr)
  }
  return Array.from(map.entries())
    .map(([cycle, steps]) => ({
      cycle,
      steps: [...steps].sort((a, b) => (a.level - b.level) || (a.id - b.id)),
    }))
    .sort((a, b) => b.cycle - a.cycle)
})

const latestCycle = computed(() => groupedCycles.value[0]?.cycle ?? null)
const latestCycleSteps = computed(() => groupedCycles.value[0]?.steps ?? [])
const olderCycles = computed(() => groupedCycles.value.slice(1))

function formatStepActor(step: PurchaseApprovalStep): string {
  if (step.acted_by_name) {
    return step.acted_by_name
  }
  const parts: string[] = []
  if (step.role_name) {
    parts.push(`Role ${step.role_name}`)
  }
  if (step.user_name) {
    parts.push(step.user_name)
  }
  return parts.length > 0 ? parts.join(' / ') : 'Approver'
}

const auditSteps = computed<AuditStepperItem[]>(() => {
  const req = props.request
  const items: AuditStepperItem[] = []

  // 1. Pembuat (Creator)
  items.push({
    key: 'created',
    title: 'Dibuat',
    actor: req.created_by_name || 'Sistem',
    timestamp: req.created_at ? formatIndonesianDateTime(req.created_at) : null,
    tone: 'completed',
    icon: UserIcon,
  })

  // 2. Pengajuan (Submitter)
  if (req.submitted_by_name || req.submitted_at) {
    items.push({
      key: 'submitted',
      title: 'Diajukan',
      actor: req.submitted_by_name || '—',
      timestamp: req.submitted_at ? formatIndonesianDateTime(req.submitted_at) : null,
      tone: 'completed',
      icon: SentIcon,
    })
  } else if (req.status === 'draft' || req.status === 'revision_requested') {
    items.push({
      key: 'submitted-pending',
      title: 'Pengajuan',
      actor: req.status === 'revision_requested' ? 'Menunggu pengajuan ulang' : 'Belum diajukan',
      tone: 'active',
      icon: req.status === 'revision_requested' ? RotateClockwiseIcon : SentIcon,
    })
  }

  // 3. Approval (Multi-Level atau Single-Level)
  if (latestCycleSteps.value.length > 0) {
    for (const step of latestCycleSteps.value) {
      let tone: StepTone = 'inactive'
      let icon: unknown = Clock01Icon

      if (step.status === 'approved') {
        tone = 'completed'
        icon = CheckmarkCircle02Icon
      } else if (step.status === 'pending') {
        tone = 'active'
        icon = Clock01Icon
      } else if (step.status === 'rejected') {
        tone = 'error'
        icon = CancelCircleIcon
      } else if (step.status === 'revision_requested') {
        tone = 'active'
        icon = RotateClockwiseIcon
      }

      items.push({
        key: `approval-${step.id}`,
        title: `Lv.${step.level} · ${step.label}`,
        actor: formatStepActor(step),
        timestamp: step.acted_at ? formatIndonesianDateTime(step.acted_at) : null,
        note: step.notes || null,
        tone,
        icon,
      })
    }
  } else if (req.approved_by_name || req.approved_at) {
    items.push({
      key: 'approved',
      title: 'Disetujui',
      actor: req.approved_by_name || '—',
      timestamp: req.approved_at ? formatIndonesianDateTime(req.approved_at) : null,
      tone: 'completed',
      icon: CheckmarkCircle02Icon,
    })
  } else if (req.rejected_by_name || req.rejected_at) {
    items.push({
      key: 'rejected',
      title: 'Ditolak',
      actor: req.rejected_by_name || '—',
      timestamp: req.rejected_at ? formatIndonesianDateTime(req.rejected_at) : null,
      tone: 'error',
      icon: CancelCircleIcon,
    })
  } else if (req.status !== 'cancelled') {
    items.push({
      key: 'approval-pending',
      title: 'Persetujuan',
      actor: req.status === 'submitted' ? 'Menunggu persetujuan' : 'Belum diproses',
      tone: req.status === 'submitted' ? 'active' : 'inactive',
      icon: Clock01Icon,
    })
  }

  // 4. Status Terminal / Pemenuhan PO
  if (req.cancelled_by_name || req.cancelled_at || req.status === 'cancelled') {
    items.push({
      key: 'cancelled',
      title: 'Dibatalkan',
      actor: req.cancelled_by_name || '—',
      timestamp: req.cancelled_at ? formatIndonesianDateTime(req.cancelled_at) : null,
      tone: 'error',
      icon: CancelCircleIcon,
    })
  } else if (req.closed_by_name || req.closed_at || req.status === 'closed') {
    items.push({
      key: 'closed',
      title: 'Ditutup',
      actor: req.closed_by_name || '—',
      timestamp: req.closed_at ? formatIndonesianDateTime(req.closed_at) : null,
      tone: 'completed',
      icon: UnavailableIcon,
    })
  } else if (req.status === 'partially_ordered' || req.status === 'ordered') {
    items.push({
      key: 'ordered',
      title: req.status === 'ordered' ? 'Sudah Dipesan' : 'Dipesan Sebagian',
      actor: req.status === 'ordered' ? 'Seluruh item telah dibuatkan PO' : 'Sebagian item telah dibuatkan PO',
      tone: req.status === 'ordered' ? 'completed' : 'active',
      icon: PackageCheck,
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

const stepStatusLabel: Record<string, string> = {
  waiting: 'Menunggu Giliran',
  pending: 'Menunggu Persetujuan',
  approved: 'Disetujui',
  rejected: 'Ditolak',
  revision_requested: 'Diminta Revisi',
  superseded: 'Digantikan',
}

function badgeVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  switch (status) {
    case 'approved':
      return 'default'
    case 'rejected':
      return 'destructive'
    case 'pending':
    case 'revision_requested':
      return 'outline'
    default:
      return 'secondary'
  }
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <Alert v-if="request.revision_notes" variant="default">
      <HugeiconsIcon :icon="RotateClockwiseIcon" aria-hidden="true" />
      <AlertTitle>Dokumen Perlu Revisi</AlertTitle>
      <AlertDescription class="whitespace-pre-wrap text-xs">
        {{ request.revision_notes }}
      </AlertDescription>
    </Alert>

    <section class="overflow-hidden rounded-xl border bg-card">
      <header class="flex flex-wrap items-center justify-between gap-2 border-b bg-primary/5 px-4 py-2.5">
        <div class="flex items-center gap-2">
          <HugeiconsIcon :icon="SecurityCheckIcon" class="size-4 text-primary" aria-hidden="true" />
          <h3 class="text-sm font-semibold">Jejak Audit &amp; Persetujuan</h3>
        </div>
        <Badge v-if="olderCycles.length > 0 && latestCycle !== null" variant="secondary" class="text-[11px] tabular-nums">
          Siklus #{{ latestCycle }}
        </Badge>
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

      <div v-if="olderCycles.length > 0" class="flex flex-col gap-2.5 border-t bg-muted/15 px-4 py-3">
        <p class="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          Riwayat Siklus Sebelumnya
        </p>
        <div
          v-for="cycleGroup in olderCycles"
          :key="cycleGroup.cycle"
          class="flex flex-col gap-1.5"
        >
          <p class="text-xs font-medium text-muted-foreground tabular-nums">
            Pengajuan #{{ cycleGroup.cycle }}
          </p>
          <div class="flex flex-col gap-1.5">
            <div
              v-for="step in cycleGroup.steps"
              :key="step.id"
              class="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2 text-xs"
            >
              <div class="min-w-0">
                <p class="font-medium text-foreground tabular-nums">
                  Lv.{{ step.level }} · {{ step.label }}
                  <span class="font-normal text-muted-foreground"> — {{ formatStepActor(step) }}</span>
                </p>
                <p v-if="step.acted_at" class="text-[11px] text-muted-foreground tabular-nums">
                  {{ formatIndonesianDateTime(step.acted_at) }}
                </p>
                <p v-if="step.notes" class="mt-0.5 italic text-muted-foreground">
                  "{{ step.notes }}"
                </p>
              </div>
              <Badge :variant="badgeVariant(step.status)" class="shrink-0 text-[11px]">
                {{ stepStatusLabel[step.status] ?? step.status }}
              </Badge>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
