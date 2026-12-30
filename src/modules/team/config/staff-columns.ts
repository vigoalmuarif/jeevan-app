import { h } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import ColumnStatus from '@/components/ColumnStatus.vue'
import { Badge } from '@/components/ui/badge'
import { actionColumn, plainColumn, sortableColumn } from '@/lib/data-table-column'
import StaffTableAction from '../components/StaffTableAction.vue'
import type { StaffItem } from '../types/staff.types'

type StaffActions = {
  currentUserId?: number | null
  onDetail: (staff: StaffItem) => void
  onEdit: (staff: StaffItem) => void
  onResetPassword: (staff: StaffItem) => void
  onPosPin: (staff: StaffItem) => void
  onForceLogout: (staff: StaffItem) => void
  onDelete: (staff: StaffItem) => void
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase()
  return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase()
}

function formatDateTime(value?: string | null): string {
  if (!value) return 'Belum pernah'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export const staffColumns = (action: StaffActions): ColumnDef<StaffItem, any>[] => {
  return [
    sortableColumn<StaffItem>('name', 'Staf', {
      cell: ({ row }) => {
        const staff = row.original
        const isSelf = action.currentUserId != null && Number(action.currentUserId) === Number(staff.id)

        return h('div', { class: 'flex items-center gap-3' }, [
          h(
            'div',
            {
              class:
                'flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary',
            },
            getInitials(staff.name),
          ),
          h('div', { class: 'min-w-0' }, [
            h('div', { class: 'flex items-center gap-1.5' }, [
              h('span', { class: 'truncate font-medium text-foreground' }, staff.name),
              isSelf
                ? h(Badge, { variant: 'secondary', class: 'px-1.5 py-0 text-[10px]' }, () => 'Anda')
                : null,
            ]),
            h(
              'p',
              { class: 'truncate text-xs text-muted-foreground' },
              `@${staff.username} · ${staff.email}`,
            ),
          ]),
        ])
      },
    }),

    plainColumn<StaffItem>('role', 'Role', (row) => row.role?.display_name ?? '-', {
      cell: ({ row }) => {
        const role = row.original.role
        if (!role) {
          return h('span', { class: 'text-xs text-muted-foreground italic' }, 'Tanpa Role')
        }

        let badgeClass = 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300'
        if (role.name === 'owner') {
          badgeClass = 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300'
        } else if (role.name === 'manager') {
          badgeClass = 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300'
        } else if (role.name === 'kasir' || role.name === 'staff_outlet') {
          badgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300'
        } else if (role.name === 'gudang' || role.name === 'purchasing') {
          badgeClass = 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300'
        }

        return h(
          Badge,
          { variant: 'outline', class: `font-medium ${badgeClass}` },
          () => role.display_name,
        )
      },
    }),

    plainColumn<StaffItem>('locations', 'Akses Lokasi', (row) => (row.is_all_branches ? 'Semua Lokasi' : ''), {
      cell: ({ row }) => {
        const staff = row.original
        if (staff.is_all_branches) {
          return h(
            Badge,
            {
              variant: 'outline',
              class: 'font-medium bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300',
            },
            () => 'Semua Cabang & Gudang',
          )
        }

        const branchBadges = staff.branches.slice(0, 2).map((b) =>
          h(Badge, { variant: 'outline', class: 'text-[11px] font-normal' }, () => b.name),
        )
        const warehouseBadges = staff.warehouses.slice(0, 1).map((w) =>
          h(Badge, { variant: 'outline', class: 'border-dashed text-[11px] font-normal' }, () => w.name),
        )
        const totalLoc = staff.branches.length + staff.warehouses.length
        const shown = branchBadges.length + warehouseBadges.length

        if (totalLoc === 0) {
          return h('span', { class: 'text-xs text-muted-foreground italic' }, 'Belum diatur')
        }

        return h('div', { class: 'flex flex-wrap items-center gap-1' }, [
          ...branchBadges,
          ...warehouseBadges,
          totalLoc > shown
            ? h(Badge, { variant: 'secondary', class: 'text-[11px] font-normal' }, () => `+${totalLoc - shown}`)
            : null,
        ])
      },
    }),

    plainColumn<StaffItem>('pos_pin', 'PIN POS', (row) => row.pos_pin_enabled, {
      cell: ({ row }) => {
        const staff = row.original
        if (!staff.can_use_pos) {
          return h('span', { class: 'text-xs text-muted-foreground' }, 'Non-POS')
        }
        if (staff.pos_pin_enabled && staff.has_pos_pin) {
          return h(
            Badge,
            {
              variant: 'outline',
              class: 'font-medium bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300',
            },
            () => 'Aktif',
          )
        }
        if (staff.has_pos_pin) {
          return h(Badge, { variant: 'outline', class: 'text-muted-foreground' }, () => 'Nonaktif')
        }
        return h(
          Badge,
          { variant: 'outline', class: 'border-dashed text-muted-foreground font-normal' },
          () => 'Belum Diatur',
        )
      },
    }),

    plainColumn<StaffItem>('is_active', 'Status', (row) => row.is_active, {
      cell: ({ row }) =>
        h(
          'div',
          { class: 'relative w-fit' },
          h(ColumnStatus, {
            status: row.original.is_active,
            onExpand: row.toggleExpanded,
          }),
        ),
    }),

    sortableColumn<StaffItem>('last_login_at', 'Login Terakhir', {
      cell: ({ row }) => {
        const staff = row.original
        return h('div', { class: 'flex flex-col gap-1' }, [
          h(
            'span',
            { class: 'text-xs text-muted-foreground tabular-nums' },
            formatDateTime(staff.last_login_at),
          ),
          staff.has_active_session
            ? h(
                Badge,
                {
                  variant: 'outline',
                  class:
                    'w-fit px-1.5 py-0 text-[10px] font-medium bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300',
                },
                () => 'Sesi Aktif',
              )
            : null,
        ])
      },
    }),

    actionColumn<StaffItem>(StaffTableAction, {
      onDetail: (val) => action.onDetail(val),
      onEdit: (val) => action.onEdit(val),
      onResetPassword: (val) => action.onResetPassword(val),
      onPosPin: (val) => action.onPosPin(val),
      onForceLogout: (val) => action.onForceLogout(val),
      onDelete: (val) => action.onDelete(val),
    }),
  ]
}
