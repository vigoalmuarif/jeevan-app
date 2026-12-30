import { Landmark } from '@lucide/vue'
import type { MenuNode } from '@/core/types/menu.types'

export const financeMenu: MenuNode = {
  key: 'finance.cash_bank',
  label: 'Kas & Bank',
  icon: Landmark,
  routeName: 'finance.cash_bank.index',
}
