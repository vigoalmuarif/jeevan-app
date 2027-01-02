import { h, type Ref } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import { HugeiconsIcon } from '@hugeicons/vue'
import { CheckmarkCircle01Icon } from '@hugeicons/core-free-icons'
import { Badge } from '@/components/ui/badge'
import { plainColumn, sortableColumn } from '@/lib/data-table-column'
import type { AuthPosDevice } from '@/core/types/auth.types'
import type { PosDeviceItem, PosDeviceStatus } from '../types/pos-device.types'
import DataTablePosDeviceAction from '../pages/device/DataTablePosDeviceAction.vue'

interface PosDeviceColumnOptions {
  currentDevice: Ref<AuthPosDevice | null>
  canManage: Ref<boolean>
  onDetail: (row: PosDeviceItem) => void
  onEdit: (row: PosDeviceItem) => void
  onRegeneratePairing: (row: PosDeviceItem) => void
  onUnbindCustomerDisplay: (row: PosDeviceItem) => void
  onUnbind: (row: PosDeviceItem) => void
  onSuspend: (row: PosDeviceItem) => void
  onResume: (row: PosDeviceItem) => void
  onRevoke: (row: PosDeviceItem) => void
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d)
}

function statusBadgeVariant(
  status: PosDeviceStatus,
): 'default' | 'secondary' | 'destructive' | 'outline' {
  switch (status) {
    case 'active':
      return 'default'
    case 'pending':
      return 'secondary'
    case 'suspended':
      return 'outline'
    case 'revoked':
      return 'destructive'
  }
}

export const posDeviceColumns = (
  options: PosDeviceColumnOptions,
): ColumnDef<PosDeviceItem, unknown>[] => [
  sortableColumn<PosDeviceItem>('name', 'Perangkat', {
    cell: ({ row }) => {
      const item = row.original
      const isCurrent = options.currentDevice.value?.id === item.id
      return h('div', { class: 'flex flex-col gap-0.5' }, [
        h('div', { class: 'flex flex-wrap items-center gap-1.5' }, [
          h('span', { class: 'font-medium text-foreground' }, item.name),
          h(
            Badge,
            { variant: 'outline', class: 'text-[10px] tabular-nums' },
            () => item.code,
          ),
          isCurrent
            ? h(
                Badge,
                { variant: 'secondary', class: 'gap-1 text-[10px]' },
                () => [
                  h(HugeiconsIcon, {
                    icon: CheckmarkCircle01Icon,
                    class: 'size-3',
                    'aria-hidden': 'true',
                  }),
                  'Perangkat Ini',
                ],
              )
            : null,
          item.customer_display
            ? h(
                Badge,
                {
                  variant: 'outline',
                  class:
                    'gap-1 text-[10px] border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
                  title: `Tablet Customer terhubung sejak ${formatDateTime(item.customer_display.paired_at)}`,
                },
                () => 'Tablet CFD',
              )
            : null,
        ]),
        item.notes
          ? h('span', { class: 'text-[11px] text-muted-foreground' }, item.notes)
          : null,
      ])
    },
  }),

  plainColumn<PosDeviceItem>('branch', 'Cabang', (r) => r.branch?.name ?? '—', {
    cell: ({ row }) => h('span', { class: 'text-xs' }, row.original.branch?.name ?? '—'),
  }),

  sortableColumn<PosDeviceItem>('status', 'Status', {
    cell: ({ row }) =>
      h(
        Badge,
        { variant: statusBadgeVariant(row.original.status), class: 'text-[11px]' },
        () => row.original.status_label,
      ),
  }),

  plainColumn<PosDeviceItem>(
    'environment',
    'Lingkungan & IP',
    (r) => r.last_ip_address ?? '',
    {
      cell: ({ row }) => {
        const item = row.original
        const envText = item.device_fingerprint_meta
          ? `${item.device_fingerprint_meta.os_family ?? '-'} · ${item.device_fingerprint_meta.browser_family ?? '-'}`
          : 'Belum terikat'

        return h('div', { class: 'flex flex-col gap-0.5 text-xs text-muted-foreground' }, [
          h('span', { class: 'capitalize text-foreground' }, envText),
          item.last_ip_address
            ? h('span', { class: 'text-[11px] tabular-nums' }, item.last_ip_address)
            : null,
        ])
      },
    },
  ),

  sortableColumn<PosDeviceItem>('last_seen_at', 'Kasir / Terakhir Aktif', {
    cell: ({ row }) => {
      const item = row.original
      return h('div', { class: 'flex flex-col gap-0.5 text-xs' }, [
        h('span', { class: 'font-medium text-foreground' }, item.active_user?.name ?? '—'),
        h(
          'span',
          { class: 'text-[11px] text-muted-foreground tabular-nums' },
          formatDateTime(item.last_seen_at),
        ),
      ])
    },
  }),

  {
    id: 'actions',
    enableHiding: false,
    cell: ({ row }) =>
      h(
        'div',
        { class: 'relative flex justify-end' },
        h(DataTablePosDeviceAction, {
          row: row.original,
          canManage: options.canManage.value,
          onDetail: options.onDetail,
          onEdit: options.onEdit,
          onRegeneratePairing: options.onRegeneratePairing,
          onUnbindCustomerDisplay: options.onUnbindCustomerDisplay,
          onUnbind: options.onUnbind,
          onSuspend: options.onSuspend,
          onResume: options.onResume,
          onRevoke: options.onRevoke,
        }),
      ),
  },
]
