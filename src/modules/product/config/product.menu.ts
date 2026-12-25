import {
  BadgePercent,
  Bookmark,
  BookOpenText,
  FlaskConical,
  List,
  Package,
  Ruler,
  SlidersHorizontal,
  Tag,
} from '@lucide/vue'
import type { MenuNode } from '@/core/types/menu.types'

export const productMenu: MenuNode = {
  key: 'product',
  label: 'Produk',
  icon: Package,
  module: 'product',
  children: [
    {
      key: 'product.list',
      label: 'Daftar Produk',
      icon: List,
      routeName: 'products.index',
      permission: 'product.view',
    },
    {
      key: 'product.bundles',
      label: 'Paket & Combo',
      icon: Package,
      routeName: 'products.bundles.index',
      permission: 'product.view',
    },
    {
      key: 'product.raw-materials',
      label: 'Bahan Baku',
      icon: FlaskConical,
      routeName: 'products.raw-materials.index',
      permission: 'product.view',
    },
    {
      key: 'product.recipes',
      label: 'Resep & BOM',
      icon: BookOpenText,
      routeName: 'products.recipes.index',
      permission: 'product.view',
    },
    {
      key: 'product.categories',
      label: 'Kategori',
      icon: Tag,
      routeName: 'products.categories.index',
      permission: 'product.category.view',
    },
    {
      key: 'product.modifiers',
      label: 'Modifier & Topping',
      icon: SlidersHorizontal,
      routeName: 'products.modifiers.index',
      permission: 'product.view',
    },
    {
      key: 'product.price_lists',
      label: 'Daftar Harga',
      icon: BadgePercent,
      routeName: 'products.price-lists.index',
      permission: 'product.view',
    },
    {
      key: 'product.units',
      label: 'Satuan',
      icon: Ruler,
      routeName: 'products.units.index',
      permission: 'product.unit.view',
    },
    {
      key: 'product.brands',
      label: 'Merek',
      icon: Bookmark,
      routeName: 'products.brands.index',
      permission: 'product.brand.view',
    },
  ],
}
