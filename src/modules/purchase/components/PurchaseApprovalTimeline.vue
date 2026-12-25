<script setup lang="ts">
import { computed } from 'vue'
import {
  CancelCircleIcon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  RotateClockwiseIcon,
  SecurityCheckIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import type { PurchaseApprovalStep } from '../services/purchase-approval-rule.service'
import { formatIndonesianDateTime } from '../utils/purchase-format'

const props = defineProps<{
  steps?: PurchaseApprovalStep[]
  revisionNotes?: string | null
}>()

const groupedByCycle = computed(() => {
  const list = props.steps ?? []
  const map = new Map<number, PurchaseApprovalStep[]>()
  for (const s of list) {
    const arr = map.get(s.cycle) ?? []
    arr.push(s)
    map.set(s.cycle, arr)
  }
  return Array.from(map.entries()).sort((a, b) => b[0] - a[0])
})

const statusLabel: Record<string, string> = {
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
  <div v-if="revisionNotes || (steps && steps.length > 0)" class="flex flex-col gap-3">
    <!-- Banner Catatan Revisi -->
    <Alert v-if="revisionNotes" variant="default">
      <HugeiconsIcon :icon="RotateClockwiseIcon" aria-hidden="true" />
      <AlertTitle>Dokumen Perlu Revisi</AlertTitle>
      <AlertDescription class="whitespace-pre-wrap text-xs">
        {{ revisionNotes }}
      </AlertDescription>
    </Alert>

    <!-- Stepper / Timeline Approval -->
    <section v-if="steps && steps.length > 0" class="overflow-hidden rounded-xl border">
      <header class="flex items-center gap-2 bg-primary/5 px-4 py-2.5">
        <HugeiconsIcon :icon="SecurityCheckIcon" class="size-4 text-primary" aria-hidden="true" />
        <h3 class="text-sm font-semibold">Alur Persetujuan Berjenjang</h3>
      </header>
      <div class="flex flex-col gap-3 divide-y p-3 sm:p-4">
        <div
          v-for="[cycle, cycleSteps] in groupedByCycle"
          :key="cycle"
          class="flex flex-col gap-2 pt-2 first:pt-0"
        >
          <p v-if="groupedByCycle.length > 1" class="text-[11px] font-medium uppercase tracking-wide text-muted-foreground tabular-nums">
            Pengajuan #{{ cycle }}
          </p>
          <div class="flex flex-col gap-2">
            <div
              v-for="step in cycleSteps"
              :key="step.id"
              class="flex flex-wrap items-start justify-between gap-2 rounded-lg border bg-card p-2.5 text-xs"
            >
              <div class="flex min-w-0 items-start gap-2.5">
                <HugeiconsIcon
                  v-if="step.status === 'approved'"
                  :icon="CheckmarkCircle02Icon"
                  class="mt-0.5 size-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <HugeiconsIcon
                  v-else-if="step.status === 'rejected'"
                  :icon="CancelCircleIcon"
                  class="mt-0.5 size-4 shrink-0 text-destructive"
                  aria-hidden="true"
                />
                <HugeiconsIcon
                  v-else-if="step.status === 'revision_requested'"
                  :icon="RotateClockwiseIcon"
                  class="mt-0.5 size-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <HugeiconsIcon
                  v-else
                  :icon="Clock01Icon"
                  class="mt-0.5 size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <div class="min-w-0">
                  <p class="font-medium text-foreground tabular-nums">
                    Level {{ step.level }} · {{ step.label }}
                  </p>
                  <p class="text-muted-foreground">
                    Approver:
                    <span v-if="step.role_name">Role {{ step.role_name }}</span>
                    <span v-if="step.role_name && step.user_name"> / </span>
                    <span v-if="step.user_name">{{ step.user_name }}</span>
                  </p>
                  <p v-if="step.acted_by_name" class="mt-0.5 text-muted-foreground">
                    Diproses oleh <strong class="text-foreground">{{ step.acted_by_name }}</strong>
                    <span v-if="step.acted_at"> · {{ formatIndonesianDateTime(step.acted_at) }}</span>
                  </p>
                  <p v-if="step.notes" class="mt-1 italic text-foreground">
                    "{{ step.notes }}"
                  </p>
                </div>
              </div>
              <Badge :variant="badgeVariant(step.status)" class="shrink-0 text-[11px]">
                {{ statusLabel[step.status] ?? step.status }}
              </Badge>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
