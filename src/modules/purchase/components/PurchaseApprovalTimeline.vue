<script setup lang="ts">
import { computed } from 'vue'
import { CheckCircle2, Clock, RotateCcw, ShieldCheck, XCircle } from '@lucide/vue'
import { Badge } from '@/components/ui/badge'
import type { PurchaseApprovalStep } from '../services/purchase-approval-rule.service'

const props = defineProps<{
  steps?: PurchaseApprovalStep[]
  revisionNotes?: string | null
}>()

const dateTimeFormat = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium',
  timeStyle: 'short',
})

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

function badgeClass(status: string): string {
  switch (status) {
    case 'approved':
      return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
    case 'pending':
      return 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
    case 'rejected':
      return 'border-destructive/40 bg-destructive/10 text-destructive'
    case 'revision_requested':
      return 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300'
    default:
      return 'text-muted-foreground'
  }
}
</script>

<template>
  <div v-if="revisionNotes || (steps && steps.length > 0)" class="space-y-3">
    <!-- Banner Catatan Revisi -->
    <div
      v-if="revisionNotes"
      class="flex items-start gap-3 rounded-xl border border-orange-500/30 bg-orange-500/5 p-3.5 text-sm text-orange-900 dark:text-orange-200"
    >
      <RotateCcw class="mt-0.5 size-4 shrink-0 text-orange-600 dark:text-orange-400" />
      <div>
        <p class="font-medium">Dokumen Perlu Revisi</p>
        <p class="mt-0.5 text-xs whitespace-pre-wrap">{{ revisionNotes }}</p>
      </div>
    </div>

    <!-- Stepper / Timeline Approval -->
    <section v-if="steps && steps.length > 0" class="overflow-hidden rounded-xl border">
      <header class="flex items-center gap-2 bg-primary/5 px-4 py-2.5">
        <ShieldCheck class="size-4 text-primary" />
        <h3 class="text-sm font-semibold">Alur Persetujuan Berjenjang</h3>
      </header>
      <div class="divide-y p-3 sm:p-4 space-y-3">
        <div
          v-for="[cycle, cycleSteps] in groupedByCycle"
          :key="cycle"
          class="space-y-2 pt-2 first:pt-0"
        >
          <p v-if="groupedByCycle.length > 1" class="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Pengajuan #{{ cycle }}
          </p>
          <div class="space-y-2">
            <div
              v-for="step in cycleSteps"
              :key="step.id"
              class="flex flex-wrap items-start justify-between gap-2 rounded-lg border bg-card p-2.5 text-xs"
            >
              <div class="flex items-start gap-2.5 min-w-0">
                <CheckCircle2 v-if="step.status === 'approved'" class="mt-0.5 size-4 shrink-0 text-emerald-600" />
                <XCircle v-else-if="step.status === 'rejected'" class="mt-0.5 size-4 shrink-0 text-destructive" />
                <RotateCcw v-else-if="step.status === 'revision_requested'" class="mt-0.5 size-4 shrink-0 text-orange-600" />
                <Clock v-else class="mt-0.5 size-4 shrink-0 text-amber-600" />
                <div class="min-w-0">
                  <p class="font-medium text-foreground">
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
                    <span v-if="step.acted_at"> · {{ dateTimeFormat.format(new Date(step.acted_at)) }}</span>
                  </p>
                  <p v-if="step.notes" class="mt-1 italic text-foreground">
                    "{{ step.notes }}"
                  </p>
                </div>
              </div>
              <Badge variant="outline" :class="badgeClass(step.status)" class="shrink-0 text-[11px]">
                {{ statusLabel[step.status] ?? step.status }}
              </Badge>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
