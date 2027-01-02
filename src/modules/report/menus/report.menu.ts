import { FileBarChart2 } from '@lucide/vue'
import type { MenuNode } from '@/core/types/menu.types'

export const reportMenu: MenuNode = {
  key: 'reports',
  label: 'Laporan',
  icon: FileBarChart2,
  routeName: 'reports.index',
}
