<script lang="ts" setup>
import type { CalendarRootEmits, CalendarRootProps, DateValue } from "reka-ui"
import type { HTMLAttributes, Ref } from "vue"
import type { LayoutTypes } from "."
import { getLocalTimeZone, today } from "@internationalized/date"
import { createReusableTemplate, reactiveOmit, useVModel } from "@vueuse/core"
import { CalendarRoot, useDateFormatter, useForwardPropsEmits, useLocale } from "reka-ui"
import { createYear, createYearRange, toDate } from "reka-ui/date"
import { computed, toRaw, toRef, watch } from "vue"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { cn } from "@/lib/utils"
import {
  CalendarCell,
  CalendarCellTrigger,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHead,
  CalendarGridRow,
  CalendarHeadCell,
  CalendarHeader,
  CalendarHeading,
  CalendarNextButton,
  CalendarPrevButton,
} from "."

const props = withDefaults(
  defineProps<
    CalendarRootProps & {
      class?: HTMLAttributes["class"]
      layout?: LayoutTypes
      yearRange?: DateValue[]
    }
  >(),
  {
    modelValue: undefined,
    layout: undefined,
  },
)
const emits = defineEmits<CalendarRootEmits>()

const delegatedProps = reactiveOmit(props, "class", "layout", "placeholder")

const placeholder = useVModel(props, "placeholder", emits, {
  passive: true,
  defaultValue: props.defaultPlaceholder ?? today(getLocalTimeZone()),
}) as Ref<DateValue>

const locale = useLocale(toRef(() => props.locale))
const formatter = useDateFormatter(locale.value)
watch(locale, (value) => formatter.setLocale(value))

const yearRange = computed(() => {
  return (
    props.yearRange ??
    createYearRange({
      start:
        props?.minValue ??
        (toRaw(props.placeholder) ?? props.defaultPlaceholder ?? today(getLocalTimeZone())).cycle("year", -50),
      end:
        props?.maxValue ??
        (toRaw(props.placeholder) ?? props.defaultPlaceholder ?? today(getLocalTimeZone())).cycle("year", 15),
    })
  )
})

const [DefineMonthTemplate, ReuseMonthTemplate] = createReusableTemplate<{ date: DateValue }>()
const [DefineYearTemplate, ReuseYearTemplate] = createReusableTemplate<{ date: DateValue }>()

const forwarded = useForwardPropsEmits(delegatedProps, emits)
</script>

<template>
  <DefineMonthTemplate v-slot="{ date }">
    <NativeSelect
      size="sm"
      class="**:data-[slot=native-select-icon]:right-1.5 **:data-[slot=native-select-icon]:size-3.5"
      :model-value="String(date.month)"
      aria-label="Pilih bulan"
      @change="
        (e: Event) => {
          const val = Number((e.target as HTMLSelectElement | null)?.value)
          if (Number.isFinite(val) && val > 0) {
            placeholder = placeholder.set({ month: val })
          }
        }
      "
    >
      <NativeSelectOption
        v-for="month in createYear({ dateObj: date })"
        :key="month.toString()"
        :value="String(month.month)"
        class="bg-popover text-popover-foreground"
      >
        {{ formatter.custom(toDate(month), { month: "short", calendar: month.calendar.identifier }) }}
      </NativeSelectOption>
    </NativeSelect>
  </DefineMonthTemplate>

  <DefineYearTemplate v-slot="{ date }">
    <NativeSelect
      size="sm"
      class="**:data-[slot=native-select-icon]:right-1.5 **:data-[slot=native-select-icon]:size-3.5"
      :model-value="String(date.year)"
      aria-label="Pilih tahun"
      @change="
        (e: Event) => {
          const val = Number((e.target as HTMLSelectElement | null)?.value)
          if (Number.isFinite(val) && val > 0) {
            placeholder = placeholder.set({ year: val })
          }
        }
      "
    >
      <NativeSelectOption
        v-for="year in yearRange"
        :key="year.toString()"
        :value="String(year.year)"
        class="bg-popover text-popover-foreground"
      >
        {{ formatter.custom(toDate(year), { year: "numeric", calendar: year.calendar.identifier }) }}
      </NativeSelectOption>
    </NativeSelect>
  </DefineYearTemplate>

  <CalendarRoot
    v-slot="{ grid, weekDays, date }"
    v-bind="forwarded"
    v-model:placeholder="placeholder"
    data-slot="calendar"
    :class="
      cn(
        'w-fit p-3 group/calendar bg-background in-data-[slot=card-content]:bg-transparent in-data-[slot=popover-content]:bg-transparent select-none',
        props.class,
      )
    "
  >
    <CalendarHeader class="flex items-center justify-between gap-2 px-0 pt-0">
      <CalendarPrevButton class="shrink-0">
        <slot name="calendar-prev-icon" />
      </CalendarPrevButton>

      <slot name="calendar-heading" :date="date" :month="ReuseMonthTemplate" :year="ReuseYearTemplate">
        <template v-if="layout === 'month-and-year'">
          <div class="flex items-center justify-center gap-1.5">
            <ReuseMonthTemplate :date="date" />
            <ReuseYearTemplate :date="date" />
          </div>
        </template>
        <template v-else-if="layout === 'month-only'">
          <div class="flex items-center justify-center gap-1.5 text-sm font-medium">
            <ReuseMonthTemplate :date="date" />
            <span>{{ formatter.custom(toDate(date), { year: "numeric", calendar: date.calendar.identifier }) }}</span>
          </div>
        </template>
        <template v-else-if="layout === 'year-only'">
          <div class="flex items-center justify-center gap-1.5 text-sm font-medium">
            <span>{{ formatter.custom(toDate(date), { month: "short", calendar: date.calendar.identifier }) }}</span>
            <ReuseYearTemplate :date="date" />
          </div>
        </template>
        <template v-else>
          <CalendarHeading />
        </template>
      </slot>

      <CalendarNextButton class="shrink-0">
        <slot name="calendar-next-icon" />
      </CalendarNextButton>
    </CalendarHeader>

    <div class="mt-3 flex flex-col gap-y-4 sm:flex-row sm:gap-x-4 sm:gap-y-0">
      <CalendarGrid v-for="month in grid" :key="month.value.toString()">
        <CalendarGridHead>
          <CalendarGridRow>
            <CalendarHeadCell v-for="day in weekDays" :key="day">
              {{ day }}
            </CalendarHeadCell>
          </CalendarGridRow>
        </CalendarGridHead>
        <CalendarGridBody>
          <CalendarGridRow
            v-for="(weekDates, index) in month.rows"
            :key="`weekDate-${index}`"
            class="mt-1.5 w-full"
          >
            <CalendarCell
              v-for="weekDate in weekDates"
              :key="weekDate.toString()"
              :date="weekDate"
            >
              <CalendarCellTrigger :day="weekDate" :month="month.value" />
            </CalendarCell>
          </CalendarGridRow>
        </CalendarGridBody>
      </CalendarGrid>
    </div>
  </CalendarRoot>
</template>
