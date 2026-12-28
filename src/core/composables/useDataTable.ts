import { computed, onScopeDispose, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import {
  useVueTable,
  getCoreRowModel,
  type ColumnDef,
  type PaginationState,
  type SortingState,
  type VisibilityState,
} from '@tanstack/vue-table'
import { watchDebounced } from '@vueuse/core'
import axios from 'axios'
import api from '../api/axios'
import { normalizeError, type NormalizedError } from '@/lib/errors'
import type { DataTableFilterDef, ServerTableResponse } from '../types/data-table.types'

interface UseDataTableOptions<T> {
  endpoint: string
  columns: MaybeRefOrGetter<ColumnDef<T, any>[]>
  initialPerPage?: number
  initialColumnVisibility?: VisibilityState
  filters?: DataTableFilterDef[]
  extraParams?: MaybeRefOrGetter<Record<string, unknown>>
  onResponse?: (response: ServerTableResponse<T> & Record<string, unknown>) => void
}

export function useDataTable<T>(options: UseDataTableOptions<T>) {
  const data = ref([]) as Ref<T[]>
  const loading = ref(false)
  const total = ref(0)
  const search = ref('')
  const failedFetch = ref(false)
  const fetchError = ref<NormalizedError | null>(null)

  const pagination = ref<PaginationState>({
    pageIndex: 0,
    pageSize: options.initialPerPage ?? 15,
  })
  const sorting = ref<SortingState>([])
  const columnVisibility = ref<VisibilityState>({ ...(options.initialColumnVisibility ?? {}) })

  let activeController: AbortController | null = null
  let requestSeq = 0
  let suppressPaginationFetch = false

  const filterParams = computed(() => {
    const result: Record<string, unknown> = {}
    for (const f of options.filters ?? []) {
      const v = f.value.value
      if (v !== undefined && v !== null && v !== '') result[f.id] = v
    }
    return result
  })

  function buildSortParam(): string | undefined {
    if (sorting.value.length === 0) return undefined
    const [s] = sorting.value
    return `${s?.desc ? '-' : ''}${s?.id}`
  }

  async function fetchData() {
    if (activeController) {
      activeController.abort()
    }
    const controller = new AbortController()
    activeController = controller
    const seq = ++requestSeq

    loading.value = true
    try {
      const { data: response } = await api.get<ServerTableResponse<T>>(options.endpoint, {
        signal: controller.signal,
        params: {
          ...(toValue(options.extraParams) ?? {}),
          page: pagination.value.pageIndex + 1,
          per_page: pagination.value.pageSize,
          sort: buildSortParam(),
          filter: {
            ...(search.value ? { search: search.value } : {}),
            ...filterParams.value,
          },
        },
      })
      if (seq !== requestSeq) return
      data.value = response.data
      total.value = response.meta.total
      failedFetch.value = false
      fetchError.value = null
      options.onResponse?.(response as ServerTableResponse<T> & Record<string, unknown>)
    } catch (e) {
      if (axios.isCancel(e) || (e as { name?: string })?.name === 'CanceledError' || seq !== requestSeq) {
        return
      }
      failedFetch.value = true
      fetchError.value = normalizeError(e)
    } finally {
      if (seq === requestSeq) {
        loading.value = false
      }
    }
  }

  onScopeDispose(() => {
    activeController?.abort()
  })

  const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pagination.value.pageSize)))

  const table = useVueTable({
    get data() { return data.value },
    get columns() { return toValue(options.columns) },
    state: {
      get pagination() { return pagination.value },
      get sorting() { return sorting.value },
      get columnVisibility() { return columnVisibility.value },
    },
    manualPagination: true,
    manualSorting: true,
    manualFiltering: true,
    get pageCount() { return pageCount.value },
    onPaginationChange: (updater) => {
      pagination.value = typeof updater === 'function' ? updater(pagination.value) : updater
    },
    onSortingChange: (updater) => {
      sorting.value = typeof updater === 'function' ? updater(sorting.value) : updater
      if (pagination.value.pageIndex !== 0) {
        suppressPaginationFetch = true
        pagination.value.pageIndex = 0
      }
    },
    onColumnVisibilityChange: (updater) => {
      columnVisibility.value = typeof updater === 'function' ? updater(columnVisibility.value) : updater
    },
    getCoreRowModel: getCoreRowModel(),
  })

  watch(
    [() => pagination.value.pageIndex, () => pagination.value.pageSize, sorting],
    () => {
      if (suppressPaginationFetch) {
        suppressPaginationFetch = false
        return
      }
      void fetchData()
    },
    { deep: true },
  )

  watch([filterParams, () => toValue(options.extraParams)], () => {
    if (pagination.value.pageIndex !== 0) {
      suppressPaginationFetch = true
      pagination.value.pageIndex = 0
    }
    void fetchData()
  }, { deep: true })

  watchDebounced(search, () => {
    if (pagination.value.pageIndex !== 0) {
      suppressPaginationFetch = true
      pagination.value.pageIndex = 0
    }
    void fetchData()
  }, { debounce: 400 })

  void fetchData()

  function clearFilter(id: string) {
    const f = options.filters?.find((x) => x.id === id)
    if (f) f.value.value = undefined
  }

  function clearAllFilters() {
    options.filters?.forEach((f) => { f.value.value = undefined })
    search.value = ''
  }

  return {
    table, loading, total, search,
    filters: options.filters ?? [],
    refetch: fetchData, data,
    clearFilter,
    clearAllFilters,
    failedFetch,
    fetchError,
  }
}
