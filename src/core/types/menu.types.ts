import type { Component } from 'vue'

export interface MenuNode {
  key: string
  label: string
  icon?: Component
  routeName?: string        // null = parent group (tidak navigable)
  module?: string           // key module yang harus aktif
  permission?: string       // permission yang harus dimiliki
  openInNewTab?: boolean    // buka di tab browser baru (mis. Kasir POS, KDS)
  children?: MenuNode[]
  order?: number
}

export interface MenuSection {
  key: string
  label: string
  items: MenuNode[]
}
