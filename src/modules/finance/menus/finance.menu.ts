import { Landmark } from '@lucide/vue'
import type { MenuNode } from '@/core/types/menu.types'

export const financeMenu: MenuNode = {
  key: 'finance',
  label: 'Keuangan',
  icon: Landmark,
  children: [
    {
      key: 'finance.cash_bank',
      label: 'Kas & Bank',
      routeName: 'finance.cash_bank.index',
    },
    {
      key: 'finance.cash_categories',
      label: 'Kategori Biaya',
      routeName: 'finance.cash_categories.index',
    },
  ],
}
