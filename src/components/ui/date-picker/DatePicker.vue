<script setup lang="ts">
import type { DateValue } from "reka-ui"
import { CalendarDate, getLocalTimeZone, parseDate } from "@internationalized/date"
import { Calendar02Icon, Cancel01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/vue"
import { computed, ref } from "vue"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

const props = withDefaults(defineProps<{
  modelValue?: string | null
  placeholder?: string
  disabled?: boolean
  clearable?: boolean
  minDate?: string
  maxDate?: string
  id?: string
  class?: string
  ariaInvalid?: boolean
  outputFormat?: "date" | "iso"
}>(), {
  modelValue: null,
  placeholder: "Pilih tanggal",
  disabled: false,
  clearable: false,
  outputFormat: "date",
})

const emit = defineEmits<{
  "update:modelValue": [value: string | null]
}>()

const open = ref(false)

const displayFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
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

const selectedDate = computed<CalendarDate | undefined>(() => toCalendarDate(props.modelValue))
const minValue = computed<CalendarDate | undefined>(() => toCalendarDate(props.minDate))
const maxValue = computed<CalendarDate | undefined>(() => toCalendarDate(props.maxDate))

const formattedLabel = computed<string>(() => {
  if (!selectedDate.value) return ""
  return displayFormatter.format(selectedDate.value.toDate(getLocalTimeZone()))
})

function formatOutput(date: DateValue): string {
  const year = String(date.year).padStart(4, "0")
  const month = String(date.month).padStart(2, "0")
  const day = String(date.day).padStart(2, "0")
  if (props.outputFormat === "iso") {
    return `${year}-${month}-${day}T00:00:00.000Z`
  }
  return `${year}-${month}-${day}`
}

function onSelect(value: DateValue | undefined) {
  if (!value) {
    emit("update:modelValue", null)
    return
  }
  emit("update:modelValue", formatOutput(value))
  open.value = false
}

function onClear(event: MouseEvent) {
  event.stopPropagation()
  emit("update:modelValue", null)
}
</script>

<template>
  <Popover v-model:open="open">
    <PopoverTrigger as-child>
      <Button
        :id="id"
        type="button"
        variant="outline"
        :disabled="disabled"
        :aria-invalid="ariaInvalid || undefined"
        :class="cn(
          'w-full justify-start text-left text-sm font-normal tabular-nums',
          props.class,
        )"
      >
        <HugeiconsIcon :icon="Calendar02Icon" data-icon="inline-start" class="size-4 shrink-0 text-muted-foreground" />
        <span :class="cn('flex-1 truncate text-sm font-normal', selectedDate ? 'text-foreground' : 'text-muted-foreground')">
          {{ formattedLabel || placeholder }}
        </span>
        <span
          v-if="clearable && selectedDate && !disabled"
          role="button"
          tabindex="0"
          aria-label="Hapus tanggal"
          class="ml-1 inline-flex items-center justify-center rounded-sm opacity-60 hover:opacity-100"
          @click="onClear"
          @keydown.enter.stop.prevent="emit('update:modelValue', null)"
        >
          <HugeiconsIcon :icon="Cancel01Icon" class="size-3.5" />
        </span>
      </Button>
    </PopoverTrigger>
    <PopoverContent class="w-auto p-0" align="start">
      <Calendar
        :model-value="selectedDate"
        :min-value="minValue"
        :max-value="maxValue"
        locale="id-ID"
        layout="month-and-year"
        initial-focus
        @update:model-value="onSelect"
      />
    </PopoverContent>
  </Popover>
</template>
