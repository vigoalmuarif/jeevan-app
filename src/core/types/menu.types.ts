// core/components/sidebar/types.ts

export interface MenuNode {
  key: string
  label: string
  icon?: string
  routeName?: string        // null = parent group (tidak navigable)
  module?: string           // key module yang harus aktif
  permission?: string       // permission yang harus dimiliki
  openInNewTab?: boolean    // buka di tab browser baru (mis. Kasir POS)
  children?: MenuNode[]
  order?: number
}