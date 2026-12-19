import type { ComputedRef } from 'vue'

export function useReportPagination<T>(rows: ComputedRef<readonly T[]>, initialSize = 25) {
  const page = ref(1)
  const pageSize = ref(initialSize)
  const pageRows = computed(() => {
    const start = (page.value - 1) * pageSize.value
    return rows.value.slice(start, start + pageSize.value)
  })

  watch(rows, () => { page.value = 1 })

  function setPage(value: number) {
    const lastPage = Math.max(1, Math.ceil(rows.value.length / pageSize.value))
    page.value = Math.max(1, Math.min(value, lastPage))
  }

  function setPageSize(value: number) {
    pageSize.value = value
    page.value = 1
  }

  return { page, pageSize, pageRows, setPage, setPageSize }
}
