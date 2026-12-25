import { h } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import { Badge } from '@/components/ui/badge'
import { actionColumn, plainColumn, sortableColumn } from '@/lib/data-table-column'
import RoleTableAction from '../components/RoleTableAction.vue'
import type { RoleItem } from '../types/role.types'

type RoleActions = {
  onDetail: (role: RoleItem) => void
  onEdit: (role: RoleItem) => void
  onDuplicate: (role: RoleItem) => void
  onDelete: (role: RoleItem) => void
}

export const roleColumns = (action: RoleActions): ColumnDef<RoleItem, any>[] => {
  return [
    sortableColumn<RoleItem>('display_name', 'Role', {
      cell: ({ row }) => {
        const role = row.original
        return h('div', { class: 'min-w-0' }, [
          h('div', { class: 'flex items-center gap-2' }, [
            h('span', { class: 'font-medium text-foreground' }, role.display_name),
            role.is_owner
              ? h(
                  Badge,
                  {
                    variant: 'outline',
                    class: 'border-purple-200 bg-purple-50 text-purple-700 text-[11px] font-medium dark:border-purple-800 dark:bg-purple-950/50 dark:text-purple-300',
                  },
                  () => 'Akses Penuh',
                )
              : null,
          ]),
          h('p', { class: 'truncate text-xs text-muted-foreground' }, role.name),
        ])
      },
    }),

    plainColumn<RoleItem>('description', 'Deskripsi', (row) => row.description || '-', {
      cell: ({ row }) =>
        h(
          'p',
          { class: 'max-w-xs truncate text-sm text-muted-foreground' },
          row.original.description || '-',
        ),
    }),

    sortableColumn<RoleItem>('is_default', 'Tipe', {
      cell: ({ row }) => {
        const isDefault = row.original.is_default
        return h(
          Badge,
          {
            variant: 'outline',
            class: isDefault
              ? 'border-sky-200 bg-sky-50 text-sky-700 font-medium dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300'
              : 'border-slate-200 bg-slate-100 text-slate-700 font-medium dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
          },
          () => (isDefault ? 'Bawaan Sistem' : 'Kustom'),
        )
      },
    }),

    plainColumn<RoleItem>('can_use_pos', 'Akses POS', (row) => row.can_use_pos, {
      cell: ({ row }) =>
        row.original.can_use_pos
          ? h(
              Badge,
              {
                variant: 'outline',
                class: 'border-emerald-200 bg-emerald-50 text-emerald-700 font-medium dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300',
              },
              () => 'Kasir / POS',
            )
          : h('span', { class: 'text-xs text-muted-foreground' }, 'Non-POS'),
    }),

    sortableColumn<RoleItem>('permissions_count', 'Hak Akses', {
      cell: ({ row }) => {
        const role = row.original
        if (role.is_owner) {
          return h('span', { class: 'text-xs font-medium text-foreground' }, 'Semua Izin')
        }
        const count = role.permissions_count ?? role.permissions?.length ?? 0
        return h('span', { class: 'text-sm font-medium tabular-nums text-foreground' }, `${count} izin`)
      },
    }),

    sortableColumn<RoleItem>('users_count', 'Staf', {
      cell: ({ row }) => {
        const count = row.original.users_count ?? 0
        return h('span', { class: 'text-sm tabular-nums text-muted-foreground' }, `${count} orang`)
      },
    }),

    actionColumn<RoleItem>(RoleTableAction, {
      onDetail: (val) => action.onDetail(val),
      onEdit: (val) => action.onEdit(val),
      onDuplicate: (val) => action.onDuplicate(val),
      onDelete: (val) => action.onDelete(val),
    }),
  ]
}
