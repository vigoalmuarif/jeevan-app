<script lang="ts" setup>
import type { RangeCalendarRootEmits, RangeCalendarRootProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { ArrowLeft01Icon, ArrowRight01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { reactiveOmit } from '@vueuse/core'
import {
  RangeCalendarCell,
  RangeCalendarCellTrigger,
  RangeCalendarGrid,
  RangeCalendarGridBody,
  RangeCalendarGridHead,
  RangeCalendarGridRow,
  RangeCalendarHeadCell,
  RangeCalendarHeader,
  RangeCalendarHeading,
  RangeCalendarNext,
  RangeCalendarPrev,
  RangeCalendarRoot,
  useForwardPropsEmits,
} from 'reka-ui'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const props = withDefaults(
  defineProps<
    RangeCalendarRootProps & {
      class?: HTMLAttributes['class']
    }
  >(),
  {
    numberOfMonths: 2,
    locale: 'id-ID',
  },
)

const emits = defineEmits<RangeCalendarRootEmits>()

const delegatedProps = reactiveOmit(props, 'class')
const forwarded = useForwardPropsEmits(delegatedProps, emits)
</script>

<template>
  <RangeCalendarRoot
    v-slot="{ grid, weekDays }"
    v-bind="forwarded"
    data-slot="range-calendar"
    :class="cn('p-3 select-none bg-background in-data-[slot=popover-content]:bg-transparent', props.class)"
  >
    <RangeCalendarHeader class="relative flex w-full items-center justify-between pt-1">
      <RangeCalendarPrev
        :class="cn(
          buttonVariants({ variant: 'outline', size: 'icon-sm' }),
          'size-7 bg-transparent p-0 opacity-70 hover:opacity-100',
        )"
      >
        <HugeiconsIcon :icon="ArrowLeft01Icon" class="size-4" />
      </RangeCalendarPrev>

      <RangeCalendarHeading class="text-sm font-medium" />

      <RangeCalendarNext
        :class="cn(
          buttonVariants({ variant: 'outline', size: 'icon-sm' }),
          'size-7 bg-transparent p-0 opacity-70 hover:opacity-100',
        )"
      >
        <HugeiconsIcon :icon="ArrowRight01Icon" class="size-4" />
      </RangeCalendarNext>
    </RangeCalendarHeader>

    <div class="mt-4 flex flex-col gap-y-4 sm:flex-row sm:gap-x-6 sm:gap-y-0">
      <RangeCalendarGrid
        v-for="month in grid"
        :key="month.value.toString()"
        class="w-full border-collapse space-y-1"
      >
        <RangeCalendarGridHead>
          <RangeCalendarGridRow class="flex">
            <RangeCalendarHeadCell
              v-for="day in weekDays"
              :key="day"
              class="w-8 rounded-md text-[0.75rem] font-medium text-muted-foreground"
            >
              {{ day }}
            </RangeCalendarHeadCell>
          </RangeCalendarGridRow>
        </RangeCalendarGridHead>

        <RangeCalendarGridBody>
          <RangeCalendarGridRow
            v-for="(weekDates, index) in month.rows"
            :key="`weekDate-${index}`"
            class="mt-1.5 flex w-full"
          >
            <RangeCalendarCell
              v-for="weekDate in weekDates"
              :key="weekDate.toString()"
              :date="weekDate"
              class="relative p-0 text-center text-sm focus-within:relative focus-within:z-20 first:[&:has([data-selected])]:rounded-l-md last:[&:has([data-selected])]:rounded-r-md [&:has([data-selected])]:bg-accent [&:has([data-selected][data-outside-view])]:bg-accent/50 [&:has([data-selected][data-selection-end])]:rounded-r-md [&:has([data-selected][data-selection-start])]:rounded-l-md"
            >
              <RangeCalendarCellTrigger
                :day="weekDate"
                :month="month.value"
                :class="cn(
                  buttonVariants({ variant: 'ghost', size: 'icon' }),
                  'size-8 p-0 font-normal tabular-nums cursor-pointer',
                  'data-[today]:bg-accent/60 data-[today]:text-accent-foreground',
                  // In-range selected
                  'data-[selected]:opacity-100',
                  // Selection Start
                  'data-[selection-start]:bg-primary data-[selection-start]:text-primary-foreground data-[selection-start]:hover:bg-primary data-[selection-start]:hover:text-primary-foreground data-[selection-start]:focus:bg-primary data-[selection-start]:focus:text-primary-foreground data-[selection-start]:rounded-md',
                  // Selection End
                  'data-[selection-end]:bg-primary data-[selection-end]:text-primary-foreground data-[selection-end]:hover:bg-primary data-[selection-end]:hover:text-primary-foreground data-[selection-end]:focus:bg-primary data-[selection-end]:focus:text-primary-foreground data-[selection-end]:rounded-md',
                  // Highlighted hover range
                  'data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground',
                  // Outside / Disabled
                  'data-[outside-view]:text-muted-foreground/50 data-[outside-view]:opacity-60',
                  'data-[disabled]:text-muted-foreground data-[disabled]:opacity-40',
                  'data-[unavailable]:line-through data-[unavailable]:text-destructive',
                )"
              />
            </RangeCalendarCell>
          </RangeCalendarGridRow>
        </RangeCalendarGridBody>
      </RangeCalendarGrid>
    </div>
  </RangeCalendarRoot>
</template>
