<script setup lang="ts">
import type { DateRange, DateValue } from 'reka-ui'
import { CalendarDate, getLocalTimeZone, parseDate } from '@internationalized/date'
import { Calendar02Icon, Cancel01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { computed, ref, shallowRef, watch } from 'vue'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { RangeCalendar } from '@/components/ui/range-calendar'
import { cn } from '@/lib/utils'

export interface DateRangePreset {
  label: string
  from: string | null
  to: string | null
}

const props = withDefaults(defineProps<{
  dateFrom?: string | null
  dateTo?: string | null
  placeholder?: string
  disabled?: boolean
  clearable?: boolean
  numberOfMonths?: number
  presets?: DateRangePreset[]
  align?: 'start' | 'center' | 'end'
  class?: string
}>(), {
  dateFrom: null,
  dateTo: null,
  placeholder: 'Pilih rentang tanggal',
  disabled: false,
  clearable: true,
  numberOfMonths: 2,
  presets: () => [],
  align: 'start',
})

const emit = defineEmits<{
  'update:dateFrom': [value: string | undefined]
  'update:dateTo': [value: string | undefined]
  change: [payload: { from: string | null; to: string | null }]
}>()

const open = ref(false)

const shortFormatter = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

function toCalendarDate(value?: string | null): CalendarDate | undefined {
  if (!value) return undefined
  const datePart = value.trim().slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return undefined
  try {
    return parseDate(datePart)
  } catch {
    return undefined
  }
}

function toIsoDate(value?: DateValue): string | null {
  if (!value) return null
  const year = String(value.year).padStart(4, '0')
  const month = String(value.month).padStart(2, '0')
  const day = String(value.day).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const internalRange = shallowRef<DateRange>({
  start: toCalendarDate(props.dateFrom),
  end: toCalendarDate(props.dateTo),
})

watch(
  [() => props.dateFrom, () => props.dateTo],
  ([from, to]) => {
    const nextStart = toCalendarDate(from)
    const nextEnd = toCalendarDate(to)
    if (
      toIsoDate(internalRange.value.start) !== toIsoDate(nextStart)
      || toIsoDate(internalRange.value.end) !== toIsoDate(nextEnd)
    ) {
      internalRange.value = { start: nextStart, end: nextEnd }
    }
  },
)

const hasValue = computed(() => Boolean(props.dateFrom || props.dateTo))

const formattedLabel = computed(() => {
  const start = toCalendarDate(props.dateFrom)
  const end = toCalendarDate(props.dateTo)
  const tz = getLocalTimeZone()

  if (start && end) {
    const startStr = shortFormatter.format(start.toDate(tz))
    const endStr = shortFormatter.format(end.toDate(tz))
    return startStr === endStr ? startStr : `${startStr} – ${endStr}`
  }
  if (start) {
    return `Mulai ${shortFormatter.format(start.toDate(tz))}`
  }
  if (end) {
    return `Sampai ${shortFormatter.format(end.toDate(tz))}`
  }
  return ''
})

function isPresetActive(preset: DateRangePreset): boolean {
  const currFrom = props.dateFrom || null
  const currTo = props.dateTo || null
  return currFrom === (preset.from || null) && currTo === (preset.to || null)
}

function commitRange(from: string | null, to: string | null) {
  emit('update:dateFrom', from ?? undefined)
  emit('update:dateTo', to ?? undefined)
  emit('change', { from, to })
}

function handleRangeUpdate(range: DateRange) {
  internalRange.value = range
  if (range.start && range.end) {
    commitRange(toIsoDate(range.start), toIsoDate(range.end))
    open.value = false
  }
}

function handlePresetClick(preset: DateRangePreset) {
  internalRange.value = {
    start: toCalendarDate(preset.from),
    end: toCalendarDate(preset.to),
  }
  commitRange(preset.from, preset.to)
  open.value = false
}

function handleClear(event: MouseEvent) {
  event.stopPropagation()
  internalRange.value = { start: undefined, end: undefined }
  commitRange(null, null)
}
</script>

<template>
  <Popover v-model:open="open">
    <PopoverTrigger as-child>
      <Button
        type="button"
        variant="outline"
        :disabled="disabled"
        :class="cn(
          'justify-start text-left text-sm font-normal tabular-nums gap-2',
          props.class,
        )"
      >
        <HugeiconsIcon :icon="Calendar02Icon" class="size-4 shrink-0 text-muted-foreground" />
        <span :class="cn('flex-1 truncate text-sm font-normal', hasValue ? 'text-foreground' : 'text-muted-foreground')">
          {{ formattedLabel || placeholder }}
        </span>
        <span
          v-if="clearable && hasValue && !disabled"
          role="button"
          tabindex="0"
          aria-label="Hapus rentang tanggal"
          class="inline-flex items-center justify-center rounded-sm p-0.5 text-muted-foreground/70 hover:bg-muted hover:text-foreground transition-colors"
          @click="handleClear"
          @keydown.enter.stop.prevent="commitRange(null, null)"
        >
          <HugeiconsIcon :icon="Cancel01Icon" class="size-3.5" />
        </span>
      </Button>
    </PopoverTrigger>

    <PopoverContent class="w-auto p-0 overflow-hidden" :align="align">
      <div class="flex flex-col sm:flex-row">
        <div
          v-if="presets.length > 0"
          class="flex flex-row sm:flex-col gap-1 border-b sm:border-b-0 sm:border-r bg-muted/20 p-2.5 overflow-x-auto sm:min-w-[152px]"
        >
          <p class="hidden sm:block px-2 py-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Periode Cepat
          </p>
          <button
            v-for="preset in presets"
            :key="preset.label"
            type="button"
            class="whitespace-nowrap rounded-md px-2.5 py-1.5 text-left text-sm transition-colors cursor-pointer"
            :class="
              isPresetActive(preset)
                ? 'bg-accent text-accent-foreground font-medium'
                : 'font-normal text-foreground hover:bg-accent hover:text-accent-foreground'
            "
            @click="handlePresetClick(preset)"
          >
            {{ preset.label }}
          </button>
        </div>

        <RangeCalendar
          :model-value="internalRange"
          :number-of-months="numberOfMonths"
          locale="id-ID"
          initial-focus
          @update:model-value="handleRangeUpdate"
        />
      </div>
    </PopoverContent>
  </Popover>
</template>
