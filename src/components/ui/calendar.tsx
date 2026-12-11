"use client"

import * as React from "react"
import {
  DayPicker,
  getDefaultClassNames,
  type DayButton,
  type Locale,
} from "react-day-picker"

import { cn } from "@/lib/utils"
import { Button, buttonVariants } from "@/components/ui/button"
import { ChevronLeftIcon, ChevronRightIcon, ChevronDownIcon } from "lucide-react"

const DEFAULT_CLASS_NAMES = getDefaultClassNames()
const CalendarLocaleContext = React.createContext<Partial<Locale> | undefined>(undefined)

function CalendarRoot({
  className,
  rootRef,
  ...props
}: React.ComponentProps<"div"> & { rootRef?: React.Ref<HTMLDivElement> }) {
  return (
    <div
      data-slot="calendar"
      ref={rootRef}
      className={cn(className)}
      {...props}
    />
  )
}

function CalendarChevron({
  className,
  orientation,
  ...props
}: {
  className?: string
  size?: number
  disabled?: boolean
  orientation?: "left" | "right" | "up" | "down"
}) {
  if (orientation === "left") {
    return <ChevronLeftIcon className={cn("size-4", className)} {...props} />
  }
  if (orientation === "right") {
    return <ChevronRightIcon className={cn("size-4", className)} {...props} />
  }
  return <ChevronDownIcon className={cn("size-4", className)} {...props} />
}

function CalendarWeekNumber({
  children,
  ...props
}: React.ComponentProps<"td">) {
  return (
    <td {...props}>
      <div className="flex size-(--cell-size) items-center justify-center text-center">
        {children}
      </div>
    </td>
  )
}

const BASE_CALENDAR_COMPONENTS: React.ComponentProps<typeof DayPicker>["components"] = {
  Root: CalendarRoot,
  Chevron: CalendarChevron,
  DayButton: CalendarDayButton,
  WeekNumber: CalendarWeekNumber,
}

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  captionLayout = "label",
  buttonVariant = "ghost",
  locale,
  formatters,
  components,
  ...props
}: React.ComponentProps<typeof DayPicker> & {
  buttonVariant?: React.ComponentProps<typeof Button>["variant"]
}) {
  const mergedComponents = React.useMemo(
    () => (components ? { ...BASE_CALENDAR_COMPONENTS, ...components } : BASE_CALENDAR_COMPONENTS),
    [components],
  )
  const mergedFormatters = React.useMemo(
    () => ({
      formatMonthDropdown: (date: Date) =>
        date.toLocaleString(locale?.code, { month: "short" }),
      ...formatters,
    }),
    [locale?.code, formatters],
  )

  return (
    <CalendarLocaleContext.Provider value={locale}>
      <DayPicker
        showOutsideDays={showOutsideDays}
        className={cn(
          "group/calendar bg-background p-2 [--cell-radius:var(--radius-md)] [--cell-size:--spacing(7)] in-data-[slot=card-content]:bg-transparent in-data-[slot=popover-content]:bg-transparent",
          String.raw`rtl:**:[.rdp-button\_next>svg]:rotate-180`,
          String.raw`rtl:**:[.rdp-button\_previous>svg]:rotate-180`,
          className
        )}
        captionLayout={captionLayout}
        locale={locale}
        formatters={mergedFormatters}
        classNames={{
          root: cn("w-fit", DEFAULT_CLASS_NAMES.root),
          months: cn(
            "relative flex flex-col gap-4 md:flex-row",
            DEFAULT_CLASS_NAMES.months
          ),
          month: cn("flex w-full flex-col gap-4", DEFAULT_CLASS_NAMES.month),
          nav: cn(
            "absolute inset-x-0 top-0 flex w-full items-center justify-between gap-1",
            DEFAULT_CLASS_NAMES.nav
          ),
          button_previous: cn(
            buttonVariants({ variant: buttonVariant }),
            "size-(--cell-size) p-0 select-none aria-disabled:opacity-50",
            DEFAULT_CLASS_NAMES.button_previous
          ),
          button_next: cn(
            buttonVariants({ variant: buttonVariant }),
            "size-(--cell-size) p-0 select-none aria-disabled:opacity-50",
            DEFAULT_CLASS_NAMES.button_next
          ),
          month_caption: cn(
            "flex h-(--cell-size) w-full items-center justify-center px-(--cell-size)",
            DEFAULT_CLASS_NAMES.month_caption
          ),
          dropdowns: cn(
            "flex h-(--cell-size) w-full items-center justify-center gap-1.5 text-sm font-medium",
            DEFAULT_CLASS_NAMES.dropdowns
          ),
          dropdown_root: cn(
            "relative rounded-(--cell-radius)",
            DEFAULT_CLASS_NAMES.dropdown_root
          ),
          dropdown: cn(
            "absolute inset-0 bg-popover opacity-0",
            DEFAULT_CLASS_NAMES.dropdown
          ),
          caption_label: cn(
            "font-medium select-none",
            captionLayout === "label"
              ? "text-sm"
              : "flex items-center gap-1 rounded-(--cell-radius) text-sm [&>svg]:size-3.5 [&>svg]:text-muted-foreground",
            DEFAULT_CLASS_NAMES.caption_label
          ),
          month_grid: cn("w-full border-collapse", DEFAULT_CLASS_NAMES.month_grid),
          weekdays: cn("flex", DEFAULT_CLASS_NAMES.weekdays),
          weekday: cn(
            "flex-1 rounded-(--cell-radius) text-[0.8rem] font-normal text-muted-foreground select-none",
            DEFAULT_CLASS_NAMES.weekday
          ),
          week: cn("mt-2 flex w-full", DEFAULT_CLASS_NAMES.week),
          week_number_header: cn(
            "w-(--cell-size) select-none",
            DEFAULT_CLASS_NAMES.week_number_header
          ),
          week_number: cn(
            "text-[0.8rem] text-muted-foreground select-none",
            DEFAULT_CLASS_NAMES.week_number
          ),
          day: cn(
            "group/day relative aspect-square h-full w-full rounded-(--cell-radius) p-0 text-center select-none [&:last-child[data-selected=true]_button]:rounded-r-(--cell-radius)",
            props.showWeekNumber
              ? "[&:nth-child(2)[data-selected=true]_button]:rounded-l-(--cell-radius)"
              : "[&:first-child[data-selected=true]_button]:rounded-l-(--cell-radius)",
            DEFAULT_CLASS_NAMES.day
          ),
          range_start: cn(
            "relative isolate z-0 rounded-l-(--cell-radius) bg-accent after:absolute after:inset-y-0 after:right-0 after:w-4 after:bg-accent",
            DEFAULT_CLASS_NAMES.range_start
          ),
          range_middle: cn("rounded-none", DEFAULT_CLASS_NAMES.range_middle),
          range_end: cn(
            "relative isolate z-0 rounded-r-(--cell-radius) bg-accent after:absolute after:inset-y-0 after:left-0 after:w-4 after:bg-accent",
            DEFAULT_CLASS_NAMES.range_end
          ),
          today: cn(
            "rounded-(--cell-radius) bg-accent text-foreground data-[selected=true]:rounded-none",
            DEFAULT_CLASS_NAMES.today
          ),
          outside: cn(
            "text-muted-foreground aria-selected:text-muted-foreground",
            DEFAULT_CLASS_NAMES.outside
          ),
          disabled: cn(
            "text-muted-foreground opacity-50",
            DEFAULT_CLASS_NAMES.disabled
          ),
          hidden: cn("invisible", DEFAULT_CLASS_NAMES.hidden),
          ...classNames,
        }}
        components={mergedComponents}
        {...props}
      />
    </CalendarLocaleContext.Provider>
  )
}

function CalendarDayButton({
  className,
  day,
  modifiers,
  locale,
  ...props
}: React.ComponentProps<typeof DayButton> & { locale?: Partial<Locale> }) {
  const contextLocale = React.useContext(CalendarLocaleContext)
  const resolvedLocale = locale ?? contextLocale

  const ref = React.useRef<HTMLButtonElement>(null)
  React.useEffect(() => {
    if (modifiers.focused) ref.current?.focus()
  }, [modifiers.focused])

  return (
    <Button
      ref={ref}
      variant="ghost"
      size="icon"
      data-day={day.date.toLocaleDateString(resolvedLocale?.code)}
      data-selected-single={
        modifiers.selected &&
        !modifiers.range_start &&
        !modifiers.range_end &&
        !modifiers.range_middle
      }
      data-range-start={modifiers.range_start}
      data-range-end={modifiers.range_end}
      data-range-middle={modifiers.range_middle}
      className={cn(
        "relative isolate z-10 flex aspect-square size-auto w-full min-w-(--cell-size) flex-col gap-1 border-0 leading-none font-normal group-data-[focused=true]/day:relative group-data-[focused=true]/day:z-10 group-data-[focused=true]/day:border-ring group-data-[focused=true]/day:ring-[3px] group-data-[focused=true]/day:ring-ring/50 data-[range-end=true]:rounded-(--cell-radius) data-[range-end=true]:rounded-r-(--cell-radius) data-[range-end=true]:bg-primary data-[range-end=true]:text-primary-foreground data-[range-middle=true]:rounded-none data-[range-middle=true]:bg-accent data-[range-middle=true]:text-foreground data-[range-start=true]:rounded-(--cell-radius) data-[range-start=true]:rounded-l-(--cell-radius) data-[range-start=true]:bg-primary data-[range-start=true]:text-primary-foreground data-[selected-single=true]:bg-primary data-[selected-single=true]:text-primary-foreground dark:hover:text-foreground [&>span]:text-xs [&>span]:opacity-70",
        DEFAULT_CLASS_NAMES.day,
        className
      )}
      {...props}
    />
  )
}

export { Calendar, CalendarDayButton }
