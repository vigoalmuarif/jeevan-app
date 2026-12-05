import { computed } from 'vue'
import { useAuthStore } from '../stores/auth.store'
import type { MenuNode, MenuSection } from '../types/menu.types'
import { useMerchantStore } from '../stores/merchant.store'
import { appMenuSections } from '../config/menu'

/**
 * useMenu — composable untuk build filtered menu sections & tree.
 *
 * Logic:
 * 1. Setiap node dicek visibilitasnya (module gate + permission gate)
 * 2. Node group (tanpa routeName) disembunyikan jika semua children tidak visible
 * 3. Section disembunyikan jika semua items di dalamnya tidak visible
 * 4. Reaktif terhadap perubahan auth store & merchant store
 */
export function useMenu() {
  const auth = useAuthStore()
  const merchant = useMerchantStore()

  function isVisible(node: MenuNode): boolean {
    if (node.module && !merchant.hasModule(node.module)) return false
    if (node.permission && !auth.hasPermission(node.permission)) return false
    return true
  }

  function filterTree(nodes: MenuNode[]): MenuNode[] {
    return nodes.reduce<MenuNode[]>((acc, node) => {
      if (!isVisible(node)) return acc

      if (node.children?.length) {
        const visibleChildren = filterTree(node.children)

        // Group tanpa children visible dan tanpa routeName → sembunyikan
        if (visibleChildren.length === 0 && !node.routeName) return acc

        acc.push({ ...node, children: visibleChildren })
        return acc
      }

      acc.push(node)
      return acc
    }, [])
  }

  const sections = computed((): MenuSection[] =>
    appMenuSections
      .map((section) => ({
        ...section,
        items: filterTree(section.items),
      }))
      .filter((section) => section.items.length > 0),
  )

  const menu = computed((): MenuNode[] =>
    sections.value.flatMap((section) => section.items),
  )

  return { sections, menu }
}
