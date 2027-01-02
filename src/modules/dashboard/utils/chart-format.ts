export function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export interface TooltipSeriesRow {
  label: string
  value: string
  color: string
}

/**
 * Builder tooltip aman (XSS-escaped) dengan gaya konsisten shadcn-vue & tabular-nums.
 */
export function buildChartTooltipHtml(
  title: string,
  rows: TooltipSeriesRow[],
  footnote?: string,
): string {
  const safeTitle = escapeHtml(title)
  const rowsHtml = rows
    .map(
      (row) => `
        <div class="flex items-center justify-between gap-4 leading-none">
          <div class="flex items-center gap-2 text-muted-foreground">
            <span class="size-2 shrink-0 rounded-[2px]" style="background:${escapeHtml(row.color)}"></span>
            <span>${escapeHtml(row.label)}</span>
          </div>
          <span class="font-sans font-semibold text-foreground tabular-nums">${escapeHtml(row.value)}</span>
        </div>
      `,
    )
    .join('')

  const footHtml = footnote
    ? `<div class="mt-1.5 border-t border-border/50 pt-1.5 text-[11px] text-muted-foreground tabular-nums">${escapeHtml(footnote)}</div>`
    : ''

  return `
    <div class="min-w-40 rounded-lg border border-border/60 bg-background/95 px-3 py-2.5 text-xs shadow-lg backdrop-blur-xs">
      <div class="mb-2 font-medium text-foreground">${safeTitle}</div>
      <div class="flex flex-col gap-1.5">${rowsHtml}</div>
      ${footHtml}
    </div>
  `
}

export function formatCompactAxis(value: number): string {
  const abs = Math.abs(value)
  if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}M`
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}jt`
  if (abs >= 1_000) return `${Math.round(value / 1_000)}rb`
  return String(Math.round(value))
}

const MONTHS_SHORT_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

export function formatDateRangeBadge(dateFrom: string, dateTo: string): string {
  const formatSingle = (iso: string): string => {
    const parts = iso.split('-')
    if (parts.length !== 3) return iso
    const y = Number(parts[0])
    const m = Number(parts[1])
    const d = Number(parts[2])
    return `${d} ${MONTHS_SHORT_ID[m - 1] ?? m} ${y}`
  }

  if (dateFrom === dateTo) {
    return formatSingle(dateFrom)
  }
  return `${formatSingle(dateFrom)} – ${formatSingle(dateTo)}`
}
