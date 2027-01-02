// composables/useBreadcrumb.ts
import { computed } from 'vue'
import { useRoute } from 'vue-router'

const REPORT_HUB_CHILD_ROUTES = new Set<string>([
  'finance.profit_loss.index',
  'finance.accounting_export.index',
  'inventory.stock-card.index',
  'purchase.ap-aging.index',
  'purchase.analytics.index',
  'sales.reports.kitchen_voids.index',
])

export function useBreadcrumb() {
  const route = useRoute()

  const breadcrumbs = computed(() => {
    const matched = route.matched
      .filter(r => r.meta?.breadcrumb)
      .map(r => ({
        label: r.meta.breadcrumb as string,
        path: r.path || '/',
      }))

    const routeName = typeof route.name === 'string' ? route.name : ''
    if (REPORT_HUB_CHILD_ROUTES.has(routeName)) {
      const leaf = matched[matched.length - 1]
      return [
        { label: 'Laporan', path: '/reports' },
        ...(leaf ? [leaf] : []),
      ]
    }

    return matched
  })

  return { breadcrumbs }
}