import { computed, type MaybeRefOrGetter, toValue } from 'vue'

export interface StockLocationOptionItem {
  id: number
  name: string
  code?: string | null
  type?: string
  is_system_outlet?: boolean
  warehouse_role?: string
  branch_id?: number | null
  branch_ids?: number[]
}

export function useStockLocationOptions<T extends StockLocationOptionItem>(
  locations: MaybeRefOrGetter<T[]>,
  serverHasPhysical?: MaybeRefOrGetter<boolean | undefined>,
) {
  const list = computed(() => toValue(locations) ?? [])

  const hasPhysicalWarehouses = computed(() => {
    const flag = toValue(serverHasPhysical)
    if (typeof flag === 'boolean') return flag
    if (list.value.some(w => w.is_system_outlet !== undefined)) {
      return list.value.some(w => w.is_system_outlet === false)
    }
    return list.value.some(w => w.warehouse_role && w.warehouse_role !== 'pos_primary')
  })

  const outletLocations = computed(() =>
    list.value.filter(w => w.is_system_outlet === true),
  )

  const physicalWarehouses = computed(() =>
    list.value.filter(w => w.is_system_outlet !== true),
  )

  const locationLabel = computed(() =>
    hasPhysicalWarehouses.value ? 'Lokasi Stok' : 'Outlet',
  )

  function formatOptionLabel(item: T): string {
    return item.code ? `${item.name} (${item.code})` : item.name
  }

  function resolveDefaultLocationId(activeBranchId?: number | null): string {
    if (list.value.length === 1 && list.value[0]) {
      return String(list.value[0].id)
    }
    if (hasPhysicalWarehouses.value) {
      return ''
    }
    if (activeBranchId) {
      const match = list.value.find(
        w =>
          Number(w.branch_id) === Number(activeBranchId)
          || w.branch_ids?.some(id => Number(id) === Number(activeBranchId)),
      )
      if (match) return String(match.id)
    }
    if (outletLocations.value.length === 1 && outletLocations.value[0]) {
      return String(outletLocations.value[0].id)
    }
    return ''
  }

  function formatLocationGroupLabel(item: T): string {
    if (item.is_system_outlet) {
      return 'Etalase / Outlet'
    }
    if (item.warehouse_role === 'distribution_center' || item.type === 'distribution_center') {
      return 'Gudang Pusat (DC)'
    }
    return 'Gudang Cabang'
  }

  return {
    hasPhysicalWarehouses,
    outletLocations,
    physicalWarehouses,
    locationLabel,
    formatOptionLabel,
    formatLocationGroupLabel,
    resolveDefaultLocationId,
  }
}
